import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Smartphone,
  CreditCard,
  Landmark,
  Wallet,
  ShieldCheck,
  Lock,
  CheckCircle2,
  Receipt,
  Info,
} from 'lucide-react';
import { Layout } from '../components/Layout.jsx';
import { ReceiptModal } from '../components/ReceiptModal.jsx';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';
import { formatINR, formatDate } from '../lib/format.js';

const METHODS = [
  { id: 'upi', label: 'UPI', desc: 'GPay, PhonePe, Paytm, BHIM', icon: Smartphone },
  { id: 'card', label: 'Card', desc: 'Visa, Mastercard, RuPay', icon: CreditCard },
  { id: 'netbanking', label: 'Net Banking', desc: 'HDFC, ICICI, SBI, Axis', icon: Landmark },
  { id: 'wallet', label: 'Wallets', desc: 'PhonePe, Amazon Pay, Paytm', icon: Wallet },
];

export function PaymentPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { fetchNotifications } = useNotifications();

  const [booking, setBooking] = useState(null);
  const [payConfig, setPayConfig] = useState({ is_sandbox: true, note: '' });
  const [loading, setLoading] = useState(true);
  const [method, setMethod] = useState('upi');
  const [upiId, setUpiId] = useState('driver@okaxis');
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [cardHolder, setCardHolder] = useState('');
  const [cardExpiry, setCardExpiry] = useState('12/28');
  const [cardCvv, setCardCvv] = useState('123');
  const [bank, setBank] = useState('HDFC Bank');
  const [wallet, setWallet] = useState('PhonePe Wallet');
  const [processing, setProcessing] = useState(false);
  const [successReceipt, setSuccessReceipt] = useState(null);

  useEffect(() => {
    Promise.all([api(`/bookings/${bookingId}`), api('/payments/config')])
      .then(([bk, cfg]) => {
        setBooking(bk.booking);
        setPayConfig(cfg);
      })
      .catch((err) => showToast(err.message || 'Could not load payment details.', 'error'))
      .finally(() => setLoading(false));
  }, [bookingId, showToast]);

  const handlePay = async (e) => {
    e.preventDefault();
    if (!booking) return;
    setProcessing(true);
    try {
      const details =
        method === 'upi'
          ? { upiId }
          : method === 'card'
            ? { cardNumber, cardHolder, cardExpiry, cardCvv }
            : method === 'netbanking'
              ? { bank }
              : { wallet };

      const res = await api('/payments/process', {
        method: 'POST',
        body: {
          booking_id: booking.id,
          method,
          details,
        },
      });
      await fetchNotifications();
      const fullReceipt = await api(`/payments/receipt/${res.payment.receipt_code}`);
      setSuccessReceipt(fullReceipt.receipt);
      setBooking((prev) => ({
        ...prev,
        status: 'confirmed',
        receipt_code: res.payment.receipt_code,
      }));
      showToast('Payment successful! Booking confirmed & receipt generated.', 'success');
    } catch (err) {
      showToast(err.message || 'Payment failed.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="mx-auto max-w-4xl h-80 animate-pulse rounded-3xl border border-charcoal-200 bg-white" />
      </Layout>
    );
  }

  if (!booking) {
    return (
      <Layout>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center">
          <p className="text-sm font-bold text-rose-800">Booking not found</p>
          <Link to="/bookings" className="mt-4 inline-block rounded-xl bg-charcoal-900 px-4 py-2 text-xs font-bold text-white">
            My Bookings
          </Link>
        </div>
      </Layout>
    );
  }

  const alreadyPaid = booking.status === 'confirmed' || booking.status === 'completed';

  return (
    <Layout>
      <Link
        to={`/bookings/${booking.id}/confirm`}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-charcoal-600 hover:text-volt-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to booking summary
      </Link>

      <div className="mt-3">
        <p className="text-xs font-bold uppercase tracking-wider text-volt-600">
          Step 3 of 3 · Checkout
        </p>
        <h1 className="mt-0.5 text-2xl font-extrabold text-charcoal-900">
          Payment for {booking.booking_code}
        </h1>
      </div>

      {payConfig.is_sandbox && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <strong>Razorpay Sandbox (Simulated Payment Mode):</strong> Live Razorpay keys are not
            configured in this environment. Use the pre-filled test values — no real money will be
            charged, and a real demo receipt will be saved in SQLite.
          </div>
        </div>
      )}

      <div className="mt-5 grid gap-6 lg:grid-cols-12">
        {/* Payment Form */}
        <div className="lg:col-span-7">
          {alreadyPaid ? (
            <div className="rounded-3xl border border-volt-200 bg-white p-8 text-center shadow-sm">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-volt-50 text-volt-600">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h2 className="mt-4 text-xl font-extrabold text-charcoal-900">Payment Completed</h2>
              <p className="mt-1 text-sm text-charcoal-500">
                Your slot at {booking.station_name} is confirmed!
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {booking.receipt_code && (
                  <button
                    onClick={async () => {
                      const r = await api(`/payments/receipt/${booking.receipt_code}`);
                      setSuccessReceipt(r.receipt);
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-charcoal-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-charcoal-800"
                  >
                    <Receipt className="h-4 w-4 text-volt-400" />
                    View Receipt
                  </button>
                )}
                <button
                  onClick={() => navigate('/bookings')}
                  className="rounded-xl bg-volt-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-volt-600"
                >
                  Go to My Bookings
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handlePay}
              className="rounded-3xl border border-charcoal-200 bg-white p-6 shadow-sm"
            >
              <h2 className="text-sm font-extrabold text-charcoal-900">Choose Payment Method</h2>
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {METHODS.map((m) => {
                  const Icon = m.icon;
                  const active = method === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMethod(m.id)}
                      className={`rounded-xl border p-3 text-left transition ${
                        active
                          ? 'border-volt-500 bg-volt-50 ring-2 ring-volt-500/20'
                          : 'border-charcoal-200 bg-white hover:border-volt-300'
                      }`}
                    >
                      <Icon className={`h-5 w-5 ${active ? 'text-volt-600' : 'text-charcoal-500'}`} />
                      <p className="mt-2 text-xs font-extrabold text-charcoal-900">{m.label}</p>
                      <p className="text-[10px] text-charcoal-500">{m.desc}</p>
                    </button>
                  );
                })}
              </div>

              {/* Method-specific fields */}
              <div className="mt-5 rounded-2xl bg-charcoal-50 p-4">
                {method === 'upi' && (
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-charcoal-700">UPI ID</label>
                    <input
                      type="text"
                      required
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="yourname@okaxis"
                      className="w-full rounded-xl border border-charcoal-200 bg-white px-3.5 py-2.5 text-sm font-medium outline-none focus:border-volt-500"
                    />
                    <p className="text-[11px] text-charcoal-500">
                      Accepts GPay, PhonePe, Paytm, Amazon Pay UPI, or any BHIM UPI handle.
                    </p>
                  </div>
                )}

                {method === 'card' && (
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs font-bold text-charcoal-700">Card Number</label>
                      <input
                        type="text"
                        required
                        value={cardNumber}
                        onChange={(e) => setCardNumber(e.target.value)}
                        placeholder="4242 4242 4242 4242"
                        className="mt-1 w-full rounded-xl border border-charcoal-200 bg-white px-3.5 py-2.5 text-sm font-semibold tabular-nums outline-none focus:border-volt-500"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="col-span-1">
                        <label className="text-xs font-bold text-charcoal-700">Expiry</label>
                        <input
                          type="text"
                          required
                          value={cardExpiry}
                          onChange={(e) => setCardExpiry(e.target.value)}
                          placeholder="MM/YY"
                          className="mt-1 w-full rounded-xl border border-charcoal-200 bg-white px-3 py-2 text-sm tabular-nums outline-none focus:border-volt-500"
                        />
                      </div>
                      <div className="col-span-1">
                        <label className="text-xs font-bold text-charcoal-700">CVV</label>
                        <input
                          type="password"
                          required
                          maxLength={4}
                          value={cardCvv}
                          onChange={(e) => setCardCvv(e.target.value)}
                          placeholder="123"
                          className="mt-1 w-full rounded-xl border border-charcoal-200 bg-white px-3 py-2 text-sm tabular-nums outline-none focus:border-volt-500"
                        />
                      </div>
                      <div className="col-span-1">
                        <label className="text-xs font-bold text-charcoal-700">Name</label>
                        <input
                          type="text"
                          value={cardHolder}
                          onChange={(e) => setCardHolder(e.target.value)}
                          placeholder="Cardholder"
                          className="mt-1 w-full rounded-xl border border-charcoal-200 bg-white px-3 py-2 text-sm outline-none focus:border-volt-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {method === 'netbanking' && (
                  <div>
                    <label className="text-xs font-bold text-charcoal-700">Select Bank</label>
                    <select
                      value={bank}
                      onChange={(e) => setBank(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-charcoal-200 bg-white px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-volt-500"
                    >
                      <option>HDFC Bank</option>
                      <option>ICICI Bank</option>
                      <option>State Bank of India (SBI)</option>
                      <option>Axis Bank</option>
                      <option>Kotak Mahindra Bank</option>
                    </select>
                  </div>
                )}

                {method === 'wallet' && (
                  <div>
                    <label className="text-xs font-bold text-charcoal-700">Select Wallet</label>
                    <select
                      value={wallet}
                      onChange={(e) => setWallet(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-charcoal-200 bg-white px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-volt-500"
                    >
                      <option>PhonePe Wallet</option>
                      <option>Paytm Wallet</option>
                      <option>Amazon Pay</option>
                      <option>Mobikwik</option>
                    </select>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={processing}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-volt-500 py-3.5 text-sm font-extrabold text-white shadow transition hover:bg-volt-600 disabled:opacity-60"
              >
                <Lock className="h-4 w-4" />
                {processing
                  ? 'Processing Payment…'
                  : `Pay ${formatINR(booking.estimated_cost)}${payConfig.is_sandbox ? ' (Sandbox)' : ''}`}
              </button>

              <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-charcoal-500">
                <ShieldCheck className="h-3.5 w-3.5 text-volt-600" />
                Secured checkout · Instant GST receipt generated after confirmation
              </p>
            </form>
          )}
        </div>

        {/* Order Breakdown */}
        <div className="lg:col-span-5">
          <div className="rounded-3xl border border-charcoal-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-extrabold text-charcoal-900">Order Summary</h3>
            <div className="mt-3 rounded-xl bg-charcoal-50 p-3.5 text-xs space-y-1.5">
              <p className="font-bold text-charcoal-900">{booking.station_name}</p>
              <p className="text-charcoal-500">{booking.station_city}</p>
              <p className="pt-1 font-semibold text-charcoal-700">
                {formatDate(booking.booking_date)} · {booking.start_time}–{booking.end_time}
              </p>
              <p className="text-charcoal-600">
                Bay {booking.slot_label} · {booking.connector_type} ({booking.power_kw} kW)
              </p>
            </div>
            <div className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between text-charcoal-600">
                <span>Est. Energy ({Number(booking.estimated_kwh).toFixed(2)} kWh)</span>
                <span className="tabular-nums font-semibold">{formatINR(booking.subtotal)}</span>
              </div>
              <div className="flex justify-between text-charcoal-600">
                <span>GST (18%)</span>
                <span className="tabular-nums font-semibold">{formatINR(booking.gst_amount)}</span>
              </div>
              <div className="flex justify-between border-t border-charcoal-200 pt-2.5 text-lg font-extrabold text-charcoal-900">
                <span>Total Payable</span>
                <span className="tabular-nums text-volt-700">
                  {formatINR(booking.estimated_cost)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <ReceiptModal
        open={Boolean(successReceipt)}
        onClose={() => setSuccessReceipt(null)}
        receipt={successReceipt}
      />
    </Layout>
  );
}
