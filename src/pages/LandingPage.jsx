import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  MapPin,
  Zap,
  ShieldCheck,
  Clock,
  IndianRupee,
  Route,
  ArrowRight,
  Car,
  Bike,
  CheckCircle2,
  Search,
} from 'lucide-react';
import { Layout } from '../components/Layout.jsx';
import { AvailabilityBanner } from '../components/AvailabilityBanner.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';

export function LandingPage() {
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [stats, setStats] = useState({
    total_stations: 10,
    total_slots: 49,
    available_slots: 31,
  });
  const [cities, setCities] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    api('/stations/cities')
      .then((d) => {
        if (d.summary) setStats(d.summary);
        if (d.cities) setCities(d.cities);
      })
      .catch(() => {});
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    navigate(`/map${searchQuery.trim() ? `?q=${encodeURIComponent(searchQuery.trim())}` : ''}`);
  };

  return (
    <Layout fullWidth>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-charcoal-950 text-white">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-volt-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-volt-600/15 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:grid lg:grid-cols-12 lg:items-center lg:gap-12">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-volt-500/30 bg-volt-500/10 px-3 py-1 text-xs font-semibold text-volt-300">
              <Zap className="h-3.5 w-3.5 fill-volt-400 text-volt-400" />
              Built for EV Cars &amp; Electric Two-Wheelers Across India
            </div>

            <h1 className="mt-5 text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
              Find &amp; book your{' '}
              <span className="bg-gradient-to-r from-volt-300 to-volt-500 bg-clip-text text-transparent">
                EV charging slot
              </span>{' '}
              before you roll in.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-charcoal-300 sm:text-lg">
              Skip charging queues and tariff surprises. Locate nearby CCS2, Type 2 AC, Bharat DC/AC,
              and 2-wheeler fast chargers, compare transparent ₹/kWh rates, and reserve guaranteed
              time slots.
            </p>

            {/* Quick search bar */}
            <form
              onSubmit={handleSearch}
              className="mt-8 flex max-w-xl flex-col gap-2 rounded-2xl bg-white/10 p-2 backdrop-blur-md ring-1 ring-white/15 sm:flex-row"
            >
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="City, area, or PIN (e.g. 560038)"
                  className="w-full rounded-xl bg-white py-3 pl-10 pr-4 text-sm font-medium text-charcoal-900 placeholder:text-charcoal-400 outline-none focus:ring-2 focus:ring-volt-400"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-volt-500 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-volt-400"
              >
                Find Chargers
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            {/* Quick city chips */}
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-charcoal-400">
              <span>Popular hubs:</span>
              {(cities.length ? cities.slice(0, 5) : [{ city: 'Bengaluru' }, { city: 'Hyderabad' }, { city: 'Mumbai' }, { city: 'New Delhi' }, { city: 'Chennai' }]).map(
                (c) => (
                  <Link
                    key={c.city}
                    to={`/map?city=${encodeURIComponent(c.city)}`}
                    className="rounded-full border border-white/15 bg-white/5 px-3 py-1 font-medium text-charcoal-200 transition hover:border-volt-400/60 hover:text-volt-300"
                  >
                    {c.city}
                  </Link>
                )
              )}
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to={user ? '/dashboard' : '/auth?mode=register'}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-charcoal-900 shadow hover:bg-charcoal-100"
              >
                {user ? 'Open Dashboard' : 'Create Free Account'}
              </Link>
              <Link
                to="/map"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10"
              >
                <MapPin className="h-4 w-4 text-volt-400" />
                Explore Map
              </Link>
            </div>
          </div>

          {/* Right live metrics preview card */}
          <div className="mt-12 lg:col-span-5 lg:mt-0">
            <div className="rounded-3xl border border-white/10 bg-charcoal-900/90 p-6 shadow-2xl backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-charcoal-400">
                  Network Snapshot
                </span>
                <AvailabilityBanner source="simulated" compact />
              </div>

              <div className="mt-5 grid grid-cols-3 gap-3">
                <div className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10">
                  <p className="text-[11px] font-medium text-charcoal-400">Stations</p>
                  <p className="mt-1 tabular-nums text-2xl font-extrabold text-white">
                    {stats.total_stations}
                  </p>
                </div>
                <div className="rounded-2xl bg-volt-500/15 p-3.5 ring-1 ring-volt-500/30">
                  <p className="text-[11px] font-medium text-volt-300">Open Bays</p>
                  <p className="mt-1 tabular-nums text-2xl font-extrabold text-volt-400">
                    {stats.available_slots}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10">
                  <p className="text-[11px] font-medium text-charcoal-400">Total Bays</p>
                  <p className="mt-1 tabular-nums text-2xl font-extrabold text-white">
                    {stats.total_slots}
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-2.5 text-sm">
                {[
                  {
                    icon: CheckCircle2,
                    text: 'Zero double-bookings (atomic DB slot locks)',
                  },
                  {
                    icon: IndianRupee,
                    text: 'Upfront ₹/kWh energy + 18% GST estimate',
                  },
                  {
                    icon: Car,
                    text: 'CCS2, Type 2 AC, CHAdeMO & Bharat DC001',
                  },
                  {
                    icon: Bike,
                    text: 'Dedicated Ather & Bharat AC001 2-wheeler bays',
                  },
                ].map((row) => {
                  const Icon = row.icon;
                  return (
                    <div
                      key={row.text}
                      className="flex items-center gap-3 rounded-xl bg-white/5 px-3.5 py-2.5 text-charcoal-200"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-volt-400" />
                      <span className="text-xs font-medium">{row.text}</span>
                    </div>
                  );
                })}
              </div>

              <p className="mt-4 text-[11px] leading-relaxed text-charcoal-400">
                * Demo station telemetry is labeled as simulated until real OCPP hardware APIs are
                connected. Bookings, auth, and receipts run on a real SQLite database.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Value Pillars */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-volt-600">
            Solving Real EV Pain Points
          </p>
          <h2 className="mt-2 text-2xl font-extrabold text-charcoal-900 sm:text-3xl">
            Everything you need for stress-free electric journeys
          </h2>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: MapPin,
              title: 'GPS & PIN Code Search',
              desc: 'Detect your current location on OpenStreetMap, measure exact distance, and open turn-by-turn directions.',
            },
            {
              icon: Clock,
              title: 'No Waiting in Queues',
              desc: 'See bay-by-bay availability, power output (kW), and connector type before reserving your exact time window.',
            },
            {
              icon: IndianRupee,
              title: 'Transparent ₹ Pricing',
              desc: 'Compare ₹/kWh tariffs across operators and preview estimated energy charge + GST before you pay.',
            },
            {
              icon: Route,
              title: 'Long-Trip Planning',
              desc: 'Built-in EV range planner calculates charging stops and estimated trip cost for highway corridors.',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-2xl border border-charcoal-200 bg-white p-5 transition hover:border-volt-300 hover:shadow-card"
              >
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-volt-50 text-volt-600">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-charcoal-900">{feat.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-charcoal-500">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* CTA Strip */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-charcoal-900 px-6 py-10 text-white sm:flex-row sm:items-center sm:px-10">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-volt-400">
              <ShieldCheck className="h-4 w-4" /> Ready for Pan-India Expansion
            </div>
            <h3 className="mt-2 text-2xl font-extrabold">Start charging smarter with VoltSlot</h3>
            <p className="mt-1 text-sm text-charcoal-300">
              Includes full EV owner flows plus an Admin Console for station &amp; pricing management.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/auth?mode=register"
              className="rounded-xl bg-volt-500 px-5 py-3 text-sm font-bold text-white hover:bg-volt-400"
            >
              Sign Up Free
            </Link>
            <Link
              to="/auth"
              className="rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10"
            >
              Demo Sign In
            </Link>
          </div>
        </div>
      </section>
    </Layout>
  );
}
