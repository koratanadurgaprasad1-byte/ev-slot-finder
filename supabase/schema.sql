-- VoltSlot — Production PostgreSQL / Supabase Schema
-- Mirrors the local SQLite database for seamless future expansion across India.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Users (link auth_id to auth.users.id when migrating to Supabase Auth)
CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  auth_id UUID UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  mobile TEXT NOT NULL,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  vehicle_type TEXT NOT NULL DEFAULT 'car' CHECK (vehicle_type IN ('car', 'two_wheeler', 'both')),
  vehicle_model TEXT DEFAULT '',
  connector_preference TEXT DEFAULT 'CCS2',
  notify_reminders BOOLEAN NOT NULL DEFAULT TRUE,
  notify_availability BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Charging Stations across India
CREATE TABLE IF NOT EXISTS stations (
  id BIGSERIAL PRIMARY KEY,
  external_id TEXT UNIQUE,
  name TEXT NOT NULL,
  operator TEXT NOT NULL DEFAULT 'VoltSlot Network',
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  area TEXT NOT NULL,
  pincode TEXT NOT NULL,
  state TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  operating_hours TEXT NOT NULL DEFAULT '24 Hours',
  price_per_kwh NUMERIC(10, 2) NOT NULL CHECK (price_per_kwh > 0),
  amenity_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  rating_avg NUMERIC(3, 2) NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  data_source TEXT NOT NULL DEFAULT 'simulated' CHECK (data_source IN ('simulated', 'live')),
  location_source TEXT NOT NULL DEFAULT 'demo',
  last_synced_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stations_city_pincode ON stations(city, pincode);
CREATE INDEX IF NOT EXISTS idx_stations_geo ON stations(lat, lng);

-- Charging Slots per Station
CREATE TABLE IF NOT EXISTS slots (
  id BIGSERIAL PRIMARY KEY,
  station_id BIGINT NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  connector_type TEXT NOT NULL,
  power_kw NUMERIC(8, 2) NOT NULL CHECK (power_kw > 0),
  vehicle_category TEXT NOT NULL DEFAULT 'car' CHECK (vehicle_category IN ('car', 'two_wheeler', 'both')),
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'occupied', 'maintenance')),
  price_per_kwh NUMERIC(10, 2),
  data_source TEXT NOT NULL DEFAULT 'simulated' CHECK (data_source IN ('simulated', 'live')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(station_id, label)
);

CREATE INDEX IF NOT EXISTS idx_slots_station ON slots(station_id);

-- Bookings (with partial unique index preventing duplicate active bookings)
CREATE TABLE IF NOT EXISTS bookings (
  id BIGSERIAL PRIMARY KEY,
  booking_code TEXT NOT NULL UNIQUE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  station_id BIGINT NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
  slot_id BIGINT NOT NULL REFERENCES slots(id) ON DELETE CASCADE,
  booking_date DATE NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  duration_mins INTEGER NOT NULL CHECK (duration_mins > 0),
  estimated_kwh NUMERIC(10, 2) NOT NULL,
  subtotal NUMERIC(10, 2) NOT NULL,
  gst_amount NUMERIC(10, 2) NOT NULL,
  estimated_cost NUMERIC(10, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment', 'confirmed', 'cancelled', 'completed')),
  vehicle_type TEXT NOT NULL DEFAULT 'car',
  vehicle_number TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cancelled_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_slot_booking
  ON bookings(slot_id, booking_date, start_time)
  WHERE status IN ('pending_payment', 'confirmed');

CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_station_date ON bookings(station_id, booking_date);

-- Payments (Razorpay-ready schema)
CREATE TABLE IF NOT EXISTS payments (
  id BIGSERIAL PRIMARY KEY,
  receipt_code TEXT NOT NULL UNIQUE,
  booking_id BIGINT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount NUMERIC(10, 2) NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('upi', 'card', 'netbanking', 'wallet')),
  provider TEXT NOT NULL DEFAULT 'razorpay_sandbox'
    CHECK (provider IN ('razorpay_sandbox', 'razorpay_live')),
  provider_ref TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'failed', 'refunded')),
  payment_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('booking_confirmed', 'reminder', 'cancelled', 'availability', 'payment')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  related_booking_id BIGINT REFERENCES bookings(id) ON DELETE SET NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read);

-- Customer Reviews
CREATE TABLE IF NOT EXISTS reviews (
  id BIGSERIAL PRIMARY KEY,
  station_id BIGINT NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(station_id, user_id)
);

-- Row Level Security (enable in Supabase)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE stations ENABLE ROW LEVEL SECURITY;
ALTER TABLE slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;

-- Example RLS Policies
CREATE POLICY "Public can read active stations" ON stations FOR SELECT USING (is_active = TRUE);
CREATE POLICY "Public can read slots" ON slots FOR SELECT USING (TRUE);
CREATE POLICY "Public can read reviews" ON reviews FOR SELECT USING (TRUE);
