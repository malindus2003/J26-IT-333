"""Manual waste records drive the dashboard totals."""
import copy
import importlib.util
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

spec = importlib.util.spec_from_file_location(
    'record_test_waste', Path(__file__).resolve().parents[1] / 'app/routers/waste.py'
)
waste = importlib.util.module_from_spec(spec)
spec.loader.exec_module(waste)


@pytest.fixture
def client(monkeypatch, tmp_path):
    monkeypatch.setattr(waste, 'WASTE_RECORDS_FILE', tmp_path / 'records.json')
    monkeypatch.setattr(waste, 'SMART_BIN_COMPARTMENTS', copy.deepcopy(waste.SMART_BIN_COMPARTMENTS))
    app = FastAPI()
    app.include_router(waste.router)
    return TestClient(app)


def entry(**overrides):
    return {'main_category': 'Food', 'food_category': 'Rice & Grains', 'item': 'Rice',
            'weight': 500, 'weight_unit': 'grams', **overrides}


def metrics(client, days=7):
    return client.get(f'/api/waste/metrics?days={days}').json()


def test_no_records_means_zero_not_demo_numbers(client):
    data = metrics(client)
    assert data['total_food_waste_today_kg'] == 0
    assert data['total_cost_loss_today'] == 'LKR 0.00'
    assert data['waste_composition'] == []
    assert [d['total_food_waste_kg'] for d in data['daily_trend']] == [0] * 7


def test_entries_drive_totals_cost_composition_and_trend(client):
    assert client.post('/api/waste/records', json=entry()).status_code == 201
    client.post('/api/waste/records', json=entry(
        food_category='Poultry', item='Chicken', weight=1.5, weight_unit='kilograms'))
    client.post('/api/waste/records', json={'main_category': 'Plastic', 'weight': 200, 'weight_unit': 'grams'})
    data = metrics(client)
    assert data['total_food_waste_today_kg'] == 2.0
    assert data['total_cost_loss_today'] == 'LKR 1,450.00'  # 0.5*380 + 1.5*840
    assert [(c['category'], c['percentage']) for c in data['waste_composition']] == [
        ('Poultry', 75.0), ('Rice & Grains', 25.0)]
    assert data['daily_trend'][-1]['total_food_waste_kg'] == 2.0
    assert data['daily_trend'][-1]['cost_loss_rs'] == 1450
    assert {c['id']: c['cumulative_waste_today_kg'] for c in data['compartments']} == {
        'food': 2.0, 'plastic': 0.2, 'paper': 0, 'general': 0}
    assert client.get('/api/waste/records').json()['count'] == 3


def test_older_entry_is_in_trend_but_not_today(client):
    client.post('/api/waste/records', json=entry())
    records = json.loads(waste.WASTE_RECORDS_FILE.read_text())
    records[0]['recorded_at'] = (datetime.now(timezone.utc) - timedelta(days=10)).isoformat()
    waste.WASTE_RECORDS_FILE.write_text(json.dumps(records))
    assert metrics(client)['total_food_waste_today_kg'] == 0
    assert metrics(client)['waste_composition'] == []
    longer = metrics(client, 14)
    assert longer['waste_composition'][0]['weight_kg'] == 0.5
    assert sum(d['total_food_waste_kg'] for d in longer['daily_trend']) == 0.5


@pytest.mark.parametrize('bad', [
    {'weight': 0}, {'weight': -1}, {'weight': 1001, 'weight_unit': 'kilograms'},
    {'weight_unit': 'pounds'}, {'food_category': None}, {'food_category': 'Gold'},
    {'main_category': 'Metal'},
])
def test_invalid_entries_are_rejected_and_not_saved(client, bad):
    assert client.post('/api/waste/records', json=entry(**bad)).status_code == 422
    assert not waste.WASTE_RECORDS_FILE.exists()


def test_damaged_file_is_not_overwritten(client):
    waste.WASTE_RECORDS_FILE.write_text('{broken')
    assert client.post('/api/waste/records', json=entry()).status_code == 500
    assert waste.WASTE_RECORDS_FILE.read_text() == '{broken'
