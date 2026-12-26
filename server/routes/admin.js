import express from 'express';
import { db, withTransaction } from '../db.js';
import { requireAdmin } from '../auth.js';
import {
  INDIA_SYNC_CITIES,
  syncPresetCity,
  syncRealStations,
} from '../services/stationSync.js';

const router = express.Router();
router.use(requireAdmin);

router.get('/overview', (_req, res) => {
  const kpis = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM users WHERE role = 'user') AS total_users,
         (SELECT COUNT(*) FROM stations) AS total_stations,
         (SELECT COUNT(*) FROM stations WHERE is_active = 1) AS active_stations,
         (SELECT COUNT(*) FROM stations WHERE location_source IN ('osm', 'openchargemap')) AS real_stations,
         (SELECT COUNT(*) FROM stations WHERE location_source = 'demo') AS demo_stations,
         (SELECT COUNT(*) FROM slots) AS total_slots,
         (SELECT COUNT(*) FROM slots WHERE status = 'available') AS available_slots,
         (SELECT COUNT(*) FROM slots WHERE status = 'occupied') AS occupied_slots,
         (SELECT COUNT(*) FROM slots WHERE status = 'maintenance') AS maintenance_slots,
         (SELECT COUNT(*) FROM bookings) AS total_bookings,
         (SELECT COUNT(*) FROM bookings WHERE status = 'confirmed') AS confirmed_bookings,
         (SELECT COUNT(*) FROM bookings WHERE status = 'pending_payment') AS pending_bookings,
         (SELECT COUNT(*) FROM bookings WHERE status = 'completed') AS completed_bookings,
         (SELECT COUNT(*) FROM bookings WHERE status = 'cancelled') AS cancelled_bookings,
         (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE status = 'success') AS total_revenue`
    )
    .get();

  const stationPerformance = db
    .prepare(
      `SELECT
         st.id,
         st.name,
         st.city,
         st.price_per_kwh,
         st.rating_avg,
         (SELECT COUNT(*) FROM slots sl WHERE sl.station_id = st.id) AS total_slots,
         (SELECT COUNT(*) FROM slots sl WHERE sl.station_id = st.id AND sl.status = 'available') AS available_slots,
         COUNT(DISTINCT b.id) AS bookings_count,
         COALESCE(SUM(CASE WHEN p.status = 'success' THEN p.amount ELSE 0 END), 0) AS revenue
       FROM stations st
       LEFT JOIN bookings b ON b.station_id = st.id
       LEFT JOIN payments p ON p.booking_id = b.id
       GROUP BY st.id
       ORDER BY revenue DESC, bookings_count DESC`
    )
    .all();

  const citySummary = db
    .prepare(
      `SELECT
         st.city,
         COUNT(DISTINCT st.id) AS stations,
         COUNT(DISTINCT b.id) AS bookings,
         COALESCE(SUM(CASE WHEN p.status = 'success' THEN p.amount ELSE 0 END), 0) AS revenue
       FROM stations st
       LEFT JOIN bookings b ON b.station_id = st.id
       LEFT JOIN payments p ON p.booking_id = b.id
       GROUP BY st.city
       ORDER BY stations DESC`
    )
    .all();

  res.json({
    kpis: {
      ...kpis,
      total_revenue: Math.round(Number(kpis.total_revenue || 0) * 100) / 100,
    },
    station_performance: stationPerformance,
    city_summary: citySummary,
  });
});

router.get('/stations', (_req, res) => {
  const stations = db.prepare('SELECT * FROM stations ORDER BY id DESC').all();
  const slots = db.prepare('SELECT * FROM slots ORDER BY station_id ASC, label ASC').all();
  const slotMap = new Map();
  for (const sl of slots) {
    if (!slotMap.has(sl.station_id)) slotMap.set(sl.station_id, []);
    slotMap.get(sl.station_id).push({
      ...sl,
      power_kw: Number(sl.power_kw),
      price_per_kwh: sl.price_per_kwh !== null ? Number(sl.price_per_kwh) : null,
    });
  }
  const hydrated = stations.map((s) => ({
    ...s,
    price_per_kwh: Number(s.price_per_kwh),
    is_active: Boolean(s.is_active),
    amenity_tags: (() => {
      try {
        return JSON.parse(s.amenity_tags || '[]');
      } catch {
        return [];
      }
    })(),
    slots: slotMap.get(s.id) || [],
  }));
  res.json({ stations: hydrated });
});

router.post('/stations', (req, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim();
  const operator = String(b.operator || 'VoltSlot Network').trim();
  const address = String(b.address || '').trim();
  const city = String(b.city || '').trim();
  const area = String(b.area || '').trim();
  const pincode = String(b.pincode || '').trim();
  const state = String(b.state || '').trim();
  const lat = Number(b.lat);
  const lng = Number(b.lng);
  const operatingHours = String(b.operating_hours || '24 Hours').trim();
  const pricePerKwh = Number(b.price_per_kwh);
  const amenities = Array.isArray(b.amenity_tags)
    ? b.amenity_tags
    : String(b.amenity_tags || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

  if (!name || !address || !city || !pincode || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: 'Name, address, city, PIN code, latitude, and longitude are required.' });
  }
  if (!Number.isFinite(pricePerKwh) || pricePerKwh <= 0) {
    return res.status(400).json({ error: 'Price per kWh must be a positive number.' });
  }

  try {
    const station = withTransaction(() => {
      const insertRes = db
        .prepare(
          `INSERT INTO stations (
            name, operator, address, city, area, pincode, state, lat, lng,
            operating_hours, price_per_kwh, amenity_tags, data_source, is_active
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'simulated', 1)`
        )
        .run(
          name,
          operator,
          address,
          city,
          area || city,
          pincode,
          state || 'India',
          lat,
          lng,
          operatingHours,
          pricePerKwh,
          JSON.stringify(amenities)
        );
      const stationId = Number(insertRes.lastInsertRowid);

      const initialSlots = Array.isArray(b.initial_slots) && b.initial_slots.length > 0
        ? b.initial_slots
        : [
            { label: 'S1', connector_type: 'CCS2', power_kw: 60, vehicle_category: 'car', status: 'available' },
            { label: 'S2', connector_type: 'Type 2 AC', power_kw: 22, vehicle_category: 'car', status: 'available' },
            { label: 'S3', connector_type: 'Ather / 2W Fast', power_kw: 3.3, vehicle_category: 'two_wheeler', status: 'available' },
          ];

      const insSlot = db.prepare(
        `INSERT INTO slots (station_id, label, connector_type, power_kw, vehicle_category, status, price_per_kwh, data_source)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'simulated')`
      );
      for (const sl of initialSlots) {
        insSlot.run(
          stationId,
          String(sl.label || 'S1').trim(),
          String(sl.connector_type || 'CCS2').trim(),
          Number(sl.power_kw || 60),
          ['car', 'two_wheeler', 'both'].includes(sl.vehicle_category) ? sl.vehicle_category : 'car',
          ['available', 'occupied', 'maintenance'].includes(sl.status) ? sl.status : 'available',
          pricePerKwh
        );
      }

      const row = db.prepare('SELECT * FROM stations WHERE id = ?').get(stationId);
      const sls = db.prepare('SELECT * FROM slots WHERE station_id = ?').all(stationId);
      return { ...row, amenity_tags: amenities, is_active: true, slots: sls };
    });

    res.status(201).json({ station });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not create station.' });
  }
});

router.put('/stations/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM stations WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Station not found.' });

  const b = req.body || {};
  const name = String(b.name ?? existing.name).trim();
  const operator = String(b.operator ?? existing.operator).trim();
  const address = String(b.address ?? existing.address).trim();
  const city = String(b.city ?? existing.city).trim();
  const area = String(b.area ?? existing.area).trim();
  const pincode = String(b.pincode ?? existing.pincode).trim();
  const state = String(b.state ?? existing.state).trim();
  const lat = b.lat !== undefined ? Number(b.lat) : existing.lat;
  const lng = b.lng !== undefined ? Number(b.lng) : existing.lng;
  const operatingHours = String(b.operating_hours ?? existing.operating_hours).trim();
  const pricePerKwh = b.price_per_kwh !== undefined ? Number(b.price_per_kwh) : existing.price_per_kwh;
  const isActive = b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing.is_active;
  const amenities =
    b.amenity_tags !== undefined
      ? Array.isArray(b.amenity_tags)
        ? JSON.stringify(b.amenity_tags)
        : JSON.stringify(
            String(b.amenity_tags)
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
          )
      : existing.amenity_tags;

  if (!Number.isFinite(pricePerKwh) || pricePerKwh <= 0) {
    return res.status(400).json({ error: 'Price per kWh must be greater than zero.' });
  }

  db.prepare(
    `UPDATE stations
     SET name = ?, operator = ?, address = ?, city = ?, area = ?, pincode = ?, state = ?,
         lat = ?, lng = ?, operating_hours = ?, price_per_kwh = ?, amenity_tags = ?,
         is_active = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    name,
    operator,
    address,
    city,
    area,
    pincode,
    state,
    lat,
    lng,
    operatingHours,
    pricePerKwh,
    amenities,
    isActive,
    id
  );

  if (b.sync_slot_prices !== false) {
    db.prepare("UPDATE slots SET price_per_kwh = ?, updated_at = datetime('now') WHERE station_id = ?").run(
      pricePerKwh,
      id
    );
  }

  const updated = db.prepare('SELECT * FROM stations WHERE id = ?').get(id);
  const slots = db.prepare('SELECT * FROM slots WHERE station_id = ?').all(id);
  res.json({
    station: {
      ...updated,
      is_active: Boolean(updated.is_active),
      amenity_tags: JSON.parse(updated.amenity_tags || '[]'),
      slots,
    },
  });
});

