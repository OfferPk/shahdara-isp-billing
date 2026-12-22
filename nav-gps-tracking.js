/**
 * Shahdara ISP - Real-time Field Technician GPS Geo-tagging Breadcrumb Trail & Geofencing Suite
 * Part of mobile navigation and field crew tools (agent2).
 *
 * Provides outdoor plant (OSP) technician tracking, Haversine distance calculations,
 * field node geofence perimeter detection, path telemetry metrics, responsive SVG route rendering,
 * and WhatsApp dispatch location sharing.
 */

export const GPS_BREADCRUMBS_STORAGE_KEY = 'shahdara_technician_gps_breadcrumbs_v1';

// Strict input guards: bool/array/object/hex/scientific/Infinity/NaN kabhi
// valid reading nahi; Urdu/Arabic/fullwidth digit, fullwidth harf/nuqta aur
// tatweel canonical fold hotay hain. Canonical milan exact pehle, mubham
// reject; zakheera shuda shape rewrite nahi hoti. Absurd qadar display par
// clamp, magar verdict invalid rehta hai. Compound placeholder reject, akela
// a/n aur khalis Urdu naam kabhi placeholder nahi. Getter wala record akela
// girta hai, metric invalid kabhi healthy/optimal nahi banta.
const _foldFw = v => String(v).replace(/[\uFF01-\uFF5E]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)).replace(/\u3000/g, ' ');
const _foldDigits = v => _foldFw(v).replace(/[\u06F0-\u06F9\u0660-\u0669]/g, ch => { const c = ch.codePointAt(0); return String(c >= 0x06F0 ? c - 0x06F0 : c - 0x0660); }).replace(/\u066B/g, '.').replace(/\u066C/g, ',').replace(/\u2212/g, '-');
function strictNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = _foldDigits(v).trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
const _canon = v => {
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  return _foldDigits(String(v)).replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u0640\uFEFF]/g, '')
    .replace(/\u064A/g, '\u06CC').replace(/\u0643/g, '\u06A9').trim().replace(/\s+/g, ' ').toLowerCase();
};
const _canonWord = v => _canon(v).replace(/[.!]+$/, '').trim();
const _flagState = v => {
  if (typeof v === 'boolean') return v;
  if (v === 1) return true;
  if (v === 0) return false;
  if (typeof v !== 'string') return null;
  const s = _canonWord(v);
  if (s.includes('/')) return null;
  if (['true', 'yes', '1', 'on', 'enabled'].includes(s)) return true;
  if (['false', 'no', '0', 'off', 'disabled', ''].includes(s)) return false;
  return null;
};
const _isPlaceholder = v => {
  if (typeof v !== 'string' && typeof v !== 'number') return true;
  const s = _canonWord(v);
  if (s === 'a' || s === 'n') return false;
  if (/[\u0600-\u06FF]/.test(String(v))) return false;
  if (!s) return true;
  const set = new Set(['n/a', 'na', 'n.a', 'unknown', 'none', 'null', 'undefined', 'tbd', 'not available', 'no area', '-', '--']);
  if (set.has(s)) return true;
  const parts = s.split(/\s*(?:\/|,|;|\|)\s*/).filter(Boolean);
  return parts.length > 1 && parts.every(p => set.has(p) || p === 'n' || p === 'a');
};
const _safeGet = (o, k, fb) => {
  try {
    if (!o || typeof o !== 'object') return fb;
    const v = o[k];
    return v === undefined ? fb : v;
  } catch { return fb; }
};
const _getterFailed = (o, k) => { try { void o[k]; return false; } catch { return true; } };
const _matchById = (list, v) => {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const exact = list.find(x => x.id === v);
  if (exact) return exact;
  const key = _canonWord(v).replace(/[\s_]+/g, '-');
  if (!key || key.includes('/')) return null;
  const hits = list.filter(x => _canonWord(x.id).replace(/[\s_]+/g, '-') === key);
  return hits.length === 1 ? hits[0] : null;
};
function validLat(v) { const n = strictNum(v); return n !== null && n >= -90 && n <= 90 ? n : null; }
function validLng(v) { const n = strictNum(v); return n !== null && n >= -180 && n <= 180 ? n : null; }
function cleanText(v, fallback) {
  if (typeof v !== 'string' && typeof v !== 'number') return fallback;
  const s = String(v).replace(/[\r\n]+/g, ' ').trim();
  return _isPlaceholder(s) ? fallback : s.slice(0, 200);
}
function validIso(v) {
  if (typeof v !== 'string') return null;
  const folded = _foldDigits(v);
  const m = folded.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const check = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (check.getUTCFullYear() !== +m[1] || check.getUTCMonth() !== +m[2] - 1 || check.getUTCDate() !== +m[3]) return null;
  const d = new Date(folded);
  return isNaN(d) ? null : d.toISOString();
}
function flagVal(v) { return _flagState(v) === true; }



