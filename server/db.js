import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const defaultDbPath = path.join(__dirname, 'data', 'voltslot.sqlite');
const dbPath = process.env.SQLITE_PATH
  ? path.resolve(process.cwd(), process.env.SQLITE_PATH)
  : defaultDbPath;

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new DatabaseSync(dbPath);

export function initDb() {
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      mobile TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
      vehicle_type TEXT NOT NULL DEFAULT 'car' CHECK (vehicle_type IN ('car', 'two_wheeler', 'both')),
      vehicle_model TEXT NOT NULL DEFAULT '',
      connector_preference TEXT NOT NULL DEFAULT 'CCS2',
      notify_reminders INTEGER NOT NULL DEFAULT 1,
      notify_availability INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      external_id TEXT UNIQUE,
      name TEXT NOT NULL,
      operator TEXT NOT NULL DEFAULT 'VoltSlot Network',
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      area TEXT NOT NULL,
      pincode TEXT NOT NULL,
      state TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      operating_hours TEXT NOT NULL DEFAULT '24 Hours',
      price_per_kwh REAL NOT NULL CHECK (price_per_kwh > 0),
      amenity_tags TEXT NOT NULL DEFAULT '[]',
      rating_avg REAL NOT NULL DEFAULT 0,
      review_count INTEGER NOT NULL DEFAULT 0,
      data_source TEXT NOT NULL DEFAULT 'simulated' CHECK (data_source IN ('simulated', 'live')),
      location_source TEXT NOT NULL DEFAULT 'demo',
      last_synced_at TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sync_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      scope TEXT NOT NULL,
      fetched_count INTEGER NOT NULL DEFAULT 0,
      inserted_count INTEGER NOT NULL DEFAULT 0,
      updated_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'success',
      error_message TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_stations_city ON stations(city);
    CREATE INDEX IF NOT EXISTS idx_stations_pincode ON stations(pincode);

    CREATE TABLE IF NOT EXISTS slots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      station_id INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      connector_type TEXT NOT NULL,
      power_kw REAL NOT NULL CHECK (power_kw > 0),
      vehicle_category TEXT NOT NULL DEFAULT 'car' CHECK (vehicle_category IN ('car', 'two_wheeler', 'both')),
      status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'occupied', 'maintenance')),
      price_per_kwh REAL,
      data_source TEXT NOT NULL DEFAULT 'simulated' CHECK (data_source IN ('simulated', 'live')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(station_id, label)
    );

    CREATE INDEX IF NOT EXISTS idx_slots_station ON slots(station_id);

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_code TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      station_id INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
      slot_id INTEGER NOT NULL REFERENCES slots(id) ON DELETE CASCADE,
      booking_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      duration_mins INTEGER NOT NULL CHECK (duration_mins > 0),
      estimated_kwh REAL NOT NULL,
      subtotal REAL NOT NULL,
      gst_amount REAL NOT NULL,
      estimated_cost REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending_payment'
        CHECK (status IN ('pending_payment', 'confirmed', 'cancelled', 'completed')),
      vehicle_type TEXT NOT NULL DEFAULT 'car',
      vehicle_number TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      cancelled_at TEXT
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_slot_booking
      ON bookings(slot_id, booking_date, start_time)
      WHERE status IN ('pending_payment', 'confirmed');

    CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_station_date ON bookings(station_id, booking_date);

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_code TEXT NOT NULL UNIQUE,
      booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      method TEXT NOT NULL CHECK (method IN ('upi', 'card', 'netbanking', 'wallet')),
      provider TEXT NOT NULL DEFAULT 'razorpay_sandbox'
        CHECK (provider IN ('razorpay_sandbox', 'razorpay_live')),
      provider_ref TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'failed', 'refunded')),
      payment_details TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);
    CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments(booking_id);

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('booking_confirmed', 'reminder', 'cancelled', 'availability', 'payment')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      related_booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      station_id INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(station_id, user_id)
    );
  `);

  // Safe non-destructive migrations for existing SQLite databases
  const cols = new Set(
    db.prepare('PRAGMA table_info(stations)').all().map((c) => c.name)
  );
  if (!cols.has('external_id')) {
    db.exec('ALTER TABLE stations ADD COLUMN external_id TEXT;');
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_stations_external_id ON stations(external_id) WHERE external_id IS NOT NULL;');
  }
  if (!cols.has('location_source')) {
    db.exec("ALTER TABLE stations ADD COLUMN location_source TEXT NOT NULL DEFAULT 'demo';");
  }
  if (!cols.has('last_synced_at')) {
    db.exec('ALTER TABLE stations ADD COLUMN last_synced_at TEXT;');
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_stations_external_id ON stations(external_id) WHERE external_id IS NOT NULL;');
  db.exec('CREATE INDEX IF NOT EXISTS idx_stations_location_source ON stations(location_source);');
}

export function withTransaction(fn) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback errors if already rolled back
    }
    throw err;
  }
}

export function recomputeStationRating(stationId) {
  const row = db
    .prepare(
      `SELECT COALESCE(AVG(rating), 0) AS avg_rating, COUNT(*) AS cnt
       FROM reviews WHERE station_id = ?`
    )
    .get(stationId);
  db.prepare(
    `UPDATE stations
     SET rating_avg = ROUND(?, 2), review_count = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(Number(row.avg_rating || 0), Number(row.cnt || 0), stationId);
}

export function getDbPath() {
  return dbPath;
}
