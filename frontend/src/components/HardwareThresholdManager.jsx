import React, { useState, useEffect } from 'react';
import {
  Cpu,
  Wifi,
  Camera,
  Sliders,
  Save,
  RefreshCw,
  CheckCircle2,
  Thermometer,
  Droplets,
  Wind,
  Gauge,
  Clock
} from 'lucide-react';
import axios from 'axios';

export default function HardwareThresholdManager({ zones = [], onUpdated }) {
  const [storages, setStorages] = useState(() => {
    try {
      const raw = localStorage.getItem('smart_restaurant_storages');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [];
  });

  const [selectedId, setSelectedId] = useState(() => storages[0]?.id || '');
  const [esp32CamUrl, setEsp32CamUrl] = useState(() => localStorage.getItem('esp32_cam_url') || 'http://172.20.10.2/capture');
  const [testingCam, setTestingCam] = useState(false);
  const [camStatus, setCamStatus] = useState(null);
  const [refreshingNodes, setRefreshingNodes] = useState(false);
  const [toast, setToast] = useState(null);

  const [thresholds, setThresholds] = useState({
    node_id: '',
    target_temp: '11.0',
    target_humidity: '89',
    voc_limit: '0.40',
    co2_limit: '1000',
    rsl_alert_hours: '24'
  });

  // Keep storages synced if modified elsewhere
  useEffect(() => {
    const sync = () => {
      try {
        const raw = localStorage.getItem('smart_restaurant_storages');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setStorages(parsed);
        }
      } catch {}
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  const activeStorage = storages.find(s => s.id === selectedId) || storages[0] || null;

  useEffect(() => {
    if (!activeStorage) return;
    setSelectedId(activeStorage.id);
    setThresholds({
      node_id: (activeStorage.node_id || 'ESP32-NODE-01').replace(/\s*\((Active|Offline)\)\s*$/i, ''),
      target_temp: String(activeStorage.target_temp ?? 11.0),
      target_humidity: String(activeStorage.target_humidity ?? 89),
      voc_limit: String(activeStorage.voc_limit ?? 0.40),
      co2_limit: String(activeStorage.co2_limit ?? 1000),
      rsl_alert_hours: String(activeStorage.rsl_alert_hours ?? 24)
    });
  }, [activeStorage?.id]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const matchZone = (storage, idx) => {
    const sz = (storage?.name || '').toLowerCase();
    return (
      zones.find(z =>
        z.id === storage?.zone_id ||
        z.id === storage?.id ||
        (sz && z.name && z.name.toLowerCase().includes(sz.slice(0, 6)))
      ) || zones[idx]
    );
  };

  const handleSaveThresholds = (e) => {
    e.preventDefault();
    if (!activeStorage) return;

    const cleanNode = thresholds.node_id.trim() || 'ESP32-NODE-01';
    const updated = storages.map(s => {
      if (s.id !== activeStorage.id) return s;
      return {
        ...s,
        node_id: cleanNode,
        target_temp: parseFloat(thresholds.target_temp) || s.target_temp || 11.0,
        target_humidity: parseFloat(thresholds.target_humidity) || s.target_humidity || 89,
        voc_limit: parseFloat(thresholds.voc_limit) || 0.40,
        co2_limit: parseFloat(thresholds.co2_limit) || 1000,
        rsl_alert_hours: parseFloat(thresholds.rsl_alert_hours) || 24
      };
    });

    setStorages(updated);
    try {
      localStorage.setItem('smart_restaurant_storages', JSON.stringify(updated));
      localStorage.setItem('esp32_cam_url', esp32CamUrl.trim());
    } catch {}
    if (onUpdated) onUpdated();
    showToast(`Saved hardware & alert thresholds for ${activeStorage.name}`);
  };

  const handleRefreshNodes = async () => {
    setRefreshingNodes(true);
    try {
      if (onUpdated) await onUpdated();
      showToast('Refreshed ESP32 sensor node status.');
    } finally {
      setRefreshingNodes(false);
    }
  };

  const handleTestCamera = async () => {
    setTestingCam(true);
    setCamStatus(null);
    try {
      localStorage.setItem('esp32_cam_url', esp32CamUrl.trim());
      await axios.post('http://localhost:8000/api/vision/esp32/capture', {
        camera_url: esp32CamUrl.trim(),
        category: activeStorage?.assignedProduce?.category || 'Fruits',
        container_id: activeStorage?.name || 'ESP32-CAM'
      }, { timeout: 6000 });
      setCamStatus({ ok: true, msg: 'ESP32-CAM reachable & snapshot captured.' });
    } catch {
      setCamStatus({ ok: false, msg: 'ESP32-CAM offline or unreachable at this URL.' });
    } finally {
      setTestingCam(false);
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {toast && (
        <div className="fixed top-20 right-6 z-50 bg-emerald-800 text-white px-4 py-2.5 rounded-xl shadow-lg border border-emerald-700 flex items-center gap-2 text-xs font-bold">
          <CheckCircle2 className="h-4 w-4 text-emerald-300" />
          <span>{toast}</span>
        </div>
      )}

      {/* Hardware Node Connectivity Overview */}
      <div className="glass-panel p-5 rounded-2xl bg-white dark:bg-slate-900 border border-[#d1ded5] dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-400">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                Hardware &amp; Alert Threshold Manager
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Monitor physical ESP32 sensor nodes, test ESP32-CAM connectivity, and configure chamber alert limits.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRefreshNodes}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshingNodes ? 'animate-spin text-emerald-600' : ''}`} />
            <span>Check Node Status</span>
          </button>
        </div>

        {/* Registered Chamber Hardware Nodes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {storages.map((s, idx) => {
            const z = matchZone(s, idx);
            const isLive = Boolean(z?.sensor_online);
            const nodeId = (s.node_id || `ESP32-NODE-0${idx + 1}`).replace(/\s*\((Active|Offline)\)\s*$/i, '');
            const isSelected = activeStorage?.id === s.id;

            return (
              <div
                key={s.id}
                onClick={() => setSelectedId(s.id)}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all space-y-2 ${
                  isSelected
                    ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-500 shadow-2xs'
                    : 'bg-[#f8faf9] dark:bg-slate-800/70 border-[#d1ded5] dark:border-slate-700 hover:border-emerald-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200">
                    {nodeId}
                  </span>
                  {isLive ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      <span>Live</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                      <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                      <span>Offline</span>
                    </span>
                  )}
                </div>

                <div>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{s.name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Produce: {s.assignedProduce?.produceName || 'Unassigned'}
                  </div>
                </div>

                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono pt-1.5 border-t border-slate-200/70 dark:border-slate-700 flex items-center justify-between">
                  <span>Target: {s.target_temp ?? 11.0}°C / {s.target_humidity ?? 89}%</span>
                  <span>{z?.last_telemetry_at ? new Date(z.last_telemetry_at * 1000).toLocaleTimeString() : 'No signal'}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Threshold Configuration + ESP32-CAM Connectivity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Per-Chamber Thresholds Form */}
        <form
          onSubmit={handleSaveThresholds}
          className="lg:col-span-7 glass-panel p-5 rounded-2xl bg-white dark:bg-slate-900 border border-[#d1ded5] dark:border-slate-800 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Alert Thresholds {activeStorage ? `— ${activeStorage.name}` : ''}
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">
                Hardware Node ID
              </label>
              <input
                type="text"
                value={thresholds.node_id}
                onChange={(e) => setThresholds({ ...thresholds, node_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-xs font-bold focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 flex items-center gap-1">
                <Thermometer className="h-3.5 w-3.5 text-rose-500" /> Target Temp (°C)
              </label>
              <input
                type="number"
                step="0.5"
                value={thresholds.target_temp}
                onChange={(e) => setThresholds({ ...thresholds, target_temp: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 flex items-center gap-1">
                <Droplets className="h-3.5 w-3.5 text-sky-500" /> Target Humidity (%)
              </label>
              <input
                type="number"
                step="1"
                value={thresholds.target_humidity}
                onChange={(e) => setThresholds({ ...thresholds, target_humidity: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 flex items-center gap-1">
                <Wind className="h-3.5 w-3.5 text-amber-500" /> VOC Alert Limit (ppm)
              </label>
              <input
                type="number"
                step="0.05"
                value={thresholds.voc_limit}
                onChange={(e) => setThresholds({ ...thresholds, voc_limit: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 flex items-center gap-1">
                <Gauge className="h-3.5 w-3.5 text-emerald-500" /> CO₂ Ceiling (ppm)
              </label>
              <input
                type="number"
                step="50"
                value={thresholds.co2_limit}
                onChange={(e) => setThresholds({ ...thresholds, co2_limit: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label className="text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-amber-600" /> RSL Warning Threshold (Hours)
              </label>
              <input
                type="number"
                step="1"
                value={thresholds.rsl_alert_hours}
                onChange={(e) => setThresholds({ ...thresholds, rsl_alert_hours: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer active:scale-95"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save Chamber Thresholds</span>
            </button>
          </div>
        </form>

        {/* ESP32-CAM Connection Tester */}
        <div className="lg:col-span-5 glass-panel p-5 rounded-2xl bg-white dark:bg-slate-900 border border-[#d1ded5] dark:border-slate-800 shadow-sm space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <Camera className="h-4 w-4 text-sky-600" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                ESP32-CAM Optical Node
              </h3>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Configure and test your physical ESP32-CAM Wi-Fi snapshot endpoint for live optical spoilage inspection.
            </p>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300 block">
                Snapshot Endpoint URL
              </label>
              <div className="relative">
                <Wifi className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={esp32CamUrl}
                  onChange={(e) => setEsp32CamUrl(e.target.value)}
                  placeholder="http://172.20.10.2/capture"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-xs font-bold focus:outline-none focus:border-sky-600"
                />
              </div>
            </div>

            {camStatus && (
              <div className={`p-3 rounded-xl text-xs font-bold border ${
                camStatus.ok
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
              }`}>
                {camStatus.msg}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleTestCamera}
            disabled={testingCam}
            className="w-full py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            {testingCam ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
            <span>{testingCam ? 'Testing Connection...' : 'Test ESP32-CAM Connection'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
