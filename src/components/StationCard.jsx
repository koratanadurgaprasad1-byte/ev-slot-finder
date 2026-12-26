import React from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  Zap,
  Star,
  Clock,
  Navigation,
  ChevronRight,
  Car,
  Bike,
} from 'lucide-react';
import {
  formatINR,
  formatDistance,
  CONNECTOR_INFO,
  getGoogleMapsDirectionsUrl,
} from '../lib/format.js';
import { AvailabilityBanner } from './AvailabilityBanner.jsx';

export function StationCard({ station, userLocation, compact = false, onFocus }) {
  const distanceLabel = formatDistance(station.distance_km);
  const availRatio = station.total_slots
    ? Math.round((station.available_slots / station.total_slots) * 100)
    : 0;
  const hasCar = station.vehicle_categories?.some((c) => c === 'car' || c === 'both');
  const has2W = station.vehicle_categories?.some((c) => c === 'two_wheeler' || c === 'both');

  return (
    <div
      onClick={onFocus}
      className={`group rounded-2xl border border-charcoal-200/90 bg-white transition hover:border-volt-300 hover:shadow-card ${
        compact ? 'p-4' : 'p-5'
      } ${onFocus ? 'cursor-pointer' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <AvailabilityBanner
              source={station.data_source}
              locationSource={station.location_source}
              compact
            />
            {station.rating_avg > 0 && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-charcoal-700">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {station.rating_avg.toFixed(1)}
                <span className="font-normal text-charcoal-400">({station.review_count})</span>
              </span>
            )}
          </div>
          <Link
            to={`/stations/${station.id}`}
            onClick={(e) => e.stopPropagation()}
            className="mt-2 block truncate text-base font-bold text-charcoal-900 group-hover:text-volt-700"
          >
            {station.name}
          </Link>
          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-charcoal-500">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-charcoal-400" />
            {station.area}, {station.city} — {station.pincode}
          </p>
        </div>

        <div className="shrink-0 text-right">
          <div className="tabular-nums text-lg font-extrabold text-charcoal-900">
            {formatINR(station.price_per_kwh)}
            <span className="text-[11px] font-semibold text-charcoal-500">/kWh</span>
          </div>
          {distanceLabel && (
            <div className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-charcoal-100 px-2 py-0.5 text-[11px] font-semibold text-charcoal-700 tabular-nums">
              <Navigation className="h-3 w-3 text-volt-600" />
              {distanceLabel}
            </div>
          )}
        </div>
      </div>

      {/* Availability Bar */}
      <div className="mt-3.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-charcoal-800">
            <span className={station.available_slots > 0 ? 'text-volt-600' : 'text-rose-600'}>
              {station.available_slots} available
            </span>
            <span className="text-charcoal-400"> · {station.occupied_slots} occupied</span>
            {station.maintenance_slots > 0 && (
              <span className="text-charcoal-400"> · {station.maintenance_slots} offline</span>
            )}
          </span>
          <span className="font-medium text-charcoal-500 tabular-nums">
            {station.total_slots} total
          </span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-charcoal-100">
          <div
            className={`h-full rounded-full transition-all ${
              station.available_slots > 0 ? 'bg-volt-500' : 'bg-rose-400'
            }`}
            style={{ width: `${availRatio}%` }}
          />
        </div>
      </div>

      {/* Specs & Connectors */}
      <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-lg bg-charcoal-900 px-2 py-1 text-[11px] font-bold text-white tabular-nums">
          <Zap className="h-3 w-3 text-volt-400" />
          Up to {station.max_power_kw} kW
        </span>
        {hasCar && (
          <span className="inline-flex items-center gap-1 rounded-lg border border-charcoal-200 bg-charcoal-50 px-2 py-1 text-[11px] font-semibold text-charcoal-700">
            <Car className="h-3 w-3" /> Car
          </span>
        )}
        {has2W && (
          <span className="inline-flex items-center gap-1 rounded-lg border border-charcoal-200 bg-charcoal-50 px-2 py-1 text-[11px] font-semibold text-charcoal-700">
            <Bike className="h-3 w-3" /> 2W
          </span>
        )}
        {station.connectors?.slice(0, compact ? 2 : 3).map((conn) => (
          <span
            key={conn}
            className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${
              CONNECTOR_INFO[conn]?.badge || 'border-charcoal-200 bg-charcoal-50 text-charcoal-700'
            }`}
          >
            {conn}
          </span>
        ))}
        {!compact && (
          <span className="inline-flex items-center gap-1 text-[11px] text-charcoal-500">
            <Clock className="h-3 w-3" />
            {station.operating_hours}
          </span>
        )}
      </div>

      {/* Actions */}
      <div className="mt-4 flex items-center gap-2 border-t border-charcoal-100 pt-3">
        <Link
          to={`/stations/${station.id}/book`}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-volt-500 px-3 py-2 text-xs font-bold text-white transition hover:bg-volt-600"
        >
          <Zap className="h-3.5 w-3.5" />
          Book Slot
        </Link>
        <Link
          to={`/stations/${station.id}`}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center justify-center gap-1 rounded-xl border border-charcoal-200 bg-white px-3 py-2 text-xs font-semibold text-charcoal-700 transition hover:bg-charcoal-50"
        >
          Details
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>
        <a
          href={getGoogleMapsDirectionsUrl(
            station.lat,
            station.lng,
            userLocation?.lat,
            userLocation?.lng
          )}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          title="Open Directions"
          className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-charcoal-200 bg-white text-charcoal-600 transition hover:border-volt-300 hover:text-volt-700"
        >
          <Navigation className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
}
