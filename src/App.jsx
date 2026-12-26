import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { NotificationProvider } from './context/NotificationContext.jsx';

import { LandingPage } from './pages/LandingPage.jsx';
import { AuthPage } from './pages/AuthPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { MapPage } from './pages/MapPage.jsx';
import { StationDetailsPage } from './pages/StationDetailsPage.jsx';
import { SlotSelectionPage } from './pages/SlotSelectionPage.jsx';
import { BookingConfirmPage } from './pages/BookingConfirmPage.jsx';
import { PaymentPage } from './pages/PaymentPage.jsx';
import { MyBookingsPage } from './pages/MyBookingsPage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.jsx';

function ProtectedRoute({ children, adminOnly = false }) {
  const { user, loading, isAdmin } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-charcoal-50 text-sm font-semibold text-charcoal-500">
        Loading VoltSlot…
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/auth" state={{ from: location.pathname }} replace />;
  }
  if (adminOnly && !isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <NotificationProvider>
          <BrowserRouter>
            <Routes>
              {/* Screen 1: Welcome / Landing */}
              <Route path="/" element={<LandingPage />} />

              {/* Screen 2: Sign Up & Login */}
              <Route path="/auth" element={<AuthPage />} />

              {/* Screen 3: User Dashboard */}
              <Route path="/dashboard" element={<DashboardPage />} />

              {/* Screen 4: Nearby Charging Stations Map */}
              <Route path="/map" element={<MapPage />} />

              {/* Screen 5: Charging Station Details */}
              <Route path="/stations/:id" element={<StationDetailsPage />} />

              {/* Screen 6: Available Slot Selection */}
              <Route path="/stations/:id/book" element={<SlotSelectionPage />} />

              {/* Screen 7: Booking Confirmation */}
              <Route
                path="/bookings/:bookingId/confirm"
                element={
                  <ProtectedRoute>
                    <BookingConfirmPage />
                  </ProtectedRoute>
                }
              />

              {/* Screen 8: Payment Page */}
              <Route
                path="/bookings/:bookingId/pay"
                element={
                  <ProtectedRoute>
                    <PaymentPage />
                  </ProtectedRoute>
                }
              />

              {/* Screen 9: My Bookings */}
              <Route
                path="/bookings"
                element={
                  <ProtectedRoute>
                    <MyBookingsPage />
                  </ProtectedRoute>
                }
              />

              {/* Screen 10: User Profile (incl. Payment History & Notifications) */}
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />

              {/* Screen 11: Admin Dashboard */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute adminOnly>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </NotificationProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
