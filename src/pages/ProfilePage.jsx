import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  User,
  CreditCard,
  Bell,
  LogOut,
  Save,
  Receipt,
  CheckCheck,
} from 'lucide-react';
import { Layout } from '../components/Layout.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { ReceiptModal } from '../components/ReceiptModal.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';
import { formatINR, formatDate, formatDateTime } from '../lib/format.js';

export function ProfilePage() {
  const { user, updateProfile, logout } = useAuth();
  const { notifications, unreadCount, markRead, markAllRead, fetchNotifications } =
    useNotifications();
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();

  const [tab, setTab] = useState(params.get('tab') || 'profile');
  const [payments, setPayments] = useState([]);
  const [receipt, setReceipt] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: user?.name || '',
    mobile: user?.mobile || '',
    vehicle_type: user?.vehicle_type || 'car',
    vehicle_model: user?.vehicle_model || '',
    connector_preference: user?.connector_preference || 'CCS2',
    notify_reminders: user?.notify_reminders ?? true,
    notify_availability: user?.notify_availability ?? true,
  });

  useEffect(() => {
    if (user) {
      setForm({
        name: user.name,
        mobile: user.mobile,
        vehicle_type: user.vehicle_type,
        vehicle_model: user.vehicle_model || '',
        connector_preference: user.connector_preference || 'CCS2',
        notify_reminders: user.notify_reminders,
        notify_availability: user.notify_availability,
      });
    }
  }, [user]);

  useEffect(() => {
    const t = params.get('tab');
    if (t && ['profile', 'payments', 'notifications'].includes(t)) setTab(t);
  }, [params]);

  useEffect(() => {
    if (tab === 'payments') {
      api('/payments/history')
        .then((d) => setPayments(d.payments || []))
        .catch(() => {});
    } else if (tab === 'notifications') {
      fetchNotifications();
    }
  }, [tab, fetchNotifications]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile(form);
      showToast('Profile preferences updated!', 'success');
    } catch (err) {
      showToast(err.message || 'Could not update profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const switchTab = (next) => {
    setTab(next);
    setParams({ tab: next });
  };

  const openReceipt = async (receiptCode) => {
    try {
      const r = await api(`/payments/receipt/${receiptCode}`);
      setReceipt(r.receipt);
    } catch (err) {
      showToast(err.message || 'Could not open receipt.', 'error');
    }
  };

  return (
    <Layout>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-charcoal-900 text-xl font-extrabold text-volt-400 shadow">
            {user?.name?.[0]?.toUpperCase() || 'U'}
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-charcoal-900">{user?.name}</h1>
            <p className="text-xs text-charcoal-500">
              {user?.email} · +91 {user?.mobile} ·{' '}
              <span className="font-semibold capitalize text-volt-700">{user?.role}</span>
            </p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex gap-1.5 border-b border-charcoal-200 pb-2">
        {[
          { id: 'profile', label: 'Profile & EV', icon: User },
          { id: 'payments', label: 'Payment History', icon: CreditCard },
          {
            id: 'notifications',
            label: `Notifications${unreadCount ? ` (${unreadCount})` : ''}`,
            icon: Bell,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => switchTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                tab === item.id
                  ? 'bg-charcoal-900 text-white'
                  : 'text-charcoal-600 hover:bg-charcoal-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Profile Tab */}
      {tab === 'profile' && (
        <form
          onSubmit={handleSave}
          className="mt-5 max-w-2xl space-y-5 rounded-3xl border border-charcoal-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-base font-extrabold text-charcoal-900">Account &amp; EV Details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs">
              <span className="font-semibold text-charcoal-600">Full Name</span>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-charcoal-200 px-3.5 py-2.5 text-sm font-medium outline-none focus:border-volt-500"
              />
            </label>
            <label className="text-xs">
              <span className="font-semibold text-charcoal-600">Mobile Number</span>
              <input
                type="tel"
                required
                maxLength={10}
                value={form.mobile}
                onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-charcoal-200 px-3.5 py-2.5 text-sm font-medium tabular-nums outline-none focus:border-volt-500"
              />
            </label>
            <label className="text-xs">
              <span className="font-semibold text-charcoal-600">EV Category</span>
              <select
                value={form.vehicle_type}
                onChange={(e) => setForm((p) => ({ ...p, vehicle_type: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-charcoal-200 bg-white px-3.5 py-2.5 text-sm font-medium outline-none focus:border-volt-500"
              >
                <option value="car">EV Car</option>
                <option value="two_wheeler">Electric Two-Wheeler</option>
                <option value="both">Both Car &amp; 2-Wheeler</option>
              </select>
            </label>
            <label className="text-xs">
              <span className="font-semibold text-charcoal-600">Preferred Connector</span>
              <select
                value={form.connector_preference}
                onChange={(e) => setForm((p) => ({ ...p, connector_preference: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-charcoal-200 bg-white px-3.5 py-2.5 text-sm font-medium outline-none focus:border-volt-500"
              >
                <option>CCS2</option>
                <option>Type 2 AC</option>
                <option>CHAdeMO</option>
                <option>Bharat DC001</option>
                <option>Bharat AC001</option>
                <option>Ather / 2W Fast</option>
              </select>
            </label>
            <label className="text-xs sm:col-span-2">
              <span className="font-semibold text-charcoal-600">Vehicle Model</span>
              <input
                type="text"
                value={form.vehicle_model}
                onChange={(e) => setForm((p) => ({ ...p, vehicle_model: e.target.value }))}
                placeholder="e.g. Tata Nexon EV / Ola S1 Pro / Ather 450X"
                className="mt-1 w-full rounded-xl border border-charcoal-200 px-3.5 py-2.5 text-sm font-medium outline-none focus:border-volt-500"
              />
            </label>
          </div>

          <div className="space-y-2.5 border-t border-charcoal-100 pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-charcoal-500">
              Notification Preferences
            </h3>
            <label className="flex cursor-pointer items-center justify-between rounded-xl bg-charcoal-50 px-4 py-3 text-xs">
              <div>
                <p className="font-bold text-charcoal-900">Booking Reminders</p>
                <p className="text-charcoal-500">Alerts for confirmations, upcoming sessions &amp; cancellations</p>
              </div>
              <input
                type="checkbox"
                checked={form.notify_reminders}
                onChange={(e) => setForm((p) => ({ ...p, notify_reminders: e.target.checked }))}
                className="h-4 w-4 accent-volt-500"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-xl bg-charcoal-50 px-4 py-3 text-xs">
              <div>
                <p className="font-bold text-charcoal-900">Slot Availability Alerts</p>
                <p className="text-charcoal-500">Get notified when bays open up at stations you&apos;ve visited</p>
              </div>
              <input
                type="checkbox"
                checked={form.notify_availability}
                onChange={(e) => setForm((p) => ({ ...p, notify_availability: e.target.checked }))}
                className="h-4 w-4 accent-volt-500"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-volt-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-volt-600 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </form>
      )}

      {/* Payment History Tab */}
      {tab === 'payments' && (
        <div className="mt-5 overflow-hidden rounded-3xl border border-charcoal-200 bg-white shadow-sm">
          <div className="border-b border-charcoal-100 px-5 py-4">
            <h2 className="text-base font-extrabold text-charcoal-900">Payment History</h2>
            <p className="text-xs text-charcoal-500">
              View &amp; print receipts for all charging transactions (Sandbox &amp; Live).
            </p>
          </div>
          {payments.length === 0 ? (
            <div className="p-8 text-center text-xs text-charcoal-500">No payments yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-charcoal-50 text-[11px] uppercase text-charcoal-500">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3 font-bold">Receipt</th>
                    <th className="whitespace-nowrap px-4 py-3 font-bold">Station &amp; Slot</th>
                    <th className="whitespace-nowrap px-4 py-3 font-bold">Method</th>
                    <th className="whitespace-nowrap px-4 py-3 font-bold">Status</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right font-bold">Amount</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right font-bold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal-100">
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-charcoal-50/70">
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <p className="font-bold text-charcoal-900">{p.receipt_code}</p>
                        <p className="text-[11px] text-charcoal-500">{formatDateTime(p.created_at)}</p>
                      </td>
                      <td className="min-w-[190px] px-4 py-3.5">
                        <p className="font-semibold text-charcoal-900">{p.station_name}</p>
                        <p className="text-[11px] text-charcoal-500">
                          {p.booking_code} · {formatDate(p.booking_date)} {p.start_time}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 uppercase font-semibold text-charcoal-700">
                        {p.method}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-sm font-extrabold text-charcoal-900">
                        {formatINR(p.amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <button
                          onClick={() => openReceipt(p.receipt_code)}
                          className="inline-flex items-center gap-1 rounded-lg border border-charcoal-200 px-2.5 py-1.5 font-semibold text-charcoal-700 hover:bg-charcoal-100"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          Receipt
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Notifications Tab */}
      {tab === 'notifications' && (
        <div className="mt-5 overflow-hidden rounded-3xl border border-charcoal-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-charcoal-100 px-5 py-4">
            <div>
              <h2 className="text-base font-extrabold text-charcoal-900">All Notifications</h2>
              <p className="text-xs text-charcoal-500">
                {unreadCount} unread alert{unreadCount === 1 ? '' : 's'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                className="inline-flex items-center gap-1 rounded-xl bg-volt-50 px-3 py-1.5 text-xs font-bold text-volt-700 hover:bg-volt-100"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>
          <div className="divide-y divide-charcoal-100">
            {notifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-charcoal-500">No notifications yet.</div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => !n.is_read && markRead(n.id)}
                  className={`flex cursor-pointer items-start justify-between gap-4 px-5 py-4 transition hover:bg-charcoal-50 ${
                    n.is_read ? 'opacity-75' : 'bg-volt-50/40'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-charcoal-900">{n.title}</p>
                      {!n.is_read && <span className="h-2 w-2 rounded-full bg-volt-500" />}
                    </div>
                    <p className="mt-1 text-xs text-charcoal-600">{n.message}</p>
                  </div>
                  <span className="shrink-0 text-[11px] text-charcoal-400">
                    {formatDateTime(n.created_at)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <ReceiptModal open={Boolean(receipt)} onClose={() => setReceipt(null)} receipt={receipt} />
    </Layout>
  );
}
