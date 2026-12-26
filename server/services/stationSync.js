import { db, withTransaction } from '../db.js';

export const INDIA_SYNC_CITIES = [
  { key: 'bengaluru', city: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946, radiusKm: 18, defaultPincode: '560001' },
  { key: 'hyderabad', city: 'Hyderabad', state: 'Telangana', lat: 17.4126, lng: 78.4482, radiusKm: 18, defaultPincode: '500001' },
  { key: 'mumbai', city: 'Mumbai', state: 'Maharashtra', lat: 19.076, lng: 72.8777, radiusKm: 18, defaultPincode: '400001' },
  { key: 'new_delhi', city: 'New Delhi', state: 'Delhi', lat: 28.6139, lng: 77.209, radiusKm: 18, defaultPincode: '110001' },
  { key: 'chennai', city: 'Chennai', state: 'Tamil Nadu', lat: 13.0627, lng: 80.2407, radiusKm: 18, defaultPincode: '600001' },
  { key: 'pune', city: 'Pune', state: 'Maharashtra', lat: 18.5204, lng: 73.8567, radiusKm: 16, defaultPincode: '411001' },
  { key: 'kolkata', city: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639, radiusKm: 16, defaultPincode: '700001' },
  { key: 'ahmedabad', city: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lng: 72.5714, radiusKm: 16, defaultPincode: '380001' },
  { key: 'kochi', city: 'Kochi', state: 'Kerala', lat: 9.9816, lng: 76.2999, radiusKm: 16, defaultPincode: '682001' },
  { key: 'jaipur', city: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lng: 75.7873, radiusKm: 16, defaultPincode: '302001' },
];

const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
];

const TWO_WHEELER_HINTS = ['ather', 'ola', 'chetak', 'tvs', 'hero', 'vida', 'bounce', 'yulu', 'scooter', 'bike', '2w', 'two wheeler', 'two-wheeler', 'ev bike'];

function bboxFromCenter(lat, lng, radiusKm) {
  const latDelta = radiusKm / 111;
  const lngDelta = radiusKm / (111 * Math.cos((lat * Math.PI) / 180));
  return {
    south: Math.round((lat - latDelta) * 10000) / 10000,
    west: Math.round((lng - lngDelta) * 10000) / 10000,
    north: Math.round((lat + latDelta) * 10000) / 10000,
    east: Math.round((lng + lngDelta) * 10000) / 10000,
  };
}

function parseKw(value) {
  if (!value) return null;
  const str = String(value).toLowerCase().trim();
  const num = parseFloat(str.replace(/[^\d.]/g, ''));
  if (!Number.isFinite(num) || num <= 0) return null;
  if (str.includes('w') && !str.includes('kw')) {
    return Math.round((num / 1000) * 10) / 10;
  }
  return Math.round(num * 10) / 10;
}

function cleanText(v) {
  return String(v || '').trim().replace(/\s+/g, ' ');
}

function estimatePricePerKwh(operator, maxPower, isTwoWheelerOnly) {
  const op = operator.toLowerCase();
  if (isTwoWheelerOnly) return 12.0;
  if (op.includes('bescom') || op.includes('eesl') || op.includes('govt') || op.includes('municipal')) return 11.5;
  if (op.includes('tata')) return 18.0;
  if (op.includes('jio')) return 19.5;
  if (op.includes('zeon') || op.includes('chargezone')) return 18.5;
  if (op.includes('statiq')) return 16.5;
  if (maxPower >= 100) return 19.0;
  if (maxPower >= 50) return 17.5;
  return 15.5;
}

