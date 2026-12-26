import React, { useEffect, useState, useCallback } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  LayoutDashboard,
  MapPin,
  CalendarClock,
  Users,
  Plus,
  Pencil,
  Trash2,
  Zap,
  IndianRupee,
  ShieldCheck,
  RefreshCw,
  Globe2,
} from 'lucide-react';
import { Layout } from '../components/Layout.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { Modal } from '../components/Modal.jsx';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatINR, formatDate, formatDateTime } from '../lib/format.js';

const EMPTY_STATION = {
  name: '',
  operator: 'VoltSlot Network',
  address: '',
  city: 'Bengaluru',
  area: '',
  pincode: '',
  state: 'Karnataka',
  lat: '12.9716',
  lng: '77.5946',
  operating_hours: '24 Hours',
  price_per_kwh: '16.5',
  amenity_tags: 'Café, Restroom, Covered Parking',
  is_active: true,
};

export function AdminDashboardPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [stations, setStations] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [users, setUsers] = useState([]);
  const [syncLogs, setSyncLogs] = useState([]);
  const [syncCities, setSyncCities] = useState([]);
  const [ocmConfigured, setOcmConfigured] = useState(false);
  const [selectedSyncCity, setSelectedSyncCity] = useState('bengaluru');
  const [syncing, setSyncing] = useState(false);
  const [loading, setLoading] = useState(true);

  const [stationModalOpen, setStationModalOpen] = useState(false);
  const [editingStation, setEditingStation] = useState(null);
  const [stationForm, setStationForm] = useState(EMPTY_STATION);

  const [slotModalStation, setSlotModalStation] = useState(null);
  const [slotForm, setSlotForm] = useState({
    label: '',
    connector_type: 'CCS2',
    power_kw: '60',
    vehicle_category: 'car',
    status: 'available',
    price_per_kwh: '',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, st, bk, us, sl] = await Promise.all([
        api('/admin/overview'),
        api('/admin/stations'),
        api('/admin/bookings'),
        api('/admin/users'),
        api('/admin/sync-logs'),
      ]);
      setOverview(ov);
      setStations(st.stations || []);
      setBookings(bk.bookings || []);
      setUsers(us.users || []);
      setSyncLogs(sl.logs || []);
      setSyncCities(sl.cities || []);
      setOcmConfigured(Boolean(sl.ocm_configured));
    } catch (err) {
      showToast(err.message || 'Could not load admin data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openAddStation = () => {
    setEditingStation(null);
    setStationForm(EMPTY_STATION);
    setStationModalOpen(true);
  };

  const openEditStation = (st) => {
    setEditingStation(st);
    setStationForm({
      name: st.name,
      operator: st.operator,
      address: st.address,
      city: st.city,
      area: st.area,
      pincode: st.pincode,
      state: st.state,
      lat: String(st.lat),
      lng: String(st.lng),
      operating_hours: st.operating_hours,
      price_per_kwh: String(st.price_per_kwh),
      amenity_tags: (st.amenity_tags || []).join(', '),
      is_active: st.is_active,
    });
    setStationModalOpen(true);
  };

  const handleSaveStation = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...stationForm,
        lat: Number(stationForm.lat),
        lng: Number(stationForm.lng),
        price_per_kwh: Number(stationForm.price_per_kwh),
        sync_slot_prices: true,
      };
      if (editingStation) {
        await api(`/admin/stations/${editingStation.id}`, { method: 'PUT', body: payload });
        showToast('Station updated successfully.', 'success');
      } else {
        await api('/admin/stations', { method: 'POST', body: payload });
        showToast('New charging station added!', 'success');
      }
      setStationModalOpen(false);
      loadAll();
    } catch (err) {
      showToast(err.message || 'Failed to save station.', 'error');
    }
  };

  const handleDeleteStation = async (st) => {
    if (!window.confirm(`Delete "${st.name}" and all its slots/bookings?`)) return;
    try {
      await api(`/admin/stations/${st.id}`, { method: 'DELETE' });
      showToast('Station removed.', 'info');
      loadAll();
    } catch (err) {
      showToast(err.message || 'Could not delete station.', 'error');
    }
  };

  const handleSlotStatus = async (slot, status) => {
    try {
      await api(`/admin/slots/${slot.id}`, { method: 'PUT', body: { status } });
      showToast(`Bay ${slot.label} marked ${status}.`, 'success');
      loadAll();
    } catch (err) {
      showToast(err.message || 'Could not update slot.', 'error');
    }
  };

  const handleAddSlot = async (e) => {
    e.preventDefault();
    if (!slotModalStation) return;
    try {
      await api(`/admin/stations/${slotModalStation.id}/slots`, {
        method: 'POST',
        body: {
          ...slotForm,
          power_kw: Number(slotForm.power_kw),
          price_per_kwh: slotForm.price_per_kwh ? Number(slotForm.price_per_kwh) : undefined,
        },
      });
      showToast(`Bay ${slotForm.label.toUpperCase()} added.`, 'success');
      setSlotModalStation(null);
      setSlotForm({
        label: '',
        connector_type: 'CCS2',
        power_kw: '60',
        vehicle_category: 'car',
        status: 'available',
        price_per_kwh: '',
      });
      loadAll();
    } catch (err) {
      showToast(err.message || 'Could not add bay.', 'error');
    }
  };

  const handleDeleteSlot = async (slot) => {
    if (!window.confirm(`Remove bay ${slot.label}?`)) return;
    try {
      await api(`/admin/slots/${slot.id}`, { method: 'DELETE' });
      showToast(`Bay ${slot.label} deleted.`, 'info');
      loadAll();
    } catch (err) {
      showToast(err.message || 'Could not remove bay.', 'error');
    }
  };

  const handleBookingStatus = async (booking, status) => {
    try {
      await api(`/admin/bookings/${booking.id}/status`, { method: 'PUT', body: { status } });
      showToast(`Booking ${booking.booking_code} updated to ${status}.`, 'success');
      loadAll();
    } catch (err) {
      showToast(err.message || 'Failed to update booking.', 'error');
    }
  };

  const handleRealSync = async (mode = 'city') => {
    setSyncing(true);
    try {
      const res = await api('/admin/sync', {
        method: 'POST',
        body: { mode, cityKey: selectedSyncCity, limit: mode === 'all_top5' ? 12 : 18 },
      });
      const totals = (res.results || []).reduce(
        (acc, r) => ({
          fetched: acc.fetched + (r.fetched || 0),
          inserted: acc.inserted + (r.inserted || 0),
          updated: acc.updated + (r.updated || 0),
        }),
        { fetched: 0, inserted: 0, updated: 0 }
      );
      showToast(
        `Sync complete: ${totals.fetched} real stations fetched (${totals.inserted} new, ${totals.updated} updated).`,
        'success'
      );
      loadAll();
    } catch (err) {
      showToast(err.message || 'Real station sync failed.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const kpis = overview?.kpis;

  return (
    <Layout>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-volt-600">
            <ShieldCheck className="h-4 w-4" /> Admin Operations Console
          </div>
          <h1 className="mt-0.5 text-2xl font-extrabold text-charcoal-900">
            Network Management Dashboard
          </h1>
          <p className="text-xs text-charcoal-500">
            Manage charging stations, bays, ₹/kWh pricing, bookings, and user accounts.
          </p>
        </div>
        <button
          onClick={openAddStation}
          className="inline-flex items-center gap-1.5 rounded-xl bg-volt-500 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-volt-600"
        >
          <Plus className="h-4 w-4" />
          Add Station
        </button>
      </div>

      {/* Tabs */}
      <div className="mt-5 flex flex-wrap gap-1.5 border-b border-charcoal-200 pb-2">
        {[
          { id: 'overview', label: 'Overview & Analytics', icon: LayoutDashboard },
          { id: 'stations', label: `Stations & Slots (${stations.length})`, icon: MapPin },
          { id: 'bookings', label: `Bookings (${bookings.length})`, icon: CalendarClock },
          { id: 'users', label: `Users (${users.length})`, icon: Users },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                tab === t.id
                  ? 'bg-charcoal-900 text-white'
                  : 'text-charcoal-600 hover:bg-charcoal-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {loading && !overview ? (
        <div className="mt-6 h-80 animate-pulse rounded-3xl border border-charcoal-200 bg-white" />
      ) : (
        <>
          {/* OVERVIEW */}
          {tab === 'overview' && kpis && (
            <div className="mt-5 space-y-6">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
                {[
                  { label: 'Total Revenue (Sandbox)', value: formatINR(kpis.total_revenue), sub: `${kpis.confirmed_bookings} confirmed · ${kpis.completed_bookings} completed`, icon: IndianRupee, cls: 'bg-volt-50 text-volt-600' },
                  { label: 'Active Stations', value: `${kpis.active_stations}/${kpis.total_stations}`, sub: `${kpis.real_stations || 0} real OSM/OCM · ${kpis.demo_stations || 0} demo`, icon: MapPin, cls: 'bg-charcoal-900 text-volt-400' },
                  { label: 'Open Bays Now', value: kpis.available_slots, sub: `${kpis.occupied_slots} occupied · ${kpis.maintenance_slots} offline`, icon: Zap, cls: 'bg-amber-50 text-amber-600' },
                  { label: 'EV Owners', value: kpis.total_users, sub: `${kpis.total_bookings} total bookings`, icon: Users, cls: 'bg-sky-50 text-sky-600' },
                ].map((c) => {
                  const Icon = c.icon;
                  return (
                    <div key={c.label} className="rounded-2xl border border-charcoal-200 bg-white p-4 shadow-sm sm:p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-charcoal-500">{c.label}</span>
                        <span className={`inline-flex h-8 w-8 items-center justify-center rounded-xl ${c.cls}`}>
                          <Icon className="h-4 w-4" />
                        </span>
                      </div>
                      <p className="mt-2.5 tabular-nums text-2xl font-extrabold text-charcoal-900">{c.value}</p>
                      <p className="mt-0.5 text-[11px] text-charcoal-500">{c.sub}</p>
                    </div>
                  );
                })}
              </div>

              <div className="grid gap-5 lg:grid-cols-12">
                <div className="rounded-3xl border border-charcoal-200 bg-white p-5 lg:col-span-7">
                  <h2 className="text-sm font-extrabold text-charcoal-900">
                    Revenue by City (₹)
                  </h2>
                  <p className="text-xs text-charcoal-500">Sandbox payment volume across India</p>
                  <div className="mt-4 h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={overview.city_summary}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="city" tick={{ fontSize: 12, fill: '#475569' }} />
                        <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                        <Tooltip
                          formatter={(val) => [formatINR(val), 'Revenue']}
                          contentStyle={{ borderRadius: 12, borderColor: '#cbd5e1', fontSize: 12 }}
                        />
                        <Bar dataKey="revenue" fill="#10b981" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-3xl border border-charcoal-200 bg-white p-5 lg:col-span-5">
                  <h2 className="text-sm font-extrabold text-charcoal-900">Top Performing Stations</h2>
                  <div className="mt-3 divide-y divide-charcoal-100">
                    {overview.station_performance.slice(0, 6).map((s) => (
                      <div key={s.id} className="flex items-center justify-between py-2.5 text-xs">
                        <div className="min-w-0 pr-3">
                          <p className="truncate font-bold text-charcoal-900">{s.name}</p>
                          <p className="text-charcoal-500">
                            {s.city} · {s.available_slots}/{s.total_slots} open · {s.bookings_count} bookings
                          </p>
                        </div>
                        <span className="shrink-0 tabular-nums font-extrabold text-volt-700">
                          {formatINR(s.revenue)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STATIONS & SLOTS */}
          {tab === 'stations' && (
            <div className="mt-5 space-y-4">
              {/* Real Station Sync Panel */}
              <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50/80 to-white p-5">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                      <Globe2 className="h-4 w-4" />
                      Live OpenStreetMap{ocmConfigured ? ' + Open Charge Map' : ''} Station Import
                    </div>
                    <h3 className="mt-1 text-sm font-extrabold text-charcoal-900">
                      Sync Real EV Charging Stations into SQLite
                    </h3>
                    <p className="mt-0.5 text-xs text-charcoal-600">
                      Fetches real charger coordinates, operators, and connector metadata with duplicate-free upsert.
                      Slot occupancy stays labeled simulated until OCPP feeds connect.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={selectedSyncCity}
                      onChange={(e) => setSelectedSyncCity(e.target.value)}
                      className="rounded-xl border border-charcoal-200 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-volt-500"
                    >
                      {syncCities.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.city}, {c.state}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => handleRealSync('city')}
                      disabled={syncing}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                      {syncing ? 'Syncing…' : 'Sync City'}
                    </button>
                    <button
                      onClick={() => handleRealSync('all_top5')}
                      disabled={syncing}
                      className="rounded-xl bg-charcoal-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-charcoal-800 disabled:opacity-60"
                    >
                      Sync Top 5 Cities
                    </button>
                  </div>
                </div>
                {syncLogs.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-emerald-100 pt-3 text-[11px] text-charcoal-600">
                    <span className="font-bold text-charcoal-700">Recent syncs:</span>
                    {syncLogs.slice(0, 3).map((l) => (
                      <span
                        key={l.id}
                        className={`rounded-full px-2.5 py-0.5 font-medium ${
                          l.status === 'success'
                            ? 'bg-white text-emerald-800 ring-1 ring-emerald-200'
                            : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                        }`}
                      >
                        {l.scope.split(' (')[0]}: +{l.inserted_count} / ~{l.updated_count}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {stations.map((st) => (
                <div
                  key={st.id}
                  className="rounded-2xl border border-charcoal-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-charcoal-900">{st.name}</h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            st.location_source === 'osm' || st.location_source === 'openchargemap'
                              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                              : 'bg-charcoal-100 text-charcoal-600'
                          }`}
                        >
                          {st.location_source === 'osm'
                            ? 'Real · OSM'
                            : st.location_source === 'openchargemap'
                              ? 'Real · OCM'
                              : 'Demo Seed'}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            st.is_active ? 'bg-volt-50 text-volt-700' : 'bg-charcoal-100 text-charcoal-500'
                          }`}
                        >
                          {st.is_active ? 'Active' : 'Disabled'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-charcoal-500">
                        {st.address}, {st.city} ({st.pincode}) · {st.operator}
                      </p>
                      <p className="mt-1 text-xs font-bold text-charcoal-800 tabular-nums">
                        Tariff: {formatINR(st.price_per_kwh)}/kWh · Hours: {st.operating_hours}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => setSlotModalStation(st)}
                        className="inline-flex items-center gap-1 rounded-xl bg-volt-50 px-3 py-1.5 text-xs font-bold text-volt-700 hover:bg-volt-100"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Bay
                      </button>
                      <button
                        onClick={() => openEditStation(st)}
                        className="inline-flex items-center gap-1 rounded-xl border border-charcoal-200 px-3 py-1.5 text-xs font-semibold text-charcoal-700 hover:bg-charcoal-50"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit / Price
                      </button>
                      <button
                        onClick={() => handleDeleteStation(st)}
                        className="inline-flex items-center justify-center rounded-xl border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete station"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Slots Grid */}
                  <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {st.slots?.map((sl) => (
                      <div
                        key={sl.id}
                        className="rounded-xl border border-charcoal-200 bg-charcoal-50/70 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-charcoal-900">Bay {sl.label}</span>
                          <button
                            onClick={() => handleDeleteSlot(sl)}
                            className="text-charcoal-400 hover:text-rose-600"
                            title="Delete bay"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="mt-0.5 text-[11px] text-charcoal-600">
                          {sl.connector_type} · {sl.power_kw} kW
                        </p>
                        <div className="mt-2.5 flex items-center gap-1">
                          {['available', 'occupied', 'maintenance'].map((s) => (
                            <button
                              key={s}
                              onClick={() => handleSlotStatus(sl, s)}
                              className={`flex-1 rounded-lg py-1 text-[10px] font-bold capitalize transition ${
                                sl.status === s
                                  ? s === 'available'
                                    ? 'bg-volt-500 text-white'
                                    : s === 'occupied'
                                      ? 'bg-amber-500 text-white'
                                      : 'bg-rose-500 text-white'
                                  : 'bg-white text-charcoal-500 ring-1 ring-charcoal-200 hover:text-charcoal-900'
                              }`}
                            >
                              {s === 'maintenance' ? 'Offline' : s}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* BOOKINGS */}
          {tab === 'bookings' && (
            <div className="mt-5 overflow-hidden rounded-3xl border border-charcoal-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-charcoal-50 text-[11px] uppercase text-charcoal-500">
                    <tr>
                      <th className="px-4 py-3 font-bold">Booking</th>
                      <th className="px-4 py-3 font-bold">Customer</th>
                      <th className="px-4 py-3 font-bold">Station &amp; Bay</th>
                      <th className="px-4 py-3 font-bold">Schedule</th>
                      <th className="px-4 py-3 text-right font-bold">Amount</th>
                      <th className="px-4 py-3 font-bold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-charcoal-100">
                    {bookings.map((b) => (
                      <tr key={b.id} className="hover:bg-charcoal-50/70">
                        <td className="px-4 py-3 font-bold text-charcoal-900">{b.booking_code}</td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-charcoal-900">{b.user_name}</p>
                          <p className="text-[11px] text-charcoal-500">{b.user_mobile}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-charcoal-900">{b.station_name}</p>
                          <p className="text-[11px] text-charcoal-500">Bay {b.slot_label} · {b.connector_type}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-charcoal-800">{formatDate(b.booking_date)}</p>
                          <p className="text-[11px] text-charcoal-500 tabular-nums">{b.start_time}–{b.end_time}</p>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-extrabold text-charcoal-900">
                          {formatINR(b.estimated_cost)}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={b.status}
                            onChange={(e) => handleBookingStatus(b, e.target.value)}
                            className="rounded-lg border border-charcoal-200 bg-white px-2 py-1 text-[11px] font-bold outline-none focus:border-volt-500"
                          >
                            <option value="pending_payment">Pending Payment</option>
                            <option value="confirmed">Confirmed</option>
                            <option value="completed">Completed</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* USERS */}
          {tab === 'users' && (
            <div className="mt-5 overflow-hidden rounded-3xl border border-charcoal-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-charcoal-50 text-[11px] uppercase text-charcoal-500">
                    <tr>
                      <th className="px-4 py-3 font-bold">User</th>
                      <th className="px-4 py-3 font-bold">Mobile</th>
                      <th className="px-4 py-3 font-bold">Role</th>
                      <th className="px-4 py-3 font-bold">EV Profile</th>
                      <th className="px-4 py-3 text-right font-bold">Bookings</th>
                      <th className="px-4 py-3 text-right font-bold">Spent</th>
                      <th className="px-4 py-3 font-bold">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-charcoal-100">
                    {users.map((u) => (
                      <tr key={u.id} className="hover:bg-charcoal-50/70">
                        <td className="px-4 py-3">
                          <p className="font-bold text-charcoal-900">{u.name}</p>
                          <p className="text-[11px] text-charcoal-500">{u.email}</p>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-charcoal-700">+91 {u.mobile}</td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            status={u.role === 'admin' ? 'confirmed' : 'completed'}
                            label={u.role}
                          />
                        </td>
                        <td className="px-4 py-3 text-charcoal-600">
                          {u.vehicle_model || u.vehicle_type}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-bold">{u.total_bookings}</td>
                        <td className="px-4 py-3 text-right tabular-nums font-extrabold text-volt-700">
                          {formatINR(u.total_spent)}
                        </td>
                        <td className="px-4 py-3 text-[11px] text-charcoal-500">
                          {formatDateTime(u.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Add/Edit Station Modal */}
      <Modal
        open={stationModalOpen}
        onClose={() => setStationModalOpen(false)}
        title={editingStation ? 'Edit Charging Station & Pricing' : 'Add New Charging Station'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveStation} className="grid gap-3 sm:grid-cols-2 text-xs">
          <label className="sm:col-span-2">
            <span className="font-semibold text-charcoal-600">Station Name</span>
            <input
              required
              value={stationForm.name}
              onChange={(e) => setStationForm((p) => ({ ...p, name: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-charcoal-200 px-3 py-2 text-sm outline-none focus:border-volt-500"
            />
          </label>
          <label>
            <span className="font-semibold text-charcoal-600">Operator</span>
            <input
              value={stationForm.operator}
              onChange={(e) => setStationForm((p) => ({ ...p, operator: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-charcoal-200 px-3 py-2 text-sm outline-none focus:border-volt-500"
            />
          </label>
          <label>
            <span className="font-semibold text-charcoal-600">Price per kWh (₹)</span>
            <input
              required
              type="number"
              step="0.5"
              min="1"
              value={stationForm.price_per_kwh}
              onChange={(e) => setStationForm((p) => ({ ...p, price_per_kwh: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-charcoal-200 px-3 py-2 text-sm font-bold tabular-nums outline-none focus:border-volt-500"
            />
          </label>
          <label className="sm:col-span-2">
            <span className="font-semibold text-charcoal-600">Full Address</span>
            <input
              required
              value={stationForm.address}
              onChange={(e) => setStationForm((p) => ({ ...p, address: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-charcoal-200 px-3 py-2 text-sm outline-none focus:border-volt-500"
            />
          </label>
          <label>
            <span className="font-semibold text-charcoal-600">City</span>
            <input
              required
              value={stationForm.city}
              onChange={(e) => setStationForm((p) => ({ ...p, city: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-charcoal-200 px-3 py-2 text-sm outline-none focus:border-volt-500"
            />
          </label>
          <label>
            <span className="font-semibold text-charcoal-600">Area</span>
            <input
              required
              value={stationForm.area}
              onChange={(e) => setStationForm((p) => ({ ...p, area: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-charcoal-200 px-3 py-2 text-sm outline-none focus:border-volt-500"
            />
          </label>
          <label>
            <span className="font-semibold text-charcoal-600">PIN Code</span>
            <input
              required
              value={stationForm.pincode}
              onChange={(e) => setStationForm((p) => ({ ...p, pincode: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-charcoal-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-volt-500"
            />
          </label>
          <label>
            <span className="font-semibold text-charcoal-600">State</span>
            <input
              required
              value={stationForm.state}
              onChange={(e) => setStationForm((p) => ({ ...p, state: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-charcoal-200 px-3 py-2 text-sm outline-none focus:border-volt-500"
            />
          </label>
          <label>
            <span className="font-semibold text-charcoal-600">Latitude</span>
            <input
              required
              type="number"
              step="any"
              value={stationForm.lat}
              onChange={(e) => setStationForm((p) => ({ ...p, lat: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-charcoal-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-volt-500"
            />
          </label>
          <label>
            <span className="font-semibold text-charcoal-600">Longitude</span>
            <input
              required
              type="number"
              step="any"
              value={stationForm.lng}
              onChange={(e) => setStationForm((p) => ({ ...p, lng: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-charcoal-200 px-3 py-2 text-sm tabular-nums outline-none focus:border-volt-500"
            />
          </label>
          <label className="sm:col-span-2">
            <span className="font-semibold text-charcoal-600">Operating Hours</span>
            <input
              value={stationForm.operating_hours}
              onChange={(e) => setStationForm((p) => ({ ...p, operating_hours: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-charcoal-200 px-3 py-2 text-sm outline-none focus:border-volt-500"
            />
          </label>
          <label className="sm:col-span-2">
            <span className="font-semibold text-charcoal-600">Amenities (comma-separated)</span>
            <input
              value={stationForm.amenity_tags}
              onChange={(e) => setStationForm((p) => ({ ...p, amenity_tags: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-charcoal-200 px-3 py-2 text-sm outline-none focus:border-volt-500"
            />
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setStationModalOpen(false)}
              className="rounded-xl border border-charcoal-200 px-4 py-2 font-semibold text-charcoal-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-volt-500 px-5 py-2 font-bold text-white hover:bg-volt-600"
            >
              {editingStation ? 'Save Changes' : 'Create Station'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Slot Modal */}
      <Modal
        open={Boolean(slotModalStation)}
        onClose={() => setSlotModalStation(null)}
        title={`Add Charging Bay · ${slotModalStation?.name || ''}`}
      >
        <form onSubmit={handleAddSlot} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className="font-semibold text-charcoal-600">Bay Label</span>
              <input
                required
                placeholder="e.g. B7"
                value={slotForm.label}
                onChange={(e) => setSlotForm((p) => ({ ...p, label: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-charcoal-200 px-3 py-2 text-sm font-bold uppercase outline-none focus:border-volt-500"
              />
            </label>
            <label>
              <span className="font-semibold text-charcoal-600">Power (kW)</span>
              <input
                required
                type="number"
                step="0.1"
                value={slotForm.power_kw}
                onChange={(e) => setSlotForm((p) => ({ ...p, power_kw: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-charcoal-200 px-3 py-2 text-sm font-bold tabular-nums outline-none focus:border-volt-500"
              />
            </label>
          </div>
          <label className="block">
            <span className="font-semibold text-charcoal-600">Connector Type</span>
            <select
              value={slotForm.connector_type}
              onChange={(e) => setSlotForm((p) => ({ ...p, connector_type: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-charcoal-200 bg-white px-3 py-2 text-sm outline-none focus:border-volt-500"
            >
              <option>CCS2</option>
              <option>Type 2 AC</option>
              <option>CHAdeMO</option>
              <option>Bharat DC001</option>
              <option>Bharat AC001</option>
              <option>Ather / 2W Fast</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className="font-semibold text-charcoal-600">Vehicle Type</span>
              <select
                value={slotForm.vehicle_category}
                onChange={(e) => setSlotForm((p) => ({ ...p, vehicle_category: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-charcoal-200 bg-white px-3 py-2 text-sm outline-none focus:border-volt-500"
              >
                <option value="car">EV Car</option>
                <option value="two_wheeler">2-Wheeler</option>
                <option value="both">Both</option>
              </select>
            </label>
            <label>
              <span className="font-semibold text-charcoal-600">Initial Status</span>
              <select
                value={slotForm.status}
                onChange={(e) => setSlotForm((p) => ({ ...p, status: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-charcoal-200 bg-white px-3 py-2 text-sm outline-none focus:border-volt-500"
              >
                <option value="available">Available</option>
                <option value="occupied">Occupied</option>
                <option value="maintenance">Out of Service</option>
              </select>
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSlotModalStation(null)}
              className="rounded-xl border border-charcoal-200 px-4 py-2 font-semibold text-charcoal-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-volt-500 px-5 py-2 font-bold text-white hover:bg-volt-600"
            >
              Add Charging Bay
            </button>
          </div>
        </form>
      </Modal>
    </Layout>
  );
}
