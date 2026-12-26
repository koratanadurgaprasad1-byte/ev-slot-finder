import React, { useState, useMemo } from 'react';
import { Route, BatteryCharging, IndianRupee, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Modal } from './Modal.jsx';
import { formatINR } from '../lib/format.js';

const PRESET_ROUTES = [
  { label: 'Bengaluru → Mysuru', km: 145 },
  { label: 'Bengaluru → Chennai', km: 345 },
  { label: 'Mumbai → Pune', km: 150 },
  { label: 'Hyderabad → Vijayawada', km: 275 },
  { label: 'Delhi → Jaipur', km: 280 },
];

export function TripPlannerModal({ open, onClose, stations = [] }) {
  const [distanceKm, setDistanceKm] = useState(280);
  const [rangeKm, setRangeKm] = useState(320);
  const [batteryPct, setBatteryPct] = useState(75);
  const [vehicleType, setVehicleType] = useState('car');

  const plan = useMemo(() => {
    const usableRange = rangeKm * (batteryPct / 100);
    const bufferKm = Math.round(rangeKm * 0.15); // Keep 15% safety reserve
    const effectiveReach = Math.max(0, usableRange - bufferKm);
    const deficitKm = Math.max(0, distanceKm - effectiveReach);
    const maxLegKm = Math.max(40, rangeKm * 0.7);
    const stops = deficitKm > 0 ? Math.ceil(deficitKm / maxLegKm) : 0;
    const avgCostPerKwh =
      stations.length > 0
        ? stations.reduce((s, st) => s + Number(st.price_per_kwh), 0) / stations.length
        : 16;
    const kwhPerKm = vehicleType === 'car' ? 0.15 : 0.035;
    const estEnergy = Math.round(distanceKm * kwhPerKm * 10) / 10;
    const estTripCost = Math.round(estEnergy * avgCostPerKwh);
    const recommendedStations = stations
      .filter((st) => st.available_slots > 0 && st.max_power_kw >= (vehicleType === 'car' ? 50 : 3))
      .slice(0, 3);

    return {
      usableRange: Math.round(usableRange),
      stops,
      estEnergy,
      estTripCost,
      avgCostPerKwh: Math.round(avgCostPerKwh * 10) / 10,
      recommendedStations,
    };
  }, [distanceKm, rangeKm, batteryPct, vehicleType, stations]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Long-Distance EV Trip Planner"
      subtitle="Estimate charging stops and approximate ₹ cost before you start."
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">
        {/* Preset corridors */}
        <div className="flex flex-wrap gap-1.5">
          {PRESET_ROUTES.map((r) => (
            <button
              key={r.label}
              type="button"
              onClick={() => setDistanceKm(r.km)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                Number(distanceKm) === r.km
                  ? 'border-volt-500 bg-volt-50 text-volt-700'
                  : 'border-charcoal-200 bg-white text-charcoal-600 hover:bg-charcoal-50'
              }`}
            >
              {r.label} ({r.km} km)
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="text-xs">
            <span className="font-semibold text-charcoal-600">Vehicle</span>
            <select
              value={vehicleType}
              onChange={(e) => {
                setVehicleType(e.target.value);
                setRangeKm(e.target.value === 'car' ? 320 : 110);
              }}
              className="mt-1 w-full rounded-xl border border-charcoal-200 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-volt-500"
            >
              <option value="car">EV Car</option>
              <option value="two_wheeler">2-Wheeler</option>
            </select>
          </label>
          <label className="text-xs">
            <span className="font-semibold text-charcoal-600">Trip Distance (km)</span>
            <input
              type="number"
              min={10}
              max={2000}
              value={distanceKm}
              onChange={(e) => setDistanceKm(Number(e.target.value || 0))}
              className="mt-1 w-full rounded-xl border border-charcoal-200 px-3 py-2 text-xs font-bold tabular-nums outline-none focus:border-volt-500"
            />
          </label>
          <label className="text-xs">
            <span className="font-semibold text-charcoal-600">Full Range (km)</span>
            <input
              type="number"
              min={40}
              max={800}
              value={rangeKm}
              onChange={(e) => setRangeKm(Number(e.target.value || 40))}
              className="mt-1 w-full rounded-xl border border-charcoal-200 px-3 py-2 text-xs font-bold tabular-nums outline-none focus:border-volt-500"
            />
          </label>
          <label className="text-xs">
            <span className="font-semibold text-charcoal-600">Battery ({batteryPct}%)</span>
            <input
              type="range"
              min={15}
              max={100}
              value={batteryPct}
              onChange={(e) => setBatteryPct(Number(e.target.value))}
              className="mt-2.5 w-full accent-volt-500"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-3 rounded-2xl bg-charcoal-900 p-4 text-white">
          <div>
            <p className="flex items-center gap-1 text-[11px] text-charcoal-300">
              <Route className="h-3.5 w-3.5 text-volt-400" /> Stops Needed
            </p>
            <p className="mt-1 tabular-nums text-2xl font-extrabold text-volt-400">
              {plan.stops === 0 ? 'Direct' : `${plan.stops} Stop${plan.stops > 1 ? 's' : ''}`}
            </p>
          </div>
          <div>
            <p className="flex items-center gap-1 text-[11px] text-charcoal-300">
              <BatteryCharging className="h-3.5 w-3.5 text-volt-400" /> Est. Energy
            </p>
            <p className="mt-1 tabular-nums text-2xl font-extrabold">{plan.estEnergy} kWh</p>
          </div>
          <div>
            <p className="flex items-center gap-1 text-[11px] text-charcoal-300">
              <IndianRupee className="h-3.5 w-3.5 text-volt-400" /> Est. Cost
            </p>
            <p className="mt-1 tabular-nums text-2xl font-extrabold">{formatINR(plan.estTripCost)}</p>
          </div>
        </div>

        <p className="text-[11px] text-charcoal-500">
          Based on current battery reach of <strong>{plan.usableRange} km</strong> (with 15% safety reserve)
          and network average tariff of <strong>{formatINR(plan.avgCostPerKwh)}/kWh</strong>.
        </p>

        {plan.recommendedStations.length > 0 && (
          <div>
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-charcoal-500">
              Suggested Fast Hubs
            </h4>
            <div className="space-y-2">
              {plan.recommendedStations.map((st) => (
                <Link
                  key={st.id}
                  to={`/stations/${st.id}`}
                  onClick={onClose}
                  className="flex items-center justify-between rounded-xl border border-charcoal-200 px-3.5 py-2.5 text-xs transition hover:border-volt-300 hover:bg-volt-50/40"
                >
                  <div>
                    <p className="font-bold text-charcoal-900">{st.name}</p>
                    <p className="text-charcoal-500">
                      {st.city} · {st.max_power_kw} kW · {st.available_slots} open (simulated)
                    </p>
                  </div>
                  <div className="flex items-center gap-2 font-bold text-volt-700">
                    {formatINR(st.price_per_kwh)}/kWh
                    <ArrowRight className="h-3.5 w-3.5" />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
