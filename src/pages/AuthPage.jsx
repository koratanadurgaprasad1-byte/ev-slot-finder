import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, useLocation, Link } from 'react-router-dom';
import { Zap, ShieldCheck, ArrowRight, Eye, EyeOff, Car, Bike } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export function AuthPage() {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, login, register } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState(params.get('mode') === 'register' ? 'register' : 'login');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    name: '',
    email: '',
    mobile: '',
    password: '',
    vehicle_type: 'car',
    vehicle_model: '',
    connector_preference: 'CCS2',
  });

  const redirectTo = location.state?.from || '/dashboard';

  useEffect(() => {
    if (user) navigate(redirectTo, { replace: true });
  }, [user, navigate, redirectTo]);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const loggedUser = await login(form.email, form.password);
        showToast(`Welcome back, ${loggedUser.name.split(' ')[0]}!`, 'success');
        navigate(loggedUser.role === 'admin' ? '/admin' : redirectTo, { replace: true });
      } else {
        const created = await register(form);
        showToast(`Account created! Welcome to VoltSlot, ${created.name.split(' ')[0]}.`, 'success');
        navigate(redirectTo, { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Authentication failed. Please check your details.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (email, password) => {
    setMode('login');
    setForm((prev) => ({ ...prev, email, password }));
    setError('');
  };

  return (
    <div className="min-h-screen bg-charcoal-50 lg:grid lg:grid-cols-12">
      {/* Left Brand Panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-charcoal-950 p-10 text-white lg:col-span-5 lg:flex">
        <div className="pointer-events-none absolute -right-16 top-20 h-72 w-72 rounded-full bg-volt-500/20 blur-3xl" />
        <div className="relative">
          <Link to="/">
            <BrandLogo dark size="lg" />
          </Link>
          <h2 className="mt-12 text-3xl font-extrabold leading-tight">
            Power up across India with <span className="text-volt-400">zero waiting</span>.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-charcoal-300">
            Access nearby fast chargers, reserve time slots atomically with no double bookings,
            and manage every ₹ GST receipt from one clean dashboard.
          </p>

          <div className="mt-8 space-y-3 text-xs text-charcoal-200">
            {[
              'Real SQLite database with persistent accounts & bookings',
              'Atomic double-booking prevention for every charging bay',
              'Supports both EV cars and electric two-wheelers',
              'Secure scrypt password hashing & HttpOnly session cookies',
            ].map((item) => (
              <div key={item} className="flex items-center gap-2.5">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-volt-500/20 text-volt-400">
                  <Zap className="h-3 w-3" />
                </span>
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative rounded-2xl border border-white/10 bg-white/5 p-4 text-xs text-charcoal-300">
          <div className="flex items-center gap-2 font-semibold text-volt-300">
            <ShieldCheck className="h-4 w-4" /> Instant Demo Accounts
          </div>
          <p className="mt-1 text-[11px] text-charcoal-400">
            Click below on the form to auto-fill seeded EV Owner or Admin credentials.
          </p>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-col items-center justify-center px-4 py-10 sm:px-6 lg:col-span-7">
        <div className="w-full max-w-md">
          <div className="mb-6 lg:hidden">
            <Link to="/">
              <BrandLogo size="lg" />
            </Link>
          </div>

          <div className="rounded-3xl border border-charcoal-200 bg-white p-6 shadow-card sm:p-8">
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 rounded-xl bg-charcoal-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`rounded-lg py-2 text-sm font-bold transition ${
                  mode === 'login' ? 'bg-white text-charcoal-900 shadow-sm' : 'text-charcoal-500'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`rounded-lg py-2 text-sm font-bold transition ${
                  mode === 'register' ? 'bg-white text-charcoal-900 shadow-sm' : 'text-charcoal-500'
                }`}
              >
                Sign Up
              </button>
            </div>

            <div className="mt-6">
              <h1 className="text-xl font-extrabold text-charcoal-900">
                {mode === 'login' ? 'Welcome back' : 'Create your EV account'}
              </h1>
              <p className="mt-1 text-xs text-charcoal-500">
                {mode === 'login'
                  ? 'Sign in to check nearby chargers and manage your bookings.'
                  : 'Register with your name, email, and Indian mobile number.'}
              </p>
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="text-xs font-semibold text-charcoal-700">Full Name</label>
                  <input
                    name="name"
                    type="text"
                    required
                    value={form.name}
                    onChange={handleChange}
                    placeholder="e.g. Rohan Kulkarni"
                    className="mt-1 w-full rounded-xl border border-charcoal-200 px-3.5 py-2.5 text-sm outline-none focus:border-volt-500 focus:ring-2 focus:ring-volt-500/20"
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-charcoal-700">Email Address</label>
                <input
                  name="email"
                  type="email"
                  required
                  value={form.email}
                  onChange={handleChange}
                  placeholder="you@example.com"
                  className="mt-1 w-full rounded-xl border border-charcoal-200 px-3.5 py-2.5 text-sm outline-none focus:border-volt-500 focus:ring-2 focus:ring-volt-500/20"
                />
              </div>

              {mode === 'register' && (
                <>
                  <div>
                    <label className="text-xs font-semibold text-charcoal-700">
                      Mobile Number (India +91)
                    </label>
                    <input
                      name="mobile"
                      type="tel"
                      required
                      maxLength={10}
                      value={form.mobile}
                      onChange={handleChange}
                      placeholder="10-digit mobile e.g. 9876543210"
                      className="mt-1 w-full rounded-xl border border-charcoal-200 px-3.5 py-2.5 text-sm tabular-nums outline-none focus:border-volt-500 focus:ring-2 focus:ring-volt-500/20"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-charcoal-700">Primary EV Type</label>
                    <div className="mt-1.5 grid grid-cols-3 gap-2">
                      {[
                        { value: 'car', label: 'EV Car', icon: Car },
                        { value: 'two_wheeler', label: '2-Wheeler', icon: Bike },
                        { value: 'both', label: 'Both', icon: Zap },
                      ].map((opt) => {
                        const Icon = opt.icon;
                        const active = form.vehicle_type === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setForm((p) => ({ ...p, vehicle_type: opt.value }))}
                            className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition ${
                              active
                                ? 'border-volt-500 bg-volt-50 text-volt-700'
                                : 'border-charcoal-200 bg-white text-charcoal-600 hover:bg-charcoal-50'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="text-xs font-semibold text-charcoal-700">Password</label>
                <div className="relative mt-1">
                  <input
                    name="password"
                    type={showPwd ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={form.password}
                    onChange={handleChange}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-xl border border-charcoal-200 px-3.5 py-2.5 pr-10 text-sm outline-none focus:border-volt-500 focus:ring-2 focus:ring-volt-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-charcoal-400 hover:text-charcoal-700"
                    aria-label="Toggle password visibility"
                  >
                    {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-volt-500 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-volt-600 disabled:opacity-60"
              >
                {submitting
                  ? mode === 'login'
                    ? 'Signing in…'
                    : 'Creating account…'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            {/* Quick demo fillers */}
            <div className="mt-6 border-t border-charcoal-100 pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-charcoal-400">
                Try Demo Accounts
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => fillDemo('arjun@voltslot.in', 'Volt@2026')}
                  className="rounded-xl border border-charcoal-200 bg-charcoal-50 px-3 py-2 text-left text-[11px] transition hover:border-volt-300 hover:bg-volt-50"
                >
                  <p className="font-bold text-charcoal-900">EV Owner</p>
                  <p className="truncate text-charcoal-500">arjun@voltslot.in</p>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('admin@voltslot.in', 'Admin@2026')}
                  className="rounded-xl border border-charcoal-200 bg-charcoal-50 px-3 py-2 text-left text-[11px] transition hover:border-volt-300 hover:bg-volt-50"
                >
                  <p className="font-bold text-charcoal-900">Admin Console</p>
                  <p className="truncate text-charcoal-500">admin@voltslot.in</p>
                </button>
              </div>
            </div>
          </div>

          <p className="mt-4 text-center text-xs text-charcoal-500">
            <Link to="/" className="font-semibold text-charcoal-700 hover:text-volt-700">
              ← Back to VoltSlot Home
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
