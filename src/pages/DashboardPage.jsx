import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  MapPin,
  Zap,
  CalendarClock,
  Activity,
  Search,
  Route,
  ArrowRight,
  LocateFixed,
} from 'lucide-react';
import { Layout } from '../components/Layout.jsx';
import { StationCard } from '../components/StationCard.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { AvailabilityBanner } from '../components/AvailabilityBanner.jsx';
import { TripPlannerModal } from '../components/TripPlannerModal.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatDate, formatINR, INDIAN_CITY_COORDS } from '../lib/format.js';

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stations, setStations] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [userLocation, setUserLocation] = useState({
    ...INDIAN_CITY_COORDS.Bengaluru,
    label: 'Bengaluru Center (Default)',
  });
  const [tripOpen, setTripOpen] = useState(false);

  const loadData = async (loc = userLocation) => {
    setLoading(true);
    try {
      const [stRes, bkRes] = await Promise.all([
        api(`/stations?lat=${loc.lat}&lng=${loc.lng}&sort=distance`),
        user ? api('/bookings') : Promise.resolve({ bookings: [] }),
      ]);
      setStations(stRes.stations || []);
      setBookings(bkRes.bookings || []);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleLocate = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: 'GPS Location',
        };
        setUserLocation(loc);
        loadData(loc);
      },
      () => {},
      { timeout: 6000 }
    );
  };

  const totalStations = stations.length;
  const availableSlots = stations.reduce((acc, s) => acc + s.available_slots, 0);
  const occupiedSlots = stations.reduce((acc, s) => acc + s.occupied_slots, 0);
  const upcomingBookings = bookings.filter(
    (b) => b.status === 'confirmed' || b.status === 'pending_payment'
  );

  const handleSearch = (e) => {
    e.preventDefault();
    navigate(`/map${searchText.trim() ? `?q=${encodeURIComponent(searchText.trim())}` : ''}`);
  };

  return (
    <Layout>
      {/* Greeting & Quick Actions */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-volt-600">
            EV Charging Dashboard
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-charcoal-900 sm:text-3xl">
            Hello, {user?.name?.split(' ')[0] || 'Driver'} 👋
          </h1>
          <p className="mt-1 text-sm text-charcoal-500">
            {user?.vehicle_model ? `Ready to charge your ${user.vehicle_model}?` : 'Find nearby chargers, inspect slot availability, and book ahead.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleLocate}
            className="inline-flex items-center gap-1.5 rounded-xl border border-charcoal-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-charcoal-700 hover:bg-charcoal-50"
          >
            <LocateFixed className="h-4 w-4 text-volt-600" />
            Detect GPS
          </button>
          <button
            onClick={() => setTripOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-charcoal-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-charcoal-700 hover:bg-charcoal-50"
          >
            <Route className="h-4 w-4 text-volt-600" />
            Trip Planner
          </button>
          <Link
            to="/map"
            className="inline-flex items-center gap-1.5 rounded-xl bg-charcoal-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-charcoal-800"
          >
            <MapPin className="h-4 w-4 text-volt-400" />
            Open Live Map
          </Link>
        </div>
      </div>

      {/* Quick Search */}
      <form
        onSubmit={handleSearch}
        className="mt-5 flex flex-col gap-2 rounded-2xl border border-charcoal-200 bg-white p-2 shadow-sm sm:flex-row"
      >
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-400" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search by city, area, operator, or PIN code..."
            className="w-full rounded-xl bg-transparent py-2.5 pl-10 pr-4 text-sm outline-none"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-volt-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-volt-600"
        >
          Search Stations
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      <AvailabilityBanner source="simulated" className="mt-4" />

      {/* KPI Cards */}
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {[
          {
            label: 'Total Stations',
            value: totalStations,
            sub: 'Across 5 Indian cities',
            icon: MapPin,
            tone: 'bg-charcoal-900 text-volt-400',
          },
          {
            label: 'Available Slots',
            value: availableSlots,
            sub: 'Simulated open bays',
            icon: Zap,
            tone: 'bg-volt-50 text-volt-600',
          },
          {
            label: 'Occupied Slots',
            value: occupiedSlots,
            sub: 'Simulated active sessions',
            icon: Activity,
            tone: 'bg-amber-50 text-amber-600',
          },
          {
            label: 'Upcoming Bookings',
            value: upcomingBookings.length,
            sub: user ? 'Active reservations' : 'Sign in to book',
            icon: CalendarClock,
            tone: 'bg-sky-50 text-sky-600',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl border border-charcoal-200/90 bg-white p-4 shadow-sm sm:p-5"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-charcoal-500">{kpi.label}</p>
                <span className={`inline-flex h-8 w-8 items-center justify-center rounded-xl ${kpi.tone}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 tabular-nums text-2xl font-extrabold text-charcoal-900 sm:text-3xl">
                {loading ? '—' : kpi.value}
              </p>
              <p className="mt-1 text-[11px] text-charcoal-500">{kpi.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Upcoming Bookings Strip */}
      {upcomingBookings.length > 0 && (
        <section className="mt-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-extrabold text-charcoal-900">
              Current &amp; Upcoming Bookings
            </h2>
            <Link to="/bookings" className="text-xs font-bold text-volt-700 hover:underline">
              View all ({bookings.length}) →
            </Link>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {upcomingBookings.slice(0, 2).map((b) => (
              <Link
                key={b.id}
                to={
                  b.status === 'pending_payment'
                    ? `/bookings/${b.id}/pay`
                    : `/bookings/${b.id}/confirm`
                }
                className="flex items-center justify-between gap-4 rounded-2xl border border-volt-200 bg-gradient-to-r from-volt-50/70 to-white p-4 transition hover:shadow-card"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-charcoal-900">{b.booking_code}</span>
                    <StatusBadge status={b.status} />
                  </div>
                  <p className="mt-1 truncate text-sm font-bold text-charcoal-900">
                    {b.station_name}
                  </p>
                  <p className="mt-0.5 text-xs text-charcoal-600">
                    {formatDate(b.booking_date)} · {b.start_time}–{b.end_time} · Bay {b.slot_label} ({b.connector_type})
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="tabular-nums text-base font-extrabold text-charcoal-900">
                    {formatINR(b.estimated_cost)}
                  </p>
                  <span className="text-[11px] font-bold text-volt-700">
                    {b.status === 'pending_payment' ? 'Pay now →' : 'View →'}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Nearby Stations Grid */}
      <section className="mt-7">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-charcoal-900">
              Nearby EV Charging Stations
            </h2>
            <p className="text-xs text-charcoal-500">
              Sorted from {userLocation.label}
            </p>
          </div>
          <Link to="/map" className="text-xs font-bold text-volt-700 hover:underline">
            Explore on interactive map →
          </Link>
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-56 animate-pulse rounded-2xl border border-charcoal-200 bg-white" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {stations.slice(0, 6).map((st) => (
              <StationCard key={st.id} station={st} userLocation={userLocation} />
            ))}
          </div>
        )}
      </section>

      <TripPlannerModal
        open={tripOpen}
        onClose={() => setTripOpen(false)}
        stations={stations}
      />
    </Layout>
  );
}
