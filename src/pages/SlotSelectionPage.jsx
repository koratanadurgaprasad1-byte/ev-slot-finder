import React, { useEffect, useState, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Zap,
  Car,
  Bike,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { Layout } from '../components/Layout.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { AvailabilityBanner } from '../components/AvailabilityBanner.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';
import { formatINR, todayISO, vehicleCategoryLabel } from '../lib/format.js';

const START_TIMES = [
  '06:00', '06:30', '07:00', '07:30', '08:00', '08:30',
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
  '15:00', '15:30', '16:00', '16:30', '17:00', '17:30',
  '18:00', '18:30', '19:00', '19:30', '20:00', '20:30',
  '21:00', '21:30', '22:00',
];

function toMins(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function addMins(hhmm, delta) {
  const total = toMins(hhmm) + delta;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function SlotSelectionPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { fetchNotifications } = useNotifications();

  const [station, setStation] = useState(null);
  const [slots, setSlots] = useState([]);
  const [bookedWindows, setBookedWindows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(todayISO());
  const [selectedSlotId, setSelectedSlotId] = useState(null);
  const [startTime, setStartTime] = useState('10:00');
  const [durationMins, setDurationMins] = useState(60);
  const [vehicleType, setVehicleType] = useState(
    user?.vehicle_type === 'two_wheeler' ? 'two_wheeler' : 'car'
  );
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api(`/stations/${id}`)
      .then((d) => setStation(d.station))
      .catch(() => {});
  }, [id]);

  useEffect(() => {
    setLoading(true);
    api(`/stations/${id}/availability?date=${date}`)
      .then((d) => {
        setSlots(d.slots || []);
        setBookedWindows(d.booked_windows || []);
        setSelectedSlotId((prev) => {
          if (prev && d.slots.some((s) => s.id === prev && s.status !== 'maintenance')) {
            return prev;
          }
          const firstOpen = d.slots.find((s) => s.status !== 'maintenance');
          return firstOpen ? firstOpen.id : null;
        });
      })
      .catch((err) => showToast(err.message || 'Could not load slot schedule.', 'error'))
      .finally(() => setLoading(false));
  }, [id, date, showToast]);

  const selectedSlot = useMemo(
    () => slots.find((s) => s.id === selectedSlotId) || null,
    [slots, selectedSlotId]
  );

  const isTimeBooked = (slotId, candidateStart, dur) => {
    const cs = toMins(candidateStart);
    const ce = cs + dur;
    if (ce > 24 * 60) return true;
    return bookedWindows.some((bw) => {
      if (bw.slot_id !== slotId) return false;
      const bs = toMins(bw.start_time);
      const be = toMins(bw.end_time);
      return cs < be && ce > bs;
    });
  };

  const hasConflict =
    selectedSlot && isTimeBooked(selectedSlot.id, startTime, durationMins);

  const estimate = useMemo(() => {
    if (!selectedSlot) return null;
    const factor = Number(selectedSlot.power_kw) <= 7.4 ? 0.85 : 0.65;
    const kwh = Math.round(Number(selectedSlot.power_kw) * (durationMins / 60) * factor * 100) / 100;
    const rate = Number(selectedSlot.price_per_kwh);
    const subtotal = Math.round(kwh * rate * 100) / 100;
    const gst = Math.round(subtotal * 0.18 * 100) / 100;
    return { kwh, rate, subtotal, gst, total: Math.round((subtotal + gst) * 100) / 100 };
  }, [selectedSlot, durationMins]);

  const handleConfirm = async () => {
    if (!user) {
      navigate('/auth', { state: { from: `/stations/${id}/book` } });
      return;
    }
    if (!selectedSlot) {
      showToast('Please select a charging bay.', 'error');
      return;
    }
    if (hasConflict) {
      showToast('Selected time overlaps an existing booking. Choose another window.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api('/bookings', {
        method: 'POST',
        body: {
          station_id: Number(id),
          slot_id: selectedSlot.id,
          booking_date: date,
          start_time: startTime,
          duration_mins: durationMins,
          vehicle_type: vehicleType,
          vehicle_number: vehicleNumber,
        },
      });
      await fetchNotifications();
      showToast(`Slot reserved! Booking ID: ${res.booking.booking_code}`, 'success');
      navigate(`/bookings/${res.booking.id}/confirm`);
    } catch (err) {
      showToast(err.message || 'Could not reserve slot.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Layout>
      <Link
        to={`/stations/${id}`}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-charcoal-600 hover:text-volt-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to station details
      </Link>

      <div className="mt-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-volt-600">
            Step 1 of 3 · Reserve Slot
          </p>
          <h1 className="mt-0.5 text-2xl font-extrabold text-charcoal-900">
            {station?.name || 'Select Charging Slot'}
          </h1>
          {station && (
            <p className="text-xs text-charcoal-500">
              {station.address}, {station.city} · {formatINR(station.price_per_kwh)}/kWh
            </p>
          )}
        </div>
        <AvailabilityBanner source={station?.data_source || 'simulated'} compact />
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-12">
        {/* Left Selection Steps */}
        <div className="space-y-5 lg:col-span-8">
          {/* 1. Date & Duration */}
          <section className="rounded-2xl border border-charcoal-200 bg-white p-5">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-charcoal-900">
              <Calendar className="h-4 w-4 text-volt-600" />
              1. Date, Vehicle &amp; Duration
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <label className="text-xs">
                <span className="font-semibold text-charcoal-600">Charging Date</span>
                <input
                  type="date"
                  min={todayISO()}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-charcoal-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-volt-500"
                />
              </label>

              <div className="text-xs">
                <span className="font-semibold text-charcoal-600">Vehicle Type</span>
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  {[
                    { val: 'car', label: 'Car', icon: Car },
                    { val: 'two_wheeler', label: '2-Wheeler', icon: Bike },
                  ].map((v) => {
                    const Icon = v.icon;
                    return (
                      <button
                        key={v.val}
                        type="button"
                        onClick={() => setVehicleType(v.val)}
                        className={`flex items-center justify-center gap-1 rounded-xl border py-2.5 text-xs font-bold transition ${
                          vehicleType === v.val
                            ? 'border-volt-500 bg-volt-50 text-volt-700'
                            : 'border-charcoal-200 bg-white text-charcoal-600'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {v.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="text-xs">
                <span className="font-semibold text-charcoal-600">Vehicle No. (Optional)</span>
                <input
                  type="text"
                  maxLength={15}
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                  placeholder="KA 01 EV 4820"
                  className="mt-1 w-full rounded-xl border border-charcoal-200 px-3 py-2.5 text-sm font-semibold uppercase outline-none focus:border-volt-500"
                />
              </label>
            </div>

            <div className="mt-4">
              <span className="text-xs font-semibold text-charcoal-600">Charging Duration</span>
              <div className="mt-1.5 grid grid-cols-4 gap-2">
                {[30, 60, 90, 120].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDurationMins(m)}
                    className={`rounded-xl border py-2 text-xs font-bold tabular-nums transition ${
                      durationMins === m
                        ? 'border-charcoal-900 bg-charcoal-900 text-volt-400'
                        : 'border-charcoal-200 bg-white text-charcoal-700 hover:bg-charcoal-50'
                    }`}
                  >
                    {m === 60 ? '1 hr' : m === 120 ? '2 hrs' : `${m} min`}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* 2. Choose Bay */}
          <section className="rounded-2xl border border-charcoal-200 bg-white p-5">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-charcoal-900">
              <Zap className="h-4 w-4 text-volt-600" />
              2. Select Charging Bay
            </h2>
            {loading ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-20 animate-pulse rounded-xl bg-charcoal-100" />
                ))}
              </div>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {slots.map((sl) => {
                  const disabled = sl.status === 'maintenance';
                  const active = selectedSlotId === sl.id;
                  const bookedCount = bookedWindows.filter((b) => b.slot_id === sl.id).length;
                  return (
                    <button
                      key={sl.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => setSelectedSlotId(sl.id)}
                      className={`rounded-xl border p-3.5 text-left transition ${
                        disabled
                          ? 'cursor-not-allowed border-charcoal-200 bg-charcoal-50 opacity-55'
                          : active
                            ? 'border-volt-500 bg-volt-50/70 ring-2 ring-volt-500/25'
                            : 'border-charcoal-200 bg-white hover:border-volt-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-extrabold text-charcoal-900">
                            Bay {sl.label}
                          </p>
                          <p className="text-xs font-semibold text-charcoal-600">
                            {sl.connector_type} · {sl.power_kw} kW
                          </p>
                        </div>
                        <StatusBadge status={sl.status} />
                      </div>
                      <div className="mt-2.5 flex items-center justify-between text-[11px] text-charcoal-500">
                        <span>{vehicleCategoryLabel(sl.vehicle_category)}</span>
                        <span className="font-bold text-charcoal-800 tabular-nums">
                          {formatINR(sl.price_per_kwh)}/kWh
                          {bookedCount > 0 && ` · ${bookedCount} reserved`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. Choose Start Time */}
          <section className="rounded-2xl border border-charcoal-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-charcoal-900">
                <Clock className="h-4 w-4 text-volt-600" />
                3. Pick Start Time ({date})
              </h2>
              <span className="text-[11px] text-charcoal-500">
                Reserved windows are locked automatically to prevent double booking
              </span>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
              {START_TIMES.map((t) => {
                const blocked = selectedSlot ? isTimeBooked(selectedSlot.id, t, durationMins) : false;
                const active = startTime === t && !blocked;
                return (
                  <button
                    key={t}
                    type="button"
                    disabled={blocked}
                    onClick={() => setStartTime(t)}
                    className={`rounded-lg border py-2 text-xs font-bold tabular-nums transition ${
                      blocked
                        ? 'cursor-not-allowed border-charcoal-200 bg-charcoal-100 text-charcoal-400 line-through'
                        : active
                          ? 'border-volt-500 bg-volt-500 text-white shadow-sm'
                          : 'border-charcoal-200 bg-white text-charcoal-700 hover:border-volt-400 hover:bg-volt-50'
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Sticky Summary */}
        <div className="lg:col-span-4">
          <div className="rounded-2xl border border-charcoal-200 bg-white p-5 shadow-sm lg:sticky lg:top-20">
            <h3 className="text-base font-extrabold text-charcoal-900">Booking Summary</h3>
            <p className="mt-0.5 text-xs text-charcoal-500">
              {station?.name}
            </p>

            <div className="mt-4 space-y-2.5 rounded-xl bg-charcoal-50 p-3.5 text-xs">
              <div className="flex justify-between">
                <span className="text-charcoal-500">Date</span>
                <span className="font-bold text-charcoal-900">{date}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-charcoal-500">Time Window</span>
                <span className="font-bold text-charcoal-900 tabular-nums">
                  {startTime} – {addMins(startTime, durationMins)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-charcoal-500">Charging Bay</span>
                <span className="font-bold text-charcoal-900">
                  {selectedSlot ? `${selectedSlot.label} (${selectedSlot.connector_type})` : 'None'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-charcoal-500">Peak Power</span>
                <span className="font-bold text-charcoal-900 tabular-nums">
                  {selectedSlot ? `${selectedSlot.power_kw} kW` : '—'}
                </span>
              </div>
            </div>

            {estimate && (
              <div className="mt-4 space-y-2 border-t border-charcoal-100 pt-4 text-xs">
                <div className="flex justify-between text-charcoal-600">
                  <span>Est. Energy ({estimate.kwh} kWh × {formatINR(estimate.rate)})</span>
                  <span className="tabular-nums font-semibold">{formatINR(estimate.subtotal)}</span>
                </div>
                <div className="flex justify-between text-charcoal-600">
                  <span>GST (18%)</span>
                  <span className="tabular-nums font-semibold">{formatINR(estimate.gst)}</span>
                </div>
                <div className="flex justify-between border-t border-charcoal-200 pt-2.5 text-base font-extrabold text-charcoal-900">
                  <span>Estimated Total</span>
                  <span className="tabular-nums text-volt-700">{formatINR(estimate.total)}</span>
                </div>
              </div>
            )}

            {hasConflict && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                This bay already has a booking overlapping {startTime}–{addMins(startTime, durationMins)}.
              </div>
            )}

            <button
              onClick={handleConfirm}
              disabled={submitting || !selectedSlot || hasConflict}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-volt-500 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-volt-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'Reserving Bay…' : user ? 'Reserve & Continue' : 'Sign In to Reserve'}
              <ArrowRight className="h-4 w-4" />
            </button>

            <p className="mt-3 flex items-center justify-center gap-1 text-[11px] text-charcoal-500">
              <CheckCircle2 className="h-3.5 w-3.5 text-volt-600" />
              Instant booking ID &amp; free cancellation before session
            </p>
          </div>
        </div>
      </div>
    </Layout>
  );
}
