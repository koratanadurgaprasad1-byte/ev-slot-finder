# VoltSlot — EV Charging Slot Finder & Booking App

A full-stack, mobile-first Electric Vehicle (EV) Charging Slot Finder built for Indian EV cars and electric two-wheelers (`₹` INR).

## Features (All 11 Screens)
1. **Welcome / Landing Page** (`/`) — Live network snapshot, city/PIN search, EV car & 2W overview
2. **Sign Up & Login** (`/auth`) — Secure `scrypt` password hashing, HttpOnly JWT cookie auth, demo account quick-fill
3. **User Dashboard** (`/dashboard`) — Nearby station metrics, upcoming bookings, quick GPS search, Trip Planner
4. **Nearby Charging Stations Map** (`/map`) — Interactive **OpenStreetMap / Leaflet** map with **41+ real synced Indian EV charging stations**, one-click live OSM Overpass sync, GPS detection, search by city/area/PIN code, Haversine distance, connector/power/source filters, and directions links
5. **Charging Station Details** (`/stations/:id`) — Slot breakdown, connectors, kW speeds, `₹/kWh` pricing, hours, amenities, OpenStreetMap source link, customer ratings & reviews
6. **Available Slot Selection** (`/stations/:id/book`) — Date/time/duration picker, real-time overlap checks, live ₹ + 18% GST estimate, atomic DB double-booking prevention
7. **Booking Confirmation** (`/bookings/:bookingId/confirm`) — Generated `VS-YYYY-XXXX` ID, directions, cancel action
8. **Payment Page** (`/bookings/:bookingId/pay`) — UPI, Card, Net Banking, Wallet (Razorpay Sandbox mode clearly labeled when live keys are unset) + printable GST receipts
9. **My Bookings** (`/bookings`) — Upcoming, Completed, Cancelled tabs with receipts, directions, and cancellation
10. **User Profile** (`/profile`) — Edit EV details & notification preferences, Payment History, Notification Center
11. **Admin Dashboard** (`/admin`) — Recharts analytics, **one-click real station sync (OSM / Open Charge Map)**, Station & Bay CRUD, slot status toggles, booking monitoring, user list, pricing management

## Demo Accounts
| Role | Email | Password |
| :--- | :--- | :--- |
| EV Owner | `arjun@voltslot.in` | `Volt@2026` |
| Admin Operator | `admin@voltslot.in` | `Admin@2026` |

## Transparency Notice
- **Station Locations (Real):** Real EV charging station locations, operators, addresses, and connector metadata are synced live from **OpenStreetMap Overpass API** (and **Open Charge Map** when `OPEN_CHARGE_MAP_KEY` is set in `.env`), badged **`Real · OSM`** / **`Real · OCM`**.
- **Slot Occupancy (Simulated):** Live charging hardware / OCPP feeds are not connected locally, so per-bay occupancy status is explicitly labeled **`Simulated Slots`** in the UI.
- **Payments:** When `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` are not set, checkout runs in **Razorpay Sandbox (Simulated Mode)** with zero real charges.
- **Database:** Uses a **real persistent SQLite database** (`server/data/voltslot.sqlite`) via Node.js built-in `node:sqlite`, with partial `UNIQUE` indexing and `BEGIN IMMEDIATE` transactions preventing duplicate bookings. A production PostgreSQL / Supabase migration is included in [`supabase/schema.sql`](supabase/schema.sql).

## Running Locally
```powershell
npm run build   # Builds React/Vite frontend to /dist
npm start       # Serves API + built frontend at http://localhost:4000
```
For development with hot reload:
```powershell
npm run dev     # Vite on :5173 + Express API on :4000
```
