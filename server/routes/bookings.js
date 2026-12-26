import express from 'express';
import crypto from 'node:crypto';
import { db, withTransaction } from '../db.js';
import { requireAuth } from '../auth.js';

const router = express.Router();

function timeToMinutes(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

function minutesToTime(mins) {
  const wrapped = mins % (24 * 60);
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function generateBookingCode() {
  const year = new Date().getFullYear();
  const rand = crypto.randomInt(1000, 9999);
  const suffix = crypto.randomBytes(1).toString('hex').toUpperCase();
  return `VS-${year}-${rand}${suffix}`;
}

function fetchBookingJoined(whereClause, params) {
  return db
    .prepare(
      `SELECT
         b.*,
         st.name AS station_name,
         st.operator AS station_operator,
         st.address AS station_address,
         st.city AS station_city,
         st.area AS station_area,
         st.pincode AS station_pincode,
         st.lat AS station_lat,
         st.lng AS station_lng,
         st.price_per_kwh AS station_price_per_kwh,
         st.data_source AS station_data_source,
         sl.label AS slot_label,
         sl.connector_type,
         sl.power_kw,
         sl.vehicle_category AS slot_vehicle_category,
         sl.status AS slot_status,
         p.receipt_code,
         p.method AS payment_method,
         p.provider AS payment_provider,
         p.provider_ref AS payment_ref,
         p.status AS payment_status,
         p.created_at AS paid_at
       FROM bookings b
       JOIN stations st ON st.id = b.station_id
       JOIN slots sl ON sl.id = b.slot_id
       LEFT JOIN payments p ON p.booking_id = b.id
       ${whereClause}
       ORDER BY b.created_at DESC`
    )
    .all(...params);
}

router.post('/', requireAuth, (req, res) => {
  const stationId = Number(req.body?.station_id);
  const slotId = Number(req.body?.slot_id);
  const bookingDate = String(req.body?.booking_date || '').trim();
  const startTime = String(req.body?.start_time || '').trim();
  const durationMins = Number(req.body?.duration_mins || 60);
  const vehicleType = ['car', 'two_wheeler'].includes(req.body?.vehicle_type)
    ? req.body.vehicle_type
    : 'car';
  const vehicleNumber = String(req.body?.vehicle_number || '').trim().toUpperCase().slice(0, 20);

  if (!Number.isInteger(stationId) || !Number.isInteger(slotId)) {
    return res.status(400).json({ error: 'Please select a valid charging station and slot.' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bookingDate)) {
    return res.status(400).json({ error: 'Please choose a valid booking date.' });
  }
  const todayStr = new Date().toISOString().slice(0, 10);
  if (bookingDate < todayStr) {
    return res.status(400).json({ error: 'Cannot book a charging slot in the past.' });
  }
  if (![30, 60, 90, 120].includes(durationMins)) {
    return res.status(400).json({ error: 'Duration must be 30, 60, 90, or 120 minutes.' });
  }
  const startMins = timeToMinutes(startTime);
  if (startMins === null) {
    return res.status(400).json({ error: 'Please choose a valid start time.' });
  }
  const endMins = startMins + durationMins;
  if (endMins > 24 * 60) {
    return res.status(400).json({ error: 'Booking window must finish before midnight.' });
  }
  const endTime = minutesToTime(endMins);

  try {
    const created = withTransaction(() => {
      const station = db
        .prepare('SELECT * FROM stations WHERE id = ? AND is_active = 1')
        .get(stationId);
      if (!station) {
        const err = new Error('Selected charging station is unavailable.');
        err.status = 404;
        throw err;
      }

      const slot = db
        .prepare('SELECT * FROM slots WHERE id = ? AND station_id = ?')
        .get(slotId, stationId);
      if (!slot) {
        const err = new Error('Selected charging slot does not belong to this station.');
        err.status = 404;
        throw err;
      }
      if (slot.status === 'maintenance') {
        const err = new Error(`Slot ${slot.label} is currently out of service.`);
        err.status = 409;
        throw err;
      }

      // Check overlapping active bookings for the same slot & date
      const activeBookings = db
        .prepare(
          `SELECT id, booking_code, start_time, end_time
           FROM bookings
           WHERE slot_id = ? AND booking_date = ? AND status IN ('pending_payment', 'confirmed')`
        )
        .all(slotId, bookingDate);

      for (const existing of activeBookings) {
        const exStart = timeToMinutes(existing.start_time);
        const exEnd = timeToMinutes(existing.end_time);
        if (exStart !== null && exEnd !== null && startMins < exEnd && endMins > exStart) {
          const err = new Error(
            `Slot ${slot.label} is already reserved between ${existing.start_time} and ${existing.end_time}. Please choose another time or bay.`
          );
          err.status = 409;
          throw err;
        }
      }

      // Realistic energy estimate (effective charging rate ~72% of peak kW for cars, ~82% for 2W)
      const effectiveFactor = Number(slot.power_kw) <= 7.4 ? 0.85 : 0.65;
      const estimatedKwh =
        Math.round(Number(slot.power_kw) * (durationMins / 60) * effectiveFactor * 100) / 100;
      const ratePerKwh = Number(slot.price_per_kwh ?? station.price_per_kwh);
      const subtotal = Math.round(estimatedKwh * ratePerKwh * 100) / 100;
      const gstAmount = Math.round(subtotal * 0.18 * 100) / 100;
      const estimatedCost = Math.round((subtotal + gstAmount) * 100) / 100;
      const bookingCode = generateBookingCode();

      const insertRes = db
        .prepare(
          `INSERT INTO bookings (
            booking_code, user_id, station_id, slot_id, booking_date, start_time, end_time,
            duration_mins, estimated_kwh, subtotal, gst_amount, estimated_cost,
            status, vehicle_type, vehicle_number
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_payment', ?, ?)`
        )
        .run(
          bookingCode,
          req.user.id,
          stationId,
          slotId,
          bookingDate,
          startTime,
          endTime,
          durationMins,
          estimatedKwh,
          subtotal,
          gstAmount,
          estimatedCost,
          vehicleType,
          vehicleNumber
        );

      const bookingId = Number(insertRes.lastInsertRowid);

      db.prepare(
        `INSERT INTO notifications (user_id, type, title, message, related_booking_id)
         VALUES (?, 'reminder', ?, ?, ?)`
      ).run(
        req.user.id,
        `Slot Reserved · ${bookingCode}`,
        `Slot ${slot.label} at ${station.name} is held for ${bookingDate}, ${startTime}–${endTime}. Complete payment to confirm.`,
        bookingId
      );

      return fetchBookingJoined('WHERE b.id = ?', [bookingId])[0];
    });

    res.status(201).json({ booking: created });
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE' || String(err.message).includes('UNIQUE')) {
      return res.status(409).json({
        error: 'This charging slot was just booked by another user. Please pick another time or slot.',
      });
    }
    res.status(err.status || 500).json({ error: err.message || 'Could not create booking.' });
  }
});

router.get('/', requireAuth, (req, res) => {
  const statusFilter = String(req.query.status || '').trim();
  const rows = fetchBookingJoined('WHERE b.user_id = ?', [req.user.id]);
  const filtered =
    statusFilter && statusFilter !== 'all'
      ? rows.filter((b) => {
          if (statusFilter === 'upcoming') {
            return b.status === 'confirmed' || b.status === 'pending_payment';
          }
          return b.status === statusFilter;
        })
      : rows;
  res.json({ bookings: filtered });
});

router.get('/:id', requireAuth, (req, res) => {
  const param = req.params.id;
  const isNum = /^\d+$/.test(param);
  const rows = isNum
    ? fetchBookingJoined('WHERE b.id = ?', [Number(param)])
    : fetchBookingJoined('WHERE b.booking_code = ?', [param]);

  const booking = rows[0];
  if (!booking) {
    return res.status(404).json({ error: 'Booking not found.' });
  }
  if (booking.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'You do not have access to this booking.' });
  }
  res.json({ booking });
});

