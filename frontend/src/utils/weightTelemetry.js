export function measuredWeightText(bin, now = Date.now()) {
  if (!bin) return 'No data';
  if (bin.id !== 'food') return bin.current_weight_kg != null ? `${bin.current_weight_kg} kg` : 'No data';
  const age = now - new Date(bin.last_sensor_update).getTime();
  const stale = !bin.last_sensor_update || !Number.isFinite(age) || age > 15000;
  const value = bin.current_weight_kg;
  const valid = Number.isFinite(value) && value >= 0 && bin.weight_tared !== false
    && [undefined, null, 'valid', 'negative_drift'].includes(bin.weight_status);
  const text = valid ? `${(value * 1000).toFixed(1)} g (${value.toFixed(3)} kg)` : 'No data';
  return stale && bin.last_sensor_update ? `${text} (Stale)` : (bin.last_sensor_update ? text : 'No data');
}

export function measuredWeightNote(bin, now = Date.now()) {
  if (!bin || bin.id !== 'food') return bin?.current_weight_kg != null ? 'Demo weight — hardware unverified' : 'No weight measurement';
  const age = now - new Date(bin.last_sensor_update).getTime();
  if (!bin.last_sensor_update) return 'Waiting for the weight sensor';
  if (!Number.isFinite(age) || age > 15000) return 'Stale measurement — not a live weight';
  switch (bin.weight_status) {
    case 'not_tared': return "Empty the platform, then send 't' in Serial Monitor";
    case 'unavailable': return 'HX711 unavailable — check wiring; tare again when ready';
    case 'invalid': return 'Invalid HX711 reading — check mounting and wiring';
    case 'negative': return `Negative reading (${bin.weight_raw_grams ?? '?'} g) — check zero/calibration`;
    case 'negative_drift': return `Small negative drift (${bin.weight_raw_grams ?? '?'} g); displayed as zero`;
    default: return bin.current_weight_kg != null
      ? 'HX711 measurement — tray/bin mounting unconfirmed; calibration provisional'
      : 'Weight unavailable — empty platform and tare when HX711 is ready';
  }
}
