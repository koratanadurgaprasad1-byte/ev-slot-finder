import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  MapPin,
  Receipt,
  Navigation,
  XCircle,
  CreditCard,
  Zap,
} from 'lucide-react';
import { Layout } from '../components/Layout.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { ReceiptModal } from '../components/ReceiptModal.jsx';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';
import { formatINR, formatDate, getGoogleMapsDirectionsUrl } from '../lib/format.js';

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'upcoming', label: 'Upcoming & Active' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
];

export function MyBookingsPage() {
  const { showToast } = useToast();
  const { fetchNotifications } = useNotifications();

  const [tab, setTab] = useState('all');
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [receipt, setReceipt] = useState(null);

  const loadBookings = () => {
    setLoading(true);
    api('/bookings')
      .then((d) => setBookings(d.bookings || []))
      .catch((err) => showToast(err.message || 'Could not load bookings.', 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(loadBookings, []);

  const filtered = bookings.filter((b) => {
    if (tab === 'all') return true;
    if (tab === 'upcoming') return b.status === 'confirmed' || b.status === 'pending_payment';
    return b.status === tab;
  });

  const handleCancel = async (b) => {
    if (!window.confirm(`Cancel booking ${b.booking_code} at ${b.station_name}?`)) return;
    try {
      await api(`/bookings/${b.id}/cancel`, { method: 'POST' });
      await fetchNotifications();
      showToast(`Booking ${b.booking_code} cancelled.`, 'info');
      loadBookings();
    } catch (err) {
      showToast(err.message || 'Could not cancel booking.', 'error');
    }
  };

  const openReceipt = async (receiptCode) => {
    try {
      const res = await api(`/payments/receipt/${receiptCode}`);
      setReceipt(res.receipt);
    } catch (err) {
      showToast(err.message || 'Could not fetch receipt.', 'error');
    }
  };

  return (
    <Layout>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-charcoal-900">My Bookings</h1>
          <p className="text-xs text-charcoal-500">
            Track upcoming sessions, view ₹ receipts, or cancel to release your bay.
          </p>
        </div>
        <Link
          to="/map"
          className="inline-flex items-center gap-1.5 rounded-xl bg-volt-500 px-4 py-2.5 text-xs font-bold text-white hover:bg-volt-600"
        >
          <Zap className="h-4 w-4" />
          New Booking
        </Link>
      </div>

      {/* Tabs */}
      <div className="mt-5 flex gap-1.5 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === t.id
                ? 'bg-charcoal-900 text-white'
                : 'border border-charcoal-200 bg-white text-charcoal-600 hover:bg-charcoal-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-4 space-y-3">
        {loading ? (
          [1, 2, 3].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl border border-charcoal-200 bg-white" />
          ))
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-charcoal-200 bg-white p-10 text-center">
            <CalendarClock className="mx-auto h-10 w-10 text-charcoal-300" />
            <p className="mt-3 text-sm font-bold text-charcoal-900">No bookings in this view</p>
            <p className="mt-1 text-xs text-charcoal-500">
              Explore nearby EV stations to reserve your next charging slot.
            </p>
            <Link
              to="/map"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-volt-500 px-4 py-2 text-xs font-bold text-white hover:bg-volt-600"
            >
              Find Chargers
            </Link>
          </div>
        ) : (
          filtered.map((b) => (
            <div
              key={b.id}
              className="rounded-2xl border border-charcoal-200 bg-white p-5 transition hover:border-volt-300 hover:shadow-card"
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/bookings/${b.id}/confirm`}
                      className="text-xs font-extrabold text-charcoal-900 hover:text-volt-700"
                    >
                      {b.booking_code}
                    </Link>
                    <StatusBadge status={b.status} />
                    {b.payment_status && (
                      <StatusBadge
                        status={b.payment_status}
                        label={
                          b.payment_status === 'success'
                            ? `Paid (${b.payment_method?.toUpperCase()})`
                            : b.payment_status === 'refunded'
                              ? 'Refunded'
                              : b.payment_status
                        }
                      />
                    )}
                  </div>
                  <h3 className="mt-2 text-base font-extrabold text-charcoal-900">
                    {b.station_name}
                  </h3>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-charcoal-500">
                    <MapPin className="h-3.5 w-3.5 text-charcoal-400" />
                    {b.station_area}, {b.station_city}
                  </p>
                  <p className="mt-2 text-xs font-semibold text-charcoal-700">
                    {formatDate(b.booking_date)} · {b.start_time}–{b.end_time} · Bay {b.slot_label} ({b.connector_type}, {b.power_kw} kW)
                  </p>
                </div>

                <div className="shrink-0 sm:text-right">
                  <p className="tabular-nums text-xl font-extrabold text-charcoal-900">
                    {formatINR(b.estimated_cost)}
                  </p>
                  <p className="text-[11px] text-charcoal-500 tabular-nums">
                    Est. {Number(b.estimated_kwh).toFixed(1)} kWh incl. GST
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-charcoal-100 pt-3">
                {b.status === 'pending_payment' && (
                  <Link
                    to={`/bookings/${b.id}/pay`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-volt-500 px-3.5 py-2 text-xs font-bold text-white hover:bg-volt-600"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    Pay Now
                  </Link>
                )}
                {b.receipt_code && (
                  <button
                    onClick={() => openReceipt(b.receipt_code)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-charcoal-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-charcoal-800"
                  >
                    <Receipt className="h-3.5 w-3.5 text-volt-400" />
                    Receipt
                  </button>
                )}
                <a
                  href={getGoogleMapsDirectionsUrl(b.station_lat, b.station_lng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-charcoal-200 px-3.5 py-2 text-xs font-semibold text-charcoal-700 hover:bg-charcoal-50"
                >
                  <Navigation className="h-3.5 w-3.5 text-volt-600" />
                  Directions
                </a>
                <Link
                  to={`/bookings/${b.id}/confirm`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-charcoal-200 px-3.5 py-2 text-xs font-semibold text-charcoal-700 hover:bg-charcoal-50"
                >
                  Details
                </Link>
                {(b.status === 'pending_payment' || b.status === 'confirmed') && (
                  <button
                    onClick={() => handleCancel(b)}
                    className="ml-auto inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Cancel
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <ReceiptModal open={Boolean(receipt)} onClose={() => setReceipt(null)} receipt={receipt} />
    </Layout>
  );
}
