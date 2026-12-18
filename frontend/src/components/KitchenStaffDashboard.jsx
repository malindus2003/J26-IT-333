import React, { useState, useEffect, useMemo } from 'react';
import {
  Users, Clock, Flame, Award, AlertTriangle, ArrowRight, ShieldCheck, CheckCircle2,
  TrendingUp, Utensils, X, Lock, LogIn, Key, Smartphone, Coffee, ChefHat, Send,
  CheckSquare, Pizza, Plus, Minus, Hash, Search, Cpu, Sparkles, Database, Layers,
  CheckCheck, Armchair, PackageCheck, RefreshCw, Filter, ArrowUpRight, ShoppingBag, Check, Zap,
  ChevronDown, Bell, Calendar, BarChart2, Target, Sunrise, Sun, Moon, UserPlus, Star, BadgeCheck,
  GraduationCap, BookOpen, Edit3, Trash2, Save, Eye, EyeOff
} from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, ReferenceArea } from 'recharts';
import axios from 'axios';
import { DEFAULT_STAFF_30 } from '../data/staffData';

export default function KitchenStaffDashboard({
  isDarkMode,
  currentRole = 'admin',
  currentUser = null,
  refreshTrigger,
  onRefresh,
  onNavigateModule
}) {
  const isAdmin = String(currentRole || '').toLowerCase() === 'admin';
  const loggedInEmpId = useMemo(() => {
    if (currentUser?.emp_id) return String(currentUser.emp_id).toUpperCase();
    const emailPrefix = String(currentUser?.email || '').split('@')[0].toUpperCase();
    if (emailPrefix.startsWith('EMP')) return emailPrefix;
    return !isAdmin ? 'EMP01' : null;
  }, [currentUser, isAdmin]);
  const [privateProfileData, setPrivateProfileData] = useState(null);
  const [privateProfileLoading, setPrivateProfileLoading] = useState(false);
  const [updatingCourseTitle, setUpdatingCourseTitle] = useState(null);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ current: '', next: '', confirm: '' });
  const [passwordError, setPasswordError] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(Boolean(currentUser?.must_change_password));
  const [newlyProvisionedCreds, setNewlyProvisionedCreds] = useState(null);
  const [issuingLoginEmpId, setIssuingLoginEmpId] = useState(null);
  const [copiedCredField, setCopiedCredField] = useState('');

  useEffect(() => {
    setMustChangePassword(Boolean(currentUser?.must_change_password));
  }, [currentUser?.must_change_password, currentUser?.email]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [simulateLowEfficiency, setSimulateLowEfficiency] = useState(false);
  const [dismissedToast, setDismissedToast] = useState("");
  const [last4HourUpdate, setLast4HourUpdate] = useState("Shift Sync Active (Live Queue Computed)");

  const [directives, setDirectives] = useState([]);
  const [customSurges, setCustomSurges] = useState([]);
  const [resolvedDirectiveIds, setResolvedDirectiveIds] = useState(new Set());

  // --- Real-Time Orders & KDS Live Sync State (Linked with Orders & POS) ---
  const [liveOrders, setLiveOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [lastOrderSyncTime, setLastOrderSyncTime] = useState("");
  const [activeKitchenTab, setActiveKitchenTab] = useState(() => (!isAdmin ? 'staff' : 'all')); // Individual staff lands on My Profile & Training
  const [kdsSearchQuery, setKdsSearchQuery] = useState("");
  const [kdsStationFilter, setKdsStationFilter] = useState("all");
  const [clearedCompletedIds, setClearedCompletedIds] = useState(() => {
    try {
      const saved = localStorage.getItem('kds_cleared_completed_orders');
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch (e) {
      return new Set();
    }
  });

  const [upskillingData, setUpskillingData] = useState([]);
  const [upskillProgramFilter, setUpskillProgramFilter] = useState('ALL'); // 'ALL' | 'Supervised Apprenticeship' | 'Targeted Culinary Course' | 'Cross-Station Training' | 'CRITICAL'
  const [upskillStationFilter, setUpskillStationFilter] = useState('ALL');
  const [upskillSearchQuery, setUpskillSearchQuery] = useState('');
  const [upskillPageSize, setUpskillPageSize] = useState(100);
  const [firebaseStatus, setFirebaseStatus] = useState({ connected: true, status: 'connected' });
  const [enrolledPathways, setEnrolledPathways] = useState(() => {
    try {
      const saved = localStorage.getItem('upskilling_enrolled_pathways');
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      return {};
    }
  });
  const [isAuditingUpskill, setIsAuditingUpskill] = useState(false);
  const [isSimulatingEfficiencyDrop, setIsSimulatingEfficiencyDrop] = useState(false);
  const [showSimSandbox, setShowSimSandbox] = useState(false);
  const [showUpskillStationMenu, setShowUpskillStationMenu] = useState(false);
  const [showUpskillPageMenu, setShowUpskillPageMenu] = useState(false);
  const [simulatedStaffEmpId, setSimulatedStaffEmpId] = useState('EMP30'); // Trainee Kaveen
  const [staffSearchQuery, setStaffSearchQuery] = useState("");
  const [staffStationFilter, setStaffStationFilter] = useState("all");
  const [staffTierFilter, setStaffTierFilter] = useState("");
  const [showStaffTierMenu, setShowStaffTierMenu] = useState(false);
  const [showStaffStationMenu, setShowStaffStationMenu] = useState(false);
  // --- Dynamic Staff Reallocation Rotation & Fair-Share Pool State ---
  const [staffReallocationHistory, setStaffReallocationHistory] = useState(() => {
    try {
      const saved = localStorage.getItem('kds_staff_reallocation_history');
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      return {};
    }
  });
  const [candidateRotationOffsets, setCandidateRotationOffsets] = useState({});
  const [proactiveScheduleActive, setProactiveScheduleActive] = useState(false);
  const [proactiveRosterList, setProactiveRosterList] = useState([]);
  const [simulatingSurge, setSimulatingSurge] = useState(false);
  const [simulatingSurgeStation, setSimulatingSurgeStation] = useState(null);
  const [showSurgeModal, setShowSurgeModal] = useState(false);
  const [dismissedSurgeStations, setDismissedSurgeStations] = useState(new Set());
  const [stationSurgeFulfillment, setStationSurgeFulfillment] = useState({}); // { [stationName]: { active: bool, chefName, fromStation, targetStation, reassignedAt, initialCompletedIds: [], fulfilledCount: 0, targetCount: 2, stabilized: bool } }
  const [stabilizedStations, setStabilizedStations] = useState(new Set()); // Set of station names whose workload normalized & returned to normal
  const [showStationSurgeMenu, setShowStationSurgeMenu] = useState(false);
  const [workloadAnalytics, setWorkloadAnalytics] = useState(null);
  const [analyticsViewTab, setAnalyticsViewTab] = useState('daily'); // 'daily' | 'weekly' | 'summary'
  const [stationShiftFilter, setStationShiftFilter] = useState({}); // { [stationName]: 'all' | 'morning' | 'afternoon' | 'night' }

  // --- 3-Day Demand-Driven Staff Allocation State ---
  const [selected3DayTab, setSelected3DayTab] = useState('today'); // 'today' | 'tomorrow' | 'day_after'
  const [demandForecastData, setDemandForecastData] = useState(null);
  const [demandItemSearch, setDemandItemSearch] = useState('');
  const [demandStationFilter, setDemandStationFilter] = useState('all');
  const [showItemPrepTable, setShowItemPrepTable] = useState(true);
  const [expandedChefStations, setExpandedChefStations] = useState({
    Seafood: true,
    Pizza: true,
    'Cold Salad': true,
    Dessert: true,
    Beverages: true
  });
  const [currentLiveDate, setCurrentLiveDate] = useState(() => new Date());

  // Periodically refresh real-time calendar date every 30 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentLiveDate(new Date());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  // --- Staff Sub-Tab State & Admin Onboarding State ---
  const [staffSubTab, setStaffSubTab] = useState('directory'); // 'directory' | 'onboard'
  const [adminStaffView, setAdminStaffView] = useState('onboard'); // 'onboard' | 'matrix'

  // Restrict non-admin users to directory view only
  useEffect(() => {
    if (!isAdmin && staffSubTab !== 'directory') {
      setStaffSubTab('directory');
    }
  }, [isAdmin, staffSubTab]);
  const [isSubmittingStaff, setIsSubmittingStaff] = useState(false);
  const [lastAddedStaff, setLastAddedStaff] = useState(null);
  const [newStaffForm, setNewStaffForm] = useState({
    emp_id: '',
    name: '',
    role: 'Chef de Partie (Level 3)',
    base_station: 'Seafood',
    shift: '07:00 AM - 04:00 PM',
    hot_kitchen: 4,
    grill_station: 3,
    cold_salad: 3,
    pizza_station: 3,
    fryer_station: 3,
    skill_gap: 'Cold Salad Presentation & Fast Dressing Emulsions',
    training_recommendation: 'Cold Chain Hygiene & Fast Garde Manger Dressing Emulsions',
    career_progression: 'Target: Line Specialist Track (72% Milestones Complete)',
    contact_phone: '+94 77 123 4567',
    join_date: new Date().toISOString().split('T')[0]
  });

  // --- Admin Staff Update Profile & Delete Modal State ---
  const [editingStaff, setEditingStaff] = useState(null);
  const [editStaffForm, setEditStaffForm] = useState({
    emp_id: '',
    name: '',
    role: 'Chef de Partie (Level 3)',
    base_station: 'Seafood',
    shift: '07:00 AM - 04:00 PM',
    hot_kitchen: 4,
    grill_station: 3,
    cold_salad: 3,
    pizza_station: 3,
    fryer_station: 3,
    skill_gap: '',
    training_recommendation: '',
    career_progression: '',
    contact_phone: ''
  });
  const [isUpdatingStaff, setIsUpdatingStaff] = useState(false);
  const [deletingStaff, setDeletingStaff] = useState(null);
  const [isDeletingStaff, setIsDeletingStaff] = useState(false);

  const fetchLiveOrders = async () => {
    try {
      setOrdersLoading(true);
      const res = await axios.get("http://localhost:8000/api/orders");
      if (res?.data?.orders) {
        setLiveOrders(res.data.orders);
        setLastOrderSyncTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      }

      try {
        const trendsRes = await axios.get("http://localhost:8000/api/kitchen/workload-analytics-trends");
        if (trendsRes?.data?.success) {
          setWorkloadAnalytics(trendsRes.data);
        }
      } catch (tErr) { }

      try {
        const upskillRes = await axios.get("http://localhost:8000/api/kitchen/upskilling-recommendations");
        if (upskillRes?.data && Array.isArray(upskillRes.data)) {
          setUpskillingData(upskillRes.data);
        }
      } catch (uErr) {
        // silent fallback
      }
      try {
        const demandRes = await axios.get("http://localhost:8000/api/demand/forecasts");
        if (demandRes?.data) {
          setDemandForecastData(demandRes.data);
        }
      } catch (dErr) { }
      try {
        const metricsRes = await axios.get("http://localhost:8000/api/kitchen/metrics");
        if (metricsRes?.data) {
          setData(prev => {
            if (!prev) return metricsRes.data;
            const reallocatedMap = new Map();
            if (prev.staff) {
              prev.staff.forEach(s => {
                if (s.isReallocated) {
                  reallocatedMap.set(s.id || s.name, s);
                }
              });
            }
            const incomingStaff = (metricsRes.data.staff && metricsRes.data.staff.length > 0)
              ? metricsRes.data.staff
              : (prev.staff && prev.staff.length > 0 ? prev.staff : DEFAULT_STAFF_30);
            const mergedStaff = incomingStaff.map(s => {
              const match = reallocatedMap.get(s.id) || reallocatedMap.get(s.name);
              return match ? { ...s, ...match } : s;
            });
            return {
              ...metricsRes.data,
              staff: mergedStaff
            };
          });
        }
      } catch (mErr) { }
    } catch (err) {
      console.warn("Could not fetch live orders from /api/orders:", err);
    } finally {
      setOrdersLoading(false);
    }
  };

  const handleRefreshTickets = async () => {
    try {
      setOrdersLoading(true);
      // Dismiss completed orders on backend
      try {
        await axios.post("http://localhost:8000/api/orders/clear-completed");
      } catch (postErr) {
        console.warn("Could not post to /api/orders/clear-completed:", postErr);
      }

      // Collect all currently completed orders to clear them immediately from KDS view
      const completedIds = liveOrders.filter(o => o.status === 'completed').map(o => o.id);
      if (completedIds.length > 0) {
        setClearedCompletedIds(prev => {
          const updated = new Set([...prev, ...completedIds]);
          try {
            localStorage.setItem('kds_cleared_completed_orders', JSON.stringify(Array.from(updated)));
          } catch (e) { }
          return updated;
        });
      }

      // Fetch fresh orders
      const res = await axios.get("http://localhost:8000/api/orders");
      if (res?.data?.orders) {
        setLiveOrders(res.data.orders);
        setLastOrderSyncTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      }
      setDismissedToast("✅ Tickets refreshed — Completed orders cleared from KDS.");
      setTimeout(() => setDismissedToast(""), 3500);
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error("Error refreshing tickets:", err);
    } finally {
      setOrdersLoading(false);
    }
  };

  // Real-Time Today Order Intake & Meal Period Aggregation (Updates Reactively on Incoming Orders)
  const todayMealStats = useMemo(() => {
    const now = new Date();
    const curHour = now.getHours();
    const curMin = now.getMinutes();
    const curTime = curHour + curMin / 60;
    const todayDateStr = now.toISOString().slice(0, 10); // "YYYY-MM-DD"

    const activeShift = curTime < 11.5 ? 'morning' : (curTime < 16.5 ? 'afternoon' : 'evening');

    const morningOrders = [];
    const afternoonOrders = [];
    const eveningOrders = [];

    (liveOrders || []).forEach(o => {
      // 1. Date check if order has explicit date
      if (o.created_date && o.created_date !== todayDateStr) {
        return; // Skip orders from other days
      }

      // 2. Parse time
      let t = null;
      const timeStr = String(o.created_at || o.timestamp || "").trim();
      if (timeStr) {
        if (timeStr.includes("T") || (timeStr.includes("-") && timeStr.includes(":"))) {
          const d = new Date(timeStr);
          if (!isNaN(d.getTime())) {
            const ordDateStr = d.toISOString().slice(0, 10);
            if (ordDateStr !== todayDateStr) return;
            t = d.getHours() + d.getMinutes() / 60;
          }
        }
        if (t === null) {
          const match = timeStr.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
          if (match) {
            let h = parseInt(match[1], 10);
            const m = parseInt(match[2], 10) || 0;
            const meridiem = match[3] ? match[3].toUpperCase() : null;
            if (meridiem === 'PM' && h < 12) h += 12;
            if (meridiem === 'AM' && h === 12) h = 0;
            t = h + m / 60;
          }
        }
      }

      // If no valid time string, assume it's a live incoming order right now
      const orderTime = (t !== null && !isNaN(t)) ? t : curTime;

      // Filter into shifts based on sequential progression of the day
      // An upcoming shift that hasn't started yet CANNOT have orders yet
      if (orderTime < 11.5) {
        // Morning shift (06:00 – 11:30)
        if (orderTime >= 5.5 && (curTime >= 11.5 || orderTime <= curTime + 0.1)) {
          morningOrders.push(o);
        }
      } else if (orderTime < 16.5) {
        // Afternoon shift (11:30 – 16:30)
        // Only valid if afternoon has started or completed
        if (curTime >= 11.5 && (curTime >= 16.5 || orderTime <= curTime + 0.1)) {
          afternoonOrders.push(o);
        }
      } else {
        // Evening shift (16:30 – 23:00)
        // Only valid if evening has started
        if (curTime >= 16.5 && orderTime <= curTime + 0.1) {
          eveningOrders.push(o);
        }
      }
    });

    const countDishes = (ordersList) => {
      return ordersList.reduce((sum, order) => {
        const items = Array.isArray(order.items) ? order.items : [];
        const orderDishes = items.reduce((iSum, it) => iSum + (parseInt(it.quantity, 10) || 1), 0);
        return sum + (orderDishes > 0 ? orderDishes : 1);
      }, 0);
    };

    const extractTopDishes = (ordersList, fallbackText) => {
      const counts = {};
      ordersList.forEach(order => {
        const items = Array.isArray(order.items) ? order.items : [];
        items.forEach(it => {
          const name = it.name || it.item_name;
          if (name) {
            counts[name] = (counts[name] || 0) + (parseInt(it.quantity, 10) || 1);
          }
        });
      });
      const sorted = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
      if (sorted.length > 0) {
        return sorted.slice(0, 3).join(", ");
      }
      return fallbackText;
    };

    const morningDishes = countDishes(morningOrders);
    const afternoonDishes = countDishes(afternoonOrders);
    const eveningDishes = countDishes(eveningOrders);

    const totalDishesToday = morningDishes + afternoonDishes + eveningDishes;

    const predictedDishesToday = workloadAnalytics?.predicted_daily_orders?.[0]?.predicted_kitchen_dishes || 84;
    const dishProgressPct = totalDishesToday > 0 ? Math.min(100, Math.round((totalDishesToday / predictedDishesToday) * 100)) : 0;

    return {
      totalDishesToday,
      predictedDishesToday,
      dishProgressPct,
      activeShift,
      liveTicketsCount: liveOrders.length,
      periods: [
        {
          key: 'morning',
          name: 'Morning',
          shiftLabel: 'Breakfast Shift',
          timeRange: '06:00 – 11:30',
          dishes: morningDishes,
          status: curTime >= 11.5 ? 'Completed' : 'Active Now',
          isCurrent: activeShift === 'morning',
          icon: '🌅',
          popularItems: extractTopDishes(morningOrders, 'Fresh Berry Smoothie Bowl, Belgian Waffle')
        },
        {
          key: 'afternoon',
          name: 'Afternoon/Lunch',
          shiftLabel: 'Lunch Rush Peak',
          timeRange: '11:30 – 16:30',
          dishes: afternoonDishes,
          status: curTime >= 16.5 ? 'Completed' : (curTime >= 11.5 ? 'Active Now' : 'Upcoming'),
          isCurrent: activeShift === 'afternoon',
          icon: '☀️',
          popularItems: extractTopDishes(afternoonOrders, 'Chicken Kottu Roti, Salmon Steak, Garden Salad')
        },
        {
          key: 'evening',
          name: 'Evening/Night',
          shiftLabel: 'Dinner & Late Service',
          timeRange: '16:30 – 23:00',
          dishes: eveningDishes,
          status: curTime >= 16.5 ? 'Active Now' : 'Upcoming',
          isCurrent: activeShift === 'evening',
          icon: '🌙',
          popularItems: extractTopDishes(eveningOrders, 'Prime Beef Sirloin, Woodfired Pizza, Calamari')
        }
      ]
    };
  }, [liveOrders, workloadAnalytics]);

  const handleSimulateQuickOrder = async () => {
    try {
      const res = await axios.post("http://localhost:8000/api/kitchen/simulate-quick-order");
      if (res?.data?.success) {
        setDismissedToast(`⚡ Live incoming order #${res.data.order?.order_number} received (${res.data.order?.items?.[0]?.name})! Real-time intake updated.`);
        setTimeout(() => setDismissedToast(""), 4000);
        await fetchLiveOrders();
      }
    } catch (e) {
      const fallbackDishes = [
        { name: "Artisan Wood-Fired Margherita Pizza", station: "Pizza", price: 1850 },
        { name: "Grilled Atlantic Salmon Steak", station: "Seafood", price: 2850 },
        { name: "Artisan Garden Harvest Salad", station: "Cold Salad", price: 980 },
        { name: "Belgian Berry & Banana Waffle", station: "Dessert", price: 1150 },
        { name: "Fresh Berry Smoothie Bowl", station: "Beverages", price: 850 }
      ];
      const pick = fallbackDishes[Date.now() % fallbackDishes.length];
      setLiveOrders(prev => [
        {
          id: `ORD-${Date.now().toString().slice(-4)}`,
          order_number: prev.length + 85,
          table_no: `Table 0${(prev.length % 8) + 1}`,
          order_type: "Dine-In",
          station_name: pick.station,
          items: [{ menu_id: "sim-quick", name: pick.name, quantity: 1, unit_price: pick.price }],
          total_amount_lkr: pick.price,
          status: "in_prep",
          created_at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          target_prep_mins: 8
        },
        ...prev
      ]);
      setDismissedToast(`⚡ Live incoming order received (${pick.name} - ${pick.station})! Real-time intake updated.`);
      setTimeout(() => setDismissedToast(""), 3500);
    }
  };

  // filteredStaffList is computed below after staffTodayStationMap so all 30 CSV staff map cleanly across all 5 dashboard stations

  const handleApplyProactiveSchedule = async () => {
    try {
      const res = await axios.post("http://localhost:8000/api/kitchen/schedule/proactive");
      if (res?.data?.success) {
        setProactiveScheduleActive(true);
        if (res.data.proactive_roster) setProactiveRosterList(res.data.proactive_roster);
        setDismissedToast("✅ Proactive peak-hour staffing successfully applied across all rush intervals!");
        setTimeout(() => setDismissedToast(""), 4000);
      }
    } catch (err) {
      setProactiveScheduleActive(true);
      setDismissedToast("✅ Proactive peak-hour staffing applied locally.");
      setTimeout(() => setDismissedToast(""), 4000);
    }
  };

  const handleResetProactiveSchedule = async () => {
    try {
      await axios.post("http://localhost:8000/api/kitchen/schedule/reset");
    } catch (e) { }
    setProactiveScheduleActive(false);
    setProactiveRosterList([]);
    setDismissedToast("✅ Roster reset to standard kitchen shift allocation.");
    setTimeout(() => setDismissedToast(""), 3500);
  };

  const computeDerivedStaffMetrics = (scores, role, baseStation) => {
    const avg = ((Number(scores.hot_kitchen) || 3) +
      (Number(scores.grill_station) || 3) +
      (Number(scores.cold_salad) || 3) +
      (Number(scores.pizza_station) || 3) +
      (Number(scores.fryer_station) || 3)) / 5.0;
    const eff = Math.min(98, Math.max(55, Math.round(avg * 17.5 + 11.0)));

    const stationKeys = ['hot_kitchen', 'grill_station', 'cold_salad', 'pizza_station', 'fryer_station'];
    const minKey = stationKeys.reduce((min, k) => (Number(scores[k]) || 3) < (Number(scores[min]) || 3) ? k : min, stationKeys[0]);

    const gapMap = {
      hot_kitchen: {
        gap: "High-Heat Saute & Fast Wok Stir-Fry Control",
        training: "High-Volume Stir-Fry Optimization & Saucier Temperature Control",
        progression: "Target: Line Specialist Track (72% Milestones Complete)"
      },
      grill_station: {
        gap: "HACCP Core Seafood & Meat Temperature Monitoring",
        training: "Seafood Freshness Grading & Quick-Sear Precision Techniques",
        progression: "Target: Grill Master Track (74% Milestones Complete)"
      },
      cold_salad: {
        gap: "Cold Salad Presentation & Fast Dressing Emulsions",
        training: "Cold Chain Hygiene & Fast Garde Manger Dressing Emulsions",
        progression: "Target: Pantry Operations Specialist (70% Milestones Complete)"
      },
      pizza_station: {
        gap: "Wood-Fired Pizza Deck Oven Proofing & Stretch Pacing",
        training: "Wood-Fired Pizza Deck Oven Management & Crust Proofing",
        progression: "Target: Head of Pizza Track (75% Milestones Complete)"
      },
      fryer_station: {
        gap: "Deep Fryer Temperature Recovery & Oil Filtration",
        training: "Foundation Deep Fryer Safety & Continuous Oil Filtering",
        progression: "Target: Fryer Line Lead Track (68% Milestones Complete)"
      }
    };

    let prog = gapMap[minKey]?.progression || "Station Line Lead Track";
    if (role && (role.includes("Head") || role.includes("Level 5"))) {
      prog = "Executive Chef Certification (92% Milestones Complete)";
    } else if (role && (role.includes("Sous") || role.includes("Level 4"))) {
      prog = "Ready for Head Chef Promotion (86% Milestones Complete)";
    } else if (role && role.includes("Trainee")) {
      prog = "Apprentice Onboarding & Basics (35% Completed)";
    }

    return {
      efficiency: eff,
      speedScore: `${Math.min(5.0, Math.round((avg * 0.85 + 0.65) * 10) / 10).toFixed(1)} / 5.0`,
      derivedGap: gapMap[minKey]?.gap || "Line Cooking Fundamentals",
      derivedTraining: gapMap[minKey]?.training || "Enrolled in Foundation Line Cook Safety",
      derivedProgression: prog
    };
  };

  const handleStaffRatingChange = (stationKey, newRating) => {
    setNewStaffForm(prev => {
      const updatedScores = {
        ...prev,
        [stationKey]: newRating
      };
      const derived = computeDerivedStaffMetrics(updatedScores, prev.role, prev.base_station);
      return {
        ...updatedScores,
        skill_gap: derived.derivedGap,
        training_recommendation: derived.derivedTraining,
        career_progression: derived.derivedProgression
      };
    });
  };

  const handlePrefillSampleStaff = (customSample) => {
    const samples = [
      {
        name: "Chef Nuwan Bandara",
        role: "Chef de Partie (Level 3)",
        base_station: "Hot Kitchen",
        shift: "07:00 AM - 04:00 PM",
        hot_kitchen: 5,
        grill_station: 4,
        cold_salad: 2,
        pizza_station: 3,
        fryer_station: 4,
        contact_phone: "+94 77 482 9102"
      },
      {
        name: "Chef Sandun Wickrema",
        role: "Station Line Specialist (Level 3)",
        base_station: "Dessert",
        shift: "11:00 AM - 08:00 PM",
        hot_kitchen: 4,
        grill_station: 5,
        cold_salad: 3,
        pizza_station: 2,
        fryer_station: 4,
        contact_phone: "+94 71 839 2011"
      },
      {
        name: "Chef Dilshan Jayawardena",
        role: "Chef de Partie (Level 3)",
        base_station: "Pizza",
        shift: "11:00 AM - 08:00 PM",
        hot_kitchen: 3,
        grill_station: 2,
        cold_salad: 4,
        pizza_station: 5,
        fryer_station: 3,
        contact_phone: "+94 76 991 3840"
      },
      {
        name: "Chef Malsha Weerasinghe",
        role: "Demi Chef de Partie (Level 3)",
        base_station: "Cold Salad",
        shift: "07:00 AM - 04:00 PM",
        hot_kitchen: 3,
        grill_station: 2,
        cold_salad: 5,
        pizza_station: 3,
        fryer_station: 2,
        contact_phone: "+94 72 314 8890"
      }
    ];

    const pick = customSample || samples[Math.floor(Math.random() * samples.length)];
    const derived = computeDerivedStaffMetrics(pick, pick.role, pick.base_station);
    const nextNum = (data?.staff?.length || 30) + 1;
    const generatedId = `EMP${nextNum < 10 ? '0' + nextNum : nextNum}`;

    setNewStaffForm({
      ...pick,
      emp_id: generatedId,
      skill_gap: derived.derivedGap,
      training_recommendation: derived.derivedTraining,
      career_progression: derived.derivedProgression,
      join_date: new Date().toISOString().split('T')[0]
    });

    setDismissedToast(`⚡ Sample chef profile prefilled for ${pick.name}!`);
    setTimeout(() => setDismissedToast(""), 3500);
  };

  const handleResetStaffForm = () => {
    const nextNum = (data?.staff?.length || 30) + 1;
    setNewStaffForm({
      emp_id: `EMP${nextNum < 10 ? '0' + nextNum : nextNum}`,
      name: '',
      role: 'Chef de Partie (Level 3)',
      base_station: 'Seafood',
      shift: '07:00 AM - 04:00 PM',
      hot_kitchen: 4,
      grill_station: 3,
      cold_salad: 3,
      pizza_station: 3,
      fryer_station: 3,
      skill_gap: 'Cold Salad Presentation & Fast Dressing Emulsions',
      training_recommendation: 'Cold Chain Hygiene & Fast Garde Manger Dressing Emulsions',
      career_progression: 'Target: Line Specialist Track (72% Milestones Complete)',
      contact_phone: '',
      join_date: new Date().toISOString().split('T')[0]
    });
  };

  // Smart Role-Based Star Rating Presets aligned with 5 KDS Stations
  const getSmartStarPreset = (role = "", baseStation = "Seafood") => {
    const rl = String(role || "").toLowerCase();
    const stColMap = {
      "Seafood": "hot_kitchen",
      "Dessert": "grill_station",
      "Cold Salad": "cold_salad",
      "Pizza": "pizza_station",
      "Beverages": "fryer_station"
    };
    const homeCol = stColMap[baseStation] || "hot_kitchen";
    let stars = { hot_kitchen: 2, grill_station: 2, cold_salad: 2, pizza_station: 2, fryer_station: 2 };

    if (rl.includes("executive chef") || rl.includes("head chef")) {
      stars = { hot_kitchen: 4, grill_station: 4, cold_salad: 4, pizza_station: 4, fryer_station: 4 };
      stars[homeCol] = 5;
    } else if (rl.includes("sous chef")) {
      stars = { hot_kitchen: 4, grill_station: 4, cold_salad: 3, pizza_station: 4, fryer_station: 4 };
      stars[homeCol] = 5;
    } else if (rl.includes("float")) {
      stars = { hot_kitchen: 4, grill_station: 4, cold_salad: 4, pizza_station: 4, fryer_station: 4 };
    } else if (rl.includes("lead") || rl.includes("specialist")) {
      stars = { hot_kitchen: 3, grill_station: 3, cold_salad: 3, pizza_station: 3, fryer_station: 3 };
      stars[homeCol] = 5;
    } else if (rl.includes("cdp") || rl.includes("chef de partie")) {
      stars = { hot_kitchen: 2, grill_station: 2, cold_salad: 2, pizza_station: 2, fryer_station: 2 };
      stars[homeCol] = 4;
    } else if (rl.includes("commis i") && !rl.includes("commis ii") && !rl.includes("commis iii")) {
      stars = { hot_kitchen: 2, grill_station: 2, cold_salad: 2, pizza_station: 2, fryer_station: 2 };
      stars[homeCol] = 3;
    } else if (rl.includes("commis ii") || rl.includes("commis iii")) {
      stars = { hot_kitchen: 2, grill_station: 2, cold_salad: 2, pizza_station: 2, fryer_station: 2 };
      stars[homeCol] = 3;
    } else if (rl.includes("trainee") || rl.includes("apprentice")) {
      stars = { hot_kitchen: 1, grill_station: 1, cold_salad: 1, pizza_station: 1, fryer_station: 1 };
      stars[homeCol] = 2;
    } else {
      stars[homeCol] = 4;
    }
    return stars;
  };

  // Real-Time Tiered T-Shaped Auto-Classification for New Staff Onboarding Preview & Submission
  const liveNewStaffTShaped = useMemo(() => {
    const role = String(newStaffForm.role || "Chef de Partie (Level 3)");
    const name = String(newStaffForm.name || "");
    const combined = `${name} ${role}`.toLowerCase();
    const homeStation = newStaffForm.base_station || "Seafood";
    const stColMap = {
      "Seafood": "hot_kitchen",
      "Dessert": "grill_station",
      "Cold Salad": "cold_salad",
      "Pizza": "pizza_station",
      "Beverages": "fryer_station"
    };
    const backupMap = {
      "Seafood": "Pizza",
      "Dessert": "Cold Salad",
      "Cold Salad": "Beverages",
      "Pizza": "Seafood",
      "Beverages": "Cold Salad"
    };
    const mentorMap = {
      "Seafood": "Chef Kamal (Head Chef)",
      "Dessert": "Chef Samantha (Pastry & Dessert Lead)",
      "Cold Salad": "Chef Priyantha (Pantry In-Charge)",
      "Pizza": "Chef Amara (Pizza Lead)",
      "Beverages": "Chef Sunil (Beverage & Bar Lead)"
    };
    const homeCol = stColMap[homeStation] || "hot_kitchen";
    const backupStation = backupMap[homeStation] || "Pizza";
    const backupCol = stColMap[backupStation] || "pizza_station";
    const homeScore = Number(newStaffForm[homeCol] || 3);
    const backupScore = Number(newStaffForm[backupCol] || 2);
    const avgScore = (
      Number(newStaffForm.hot_kitchen || 3) +
      Number(newStaffForm.grill_station || 3) +
      Number(newStaffForm.cold_salad || 3) +
      Number(newStaffForm.pizza_station || 3) +
      Number(newStaffForm.fryer_station || 3)
    ) / 5.0;

    let tier = "mid_level";
    let tierLabel = "Mid-Level Specialist";
    let tierDot = "bg-emerald-500";
    let surgeRule = "Priority #2 Backup";
    let mentor = mentorMap[homeStation] || "Chef Kamal (Head Chef)";
    let focusLabel = "Skill Focus";
    let focusText = "";
    let trainingLabel = "Auto Training Pathway";
    let trainingText = "";
    let careerText = `Target: ${homeStation} Specialist Track`;

    if (combined.includes("float")) {
      tier = "float_specialist";
      tierLabel = "Float Specialist";
      tierDot = "bg-sky-500";
      surgeRule = "Priority #1 Surge Pool";
      focusText = `Multi-Station Surge Balancing (Avg ${avgScore.toFixed(1)}★ Across 5 Bays)`;
      trainingText = "Rapid Cross-Bay Surge Switching & Peak-Hour Line Balancing";
      careerText = "Senior Float & Multi-Station Lead Track (82% Milestones)";
    } else if (/(executive chef|head chef|sous chef|lead|in-charge)/i.test(combined)) {
      tier = "senior_lead";
      tierLabel = /(executive|head|sous)/i.test(combined) ? "Executive Lead" : "Station Lead";
      tierDot = "bg-amber-500";
      surgeRule = "Protected Leadership";
      mentor = "Self-Directed (Station Mentor)";
      focusLabel = "Leadership Focus";
      focusText = `${homeStation} Mastery (${homeScore}★) — Operations & QA Leadership`;
      trainingLabel = "Mentorship Role";
      trainingText = `Station Mentor for ${homeStation} — No Basic Training Required`;
      careerText = "Executive Kitchen Leadership Track (90% Milestones)";
    } else if (/(trainee|apprentice|commis ii|commis iii)/i.test(combined)) {
      tier = "junior_trainee";
      tierLabel = "Junior / Trainee";
      tierDot = "bg-purple-500";
      surgeRule = "Protected (Home Foundation)";
      focusText = `${homeStation} Foundation (${homeScore}★ → 4★ Target)`;
      trainingText = homeScore <= 2
        ? `Supervised ${homeStation} Apprenticeship (2–3 Months)`
        : `${homeStation} Home Mastery Course (3–4 Weeks)`;
      careerText = "Apprentice Onboarding & Station Foundation (35% Completed)";
    } else {
      if (homeScore < 4) {
        focusText = `${homeStation} Mastery (${homeScore}★ → 4★)`;
        trainingText = `${homeStation} Targeted Mastery Course (4 Weeks)`;
      } else if (backupScore < 4) {
        focusText = `T-Shaped Backup Readiness (${backupStation} ${backupScore}★ → 4★)`;
        trainingText = `${backupStation} Cross-Station Backup Training (14 Days)`;
      } else {
        focusText = `${homeStation} & ${backupStation} Peak-Rush Speed Optimization`;
        trainingText = `Senior Line Specialist & Surge Backup Readiness`;
      }
      careerText = `Target: ${homeStation} Line Specialist Track (72% Milestones)`;
    }

    return {
      tier,
      tierLabel,
      tierDot,
      surgeRule,
      homeStation,
      backupStation: tier === "mid_level" ? backupStation : (tier === "float_specialist" ? "All 5 Stations" : "Home Only"),
      mentor,
      focusLabel,
      focusText,
      trainingLabel,
      trainingText,
      careerText,
      speedScore: Math.min(5.0, avgScore * 0.85 + 0.65).toFixed(1)
    };
  }, [newStaffForm]);

  const handleRegisterStaff = async (e) => {
    if (e) e.preventDefault();
    if (!newStaffForm.name.trim()) {
      setDismissedToast("⚠️ Please enter the chef's full name to register.");
      setTimeout(() => setDismissedToast(""), 3500);
      return;
    }

    setIsSubmittingStaff(true);
    try {
      const payload = {
        emp_id: newStaffForm.emp_id.trim() || undefined,
        name: newStaffForm.name.trim(),
        role: newStaffForm.role,
        base_station: newStaffForm.base_station,
        shift: newStaffForm.shift,
        hot_kitchen: Number(newStaffForm.hot_kitchen),
        grill_station: Number(newStaffForm.grill_station),
        cold_salad: Number(newStaffForm.cold_salad),
        pizza_station: Number(newStaffForm.pizza_station),
        fryer_station: Number(newStaffForm.fryer_station),
        skill_gap: liveNewStaffTShaped.focusText,
        training_recommendation: liveNewStaffTShaped.trainingText,
        career_progression: liveNewStaffTShaped.careerText,
        contact_phone: newStaffForm.contact_phone
      };

      const res = await axios.post("http://localhost:8000/api/kitchen/staff", payload);
      if (res?.data?.status === 'success' && res.data.staff_member) {
        const newMember = res.data.staff_member;
        setLastAddedStaff(newMember);

        // Update state in data so that Directory, Roster Matrix, and Filters instantly update
        setData(prev => {
          if (!prev) return prev;
          const currStaff = prev.staff || [];
          return {
            ...prev,
            staff: [...currStaff.filter(s => (s.id !== newMember.id && s.emp_id !== newMember.emp_id)), newMember]
          };
        });

        // Also refresh upskilling data from backend if needed
        try {
          const upRes = await axios.get("http://localhost:8000/api/kitchen/upskilling-recommendations");
          if (upRes?.data && Array.isArray(upRes.data)) {
            setUpskillingData(upRes.data);
          }
        } catch (uErr) { }

        const creds = res.data.credentials || null;
        if (creds) {
          setNewlyProvisionedCreds({
            ...creds,
            name: newMember.name,
            mode: 'onboarded'
          });
        }
        setDismissedToast(`${newMember.name} (${newMember.emp_id}) onboarded to ${newMember.assigned_station}.`);
        setTimeout(() => setDismissedToast(""), 5000);

        // Re-initialize the form for next entry
        const nextNum = (data?.staff?.length || 30) + 2;
        setNewStaffForm({
          emp_id: `EMP${nextNum < 10 ? '0' + nextNum : nextNum}`,
          name: '',
          role: 'Chef de Partie (Level 3)',
          base_station: 'Seafood',
          shift: '07:00 AM - 04:00 PM',
          hot_kitchen: 4,
          grill_station: 3,
          cold_salad: 3,
          pizza_station: 3,
          fryer_station: 3,
          skill_gap: 'Cold Salad Presentation & Fast Dressing Emulsions',
          training_recommendation: 'Cold Chain Hygiene & Fast Garde Manger Dressing Emulsions',
          career_progression: 'Target: Line Specialist Track (72% Milestones Complete)',
          contact_phone: '',
          join_date: new Date().toISOString().split('T')[0]
        });
      }
    } catch (err) {
      console.error("Staff registration failed:", err);
      setDismissedToast("❌ Failed to register staff member. Please check backend connection.");
      setTimeout(() => setDismissedToast(""), 4000);
    } finally {
      setIsSubmittingStaff(false);
    }
  };

  const handleOpenEditStaff = (staffMember) => {
    if (!staffMember) return;
    setEditingStaff(staffMember);
    setEditStaffForm({
      emp_id: staffMember.emp_id || staffMember.id || '',
      name: staffMember.name || '',
      role: staffMember.role || staffMember.skill_level || 'Chef de Partie (Level 3)',
      base_station: staffMember.base_station || staffMember.assigned_station?.split('(')[0]?.trim() || 'Hot Kitchen',
      shift: staffMember.shift || '07:00 AM - 04:00 PM',
      hot_kitchen: Number(staffMember.hot_kitchen || 3),
      grill_station: Number(staffMember.grill_station || 3),
      cold_salad: Number(staffMember.cold_salad || 3),
      pizza_station: Number(staffMember.pizza_station || 3),
      fryer_station: Number(staffMember.fryer_station || 3),
      skill_gap: staffMember.skill_gap || '',
      training_recommendation: staffMember.training_recommendation || '',
      career_progression: staffMember.career_progression || '',
      contact_phone: staffMember.contact_phone || ''
    });
  };

  const handleSaveEditStaff = async (e) => {
    if (e) e.preventDefault();
    if (!editingStaff) return;
    const targetId = editingStaff.emp_id || editingStaff.id;
    if (!editStaffForm.name.trim()) {
      setDismissedToast("⚠️ Staff member name cannot be blank.");
      setTimeout(() => setDismissedToast(""), 3500);
      return;
    }

    setIsUpdatingStaff(true);
    try {
      const payload = {
        name: editStaffForm.name.trim(),
        role: editStaffForm.role,
        base_station: editStaffForm.base_station,
        assigned_station: editStaffForm.base_station,
        shift: editStaffForm.shift,
        hot_kitchen: Number(editStaffForm.hot_kitchen),
        grill_station: Number(editStaffForm.grill_station),
        cold_salad: Number(editStaffForm.cold_salad),
        pizza_station: Number(editStaffForm.pizza_station),
        fryer_station: Number(editStaffForm.fryer_station),
        skill_gap: editStaffForm.skill_gap,
        training_recommendation: editStaffForm.training_recommendation,
        career_progression: editStaffForm.career_progression,
        contact_phone: editStaffForm.contact_phone
      };

      const res = await axios.put(`http://localhost:8000/api/kitchen/staff/${targetId}`, payload);
      const updated = res.data?.staff_member || { ...editingStaff, ...payload };

      setData(prev => {
        if (!prev) return prev;
        const updatedStaff = (prev.staff || []).map(s => {
          if ((s.emp_id && s.emp_id === targetId) || (s.id && s.id === targetId) || s.name === editingStaff.name) {
            return { ...s, ...updated };
          }
          return s;
        });
        return { ...prev, staff: updatedStaff };
      });

      setDismissedToast(`✅ Profile for ${updated.name || targetId} successfully updated!`);
      setTimeout(() => setDismissedToast(""), 4500);
      setEditingStaff(null);
    } catch (err) {
      console.error("Failed to update staff profile:", err);
      setDismissedToast("❌ Failed to update staff profile. Please try again.");
      setTimeout(() => setDismissedToast(""), 4000);
    } finally {
      setIsUpdatingStaff(false);
    }
  };

  const handleConfirmDeleteStaff = async () => {
    if (!deletingStaff) return;
    const targetId = deletingStaff.emp_id || deletingStaff.id;
    const targetName = deletingStaff.name || targetId;

    setIsDeletingStaff(true);
    try {
      await axios.delete(`http://localhost:8000/api/kitchen/staff/${targetId}`);

      setData(prev => {
        if (!prev) return prev;
        const filtered = (prev.staff || []).filter(s =>
          s.emp_id !== targetId && s.id !== targetId && s.name !== targetName
        );
        return { ...prev, staff: filtered };
      });

      setDismissedToast(`🗑️ ${targetName} (${targetId}) removed from kitchen workforce.`);
      setTimeout(() => setDismissedToast(""), 4500);
      setDeletingStaff(null);
    } catch (err) {
      console.error("Failed to delete staff member:", err);
      setDismissedToast("❌ Failed to remove staff member. Please check backend connection.");
      setTimeout(() => setDismissedToast(""), 4000);
    } finally {
      setIsDeletingStaff(false);
    }
  };

  const handleClearCompletedOrders = async () => {
    try {
      try {
        await axios.post("http://localhost:8000/api/orders/clear-completed");
      } catch (e) { }
      const completedIds = liveOrders.filter(o => o.status === 'completed').map(o => o.id);
      setClearedCompletedIds(prev => {
        const updated = new Set([...prev, ...completedIds]);
        try {
          localStorage.setItem('kds_cleared_completed_orders', JSON.stringify(Array.from(updated)));
        } catch (e) { }
        return updated;
      });
      setDismissedToast("✅ Completed orders cleared from KDS.");
      setTimeout(() => setDismissedToast(""), 3000);
      await fetchLiveOrders();
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error("Failed to clear completed orders:", err);
    }
  };

  // Auto-sync polling every 4 seconds + on refreshTrigger
  useEffect(() => {
    fetchLiveOrders();
    const interval = setInterval(fetchLiveOrders, 4000);
    return () => clearInterval(interval);
  }, [refreshTrigger]);

  // Periodic Firebase Realtime Database health-check poll
  useEffect(() => {
    const checkFirebase = async () => {
      try {
        const res = await axios.get("http://localhost:8000/api/firebase/status");
        if (res?.data) {
          setFirebaseStatus(res.data);
        }
      } catch (e) {
        setFirebaseStatus({ connected: false, status: 'disconnected' });
      }
    };
    checkFirebase();
    const fbInterval = setInterval(checkFirebase, 15000);
    return () => clearInterval(fbInterval);
  }, []);

  const getStationForDish = (dishName = "") => {
    const nl = (dishName || "").toLowerCase();
    if (nl.includes("pizza") || nl.includes("margherita") || nl.includes("calzone") || nl.includes("diavola") || nl.includes("pepperoni") || nl.includes("garlic pizza")) return "Pizza";
    const beverageKeywords = [
      "smoothie", "juice", "tea", "coke", "coca cola", "sprite", "fanta", "soda", "tonic", "water",
      "beverage", "coffee", "cofee", "cappuccino", "latte", "espresso", "americano", "flat white",
      "hot chocolate", "cold brew", "cola", "shake", "lassi", "drink", "quencher", "king coconut",
      "lemonade", "mocktail", "arrack", "wine", "prosecco", "vodka", "gin", "rum", "whisky", "whiskey", "tequila",
      "bacardi", "baileys", "cocktail", "mojito", "blue lagoon", "colada", "margarita", "daiquiri", "martini",
      "mai tai", "sunrise", "caipirinha", "cuba libre", "sex on the beach", "cosmopolitan", "bellini",
      "spritz", "sangria", "negroni", "whiskey sour", "long island", "bloody mary", "old fashioned", "manhattan", "shisha"
    ];
    if (beverageKeywords.some(k => nl.includes(k)) || (nl.includes("beer") && !nl.includes("battered"))) return "Beverages";
    if (nl.includes("salad") || nl.includes("sald") || nl.includes("greens") || nl.includes("avocado") || nl.includes("feta") || nl.includes("bowl") || nl.includes("fruit") || nl.includes("harvest")) return "Cold Salad";
    if (nl.includes("waffle") || nl.includes("dessert") || nl.includes("cake") || nl.includes("pastry") || nl.includes("ice cream") || nl.includes("pancake") || nl.includes("pan cake") || nl.includes("pudding") || nl.includes("panna cotta") || nl.includes("watalappan") || nl.includes("ice boat")) return "Dessert";
    // Seafood station covers seafood (salmon, cuttlefish, calamari, prawns, crab) as well as general line cooking
    return "Seafood";
  };

  const normalizeDashboardStation = (s) => {
    const sl = (s || "").toLowerCase();
    if (sl.includes("pizza")) return "Pizza";
    if (sl.includes("salad") || sl.includes("cold")) return "Cold Salad";
    if (sl.includes("dessert") || sl.includes("pastry") || sl.includes("waffle")) return "Dessert";
    if (sl.includes("beverage") || sl.includes("bar") || sl.includes("juice") || sl.includes("tea") || sl.includes("coffee") || sl.includes("drink") || sl.includes("cocktail") || sl.includes("liquor") || sl.includes("beer") || sl.includes("wine")) return "Beverages";
    if (sl.includes("seafood") || sl.includes("fish") || sl.includes("grill") || sl.includes("fryer") || sl.includes("hot") || sl.includes("wok") || sl.includes("main")) return "Seafood";
    return "Seafood";
  };

  const getTicketDisplayStation = (ord) => {
    if (!ord) return "Seafood";
    const itemStations = Array.from(
      new Set((ord.items || []).map(it => getStationForDish(it.name)).filter(Boolean))
    );
    if (itemStations.length > 0) return itemStations.join(" • ");
    return normalizeDashboardStation(ord.station_name);
  };

  const getStationsForOrder = (ord) => {
    if (!ord) return [];
    const stations = new Set();

    if (ord.station_name) {
      stations.add(normalizeDashboardStation(ord.station_name));
    }
    (ord.items || []).forEach(it => {
      const st = getStationForDish(it.name);
      if (st) stations.add(st);
    });
    return Array.from(stations);
  };

  const registerStationReassignment = (targetStation, chefName, fromStation) => {
    if (!targetStation) return;
    const cleanTarget = targetStation.replace(" (Reallocated via AI)", "").trim();
    const cleanChef = (chefName || "Chef").split('(')[0].trim();
    const cleanFrom = (fromStation || "Prep Station").replace(" (Reallocated via AI)", "").trim();

    // Snapshot existing completed order IDs for this station
    const existingCompleted = liveOrders
      .filter(o => o.status === 'completed' && getStationsForOrder(o).includes(cleanTarget))
      .map(o => o.id);

    setStationSurgeFulfillment(prev => ({
      ...prev,
      [cleanTarget]: {
        active: true,
        chefName: cleanChef,
        fromStation: cleanFrom,
        targetStation: cleanTarget,
        reassignedAt: Date.now(),
        initialCompletedIds: existingCompleted,
        fulfilledCount: 0,
        targetCount: 2,
        stabilized: false
      }
    }));

    // Remove from stabilized stations so fresh surge tracking begins
    setStabilizedStations(prev => {
      const next = new Set(prev);
      next.delete(cleanTarget);
      return next;
    });
  };

  const triggerStationStabilization = async (targetStation, tracker) => {
    const cleanStation = targetStation.replace(" (Reallocated via AI)", "").trim();
    const chefName = tracker?.chefName || "Assigned Cook";
    const fromStation = tracker?.fromStation || "Prep Station";

    // 1. Mark station as stabilized and active=false
    setStabilizedStations(prev => new Set([...prev, cleanStation]));
    setStationSurgeFulfillment(prev => ({
      ...prev,
      [cleanStation]: {
        ...prev[cleanStation],
        active: false,
        stabilized: true,
        fulfilledCount: Math.max(2, prev[cleanStation]?.fulfilledCount || 2)
      }
    }));

    // 2. Dismiss this station's pop-up alert in dismissedSurgeStations
    setDismissedSurgeStations(prev => new Set([...prev, cleanStation]));

    // 3. Remove directives targeting this station so the 'Reallocate' section/button disappears
    setDirectives(prev => prev.filter(d => d.targetStation !== cleanStation));
    setCustomSurges(prev => prev.filter(d => d.targetStation !== cleanStation));
    setResolvedDirectiveIds(prev => {
      const next = new Set(prev);
      directives.forEach(d => {
        if (d.targetStation === cleanStation || d.stationId === `station-${cleanStation}`) {
          next.add(d.id);
        }
      });
      return next;
    });

    // 4. Return station's card in "Workload & Station Capacity" to normal status
    setData(prev => {
      if (!prev) return prev;
      const updatedStations = (prev.stations || []).map(st => {
        if (st.name === cleanStation) {
          return {
            ...st,
            bottleneck_status: "Smooth Flow",
            load_level: Math.min(st.load_level || 30, 35),
            queue_length: Math.max(0, (st.queue_length || 2) - 2),
            action: `Optimal staffing restored — Workload normalized. ${chefName} returned to ${fromStation}.`,
            surge_alert: null
          };
        }
        return st;
      });

      // Revert staff back to original station
      const updatedStaff = (prev.staff || []).map(s => {
        if (s.name && (s.name.includes(chefName) || chefName.includes(s.name.split('(')[0].trim()))) {
          return {
            ...s,
            assigned_station: fromStation,
            isReallocated: false,
            reallocatedTo: undefined
          };
        }
        return s;
      });

      return {
        ...prev,
        stations: updatedStations,
        staff: updatedStaff
      };
    });

    // 5. Notify backend to normalize station workload & revert staff allocations
    try {
      await axios.post("http://localhost:8000/api/kitchen/normalize-station-workload", {
        station_name: cleanStation
      });
    } catch (apiErr) {
      console.warn("Could not post to /api/kitchen/normalize-station-workload:", apiErr);
    }

    // 6. Real-time toast confirmation
    setDismissedToast(`🎉 Station (${cleanStation}) Workload Normalized! 2 surge orders fulfilled & moved to Completed Orders. Pop-up alert dismissed & ${chefName} returned to ${fromStation}.`);
    setTimeout(() => setDismissedToast(""), 5000);
  };

  const handleFastFulfillStationOrder = async (targetStation) => {
    const cleanStation = targetStation.replace(" (Reallocated via AI)", "").trim();

    // Find an active order for this station in liveOrders
    const candidateOrder = liveOrders.find(o =>
      o.status !== 'completed' &&
      getStationsForOrder(o).includes(cleanStation)
    );

    if (candidateOrder) {
      await handleUpdateOrderStatus(candidateOrder.id, 'completed');
    } else {
      // If no active ticket exists for this station, generate and complete one
      const newCompId = `sim-comp-${cleanStation.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`;
      const cfg = stationSurgeConfigs.find(c => c.station === cleanStation) || stationSurgeConfigs[0];
      const newOrder = {
        id: newCompId,
        order_number: 950 + Math.floor(Math.random() * 40),
        table_no: `Table 0${Math.floor(Math.random() * 8) + 1}`,
        status: "completed",
        order_type: "Dine-In",
        station_name: cleanStation,
        created_at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        items: [{ name: cfg.defaultDish, quantity: 1, unit_price: 2400 }]
      };

      setLiveOrders(prev => [newOrder, ...prev]);

      const tracker = stationSurgeFulfillment[cleanStation];
      if (tracker && tracker.active && !tracker.stabilized) {
        const nextCount = (tracker.fulfilledCount || 0) + 1;
        setStationSurgeFulfillment(prev => ({
          ...prev,
          [cleanStation]: { ...prev[cleanStation], fulfilledCount: nextCount }
        }));
        if (nextCount >= (tracker.targetCount || 2)) {
          await triggerStationStabilization(cleanStation, tracker);
        }
      }
    }
  };

  const handleUpdateOrderStatus = async (orderId, newStatus, assignedStaff = null, markRework = false) => {
    try {
      const payload = { status: newStatus, mark_rework: markRework };
      if (assignedStaff) {
        payload.assigned_staff_id = assignedStaff.emp_id || assignedStaff.id;
        payload.assigned_staff_name = assignedStaff.name;
      }
      await axios.patch(`http://localhost:8000/api/orders/${orderId}/status`, payload);
      // If order had previously been cleared and was reopened or changed, ensure it's un-cleared
      if (clearedCompletedIds.has(orderId)) {
        setClearedCompletedIds(prev => {
          const nextSet = new Set(prev);
          nextSet.delete(orderId);
          try {
            localStorage.setItem('kds_cleared_completed_orders', JSON.stringify(Array.from(nextSet)));
          } catch (e) { }
          return nextSet;
        });
      }

      // Check if this fulfilled order belongs to any station tracking surge reassignment
      if (newStatus === 'completed') {
        const targetOrder = liveOrders.find(o => o.id === orderId);
        if (targetOrder) {
          const affectedStations = getStationsForOrder(targetOrder);
          affectedStations.forEach(stName => {
            const tracker = stationSurgeFulfillment[stName];
            if (tracker && tracker.active && !tracker.stabilized) {
              const nextCount = (tracker.fulfilledCount || 0) + 1;
              setStationSurgeFulfillment(prev => ({
                ...prev,
                [stName]: { ...prev[stName], fulfilledCount: nextCount }
              }));
              if (nextCount >= (tracker.targetCount || 2)) {
                triggerStationStabilization(stName, tracker);
              }
            }
          });
        }
      }

      const statusLabels = {
        'in_prep': 'Cooking Started',
        'ready': 'Marked Ready on Pass',
        'completed': 'Served to Customer'
      };
      setDismissedToast(`✅ Order #${orderId} status: ${statusLabels[newStatus] || newStatus}! Synced with Orders & POS.`);
      setTimeout(() => setDismissedToast(""), 4000);
      await fetchLiveOrders();
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error("Failed to update order status:", err);
    }
  };

  const handleFreeTable = async (tableNo) => {
    try {
      await axios.post(`http://localhost:8000/api/orders/tables/${encodeURIComponent(tableNo)}/free`);
      setDismissedToast(`✅ ${tableNo} is now cleared, sanitized & ready for new guests!`);
      setTimeout(() => setDismissedToast(""), 4000);
      await fetchLiveOrders();
      if (onRefresh) onRefresh();
    } catch (err) {
      console.error("Failed to free table:", err);
    }
  };

  const getStaffForStation = (station) => {
    switch (station) {
      case 'Seafood': return 'Chef Samantha (Lead Seafood Master)';
      case 'Pizza': return 'Chef Amara (Italian Pizza Lead)';
      case 'Cold Salad': return 'Chef Priyantha (Pantry & Salad In-Charge)';
      case 'Dessert': return 'Chef Nimal (Senior Pastry Chef)';
      case 'Beverages':
      default: return 'Beverage & Bar Counter';
    }
  };

  const stationSkillColumnMap = {
    "Seafood": "grill_station",
    "Pizza": "pizza_station",
    "Cold Salad": "cold_salad",
    "Dessert": "hot_kitchen",
    "Beverages": "cold_salad"
  };

  const getRecommendedCookForOrder = (order) => {
    const targetStation = getStationsForOrder(order)[0] || "Seafood";
    const skillColumn = stationSkillColumnMap[targetStation] || "grill_station";
    const candidates = (data?.staff || [])
      .filter(staff => {
        const staffId = staff.emp_id || staff.id;
        if (!staffId) return false;
        if (!staff.isReallocated) return true;
        return normalizeDashboardStation(staff.reallocatedTo || "") === targetStation;
      })
      .map(staff => {
        const skillScore = Number(staff[skillColumn]) || 0;
        const homeStation = normalizeDashboardStation(staff.base_station || staff.assigned_station || "");
        const activeAssignments = liveOrders.filter(ticket =>
          ticket.id !== order.id && ticket.status === 'in_prep' &&
          ((ticket.assigned_staff_id && String(ticket.assigned_staff_id) === String(staff.emp_id || staff.id)) ||
            (ticket.assigned_staff_name && ticket.assigned_staff_name === staff.name))
        ).length;
        const efficiency = staff.performance_metrics?.status === 'calculated' ? Number(staff.efficiency_rating) || 0 : 0;

        return {
          ...staff,
          stationSkillScore: skillScore,
          targetStation,
          recommendationScore: skillScore * 100 + (homeStation === targetStation ? 20 : 0) + efficiency / 10 - activeAssignments * 50
        };
      })
      .filter(staff => staff.stationSkillScore >= 3)
      .sort((a, b) => b.recommendationScore - a.recommendationScore);

    return candidates[0] || null;
  };

  // Dynamically classify staff shift into 'Morning' | 'Afternoon' | 'Night'
  const classifyStaffShift = (shiftStr = "") => {
    if (!shiftStr) return "Morning";
    const s = shiftStr.toLowerCase();

    if (s.includes("morning") || s.includes("breakfast")) return "Morning";
    if (s.includes("night") || s.includes("dinner") || s.includes("late") || s.includes("closing")) return "Night";
    if (s.includes("afternoon") || s.includes("lunch")) return "Afternoon";

    const match = shiftStr.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (match) {
      let hour = parseInt(match[1], 10);
      const meridiem = (match[3] || "").toUpperCase();
      if (meridiem === "PM" && hour < 12) hour += 12;
      if (meridiem === "AM" && hour === 12) hour = 0;

      if (hour >= 5 && hour < 10) return "Morning";
      if (hour >= 10 && hour < 15) return "Afternoon";
      return "Night";
    }

    if (s.startsWith("07:") || s.startsWith("08:") || s.startsWith("06:")) return "Morning";
    if (s.startsWith("10:") || s.startsWith("11:") || s.startsWith("12:") || s.startsWith("01:") || s.startsWith("02:")) return "Afternoon";
    return "Night";
  };

  // Dynamic station matching for staff members across all 5 dashboard stations (Seafood, Pizza, Cold Salad, Dessert, Beverages)
  const doesStaffBelongToStation = (staffMember, stationName) => {
    if (!staffMember || !stationName) return false;
    const st = stationName.toLowerCase();

    if (staffMember.isReallocated && staffMember.reallocatedTo) {
      return normalizeDashboardStation(staffMember.reallocatedTo).toLowerCase() === st;
    }

    const staffKey = String(staffMember.emp_id || staffMember.id || "");
    const allocatedStation = staffTodayStationMap.get(staffKey);
    if (allocatedStation) {
      return allocatedStation.toLowerCase() === st;
    }

    const currentAssigned = (staffMember.assigned_station || staffMember.base_station || "").toLowerCase();
    if (st.includes("hot") && (currentAssigned.includes("hot") || currentAssigned.includes("saute"))) return true;
    if (st.includes("grill") && currentAssigned.includes("grill")) return true;
    if (st.includes("salad") && (currentAssigned.includes("salad") || currentAssigned.includes("cold") || currentAssigned.includes("pantry"))) return true;
    if (st.includes("pizza") && (currentAssigned.includes("pizza") || currentAssigned.includes("deck") || currentAssigned.includes("italian"))) return true;
    if (st.includes("fryer") && (currentAssigned.includes("fryer") || currentAssigned.includes("fast food"))) return true;

    return normalizeDashboardStation(currentAssigned).toLowerCase() === st;
  };

  // Identify morning shift staff who are off-duty/free at night and qualified in this station
  const getOffDutyMorningStaffCandidates = (targetStationName, allStaffList = []) => {
    const staffList = allStaffList.length > 0 ? allStaffList : (data?.staff || []);
    const skillCol = stationSkillColumnMap[targetStationName] || "hot_kitchen";

    return staffList.filter(s => {
      // 1. Must have worked in the Morning shift (ends around 16:00/17:00, off-duty at night)
      const shiftCategory = classifyStaffShift(s.shift);
      if (shiftCategory !== "Morning") return false;

      // 2. Check if already called in to this station for night surge
      if (s.isReallocated && (s.reallocatedTo || "").toLowerCase() === targetStationName.toLowerCase()) {
        return false;
      }

      // 3. Must have good skill rating (>= 2 stars)
      const rating = Number(s[skillCol]) || 0;
      return rating >= 2;
    }).map(s => ({
      ...s,
      stationSkillRating: Number(s[skillCol]) || 3,
      cleanName: (s.name || "Chef").split('(')[0].trim()
    })).sort((a, b) => {
      if (b.stationSkillRating !== a.stationSkillRating) {
        return b.stationSkillRating - a.stationSkillRating;
      }
      return (Number(b.efficiency_rating) || 0) - (Number(a.efficiency_rating) || 0);
    });
  };

  // Assign an off-duty morning staff member to relieve a night workload surge
  const handleAssignOffDutyMorningStaff = async (staffCandidate, targetStationName) => {
    const staffName = staffCandidate.name || staffCandidate.cleanName;
    const cleanTo = targetStationName.replace(" (Reallocated via AI)", "").trim();

    registerStationReassignment(cleanTo, staffName, "Off-Duty Morning Shift");

    try {
      await axios.post("http://localhost:8000/api/kitchen/reallocate", {
        staff_name: staffName,
        chef_name: staffName,
        from_station: "Off-Duty (Morning Shift)",
        to_station: cleanTo,
        reason: `Night workload surge on-call relief for ${cleanTo} (${staffCandidate.stationSkillRating || 4}★ skill)`
      });
    } catch (apiErr) {
      console.warn("Backend reallocation call failed, applying client update:", apiErr);
    }

    setData(prev => {
      if (!prev) return prev;
      const updatedStaff = (prev.staff || []).map(s => {
        const match = s.id === staffCandidate.id || s.emp_id === staffCandidate.emp_id || s.name === staffName || s.name.includes(staffCandidate.cleanName);
        if (match) {
          return {
            ...s,
            assigned_station: `${cleanTo} (Reallocated via AI)`,
            isReallocated: true,
            reallocatedTo: cleanTo,
            isOffDutyNightSupport: true,
            originalShift: s.shift,
            originalStation: s.assigned_station || s.base_station || "Morning Shift"
          };
        }
        return s;
      });

      const updatedStations = (prev.stations || []).map(st => {
        if (st.name === cleanTo) {
          return {
            ...st,
            active_cooks: (st.active_cooks || 2) + 1,
            bottleneck_status: "Relieved — Off-Duty Morning Staff Assigned",
            action: `Night rush relief active — ${staffCandidate.cleanName} called in from morning shift (${staffCandidate.stationSkillRating || 4}★ skill)`
          };
        }
        return st;
      });

      return {
        ...prev,
        staff: updatedStaff,
        stations: updatedStations
      };
    });

    setDismissedToast(`🌙 Off-Duty Morning Staff Called In: ${staffCandidate.cleanName} (${staffCandidate.stationSkillRating || 4}★) assigned to ${cleanTo} to support night workload surge!`);
    setTimeout(() => setDismissedToast(""), 5000);
  };

  // Relieve off-duty morning staff member and return them to off-duty status
  const handleRelieveOffDutyMorningStaff = async (staffCandidate, targetStationName) => {
    const staffName = staffCandidate.name || staffCandidate.cleanName;
    const cleanTo = targetStationName.replace(" (Reallocated via AI)", "").trim();

    setData(prev => {
      if (!prev) return prev;
      const updatedStaff = (prev.staff || []).map(s => {
        const match = s.id === staffCandidate.id || s.emp_id === staffCandidate.emp_id || s.name === staffName || s.name.includes(staffCandidate.cleanName);
        if (match) {
          return {
            ...s,
            assigned_station: s.originalStation || s.base_station || "Hot Kitchen",
            isReallocated: false,
            reallocatedTo: undefined,
            isOffDutyNightSupport: false
          };
        }
        return s;
      });

      const updatedStations = (prev.stations || []).map(st => {
        if (st.name === cleanTo) {
          return {
            ...st,
            active_cooks: Math.max(1, (st.active_cooks || 2) - 1),
            action: "Shift normalized. Off-duty staff relieved."
          };
        }
        return st;
      });

      return {
        ...prev,
        staff: updatedStaff,
        stations: updatedStations
      };
    });

    setDismissedToast(`✅ ${staffCandidate.cleanName || 'Chef'} relieved and returned to off-duty status.`);
    setTimeout(() => setDismissedToast(""), 4000);
  };

  // Real-time automated observer: detects when 2 orders are fulfilled & moved to 'COMPLETED ORDERS' for reassigned stations
  useEffect(() => {
    Object.entries(stationSurgeFulfillment).forEach(([stName, tracker]) => {
      if (!tracker?.active || tracker?.stabilized) return;

      const completedOrdersForStation = liveOrders.filter(o =>
        o.status === 'completed' &&
        getStationsForOrder(o).includes(stName) &&
        !clearedCompletedIds.has(o.id)
      );

      const newlyCompleted = completedOrdersForStation.filter(
        o => !tracker.initialCompletedIds?.includes(o.id)
      );

      const count = newlyCompleted.length;
      if (count !== tracker.fulfilledCount) {
        setStationSurgeFulfillment(prev => ({
          ...prev,
          [stName]: { ...prev[stName], fulfilledCount: count }
        }));
      }

      if (count >= (tracker.targetCount || 2)) {
        triggerStationStabilization(stName, tracker);
      }
    });
  }, [liveOrders, stationSurgeFulfillment, clearedCompletedIds]);

  const filteredOrders = liveOrders.filter(ord => {
    const matchesSearch = !kdsSearchQuery ||
      ord.order_number?.toString().includes(kdsSearchQuery) ||
      ord.table_no?.toLowerCase().includes(kdsSearchQuery.toLowerCase()) ||
      ord.items?.some(i => i.name.toLowerCase().includes(kdsSearchQuery.toLowerCase()));

    const orderStations = getStationsForOrder(ord);
    const matchesStation = kdsStationFilter === 'all' ||
      orderStations.includes(kdsStationFilter) ||
      (ord.station_name && ord.station_name.toLowerCase().includes(kdsStationFilter.toLowerCase()));

    return matchesSearch && matchesStation;
  });

  const pendingOrders = filteredOrders.filter(o => o.status === 'pending');
  const inPrepOrders = filteredOrders.filter(o => o.status === 'in_prep');
  const readyOrders = filteredOrders.filter(o => o.status === 'ready');
  const completedOrders = filteredOrders.filter(o => o.status === 'completed' && !o.kds_dismissed && !clearedCompletedIds.has(o.id));

  // Dynamic Real-Time Kitchen KPIs directly responsive to live order volume increases & decreases
  const dynamicKPIs = useMemo(() => {
    const activeQueueCount = pendingOrders.length + inPrepOrders.length;

    // 1. Avg Ticket Fulfillment Time (dynamically stretches with queue backlog)
    let calculatedPrepMins;
    if (activeQueueCount === 0) {
      calculatedPrepMins = 5.4;
    } else {
      const activeTickets = [...pendingOrders, ...inPrepOrders];
      const avgTarget = activeTickets.reduce((acc, o) => acc + (o.target_prep_mins || 8), 0) / activeTickets.length;
      calculatedPrepMins = Math.round((avgTarget * 0.60 + activeQueueCount * 0.42) * 10) / 10;
    }

    // 2. Kitchen Overall Efficiency (scales dynamically with queue pressure)
    let effNumber;
    let paceLabel;
    let paceColor;

    if (activeQueueCount <= 3) {
      effNumber = Math.round((98.5 - activeQueueCount * 1.2) * 10) / 10;
      paceLabel = "Optimal Flow • Fast Turnaround";
      paceColor = "text-emerald-700 dark:text-emerald-400";
    } else if (activeQueueCount <= 6) {
      effNumber = Math.round((95.0 - (activeQueueCount - 3) * 2.2) * 10) / 10;
      paceLabel = "Line Pace Balanced • Normal Flow";
      paceColor = "text-emerald-700 dark:text-emerald-400";
    } else if (activeQueueCount <= 10) {
      effNumber = Math.round((88.4 - (activeQueueCount - 6) * 2.6) * 10) / 10;
      paceLabel = "Active Queue Surge • Busy Pass";
      paceColor = "text-amber-700 dark:text-amber-400";
    } else if (activeQueueCount <= 15) {
      effNumber = Math.round((78.0 - (activeQueueCount - 10) * 2.5) * 10) / 10;
      paceLabel = "Workload Surge • High Station Load";
      paceColor = "text-orange-700 dark:text-orange-400";
    } else {
      effNumber = Math.max(38.0, Math.round((65.5 - (activeQueueCount - 15) * 2.8) * 10) / 10);
      paceLabel = "Critical Backlog • Staff Reallocation Required";
      paceColor = "text-rose-700 dark:text-rose-400";
    }

    if (simulateLowEfficiency) {
      effNumber = 43.8;
      calculatedPrepMins = 14.6;
      paceLabel = "Critical Operational Floor (<50%)";
      paceColor = "text-rose-700 dark:text-rose-400";
    }

    return {
      efficiency: `${effNumber}%`,
      efficiencyNum: effNumber,
      isCritical: effNumber < 50,
      prepTime: `${calculatedPrepMins} mins`,
      paceLabel,
      paceColor
    };
  }, [pendingOrders, inPrepOrders, simulateLowEfficiency]);

  const shiftEfficiency = dynamicKPIs.efficiency;
  const shiftPrepTime = dynamicKPIs.prepTime;
  const rawEfficiency = shiftEfficiency;
  const efficiencyNum = dynamicKPIs.efficiencyNum;
  const isCriticalEfficiency = dynamicKPIs.isCritical;

  // Dynamic Real-Time 5-Station Workload Capacity derived from live incoming and completed orders
  const dynamicStations = useMemo(() => {
    const baseConfig = [
      { id: "station-1", name: "Seafood", baseShift: 0.0, targetPrep: 10.0, defaultCooks: 2, thresh: 20.0 },
      { id: "station-2", name: "Pizza", baseShift: 0.0, targetPrep: 7.0, defaultCooks: 3, thresh: 16.3 },
      { id: "station-3", name: "Cold Salad", baseShift: 0.0, targetPrep: 4.0, defaultCooks: 1, thresh: 17.6 },
      { id: "station-4", name: "Dessert", baseShift: 0.0, targetPrep: 6.0, defaultCooks: 1, thresh: 15.0 },
      { id: "station-5", name: "Beverages", baseShift: 0.0, targetPrep: 4.0, defaultCooks: 1, thresh: 25.0 }
    ];

    const currentDataStations = data?.stations || [];

    return baseConfig.map(cfg => {
      const existingStation = currentDataStations.find(s => s.name === cfg.name || s.id === cfg.id) || {};

      // Match live orders targeting this station
      const activeStationOrders = liveOrders.filter(o =>
        (o.status === 'pending' || o.status === 'in_prep') &&
        (
          (o.station_name && o.station_name.toLowerCase().includes(cfg.name.toLowerCase())) ||
          (cfg.name === "Seafood" && o.station_name && (o.station_name.toLowerCase().includes("hot") || o.station_name.toLowerCase().includes("grill") || o.station_name.toLowerCase().includes("fryer"))) ||
          (o.items && o.items.some(it => getStationForDish(it.name || it.item_name || "") === cfg.name))
        )
      );

      const completedStationOrders = liveOrders.filter(o =>
        (o.status === 'ready' || o.status === 'completed') &&
        !clearedCompletedIds.has(o.id) &&
        (
          (o.station_name && o.station_name.toLowerCase().includes(cfg.name.toLowerCase())) ||
          (cfg.name === "Seafood" && o.station_name && (o.station_name.toLowerCase().includes("hot") || o.station_name.toLowerCase().includes("grill") || o.station_name.toLowerCase().includes("fryer"))) ||
          (o.items && o.items.some(it => getStationForDish(it.name || it.item_name || "") === cfg.name))
        )
      );

      const liveQueue = activeStationOrders.length;
      const liveCompleted = completedStationOrders.length;

      // Actual load: pure real-time count of orders placed for this station
      const actualLoad = liveQueue + liveCompleted;

      // Predicted load from ML regression formula (0.94 factor)
      const predictedLoad = actualLoad > 0 ? Number((actualLoad * 0.94 + 0.1).toFixed(1)) : 0.0;

      // Load vs capacity percentage
      const rawLoadPercentage = actualLoad > 0 ? Math.min(100, Math.round((actualLoad / cfg.thresh) * 100)) : 0;
      const isStabilized = stabilizedStations.has(cfg.name);
      const isBottleneck = !isStabilized && (actualLoad >= cfg.thresh || liveQueue >= 6);
      const loadPercentage = isStabilized ? Math.min(rawLoadPercentage, 35) : rawLoadPercentage;

      // Avg prep time dynamically stretches with queue pressure
      const dynamicPrep = Number((cfg.targetPrep + (isStabilized ? 0 : liveQueue * 0.45)).toFixed(1));

      // Active cooks (preserve any reallocation updates from existingStation)
      const activeCooks = existingStation.active_cooks !== undefined ? existingStation.active_cooks : cfg.defaultCooks;
      const recCooks = isBottleneck ? Math.max(activeCooks + 1, cfg.defaultCooks + 1) : cfg.defaultCooks;

      const status = isStabilized ? "Smooth Flow" : (isBottleneck ? "High Delay Risk" : (loadPercentage > 65 ? "Moderate Load" : "Smooth Flow"));
      const action = isStabilized
        ? `Optimal staffing restored — Workload normalized`
        : (existingStation.action && existingStation.action.includes("reallocated")
          ? existingStation.action
          : (isBottleneck ? `Add +1 Cook to ${cfg.name} due to peak backlog` : `Maintain current ${cfg.name} line staffing`));

      return {
        ...existingStation,
        id: cfg.id,
        name: cfg.name,
        actual_load: actualLoad,
        predicted_load: predictedLoad,
        load_level: loadPercentage,
        predicted_load_level: Math.max(0, loadPercentage - 5),
        active_cooks: activeCooks,
        recommended_cooks: recCooks,
        avg_prep_time_mins: dynamicPrep,
        target_prep_time_mins: cfg.targetPrep,
        queue_length: isStabilized ? Math.min(liveQueue, 1) : liveQueue,
        bottleneck_status: status,
        action: action
      };
    });
  }, [liveOrders, clearedCompletedIds, data?.stations, stabilizedStations]);

  const stationsList = dynamicStations && dynamicStations.length > 0 ? dynamicStations : (data?.stations || []);
  const dynamicActualTotal = Number(stationsList.reduce((acc, s) => acc + (Number(s.actual_load) || 0), 0).toFixed(1));
  const dynamicPredictedTotal = Number(stationsList.reduce((acc, s) => acc + (Number(s.predicted_load) || 0), 0).toFixed(1));

  // Dynamic Real-Time Dish Types Analysis & Skill-Based Staff Reallocation Engine
  const stationDishAnalysis = useMemo(() => {
    const stationNames = ["Seafood", "Pizza", "Cold Salad", "Dessert", "Beverages"];
    const skillCols = {
      "Seafood": "grill_station",
      "Pizza": "pizza_station",
      "Cold Salad": "cold_salad",
      "Dessert": "hot_kitchen",
      "Beverages": "cold_salad"
    };

    const stats = {};
    stationNames.forEach(st => {
      stats[st] = {
        stationName: st,
        pendingDishes: 0,
        activeDishes: 0,
        pendingTickets: 0,
        dishMap: {},
        isOverloaded: false,
        severity: "NORMAL",
        recommendedStaff: [],
        neededStaffCount: 0
      };
    });

    const activeTickets = liveOrders.filter(o => o.status === 'pending' || o.status === 'in_prep');

    activeTickets.forEach(ord => {
      const isPending = ord.status === 'pending';
      const stationsInOrder = new Set();

      (ord.items || []).forEach(it => {
        const qty = it.quantity || 1;
        const dishName = it.name || "Dish";
        const st = getStationForDish(dishName);
        if (stats[st]) {
          stationsInOrder.add(st);
          stats[st].activeDishes += qty;
          if (isPending) {
            stats[st].pendingDishes += qty;
            stats[st].dishMap[dishName] = (stats[st].dishMap[dishName] || 0) + qty;
          }
        }
      });

      if (isPending) {
        stationsInOrder.forEach(st => {
          stats[st].pendingTickets += 1;
        });
      }
    });

    const allStaff = data?.staff || [];
    const staffDirectivesMap = new Map();
    const surgeAlertsList = [];
    const claimedStaffInCycle = new Set();

    stationNames.forEach(st => {
      if (stabilizedStations.has(st)) {
        stats[st].isOverloaded = false;
        stats[st].severity = "NORMAL";
        stats[st].recommendedStaff = [];
        return;
      }
      const stationObj = (dynamicStations || []).find(s => s.name === st) || {};
      const currentCooks = stationObj.active_cooks || (st === "Pizza" ? 3 : (st === "Seafood" ? 2 : 1));
      const pendingCount = stats[st].pendingDishes;
      const ratio = Number((pendingCount / Math.max(1, currentCooks)).toFixed(1));

      // IsolationForest unsupervised anomaly thresholds (learned from 92-day historical distribution)
      const isoThresholds = data?.isoforest_surge_thresholds || {
        "Seafood": 3,
        "Pizza": 3,
        "Cold Salad": 3,
        "Dessert": 10,
        "Beverages": 3
      };
      const stationIsoCutoff = Number(isoThresholds[st] ?? 3);
      const isOverloaded = pendingCount >= stationIsoCutoff;

      stats[st].currentCooks = currentCooks;
      stats[st].activeCooks = currentCooks;
      stats[st].ratio = ratio;
      stats[st].isoThreshold = stationIsoCutoff;
      stats[st].detectionModel = "IsolationForest";
      stats[st].isOverloaded = isOverloaded;

      if (isOverloaded) {
        const neededCooks = pendingCount >= 8 ? 2 : 1;
        stats[st].neededStaffCount = neededCooks;
        stats[st].severity = pendingCount >= 8 ? "CRITICAL" : "HIGH";

        const skillCol = skillCols[st];

        const candidates = [];
        allStaff.forEach(s => {
          const sId = s.id || s.emp_id;
          const sName = s.name || "";
          const assigned = (s.assigned_station || "").toLowerCase();

          // 1. Never reallocate staff already assigned to this station
          if (assigned.includes(st.toLowerCase())) return;
          // 2. Never reallocate staff who are already actively reallocated to another station
          if (s.isReallocated) return;
          // 3. Never double-assign a staff member who was already recommended for another station in this surge cycle
          if (claimedStaffInCycle.has(sId) || claimedStaffInCycle.has(sName) || claimedStaffInCycle.has(sName.split('(')[0].trim())) return;

          const skillScore = Number(s[skillCol]) || 0;
          if (skillScore >= 3) {
            let fromSt = "Seafood";
            for (const sn of stationNames) {
              if (assigned.includes(sn.toLowerCase())) {
                fromSt = sn;
                break;
              }
            }
            const sourcePending = stats[fromSt]?.pendingDishes || 0;
            // If the source station is heavily overloaded, do not strip cooks from it
            if (stats[fromSt]?.isOverloaded && sourcePending >= 4) return;

            const isFloat = sName.toLowerCase().includes("float") || (s.role || "").toLowerCase().includes("float");
            const isExecutive = sName.toLowerCase().includes("head chef") || sName.toLowerCase().includes("senior sous chef") || (s.role || "").toLowerCase().includes("executive");
            const cleanName = sName.split('(')[0].trim();
            const prevAllocs = Number(staffReallocationHistory[sId] || staffReallocationHistory[sName] || staffReallocationHistory[cleanName] || 0);

            // Dynamic Suitability Score:
            // 1. Base skill (weight: 20 per star)
            // 2. Float specialist boost (+18) -> Designated line-balancing floaters
            // 3. Efficiency bonus (efficiency / 10)
            // 4. Source workload penalty (-8 per order)
            // 5. Fair rotation penalty (-30 per previous reallocation) -> automatically cycles through the 30 staff members!
            // 6. Executive protection penalty (-45) -> Prevents Head Chef Kamal & Senior Sous Chef Nimal from being constantly assigned when line chefs are available
            const efficiencyRating = Number(s.efficiency_rating);
            const efficiencyBonus = s.performance_metrics?.status === 'calculated' && Number.isFinite(efficiencyRating)
              ? efficiencyRating / 10
              : 0;
            const suitabilityScore = (skillScore * 20)
              + (isFloat ? 18 : 0)
              + efficiencyBonus
              - (sourcePending * 8)
              - (prevAllocs * 30)
              - (isExecutive ? 45 : 0);

            candidates.push({
              staff: s,
              skillScore,
              fromStation: fromSt,
              sourceWorkload: sourcePending,
              efficiency: s.performance_metrics?.status === 'calculated' && Number.isFinite(efficiencyRating) ? efficiencyRating : null,
              isFloat,
              isExecutive,
              suitabilityScore
            });
          }
        });

        candidates.sort((a, b) => b.suitabilityScore - a.suitabilityScore);

        // Apply rotation offset if manager clicked [Rotate Candidate]
        const rotOffset = (candidateRotationOffsets[st] || 0) % Math.max(1, candidates.length);
        const rotatedCandidates = candidates.length > 0
          ? [...candidates.slice(rotOffset), ...candidates.slice(0, rotOffset)]
          : [];

        // Offer up to 2-3 distinct qualified candidates from the real staff dataset
        const displayCount = Math.max(neededCooks, Math.min(3, rotatedCandidates.length));
        const selected = rotatedCandidates.slice(0, displayCount);

        // Claim the primary assigned cooks so other stations in this cycle get DIFFERENT staff!
        selected.slice(0, neededCooks).forEach(c => {
          const sObj = c.staff;
          if (sObj.id || sObj.emp_id) claimedStaffInCycle.add(sObj.id || sObj.emp_id);
          if (sObj.name) {
            claimedStaffInCycle.add(sObj.name);
            claimedStaffInCycle.add(sObj.name.split('(')[0].trim());
          }
        });

        const dishSummary = Object.entries(stats[st].dishMap)
          .map(([name, count]) => `${count}x ${name}`)
          .join(', ') || `${pendingCount}x incoming dishes`;

        stats[st].dishSummary = dishSummary;

        const recommendedStaffItems = selected.map(c => {
          const staffObj = c.staff;
          const staffName = staffObj.name || "Chef";
          const staffId = staffObj.id || staffObj.emp_id;

          const rec = {
            staffId,
            staffName,
            station: st,
            stationName: st,
            targetStation: st,
            currentStation: c.fromStation,
            fromStation: c.fromStation,
            stationSkillScore: c.skillScore,
            skillRating: c.skillScore,
            skillStars: `${c.skillScore}★`,
            skillLevel: staffObj.skill_level || (c.isFloat ? "Float Specialist" : "Station Chef"),
            efficiency: c.efficiency,
            pendingDishes: pendingCount,
            currentCooks,
            notificationMessage: `🚨 URGENT STATION TRANSFER DIRECTIVE: Report to ${st} Station immediately! High volume surge of ${pendingCount} incoming ${st.toLowerCase()} orders detected. Station currently has only ${currentCooks} cooks assigned. Qualified skill rating: ${c.skillScore}★.`,
            message: `Surge of ${pendingCount} incoming orders detected at ${st}! You have a ${c.skillScore}★ skill rating in ${st}. Reassign now to support the surge.`,
            stationCardMessage: `Surge of ${pendingCount} ${st} orders detected. Recommend reallocating ${staffName} (${c.skillScore}★) from ${c.fromStation} to ${st} to handle the surge.`
          };

          if (staffId) staffDirectivesMap.set(staffId, rec);
          if (staffName) {
            staffDirectivesMap.set(staffName, rec);
            staffDirectivesMap.set(staffName.split('(')[0].trim(), rec);
          }
          return rec;
        });

        stats[st].recommendedStaff = recommendedStaffItems;

        surgeAlertsList.push({
          station: st,
          stationName: st,
          pendingDishes: pendingCount,
          activeDishes: stats[st].activeDishes,
          pendingTickets: stats[st].pendingTickets,
          currentCooks,
          recommendedCooks: currentCooks + recommendedStaffItems.length,
          neededStaffCount: recommendedStaffItems.length,
          ratio,
          dishSummary,
          severity: stats[st].severity,
          recommendedStaff: recommendedStaffItems,
          alertTitle: `🔥 ${st.toUpperCase()} STATION SURGE: ${pendingCount} Incoming Orders (${currentCooks} Cooks Assigned)`,
          alertDescription: `Queue load is ${ratio} dishes/cook. Reallocate ${recommendedStaffItems.length} qualified staff (${recommendedStaffItems.map(s => s.staffName.split('(')[0].trim()).join(', ')}) to ${st} to handle the surge.`
        });
      }
    });

    return {
      stationStats: stats,
      surgeAlerts: surgeAlertsList,
      staffDirectivesMap
    };
  }, [liveOrders, dynamicStations, data?.staff, data?.isoforest_surge_thresholds, stabilizedStations, staffReallocationHistory, candidateRotationOffsets]);

  // Dynamic 3-Day Demand-Driven Staff Allocation Engine (Integrated with Demand Forecasting Item-Level Prep Sizing)
  const threeDayStaffAllocationData = useMemo(() => {
    const rawDemandItems = (demandForecastData?.items && demandForecastData.items.length > 0)
      ? demandForecastData.items
      : [
        {
          id: "menu-1",
          name: "Sri Lankan Chicken Rice & Curry",
          category: "Main Course",
          station: "Seafood",
          predicted_demand_today: 120,
          prep_recommendation: 125,
          buffer_quantity: 15,
          price: 1200.0,
          confidence: 94.2,
          trend: "+26%",
          status: "Available"
        },
        {
          id: "menu-2",
          name: "Seafood Fried Rice (Jumbo)",
          category: "Seafood",
          station: "Seafood",
          predicted_demand_today: 85,
          prep_recommendation: 90,
          buffer_quantity: 10,
          price: 1850.0,
          confidence: 91.5,
          trend: "+21%",
          status: "Available"
        },
        {
          id: "menu-3",
          name: "Grilled Atlantic Salmon Steak",
          category: "Seafood",
          station: "Seafood",
          predicted_demand_today: 75,
          prep_recommendation: 82,
          buffer_quantity: 8,
          price: 2850.0,
          confidence: 93.8,
          trend: "+18%",
          status: "Available"
        },
        {
          id: "menu-4",
          name: "Woodfired Margherita Pizza",
          category: "Pizza",
          station: "Pizza",
          predicted_demand_today: 80,
          prep_recommendation: 88,
          buffer_quantity: 10,
          price: 2100.0,
          confidence: 95.4,
          trend: "+15%",
          status: "Available"
        },
        {
          id: "menu-5",
          name: "Cheese & Vegetable Kottu",
          category: "Main Course",
          station: "Seafood",
          predicted_demand_today: 110,
          prep_recommendation: 115,
          buffer_quantity: 12,
          price: 1400.0,
          confidence: 96.0,
          trend: "+25%",
          status: "Available"
        },
        {
          id: "menu-6",
          name: "Creamy Tomato & Basil Pasta",
          category: "Pizza",
          station: "Pizza",
          predicted_demand_today: 45,
          prep_recommendation: 50,
          buffer_quantity: 5,
          price: 1650.0,
          confidence: 89.0,
          trend: "+7%",
          status: "Available"
        },
        {
          id: "menu-7",
          name: "Artisan Garden Harvest Salad",
          category: "Cold Salad",
          station: "Cold Salad",
          predicted_demand_today: 65,
          prep_recommendation: 72,
          buffer_quantity: 8,
          price: 980.0,
          confidence: 92.5,
          trend: "+12%",
          status: "Available"
        },
        {
          id: "menu-8",
          name: "Tropical Fruit Salad with Honey",
          category: "Dessert",
          station: "Dessert",
          predicted_demand_today: 60,
          prep_recommendation: 65,
          buffer_quantity: 8,
          price: 850.0,
          confidence: 93.4,
          trend: "+50%",
          status: "Available"
        },
        {
          id: "menu-9",
          name: "Belgian Berry & Banana Waffle",
          category: "Dessert",
          station: "Dessert",
          predicted_demand_today: 55,
          prep_recommendation: 60,
          buffer_quantity: 6,
          price: 1150.0,
          confidence: 91.0,
          trend: "+14%",
          status: "Available"
        },
        {
          id: "menu-10",
          name: "Fresh Berry Smoothie Bowl",
          category: "Beverages",
          station: "Beverages",
          predicted_demand_today: 70,
          prep_recommendation: 78,
          buffer_quantity: 10,
          price: 850.0,
          confidence: 94.0,
          trend: "+20%",
          status: "Available"
        },
        {
          id: "menu-11",
          name: "Lion Beer & Chilled Beverages",
          category: "Beverages",
          station: "Beverages",
          predicted_demand_today: 65,
          prep_recommendation: 72,
          buffer_quantity: 8,
          price: 750.0,
          confidence: 95.0,
          trend: "+18%",
          status: "Available"
        }
      ];

    const mapCategoryToStation = (item) => {
      if (item.station) return normalizeDashboardStation(item.station);
      const cat = (item.category || "").toLowerCase();
      const name = (item.name || "").toLowerCase();
      if (cat.includes("pizza") || cat.includes("italian") || cat.includes("pasta") || name.includes("pasta")) return "Pizza";
      if (cat.includes("salad") || cat.includes("cold") || cat.includes("pantry")) return "Cold Salad";
      if (cat.includes("dessert") || cat.includes("pastry") || cat.includes("sweet")) return "Dessert";
      if (
        cat.includes("beverage") || cat.includes("drink") || cat.includes("cocktail") ||
        cat.includes("bar") || cat.includes("liquor") || cat.includes("alcohol") ||
        cat.includes("beer") || cat.includes("wine") || cat.includes("spirit") ||
        cat.includes("tea") || cat.includes("coffee")
      ) return "Beverages";
      return getStationForDish(item.name);
    };

    // Calculate real-time dynamic date components from current live clock
    const getDynamicDateComponents = (offsetDays = 0) => {
      const d = new Date(currentLiveDate);
      d.setDate(d.getDate() + offsetDays);
      const dayNum = d.getDate();
      const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const monthStr = monthNames[d.getMonth()];
      const yearStr = d.getFullYear();
      return {
        dayNum,
        monthStr,
        yearStr,
        dateStr: `${dayNum} ${monthStr} ${yearStr}`
      };
    };

    const todayDate = getDynamicDateComponents(0);
    const tomorrowDate = getDynamicDateComponents(1);
    const dayAfterDate = getDynamicDateComponents(2);

    // Dynamic Demand-Balanced & Skill-Matched Staff Allocation Engine (allocates all 30 staff by prep portions + station skills)
    const dashboardStations = ["Seafood", "Pizza", "Cold Salad", "Dessert", "Beverages"];
    const staffPool = (data?.staff && data.staff.length > 0) ? data.staff : DEFAULT_STAFF_30;

    const parseShiftStartHour = (shiftStr = "") => {
      const m = String(shiftStr).match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
      if (!m) return 9;
      let hr = parseInt(m[1], 10);
      const ampm = m[3].toUpperCase();
      if (ampm === "PM" && hr !== 12) hr += 12;
      if (ampm === "AM" && hr === 12) hr = 0;
      return hr;
    };

    const mapStationLabelToDashboard = (label = "") => {
      const low = String(label).toLowerCase();
      if (low.includes("pizza") || low.includes("pasta") || low.includes("italian")) return "Pizza";
      if (low.includes("salad") || low.includes("cold") || low.includes("pantry")) return "Cold Salad";
      if (low.includes("dessert") || low.includes("pastry") || low.includes("sweet") || low.includes("bakery")) return "Dessert";
      if (low.includes("beverage") || low.includes("bar") || low.includes("drink") || low.includes("fryer")) return "Beverages";
      return "Seafood";
    };

    const getStationSkillInfo = (s, stName) => {
      const hot = Number(s.hot_kitchen ?? 3);
      const grill = Number(s.grill_station ?? 3);
      const salad = Number(s.cold_salad ?? 3);
      const pizza = Number(s.pizza_station ?? 3);
      const fryer = Number(s.fryer_station ?? 3);

      let rawSkill = 3;
      if (stName === "Seafood") rawSkill = (Math.max(hot, grill) * 0.7) + (((hot + grill) / 2) * 0.3);
      else if (stName === "Pizza") rawSkill = pizza;
      else if (stName === "Cold Salad") rawSkill = salad;
      else if (stName === "Dessert") rawSkill = (salad * 0.45) + (pizza * 0.35) + (hot * 0.2);
      else if (stName === "Beverages") rawSkill = (salad * 0.4) + (fryer * 0.4) + (hot * 0.2);

      const baseLabel = (s.base_station || s.assigned_station || "").toLowerCase();
      const homeStation = mapStationLabelToDashboard(baseLabel);
      const homeBonus = homeStation === stName ? 0.85 : 0;

      return {
        displaySkill: Math.min(5, Math.max(1, Math.round(rawSkill))),
        affinity: rawSkill + homeBonus
      };
    };

    const formatAllocatedChef = (s, stName, isLeadFlag, stationSkill) => {
      const rawName = String(s.name || "Kitchen Chef");
      const parenMatch = rawName.match(/^(.+?)\s*\(([^)]+)\)$/);
      const cleanName = parenMatch ? parenMatch[1].trim() : rawName;
      const titleHint = parenMatch ? parenMatch[2].trim() : "";
      const shortSkillLevel = String(s.skill_level || "").replace(/\s*\([^)]*\)/g, "").trim();
      const role = s.role || titleHint || shortSkillLevel || "Line Chef";
      const hasEfficiency = s.performance_metrics?.status === 'calculated' && Number.isFinite(Number(s.efficiency_rating));
      const effNum = hasEfficiency ? Math.round(Number(s.efficiency_rating)) : null;
      const shiftStr = s.shift || "07:00 AM - 04:00 PM";
      const shiftGroup = parseShiftStartHour(shiftStr) < 12 ? "day" : "evening";

      return {
        id: s.id || s.emp_id || cleanName,
        name: cleanName,
        role,
        shift: shiftStr,
        shiftGroup,
        eff: effNum === null ? 'Data pending' : `${effNum}%`,
        effNum,
        stationSkill,
        isLead: isLeadFlag,
        isReallocated: Boolean(s.isReallocated)
      };
    };

    const allocateStaffByDemandAndSkill = (stationLoads, dayIndex = 0, applyLiveRealloc = true) => {
      const totalStaff = staffPool.length;
      const totalPrep = dashboardStations.reduce((sum, st) => sum + (stationLoads[st]?.prep || 0), 0);

      // 1. Compute proportional target headcount per station (Hamilton / Largest Remainder Method)
      const quotas = {};
      const remainders = [];
      let assignedSlots = 0;

      dashboardStations.forEach((st) => {
        const prep = stationLoads[st]?.prep || 0;
        const exact = totalPrep > 0 ? (prep / totalPrep) * totalStaff : totalStaff / dashboardStations.length;
        const floorVal = totalStaff >= dashboardStations.length ? Math.max(1, Math.floor(exact)) : Math.floor(exact);
        quotas[st] = floorVal;
        assignedSlots += floorVal;
        remainders.push({ st, rem: exact - Math.floor(exact), prep });
      });

      // Trim if min=1 floor exceeded totalStaff (defensive) or distribute remaining slots
      if (assignedSlots > totalStaff) {
        const shrinkOrder = [...dashboardStations].sort((a, b) => quotas[b] - quotas[a]);
        for (const st of shrinkOrder) {
          while (assignedSlots > totalStaff && quotas[st] > 1) {
            quotas[st] -= 1;
            assignedSlots -= 1;
          }
        }
      } else if (assignedSlots < totalStaff) {
        remainders.sort((a, b) => (b.rem - a.rem) || (b.prep - a.prep));
        let ri = 0;
        while (assignedSlots < totalStaff) {
          const targetSt = remainders[ri % remainders.length].st;
          quotas[targetSt] += 1;
          assignedSlots += 1;
          ri += 1;
        }
      }

      const result = {
        "Seafood": [],
        "Pizza": [],
        "Cold Salad": [],
        "Dessert": [],
        "Beverages": []
      };
      const usedStaffKeys = new Set();

      const staffKeyOf = (s, idx) => String(s.emp_id || s.id || `${s.name}-${idx}`);
      const isSeniorCandidate = (s) => {
        const txt = `${s.name || ""} ${s.role || ""} ${s.skill_level || ""}`.toLowerCase();
        return txt.includes("head") || txt.includes("lead") || txt.includes("sous") || txt.includes("in-charge") || txt.includes("specialist");
      };

      const remaining = { ...quotas };

      // 2. Honor active live AI reallocations first (Today tab)
      if (applyLiveRealloc) {
        staffPool.forEach((s, idx) => {
          if (s.isReallocated && s.reallocatedTo) {
            const targetSt = mapStationLabelToDashboard(s.reallocatedTo);
            const sKey = staffKeyOf(s, idx);
            const { displaySkill } = getStationSkillInfo(s, targetSt);
            if (remaining[targetSt] <= 0) {
              // Borrow 1 slot from the station with largest remaining quota
              const donor = dashboardStations.reduce((best, st) => (remaining[st] > remaining[best] ? st : best), dashboardStations[0]);
              if (remaining[donor] > 0) {
                remaining[donor] -= 1;
                remaining[targetSt] += 1;
              }
            }
            if (remaining[targetSt] > 0) {
              usedStaffKeys.add(sKey);
              remaining[targetSt] -= 1;
              result[targetSt].push(formatAllocatedChef(s, targetSt, false, displaySkill));
            }
          }
        });
      }

      // 3. Assign 1 Station Lead per station based on leadership + station skill affinity
      dashboardStations.forEach((st) => {
        if (remaining[st] <= 0) return;
        let bestIdx = -1;
        let bestScore = -Infinity;
        let bestSkill = 4;

        staffPool.forEach((s, idx) => {
          const sKey = staffKeyOf(s, idx);
          if (usedStaffKeys.has(sKey)) return;
          const { displaySkill, affinity } = getStationSkillInfo(s, st);
          const efficiencyRating = Number(s.efficiency_rating);
          const eff = s.performance_metrics?.status === 'calculated' && Number.isFinite(efficiencyRating) ? efficiencyRating / 100 : 0;
          const leadBonus = isSeniorCandidate(s) ? 1.15 : 0;
          const rotBias = ((idx + dayIndex) % 3 === 0) ? 0.05 : 0;
          const score = affinity + leadBonus + eff + rotBias;
          if (score > bestScore) {
            bestScore = score;
            bestIdx = idx;
            bestSkill = displaySkill;
          }
        });

        if (bestIdx >= 0) {
          const chosen = staffPool[bestIdx];
          usedStaffKeys.add(staffKeyOf(chosen, bestIdx));
          remaining[st] -= 1;
          result[st].push(formatAllocatedChef(chosen, st, true, bestSkill));
        }
      });

      // 4. Fill all remaining station quotas using global best (skill + shift-coverage balance)
      while (usedStaffKeys.size < totalStaff) {
        const openStations = dashboardStations.filter((st) => remaining[st] > 0);
        if (openStations.length === 0) break;

        let bestPair = null;
        staffPool.forEach((s, idx) => {
          const sKey = staffKeyOf(s, idx);
          if (usedStaffKeys.has(sKey)) return;
          const efficiencyRating = Number(s.efficiency_rating);
          const eff = s.performance_metrics?.status === 'calculated' && Number.isFinite(efficiencyRating) ? efficiencyRating / 100 : 0;
          const startHr = parseShiftStartHour(s.shift || "07:00 AM - 04:00 PM");
          const sGroup = startHr < 12 ? "day" : "evening";

          openStations.forEach((st) => {
            const { displaySkill, affinity } = getStationSkillInfo(s, st);
            const hasGroupCount = result[st].filter((c) => c.shiftGroup === sGroup).length;
            const otherGroupCount = result[st].length - hasGroupCount;
            // Encourage balanced Day + Evening shift coverage per station
            const shiftBalanceBonus = hasGroupCount < otherGroupCount ? 0.55 : 0;
            const rotTieBreak = ((idx * 7 + dayIndex * 3) % 5) * 0.02;
            const score = affinity + eff + shiftBalanceBonus + rotTieBreak;

            if (!bestPair || score > bestPair.score) {
              bestPair = { idx, sKey, s, st, displaySkill, score };
            }
          });
        });

        if (!bestPair) break;
        usedStaffKeys.add(bestPair.sKey);
        remaining[bestPair.st] -= 1;
        result[bestPair.st].push(formatAllocatedChef(bestPair.s, bestPair.st, false, bestPair.displaySkill));
      }

      // 5. Sort each station: Lead first, then station skill desc, then efficiency desc
      dashboardStations.forEach((st) => {
        if (result[st].length > 0 && !result[st].some((c) => c.isLead)) {
          result[st][0].isLead = true;
        }
        result[st].sort((a, b) => {
          if (a.isLead !== b.isLead) return a.isLead ? -1 : 1;
          if (b.stationSkill !== a.stationSkill) return b.stationSkill - a.stationSkill;
          return b.effNum - a.effNum;
        });
      });

      return result;
    };

    const daysConfig = [
      {
        id: "today",
        key: "today",
        daySinhala: "Today",
        dayLabel: "Today",
        daySinhalaSub: "",
        dateStr: todayDate.dateStr,
        dayNum: todayDate.dayNum,
        monthStr: todayDate.monthStr,
        yearStr: todayDate.yearStr,
        shiftHighlight: "Active Shift • Peak Dinner & Delivery Surge",
        factor: 1.0,
        applyLiveRealloc: true,
        weather: "Coastal Heavy Rain (24°C)",
        weatherImpact: "+18% comfort meal & delivery surge",
        targetConfidence: "95.1%"
      },
      {
        id: "tomorrow",
        key: "tomorrow",
        daySinhala: "Tomorrow",
        dayLabel: "Tomorrow",
        daySinhalaSub: "",
        dateStr: tomorrowDate.dateStr,
        dayNum: tomorrowDate.dayNum,
        monthStr: tomorrowDate.monthStr,
        yearStr: tomorrowDate.yearStr,
        shiftHighlight: "Upcoming Shift • High Reservation Volume",
        factor: 1.16,
        applyLiveRealloc: false,
        weather: "Monsoon Showers & Evening Breeze",
        weatherImpact: "+24% weekend dine-in & family platters surge",
        targetConfidence: "94.8%"
      },
      {
        id: "day_after",
        key: "day_after",
        daySinhala: "Day After Tomorrow",
        dayLabel: "Day After Tomorrow",
        daySinhalaSub: "",
        dateStr: dayAfterDate.dateStr,
        dayNum: dayAfterDate.dayNum,
        monthStr: dayAfterDate.monthStr,
        yearStr: dayAfterDate.yearStr,
        shiftHighlight: "Post-Weekend Normalized Service",
        factor: 0.92,
        applyLiveRealloc: false,
        weather: "Clear Skies & Sunny Coastal Heat (29°C)",
        weatherImpact: "+16% chilled beverages, salads & light meals",
        targetConfidence: "95.6%"
      }
    ];

    return daysConfig.map((dayCfg, dayIdx) => {
      const dayItems = rawDemandItems.map(item => {
        const station = mapCategoryToStation(item);
        const baseDemand = item.predicted_demand_today || 60;
        const basePrep = item.prep_recommendation || (baseDemand + 5);

        const dayDemand = Math.round(baseDemand * dayCfg.factor);
        const dayPrep = Math.round(basePrep * dayCfg.factor);
        const dayBuffer = Math.max(3, dayPrep - dayDemand);

        return {
          ...item,
          station,
          dayDemand,
          dayPrep,
          dayBuffer
        };
      });

      const totalPortionsDemand = dayItems.reduce((acc, it) => acc + it.dayDemand, 0);
      const totalPortionsPrep = dayItems.reduce((acc, it) => acc + it.dayPrep, 0);
      const totalBufferPortions = dayItems.reduce((acc, it) => acc + it.dayBuffer, 0);

      const stationPrepMins = {
        "Seafood": 6.5,
        "Pizza": 5.0,
        "Cold Salad": 3.0,
        "Dessert": 4.0,
        "Beverages": 2.0
      };

      const stationLoads = {
        "Seafood": { portions: 0, prep: 0, buffer: 0, minsPerPortion: 6.5, estHours: 0, sharePct: 0, icon: "🐟", color: "#0284c7" },
        "Pizza": { portions: 0, prep: 0, buffer: 0, minsPerPortion: 5.0, estHours: 0, sharePct: 0, icon: "🍕", color: "#ea580c" },
        "Cold Salad": { portions: 0, prep: 0, buffer: 0, minsPerPortion: 3.0, estHours: 0, sharePct: 0, icon: "🥗", color: "#059669" },
        "Dessert": { portions: 0, prep: 0, buffer: 0, minsPerPortion: 4.0, estHours: 0, sharePct: 0, icon: "🍰", color: "#db2777" },
        "Beverages": { portions: 0, prep: 0, buffer: 0, minsPerPortion: 2.0, estHours: 0, sharePct: 0, icon: "🍹", color: "#7c3aed" }
      };

      dayItems.forEach(it => {
        const st = it.station;
        if (stationLoads[st]) {
          stationLoads[st].portions += it.dayDemand;
          stationLoads[st].prep += it.dayPrep;
          stationLoads[st].buffer += it.dayBuffer;
        }
      });

      let totalKitchenHoursRaw = 0;
      dashboardStations.forEach(st => {
        const mins = stationPrepMins[st] || 4.0;
        const hrs = (stationLoads[st].prep * mins) / 60;
        stationLoads[st].estHours = Number(hrs.toFixed(1));
        stationLoads[st].sharePct = totalPortionsPrep > 0 ? Math.round((stationLoads[st].prep / totalPortionsPrep) * 100) : 20;
        totalKitchenHoursRaw += hrs;
      });

      const stationChefs = allocateStaffByDemandAndSkill(stationLoads, dayIdx, dayCfg.applyLiveRealloc);
      const stationDishCounters = {};

      const enrichedDayItems = dayItems.map(it => {
        const st = it.station;
        const mins = stationPrepMins[st] || 4.0;
        const stTotal = stationLoads[st]?.prep || 1;
        const dishRank = stationDishCounters[st] || 0;
        stationDishCounters[st] = dishRank + 1;

        const stPool = stationChefs[st] || [];
        const dayTeam = stPool.filter(c => c.shiftGroup === "day");
        const eveTeam = stPool.filter(c => c.shiftGroup !== "day");

        let assignedCooks = [];
        if (dayTeam.length > 0 && eveTeam.length > 0) {
          const dayPick = dayTeam[(dishRank + dayIdx) % dayTeam.length];
          const evePick = eveTeam[(dishRank + dayIdx) % eveTeam.length];
          assignedCooks = [dayPick, evePick];
        } else if (stPool.length > 1) {
          const firstPick = stPool[(dishRank + dayIdx) % stPool.length];
          const secondPick = stPool[(dishRank + dayIdx + 1) % stPool.length];
          assignedCooks = [firstPick, secondPick];
        } else {
          assignedCooks = stPool;
        }

        return {
          ...it,
          minsPerPortion: mins,
          estTotalMins: Math.round(it.dayPrep * mins),
          stationSharePct: Math.max(1, Math.round((it.dayPrep / stTotal) * 100)),
          assignedCooks
        };
      });

      let totalCooksCount = 0;
      let totalDayChefs = 0;
      let totalEveningChefs = 0;
      let sumEff = 0;
      let sumSkill = 0;
      const loadPerCookValues = [];

      dashboardStations.forEach(st => {
        const stList = stationChefs[st] || [];
        totalCooksCount += stList.length;
        if (stList.length > 0) {
          loadPerCookValues.push(Math.round((stationLoads[st]?.prep || 0) / stList.length));
        }
        stList.forEach(c => {
          if (c.shiftGroup === "day") totalDayChefs += 1;
          else totalEveningChefs += 1;
          sumEff += Number(c.effNum || 85);
          sumSkill += Number(c.stationSkill || 4);
        });
      });

      return {
        ...dayCfg,
        items: enrichedDayItems,
        stationChefs,
        totalPortionsDemand,
        totalPortionsPrep,
        totalBufferPortions,
        totalCooksCount,
        totalDayChefs,
        totalEveningChefs,
        totalKitchenHours: Number(totalKitchenHoursRaw.toFixed(1)),
        avgPortionsPerCook: totalCooksCount > 0 ? Math.round(totalPortionsPrep / totalCooksCount) : 0,
        minLoadPerCook: loadPerCookValues.length > 0 ? Math.min(...loadPerCookValues) : 0,
        maxLoadPerCook: loadPerCookValues.length > 0 ? Math.max(...loadPerCookValues) : 0,
        avgTeamEfficiency: totalCooksCount > 0 ? Math.round(sumEff / totalCooksCount) : 88,
        avgMatchedSkill: totalCooksCount > 0 ? (sumSkill / totalCooksCount).toFixed(1) : "4.2",
        stationLoads
      };
    });
  }, [demandForecastData, data?.staff, currentLiveDate]);

  // Map every staff member (all 30+ from staff_database.csv) to their active 5-station dashboard assignment
  const staffTodayStationMap = useMemo(() => {
    const map = new Map();
    const todayAlloc = threeDayStaffAllocationData?.[0];
    if (todayAlloc?.stationChefs) {
      Object.entries(todayAlloc.stationChefs).forEach(([stationName, chefs]) => {
        (chefs || []).forEach(c => {
          if (c?.id) map.set(String(c.id), stationName);
        });
      });
    }
    return map;
  }, [threeDayStaffAllocationData]);

  const getStaffWorkforceTier = (m) => {
    if (!m) return 'mid_level';
    if (m.workforce_tier) return m.workforce_tier;
    const nl = String(m.name || '').toLowerCase();
    if (nl.includes('float')) return 'float_specialist';
    if (/(head chef|sous chef|lead|in-charge)/i.test(nl)) return 'senior_lead';
    if (/(trainee|commis ii|commis iii)/i.test(nl)) return 'junior_trainee';
    return 'mid_level';
  };

  const staffTierCounts = useMemo(() => {
    const list = (data?.staff && data.staff.length > 0) ? data.staff : DEFAULT_STAFF_30;
    const counts = { all: list.length, senior_lead: 0, float_specialist: 0, mid_level: 0, junior_trainee: 0 };
    list.forEach(m => {
      const t = getStaffWorkforceTier(m);
      if (counts[t] !== undefined) counts[t] += 1;
    });
    return counts;
  }, [data?.staff]);

  const filteredStaffList = useMemo(() => {
    const list = (data?.staff && data.staff.length > 0) ? data.staff : DEFAULT_STAFF_30;
    const stationAliases = {
      Seafood: ['seafood', 'fish', 'grill', 'fryer', 'hot kitchen', 'saute', 'wok', 'main'],
      Pizza: ['pizza', 'italian', 'deck'],
      'Cold Salad': ['cold', 'salad', 'pantry'],
      Dessert: ['dessert', 'pastry', 'bakery', 'waffle'],
      Beverages: ['beverage', 'bar', 'drink', 'juice', 'tea', 'coffee', 'cocktail', 'liquor']
    };

    return list.filter(m => {
      const q = staffSearchQuery.toLowerCase();
      const allocatedStation = staffTodayStationMap.get(String(m.emp_id || m.id || '')) || '';
      const matchesSearch = !staffSearchQuery ||
        (m.name && m.name.toLowerCase().includes(q)) ||
        (m.id && m.id.toLowerCase().includes(q)) ||
        (m.emp_id && m.emp_id.toLowerCase().includes(q)) ||
        (m.assigned_station && m.assigned_station.toLowerCase().includes(q)) ||
        (allocatedStation && allocatedStation.toLowerCase().includes(q)) ||
        (m.skill_gap && m.skill_gap.toLowerCase().includes(q)) ||
        (m.training_recommendation && m.training_recommendation.toLowerCase().includes(q)) ||
        (m.career_progression && m.career_progression.toLowerCase().includes(q));

      const assignedStation = String(m.assigned_station || m.base_station || '').toLowerCase();
      const matchesStation = staffStationFilter === 'all' ||
        allocatedStation.toLowerCase() === staffStationFilter.toLowerCase() ||
        (stationAliases[staffStationFilter] || [staffStationFilter.toLowerCase()])
          .some(alias => assignedStation.includes(alias));

      const matchesTier = !staffTierFilter || staffTierFilter === 'all' || getStaffWorkforceTier(m) === staffTierFilter;

      return matchesSearch && matchesStation && matchesTier;
    });
  }, [data?.staff, staffSearchQuery, staffStationFilter, staffTierFilter, staffTodayStationMap]);

  // Dynamic AI Staff Allocation Directives Engine: updates in real-time based on station queues & load surges
  const generateDynamicDirectives = (currentStations = [], currentStaff = [], customSurges = [], resolvedSet = new Set(), dishSurgeAlerts = [], stabilizedSet = new Set()) => {
    const results = [];

    // 0. Top Priority: Real-time Dish Surges from KDS live tickets analysis
    for (const surge of dishSurgeAlerts) {
      const surgeSt = surge.station || surge.stationName || "Pizza";
      if (stabilizedSet.has(surgeSt)) continue; // Automatically skip stabilized stations

      for (const rec of (surge.recommendedStaff || [])) {
        const staffCleanName = (rec.staffName || "Chef").split('(')[0].trim();
        const dirId = `dir-dish-surge-${surgeSt}-${rec.staffId || staffCleanName}`;
        if (!resolvedSet.has(dirId)) {
          results.push({
            id: dirId,
            stationId: `station-${surgeSt}`,
            priority: "CRITICAL",
            title: surge.alertTitle,
            actionText: `Reassign ${staffCleanName} (${rec.stationSkillScore || rec.skillRating || 4}★ skill) from ${rec.currentStation || rec.fromStation || "Prep Station"} to ${surgeSt} to handle surge of ${surge.pendingDishes} incoming orders.`,
            targetStaff: staffCleanName,
            fromStation: rec.currentStation || rec.fromStation || "Prep Station",
            targetStation: surgeSt,
            mitigatedLoad: 50,
            mitigatedQueue: 2,
            resolved: false,
            isDishSurge: true,
            dishSummary: surge.dishSummary,
            staffScore: rec.stationSkillScore || rec.skillRating || 4
          });
        }
      }
    }

    // Next append active custom surges
    for (const d of customSurges) {
      if (stabilizedSet.has(d.targetStation)) continue; // Skip stabilized stations
      if (!resolvedSet.has(d.id)) {
        results.push(d);
      }
    }

    // Night Surge Off-Duty Morning Staff Directives
    const isNightRushHour = (todayMealStats?.activeShift === 'evening') || (new Date().getHours() >= 16);
    for (const st of currentStations) {
      if (stabilizedSet.has(st.name)) continue;
      const isBusy = (st.queue_length || 0) >= 2 || (st.load_level || 0) >= 60;
      if (isBusy && isNightRushHour) {
        const offDutyCands = getOffDutyMorningStaffCandidates(st.name, currentStaff);
        if (offDutyCands.length > 0) {
          const topCand = offDutyCands[0];
          const dirId = `dir-night-offduty-${st.name}-${topCand.emp_id || topCand.cleanName}`;
          if (!resolvedSet.has(dirId) && !results.some(r => r.id === dirId || r.targetStation === st.name)) {
            results.push({
              id: dirId,
              stationId: st.id || `station-${st.name}`,
              priority: "CRITICAL",
              title: `🌙 NIGHT SURGE ALERT: ${st.name} Queue Surging! Free Off-Duty Staff Available`,
              actionText: `Call in ${topCand.cleanName} (${topCand.stationSkillRating}★ ${st.name} skill, worked morning shift, off-duty tonight) to support ${st.name} night rush.`,
              targetStaff: topCand.name,
              fromStation: "Off-Duty (Morning Shift)",
              targetStation: st.name,
              isNightOffDutySupport: true,
              candidate: topCand,
              mitigatedLoad: 50,
              mitigatedQueue: 2,
              resolved: false
            });
          }
        }
      }
    }

    // Priority sorting of stations: queue_length first, then load_level
    const sortedStations = [...currentStations].sort((a, b) => {
      const qA = a.queue_length || 0;
      const qB = b.queue_length || 0;
      if (qB !== qA) return qB - qA;
      return (b.load_level || 0) - (a.load_level || 0);
    });

    const staffMapping = {
      "Hot Kitchen": {
        staff: "S. Fernando",
        fromStation: "Cold Salad",
        altStaff: "R. Dissanayake",
        altFromStation: "Trainee Pool",
        action: (s, staff, from) => `Reallocate ${staff} from ${from} to ${s.name} to clear line queue.`
      },
      "Grill": {
        staff: "T. Silva",
        fromStation: "Prep Station",
        altStaff: "M. Wickramasinghe",
        altFromStation: "Fryer",
        action: (s, staff, from) => `Deploy ${staff} from ${from} to Grill station for expedited protein searing & ticket fulfillment.`
      },
      "Pizza": {
        staff: "A. Jayasinghe",
        fromStation: "Line Assembly",
        altStaff: "Chef Isuru",
        altFromStation: "Kitchen Float",
        action: (s, staff, from) => `Assign ${staff} to Pizza station for expedited crust stretching & oven line pacing.`
      },
      "Fryer": {
        staff: "M. Wickramasinghe",
        fromStation: "Apprentice Line",
        altStaff: "T. Silva",
        altFromStation: "Grill",
        action: (s, staff, from) => `Deploy ${staff} from ${from} to Fryer station to run batch frying for crispy cuttlefish & appetizers.`
      },
      "Cold Salad": {
        staff: "S. Fernando",
        fromStation: "Pantry Line",
        altStaff: "R. Dissanayake",
        altFromStation: "Hot Kitchen",
        action: (s, staff, from) => `Assign ${staff} to Cold Salad station to speed up fresh salad bowl assembly & dressing prep.`
      }
    };

    // 1. Generate queue surge / active load directives for busy stations
    for (const st of sortedStations) {
      if (results.length >= 3) break;
      if (stabilizedSet.has(st.name)) continue; // Station workload already normalized

      const q = st.queue_length || 0;
      const load = st.actual_load || 0;
      const loadPct = st.load_level || 0;
      const cfg = staffMapping[st.name] || staffMapping["Hot Kitchen"];

      const isPrimaryAssigned = currentStaff.some(s => s.name?.includes(cfg.staff) && s.assigned_station?.includes(st.name));
      const targetStaff = isPrimaryAssigned ? cfg.altStaff : cfg.staff;
      const fromStation = isPrimaryAssigned ? cfg.altFromStation : cfg.fromStation;

      const dirId = `dir-live-${st.id}-${isPrimaryAssigned ? 'alt' : 'pri'}`;
      if (resolvedSet.has(dirId)) continue;

      if (q >= 3 || loadPct >= 75) {
        results.push({
          id: dirId,
          stationId: st.id,
          priority: "CRITICAL",
          title: `🔥 CRITICAL QUEUE SURGE: Station (${st.name}) has ${q} active tickets queued (${st.avg_prep_time_mins}m avg prep)!`,
          actionText: cfg.action(st, targetStaff, fromStation),
          targetStaff,
          fromStation,
          targetStation: st.name,
          mitigatedLoad: Math.max(35, loadPct - 30),
          mitigatedQueue: Math.max(1, q - 2),
          resolved: false
        });
      } else if (q > 0) {
        results.push({
          id: dirId,
          stationId: st.id,
          priority: q >= 2 ? "HIGH" : "MEDIUM",
          title: `⚡ ACTIVE TICKET FLOW: Station (${st.name}) has ${q} active orders queued (${load} orders shift load).`,
          actionText: cfg.action(st, targetStaff, fromStation),
          targetStaff,
          fromStation,
          targetStation: st.name,
          mitigatedLoad: Math.max(25, loadPct - 20),
          mitigatedQueue: 0,
          resolved: false
        });
      }
    }

    // 2. Line balancing directive if an overloaded station exists alongside an underutilized station
    const busySt = sortedStations.find(s => ((s.queue_length || 0) > 0 || (s.load_level || 0) >= 20) && !stabilizedSet.has(s.name));
    const idleSt = sortedStations.slice().reverse().find(s => (s.queue_length || 0) === 0 && (s.load_level || 0) < 15);

    if (busySt && idleSt && busySt.name !== idleSt.name && results.length < 3) {
      const cfg = staffMapping[busySt.name] || staffMapping["Hot Kitchen"];
      const dirId = `dir-balance-${busySt.id}-${idleSt.id}`;
      if (!resolvedSet.has(dirId)) {
        results.push({
          id: dirId,
          stationId: busySt.id,
          priority: "HIGH",
          title: `⚖️ DYNAMIC LINE BALANCING: ${idleSt.name} is clear (${idleSt.load_level}% load) while ${busySt.name} has active queue.`,
          actionText: `Temporarily reallocate ${cfg.staff} from ${idleSt.name} to ${busySt.name} to balance pass throughput.`,
          targetStaff: cfg.staff,
          targetStation: busySt.name,
          mitigatedLoad: 35,
          mitigatedQueue: 1,
          resolved: false
        });
      }
    }

    // 3. Peak preparation / forward-looking directives based on ML shift rush forecast
    const fallbackDirectives = [
      {
        id: "dir-rush-hotkitchen",
        stationId: "station-1",
        priority: "HIGH",
        title: "⚠️ DINNER RUSH ALERT: Station 1 (Hot Kitchen) requires +1 Cook at 7:00 PM due to 115 projected orders.",
        actionText: "Reallocate S. Fernando from Cold Salad to Hot Kitchen during 7:00 PM - 9:00 PM peak rush window.",
        targetStaff: "S. Fernando",
        fromStation: "Cold Salad",
        targetStation: "Hot Kitchen",
        mitigatedLoad: 50,
        mitigatedQueue: 2,
        resolved: false
      },
      {
        id: "dir-grill-sear",
        stationId: "station-2",
        priority: "HIGH",
        title: "🥩 GRILL & PROTEIN LINE SYNC: Station 2 (Grill) requires +1 Prep Cook for forecasted dinner protein orders (18.2 load).",
        actionText: "Deploy T. Silva to Grill station for expedited steak & seafood sear pacing.",
        targetStaff: "T. Silva",
        fromStation: "Prep Station",
        targetStation: "Grill",
        mitigatedLoad: 45,
        mitigatedQueue: 1,
        resolved: false
      },
      {
        id: "dir-prep-pizza-fryer",
        stationId: "station-4",
        priority: "MEDIUM",
        title: "🍕 PIZZA DECK PREPARATION: Station 4 (Pizza) requires line lead support for 30x forecasted dinner pizza orders.",
        actionText: "Assign A. Jayasinghe to Pizza station for pre-rush dough stretching & deck oven management.",
        targetStaff: "A. Jayasinghe",
        fromStation: "Line Assembly",
        targetStation: "Pizza",
        mitigatedLoad: 40,
        mitigatedQueue: 1,
        resolved: false
      },
      {
        id: "dir-fryer-batch",
        stationId: "station-5",
        priority: "MEDIUM",
        title: "🍤 FRYER BATCH PREP: Station 5 (Fryer) oil temperature recovery and appetizer batching sync.",
        actionText: "Deploy M. Wickramasinghe to Fryer station to pre-portion cuttlefish & samosa baskets.",
        targetStaff: "M. Wickramasinghe",
        fromStation: "Apprentice Pool",
        targetStation: "Fryer",
        mitigatedLoad: 30,
        mitigatedQueue: 1,
        resolved: false
      },
      {
        id: "dir-relief-hotkitchen",
        stationId: "station-1",
        priority: "MEDIUM",
        title: "👨‍🍳 LINE RELIEF SYNC: Station 1 (Hot Kitchen) requires relief line trainee for continuous ticket pass.",
        actionText: "Deploy R. Dissanayake to Hot Kitchen line as relief cook for high-volume wok handling.",
        targetStaff: "R. Dissanayake",
        fromStation: "Trainee Pool",
        targetStation: "Hot Kitchen",
        mitigatedLoad: 40,
        mitigatedQueue: 1,
        resolved: false
      }
    ];

    for (const fb of fallbackDirectives) {
      if (results.length >= 3) break;
      if (stabilizedSet.has(fb.targetStation)) continue; // Skip stabilized stations
      if (!resolvedSet.has(fb.id) && !results.some(r => r.id === fb.id || r.targetStation === fb.targetStation)) {
        results.push(fb);
      }
    }

    return results.slice(0, 3);
  };

  // Dynamically auto-update directives whenever stationsList, staff, custom surges, resolved directives, dish surges, or stabilized stations change
  useEffect(() => {
    const dyn = generateDynamicDirectives(
      stationsList,
      data?.staff || [],
      customSurges,
      resolvedDirectiveIds,
      stationDishAnalysis?.surgeAlerts || [],
      stabilizedStations
    );
    setDirectives(dyn);
  }, [stationsList, customSurges, resolvedDirectiveIds, data?.staff, stationDishAnalysis?.surgeAlerts, stabilizedStations]);

  // Auto-pop up alert modal as soon as high volume of orders arrives for ANY station/category
  useEffect(() => {
    if (stationDishAnalysis?.surgeAlerts?.length > 0) {
      const hasUndismissed = stationDishAnalysis.surgeAlerts.some(
        a => !dismissedSurgeStations.has(a.station || a.stationName) && !stabilizedStations.has(a.station || a.stationName)
      );
      if (hasUndismissed) {
        setShowSurgeModal(true);
      } else {
        setShowSurgeModal(false);
      }
    } else {
      setShowSurgeModal(false);
    }
  }, [stationDishAnalysis?.surgeAlerts, dismissedSurgeStations, stabilizedStations]);

  // Fetch metrics data dynamically from FastAPI backend
  useEffect(() => {
    fetchKitchenData();
  }, []);

  const fetchKitchenData = async () => {
    try {
      setLoading(true);
      const res = await axios.get("http://localhost:8000/api/kitchen/metrics");
      const backendData = res.data;

      setData(backendData);

      try {
        const trendsRes = await axios.get("http://localhost:8000/api/kitchen/workload-analytics-trends");
        if (trendsRes?.data?.success) {
          setWorkloadAnalytics(trendsRes.data);
        }
      } catch (trendErr) {
        console.warn("⚠️ Workload analytics trends endpoint offline, using local model:", trendErr);
      }

      console.log("✅ Backend API connected successfully:", backendData);
    } catch (err) {
      console.error("❌ Failed to load kitchen metrics, using fallback:", err);
      setData({
        researcher: "Pahesara H.H.D.S (IT23349292)",
        module: "Component 2: Kitchen Efficiency and Staff Optimization Analytics",
        overall_kitchen_efficiency: "98.2%",
        avg_ticket_fulfillment_time: "6.8 mins",
        actual_total_load: 121.0,
        predicted_total_load: 114.6,
        active_bottlenecks_count: 2,
        ml_model_evaluation: {
          model_name: "XGBoost Regressor (XGBRegressor + Multi-Output Station Predictor)",
          short_name: "XGBoost",
          mae: 27.13,
          rmse: 31.58,
          cv_5fold_mae: 23.65,
          r2_score: 0.941,
          mape: "5.9%",
          cross_val_accuracy: "94.1%",
          dataset_days_trained: 92,
          features_used: ["lag_1", "lag_2", "lag_3", "lag_7", "rolling_avg_3", "rolling_avg_7", "day_of_week", "is_weekend", "month"]
        },
        stations: [
          { id: "station-1", name: "Hot Kitchen", actual_load: 64.1, predicted_load: 60.7, active_cooks: 2, recommended_cooks: 3, avg_prep_time_mins: 8.5, target_prep_time_mins: 6.0, queue_length: 14, load_level: 92, predicted_load_level: 87, bottleneck_status: "High Delay Risk", action: "Reallocate S. Fernando from Cold Salad to Hot Kitchen based on skill matching" },
          { id: "station-2", name: "Grill", actual_load: 18.2, predicted_load: 17.2, active_cooks: 1, recommended_cooks: 2, avg_prep_time_mins: 14.0, target_prep_time_mins: 10.0, queue_length: 9, load_level: 84, predicted_load_level: 79, bottleneck_status: "Moderate Queue Load", action: "Reallocate T. Silva to Grill & prep protein cuts based on skill matching" },
          { id: "station-3", name: "Cold Salad", actual_load: 16.9, predicted_load: 16.0, active_cooks: 2, recommended_cooks: 1, avg_prep_time_mins: 3.0, target_prep_time_mins: 4.0, queue_length: 2, load_level: 30, predicted_load_level: 28, bottleneck_status: "Underutilized", action: "Reassign S. Fernando to Hot Kitchen during peak rush" },
          { id: "station-4", name: "Pizza", actual_load: 14.5, predicted_load: 13.8, active_cooks: 2, recommended_cooks: 2, avg_prep_time_mins: 5.2, target_prep_time_mins: 5.0, queue_length: 4, load_level: 55, predicted_load_level: 52, bottleneck_status: "Smooth Flow", action: "Maintain current deck oven line pacing" },
          { id: "station-5", name: "Fryer", actual_load: 7.3, predicted_load: 6.9, active_cooks: 1, recommended_cooks: 1, avg_prep_time_mins: 3.5, target_prep_time_mins: 4.0, queue_length: 2, load_level: 40, predicted_load_level: 38, bottleneck_status: "Smooth Flow", action: "Maintain current line staffing & prep batch oil temperature" }
        ],
        staff: DEFAULT_STAFF_30,
        hourly_peak_forecast: [
          { hour: "07:00", predicted_orders: 28, staff_required: 4, actual_staff: 4 },
          { hour: "08:00 (Breakfast Peak)", predicted_orders: 76, staff_required: 6, actual_staff: 6 },
          { hour: "09:00", predicted_orders: 58, staff_required: 5, actual_staff: 5 },
          { hour: "10:00", predicted_orders: 32, staff_required: 4, actual_staff: 4 },
          { hour: "11:00", predicted_orders: 24, staff_required: 4, actual_staff: 4 },
          { hour: "12:00", predicted_orders: 68, staff_required: 7, actual_staff: 6 },
          { hour: "13:00 (Lunch Peak)", predicted_orders: 95, staff_required: 8, actual_staff: 8 },
          { hour: "14:00", predicted_orders: 45, staff_required: 5, actual_staff: 5 },
          { hour: "15:00", predicted_orders: 18, staff_required: 3, actual_staff: 3 },
          { hour: "16:00", predicted_orders: 22, staff_required: 3, actual_staff: 3 },
          { hour: "17:00", predicted_orders: 38, staff_required: 5, actual_staff: 4 },
          { hour: "18:00", predicted_orders: 74, staff_required: 7, actual_staff: 7 },
          { hour: "19:00 (Dinner Peak)", predicted_orders: 115, staff_required: 9, actual_staff: 7 },
          { hour: "20:00 (Dinner Rush)", predicted_orders: 105, staff_required: 9, actual_staff: 8 },
          { hour: "21:00", predicted_orders: 52, staff_required: 5, actual_staff: 6 }
        ],
        ai_allocation_suggestions: []
      });
    } finally {
      setLoading(false);
    }
  };

  const handleExecuteDirective = async (directive) => {
    // If this is a night surge off-duty morning staff directive, assign via dedicated off-duty handler
    if (directive.isNightOffDutySupport && directive.candidate) {
      await handleAssignOffDutyMorningStaff(directive.candidate, directive.targetStation);
      setDirectives(prev => prev.filter(d => d.id !== directive.id));
      setResolvedDirectiveIds(prev => new Set([...prev, directive.id]));
      return;
    }

    // 1. Register station reassignment for automated 2-order fulfillment tracking
    registerStationReassignment(directive.targetStation, directive.targetStaff, directive.fromStation || "Cold Salad");

    // 2. Mark this directive as in-progress fulfillment
    setDirectives(prev => prev.map(d => d.id === directive.id ? { ...d, inProgressFulfillment: true } : d));

    // 3. Persist reallocation to backend CSV logger
    try {
      await axios.post("http://localhost:8000/api/kitchen/reallocate", {
        chef_name: directive.targetStaff,
        staff_name: directive.targetStaff,
        from_station: directive.fromStation || "Cold Salad",
        to_station: directive.targetStation,
        reason: directive.title
      });
    } catch (apiErr) {
      console.warn("Could not post to /api/kitchen/reallocate:", apiErr);
    }

    // 4. Update stations capacity and staff matrices dynamically
    if (data && data.stations) {
      const updatedStations = data.stations.map(st => {
        if (st.id === directive.stationId || st.name === directive.targetStation) {
          const currentCooks = st.active_cooks || 2;
          return {
            ...st,
            active_cooks: currentCooks + 1,
            bottleneck_status: "Relieved — Extra Cook Assigned",
            action: `Optimal staffing restored — ${directive.targetStaff} reallocated based on skill matching`
          };
        }
        return st;
      });

      const updatedStaff = (data.staff || []).map(s => {
        if (s.name && s.name.includes(directive.targetStaff)) {
          return {
            ...s,
            assigned_station: `${directive.targetStation} (Reallocated via AI)`,
            isReallocated: true,
            reallocatedTo: directive.targetStation
          };
        }
        return s;
      });

      setData(prev => ({
        ...prev,
        stations: updatedStations,
        staff: updatedStaff
      }));
    }

    setDismissedToast(`⚡ Dynamic Reallocation Triggered: ${directive.targetStaff} reassigned to ${directive.targetStation}! Complete 2 orders on KDS to normalize.`);
    setTimeout(() => setDismissedToast(""), 4500);
  };

  const handleSimulateSurge = () => {
    const newId = `dir-surge-${Date.now()}`;
    const newDirective = {
      id: newId,
      stationId: "station-1",
      priority: "CRITICAL",
      title: `🚨 REAL-TIME QUEUE SURGE (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}): Ticket queue at Hot Kitchen surged to 18 tickets!`,
      actionText: "Reallocate S. Fernando from Cold Salad to Hot Kitchen immediately to clear queue overload",
      targetStaff: "S. Fernando",
      targetStation: "Hot Kitchen",
      mitigatedLoad: 50,
      mitigatedQueue: 3,
      resolved: false
    };

    setStabilizedStations(prev => {
      const next = new Set(prev);
      next.delete("Hot Kitchen");
      return next;
    });
    setStationSurgeFulfillment(prev => {
      const next = { ...prev };
      delete next["Hot Kitchen"];
      return next;
    });

    setCustomSurges(prev => [newDirective, ...prev]);

    if (data && data.stations) {
      const updatedStations = data.stations.map(st => {
        if (st.id === "station-1" || st.name === "Hot Kitchen") {
          return {
            ...st,
            load_level: 98,
            actual_load: Number(((st.actual_load || 64.1) + 12).toFixed(1)),
            queue_length: 18,
            bottleneck_status: "Critical Queue Surge",
            action: "Reallocate S. Fernando from Cold Salad immediately based on skill matching"
          };
        }
        return st;
      });
      setData({ ...data, stations: updatedStations });
    }

    setDismissedToast("🚨 New real-time queue alert popped up! High order volume detected at Hot Kitchen.");
    setTimeout(() => setDismissedToast(""), 4000);
  };

  const handleResetDirectives = () => {
    setResolvedDirectiveIds(new Set());
    setCustomSurges([]);
    setStabilizedStations(new Set());
    setStationSurgeFulfillment({});
    setData(prev => {
      if (!prev || !prev.staff) return prev;
      const resetStaff = prev.staff.map(s => ({
        ...s,
        assigned_station: s.assigned_station ? s.assigned_station.replace(" (Reallocated via AI)", "") : s.assigned_station,
        isReallocated: false,
        reallocatedTo: undefined
      }));
      return { ...prev, staff: resetStaff };
    });
    setDismissedToast("✅ Directives & Staff Allocations reset to standard kitchen roster.");
    setTimeout(() => setDismissedToast(""), 3500);
  };

  // Dynamic staff reallocation handler linked with backend
  const handleExecuteStaffReallocation = async (targetStaffName, fromStation, targetStation, reason = "Surge reallocation") => {
    const cleanStaffName = (targetStaffName || "").split('(')[0].trim();
    const cleanFrom = (fromStation || "Prep Station").split('(')[0].replace(" (Reallocated via AI)", "").trim();
    const cleanTo = (targetStation || "Hot Kitchen").trim();

    registerStationReassignment(cleanTo, cleanStaffName, cleanFrom);

    try {
      // 1. Send to backend reallocation endpoint
      await axios.post("http://localhost:8000/api/kitchen/reallocate", {
        staff_name: cleanStaffName,
        from_station: cleanFrom,
        to_station: cleanTo,
        reason: reason
      });
    } catch (err) {
      console.warn("Backend reallocation call failed, applying client-side state update:", err);
    }

    // 2. Update local staff state
    setData(prev => {
      if (!prev || !prev.staff) return prev;
      const updatedStaff = prev.staff.map(member => {
        if (member.name.toLowerCase().includes(cleanStaffName.toLowerCase()) || cleanStaffName.toLowerCase().includes(member.name.toLowerCase())) {
          return {
            ...member,
            assigned_station: `${cleanTo} (Reallocated via AI)`,
            isReallocated: true,
            reallocatedTo: cleanTo,
            originalStation: member.originalStation || cleanFrom
          };
        }
        return member;
      });

      // Update station cook count in local state
      const updatedStations = (prev.stations || []).map(st => {
        if (st.name === cleanTo) {
          return { ...st, active_cooks: (st.active_cooks || 3) + 1 };
        }
        if (st.name === cleanFrom && (st.active_cooks || 3) > 1) {
          return { ...st, active_cooks: Math.max(1, (st.active_cooks || 3) - 1) };
        }
        return st;
      });

      return { ...prev, staff: updatedStaff, stations: updatedStations };
    });

    // Update dynamic reallocation fair-share history so candidate automatically rotates to next staff
    setStaffReallocationHistory(prev => {
      const updated = {
        ...prev,
        [cleanStaffName]: (prev[cleanStaffName] || 0) + 1,
        [targetStaffName]: (prev[targetStaffName] || 0) + 1
      };
      try {
        localStorage.setItem('kds_staff_reallocation_history', JSON.stringify(updated));
      } catch (e) { }
      return updated;
    });

    setDismissedToast(`⚡ Staff Reallocation Executed: ${cleanStaffName} reassigned to ${cleanTo} station! Staff Matrix updated.`);
    setTimeout(() => setDismissedToast(""), 4500);

    // Refresh metrics and orders from backend to sync state
    setTimeout(() => {
      fetchKitchenData();
      fetchLiveOrders();
    }, 600);
  };

  const handleRotateCandidate = (stationName) => {
    setCandidateRotationOffsets(prev => ({
      ...prev,
      [stationName]: (prev[stationName] || 0) + 1
    }));
    setDismissedToast(`🔄 Rotated candidate pool for ${stationName}. Displaying next qualified staff from roster.`);
    setTimeout(() => setDismissedToast(""), 3000);
  };

  const handleRevertStaffStation = async (targetStaffName, originalStation) => {
    const cleanStaffName = (targetStaffName || "").split('(')[0].trim();
    const revertTarget = (originalStation || "Hot Kitchen").replace(" (Reallocated via AI)", "").trim();

    try {
      await axios.post("http://localhost:8000/api/kitchen/reallocate", {
        staff_name: cleanStaffName,
        from_station: "Reallocated",
        to_station: revertTarget,
        reason: "Reverting staff assignment back to home station"
      });
    } catch (err) {
      console.warn("Backend revert call failed:", err);
    }

    setData(prev => {
      if (!prev || !prev.staff) return prev;
      const updatedStaff = prev.staff.map(member => {
        if (member.name.toLowerCase().includes(cleanStaffName.toLowerCase()) || cleanStaffName.toLowerCase().includes(member.name.toLowerCase())) {
          return {
            ...member,
            assigned_station: revertTarget,
            isReallocated: false,
            reallocatedTo: undefined
          };
        }
        return member;
      });
      return { ...prev, staff: updatedStaff };
    });

    setDismissedToast(`✓ Staff Assignment Reverted: ${cleanStaffName} returned to ${revertTarget}.`);
    setTimeout(() => setDismissedToast(""), 3500);

    setTimeout(() => {
      fetchKitchenData();
      fetchLiveOrders();
    }, 600);
  };

  // --- Automated AI Upskilling System Handlers & Calculations ---
  const handleRunUpskillAudit = async () => {
    setIsAuditingUpskill(true);
    try {
      const res = await axios.get("http://localhost:8000/api/kitchen/upskilling-recommendations");
      if (res?.data && Array.isArray(res.data)) {
        setUpskillingData(res.data);
        setDismissedToast(`🤖 Automated AI Audit Complete: ${res.data.length} personalized pathways updated! (<50% Threshold Rules Active)`);
      } else {
        setDismissedToast("🤖 Upskilling recommendations refreshed.");
      }
    } catch (e) {
      console.error("Failed to run upskill audit:", e);
      setDismissedToast("⚠️ Could not refresh upskilling data. Check backend connection.");
    } finally {
      setIsAuditingUpskill(false);
      setTimeout(() => setDismissedToast(""), 4500);
    }
  };

  const handleSimulateEfficiencyDrop = async (targetId = simulatedStaffEmpId || 'EMP30', effScore = 42) => {
    setIsSimulatingEfficiencyDrop(true);
    try {
      const res = await axios.post("http://localhost:8000/api/kitchen/simulate-low-efficiency", {
        emp_id: targetId,
        efficiency_rating: effScore
      });
      if (res.data?.success) {
        if (Array.isArray(res.data.all_recommendations)) {
          setUpskillingData(res.data.all_recommendations);
        }
        // Also update local staff data so UI matrix reflects the dropped efficiency immediately
        setData(prev => {
          if (!prev || !prev.staff) return prev;
          const updatedStaff = prev.staff.map(s => {
            if (s.emp_id === targetId || s.id === targetId) {
              return { ...s, efficiency_rating: effScore };
            }
            return s;
          });
          return { ...prev, staff: updatedStaff };
        });
        setDismissedToast(`🚨 Automated Alert: ${targetId} efficiency dropped to ${effScore}% (< 50% Threshold)! Emergency 3-Month Supervised Apprenticeship triggered.`);
      }
    } catch (e) {
      console.error("Simulation error:", e);
      setDismissedToast("⚠️ Simulation failed. Check backend connection.");
    } finally {
      setTimeout(() => setDismissedToast(""), 5500);
    }
  };

  const handleResetSimulatedEfficiency = async () => {
    setIsSimulatingEfficiencyDrop(false);
    try {
      const res = await axios.post("http://localhost:8000/api/kitchen/reset-simulated-efficiency", {});
      if (res.data?.success) {
        if (Array.isArray(res.data.all_recommendations)) {
          setUpskillingData(res.data.all_recommendations);
        }
        const metricsRes = await axios.get("http://localhost:8000/api/kitchen/metrics");
        if (metricsRes?.data) setData(metricsRes.data);
        setDismissedToast("✅ Efficiency drop simulation reset. Baseline staff efficiency restored.");
      }
    } catch (e) {
      console.error("Reset error:", e);
      setDismissedToast("⚠️ Failed to reset simulation.");
    } finally {
      setTimeout(() => setDismissedToast(""), 4000);
    }
  };

  const fetchPrivateStaffProfile = async () => {
    const token = currentUser?.token;
    if (!token) return;
    setPrivateProfileLoading(true);
    try {
      const res = await axios.get("http://localhost:8000/api/kitchen/my-profile/me", {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data && res.data.profile) {
        setPrivateProfileData(res.data);
      }
    } catch (e) {
      console.error("Failed to fetch private staff profile:", e);
    } finally {
      setPrivateProfileLoading(false);
    }
  };

  useEffect(() => {
    if (!isAdmin && currentUser?.token) {
      fetchPrivateStaffProfile();
    }
  }, [isAdmin, currentUser?.token, refreshTrigger]);

  const handleChangeOwnPassword = async (e) => {
    e.preventDefault();
    setPasswordError('');
    if (passwordForm.next.trim().length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      return;
    }
    if (passwordForm.next !== passwordForm.confirm) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    setPasswordSaving(true);
    try {
      await axios.post(
        "http://localhost:8000/api/auth/change-password",
        {
          current_password: passwordForm.current,
          new_password: passwordForm.next
        },
        { headers: { Authorization: `Bearer ${currentUser?.token || ''}` } }
      );
      setShowChangePasswordModal(false);
      setMustChangePassword(false);
      try {
        const raw = localStorage.getItem('smart_restaurant_user');
        if (raw) {
          const parsed = JSON.parse(raw);
          parsed.must_change_password = false;
          localStorage.setItem('smart_restaurant_user', JSON.stringify(parsed));
        }
      } catch (storageErr) { }
      setPasswordForm({ current: '', next: '', confirm: '' });
      setDismissedToast('Password updated securely (stored as PBKDF2-SHA256 hash).');
      setTimeout(() => setDismissedToast(''), 5000);
    } catch (err) {
      setPasswordError(err.response?.data?.detail || 'Failed to update password.');
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleAdminIssueLogin = async (staffMember) => {
    const empId = String(staffMember.emp_id || staffMember.id || '').toUpperCase();
    if (!empId) return;
    if (!currentUser?.token) {
      setDismissedToast('Please sign out and sign in again as Admin to issue login credentials.');
      setTimeout(() => setDismissedToast(''), 5000);
      return;
    }
    setIssuingLoginEmpId(empId);
    try {
      const res = await axios.post(
        `http://localhost:8000/api/auth/admin/reset-password/${empId}`,
        {},
        { headers: { Authorization: `Bearer ${currentUser.token}` } }
      );
      if (res.data?.email && res.data?.temp_password) {
        setCopiedCredField('');
        setNewlyProvisionedCreds({
          emp_id: res.data.emp_id || empId,
          name: staffMember.name || empId,
          email: res.data.email,
          temp_password: res.data.temp_password,
          mode: 'reset'
        });
      }
    } catch (err) {
      setDismissedToast(err.response?.data?.detail || 'Failed to issue login credentials.');
      setTimeout(() => setDismissedToast(''), 5000);
    } finally {
      setIssuingLoginEmpId(null);
    }
  };

  const handleCopyCredential = (field, value) => {
    try {
      navigator.clipboard.writeText(value);
      setCopiedCredField(field);
      setTimeout(() => setCopiedCredField(''), 2000);
    } catch (e) { }
  };

  // Sync persisted manager enrollments from backend so Enroll state survives reload
  useEffect(() => {
    if (!isAdmin) return;
    axios.get("http://localhost:8000/api/kitchen/enrollments")
      .then((res) => {
        const list = res.data?.enrollments || [];
        if (list.length > 0) {
          setEnrolledPathways(prev => {
            const next = { ...prev };
            list.forEach(item => {
              const key1 = `${item.emp_id}-${item.station}`;
              const entry = {
                enrolledAt: item.enrolled_at || 'Enrolled',
                status: item.status || 'Enrolled',
                mentor: item.mentor,
                programTitle: item.program_title
              };
              next[key1] = entry;
            });
            return next;
          });
        }
      })
      .catch(() => {});
  }, [isAdmin, refreshTrigger]);

  const handleUpdateMyCourseStatus = async (programTitle, nextStatus) => {
    if (!loggedInEmpId || !currentUser?.token) return;
    setUpdatingCourseTitle(programTitle);
    try {
      await axios.patch(
        `http://localhost:8000/api/kitchen/enrollments/${loggedInEmpId}`,
        {
          program_title: programTitle,
          status: nextStatus
        },
        { headers: { Authorization: `Bearer ${currentUser.token}` } }
      );
      await fetchPrivateStaffProfile();
      setDismissedToast(`Updated "${programTitle}" to ${nextStatus}.`);
    } catch (e) {
      console.error("Course status update error:", e);
      setDismissedToast("Failed to update training status.");
    } finally {
      setUpdatingCourseTitle(null);
      setTimeout(() => setDismissedToast(""), 4000);
    }
  };

  const handleEnrollUpskillPathway = async (rec) => {
    const enrollId = rec.Enrollment_Id || `${rec.Chef_ID}-${rec.Target_Station}`;
    try {
      await Promise.allSettled([
        axios.post("http://localhost:8000/api/kitchen/upskilling/enroll", {
          enrollment_id: enrollId,
          chef_id: rec.Chef_ID,
          chef_name: rec.Chef_Name,
          program_title: rec.Program_Title,
          target_station: rec.Target_Station
        }),
        axios.post("http://localhost:8000/api/kitchen/enrollments", {
          emp_id: rec.Chef_ID,
          chef_name: rec.Chef_Name,
          program_title: rec.Program_Title,
          program_type: rec.Program_Type || "Targeted Course",
          station: rec.Target_Station || "",
          duration: rec.Duration || "2 Weeks",
          mentor: rec.Mentor || "Station Lead",
          priority: rec.Priority || "MEDIUM",
          enrolled_by: currentUser?.name || "System Administrator"
        })
      ]);
      const newEntry = {
        enrolledAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        status: 'Enrolled',
        mentor: rec.Mentor,
        programTitle: rec.Program_Title
      };
      setEnrolledPathways(prev => {
        const updated = { ...prev, [enrollId]: newEntry };
        try {
          localStorage.setItem('upskilling_enrolled_pathways', JSON.stringify(updated));
        } catch (e) { }
        return updated;
      });
      setDismissedToast(`${rec.Chef_Name} enrolled in "${rec.Program_Title}" — synced to their private profile.`);
    } catch (e) {
      console.error("Enrollment error:", e);
      setEnrolledPathways(prev => ({
        ...prev,
        [enrollId]: {
          enrolledAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          status: 'Enrolled',
          mentor: rec.Mentor,
          programTitle: rec.Program_Title
        }
      }));
      setDismissedToast(`${rec.Chef_Name} enrolled locally in "${rec.Program_Title}".`);
    } finally {
      setTimeout(() => setDismissedToast(""), 5000);
    }
  };

  const filteredUpskillingData = useMemo(() => {
    return (upskillingData || []).filter(u => {
      // Program filter
      if (upskillProgramFilter !== 'ALL') {
        if (upskillProgramFilter === 'CRITICAL') {
          if (u.Station_Risk_Level !== 'CRITICAL' && u.Priority !== 'CRITICAL') return false;
        } else if (upskillProgramFilter === 'ENROLLED') {
          if (!enrolledPathways?.[u.Enrollment_Id]) return false;
        } else if (u.Program_Type !== upskillProgramFilter) {
          return false;
        }
      }
      // Station filter
      if (upskillStationFilter !== 'ALL') {
        const targetClean = (u.Target_Station || '').toLowerCase();
        const filterClean = upskillStationFilter.toLowerCase();
        if (!targetClean.includes(filterClean)) return false;
      }
      // Search query
      if (upskillSearchQuery.trim()) {
        const q = upskillSearchQuery.toLowerCase();
        const nameMatch = (u.Chef_Name || '').toLowerCase().includes(q);
        const idMatch = (u.Chef_ID || '').toLowerCase().includes(q);
        const stationMatch = (u.Target_Station || '').toLowerCase().includes(q);
        const actionMatch = (u.Recommended_Action || '').toLowerCase().includes(q);
        const mentorMatch = (u.Mentor || '').toLowerCase().includes(q);
        const progMatch = (u.Program_Title || '').toLowerCase().includes(q);
        if (!nameMatch && !idMatch && !stationMatch && !actionMatch && !mentorMatch && !progMatch) return false;
      }
      return true;
    });
  }, [upskillingData, upskillProgramFilter, upskillStationFilter, upskillSearchQuery, enrolledPathways]);

  const upskillStats = useMemo(() => {
    let below50Count = 0;
    let apprenticeshipCount = 0;
    let targetedCourseCount = 0;
    let crossStationCount = 0;
    let criticalCount = 0;

    (upskillingData || []).forEach(u => {
      const score = Number(u.Current_Skill_Score) || 0;
      if (score <= 2.5 || (u.Trigger_Reason || '').includes('< 50%') || (u.Proficiency_Pct && parseInt(u.Proficiency_Pct) < 50)) {
        below50Count++;
      }
      if (u.Program_Type === 'Supervised Apprenticeship') apprenticeshipCount++;
      if (u.Program_Type === 'Targeted Culinary Course') targetedCourseCount++;
      if (u.Program_Type === 'Cross-Station Training') crossStationCount++;
      if (u.Station_Risk_Level === 'CRITICAL' || u.Priority === 'CRITICAL') criticalCount++;
    });

    return {
      total: upskillingData?.length || 0,
      below50Count,
      apprenticeshipCount,
      targetedCourseCount,
      crossStationCount,
      criticalCount,
      enrolledCount: Object.keys(enrolledPathways || {}).length
    };
  }, [upskillingData, enrolledPathways]);

  const stationSurgeConfigs = [
    {
      station: "Pizza",
      icon: "🍕",
      label: "Pizza Station",
      defaultDish: "Artisan Wood-Fired Margherita Pizza",
      badgeColor: "bg-orange-500",
      textColor: "text-orange-600 dark:text-orange-400",
      borderColor: "border-orange-500",
      bgSoft: "bg-orange-50 dark:bg-orange-950/40",
      description: "Woodfired oven pizza orders"
    },
    {
      station: "Hot Kitchen",
      icon: "🍳",
      label: "Hot Kitchen",
      defaultDish: "Chicken Kottu Roti Supreme",
      badgeColor: "bg-red-500",
      textColor: "text-red-600 dark:text-red-400",
      borderColor: "border-red-500",
      bgSoft: "bg-red-50 dark:bg-red-950/40",
      description: "Wok, Kottu & Rice cooking orders"
    },
    {
      station: "Grill",
      icon: "🥩",
      label: "Grill Station",
      defaultDish: "Prime Beef Sirloin Medallion",
      badgeColor: "bg-rose-500",
      textColor: "text-rose-600 dark:text-rose-400",
      borderColor: "border-rose-500",
      bgSoft: "bg-rose-50 dark:bg-rose-950/40",
      description: "Steak & charbroiled grill orders"
    },
    {
      station: "Cold Salad",
      icon: "🥗",
      label: "Cold Salad Station",
      defaultDish: "Cold Avocado Garden Salad",
      badgeColor: "bg-emerald-500",
      textColor: "text-emerald-600 dark:text-emerald-400",
      borderColor: "border-emerald-500",
      bgSoft: "bg-emerald-50 dark:bg-emerald-950/40",
      description: "Fresh bowls, greens & cold salads"
    },
    {
      station: "Fryer",
      icon: "🍤",
      label: "Fryer Station",
      defaultDish: "Crispy Salt & Pepper Calamari",
      badgeColor: "bg-amber-500",
      textColor: "text-amber-600 dark:text-amber-400",
      borderColor: "border-amber-500",
      bgSoft: "bg-amber-50 dark:bg-amber-950/40",
      description: "Deep fryer basket & crispy appetizers"
    }
  ];

  const handleSimulateStationSurge = async (targetStation = "Pizza", count = 10, customDish = null) => {
    try {
      setSimulatingSurge(true);
      setSimulatingSurgeStation(targetStation);
      setShowStationSurgeMenu(false);

      // Un-dismiss and un-stabilize this station so pop-up alert appears
      setDismissedSurgeStations(prev => {
        const next = new Set(prev);
        next.delete(targetStation);
        return next;
      });
      setStabilizedStations(prev => {
        const next = new Set(prev);
        next.delete(targetStation);
        return next;
      });
      setStationSurgeFulfillment(prev => {
        const next = { ...prev };
        delete next[targetStation];
        return next;
      });

      await axios.post("http://localhost:8000/api/kitchen/simulate-dish-surge", {
        station: targetStation,
        order_count: count,
        count: count,
        dish_name: customDish
      });

      setDismissedToast(`🚨 ${targetStation} Surge Simulation: ${count} incoming orders injected! Alert monitoring active.`);
      setTimeout(() => setDismissedToast(""), 5000);

      await fetchLiveOrders();
      await fetchKitchenData();
      setShowSurgeModal(true);
    } catch (err) {
      console.error("Failed to simulate dish surge:", err);
      const cfg = stationSurgeConfigs.find(c => c.station === targetStation) || stationSurgeConfigs[0];
      const dish = customDish || cfg.defaultDish;
      const surgeTickets = Array.from({ length: count }).map((_, i) => ({
        id: `sim-${targetStation.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}-${i}`,
        order_number: 900 + i,
        table_no: `Table ${(i % 8) + 1}`,
        status: "pending",
        order_type: "Dine-in",
        station_name: targetStation,
        created_at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        items: [
          { name: dish, quantity: 1, unit_price: 2400 }
        ]
      }));
      setLiveOrders(prev => [...surgeTickets, ...prev]);
      setShowSurgeModal(true);
      setDismissedToast(`⚡ Local Surge Fallback: ${count} ${targetStation} orders added!`);
      setTimeout(() => setDismissedToast(""), 4500);
    } finally {
      setSimulatingSurge(false);
      setSimulatingSurgeStation(null);
    }
  };

  const handleSimulatePizzaSurge = () => handleSimulateStationSurge("Pizza", 10);

  const handleResetSurgeOrders = async () => {
    try {
      await axios.post("http://localhost:8000/api/kitchen/reset-dish-surge");
      await axios.post("http://localhost:8000/api/kitchen/reset-reallocations");
      setLiveOrders(prev => prev.filter(o => !String(o.order_number).startsWith("9") && !String(o.id).includes("sim-")));
      setDismissedSurgeStations(new Set());
      setStabilizedStations(new Set());
      setStationSurgeFulfillment({});
      setShowSurgeModal(false);
      setDismissedToast("✓ All station surge orders and active staff transfers cleared successfully.");
      setTimeout(() => setDismissedToast(""), 3500);
      await fetchLiveOrders();
      await fetchKitchenData();
    } catch (err) {
      console.warn("Reset surge error:", err);
      setLiveOrders(prev => prev.filter(o => !String(o.order_number).startsWith("9") && !String(o.id).includes("sim-")));
      setDismissedSurgeStations(new Set());
      setStabilizedStations(new Set());
      setStationSurgeFulfillment({});
      setShowSurgeModal(false);
      setDismissedToast("✓ Cleared surge tickets locally.");
      setTimeout(() => setDismissedToast(""), 3000);
    }
  };

  const handleResetPizzaSurge = handleResetSurgeOrders;

  const handleDismissSurgeModal = () => {
    if (stationDishAnalysis?.surgeAlerts) {
      setDismissedSurgeStations(prev => {
        const next = new Set(prev);
        stationDishAnalysis.surgeAlerts.forEach(a => next.add(a.station || a.stationName));
        return next;
      });
    }
    setShowSurgeModal(false);
  };

  const [showOrderSimulatorModal, setShowOrderSimulatorModal] = useState(false);
  const [nextOrderNumCounter, setNextOrderNumCounter] = useState(1044);
  const [selectedTableNo, setSelectedTableNo] = useState("Table 05");
  const [selectedPriority, setSelectedPriority] = useState("Normal");
  const [menuSearchQuery, setMenuSearchQuery] = useState("");

  const [menuItems, setMenuItems] = useState([
    { id: "hk-1", name: "Chicken Fried Rice", category: "Hot Kitchen", station: "Hot Kitchen", icon: "🍳", checked: true, size: "Medium", qty: 2, defaultStaff: "K. Perera (Senior Line Chef)" },
    { id: "hk-2", name: "Chicken Kottu", category: "Hot Kitchen", station: "Hot Kitchen", icon: "🍳", checked: true, size: "Medium", qty: 1, defaultStaff: "R. Dissanayake (Kitchen Trainee)" },
    { id: "hk-3", name: "Cheese Kottu Special", category: "Hot Kitchen", station: "Hot Kitchen", icon: "🍳", checked: false, size: "Large", qty: 1, defaultStaff: "K. Perera (Senior Line Chef)" },
    { id: "hk-4", name: "Sri Lankan Fish Curry & Rice", category: "Hot Kitchen", station: "Hot Kitchen", icon: "🍲", checked: false, size: "Regular", qty: 1, defaultStaff: "K. Perera (Senior Line Chef)" },
    { id: "gr-1", name: "Jumbo Grilled Seafood Platter", category: "Grill", station: "Grill", icon: "🥩", checked: true, size: "Regular", qty: 1, defaultStaff: "T. Silva (Prep Cook)" },
    { id: "gr-2", name: "Charbroiled BBQ Chicken Steak", category: "Grill", station: "Grill", icon: "🥩", checked: false, size: "Large", qty: 1, defaultStaff: "T. Silva (Prep Cook)" },
    { id: "cs-1", name: "Cold Avocado Garden Salad", category: "Cold Salad", station: "Cold Salad", icon: "🥗", checked: false, size: "Regular", qty: 1, defaultStaff: "S. Fernando (Junior Chef)" },
    { id: "cs-2", name: "Mediterranean Feta Salad", category: "Cold Salad", station: "Cold Salad", icon: "🥗", checked: false, size: "Medium", qty: 1, defaultStaff: "S. Fernando (Junior Chef)" },
    { id: "pz-1", name: "Devilled Chicken Pizza", category: "Pizza", station: "Pizza", icon: "🍕", checked: true, size: "Large (15\")", qty: 1, defaultStaff: "A. Jayasinghe (Station Lead)" },
    { id: "pz-2", name: "BBQ Chicken Pizza", category: "Pizza", station: "Pizza", icon: "🍕", checked: false, size: "Medium (12\")", qty: 1, defaultStaff: "A. Jayasinghe (Station Lead)" },
    { id: "pz-3", name: "Seafood Supreme Pizza", category: "Pizza", station: "Pizza", icon: "🍕", checked: false, size: "Large (15\")", qty: 1, defaultStaff: "A. Jayasinghe (Station Lead)" },
    { id: "fy-1", name: "Hot Butter Cuttlefish", category: "Fryer", station: "Fryer", icon: "🍤", checked: true, size: "Medium", qty: 1, defaultStaff: "M. Wickramasinghe (Kitchen Trainee)" },
    { id: "fy-2", name: "Crispy Vegetable Samosas", category: "Fryer", station: "Fryer", icon: "🥟", checked: false, size: "Portion (6 pcs)", qty: 1, defaultStaff: "M. Wickramasinghe (Kitchen Trainee)" },
    { id: "bv-1", name: "Coca-Cola / Sprite", category: "Beverages", station: "Beverage Station", icon: "🥤", checked: true, size: "500ml", qty: 2, defaultStaff: "Beverage Counter" },
    { id: "bv-2", name: "Fresh Mango Iced Tea", category: "Beverages", station: "Beverage Station", icon: "🥤", checked: false, size: "Regular Glass", qty: 2, defaultStaff: "Beverage Counter" }
  ]);

  const toggleMenuItem = (id) => {
    setMenuItems(prev => prev.map(item => item.id === id ? { ...item, checked: !item.checked } : item));
  };

  const updateItemSize = (id, size) => {
    setMenuItems(prev => prev.map(item => item.id === id ? { ...item, size } : item));
  };

  const updateItemQty = (id, delta) => {
    setMenuItems(prev => prev.map(item => item.id === id ? { ...item, qty: Math.max(1, item.qty + delta) } : item));
  };

  const [kitchenOrders, setKitchenOrders] = useState([
    {
      id: "ord-1042",
      orderNo: "1042",
      table: "Table 04",
      timestamp: "7:05 PM",
      waiterApp: "Waiter Mobile Terminal #2",
      priority: "Normal",
      cookingTasks: [
        { item: "2 × Chicken Fried Rice (Medium)", assignedStaff: "K. Perera (Senior Line Chef)", status: "In Prep" },
        { item: "1 × Chicken Kottu (Medium)", assignedStaff: "R. Dissanayake (Kitchen Trainee)", status: "In Prep" }
      ],
      beverageTasks: [
        { item: "2 × Coke (500ml)", assignedStaff: "Beverage Counter", status: "Ready" }
      ],
      grillTasks: [],
      coldTasks: [],
      pizzaTasks: [],
      fryerTasks: []
    },
    {
      id: "ord-1043",
      orderNo: "1043",
      table: "Table 09",
      timestamp: "7:08 PM",
      waiterApp: "Waiter Mobile Terminal #1",
      priority: "Rush / High",
      cookingTasks: [
        { item: "1 × Cheese Kottu Special (Large)", assignedStaff: "K. Perera (Senior Line Chef)", status: "In Prep" }
      ],
      pizzaTasks: [
        { item: "1 × Devilled Chicken Pizza (Large 15\")", assignedStaff: "A. Jayasinghe (Station Lead)", status: "In Prep" }
      ],
      beverageTasks: [
        { item: "3 × Fresh Mango Iced Tea", assignedStaff: "Beverage Counter", status: "In Prep" }
      ],
      grillTasks: [
        { item: "1 × Jumbo Grilled Seafood Platter", assignedStaff: "T. Silva (Prep Cook)", status: "In Prep" }
      ],
      coldTasks: [],
      fryerTasks: [
        { item: "1 × Hot Butter Cuttlefish (Medium)", assignedStaff: "M. Wickramasinghe (Kitchen Trainee)", status: "In Prep" }
      ]
    }
  ]);

  const activeRoutedOrders = liveOrders
    .filter(o => o.status === 'pending' || o.status === 'in_prep')
    .map(ord => {
      const cookingTasks = [];
      const grillTasks = [];
      const coldTasks = [];
      const pizzaTasks = [];
      const fryerTasks = [];
      const beverageTasks = [];

      (ord.items || []).forEach(it => {
        const station = getStationForDish(it.name);
        const taskObj = {
          item: `${it.quantity} × ${it.name}`,
          assignedStaff: getStaffForStation(station),
          status: ord.status === 'in_prep' ? 'In Prep' : 'Queued'
        };

        if (station === 'Hot Kitchen') cookingTasks.push(taskObj);
        else if (station === 'Grill') grillTasks.push(taskObj);
        else if (station === 'Cold Salad') coldTasks.push(taskObj);
        else if (station === 'Pizza') pizzaTasks.push(taskObj);
        else if (station === 'Fryer') fryerTasks.push(taskObj);
        else beverageTasks.push(taskObj);
      });

      return {
        id: ord.id,
        orderNo: `${ord.order_number}`,
        table: ord.table_no,
        timestamp: ord.created_at,
        waiterApp: ord.order_type === 'Dine-In' ? 'Waiter Mobile Terminal' : `${ord.order_type} Channel`,
        priority: ord.customer_note?.toLowerCase().includes('rush') || ord.customer_note?.toLowerCase().includes('urgent') ? 'Rush / High' : 'Normal',
        status: ord.status,
        cookingTasks,
        grillTasks,
        coldTasks,
        pizzaTasks,
        fryerTasks,
        beverageTasks
      };
    });

  const displayKitchenOrders = activeRoutedOrders.length > 0 ? activeRoutedOrders : kitchenOrders;

  const handleCreateMobileOrder = async (e) => {
    e.preventDefault();
    const timestampNow = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const currentOrderNo = nextOrderNumCounter;

    const selectedItems = menuItems.filter(i => i.checked);
    if (selectedItems.length === 0) {
      setDismissedToast("⚠️ Please select at least one menu item to place the order.");
      setTimeout(() => setDismissedToast(""), 3500);
      return;
    }

    // Submit order to FastAPI backend so it reflects across POS & Kitchen
    try {
      const allItemsPayload = selectedItems.map(i => ({
        menu_id: i.id.startsWith("menu-") ? i.id : (
          i.name.includes("Kottu") ? "menu-01" :
            i.name.includes("Salmon") ? "menu-02" :
              i.name.includes("Waffle") ? "menu-03" :
                i.name.includes("Salad") ? "menu-04" :
                  i.name.includes("Steak") ? "menu-05" :
                    i.name.includes("Smoothie") || i.name.includes("Tea") ? "menu-06" :
                      i.name.includes("Pizza") ? "menu-07" : "menu-08"
        ),
        quantity: i.qty
      }));

      const payload = {
        table_no: selectedTableNo,
        order_type: "Dine-In",
        items: allItemsPayload,
        customer_note: `Mobile Waiter Terminal Order (${selectedPriority} Priority)`
      };

      const res = await axios.post("http://localhost:8000/api/orders", payload);
      const createdOrder = res.data?.order;
      setDismissedToast(`📱 Order #${createdOrder?.order_number || currentOrderNo} received & synced across Orders & POS + KDS!`);
      setTimeout(() => setDismissedToast(""), 4500);
      await fetchLiveOrders();
      if (onRefresh) onRefresh();
    } catch (err) {
      console.warn("Could not post to /api/orders, fallback:", err);
      setDismissedToast(`📱 Order #${currentOrderNo} placed locally.`);
      setTimeout(() => setDismissedToast(""), 4500);
    }

    const newCookingTasks = selectedItems
      .filter(i => i.station === "Hot Kitchen" || i.category === "Hot Kitchen")
      .map(i => ({ item: `${i.qty} × ${i.name} (${i.size})`, assignedStaff: i.defaultStaff, status: "In Prep" }));

    const newGrillTasks = selectedItems
      .filter(i => i.station === "Grill" || i.category === "Grill")
      .map(i => ({ item: `${i.qty} × ${i.name} (${i.size})`, assignedStaff: i.defaultStaff, status: "In Prep" }));

    const newColdTasks = selectedItems
      .filter(i => i.station === "Cold Salad" || i.category === "Cold Salad")
      .map(i => ({ item: `${i.qty} × ${i.name} (${i.size})`, assignedStaff: i.defaultStaff, status: "In Prep" }));

    const newPizzaTasks = selectedItems
      .filter(i => i.station === "Pizza" || i.category === "Pizza")
      .map(i => ({ item: `${i.qty} × ${i.name} (${i.size})`, assignedStaff: i.defaultStaff, status: "In Prep" }));

    const newFryerTasks = selectedItems
      .filter(i => i.station === "Fryer" || i.category === "Fryer")
      .map(i => ({ item: `${i.qty} × ${i.name} (${i.size})`, assignedStaff: i.defaultStaff, status: "In Prep" }));

    const newBevTasks = selectedItems
      .filter(i => i.category === "Beverages" || i.station === "Beverage Station")
      .map(i => ({ item: `${i.qty} × ${i.name} (${i.size})`, assignedStaff: i.defaultStaff, status: "In Prep" }));

    const newOrder = {
      id: `ord-${currentOrderNo}-${Date.now()}`,
      orderNo: `${currentOrderNo}`,
      table: selectedTableNo,
      timestamp: timestampNow,
      waiterApp: "Waiter Mobile Terminal",
      priority: selectedPriority,
      cookingTasks: newCookingTasks,
      grillTasks: newGrillTasks,
      coldTasks: newColdTasks,
      pizzaTasks: newPizzaTasks,
      fryerTasks: newFryerTasks,
      beverageTasks: newBevTasks
    };

    setKitchenOrders(prev => [newOrder, ...prev]);
    setNextOrderNumCounter(prev => prev + 1);
    setShowOrderSimulatorModal(false);

    if (data && data.stations) {
      const updatedStations = data.stations.map(st => {
        let addedCount = 0;
        if (st.name === "Hot Kitchen" || st.id === "station-1") addedCount = newCookingTasks.length;
        else if (st.name === "Grill" || st.id === "station-2") addedCount = newGrillTasks.length;
        else if (st.name === "Cold Salad" || st.id === "station-3") addedCount = newColdTasks.length;
        else if (st.name === "Pizza" || st.id === "station-4") addedCount = newPizzaTasks.length;
        else if (st.name === "Fryer" || st.id === "station-5") addedCount = newFryerTasks.length;

        if (addedCount > 0) {
          const newQueue = st.queue_length + addedCount;
          const newPrepTime = (newQueue * 0.7 + 0.5).toFixed(1);
          const newLoad = Math.min(98, Math.max(30, Math.round((newQueue / 15) * 100)));
          const targetCooks = newQueue >= 15 ? 4 : (newQueue >= 10 ? 3 : (newQueue >= 5 ? 2 : 1));
          const newActualLoad = Number(((st.actual_load || 15) + addedCount * 1.5).toFixed(1));

          return {
            ...st,
            queue_length: newQueue,
            actual_load: newActualLoad,
            avg_prep_time_mins: newPrepTime,
            recommended_cooks: targetCooks,
            load_level: newLoad,
            bottleneck_status: newLoad >= 85 ? "Critical Queue Surge" : (newLoad >= 70 ? "High Delay Risk" : "Smooth Flow")
          };
        }
        return st;
      });
      setData({ ...data, stations: updatedStations });
    }
  };

  const handleCompleteOrderTask = (orderId, taskType, taskIdx) => {
    setKitchenOrders(prev => {
      const updated = prev.map(ord => {
        if (ord.id === orderId) {
          const updatedTasks = [...(ord[taskType] || [])];
          if (updatedTasks[taskIdx]) {
            updatedTasks[taskIdx] = { ...updatedTasks[taskIdx], status: "Prepared" };
          }
          return { ...ord, [taskType]: updatedTasks };
        }
        return ord;
      });

      return updated.filter(ord => {
        const cookDone = !ord.cookingTasks || ord.cookingTasks.length === 0 || ord.cookingTasks.every(t => t.status === "Prepared");
        const bevDone = !ord.beverageTasks || ord.beverageTasks.length === 0 || ord.beverageTasks.every(t => t.status === "Prepared");
        const grillDone = !ord.grillTasks || ord.grillTasks.length === 0 || ord.grillTasks.every(t => t.status === "Prepared");
        const coldDone = !ord.coldTasks || ord.coldTasks.length === 0 || ord.coldTasks.every(t => t.status === "Prepared");
        const pizzaDone = !ord.pizzaTasks || ord.pizzaTasks.length === 0 || ord.pizzaTasks.every(t => t.status === "Prepared");
        const fryerDone = !ord.fryerTasks || ord.fryerTasks.length === 0 || ord.fryerTasks.every(t => t.status === "Prepared");

        return !(cookDone && bevDone && grillDone && coldDone && pizzaDone && fryerDone);
      });
    });

    setDismissedToast("✨ Order task prepared & served! Completed orders automatically disappear from active dispatch.");
    setTimeout(() => setDismissedToast(""), 4000);

    if (data && data.stations) {
      const targetStationName =
        taskType === "cookingTasks" ? "Hot Kitchen" :
          taskType === "grillTasks" ? "Grill" :
            taskType === "coldTasks" ? "Cold Salad" :
              taskType === "pizzaTasks" ? "Pizza" :
                taskType === "fryerTasks" ? "Fryer" : "";

      if (targetStationName) {
        const updatedStations = data.stations.map(st => {
          if (st.name === targetStationName) {
            const newQueue = Math.max(1, st.queue_length - 1);
            const newPrepTime = (newQueue * 0.6).toFixed(1);
            const newLoad = Math.max(25, Math.round((newQueue / 15) * 100));
            const targetCooks = newQueue >= 15 ? 4 : (newQueue >= 10 ? 3 : (newQueue >= 5 ? 2 : 1));

            return {
              ...st,
              queue_length: newQueue,
              avg_prep_time_mins: newPrepTime,
              recommended_cooks: targetCooks,
              load_level: newLoad,
              bottleneck_status: newLoad >= 80 ? "High Delay Risk" : "Smooth Flow"
            };
          }
          return st;
        });
        setData({ ...data, stations: updatedStations });
      }
    }
  };

  const handleCompleteEntireOrder = async (orderId, orderNo) => {
    try {
      await axios.patch(`http://localhost:8000/api/orders/${orderId}/status`, { status: "ready" });
      await fetchLiveOrders();
      if (onRefresh) onRefresh();
    } catch (e) {
      // Local fallback
    }
    setKitchenOrders(prev => prev.filter(ord => ord.id !== orderId));
    setDismissedToast(`✨ Order #${orderNo} marked ready on pass! Dispatched to pickup pass.`);
    setTimeout(() => setDismissedToast(""), 4000);

    if (data && data.stations) {
      const updatedStations = data.stations.map(st => ({
        ...st,
        queue_length: Math.max(1, st.queue_length - 2),
        load_level: Math.max(25, st.load_level - 12)
      }));
      setData({ ...data, stations: updatedStations });
    }
  };

  const [showSelfAssessmentModal, setShowSelfAssessmentModal] = useState(false);
  const [showStaffLoginModal, setShowStaffLoginModal] = useState(false);
  const [loginStaffInput, setLoginStaffInput] = useState("M. Wickramasinghe (Kitchen Trainee)");
  const [loginPasscode, setLoginPasscode] = useState("1234");
  const [loginErrorMsg, setLoginErrorMsg] = useState("");
  const [assessmentSuccessMsg, setAssessmentSuccessMsg] = useState("");
  const [formData, setFormData] = useState({
    staffId: "staff-1",
    name: "K. Perera (Senior Line Chef)",
    assigned_station: "Hot Kitchen",
    skill_level: "Expert (Level 4)",
    skills: ["High-Volume Saute Handling & Stir-Fry", "Kottu Speed & Line Cooking"],
    skill_gap: "Advanced Pastry & Bakery",
    training_request: "Executive Kitchen Leadership & Precision Temperature Control"
  });

  const handleStaffLogin = (e) => {
    e.preventDefault();
    if (!loginPasscode || loginPasscode.trim() === "") {
      setLoginErrorMsg("Please enter your staff passcode.");
      return;
    }

    const query = loginStaffInput.trim().toLowerCase();
    const member = data.staff.find(s =>
      s.id.toLowerCase() === query ||
      s.name.toLowerCase().includes(query) ||
      query.includes(s.name.toLowerCase())
    ) || data.staff[0];

    if (member) {
      setFormData({
        staffId: member.id,
        name: member.name,
        assigned_station: member.assigned_station,
        skill_level: member.skill_level,
        skills: member.self_assessed_skills || [],
        skill_gap: member.skill_gap,
        training_request: member.training_recommendation
      });
      setLoginErrorMsg("");
      setAssessmentSuccessMsg("");
      setShowStaffLoginModal(false);
      setShowSelfAssessmentModal(true);
    }
  };

  const handleAssessmentSubmit = (e) => {
    e.preventDefault();
    if (!data) return;

    const updatedStaff = data.staff.map((member) => {
      if (member.id === formData.staffId) {
        return {
          ...member,
          name: formData.name,
          assigned_station: formData.assigned_station,
          skill_level: formData.skill_level,
          skill_gap: formData.skill_gap,
          training_recommendation: formData.training_request,
          self_assessed_skills: formData.skills
        };
      }
      return member;
    });

    setData({ ...data, staff: updatedStaff });
    setAssessmentSuccessMsg(`Self-assessment submitted successfully for ${formData.name}!`);
    setTimeout(() => {
      setAssessmentSuccessMsg("");
      setShowSelfAssessmentModal(false);
    }, 1800);
  };

  if (loading || !data) {
    return (
      <div className="glass-panel p-12 text-center text-slate-500 rounded-2xl">
        <div className="animate-spin h-8 w-8 border-2 border-orange-500 border-t-transparent rounded-full mx-auto mb-3"></div>
        <p className="text-xs font-bold font-mono">Loading Kitchen & Staff Metrics from Server...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">

      {/* Critical Efficiency Floor Alert (Below 50%) */}
      {isCriticalEfficiency && (
        <div className="p-4 rounded-2xl bg-rose-50 border-2 border-rose-500 dark:bg-rose-950/60 dark:border-rose-500/80 text-rose-950 dark:text-rose-100 shadow-xl flex items-center justify-between gap-4 animate-pulse">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-rose-600 text-white font-bold flex-shrink-0 shadow-md">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-black uppercase tracking-wider text-rose-700 dark:text-rose-400">
                  CRITICAL ALERT: Low Kitchen Overall Efficiency ({rawEfficiency})
                </h4>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white uppercase tracking-wider">
                  Below 50% Threshold
                </span>
              </div>
              <p className="text-xs font-semibold text-rose-900 dark:text-rose-200 mt-1">
                Kitchen overall efficiency has dropped to {rawEfficiency} (below the required 50% operational floor)! Immediate staff reallocation and line queue intervention required.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-VIEW NAVIGATION & ORDERS SYNC BANNER                                 */}
      {/* ========================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            onClick={() => setActiveKitchenTab('kds')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${activeKitchenTab === 'kds'
              ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
          >
            <Utensils className="h-4 w-4" />
            <span>Kitchen Display System</span>
          </button>

          <button
            onClick={() => setActiveKitchenTab('workload')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${activeKitchenTab === 'workload' || activeKitchenTab === 'optimization'
              ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
          >
            <TrendingUp className="h-4 w-4" />
            <span>Workload & Station Capacity</span>
          </button>

          <button
            onClick={() => {
              setActiveKitchenTab('staff');
              setTimeout(() => {
                const el = document.getElementById('staff-optimization-section');
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 50);
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${activeKitchenTab === 'staff'
              ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            title="Manage kitchen staff, view skill competencies, update profiles and delete staff"
          >
            <Users className="h-4 w-4" />
            <span>{isAdmin ? 'Staff Optimization & Skill Development' : 'My Profile & Training'}</span>
          </button>

          <button
            onClick={() => setActiveKitchenTab('all')}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${activeKitchenTab === 'all'
              ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
          >
            <Layers className="h-4 w-4" />
            <span>Operations Overview</span>
          </button>
        </div>

        {/* Cross-Module Shortcut */}
        {onNavigateModule && (
          <div className="flex items-center pr-2">
            <button
              onClick={() => onNavigateModule('orders')}
              className="hidden lg:flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              <span>Go to Orders & POS</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* FULL KITCHEN OPS — OVERALL EXECUTIVE SUMMARY (ALL 3 TABS UNIFIED)         */}
      {/* ========================================================================= */}
      {activeKitchenTab === 'all' && (() => {
        const allStaff = data?.staff || [];
        const allStations = data?.stations || [];
        const allTickets = liveOrders && liveOrders.length > 0 ? liveOrders : (kitchenOrders || []);
        const activeTickets = allTickets.filter(o => !['ready', 'completed', 'served', 'cancelled'].includes(String(o.status || '').toLowerCase()));
        const readyTickets = allTickets.filter(o => ['ready', 'completed', 'served'].includes(String(o.status || '').toLowerCase()));
        const avgStationLoad = allStations.length > 0
          ? Math.round(allStations.reduce((sum, st) => sum + Number(st.load_level || 0), 0) / allStations.length)
          : 0;
        const bottleneckStations = allStations.filter(st => Number(st.load_level || 0) >= 80 || /high|bottleneck|critical/i.test(String(st.bottleneck_status || '')));
        const calcStaff = allStaff.filter(s => s.performance_metrics?.status === 'calculated' && s.efficiency_rating !== null && s.efficiency_rating !== undefined);
        const teamAvgEff = calcStaff.length > 0
          ? Math.round(calcStaff.reduce((sum, s) => sum + Number(s.efficiency_rating || 0), 0) / calcStaff.length)
          : null;
        const enrolledCount = Object.keys(enrolledPathways || {}).length;
        const highPriorityUpskill = (upskillingData || []).filter(u => String(u.Priority || '').toUpperCase() === 'HIGH' || String(u.Priority || '').toUpperCase() === 'CRITICAL').length;
        const surgeDirectivesCount = stationDishAnalysis?.staffDirectivesMap?.size || 0;

        // 3-Shift Headcounts
        const morningCount = allStaff.filter(s => String(s.shift || '').includes('07:00')).length;
        const afternoonCount = allStaff.filter(s => String(s.shift || '').includes('11:00')).length;
        const nightCount = allStaff.filter(s => String(s.shift || '').includes('03:00')).length;

        // ML Risk / Peak Demand Summary
        const delayRiskPct = data?.ml_delay_risk?.delay_probability_pct ?? data?.ml_predictions?.delay_risk_pct ?? null;
        const peakOrdersPred = data?.ml_predictions?.predicted_peak_orders ?? data?.predicted_peak_orders ?? null;

        return (
          <div className="space-y-5 animate-fade-in">
            {/* Top Executive KPI Strip across all 3 Kitchen Pillars */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
              <button
                type="button"
                onClick={() => setActiveKitchenTab('kds')}
                className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Live KDS Queue
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-slate-600 dark:group-hover:text-slate-300 transition-colors" />
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                    {activeTickets.length}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                    {readyTickets.length} ready on pass
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveKitchenTab('workload')}
                className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${bottleneckStations.length > 0 ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                    Avg Station Load
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-slate-600 dark:group-hover:text-slate-300 transition-colors" />
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                    {avgStationLoad}%
                  </span>
                  <span className={`text-[11px] font-medium tabular-nums ${bottleneckStations.length > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {bottleneckStations.length > 0 ? `${bottleneckStations.length} high-load bay${bottleneckStations.length > 1 ? 's' : ''}` : 'All 5 bays smooth'}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveKitchenTab('staff')}
                className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-sky-500" />
                    {isAdmin ? 'Kitchen Workforce' : 'My Profile'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-slate-600 dark:group-hover:text-slate-300 transition-colors" />
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                    {isAdmin ? allStaff.length : (loggedInEmpId || 'Staff')}
                  </span>
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {isAdmin
                      ? (teamAvgEff !== null ? `${teamAvgEff}% avg efficiency` : '30d baseline active')
                      : 'Private portal'}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveKitchenTab('staff')}
                className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-purple-500" />
                    {isAdmin ? 'Upskilling Pathways' : 'My Training'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-slate-600 dark:group-hover:text-slate-300 transition-colors" />
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                    {isAdmin ? (upskillingData || []).length : (privateProfileData?.courses?.length ?? 0)}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                    {isAdmin ? `${enrolledCount} enrolled · ${highPriorityUpskill} priority` : `${privateProfileData?.enrolled_count ?? 0} enrolled`}
                  </span>
                </div>
              </button>
            </div>

            {/* 3-Pillar Unified Summary Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* PILLAR 1: Kitchen Display System (KDS) Summary */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-4">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div className="flex items-center gap-2">
                      <Utensils className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Kitchen Display System (KDS)</h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Live ticket flow &amp; pass dispatch summary</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveKitchenTab('kds')}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <span>Open KDS</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>

                  {/* Mini KDS Metrics */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">In Prep</span>
                      <span className="block text-lg font-bold font-mono text-slate-900 dark:text-white tabular-nums mt-0.5">{activeTickets.length}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Ready</span>
                      <span className="block text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">{readyTickets.length}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Avg Prep</span>
                      <span className="block text-lg font-bold font-mono text-slate-900 dark:text-white tabular-nums mt-0.5">{data?.avg_prep_time || '11m'}</span>
                    </div>
                  </div>

                  {/* Latest Active Tickets Snapshot */}
                  <div className="space-y-2">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Active Ticket Queue</span>
                    {activeTickets.length === 0 ? (
                      <div className="py-5 text-center rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                        All kitchen tickets are caught up — no pending orders on the pass.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border border-slate-200/70 dark:border-slate-800 rounded-xl overflow-hidden">
                        {activeTickets.slice(0, 4).map((ord, idx) => (
                          <div key={ord.id || idx} className="px-3 py-2 flex items-center justify-between gap-2 bg-white dark:bg-slate-900 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono font-bold text-slate-900 dark:text-white text-[11px] shrink-0">
                                #{ord.order_number || ord.id}
                              </span>
                              <span className="text-slate-600 dark:text-slate-300 truncate text-[11px]">
                                {ord.station_name || (ord.items?.[0]?.name) || 'Kitchen Order'}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 text-[10px]">
                              <span className="text-slate-400">{ord.table_no || ord.order_type || 'Dine-In'}</span>
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-semibold border border-amber-200/70 dark:border-amber-800/60">
                                {ord.elapsed_mins != null ? `${ord.elapsed_mins}m` : 'In Prep'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* PILLAR 2: Workload & Station Optimization Summary */}
              <div className="lg:col-span-6 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-4">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div className="flex items-center gap-2">
                      <BarChart2 className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Workload &amp; Station Optimization</h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">5-station load balance &amp; ML bottleneck watch</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveKitchenTab('workload')}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <span>Open Workload</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>

                  {/* 5-Station Live Load Bars */}
                  <div className="space-y-2.5">
                    {allStations.slice(0, 5).map((st) => {
                      const loadVal = Math.min(100, Math.max(0, Number(st.load_level || 0)));
                      const isHot = loadVal >= 80;
                      const isWarm = loadVal >= 60 && loadVal < 80;
                      return (
                        <div key={st.id || st.name} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <div className="flex items-center gap-2">
                              <span className={`w-1.5 h-1.5 rounded-full ${isHot ? 'bg-rose-500' : isWarm ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                              <span className="font-semibold text-slate-800 dark:text-slate-200">{st.name}</span>
                              <span className="text-[10px] text-slate-400 tabular-nums">({st.queue_length ?? 0} queued)</span>
                            </div>
                            <span className={`font-mono font-bold text-[11px] tabular-nums ${isHot ? 'text-rose-600 dark:text-rose-400' : isWarm ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                              {loadVal}%
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${isHot ? 'bg-rose-500' : isWarm ? 'bg-amber-500' : 'bg-emerald-500'}`}
                              style={{ width: `${loadVal}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* ML & Surge Readiness Strip */}
                  <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                    <div>
                      <span className="block text-[10px] text-slate-400">Bottlenecks</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">{bottleneckStations.length} active</span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">Surge Directives</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">{surgeDirectivesCount} pending</span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">ML Models</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {delayRiskPct !== null ? `${delayRiskPct}% risk` : (peakOrdersPred !== null ? `${peakOrdersPred} peak` : '5 Active')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* PILLAR 3: Staff Optimization & Skill Development Summary (Full Width) */}
              <div className="lg:col-span-12 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {isAdmin ? 'Staff Optimization & Skill Development' : 'My Profile & Training Summary'}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isAdmin
                          ? 'Tiered T-Shaped workforce distribution, 3-shift coverage & upskilling pathways'
                          : 'Private employee snapshot — click to manage your courses and password'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveKitchenTab('staff')}
                    className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 text-white dark:text-slate-900 flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0"
                  >
                    <span>{isAdmin ? 'Open Staff & Skills' : 'Open My Portal'}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>

                {isAdmin ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Column 1: T-Shaped Workforce Tiers */}
                    <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 space-y-2.5">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Workforce Tiers ({allStaff.length})</span>
                      <div className="space-y-1.5 text-xs">
                        {[
                          { label: 'Senior Leads', count: staffTierCounts.senior_lead, dot: 'bg-amber-500' },
                          { label: 'Float Specialists', count: staffTierCounts.float_specialist, dot: 'bg-sky-500' },
                          { label: 'Mid-Level Specialists', count: staffTierCounts.mid_level, dot: 'bg-emerald-500' },
                          { label: 'Junior & Trainees', count: staffTierCounts.junior_trainee, dot: 'bg-purple-500' }
                        ].map((t) => (
                          <div key={t.label} className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
                              <span className={`w-1.5 h-1.5 rounded-full ${t.dot}`} />
                              {t.label}
                            </span>
                            <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">{t.count}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Column 2: 3-Shift Coverage */}
                    <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 space-y-2.5">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">3-Shift Roster Coverage</span>
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
                            <Sunrise className="h-3.5 w-3.5 text-amber-500" />
                            Morning (07:00 – 16:00)
                          </span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">{morningCount}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
                            <Sun className="h-3.5 w-3.5 text-sky-500" />
                            Afternoon (11:00 – 20:00)
                          </span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">{afternoonCount}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
                            <Moon className="h-3.5 w-3.5 text-indigo-500" />
                            Night (15:00 – 23:00)
                          </span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">{nightCount}</span>
                        </div>
                      </div>
                    </div>

                    {/* Column 3: Upskilling Matrix Status */}
                    <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 space-y-2.5">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Competency &amp; Training Status</span>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-700 dark:text-slate-300 font-medium">Actionable Pathways</span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">{(upskillingData || []).length}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-700 dark:text-slate-300 font-medium">Enrolled Staff</span>
                          <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">{enrolledCount}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-700 dark:text-slate-300 font-medium">High-Priority Gaps</span>
                          <span className="font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">{highPriorityUpskill}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-700 dark:text-slate-300 font-medium">Team Avg Efficiency</span>
                          <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">{teamAvgEff !== null ? `${teamAvgEff}%` : '—'}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Signed In As</span>
                      <span className="block font-bold text-slate-900 dark:text-white mt-1">{privateProfileData?.profile?.name || currentUser?.name || loggedInEmpId}</span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Primary Station &amp; Shift</span>
                      <span className="block font-semibold text-slate-800 dark:text-slate-200 mt-1">
                        {privateProfileData?.profile?.assigned_station || '—'} &middot; {privateProfileData?.profile?.shift || '—'}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">My Training Pathways</span>
                      <span className="block font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                        {privateProfileData?.enrolled_count ?? 0} Enrolled &middot; {privateProfileData?.courses?.length ?? 0} Total
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* KITCHEN DISPLAY SYSTEM (KDS) LIVE TICKETS VIEW                            */}
      {/* ========================================================================= */}
      {activeKitchenTab === 'kds' && (
        <div className="space-y-5 animate-fade-in">

          {/* Kitchen Live KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <div
              className={`p-3.5 rounded-xl bg-white dark:bg-slate-900 border shadow-sm transition-all ${isCriticalEfficiency || efficiencyNum < 70
                ? 'border-rose-200 dark:border-rose-800/60'
                : efficiencyNum < 85
                  ? 'border-amber-200 dark:border-amber-800/60'
                  : 'border-slate-200 dark:border-slate-800'
                }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase font-bold text-slate-600 dark:text-slate-300">Kitchen Overall Efficiency</span>
                <span
                  className={`p-1.5 rounded-lg text-white shadow-2xs ${isCriticalEfficiency || efficiencyNum < 70
                    ? 'bg-rose-600'
                    : efficiencyNum < 85
                      ? 'bg-amber-600'
                      : 'bg-emerald-700'
                    }`}
                >
                  <TrendingUp className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className={`text-2xl font-black mt-1 ${isCriticalEfficiency ? 'text-rose-600 dark:text-rose-400 animate-pulse' : (efficiencyNum >= 85 ? 'text-emerald-600 dark:text-emerald-400' : efficiencyNum >= 70 ? 'text-amber-600 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400')}`}>
                {shiftEfficiency}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm transition-all">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase font-bold text-sky-800 dark:text-sky-300">Avg Ticket Fulfillment</span>
                <span className="p-1.5 rounded-lg bg-sky-700 text-white shadow-2xs">
                  <Clock className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="text-2xl font-black text-sky-700 dark:text-sky-300 mt-1">{shiftPrepTime}</div>
              <span className="text-[10px] text-sky-700/80 dark:text-sky-300/80 font-semibold">Target: ~6.0 mins</span>
            </div>

            <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/60 shadow-sm transition-all">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase font-bold text-amber-800 dark:text-amber-300">Cooking</span>
                <span className="p-1.5 rounded-lg bg-amber-600 text-white shadow-2xs">
                  <Flame className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="text-2xl font-black text-orange-600 dark:text-orange-400 mt-1">
                {pendingOrders.length + inPrepOrders.length} <span className="text-xs font-semibold text-orange-700/70 dark:text-orange-300/70">tickets</span>
              </div>
              <span className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold">{pendingOrders.length} new • {inPrepOrders.length} cooking</span>
            </div>

            <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/60 shadow-sm transition-all">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-300">Ready for Pickup</span>
                <span className="p-1.5 rounded-lg bg-emerald-700 text-white shadow-2xs">
                  <PackageCheck className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-1">
                {readyOrders.length} <span className="text-xs font-semibold text-emerald-700/75 dark:text-emerald-300/75">plates</span>
              </div>
              <span className="text-[10px] text-violet-700 dark:text-violet-400 font-bold">{completedOrders.length} served today</span>
            </div>
          </div>

          {/* KDS Live Ticket Board Container */}
          <div className="glass-panel p-6 rounded-2xl bg-white dark:bg-slate-900 border border-[#d1ded5] dark:border-slate-800 space-y-4 shadow-sm">

            {/* Top Toolbar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#e1eae4] dark:border-slate-800 pb-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <ChefHat className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                  Kitchen Display System Live Tickets
                </h3>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs px-3 py-1 rounded-full bg-gradient-to-r from-emerald-100 to-teal-100 dark:from-emerald-950/60 dark:to-teal-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 font-bold flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  Active
                </span>
                <span className="text-xs px-3 py-1 rounded-full bg-gradient-to-r from-amber-100 to-orange-100 dark:from-amber-950/60 dark:to-orange-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 font-bold flex items-center gap-1.5">
                  <Flame className="h-3.5 w-3.5 text-orange-500 dark:text-orange-400" />
                  {pendingOrders.length + inPrepOrders.length} {(pendingOrders.length + inPrepOrders.length) === 1 ? 'Ticket' : 'Tickets'}
                </span>

                {/* Pop-Up Surge Alert Opener Badge (when surge is active) */}
                {stationDishAnalysis?.surgeAlerts?.length > 0 && (
                  <button
                    onClick={() => setShowSurgeModal(true)}
                    className="px-3 py-1 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-md shadow-rose-600/30 cursor-pointer transition-all animate-pulse hover:scale-105 active:scale-95"
                    title="Open Surge Alert modal to inspect overloaded stations and qualified staff reassignments"
                  >
                    <Flame className="h-3.5 w-3.5 animate-bounce" />
                    <span>🚨 View Surge Alert ({stationDishAnalysis.surgeAlerts.length})</span>
                  </button>
                )}

                {/* Clear Surge Button */}
                {(stationDishAnalysis?.surgeAlerts?.length > 0 || liveOrders.some(o => String(o.order_number).startsWith("9") || String(o.id).includes("sim-"))) && (
                  <button
                    onClick={handleResetSurgeOrders}
                    className="px-3 py-1 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-rose-100 hover:text-rose-700 dark:hover:bg-rose-950/60 dark:hover:text-rose-300 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center gap-1.5 border border-slate-300 dark:border-slate-700 cursor-pointer transition-colors"
                    title="Clear simulated surge orders and reset staff reallocations"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Clear Surge</span>
                  </button>
                )}

                <button
                  onClick={handleRefreshTickets}
                  disabled={ordersLoading}
                  className="px-3 py-1 rounded-full bg-gradient-to-r from-sky-100 to-indigo-100 hover:from-sky-200 hover:to-indigo-200 dark:from-sky-950/60 dark:to-indigo-950/60 dark:hover:from-sky-900/70 dark:hover:to-indigo-900/70 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-75"
                  title="Force refresh live tickets & clear completed orders"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${ordersLoading ? 'animate-spin' : ''}`} />
                  <span>{ordersLoading ? 'Syncing...' : 'Refresh Tickets'}</span>
                </button>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <button
                  onClick={() => setKdsStationFilter('all')}
                  className={`px-4 py-1.5 rounded-xl text-sm font-extrabold border transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 self-start ${kdsStationFilter === 'all'
                    ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                >
                  <Layers className="h-4 w-4" />
                  <span>All Stations</span>
                </button>

                <div className="relative w-36 sm:w-40">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={kdsSearchQuery}
                    onChange={(e) => setKdsSearchQuery(e.target.value)}
                    placeholder="Search"
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-medium focus:ring-2 focus:ring-emerald-600 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {[
                  { key: 'Seafood', label: 'Seafood' },
                  { key: 'Pizza', label: 'Pizza' },
                  { key: 'Cold Salad', label: 'Cold Salad' },
                  { key: 'Dessert', label: 'Dessert' },
                  { key: 'Beverages', label: 'Beverages' }
                ].map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setKdsStationFilter(tab.key)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap cursor-pointer ${kdsStationFilter === tab.key
                      ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* KDS Real-Time Station Dish & Surge Monitor */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800/80 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                      <span>Real-Time Dish Volume & Station Load Monitor</span>
                      <span className="flex h-2 w-2 relative">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                      </span>
                    </h4>
                  </div>
                </div>
              </div>

              {/* 5-Station Real-Time Dish Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {[
                  {
                    name: "Seafood",
                    icon: "🐟",
                    label: "Seafood Station",
                    cardTheme: "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800",
                    titleTheme: "text-slate-800 dark:text-slate-200",
                    countTheme: "text-slate-900 dark:text-white",
                    cookBadge: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  },
                  {
                    name: "Pizza",
                    icon: "🍕",
                    label: "Pizza Station",
                    cardTheme: "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800",
                    titleTheme: "text-slate-800 dark:text-slate-200",
                    countTheme: "text-slate-900 dark:text-white",
                    cookBadge: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  },
                  {
                    name: "Cold Salad",
                    icon: "🥗",
                    label: "Cold Salad",
                    cardTheme: "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800",
                    titleTheme: "text-slate-800 dark:text-slate-200",
                    countTheme: "text-slate-900 dark:text-white",
                    cookBadge: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  },
                  {
                    name: "Dessert",
                    icon: "🍰",
                    label: "Dessert Station",
                    cardTheme: "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800",
                    titleTheme: "text-slate-800 dark:text-slate-200",
                    countTheme: "text-slate-900 dark:text-white",
                    cookBadge: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  },
                  {
                    name: "Beverages",
                    icon: "🍹",
                    label: "Beverages",
                    cardTheme: "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800",
                    titleTheme: "text-slate-800 dark:text-slate-200",
                    countTheme: "text-slate-900 dark:text-white",
                    cookBadge: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  }
                ].map(stCfg => {
                  const stStats = stationDishAnalysis?.stationStats?.[stCfg.name] || {
                    pendingDishes: 0,
                    activeCooks: 3,
                    isOverloaded: false,
                    ratio: 0
                  };
                  const isOver = stStats.isOverloaded;

                  return (
                    <div
                      key={stCfg.name}
                      className={`p-3 rounded-xl border transition-all shadow-2xs ${isOver
                        ? 'bg-rose-50/90 dark:bg-rose-950/50 border-2 border-rose-500 shadow-sm animate-pulse'
                        : stCfg.cardTheme
                        }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`text-xs font-black flex items-center gap-1 ${isOver ? 'text-rose-900 dark:text-rose-200' : stCfg.titleTheme}`}>
                          <span>{stCfg.icon}</span>
                          <span>{stCfg.name}</span>
                        </span>
                        <span
                          className={`text-[9px] font-black px-1.5 py-0.5 rounded-full uppercase ${isOver
                            ? 'bg-rose-600 text-white'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            }`}
                        >
                          {isOver ? 'Surge Overload' : 'Normal'}
                        </span>
                      </div>

                      <div className="mt-2 flex items-baseline justify-between">
                        <div className={`text-xl font-black ${isOver ? 'text-rose-700 dark:text-rose-300' : stCfg.countTheme}`}>
                          {stStats.pendingDishes} <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">dishes</span>
                        </div>
                        <div className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isOver ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200' : stCfg.cookBadge}`}>
                          {stStats.activeCooks || stStats.currentCooks || 1} {(stStats.activeCooks || stStats.currentCooks || 1) === 1 ? 'cook' : 'cooks'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Dynamic Station Surge Alert Banner with One-Click Staff Reassignment */}
              {stationDishAnalysis?.surgeAlerts?.map((alert, alertIdx) => {
                const targetStation = alert.station || alert.stationName || "Pizza";
                return (
                  <div
                    key={alert.station || alert.stationName || alertIdx}
                    className="p-4 rounded-xl bg-gradient-to-r from-rose-50 to-amber-50 dark:from-rose-950/60 dark:to-amber-950/40 border-2 border-rose-500 shadow-md space-y-3"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-rose-200 dark:border-rose-900/60 pb-2.5">
                      <div className="flex items-center gap-2">
                        <div className="p-2 rounded-xl bg-rose-600 text-white font-bold animate-bounce">
                          <Flame className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-xs font-black uppercase text-rose-900 dark:text-rose-200 tracking-wider">
                              🚨 SURGE ALERT: {(targetStation || "PIZZA").toUpperCase()} STATION OVERLOADED ({alert.pendingDishes || 0} Incoming Dishes)
                            </h4>
                          </div>
                        </div>
                      </div>

                      {alert.recommendedStaff?.length > 1 && (
                        <button
                          onClick={async () => {
                            for (const cand of alert.recommendedStaff) {
                              await handleExecuteStaffReallocation(
                                cand.staffName,
                                cand.currentStation || cand.fromStation || "Prep Station",
                                targetStation,
                                `Multi-staff surge deployment to ${targetStation}`
                              );
                            }
                          }}
                          className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs shadow-md cursor-pointer flex items-center gap-1.5 self-start md:self-auto shrink-0 transition-transform active:scale-95"
                        >
                          <Zap className="h-4 w-4" />
                          <span>Reassign All Qualified Staff ({alert.recommendedStaff.length})</span>
                        </button>
                      )}
                    </div>

                    {/* Qualified Candidates Recommendation Cards */}
                    <div>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
                        <span className="text-[11px] font-black uppercase text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                          Qualified Staff Recommended for Immediate Transfer ({alert.recommendedStaff?.length || 0} Options):
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {alert.recommendedStaff?.map((cand, idx) => {
                          const candName = (cand.staffName || "Chef").split('(')[0].trim();
                          const candFrom = cand.currentStation || cand.fromStation || "Prep Station";
                          const candScore = cand.stationSkillScore || cand.skillRating || 4;
                          const isFloat = (cand.staffName || "").toLowerCase().includes("float") || (cand.skillLevel || "").toLowerCase().includes("float");

                          return (
                            <div
                              key={cand.staffId || idx}
                              className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-rose-200 dark:border-rose-900/80 shadow-2xs flex flex-col justify-between gap-2.5 hover:border-purple-300 transition-colors"
                            >
                              <div className="space-y-1">
                                <div className="flex items-center justify-between gap-1">
                                  <div className="flex items-center gap-1.5">
                                    <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-black ${isFloat ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200' : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                                      }`}>
                                      {isFloat ? 'FL' : 'CH'}
                                    </div>
                                    <span className="text-xs font-black text-slate-900 dark:text-white">
                                      {candName}
                                    </span>
                                  </div>
                                  <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300 dark:border-amber-700 shrink-0">
                                    {candScore}★ {targetStation}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                                  Base: <span className="font-semibold text-slate-700 dark:text-slate-300">{candFrom}</span> • <span className="text-emerald-700 dark:text-emerald-400 font-bold">{cand.efficiency != null ? `${cand.efficiency}% Eff` : 'Efficiency data pending'}</span>
                                </div>
                              </div>

                              <button
                                onClick={() => handleExecuteStaffReallocation(cand.staffName, candFrom, targetStation, `Direct surge reallocation to ${targetStation}`)}
                                className="w-full px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-bold text-xs shadow-xs cursor-pointer flex items-center justify-center gap-1 transition-transform"
                                title={`Reassign ${candName} from ${candFrom} to ${targetStation}`}
                              >
                                <Zap className="h-3.5 w-3.5" />
                                <span>Reassign to {targetStation}</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 4-Column Ticket Flow Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">

              {/* Column 1: Pending (New Incoming Orders) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-blue-500" /> NEW INCOMING ORDERS ({pendingOrders.length})
                  </span>
                </div>

                <div className="space-y-3">
                  {pendingOrders.length === 0 ? (
                    <div className="p-8 rounded-xl border border-dashed border-[#d1ded5] dark:border-slate-800 text-center text-xs text-slate-400 font-medium space-y-1">
                      <ChefHat className="h-8 w-8 text-slate-300 dark:text-slate-700 mx-auto" />
                      <p>No new pending orders</p>
                      <p className="text-[10px] text-slate-400">All incoming tickets have been started</p>
                    </div>
                  ) : (
                    pendingOrders.map(ord => (
                      <div key={ord.id} className="p-4 rounded-xl bg-[#f8faf9] dark:bg-slate-800/90 border border-[#d1ded5] dark:border-slate-700 shadow-sm space-y-2.5">
                        <div className="flex items-center justify-between border-b border-[#e1eae4] dark:border-slate-700 pb-2">
                          <span className="font-extrabold text-sm text-slate-900 dark:text-white">{ord.order_number} ({ord.table_no})</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-900 dark:text-blue-300">
                            {ord.created_at}
                          </span>
                        </div>

                        <div className="space-y-1">
                          {ord.items.map((it, idx) => (
                            <div key={idx} className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                              <span>{it.quantity}x {it.name}</span>
                              <span className="text-slate-500 font-mono">Rs. {it.unit_price * it.quantity}</span>
                            </div>
                          ))}
                        </div>

                        {/* FIFO Ingredients Breakdown */}
                        {ord.ingredients_deducted?.length > 0 && (
                          <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-[10px] space-y-1 text-emerald-950 dark:text-emerald-300">
                            <span className="font-bold flex items-center gap-1">
                              <PackageCheck className="h-3 w-3 text-emerald-600" /> Smart FIFO Batches Used:
                            </span>
                            {ord.ingredients_deducted.map((ing, i) => (
                              <div key={i} className="text-slate-600 dark:text-slate-400 font-medium">
                                • {ing.amount_kg}kg {ing.item.split('(')[0]} ({ing.batch})
                              </div>
                            ))}
                          </div>
                        )}

                        {ord.customer_note && (
                          <p className="text-[10px] text-blue-900 dark:text-blue-300 italic bg-blue-50 dark:bg-blue-950/50 p-1.5 rounded">
                            "{ord.customer_note}"
                          </p>
                        )}

                        {(() => {
                          const recommendedCook = getRecommendedCookForOrder(ord);

                          return (
                        <div className="pt-2 border-t border-[#e1eae4] dark:border-slate-700 space-y-2">
                          <span className="text-[10px] font-bold text-slate-500">{getTicketDisplayStation(ord)}</span>
                          <div className="flex flex-col gap-1.5">
                            <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                              {recommendedCook
                                ? `Suggested cook: ${recommendedCook.name} • ${recommendedCook.stationSkillScore}/5★ ${recommendedCook.targetStation}`
                                : 'No qualified cook (3★+) available for this station'}
                            </span>
                            <button
                              disabled={!recommendedCook}
                              onClick={() => recommendedCook && handleUpdateOrderStatus(ord.id, 'in_prep', recommendedCook)}
                              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center justify-center gap-1 shadow-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <Flame className="h-3.5 w-3.5" /> Assign & Start Cooking
                            </button>
                          </div>
                        </div>
                          );
                        })()}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Column 2: Ongoing / In Prep (Cooking) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500 animate-pulse" /> ONGOING COOKING ({inPrepOrders.length})
                  </span>
                </div>

                <div className="space-y-3">
                  {inPrepOrders.length === 0 ? (
                    <div className="p-8 rounded-xl border border-dashed border-[#d1ded5] dark:border-slate-800 text-center text-xs text-slate-400 font-medium space-y-1">
                      <Flame className="h-8 w-8 text-slate-300 dark:text-slate-700 mx-auto" />
                      <p>No tickets currently cooking</p>
                      <p className="text-[10px] text-slate-400">Select a new order from left to start cooking</p>
                    </div>
                  ) : (
                    inPrepOrders.map(ord => (
                      <div key={ord.id} className="p-4 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-700/60 shadow-sm space-y-2.5">
                        <div className="flex items-center justify-between border-b border-amber-200 dark:border-amber-800 pb-2">
                          <span className="font-extrabold text-sm text-amber-950 dark:text-amber-200">{ord.order_number} ({ord.table_no})</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-200 flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {ord.elapsed_mins || 0}m / {ord.target_prep_mins || 8}m
                          </span>
                        </div>

                        <div className="space-y-1">
                          {ord.items.map((it, idx) => (
                            <div key={idx} className="text-xs font-bold text-slate-900 dark:text-white">
                              {it.quantity}x {it.name}
                            </div>
                          ))}
                        </div>

                        <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                          Responsible cook: <span className="text-slate-800 dark:text-slate-200">{ord.assigned_staff_name || 'Not assigned'}</span>
                        </div>

                        {ord.customer_note && (
                          <p className="text-[10px] text-amber-900 dark:text-amber-300 italic bg-amber-100/60 dark:bg-amber-950/60 p-1.5 rounded">
                            "{ord.customer_note}"
                          </p>
                        )}

                        <div className="pt-2 border-t border-amber-200 dark:border-amber-800 flex items-center justify-between">
                          <span className="text-[10px] font-bold text-amber-800 dark:text-amber-400">{getTicketDisplayStation(ord)}</span>
                          <button
                            onClick={() => handleUpdateOrderStatus(ord.id, 'ready')}
                            className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1 shadow-sm transition-colors cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" /> Mark Ready on Pass
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Column 3: Ready for Pickup / Pass */}
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> READY FOR PICKUP ({readyOrders.length})
                  </span>
                </div>

                <div className="space-y-3">
                  {readyOrders.length === 0 ? (
                    <div className="p-8 rounded-xl border border-dashed border-[#d1ded5] dark:border-slate-800 text-center text-xs text-slate-400 font-medium space-y-1">
                      <CheckCircle2 className="h-8 w-8 text-slate-300 dark:text-slate-700 mx-auto" />
                      <p>No plates waiting on pass</p>
                      <p className="text-[10px] text-slate-400">Plates will appear here once marked ready</p>
                    </div>
                  ) : (
                    readyOrders.map(ord => (
                      <div key={ord.id} className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-700/60 shadow-sm space-y-2.5">
                        <div className="flex items-center justify-between border-b border-emerald-200 dark:border-emerald-800 pb-2">
                          <span className="font-extrabold text-sm text-emerald-950 dark:text-emerald-200">{ord.order_number} ({ord.table_no})</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-200 dark:bg-emerald-900 text-emerald-900 dark:text-emerald-200">
                            {ord.order_type || 'Dine-In'}
                          </span>
                        </div>

                        <div className="space-y-1">
                          {ord.items.map((it, idx) => (
                            <div key={idx} className="text-xs font-bold text-slate-900 dark:text-white">
                              {it.quantity}x {it.name}
                            </div>
                          ))}
                        </div>

                        <div className="pt-2 border-t border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2">
                          <span className="text-xs font-mono font-bold text-emerald-800 dark:text-emerald-300">Rs. {ord.total_amount_lkr}</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => handleUpdateOrderStatus(ord.id, 'in_prep', null, true)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/60 dark:hover:bg-amber-900 text-amber-900 dark:text-amber-200 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                              title="Send this ticket back for rework"
                            >
                              <RefreshCw className="h-3 w-3" /> Rework
                            </button>
                            <button
                              onClick={() => handleUpdateOrderStatus(ord.id, 'completed')}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-black dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Served
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Column 4: Completed Orders */}
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-400" /> COMPLETED ORDERS ({completedOrders.length})
                  </span>
                  {completedOrders.length > 0 && (
                    <button
                      onClick={handleClearCompletedOrders}
                      className="text-[10px] text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 font-bold underline cursor-pointer"
                      title="Clear completed orders from screen"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {completedOrders.length === 0 ? (
                    <div className="p-8 rounded-xl border border-dashed border-[#d1ded5] dark:border-slate-800 text-center text-xs text-slate-400 font-medium space-y-1">
                      <CheckCheck className="h-8 w-8 text-slate-300 dark:text-slate-700 mx-auto" />
                      <p>No completed orders</p>
                      <p className="text-[10px] text-slate-400">Served orders will display here</p>
                    </div>
                  ) : (
                    completedOrders.slice(0, 6).map(ord => {
                      const isDineIn = ord.order_type === 'Dine-In';
                      const isTableOccupied = ord.table_status === 'dining' || ord.table_status === 'occupied';

                      return (
                        <div key={ord.id} className="p-3.5 rounded-xl bg-white dark:bg-slate-800 border border-[#d1ded5] dark:border-slate-700 shadow-sm space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-900 dark:text-white">{ord.order_number} ({ord.table_no})</span>
                            <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-0.5">
                              <CheckCheck className="h-3 w-3" /> Served
                            </span>
                          </div>

                          <div className="text-[11px] text-slate-600 dark:text-slate-300 font-medium">
                            {ord.items.map(it => `${it.quantity}x ${it.name}`).join(', ')}
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-[#e1eae4] dark:border-slate-700 text-[10px]">
                            <span className="text-slate-500 font-mono font-bold">Rs. {ord.total_amount_lkr}</span>

                            {isDineIn && (
                              isTableOccupied ? (
                                <button
                                  onClick={() => handleFreeTable(ord.table_no)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold flex items-center gap-1 shadow-sm transition-all hover:scale-105 cursor-pointer"
                                  title="Customers departed. Click to mark table free."
                                >
                                  <Armchair className="h-3 w-3" /> Clear & Free Table
                                </button>
                              ) : (
                                <span className="text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-1">
                                  ✓ Table Cleared
                                </span>
                              )
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* Workload & Station Capacity View */}
      {(activeKitchenTab === 'workload' || activeKitchenTab === 'optimization') && (
        <div className="glass-panel p-6 rounded-2xl space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Kitchen Efficiency & Dynamic Staff Optimization</h2>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1.5">
              <div className="flex items-center gap-4 flex-wrap justify-end">
                <div className="text-right">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold uppercase">Kitchen Overall Efficiency</span>
                  <div className={`text-xl font-black ${isCriticalEfficiency ? 'text-rose-600 dark:text-rose-400 animate-pulse' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {shiftEfficiency}
                  </div>
                </div>
                <div className="text-right border-l border-slate-200 dark:border-slate-800 pl-4">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold uppercase">Avg Prep Time</span>
                  <div className="text-xl font-black text-slate-900 dark:text-white">{shiftPrepTime}</div>
                </div>
                <div className="text-right border-l border-slate-200 dark:border-slate-800 pl-4">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold uppercase">Actual Total Load</span>
                  <div className="text-xl font-black text-orange-600 dark:text-orange-400">
                    {dynamicActualTotal}
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 ml-1">orders</span>
                  </div>
                </div>
                <div className="text-right border-l border-slate-200 dark:border-slate-800 pl-4">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold uppercase">Predicted Total Load</span>
                  <div className="text-xl font-black text-sky-600 dark:text-sky-400">
                    {dynamicPredictedTotal}
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 ml-1">orders</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Toast Notification */}
          {dismissedToast && (
            <div className="p-3.5 rounded-xl bg-emerald-600 text-white font-bold text-xs shadow-lg flex items-center justify-between gap-2 animate-bounce">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                <span>{dismissedToast}</span>
              </div>
              <button onClick={() => setDismissedToast("")} className="text-white hover:text-slate-200 text-xs font-black cursor-pointer">✕</button>
            </div>
          )}

          {/* ========================================================================= */}
          {/* 3-MONTH KITCHEN WORKLOAD ANALYTICS */}
          {/* ========================================================================= */}
          {(() => {
            const defaultWorkloadAnalytics = {
              three_month_analysis: {
                total_days_analyzed: 92,
                date_range: "01 Jan 2026 – 07 Apr 2026",
                total_raw_line_items: 13642,
                total_kitchen_food_dishes: 7223,
                total_station_items: 14808,
                total_period_revenue_lkr: 24960600.0,
                avg_daily_kitchen_dishes: 78.5,
                peak_day_dishes: 163,
                busiest_station: "Beverages (60.5%)",
                station_distribution: {
                  "Seafood": { name: "Seafood Station", dishes: 3682, pct: 24.9, color: "#0284c7", icon: "🐟" },
                  "Pizza": { name: "Pizza Station", dishes: 877, pct: 5.9, color: "#ea580c", icon: "🍕" },
                  "Cold Salad": { name: "Cold Salad Station", dishes: 970, pct: 6.6, color: "#059669", icon: "🥗" },
                  "Dessert": { name: "Dessert Station", dishes: 320, pct: 2.2, color: "#db2777", icon: "🍰" },
                  "Beverages": { name: "Beverages", dishes: 8959, pct: 60.5, color: "#7c3aed", icon: "🍹" }
                }
              },
              predicted_weekly_orders: {
                expected_total_orders: 3140,
                expected_kitchen_dishes: 582,
                expected_weekly_revenue_lkr: 3698000.0,
                weekly_trend_direction: "UPWARD (+4.8%)",
                weekly_growth_pct: 4.8,
                confidence_level_pct: 94.6,
                confidence_interval: "2,980 – 3,290 orders",
                busiest_projected_day: "Friday (510 orders)",
                recommended_cook_hours_weekly: 336,
                recommended_full_time_cooks: 7,
                station_expected_dishes: {
                  "Seafood": 225,
                  "Pizza": 145,
                  "Cold Salad": 95,
                  "Dessert": 65,
                  "Beverages": 52
                }
              },
              predicted_daily_orders: [
                { day_name: "Today", date: "2026-10-15", formatted_date: "15 Oct", predicted_orders: 417, predicted_kitchen_dishes: 84, revenue_lkr: 497040.0, bar_height_pct: 77, efficiency_rate: "95.1%", top_selling_dish: "Chicken Kottu Roti Supreme", station_lead: "Seafood", required_cooks: 6, rush_peak: "19:00 Dinner Rush (115 orders/hr)", status: "Active Today" },
                { day_name: "Tomorrow", date: "2026-10-16", formatted_date: "16 Oct", predicted_orders: 465, predicted_kitchen_dishes: 92, revenue_lkr: 562000.0, bar_height_pct: 87, efficiency_rate: "94.8%", top_selling_dish: "Grilled Atlantic Salmon Steak", station_lead: "Seafood", required_cooks: 7, rush_peak: "13:00 Lunch Rush (98 orders/hr)", status: "Predicted" },
                { day_name: "Sat", date: "2026-10-17", formatted_date: "17 Oct", predicted_orders: 510, predicted_kitchen_dishes: 108, revenue_lkr: 645000.0, bar_height_pct: 100, efficiency_rate: "95.1%", top_selling_dish: "Prime Beef Sirloin Medallion", station_lead: "Seafood", required_cooks: 9, rush_peak: "19:30 Weekend Dinner Surge (125 orders/hr)", status: "Predicted" },
                { day_name: "Sun", date: "2026-10-18", formatted_date: "18 Oct", predicted_orders: 490, predicted_kitchen_dishes: 102, revenue_lkr: 612400.0, bar_height_pct: 95, efficiency_rate: "93.8%", top_selling_dish: "Artisan Wood-Fired Margherita Pizza", station_lead: "Pizza", required_cooks: 8, rush_peak: "18:30 Family Dinner Rush (110 orders/hr)", status: "Predicted" },
                { day_name: "Mon", date: "2026-10-19", formatted_date: "19 Oct", predicted_orders: 442, predicted_kitchen_dishes: 89, revenue_lkr: 538900.0, bar_height_pct: 83, efficiency_rate: "95.1%", top_selling_dish: "Belgian Berry & Banana Waffle", station_lead: "Dessert", required_cooks: 7, rush_peak: "08:30 Sunday Brunch Surge (88 orders/hr)", status: "Predicted" },
                { day_name: "Tue", date: "2026-10-20", formatted_date: "20 Oct", predicted_orders: 380, predicted_kitchen_dishes: 76, revenue_lkr: 440200.0, bar_height_pct: 68, efficiency_rate: "93.8%", top_selling_dish: "Chicken Kottu Roti Supreme", station_lead: "Seafood", required_cooks: 5, rush_peak: "13:00 Corporate Lunch (75 orders/hr)", status: "Predicted" },
                { day_name: "Wed", date: "2026-10-21", formatted_date: "21 Oct", predicted_orders: 428, predicted_kitchen_dishes: 86, revenue_lkr: 512000.0, bar_height_pct: 79, efficiency_rate: "95.1%", top_selling_dish: "Prime Beef Sirloin Medallion", station_lead: "Seafood", required_cooks: 6, rush_peak: "19:00 Mid-Week Dinner (84 orders/hr)", status: "Predicted" }
              ],
              weekly_order_trends: [
                { week_number: 1, week_label: "Wk 1", period: "01 Jan – 07 Jan", kitchen_dishes: 763, total_orders: 4120, avg_daily_orders: 588.6, wow_growth_pct: 0.0, status: "Historical" },
                { week_number: 2, week_label: "Wk 2", period: "08 Jan – 14 Jan", kitchen_dishes: 626, total_orders: 3380, avg_daily_orders: 482.9, wow_growth_pct: -18.0, status: "Historical" },
                { week_number: 3, week_label: "Wk 3", period: "15 Jan – 21 Jan", kitchen_dishes: 631, total_orders: 3410, avg_daily_orders: 487.1, wow_growth_pct: +0.8, status: "Historical" },
                { week_number: 4, week_label: "Wk 4", period: "22 Jan – 28 Jan", kitchen_dishes: 685, total_orders: 3700, avg_daily_orders: 528.6, wow_growth_pct: +8.6, status: "Historical" },
                { week_number: 5, week_label: "Wk 5", period: "29 Jan – 04 Feb", kitchen_dishes: 652, total_orders: 3520, avg_daily_orders: 502.9, wow_growth_pct: -4.8, status: "Historical" },
                { week_number: 6, week_label: "Wk 6", period: "05 Feb – 11 Feb", kitchen_dishes: 706, total_orders: 3810, avg_daily_orders: 544.3, wow_growth_pct: +8.3, status: "Historical" },
                { week_number: 7, week_label: "Wk 7", period: "12 Feb – 18 Feb", kitchen_dishes: 637, total_orders: 3440, avg_daily_orders: 491.4, wow_growth_pct: -9.8, status: "Historical" },
                { week_number: 8, week_label: "Wk 8", period: "19 Feb – 25 Feb", kitchen_dishes: 652, total_orders: 3520, avg_daily_orders: 502.9, wow_growth_pct: +2.4, status: "Historical" },
                { week_number: 9, week_label: "Wk 9", period: "26 Feb – 04 Mar", kitchen_dishes: 670, total_orders: 3620, avg_daily_orders: 517.1, wow_growth_pct: +2.8, status: "Historical" },
                { week_number: 10, week_label: "Wk 10", period: "05 Mar – 11 Mar", kitchen_dishes: 615, total_orders: 3320, avg_daily_orders: 474.3, wow_growth_pct: -8.2, status: "Historical" },
                { week_number: 11, week_label: "Wk 11", period: "12 Mar – 18 Mar", kitchen_dishes: 590, total_orders: 3190, avg_daily_orders: 455.7, wow_growth_pct: -4.1, status: "Historical" },
                { week_number: 12, week_label: "Wk 12", period: "19 Mar – 25 Mar", kitchen_dishes: 605, total_orders: 3270, avg_daily_orders: 467.1, wow_growth_pct: +2.5, status: "Historical" },
                { week_number: 13, week_label: "Wk 13", period: "26 Mar – 01 Apr", kitchen_dishes: 580, total_orders: 3130, avg_daily_orders: 447.1, wow_growth_pct: -4.1, status: "Historical" },
                { week_number: 14, week_label: "Wk 14", period: "02 Apr – 07 Apr", kitchen_dishes: 560, total_orders: 3020, avg_daily_orders: 431.4, wow_growth_pct: -3.4, status: "Historical" },
                { week_number: 15, week_label: "Wk 15 (Forecast)", period: "Upcoming 7 Days", kitchen_dishes: 582, total_orders: 3140, avg_daily_orders: 448.6, wow_growth_pct: +4.8, status: "Predicted" }
              ],
              day_of_week_seasonality: [
                { day: "Monday", avg_orders: 380, avg_dishes: 76, multiplier: 0.88, note: "Moderate start of week" },
                { day: "Tuesday", avg_orders: 405, avg_dishes: 81, multiplier: 0.94, note: "Steady mid-week lunch" },
                { day: "Wednesday", avg_orders: 428, avg_dishes: 86, multiplier: 0.99, note: "Balanced dining flow" },
                { day: "Thursday", avg_orders: 435, avg_dishes: 87, multiplier: 1.01, note: "Evening dining uptick" },
                { day: "Friday", avg_orders: 510, avg_dishes: 108, multiplier: 1.18, note: "Weekly peak dinner rush" },
                { day: "Saturday", avg_orders: 490, avg_dishes: 102, multiplier: 1.14, note: "High family & takeaway rush" },
                { day: "Sunday", avg_orders: 442, avg_dishes: 89, multiplier: 1.02, note: "Brunch & relaxed dinner" }
              ]
            };

            const wa = workloadAnalytics || defaultWorkloadAnalytics;
            const t3m = wa.three_month_analysis || defaultWorkloadAnalytics.three_month_analysis;
            const predWeek = wa.predicted_weekly_orders || defaultWorkloadAnalytics.predicted_weekly_orders;
            const dailyPreds = wa.predicted_daily_orders || defaultWorkloadAnalytics.predicted_daily_orders;
            const weeklyTrends = wa.weekly_order_trends || defaultWorkloadAnalytics.weekly_order_trends;
            const weeklyWorkloadTrends = weeklyTrends.map((week, index) => {
              const previousDishes = Number(weeklyTrends[index - 1]?.kitchen_dishes) || 0;
              const currentDishes = Number(week.kitchen_dishes) || 0;
              const workloadGrowthPct = previousDishes
                ? Number((((currentDishes - previousDishes) / previousDishes) * 100).toFixed(1))
                : null;

              return { ...week, workloadGrowthPct };
            });
            const dowSeasonality = wa.day_of_week_seasonality || defaultWorkloadAnalytics.day_of_week_seasonality;
            const stationDist = t3m.station_distribution || defaultWorkloadAnalytics.three_month_analysis.station_distribution;

            return (
              <div className="glass-panel p-6 rounded-2xl space-y-5 border border-emerald-200/80 dark:border-emerald-500/30 bg-gradient-to-br from-emerald-50/30 via-white to-orange-50/20 dark:from-slate-900/95 dark:via-emerald-950/15 dark:to-slate-900/95 shadow-sm">

                {/* Section Header with Mode Toggles */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-emerald-100 dark:border-emerald-900/50 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-3 rounded-2xl bg-gradient-to-tr from-emerald-700 via-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-600/25">
                      <BarChart2 className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                          Kitchen Workload & Capacity Planning
                        </h3>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                          <Database className="h-3 w-3 text-emerald-600" />
                          92 Days Workload CSV Analyzed
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Mode Selector Tabs */}
                  <div className="flex items-center gap-1.5 bg-[#f0f5f2] dark:bg-slate-800 p-1 rounded-xl border border-[#d1ded5] dark:border-slate-700 self-start lg:self-auto overflow-x-auto no-scrollbar">
                    <button
                      onClick={() => setAnalyticsViewTab('daily')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${analyticsViewTab === 'daily'
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      <span>Daily Kitchen Load (7 Days)</span>
                    </button>

                    <button
                      onClick={() => setAnalyticsViewTab('weekly')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${analyticsViewTab === 'weekly'
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                      <TrendingUp className="h-3.5 w-3.5" />
                      <span>Weekly Station Workload</span>
                    </button>

                    <button
                      onClick={() => setAnalyticsViewTab('summary')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${analyticsViewTab === 'summary'
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                      <Layers className="h-3.5 w-3.5" />
                      <span>3-Month Production Summary</span>
                    </button>
                  </div>
                </div>

                {/* 4 Summary KPI Cards */}
                {analyticsViewTab === 'daily' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="p-3.5 bg-white dark:bg-slate-900/90 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold uppercase">
                      <span>3-Month Workload Analyzed</span>
                    </div>
                    <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                      {t3m.total_raw_line_items?.toLocaleString() || "13,642"}
                      <span className="text-xs font-bold text-slate-500 ml-1.5">items ({t3m.total_kitchen_food_dishes?.toLocaleString() || "7,223"} dishes)</span>
                    </div>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-slate-900/90 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold uppercase">
                      <span>Historical Daily Average</span>
                      <span className="p-1 rounded-md bg-orange-50 dark:bg-orange-950 text-orange-600">Per Day</span>
                    </div>
                    <div className="text-2xl font-black text-orange-600 dark:text-orange-400 mt-1">
                      {t3m.avg_daily_kitchen_dishes || "78.5"}
                      <span className="text-xs font-bold text-slate-500 ml-1.5">dishes / day</span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                      Peak Historical Day: <span className="font-bold text-rose-600">{t3m.peak_day_dishes || 163} dishes</span>
                    </p>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-slate-900/90 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold uppercase">
                      <span>Projected Weekly Kitchen Output</span>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-[10px] font-black">
                        7-day plan
                      </span>
                    </div>
                    <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1">
                      {predWeek.expected_kitchen_dishes?.toLocaleString() || "582"}
                      <span className="text-xs font-bold text-slate-500 ml-1.5">kitchen dishes</span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                      Projected Kitchen Load: <span className="font-bold text-emerald-700 dark:text-emerald-400">~{Math.round((predWeek.expected_kitchen_dishes || 582) / 7)} dishes/day avg</span>
                    </p>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-slate-900/90 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold uppercase">
                      <span>Kitchen Capacity Forecast</span>
                    </div>
                    <div className="text-2xl font-black text-purple-700 dark:text-purple-400 mt-1">
                      {predWeek.recommended_full_time_cooks || 7}
                      <span className="text-xs font-bold text-slate-500 ml-1.5">Cooks Required</span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                      Weekly Cook Hours: <span className="font-bold">{predWeek.recommended_cook_hours_weekly || 336} hrs</span>
                    </p>
                  </div>
                </div>
                )}

                {/* VIEW 1: DAILY KITCHEN LOAD (7 DAYS) & TODAY'S OUTPUT */}
                {analyticsViewTab === 'daily' && (
                  <div className="space-y-4 pt-1">
                    {/* Header with Live Status & Test Button */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                          Daily Kitchen Output & Staffing Load (7 Days):
                        </h4>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          Forecast Daily Output: ~{Math.round(dailyPreds.reduce((acc, d) => acc + (d.predicted_kitchen_dishes || 0), 0) / Math.max(1, dailyPreds.length))} dishes/day
                        </span>
                      </div>
                    </div>

                    {/* REAL-TIME TODAY INTAKE & MEAL PERIODS BREAKDOWN PANEL */}
                    <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/8 via-white to-teal-500/8 dark:from-slate-900 dark:via-emerald-950/20 dark:to-slate-900 border-2 border-emerald-500/30 dark:border-emerald-600/30 shadow-xs space-y-3.5">
                      {/* Top Row: Live Sync Header & KPI Comparison */}
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-emerald-200/60 dark:border-slate-800">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 rounded-xl bg-emerald-600 text-white shadow-xs">
                            <Clock className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h5 className="text-sm font-extrabold text-slate-900 dark:text-white">
                                Today's Kitchen Output vs Planned Production
                              </h5>
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-black flex items-center gap-1 border border-emerald-300 dark:border-emerald-800">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping" />
                                Real-Time Active
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Today's Dual Comparison Stats */}
                        <div className="flex items-center gap-3">
                          <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-emerald-300/80 dark:border-emerald-700/60 shadow-2xs text-right">
                            <div className="text-[10px] uppercase font-bold text-slate-400">Dishes Prepared Today</div>
                            <div className="text-lg font-black text-emerald-700 dark:text-emerald-400 font-mono flex items-center justify-end gap-1">
                              <span>{todayMealStats.totalDishesToday}</span>
                              <span className="text-[11px] font-bold text-slate-500 font-sans">dishes</span>
                            </div>
                          </div>

                          <div className="text-slate-300 dark:text-slate-700 font-bold text-lg">/</div>

                          <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xs">
                            <div className="text-[10px] uppercase font-bold text-slate-400">Planned Daily Output</div>
                            <div className="text-lg font-black text-slate-800 dark:text-slate-200 font-mono">
                              {todayMealStats.predictedDishesToday} <span className="text-[11px] font-bold text-slate-500 font-sans">dishes</span>
                            </div>
                          </div>

                          <div className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 shadow-2xs text-center">
                            <div className="text-[10px] uppercase font-bold text-emerald-800 dark:text-emerald-300">Fulfillment</div>
                            <div className="text-lg font-black text-emerald-700 dark:text-emerald-400 font-mono">
                              {todayMealStats.dishProgressPct}%
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Overall Today Target Fulfillment Progress Bar */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-slate-700 dark:text-slate-300">
                            Production Target Progress ({todayMealStats.totalDishesToday} of {todayMealStats.predictedDishesToday} planned dishes)
                          </span>
                          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                            {todayMealStats.dishProgressPct}% • kitchen dishes prepared
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden p-0.5">
                          <div
                            className="bg-gradient-to-r from-emerald-500 to-teal-500 h-full rounded-full transition-all duration-700 shadow-xs"
                            style={{ width: `${todayMealStats.dishProgressPct}%` }}
                          />
                        </div>
                      </div>

                      {/* 3 MEAL PERIODS BREAKDOWN: Morning, Afternoon/Lunch, Evening/Night */}
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                            <Utensils className="h-3 w-3 text-emerald-600" />
                            Shift Output Breakdown (Kitchen Dishes):
                          </span>
                          <span className="text-[10px] text-slate-400 font-medium">
                            Categorized automatically by order receipt timestamp
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          {todayMealStats.periods.map(period => (
                            <div
                              key={period.key}
                              className={`p-3 rounded-xl border transition-all ${period.isCurrent
                                ? 'bg-white dark:bg-slate-900 border-2 border-emerald-500 ring-2 ring-emerald-500/10 shadow-sm'
                                : 'bg-white/80 dark:bg-slate-900/80 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                                }`}
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <span className="text-base">{period.icon}</span>
                                  <div>
                                    <h6 className="text-xs font-bold text-slate-900 dark:text-white">
                                      {period.name}
                                    </h6>
                                    <span className="text-[10px] text-slate-400 font-medium">{period.timeRange}</span>
                                  </div>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${period.status === 'Active Now'
                                    ? 'bg-emerald-600 text-white animate-pulse'
                                    : period.status === 'Completed'
                                      ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                      : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                                    }`}
                                >
                                  {period.status}
                                </span>
                              </div>

                              <div className="mt-2.5 flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                                <div>
                                  <div className="text-xl font-mono font-black text-slate-900 dark:text-white">
                                    {period.dishes}{' '}
                                    <span className="text-[11px] font-semibold text-slate-500 font-sans">dishes</span>
                                  </div>
                                </div>
                                <div className="text-right">
                                  <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                                    {todayMealStats.totalDishesToday > 0 ? Math.round((period.dishes / todayMealStats.totalDishesToday) * 100) : 0}%
                                  </span>
                                  <span className="text-[9px] text-slate-400 block">of day's total</span>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Forecast-Informed 3-Day Kitchen Workload & Staff Allocation */}
                    {(() => {
                      const activeDayAllocation = threeDayStaffAllocationData.find(d => d.id === selected3DayTab) || threeDayStaffAllocationData[0];
                      const stationKeys = ["Seafood", "Pizza", "Cold Salad", "Dessert", "Beverages"];

                      const filteredTableItems = (activeDayAllocation?.items || []).filter(item => {
                        const matchesSearch = !demandItemSearch ||
                          item.name.toLowerCase().includes(demandItemSearch.toLowerCase()) ||
                          (item.category && item.category.toLowerCase().includes(demandItemSearch.toLowerCase()));
                        const matchesStation = demandStationFilter === 'all' || item.station === demandStationFilter;
                        return matchesSearch && matchesStation;
                      });

                      return (
                        <div className="space-y-4 pt-2">
                          {/* 3-Day Allocation Header & Day Switcher Tabs */}
                          <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-50/80 via-white to-teal-50/60 dark:from-slate-900 dark:via-slate-900/90 dark:to-slate-900 border border-emerald-200/80 dark:border-slate-800 shadow-sm space-y-3">
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="p-1.5 rounded-lg bg-emerald-600 text-white shadow-sm">
                                    <ChefHat className="h-4 w-4" />
                                  </span>
                                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                                    3-Day Kitchen Workload & Staff Optimization Plan
                                  </h3>
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                                    Staff plan from projected prep volumes
                                  </span>
                                </div>
                              </div>

                              {/* 3-Day Selector Buttons with Year Header */}
                              <div className="flex flex-col items-start lg:items-end gap-1.5">
                                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/90 dark:bg-slate-800/90 border border-emerald-200 dark:border-slate-700 text-[11px] font-extrabold text-slate-700 dark:text-slate-200 shadow-2xs">
                                  <Calendar className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                  <span>{activeDayAllocation?.yearStr || threeDayStaffAllocationData[0]?.yearStr || new Date().getFullYear()}</span>
                                </div>

                                <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-gradient-to-r from-emerald-50/80 via-sky-50/70 to-violet-50/80 dark:from-slate-900 dark:via-slate-800/90 dark:to-slate-900 border border-emerald-200/70 dark:border-slate-700/80 shadow-xs flex-wrap sm:flex-nowrap">
                                  {threeDayStaffAllocationData.map((dayCfg, idx) => {
                                    const isActive = selected3DayTab === dayCfg.id;
                                    const dayThemes = [
                                      {
                                        active: 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white border-emerald-400 shadow-sm shadow-emerald-500/25',
                                        idle: 'bg-emerald-50/90 text-emerald-800 border-emerald-200/80 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60 dark:hover:bg-emerald-900/50',
                                        dateIdle: 'bg-emerald-100/90 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                                      },
                                      {
                                        active: 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white border-sky-400 shadow-sm shadow-sky-500/25',
                                        idle: 'bg-sky-50/90 text-sky-800 border-sky-200/80 hover:bg-sky-100 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60 dark:hover:bg-sky-900/50',
                                        dateIdle: 'bg-sky-100/90 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200'
                                      },
                                      {
                                        active: 'bg-gradient-to-r from-violet-500 to-purple-500 text-white border-violet-400 shadow-sm shadow-violet-500/25',
                                        idle: 'bg-violet-50/90 text-violet-800 border-violet-200/80 hover:bg-violet-100 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800/60 dark:hover:bg-violet-900/50',
                                        dateIdle: 'bg-violet-100/90 text-violet-800 dark:bg-violet-900/60 dark:text-violet-200'
                                      }
                                    ];
                                    const theme = dayThemes[idx % dayThemes.length];

                                    return (
                                      <button
                                        key={dayCfg.id}
                                        onClick={() => setSelected3DayTab(dayCfg.id)}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 cursor-pointer ${isActive ? theme.active : theme.idle
                                          }`}
                                      >
                                        <Calendar className="h-3.5 w-3.5 shrink-0" />
                                        <span className="text-left font-bold whitespace-nowrap">{dayCfg.dayLabel}</span>
                                        <span className={`px-2 py-0.5 rounded-lg font-mono flex flex-col items-center justify-center text-center leading-none min-w-[34px] ${isActive ? 'bg-white/20 text-white' : theme.dateIdle
                                          }`}>
                                          <span className="text-[9px] uppercase font-bold leading-tight">{dayCfg.monthStr}</span>
                                          <span className="font-extrabold text-xs leading-tight">{dayCfg.dayNum}</span>
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>

                            {/* Selected Day Kitchen Staffing & Efficiency KPI Banner */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">Incoming Kitchen Load (Input)</span>
                                <div className="text-lg font-black text-slate-900 dark:text-white font-mono mt-0.5">
                                  {activeDayAllocation.totalPortionsPrep} <span className="text-xs font-normal text-slate-500">portions</span>
                                </div>
                                <span className="text-[10px] font-semibold text-sky-700 dark:text-sky-400">
                                  Est. ~{activeDayAllocation.totalKitchenHours} cook hrs required
                                </span>
                              </div>

                              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">Scheduled Kitchen Workforce</span>
                                <div className="text-lg font-black text-emerald-700 dark:text-emerald-400 font-mono mt-0.5">
                                  {activeDayAllocation.totalCooksCount} <span className="text-xs font-normal text-slate-500">chefs & assistants</span>
                                </div>
                                <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                  ☀️ {activeDayAllocation.totalDayChefs} Day • 🌙 {activeDayAllocation.totalEveningChefs} Evening shifts
                                </span>
                              </div>

                              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">Balanced Load / Cook</span>
                                <div className="text-lg font-black text-slate-900 dark:text-white font-mono mt-0.5">
                                  ~{activeDayAllocation.avgPortionsPerCook} <span className="text-xs font-normal text-slate-500">portions/cook</span>
                                </div>
                                <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  Range: {activeDayAllocation.minLoadPerCook}–{activeDayAllocation.maxLoadPerCook} across 5 stations
                                </span>
                              </div>

                              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">Team Efficiency & Skill Fit</span>
                                <div className="text-lg font-black text-violet-700 dark:text-violet-400 font-mono mt-0.5">
                                  {activeDayAllocation.avgTeamEfficiency}% <span className="text-xs font-normal text-slate-500">avg eff.</span>
                                </div>
                                <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                                  Avg Skill Fit: {activeDayAllocation.avgMatchedSkill}/5★ • 5 Leads
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* 5-Station Staff Allocation Cards Grid (Top-Aligned, Shift-Grouped & Expandable) */}
                          <div className="space-y-2.5">
                            {(() => {
                              const anyExpandable = stationKeys.some(st => (activeDayAllocation.stationChefs[st] || []).length > 4);
                              const allExpanded = anyExpandable && stationKeys.every(st => (activeDayAllocation.stationChefs[st] || []).length <= 4 || expandedChefStations[st]);
                              const stationCardThemes = {
                                "Seafood": {
                                  card: "border-sky-200/80 dark:border-sky-900/60 hover:border-sky-400 dark:hover:border-sky-500",
                                  badge: "bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-800/70"
                                },
                                "Pizza": {
                                  card: "border-orange-200/80 dark:border-orange-900/60 hover:border-orange-400 dark:hover:border-orange-500",
                                  badge: "bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800/70"
                                },
                                "Cold Salad": {
                                  card: "border-emerald-200/80 dark:border-emerald-900/60 hover:border-emerald-400 dark:hover:border-emerald-500",
                                  badge: "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/70"
                                },
                                "Dessert": {
                                  card: "border-pink-200/80 dark:border-pink-900/60 hover:border-pink-400 dark:hover:border-pink-500",
                                  badge: "bg-pink-50 dark:bg-pink-950/60 text-pink-700 dark:text-pink-300 border border-pink-200/80 dark:border-pink-800/70"
                                },
                                "Beverages": {
                                  card: "border-violet-200/80 dark:border-violet-900/60 hover:border-violet-400 dark:hover:border-violet-500",
                                  badge: "bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border border-violet-200/80 dark:border-violet-800/70"
                                }
                              };

                              return (
                                <>
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                      <Users className="h-3.5 w-3.5 text-emerald-600" />
                                      Station Staff Allocation for {activeDayAllocation.daySinhala} ({activeDayAllocation.shiftHighlight}):
                                    </span>
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                                        5 Kitchen Stations • {activeDayAllocation.totalCooksCount} Chefs Allocated
                                      </span>
                                      {anyExpandable && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const next = {};
                                            stationKeys.forEach(st => {
                                              next[st] = !allExpanded;
                                            });
                                            setExpandedChefStations(next);
                                          }}
                                          className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 transition-colors flex items-center gap-1 cursor-pointer"
                                        >
                                          <span>{allExpanded ? 'Compact View' : 'Expand All Chefs'}</span>
                                          <ChevronDown className={`h-3 w-3 transition-transform ${allExpanded ? 'rotate-180' : ''}`} />
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 items-start">
                                    {stationKeys.map(stName => {
                                      const load = activeDayAllocation.stationLoads[stName] || { portions: 0, prep: 0, buffer: 0, icon: "🍳", color: "#0284c7" };
                                      const chefs = activeDayAllocation.stationChefs[stName] || [];
                                      const prepPerCook = chefs.length > 0 ? Math.round(load.prep / chefs.length) : load.prep;
                                      const stTheme = stationCardThemes[stName] || stationCardThemes["Seafood"];

                                      const allDayChefs = chefs.filter(c => c.shiftGroup === 'day');
                                      const allEveningChefs = chefs.filter(c => c.shiftGroup !== 'day');

                                      const COMPACT_LIMIT = 4;
                                      const isExpanded = Boolean(expandedChefStations[stName]);
                                      const hasHiddenChefs = chefs.length > COMPACT_LIMIT;

                                      let visibleChefs = chefs;
                                      if (!isExpanded && hasHiddenChefs) {
                                        // Balanced preview showing Lead + both Day & Evening shift representatives
                                        const pickedIds = new Set();
                                        const preview = [];
                                        const addChef = (c) => {
                                          if (!c || pickedIds.has(c.id)) return;
                                          pickedIds.add(c.id);
                                          preview.push(c);
                                        };
                                        addChef(chefs.find(c => c.isLead));
                                        allDayChefs.slice(0, 2).forEach(addChef);
                                        allEveningChefs.slice(0, 2).forEach(addChef);
                                        for (const c of chefs) {
                                          if (preview.length >= COMPACT_LIMIT) break;
                                          addChef(c);
                                        }
                                        visibleChefs = preview.slice(0, COMPACT_LIMIT);
                                      }

                                      const visibleDayChefs = visibleChefs.filter(c => c.shiftGroup === 'day');
                                      const visibleEveningChefs = visibleChefs.filter(c => c.shiftGroup !== 'day');
                                      const hiddenCount = Math.max(0, chefs.length - visibleChefs.length);

                                      const renderChefItem = (chef, cIdx) => (
                                        <div
                                          key={chef.id || cIdx}
                                          className={`p-1.5 rounded-lg border text-left transition-all ${chef.isLead
                                            ? 'bg-emerald-50/75 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800'
                                            : 'bg-slate-50/60 dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
                                            }`}
                                        >
                                          <div className="flex items-center justify-between gap-1">
                                            <span className="font-extrabold text-[11px] text-slate-900 dark:text-white flex items-center gap-1 min-w-0">
                                              {chef.isLead && <Star className="h-3 w-3 shrink-0 text-amber-500 fill-amber-500" />}
                                              <span className="truncate">{chef.name}</span>
                                              {chef.isReallocated && (
                                                <span className="text-[8px] font-black px-1 py-0 rounded bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-300 shrink-0">
                                                  AI
                                                </span>
                                              )}
                                            </span>
                                            <div className="flex items-center gap-1 shrink-0">
                                              <span
                                                title={`Matched ${stName} Skill Rating: ${chef.stationSkill || 4}/5`}
                                                className="text-[9px] font-bold px-1 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/60 font-mono"
                                              >
                                                {chef.stationSkill || 4}★
                                              </span>
                                              <span className="text-[9px] font-bold px-1 rounded bg-slate-100 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 font-mono">
                                                {chef.eff}
                                              </span>
                                            </div>
                                          </div>
                                          <div className="flex items-center justify-between gap-1 text-[9px] mt-0.5">
                                            <span className="text-slate-500 dark:text-slate-400 font-medium truncate">
                                              {chef.role}
                                            </span>
                                            <span className="font-mono text-slate-400 flex items-center gap-0.5 shrink-0">
                                              <Clock className="h-2.5 w-2.5 text-slate-400" />
                                              <span>{chef.shift}</span>
                                            </span>
                                          </div>
                                        </div>
                                      );

                                      return (
                                        <div
                                          key={stName}
                                          className={`p-3.5 rounded-xl bg-white dark:bg-slate-900 border ${stTheme.card} transition-all shadow-sm flex flex-col justify-start space-y-2.5`}
                                        >
                                          {/* Station Card Header */}
                                          <div>
                                            <div className="flex items-center justify-between gap-1">
                                              <span className="font-extrabold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                                                <span className="text-base">{load.icon}</span>
                                                <span>{stName}</span>
                                              </span>
                                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full font-mono ${stTheme.badge}`}>
                                                {chefs.length} {chefs.length === 1 ? 'cook' : 'cooks'}
                                              </span>
                                            </div>

                                            {/* Station Operational Workload */}
                                            <div className="mt-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                                              <div className="flex items-baseline justify-between text-[11px]">
                                                <span className="text-slate-500 font-medium">Station Workload:</span>
                                                <span className="font-mono font-black text-slate-900 dark:text-white">
                                                  {load.prep} <span className="text-[10px] font-normal text-slate-400">portions</span>
                                                </span>
                                              </div>
                                              <div className="flex items-baseline justify-between text-[10px] text-slate-400 mt-0.5">
                                                <span>Share: {load.sharePct}% of kitchen</span>
                                                <span className="text-sky-700 dark:text-sky-400 font-bold">~{load.estHours} cook hrs</span>
                                              </div>
                                              <div className="mt-1.5 text-[10px] text-emerald-700 dark:text-emerald-400 font-bold flex items-center justify-between border-t border-slate-200/60 dark:border-slate-800 pt-1">
                                                <span>Load / Cook:</span>
                                                <span className="font-mono font-black">~{prepPerCook} portions</span>
                                              </div>
                                            </div>

                                            {/* Shift Coverage Summary Strip */}
                                            <div className="mt-1.5 flex items-center justify-between text-[9px] font-bold px-2 py-1 rounded-md bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-300">
                                              <span className="flex items-center gap-1">
                                                <Sun className="h-2.5 w-2.5 text-amber-500" />
                                                Day: {allDayChefs.length}
                                              </span>
                                              <span className="text-slate-300 dark:text-slate-600">|</span>
                                              <span className="flex items-center gap-1">
                                                <Moon className="h-2.5 w-2.5 text-indigo-500" />
                                                Evening: {allEveningChefs.length}
                                              </span>
                                            </div>
                                          </div>

                                          {/* Top-Aligned, Shift-Grouped Assigned Chefs List */}
                                          <div className="space-y-2">
                                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                              Allocated Chefs:
                                            </span>

                                            {visibleDayChefs.length > 0 && (
                                              <div className="space-y-1">
                                                <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400 px-0.5">
                                                  <span className="flex items-center gap-1">
                                                    <Sun className="h-2.5 w-2.5 text-amber-500" />
                                                    Day Shift
                                                  </span>
                                                  <span className="font-mono text-slate-400">{allDayChefs.length}</span>
                                                </div>
                                                <div className="space-y-1">
                                                  {visibleDayChefs.map(renderChefItem)}
                                                </div>
                                              </div>
                                            )}

                                            {visibleEveningChefs.length > 0 && (
                                              <div className="space-y-1">
                                                <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-400 px-0.5">
                                                  <span className="flex items-center gap-1">
                                                    <Moon className="h-2.5 w-2.5 text-indigo-500" />
                                                    Evening / Peak
                                                  </span>
                                                  <span className="font-mono text-slate-400">{allEveningChefs.length}</span>
                                                </div>
                                                <div className="space-y-1">
                                                  {visibleEveningChefs.map(renderChefItem)}
                                                </div>
                                              </div>
                                            )}

                                            {hasHiddenChefs && (
                                              <button
                                                type="button"
                                                onClick={() => setExpandedChefStations(prev => ({
                                                  ...prev,
                                                  [stName]: !prev[stName]
                                                }))}
                                                className="w-full py-1 px-2 rounded-lg text-[10px] font-bold bg-slate-100 hover:bg-emerald-50 dark:bg-slate-800 dark:hover:bg-emerald-950/40 text-slate-700 hover:text-emerald-700 dark:text-slate-300 dark:hover:text-emerald-300 border border-slate-200/80 dark:border-slate-700 transition-colors flex items-center justify-center gap-1 cursor-pointer"
                                              >
                                                <span>{isExpanded ? 'Show fewer' : `Show +${hiddenCount} more chefs`}</span>
                                                <ChevronDown className={`h-3 w-3 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                                              </button>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </>
                              );
                            })()}
                          </div>

                          {/* Station Task Load & Chef Execution Mapping (Component 2 Operational Breakdown) */}
                          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-[#cbdad0] dark:border-slate-800 shadow-sm space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#e2ece5] dark:border-slate-800 pb-3">
                              <div>
                                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                  <ChefHat className="h-4 w-4 text-emerald-600" />
                                  Station Task Load & Chef Execution Mapping ({activeDayAllocation.daySinhala})
                                </h4>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                                  Converts projected prep volumes into station cook-time, shift coverage, and staff assignments
                                </p>
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => setShowItemPrepTable(!showItemPrepTable)}
                                  title={showItemPrepTable ? 'Hide Table' : 'Show Table'}
                                  aria-label={showItemPrepTable ? 'Hide Table' : 'Show Table'}
                                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer flex items-center justify-center transition-colors"
                                >
                                  {showItemPrepTable ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                </button>
                              </div>
                            </div>

                            {showItemPrepTable && (
                              <div className="space-y-3">
                                {/* Table Filters */}
                                <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5">
                                  <div className="flex items-center gap-1 overflow-x-auto w-full sm:w-auto">
                                    {['all', 'Seafood', 'Pizza', 'Cold Salad', 'Dessert', 'Beverages'].map(st => (
                                      <button
                                        key={st}
                                        onClick={() => setDemandStationFilter(st)}
                                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${demandStationFilter === st
                                          ? 'bg-emerald-600 text-white shadow-sm'
                                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                                          }`}
                                      >
                                        {st === 'all' ? 'All Stations' : st}
                                      </button>
                                    ))}
                                  </div>

                                  <div className="relative w-full sm:w-64">
                                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                                    <input
                                      type="text"
                                      placeholder="Search"
                                      value={demandItemSearch}
                                      onChange={e => setDemandItemSearch(e.target.value)}
                                      className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-600"
                                    />
                                  </div>
                                </div>

                                {/* Table Content */}
                                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                                  <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                                    <thead className="bg-[#f4f8f5] dark:bg-slate-950 text-slate-800 dark:text-slate-300 uppercase font-bold border-b border-slate-200 dark:border-slate-800">
                                      <tr>
                                        <th className="py-2.5 px-3">Kitchen Task / Dish</th>
                                        <th className="py-2.5 px-3">Workload Portions</th>
                                        <th className="py-2.5 px-3">Est. Cook Time</th>
                                        <th className="py-2.5 px-3">Lead & Shift Coverage</th>
                                        <th className="py-2.5 px-3">Assigned Dish Cooks (Rotated)</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                                      {filteredTableItems.length === 0 ? (
                                        <tr>
                                          <td colSpan={5} className="py-6 text-center text-slate-400 italic">
                                            No kitchen tasks match your filter criteria.
                                          </td>
                                        </tr>
                                      ) : (
                                        filteredTableItems.map(item => {
                                          const chefs = activeDayAllocation.stationChefs[item.station] || [];
                                          const dishCooks = (item.assignedCooks && item.assignedCooks.length > 0) ? item.assignedCooks : chefs;
                                          const leadChef = chefs.find(c => c.isLead) || chefs[0];
                                          const dayCooks = chefs.filter(c => c.shiftGroup === 'day').length;
                                          const eveCooks = chefs.filter(c => c.shiftGroup !== 'day').length;

                                          return (
                                            <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                                              <td className="py-2.5 px-3">
                                                <div className="font-bold text-slate-900 dark:text-white text-xs">{item.name}</div>
                                                <span className="text-[10px] text-slate-400 font-medium block mt-0.5">
                                                  {item.category || item.station}
                                                </span>
                                              </td>

                                              <td className="py-2.5 px-3">
                                                <div className="text-sm font-black text-slate-900 dark:text-white font-mono">
                                                  {item.dayPrep} <span className="text-[10px] font-normal text-slate-400">portions</span>
                                                </div>
                                                <span className="text-[9px] text-sky-700 dark:text-sky-400 font-bold block">
                                                  {item.stationSharePct}% of {item.station} load
                                                </span>
                                              </td>

                                              <td className="py-2.5 px-3">
                                                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300 font-extrabold border border-emerald-200 dark:border-emerald-800 inline-block font-mono">
                                                  {item.estTotalMins} mins
                                                </span>
                                                <span className="text-[9px] text-slate-400 font-mono block mt-0.5">
                                                  ~{item.minsPerPortion} min / portion
                                                </span>
                                              </td>

                                              <td className="py-2.5 px-3">
                                                {leadChef ? (
                                                  <div className="space-y-0.5">
                                                    <div className="text-[10px] font-extrabold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                                                      <span>★ {leadChef.name}</span>
                                                    </div>
                                                    <div className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">
                                                      ☀️ {dayCooks} Day • 🌙 {eveCooks} Eve ({chefs.length} total)
                                                    </div>
                                                  </div>
                                                ) : (
                                                  <span className="text-[10px] text-slate-400">-</span>
                                                )}
                                              </td>

                                              <td className="py-2.5 px-3">
                                                <div className="space-y-1">
                                                  <div className="flex flex-wrap items-center gap-1.5">
                                                    {dishCooks.map((c, ci) => (
                                                      <span
                                                        key={c.id || ci}
                                                        className={`text-[10px] px-2 py-0.5 rounded-md font-bold border inline-flex items-center gap-1 ${c.shiftGroup === 'day'
                                                          ? 'bg-amber-50/90 text-amber-900 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/70'
                                                          : 'bg-indigo-50/90 text-indigo-900 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/70'
                                                          }`}
                                                        title={`${c.name} (${c.role}) • ${c.stationSkill || 4}★ skill • ${c.eff} eff • ${c.shift}`}
                                                      >
                                                        <span>{c.shiftGroup === 'day' ? '☀️' : '🌙'}</span>
                                                        <span>{c.isLead ? '★ ' : ''}{c.name}</span>
                                                        <span className="text-[8px] font-mono opacity-75">({c.stationSkill || 4}★)</span>
                                                      </span>
                                                    ))}
                                                  </div>
                                                  <span className="text-[9px] text-slate-400 block">
                                                    Rotated from {chefs.length}-cook {item.station} team
                                                  </span>
                                                </div>
                                              </td>
                                            </tr>
                                          );
                                        })
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* VIEW 2: WEEKLY KITCHEN WORKLOAD TRENDS */}
                {analyticsViewTab === 'weekly' && (
                  <div className="space-y-4 pt-1">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
                          Weekly Kitchen Production & Upcoming Workload Plan:
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                          Historical and projected kitchen dish volume for station and staffing planning
                        </p>
                      </div>
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                        15 Historical Weeks + 1 Projected Workload Week
                      </span>
                    </div>

                    {/* Interactive Recharts Weekly Chart */}
                    <div className="h-64 w-full bg-white dark:bg-slate-900/60 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={weeklyWorkloadTrends}>
                          <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? "#1e293b" : "#e2e8f0"} />
                          <XAxis dataKey="week_label" stroke={isDarkMode ? "#64748b" : "#475569"} fontSize={10} />
                          <YAxis stroke={isDarkMode ? "#64748b" : "#475569"} fontSize={10} label={{ value: 'Kitchen Dishes', angle: -90, position: 'insideLeft', fontSize: 10, fill: '#64748b' }} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
                              borderColor: isDarkMode ? '#334155' : '#cbd5e1',
                              borderRadius: '8px',
                              fontSize: '11px',
                              color: isDarkMode ? '#f8fafc' : '#0f172a',
                              boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                            }}
                          />
                          <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                          <Bar dataKey="kitchen_dishes" name="Kitchen Dishes Prepared" fill="#10b981" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    {/* Weekly Breakdown Table */}
                    <div className="overflow-x-auto no-scrollbar rounded-xl border border-slate-200 dark:border-slate-800">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-[#f0f5f2] dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 font-extrabold uppercase border-b border-slate-200 dark:border-slate-700">
                          <tr>
                            <th className="py-2.5 px-3">Week</th>
                            <th className="py-2.5 px-3">Date Range</th>
                            <th className="py-2.5 px-3 text-right">Kitchen Dishes</th>
                            <th className="py-2.5 px-3 text-right">Daily Avg Dishes</th>
                            <th className="py-2.5 px-3 text-right">Dish Load Change</th>
                            <th className="py-2.5 px-3 text-center">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                          {weeklyWorkloadTrends.map((w, idx) => (
                            <tr
                              key={w.week_number || idx}
                              className={w.status === 'Predicted' ? 'bg-emerald-50/70 dark:bg-emerald-950/40 font-bold' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}
                            >
                              <td className="py-2 px-3 font-extrabold text-slate-900 dark:text-white">
                                {w.week_label}
                              </td>
                              <td className="py-2 px-3 text-slate-500 dark:text-slate-400">
                                {w.period}
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-slate-800 dark:text-slate-200">
                                {w.kitchen_dishes?.toLocaleString()}
                              </td>
                              <td className="py-2 px-3 text-right font-mono text-slate-600 dark:text-slate-400">
                                {w.avg_daily_kitchen_dishes}
                              </td>
                              <td className="py-2 px-3 text-right font-mono">
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-black ${w.workloadGrowthPct > 0
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                  : (w.workloadGrowthPct < 0 ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300' : 'text-slate-500')
                                  }`}>
                                  {w.workloadGrowthPct === null ? '—' : (w.workloadGrowthPct > 0 ? `+${w.workloadGrowthPct}%` : `${w.workloadGrowthPct}%`)}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-center">
                                {w.status === 'Predicted' ? (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white font-black text-[9px] uppercase shadow-xs animate-pulse">
                                    ★ Workload Plan
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-slate-400 font-medium">Historical</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* VIEW 3: 3-MONTH WORKLOAD SUMMARY & STATION DISTRIBUTION */}
                {analyticsViewTab === 'summary' && (
                  <div className="space-y-4 pt-1">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <Layers className="h-3.5 w-3.5 text-emerald-600" />
                          3-Month Production Workload Distribution Across 5 Kitchen Stations:
                        </h4>
                      </div>
                      <span className="text-[11px] font-bold text-slate-500">
                        Total Station Items: <span className="font-extrabold text-emerald-700 dark:text-emerald-400">{(t3m.total_station_items || Object.values(stationDist).reduce((sum, station) => sum + (station.dishes || 0), 0)).toLocaleString()} items</span>
                      </span>
                    </div>

                    {/* Station Workload Progress Bars */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
                      {Object.entries(stationDist).map(([stKey, info]) => (
                        <div
                          key={stKey}
                          className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-2"
                        >
                          <div className="flex items-center justify-between text-xs font-bold">
                            <span className="flex items-center gap-1.5 text-slate-900 dark:text-white">
                              <span>{info.icon || "🍳"}</span>
                              <span>{info.name || stKey}</span>
                            </span>
                            <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800" style={{ color: info.color }}>
                              {info.pct}%
                            </span>
                          </div>

                          <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{ width: `${info.pct}%`, backgroundColor: info.color }}
                            />
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                            <span>{info.dishes?.toLocaleString()} dishes</span>
                            <span className="font-bold text-slate-700 dark:text-slate-300">
                              ~{Math.round((info.dishes || 0) / (t3m.total_days_analyzed || 92))} / day
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Day-of-Week Seasonality Table */}
                    <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                          Day-of-Week Kitchen Workload Index (3-Month Average)
                        </span>
                        <span className="text-[10px] text-slate-400">Baseline = 1.00 (Neutral)</span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                        {dowSeasonality.map((d) => (
                          <div
                            key={d.day}
                            className={`p-2.5 rounded-lg border text-center space-y-1 ${d.multiplier >= 1.10
                              ? 'bg-orange-50/70 border-orange-200 dark:bg-orange-950/40 dark:border-orange-800'
                              : 'bg-slate-50/70 border-slate-200 dark:bg-slate-800/50 dark:border-slate-700'
                              }`}
                          >
                            <span className="text-[11px] font-bold text-slate-900 dark:text-white block">
                              {d.day}
                            </span>
                            <div className="text-sm font-black text-slate-800 dark:text-slate-200">
                              {d.avg_dishes} <span className="text-[10px] font-normal text-slate-400">dishes</span>
                            </div>
                            <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-full inline-block ${d.multiplier >= 1.10
                              ? 'bg-orange-600 text-white'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                              }`}>
                              x{d.multiplier}
                            </span>
                            <p className="text-[9px] text-slate-500 dark:text-slate-400 truncate">
                              {d.note}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

              </div>
            );
          })()}

          {/* AI Actionable Directives */}
          {analyticsViewTab === 'daily' && (
          <div className="p-5 rounded-2xl bg-orange-50 border border-orange-200 dark:bg-orange-950/40 dark:border-orange-500/30 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-orange-200 dark:border-orange-800/60 pb-3">
              <div className="flex items-center gap-2">
                <Flame className="h-5 w-5 text-orange-600 dark:text-orange-400 flex-shrink-0" />
                <div>
                  <h3 className="text-xs font-black text-orange-900 dark:text-orange-200 uppercase tracking-wider">
                    AI Dynamic Staff Allocation Directives
                  </h3>
                  <p className="text-[11px] text-orange-800 dark:text-orange-300 font-medium">
                    Updates dynamically based on real-time order queue surges and staff skill matching
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping"></span> Live Kitchen Engine
                </span>
              </div>
            </div>

            {(() => {
              const visibleDirectives = directives.filter(dir => !stabilizedStations.has(dir.targetStation));

              if (visibleDirectives.length === 0) {
                return (
                  <div className="p-4 rounded-xl bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 text-xs font-bold flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                      <span>All line queues balanced! Kitchen staffing operating at optimal efficiency.</span>
                    </div>
                    <button
                      onClick={handleResetDirectives}
                      className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[11px] hover:bg-emerald-700 transition-colors cursor-pointer"
                    >
                      Reset Directives
                    </button>
                  </div>
                );
              }

              return (
                <div className="space-y-3">
                  {visibleDirectives.map((dir, index) => {
                    const tracker = stationSurgeFulfillment[dir.targetStation];
                    const isReassigned = tracker?.active;
                    const fulfilledCount = tracker?.fulfilledCount || 0;

                    return (
                      <div
                        key={dir.id}
                        className={`p-3.5 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${isReassigned
                          ? 'bg-amber-50/80 border-amber-300 dark:bg-amber-950/40 dark:border-amber-800'
                          : (index === 0
                            ? 'bg-white dark:bg-slate-900 border-2 border-orange-400 dark:border-orange-500/60 shadow-sm'
                            : 'bg-white/80 dark:bg-slate-900/60 border-orange-200 dark:border-orange-900/40 opacity-85')
                          }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`text-[10px] font-black px-2 py-0.5 rounded-md text-white ${isReassigned
                              ? 'bg-amber-600'
                              : (dir.priority?.includes('SURGE') || dir.priority === 'CRITICAL'
                                ? 'bg-rose-600 animate-pulse'
                                : (dir.priority === 'HIGH' ? 'bg-amber-600' : 'bg-blue-600'))
                              }`}>
                              {isReassigned
                                ? 'IN PROGRESS'
                                : (index === 0 ? `TOP PRIORITY: ${dir.priority}` : `PRIORITY ${index + 1}: ${dir.priority}`)}
                            </span>
                            <p className="text-xs font-bold text-slate-900 dark:text-white">{dir.title}</p>
                          </div>
                          <p className="text-xs text-orange-950 dark:text-orange-200 font-semibold flex items-center gap-1 pt-0.5">
                            <ArrowRight className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400 flex-shrink-0" />
                            <span>Action: <span className="font-extrabold text-orange-900 dark:text-orange-100 underline">{dir.actionText}</span></span>
                          </p>
                        </div>

                        {isReassigned ? (
                          <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
                            <span className="px-3 py-1.5 rounded-xl bg-amber-500 text-white font-black text-xs flex items-center gap-1.5 shadow-xs whitespace-nowrap">
                              <span className="h-2 w-2 rounded-full bg-white animate-ping"></span>
                              <span>Orders completed: {fulfilledCount} / 2</span>
                            </span>
                            <button
                              onClick={() => handleFastFulfillStationOrder(dir.targetStation)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1 cursor-pointer shadow-xs transition-all whitespace-nowrap"
                              title="Record one fulfilled order toward the two-order target"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Record Fulfillment</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => handleExecuteDirective(dir)}
                            className={`px-3.5 py-2 rounded-xl text-white font-bold text-xs shadow-md transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-auto ${index === 0
                              ? (dir.isNightOffDutySupport ? 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/30 ring-2 ring-indigo-400' : 'bg-orange-600 hover:bg-orange-700 shadow-orange-600/30 ring-2 ring-orange-400')
                              : 'bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600'
                              }`}
                          >
                            {dir.isNightOffDutySupport ? (
                              <>
                                <Moon className="h-4 w-4 text-amber-300" />
                                <span>Assign Off-Duty Support ({dir.targetStaff?.split('(')[0]?.trim()})</span>
                              </>
                            ) : (
                              <>
                                <ShieldCheck className="h-4 w-4" />
                                <span>Reallocate {dir.targetStaff}</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
          )}
        </div>
      )}



      {activeKitchenTab === 'optimization' && (
        <>
          {/* Kitchen Station Workload & Queue Monitors */}
          <div className="glass-panel p-6 rounded-2xl space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Real-Time Kitchen Station Workload & Queue Status</h3>
                  <span className="text-xs px-2.5 py-0.5 rounded bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-400 border border-orange-200 dark:border-orange-500/20 font-bold">
                    5 Stations Monitored
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                  Monitoring queue latency, cooks assigned, actual load vs predicted load across all 5 production stations
                </p>
              </div>
            </div>

            {/* Shift Workload Capacity: Actual Total Load & Predicted Total Load Overview Banner */}
            {(() => {
              const actualTotal = Number(stationsList.reduce((acc, s) => acc + (Number(s.actual_load) || 0), 0).toFixed(1));
              const predictedTotal = Number(stationsList.reduce((acc, s) => acc + (Number(s.predicted_load) || 0), 0).toFixed(1));
              const delta = Number((actualTotal - predictedTotal).toFixed(1));
              const deltaPct = predictedTotal > 0 ? (((actualTotal - predictedTotal) / predictedTotal) * 100).toFixed(1) : "0.0";
              const accuracyPct = Math.max(0, Math.min(100, 100 - Math.abs(Number(deltaPct)))).toFixed(1);
              const totalCooks = stationsList.reduce((acc, s) => acc + (s.active_cooks || 0), 0);
              const targetCooks = stationsList.reduce((acc, s) => acc + (s.recommended_cooks || 0), 0);

              const totalLoadForProportion = stationsList.reduce((acc, s) => acc + (Number(s.actual_load) || 0), 0);
              let seafoodPct = 0, pizzaPct = 0, coldSaladPct = 0, dessertPct = 0, beveragesPct = 0;
              if (totalLoadForProportion > 0) {
                const rawSeafood = ((Number(stationsList.find(s => s.name === "Seafood")?.actual_load) || 0) / totalLoadForProportion) * 100;
                const rawPizza = ((Number(stationsList.find(s => s.name === "Pizza")?.actual_load) || 0) / totalLoadForProportion) * 100;
                const rawSalad = ((Number(stationsList.find(s => s.name === "Cold Salad")?.actual_load) || 0) / totalLoadForProportion) * 100;
                const rawDessert = ((Number(stationsList.find(s => s.name === "Dessert")?.actual_load) || 0) / totalLoadForProportion) * 100;
                const rawBev = ((Number(stationsList.find(s => s.name === "Beverages")?.actual_load) || 0) / totalLoadForProportion) * 100;

                seafoodPct = Math.round(rawSeafood);
                pizzaPct = Math.round(rawPizza);
                coldSaladPct = Math.round(rawSalad);
                dessertPct = Math.round(rawDessert);
                beveragesPct = Math.max(0, 100 - (seafoodPct + pizzaPct + coldSaladPct + dessertPct));
              }

              return (
                <div className="p-4 rounded-2xl bg-gradient-to-r from-orange-50/80 via-amber-50/60 to-emerald-50/80 dark:from-slate-900/90 dark:via-orange-950/20 dark:to-slate-900/90 border border-orange-200/80 dark:border-orange-500/30 shadow-xs space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-orange-200/60 dark:border-slate-800 pb-3">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-orange-600 text-white shadow-xs">
                        <TrendingUp className="h-4 w-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                          Shift Workload Capacity: Actual vs Predicted Total Loads
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                          {data?.ml_model_evaluation?.model_name || 'ML XGBoost Regressor (XGBRegressor)'} vs Live Dispatch Workload Pipeline
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-black px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        <span>{accuracyPct}% Forecast Accuracy</span>
                      </span>
                    </div>
                  </div>

                  {/* KPI Cards: Actual Total Load & Predicted Total Load */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="p-3 bg-white dark:bg-slate-900/90 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Actual Total Load
                        </span>
                        <span className="h-2 w-2 rounded-full bg-orange-500 animate-ping"></span>
                      </div>
                      <div className="flex items-baseline gap-2 mt-1">
                        <span className="text-2xl font-black text-orange-600 dark:text-orange-400">
                          {actualTotal}
                        </span>
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">orders / shift</span>
                      </div>
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-1 block">
                        Sum of actual orders across all 5 stations
                      </span>
                    </div>

                    <div className="p-3 bg-white dark:bg-slate-900/90 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                        Predicted Total Load
                      </span>
                      <div className="flex items-baseline gap-2 mt-1">
                        <span className="text-2xl font-black text-sky-600 dark:text-sky-400">
                          {predictedTotal}
                        </span>
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">orders / shift</span>
                      </div>
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-1 block">
                        ML predicted total demand forecast
                      </span>
                    </div>

                    <div className="p-3 bg-white dark:bg-slate-900/90 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                        Variance Delta (Actual − Pred)
                      </span>
                      <div className="flex items-baseline gap-2 mt-1">
                        <span className={`text-2xl font-black ${delta >= 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                          {delta >= 0 ? `+${delta}` : delta}
                        </span>
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">({deltaPct > 0 ? `+${deltaPct}` : deltaPct}%)</span>
                      </div>
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-1 block">
                        {delta >= 0 ? 'Surge volume exceeding model' : 'Within operational ceiling'}
                      </span>
                    </div>

                    <div className="p-3 bg-white dark:bg-slate-900/90 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                        Total Cooks Assigned
                      </span>
                      <div className="flex items-baseline gap-2 mt-1">
                        <span className="text-2xl font-black text-slate-900 dark:text-white">
                          {totalCooks}
                        </span>
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                          / {targetCooks} target cooks
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-1 block">
                        Active across 5 production lines
                      </span>
                    </div>
                  </div>

                  {/* Station Workload Share Proportion Bar */}
                  <div className="pt-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                      <span>5-Station Workload Share Proportion:</span>
                      <span className="text-slate-500 dark:text-slate-400 font-mono text-[10px]">
                        Seafood ({seafoodPct}%) • Pizza ({pizzaPct}%) • Cold Salad ({coldSaladPct}%) • Dessert ({dessertPct}%) • Beverages ({beveragesPct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden flex shadow-inner">
                      <div style={{ width: `${seafoodPct}%` }} className="bg-sky-500 h-full transition-all duration-500" title={`Seafood: ${seafoodPct}%`} />
                      <div style={{ width: `${pizzaPct}%` }} className="bg-orange-500 h-full transition-all duration-500" title={`Pizza: ${pizzaPct}%`} />
                      <div style={{ width: `${coldSaladPct}%` }} className="bg-emerald-500 h-full transition-all duration-500" title={`Cold Salad: ${coldSaladPct}%`} />
                      <div style={{ width: `${dessertPct}%` }} className="bg-pink-500 h-full transition-all duration-500" title={`Dessert: ${dessertPct}%`} />
                      <div style={{ width: `${beveragesPct}%` }} className="bg-purple-500 h-full transition-all duration-500" title={`Beverages: ${beveragesPct}%`} />
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* High Workload & Queue Alerts Panel */}
            {stationsList.some(st => st.load_level >= 80 && !stabilizedStations.has(st.name)) && (
              <div className="p-4 rounded-2xl bg-rose-50/90 dark:bg-rose-950/40 border-2 border-rose-300 dark:border-rose-500/40 shadow-sm space-y-3">
                <div className="flex items-center gap-2 border-b border-rose-200 dark:border-rose-800/60 pb-2">
                  <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400 flex-shrink-0 animate-pulse" />
                  <h4 className="text-xs font-black uppercase tracking-wider text-rose-900 dark:text-rose-200">
                    High Workload & Line Queue Alerts
                  </h4>
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-600 text-white ml-auto">
                    {stationsList.filter(st => st.load_level >= 80 && !stabilizedStations.has(st.name)).length} Stations Critical
                  </span>
                </div>

                <div className="space-y-2.5">
                  {stationsList.filter(st => st.load_level >= 80 && !stabilizedStations.has(st.name)).map((st) => (
                    <div
                      key={st.id}
                      className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-rose-200 dark:border-rose-900/60 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            🚨 {st.name}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${st.load_level >= 90
                            ? 'bg-rose-600 text-white'
                            : 'bg-amber-500 text-white'
                            }`}>
                            {st.load_level}% Load ({st.bottleneck_status})
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                          Current Queue: <span className="font-bold text-slate-900 dark:text-white">{st.queue_length} orders</span> • Avg Prep Time: <span className="font-bold text-slate-900 dark:text-white">{st.avg_prep_time_mins} mins</span> • Actual: <span className="font-bold text-orange-600 dark:text-orange-400">{st.actual_load || Math.round(st.load_level * 0.7)} orders</span> • Predicted: <span className="font-bold text-sky-600 dark:text-sky-400">{st.predicted_load || Math.round(st.load_level * 0.65)} orders</span>
                        </p>
                        <div className="text-xs text-rose-800 dark:text-rose-300 font-bold flex items-center gap-1.5 pt-0.5">
                          <ArrowRight className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400 flex-shrink-0" />
                          <span>Recommended Action: <span className="text-rose-950 dark:text-rose-100 font-extrabold underline">{st.action}</span></span>
                        </div>
                      </div>

                      <button
                        onClick={() => {
                          const targetStaffName = st.name === "Hot Kitchen" ? "S. Fernando" : (st.name === "Grill" ? "T. Silva" : (st.name === "Pizza" ? "A. Jayasinghe" : "Kitchen Staff"));
                          const targetStationName = st.name;

                          const updatedStations = data.stations.map(s => {
                            if (s.id === st.id) {
                              const newQueue = Math.max(2, s.queue_length - 8);
                              const newPrepTime = (newQueue * 0.5 + 0.2).toFixed(1);
                              const newActiveCooks = s.recommended_cooks || 3;

                              return {
                                ...s,
                                active_cooks: newActiveCooks,
                                queue_length: newQueue,
                                avg_prep_time_mins: newPrepTime,
                                load_level: Math.max(45, s.load_level - 35),
                                bottleneck_status: "Smooth Flow",
                                action: `Optimal staffing restored — ${targetStaffName} reallocated based on skill matching`
                              };
                            }
                            return s;
                          });

                          const updatedStaff = data.staff.map(s => {
                            if (s.name.includes(targetStaffName)) {
                              return {
                                ...s,
                                assigned_station: `${targetStationName} (Reallocated via AI)`,
                                isReallocated: true,
                                reallocatedTo: targetStationName
                              };
                            }
                            return s;
                          });

                          setData({ ...data, stations: updatedStations, staff: updatedStaff });
                          setDismissedToast(`⚡ Dynamic Line Balancing Applied: ${targetStaffName} reallocated to ${targetStationName}! Staff Matrix updated.`);
                          setTimeout(() => setDismissedToast(""), 4500);
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs whitespace-nowrap self-start sm:self-auto cursor-pointer transition-all flex items-center gap-1"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Apply Reallocation & Balance Line</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 5-Station Workload Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              {stationsList.map((st) => {
                const isHighWorkload = st.load_level >= 80;
                const allActiveStaff = (data?.staff && data.staff.length > 0) ? data.staff : DEFAULT_STAFF_30;
                const stationStaff = allActiveStaff.filter(s => doesStaffBelongToStation(s, st.name));
                const morningStaff = stationStaff.filter(s => classifyStaffShift(s.shift) === 'Morning');
                const afternoonStaff = stationStaff.filter(s => classifyStaffShift(s.shift) === 'Afternoon');
                const nightStaff = stationStaff.filter(s => classifyStaffShift(s.shift) === 'Night');

                const assignedNightRelief = (data?.staff || []).filter(s =>
                  s.isOffDutyNightSupport &&
                  (s.reallocatedTo || '').toLowerCase() === st.name.toLowerCase()
                );

                const offDutyMorningCandidates = getOffDutyMorningStaffCandidates(st.name, data?.staff || []);
                const currentStationShift = stationShiftFilter[st.name] || 'all';

                const isNightTime = todayMealStats?.activeShift === 'evening' || new Date().getHours() >= 16;
                const isStationOverloaded = (st.load_level >= 60) || (st.queue_length >= 2) || (stationDishAnalysis?.stationStats?.[st.name]?.isOverloaded);
                const isNightSurgeEligible = (isNightTime || currentStationShift === 'night' || isStationOverloaded) && !stabilizedStations.has(st.name);

                return (
                  <div
                    key={st.id}
                    className={`p-4 rounded-2xl border flex flex-col justify-between shadow-sm transition-all ${isHighWorkload
                      ? (st.load_level >= 90
                        ? 'bg-rose-50 border-2 border-rose-400 dark:bg-rose-950/40 dark:border-rose-500/60 shadow-rose-500/10'
                        : 'bg-amber-50 border-2 border-amber-400 dark:bg-amber-950/40 dark:border-amber-500/60 shadow-amber-500/10')
                      : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800'
                      }`}
                  >
                    <div>
                      {isHighWorkload && (
                        <div className="mb-2 flex items-center gap-1.5 text-[10px] font-black uppercase text-rose-700 dark:text-rose-400">
                          <AlertTriangle className="h-3.5 w-3.5 animate-pulse" />
                          <span>High Workload & Delay Risk Alert</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white">{st.name}</span>
                        <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full ${st.load_level >= 90
                          ? 'bg-rose-600 text-white'
                          : (st.load_level >= 80 ? 'bg-amber-500 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-300')
                          }`}>
                          {st.load_level}% Load
                        </span>
                      </div>

                      {/* Actual Load & Predicted Load Details */}
                      <div className="mt-3 p-2.5 rounded-xl bg-white dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800/80 space-y-1.5 shadow-2xs">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-500 dark:text-slate-400 font-bold">Actual Load:</span>
                          <span className="font-extrabold text-orange-600 dark:text-orange-400">
                            {st.actual_load !== undefined ? `${st.actual_load} orders` : `${Math.round(st.load_level * 0.7)} orders`}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-500 dark:text-slate-400 font-bold">Predicted Load:</span>
                          <span className="font-extrabold text-sky-600 dark:text-sky-400">
                            {st.predicted_load !== undefined ? `${st.predicted_load} orders` : `${Math.round((st.predicted_load_level || st.load_level) * 0.65)} orders`}
                          </span>
                        </div>

                        {/* Visual Comparison Progress Bar */}
                        <div className="space-y-1 pt-1 border-t border-slate-100 dark:border-slate-800">
                          <div className="flex items-center justify-between text-[9px] font-bold text-slate-400">
                            <span>Load vs Capacity</span>
                            <span>{st.load_level}%</span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex">
                            <div
                              style={{ width: `${Math.min(100, st.load_level)}%` }}
                              className={`h-full ${st.load_level >= 90 ? 'bg-rose-500' : (st.load_level >= 80 ? 'bg-amber-500' : 'bg-emerald-500')}`}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 space-y-2 text-xs">
                        <div className="flex justify-between items-center">
                          <span className="text-slate-500 dark:text-slate-400 font-medium">Current Queue:</span>
                          <span className="font-extrabold text-slate-900 dark:text-white px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                            {st.queue_length} orders
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-slate-500 dark:text-slate-400 font-medium">Avg Prep Time:</span>
                          <span className="font-extrabold text-slate-900 dark:text-white px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                            {st.avg_prep_time_mins} mins
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-slate-500 dark:text-slate-400 font-medium">Cooks Assigned:</span>
                          <span className={`font-extrabold px-2 py-0.5 rounded border transition-all ${st.active_cooks < st.recommended_cooks
                            ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950 dark:text-amber-300 animate-pulse'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                            }`}>
                            {st.active_cooks < st.recommended_cooks ? '⚠️ ' : '✓ '}
                            {st.active_cooks} (Target: {st.recommended_cooks})
                          </span>
                        </div>
                      </div>

                      {/* Dynamic Shift Roster & Staff by Shift Section */}
                      <div className="mt-3.5 pt-3 border-t border-slate-200/80 dark:border-slate-800/80">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                            <Users className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Staff by Shift</span>
                          </span>
                          <span className="text-[10px] font-extrabold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                            {stationStaff.length + assignedNightRelief.length} Cooks
                          </span>
                        </div>

                        {/* Shift Filter Navigation Pills */}
                        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-[10px] font-bold">
                          <button
                            type="button"
                            onClick={() => setStationShiftFilter(prev => ({ ...prev, [st.name]: 'all' }))}
                            className={`py-1 px-1 rounded-lg text-center transition-all cursor-pointer ${currentStationShift === 'all'
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs font-black'
                              : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
                              }`}
                            title="Show all shifts"
                          >
                            All
                          </button>
                          <button
                            type="button"
                            onClick={() => setStationShiftFilter(prev => ({ ...prev, [st.name]: 'morning' }))}
                            className={`py-1 px-0.5 rounded-lg text-center transition-all cursor-pointer flex items-center justify-center gap-0.5 ${currentStationShift === 'morning'
                              ? 'bg-amber-500 text-white shadow-2xs font-black'
                              : 'text-slate-600 dark:text-slate-400 hover:text-amber-600'
                              }`}
                            title="Morning Shift (Breakfast & Prep)"
                          >
                            <Sunrise className="h-2.5 w-2.5" />
                            <span>Morn ({morningStaff.length})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setStationShiftFilter(prev => ({ ...prev, [st.name]: 'afternoon' }))}
                            className={`py-1 px-0.5 rounded-lg text-center transition-all cursor-pointer flex items-center justify-center gap-0.5 ${currentStationShift === 'afternoon'
                              ? 'bg-emerald-600 text-white shadow-2xs font-black'
                              : 'text-slate-600 dark:text-slate-400 hover:text-emerald-600'
                              }`}
                            title="Afternoon Shift (Lunch Peak)"
                          >
                            <Sun className="h-2.5 w-2.5" />
                            <span>Aft ({afternoonStaff.length})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setStationShiftFilter(prev => ({ ...prev, [st.name]: 'night' }))}
                            className={`py-1 px-0.5 rounded-lg text-center transition-all cursor-pointer flex items-center justify-center gap-0.5 ${currentStationShift === 'night'
                              ? 'bg-indigo-600 text-white shadow-2xs font-black'
                              : 'text-slate-600 dark:text-slate-400 hover:text-indigo-600'
                              }`}
                            title="Night Shift (Dinner Rush & Late)"
                          >
                            <Moon className="h-2.5 w-2.5" />
                            <span>Night ({nightStaff.length + assignedNightRelief.length})</span>
                          </button>
                        </div>

                        {/* Staff Members List by Shift */}
                        <div className="mt-2 space-y-1.5 max-h-64 overflow-y-auto pr-0.5 text-[11px]">
                          {/* MORNING SHIFT LIST */}
                          {(currentStationShift === 'all' || currentStationShift === 'morning') && (
                            <div>
                              {currentStationShift === 'all' && (
                                <div className="flex items-center justify-between text-[9px] font-black uppercase text-amber-700 dark:text-amber-400 py-0.5 border-b border-amber-200/50 dark:border-amber-900/40">
                                  <span className="flex items-center gap-1">
                                    <Sunrise className="h-3 w-3" /> Morning ({morningStaff.length})
                                  </span>
                                  <span className="text-[8px] bg-amber-100 dark:bg-amber-950 px-1 rounded text-amber-800 dark:text-amber-300">
                                    Off-duty tonight
                                  </span>
                                </div>
                              )}
                              {morningStaff.length === 0 ? (
                                <p className="text-[10px] text-slate-400 italic py-0.5">No morning staff</p>
                              ) : (
                                morningStaff.map(s => {
                                  const cleanName = (s.name || "Chef").split('(')[0].trim();
                                  const skillScore = Number(s[stationSkillColumnMap[st.name]] || 3);
                                  return (
                                    <div key={s.id || s.emp_id || s.name} className="flex items-center justify-between p-1.5 rounded-lg bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 shadow-2xs my-1">
                                      <div className="truncate pr-1">
                                        <div className="flex items-center gap-1 font-bold text-slate-900 dark:text-white truncate">
                                          <span className="truncate">{cleanName}</span>
                                          <span className="text-amber-500 text-[10px]">{skillScore}★</span>
                                        </div>
                                        <div className="text-[9px] text-slate-400 dark:text-slate-500 truncate">
                                          {s.shift || "07:00 AM - 04:00 PM"}
                                        </div>
                                      </div>
                                      <span className="text-[8px] font-extrabold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800 whitespace-nowrap">
                                        Morn
                                      </span>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}

                          {/* AFTERNOON SHIFT LIST */}
                          {(currentStationShift === 'all' || currentStationShift === 'afternoon') && (
                            <div>
                              {currentStationShift === 'all' && (
                                <div className="flex items-center justify-between text-[9px] font-black uppercase text-emerald-700 dark:text-emerald-400 py-0.5 mt-1 border-b border-emerald-200/50 dark:border-emerald-900/40">
                                  <span className="flex items-center gap-1">
                                    <Sun className="h-3 w-3" /> Afternoon ({afternoonStaff.length})
                                  </span>
                                  <span className="text-[8px] bg-emerald-100 dark:bg-emerald-950 px-1 rounded text-emerald-800 dark:text-emerald-300">
                                    Lunch Rush
                                  </span>
                                </div>
                              )}
                              {afternoonStaff.length === 0 ? (
                                <p className="text-[10px] text-slate-400 italic py-0.5">No afternoon staff</p>
                              ) : (
                                afternoonStaff.map(s => {
                                  const cleanName = (s.name || "Chef").split('(')[0].trim();
                                  const skillScore = Number(s[stationSkillColumnMap[st.name]] || 3);
                                  return (
                                    <div key={s.id || s.emp_id || s.name} className="flex items-center justify-between p-1.5 rounded-lg bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 shadow-2xs my-1">
                                      <div className="truncate pr-1">
                                        <div className="flex items-center gap-1 font-bold text-slate-900 dark:text-white truncate">
                                          <span className="truncate">{cleanName}</span>
                                          <span className="text-amber-500 text-[10px]">{skillScore}★</span>
                                        </div>
                                        <div className="text-[9px] text-slate-400 dark:text-slate-500 truncate">
                                          {s.shift || "11:00 AM - 08:00 PM"}
                                        </div>
                                      </div>
                                      <span className="text-[8px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800 whitespace-nowrap">
                                        Aft
                                      </span>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}

                          {/* NIGHT SHIFT LIST */}
                          {(currentStationShift === 'all' || currentStationShift === 'night') && (
                            <div>
                              {currentStationShift === 'all' && (
                                <div className="flex items-center justify-between text-[9px] font-black uppercase text-indigo-700 dark:text-indigo-400 py-0.5 mt-1 border-b border-indigo-200/50 dark:border-indigo-900/40">
                                  <span className="flex items-center gap-1">
                                    <Moon className="h-3 w-3" /> Night ({nightStaff.length + assignedNightRelief.length})
                                  </span>
                                  <span className="text-[8px] bg-indigo-100 dark:bg-indigo-950 px-1 rounded text-indigo-800 dark:text-indigo-300">
                                    Dinner Rush
                                  </span>
                                </div>
                              )}
                              {nightStaff.length === 0 && assignedNightRelief.length === 0 ? (
                                <p className="text-[10px] text-slate-400 italic py-0.5">No night staff</p>
                              ) : (
                                <>
                                  {nightStaff.map(s => {
                                    const cleanName = (s.name || "Chef").split('(')[0].trim();
                                    const skillScore = Number(s[stationSkillColumnMap[st.name]] || 3);
                                    return (
                                      <div key={s.id || s.emp_id || s.name} className="flex items-center justify-between p-1.5 rounded-lg bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 shadow-2xs my-1">
                                        <div className="truncate pr-1">
                                          <div className="flex items-center gap-1 font-bold text-slate-900 dark:text-white truncate">
                                            <span className="truncate">{cleanName}</span>
                                            <span className="text-amber-500 text-[10px]">{skillScore}★</span>
                                          </div>
                                          <div className="text-[9px] text-slate-400 dark:text-slate-500 truncate">
                                            {s.shift || "03:00 PM - 11:00 PM"}
                                          </div>
                                        </div>
                                        <span className="text-[8px] font-extrabold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-800 whitespace-nowrap">
                                          Night
                                        </span>
                                      </div>
                                    );
                                  })}

                                  {/* Assigned Off-Duty Morning Staff Supporting Night Surge */}
                                  {assignedNightRelief.map(s => {
                                    const cleanName = (s.name || "Chef").split('(')[0].trim();
                                    const skillScore = Number(s[stationSkillColumnMap[st.name]] || 4);
                                    return (
                                      <div key={s.id || s.emp_id || s.name} className="flex items-center justify-between p-1.5 rounded-lg bg-gradient-to-r from-emerald-50 to-indigo-50 dark:from-emerald-950/80 dark:to-indigo-950/80 border-2 border-emerald-400 dark:border-emerald-600 shadow-xs my-1">
                                        <div className="truncate pr-1">
                                          <div className="flex items-center gap-1 font-black text-emerald-900 dark:text-emerald-100 truncate">
                                            <span className="truncate">🌙 {cleanName}</span>
                                            <span className="text-amber-500 text-[10px]">{skillScore}★</span>
                                          </div>
                                          <div className="text-[9px] text-emerald-700 dark:text-emerald-300 truncate font-semibold">
                                            Morning Shift Support (On-Call Relief)
                                          </div>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => handleRelieveOffDutyMorningStaff(s, st.name)}
                                          className="px-1.5 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold text-[9px] cursor-pointer whitespace-nowrap shadow-2xs"
                                          title="Relieve and return to off-duty"
                                        >
                                          Relieve
                                        </button>
                                      </div>
                                    );
                                  })}
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* NIGHT SURGE OFF-DUTY MORNING STAFF SUGGESTION & ASSIGNMENT BOX */}
                      {isNightSurgeEligible && assignedNightRelief.length === 0 && offDutyMorningCandidates.length > 0 && (
                        <div className="mt-3.5 p-2.5 rounded-xl bg-gradient-to-br from-indigo-50 via-purple-50 to-sky-50 dark:from-indigo-950/80 dark:via-purple-950/70 dark:to-sky-950/80 border-2 border-indigo-400 dark:border-indigo-500 shadow-sm space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase text-indigo-900 dark:text-indigo-300 flex items-center gap-1">
                              <Moon className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 animate-pulse" />
                              <span>Night Surge • Free Off-Duty Staff</span>
                            </span>
                            <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-indigo-200 dark:bg-indigo-900 text-indigo-900 dark:text-indigo-100">
                              Off-Duty Tonight
                            </span>
                          </div>

                          <div className="text-[11px] leading-snug">
                            <div className="flex items-center justify-between">
                              <span className="font-extrabold text-slate-900 dark:text-white">
                                👨‍🍳 {offDutyMorningCandidates[0].cleanName}
                              </span>
                              <span className="text-[10px] font-black text-amber-600 dark:text-amber-400 bg-amber-100 dark:bg-amber-950/80 px-1.5 py-0.2 rounded border border-amber-300 dark:border-amber-700">
                                {offDutyMorningCandidates[0].stationSkillRating}★ {st.name} Skill
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-600 dark:text-slate-300 mt-1">
                              Worked morning shift ({offDutyMorningCandidates[0].shift || '07:00–16:00'}) and is off-duty tonight. Ready to be assigned to support this station.
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleAssignOffDutyMorningStaff(offDutyMorningCandidates[0], st.name)}
                            className="w-full py-1.5 px-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-all"
                          >
                            <Zap className="h-3.5 w-3.5 text-amber-300" />
                            <span>Assign {offDutyMorningCandidates[0].cleanName} to Support Surge (+1 Cook)</span>
                          </button>

                          {offDutyMorningCandidates.length > 1 && (
                            <div className="pt-1 border-t border-indigo-200/60 dark:border-indigo-800/60 flex items-center justify-between text-[10px]">
                              <span className="text-slate-500 dark:text-slate-400">Also off-duty & qualified:</span>
                              <button
                                type="button"
                                onClick={() => handleAssignOffDutyMorningStaff(offDutyMorningCandidates[1], st.name)}
                                className="text-indigo-700 dark:text-indigo-300 font-extrabold hover:underline cursor-pointer flex items-center gap-1"
                              >
                                <span>{offDutyMorningCandidates[1].cleanName} ({offDutyMorningCandidates[1].stationSkillRating}★)</span>
                                <ArrowRight className="h-2.5 w-2.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Dynamic Dish Surge Alert for Target Station Card */}
                      {stationDishAnalysis?.stationStats?.[st.name]?.isOverloaded && !stabilizedStations.has(st.name) && (
                        <div className="mt-3.5 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/70 border-2 border-rose-500 text-rose-950 dark:text-rose-100 space-y-2 shadow-xs animate-pulse">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase text-rose-700 dark:text-rose-400 flex items-center gap-1">
                              <Flame className="h-3.5 w-3.5 text-rose-600 animate-bounce" />
                              SURGE ALERT ({stationDishAnalysis.stationStats[st.name].pendingDishes} Orders)
                            </span>
                            <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-rose-200 dark:bg-rose-900 text-rose-900 dark:text-rose-100">
                              Ratio: {stationDishAnalysis.stationStats[st.name].ratio}/cook
                            </span>
                          </div>
                          <p className="text-[11px] font-medium leading-tight text-slate-700 dark:text-slate-300">
                            Incoming: <span className="font-bold text-slate-900 dark:text-white">{stationDishAnalysis.stationStats[st.name].dishSummary}</span>
                          </p>
                          <div className="pt-1.5 border-t border-rose-200 dark:border-rose-900/60">
                            <span className="text-[10px] font-extrabold uppercase text-slate-500 dark:text-slate-400 block mb-1">
                              Recommended Skilled Staff:
                            </span>
                            <div className="space-y-1.5">
                              {stationDishAnalysis.stationStats[st.name].recommendedStaff.map((cand, idx) => (
                                <div key={idx} className="flex items-center justify-between text-[11px] bg-white dark:bg-slate-900 p-1.5 rounded-lg border border-rose-200 dark:border-rose-800 shadow-2xs">
                                  <div>
                                    <span className="font-extrabold text-slate-900 dark:text-white">{cand.staffName.split('(')[0].trim()}</span>
                                    <span className="text-[10px] text-slate-500 dark:text-slate-400 ml-1">
                                      ({cand.currentStation} • <span className="text-amber-600 dark:text-amber-400 font-bold">{cand.stationSkillScore}★</span>)
                                    </span>
                                  </div>
                                  <button
                                    onClick={() => handleExecuteStaffReallocation(cand.staffName, cand.currentStation, st.name, `Surge response reallocation to ${st.name}`)}
                                    className="px-2 py-0.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[10px] cursor-pointer flex items-center gap-1 shadow-xs"
                                  >
                                    <Zap className="h-3 w-3" />
                                    <span>Reassign</span>
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Active Reassignment Progress Pill for Station Card */}
                      {stationSurgeFulfillment[st.name]?.active && !stabilizedStations.has(st.name) && (
                        <div className="mt-3.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 space-y-2 shadow-2xs">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                              <span className="h-2 w-2 rounded-full bg-amber-500 animate-ping"></span>
                              <span>Staff Reassigned: {stationSurgeFulfillment[st.name].chefName}</span>
                            </span>
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-100">
                              {stationSurgeFulfillment[st.name].fulfilledCount}/2 Orders Fulfilled
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-amber-200 dark:border-amber-800">
                            <span className="text-[10px] text-amber-900 dark:text-amber-200 font-semibold">
                              Complete 2 orders to normalize
                            </span>
                            <button
                              onClick={() => handleFastFulfillStationOrder(st.name)}
                              className="px-2 py-0.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[10px] cursor-pointer flex items-center gap-1 shadow-xs"
                              title="Advance & fulfill next station order"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Fulfill Order ({stationSurgeFulfillment[st.name].fulfilledCount}/2)</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {st.load_level > 50 && (
                      <div className={`mt-3.5 p-3 rounded-xl border ${isHighWorkload
                        ? 'bg-rose-100/70 border-rose-300 dark:bg-rose-950/80 dark:border-rose-900/80'
                        : 'bg-amber-50/70 border-amber-200 dark:bg-amber-950/60 dark:border-amber-900/80'
                        }`}>
                        <span className="text-[10px] uppercase font-black text-rose-800 dark:text-rose-400 flex items-center gap-1">
                          <ShieldCheck className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" /> Recommended Action:
                        </span>
                        <p className="text-xs text-slate-900 dark:text-white mt-1 font-extrabold leading-tight">{st.action}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

        </>
      )}

      {/* ========================================================================= */}
      {/* STAFF OPTIMIZATION & SKILL DEVELOPMENT VIEW                                */}
      {/* ========================================================================= */}
      {activeKitchenTab === 'staff' && (
        <div id="staff-optimization-section" className="space-y-6 animate-fade-in scroll-mt-20">
          {!isAdmin ? (
            (() => {
              const myProfile = privateProfileData?.profile || (data?.staff || []).find(
                s => String(s.emp_id || s.id || '').toUpperCase() === String(loggedInEmpId || '').toUpperCase()
              );
              const myCourses = privateProfileData?.courses || [];
              const myMentees = privateProfileData?.my_mentees || [];
              const rawName = String(myProfile?.name || currentUser?.name || loggedInEmpId || 'Kitchen Staff');
              const nameMatch = rawName.match(/^([^(]+?)(?:\s*\(([^)]+)\))?$/);
              const cleanName = (nameMatch?.[1] || rawName).trim();
              const roleSub = (nameMatch?.[2] || myProfile?.skill_level || currentUser?.title || '').replace(/\s*\(Level \d+\)/i, '').trim();
              const initials = cleanName
                .replace(/^(Chef|Trainee)\s+/i, '')
                .split(/\s+/)
                .map(w => w[0])
                .join('')
                .slice(0, 2)
                .toUpperCase() || 'ST';
              const isCalc = myProfile?.performance_metrics?.status === 'calculated' && myProfile?.efficiency_rating !== null && myProfile?.efficiency_rating !== undefined;
              const effNum = isCalc ? Number(myProfile.efficiency_rating) : null;
              const myDirective = myProfile
                ? (stationDishAnalysis?.staffDirectivesMap?.get(myProfile.id) ||
                   stationDishAnalysis?.staffDirectivesMap?.get(myProfile.emp_id) ||
                   stationDishAnalysis?.staffDirectivesMap?.get(myProfile.name) ||
                   stationDishAnalysis?.staffDirectivesMap?.get(cleanName))
                : null;

              return (
                <div className="space-y-5">
                  {/* Privacy Header Banner */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center text-xs font-bold tracking-tight shrink-0">
                        {initials}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                            {cleanName}
                          </h3>
                          <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700">
                            {loggedInEmpId}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60">
                            <Lock className="h-3 w-3" />
                            Private Employee Portal
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {roleSub} &middot; Only your personal profile, station skills, and assigned training are visible here.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-auto">
                      <button
                        type="button"
                        onClick={() => {
                          setPasswordError('');
                          setShowChangePasswordModal(true);
                        }}
                        className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 text-white dark:text-slate-900 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Key className="h-3.5 w-3.5" />
                        <span>Change Password</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => fetchPrivateStaffProfile()}
                        disabled={privateProfileLoading}
                        className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${privateProfileLoading ? 'animate-spin' : ''}`} />
                        <span>Refresh</span>
                      </button>
                    </div>
                  </div>

                  {/* Self-Service Change Password Modal */}
                  {showChangePasswordModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
                      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                          <div className="flex items-center gap-2">
                            <Key className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Change Personal Password</h4>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowChangePasswordModal(false)}
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        {passwordError && (
                          <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300">
                            {passwordError}
                          </div>
                        )}

                        <form onSubmit={handleChangeOwnPassword} className="space-y-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Current Password</label>
                            <input
                              type="password"
                              required
                              value={passwordForm.current}
                              onChange={(e) => setPasswordForm(prev => ({ ...prev, current: e.target.value }))}
                              className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden focus:ring-2 focus:ring-emerald-500/40"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">New Password (min 6 chars)</label>
                            <input
                              type="password"
                              required
                              minLength={6}
                              value={passwordForm.next}
                              onChange={(e) => setPasswordForm(prev => ({ ...prev, next: e.target.value }))}
                              className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden focus:ring-2 focus:ring-emerald-500/40"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Confirm New Password</label>
                            <input
                              type="password"
                              required
                              minLength={6}
                              value={passwordForm.confirm}
                              onChange={(e) => setPasswordForm(prev => ({ ...prev, confirm: e.target.value }))}
                              className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-hidden focus:ring-2 focus:ring-emerald-500/40"
                            />
                          </div>
                          <div className="flex items-center justify-end gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => setShowChangePasswordModal(false)}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={passwordSaving}
                              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 cursor-pointer disabled:opacity-50"
                            >
                              {passwordSaving ? 'Updating...' : 'Update Password'}
                            </button>
                          </div>
                        </form>
                      </div>
                    </div>
                  )}

                  {/* First-Login Temporary Password Change Banner */}
                  {mustChangePassword && (
                    <div className="p-4 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <Key className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <div className="text-xs">
                          <p className="font-bold text-amber-950 dark:text-amber-100">
                            Temporary Password Active — Set Your Personal Password
                          </p>
                          <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5">
                            You signed in with an Admin-issued one-time password. Update it now so only you know your password.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPasswordError('');
                          setShowChangePasswordModal(true);
                        }}
                        className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
                      >
                        <Key className="h-3.5 w-3.5" />
                        <span>Set My Password</span>
                      </button>
                    </div>
                  )}

                  {/* Personal Surge Alert (if any) */}
                  {myDirective && myProfile && (
                    <div className="p-4 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                          <AlertTriangle className="h-4 w-4 text-amber-600" />
                          <span>Live Surge Reallocation Request &rarr; {myDirective.station || myDirective.targetStation}</span>
                        </div>
                        <p className="text-xs text-amber-800 dark:text-amber-300">
                          {myDirective.message || `Order surge detected at ${myDirective.station || myDirective.targetStation}. Please support the line.`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleExecuteStaffReallocation(myProfile.name, myProfile.assigned_station, myDirective.station || myDirective.targetStation, `Self-acknowledged surge support`)}
                        className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Zap className="h-3.5 w-3.5" />
                        <span>Acknowledge &amp; Move</span>
                      </button>
                    </div>
                  )}

                  {/* 2-Column Layout: Left = My Profile & Skills, Right = My Assigned Courses */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Left Column: My Profile & 5-Station Skills */}
                    <div className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-5">
                      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">My Profile &amp; Shift</h4>
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {myProfile?.workforce_tier_label || 'Kitchen Team'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Primary Station</span>
                          <span className="block font-bold text-slate-900 dark:text-white mt-1">{myProfile?.assigned_station || '—'}</span>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Shift Schedule</span>
                          <span className="block font-semibold text-slate-800 dark:text-slate-200 mt-1 tabular-nums text-[11px]">{myProfile?.shift || '—'}</span>
                        </div>
                      </div>

                      {/* Efficiency */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-500 dark:text-slate-400">My Efficiency</span>
                          <span className={`font-mono font-bold tabular-nums ${
                            isCalc
                              ? (effNum >= 80 ? 'text-emerald-600 dark:text-emerald-400' : effNum >= 65 ? 'text-amber-600 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400')
                              : 'text-slate-500'
                          }`}>
                            {isCalc ? `${effNum}%` : `Collecting (${myProfile?.performance_metrics?.live_sample_size ?? 0}/5)`}
                          </span>
                        </div>
                        {isCalc && (
                          <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${effNum >= 80 ? 'bg-emerald-500' : effNum >= 65 ? 'bg-amber-500' : 'bg-rose-500'}`}
                              style={{ width: `${Math.min(100, Math.max(0, effNum))}%` }}
                            />
                          </div>
                        )}
                      </div>

                      {/* My 5-Station Skills */}
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between text-[10px] text-slate-400">
                          <span className="font-semibold uppercase tracking-wider">My Station Competencies</span>
                          <span>1–5 scale</span>
                        </div>
                        <div className="grid grid-cols-5 gap-1.5">
                          {[
                            { key: 'Seafood', short: 'Seafood', score: Number(myProfile?.hot_kitchen ?? 3) },
                            { key: 'Dessert', short: 'Dessert', score: Number(myProfile?.grill_station ?? 3) },
                            { key: 'Cold Salad', short: 'Salad', score: Number(myProfile?.cold_salad ?? 3) },
                            { key: 'Pizza', short: 'Pizza', score: Number(myProfile?.pizza_station ?? 3) },
                            { key: 'Beverages', short: 'Bev', score: Number(myProfile?.fryer_station ?? 3) }
                          ].map((st) => {
                            const isHome = (myProfile?.assigned_station || '').toLowerCase().includes(st.key.toLowerCase());
                            const pillCls = st.score >= 5
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : st.score === 4
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60'
                                : st.score === 3
                                  ? 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-700/70'
                                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60';
                            return (
                              <div
                                key={st.key}
                                className={`flex flex-col items-center justify-center py-2 px-1 rounded-lg border ${pillCls} ${isHome ? 'ring-1 ring-slate-900/25 dark:ring-white/30' : ''}`}
                              >
                                <span className={`text-[9px] font-medium ${st.score >= 5 ? 'text-emerald-100' : 'opacity-75'}`}>{st.short}</span>
                                <span className="text-sm font-bold font-mono tabular-nums mt-0.5">{st.score}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Right Column: My Assigned Training & Courses (or My Mentees for Senior Leads) */}
                    <div className="lg:col-span-7 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-4">
                      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                        <div className="flex items-center gap-2">
                          <GraduationCap className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                            {myProfile?.workforce_tier === 'senior_lead' ? 'My Mentorship Roster' : 'My Assigned Training & Courses'}
                          </h4>
                        </div>
                        <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                          {myProfile?.workforce_tier === 'senior_lead'
                            ? `${myMentees.length} mentee${myMentees.length === 1 ? '' : 's'}`
                            : `${myCourses.length} pathway${myCourses.length === 1 ? '' : 's'}`}
                        </span>
                      </div>

                      {myProfile?.workforce_tier === 'senior_lead' ? (
                        myMentees.length === 0 ? (
                          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                            No trainees are currently assigned to your station mentorship queue.
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                            {myMentees.map((mt) => (
                              <div key={`${mt.emp_id}-${mt.program_title}`} className="py-3 flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{mt.name}</span>
                                    <span className="font-mono text-[10px] text-slate-400">{mt.emp_id}</span>
                                  </div>
                                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                                    {mt.program_title} &middot; {mt.station} ({mt.duration})
                                  </p>
                                </div>
                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${
                                  mt.status === 'Completed'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                                    : mt.status === 'Enrolled' || mt.status === 'In Progress'
                                      ? 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800'
                                      : 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                                }`}>
                                  {mt.status}
                                </span>
                              </div>
                            ))}
                          </div>
                        )
                      ) : myCourses.length === 0 ? (
                        <div className="py-10 text-center space-y-1.5">
                          <CheckCircle2 className="h-6 w-6 text-emerald-500 mx-auto" />
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">All station competencies up to standard</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            No mandatory training courses are currently assigned to your profile.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {myCourses.map((course) => {
                            const isEnrolled = course.source === 'enrolled_by_manager';
                            const isBusy = updatingCourseTitle === course.program_title;
                            return (
                              <div
                                key={course.program_title}
                                className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-2.5"
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                                        {course.program_title}
                                      </span>
                                      {isEnrolled ? (
                                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                                          Enrolled by Manager
                                        </span>
                                      ) : (
                                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                          Recommended
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                      <span>Station: <strong className="text-slate-700 dark:text-slate-200">{course.station}</strong></span>
                                      <span>&middot;</span>
                                      <span>Duration: {course.duration}</span>
                                      <span>&middot;</span>
                                      <span>Mentor: <strong className="text-slate-700 dark:text-slate-200">{course.mentor}</strong></span>
                                    </div>
                                  </div>

                                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${
                                    course.status === 'Completed'
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : course.status === 'In Progress'
                                        ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                  }`}>
                                    {course.status}
                                  </span>
                                </div>

                                {isEnrolled && course.status !== 'Completed' && (
                                  <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
                                    <span className="text-[10px] text-slate-400">
                                      Enrolled {course.enrolled_at ? `on ${course.enrolled_at}` : 'by Manager'}
                                    </span>
                                    <div className="flex items-center gap-2">
                                      {course.status === 'Enrolled' && (
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => handleUpdateMyCourseStatus(course.program_title, 'In Progress')}
                                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer disabled:opacity-50"
                                        >
                                          Start Course
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleUpdateMyCourseStatus(course.program_title, 'Completed')}
                                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 cursor-pointer disabled:opacity-50"
                                      >
                                        Mark Completed
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()
          ) : (
            <>

          {/* Sub-Tab Navigation Bar inside Staff Optimization & Skill Development */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setStaffSubTab('directory')}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${staffSubTab === 'directory'
                  ? 'bg-emerald-700 text-white shadow-md shadow-emerald-700/20'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
              >
                <Users className="h-4 w-4" />
                <span>Staff Directory & Skill Analytics</span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setStaffSubTab('onboard');
                    setAdminStaffView('onboard');
                  }}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${staffSubTab === 'onboard' && adminStaffView === 'onboard'
                    ? 'bg-emerald-700 text-white shadow-md shadow-emerald-700/20'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Add New Staff Member</span>
                </button>
              )}

            </div>

          </div>

          {/* SUB-TAB 1: STAFF DIRECTORY & SKILL ANALYTICS */}
          {staffSubTab === 'directory' && (
            <>
              {/* Section 1: Staff Skill-Gap Analysis & Progression Paths (Header & Cards Grid matching screenshot) */}
              <div className="glass-panel p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 shadow-xs space-y-6">

                {/* Header with Title, Description, Onboard Button, and Staff Self-Assessment Button */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
                  <div>
                    <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                      Staff Skill-Gap Analysis & Progression Paths
                    </h3>
                  </div>
                </div>

                {/* Filter & Search Bar */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/60 p-3 rounded-2xl border border-slate-200/80 dark:border-slate-800/80">
                  <div className="flex flex-wrap items-center gap-3 flex-1">
                    {/* Search input */}
                    <div className="relative min-w-[240px] flex-1 max-w-md">
                      <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-2.5" />
                      <input
                        type="text"
                        value={staffSearchQuery}
                        onChange={(e) => setStaffSearchQuery(e.target.value)}
                        placeholder="Search chef by name, station, skill-gap..."
                        className="w-full pl-9 pr-9 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                      />
                      {staffSearchQuery && (
                        <button
                          onClick={() => setStaffSearchQuery("")}
                          className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-white p-0.5 rounded cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Smart Custom Station Filter Dropdown */}
                    {(() => {
                      const allList = (data?.staff && data.staff.length > 0) ? data.staff : DEFAULT_STAFF_30;
                      const stationAliases = {
                        Seafood: ['seafood', 'fish', 'grill', 'fryer', 'hot kitchen', 'saute', 'wok', 'main'],
                        Pizza: ['pizza', 'italian', 'deck'],
                        'Cold Salad': ['cold', 'salad', 'pantry'],
                        Dessert: ['dessert', 'pastry', 'bakery', 'waffle'],
                        Beverages: ['beverage', 'bar', 'drink', 'juice', 'tea', 'coffee', 'cocktail', 'liquor']
                      };
                      const countForStation = (stKey) => {
                        if (stKey === 'all') return allList.length;
                        return allList.filter(m => {
                          const allocSt = staffTodayStationMap.get(String(m.emp_id || m.id || '')) || '';
                          const assignedSt = String(m.assigned_station || m.base_station || '').toLowerCase();
                          return allocSt.toLowerCase() === stKey.toLowerCase() ||
                            (stationAliases[stKey] || [stKey.toLowerCase()]).some(a => assignedSt.includes(a));
                        }).length;
                      };

                      const stationOptions = [
                        {
                          value: 'all',
                          label: 'All Stations',
                          sub: 'Every Kitchen Bay & Counter',
                          count: countForStation('all'),
                          iconBg: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
                          badgeBg: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
                          Icon: Layers
                        },
                        {
                          value: 'Seafood',
                          label: 'Seafood',
                          sub: 'Hot Kitchen, Grill & Saute Line',
                          count: countForStation('Seafood'),
                          iconBg: 'bg-sky-100 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300',
                          badgeBg: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
                          Icon: Flame
                        },
                        {
                          value: 'Pizza',
                          label: 'Pizza',
                          sub: 'Wood-Fired Deck Oven & Italian',
                          count: countForStation('Pizza'),
                          iconBg: 'bg-orange-100 text-orange-700 dark:bg-orange-950/80 dark:text-orange-300',
                          badgeBg: 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800',
                          Icon: Pizza
                        },
                        {
                          value: 'Cold Salad',
                          label: 'Cold Salad',
                          sub: 'Garde Manger & Pantry Prep',
                          count: countForStation('Cold Salad'),
                          iconBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300',
                          badgeBg: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
                          Icon: Utensils
                        },
                        {
                          value: 'Dessert',
                          label: 'Dessert',
                          sub: 'Pastry, Waffles & Sweet Counter',
                          count: countForStation('Dessert'),
                          iconBg: 'bg-pink-100 text-pink-700 dark:bg-pink-950/80 dark:text-pink-300',
                          badgeBg: 'bg-pink-50 text-pink-800 border-pink-200 dark:bg-pink-950/60 dark:text-pink-300 dark:border-pink-800',
                          Icon: Sparkles
                        },
                        {
                          value: 'Beverages',
                          label: 'Beverages',
                          sub: 'Bar, Juices & Cold Drinks',
                          count: countForStation('Beverages'),
                          iconBg: 'bg-violet-100 text-violet-700 dark:bg-violet-950/80 dark:text-violet-300',
                          badgeBg: 'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800',
                          Icon: Coffee
                        }
                      ];

                      const activeStationOpt = stationOptions.find(o => o.value === staffStationFilter) || stationOptions[0];
                      const ActiveStationIcon = activeStationOpt.Icon;

                      return (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => {
                              setShowStaffStationMenu(prev => !prev);
                              setShowStaffTierMenu(false);
                            }}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 cursor-pointer shadow-2xs ${
                              staffStationFilter !== 'all'
                                ? 'bg-white dark:bg-slate-900 border-emerald-400 dark:border-emerald-600 text-slate-900 dark:text-white ring-2 ring-emerald-500/15'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-emerald-300 dark:hover:border-emerald-700'
                            }`}
                          >
                            <span className={`p-1 rounded-lg ${activeStationOpt.iconBg}`}>
                              <ActiveStationIcon className="h-3.5 w-3.5" />
                            </span>
                            <span>{activeStationOpt.label}</span>
                            {staffStationFilter !== 'all' && (
                              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold border ${activeStationOpt.badgeBg}`}>
                                {activeStationOpt.count}
                              </span>
                            )}
                            <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${showStaffStationMenu ? 'rotate-180' : ''}`} />
                          </button>

                          {showStaffStationMenu && (
                            <>
                              <div
                                className="fixed inset-0 z-30"
                                onClick={() => setShowStaffStationMenu(false)}
                              />
                              <div className="absolute left-0 mt-2 w-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-2 z-40 space-y-1 animate-fade-in">
                                <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 mb-1">
                                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    Kitchen Stations
                                  </span>
                                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                    5 Active Bays
                                  </span>
                                </div>
                                {stationOptions.map((opt) => {
                                  const OptIcon = opt.Icon;
                                  const isSelected = staffStationFilter === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      onClick={() => {
                                        setStaffStationFilter(opt.value);
                                        setShowStaffStationMenu(false);
                                      }}
                                      className={`w-full text-left p-2 rounded-xl flex items-center justify-between gap-2.5 transition-all cursor-pointer ${
                                        isSelected
                                          ? 'bg-emerald-50/90 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 shadow-2xs'
                                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/70 border border-transparent'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <span className={`p-2 rounded-xl shrink-0 ${opt.iconBg}`}>
                                          <OptIcon className="h-4 w-4" />
                                        </span>
                                        <div className="min-w-0">
                                          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                            {opt.label}
                                          </div>
                                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                            {opt.sub}
                                          </div>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${opt.badgeBg}`}>
                                          {opt.count}
                                        </span>
                                        {isSelected && <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })()}

                    {/* Smart Custom Staff Tier / Role Category Dropdown */}
                    {(() => {
                      const tierOptions = [
                        {
                          value: 'senior_lead',
                          label: 'Senior & Station Leads',
                          sub: 'Head Chef, Sous Chef & Station Mentors',
                          count: staffTierCounts.senior_lead,
                          iconBg: 'bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300',
                          badgeBg: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
                          Icon: Award
                        },
                        {
                          value: 'float_specialist',
                          label: 'Float Specialists',
                          sub: 'Priority #1 Multi-Station Surge Pool',
                          count: staffTierCounts.float_specialist,
                          iconBg: 'bg-sky-100 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300',
                          badgeBg: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
                          Icon: Zap
                        },
                        {
                          value: 'mid_level',
                          label: 'Mid-Level Specialists',
                          sub: 'CDP, Demi CDP & T-Shaped Backup Pool',
                          count: staffTierCounts.mid_level,
                          iconBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300',
                          badgeBg: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
                          Icon: ChefHat
                        },
                        {
                          value: 'junior_trainee',
                          label: 'Junior & Trainees',
                          sub: 'Home-Station Foundation Apprentices',
                          count: staffTierCounts.junior_trainee,
                          iconBg: 'bg-purple-100 text-purple-700 dark:bg-purple-950/80 dark:text-purple-300',
                          badgeBg: 'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
                          Icon: GraduationCap
                        },
                        {
                          value: 'all',
                          label: 'Show All Staff',
                          sub: 'Complete 30-Member Kitchen Roster',
                          count: staffTierCounts.all,
                          iconBg: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
                          badgeBg: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
                          Icon: Users
                        }
                      ];
                      const activeOption = tierOptions.find(o => o.value === staffTierFilter);
                      const ActiveIcon = activeOption ? activeOption.Icon : Users;

                      return (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => {
                              setShowStaffTierMenu(prev => !prev);
                              setShowStaffStationMenu(false);
                            }}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 cursor-pointer shadow-2xs ${
                              activeOption
                                ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                          >
                            <span className={`p-1 rounded-lg ${activeOption ? activeOption.iconBg : 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'}`}>
                              <ActiveIcon className="h-3.5 w-3.5" />
                            </span>
                            <span>{activeOption ? activeOption.label : 'Select Staff Category'}</span>
                            {activeOption && (
                              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold border ${activeOption.badgeBg}`}>
                                {activeOption.count}
                              </span>
                            )}
                            <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${showStaffTierMenu ? 'rotate-180' : ''}`} />
                          </button>

                          {showStaffTierMenu && (
                            <>
                              <div
                                className="fixed inset-0 z-30"
                                onClick={() => setShowStaffTierMenu(false)}
                              />
                              <div className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-72 sm:w-80 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-2 z-40 space-y-1 animate-fade-in">
                                <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 mb-1">
                                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    Workforce Tier Categories
                                  </span>
                                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                    {staffTierCounts.all} Total
                                  </span>
                                </div>
                                {tierOptions.map((opt) => {
                                  const OptIcon = opt.Icon;
                                  const isSelected = staffTierFilter === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      onClick={() => {
                                        setStaffTierFilter(opt.value);
                                        setShowStaffTierMenu(false);
                                      }}
                                      className={`w-full text-left p-2 rounded-xl flex items-center justify-between gap-2.5 transition-all cursor-pointer ${
                                        isSelected
                                          ? 'bg-emerald-50/90 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 shadow-2xs'
                                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/70 border border-transparent'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <span className={`p-2 rounded-xl shrink-0 ${opt.iconBg}`}>
                                          <OptIcon className="h-4 w-4" />
                                        </span>
                                        <div className="min-w-0">
                                          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                            {opt.label}
                                          </div>
                                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                            {opt.sub}
                                          </div>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${opt.badgeBg}`}>
                                          {opt.count}
                                        </span>
                                        {isSelected && <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })()}

                    {(staffSearchQuery || staffStationFilter !== 'all' || staffTierFilter !== '') && (
                      <button
                        type="button"
                        onClick={() => {
                          setStaffSearchQuery("");
                          setStaffStationFilter("all");
                          setStaffTierFilter("");
                          setShowStaffTierMenu(false);
                          setShowStaffStationMenu(false);
                        }}
                        className="px-2.5 py-2 rounded-xl text-[11px] font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer flex items-center gap-1"
                      >
                        <X className="h-3 w-3" />
                        <span>Hide / Reset</span>
                      </button>
                    )}
                  </div>

                </div>

                {/* Staff Skill-Gap Cards Grid (Shown after selecting a Staff Category / Station / Search) */}
                {!(staffTierFilter || staffStationFilter !== 'all' || staffSearchQuery.trim()) ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Select a workforce tier to inspect profiles, efficiency &amp; progression paths
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {[
                        {
                          value: 'senior_lead',
                          label: 'Senior & Station Leads',
                          sub: 'Head Chef, Sous Chef & Station Mentors',
                          count: staffTierCounts.senior_lead,
                          dot: 'bg-amber-500',
                          tag: 'Protected · 5★ Masters'
                        },
                        {
                          value: 'float_specialist',
                          label: 'Float Specialists',
                          sub: 'Multi-station peak-rush support pool',
                          count: staffTierCounts.float_specialist,
                          dot: 'bg-sky-500',
                          tag: 'Priority #1 Surge'
                        },
                        {
                          value: 'mid_level',
                          label: 'Mid-Level Specialists',
                          sub: 'CDP, Demi CDP & T-Shaped backup pool',
                          count: staffTierCounts.mid_level,
                          dot: 'bg-emerald-500',
                          tag: 'Priority #2 Surge'
                        },
                        {
                          value: 'junior_trainee',
                          label: 'Junior & Trainees',
                          sub: 'Supervised home-station foundation',
                          count: staffTierCounts.junior_trainee,
                          dot: 'bg-purple-500',
                          tag: 'Apprenticeship Track'
                        }
                      ].map((tier) => (
                        <button
                          key={tier.value}
                          type="button"
                          onClick={() => setStaffTierFilter(tier.value)}
                          className="group text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-slate-900/40 dark:hover:border-slate-600 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between gap-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              <span className={`w-2 h-2 rounded-full ${tier.dot}`} />
                              <span>{tier.tag}</span>
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 text-slate-300 dark:text-slate-600 group-hover:text-slate-700 dark:group-hover:text-slate-300 group-hover:translate-x-0.5 transition-all" />
                          </div>

                          <div>
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-[13px] font-bold text-slate-900 dark:text-white">
                                {tier.label}
                              </span>
                              <span className="text-lg font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                                {tier.count}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                              {tier.sub}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredStaffList.map((member) => {
                    const isSeniorLead = member.workforce_tier === 'senior_lead' ||
                      /(head chef|sous chef|lead|in-charge)/i.test(member.name || '');
                    const isExecutiveChef = /(head chef|sous chef)/i.test(member.name || '');
                    const isFloat = member.workforce_tier === 'float_specialist' || /float/i.test(member.name || '');
                    const rawName = String(member.name || 'Staff Member');
                    const nameMatch = rawName.match(/^([^(]+?)(?:\s*\(([^)]+)\))?$/);
                    const cleanName = (nameMatch?.[1] || rawName).trim();
                    const roleSub = (nameMatch?.[2] || member.skill_level || '').replace(/\s*\(Level \d+\)/i, '').trim();
                    const initials = cleanName
                      .replace(/^(Chef|Trainee)\s+/i, '')
                      .split(/\s+/)
                      .map(w => w[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase() || 'ST';
                    const cleanSkillFocus = String(member.skill_gap || 'High-Heat Line Precision')
                      .replace(/\s*\(Station Mastered\s*5★\)/gi, '')
                      .replace(/\s*Mastery Achieved\s*\(\d+★\)\s*[—–-]\s*/gi, '')
                      .replace(/\s*\(Avg\s*[\d.]+★\s*Across\s*5\s*Bays\)/gi, '')
                      .trim();
                    const cleanTrainingRec = String(member.training_recommendation || '')
                      .replace(/\s*[—–-]\s*No Basic Station Training Required/gi, '')
                      .replace(/\s*\(No Basic Training Required\)/gi, '')
                      .trim();
                    const isCalc = member.performance_metrics?.status === 'calculated' && member.efficiency_rating !== null && member.efficiency_rating !== undefined;
                    const effNum = isCalc ? Number(member.efficiency_rating) : null;
                    const isLowEff = isCalc && effNum < 50;
                    const memberRec = (upskillingData || []).find(
                      u => u.Chef_ID === (member.emp_id || member.id) ||
                        (u.Chef_Name || '').toLowerCase().includes(rawName.toLowerCase())
                    );

                    const statusBadge = member.isReallocated
                      ? { label: 'Reallocated', dot: 'bg-amber-500', cls: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/70' }
                      : isSeniorLead
                        ? { label: isExecutiveChef ? 'Executive Lead' : 'Station Lead', dot: 'bg-amber-500', cls: 'text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700' }
                        : isFloat
                          ? { label: 'Float Pool', dot: 'bg-sky-500', cls: 'text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700' }
                          : { label: 'Home Station', dot: 'bg-emerald-500', cls: 'text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700' };

                    return (
                    <div
                      key={member.id || member.emp_id}
                      className={`group relative flex flex-col justify-between p-4 rounded-xl bg-white dark:bg-slate-900 border transition-all space-y-3.5 ${
                        isSeniorLead
                          ? 'border-slate-200/90 dark:border-slate-800 border-t-2 border-t-amber-500/80 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-sm'
                          : 'border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-sm'
                      }`}
                    >
                      <div className="space-y-3.5">
                        {/* Top Row: Avatar, Clean Name, Role Subtitle & Status Pill */}
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className={`w-8 h-8 rounded-lg shrink-0 flex items-center justify-center text-[11px] font-bold tracking-tight border ${
                              isSeniorLead
                                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200/70 dark:border-slate-700'
                            }`}>
                              {initials}
                            </div>
                            <div className="min-w-0">
                              <h4 className="text-[13px] font-bold text-slate-900 dark:text-white leading-tight truncate">
                                {cleanName}
                              </h4>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {roleSub || member.assigned_station}
                              </p>
                            </div>
                          </div>

                          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${statusBadge.cls}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
                            <span>{statusBadge.label}</span>
                          </span>
                        </div>

                        {/* Metadata Strip */}
                        <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 pb-2.5 border-b border-slate-100 dark:border-slate-800/80">
                          <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 text-[10px]">
                            {member.emp_id || member.id}
                          </span>
                          <span className="text-slate-300 dark:text-slate-700">&middot;</span>
                          <span className="font-medium text-slate-700 dark:text-slate-300">{member.assigned_station}</span>
                          {member.shift && (
                            <>
                              <span className="text-slate-300 dark:text-slate-700">&middot;</span>
                              <span className="inline-flex items-center gap-1 tabular-nums text-[10px]">
                                <Clock className="h-3 w-3 text-slate-400" />
                                {member.shift}
                              </span>
                            </>
                          )}
                        </div>

                        {/* Active Station Surge Directive Notification for Qualified Candidate */}
                        {(() => {
                          const directive = stationDishAnalysis?.staffDirectivesMap?.get(member.id) ||
                            stationDishAnalysis?.staffDirectivesMap?.get(member.emp_id) ||
                            stationDishAnalysis?.staffDirectivesMap?.get(member.name) ||
                            stationDishAnalysis?.staffDirectivesMap?.get(member.name?.split('(')[0]?.trim());
                          if (!directive) return null;

                          const targetSt = directive.station || directive.targetStation || "Pizza";
                          const fromSt = directive.currentStation || directive.fromStation || member.assigned_station?.split('(')[0]?.trim() || "Prep Station";
                          const score = directive.stationSkillScore || directive.skillRating || 4;

                          return (
                            <div className="p-3 rounded-lg bg-amber-50/90 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-100 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                                  Surge Reallocation
                                </span>
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-200/80 dark:bg-amber-900 text-amber-900 dark:text-amber-100">
                                  &rarr; {targetSt}
                                </span>
                              </div>
                              <p className="text-[11px] font-medium leading-relaxed">
                                {directive.message || `Surge of ${directive.pendingDishes || 10} incoming orders detected at ${targetSt}. Skill rating: ${score}★.`}
                              </p>
                              <div className="pt-1 flex items-center justify-between gap-2">
                                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                  From: {fromSt}
                                </span>
                                <button
                                  onClick={() => handleExecuteStaffReallocation(member.name, member.assigned_station, targetSt, `Direct surge response to ${targetSt}`)}
                                  className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-semibold text-[10px] cursor-pointer flex items-center gap-1 shrink-0 transition-colors"
                                >
                                  <Zap className="h-3 w-3" />
                                  <span>Acknowledge &amp; Move</span>
                                </button>
                              </div>
                            </div>
                          );
                        })()}

                        {member.isReallocated && (
                          <div className="px-2.5 py-2 rounded-lg bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 flex items-center gap-1.5 text-[11px]">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            <span className="font-semibold text-emerald-800 dark:text-emerald-300 truncate">
                              Reallocated to {member.reallocatedTo || member.assigned_station?.replace(" (Reallocated via AI)", "")}
                            </span>
                          </div>
                        )}

                        {/* Efficiency Section */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Efficiency</span>
                            <div className="flex items-center gap-2">
                              {isCalc && member.performance_metrics?.source && (
                                <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
                                  {member.performance_metrics.source === 'hybrid'
                                    ? `Live + 30d (${member.performance_metrics.live_sample_size || 0} today)`
                                    : member.performance_metrics.source === 'historical'
                                      ? `30d avg · ${member.performance_metrics.historical_tickets || member.performance_metrics.sample_size || 0} tickets`
                                      : member.performance_metrics.source === 'simulated'
                                        ? 'Simulated drop'
                                        : `Live KDS (${member.performance_metrics.live_sample_size || member.performance_metrics.sample_size || 0})`}
                                </span>
                              )}
                              <span className={`font-mono font-bold text-xs tabular-nums ${
                                isCalc
                                  ? (effNum >= 80
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : effNum >= 65
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-rose-600 dark:text-rose-400')
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}>
                                {isCalc
                                  ? `${effNum}%`
                                  : `Collecting (${member.performance_metrics?.live_sample_size ?? member.performance_metrics?.sample_size ?? 0}/5)`}
                              </span>
                            </div>
                          </div>

                          {isCalc ? (
                            <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  effNum >= 80
                                    ? 'bg-emerald-500'
                                    : effNum >= 65
                                      ? 'bg-amber-500'
                                      : 'bg-rose-500'
                                }`}
                                style={{ width: `${Math.min(100, Math.max(0, effNum))}%` }}
                              />
                            </div>
                          ) : (
                            <p className="text-[10px] text-slate-400">New hire — score appears after 5 completed tickets.</p>
                          )}
                        </div>

                        {/* 5-Station Competency Strip (Real CSV Skill Ratings) */}
                        <div className="space-y-1.5 pt-0.5">
                          <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500">
                            <span className="font-semibold uppercase tracking-wider">Station Skills</span>
                            <span className="tabular-nums">1–5 scale</span>
                          </div>
                          <div className="grid grid-cols-5 gap-1.5">
                            {[
                              { key: 'Seafood', short: 'Seafood', score: Number(member.hot_kitchen ?? 3) },
                              { key: 'Dessert', short: 'Dessert', score: Number(member.grill_station ?? 3) },
                              { key: 'Cold Salad', short: 'Salad', score: Number(member.cold_salad ?? 3) },
                              { key: 'Pizza', short: 'Pizza', score: Number(member.pizza_station ?? 3) },
                              { key: 'Beverages', short: 'Bev', score: Number(member.fryer_station ?? 3) }
                            ].map((st) => {
                              const isHome = (member.assigned_station || '').toLowerCase().includes(st.key.toLowerCase());
                              const pillCls = st.score >= 5
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : st.score === 4
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60'
                                  : st.score === 3
                                    ? 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-700/70'
                                    : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60';
                              return (
                                <div
                                  key={st.key}
                                  title={`${st.key}: ${st.score}/5${isHome ? ' (Primary Station)' : ''}`}
                                  className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-lg border transition-colors ${pillCls} ${
                                    isHome ? 'ring-1 ring-slate-900/25 dark:ring-white/30' : ''
                                  }`}
                                >
                                  <span className={`text-[9px] font-medium leading-none truncate max-w-full ${st.score >= 5 ? 'text-emerald-100' : 'opacity-75'}`}>
                                    {st.short}
                                  </span>
                                  <span className="text-[12px] font-bold font-mono tabular-nums leading-tight mt-0.5">
                                    {st.score}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* 1-Line T-Shaped Operational Role Footer */}
                      {(() => {
                        const isTrainee = member.workforce_tier === 'junior_trainee' || /trainee/i.test(rawName);
                        const homeStClean = (member.assigned_station || 'Seafood').replace(/\s*\(.*?\)/g, '').trim();
                        const mentorByStation = {
                          Seafood: 'Chef Kamal',
                          Dessert: 'Chef Samantha',
                          'Cold Salad': 'Chef Priyantha',
                          Pizza: 'Chef Amara',
                          Beverages: 'Chef Sunil'
                        };
                        const mentorLabel = memberRec?.Mentor
                          ? memberRec.Mentor.split('(')[0].trim()
                          : (mentorByStation[homeStClean] || 'Chef Kamal');
                        const backupFallback = {
                          Seafood: 'Pizza',
                          Dessert: 'Cold Salad',
                          'Cold Salad': 'Beverages',
                          Pizza: 'Seafood',
                          Beverages: 'Cold Salad'
                        };
                        const backupLabel = member.backup_station && member.backup_station !== 'All Stations (Float)'
                          ? member.backup_station
                          : (backupFallback[homeStClean] || 'Pizza');

                        if (isLowEff) {
                          return (
                            <div className="pt-2.5 border-t border-rose-200/70 dark:border-rose-900/50 flex items-center justify-between gap-2 text-[11px]">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-rose-600 dark:text-rose-400 truncate">
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                Urgent Apprenticeship (&lt;50%)
                              </span>
                              <span className="text-[10px] font-medium text-rose-500 shrink-0">Action Needed</span>
                            </div>
                          );
                        }

                        if (isSeniorLead) {
                          return (
                            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-[11px]">
                              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 truncate">
                                <ShieldCheck className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                {homeStClean} Mentor
                              </span>
                              <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 shrink-0">Protected · Surge Exempt</span>
                            </div>
                          );
                        }

                        if (isFloat) {
                          return (
                            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-[11px]">
                              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 truncate">
                                <Zap className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                                All 5 Stations
                              </span>
                              <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 shrink-0">Priority #1 Surge</span>
                            </div>
                          );
                        }

                        if (isTrainee) {
                          return (
                            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-[11px]">
                              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 truncate">
                                <Users className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                                Mentor: {mentorLabel}
                              </span>
                              <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 shrink-0">Home Foundation</span>
                            </div>
                          );
                        }

                        return (
                          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 truncate">
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                              Backup: {backupLabel}
                            </span>
                            <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 shrink-0">Priority #2 Surge</span>
                          </div>
                        );
                      })()}
                    </div>
                    );
                  })}
                </div>
                )}
              </div>

              {/* Section 3: Automated AI Recommendation System — Staff Upskilling & Competency Pathways */}
              <div className="glass-panel p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 shadow-lg space-y-6 animate-fade-in">
                {/* Header & Automated Trigger Description */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
                  <div>
                    <h3 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
                      <Award className="h-6 w-6 text-purple-600 dark:text-purple-400" />
                      Staff Competency &amp; Upskilling Pathway Matrix
                    </h3>
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowSimSandbox(prev => !prev)}
                      className={`px-3.5 py-2.5 rounded-xl font-bold text-xs cursor-pointer flex items-center gap-1.5 transition-all border ${
                        showSimSandbox || isSimulatingEfficiencyDrop
                          ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700 shadow-2xs'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-rose-300 hover:text-rose-700 dark:hover:text-rose-300'
                      }`}
                      title="Open threshold simulation sandbox to demo < 50% efficiency drop trigger"
                    >
                      <Zap className="h-3.5 w-3.5 text-rose-500" />
                      <span>{showSimSandbox || isSimulatingEfficiencyDrop ? 'Hide Drop Simulator' : 'Simulate < 50% Drop'}</span>
                    </button>

                    <button
                      onClick={handleRunUpskillAudit}
                      disabled={isAuditingUpskill}
                      className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 active:scale-95 text-white font-bold text-xs shadow-md shadow-purple-500/20 cursor-pointer flex items-center gap-2 transition-all disabled:opacity-50"
                      title="Run real-time automated AI audit across all staff competency metrics"
                    >
                      <RefreshCw className={`h-4 w-4 ${isAuditingUpskill ? 'animate-spin' : ''}`} />
                      <span>{isAuditingUpskill ? 'Auditing Matrix...' : 'Run Automated AI Audit'}</span>
                    </button>
                  </div>
                </div>

                {/* Collapsible AI Automated Simulation Sandbox (< 50% Threshold Drop Tester) */}
                {(showSimSandbox || isSimulatingEfficiencyDrop) && (
                <div className="p-4 sm:p-5 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-linear-to-r from-rose-50/70 via-amber-50/50 to-purple-50/40 dark:from-rose-950/30 dark:via-slate-900/40 dark:to-purple-950/20 space-y-3 animate-fade-in">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-rose-500 text-white shadow-xs">
                        <Zap className="h-4 w-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-black uppercase tracking-wider text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                          Interactive Threshold Simulation Sandbox
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-200 dark:bg-rose-900 text-rose-800 dark:text-rose-200">
                            &lt; 50% Drop Trigger
                          </span>
                        </h4>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          Simulate a live efficiency drop below 50% to test immediate generation of emergency Supervised Apprenticeship recommendations.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 bg-white dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        <select
                          value={simulatedStaffEmpId}
                          onChange={(e) => setSimulatedStaffEmpId(e.target.value)}
                          className="bg-transparent font-bold text-slate-800 dark:text-slate-200 outline-hidden cursor-pointer text-xs"
                        >
                          {(data?.staff || [
                            { emp_id: 'EMP30', name: 'Trainee Kaveen' },
                            { emp_id: 'EMP29', name: 'Trainee Sachith' },
                            { emp_id: 'EMP28', name: 'Trainee Janith' },
                            { emp_id: 'EMP27', name: 'Trainee Bimsara' },
                            { emp_id: 'EMP26', name: 'Trainee Oshada' },
                            { emp_id: 'EMP22', name: 'Chef Sandun (Commis II)' },
                            { emp_id: 'EMP23', name: 'Chef Chathura (Commis II)' },
                            { emp_id: 'EMP13', name: 'Chef Anura (Salad Specialist)' }
                          ]).map(s => (
                            <option key={s.emp_id || s.id} value={s.emp_id || s.id} className="dark:bg-slate-900">
                              {s.name} ({s.emp_id || s.id})
                            </option>
                          ))}
                        </select>
                      </div>

                      <button
                        onClick={() => handleSimulateEfficiencyDrop(simulatedStaffEmpId, 42)}
                        className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-95 text-white font-extrabold text-xs shadow-xs cursor-pointer flex items-center gap-1.5 transition-all"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>Simulate &lt; 50% Efficiency (42%)</span>
                      </button>

                      {isSimulatingEfficiencyDrop && (
                        <button
                          onClick={handleResetSimulatedEfficiency}
                          className="px-3.5 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs cursor-pointer flex items-center gap-1.5 transition-all"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Reset Baseline</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {isSimulatingEfficiencyDrop && (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-400 dark:border-rose-700 flex items-center justify-between text-xs animate-pulse">
                      <div className="flex items-center gap-2 font-bold text-rose-800 dark:text-rose-300">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                        <span>Emergency Simulation Active: {simulatedStaffEmpId} efficiency dropped to 42% (&lt; 50% Threshold). Immediate 3-Month Supervised Apprenticeship triggered on matrix!</span>
                      </div>
                      <button
                        onClick={handleResetSimulatedEfficiency}
                        className="text-xs font-black text-rose-700 dark:text-rose-300 underline cursor-pointer hover:text-rose-900"
                      >
                        Dismiss Simulation
                      </button>
                    </div>
                  )}
                </div>
                )}

                {/* Clean Enterprise KPI Filter Strip (5 Clickable Cards matching table style) */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {[
                    {
                      key: 'ALL',
                      label: 'All Pathways',
                      count: upskillStats.total,
                      sub: `${staffTierCounts.senior_lead} Leads · ${staffTierCounts.float_specialist} Floats exempt`,
                      dot: 'bg-slate-900 dark:bg-white'
                    },
                    {
                      key: 'Supervised Apprenticeship',
                      label: 'Apprenticeships',
                      count: upskillStats.apprenticeshipCount,
                      sub: 'Trainees · 2–3 Months',
                      dot: 'bg-rose-500'
                    },
                    {
                      key: 'Targeted Culinary Course',
                      label: 'Home Mastery',
                      count: upskillStats.targetedCourseCount,
                      sub: '3/5 → 4/5 · 3–6 Weeks',
                      dot: 'bg-blue-500'
                    },
                    {
                      key: 'Cross-Station Training',
                      label: 'Backup Cross-Train',
                      count: upskillStats.crossStationCount,
                      sub: 'Mid-Level · 10–21 Days',
                      dot: 'bg-emerald-500'
                    },
                    {
                      key: 'ENROLLED',
                      label: 'Enrolled',
                      count: upskillStats.enrolledCount,
                      sub: 'Active in progress',
                      dot: 'bg-indigo-500'
                    }
                  ].map((card, cIdx) => {
                    const isActive = upskillProgramFilter === card.key;
                    return (
                      <button
                        key={card.key}
                        type="button"
                        onClick={() => setUpskillProgramFilter(prev => (card.key === 'ENROLLED' && prev === 'ENROLLED') ? 'ALL' : card.key)}
                        className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${cIdx === 4 ? 'col-span-2 sm:col-span-1' : ''} ${
                          isActive
                            ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900 shadow-sm'
                            : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 text-slate-900 dark:text-white hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-[11px] font-semibold flex items-center gap-1.5 ${isActive ? 'text-slate-200 dark:text-slate-700' : 'text-slate-500 dark:text-slate-400'}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${isActive && card.key === 'ALL' ? 'bg-white dark:bg-slate-900' : card.dot}`} />
                            <span>{card.label}</span>
                          </span>
                        </div>
                        <div className="mt-2 text-2xl font-bold tracking-tight tabular-nums">
                          {card.count}
                        </div>
                        <div className={`text-[10.5px] mt-0.5 truncate ${isActive ? 'text-slate-300 dark:text-slate-500' : 'text-slate-400 dark:text-slate-500'}`}>
                          {card.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Clean Single-Line Toolbar: Active Filter Label + Search + Smart Dropdowns */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-950/50 p-2.5 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center gap-2 flex-wrap px-1">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {upskillProgramFilter === 'ALL'
                        ? `All Actionable Pathways (${filteredUpskillingData.length})`
                        : upskillProgramFilter === 'ENROLLED'
                          ? `Enrolled Pathways (${filteredUpskillingData.length})`
                          : `${upskillProgramFilter} (${filteredUpskillingData.length})`}
                    </span>
                    {(upskillProgramFilter !== 'ALL' || upskillStationFilter !== 'ALL' || upskillSearchQuery.trim()) && (
                      <button
                        type="button"
                        onClick={() => {
                          setUpskillProgramFilter('ALL');
                          setUpskillStationFilter('ALL');
                          setUpskillSearchQuery('');
                        }}
                        className="px-2 py-0.5 rounded-lg text-[10px] font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 cursor-pointer flex items-center gap-1"
                      >
                        <X className="h-3 w-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>

                  {/* Station Filter & Search */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={upskillSearchQuery}
                        onChange={(e) => setUpskillSearchQuery(e.target.value)}
                        placeholder="Search chef, ID, course..."
                        className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 outline-hidden w-44 sm:w-52 placeholder:text-slate-400"
                      />
                      {upskillSearchQuery && (
                        <button
                          onClick={() => setUpskillSearchQuery('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                        >
                          ×
                        </button>
                      )}
                    </div>

                    {/* Smart Custom Kitchen Station Filter */}
                    {(() => {
                      const upStations = [
                        { value: 'ALL', label: 'All Kitchen Stations', Icon: Layers, iconBg: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
                        { value: 'Seafood', label: 'Seafood', Icon: Flame, iconBg: 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300' },
                        { value: 'Pizza', label: 'Pizza', Icon: Pizza, iconBg: 'bg-orange-100 text-orange-700 dark:bg-orange-950/70 dark:text-orange-300' },
                        { value: 'Cold Salad', label: 'Cold Salad', Icon: Utensils, iconBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300' },
                        { value: 'Dessert', label: 'Dessert', Icon: Sparkles, iconBg: 'bg-pink-100 text-pink-700 dark:bg-pink-950/70 dark:text-pink-300' },
                        { value: 'Beverages', label: 'Beverages', Icon: Coffee, iconBg: 'bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300' }
                      ];
                      const activeUpSt = upStations.find(o => o.value === upskillStationFilter) || upStations[0];
                      const ActiveUpIcon = activeUpSt.Icon;

                      return (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => {
                              setShowUpskillStationMenu(prev => !prev);
                              setShowUpskillPageMenu(false);
                            }}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-all shadow-2xs ${
                              upskillStationFilter !== 'ALL'
                                ? 'bg-white dark:bg-slate-900 border-purple-400 dark:border-purple-600 text-slate-900 dark:text-white ring-2 ring-purple-500/15'
                                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-purple-300'
                            }`}
                          >
                            <span className={`p-1 rounded-lg ${activeUpSt.iconBg}`}>
                              <ActiveUpIcon className="h-3 w-3" />
                            </span>
                            <span>{activeUpSt.label}</span>
                            <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform ${showUpskillStationMenu ? 'rotate-180' : ''}`} />
                          </button>

                          {showUpskillStationMenu && (
                            <>
                              <div className="fixed inset-0 z-30" onClick={() => setShowUpskillStationMenu(false)} />
                              <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-1.5 z-40 space-y-0.5 animate-fade-in">
                                {upStations.map((opt) => {
                                  const OptIcon = opt.Icon;
                                  const isSel = upskillStationFilter === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      onClick={() => {
                                        setUpskillStationFilter(opt.value);
                                        setShowUpskillStationMenu(false);
                                      }}
                                      className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                        isSel
                                          ? 'bg-purple-50 dark:bg-purple-950/50 text-purple-900 dark:text-purple-200 font-extrabold'
                                          : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold'
                                      }`}
                                    >
                                      <span className="flex items-center gap-2 text-xs">
                                        <span className={`p-1.5 rounded-lg ${opt.iconBg}`}>
                                          <OptIcon className="h-3.5 w-3.5" />
                                        </span>
                                        <span>{opt.label}</span>
                                      </span>
                                      {isSel && <Check className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />}
                                    </button>
                                  );
                                })}
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })()}

                    {/* Smart Custom Page Size Dropdown */}
                    {(() => {
                      const pageOptions = [
                        { value: 10, label: 'Show 10' },
                        { value: 20, label: 'Show 20' },
                        { value: 50, label: 'Show 50' },
                        { value: 100, label: `Show All (${filteredUpskillingData.length})` }
                      ];
                      const activePage = pageOptions.find(o => o.value === upskillPageSize) || pageOptions[3];

                      return (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => {
                              setShowUpskillPageMenu(prev => !prev);
                              setShowUpskillStationMenu(false);
                            }}
                            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-purple-300 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer transition-all shadow-2xs"
                          >
                            <span>{activePage.label}</span>
                            <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform ${showUpskillPageMenu ? 'rotate-180' : ''}`} />
                          </button>

                          {showUpskillPageMenu && (
                            <>
                              <div className="fixed inset-0 z-30" onClick={() => setShowUpskillPageMenu(false)} />
                              <div className="absolute right-0 mt-2 w-36 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-1.5 z-40 space-y-0.5 animate-fade-in">
                                {pageOptions.map((opt) => {
                                  const isSel = upskillPageSize === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      onClick={() => {
                                        setUpskillPageSize(opt.value);
                                        setShowUpskillPageMenu(false);
                                      }}
                                      className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs flex items-center justify-between cursor-pointer transition-colors ${
                                        isSel
                                          ? 'bg-purple-50 dark:bg-purple-950/50 text-purple-900 dark:text-purple-200 font-extrabold'
                                          : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold'
                                      }`}
                                    >
                                      <span>{opt.label}</span>
                                      {isSel && <Check className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />}
                                    </button>
                                  );
                                })}
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* Enterprise Upskilling Pathway Table */}
                <div className="overflow-x-auto rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-3 pl-5 pr-3">Staff Member</th>
                        <th className="py-3 px-3 whitespace-nowrap">Station &amp; Proficiency</th>
                        <th className="py-3 px-3 whitespace-nowrap">Priority</th>
                        <th className="py-3 px-4">Training Pathway</th>
                        <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {filteredUpskillingData.slice(0, upskillPageSize).map((u, idx) => {
                        const isEnrolled = !!enrolledPathways[u.Enrollment_Id];
                        const isLowEfficiencyTrigger = (u.Trigger_Reason || '').includes('Efficiency') || (u.Enrollment_Id || '').includes('EFF');
                        const score = Math.min(5, Math.max(1, Number(u.Current_Skill_Score) || 1));
                        const targetScore = Math.min(5, Math.max(score, Number(u.Target_Skill_Score) || 4));
                        const isJunior = /(trainee|commis ii|commis iii)/i.test(u.Chef_Name || '');
                        const cleanChefName = String(u.Chef_Name || '').replace(/\s*\([^)]*\)/g, '').trim();
                        const roleParen = (String(u.Chef_Name || '').match(/\(([^)]+)\)/) || [])[1] || (isJunior ? 'Trainee' : 'Line Chef');
                        const initials = cleanChefName
                          .replace(/^(Chef|Trainee)\s+/i, '')
                          .split(/\s+/)
                          .filter(Boolean)
                          .slice(0, 2)
                          .map(w => w[0]?.toUpperCase())
                          .join('') || 'ST';
                        const cleanDuration = String(u.Duration || '').replace(/\s*\([^)]*\)/g, '').trim();
                        const cleanProgramTitle = String(u.Program_Title || u.Recommended_Action || '')
                          .replace(/^(Targeted Course:|3-Month Supervised Apprenticeship:|2-Month Supervised Apprenticeship:|14-Day Cross-Station Rotation:|14-Day Cross-Station Immersion:|14-Day Accelerated Cross-Training:|10-Day Rotational Cross-Training:|10-Day Cross-Station Rotation:)\s*/i, '')
                          .replace(/\s*\(\d+\s*(Weeks?|Days?|Months?)\)\s*$/i, '')
                          .trim();

                        return (
                          <tr
                            key={u.Enrollment_Id || idx}
                            className={`group transition-colors ${
                              isLowEfficiencyTrigger
                                ? 'bg-rose-50/40 dark:bg-rose-950/20'
                                : isEnrolled
                                  ? 'bg-emerald-50/25 dark:bg-emerald-950/15'
                                  : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            {/* 1. Staff Member */}
                            <td className="py-3.5 pl-5 pr-3 align-middle">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center text-[11px] font-bold text-slate-700 dark:text-slate-200 shrink-0 tracking-tight">
                                  {initials}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                                      {cleanChefName}
                                    </span>
                                    {isLowEfficiencyTrigger && (
                                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-600 text-white">
                                        &lt;50% Eff
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                                    <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">{u.Chef_ID}</span>
                                    <span className="text-slate-300 dark:text-slate-700">&middot;</span>
                                    <span className="truncate">{roleParen}</span>
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* 2. Station & Segmented Skill Bar */}
                            <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                              <div className="text-[12px] font-semibold text-slate-800 dark:text-slate-200">
                                {u.Target_Station}
                              </div>
                              <div className="flex items-center gap-2 mt-1.5">
                                <div className="flex items-center gap-0.5" title={`Current: ${score}/5 • Target: ${targetScore}/5`}>
                                  {[1, 2, 3, 4, 5].map((seg) => (
                                    <span
                                      key={seg}
                                      className={`h-1.5 w-3.5 rounded-xs ${
                                        seg <= score
                                          ? (score <= 2 ? 'bg-amber-500' : 'bg-slate-800 dark:bg-slate-200')
                                          : seg <= targetScore
                                            ? 'bg-emerald-300/70 dark:bg-emerald-700/60'
                                            : 'bg-slate-200 dark:bg-slate-800'
                                      }`}
                                    />
                                  ))}
                                </div>
                                <span className="text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                                  {score}/5 <span className="text-slate-300 dark:text-slate-600">&rarr;</span> <span className="text-emerald-600 dark:text-emerald-400">{targetScore}/5</span>
                                </span>
                              </div>
                            </td>

                            {/* 3. Subtle Status-Dot Priority */}
                            <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                <span className={`w-2 h-2 rounded-full ${
                                  u.Priority === 'CRITICAL'
                                    ? 'bg-rose-500'
                                    : u.Priority === 'HIGH'
                                      ? 'bg-amber-500'
                                      : 'bg-sky-500'
                                }`} />
                                <span>
                                  {u.Priority === 'CRITICAL' ? 'Critical' : u.Priority === 'HIGH' ? 'High' : 'Medium'}
                                </span>
                              </span>
                            </td>

                            {/* 4. Clean Training Pathway */}
                            <td className="py-3.5 px-4 align-middle">
                              <div className="text-[12.5px] font-semibold text-slate-900 dark:text-white leading-snug">
                                {cleanProgramTitle}
                              </div>
                              <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
                                <span className={`font-semibold ${
                                  u.Program_Type === 'Supervised Apprenticeship'
                                    ? 'text-rose-700 dark:text-rose-400'
                                    : u.Program_Type === 'Targeted Culinary Course'
                                      ? 'text-blue-700 dark:text-blue-400'
                                      : 'text-emerald-700 dark:text-emerald-400'
                                }`}>
                                  {u.Program_Type}
                                </span>
                                <span className="text-slate-300 dark:text-slate-700">&middot;</span>
                                <span>{cleanDuration}</span>
                                <span className="text-slate-300 dark:text-slate-700">&middot;</span>
                                <span>Mentor: <span className="text-slate-700 dark:text-slate-300 font-medium">{u.Mentor}</span></span>
                              </div>
                            </td>

                            {/* 5. Refined Single-Line Action */}
                            <td className="py-3.5 pl-3 pr-5 align-middle text-right whitespace-nowrap">
                              {isEnrolled ? (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 text-[11px] font-semibold">
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Enrolled</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleEnrollUpskillPathway(u)}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-semibold transition-colors cursor-pointer shadow-2xs"
                                >
                                  <span>Enroll</span>
                                  <ArrowRight className="h-3 w-3 opacity-70" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {filteredUpskillingData.length === 0 && (
                    <div className="p-8 text-center text-slate-500 dark:text-slate-400 space-y-2">
                      <p className="text-sm font-bold">No pathways match your current filter or search criteria.</p>
                      <button
                        onClick={() => { setUpskillProgramFilter('ALL'); setUpskillStationFilter('ALL'); setUpskillSearchQuery(''); }}
                        className="text-xs font-bold text-purple-600 dark:text-purple-400 underline cursor-pointer"
                      >
                        Reset all filters
                      </button>
                    </div>
                  )}
                </div>

                {/* Table Footer with Pathway Count & Show More Controls */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div>
                    Showing <strong className="text-slate-800 dark:text-slate-200 font-bold">{Math.min(filteredUpskillingData.length, upskillPageSize)}</strong> of <strong className="text-slate-800 dark:text-slate-200 font-bold">{filteredUpskillingData.length}</strong> identified pathways
                    {filteredUpskillingData.length !== upskillingData.length && ` (filtered from ${upskillingData.length} total)`}
                  </div>

                  {filteredUpskillingData.length > upskillPageSize && (
                    <button
                      onClick={() => setUpskillPageSize(prev => prev + 15)}
                      className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs cursor-pointer transition-all self-start sm:self-auto"
                    >
                      Load Next 15 Pathways ({filteredUpskillingData.length - upskillPageSize} remaining)
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          {/* ========================================================================= */}
          {/* SUB-TAB 2: ADD NEW STAFF MEMBER (ADMIN ONBOARDING VIEW)                    */}
          {/* ========================================================================= */}
          {isAdmin && staffSubTab === 'onboard' && (
            <div className="space-y-6 animate-fade-in">
              {/* Header Banner */}
              <div className="glass-panel p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 shadow-xs">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-lg shadow-emerald-700/25 shrink-0">
                      {adminStaffView === 'matrix' ? <Database className="h-6 w-6" /> : <UserPlus className="h-6 w-6" />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300 border border-orange-200 dark:border-orange-800">
                          Admin Portal
                        </span>
                        <span className="text-xs text-slate-400">
                          {adminStaffView === 'matrix' ? '• Staff Skill & Station Allocation Matrix (View, Edit & Delete)' : '• New Culinary Personnel Onboarding'}
                        </span>
                      </div>
                      <h3 className="text-xl font-black text-slate-900 dark:text-white tracking-tight mt-1">
                        {adminStaffView === 'matrix' ? 'Staff Skill & Station Allocation Matrix' : 'Register & Assess New Kitchen Staff Member'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl font-medium">
                        {adminStaffView === 'matrix'
                          ? 'Strictly restricted admin workforce roster: complete station skill ratings, shift allocations, efficiency benchmarks, and inline profile editing & deletion.'
                          : 'Add newly joined culinary staff, assign baseline station & shift schedules, evaluate multi-station competencies (1–5★), and configure AI-guided succession milestones.'
                        }
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {/* View Switcher Buttons */}
                    <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => setAdminStaffView('onboard')}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${adminStaffView === 'onboard'
                          ? 'bg-emerald-700 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>Add New Staff Member</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdminStaffView('matrix')}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${adminStaffView === 'matrix'
                          ? 'bg-emerald-700 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                      >
                        <Database className="h-3.5 w-3.5" />
                        <span>Staff Skill & Station Allocation Matrix</span>
                      </button>
                    </div>

                  </div>
                </div>

                {/* Banner when a staff member was just added */}
                {lastAddedStaff && (
                  <div className="mt-5 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-xl bg-emerald-600 text-white shrink-0">
                        <CheckCheck className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="text-xs font-black text-emerald-900 dark:text-emerald-200">
                          {lastAddedStaff.name} ({lastAddedStaff.emp_id}) was successfully registered!
                        </div>
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          Assigned to <span className="font-bold">{lastAddedStaff.assigned_station}</span> • Shift: {lastAddedStaff.shift} • Efficiency: {lastAddedStaff.performance_metrics?.status === 'calculated' ? `${lastAddedStaff.efficiency_rating}%` : 'Collecting KDS data'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setStaffSubTab('directory')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-all cursor-pointer"
                      >
                        View in Directory →
                      </button>
                      <button
                        type="button"
                        onClick={() => setLastAddedStaff(null)}
                        className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* VIEW 1: STAFF SKILL & STATION ALLOCATION MATRIX (ENTERPRISE ADMIN VIEW) */}
              {adminStaffView === 'matrix' && (() => {
                const matrixRows = filteredStaffList;
                const avgStationScore = (col) => {
                  if (!matrixRows.length) return '0.0';
                  const sum = matrixRows.reduce((acc, r) => acc + (Number(r[col]) || 0), 0);
                  return (sum / matrixRows.length).toFixed(1);
                };
                const calcEffRows = matrixRows.filter(r => r.performance_metrics?.status === 'calculated' && Number.isFinite(Number(r.efficiency_rating)));
                const avgMatrixEff = calcEffRows.length > 0
                  ? Math.round(calcEffRows.reduce((acc, r) => acc + Number(r.efficiency_rating), 0) / calcEffRows.length)
                  : null;

                return (
                <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden animate-fade-in">
                  {/* Top Header & Segmented Tier Controls */}
                  <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-[15px] font-bold text-slate-900 dark:text-white tracking-tight">
                          Staff Skill &amp; Station Allocation Matrix
                        </h3>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300">
                          {matrixRows.length} staff
                        </span>
                      </div>
                      <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Outlined cell marks each chef&apos;s primary home station &middot; click Edit to adjust ratings
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap">
                      {/* Segmented Tier Switcher */}
                      <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 text-[11px] font-semibold">
                        {[
                          { key: '', label: 'All' },
                          { key: 'senior_lead', label: 'Leads' },
                          { key: 'float_specialist', label: 'Floats' },
                          { key: 'mid_level', label: 'Mid-Level' },
                          { key: 'junior_trainee', label: 'Trainees' }
                        ].map(tab => {
                          const active = (tab.key === '' && (!staffTierFilter || staffTierFilter === 'all')) || staffTierFilter === tab.key;
                          return (
                            <button
                              key={tab.key || 'all'}
                              type="button"
                              onClick={() => setStaffTierFilter(tab.key === '' ? 'all' : tab.key)}
                              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                                active
                                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                              }`}
                            >
                              {tab.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Search Input */}
                      <div className="relative">
                        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={staffSearchQuery}
                          onChange={(e) => setStaffSearchQuery(e.target.value)}
                          placeholder="Filter staff..."
                          className="pl-8 pr-7 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white outline-hidden focus:border-slate-400 w-44"
                        />
                        {staffSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setStaffSearchQuery("")}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Scrollable Sticky-Header Heatmap Table */}
                  <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-xs border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <tr>
                          <th className="py-2.5 pl-5 pr-3">Staff Member</th>
                          <th className="py-2.5 px-3 whitespace-nowrap">Station &amp; Shift</th>
                          <th className="py-2.5 px-3 whitespace-nowrap">Efficiency</th>
                          <th className="py-2.5 px-2 text-center whitespace-nowrap">Seafood</th>
                          <th className="py-2.5 px-2 text-center whitespace-nowrap">Dessert</th>
                          <th className="py-2.5 px-2 text-center whitespace-nowrap">Cold Salad</th>
                          <th className="py-2.5 px-2 text-center whitespace-nowrap">Pizza</th>
                          <th className="py-2.5 px-2 text-center whitespace-nowrap">Beverages</th>
                          <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {matrixRows.map((m) => {
                          const cleanName = String(m.name || '').replace(/\s*\([^)]*\)/g, '').trim();
                          const roleShort = (String(m.name || '').match(/\(([^)]+)\)/) || [])[1] || String(m.skill_level || '').replace(/\s*\([^)]*\)/g, '').trim();
                          const initials = cleanName
                            .replace(/^(Chef|Trainee)\s+/i, '')
                            .split(/\s+/)
                            .filter(Boolean)
                            .slice(0, 2)
                            .map(w => w[0]?.toUpperCase())
                            .join('') || 'ST';
                          const tier = getStaffWorkforceTier(m);
                          const tierDot = tier === 'senior_lead'
                            ? 'bg-amber-500'
                            : tier === 'float_specialist'
                              ? 'bg-sky-500'
                              : tier === 'junior_trainee'
                                ? 'bg-purple-500'
                                : 'bg-emerald-500';
                          const isCalc = m.performance_metrics?.status === 'calculated';
                          const effNum = Number(m.efficiency_rating) || 0;
                          const assignedLow = String(m.assigned_station || '').toLowerCase();

                          const renderSkillCell = (rawVal, stationLabel) => {
                            const v = Math.min(5, Math.max(1, Number(rawVal) || 3));
                            const isHome = assignedLow.includes(stationLabel.toLowerCase());
                            const cls = v === 5
                              ? 'bg-emerald-600 text-white font-bold'
                              : v === 4
                                ? 'bg-emerald-100/90 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 font-semibold'
                                : v === 3
                                  ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 font-semibold'
                                  : v === 2
                                    ? 'bg-amber-100/80 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 font-semibold'
                                    : 'bg-rose-100/80 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 font-semibold';
                            return (
                              <span
                                title={`${stationLabel}: ${v}/5${isHome ? ' (Primary Home Station)' : ''}`}
                                className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-[11px] font-mono tabular-nums transition-transform ${cls} ${
                                  isHome ? 'ring-2 ring-slate-900/75 dark:ring-white/80 ring-offset-1 dark:ring-offset-slate-900' : ''
                                }`}
                              >
                                {v}
                              </span>
                            );
                          };

                          return (
                            <tr key={m.id || m.emp_id} className="group hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors">
                              {/* 1. Staff Member */}
                              <td className="py-2.5 pl-5 pr-3 align-middle">
                                <div className="flex items-center gap-2.5">
                                  <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center text-[10.5px] font-bold text-slate-700 dark:text-slate-200 shrink-0">
                                    {initials}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${tierDot}`} />
                                      <span className="text-[12.5px] font-semibold text-slate-900 dark:text-white truncate">{cleanName}</span>
                                    </div>
                                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                                      <span className="font-mono text-[10px] text-slate-400">{m.emp_id || m.id}</span>
                                      <span className="text-slate-300 dark:text-slate-700">&middot;</span>
                                      <span className="truncate">{roleShort}</span>
                                    </div>
                                  </div>
                                </div>
                              </td>

                              {/* 2. Station & Shift */}
                              <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                                <div className="text-[12px] font-semibold text-slate-800 dark:text-slate-200">
                                  {m.assigned_station}
                                </div>
                                <div className="text-[10.5px] text-slate-400 dark:text-slate-500">
                                  {m.shift || '07:00 AM - 04:00 PM'}
                                </div>
                              </td>

                              {/* 3. Efficiency */}
                              <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                                {isCalc ? (
                                  <div className="space-y-1">
                                    <div className="flex items-baseline gap-1.5">
                                      <span className={`text-[12px] font-bold font-mono tabular-nums ${
                                        effNum >= 80
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : effNum >= 65
                                            ? 'text-amber-600 dark:text-amber-400'
                                            : 'text-rose-600 dark:text-rose-400'
                                      }`}>
                                        {effNum}%
                                      </span>
                                      <span className="text-[10px] text-slate-400">
                                        {m.performance_metrics?.source === 'hybrid'
                                          ? 'Live+Hist'
                                          : m.performance_metrics?.source === 'historical'
                                            ? '30d'
                                            : m.performance_metrics?.source === 'simulated'
                                              ? 'Sim'
                                              : 'Live'}
                                      </span>
                                    </div>
                                    <div className="w-16 h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                      <div
                                        className={`h-full rounded-full ${effNum >= 80 ? 'bg-emerald-500' : effNum >= 65 ? 'bg-amber-500' : 'bg-rose-500'}`}
                                        style={{ width: `${Math.min(100, Math.max(0, effNum))}%` }}
                                      />
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-[11px] font-medium text-slate-400">
                                    Collecting ({m.performance_metrics?.live_sample_size ?? m.performance_metrics?.sample_size ?? 0}/5)
                                  </span>
                                )}
                              </td>

                              {/* 4-8. 5-Station Skill Heatmap Cells */}
                              <td className="py-2.5 px-2 text-center align-middle">{renderSkillCell(m.hot_kitchen, 'Seafood')}</td>
                              <td className="py-2.5 px-2 text-center align-middle">{renderSkillCell(m.grill_station, 'Dessert')}</td>
                              <td className="py-2.5 px-2 text-center align-middle">{renderSkillCell(m.cold_salad, 'Cold Salad')}</td>
                              <td className="py-2.5 px-2 text-center align-middle">{renderSkillCell(m.pizza_station, 'Pizza')}</td>
                              <td className="py-2.5 px-2 text-center align-middle">{renderSkillCell(m.fryer_station, 'Beverages')}</td>

                              {/* 9. Actions */}
                              <td className="py-2.5 pl-3 pr-5 align-middle text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1 opacity-75 group-hover:opacity-100 transition-opacity">
                                  <button
                                    type="button"
                                    disabled={issuingLoginEmpId === String(m.emp_id || m.id || '').toUpperCase()}
                                    onClick={() => handleAdminIssueLogin(m)}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer disabled:opacity-40"
                                    title={`Issue / Reset Login for ${cleanName}`}
                                  >
                                    <Key className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditStaff(m)}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                    title={`Edit ${cleanName}`}
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeletingStaff(m)}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                                    title={`Remove ${cleanName}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
                );
              })()}

              {/* VIEW 2: ADD NEW STAFF MEMBER (ADMIN ONBOARDING VIEW) */}
              {adminStaffView === 'onboard' && (
                /* Form & Live Preview Grid */
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">

                  {/* LEFT: Onboarding Form (7 Columns) */}
                  <form onSubmit={handleRegisterStaff} className="xl:col-span-7 space-y-6">

                    {/* Card 1: Staff Identification & Role */}
                    <div className="glass-panel p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 shadow-xs space-y-4">
                      <div className="flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-3">
                        <ChefHat className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
                          1. Staff Identification & Culinary Role
                        </h4>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Full Name */}
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Chef / Staff Full Name <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={newStaffForm.name}
                            onChange={(e) => setNewStaffForm(prev => ({ ...prev, name: e.target.value }))}
                            placeholder="e.g. Chef Nuwan Bandara"
                            className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                          />
                        </div>

                        {/* Employee ID */}
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                              Employee ID
                            </label>
                            <span className="text-[10px] text-slate-400">Auto-assigned</span>
                          </div>
                          <input
                            type="text"
                            value={newStaffForm.emp_id}
                            onChange={(e) => setNewStaffForm(prev => ({ ...prev, emp_id: e.target.value }))}
                            placeholder={`EMP${(data?.staff?.length || 30) + 1}`}
                            className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-mono font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                          />
                        </div>

                        {/* Role / Designation */}
                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Kitchen Role / Designation
                          </label>
                          <select
                            value={newStaffForm.role}
                            onChange={(e) => {
                              const newRole = e.target.value;
                              setNewStaffForm(prev => ({
                                ...prev,
                                role: newRole,
                                ...getSmartStarPreset(newRole, prev.base_station)
                              }));
                            }}
                            className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-hidden cursor-pointer"
                          >
                            <option value="Executive Chef (Level 5)">Executive Chef (Level 5)</option>
                            <option value="Executive Sous Chef (Level 4)">Executive Sous Chef (Level 4)</option>
                            <option value="Station Lead (Level 4)">Station Lead (Level 4)</option>
                            <option value="Float Specialist (Level 3)">Float Specialist (Multi-Station Surge)</option>
                            <option value="Chef de Partie (Level 3)">Chef de Partie - CDP (Level 3)</option>
                            <option value="Demi Chef de Partie (Level 3)">Demi Chef de Partie (Level 3)</option>
                            <option value="Commis I (Level 2)">Commis I (Level 2)</option>
                            <option value="Commis II (Level 2)">Commis II (Level 2)</option>
                            <option value="Kitchen Trainee (Level 1)">Kitchen Trainee / Apprentice (Level 1)</option>
                          </select>
                        </div>

                        {/* Phone Contact */}
                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Contact / Mobile Number
                          </label>
                          <input
                            type="text"
                            value={newStaffForm.contact_phone}
                            onChange={(e) => setNewStaffForm(prev => ({ ...prev, contact_phone: e.target.value }))}
                            placeholder="+94 77 123 4567"
                            className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                          />
                        </div>

                        {/* Joining Date */}
                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Joining / Effective Date
                          </label>
                          <input
                            type="date"
                            value={newStaffForm.join_date}
                            onChange={(e) => setNewStaffForm(prev => ({ ...prev, join_date: e.target.value }))}
                            className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Card 2: Primary Station & Shift Assignment */}
                    <div className="glass-panel p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 shadow-xs space-y-4">
                      <div className="flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-3">
                        <Flame className="h-4 w-4 text-orange-600 dark:text-orange-400" />
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
                          2. Station Assignment & Shift Schedule
                        </h4>
                      </div>

                      {/* Primary Station Tiles */}
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                          Primary Base Station
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                          {[
                            { key: 'Seafood', label: 'Seafood', sub: 'Searing & Wok', icon: Flame, color: 'text-sky-500' },
                            { key: 'Dessert', label: 'Dessert', sub: 'Pastry & Waffles', icon: Sparkles, color: 'text-pink-500' },
                            { key: 'Cold Salad', label: 'Cold Salad', sub: 'Pantry & Prep', icon: Utensils, color: 'text-emerald-500' },
                            { key: 'Pizza', label: 'Pizza', sub: 'Deck Oven', icon: Pizza, color: 'text-orange-500' },
                            { key: 'Beverages', label: 'Beverages', sub: 'Bar & Drinks', icon: Coffee, color: 'text-violet-500' }
                          ].map((st) => {
                            const isSelected = newStaffForm.base_station.toLowerCase().includes(st.key.toLowerCase());
                            const StIcon = st.icon;
                            return (
                              <button
                                key={st.key}
                                type="button"
                                onClick={() => setNewStaffForm(prev => ({
                                  ...prev,
                                  base_station: st.key,
                                  ...getSmartStarPreset(prev.role, st.key)
                                }))}
                                className={`p-3 rounded-2xl border text-center transition-all flex flex-col items-center gap-1.5 cursor-pointer ${isSelected
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 dark:border-emerald-500 shadow-xs ring-2 ring-emerald-500/20'
                                  : 'bg-slate-50/60 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                                  }`}
                              >
                                <StIcon className={`h-4 w-4 ${isSelected ? 'text-emerald-600 dark:text-emerald-400' : st.color}`} />
                                <div className="text-[11px] font-bold text-slate-900 dark:text-white leading-tight">
                                  {st.label}
                                </div>
                                <span className="text-[9px] text-slate-400">{st.sub}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Shift Hours */}
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                          Work Shift Schedule
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {[
                            { shift: "07:00 AM - 04:00 PM", title: "Morning Shift", sub: "07:00 – 16:00 · Breakfast & Prep", Icon: Sunrise },
                            { shift: "11:00 AM - 08:00 PM", title: "Afternoon Shift", sub: "11:00 – 20:00 · Lunch & Peak", Icon: Sun },
                            { shift: "03:00 PM - 11:00 PM", title: "Night Shift", sub: "15:00 – 23:00 · Dinner & Closing", Icon: Moon }
                          ].map((s) => {
                            const ShiftIcon = s.Icon;
                            const isSelected = newStaffForm.shift === s.shift;
                            return (
                              <button
                                key={s.shift}
                                type="button"
                                onClick={() => setNewStaffForm(prev => ({ ...prev, shift: s.shift }))}
                                className={`p-3 rounded-xl text-left transition-all border cursor-pointer flex flex-col gap-1 ${isSelected
                                  ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900 shadow-xs'
                                  : 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
                                  }`}
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="text-xs font-bold flex items-center gap-1.5">
                                    <ShiftIcon className={`h-3.5 w-3.5 ${isSelected ? 'text-emerald-400 dark:text-emerald-600' : 'text-slate-400'}`} />
                                    <span>{s.title}</span>
                                  </span>
                                  {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400 dark:text-emerald-600" />}
                                </div>
                                <span className={`text-[10px] ${isSelected ? 'text-slate-300 dark:text-slate-500' : 'text-slate-500 dark:text-slate-400'}`}>
                                  {s.sub}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Card 3: Station Competency Star Ratings (1-5★) */}
                    <div className="glass-panel p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 shadow-xs space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                        <div className="flex items-center gap-2.5">
                          <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                          <div>
                            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
                              3. Station Competency Star Ratings (1 – 5 Stars ★)
                            </h4>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Click stars to evaluate chef's skill proficiency across all 5 kitchen stations
                            </p>
                          </div>
                        </div>
                        <span className="text-[10px] text-slate-400 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-full font-bold">
                          1=Novice • 3=Competent • 5=Master
                        </span>
                      </div>

                      <div className="space-y-3.5">
                        {[
                          { key: 'hot_kitchen', label: 'Seafood', icon: Flame, color: 'text-sky-500', desc: 'Seafood grading, high-heat searing and wok pacing' },
                          { key: 'grill_station', label: 'Dessert', icon: Sparkles, color: 'text-pink-500', desc: 'Artisan pastry, waffles, plating and bake timing' },
                          { key: 'cold_salad', label: 'Cold Salad', icon: Utensils, color: 'text-emerald-500', desc: 'Salad prep, fresh bowls and dressing emulsions' },
                          { key: 'pizza_station', label: 'Pizza', icon: Pizza, color: 'text-orange-500', desc: 'Deck oven proofing, dough stretching and woodfire bake' },
                          { key: 'fryer_station', label: 'Beverages', icon: Coffee, color: 'text-violet-500', desc: 'Barista craft, fresh juices, smoothies and bar pacing' }
                        ].map((station) => {
                          const score = Number(newStaffForm[station.key]) || 3;
                          const ratingLabels = ["", "1★ Novice", "2★ Developing", "3★ Competent", "4★ Advanced Lead", "5★ Master Specialist"];
                          const badgeColors = [
                            "",
                            "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
                            "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
                            "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
                            "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300",
                            "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          ];

                          return (
                            <div
                              key={station.key}
                              className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200/80 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <station.icon className={`h-4 w-4 ${station.color}`} />
                                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                                    {station.label}
                                  </span>
                                  <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md ${badgeColors[score]}`}>
                                    {ratingLabels[score]}
                                  </span>
                                </div>
                                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                  {station.desc}
                                </p>
                              </div>

                              {/* Clickable 5 Stars */}
                              <div className="flex items-center gap-1.5 shrink-0 bg-white dark:bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800">
                                {[1, 2, 3, 4, 5].map((starNum) => (
                                  <button
                                    key={starNum}
                                    type="button"
                                    onClick={() => handleStaffRatingChange(station.key, starNum)}
                                    className="p-1 hover:scale-125 transition-transform cursor-pointer"
                                    title={`Rate ${starNum} Stars for ${station.label}`}
                                  >
                                    <Star
                                      className={`h-4 w-4 transition-colors ${starNum <= score
                                        ? 'text-amber-400 fill-amber-400 drop-shadow-xs'
                                        : 'text-slate-200 dark:text-slate-700 hover:text-amber-200'
                                        }`}
                                    />
                                  </button>
                                ))}
                                <span className="text-xs font-black text-slate-700 dark:text-slate-300 ml-1">
                                  {score} / 5
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Submit Actions Bar (Card 4 auto-calculated via Live T-Shaped Preview on the right) */}
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
                      <button
                        type="button"
                        onClick={handleResetStaffForm}
                        className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition-all flex items-center gap-1.5 cursor-pointer w-full sm:w-auto justify-center"
                      >
                        <RefreshCw className="h-4 w-4" />
                        <span>Reset Form</span>
                      </button>

                      <button
                        type="submit"
                        disabled={isSubmittingStaff}
                        className="px-6 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold text-xs shadow-lg shadow-emerald-700/25 transition-all flex items-center gap-2 cursor-pointer w-full sm:w-auto justify-center"
                      >
                        {isSubmittingStaff ? (
                          <>
                            <RefreshCw className="h-4 w-4 animate-spin" />
                            <span>Registering Staff Member...</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-4 w-4" />
                            <span>Register & Onboard Staff Member</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>

                  {/* RIGHT: Live Profile Preview (5 Columns) */}
                  <div className="xl:col-span-5 space-y-4">
                    <div className="sticky top-20 space-y-4">

                      {/* Preview Card Header */}
                      <div className="glass-panel p-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 shadow-xs space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                          <div className="flex items-center gap-2">
                            <BadgeCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                            <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                              Real-Time Profile Preview
                            </h4>
                          </div>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping"></span> Live Card
                          </span>
                        </div>

                        {/* Enterprise Live Profile Preview (Auto-Classified via T-Shaped Model) */}
                        <div className="p-5 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                          {/* Top: Initials, Name & ID */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="h-10 w-10 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center font-bold text-sm shrink-0 tracking-tight">
                                {(newStaffForm.name || "Chef").replace(/^(Chef|Trainee)\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join("") || "CF"}
                              </div>
                              <div className="min-w-0">
                                <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">
                                  {newStaffForm.name || "Chef Full Name"}
                                </h4>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                  <span className="font-medium text-slate-700 dark:text-slate-300">{newStaffForm.role}</span>
                                  <span>&middot;</span>
                                  <span>{newStaffForm.base_station}</span>
                                </div>
                              </div>
                            </div>

                            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shrink-0">
                              {newStaffForm.emp_id || `EMP${(data?.staff?.length || 30) + 1}`}
                            </span>
                          </div>

                          {/* Live T-Shaped Tier & Surge Eligibility Strip */}
                          <div className="grid grid-cols-2 gap-2.5">
                            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                              <span className="text-[10px] font-semibold text-slate-400 block">Workforce Tier</span>
                              <div className="mt-1 flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                                <span className={`w-2 h-2 rounded-full ${liveNewStaffTShaped.tierDot}`} />
                                <span className="truncate">{liveNewStaffTShaped.tierLabel}</span>
                              </div>
                            </div>
                            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                              <span className="text-[10px] font-semibold text-slate-400 block">Surge Reallocation</span>
                              <div className="mt-1 text-xs font-bold text-slate-900 dark:text-white truncate">
                                {liveNewStaffTShaped.surgeRule}
                              </div>
                            </div>
                          </div>

                          {/* Primary Station, Shift, Mentor & Backup Station */}
                          <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-1.5 text-[11px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500 dark:text-slate-400">Primary Station</span>
                              <span className="font-bold text-slate-900 dark:text-white">{newStaffForm.base_station}</span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500 dark:text-slate-400">Assigned Shift</span>
                              <span className="font-semibold text-slate-800 dark:text-slate-200">{newStaffForm.shift}</span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500 dark:text-slate-400">Assigned Mentor</span>
                              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">{liveNewStaffTShaped.mentor}</span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500 dark:text-slate-400">Secondary Backup (Surge)</span>
                              <span className="font-semibold text-slate-800 dark:text-slate-200">{liveNewStaffTShaped.backupStation}</span>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/60 dark:border-slate-800">
                              <span className="text-slate-500 dark:text-slate-400">Efficiency (Cold-Start)</span>
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">Collecting (0/5 KDS tickets)</span>
                            </div>
                          </div>

                          {/* 5-Station Segmented Competency Bars */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                              <span className="uppercase tracking-wider">Station Competencies</span>
                              <span className="font-mono text-slate-700 dark:text-slate-300">Speed {liveNewStaffTShaped.speedScore} / 5.0</span>
                            </div>
                            <div className="space-y-1.5">
                              {[
                                { label: 'Seafood', val: Number(newStaffForm.hot_kitchen || 3) },
                                { label: 'Dessert', val: Number(newStaffForm.grill_station || 3) },
                                { label: 'Cold Salad', val: Number(newStaffForm.cold_salad || 3) },
                                { label: 'Pizza', val: Number(newStaffForm.pizza_station || 3) },
                                { label: 'Beverages', val: Number(newStaffForm.fryer_station || 3) }
                              ].map(s => (
                                <div key={s.label} className="flex items-center justify-between text-[11px]">
                                  <span className={`font-medium ${s.label === newStaffForm.base_station ? 'text-slate-900 dark:text-white font-bold' : 'text-slate-500 dark:text-slate-400'}`}>
                                    {s.label}{s.label === newStaffForm.base_station ? ' (Home)' : ''}
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <div className="flex items-center gap-0.5">
                                      {[1, 2, 3, 4, 5].map(seg => (
                                        <span
                                          key={seg}
                                          className={`h-1.5 w-3.5 rounded-xs ${
                                            seg <= s.val
                                              ? (s.label === newStaffForm.base_station ? 'bg-slate-900 dark:bg-white' : 'bg-emerald-500')
                                              : 'bg-slate-200 dark:bg-slate-800'
                                          }`}
                                        />
                                      ))}
                                    </div>
                                    <span className="w-6 text-right font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                                      {s.val}/5
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Auto-Derived Focus & Training Pathway */}
                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
                            <div>
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                {liveNewStaffTShaped.focusLabel}
                              </span>
                              <p className="text-xs font-semibold text-slate-900 dark:text-white leading-snug mt-0.5">
                                {liveNewStaffTShaped.focusText}
                              </p>
                            </div>
                            <div className="pt-1.5 border-t border-slate-200/70 dark:border-slate-800">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                {liveNewStaffTShaped.trainingLabel}
                              </span>
                              <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300 leading-snug mt-0.5">
                                {liveNewStaffTShaped.trainingText}
                              </p>
                            </div>
                          </div>

                          {/* Auto Career Progression */}
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{liveNewStaffTShaped.careerText}</span>
                          </div>
                        </div>
                      </div>

                  </div>
                </div>

              </div>
              )}
            </div>
          )}
            </>
          )}

        </div>
      )}

      {/* Admin One-Time Issued Staff Login Credentials Modal */}
      {isAdmin && newlyProvisionedCreds && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center shrink-0">
                  <Key className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {newlyProvisionedCreds.mode === 'onboarded' ? 'New Staff Login Provisioned' : 'One-Time Login Credentials Issued'}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {newlyProvisionedCreds.name} &middot; <span className="font-mono">{newlyProvisionedCreds.emp_id}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNewlyProvisionedCreds(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Work Email</span>
                  <span className="block text-xs font-mono font-bold text-slate-900 dark:text-white truncate mt-0.5">
                    {newlyProvisionedCreds.email}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyCredential('email', newlyProvisionedCreds.email)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  {copiedCredField === 'email' ? 'Copied' : 'Copy'}
                </button>
              </div>

              <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">One-Time Temporary Password</span>
                  <span className="block text-sm font-mono font-bold text-slate-900 dark:text-white tracking-wide mt-0.5">
                    {newlyProvisionedCreds.temp_password}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyCredential('password', newlyProvisionedCreds.temp_password)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  {copiedCredField === 'password' ? 'Copied' : 'Copy'}
                </button>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                This temporary password is shown <strong className="text-slate-700 dark:text-slate-200">once only</strong> and stored as a salted PBKDF2-SHA256 hash. Hand it securely to the employee — they will be prompted to set their own private password after sign-in.
              </p>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setNewlyProvisionedCreds(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Waiter Mobile Order Entry Modal */}
      {showOrderSimulatorModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-2xl w-full p-6 space-y-5 overflow-y-auto max-h-[90vh]">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-orange-600 text-white shadow-md shadow-orange-600/20">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Waiter Mobile App Order Entry</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Select Sri Lankan dishes & Pizza items with sizes, quantities & table assignment</p>
                </div>
              </div>
              <button
                onClick={() => setShowOrderSimulatorModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateMobileOrder} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                    <Hash className="h-3.5 w-3.5 text-orange-600" />
                    Order Number (Auto)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={`#${nextOrderNumCounter}`}
                    className="w-full px-3.5 py-2 rounded-xl border border-orange-200 dark:border-orange-900/60 bg-orange-50/50 dark:bg-orange-950/30 text-orange-900 dark:text-orange-200 font-black"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Table Number
                  </label>
                  <select
                    value={selectedTableNo}
                    onChange={(e) => setSelectedTableNo(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                  >
                    <option value="Table 01">Table 01</option>
                    <option value="Table 02">Table 02</option>
                    <option value="Table 03">Table 03</option>
                    <option value="Table 04">Table 04</option>
                    <option value="Table 05">Table 05</option>
                    <option value="Table 06">Table 06</option>
                    <option value="Table 08">Table 08</option>
                    <option value="Table 12">Table 12</option>
                    <option value="VIP Suite 1">VIP Suite 1</option>
                    <option value="Outdoor Terrace 3">Outdoor Terrace 3</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Order Priority
                  </label>
                  <select
                    value={selectedPriority}
                    onChange={(e) => setSelectedPriority(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                  >
                    <option value="Normal">Normal Priority</option>
                    <option value="Rush / High">🔥 Rush / High Priority</option>
                    <option value="VIP Urgent">👑 VIP Urgent</option>
                  </select>
                </div>
              </div>

              {/* Menu Search Bar */}
              <div className="relative pt-1">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Search Menu Items
                </label>
                <div className="relative">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={menuSearchQuery}
                    onChange={(e) => setMenuSearchQuery(e.target.value)}
                    placeholder="🔍 Search Sri Lankan dishes, pizzas, drinks..."
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-orange-500 focus:outline-hidden text-xs"
                  />
                  {menuSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setMenuSearchQuery("")}
                      className="absolute right-3 top-2.5 p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Render Menu Items by Production Station */}
              {[
                { cat: "Hot Kitchen", label: "🍳 Hot Kitchen Specialties", icon: "🍳" },
                { cat: "Grill", label: "🥩 Grill & Charbroil Station", icon: "🥩" },
                { cat: "Cold Salad", label: "🥗 Cold Salad & Fresh Prep", icon: "🥗" },
                { cat: "Pizza", label: "🍕 Artisan Pizza Variety", icon: "🍕" },
                { cat: "Fryer", label: "🍤 Fryer & Crispy Appetizers", icon: "🍤" },
                { cat: "Beverages", label: "🥤 Beverages & Refreshers", icon: "🥤" }
              ].map(({ cat, label }) => {
                const filtered = menuItems.filter(i => (i.category === cat || i.station === cat) && (
                  !menuSearchQuery.trim() ||
                  i.name.toLowerCase().includes(menuSearchQuery.toLowerCase()) ||
                  i.category.toLowerCase().includes(menuSearchQuery.toLowerCase())
                ));

                if (filtered.length === 0) return null;

                return (
                  <div key={cat} className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                        {label}
                      </h4>
                    </div>

                    <div className="space-y-2">
                      {filtered.map((item) => (
                        <div
                          key={item.id}
                          className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-3 ${item.checked
                            ? (cat === 'Hot Kitchen' ? 'bg-orange-50/70 border-orange-300 dark:bg-orange-950/40 dark:border-orange-800'
                              : cat === 'Grill' ? 'bg-amber-50/70 border-amber-300 dark:bg-amber-950/40 dark:border-amber-800'
                                : cat === 'Pizza' ? 'bg-rose-50/70 border-rose-300 dark:bg-rose-950/40 dark:border-rose-800'
                                  : cat === 'Fryer' ? 'bg-purple-50/70 border-purple-300 dark:bg-purple-950/40 dark:border-purple-800'
                                    : cat === 'Cold Salad' ? 'bg-emerald-50/70 border-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-800'
                                      : 'bg-sky-50/70 border-sky-300 dark:bg-sky-950/40 dark:border-sky-800')
                            : "bg-slate-50 dark:bg-slate-950/50 border-slate-200 dark:border-slate-800"
                            }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={item.checked}
                              onChange={() => toggleMenuItem(item.id)}
                              className="h-4 w-4 rounded accent-orange-600 cursor-pointer"
                            />
                            <div>
                              <span className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1">
                                <span>{item.icon}</span> {item.name}
                              </span>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-medium">
                                Target Station: <span className="font-bold text-slate-700 dark:text-slate-300">{item.station}</span>
                              </span>
                            </div>
                          </div>

                          {item.checked && (
                            <div className="flex items-center gap-3">
                              <select
                                value={item.size}
                                onChange={(e) => updateItemSize(item.id, e.target.value)}
                                className="px-2.5 py-1 text-[11px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                              >
                                {cat === 'Pizza' ? (
                                  <>
                                    <option value="Small (9&quot;)">Small (9")</option>
                                    <option value="Medium (12&quot;)">Medium (12")</option>
                                    <option value="Large (15&quot;)">Large (15")</option>
                                  </>
                                ) : cat === 'Beverages' ? (
                                  <>
                                    <option value="500ml">500ml</option>
                                    <option value="1.5L">1.5L Bottle</option>
                                    <option value="Regular Glass">Regular Glass</option>
                                  </>
                                ) : (
                                  <>
                                    <option value="Small">Small Portion</option>
                                    <option value="Medium">Medium</option>
                                    <option value="Large">Large</option>
                                    <option value="Regular">Regular</option>
                                  </>
                                )}
                              </select>

                              <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg p-0.5">
                                <button
                                  type="button"
                                  onClick={() => updateItemQty(item.id, -1)}
                                  className="p-1 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="font-black text-xs px-1.5">{item.qty}</span>
                                <button
                                  type="button"
                                  onClick={() => updateItemQty(item.id, 1)}
                                  className="p-1 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowOrderSimulatorModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-400 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold shadow-md shadow-orange-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="h-4 w-4" /> Place Order #{nextOrderNumCounter} via Mobile App
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Staff Self-Assessment Portal Login Modal */}
      {showStaffLoginModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-md w-full p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-orange-600 text-white shadow-md shadow-orange-600/20">
                  <Lock className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Staff Self-Assessment Portal</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Authentication required to fill skill profile</p>
                </div>
              </div>
              <button
                onClick={() => setShowStaffLoginModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleStaffLogin} className="space-y-4 text-xs">
              {loginErrorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 text-xs font-bold">
                  {loginErrorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Select Staff Member ID / Name
                </label>
                <input
                  type="text"
                  list="staff-members-datalist"
                  value={loginStaffInput}
                  onChange={(e) => setLoginStaffInput(e.target.value)}
                  placeholder="Type staff member name or ID..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-orange-500 focus:outline-hidden text-xs"
                />
                <datalist id="staff-members-datalist">
                  {data.staff.map((s) => (
                    <option key={s.id} value={`${s.name} — (${s.assigned_station})`} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Staff Passcode / Security PIN
                </label>
                <div className="relative">
                  <input
                    type="password"
                    value={loginPasscode}
                    onChange={(e) => setLoginPasscode(e.target.value)}
                    placeholder="Enter 4-digit passcode (e.g. 1234)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-orange-500 focus:outline-hidden pr-10"
                  />
                  <Key className="h-4 w-4 text-slate-400 absolute right-3 top-3" />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowStaffLoginModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-400 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold shadow-md shadow-orange-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <LogIn className="h-4 w-4" /> Authenticate & Open Assessment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Staff Skill Self-Assessment Modal */}
      {showSelfAssessmentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-xl w-full p-6 space-y-5 overflow-y-auto max-h-[90vh]">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400 border border-orange-200 dark:border-orange-500/20">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Kitchen Staff Skill Self-Assessment</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Assess your cooking proficiencies, station preferences & skill gap requests</p>
                </div>
              </div>
              <button
                onClick={() => setShowSelfAssessmentModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {assessmentSuccessMsg ? (
              <div className="p-4 rounded-2xl bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20 text-xs font-bold text-center flex items-center justify-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <span>{assessmentSuccessMsg}</span>
              </div>
            ) : (
              <form onSubmit={handleAssessmentSubmit} className="space-y-4 text-xs">

                {/* Staff Member Active Surge Reallocation Directive Banner */}
                {(() => {
                  const staffDir = stationDishAnalysis?.staffDirectivesMap?.get(formData.staffId) ||
                                   stationDishAnalysis?.staffDirectivesMap?.get(formData.name) ||
                                   stationDishAnalysis?.staffDirectivesMap?.get(formData.name?.split('(')[0]?.trim());
                  if (!staffDir) return null;
                  const targetSt = staffDir.station || staffDir.targetStation || "Pizza";
                  const fromSt = staffDir.currentStation || staffDir.fromStation || formData.assigned_station || "Prep Station";
                  const score = staffDir.stationSkillScore || staffDir.skillRating || 4;

                  return (
                    <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/70 border-2 border-amber-500 text-amber-950 dark:text-amber-100 space-y-2.5 animate-pulse shadow-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                          ACTIVE STATION SURGE DIRECTIVE
                        </span>
                        <span className="text-[10px] font-black px-2 py-0.5 rounded bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-100">
                          Target: {targetSt} Station
                        </span>
                      </div>
                      <p className="text-xs font-semibold leading-relaxed">
                        {staffDir.message || `Surge of ${staffDir.pendingDishes || 10} orders detected at ${targetSt}. Move from ${fromSt} to ${targetSt}. Qualified skill: ${score}★.`}
                      </p>
                      <div className="pt-1 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                          Assigned: {fromSt} → {targetSt}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            handleExecuteStaffReallocation(formData.name, formData.assigned_station, targetSt, `Direct profile transfer to ${targetSt}`);
                            setShowSelfAssessmentModal(false);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs cursor-pointer flex items-center gap-1.5 transition-transform active:scale-95"
                        >
                          <Zap className="h-3.5 w-3.5" />
                          <span>Acknowledge & Transfer to {targetSt}</span>
                        </button>
                      </div>
                    </div>
                  );
                })()}

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Select Staff Member
                  </label>
                  <input
                    type="text"
                    list="staff-form-datalist"
                    value={formData.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      const selected = data.staff.find(s =>
                        s.name.toLowerCase() === val.toLowerCase() ||
                        val.toLowerCase().includes(s.name.toLowerCase())
                      );
                      if (selected) {
                        setFormData({
                          ...formData,
                          staffId: selected.id,
                          name: selected.name,
                          assigned_station: selected.assigned_station,
                          skill_level: selected.skill_level,
                          efficiency_rating: selected.efficiency_rating,
                          skill_gap: selected.skill_gap,
                          training_request: selected.training_recommendation
                        });
                      } else {
                        setFormData({
                          ...formData,
                          name: val
                        });
                      }
                    }}
                    placeholder="Type staff member name or select from list..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-orange-500 focus:outline-hidden text-xs"
                  />
                  <datalist id="staff-form-datalist">
                    {data.staff.map((s) => (
                      <option key={s.id} value={`${s.name} — ${s.assigned_station}`} />
                    ))}
                  </datalist>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Assigned Station / Primary Bay
                    </label>
                    <select
                      value={formData.assigned_station}
                      onChange={(e) => setFormData({ ...formData, assigned_station: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                    >
                      <option value="Hot Kitchen">Hot Kitchen</option>
                      <option value="Grill">Grill</option>
                      <option value="Cold Salad">Cold Salad</option>
                      <option value="Pizza">Pizza</option>
                      <option value="Fryer">Fryer</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Self-Assessed Skill Level
                    </label>
                    <select
                      value={formData.skill_level}
                      onChange={(e) => setFormData({ ...formData, skill_level: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                    >
                      <option value="Trainee (Level 1)">Trainee (Level 1)</option>
                      <option value="Intermediate (Level 2)">Intermediate (Level 2)</option>
                      <option value="Intermediate (Level 3)">Intermediate (Level 3)</option>
                      <option value="Expert (Level 4)">Expert (Level 4)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Self-Efficiency Rating ({formData.efficiency_rating}%)
                  </label>
                  <input
                    type="range"
                    min="40"
                    max="100"
                    value={formData.efficiency_rating}
                    onChange={(e) => setFormData({ ...formData, efficiency_rating: e.target.value })}
                    className="w-full accent-orange-500 cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Identified Skill Gap
                  </label>
                  <input
                    type="text"
                    value={formData.skill_gap}
                    onChange={(e) => setFormData({ ...formData, skill_gap: e.target.value })}
                    placeholder="e.g. High-Heat Wok Handling & Kottu Speed"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Requested Training Program / Progression Path
                  </label>
                  <textarea
                    rows="2"
                    value={formData.training_request}
                    onChange={(e) => setFormData({ ...formData, training_request: e.target.value })}
                    placeholder="Describe specific modules or mentorship desired..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowSelfAssessmentModal(false)}
                    className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-400 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold shadow-md shadow-orange-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Save Self-Assessment
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 🚨 DYNAMIC POP-UP ALERT MODAL: Triggers automatically for ANY station experiencing a high volume of orders */}
      {showSurgeModal && stationDishAnalysis?.surgeAlerts?.length > 0 && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border-2 border-rose-500 rounded-2xl shadow-2xl max-w-2xl w-full p-6 space-y-5 animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-rose-100 dark:border-rose-950 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-rose-600 text-white shadow-lg shadow-rose-600/30 animate-bounce">
                  <Flame className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                      🚨 Real-Time High Volume Alert
                    </span>
                    <span className="text-xs text-slate-400">• Dynamic Station Monitoring</span>
                  </div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white mt-1">
                    Station Overload Surge Detected
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    A large volume of orders has arrived. Skilled staff members from less busy stations are recommended below for immediate reallocation.
                  </p>
                </div>
              </div>

              <button
                onClick={handleDismissSurgeModal}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                title="Acknowledge and close alert pop-up"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Overloaded Stations & Staff Recommendations List */}
            <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
              {stationDishAnalysis.surgeAlerts
                .filter(alert => {
                  const targetStation = alert.station || alert.stationName || "Pizza";
                  return !stabilizedStations.has(targetStation) && !dismissedSurgeStations.has(targetStation);
                })
                .map((alert, alertIdx) => {
                const targetStation = alert.station || alert.stationName || "Pizza";
                const stationIcon = targetStation === "Pizza" ? "🍕"
                  : targetStation === "Hot Kitchen" ? "🍳"
                  : targetStation === "Grill" ? "🥩"
                  : targetStation === "Cold Salad" ? "🥗"
                  : "🍤";

                return (
                  <div
                    key={targetStation || alertIdx}
                    className="p-4 rounded-xl bg-gradient-to-r from-rose-50/80 via-amber-50/50 to-rose-50/80 dark:from-rose-950/60 dark:via-amber-950/40 dark:to-rose-950/60 border-2 border-rose-500 shadow-md space-y-3.5"
                  >
                    {/* Station Alert Summary Banner */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-rose-200 dark:border-rose-900/60 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xl">{stationIcon}</span>
                          <h4 className="text-sm font-black text-rose-900 dark:text-rose-100 uppercase tracking-wide">
                            {targetStation} Station Overloaded ({alert.pendingDishes || 0} Incoming Orders)
                          </h4>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-600 text-white shadow-xs">
                            Load Ratio: {alert.ratio} dishes/cook
                          </span>
                        </div>
                        <p className="text-xs text-rose-800 dark:text-rose-300 font-semibold mt-1">
                          Incoming dish queue: <span className="font-extrabold">{alert.dishSummary}</span>
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                          Currently staffed: <span className="font-bold">{alert.currentCooks} cook(s)</span> • Target capacity needed: <span className="font-bold text-rose-700 dark:text-rose-400">+{alert.neededStaffCount || 1} skilled cook(s)</span>
                        </p>
                      </div>

                      {alert.recommendedStaff?.length > 1 && (
                        <button
                          onClick={async () => {
                            for (const cand of alert.recommendedStaff) {
                              await handleExecuteStaffReallocation(
                                cand.staffName,
                                cand.currentStation || cand.fromStation || "Prep Station",
                                targetStation,
                                `Surge emergency multi-reallocation to ${targetStation}`
                              );
                            }
                            setDismissedSurgeStations(prev => new Set([...prev, targetStation]));
                          }}
                          className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs shadow-md cursor-pointer flex items-center gap-1.5 self-start sm:self-auto shrink-0 transition-all hover:scale-105 active:scale-95"
                        >
                          <Zap className="h-4 w-4" />
                          <span>Reassign All ({alert.recommendedStaff.length})</span>
                        </button>
                      )}
                    </div>

                    {/* Skill-Based Candidates */}
                    <div>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
                        <span className="text-[11px] font-black uppercase text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                          Qualified Staff Recommended For Immediate Reassignment ({alert.recommendedStaff?.length || 0} Options):
                        </span>
                        <button
                          onClick={() => handleRotateCandidate(targetStation)}
                          className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[11px] font-extrabold text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-950/40 cursor-pointer flex items-center gap-1.5 shadow-2xs transition-all active:scale-95 self-start sm:self-auto"
                          title="Rotate through other qualified candidates from our real staff dataset"
                        >
                          <RefreshCw className="h-3 w-3 text-purple-600" />
                          <span>Rotate Candidate Pool</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {alert.recommendedStaff?.map((cand, idx) => {
                          const candName = (cand.staffName || "Chef").split('(')[0].trim();
                          const candFrom = cand.currentStation || cand.fromStation || "Prep Station";
                          const candScore = cand.stationSkillScore || cand.skillRating || 4;
                          const isFloat = (cand.staffName || "").toLowerCase().includes("float") || (cand.skillLevel || "").toLowerCase().includes("float");

                          return (
                            <div
                              key={cand.staffId || idx}
                              className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-rose-200 dark:border-rose-900 shadow-xs flex flex-col justify-between gap-2.5 hover:border-purple-300 transition-colors"
                            >
                              <div className="space-y-1">
                                <div className="flex items-center justify-between gap-1">
                                  <div className="flex items-center gap-1.5">
                                    <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-black ${
                                      isFloat ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200' : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                                    }`}>
                                      {isFloat ? 'FL' : 'CH'}
                                    </div>
                                    <span className="text-xs font-black text-slate-900 dark:text-white">
                                      {candName}
                                    </span>
                                  </div>
                                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-700 shrink-0">
                                    {candScore}★ {targetStation} Skill
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                                  Currently at: <span className="font-semibold text-slate-700 dark:text-slate-300">{candFrom}</span> • <span className="text-emerald-700 dark:text-emerald-400 font-bold">{cand.efficiency || 85}% Eff</span>
                                </div>
                                {cand.reason && (
                                  <p className="text-[10px] text-rose-700 dark:text-rose-400 font-semibold line-clamp-2 leading-tight">
                                    {cand.reason}
                                  </p>
                                )}
                              </div>

                              <button
                                onClick={async () => {
                                  await handleExecuteStaffReallocation(
                                    cand.staffName,
                                    candFrom,
                                    targetStation,
                                    `Direct surge reallocation to ${targetStation}`
                                  );
                                  setDismissedSurgeStations(prev => new Set([...prev, targetStation]));
                                }}
                                className="w-full px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-xs cursor-pointer flex items-center justify-center gap-1.5 shrink-0 transition-transform active:scale-95"
                                title={`Reassign ${candName} from ${candFrom} to ${targetStation}`}
                              >
                                <Zap className="h-3.5 w-3.5" />
                                <span>Acknowledge & Transfer to {targetStation}</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                💡 Reassignments also display on staff profiles & station cards in real-time.
              </span>
              <button
                onClick={handleDismissSurgeModal}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs cursor-pointer transition-colors"
              >
                Dismiss Alert Pop-Up
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ADMIN EDIT STAFF PROFILE MODAL                                             */}
      {/* ========================================================================= */}
      {isAdmin && editingStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-fade-in">
          <div className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-7 space-y-5 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300">
                  <Edit3 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Update Staff Profile & Competencies
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
                    Editing profile for <span className="font-bold text-slate-800 dark:text-slate-200">{editingStaff.name}</span> ({editingStaff.emp_id || editingStaff.id})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Edit Form */}
            <form onSubmit={handleSaveEditStaff} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Full Name */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Staff Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editStaffForm.name}
                    onChange={(e) => setEditStaffForm(prev => ({ ...prev, name: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-hidden"
                  />
                </div>

                {/* Role / Skill Level */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Kitchen Role & Level
                  </label>
                  <select
                    value={editStaffForm.role}
                    onChange={(e) => setEditStaffForm(prev => ({ ...prev, role: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-hidden cursor-pointer"
                  >
                    <option value="Executive Chef (Level 5)">Executive Chef (Level 5)</option>
                    <option value="Executive Sous Chef (Level 4)">Executive Sous Chef (Level 4)</option>
                    <option value="Station Specialist (Level 3)">Station Specialist (Level 3)</option>
                    <option value="Chef de Partie (Level 3)">Chef de Partie (Level 3)</option>
                    <option value="Float Specialist">Float Specialist (Cross-Station Lead)</option>
                    <option value="Commis Chef (Level 2)">Commis Chef (Level 2)</option>
                    <option value="Kitchen Trainee (Level 1)">Kitchen Trainee (Level 1)</option>
                  </select>
                </div>

                {/* Primary Station */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Primary Kitchen Station
                  </label>
                  <select
                    value={editStaffForm.base_station}
                    onChange={(e) => setEditStaffForm(prev => ({ ...prev, base_station: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-hidden cursor-pointer"
                  >
                    <option value="Hot Kitchen">Hot Kitchen / Saute</option>
                    <option value="Grill">Grill Station</option>
                    <option value="Cold Salad">Cold Salad & Garde Manger</option>
                    <option value="Pizza">Pizza Station</option>
                    <option value="Fryer">Fryer Station</option>
                  </select>
                </div>

                {/* Shift Hours */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Shift Assignment
                  </label>
                  <select
                    value={editStaffForm.shift}
                    onChange={(e) => setEditStaffForm(prev => ({ ...prev, shift: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-hidden cursor-pointer"
                  >
                    <option value="07:00 AM - 04:00 PM">Morning Shift (07:00 AM - 04:00 PM)</option>
                    <option value="11:00 AM - 08:00 PM">Afternoon Shift (11:00 AM - 08:00 PM)</option>
                    <option value="03:00 PM - 11:00 PM">Night Shift (03:00 PM - 11:00 PM)</option>
                  </select>
                </div>
              </div>

              {/* Efficiency Rating Slider */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                  <span>Efficiency Benchmark Rating:</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-black ${
                    editStaffForm.efficiency_rating >= 80 ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' :
                    editStaffForm.efficiency_rating >= 60 ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' :
                    'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                  }`}>
                    {editStaffForm.efficiency_rating}%
                  </span>
                </div>
                <input
                  type="range"
                  min="20"
                  max="100"
                  step="1"
                  value={editStaffForm.efficiency_rating}
                  onChange={(e) => setEditStaffForm(prev => ({ ...prev, efficiency_rating: Number(e.target.value) }))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
              </div>

              {/* Station Star Ratings */}
              <div className="space-y-2">
                <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Station Skill Competency Ratings (1★ to 5★):
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {[
                    { key: 'hot_kitchen', label: 'Hot Kitchen' },
                    { key: 'grill_station', label: 'Grill' },
                    { key: 'cold_salad', label: 'Cold Salad' },
                    { key: 'pizza_station', label: 'Pizza' },
                    { key: 'fryer_station', label: 'Fryer' }
                  ].map(st => (
                    <div key={st.key} className="bg-slate-50 dark:bg-slate-800/80 p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-center space-y-1">
                      <div className="text-[10px] font-bold text-slate-600 dark:text-slate-400">{st.label}</div>
                      <select
                        value={editStaffForm[st.key]}
                        onChange={(e) => setEditStaffForm(prev => ({ ...prev, [st.key]: Number(e.target.value) }))}
                        className="w-full text-center text-xs font-black py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-amber-600 dark:text-amber-400 cursor-pointer"
                      >
                        <option value="1">1★ Basic</option>
                        <option value="2">2★ Novice</option>
                        <option value="3">3★ Skilled</option>
                        <option value="4">4★ Advanced</option>
                        <option value="5">5★ Master</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Skill Gap & Training */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Identified Skill Gap
                  </label>
                  <input
                    type="text"
                    value={editStaffForm.skill_gap}
                    onChange={(e) => setEditStaffForm(prev => ({ ...prev, skill_gap: e.target.value }))}
                    placeholder="e.g. High-Volume Wood Oven Proofing"
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium text-slate-900 dark:text-white outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    AI Training Recommendation
                  </label>
                  <input
                    type="text"
                    value={editStaffForm.training_recommendation}
                    onChange={(e) => setEditStaffForm(prev => ({ ...prev, training_recommendation: e.target.value }))}
                    placeholder="e.g. Foundation Deep Fryer Safety & Oil Filtration"
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium text-slate-900 dark:text-white outline-hidden"
                  />
                </div>
              </div>

              {/* Career Progression Pathway */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Career Progression Track
                </label>
                <input
                  type="text"
                  value={editStaffForm.career_progression}
                  onChange={(e) => setEditStaffForm(prev => ({ ...prev, career_progression: e.target.value }))}
                  placeholder="e.g. Head of Pizza Track (82% Completed)"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium text-slate-900 dark:text-white outline-hidden"
                />
              </div>

              {/* Modal Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingStaff}
                  className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-extrabold text-xs shadow-md shadow-emerald-700/20 cursor-pointer flex items-center gap-2 transition-all disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  <span>{isUpdatingStaff ? 'Saving Changes...' : 'Save Profile Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ADMIN DELETE STAFF MEMBER CONFIRMATION MODAL                               */}
      {/* ========================================================================= */}
      {isAdmin && deletingStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-fade-in">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl border border-rose-200 dark:border-rose-900/80 shadow-2xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <div className="p-3 rounded-2xl bg-rose-100 dark:bg-rose-950/80">
                <Trash2 className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Remove Staff Member?
                </h3>
                <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  Permanent Kitchen Roster Action
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Are you sure you want to remove <strong className="text-slate-900 dark:text-white">{deletingStaff.name}</strong> ({deletingStaff.emp_id || deletingStaff.id}) from the active kitchen workforce?
            </p>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Primary Bay:</span>
                <span className="font-bold text-slate-900 dark:text-white">{deletingStaff.assigned_station}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Shift Hours:</span>
                <span className="font-bold text-slate-900 dark:text-white">{deletingStaff.shift || 'Standard Shift'}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Efficiency Rating:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">{deletingStaff.efficiency_rating ?? 85}%</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingStaff(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingStaff}
                onClick={handleConfirmDeleteStaff}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-95 text-white font-extrabold text-xs shadow-md shadow-rose-600/20 cursor-pointer flex items-center gap-1.5 transition-all disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" />
                <span>{isDeletingStaff ? 'Removing...' : 'Confirm Remove'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