/**
 * Shahdara Outside Plant (OSP) Reference Nodes & Hubs
 */
export const SHAHDARA_FIELD_NODES = [
  {
    id: 'node-central-odf',
    name: 'Shahdara Central ODF (Chowk)',
    code: 'SHAH-ODF-01',
    lat: 31.6215,
    lng: 74.2820,
    type: 'odf',
    radiusMeters: 75,
    description: 'Main Optical Distribution Frame at Chowk Shahdara'
  },
  {
    id: 'node-baradari-splice',
    name: 'Kamran Baradari Feeder Closure',
    code: 'BAR-FDR-03',
    lat: 31.6148,
    lng: 74.2965,
    type: 'splice',
    radiusMeters: 60,
    description: 'Underground 48-core enclosure adjacent to Baradari gardens'
  },
  {
    id: 'node-wandala-fat',
    name: 'Wandala Road FAT-08 Hub',
    code: 'WAN-FAT-08',
    lat: 31.6292,
    lng: 74.2745,
    type: 'fat',
    radiusMeters: 50,
    description: 'Aerial Fiber Access Terminal serving Wandala Rd residential cluster'
  },
  {
    id: 'node-kot-mohibbu-pole',
    name: 'Kot Mohibbu Aerial Pole 14',
    code: 'KOT-POL-14',
    lat: 31.6360,
    lng: 74.2690,
    type: 'pole',
    radiusMeters: 50,
    description: 'Dead-end tensioning pole along railway crossing feeder'
  },
  {
    id: 'node-jia-musa-olt',
    name: 'Jia Musa Secondary OLT Shelter',
    code: 'JIA-OLT-02',
    lat: 31.6080,
    lng: 74.3050,
    type: 'olt',
    radiusMeters: 80,
    description: 'Sub-central office mini-OLT rack shelter'
  },
  {
    id: 'node-begum-kot-term',
    name: 'Begum Kot Optical Terminal',
    code: 'BEG-TERM-04',
    lat: 31.6420,
    lng: 74.2580,
    type: 'terminal',
    radiusMeters: 65,
    description: 'Commercial market drop aggregation terminal'
  }
];

/**
 * Calculates great-circle distance between two geographic coordinates using Haversine formula.
 * @param {number} lat1
 * @param {number} lon1
 * @param {number} lat2
 * @param {number} lon2
 * @returns {number} Distance in meters rounded to 1 decimal place
 */
export function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  lat1 = validLat(lat1); lon1 = validLng(lon1); lat2 = validLat(lat2); lon2 = validLng(lon2);
  if (lat1 === null || lon1 === null || lat2 === null || lon2 === null) {
    return 0;
  }

  const R = 6371000; // Mean Earth radius in meters
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * Computes navigation forward azimuth / bearing in degrees (0° - 359.9°) from origin to target.
 * @param {number} lat1
 * @param {number} lon1
 * @param {number} lat2
 * @param {number} lon2
 * @returns {number} Bearing in degrees (0 to 359)
 */
export function calculateBearingDegrees(lat1, lon1, lat2, lon2) {
  lat1 = validLat(lat1); lon1 = validLng(lon1); lat2 = validLat(lat2); lon2 = validLng(lon2);
  if (lat1 === null || lon1 === null || lat2 === null || lon2 === null) {
    return 0;
  }

  const toRad = Math.PI / 180;
  const toDeg = 180 / Math.PI;
  const φ1 = lat1 * toRad;
  const φ2 = lat2 * toRad;
  const Δλ = (lon2 - lon1) * toRad;

  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  const θ = Math.atan2(y, x);

  const bearing = (θ * toDeg + 360) % 360;
  return Math.round(bearing * 10) / 10;
}

/**
 * Checks whether a given geographic coordinate falls inside a target node's geofence radius.
 * @param {number} techLat
 * @param {number} techLng
 * @param {object} node
 * @param {number} [overrideRadius]
 * @returns {{ isInside: boolean, distanceMeters: number, thresholdMeters: number }}
 */
export function evaluateNodeGeofence(techLat, techLng, node, overrideRadius = null) {
  const oRadius = strictNum(overrideRadius);
  const nRadius = strictNum(_safeGet(node, 'radiusMeters', null));
  const rawThreshold = oRadius !== null && oRadius > 0 ? oRadius : (nRadius !== null && nRadius > 0 ? nRadius : 60);
  const threshold = Math.min(5000, rawThreshold);
  const lat = validLat(techLat); const lng = validLng(techLng);
  const nodeLat = validLat(_safeGet(node, 'lat', null));
  const nodeLng = validLng(_safeGet(node, 'lng', null));
  if (lat === null || lng === null || nodeLat === null || nodeLng === null) {
    return { isInside: false, distanceMeters: 0, thresholdMeters: threshold };
  }
  const dist = haversineDistanceMeters(lat, lng, nodeLat, nodeLng);
  return {
    isInside: dist <= threshold,
    distanceMeters: dist,
    thresholdMeters: threshold
  };
}

