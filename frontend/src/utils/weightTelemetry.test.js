import test from 'node:test';
import assert from 'node:assert/strict';
import { measuredWeightText, measuredWeightNote } from './weightTelemetry.js';

const now = Date.now();
const live = { id: 'food', last_sensor_update: new Date(now).toISOString(), current_weight_kg: 0.055, weight_tared: true, weight_status: 'valid' };
test('shows 55 grams with independent no-echo fill state', () => {
  assert.equal(measuredWeightText({ ...live, sensor_status: 'no_echo' }, now), '55.0 g (0.055 kg)');
});
test('stale weight is explicitly labelled in every view', () => {
  assert.match(measuredWeightText(live, now + 16000), /Stale/);
  assert.match(measuredWeightNote(live, now + 16000), /not a live weight/);
});
test('tare and negative readings cannot look like valid weight', () => {
  assert.equal(measuredWeightText({ ...live, weight_tared: false }, now), 'No data');
  assert.equal(measuredWeightText({ ...live, weight_status: 'negative' }, now), 'No data');
  assert.match(measuredWeightNote({ ...live, weight_status: 'negative', weight_raw_grams: -12 }, now), /-12 g/);
});
test('negative drift retains its signed explanation and demo weight stays distinct', () => {
  assert.match(measuredWeightNote({ ...live, weight_status: 'negative_drift', weight_raw_grams: -1 }, now), /-1 g/);
  assert.equal(measuredWeightText({ id: 'plastic', current_weight_kg: 4.1 }, now), '4.1 kg');
  assert.match(measuredWeightNote({ id: 'plastic', current_weight_kg: 4.1 }, now), /Demo/);
});
