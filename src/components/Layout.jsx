import React, { useState, useRef, useEffect } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  LayoutDashboard,
  MapPin,
  CalendarClock,
  User,
  ShieldCheck,
  LogOut,
  CheckCheck,
  Zap,
  Compass,
  Clock,
  AlertCircle,
  CreditCard,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';
import { formatDateTime } from '../lib/format.js';

function notifIcon(type) {
  switch (type) {
    case 'booking_confirmed':
      return <Zap className="h-4 w-4 text-volt-600" />;
    case 'cancelled':
      return <AlertCircle className="h-4 w-4 text-rose-500" />;
    case 'payment':
      return <CreditCard className="h-4 w-4 text-sky-600" />;
    default:
      return <Clock className="h-4 w-4 text-amber-600" />;
  }
}

export function Layout({ children, fullWidth = false }) {
  const { user, isAdmin, logout } = useAuth();
  const { notifications, unreadCount, markRead, markAllRead, fetchNotifications } =
    useNotifications();
  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const onOutside = (e) => {
      if (bellRef.current && !bellRef.current.contains(e.target)) {
        setBellOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const handleToggleBell = () => {
    const next = !bellOpen;
    setBellOpen(next);
    if (next) fetchNotifications();
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/map', label: 'Find Stations', icon: MapPin },
    ...(user ? [{ to: '/bookings', label: 'My Bookings', icon: CalendarClock }] : []),
    ...(isAdmin ? [{ to: '/admin', label: 'Admin', icon: ShieldCheck }] : []),
  ];

  return (
    <div className="flex min-h-screen flex-col bg-charcoal-50">
      {/* Top Navbar */}
      <header className="no-print sticky top-0 z-40 border-b border-charcoal-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to={user ? '/dashboard' : '/'} className="shrink-0">
            <BrandLogo />
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                      isActive
                        ? 'bg-volt-50 text-volt-700'
                        : 'text-charcoal-600 hover:bg-charcoal-100 hover:text-charcoal-900'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </NavLink>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {user ? (
              <>
                {/* Notification Bell */}
                <div className="relative" ref={bellRef}>
                  <button
                    onClick={handleToggleBell}
                    className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-charcoal-200 bg-white text-charcoal-700 transition hover:bg-charcoal-50"
                    aria-label="Notifications"
                  >
                    <Bell className="h-4 w-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-volt-500 px-1 text-[10px] font-bold text-white shadow">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>

                  {bellOpen && (
                    <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-charcoal-200 bg-white shadow-2xl sm:w-96">
                      <div className="flex items-center justify-between border-b border-charcoal-100 px-4 py-3">
                        <div>
                          <h4 className="text-sm font-bold text-charcoal-900">Notifications</h4>
                          <p className="text-[11px] text-charcoal-500">
                            {unreadCount} unread alert{unreadCount === 1 ? '' : 's'}
                          </p>
                        </div>
                        {unreadCount > 0 && (
                          <button
                            onClick={markAllRead}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-volt-700 hover:bg-volt-50"
                          >
                            <CheckCheck className="h-3.5 w-3.5" />
                            Mark all read
                          </button>
                        )}
                      </div>
                      <div className="max-h-80 divide-y divide-charcoal-100 overflow-y-auto">
                        {notifications.length === 0 ? (
                          <div className="px-4 py-8 text-center text-xs text-charcoal-500">
                            You&apos;re all caught up — no alerts yet.
                          </div>
                        ) : (
                          notifications.slice(0, 12).map((n) => (
                            <button
                              key={n.id}
                              onClick={() => {
                                if (!n.is_read) markRead(n.id);
                                setBellOpen(false);
                                if (n.related_booking_id) {
                                  navigate(`/bookings/${n.related_booking_id}/confirm`);
                                }
                              }}
                              className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-charcoal-50 ${
                                n.is_read ? 'opacity-75' : 'bg-volt-50/40'
                              }`}
                            >
                              <span className="mt-0.5 rounded-lg bg-white p-1.5 shadow-sm ring-1 ring-charcoal-200/70">
                                {notifIcon(n.type)}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <p className="truncate text-xs font-bold text-charcoal-900">
                                    {n.title}
                                  </p>
                                  {!n.is_read && (
                                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-volt-500" />
                                  )}
                                </div>
                                <p className="mt-0.5 line-clamp-2 text-[11px] text-charcoal-600">
                                  {n.message}
                                </p>
                                <p className="mt-1 text-[10px] text-charcoal-400">
                                  {formatDateTime(n.created_at)}
                                </p>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                      <Link
                        to="/profile?tab=notifications"
                        onClick={() => setBellOpen(false)}
                        className="block border-t border-charcoal-100 bg-charcoal-50 px-4 py-2.5 text-center text-xs font-semibold text-charcoal-700 hover:text-volt-700"
                      >
                        View all alerts &amp; preferences
                      </Link>
                    </div>
                  )}
                </div>

                {/* Profile pill */}
                <Link
                  to="/profile"
                  className="hidden items-center gap-2 rounded-xl border border-charcoal-200 bg-white px-2.5 py-1.5 text-sm font-semibold text-charcoal-800 transition hover:bg-charcoal-50 sm:inline-flex"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-charcoal-900 text-[11px] font-bold text-volt-400">
                    {user.name?.[0]?.toUpperCase() || 'U'}
                  </span>
                  <span className="max-w-[110px] truncate">{user.name?.split(' ')[0]}</span>
                </Link>

                <button
                  onClick={handleLogout}
                  title="Sign out"
                  className="hidden h-9 w-9 items-center justify-center rounded-xl border border-charcoal-200 bg-white text-charcoal-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 sm:inline-flex"
                  aria-label="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/auth"
                  className="rounded-xl px-3.5 py-2 text-sm font-semibold text-charcoal-700 hover:bg-charcoal-100"
                >
                  Sign In
                </Link>
                <Link
                  to="/auth?mode=register"
                  className="rounded-xl bg-volt-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-volt-600"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 pb-20 md:pb-8 ${
          fullWidth ? '' : 'mx-auto w-full max-w-7xl px-4 py-6 sm:px-6'
        }`}
      >
        {children}
      </main>

      {/* Desktop Footer */}
      {!fullWidth && (
        <footer className="no-print mt-auto hidden border-t border-charcoal-200/80 bg-white md:block">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5 text-xs text-charcoal-500">
            <div className="flex items-center gap-3">
              <BrandLogo />
              <span>· India&apos;s EV Charging Slot Finder (₹ INR)</span>
            </div>
            <div className="flex items-center gap-5">
              <span className="inline-flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5 text-volt-600" />
                OpenStreetMap Powered
              </span>
              <span>Simulated telemetry &amp; sandbox payments clearly disclosed</span>
            </div>
          </div>
        </footer>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="no-print fixed bottom-0 left-0 right-0 z-40 border-t border-charcoal-200 bg-white/95 backdrop-blur-md md:hidden">
        <div className="grid grid-cols-4 gap-1 px-2 py-1.5">
          {[
            { to: user ? '/dashboard' : '/', label: 'Home', icon: LayoutDashboard },
            { to: '/map', label: 'Map', icon: MapPin },
            { to: user ? '/bookings' : '/auth', label: 'Bookings', icon: CalendarClock },
            { to: user ? (isAdmin ? '/admin' : '/profile') : '/auth', label: isAdmin ? 'Admin' : 'Profile', icon: isAdmin ? ShieldCheck : User },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.label}
                to={item.to}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                    isActive ? 'bg-volt-50 text-volt-700' : 'text-charcoal-500'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