/**
 * Finds the closest Shahdara OSP node to a technician fix.
 * @param {number} lat
 * @param {number} lng
 * @param {Array} [nodesList]
 * @returns {{ node: object|null, distanceMeters: number, isWithinGeofence: boolean, bearingDegrees: number }}
 */
export function findNearestFieldNode(lat, lng, nodesList = SHAHDARA_FIELD_NODES) {
  const vLat = validLat(lat); const vLng = validLng(lng);
  if (vLat === null || vLng === null || !Array.isArray(nodesList) || nodesList.length === 0) {
    return { node: null, distanceMeters: 0, isWithinGeofence: false, bearingDegrees: 0 };
  }
  lat = vLat; lng = vLng;
  let nearest = null;
  let minDistance = Infinity;

  for (const node of nodesList) {
    if (!node || typeof node !== 'object') continue;
    const nLat = _safeGet(node, 'lat', null); const nLng = _safeGet(node, 'lng', null);
    if (typeof nLat !== 'number' || typeof nLng !== 'number' || validLat(nLat) === null || validLng(nLng) === null) continue;
    const dist = haversineDistanceMeters(lat, lng, nLat, nLng);
    if (dist < minDistance) {
      minDistance = dist;
      nearest = node;
    }
  }

  if (!nearest) {
    return { node: null, distanceMeters: 0, isWithinGeofence: false, bearingDegrees: 0 };
  }

  const geofence = evaluateNodeGeofence(lat, lng, nearest);
  const bearing = calculateBearingDegrees(lat, lng, _safeGet(nearest, 'lat', null), _safeGet(nearest, 'lng', null));

  return {
    node: nearest,
    distanceMeters: minDistance,
    isWithinGeofence: geofence.isInside,
    bearingDegrees: bearing
  };
}

/**
 * Resolves local storage safely in Node or Browser contexts.
 */
function resolveStorage(storage) {
  if (storage) return storage;
  if (typeof localStorage !== 'undefined') return localStorage;
  return null;
}

/**
 * Retrieves the breadcrumbs storage record.
 * @param {Storage} [storage]
 * @returns {Array<object>} List of breadcrumb point objects
 */
export function getGpsBreadcrumbsStore(storage = null) {
  const store = resolveStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(GPS_BREADCRUMBS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set(); const clean = [];
    for (const pt of parsed) {
      if (!pt || typeof pt !== 'object') continue;
      const pLat = _safeGet(pt, 'lat', null); const pLng = _safeGet(pt, 'lng', null);
      if (typeof pLat !== 'number' || typeof pLng !== 'number') continue;
      if (validLat(pLat) === null || validLng(pLng) === null) continue;
      const pid = _safeGet(pt, 'id', null);
      if (!_isPlaceholder(pid)) { const key = _canon(pid); if (seen.has(key)) continue; seen.add(key); }
      clean.push(pt);
    }
    return clean.slice(-200);
  } catch (err) {
    console.error('Failed to parse GPS breadcrumbs store:', err);
    return [];
  }
}

/**
 * Persists the breadcrumbs storage record.
 * @param {Array<object>} breadcrumbs
 * @param {Storage} [storage]
 * @returns {boolean} Success state
 */
