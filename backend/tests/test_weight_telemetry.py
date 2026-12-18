"""Weight telemetry checks without importing unrelated ML pipelines or sending email."""
import copy
import importlib.util
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

spec = importlib.util.spec_from_file_location(
    'weight_test_waste', Path(__file__).resolve().parents[1] / 'app/routers/waste.py'
)
waste = importlib.util.module_from_spec(spec)
spec.loader.exec_module(waste)


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(waste, 'SMART_BIN_COMPARTMENTS', copy.deepcopy(waste.SMART_BIN_COMPARTMENTS))
    monkeypatch.setattr(waste, '_handle_full_bin_event', lambda _: {'sent': False})
    app = FastAPI()
    app.include_router(waste.router)
    return TestClient(app)


def payload(**overrides):
    return dict(fill_level_percent=40, distance_cm=24.2, current_weight_kg=0.055,
                weight_tared=True, weight_status='valid', weight_raw_grams=55,
                **overrides)


def test_55g_is_snapshot_and_never_accumulates(client):
    before = copy.deepcopy(client.get('/api/waste/metrics').json())
    for _ in range(4):
        result = client.post('/api/waste/bins/food/telemetry', json=payload())
        assert result.status_code == 200
        assert result.json()['bin']['current_weight_kg'] == 0.055
    after = client.get('/api/waste/metrics').json()
    assert after['total_food_waste_today_kg'] == before['total_food_waste_today_kg']
    assert after['compartments'][0]['cumulative_waste_today_kg'] == before['compartments'][0]['cumulative_waste_today_kg']
    assert after['waste_composition'] == before['waste_composition']
    assert after['hardware_status']['food_bin_live'] is True
    assert after['compartments'][1:3] == before['compartments'][1:3]


@pytest.mark.parametrize('state', ['not_tared', 'unavailable', 'negative', 'invalid'])
def test_invalid_weight_clears_old_weight_but_keeps_fill(client, state):
    client.post('/api/waste/bins/food/telemetry', json=payload())
    data = payload()
    data.update(current_weight_kg=None, weight_status=state, weight_raw_grams=-12 if state == 'negative' else None)
    result = client.post('/api/waste/bins/food/telemetry', json=data).json()['bin']
    assert result['current_weight_kg'] is None
    assert result['fill_level_percent'] == 40
    assert result['weight_status'] == state


def test_no_echo_does_not_discard_valid_weight(client):
    data = payload()
    data.update(fill_level_percent=None, distance_cm=None, sensor_status='no_echo')
    result = client.post('/api/waste/bins/food/telemetry', json=data).json()['bin']
    assert result['current_weight_kg'] == 0.055
    assert result['fill_level_percent'] is None


def test_drift_and_untared_guard(client):
    data = payload()
    data.update(current_weight_kg=0, weight_raw_grams=-1.2, weight_status='negative_drift')
    result = client.post('/api/waste/bins/food/telemetry', json=data).json()['bin']
    assert result['current_weight_kg'] == 0
    assert result['weight_raw_grams'] == -1.2
    data.update(current_weight_kg=0.055, weight_tared=False, weight_status='valid')
    assert client.post('/api/waste/bins/food/telemetry', json=data).json()['bin']['current_weight_kg'] is None


@pytest.mark.parametrize('value', [-0.001, float('nan'), float('inf')])
def test_reject_negative_and_nonfinite_weight(value):
    with pytest.raises(ValidationError):
        waste.BinTelemetryUpdate(current_weight_kg=value)


def test_legacy_payload_and_staleness(client):
    result = client.post('/api/waste/bins/food/telemetry', json={'fill_level_percent': 20, 'current_weight_kg': 0.055})
    assert result.status_code == 200
    assert result.json()['bin']['current_weight_kg'] == 0.055
    waste.SMART_BIN_COMPARTMENTS[0]['last_sensor_update'] = (datetime.now(timezone.utc) - timedelta(seconds=16)).isoformat()
    metrics = client.get('/api/waste/metrics').json()
    assert metrics['hardware_status']['food_bin_stale'] is True
    assert metrics['hardware_status']['food_bin_live'] is False
    result = client.post('/api/waste/bins/food/telemetry', json={'fill_level_percent': 20})
    assert result.json()['bin']['current_weight_kg'] is None
