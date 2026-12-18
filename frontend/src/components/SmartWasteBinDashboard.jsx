import { measuredWeightText, measuredWeightNote } from '../utils/weightTelemetry';
import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Building2,
  Info,
  Plus,
  Recycle,
  ScanLine,
  Scale,
  Trash2,
  Leaf,
} from 'lucide-react';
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
        badge: 'Waiting for ESP32',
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
        badge: 'No update for 15 s',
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
        badge: 'Online, no sensor echo',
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
      badge: 'Live from ESP32',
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
    badge: 'Demo data',
    statusText: comp.status || 'Normal',
    fillText: comp.fill_level_percent != null ? `${comp.fill_level_percent}%` : 'No data',
    weightText: measuredWeightText(comp),
    dotClass: 'bg-slate-400',
    badgeClass: 'text-slate-500 dark:text-slate-400',
    isStale: false,
    noEcho: false,
  };
}

const card = 'rounded-2xl border border-slate-200/70 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900';
const lift = 'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0';
const muted = 'text-slate-500 dark:text-slate-400';
const heading = 'text-sm font-semibold text-slate-900 dark:text-white';
const primaryButton = 'inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-emerald-700 hover:shadow-md active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2';
const secondaryButton = 'inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-all duration-200 hover:bg-slate-50 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';
const linkButton = 'inline-flex items-center gap-1 text-sm font-medium text-emerald-700 transition-all hover:gap-2 hover:underline dark:text-emerald-400';

const TABS = [
  { id: 'overview', label: 'Overview', icon: Trash2 },
  { id: 'recognition', label: 'Food scanner', icon: ScanLine },
  { id: 'analytics', label: 'Trends', icon: Leaf },
  { id: 'recycling', label: 'Recycling', icon: Recycle },
];


// Colour is reserved for states that need attention.
function getTone(status, tState = {}) {
  if (tState.isStale || tState.noEcho || status === 'Almost Full') {
    return { pill: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400', bar: 'bg-amber-500', ring: '#d97706' };
  }
  if (status === 'Full') {
    return { pill: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400', bar: 'bg-rose-500', ring: '#e11d48' };
  }
  return { pill: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300', bar: 'bg-emerald-500', ring: '#059669' };
}

function Pill({ tone, children }) {
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{children}</span>;
}

function Ring({ percent, color, label }) {
  const circumference = 226.2;
  const has = percent != null;
  return (
    <div className="relative h-[88px] w-[88px] shrink-0">
      <svg width="88" height="88" viewBox="0 0 88 88" role="img" aria-label={label}>
        <circle cx="44" cy="44" r="36" fill="none" strokeWidth="10" className="stroke-slate-100 dark:stroke-slate-800" />
        {has && (
          <circle
            cx="44" cy="44" r="36" fill="none" strokeWidth="10" strokeLinecap="round"
            stroke={color}
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - Math.min(Math.max(percent, 0), 100) / 100)}
            transform="rotate(-90 44 44)"
            style={{ transition: 'stroke-dashoffset 0.6s ease' }}
          />
        )}
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xl font-bold tabular-nums text-slate-900 dark:text-white">
        {has ? `${percent}%` : '–'}
      </span>
    </div>
  );
}

function FillBar({ percent, tone }) {
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
      {percent != null && (
        <div className={`h-full rounded-full transition-all duration-500 ${tone}`} style={{ width: `${percent}%` }} />
      )}
    </div>
  );
}

