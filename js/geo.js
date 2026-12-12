import { getGeoCache, setGeoCache, getPlaces } from './store.js';

const EARTH_RADIUS_M = 6371000;

export function haversineMeters(lat1, lng1, lat2, lng2) {
  if (
    lat1 === null || lng1 === null || lat2 === null || lng2 === null ||
    Number.isNaN(Number(lat1)) || Number.isNaN(Number(lng1)) ||
    Number.isNaN(Number(lat2)) || Number.isNaN(Number(lng2))
  ) {
    return Infinity;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}

export function findNearestSavedPlace(lat, lng, maxRadius = 200) {
  const places = getPlaces();
  let nearest = null;
  let bestDist = Infinity;

  for (const p of places) {
    const dist = haversineMeters(lat, lng, p.lat, p.lng);
    const limit = Math.max(p.radius || 150, maxRadius);
    if (dist <= limit && dist < bestDist) {
      bestDist = dist;
      nearest = { place: p, distance: Math.round(dist) };
    }
  }
  return nearest;
}

function coordCacheKey(lat, lng) {
  // ~110m grid cell for fast reverse-geocode cache hits
  return `${Number(lat).toFixed(3)},${Number(lng).toFixed(3)}`;
}

function extractTaiwanPlaceName(data) {
  if (!data) return '';
  const addr = data.address || {};
  const poi =
    data.name ||
    addr.amenity ||
    addr.shop ||
    addr.building ||
    addr.tourism ||
    addr.leisure ||
    '';
  const road = addr.road || addr.pedestrian || addr.footway || '';
  const district =
    addr.suburb || addr.city_district || addr.town || addr.village || addr.neighbourhood || '';
  const city = addr.city || addr.county || '';

  if (poi && poi.length <= 14) return poi;
  if (district && road) return `${district}${road}`;
  if (road) return road;
  if (city && district) return `${city}${district}`;
  if (district) return district;
  if (city) return city;
  return '';
}

export async function reverseGeocode(lat, lng) {
  const key = coordCacheKey(lat, lng);
  const cache = getGeoCache();
  if (cache[key] && cache[key].name) {
    return cache[key].name;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return '';
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat
    )}&lon=${encodeURIComponent(lng)}&zoom=18&addressdetails=1&accept-language=zh-TW`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return '';
    const data = await res.json();
    const name = extractTaiwanPlaceName(data);
    if (name) setGeoCache(key, name);
    return name;
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

function getRawPosition(options) {
  return new Promise((resolve, reject) => {
    // Allow test harnesses or manual mock overrides cleanly
    if (typeof window !== 'undefined' && window.__MOCK_GEO__) {
      const m = window.__MOCK_GEO__;
      resolve({
        coords: {
          latitude: m.lat,
          longitude: m.lng,
          accuracy: m.accuracy || 18
        },
        mockName: m.name || ''
      });
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('UNSUPPORTED'));
      return;
    }

    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

/**
 * Acquire current location swiftly for first-digit auto-locate.
 * Calls onQuickFix immediately once coordinates + saved-place match are ready,
 * then resolves with reverse-geocoded place name if needed.
 */
export async function locateNow({ onQuickFix } = {}) {
  let pos;
  try {
    pos = await getRawPosition({
      enableHighAccuracy: true,
      timeout: 5500,
      maximumAge: 45000
    });
  } catch (err) {
    // Retry once with lower accuracy (cell/wifi) if GPS timed out indoors
    if (err && (err.code === 3 || err.code === 2)) {
      pos = await getRawPosition({
        enableHighAccuracy: false,
        timeout: 4500,
        maximumAge: 180000
      });
    } else {
      throw err;
    }
  }

  const lat = Number(pos.coords.latitude.toFixed(6));
  const lng = Number(pos.coords.longitude.toFixed(6));
  const accuracy = Math.round(pos.coords.accuracy || 0);

  const savedMatch = findNearestSavedPlace(lat, lng, 160);
  const quickResult = {
    lat,
    lng,
    accuracy,
    matchedPlace: savedMatch ? savedMatch.place : null,
    distance: savedMatch ? savedMatch.distance : null,
    placeName: savedMatch
      ? savedMatch.place.name
      : pos.mockName || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    source: savedMatch ? 'saved' : pos.mockName ? 'mock' : 'coords'
  };

  if (onQuickFix) onQuickFix(quickResult);

  // If no saved place matched, try reverse geocoding in background for human-readable area/road
  if (!savedMatch && !pos.mockName) {
    const resolvedName = await reverseGeocode(lat, lng);
    if (resolvedName) {
      return {
        ...quickResult,
        placeName: resolvedName,
        source: 'geocoded'
      };
    }
  }

  return quickResult;
}