router.delete('/stations/:id', (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM stations WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Station not found.' });
  res.json({ ok: true });
});

router.post('/stations/:id/slots', (req, res) => {
  const stationId = Number(req.params.id);
  const station = db.prepare('SELECT * FROM stations WHERE id = ?').get(stationId);
  if (!station) return res.status(404).json({ error: 'Station not found.' });

  const label = String(req.body?.label || '').trim().toUpperCase();
  const connectorType = String(req.body?.connector_type || 'CCS2').trim();
  const powerKw = Number(req.body?.power_kw || 60);
  const vehicleCategory = ['car', 'two_wheeler', 'both'].includes(req.body?.vehicle_category)
    ? req.body.vehicle_category
    : 'car';
  const status = ['available', 'occupied', 'maintenance'].includes(req.body?.status)
    ? req.body.status
    : 'available';
  const pricePerKwh =
    req.body?.price_per_kwh !== undefined && req.body?.price_per_kwh !== ''
      ? Number(req.body.price_per_kwh)
      : station.price_per_kwh;

  if (!label || !Number.isFinite(powerKw) || powerKw <= 0) {
    return res.status(400).json({ error: 'Valid slot label and power (kW) are required.' });
  }

  try {
    const info = db
      .prepare(
        `INSERT INTO slots (station_id, label, connector_type, power_kw, vehicle_category, status, price_per_kwh, data_source)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'simulated')`
      )
      .run(stationId, label, connectorType, powerKw, vehicleCategory, status, pricePerKwh);
    const slot = db.prepare('SELECT * FROM slots WHERE id = ?').get(Number(info.lastInsertRowid));
    res.status(201).json({ slot });
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: `Slot label ${label} already exists at this station.` });
    }
    res.status(400).json({ error: err.message });
  }
});