function Stat({ label, value, note, icon: Icon, accent = 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400' }) {
  return (
    <div className={`${card} ${lift} flex flex-col justify-between gap-5 p-6`}>
      <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${accent}`}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <dt className={`text-sm ${muted}`}>{label}</dt>
        <dd className="mt-1 truncate text-3xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">{value}</dd>
        <dd className={`mt-1 text-xs ${muted}`}>{note}</dd>
      </div>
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
        setApiError('The backend is not responding. Start it and try again.');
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
        <button type="button" onClick={() => fetchWasteData(daysFilter)} className={primaryButton}>
          Retry
        </button>
      </div>
    );
  }

  const foodBin = data.compartments.find((c) => c.id === 'food');
  const foodState = getBinTelemetryState(foodBin);
  const attentionBins = data.compartments.filter((c) => {
    const s = getBinTelemetryState(c);
    return s.isStale || s.noEcho || c.status === 'Full' || c.status === 'Almost Full';
  });
  const sensorLabel = foodState.badge === 'Live from ESP32' ? 'Sensor live' : foodState.badge;
  const waitingForData = !foodBin?.last_sensor_update;
  const heroTone = attentionBins.length
    ? 'bg-amber-700'
    : waitingForData
      ? 'bg-slate-700 dark:bg-slate-800'
      : 'bg-emerald-700';
  const trend = (data.daily_trend || []).slice(-7);
  const weekMax = Math.max(0, ...trend.map((t) => Number(t.total_food_waste_kg) || 0));
  const weekDays = trend.map((t) => {
    const kg = Number(t.total_food_waste_kg) || 0;
    return { day: String(t.day).replace(/ \(.*\)$/, ''), kg: Math.round(kg * 10) / 10, pct: weekMax ? (kg / weekMax) * 100 : 0 };
  });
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
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">Smart waste bins</h2>
            <p className={`mt-1 text-sm ${muted}`}>See how full your bins are and what is being thrown away.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setIsCompanyRegistrationOpen(true)} className={secondaryButton}>
              <Building2 className="h-4 w-4" /> Add partner
            </button>
            <button type="button" onClick={() => setIsRegistrationOpen(true)} className={primaryButton}>
              <Plus className="h-4 w-4" /> Log waste
            </button>
          </div>
        </div>

        <nav className="no-scrollbar inline-flex max-w-full gap-1 overflow-x-auto rounded-2xl bg-slate-100 p-1 dark:bg-slate-800/60">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-medium transition-all duration-200 ${
                  active
                    ? 'bg-white text-emerald-700 shadow-sm dark:bg-slate-900 dark:text-emerald-400'
                    : `hover:text-slate-800 dark:hover:text-slate-200 ${muted}`
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      {activeTab === 'overview' && (
        <div className="space-y-8">

          <section className="grid grid-cols-1 gap-5 lg:grid-cols-5">
            <div className={`flex min-h-[13rem] flex-col justify-between gap-6 rounded-3xl p-7 text-white shadow-sm lg:col-span-2 ${heroTone}`}>
              <span className="inline-flex w-fit items-center gap-2 text-sm font-medium">
                <span className={`h-2.5 w-2.5 rounded-full ${waitingForData ? 'bg-white/60' : 'bg-emerald-200'}`} />
                {sensorLabel}
              </span>
              <div>
                <p className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
                  {attentionBins.length
                    ? `${attentionBins.length} ${attentionBins.length === 1 ? 'bin needs' : 'bins need'} attention`
                    : waitingForData
                      ? 'No problems found'
                      : 'All bins are OK'}
                </p>
                <p className="mt-2 text-base text-white/90">
                  {attentionBins.length
                    ? attentionBins.map((b) => b.name.replace(/ Waste Bin$/, '')).join(', ')
                    : waitingForData
                      ? 'The food bin sensor has not sent any data yet.'
                      : 'Nothing is full and nothing needs checking.'}
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-3">
              <Stat icon={Scale} label="Measured weight" value={measuredWeightText(foodBin)} note={measuredWeightNote(foodBin)} />
              <Stat
                icon={Trash2}
                accent="bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400"
                label="Food waste today"
                value={data.total_food_waste_today_kg != null ? `${data.total_food_waste_today_kg} kg` : 'No data'}
                note={`${data.logged_entries_today ?? 0} entries logged today`}
              />
              <Stat
                icon={Banknote}
                accent="bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400"
                label="Estimated cost loss"
                value={data.total_cost_loss_today || 'No data'}
                note="From logged food"
              />
              <Stat
                icon={Recycle}
                accent="bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400"
                label="Recycling partners"
                value={recyclingCompanies.length || data.registered_recycling_company_count}
                note="Plastic and paper"
              />
            </dl>
          </section>

          <section className="space-y-4">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">Your bins</h3>
              <p className={`text-sm ${muted}`}>Select a bin for details</p>
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {data.compartments.map((comp) => {
                const tState = getBinTelemetryState(comp);
                const hasFill = comp.fill_level_percent != null && !tState.noEcho;
                const tone = getTone(comp.status, tState);

                return (
                  <button
                    type="button"
                    key={comp.id}
                    onClick={() => setSelectedCompartment(comp)}
                    className={`${card} ${lift} flex flex-col gap-5 p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-base font-semibold text-slate-900 dark:text-white">
                        {comp.name.replace(/ Waste Bin$/, '')}
                      </span>
                      <Pill tone={tone.pill}>{tState.statusText}</Pill>
                    </div>

                    <div className="flex items-center gap-4">
                      <Ring
                        percent={hasFill ? comp.fill_level_percent : null}
                        color={tone.ring}
                        label={`${comp.name} ${hasFill ? `${comp.fill_level_percent} percent full` : 'has no data'}`}
                      />
                      <div className="min-w-0 space-y-1">
                        <p className={`text-xs ${muted}`}>{comp.id === 'food' ? 'Measured weight' : 'Weight'}</p>
                        <p className="truncate text-lg font-semibold tabular-nums text-slate-900 dark:text-white">{tState.weightText}</p>
                        <p className={`flex items-center gap-1.5 text-xs ${muted}`}>
                          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${tState.dotClass}`} />
                          {tState.badge}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className={`${card} flex flex-col justify-center gap-8 p-6`}>
              <div className="flex items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white">
                  <ScanLine className="h-6 w-6" />
                </span>
                <div>
                  <h3 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">Scan food waste</h3>
                  <p className={`mt-1 text-sm ${muted}`}>Take or upload a photo of the bin and see what is in it.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={() => setActiveTab('recognition')} className={primaryButton}>
                  Open food scanner <ArrowRight className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => setActiveTab('analytics')} className={secondaryButton}>
                  See trends
                </button>
              </div>
            </div>

            <div className={`${card} space-y-4 p-6`}>
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">Last 7 days</h3>
                <p className={`text-sm ${muted}`}>Food waste in kg</p>
              </div>
              <div className="flex h-44 items-end gap-3">
                {weekDays.map((d, i) => (
                  <div key={`${d.day}-${i}`} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                    <span className="text-xs font-semibold tabular-nums text-slate-900 dark:text-white">{d.kg}</span>
                    <div
                      className={`w-full rounded-t-lg transition-all duration-500 ${i === weekDays.length - 1 ? 'bg-emerald-600' : 'bg-emerald-200 dark:bg-emerald-900'}`}
                      style={{ height: `${Math.max(d.pct, 3)}%` }}
                    />
                    <span className={`text-[11px] ${muted}`}>{d.day}</span>
                  </div>
                ))}
              </div>
              {weekMax === 0 && <p className={`text-sm ${muted}`}>No food waste logged yet. Use “Log waste” to add an entry.</p>}
            </div>
          </section>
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
            </div>

            <div className={`${card} p-5 lg:col-span-5`}>
              <SectionTitle title="Ideas to reduce waste" note="General examples, not based on your entries" />
              <ol className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {data.waste_reduction_recommendations.map((rec, i) => (
                  <li key={i} className="flex gap-3 py-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    <span className={`tabular-nums ${muted}`}>{i + 1}</span>
                    <span>{rec}</span>
                  </li>
                ))}
              </ol>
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
                    value={bin.status !== 'Not connected' ? 'Demo data' : 'Not connected'}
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
            Quotation emails are paused in this prototype. Alerts are only logged.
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
