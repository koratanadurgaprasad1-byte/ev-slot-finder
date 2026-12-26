import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  LocateFixed,
  SlidersHorizontal,
  Route,
  X,
  RotateCcw,
  RefreshCw,
} from 'lucide-react';
import { Layout } from '../components/Layout.jsx';
import { StationMap } from '../components/StationMap.jsx';
import { StationCard } from '../components/StationCard.jsx';
import { AvailabilityBanner } from '../components/AvailabilityBanner.jsx';
import { TripPlannerModal } from '../components/TripPlannerModal.jsx';
import { api } from '../lib/api.js';
import { INDIAN_CITY_COORDS } from '../lib/format.js';
import { useToast } from '../context/ToastContext.jsx';

export function MapPage() {
  const [params, setParams] = useSearchParams();
  const { showToast } = useToast();

  const [query, setQuery] = useState(params.get('q') || '');
  const [city, setCity] = useState(params.get('city') || 'all');
  const [connector, setConnector] = useState('all');
  const [vehicleType, setVehicleType] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [minPower, setMinPower] = useState('0');
  const [sort, setSort] = useState('distance');
  const [showFilters, setShowFilters] = useState(false);
  const [tripOpen, setTripOpen] = useState(false);

  const [userLocation, setUserLocation] = useState(null);
  const [locating, setLocating] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [stations, setStations] = useState([]);
  const [cities, setCities] = useState([]);
  const [syncCities, setSyncCities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedStationId, setSelectedStationId] = useState(null);
  const [fitTrigger, setFitTrigger] = useState(0);

  const loadCities = useCallback(() => {
    api('/stations/cities')
      .then((d) => {
        setCities(d.cities || []);
        if (d.preset_sync_cities) setSyncCities(d.preset_sync_cities);
      })
      .catch(() => {});
  }, []);

  const fetchStations = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (query.trim()) qs.set('q', query.trim());
      if (city && city !== 'all') qs.set('city', city);
      if (connector && connector !== 'all') qs.set('connector', connector);
      if (vehicleType && vehicleType !== 'all') qs.set('vehicleType', vehicleType);
      if (sourceFilter && sourceFilter !== 'all') qs.set('source', sourceFilter);
      if (availableOnly) qs.set('availableOnly', 'true');
      if (Number(minPower) > 0) qs.set('minPower', minPower);
      if (sort) qs.set('sort', sort);
      if (userLocation) {
        qs.set('lat', String(userLocation.lat));
        qs.set('lng', String(userLocation.lng));
      }
      const data = await api(`/stations?${qs.toString()}`);
      setStations(data.stations || []);
    } catch (err) {
      showToast(err.message || 'Could not load stations.', 'error');
    } finally {
      setLoading(false);
    }
  }, [query, city, connector, vehicleType, sourceFilter, availableOnly, minPower, sort, userLocation, showToast]);

  useEffect(() => {
    loadCities();
  }, [loadCities]);

  useEffect(() => {
    const timer = setTimeout(fetchStations, 180);
    return () => clearTimeout(timer);
  }, [fetchStations]);

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      showToast('GPS is not supported by this browser. Pick a city instead.', 'error');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: 'Your current GPS location',
        });
        setCity('all');
        setSort('distance');
        setSelectedStationId(null);
        setFitTrigger((n) => n + 1);
        setLocating(false);
        showToast('Current GPS location detected! Showing nearest stations.', 'success');
      },
      () => {
        setLocating(false);
        setUserLocation({ ...INDIAN_CITY_COORDS.Bengaluru, label: 'Bengaluru (Fallback)' });
        showToast('Location permission unavailable — centered on Bengaluru.', 'info');
      },
      { timeout: 8000 }
    );
  };

  const handleSyncRealStations = async () => {
    setSyncing(true);
    try {
      const payload =
        userLocation && city === 'all'
          ? { lat: userLocation.lat, lng: userLocation.lng, radiusKm: 14, city: 'Nearby Area' }
          : { cityKey: city !== 'all' ? city : 'bengaluru', limit: 18 };
      const res = await api('/stations/sync-nearby', {
        method: 'POST',
        body: payload,
      });
      const r = res.result;
      showToast(
        `Synced ${r.fetched} real stations (${r.inserted} new, ${r.updated} updated) from ${r.source.toUpperCase()}!`,
        'success'
      );
      loadCities();
      await fetchStations();
      setFitTrigger((n) => n + 1);
    } catch (err) {
      showToast(err.message || 'Could not sync real stations right now.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const resetFilters = () => {
    setQuery('');
    setCity('all');
    setConnector('all');
    setVehicleType('all');
    setSourceFilter('all');
    setAvailableOnly(false);
    setMinPower('0');
    setSort('distance');
    setSelectedStationId(null);
    setParams({});
    setFitTrigger((n) => n + 1);
  };

  return (
    <Layout>
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-charcoal-900">Nearby Charging Stations</h1>
          <p className="text-xs text-charcoal-500">
            Showing {stations.length} station{stations.length === 1 ? '' : 's'} (
            {stations.filter((s) => s.location_source !== 'demo').length} real OSM/OCM locations).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleSyncRealStations}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-volt-500 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-volt-600 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing OSM…' : 'Sync Real Stations'}
          </button>
          <button
            onClick={handleDetectLocation}
            disabled={locating}
            className="inline-flex items-center gap-1.5 rounded-xl bg-charcoal-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-charcoal-800 disabled:opacity-60"
          >
            <LocateFixed className={`h-4 w-4 text-volt-400 ${locating ? 'animate-spin' : ''}`} />
            {locating ? 'Locating…' : 'Use My GPS'}
          </button>
          <button
            onClick={() => setTripOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-charcoal-200 bg-white px-3.5 py-2 text-xs font-semibold text-charcoal-700 hover:bg-charcoal-50"
          >
            <Route className="h-4 w-4 text-volt-600" />
            Trip Planner
          </button>
          <button
            onClick={() => setShowFilters((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              showFilters
                ? 'border-volt-500 bg-volt-50 text-volt-700'
                : 'border-charcoal-200 bg-white text-charcoal-700 hover:bg-charcoal-50'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Filters
          </button>
        </div>
      </div>

      {/* Search & Quick Filter Bar */}
      <div className="mt-4 rounded-2xl border border-charcoal-200 bg-white p-3 shadow-sm">
        <div className="grid gap-2 sm:grid-cols-12">
          <div className="relative flex items-center sm:col-span-5">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-charcoal-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="City, area, or PIN (e.g. 560038)"
              className="w-full rounded-xl border border-charcoal-200 py-2 pl-9 pr-8 text-sm outline-none focus:border-volt-500"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-2.5 text-charcoal-400 hover:text-charcoal-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={city}
            onChange={(e) => {
              const val = e.target.value;
              setCity(val);
              setSelectedStationId(null);
              if (val !== 'all' && INDIAN_CITY_COORDS[val]) {
                setUserLocation({ ...INDIAN_CITY_COORDS[val], label: `${val} Center` });
              }
              setFitTrigger((n) => n + 1);
            }}
            className="w-full rounded-xl border border-charcoal-200 bg-white px-2.5 py-2 text-xs font-semibold outline-none focus:border-volt-500 sm:col-span-3 sm:text-sm"
          >
            <option value="all">All Cities</option>
            {[
              ...new Set([
                ...cities.map((c) => c.city),
                ...syncCities.map((c) => c.city),
              ]),
            ].map((cityName) => {
              const found = cities.find((c) => c.city === cityName);
              return (
                <option key={cityName} value={cityName}>
                  {cityName} {found ? `(${found.station_count})` : '(Sync OSM)'}
                </option>
              );
            })}
          </select>

          <select
            value={vehicleType}
            onChange={(e) => setVehicleType(e.target.value)}
            className="w-full rounded-xl border border-charcoal-200 bg-white px-2.5 py-2 text-xs font-semibold outline-none focus:border-volt-500 sm:col-span-2 sm:text-sm"
          >
            <option value="all">All EVs</option>
            <option value="car">EV Cars</option>
            <option value="two_wheeler">2-Wheelers</option>
          </select>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="w-full rounded-xl border border-charcoal-200 bg-white px-2.5 py-2 text-xs font-semibold outline-none focus:border-volt-500 sm:col-span-2 sm:text-sm"
          >
            <option value="distance">Nearest</option>
            <option value="price">Lowest ₹</option>
            <option value="power">Fastest kW</option>
            <option value="rating">Top Rated</option>
          </select>
        </div>

        {showFilters && (
          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-charcoal-100 pt-3 text-xs">
            <label className="flex items-center gap-2 font-semibold text-charcoal-700">
              Connector:
              <select
                value={connector}
                onChange={(e) => setConnector(e.target.value)}
                className="rounded-lg border border-charcoal-200 bg-white px-2.5 py-1.5 outline-none focus:border-volt-500"
              >
                <option value="all">Any</option>
                <option value="CCS2">CCS2</option>
                <option value="Type 2 AC">Type 2 AC</option>
                <option value="CHAdeMO">CHAdeMO</option>
                <option value="Bharat DC001">Bharat DC001</option>
                <option value="Bharat AC001">Bharat AC001</option>
                <option value="Ather">Ather / 2W Fast</option>
              </select>
            </label>

            <label className="flex items-center gap-2 font-semibold text-charcoal-700">
              Min Power:
              <select
                value={minPower}
                onChange={(e) => setMinPower(e.target.value)}
                className="rounded-lg border border-charcoal-200 bg-white px-2.5 py-1.5 outline-none focus:border-volt-500"
              >
                <option value="0">Any kW</option>
                <option value="22">22+ kW</option>
                <option value="50">50+ kW (Fast)</option>
                <option value="120">120+ kW (Ultra-Fast)</option>
              </select>
            </label>

            <label className="flex items-center gap-2 font-semibold text-charcoal-700">
              Source:
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="rounded-lg border border-charcoal-200 bg-white px-2.5 py-1.5 outline-none focus:border-volt-500"
              >
                <option value="all">All Stations</option>
                <option value="real">Real (OSM / OCM) Only</option>
                <option value="demo">Demo Seed Only</option>
              </select>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-charcoal-700">
              <input
                type="checkbox"
                checked={availableOnly}
                onChange={(e) => setAvailableOnly(e.target.checked)}
                className="h-4 w-4 rounded accent-volt-500"
              />
              Available slots only
            </label>

            <button
              onClick={resetFilters}
              className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-charcoal-500 hover:bg-charcoal-100 hover:text-charcoal-900"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </div>
        )}
      </div>

      <AvailabilityBanner source="simulated" className="mt-3" />

      {/* Split Map & Results List */}
      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7 lg:order-2">
          <div className="lg:sticky lg:top-20">
            <StationMap
              stations={stations}
              userLocation={userLocation}
              selectedStationId={selectedStationId}
              onSelectStation={(st) => setSelectedStationId(st.id)}
              heightClass="h-[380px] sm:h-[480px] lg:h-[calc(100vh-220px)]"
              fitTrigger={fitTrigger}
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-charcoal-500">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-volt-500" /> Green pin = open bays
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Amber pin = full
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-600" /> Blue dot = your location
                </span>
              </div>
              {userLocation && <span>Ref: {userLocation.label}</span>}
            </div>
          </div>
        </div>

        <div className="space-y-3 lg:col-span-5 lg:order-1">
          {loading ? (
            [1, 2, 3].map((n) => (
              <div key={n} className="h-44 animate-pulse rounded-2xl border border-charcoal-200 bg-white" />
            ))
          ) : stations.length === 0 ? (
            <div className="rounded-2xl border border-charcoal-200 bg-white p-8 text-center">
              <p className="text-sm font-bold text-charcoal-900">No stations matched your search</p>
              <p className="mt-1 text-xs text-charcoal-500">
                Try clearing filters or searching another city like Bengaluru, Hyderabad, Mumbai,
                New Delhi, or Chennai.
              </p>
              <button
                onClick={resetFilters}
                className="mt-4 rounded-xl bg-volt-500 px-4 py-2 text-xs font-bold text-white hover:bg-volt-600"
              >
                Show All Stations
              </button>
            </div>
          ) : (
            stations.map((st) => (
              <div
                key={st.id}
                className={`rounded-2xl transition ${
                  selectedStationId === st.id ? 'ring-2 ring-volt-500' : ''
                }`}
              >
                <StationCard
                  station={st}
                  userLocation={userLocation}
                  compact
                  onFocus={() => setSelectedStationId(st.id)}
                />
              </div>
            ))
          )}
        </div>
      </div>

      <TripPlannerModal open={tripOpen} onClose={() => setTripOpen(false)} stations={stations} />
    </Layout>
  );
}