router.put('/slots/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM slots WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Slot not found.' });

  const b = req.body || {};
  const label = String(b.label ?? existing.label).trim().toUpperCase();
  const connectorType = String(b.connector_type ?? existing.connector_type).trim();
  const powerKw = b.power_kw !== undefined ? Number(b.power_kw) : existing.power_kw;
  const vehicleCategory = ['car', 'two_wheeler', 'both'].includes(b.vehicle_category)
    ? b.vehicle_category
    : existing.vehicle_category;
  const status = ['available', 'occupied', 'maintenance'].includes(b.status)
    ? b.status
    : existing.status;
  const pricePerKwh =
    b.price_per_kwh !== undefined && b.price_per_kwh !== ''
      ? Number(b.price_per_kwh)
      : existing.price_per_kwh;

  db.prepare(
    `UPDATE slots
     SET label = ?, connector_type = ?, power_kw = ?, vehicle_category = ?,
         status = ?, price_per_kwh = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(label, connectorType, powerKw, vehicleCategory, status, pricePerKwh, id);

  // Send availability alert if a slot just became available
  if (existing.status !== 'available' && status === 'available') {
    const station = db.prepare('SELECT name FROM stations WHERE id = ?').get(existing.station_id);
    const interestedUsers = db
      .prepare(
        `SELECT DISTINCT u.id FROM users u
         LEFT JOIN bookings bk ON bk.user_id = u.id
         WHERE u.notify_availability = 1 AND u.role = 'user'
           AND (bk.station_id = ?)`
      )
      .all(existing.station_id);
    const insNotif = db.prepare(
      `INSERT INTO notifications (user_id, type, title, message)
       VALUES (?, 'availability', ?, ?)`
    );
    for (const u of interestedUsers) {
      insNotif.run(
        u.id,
        `Slot Available · ${station?.name || ''}`,
        `Bay ${label} (${connectorType}, ${powerKw} kW) is now open for booking (simulated feed).`
      );
    }
  }

  const updated = db.prepare('SELECT * FROM slots WHERE id = ?').get(id);
  res.json({ slot: updated });
});

router.delete('/slots/:id', (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM slots WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Slot not found.' });
  res.json({ ok: true });
});

router.get('/bookings', (_req, res) => {
  const bookings = db
    .prepare(
      `SELECT
         b.*,
         u.name AS user_name,
         u.email AS user_email,
         u.mobile AS user_mobile,
         st.name AS station_name,
         st.city AS station_city,
         sl.label AS slot_label,
         sl.connector_type,
         sl.power_kw,
         p.receipt_code,
         p.status AS payment_status,
         p.method AS payment_method
       FROM bookings b
       JOIN users u ON u.id = b.user_id
       JOIN stations st ON st.id = b.station_id
       JOIN slots sl ON sl.id = b.slot_id
       LEFT JOIN payments p ON p.booking_id = b.id
       ORDER BY b.created_at DESC`
    )
    .all();
  res.json({ bookings });
});

router.put('/bookings/:id/status', (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || '').trim();
  if (!['pending_payment', 'confirmed', 'completed', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid booking status.' });
  }
  const existing = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Booking not found.' });

  db.prepare(
    `UPDATE bookings
     SET status = ?, cancelled_at = CASE WHEN ? = 'cancelled' THEN datetime('now') ELSE cancelled_at END
     WHERE id = ?`
  ).run(status, status, id);

  if (status === 'cancelled') {
    db.prepare("UPDATE payments SET status = 'refunded' WHERE booking_id = ? AND status = 'success'").run(id);
  }

  const updated = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
  res.json({ booking: updated });
});

router.get('/users', (_req, res) => {
  const users = db
    .prepare(
      `SELECT
         u.id, u.name, u.email, u.mobile, u.role, u.vehicle_type, u.vehicle_model,
         u.connector_preference, u.created_at,
         COUNT(DISTINCT b.id) AS total_bookings,
         COALESCE(SUM(CASE WHEN p.status = 'success' THEN p.amount ELSE 0 END), 0) AS total_spent
       FROM users u
       LEFT JOIN bookings b ON b.user_id = u.id
       LEFT JOIN payments p ON p.booking_id = b.id
       GROUP BY u.id
       ORDER BY u.created_at DESC`
    )
    .all();
  res.json({ users });
});

router.get('/sync-logs', (_req, res) => {
  const logs = db
    .prepare('SELECT * FROM sync_logs ORDER BY id DESC LIMIT 20')
    .all();
  res.json({
    logs,
    cities: INDIA_SYNC_CITIES,
    ocm_configured: Boolean(process.env.OPEN_CHARGE_MAP_KEY),
  });
});

router.post('/sync', async (req, res) => {
  try {
    const { mode = 'city', cityKey = 'bengaluru', lat, lng, radiusKm, limit = 18 } = req.body || {};

    if (mode === 'all_top5') {
      const results = [];
      for (const key of ['bengaluru', 'hyderabad', 'mumbai', 'new_delhi', 'chennai']) {
        try {
          results.push(await syncPresetCity(key, Math.min(Number(limit) || 12, 20)));
        } catch (err) {
          results.push({ scope: key, error: err.message, inserted: 0, updated: 0, fetched: 0 });
        }
      }
      return res.json({ ok: true, results });
    }

    if (mode === 'coords' && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) {
      const result = await syncRealStations({
        lat: Number(lat),
        lng: Number(lng),
        radiusKm: Math.min(Math.max(Number(radiusKm) || 15, 2), 35),
        city: String(req.body.city || 'Custom Area'),
        state: String(req.body.state || 'India'),
        limit: Math.min(Number(limit) || 20, 40),
      });
      return res.json({ ok: true, results: [result] });
    }

    const result = await syncPresetCity(cityKey, Math.min(Number(limit) || 18, 40));
    res.json({ ok: true, results: [result] });
  } catch (err) {
    res.status(502).json({ error: `Station sync failed: ${err.message}` });
  }
});

export default router;
