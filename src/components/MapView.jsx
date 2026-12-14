import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair } from 'lucide-react';
import { fx } from '../utils/retroFeedback';

export default function MapView({ listings = [], userLocation, onRequestLocation, onSelectListing }) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersLayerRef = useRef(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const initialCenter = userLocation?.lat != null && userLocation?.lng != null
        ? [userLocation.lat, userLocation.lng]
        : [20, 0];
      const initialZoom = userLocation?.lat != null ? 12 : 2;

      const map = L.map(mapContainerRef.current, {
        center: initialCenter,
        zoom: initialZoom,
        zoomControl: false
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19
      }).addTo(map);

      L.control.zoom({ position: 'bottomright' }).addTo(map);

      mapInstanceRef.current = map;
      markersLayerRef.current = L.layerGroup().addTo(map);
    }

    const map = mapInstanceRef.current;
    const markersLayer = markersLayerRef.current;
    markersLayer.clearLayers();

    const boundsCoords = [];

    if (userLocation?.lat != null && userLocation?.lng != null) {
      const youMarker = L.circleMarker([userLocation.lat, userLocation.lng], {
        radius: 7,
        fillColor: '#142211',
        color: '#d7ee96',
        weight: 2,
        opacity: 1,
        fillOpacity: 1
      });
      youMarker.bindTooltip('You', { direction: 'top' });
      markersLayer.addLayer(youMarker);
      boundsCoords.push([userLocation.lat, userLocation.lng]);
    }

    const pinColors = {
      rescue: '#b91c1c',
      feed: '#b45309',
      shelter: '#1d4ed8',
      vaccine: '#6d28d9',
      clothes: '#be185d',
      adoption: '#15803d'
    };

    listings.forEach((listing) => {
      if (listing.latitude == null || listing.longitude == null) return;
      const lat = Number(listing.latitude);
      const lng = Number(listing.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      boundsCoords.push([lat, lng]);
      const isResolved = listing.status === 'resolved';
      const color = isResolved ? '#4b5563' : (pinColors[listing.help_type] || '#306230');

      const customIcon = L.divIcon({
        className: 'custom-map-pin',
        html: `
          <div style="
            background: ${color};
            width: 32px;
            height: 32px;
            border-radius: 50% 50% 50% 0;
            transform: rotate(-45deg);
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 3px 8px rgba(0,0,0,0.45);
            border: 2px solid #edf7c8;
          ">
            <span style="transform: rotate(45deg); font-size: 13px;">
              ${listing.species_icon || '🐾'}
            </span>
          </div>
        `,
        iconSize: [32, 32],
        iconAnchor: [16, 32],
        popupAnchor: [0, -28]
      });

      const marker = L.marker([lat, lng], { icon: customIcon });

      // Build popup safely via DOM APIs (prevents XSS)
      const root = document.createElement('div');
      root.style.minWidth = '185px';
      root.style.fontFamily = 'Silkscreen, monospace';

      const img = document.createElement('img');
      img.src = isResolved ? (listing.resolved_photo_url || listing.photo_url) : listing.photo_url;
      img.alt = listing.species_name || 'Animal';
      img.style.width = '100%';
      img.style.height = '90px';
      img.style.objectFit = 'cover';
      img.style.borderRadius = '8px';
      img.style.border = '2px solid #142211';
      img.style.marginBottom = '6px';
      root.appendChild(img);

      const headerRow = document.createElement('div');
      headerRow.style.display = 'flex';
      headerRow.style.justifyContent = 'space-between';
      headerRow.style.alignItems = 'center';
      headerRow.style.gap = '6px';
      headerRow.style.marginBottom = '4px';

      const title = document.createElement('strong');
      title.style.fontSize = '11px';
      title.style.color = '#142211';
      title.textContent = listing.animal_nickname || listing.species_name || 'Animal';
      headerRow.appendChild(title);

      const badge = document.createElement('span');
      badge.style.fontSize = '8px';
      badge.style.padding = '2px 5px';
      badge.style.borderRadius = '4px';
      badge.style.background = '#7d9b3b';
      badge.style.color = '#ecf7c6';
      badge.style.textTransform = 'uppercase';
      badge.textContent = listing.help_type || 'aid';
      headerRow.appendChild(badge);
      root.appendChild(headerRow);

      if (listing.location_name) {
        const loc = document.createElement('div');
        loc.style.fontSize = '9px';
        loc.style.color = '#306230';
        loc.style.marginBottom = '4px';
        loc.textContent = listing.location_name;
        root.appendChild(loc);
      }

      const desc = document.createElement('p');
      desc.style.fontSize = '10px';
      desc.style.color = '#22381c';
      desc.style.margin = '0 0 6px 0';
      desc.style.lineHeight = '1.3';
      const rawDesc = String(listing.description || '');
      desc.textContent = rawDesc.length > 70 ? `${rawDesc.slice(0, 70)}...` : rawDesc;
      root.appendChild(desc);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'VIEW POST';
      btn.style.width = '100%';
      btn.style.background = '#142211';
      btn.style.color = '#d7ee96';
      btn.style.border = 'none';
      btn.style.padding = '6px 8px';
      btn.style.borderRadius = '6px';
      btn.style.fontSize = '9px';
      btn.style.fontWeight = 'bold';
      btn.style.cursor = 'pointer';
      btn.addEventListener('click', () => {
        if (onSelectListing) onSelectListing(listing);
      });
      root.appendChild(btn);

      marker.bindPopup(root);
      markersLayer.addLayer(marker);
    });

    if (boundsCoords.length === 1) {
      map.setView(boundsCoords[0], 13);
    } else if (boundsCoords.length > 1) {
      map.fitBounds(L.latLngBounds(boundsCoords), { padding: [36, 36], maxZoom: 14 });
    }

    setTimeout(() => {
      map.invalidateSize();
    }, 150);
  }, [listings, userLocation?.lat, userLocation?.lng, onSelectListing]);

  const handleLocateMe = async () => {
    fx.tap();
    setLocating(true);
    try {
      const loc = await onRequestLocation?.();
      if (loc && mapInstanceRef.current) {
        mapInstanceRef.current.setView([loc.lat, loc.lng], 13);
      }
    } finally {
      setLocating(false);
    }
  };

  return (
    <div className="w-full h-[460px] rounded-xl overflow-hidden border-2 border-[#142211] relative z-10">
      <div ref={mapContainerRef} className="w-full h-full" />

      {/* 8-Bit Legend Overlay */}
      <div className="absolute top-2.5 left-2.5 bg-[#142211]/95 text-[#d7ee96] px-2.5 py-1 rounded-lg border border-[#7d9b3b] text-[9px] flex items-center gap-2 pointer-events-none z-[1000]">
        <span className="w-2 h-2 rounded-full bg-[#9bbc0f] animate-ping" />
        <span className="font-bold">Community Aid Map</span>
      </div>

      {/* Locate Me Button */}
      <button
        type="button"
        onClick={handleLocateMe}
        disabled={locating}
        className="absolute top-2.5 right-2.5 z-[1000] gb-btn px-2 py-1 text-[9px] flex items-center gap-1 cursor-pointer shadow"
        title="Center on my location"
      >
        <Crosshair className="w-3 h-3" />
        <span>{locating ? '...' : 'LOCATE'}</span>
      </button>
    </div>
  );
}