function inferSlotsFromOsmTags(tags, isTwoWheelerHint) {
  const slots = [];
  const cap = parseInt(tags.capacity, 10);
  const count = Number.isFinite(cap) && cap > 0 ? Math.min(cap, 8) : 0;

  const pushSocket = (socketKeys, connectorType, defaultKw, defaultCat) => {
    for (const k of socketKeys) {
      const rawCount = tags[`socket:${k}`];
      if (!rawCount || rawCount === '0' || rawCount === 'no') continue;
      const n = Math.min(Math.max(parseInt(rawCount, 10) || 1, 1), 4);
      const kw =
        parseKw(tags[`socket:${k}:output`]) ||
        parseKw(tags[`socket:${k}:current`]) ||
        defaultKw;
      for (let i = 0; i < n; i++) {
        slots.push({
          connector_type: connectorType,
          power_kw: kw,
          vehicle_category: defaultCat,
        });
      }
      return true;
    }
    return false;
  };

  pushSocket(['type2_combo', 'ccs', 'ccs2'], 'CCS2', 60, 'car');
  pushSocket(['type2'], 'Type 2 AC', 22, isTwoWheelerHint ? 'both' : 'car');
  pushSocket(['chademo'], 'CHAdeMO', 50, 'car');
  pushSocket(['bharat_dc001', 'gb_dc'], 'Bharat DC001', 15, 'both');
  pushSocket(['bharat_ac001', 'schuko', 'indian_3pin', 'type1'], 'Bharat AC001', 3.3, 'two_wheeler');

  if (slots.length === 0) {
    const targetCount = count || (isTwoWheelerHint ? 3 : 2);
    if (isTwoWheelerHint) {
      for (let i = 0; i < Math.min(targetCount, 4); i++) {
        slots.push({
          connector_type: 'Ather / 2W Fast',
          power_kw: 3.3,
          vehicle_category: 'two_wheeler',
        });
      }
    } else {
      const mainKw = parseKw(tags.max_power || tags.output) || 60;
      slots.push({ connector_type: 'CCS2', power_kw: mainKw, vehicle_category: 'car' });
      if (targetCount >= 2) {
        slots.push({ connector_type: 'Type 2 AC', power_kw: 22, vehicle_category: 'car' });
      }
      if (targetCount >= 3) {
        slots.push({ connector_type: 'Ather / 2W Fast', power_kw: 3.3, vehicle_category: 'two_wheeler' });
      }
      if (targetCount >= 4) {
        slots.push({ connector_type: 'CCS2', power_kw: mainKw, vehicle_category: 'car' });
      }
    }
  }

  // Give deterministic bay labels (A1, A2, ...) & clearly simulated initial status
  return slots.slice(0, 8).map((sl, idx) => ({
    ...sl,
    label: `B${idx + 1}`,
    status: idx % 4 === 2 ? 'occupied' : 'available',
  }));
}

function buildAddress(tags, fallbackCity, fallbackArea) {
  const parts = [
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:suburb'] || tags['addr:neighbourhood'] || tags['addr:locality'],
    tags['addr:district'],
  ]
    .map(cleanText)
    .filter(Boolean);
  if (parts.length > 0) return parts.join(', ');
  if (fallbackArea && fallbackArea !== fallbackCity) {
    return `Near ${fallbackArea}, ${fallbackCity} (Mapped via OpenStreetMap)`;
  }
  return `${fallbackCity} — Exact pin on OpenStreetMap`;
}

function buildAmenities(tags) {
  const tagsList = ['OSM Mapped Location'];
  if (tags.parking || tags.access === 'yes' || tags.access === 'public') tagsList.push('Public Access');
  if (tags.covered === 'yes') tagsList.push('Covered Parking');
  if (tags.opening_hours === '24/7') tagsList.push('24x7 Open');
  if (tags.fee === 'no') tagsList.push('Free Charging Reported');
  if (tags.wheelchair === 'yes') tagsList.push('Wheelchair Accessible');
  if (tags.authentication === 'app' || tags.payment === 'app') tagsList.push('App Enabled');
  return tagsList;
}

