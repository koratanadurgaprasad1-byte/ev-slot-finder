import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { useNavigate } from 'react-router-dom';
import { formatINR, formatDistance, getGoogleMapsDirectionsUrl } from '../lib/format.js';

function createStationIcon(availableCount, isSelected, isReal) {
  const color = availableCount > 0 ? '#10b981' : '#f59e0b';
  const bg = isReal ? '#064e3b' : '#0f172a';
  const ring = isSelected ? 'box-shadow: 0 0 0 6px rgba(16,185,129,0.32); transform: scale(1.12);' : 'box-shadow: 0 6px 14px rgba(15,23,42,0.28);';
  return L.divIcon({
    className: 'voltslot-pin',
    html: `<div style="
      width:36px;height:36px;border-radius:12px 12px 12px 2px;transform:rotate(-45deg);
      background:${bg};border:2.5px solid ${color};display:flex;align-items:center;
      justify-content:center;${ring}transition:transform .15s ease;">
      <span style="transform:rotate(45deg);color:${color};font-weight:800;font-size:12px;font-family:Inter,sans-serif;">
        ${availableCount}
      </span>
    </div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 34],
    popupAnchor: [0, -32],
  });
}

function createUserIcon() {
  return L.divIcon({
    className: 'voltslot-pin',
    html: `<div style="position:relative;width:22px;height:22px;display:flex;align-items:center;justify-content:center;">
      <div style="position:absolute;width:22px;height:22px;border-radius:999px;background:rgba(14,165,233,0.25);"></div>
      <div style="width:12px;height:12px;border-radius:999px;background:#0284c7;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>
    </div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

export function StationMap({
  stations = [],
  userLocation = null,
  selectedStationId = null,
  onSelectStation,
  heightClass = 'h-[480px]',
  fitTrigger = 0,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersLayerRef = useRef(null);
  const navigate = useNavigate();

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [12.9716, 77.5946],
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Re-render markers whenever stations, selection, or location change
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const boundsPoints = [];

    if (userLocation && Number.isFinite(userLocation.lat) && Number.isFinite(userLocation.lng)) {
      L.marker([userLocation.lat, userLocation.lng], { icon: createUserIcon() })
        .bindPopup(
          `<div style="padding:10px 12px;font-size:12px;">
            <strong style="color:#0f172a;">Your Location</strong><br/>
            <span style="color:#64748b;">${userLocation.label || 'GPS Detected'}</span>
          </div>`
        )
        .addTo(layer);
      boundsPoints.push([userLocation.lat, userLocation.lng]);
    }

    stations.forEach((st) => {
      const isReal = st.location_source === 'osm' || st.location_source === 'openchargemap';
      const marker = L.marker([st.lat, st.lng], {
        icon: createStationIcon(st.available_slots, st.id === selectedStationId, isReal),
      });

      const dist = formatDistance(st.distance_km);
      const dirUrl = getGoogleMapsDirectionsUrl(
        st.lat,
        st.lng,
        userLocation?.lat,
        userLocation?.lng
      );

      const sourceBadge = isReal
        ? `<span style="font-size:10px;font-weight:700;color:#047857;background:#ecfdf5;border:1px solid #a7f3d0;padding:1px 6px;border-radius:999px;">Real · ${st.location_source === 'openchargemap' ? 'OCM' : 'OSM'}</span>`
        : `<span style="font-size:10px;font-weight:700;color:#475569;background:#f1f5f9;border:1px solid #cbd5e1;padding:1px 6px;border-radius:999px;">Demo</span>`;

      const popupEl = document.createElement('div');
      popupEl.innerHTML = `
        <div style="padding:12px 14px;background:#fff;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:4px;">
              ${sourceBadge}
              <span style="font-size:10px;font-weight:700;color:#b45309;background:#fffbeb;border:1px solid #fde68a;padding:1px 6px;border-radius:999px;">
                Sim. Slots
              </span>
            </div>
            ${dist ? `<span style="font-size:11px;font-weight:700;color:#475569;">${dist}</span>` : ''}
          </div>
          <div style="font-size:13px;font-weight:800;color:#0f172a;line-height:1.25;">${st.name}</div>
          <div style="font-size:11px;color:#64748b;margin-top:2px;">${st.area}, ${st.city} · ${st.pincode}</div>
          <div style="display:flex;justify-content:space-between;margin-top:8px;padding-top:8px;border-top:1px solid #f1f5f9;font-size:12px;">
            <span style="font-weight:700;color:${st.available_slots > 0 ? '#059669' : '#e11d48'};">
              ${st.available_slots}/${st.total_slots} open
            </span>
            <span style="font-weight:800;color:#0f172a;">${formatINR(st.price_per_kwh)}/kWh</span>
          </div>
          <div style="display:flex;gap:6px;margin-top:10px;">
            <button data-action="book" style="flex:1;background:#10b981;color:#fff;border:none;border-radius:8px;padding:6px 8px;font-size:11px;font-weight:700;cursor:pointer;">
              Book Slot
            </button>
            <button data-action="details" style="background:#f1f5f9;color:#0f172a;border:none;border-radius:8px;padding:6px 8px;font-size:11px;font-weight:700;cursor:pointer;">
              Details
            </button>
            <a href="${dirUrl}" target="_blank" rel="noopener noreferrer" style="background:#0f172a;color:#fff;text-decoration:none;border-radius:8px;padding:6px 8px;font-size:11px;font-weight:700;">
              Go
            </a>
          </div>
        </div>
      `;

      popupEl.querySelector('[data-action="book"]')?.addEventListener('click', () => {
        navigate(`/stations/${st.id}/book`);
      });
      popupEl.querySelector('[data-action="details"]')?.addEventListener('click', () => {
        navigate(`/stations/${st.id}`);
      });

      marker.bindPopup(popupEl);
      marker.on('click', () => onSelectStation?.(st));
      marker.addTo(layer);
      boundsPoints.push([st.lat, st.lng]);
    });

    if (selectedStationId) {
      const target = stations.find((s) => s.id === selectedStationId);
      if (target) {
        map.panTo([target.lat, target.lng], { animate: true, duration: 0.45 });
        return;
      }
    }

    if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 13, { animate: true });
    } else if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [45, 45], maxZoom: 13 });
    }
  }, [stations, userLocation, selectedStationId, fitTrigger, navigate, onSelectStation]);

  return (
    <div
      ref={containerRef}
      className={`w-full overflow-hidden rounded-2xl border border-charcoal-200 bg-charcoal-100 shadow-sm ${heightClass}`}
    />
  );
}