export function saveGpsBreadcrumbsStore(breadcrumbs, storage = null) {
  const store = resolveStorage(storage);
  if (!store) return false;
  if (!Array.isArray(breadcrumbs)) return false;
  try {
    const seenSave = new Set();
    const list = breadcrumbs.filter(pt => {
      if (!pt || typeof pt !== 'object') return false;
      if (validLat(_safeGet(pt, 'lat', null)) === null || validLng(_safeGet(pt, 'lng', null)) === null) return false;
      const pid = _safeGet(pt, 'id', null);
      if (!_isPlaceholder(pid)) { const key = _canon(pid); if (seenSave.has(key)) return false; seenSave.add(key); }
      return true;
    }).slice(-200);
    store.setItem(GPS_BREADCRUMBS_STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch (err) {
    console.error('Failed to save GPS breadcrumbs store:', err);
    return false;
  }
}

/**
 * Clears breadcrumb trail from storage.
 * @param {Storage} [storage]
 * @returns {boolean}
 */
export function clearGpsBreadcrumbsStore(storage = null) {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    store.removeItem(GPS_BREADCRUMBS_STORAGE_KEY);
    return true;
  } catch (err) {
    console.error('Failed to clear GPS breadcrumbs store:', err);
    return false;
  }
}

/**
 * Records a new GPS telemetry breadcrumb point.
 * @param {object} fix - { lat, lng, accuracy, speed, heading, batteryLevel, technicianId, activeOrderId, timestamp }
 * @param {Storage} [storage]
 * @param {object} [options] - { maxAccuracyMeters: 60 }
 * @returns {{ success: boolean, point: object|null, reason?: string }}
 */
export function recordGpsBreadcrumb(fix, storage = null, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const lat = validLat(_safeGet(fix, 'lat', null));
  const lng = validLng(_safeGet(fix, 'lng', null));
  if (lat === null || lng === null) {
    return { success: false, point: null, reason: 'Invalid coordinates' };
  }
  const maxRaw = strictNum(_safeGet(opts, 'maxAccuracyMeters', null));
  const maxAccuracy = maxRaw !== null && maxRaw > 0 ? Math.min(5000, maxRaw) : 75;
  const accIn = _safeGet(fix, 'accuracy', null);
  const accuracy = accIn === null ? 10 : strictNum(accIn);
  if (accuracy === null || accuracy < 0 || accuracy > maxAccuracy) {
    return { success: false, point: null, reason: `Fix accuracy ${accuracy}m exceeds threshold ${maxAccuracy}m` };
  }
  const nearest = findNearestFieldNode(lat, lng);
  const speedRaw = strictNum(_safeGet(fix, 'speed', null));
  const headingRaw = strictNum(_safeGet(fix, 'heading', null));
  const batteryRaw = strictNum(_safeGet(fix, 'batteryLevel', null));
  const breadcrumb = {
    id: `fix-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    lat: Math.round(lat * 1000000) / 1000000,
    lng: Math.round(lng * 1000000) / 1000000,
    accuracy: Math.round(accuracy * 10) / 10,
    speed: speedRaw !== null && speedRaw >= 0 && speedRaw <= 300 ? Math.round(speedRaw * 10) / 10 : null,
    heading: headingRaw !== null ? ((Math.round(headingRaw) % 360) + 360) % 360 : null,
    batteryLevel: batteryRaw !== null ? Math.max(0, Math.min(100, Math.round(batteryRaw))) : null,
    technicianId: cleanText(_safeGet(fix, 'technicianId', null), 'TECH-SHAH-01'),
    activeOrderId: cleanText(_safeGet(fix, 'activeOrderId', null), null),
    timestamp: validIso(_safeGet(fix, 'timestamp', null)) || new Date().toISOString(),
    nearestNodeId: nearest.node ? nearest.node.id : null,
    nearestNodeDistanceMeters: nearest.distanceMeters,
    isInsideGeofence: nearest.isWithinGeofence
  };

  const current = getGpsBreadcrumbsStore(storage);
  current.push(breadcrumb);
  saveGpsBreadcrumbsStore(current, storage);

  return { success: true, point: breadcrumb };
}

/**
 * Computes telemetry KPIs and summary metrics across recorded breadcrumbs.
 * @param {Array<object>} breadcrumbs
 * @returns {object} Telemetry summary
 */
export function calculateBreadcrumbMetrics(breadcrumbs) {
  const seenMetric = new Set();
  const points = Array.isArray(breadcrumbs)
    ? breadcrumbs.filter(pt => {
        if (!pt || typeof pt !== 'object') return false;
        if (validLat(_safeGet(pt, 'lat', null)) === null || validLng(_safeGet(pt, 'lng', null)) === null) return false;
        const pid = _safeGet(pt, 'id', null);
        if (!_isPlaceholder(pid)) { const key = _canon(pid); if (seenMetric.has(key)) return false; seenMetric.add(key); }
        return true;
      })
    : [];
  breadcrumbs = points;
  if (breadcrumbs.length === 0) {
    return {
      totalFixes: 0,
      totalDistanceMeters: 0,
      totalDistanceKm: 0,
      averageSpeedKmh: 0,
      durationMinutes: 0,
      latestFix: null,
      firstFix: null,
      batteryDrainPercent: 0,
      geofenceEncounters: 0
    };
  }

  let totalDistance = 0;
  let speedSum = 0;
  let speedCount = 0;
  let geofenceCount = 0;

  for (let i = 0; i < breadcrumbs.length; i++) {
    const pt = breadcrumbs[i];
    if (flagVal(_safeGet(pt, 'isInsideGeofence', null))) {
      geofenceCount++;
    }
    const spd = strictNum(_safeGet(pt, 'speed', null));
    if (spd !== null && spd > 0 && spd <= 300) {
      speedSum += spd;
      speedCount++;
    }

    if (i > 0) {
      const prev = breadcrumbs[i - 1];
      const dist = haversineDistanceMeters(_safeGet(prev, 'lat', null), _safeGet(prev, 'lng', null), _safeGet(pt, 'lat', null), _safeGet(pt, 'lng', null));
      totalDistance += dist;
    }
  }

  const firstFix = breadcrumbs[0];
  const latestFix = breadcrumbs[breadcrumbs.length - 1];

  let durationMinutes = 0;
  const iso0 = validIso(_safeGet(firstFix, 'timestamp', null)); const iso1 = validIso(_safeGet(latestFix, 'timestamp', null));
  if (iso0 && iso1) {
    const t0 = new Date(iso0).getTime(); const t1 = new Date(iso1).getTime();
    if (t1 >= t0) durationMinutes = Math.round((t1 - t0) / 60000 * 10) / 10;
  }
  let batteryDrain = 0;
  const bat0 = strictNum(_safeGet(firstFix, 'batteryLevel', null)); const bat1 = strictNum(_safeGet(latestFix, 'batteryLevel', null));
  if (bat0 !== null && bat1 !== null) {
    const c0 = Math.max(0, Math.min(100, bat0)); const c1 = Math.max(0, Math.min(100, bat1));
    batteryDrain = Math.max(0, c0 - c1);
  }

  return {
    totalFixes: breadcrumbs.length,
    totalDistanceMeters: Math.round(totalDistance * 10) / 10,
    totalDistanceKm: Math.round(totalDistance / 100) / 10,
    averageSpeedKmh: speedCount > 0 ? Math.round((speedSum / speedCount) * 10) / 10 : 0,
    durationMinutes,
    latestFix,
    firstFix,
    batteryDrainPercent: batteryDrain,
    geofenceEncounters: geofenceCount
  };
}

/**
 * Formats a field technician location share message for WhatsApp / SMS dispatch.
 * @param {object} fix
 * @param {object} [nearestNode]
 * @param {string} [activeOrderId]
 * @returns {string} WhatsApp-ready text with Google Maps hyperlink
 */
export function generateTechnicianLocationShare(fix, nearestNode = null, activeOrderId = null) {
  const lat = validLat(_safeGet(fix, 'lat', null));
  const lng = validLng(_safeGet(fix, 'lng', null));
  if (lat === null || lng === null) {
    return 'Technician location not available.';
  }
  const techId = cleanText(_safeGet(fix, 'technicianId', null), 'Field Lineman');
  const orderTag = cleanText(activeOrderId, null) || cleanText(_safeGet(fix, 'activeOrderId', null), null) || 'General Patrol';
  const nodeLat = validLat(_safeGet(nearestNode, 'lat', null));
  const nodeLng = validLng(_safeGet(nearestNode, 'lng', null));
  const nodeOk = nodeLat !== null && nodeLng !== null;
  const nodeInfo = nodeOk
    ? `${cleanText(_safeGet(nearestNode, 'name', null), 'Shahdara Network Zone')} (${Math.round(haversineDistanceMeters(lat, lng, nodeLat, nodeLng))}m)`
    : 'Shahdara Network Zone';
  const iso = validIso(_safeGet(fix, 'timestamp', null));
  const timeStr = iso
    ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : 'Just now';
  const batRaw = strictNum(_safeGet(fix, 'batteryLevel', null));
  const batStr = batRaw !== null ? `${Math.max(0, Math.min(100, Math.round(batRaw)))}%` : 'N/A';
  const accRaw = strictNum(_safeGet(fix, 'accuracy', null));
  const accStr = accRaw !== null && accRaw >= 0 && accRaw <= 1000 ? `±${Math.round(accRaw * 10) / 10}m` : 'GPS Standard';

  return `📍 *Shahdara ISP Field Dispatch - Live Location*
👤 *Tech:* ${techId}
🏷 *Work Order:* ${orderTag}
🏢 *Nearest Node:* ${nodeInfo}
🎯 *GPS Precision:* ${accStr} | 🔋 *Battery:* ${batStr}
⏰ *Time:* ${timeStr}
🗺 *Google Maps:* https://maps.google.com/?q=${lat},${lng}`;
}

/**
 * Generates an SVG aerial radar / path map of technician breadcrumbs relative to Shahdara OSP nodes.
 * @param {Array<object>} breadcrumbs
 * @param {object} [options]
 * @returns {string} SVG markup string
 */
export function renderMobileGpsBreadcrumbsSvg(breadcrumbs = [], options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const wRaw = strictNum(_safeGet(opts, 'width', null)); const hRaw = strictNum(_safeGet(opts, 'height', null));
  const width = Math.round(Math.max(280, Math.min(1200, wRaw !== null ? wRaw : 420)));
  const height = Math.round(Math.max(180, Math.min(780, hRaw !== null ? hRaw : 260)));
  const validPoints = (Array.isArray(breadcrumbs) ? breadcrumbs : [])
    .filter(b => b && typeof b === 'object' && validLat(_safeGet(b, 'lat', null)) !== null && validLng(_safeGet(b, 'lng', null)) !== null)
    .map(b => ({ lat: validLat(_safeGet(b, 'lat', null)), lng: validLng(_safeGet(b, 'lng', null)), heading: _safeGet(b, 'heading', null) }));
  breadcrumbs = validPoints;
  const allPoints = [...SHAHDARA_FIELD_NODES, ...validPoints.map(b => ({ lat: b.lat, lng: b.lng }))];

  let minLat = 31.600;
  let maxLat = 31.650;
  let minLng = 74.250;
  let maxLng = 74.315;

  if (allPoints.length > 0) {
    minLat = Math.min(...allPoints.map(p => p.lat)) - 0.004;
    maxLat = Math.max(...allPoints.map(p => p.lat)) + 0.004;
    minLng = Math.min(...allPoints.map(p => p.lng)) - 0.004;
    maxLng = Math.max(...allPoints.map(p => p.lng)) + 0.004;
  }

  const padX = 35;
  const padY = 30;
  const mapW = width - padX * 2;
  const mapH = height - padY * 2;

  const projectX = (lng) => {
    const norm = (lng - minLng) / (maxLng - minLng || 1);
    return Math.round((padX + norm * mapW) * 10) / 10;
  };

  const projectY = (lat) => {
    // Invert latitude so North is top
    const norm = (maxLat - lat) / (maxLat - minLat || 1);
    return Math.round((padY + norm * mapH) * 10) / 10;
  };

  // Build grid lines
  const gridLines = [];
  for (let step = 1; step <= 3; step++) {
    const gy = padY + (mapH / 4) * step;
    const gx = padX + (mapW / 4) * step;
    gridLines.push(`<line x1="${padX}" y1="${gy}" x2="${width - padX}" y2="${gy}" stroke="#1e293b" stroke-dasharray="3,3" stroke-width="1"/>`);
    gridLines.push(`<line x1="${gx}" y1="${padY}" x2="${gx}" y2="${height - padY}" stroke="#1e293b" stroke-dasharray="3,3" stroke-width="1"/>`);
  }

  // Build OSP node markers & geofence rings
  const nodeMarkers = SHAHDARA_FIELD_NODES.map(node => {
    const nx = projectX(node.lng);
    const ny = projectY(node.lat);
    const color = node.type === 'odf' ? '#0ea5e9' : node.type === 'olt' ? '#8b5cf6' : '#f59e0b';
    return `
      <g class="gps-svg-node" data-node-id="${node.id}">
        <!-- Geofence perimeter ring -->
        <circle cx="${nx}" cy="${ny}" r="16" fill="${color}" fill-opacity="0.08" stroke="${color}" stroke-opacity="0.4" stroke-dasharray="2,2" stroke-width="1.2"/>
        <!-- Core Node Icon -->
        <rect x="${nx - 5}" y="${ny - 5}" width="10" height="10" rx="2" fill="${color}" stroke="#ffffff" stroke-width="1.5"/>
        <text x="${nx}" y="${ny + 14}" font-size="8" fill="#cbd5e1" text-anchor="middle" font-family="monospace">${node.code}</text>
      </g>
    `;
  }).join('');

  // Build breadcrumb polyline path & waypoints
  let pathD = '';
  const waypointCircles = [];
  let latestPoint = null;

  if (Array.isArray(breadcrumbs) && breadcrumbs.length > 0) {
    breadcrumbs.forEach((pt, idx) => {
      const px = projectX(pt.lng);
      const py = projectY(pt.lat);

      if (idx === 0) {
        pathD += `M ${px} ${py}`;
      } else {
        pathD += ` L ${px} ${py}`;
      }

      const isLast = idx === breadcrumbs.length - 1;
      if (isLast) {
        latestPoint = { px, py, pt };
      } else {
        waypointCircles.push(`<circle cx="${px}" cy="${py}" r="2.5" fill="#38bdf8" opacity="0.6"/>`);
      }
    });
  }

  const pathMarkup = pathD
    ? `<path d="${pathD}" fill="none" stroke="#0284c7" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />`
    : '';

  // Current position pulsing radar & arrow
  let latestMarker = '';
  if (latestPoint) {
    const { px, py, pt } = latestPoint;
    const headingRaw = strictNum(_safeGet(pt, 'heading', null));
    const heading = headingRaw !== null && Math.abs(headingRaw) <= 720 ? ((Math.round(headingRaw) % 360) + 360) % 360 : 0;
    latestMarker = `
      <g class="gps-svg-live-tech" transform="translate(${px}, ${py})">
        <circle cx="0" cy="0" r="14" fill="#10b981" fill-opacity="0.25">
          <animate attributeName="r" values="8;18;8" dur="2s" repeatCount="indefinite" />
          <animate attributeName="fill-opacity" values="0.4;0.05;0.4" dur="2s" repeatCount="indefinite" />
        </circle>
        <circle cx="0" cy="0" r="6" fill="#10b981" stroke="#ffffff" stroke-width="2"/>
        <g transform="rotate(${heading})">
          <polygon points="0,-12 4,-4 -4,-4" fill="#10b981" stroke="#064e3b" stroke-width="0.8"/>
        </g>
        <text x="0" y="-15" font-size="9" font-weight="bold" fill="#34d399" text-anchor="middle">LIVE TECH</text>
      </g>
    `;
  }

  return `
    <svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" class="gps-breadcrumbs-svg">
      <defs>
        <radialGradient id="radarGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#0284c7" stop-opacity="0.15"/>
          <stop offset="100%" stop-color="#0b1120" stop-opacity="0"/>
        </radialGradient>
      </defs>

      <!-- Background & grid -->
      <rect x="0" y="0" width="${width}" height="${height}" fill="#0b1120" rx="10"/>
      <rect x="${padX}" y="${padY}" width="${mapW}" height="${mapH}" fill="url(#radarGlow)" stroke="#334155" stroke-width="1"/>
      ${gridLines.join('')}

      <!-- OSP Nodes -->
      ${nodeMarkers}

      <!-- Breadcrumbs Path -->
      ${pathMarkup}
      ${waypointCircles.join('')}

      <!-- Live Technician Marker -->
      ${latestMarker}

      <!-- Header & Scale bar -->
      <text x="${padX}" y="${padY - 10}" fill="#94a3b8" font-size="10" font-weight="bold" font-family="sans-serif">SHAHDARA OSP FIELD RADAR</text>
      <text x="${width - padX}" y="${padY - 10}" fill="#38bdf8" font-size="9" text-anchor="end" font-family="monospace">HAWS-WGS84</text>
      <g transform="translate(${padX}, ${height - padY + 16})">
        <line x1="0" y1="0" x2="60" y2="0" stroke="#64748b" stroke-width="2"/>
        <line x1="0" y1="-3" x2="0" y2="3" stroke="#64748b" stroke-width="1.5"/>
        <line x1="60" y1="-3" x2="60" y2="3" stroke="#64748b" stroke-width="1.5"/>
        <text x="30" y="9" font-size="8" fill="#64748b" text-anchor="middle" font-family="sans-serif">~1.5 km</text>
      </g>
    </svg>
  `;
}

/**
 * Sets up and binds interactive events for the Technician GPS Breadcrumb Mobile Modal.
 * @param {object} options
 */
export function setupMobileGpsBreadcrumbsModal(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  options = opts;
  const modal = _safeGet(opts, 'modalElement', null) || (typeof document !== 'undefined' ? document.getElementById('mobileGpsBreadcrumbsModal') : null);
  if (!modal) return;
  if (modal.dataset && modal.dataset.gpsWired === '1') return;
  if (modal.dataset) modal.dataset.gpsWired = '1';

  const storage = _safeGet(options, 'storage', null) || (typeof localStorage !== 'undefined' ? localStorage : null);

  const containerSvg = modal.querySelector('#gpsModalSvgContainer');
  const statsFixes = modal.querySelector('#gpsStatFixes');
  const statsDistance = modal.querySelector('#gpsStatDistance');
  const statsSpeed = modal.querySelector('#gpsStatSpeed');
  const statsGeofence = modal.querySelector('#gpsStatGeofence');
  const nearestNodeName = modal.querySelector('#gpsNearestNodeName');
  const nearestNodeDist = modal.querySelector('#gpsNearestNodeDist');

  const btnMockPing = modal.querySelector('#btnGpsMockPing');
  const btnRealFix = modal.querySelector('#btnGpsRealFix');
  const btnShareLocation = modal.querySelector('#btnGpsShareLocation');
  const btnClearTrail = modal.querySelector('#btnGpsClearTrail');
  const closeBtn = modal.querySelector('#closeMobileGpsBreadcrumbsModal');

  function renderModalState() {
    const breadcrumbs = getGpsBreadcrumbsStore(storage);
    const metrics = calculateBreadcrumbMetrics(breadcrumbs);

    if (containerSvg) {
      containerSvg.innerHTML = renderMobileGpsBreadcrumbsSvg(breadcrumbs);
    }
    if (statsFixes) statsFixes.textContent = String(metrics.totalFixes);
    if (statsDistance) statsDistance.textContent = `${metrics.totalDistanceKm} km (${metrics.totalDistanceMeters}m)`;
    if (statsSpeed) statsSpeed.textContent = `${metrics.averageSpeedKmh} km/h`;
    if (statsGeofence) {
      statsGeofence.textContent = metrics.geofenceEncounters > 0 ? `${metrics.geofenceEncounters} check-ins` : 'Outside';
      statsGeofence.className = metrics.geofenceEncounters > 0 ? 'gps-badge-in' : 'gps-badge-out';
    }

    if (metrics.latestFix) {
      const nearest = findNearestFieldNode(metrics.latestFix.lat, metrics.latestFix.lng);
      if (nearestNodeName && nearest.node) {
        nearestNodeName.textContent = nearest.node.name;
      }
      if (nearestNodeDist) {
        nearestNodeDist.textContent = `${nearest.distanceMeters}m (${nearest.isWithinGeofence ? 'Inside Geofence' : 'Transit'})`;
      }
    } else {
      if (nearestNodeName) nearestNodeName.textContent = 'Shahdara Central ODF';
      if (nearestNodeDist) nearestNodeDist.textContent = 'No fixes recorded';
    }
  }

  if (btnMockPing) {
    btnMockPing.addEventListener('click', () => {
      // Create a simulated technician step moving across Shahdara nodes
      const breadcrumbs = getGpsBreadcrumbsStore(storage);
      let nextLat = 31.6215;
      let nextLng = 74.2820;

      if (breadcrumbs.length > 0) {
        const last = breadcrumbs[breadcrumbs.length - 1];
        // Jitter step towards Baradari or Wandala
        const deltaLat = (Math.random() - 0.45) * 0.0025;
        const deltaLng = (Math.random() - 0.4) * 0.003;
        nextLat = last.lat + deltaLat;
        nextLng = last.lng + deltaLng;
      }

      recordGpsBreadcrumb({
        lat: nextLat,
        lng: nextLng,
        accuracy: 12,
        speed: 18.5,
        heading: 145,
        batteryLevel: 82,
        technicianId: 'TECH-ASIF-04',
        activeOrderId: 'WO-FIBER-492'
      }, storage);

      renderModalState();
    });
  }

  if (btnRealFix && typeof navigator !== 'undefined' && navigator.geolocation) {
    btnRealFix.addEventListener('click', () => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          recordGpsBreadcrumb({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            speed: pos.coords.speed ? pos.coords.speed * 3.6 : null,
            heading: pos.coords.heading,
            batteryLevel: 90,
            technicianId: 'TECH-FIELD-AUTO'
          }, storage);
          renderModalState();
        },
        (err) => {
          const msg = 'GPS Fix failed: ' + (err.message || 'Position unavailable');
          if (typeof window !== 'undefined' && typeof window.toast === 'function') {
            window.toast(msg);
          } else if (typeof alert === 'function') {
            alert(msg);
          }
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    });
  }

  if (btnShareLocation) {
    btnShareLocation.addEventListener('click', () => {
      const breadcrumbs = getGpsBreadcrumbsStore(storage);
      const metrics = calculateBreadcrumbMetrics(breadcrumbs);
      const fix = metrics.latestFix || {
        lat: 31.6215,
        lng: 74.2820,
        technicianId: 'TECH-ASIF-04',
        accuracy: 10,
        batteryLevel: 85
      };
      const nearest = findNearestFieldNode(fix.lat, fix.lng);
      const text = generateTechnicianLocationShare(fix, nearest.node, fix.activeOrderId);

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => {
          if (typeof window !== 'undefined' && typeof window.toast === 'function') {
            window.toast('Technician location copied to clipboard! Opening WhatsApp...');
          }
          window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
        }).catch(() => {
          window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
        });
      } else {
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
      }
    });
  }

  if (btnClearTrail) {
    btnClearTrail.addEventListener('click', async () => {
      const ask = typeof window !== 'undefined' && typeof window.appConfirm === 'function'
        ? await window.appConfirm({
            tone: 'danger',
            title: 'Clear GPS breadcrumb trail?',
            subject: 'Field Tool · GPS Tracking & Radar',
            message: 'All recorded technician GPS breadcrumb trail points and geofencing telemetry will be cleared from this device.',
            confirmLabel: 'Clear trail'
          })
        : (typeof confirm === 'function' ? confirm('Clear technician GPS breadcrumb trail history?') : true);

      if (ask) {
        clearGpsBreadcrumbsStore(storage);
        renderModalState();
        if (typeof window !== 'undefined' && typeof window.toast === 'function') {
          window.toast('GPS breadcrumb trail cleared');
        }
      }
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      modal.close();
    });
  }

  // Multi-surface trigger bindings
  const triggers = [
    '#navGpsBreadcrumbsBtn',
    '#mobileMoreGpsBreadcrumbsBtn',
    '#actionSheetGpsBreadcrumbsBtn',
    '#speedDialGpsBreadcrumbsBtn'
  ];

  triggers.forEach(selector => {
    const el = document.querySelector(selector);
    if (el) {
      el.addEventListener('click', () => {
        renderModalState();
        modal.showModal();
      });
    }
  });

  // Initial render when modal opens
  modal.addEventListener('show', renderModalState);
}

// CommonJS support for Node tests
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    GPS_BREADCRUMBS_STORAGE_KEY,
    SHAHDARA_FIELD_NODES,
    haversineDistanceMeters,
    calculateBearingDegrees,
    evaluateNodeGeofence,
    findNearestFieldNode,
    getGpsBreadcrumbsStore,
    saveGpsBreadcrumbsStore,
    clearGpsBreadcrumbsStore,
    recordGpsBreadcrumb,
    calculateBreadcrumbMetrics,
    generateTechnicianLocationShare,
    renderMobileGpsBreadcrumbsSvg,
    setupMobileGpsBreadcrumbsModal
  };
}
