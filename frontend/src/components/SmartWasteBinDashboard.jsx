import { measuredWeightText, measuredWeightNote } from '../utils/weightTelemetry';
import React, { useState, useEffect } from 'react';
import { AlertTriangle, ArrowRight, Building2, Info, Plus } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import axios from 'axios';
import WasteRegistrationModal from './WasteRegistrationModal';
import WasteBinDetailsModal from './WasteBinDetailsModal';
import RecyclingCompanyModal from './RecyclingCompanyModal';
import FoodWasteRecognition from './FoodWasteRecognition';

function formatSensorTime(timestamp) {
  if (!timestamp) return 'No data';
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? timestamp : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function getBinTelemetryState(comp) {
  if (!comp) {
    return {
      badge: 'Not connected',
      statusText: 'Not connected',
      fillText: 'No data',
      weightText: 'No data',
      dotClass: 'bg-slate-400',
      badgeClass: 'text-slate-500 dark:text-slate-400',
      isStale: false,
      noEcho: false,
    };
  }

  // Food bin (Real ESP32 ultrasonic hardware target)
  if (comp.id === 'food') {
    const hasUpdate = Boolean(comp.last_sensor_update);
    const updateTime = hasUpdate ? new Date(comp.last_sensor_update).getTime() : 0;
    const isStale = hasUpdate && (Date.now() - updateTime > 15000);
    const isNoEcho = comp.sensor_status === 'no_echo' || (hasUpdate && comp.fill_level_percent == null && comp.status === 'Sensor Unavailable');

    if (!hasUpdate) {
      return {
        badge: comp.connection_status || 'Awaiting ESP32 hardware connection...',
        statusText: 'Awaiting ESP32',
        fillText: 'No data',
        weightText: 'No data',
        dotClass: 'bg-slate-400',
        badgeClass: 'text-slate-500 dark:text-slate-400',
        isStale: false,
        noEcho: false,
      };
    }

    if (isStale) {
      return {
        badge: 'Telemetry Stale (>15s)',
        statusText: 'Stale',
        fillText: comp.fill_level_percent != null ? `${comp.fill_level_percent}% (Stale)` : 'No data',
        weightText: measuredWeightText(comp),
        dotClass: 'bg-amber-500',
        badgeClass: 'text-amber-700 dark:text-amber-400 font-medium',
        isStale: true,
        noEcho: false,
      };
    }

    if (isNoEcho) {
      return {
        badge: 'ESP32 Online (Sensor: No Echo)',
        statusText: 'No echo',
        fillText: 'No data (No echo)',
        weightText: measuredWeightText(comp),
        dotClass: 'bg-amber-500 animate-pulse',
        badgeClass: 'text-amber-700 dark:text-amber-400 font-medium',
        isStale: false,
        noEcho: true,
      };
    }

    return {
      badge: 'Live Hardware Connected (ESP32)',
      statusText: comp.status || 'Normal',
      fillText: comp.fill_level_percent != null ? `${comp.fill_level_percent}%` : 'No data',
      weightText: measuredWeightText(comp),
      dotClass: 'bg-emerald-500 animate-pulse',
      badgeClass: 'text-emerald-700 dark:text-emerald-400 font-medium',
      isStale: false,
      noEcho: false,
    };
  }

  // General waste
  if (comp.id === 'general' || comp.status === 'Not connected') {
    return {
      badge: 'Not connected',
      statusText: 'Not connected',
      fillText: 'No data',
      weightText: 'No data',
      dotClass: 'bg-slate-400',
      badgeClass: 'text-slate-500 dark:text-slate-400',
      isStale: false,
      noEcho: false,
    };
  }

  // Plastic & Paper (Demo compartments)
  return {
    badge: comp.connection_status || 'Demo data — hardware connection not verified',
    statusText: comp.status || 'Normal',
    fillText: comp.fill_level_percent != null ? `${comp.fill_level_percent}%` : 'No data',
    weightText: measuredWeightText(comp),
    dotClass: 'bg-slate-400',
    badgeClass: 'text-slate-500 dark:text-slate-400',
    isStale: false,
    noEcho: false,
  };
}

const card = 'rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
const muted = 'text-slate-500 dark:text-slate-400';
const heading = 'text-sm font-semibold text-slate-900 dark:text-white';
const primaryButton = 'inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2';
const secondaryButton = 'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const linkButton = 'inline-flex items-center gap-1 text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'recognition', label: 'Food scanner' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'recycling', label: 'Recycling' },
];

