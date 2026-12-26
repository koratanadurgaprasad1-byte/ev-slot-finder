export function formatINR(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDistance(km) {
  if (km === null || km === undefined || Number.isNaN(Number(km))) return null;
  const n = Number(km);
  if (n < 1) return `${Math.round(n * 1000)} m`;
  return `${n.toFixed(1)} km`;
}

export function formatDate(isoDate) {
  if (!isoDate) return '';
  const d = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00` : isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso) {
  if (!iso) return '';
  const normalized = iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z';
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getGoogleMapsDirectionsUrl(lat, lng, originLat, originLng) {
  const dest = `${lat},${lng}`;
  if (Number.isFinite(originLat) && Number.isFinite(originLng)) {
    return `https://www.google.com/maps/dir/?api=1&origin=${originLat},${originLng}&destination=${dest}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${dest}`;
}

export function getOsmDirectionsUrl(lat, lng, originLat, originLng) {
  if (Number.isFinite(originLat) && Number.isFinite(originLng)) {
    return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${originLat}%2C${originLng}%3B${lat}%2C${lng}`;
  }
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`;
}

export const CONNECTOR_INFO = {
  CCS2: { label: 'CCS2', desc: 'DC Fast (Cars)', badge: 'bg-volt-50 text-volt-700 border-volt-200' },
  'Type 2 AC': { label: 'Type 2 AC', desc: 'AC Standard (Cars)', badge: 'bg-sky-50 text-sky-700 border-sky-200' },
  CHAdeMO: { label: 'CHAdeMO', desc: 'DC Fast (Cars)', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  'Bharat DC001': { label: 'Bharat DC001', desc: 'DC Standard (EVs)', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  'Bharat AC001': { label: 'Bharat AC001', desc: 'AC (2W / Fleet)', badge: 'bg-teal-50 text-teal-700 border-teal-200' },
  'Ather / 2W Fast': { label: 'Ather / 2W Fast', desc: '2-Wheeler Fast', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

export const INDIAN_CITY_COORDS = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Hyderabad: { lat: 17.4126, lng: 78.4482 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  'New Delhi': { lat: 28.6139, lng: 77.209 },
  Chennai: { lat: 13.0627, lng: 80.2407 },
  Pune: { lat: 18.5204, lng: 73.8567 },
  Kolkata: { lat: 22.5726, lng: 88.3639 },
  Ahmedabad: { lat: 23.0225, lng: 72.5714 },
  Kochi: { lat: 9.9816, lng: 76.2999 },
  Jaipur: { lat: 26.9124, lng: 75.7873 },
};

export function getOsmSourceUrl(externalId) {
  if (!externalId || !externalId.startsWith('osm:')) return null;
  const ref = externalId.slice(4); // e.g. node/9202909866
  return `https://www.openstreetmap.org/${ref}`;
}

export function vehicleCategoryLabel(cat) {
  if (cat === 'two_wheeler') return '2-Wheeler';
  if (cat === 'both') return 'Car & 2W';
  return 'EV Car';
}