function transformOsmElement(el, defaults) {
  const lat = Number(el.lat ?? el.center?.lat);
  const lng = Number(el.lon ?? el.center?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const tags = el.tags || {};
  const rawName = cleanText(tags.name || tags['name:en'] || '');
  const brand = cleanText(tags.brand || '');
  const operator = cleanText(tags.operator || brand || 'Independent EV Operator');
  const city = cleanText(tags['addr:city'] || defaults.city);
  const area = cleanText(
    tags['addr:suburb'] || tags['addr:neighbourhood'] || tags['addr:locality'] || tags['addr:street'] || city
  );
  const state = cleanText(tags['addr:state'] || defaults.state || 'India');
  const pincode = cleanText(tags['addr:postcode'] || defaults.defaultPincode || '000000').slice(0, 10);

  const combinedText = `${rawName} ${brand} ${operator} ${tags.description || ''}`.toLowerCase();
  const isTwoWheelerOnly =
    tags.scooter === 'yes' ||
    tags.motorcycle === 'yes' ||
    (TWO_WHEELER_HINTS.some((h) => combinedText.includes(h)) && !combinedText.includes('car'));

  const name =
    rawName ||
    (brand || tags.operator ? `${brand || tags.operator} EV Station` : `EV Charging Point — ${area}`);

  const openingHours =
    tags.opening_hours === '24/7'
      ? '24 Hours'
      : cleanText(tags.opening_hours || 'Verify hours on site');

  const slots = inferSlotsFromOsmTags(tags, isTwoWheelerOnly);
  const maxPower = Math.max(...slots.map((s) => Number(s.power_kw)), 3.3);
  const pricePerKwh = estimatePricePerKwh(operator, maxPower, isTwoWheelerOnly);
  const address = buildAddress(tags, city, area);
  const amenityTags = buildAmenities(tags);

  // Score metadata quality so we pick the richest real stations first when capping
  let quality = 0;
  if (rawName) quality += 5;
  if (tags.operator || tags.brand) quality += 4;
  if (tags['addr:street'] || tags['addr:suburb']) quality += 3;
  if (tags['addr:postcode']) quality += 2;
  if (Object.keys(tags).some((k) => k.startsWith('socket:'))) quality += 4;
  if (tags.opening_hours) quality += 2;
  if (tags.capacity) quality += 1;

  return {
    external_id: `osm:${el.type}/${el.id}`,
    name,
    operator,
    address,
    city,
    area,
    pincode,
    state,
    lat: Math.round(lat * 1000000) / 1000000,
    lng: Math.round(lng * 1000000) / 1000000,
    operating_hours: openingHours,
    price_per_kwh: pricePerKwh,
    amenity_tags: amenityTags,
    location_source: 'osm',
    slots,
    quality,
  };
}

async function fetchOverpassElements(lat, lng, radiusKm, limit = 60) {
  const { south, west, north, east } = bboxFromCenter(lat, lng, radiusKm);
  const query = `[out:json][timeout:25];(node["amenity"="charging_station"](${south},${west},${north},${east});way["amenity"="charging_station"](${south},${west},${north},${east}););out center ${limit * 3};`;
  const body = `data=${encodeURIComponent(query)}`;

  let lastErr = null;
  for (const url of OVERPASS_MIRRORS) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 28000);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'User-Agent': 'VoltSlot-EV-Finder/1.0 (https://localhost)',
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body,
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) {
        throw new Error(`${url} returned HTTP ${res.status}`);
      }
      const json = await res.json();
      if (Array.isArray(json.elements)) {
        return json.elements;
      }
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('All OpenStreetMap Overpass mirrors failed.');
}

