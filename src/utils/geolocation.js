export function formatDistance(km) {
  if (km == null || !Number.isFinite(Number(km))) return null;
  const val = Number(km);
  if (val < 1) return `${Math.max(50, Math.round(val * 1000))}m`;
  if (val < 10) return `${val.toFixed(1)}km`;
  return `${Math.round(val)}km`;
}

export async function reverseGeocode(lat, lng) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=14`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    clearTimeout(timer);
    if (!res.ok) return '';
    const data = await res.json();
    const addr = data?.address || {};
    const area = addr.suburb || addr.neighbourhood || addr.quarter || addr.village || addr.town || addr.city_district || '';
    const city = addr.city || addr.town || addr.state_district || addr.state || '';
    if (area && city && area !== city) return `${area}, ${city}`;
    return area || city || addr.country || '';
  } catch {
    return '';
  }
}

export function requestCurrentLocation() {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Geolocation is not supported on this browser'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const locationName = await reverseGeocode(lat, lng);
        resolve({ lat, lng, locationName });
      },
      (err) => {
        reject(new Error(err?.message || 'Unable to access GPS location'));
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 120000
      }
    );
  });
}
