import { db, initDb, recomputeStationRating } from './db.js';
import { hashPassword } from './auth.js';

function getDateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

const STATIONS_SEED = [
  {
    name: 'VoltSlot Hub — Indiranagar 100ft Rd',
    operator: 'VoltSlot Network',
    address: 'Plot 742, 100 Feet Road, HAL 2nd Stage, Indiranagar',
    city: 'Bengaluru',
    area: 'Indiranagar',
    pincode: '560038',
    state: 'Karnataka',
    lat: 12.9719,
    lng: 77.6412,
    operating_hours: '24 Hours',
    price_per_kwh: 16.5,
    amenity_tags: ['Café', 'Restroom', 'Wi-Fi', 'Covered Parking', '24x7 Security'],
    slots: [
      { label: 'B1', connector_type: 'CCS2', power_kw: 60, vehicle_category: 'car', status: 'available' },
      { label: 'B2', connector_type: 'CCS2', power_kw: 60, vehicle_category: 'car', status: 'occupied' },
      { label: 'B3', connector_type: 'CCS2', power_kw: 120, vehicle_category: 'car', status: 'available' },
      { label: 'B4', connector_type: 'Type 2 AC', power_kw: 22, vehicle_category: 'car', status: 'available' },
      { label: 'B5', connector_type: 'Bharat AC001', power_kw: 7.4, vehicle_category: 'two_wheeler', status: 'available' },
      { label: 'B6', connector_type: 'Ather / 2W Fast', power_kw: 3.3, vehicle_category: 'two_wheeler', status: 'occupied' },
    ],
  },
  {
    name: 'ChargeGrid Koramangala Sony World',
    operator: 'Tata Power EZ Charge (Demo)',
    address: '80 Feet Road, Near Sony World Signal, Koramangala 4th Block',
    city: 'Bengaluru',
    area: 'Koramangala',
    pincode: '560034',
    state: 'Karnataka',
    lat: 12.9352,
    lng: 77.6245,
    operating_hours: '06:00 AM – 11:30 PM',
    price_per_kwh: 18.0,
    amenity_tags: ['Food Court', 'Restroom', 'Shopping', 'CCTV'],
    slots: [
      { label: 'K1', connector_type: 'CCS2', power_kw: 50, vehicle_category: 'car', status: 'available' },
      { label: 'K2', connector_type: 'CCS2', power_kw: 50, vehicle_category: 'car', status: 'available' },
      { label: 'K3', connector_type: 'CHAdeMO', power_kw: 50, vehicle_category: 'car', status: 'maintenance' },
      { label: 'K4', connector_type: 'Type 2 AC', power_kw: 11, vehicle_category: 'both', status: 'occupied' },
      { label: 'K5', connector_type: 'Ather / 2W Fast', power_kw: 3.3, vehicle_category: 'two_wheeler', status: 'available' },
    ],
  },
  {
    name: 'EcoCharge Whitefield ITPL Plaza',
    operator: 'Statiq Partner Hub (Demo)',
    address: 'Main Road, Next to Ascendas Park Square, Whitefield',
    city: 'Bengaluru',
    area: 'Whitefield',
    pincode: '560066',
    state: 'Karnataka',
    lat: 12.9844,
    lng: 77.7366,
    operating_hours: '24 Hours',
    price_per_kwh: 15.0,
    amenity_tags: ['Mall Access', 'Restroom', 'Wi-Fi', 'Valet Lounge'],
    slots: [
      { label: 'W1', connector_type: 'CCS2', power_kw: 120, vehicle_category: 'car', status: 'available' },
      { label: 'W2', connector_type: 'CCS2', power_kw: 60, vehicle_category: 'car', status: 'occupied' },
      { label: 'W3', connector_type: 'Type 2 AC', power_kw: 22, vehicle_category: 'car', status: 'available' },
      { label: 'W4', connector_type: 'Bharat DC001', power_kw: 15, vehicle_category: 'both', status: 'available' },
      { label: 'W5', connector_type: 'Bharat AC001', power_kw: 3.3, vehicle_category: 'two_wheeler', status: 'available' },
      { label: 'W6', connector_type: 'Ather / 2W Fast', power_kw: 3.3, vehicle_category: 'two_wheeler', status: 'maintenance' },
    ],
  },
  {
    name: 'VoltSlot Expressway — Electronic City',
    operator: 'VoltSlot Network',
    address: 'Hosur Road Service Lane, Phase 1, Electronic City',
    city: 'Bengaluru',
    area: 'Electronic City',
    pincode: '560100',
    state: 'Karnataka',
    lat: 12.8452,
    lng: 77.6602,
    operating_hours: '24 Hours',
    price_per_kwh: 14.5,
    amenity_tags: ['Highway Access', '24x7 Security', 'Restroom', 'Tea Stall'],
    slots: [
      { label: 'E1', connector_type: 'CCS2', power_kw: 150, vehicle_category: 'car', status: 'available' },
      { label: 'E2', connector_type: 'CCS2', power_kw: 150, vehicle_category: 'car', status: 'occupied' },
      { label: 'E3', connector_type: 'Type 2 AC', power_kw: 22, vehicle_category: 'car', status: 'available' },
      { label: 'E4', connector_type: 'Ather / 2W Fast', power_kw: 3.3, vehicle_category: 'two_wheeler', status: 'available' },
    ],
  },
  {
    name: 'DeccanCharge — Hitech City Cyber Towers',
    operator: 'Zeon Partner Station (Demo)',
    address: 'Madhapur Main Road, Opposite Cyber Towers, Hitech City',
    city: 'Hyderabad',
    area: 'Hitech City',
    pincode: '500081',
    state: 'Telangana',
    lat: 17.4483,
    lng: 78.3915,
    operating_hours: '24 Hours',
    price_per_kwh: 16.0,
    amenity_tags: ['Café', 'Wi-Fi', 'Covered Parking', 'Restroom'],
    slots: [
      { label: 'H1', connector_type: 'CCS2', power_kw: 60, vehicle_category: 'car', status: 'available' },
      { label: 'H2', connector_type: 'CCS2', power_kw: 60, vehicle_category: 'car', status: 'occupied' },
      { label: 'H3', connector_type: 'Type 2 AC', power_kw: 22, vehicle_category: 'car', status: 'available' },
      { label: 'H4', connector_type: 'Bharat AC001', power_kw: 7.4, vehicle_category: 'two_wheeler', status: 'available' },
      { label: 'H5', connector_type: 'Ather / 2W Fast', power_kw: 3.3, vehicle_category: 'two_wheeler', status: 'available' },
    ],
  },
  {
    name: 'GreenBay Gachibowli Financial District',
    operator: 'VoltSlot Network',
    address: 'Nanakramguda Road, Financial District, Gachibowli',
    city: 'Hyderabad',
    area: 'Gachibowli',
    pincode: '500032',
    state: 'Telangana',
    lat: 17.4239,
    lng: 78.3489,
    operating_hours: '06:00 AM – 12:00 AM',
    price_per_kwh: 17.0,
    amenity_tags: ['Restroom', 'Parking Lounge', '24x7 Security', 'ATM'],
    slots: [
      { label: 'G1', connector_type: 'CCS2', power_kw: 120, vehicle_category: 'car', status: 'available' },
      { label: 'G2', connector_type: 'CCS2', power_kw: 60, vehicle_category: 'car', status: 'available' },
      { label: 'G3', connector_type: 'CHAdeMO', power_kw: 50, vehicle_category: 'car', status: 'occupied' },
      { label: 'G4', connector_type: 'Ather / 2W Fast', power_kw: 3.3, vehicle_category: 'two_wheeler', status: 'maintenance' },
    ],
  },
  {
    name: 'BKC SuperCharge — Bandra Kurla Complex',
    operator: 'Jio-bp Pulse (Demo)',
    address: 'G Block, Avenue 3, Bandra Kurla Complex, Bandra East',
    city: 'Mumbai',
    area: 'Bandra Kurla Complex',
    pincode: '400051',
    state: 'Maharashtra',
    lat: 19.0653,
    lng: 72.8687,
    operating_hours: '24 Hours',
    price_per_kwh: 20.5,
    amenity_tags: ['Café', 'Covered Parking', 'Restroom', 'Wi-Fi', 'Security'],
    slots: [
      { label: 'M1', connector_type: 'CCS2', power_kw: 150, vehicle_category: 'car', status: 'available' },
      { label: 'M2', connector_type: 'CCS2', power_kw: 120, vehicle_category: 'car', status: 'occupied' },
      { label: 'M3', connector_type: 'CCS2', power_kw: 60, vehicle_category: 'car', status: 'available' },
      { label: 'M4', connector_type: 'Type 2 AC', power_kw: 22, vehicle_category: 'car', status: 'available' },
      { label: 'M5', connector_type: 'Bharat AC001', power_kw: 7.4, vehicle_category: 'two_wheeler', status: 'occupied' },
    ],
  },
  {
    name: 'Powai Lakeview EV Station',
    operator: 'VoltSlot Network',
    address: 'Central Avenue, Hiranandani Gardens, Powai',
    city: 'Mumbai',
    area: 'Powai',
    pincode: '400076',
    state: 'Maharashtra',
    lat: 19.1197,
    lng: 72.9051,
    operating_hours: '07:00 AM – 11:00 PM',
    price_per_kwh: 18.5,
    amenity_tags: ['Café', 'Shopping', 'Restroom'],
    slots: [
      { label: 'P1', connector_type: 'CCS2', power_kw: 60, vehicle_category: 'car', status: 'available' },
      { label: 'P2', connector_type: 'Type 2 AC', power_kw: 22, vehicle_category: 'car', status: 'available' },
      { label: 'P3', connector_type: 'Bharat DC001', power_kw: 15, vehicle_category: 'both', status: 'maintenance' },
      { label: 'P4', connector_type: 'Ather / 2W Fast', power_kw: 3.3, vehicle_category: 'two_wheeler', status: 'available' },
    ],
  },
  {
    name: 'Capital Volt — Connaught Place Block M',
    operator: 'EESL / VoltSlot Hub (Demo)',
    address: 'Outer Circle, M-Block Parking, Connaught Place',
    city: 'New Delhi',
    area: 'Connaught Place',
    pincode: '110001',
    state: 'Delhi',
    lat: 28.6315,
    lng: 77.2167,
    operating_hours: '24 Hours',
    price_per_kwh: 13.5,
    amenity_tags: ['Metro Nearby', 'Restroom', 'CCTV', 'Food Court'],
    slots: [
      { label: 'D1', connector_type: 'CCS2', power_kw: 60, vehicle_category: 'car', status: 'available' },
      { label: 'D2', connector_type: 'CCS2', power_kw: 60, vehicle_category: 'car', status: 'occupied' },
      { label: 'D3', connector_type: 'Bharat DC001', power_kw: 15, vehicle_category: 'both', status: 'available' },
      { label: 'D4', connector_type: 'Type 2 AC', power_kw: 11, vehicle_category: 'both', status: 'available' },
      { label: 'D5', connector_type: 'Bharat AC001', power_kw: 3.3, vehicle_category: 'two_wheeler', status: 'available' },
    ],
  },
  {
    name: 'Coromandel EV Plaza — OMR Perungudi',
    operator: 'VoltSlot Network',
    address: 'Old Mahabalipuram Road, Near Toll Plaza, Perungudi',
    city: 'Chennai',
    area: 'Perungudi',
    pincode: '600096',
    state: 'Tamil Nadu',
    lat: 12.9654,
    lng: 80.2461,
    operating_hours: '24 Hours',
    price_per_kwh: 15.5,
    amenity_tags: ['Highway Access', 'Café', 'Restroom', '24x7 Security'],
    slots: [
      { label: 'C1', connector_type: 'CCS2', power_kw: 120, vehicle_category: 'car', status: 'available' },
      { label: 'C2', connector_type: 'CCS2', power_kw: 60, vehicle_category: 'car', status: 'available' },
      { label: 'C3', connector_type: 'Type 2 AC', power_kw: 22, vehicle_category: 'car', status: 'occupied' },
      { label: 'C4', connector_type: 'Ather / 2W Fast', power_kw: 3.3, vehicle_category: 'two_wheeler', status: 'available' },
    ],
  },
];