async function fetchOpenChargeMapStations(lat, lng, radiusKm, limit = 30) {
  const apiKey = process.env.OPEN_CHARGE_MAP_KEY;
  if (!apiKey) return [];
  const url = `https://api.openchargemap.io/v3/poi/?output=json&countrycode=IN&latitude=${lat}&longitude=${lng}&distance=${radiusKm}&distanceunit=KM&maxresults=${limit}&compact=true&verbose=false`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'VoltSlot-EV-Finder/1.0',
      'X-API-Key': apiKey,
    },
  });
  if (!res.ok) return [];
  const items = await res.json();
  if (!Array.isArray(items)) return [];

  return items
    .map((item) => {
      const addr = item.AddressInfo || {};
      if (!Number.isFinite(addr.Latitude) || !Number.isFinite(addr.Longitude)) return null;
      const conns = Array.isArray(item.Connections) ? item.Connections : [];
      const slots = conns.slice(0, 6).map((c, idx) => {
        const kw = Number(c.PowerKW) || 22;
        const ct = String(c.ConnectionType?.Title || 'CCS2');
        const connector = ct.toLowerCase().includes('ccs')
          ? 'CCS2'
          : ct.toLowerCase().includes('chademo')
            ? 'CHAdeMO'
            : ct.toLowerCase().includes('type 2')
              ? 'Type 2 AC'
              : kw <= 7.4
                ? 'Ather / 2W Fast'
                : 'CCS2';
        return {
          label: `B${idx + 1}`,
          connector_type: connector,
          power_kw: kw,
          vehicle_category: kw <= 7.4 ? 'two_wheeler' : 'car',
          status: idx % 3 === 1 ? 'occupied' : 'available',
        };
      });
      if (slots.length === 0) {
        slots.push({ label: 'B1', connector_type: 'CCS2', power_kw: 50, vehicle_category: 'car', status: 'available' });
      }
      const maxPower = Math.max(...slots.map((s) => s.power_kw));
      const operator = cleanText(item.OperatorInfo?.Title || 'Open Charge Map Partner');
      return {
        external_id: `ocm:${item.ID}`,
        name: cleanText(addr.Title || `${operator} Station`),
        operator,
        address: [addr.AddressLine1, addr.AddressLine2].map(cleanText).filter(Boolean).join(', ') || addr.Town || 'India',
        city: cleanText(addr.Town || 'India'),
        area: cleanText(addr.AddressLine1 || addr.Town || 'Area'),
        pincode: cleanText(addr.Postcode || '000000'),
        state: cleanText(addr.StateOrProvince || 'India'),
        lat: Number(addr.Latitude),
        lng: Number(addr.Longitude),
        operating_hours: item.UsageType?.Title || 'Verify hours on site',
        price_per_kwh: estimatePricePerKwh(operator, maxPower, maxPower <= 7.4),
        amenity_tags: ['Open Charge Map Verified', item.UsageType?.Title || 'Public Access'].filter(Boolean),
        location_source: 'openchargemap',
        slots,
        quality: 20,
      };
    })
    .filter(Boolean);
}

function upsertStations(stationRecords) {
  let inserted = 0;
  let updated = 0;

  const findByExternal = db.prepare('SELECT id FROM stations WHERE external_id = ?');
  const insertStation = db.prepare(`
    INSERT INTO stations (
      external_id, name, operator, address, city, area, pincode, state,
      lat, lng, operating_hours, price_per_kwh, amenity_tags,
      data_source, location_source, last_synced_at, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'simulated', ?, datetime('now'), 1)
  `);
  const updateStation = db.prepare(`
    UPDATE stations
    SET name = ?, operator = ?, address = ?, city = ?, area = ?, pincode = ?, state = ?,
        lat = ?, lng = ?, operating_hours = ?, amenity_tags = ?,
        location_source = ?, last_synced_at = datetime('now'), updated_at = datetime('now')
    WHERE id = ?
  `);
  const countSlots = db.prepare('SELECT COUNT(*) AS cnt FROM slots WHERE station_id = ?');
  const insertSlot = db.prepare(`
    INSERT INTO slots (station_id, label, connector_type, power_kw, vehicle_category, status, price_per_kwh, data_source)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'simulated')
  `);

  withTransaction(() => {
    for (const st of stationRecords) {
      const existing = findByExternal.get(st.external_id);
      if (existing) {
        updateStation.run(
          st.name,
          st.operator,
          st.address,
          st.city,
          st.area,
          st.pincode,
          st.state,
          st.lat,
          st.lng,
          st.operating_hours,
          JSON.stringify(st.amenity_tags),
          st.location_source,
          existing.id
        );
        if (countSlots.get(existing.id).cnt === 0) {
          for (const sl of st.slots) {
            insertSlot.run(
              existing.id,
              sl.label,
              sl.connector_type,
              sl.power_kw,
              sl.vehicle_category,
              sl.status,
              st.price_per_kwh
            );
          }
        }
        updated += 1;
      } else {
        const res = insertStation.run(
          st.external_id,
          st.name,
          st.operator,
          st.address,
          st.city,
          st.area,
          st.pincode,
          st.state,
          st.lat,
          st.lng,
          st.operating_hours,
          st.price_per_kwh,
          JSON.stringify(st.amenity_tags),
          st.location_source
        );
        const sid = Number(res.lastInsertRowid);
        for (const sl of st.slots) {
          insertSlot.run(
            sid,
            sl.label,
            sl.connector_type,
            sl.power_kw,
            sl.vehicle_category,
            sl.status,
            st.price_per_kwh
          );
        }
        inserted += 1;
      }
    }
  });

  return { inserted, updated };
}

