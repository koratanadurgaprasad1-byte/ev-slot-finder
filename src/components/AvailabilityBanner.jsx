import React from 'react';
import { Radio, Info, Globe2 } from 'lucide-react';

export function LocationSourceBadge({ locationSource = 'demo', className = '' }) {
  if (locationSource === 'osm' || locationSource === 'openchargemap') {
    return (
      <span
        title={
          locationSource === 'openchargemap'
            ? 'Real charging station location imported from Open Charge Map'
            : 'Real charging station location imported from OpenStreetMap'
        }
        className={`inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ${className}`}
      >
        <Globe2 className="h-3 w-3" />
        {locationSource === 'openchargemap' ? 'Real · OCM' : 'Real · OSM'}
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-charcoal-200 bg-charcoal-100 px-2 py-0.5 text-[11px] font-medium text-charcoal-600 ${className}`}
    >
      Demo Seed
    </span>
  );
}

export function AvailabilityBanner({ source = 'simulated', locationSource, compact = false, className = '' }) {
  const isLive = source === 'live';

  if (compact) {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        {locationSource && <LocationSourceBadge locationSource={locationSource} />}
        <span
          title={
            isLive
              ? 'Live charging station hardware telemetry'
              : 'Simulated slot occupancy — live charger hardware/OCPP API is not connected'
          }
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
            isLive
              ? 'border-volt-200 bg-volt-50 text-volt-700'
              : 'border-amber-200 bg-amber-50 text-amber-800'
          } ${className}`}
        >
          <Radio className="h-3 w-3" />
          {isLive ? 'Live Hardware Feed' : 'Simulated Slots'}
        </span>
      </span>
    );
  }

  return (
    <div
      className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
        isLive
          ? 'border-volt-200 bg-volt-50/70 text-volt-900'
          : 'border-amber-200/90 bg-amber-50/80 text-amber-900'
      } ${className}`}
    >
      <Info className={`mt-0.5 h-4 w-4 shrink-0 ${isLive ? 'text-volt-600' : 'text-amber-600'}`} />
      <div>
        <span className="font-semibold">
          {isLive ? 'Live Telemetry Connected: ' : 'Real Locations · Simulated Slot Status: '}
        </span>
        {isLive
          ? 'Slot statuses are synced directly from connected charging hardware APIs.'
          : 'Stations badged "Real · OSM" are real charging locations synced from OpenStreetMap (and Open Charge Map when configured). Because public map APIs do not stream live charger occupancy, individual bay availability and payment checkout remain clearly marked as simulated.'}
      </div>
    </div>
  );
}