router.post('/:id/cancel', requireAuth, (req, res) => {
  const param = req.params.id;
  const isNum = /^\d+$/.test(param);

  try {
    const updated = withTransaction(() => {
      const booking = isNum
        ? db.prepare('SELECT * FROM bookings WHERE id = ?').get(Number(param))
        : db.prepare('SELECT * FROM bookings WHERE booking_code = ?').get(param);

      if (!booking) {
        const err = new Error('Booking not found.');
        err.status = 404;
        throw err;
      }
      if (booking.user_id !== req.user.id && req.user.role !== 'admin') {
        const err = new Error('You cannot cancel another user’s booking.');
        err.status = 403;
        throw err;
      }
      if (booking.status === 'cancelled') {
        const err = new Error('This booking is already cancelled.');
        err.status = 400;
        throw err;
      }
      if (booking.status === 'completed') {
        const err = new Error('Completed bookings cannot be cancelled.');
        err.status = 400;
        throw err;
      }

      db.prepare(
        `UPDATE bookings SET status = 'cancelled', cancelled_at = datetime('now') WHERE id = ?`
      ).run(booking.id);

      // Refund any sandbox payment linked to this booking
      const payment = db
        .prepare("SELECT id, receipt_code FROM payments WHERE booking_id = ? AND status = 'success'")
        .get(booking.id);
      if (payment) {
        db.prepare("UPDATE payments SET status = 'refunded' WHERE id = ?").run(payment.id);
      }

      const station = db.prepare('SELECT name FROM stations WHERE id = ?').get(booking.station_id);
      const refundNote = payment
        ? ` Refund initiated for receipt ${payment.receipt_code} (sandbox).`
        : '';

      db.prepare(
        `INSERT INTO notifications (user_id, type, title, message, related_booking_id)
         VALUES (?, 'cancelled', ?, ?, ?)`
      ).run(
        booking.user_id,
        `Booking Cancelled · ${booking.booking_code}`,
        `Your booking at ${station?.name || 'the charging station'} (${booking.booking_date}, ${booking.start_time}) was cancelled.${refundNote}`,
        booking.id
      );

      return fetchBookingJoined('WHERE b.id = ?', [booking.id])[0];
    });

    res.json({ booking: updated });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Could not cancel booking.' });
  }
});

export default router;