export async function syncRealStations({
  lat,
  lng,
  radiusKm = 16,
  city = 'India',
  state = 'India',
  defaultPincode = '000000',
  limit = 20,
}) {
  const scope = `${city} (${Number(lat).toFixed(3)}, ${Number(lng).toFixed(3)}, ${radiusKm}km)`;
  let fetchedRecords = [];
  let sourceUsed = 'osm';

  try {
    const [osmRaw, ocmStations] = await Promise.all([
      fetchOverpassElements(lat, lng, radiusKm, limit),
      fetchOpenChargeMapStations(lat, lng, radiusKm, Math.min(limit, 25)).catch(() => []),
    ]);

    const defaults = { city, state, defaultPincode };
    const osmStations = osmRaw
      .map((el) => transformOsmElement(el, defaults))
      .filter(Boolean)
      .sort((a, b) => b.quality - a.quality);

    // Prioritize rich named/branded stations so the map stays high-quality & uncluttered
    const namedOsm = osmStations.filter((s) => s.quality >= 4);
    const chosenOsm = (namedOsm.length >= Math.min(limit, 8) ? namedOsm : osmStations).slice(0, limit);

    if (ocmStations.length > 0) {
      sourceUsed = 'osm+openchargemap';
    }
    fetchedRecords = [...ocmStations, ...chosenOsm];

    const { inserted, updated } = upsertStations(fetchedRecords);

    db.prepare(
      `INSERT INTO sync_logs (source, scope, fetched_count, inserted_count, updated_count, status)
       VALUES (?, ?, ?, ?, ?, 'success')`
    ).run(sourceUsed, scope, fetchedRecords.length, inserted, updated);

    return {
      source: sourceUsed,
      scope,
      fetched: fetchedRecords.length,
      inserted,
      updated,
    };
  } catch (err) {
    db.prepare(
      `INSERT INTO sync_logs (source, scope, fetched_count, inserted_count, updated_count, status, error_message)
       VALUES (?, ?, 0, 0, 0, 'failed', ?)`
    ).run(sourceUsed, scope, String(err.message || err));
    throw err;
  }
}

export async function syncPresetCity(cityKey, limit = 18) {
  const preset =
    INDIA_SYNC_CITIES.find(
      (c) => c.key === cityKey?.toLowerCase() || c.city.toLowerCase() === cityKey?.toLowerCase()
    ) || INDIA_SYNC_CITIES[0];

  return syncRealStations({
    lat: preset.lat,
    lng: preset.lng,
    radiusKm: preset.radiusKm,
    city: preset.city,
    state: preset.state,
    defaultPincode: preset.defaultPincode,
    limit,
  });
}
