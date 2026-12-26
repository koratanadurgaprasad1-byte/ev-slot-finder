import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  MapPin,
  Zap,
  CreditCard,
  XCircle,
  Navigation,
  Receipt,
  CalendarClock,
} from 'lucide-react';
import { Layout } from '../components/Layout.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { ReceiptModal } from '../components/ReceiptModal.jsx';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';
import { formatINR, formatDate, getGoogleMapsDirectionsUrl } from '../lib/format.js';

export function BookingConfirmPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { fetchNotifications } = useNotifications();

  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [receipt, setReceipt] = useState(null);

  useEffect(() => {
    setLoading(true);
    api(`/bookings/${bookingId}`)
      .then((d) => setBooking(d.booking))
      .catch((err) => showToast(err.message || 'Booking not found.', 'error'))
      .finally(() => setLoading(false));
  }, [bookingId, showToast]);

  const handleCancel = async () => {
    if (!window.confirm('Are you sure you want to cancel this charging slot booking?')) return;
    setCancelling(true);
    try {
      const res = await api(`/bookings/${booking.id}/cancel`, { method: 'POST' });
      setBooking(res.booking);
      await fetchNotifications();
      showToast('Booking cancelled and slot released.', 'info');
    } catch (err) {
      showToast(err.message || 'Could not cancel booking.', 'error');
    } finally {
      setCancelling(false);
    }
  };

  const openReceipt = async () => {
    if (!booking?.receipt_code) return;
    try {
      const res = await api(`/payments/receipt/${booking.receipt_code}`);
      setReceipt(res.receipt);
    } catch (err) {
      showToast(err.message || 'Could not load receipt.', 'error');
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="mx-auto max-w-2xl h-80 animate-pulse rounded-3xl border border-charcoal-200 bg-white" />
      </Layout>
    );
  }

  if (!booking) {
    return (
      <Layout>
        <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center">
          <p className="text-sm font-bold text-rose-800">Booking not found</p>
          <Link to="/bookings" className="mt-4 inline-block rounded-xl bg-charcoal-900 px-4 py-2 text-xs font-bold text-white">
            Go to My Bookings
          </Link>
        </div>
      </Layout>
    );
  }

  const isPending = booking.status === 'pending_payment';
  const isConfirmed = booking.status === 'confirmed';
  const isCancelled = booking.status === 'cancelled';

  return (
    <Layout>
      <div className="mx-auto max-w-2xl">
        <div className="overflow-hidden rounded-3xl border border-charcoal-200 bg-white shadow-card">
          {/* Status Banner */}
          <div
            className={`px-6 py-7 text-center text-white ${
              isCancelled
                ? 'bg-rose-600'
                : isPending
                  ? 'bg-charcoal-900'
                  : 'bg-gradient-to-br from-charcoal-900 to-volt-800'
            }`}
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
              {isCancelled ? (
                <XCircle className="h-8 w-8 text-white" />
              ) : isPending ? (
                <Clock className="h-8 w-8 text-amber-300" />
              ) : (
                <CheckCircle2 className="h-8 w-8 text-volt-300" />
              )}
            </div>
            <p className="mt-3 text-xs font-bold uppercase tracking-widest text-white/75">
              {isPending ? 'Step 2 of 3 · Slot Held' : isCancelled ? 'Booking Cancelled' : 'Confirmed Reservation'}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold">
              {isPending
                ? 'Complete Payment to Confirm'
                : isCancelled
                  ? 'Your booking was cancelled'
                  : 'Your charging slot is confirmed!'}
            </h1>
            <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-sm font-extrabold tracking-wide tabular-nums">
              Booking ID: {booking.booking_code}
            </div>
          </div>

          {/* Body */}
          <div className="space-y-5 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-charcoal-100 pb-4">
              <div>
                <h2 className="text-lg font-extrabold text-charcoal-900">{booking.station_name}</h2>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-charcoal-500">
                  <MapPin className="h-3.5 w-3.5 text-volt-600" />
                  {booking.station_address}, {booking.station_city}
                </p>
              </div>
              <StatusBadge status={booking.status} />
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-charcoal-50 p-4 text-xs sm:grid-cols-3">
              <div>
                <p className="text-charcoal-500">Date</p>
                <p className="mt-0.5 font-bold text-charcoal-900">{formatDate(booking.booking_date)}</p>
              </div>
              <div>
                <p className="text-charcoal-500">Time Slot</p>
                <p className="mt-0.5 font-bold text-charcoal-900 tabular-nums">
                  {booking.start_time} – {booking.end_time}
                </p>
              </div>
              <div>
                <p className="text-charcoal-500">Bay &amp; Power</p>
                <p className="mt-0.5 font-bold text-charcoal-900">
                  Bay {booking.slot_label} · {booking.power_kw} kW
                </p>
              </div>
              <div>
                <p className="text-charcoal-500">Connector</p>
                <p className="mt-0.5 font-bold text-charcoal-900">{booking.connector_type}</p>
              </div>
              <div>
                <p className="text-charcoal-500">Est. Energy</p>
                <p className="mt-0.5 font-bold text-charcoal-900 tabular-nums">
                  {Number(booking.estimated_kwh).toFixed(2)} kWh
                </p>
              </div>
              <div>
                <p className="text-charcoal-500">Vehicle No.</p>
                <p className="mt-0.5 font-bold text-charcoal-900">
                  {booking.vehicle_number || 'Not specified'}
                </p>
              </div>
            </div>

            {/* Cost Summary */}
            <div className="space-y-1.5 rounded-2xl border border-charcoal-200 p-4 text-xs">
              <div className="flex justify-between text-charcoal-600">
                <span>Estimated Energy Charge</span>
                <span className="tabular-nums font-semibold">{formatINR(booking.subtotal)}</span>
              </div>
              <div className="flex justify-between text-charcoal-600">
                <span>GST (18%)</span>
                <span className="tabular-nums font-semibold">{formatINR(booking.gst_amount)}</span>
              </div>
              <div className="flex justify-between border-t border-charcoal-100 pt-2 text-base font-extrabold text-charcoal-900">
                <span>{isPending ? 'Amount Payable' : 'Total Amount'}</span>
                <span className="tabular-nums text-volt-700">{formatINR(booking.estimated_cost)}</span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col gap-2.5 sm:flex-row">
              {isPending && (
                <button
                  onClick={() => navigate(`/bookings/${booking.id}/pay`)}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-volt-500 px-5 py-3 text-sm font-extrabold text-white shadow hover:bg-volt-600"
                >
                  <CreditCard className="h-4 w-4" />
                  Proceed to Payment ({formatINR(booking.estimated_cost)})
                </button>
              )}

              {booking.receipt_code && (
                <button
                  onClick={openReceipt}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-charcoal-900 px-5 py-3 text-sm font-bold text-white hover:bg-charcoal-800"
                >
                  <Receipt className="h-4 w-4 text-volt-400" />
                  View Payment Receipt
                </button>
              )}

              <a
                href={getGoogleMapsDirectionsUrl(booking.station_lat, booking.station_lng)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 rounded-xl border border-charcoal-200 px-4 py-3 text-sm font-bold text-charcoal-700 hover:bg-charcoal-50"
              >
                <Navigation className="h-4 w-4 text-volt-600" />
                Directions
              </a>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-charcoal-100 pt-4 text-xs">
              <Link
                to="/bookings"
                className="inline-flex items-center gap-1.5 font-semibold text-charcoal-600 hover:text-volt-700"
              >
                <CalendarClock className="h-4 w-4" />
                All My Bookings
              </Link>
              {(isPending || isConfirmed) && (
                <button
                  onClick={handleCancel}
                  disabled={cancelling}
                  className="inline-flex items-center gap-1 font-semibold text-rose-600 hover:underline disabled:opacity-50"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  {cancelling ? 'Cancelling…' : 'Cancel Booking'}
                </button>
              )}
            </div>
          </div>
        </div>

        <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-charcoal-500">
          <Zap className="h-3.5 w-3.5 text-volt-600" />
          Slot availability and payments operate in transparent demo/sandbox mode where live APIs are unset.
        </p>
      </div>

      <ReceiptModal open={Boolean(receipt)} onClose={() => setReceipt(null)} receipt={receipt} />
    </Layout>
  );
}