export function seedIfEmpty() {
  initDb();
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM stations').get();
  if (countRow.cnt > 0) return false;

  console.log('[VoltSlot] Seeding initial database with India-wide stations, users, and demo records...');

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, mobile, password_hash, role, vehicle_type, vehicle_model, connector_preference)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const demoUserId = Number(
    insertUser.run(
      'Arjun Mehta',
      'arjun@voltslot.in',
      '9876543210',
      hashPassword('Volt@2026'),
      'user',
      'both',
      'Tata Nexon EV Max & Ather 450X',
      'CCS2'
    ).lastInsertRowid
  );

  const priyaUserId = Number(
    insertUser.run(
      'Priya Nair',
      'priya@voltslot.in',
      '9845012345',
      hashPassword('Volt@2026'),
      'user',
      'car',
      'MG ZS EV Exclusive',
      'CCS2'
    ).lastInsertRowid
  );

  insertUser.run(
    'Karthik Rao (Admin)',
    'admin@voltslot.in',
    '9900011223',
    hashPassword('Admin@2026'),
    'admin',
    'car',
    'Hyundai Ioniq 5',
    'CCS2'
  );

  const insertStation = db.prepare(`
    INSERT INTO stations (
      name, operator, address, city, area, pincode, state, lat, lng,
      operating_hours, price_per_kwh, amenity_tags, data_source, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'simulated', 1)
  `);

  const insertSlot = db.prepare(`
    INSERT INTO slots (
      station_id, label, connector_type, power_kw, vehicle_category, status, price_per_kwh, data_source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'simulated')
  `);

  const stationIds = [];
  for (const s of STATIONS_SEED) {
    const res = insertStation.run(
      s.name,
      s.operator,
      s.address,
      s.city,
      s.area,
      s.pincode,
      s.state,
      s.lat,
      s.lng,
      s.operating_hours,
      s.price_per_kwh,
      JSON.stringify(s.amenity_tags)
    );
    const sid = Number(res.lastInsertRowid);
    stationIds.push(sid);
    for (const sl of s.slots) {
      insertSlot.run(
        sid,
        sl.label,
        sl.connector_type,
        sl.power_kw,
        sl.vehicle_category,
        sl.status,
        s.price_per_kwh
      );
    }
  }

  // Reviews
  const insertReview = db.prepare(`
    INSERT INTO reviews (station_id, user_id, rating, comment) VALUES (?, ?, ?, ?)
  `);
  const reviewSamples = [
    [stationIds[0], demoUserId, 5, 'Super clean bays and fast 120 kW charger. Coffee shop right next door makes the 30-minute stop effortless.'],
    [stationIds[0], priyaUserId, 4, 'Reliable connectors and clear bay markings. Slightly busy on Friday evenings so advance booking helps.'],
    [stationIds[1], priyaUserId, 5, 'Great location near Sony World. Works seamlessly for CCS2 cars and 2-wheelers alike.'],
    [stationIds[2], demoUserId, 4, 'Transparent ₹15/kWh rate and spacious covered parking.'],
    [stationIds[4], priyaUserId, 5, 'Best charging hub in Hitech City with strong lighting and 24/7 security.'],
    [stationIds[6], demoUserId, 4, 'Fastest top-up in BKC, though tariff is slightly on the higher side.'],
    [stationIds[8], priyaUserId, 5, 'Very affordable ₹13.5/kWh right at Connaught Place!'],
  ];
  for (const r of reviewSamples) {
    insertReview.run(...r);
  }
  for (const sid of stationIds) {
    recomputeStationRating(sid);
  }

  // Seed a completed booking + receipt and an upcoming confirmed booking for Arjun
  const indiranagarSlot1 = db
    .prepare('SELECT id FROM slots WHERE station_id = ? AND label = ?')
    .get(stationIds[0], 'B1');
  const koramangalaSlot1 = db
    .prepare('SELECT id FROM slots WHERE station_id = ? AND label = ?')
    .get(stationIds[1], 'K1');

  const insertBooking = db.prepare(`
    INSERT INTO bookings (
      booking_code, user_id, station_id, slot_id, booking_date, start_time, end_time,
      duration_mins, estimated_kwh, subtotal, gst_amount, estimated_cost, status,
      vehicle_type, vehicle_number
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const pastBookingId = Number(
    insertBooking.run(
      'VS-2026-1042',
      demoUserId,
      stationIds[0],
      indiranagarSlot1.id,
      getDateOffset(-3),
      '10:00',
      '11:00',
      60,
      36.0,
      594.0,
      106.92,
      700.92,
      'completed',
      'car',
      'KA 01 EV 4820'
    ).lastInsertRowid
  );

  const upcomingBookingId = Number(
    insertBooking.run(
      'VS-2026-1089',
      demoUserId,
      stationIds[1],
      koramangalaSlot1.id,
      getDateOffset(1),
      '18:00',
      '19:00',
      60,
      30.0,
      540.0,
      97.2,
      637.2,
      'confirmed',
      'car',
      'KA 01 EV 4820'
    ).lastInsertRowid
  );

  const insertPayment = db.prepare(`
    INSERT INTO payments (
      receipt_code, booking_id, user_id, amount, method, provider, provider_ref, status, payment_details
    ) VALUES (?, ?, ?, ?, ?, 'razorpay_sandbox', ?, 'success', ?)
  `);

  insertPayment.run(
    'RCP-VS-88412',
    pastBookingId,
    demoUserId,
    700.92,
    'upi',
    'pay_sbx_9X2kLm1042',
    JSON.stringify({ upiId: 'arjun@okicici', note: 'Simulated sandbox payment' })
  );

  insertPayment.run(
    'RCP-VS-88904',
    upcomingBookingId,
    demoUserId,
    637.2,
    'card',
    'pay_sbx_4P8qRt1089',
    JSON.stringify({ last4: '4242', brand: 'Visa', note: 'Simulated sandbox payment' })
  );

  // Notifications for demo user
  const insertNotif = db.prepare(`
    INSERT INTO notifications (user_id, type, title, message, related_booking_id, is_read)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  insertNotif.run(
    demoUserId,
    'booking_confirmed',
    'Booking Confirmed · VS-2026-1089',
    'Your 60-min CCS2 slot (K1) at ChargeGrid Koramangala Sony World is confirmed for tomorrow at 18:00.',
    upcomingBookingId,
    0
  );
  insertNotif.run(
    demoUserId,
    'reminder',
    'Upcoming Charging Reminder',
    'Remember to arrive 5 minutes early for your Koramangala session (VS-2026-1089).',
    upcomingBookingId,
    0
  );
  insertNotif.run(
    demoUserId,
    'availability',
    'Simulated Availability Update',
    '3 fast CCS2 bays are currently open at VoltSlot Hub — Indiranagar 100ft Rd (simulated demo feed).',
    null,
    1
  );
  insertNotif.run(
    demoUserId,
    'payment',
    'Payment Receipt Ready · ₹637.20',
    'Sandbox payment RCP-VS-88904 succeeded via Card ending 4242.',
    upcomingBookingId,
    1
  );

  console.log(`[VoltSlot] Seeded ${stationIds.length} stations across India successfully.`);
  return true;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('seed.js')) {
  const ran = seedIfEmpty();
  if (!ran) {
    console.log('[VoltSlot] Database already seeded. Skipping.');
  }
}
