import express from 'express';
import { db, recomputeStationRating } from '../db.js';
import { requireAuth } from '../auth.js';
import {
  INDIA_SYNC_CITIES,
  syncPresetCity,
  syncRealStations,
} from '../services/stationSync.js';

const router = express.Router();

// Gentle rate limiter for public Overpass sync endpoint
const syncTimestamps = new Map();
function canSyncIp(ip) {
  const now = Date.now();
  const prev = syncTimestamps.get(ip) || 0;
  if (now - prev < 8000) return false;
  syncTimestamps.set(ip, now);
  return true;
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function hydrateStation(station, slots, userLat, userLng) {
  let amenities = [];
  try {
    amenities = JSON.parse(station.amenity_tags || '[]');
  } catch {
    amenities = [];
  }

  const totalSlots = slots.length;
  const availableSlots = slots.filter((s) => s.status === 'available').length;
  const occupiedSlots = slots.filter((s) => s.status === 'occupied').length;
  const maintenanceSlots = slots.filter((s) => s.status === 'maintenance').length;
  const connectors = [...new Set(slots.map((s) => s.connector_type))];
  const vehicleCategories = [...new Set(slots.map((s) => s.vehicle_category))];
  const powers = slots.map((s) => Number(s.power_kw));
  const maxPowerKw = powers.length ? Math.max(...powers) : 0;
  const minPowerKw = powers.length ? Math.min(...powers) : 0;

  const distanceKm =
    Number.isFinite(userLat) && Number.isFinite(userLng)
      ? haversineKm(userLat, userLng, station.lat, station.lng)
      : null;

  return {
    id: station.id,
    name: station.name,
    operator: station.operator,
    address: station.address,
    city: station.city,
    area: station.area,
    pincode: station.pincode,
    state: station.state,
    lat: station.lat,
    lng: station.lng,
    operating_hours: station.operating_hours,
    price_per_kwh: Number(station.price_per_kwh),
    amenity_tags: amenities,
    rating_avg: Number(station.rating_avg || 0),
    review_count: Number(station.review_count || 0),
    data_source: station.data_source,
    location_source: station.location_source || 'demo',
    external_id: station.external_id || null,
    last_synced_at: station.last_synced_at || null,
    is_active: Boolean(station.is_active),
    total_slots: totalSlots,
    available_slots: availableSlots,
    occupied_slots: occupiedSlots,
    maintenance_slots: maintenanceSlots,
    connectors,
    vehicle_categories: vehicleCategories,
    max_power_kw: maxPowerKw,
    min_power_kw: minPowerKw,
    distance_km: distanceKm,
    slots: slots.map((sl) => ({
      ...sl,
      price_per_kwh: Number(sl.price_per_kwh ?? station.price_per_kwh),
      power_kw: Number(sl.power_kw),
    })),
  };
}

router.get('/cities', (_req, res) => {
  const cities = db
    .prepare(
      `SELECT city, state, COUNT(*) AS station_count,
              AVG(lat) AS lat, AVG(lng) AS lng
       FROM stations
       WHERE is_active = 1
       GROUP BY city, state
       ORDER BY station_count DESC, city ASC`
    )
    .all();

  const summary = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM stations WHERE is_active = 1) AS total_stations,
         (SELECT COUNT(*) FROM stations WHERE is_active = 1 AND location_source IN ('osm', 'openchargemap')) AS real_stations,
         (SELECT COUNT(*) FROM slots sl JOIN stations st ON st.id = sl.station_id WHERE st.is_active = 1) AS total_slots,
         (SELECT COUNT(*) FROM slots sl JOIN stations st ON st.id = sl.station_id WHERE st.is_active = 1 AND sl.status = 'available') AS available_slots,
         (SELECT COUNT(*) FROM slots sl JOIN stations st ON st.id = sl.station_id WHERE st.is_active = 1 AND sl.status = 'occupied') AS occupied_slots,
         (SELECT COUNT(*) FROM slots sl JOIN stations st ON st.id = sl.station_id WHERE st.is_active = 1 AND sl.status = 'maintenance') AS maintenance_slots`
    )
    .get();

  res.json({ cities, summary, preset_sync_cities: INDIA_SYNC_CITIES });
});

router.get('/sync-cities', (_req, res) => {
  res.json({
    cities: INDIA_SYNC_CITIES,
    ocm_configured: Boolean(process.env.OPEN_CHARGE_MAP_KEY),
  });
});

router.post('/sync-nearby', async (req, res) => {
  if (!canSyncIp(req.ip)) {
    return res.status(429).json({
      error: 'Please wait a few seconds before syncing again.',
    });
  }

  try {
    const { cityKey, lat, lng, radiusKm, city, state, limit } = req.body || {};
    let result;
    if (cityKey) {
      result = await syncPresetCity(cityKey, Math.min(Number(limit) || 18, 30));
    } else if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) {
      result = await syncRealStations({
        lat: Number(lat),
        lng: Number(lng),
        radiusKm: Math.min(Math.max(Number(radiusKm) || 12, 2), 30),
        city: String(city || 'Nearby Area').trim(),
        state: String(state || 'India').trim(),
        limit: Math.min(Number(limit) || 20, 30),
      });
    } else {
      return res.status(400).json({ error: 'Provide either cityKey or valid lat/lng coordinates.' });
    }
    res.json({ ok: true, result });
  } catch (err) {
    res.status(502).json({
      error: `Could not reach OpenStreetMap Overpass right now: ${err.message}`,
    });
  }
});

router.get('/', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const city = String(req.query.city || '').trim().toLowerCase();
  const connector = String(req.query.connector || '').trim().toLowerCase();
  const vehicleType = String(req.query.vehicleType || '').trim().toLowerCase();
  const sourceFilter = String(req.query.source || 'all').trim().toLowerCase();
  const availableOnly = req.query.availableOnly === 'true';
  const minPower = req.query.minPower ? Number(req.query.minPower) : 0;
  const maxDistance = req.query.maxDistance ? Number(req.query.maxDistance) : 0;
  const sort = String(req.query.sort || '').trim();
  const userLat = req.query.lat !== undefined && req.query.lat !== '' ? Number(req.query.lat) : NaN;
  const userLng = req.query.lng !== undefined && req.query.lng !== '' ? Number(req.query.lng) : NaN;

  const stations = db
    .prepare('SELECT * FROM stations WHERE is_active = 1 ORDER BY id ASC')
    .all();
  const allSlots = db.prepare('SELECT * FROM slots ORDER BY station_id ASC, label ASC').all();
  const slotsByStation = new Map();
  for (const sl of allSlots) {
    if (!slotsByStation.has(sl.station_id)) slotsByStation.set(sl.station_id, []);
    slotsByStation.get(sl.station_id).push(sl);
  }

  let result = stations.map((st) =>
    hydrateStation(st, slotsByStation.get(st.id) || [], userLat, userLng)
  );

  if (q) {
    result = result.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.area.toLowerCase().includes(q) ||
        s.pincode.toLowerCase().includes(q) ||
        s.address.toLowerCase().includes(q) ||
        s.state.toLowerCase().includes(q) ||
        s.operator.toLowerCase().includes(q)
    );
  }

  if (city && city !== 'all') {
    result = result.filter((s) => s.city.toLowerCase() === city);
  }

  if (sourceFilter === 'real') {
    result = result.filter(
      (s) => s.location_source === 'osm' || s.location_source === 'openchargemap'
    );
  } else if (sourceFilter === 'demo') {
    result = result.filter((s) => s.location_source === 'demo');
  }

  if (connector && connector !== 'all') {
    result = result.filter((s) =>
      s.connectors.some((c) => c.toLowerCase().includes(connector))
    );
  }

  if (vehicleType && vehicleType !== 'all') {
    result = result.filter((s) =>
      s.slots.some(
        (sl) => sl.vehicle_category === vehicleType || sl.vehicle_category === 'both'
      )
    );
  }

  if (minPower > 0) {
    result = result.filter((s) => s.max_power_kw >= minPower);
  }

  if (availableOnly) {
    result = result.filter((s) => s.available_slots > 0);
  }

  if (maxDistance > 0 && Number.isFinite(userLat) && Number.isFinite(userLng)) {
    result = result.filter((s) => s.distance_km !== null && s.distance_km <= maxDistance);
  }

  if (sort === 'distance' && Number.isFinite(userLat) && Number.isFinite(userLng)) {
    result.sort((a, b) => (a.distance_km ?? 99999) - (b.distance_km ?? 99999));
  } else if (sort === 'price') {
    result.sort((a, b) => a.price_per_kwh - b.price_per_kwh);
  } else if (sort === 'rating') {
    result.sort((a, b) => b.rating_avg - a.rating_avg);
  } else if (sort === 'power') {
    result.sort((a, b) => b.max_power_kw - a.max_power_kw);
  } else if (Number.isFinite(userLat) && Number.isFinite(userLng)) {
    result.sort((a, b) => (a.distance_km ?? 99999) - (b.distance_km ?? 99999));
  } else {
    result.sort((a, b) => b.available_slots - a.available_slots);
  }

  res.json({
    stations: result,
    meta: {
      total: result.length,
      data_source: 'simulated',
      disclaimer:
        'Station slot availability uses simulated demo telemetry unless live OCPP hardware feeds are connected.',
    },
  });
});

router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid station ID.' });
  }
  const userLat = req.query.lat !== undefined && req.query.lat !== '' ? Number(req.query.lat) : NaN;
  const userLng = req.query.lng !== undefined && req.query.lng !== '' ? Number(req.query.lng) : NaN;

  const station = db.prepare('SELECT * FROM stations WHERE id = ?').get(id);
  if (!station) {
    return res.status(404).json({ error: 'Charging station not found.' });
  }
  const slots = db
    .prepare('SELECT * FROM slots WHERE station_id = ? ORDER BY label ASC')
    .all(id);
  const reviews = db
    .prepare(
      `SELECT r.id, r.rating, r.comment, r.created_at, u.name AS user_name
       FROM reviews r
       JOIN users u ON u.id = r.user_id
       WHERE r.station_id = ?
       ORDER BY r.created_at DESC`
    )
    .all(id);

  res.json({
    station: hydrateStation(station, slots, userLat, userLng),
    reviews,
  });
});

router.get('/:id/availability', (req, res) => {
  const id = Number(req.params.id);
  const date = String(req.query.date || new Date().toISOString().slice(0, 10)).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: 'Invalid date format (expected YYYY-MM-DD).' });
  }

  const station = db.prepare('SELECT * FROM stations WHERE id = ? AND is_active = 1').get(id);
  if (!station) {
    return res.status(404).json({ error: 'Charging station not found.' });
  }

  const slots = db
    .prepare('SELECT * FROM slots WHERE station_id = ? ORDER BY label ASC')
    .all(id)
    .map((sl) => ({
      ...sl,
      power_kw: Number(sl.power_kw),
      price_per_kwh: Number(sl.price_per_kwh ?? station.price_per_kwh),
    }));

  const booked = db
    .prepare(
      `SELECT slot_id, start_time, end_time, duration_mins, status
       FROM bookings
       WHERE station_id = ? AND booking_date = ? AND status IN ('pending_payment', 'confirmed')`
    )
    .all(id, date);

  res.json({
    station_id: id,
    date,
    data_source: station.data_source,
    slots,
    booked_windows: booked,
  });
});

router.post('/:id/reviews', requireAuth, (req, res) => {
  const stationId = Number(req.params.id);
  const rating = Number(req.body?.rating);
  const comment = String(req.body?.comment || '').trim();

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Rating must be a whole number between 1 and 5.' });
  }
  if (comment.length < 5) {
    return res.status(400).json({ error: 'Please write a short review (at least 5 characters).' });
  }

  const station = db.prepare('SELECT id FROM stations WHERE id = ?').get(stationId);
  if (!station) {
    return res.status(404).json({ error: 'Charging station not found.' });
  }

  const existing = db
    .prepare('SELECT id FROM reviews WHERE station_id = ? AND user_id = ?')
    .get(stationId, req.user.id);

  if (existing) {
    db.prepare(
      `UPDATE reviews SET rating = ?, comment = ?, created_at = datetime('now')
       WHERE id = ?`
    ).run(rating, comment.slice(0, 500), existing.id);
  } else {
    db.prepare(
      `INSERT INTO reviews (station_id, user_id, rating, comment) VALUES (?, ?, ?, ?)`
    ).run(stationId, req.user.id, rating, comment.slice(0, 500));
  }

  recomputeStationRating(stationId);
  const reviews = db
    .prepare(
      `SELECT r.id, r.rating, r.comment, r.created_at, u.name AS user_name
       FROM reviews r
       JOIN users u ON u.id = r.user_id
       WHERE r.station_id = ?
       ORDER BY r.created_at DESC`
    )
    .all(stationId);
  const updatedStation = db
    .prepare('SELECT rating_avg, review_count FROM stations WHERE id = ?')
    .get(stationId);

  res.status(201).json({
    reviews,
    rating_avg: Number(updatedStation.rating_avg),
    review_count: Number(updatedStation.review_count),
  });
});

export default router;