// Colour is reserved for states that need attention.
function getTone(status, tState = {}) {
  if (tState.isStale || tState.noEcho || status === 'Almost Full') {
    return { pill: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400', bar: 'bg-amber-500' };
  }
  if (status === 'Full') {
    return { pill: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400', bar: 'bg-rose-500' };
  }
  return { pill: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300', bar: 'bg-emerald-500' };
}

function Pill({ tone, children }) {
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{children}</span>;
}

function FillBar({ percent, tone }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
      {percent != null && (
        <div className={`h-full rounded-full transition-all duration-500 ${tone}`} style={{ width: `${percent}%` }} />
      )}
    </div>
  );
}

function Stat({ label, value, note }) {
  return (
    <div className="bg-white p-5 dark:bg-slate-900">
      <dt className={`text-sm ${muted}`}>{label}</dt>
      <dd className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">{value}</dd>
      <dd className={`mt-1 text-xs ${muted}`}>{note}</dd>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between gap-3">
      <span className={muted}>{label}</span>
      <span className="text-right tabular-nums text-slate-800 dark:text-slate-200">{value}</span>
    </div>
  );
}

function SectionTitle({ title, note, children }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h3 className={heading}>{title}</h3>
        {note && <p className={`mt-0.5 text-xs ${muted}`}>{note}</p>}
      </div>
      {children}
    </div>
  );
}

export default function SmartWasteBinDashboard({ isDarkMode }) {
  // Navigation internal tabs: 'overview', 'recognition', 'analytics', 'recycling'
  const [activeTab, setActiveTab] = useState('overview');
  // Analytics date filter: 7, 14, 30 days
  const [daysFilter, setDaysFilter] = useState(7);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState(null);
  const [selectedCompartment, setSelectedCompartment] = useState(null);
  const [isRegistrationOpen, setIsRegistrationOpen] = useState(false);
  const [isCompanyRegistrationOpen, setIsCompanyRegistrationOpen] = useState(false);
  const [recyclingCompanies, setRecyclingCompanies] = useState([]);

  useEffect(() => {
    fetchWasteData(daysFilter, false);
    fetchRecyclingCompanies();

    const intervalId = setInterval(() => {
      fetchWasteData(daysFilter, true);
    }, 2000);

    return () => clearInterval(intervalId);
  }, [daysFilter]);

  const fetchWasteData = async (days = 7, isPolling = false) => {
    try {
      if (!isPolling) setLoading(true);
      const res = await axios.get(`http://localhost:8000/api/waste/metrics?days=${days}`);
      setData(res.data);
      setApiError(null);
    } catch (err) {
      console.error('Failed to load waste metrics from API:', err);
      if (!isPolling) {
        setApiError('Unable to reach backend waste service. Real-time telemetry is currently unavailable.');
        setData(null);
      }
    } finally {
      if (!isPolling) setLoading(false);
    }
  };

  const fetchRecyclingCompanies = async () => {
    try {
      const res = await axios.get('http://localhost:8000/api/waste/recycling-companies');
      setRecyclingCompanies(res.data.companies || []);
    } catch (err) {
      console.warn('Could not fetch recycling companies:', err);
    }
  };

  if (loading && !data) {
    return (
      <div className={`${card} p-12 text-center`}>
        <div className="mx-auto mb-3 h-6 w-6 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
        <p className={`text-sm ${muted}`}>Loading waste data…</p>
      </div>
    );
  }

  if (apiError && !data) {
    return (
      <div className={`${card} space-y-3 p-10 text-center`}>
        <AlertTriangle className="mx-auto h-6 w-6 text-rose-600" />
        <h3 className={heading}>Can’t reach the waste service</h3>
        <p className={`mx-auto max-w-md text-sm ${muted}`}>{apiError}</p>
        <p className="text-xs text-slate-400">Demo values are not substituted when the API fails.</p>
        <button type="button" onClick={() => fetchWasteData(daysFilter)} className={primaryButton}>
          Retry
        </button>
      </div>
    );
  }

  const foodBin = data.compartments.find((c) => c.id === 'food');
  const axisColor = isDarkMode ? '#64748b' : '#94a3b8';
  const gridColor = isDarkMode ? '#1e293b' : '#f1f5f9';
  const tooltipStyle = {
    backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
    border: `1px solid ${isDarkMode ? '#334155' : '#e2e8f0'}`,
    borderRadius: '8px',
    fontSize: '12px',
    color: isDarkMode ? '#f8fafc' : '#0f172a',
  };

  return (
    <div className="space-y-8">

      {/* Header */}
      <header className="space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">Smart waste bins</h2>          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setIsCompanyRegistrationOpen(true)} className={secondaryButton}>
              <Building2 className="h-4 w-4" /> Add partner
            </button>
            <button type="button" onClick={() => setIsRegistrationOpen(true)} className={primaryButton}>
              <Plus className="h-4 w-4" /> Log waste
            </button>
          </div>
        </div>

        <nav className="no-scrollbar flex gap-6 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-current={activeTab === tab.id ? 'page' : undefined}
              className={`-mb-px whitespace-nowrap border-b-2 pb-2.5 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'border-emerald-600 text-slate-900 dark:text-white'
                  : `border-transparent hover:text-slate-800 dark:hover:text-slate-200 ${muted}`
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      {activeTab === 'overview' && (
        <div className="space-y-8">

          <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-800">
            <Stat label="Measured weight" value={measuredWeightText(foodBin)} note={measuredWeightNote(foodBin)} />
            <Stat
              label="Food waste today"
              value={data.total_food_waste_today_kg != null ? `${data.total_food_waste_today_kg} kg` : 'No data'}
              note={`Entries logged today (all bins): ${data.logged_entries_today ?? 0}`}
            />
            <Stat label="Estimated cost loss" value={data.total_cost_loss_today || 'No data'} note="Logged food × placeholder LKR/kg" />
            <Stat
              label="Recycling partners"
              value={recyclingCompanies.length || data.registered_recycling_company_count}
              note="Plastic and paper collectors"
            />
          </dl>

          <section className="space-y-3">
            <SectionTitle title="Bins" note="Select a bin to see load cell and ultrasonic readings" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {data.compartments.map((comp) => {
                const tState = getBinTelemetryState(comp);
                const hasFill = comp.fill_level_percent != null && !tState.noEcho;
                const tone = getTone(comp.status, tState);

                return (
                  <button
                    type="button"
                    key={comp.id}
                    onClick={() => setSelectedCompartment(comp)}
                    className={`${card} flex flex-col p-5 text-left transition-colors hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:hover:border-slate-700`}
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <span className={heading}>{comp.name}</span>
                      <Pill tone={tone.pill}>{tState.statusText}</Pill>
                    </div>

                    <div className="mt-5 flex items-baseline gap-2">
                      <span className="text-3xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                        {hasFill ? `${comp.fill_level_percent}%` : '—'}
                      </span>
                      <span className={`text-xs ${muted}`}>
                        {hasFill ? (tState.isStale ? 'full (stale)' : 'full') : tState.fillText}
                      </span>
                    </div>
                    <div className="mt-2 w-full">
                      <FillBar percent={hasFill ? comp.fill_level_percent : null} tone={tone.bar} />
                    </div>

                    <div className="mt-5 w-full space-y-2 text-xs">
                      <Row label={comp.id === 'food' ? 'Measured weight' : 'Current weight'} value={tState.weightText} />
                      <Row
                        label="Today"
                        value={comp.cumulative_waste_today_kg != null ? `${comp.cumulative_waste_today_kg} kg` : 'No data'}
                      />
                      <Row label="Updated" value={formatSensorTime(comp.last_sensor_update)} />
                    </div>

                    <div className="mt-auto flex w-full items-start gap-2 pt-4 text-xs">
                      <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${tState.dotClass}`} />
                      <span className={tState.badgeClass}>{tState.badge}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <button type="button" onClick={() => setActiveTab('recognition')} className={linkButton}>
              Scan a food waste photo <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => setActiveTab('analytics')} className={linkButton}>
              View waste trends <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {activeTab === 'recognition' && <FoodWasteRecognition isDarkMode={isDarkMode} />}

      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <SectionTitle title="Waste trends" note="From manually logged entries, with estimated loss in LKR">
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              {[7, 14, 30].map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setDaysFilter(days)}
                  aria-pressed={daysFilter === days}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    daysFilter === days ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white' : muted
                  }`}
                >
                  {days} days
                </button>
              ))}
            </div>
          </SectionTitle>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className={`${card} space-y-4 p-5 lg:col-span-7`}>
              <SectionTitle title="Food waste (kg)" note={`Last ${daysFilter} days · Logged entries`} />
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.daily_trend} margin={{ left: -20 }}>
                    <CartesianGrid vertical={false} stroke={gridColor} />
                    <XAxis dataKey="day" stroke={axisColor} fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke={axisColor} fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={tooltipStyle} cursor={{ fill: gridColor }} />
                    <Bar dataKey="total_food_waste_kg" fill="#10b981" name="Food Waste (kg)" radius={[3, 3, 0, 0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className={`${card} space-y-4 p-5 lg:col-span-5`}>
              <SectionTitle title="Estimated cost loss (LKR)" note="Placeholder unit prices (LKR/kg)" />
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.daily_trend} margin={{ left: -8 }}>
                    <CartesianGrid vertical={false} stroke={gridColor} />
                    <XAxis dataKey="day" stroke={axisColor} fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke={axisColor} fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line type="monotone" dataKey="cost_loss_rs" stroke="#059669" strokeWidth={2} dot={false} name="Cost Loss (LKR)" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className={`${card} p-5 lg:col-span-7`}>
              <SectionTitle title="Breakdown by category" note={`Food waste logged in the last ${daysFilter} days`} />
              {data.waste_composition.length === 0 && (
                <p className={`mt-3 text-sm ${muted}`}>No food waste logged in this period. Use “Log waste” to add an entry.</p>
              )}
              <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {data.waste_composition.map((item, idx) => (
                  <li key={idx} className="space-y-2 py-3">
                    <div className="flex justify-between gap-3 text-sm">
                      <span className="text-slate-800 dark:text-slate-200">{item.category}</span>
                      <span className="tabular-nums text-slate-900 dark:text-white">{item.weight_kg} kg · {item.percentage}%</span>
                    </div>
                    <FillBar percent={item.percentage} tone="bg-emerald-500" />
                    <div className={`flex justify-between gap-3 text-xs ${muted}`}>
                      <span>{item.source}</span>
                      <span>LKR {item.cost_rs.toLocaleString()} (est.)</span>
                    </div>
                  </li>
                ))}
              </ul>
              <p className={`mt-3 text-xs leading-relaxed ${muted}`}>
                These categories come from entries saved with “Log waste”. The YOLO detector recognises only the
                classes of the loaded model (see the Food scanner tab): Pilot v2 knows rice, kottu, noodles, chicken
                and the mango classes; Pilot v3 swaps noodles and chicken for whole bananas and banana peels; Pilot v4 keeps only rice, whole mango, whole banana and banana peels.
              </p>
            </div>

            <div className={`${card} p-5 lg:col-span-5`}>
              <SectionTitle title="Waste reduction scenarios" note="Examples only — not calculated from your entries" />
              <ol className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {data.waste_reduction_recommendations.map((rec, i) => (
                  <li key={i} className="flex gap-3 py-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    <span className={`tabular-nums ${muted}`}>{i + 1}</span>
                    <span>{rec}</span>
                  </li>
                ))}
              </ol>
              <p className={`mt-3 text-xs leading-relaxed ${muted}`}>
                Simulated recommendations, not verified live AI feedback until a full restaurant deployment is validated.
              </p>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'recycling' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {data.compartments.filter((c) => c.id === 'plastic' || c.id === 'paper').map((bin) => (
              <div key={bin.id} className={`${card} space-y-4 p-5`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className={heading}>{bin.name}</h4>
                    <p className={`mt-0.5 text-xs ${muted}`}>{bin.waste_type} · {bin.capacity_kg} kg capacity</p>
                  </div>
                  <Pill tone={getTone(bin.status).pill}>{bin.status}</Pill>
                </div>
                <FillBar percent={bin.fill_level_percent} tone={getTone(bin.status).bar} />
                <div className="space-y-2 text-xs">
                  <Row label="Fill level" value={`${bin.fill_level_percent}%`} />
                  <Row label="Current weight" value={`${bin.current_weight_kg} kg`} />
                  <Row label="Alert threshold" value={`${data.full_bin_threshold_percent}%`} />
                  <Row
                    label="Connection"
                    value={bin.connection_status || (bin.status !== 'Not connected' ? 'Demo data — hardware connection not verified' : 'Not connected')}
                  />
                </div>
                <button type="button" onClick={() => setSelectedCompartment(bin)} className={linkButton}>
                  View details <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <p className={`flex items-start gap-2 text-xs ${muted}`}>
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Quotation emails are suspended during prototype testing. Alerts are logged internally and are not marked as
            sent without a verified delivery result.
          </p>

          <div className={`${card} overflow-hidden`}>
            <div className="p-5">
              <SectionTitle title={`Recycling partners (${recyclingCompanies.length})`} note="Plastic and paper collection services" />
            </div>
            {recyclingCompanies.length === 0 ? (
              <p className={`border-t border-slate-200 p-8 text-center text-sm dark:border-slate-800 ${muted}`}>
                No partners yet. Use “Add partner” above to register one.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className={`border-y border-slate-200 text-xs dark:border-slate-800 ${muted}`}>
                      {['Company', 'Accepts', 'Email', 'Contact', 'Source'].map((h) => (
                        <th key={h} className="px-5 py-2.5 font-medium">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-600 dark:divide-slate-800 dark:text-slate-300">
                    {recyclingCompanies.map((c, i) => (
                      <tr key={c.id || i}>
                        <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">{c.name}</td>
                        <td className="px-5 py-3">{c.accepted_waste_types}</td>
                        <td className="px-5 py-3">{c.email}</td>
                        <td className="px-5 py-3">{c.contact_number || 'N/A'}</td>
                        <td className="px-5 py-3 capitalize">{c.source || 'Registered'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Dialogs */}
      <div>
      <WasteBinDetailsModal
        bin={selectedCompartment ? (data?.compartments?.find(c => c.id === selectedCompartment.id) || selectedCompartment) : null}
        onClose={() => setSelectedCompartment(null)}
      />

      <WasteRegistrationModal
        isOpen={isRegistrationOpen}
        onClose={() => setIsRegistrationOpen(false)}
        onSaved={() => fetchWasteData(daysFilter, true)}
      />

      <RecyclingCompanyModal
        isOpen={isCompanyRegistrationOpen}
        onClose={() => setIsCompanyRegistrationOpen(false)}
        onRegistered={() => {
          fetchWasteData(daysFilter);
          fetchRecyclingCompanies();
        }}
      />
      </div>

    </div>
  );
}
