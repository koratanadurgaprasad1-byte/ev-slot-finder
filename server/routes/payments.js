import express from 'express';
import crypto from 'node:crypto';
import { db, withTransaction } from '../db.js';
import { requireAuth } from '../auth.js';

const router = express.Router();

const isLiveRazorpayConfigured = Boolean(
  process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
);

router.get('/config', (_req, res) => {
  res.json({
    provider: isLiveRazorpayConfigured ? 'razorpay_live' : 'razorpay_sandbox',
    is_sandbox: !isLiveRazorpayConfigured,
    currency: 'INR',
    methods: ['upi', 'card', 'netbanking', 'wallet'],
    note: isLiveRazorpayConfigured
      ? 'Razorpay live gateway configured.'
      : 'Running in Razorpay Sandbox (Simulated Checkout). No real money is charged.',
  });
});

router.post('/process', requireAuth, (req, res) => {
  const bookingId = Number(req.body?.booking_id);
  const method = String(req.body?.method || 'upi').toLowerCase();
  const details = req.body?.details || {};

  if (!Number.isInteger(bookingId)) {
    return res.status(400).json({ error: 'Valid booking_id is required.' });
  }
  if (!['upi', 'card', 'netbanking', 'wallet'].includes(method)) {
    return res.status(400).json({ error: 'Unsupported payment method.' });
  }

  let sanitizedDetails = { note: isLiveRazorpayConfigured ? 'Razorpay' : 'Simulated sandbox payment' };
  if (method === 'upi') {
    const upiId = String(details.upiId || '').trim();
    if (!upiId || !upiId.includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid UPI ID (e.g. name@okaxis).' });
    }
    sanitizedDetails = { ...sanitizedDetails, upiId };
  } else if (method === 'card') {
    const digits = String(details.cardNumber || '').replace(/\D/g, '');
    if (digits.length < 12) {
      return res.status(400).json({ error: 'Please enter a valid test card number (at least 12 digits).' });
    }
    sanitizedDetails = {
      ...sanitizedDetails,
      last4: digits.slice(-4),
      brand: digits.startsWith('4') ? 'Visa' : digits.startsWith('5') ? 'Mastercard' : 'RuPay',
      holder: String(details.cardHolder || '').trim().slice(0, 60),
    };
  } else if (method === 'netbanking') {
    const bank = String(details.bank || 'HDFC Bank').trim().slice(0, 60);
    sanitizedDetails = { ...sanitizedDetails, bank };
  } else if (method === 'wallet') {
    const wallet = String(details.wallet || 'PhonePe Wallet').trim().slice(0, 60);
    sanitizedDetails = { ...sanitizedDetails, wallet };
  }

  try {
    const result = withTransaction(() => {
      const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
      if (!booking) {
        const err = new Error('Booking not found.');
        err.status = 404;
        throw err;
      }
      if (booking.user_id !== req.user.id && req.user.role !== 'admin') {
        const err = new Error('You do not have permission to pay for this booking.');
        err.status = 403;
        throw err;
      }
      if (booking.status === 'cancelled') {
        const err = new Error('Cannot pay for a cancelled booking.');
        err.status = 400;
        throw err;
      }
      if (booking.status === 'confirmed' || booking.status === 'completed') {
        const existingPay = db
          .prepare('SELECT * FROM payments WHERE booking_id = ?')
          .get(bookingId);
        if (existingPay) {
          return { already_paid: true, payment: existingPay, booking };
        }
      }

      const receiptCode = `RCP-VS-${crypto.randomInt(10000, 99999)}`;
      const providerRef = `pay_${isLiveRazorpayConfigured ? 'rzp' : 'sbx'}_${crypto
        .randomBytes(5)
        .toString('hex')}`;
      const provider = isLiveRazorpayConfigured ? 'razorpay_live' : 'razorpay_sandbox';

      const payRes = db
        .prepare(
          `INSERT INTO payments (
            receipt_code, booking_id, user_id, amount, method, provider, provider_ref, status, payment_details
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'success', ?)`
        )
        .run(
          receiptCode,
          booking.id,
          booking.user_id,
          booking.estimated_cost,
          method,
          provider,
          providerRef,
          JSON.stringify(sanitizedDetails)
        );

      db.prepare("UPDATE bookings SET status = 'confirmed' WHERE id = ?").run(booking.id);

      const station = db.prepare('SELECT name FROM stations WHERE id = ?').get(booking.station_id);
      const slot = db.prepare('SELECT label, connector_type FROM slots WHERE id = ?').get(booking.slot_id);

      db.prepare(
        `INSERT INTO notifications (user_id, type, title, message, related_booking_id)
         VALUES (?, 'booking_confirmed', ?, ?, ?)`
      ).run(
        booking.user_id,
        `Booking Confirmed · ${booking.booking_code}`,
        `Slot ${slot?.label || ''} (${slot?.connector_type || ''}) at ${station?.name || ''} confirmed for ${booking.booking_date}, ${booking.start_time}–${booking.end_time}.`,
        booking.id
      );

      db.prepare(
        `INSERT INTO notifications (user_id, type, title, message, related_booking_id)
         VALUES (?, 'payment', ?, ?, ?)`
      ).run(
        booking.user_id,
        `Payment Receipt Ready · ₹${Number(booking.estimated_cost).toFixed(2)}`,
        `${isLiveRazorpayConfigured ? 'Payment' : 'Sandbox payment'} ${receiptCode} via ${method.toUpperCase()} succeeded.`,
        booking.id
      );

      const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(Number(payRes.lastInsertRowid));
      const updatedBooking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(booking.id);
      return {
        already_paid: false,
        payment: {
          ...payment,
          payment_details: JSON.parse(payment.payment_details || '{}'),
        },
        booking: updatedBooking,
      };
    });

    res.status(result.already_paid ? 200 : 201).json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Payment failed.' });
  }
});

