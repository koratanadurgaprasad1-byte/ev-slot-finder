import express from 'express';
import { db } from '../db.js';
import {
  clearAuthCookie,
  hashPassword,
  optionalAuth,
  requireAuth,
  sanitizeUser,
  setAuthCookie,
  signToken,
  verifyPassword,
} from '../auth.js';

const router = express.Router();

// Lightweight in-memory rate limit for auth endpoints
const attempts = new Map();
function checkRateLimit(key, maxAttempts = 20, windowMs = 60_000) {
  const now = Date.now();
  const entry = attempts.get(key) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  entry.count += 1;
  attempts.set(key, entry);
  return entry.count <= maxAttempts;
}

const VALID_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_MOBILE = /^[6-9]\d{9}$/;

router.post('/register', (req, res) => {
  const ipKey = `reg:${req.ip}`;
  if (!checkRateLimit(ipKey, 15)) {
    return res.status(429).json({ error: 'Too many signup attempts. Please wait a minute.' });
  }

  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const mobile = String(req.body?.mobile || '').replace(/\D/g, '').slice(-10);
  const password = String(req.body?.password || '');
  const vehicleType = ['car', 'two_wheeler', 'both'].includes(req.body?.vehicle_type)
    ? req.body.vehicle_type
    : 'car';
  const vehicleModel = String(req.body?.vehicle_model || '').trim().slice(0, 80);
  const connectorPref = String(req.body?.connector_preference || 'CCS2').trim().slice(0, 40);

  if (name.length < 2) {
    return res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
  }
  if (!VALID_EMAIL.test(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (!VALID_MOBILE.test(mobile)) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists. Try signing in.' });
  }

  const passwordHash = hashPassword(password);
  const result = db
    .prepare(
      `INSERT INTO users (name, email, mobile, password_hash, role, vehicle_type, vehicle_model, connector_preference)
       VALUES (?, ?, ?, ?, 'user', ?, ?, ?)`
    )
    .run(name, email, mobile, passwordHash, vehicleType, vehicleModel, connectorPref);

  const userId = Number(result.lastInsertRowid);
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);

  db.prepare(
    `INSERT INTO notifications (user_id, type, title, message)
     VALUES (?, 'availability', ?, ?)`
  ).run(
    userId,
    'Welcome to VoltSlot!',
    'Your EV account is ready. Explore nearby charging hubs, inspect simulated availability, and pre-book your slot.'
  );

  const token = signToken({ sub: userId, role: userRow.role });
  setAuthCookie(res, token);

  res.status(201).json({ user: sanitizeUser(userRow), token });
});

router.post('/login', (req, res) => {
  const ipKey = `login:${req.ip}`;
  if (!checkRateLimit(ipKey, 25)) {
    return res.status(429).json({ error: 'Too many login attempts. Please wait a minute.' });
  }

  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!email || !password) {
    return res.status(400).json({ error: 'Please enter both email and password.' });
  }

  const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const token = signToken({ sub: userRow.id, role: userRow.role });
  setAuthCookie(res, token);

  res.json({ user: sanitizeUser(userRow), token });
});

router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get('/me', optionalAuth, (req, res) => {
  res.json({ user: req.user });
});

router.put('/profile', requireAuth, (req, res) => {
  const name = String(req.body?.name ?? req.user.name).trim();
  const mobile = String(req.body?.mobile ?? req.user.mobile).replace(/\D/g, '').slice(-10);
  const vehicleType = ['car', 'two_wheeler', 'both'].includes(req.body?.vehicle_type)
    ? req.body.vehicle_type
    : req.user.vehicle_type;
  const vehicleModel = String(req.body?.vehicle_model ?? req.user.vehicle_model).trim().slice(0, 80);
  const connectorPref = String(
    req.body?.connector_preference ?? req.user.connector_preference
  )
    .trim()
    .slice(0, 40);
  const notifyReminders =
    req.body?.notify_reminders !== undefined
      ? req.body.notify_reminders
        ? 1
        : 0
      : req.user.notify_reminders
        ? 1
        : 0;
  const notifyAvailability =
    req.body?.notify_availability !== undefined
      ? req.body.notify_availability
        ? 1
        : 0
      : req.user.notify_availability
        ? 1
        : 0;

  if (name.length < 2) {
    return res.status(400).json({ error: 'Name must be at least 2 characters.' });
  }
  if (!VALID_MOBILE.test(mobile)) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.' });
  }

  db.prepare(
    `UPDATE users
     SET name = ?, mobile = ?, vehicle_type = ?, vehicle_model = ?, connector_preference = ?,
         notify_reminders = ?, notify_availability = ?
     WHERE id = ?`
  ).run(
    name,
    mobile,
    vehicleType,
    vehicleModel,
    connectorPref,
    notifyReminders,
    notifyAvailability,
    req.user.id
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: sanitizeUser(updated) });
});

export default router;