router.get('/history', requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT
         p.*,
         b.booking_code,
         b.booking_date,
         b.start_time,
         b.end_time,
         b.estimated_kwh,
         b.subtotal,
         b.gst_amount,
         b.status AS booking_status,
         st.name AS station_name,
         st.city AS station_city,
         st.address AS station_address,
         sl.label AS slot_label,
         sl.connector_type
       FROM payments p
       JOIN bookings b ON b.id = p.booking_id
       JOIN stations st ON st.id = b.station_id
       JOIN slots sl ON sl.id = b.slot_id
       WHERE p.user_id = ?
       ORDER BY p.created_at DESC`
    )
    .all(req.user.id)
    .map((r) => ({
      ...r,
      amount: Number(r.amount),
      payment_details: JSON.parse(r.payment_details || '{}'),
    }));

  res.json({ payments: rows });
});

router.get('/receipt/:receiptCode', requireAuth, (req, res) => {
  const row = db
    .prepare(
      `SELECT
         p.*,
         b.booking_code,
         b.booking_date,
         b.start_time,
         b.end_time,
         b.duration_mins,
         b.estimated_kwh,
         b.subtotal,
         b.gst_amount,
         b.vehicle_number,
         b.status AS booking_status,
         u.name AS user_name,
         u.email AS user_email,
         u.mobile AS user_mobile,
         st.name AS station_name,
         st.operator AS station_operator,
         st.address AS station_address,
         st.city AS station_city,
         st.pincode AS station_pincode,
         st.price_per_kwh,
         sl.label AS slot_label,
         sl.connector_type,
         sl.power_kw
       FROM payments p
       JOIN bookings b ON b.id = p.booking_id
       JOIN users u ON u.id = p.user_id
       JOIN stations st ON st.id = b.station_id
       JOIN slots sl ON sl.id = b.slot_id
       WHERE p.receipt_code = ?`
    )
    .get(req.params.receiptCode);

  if (!row) {
    return res.status(404).json({ error: 'Receipt not found.' });
  }
  if (row.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied.' });
  }

  res.json({
    receipt: {
      ...row,
      amount: Number(row.amount),
      payment_details: JSON.parse(row.payment_details || '{}'),
    },
  });
});

export default router;
