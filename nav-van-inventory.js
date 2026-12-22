import { formatPKR } from './core.js';
import { triggerHaptic } from './nav.js';

/**
 * Technician Vehicle Inventory Quick-Transfer Dialog & Mobile Stock Transfer Drawer
 * Manages mobile rolling stock carried on technician vans and response bikes
 * (ONUs, drop cable coils, patch cords, splitters, fast connectors), supporting
 * warehouse-to-van checkouts and road-side inter-technician stock transfers.
 */

export const VEHICLE_STORAGE_KEY = 'shahdara_tech_vehicle_inventory_v1';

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


export const SHAHDARA_VEHICLE_FLEET = [
  {
    id: 'warehouse',
    name: 'Central Shahdara Base Depot',
    code: 'WH-MAIN',
    type: 'depot',
    technician: 'Bilal Ahmad (Depot Master)',
    primarySector: 'Railway Station Yard',
    licensePlate: 'WH-01-LHR',
    icon: 'depot'
  },
  {
    id: 'van-01',
    name: 'Van 1 - Tariq Fiber Splicing Unit',
    code: 'VAN-01',
    type: 'van',
    technician: 'Tariq Mehmood & Asif',
    primarySector: 'Vandala Road & Zia Town',
    licensePlate: 'LEB-24-4112',
    icon: 'van'
  },
  {
    id: 'van-02',
    name: 'Van 2 - Riverfront & Baradari Dispatch',
    code: 'VAN-02',
    type: 'van',
    technician: 'Khurram Shehzad',
    primarySector: 'Baradari Road & Ravi Pier',
    licensePlate: 'LEA-23-8871',
    icon: 'van'
  },
  {
    id: 'bike-saad',
    name: 'Bike 3 - Saad Quick Response Unit',
    code: 'BIKE-03',
    type: 'bike',
    technician: 'Saad Khan',
    primarySector: 'Shahdara Town & Old Town',
    licensePlate: 'LEM-22-6019',
    icon: 'bike'
  },
  {
    id: 'van-04',
    name: 'Van 4 - Farhan Installation Truck',
    code: 'VAN-04',
    type: 'van',
    technician: 'Farhan Ali & Imran',
    primarySector: 'Saeed Park & Jia Musa',
    licensePlate: 'LEC-24-1904',
    icon: 'van'
  }
];

export const SHAHDARA_STANDARD_HARDWARE = [
  {
    id: 'onu-gpon',
    name: 'Huawei EchoLife HG8310M GPON ONU',
    sku: 'ONT-GPON-01',
    category: 'CPE Hardware',
    unit: 'pcs',
    minSafeStock: 4,
    defaultVanQty: 6,
    unitValuePkr: 2800
  },
  {
    id: 'onu-xpon-wifi',
    name: 'ZTE F670L Dual-Band XPON ONU',
    sku: 'ONT-XPON-02',
    category: 'CPE Hardware',
    unit: 'pcs',
    minSafeStock: 2,
    defaultVanQty: 3,
    unitValuePkr: 5200
  },
  {
    id: 'drop-cable-roll',
    name: '1-Core FTTH Drop Cable Bow-Type (1000m Reel)',
    sku: 'CAB-DROP-1C',
    category: 'Optical Cable',
    unit: 'meters',
    minSafeStock: 300,
    defaultVanQty: 500,
    unitValuePkr: 18
  },
  {
    id: 'patch-cord-sc-apc-3m',
    name: 'SC/APC to SC/APC Simplex Patch Cord 3m',
    sku: 'COR-SC-3M',
    category: 'Optical Patching',
    unit: 'pcs',
    minSafeStock: 10,
    defaultVanQty: 18,
    unitValuePkr: 220
  },
  {
    id: 'fast-connector-sc-apc',
    name: 'SC/APC Pre-Embedded Fast Assembly Connector',
    sku: 'CON-FAST-APC',
    category: 'Consumables',
    unit: 'pcs',
    minSafeStock: 25,
    defaultVanQty: 40,
    unitValuePkr: 85
  },
  {
    id: 'splitter-plc-1-8',
    name: 'Mini Steel Tube 1:8 PLC Optical Splitter',
    sku: 'SPL-1-8-ST',
    category: 'Passive OSP',
    unit: 'pcs',
    minSafeStock: 3,
    defaultVanQty: 5,
    unitValuePkr: 650
  },
  {
    id: 'splice-protection-sleeves',
    name: 'Heat Shrink Fusion Splice Sleeves 60mm',
    sku: 'SLV-HS-60',
    category: 'Consumables',
    unit: 'pcs',
    minSafeStock: 50,
    defaultVanQty: 80,
    unitValuePkr: 8
  }
];

function escapeXml(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[c]);
}


const _clampQty = v => { const n = strictNum(v); return n === null || n < 1 ? null : Math.min(10000, Math.floor(n)); };
function _sanitizeVehicleStore(parsed) {
  const seen = new Set(); const transfers = [];
  const rawTransfers = _safeGet(parsed, 'transfers', null);
  if (Array.isArray(rawTransfers)) {
    for (const tr of rawTransfers) {
      if (!tr || typeof tr !== 'object') continue;
      const tid = _safeGet(tr, 'id', null);
      if (typeof tid !== 'string' || !tid) continue;
      if (!_isPlaceholder(tid)) { const key = _canon(tid); if (seen.has(key)) continue; seen.add(key); }
      const quantity = _clampQty(_safeGet(tr, 'quantity', null));
      if (quantity === null) continue;
      const srcIn = _safeGet(tr, 'sourceVehicleId', null);
      const dstIn = _safeGet(tr, 'destVehicleId', null);
      const itemIn = _safeGet(tr, 'itemId', null);
      const src = _isPlaceholder(srcIn) ? SHAHDARA_VEHICLE_FLEET[0] : _matchById(SHAHDARA_VEHICLE_FLEET, srcIn);
      const dst = _isPlaceholder(dstIn) ? SHAHDARA_VEHICLE_FLEET[1] : _matchById(SHAHDARA_VEHICLE_FLEET, dstIn);
      const item = _matchById(SHAHDARA_STANDARD_HARDWARE, itemIn);
      if (!src || !dst || !item) continue;
      transfers.push({ ...tr, sourceVehicleId: src.id, destVehicleId: dst.id, itemId: item.id, quantity });
    }
  }
  const overrides = {};
  const rawOverrides = _safeGet(parsed, 'vehicleStockOverrides', null);
  if (rawOverrides && typeof rawOverrides === 'object' && !Array.isArray(rawOverrides)) {
    const entries = Object.entries(rawOverrides);
    const knownKey = key => {
      for (const v of SHAHDARA_VEHICLE_FLEET) for (const h of SHAHDARA_STANDARD_HARDWARE) {
        const canonical = `${v.id}_${h.id}`;
        if (key === canonical) return canonical;
        if (_canon(key).replace(/[\s]+/g, '-') === _canon(canonical)) return canonical;
      }
      return null;
    };
    // Exact shape pehle, canonical alias baad mein sirf khaali jagah par.
    for (const pass of [0, 1]) {
      for (const [key, value] of entries) {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
        if (_isPlaceholder(key)) continue;
        const known = knownKey(key);
        const isExact = known !== null && key === known;
        if (pass === 0 && !isExact && known !== null) continue;
        if (pass === 1 && isExact) continue;
        const n = strictNum(value);
        if (n === null || n < 0) continue;
        const outKey = known || key;
        if (outKey in overrides) continue;
        overrides[outKey] = Math.min(10000, Math.floor(n));
      }
    }
  }
  return { transfers: transfers.slice(0, 100), vehicleStockOverrides: overrides };
}

/**
 * Loads the technician vehicle inventory store from local storage.
 */
export function getVehicleInventoryStore(storage = null) {
  const storeApi = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!storeApi) {
    return { transfers: [], vehicleStockOverrides: {} };
  }
  try {
    const raw = storeApi.getItem(VEHICLE_STORAGE_KEY);
    if (!raw) return { transfers: [], vehicleStockOverrides: {} };
    return _sanitizeVehicleStore(JSON.parse(raw));
  } catch {
    return { transfers: [], vehicleStockOverrides: {} };
  }
}

/**
 * Persists vehicle inventory data into local storage.
 */
export function saveVehicleInventoryStore(store, storage = null) {
  if (!store || typeof store !== 'object' || Array.isArray(store)) return false;
  if (_getterFailed(store, 'transfers') || _getterFailed(store, 'vehicleStockOverrides')) return false;
  const storeApi = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!storeApi) return false;
  try {
    const clean = _sanitizeVehicleStore(store);
    const cleanEmpty = clean.transfers.length === 0 && Object.keys(clean.vehicleStockOverrides).length === 0;
    if (cleanEmpty) {
      const existing = getVehicleInventoryStore(storage);
      if (existing.transfers.length > 0 || Object.keys(existing.vehicleStockOverrides).length > 0) return false;
    }
    storeApi.setItem(VEHICLE_STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

/**
 * Records a vehicle-to-vehicle or warehouse-to-vehicle stock transfer.
 */
export function recordVehicleTransfer(transferInput, storage = null) {
  if (!transferInput || typeof transferInput !== 'object') return null;
  if (_getterFailed(transferInput, 'quantity')) return null;
  const srcIn = _safeGet(transferInput, 'sourceVehicleId', null);
  const dstIn = _safeGet(transferInput, 'destVehicleId', null);
  const itemIn = _safeGet(transferInput, 'itemId', null);
  const srcMatch = _isPlaceholder(srcIn) ? SHAHDARA_VEHICLE_FLEET[0] : _matchById(SHAHDARA_VEHICLE_FLEET, srcIn);
  const dstMatch = _isPlaceholder(dstIn) ? SHAHDARA_VEHICLE_FLEET[1] : _matchById(SHAHDARA_VEHICLE_FLEET, dstIn);
  const itemMatch = _isPlaceholder(itemIn) ? SHAHDARA_STANDARD_HARDWARE[0] : _matchById(SHAHDARA_STANDARD_HARDWARE, itemIn);
  if (!srcMatch || !dstMatch || !itemMatch) return null;
  const sourceVehicleId = srcMatch.id;
  const destVehicleId = dstMatch.id;
  const itemId = itemMatch.id;
  if (sourceVehicleId === destVehicleId) return null;
  const qtyIn = _safeGet(transferInput, 'quantity', null);
  const qtyRaw = strictNum(qtyIn === null ? 1 : qtyIn);
  if (qtyRaw === null || qtyRaw < 1) return null;
  const store = getVehicleInventoryStore(storage);
  const sKey0 = `${sourceVehicleId}_${itemId}`;
  const available = sourceVehicleId === 'warehouse'
    ? 1000
    : Math.max(0, Math.floor(store.vehicleStockOverrides[sKey0] ?? getBaseQuantity(sourceVehicleId, itemId)));
  const quantity = Math.min(Math.floor(qtyRaw), available);
  if (quantity < 1) return null;
  const now = new Date();
  const id = `txf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const transfer = {
    id,
    timestamp: validIso(_safeGet(transferInput, 'timestamp', null)) || now.toISOString(),
    sourceVehicleId,
    destVehicleId,
    itemId,
    quantity,
    transferNote: cleanText(_safeGet(transferInput, 'transferNote', null), ''),
    authorizedBy: cleanText(_safeGet(transferInput, 'authorizedBy', null), 'Duty Dispatcher')
  };

  store.transfers.unshift(transfer);
  // Cap history at 100 entries
  if (store.transfers.length > 100) store.transfers = store.transfers.slice(0, 100);

  // Update in-memory overrides
  const overrides = store.vehicleStockOverrides;
  const sKey = `${transfer.sourceVehicleId}_${transfer.itemId}`;
  const dKey = `${transfer.destVehicleId}_${transfer.itemId}`;

  if (transfer.sourceVehicleId !== 'warehouse') {
    const curSrc = Number(overrides[sKey] ?? getBaseQuantity(transfer.sourceVehicleId, transfer.itemId));
    overrides[sKey] = Math.max(0, curSrc - transfer.quantity);
  }

  const curDest = Number(overrides[dKey] ?? getBaseQuantity(transfer.destVehicleId, transfer.itemId));
  overrides[dKey] = curDest + transfer.quantity;

  saveVehicleInventoryStore(store, storage);
  return transfer;
}

function getBaseQuantity(vehicleId, itemId) {
  if (vehicleId === 'warehouse') return 1000;
  const item = SHAHDARA_STANDARD_HARDWARE.find(h => h.id === itemId);
  if (!item) return 10;
  if (vehicleId === 'bike-saad') {
    return Math.max(1, Math.round(item.defaultVanQty * 0.4));
  }
  return item.defaultVanQty;
}

/**
 * Calculates current on-vehicle inventory levels, valuation, and low-stock warnings.
 */
export function calculateVehicleStock(state, vehicleId = 'van-01', storage = null) {
  const store = getVehicleInventoryStore(storage);
  const vehicle = _matchById(SHAHDARA_VEHICLE_FLEET, vehicleId) || SHAHDARA_VEHICLE_FLEET[1];

  let totalItemsCount = 0;
  let totalValuePkr = 0;
  let lowStockCount = 0;
  let depletedCount = 0;

  const stockRows = SHAHDARA_STANDARD_HARDWARE.map(hardware => {
    const overrideKey = `${vehicle.id}_${hardware.id}`;
    const rawOnHand = store.vehicleStockOverrides[overrideKey];
    const parsedOnHand = strictNum(rawOnHand);
    let onHand = parsedOnHand !== null && parsedOnHand >= 0
      ? Math.min(10000, Math.floor(parsedOnHand))
      : getBaseQuantity(vehicle.id, hardware.id);

    const minSafe = vehicle.id === 'bike-saad'
      ? Math.max(1, Math.round(hardware.minSafeStock * 0.5))
      : hardware.minSafeStock;

    let itemStatus = 'optimal';
    if (onHand === 0) {
      itemStatus = 'depleted';
      depletedCount++;
    } else if (onHand < minSafe) {
      itemStatus = 'low-stock';
      lowStockCount++;
    }

    const itemValue = onHand * hardware.unitValuePkr;
    totalItemsCount += onHand;
    totalValuePkr += itemValue;

    return {
      hardware,
      onHand,
      minSafe,
      itemStatus,
      itemValue,
      fillRatio: minSafe > 0 ? Math.min(2.0, Math.round((onHand / minSafe) * 100) / 100) : 1
    };
  });

  let vehicleStatus = 'optimal';
  let badgeClass = 'badge-success';
  let statusLabel = 'Well Stocked';

  if (depletedCount > 0) {
    vehicleStatus = 'depleted';
    badgeClass = 'badge-danger';
    statusLabel = 'Critical Stock Depleted';
  } else if (lowStockCount > 0) {
    vehicleStatus = 'low-stock';
    badgeClass = 'badge-warning';
    statusLabel = 'Restock Recommended';
  }

  // Filter transfers involving this vehicle
  const recentVehicleTransfers = store.transfers
    .filter(t => t.sourceVehicleId === vehicle.id || t.destVehicleId === vehicle.id)
    .slice(0, 10);

  return {
    vehicle,
    stockRows,
    totalItemsCount,
    totalValuePkr,
    lowStockCount,
    depletedCount,
    vehicleStatus,
    badgeClass,
    statusLabel,
    recentTransfers: recentVehicleTransfers,
    allTransfersCount: store.transfers.length
  };
}

/**
 * Generates an accessible, theme-aware pure SVG diagram depicting technician van cargo bay rack shelves.
 */
export function renderVehicleInventorySvg(summary) {
  if (!summary || typeof summary !== 'object' || !_safeGet(summary, 'vehicle', null) || typeof _safeGet(summary, 'vehicle', null) !== 'object') {
    return `<div class="chart-empty-state">No vehicle inventory summary available.</div>`;
  }
  const vehicleIn = _safeGet(summary, 'vehicle', {});
  const vehicle = {
    name: cleanText(_safeGet(vehicleIn, 'name', null), 'Vehicle'),
    code: cleanText(_safeGet(vehicleIn, 'code', null), 'VAN'),
    licensePlate: cleanText(_safeGet(vehicleIn, 'licensePlate', null), 'N/A'),
    primarySector: cleanText(_safeGet(vehicleIn, 'primarySector', null), 'Shahdara'),
    technician: cleanText(_safeGet(vehicleIn, 'technician', null), 'Field Team')
  };
  const writtenStatus = _canonWord(_safeGet(summary, 'vehicleStatus', null));
  const rawRows = Array.isArray(_safeGet(summary, 'stockRows', null)) ? _safeGet(summary, 'stockRows', []) : [];
  const stockRows = rawRows.filter(row => row && typeof row === 'object'
    && _safeGet(row, 'hardware', null) && typeof _safeGet(row, 'hardware', null) === 'object'
    && !_getterFailed(row, 'onHand')).map(row => {
    const hardwareIn = _safeGet(row, 'hardware', {});
    const onHandRaw = strictNum(_safeGet(row, 'onHand', null));
    const minSafeRaw = strictNum(_safeGet(row, 'minSafe', null));
    const valueRaw = strictNum(_safeGet(row, 'itemValue', null));
    const fillRaw = strictNum(_safeGet(row, 'fillRatio', null));
    const onHand = onHandRaw !== null && onHandRaw >= 0 ? Math.min(10000, Math.floor(onHandRaw)) : 0;
    const minSafe = minSafeRaw !== null && minSafeRaw >= 0 ? Math.min(10000, Math.floor(minSafeRaw)) : 0;
    const derived = onHand === 0 ? 'depleted' : (minSafe > 0 && onHand < minSafe ? 'low-stock' : 'optimal');
    const written = _canonWord(_safeGet(row, 'itemStatus', null));
    const rank = { depleted: 0, 'low-stock': 1, optimal: 2 };
    const itemStatus = written in rank && rank[written] < rank[derived] ? written : derived;
    return {
      hardware: {
        name: cleanText(_safeGet(hardwareIn, 'name', null), 'Unknown item'),
        unit: cleanText(_safeGet(hardwareIn, 'unit', null), 'units')
      },
      onHand,
      minSafe,
      itemStatus,
      itemValue: valueRaw !== null && valueRaw >= 0 ? Math.min(100000000, valueRaw) : 0,
      fillRatio: fillRaw !== null ? Math.max(0, Math.min(2, fillRaw)) : 0
    };
  });
  const lowRaw = strictNum(_safeGet(summary, 'lowStockCount', null));
  const depRaw = strictNum(_safeGet(summary, 'depletedCount', null));
  const lowStockCount = lowRaw !== null && lowRaw >= 0 ? Math.min(10000, Math.floor(lowRaw)) : 0;
  const depletedCount = depRaw !== null && depRaw >= 0 ? Math.min(10000, Math.floor(depRaw)) : 0;
  const derivedStatus = depletedCount > 0 || stockRows.some(r => r.itemStatus === 'depleted') ? 'depleted'
    : (lowStockCount > 0 || stockRows.some(r => r.itemStatus === 'low-stock') ? 'low-stock' : 'optimal');
  const rankV = { depleted: 0, 'low-stock': 1, optimal: 2 };
  const vehicleStatus = writtenStatus in rankV && rankV[writtenStatus] < rankV[derivedStatus] ? writtenStatus : derivedStatus;
  const derivedLabel = vehicleStatus === 'depleted' ? 'Critical Stock Depleted'
    : (vehicleStatus === 'low-stock' ? 'Restock Recommended' : 'Well Stocked');
  const statusLabel = escapeXml(cleanText(_safeGet(summary, 'statusLabel', null), derivedLabel));
  const width = 560;
  const height = 300;

  const statusColor = vehicleStatus === 'depleted'
    ? '#ef4444'
    : (vehicleStatus === 'low-stock' ? '#f59e0b' : '#10b981');

  // Draw 6 shelf slots inside vehicle cargo rack
  let shelvesSvg = '';
  const rowsToDraw = stockRows.slice(0, 6);

  rowsToDraw.forEach((row, i) => {
    const col = i % 2;
    const shelfIndex = Math.floor(i / 2);
    const x = 30 + (col * 250);
    const y = 60 + (shelfIndex * 68);

    const barW = Math.min(130, Math.round(Math.min(1.5, row.fillRatio) * 85));
    const itemColor = row.itemStatus === 'depleted'
      ? '#ef4444'
      : (row.itemStatus === 'low-stock' ? '#f59e0b' : '#10b981');

    shelvesSvg += `
      <g class="van-shelf-bin" transform="translate(${x}, ${y})">
        <!-- Shelf Compartment Box -->
        <rect x="0" y="0" width="235" height="58" rx="6" fill="var(--bg-card, #ffffff)" stroke="var(--line, #e2e8f0)" stroke-width="1.2" />

        <!-- Bin Title & SKU -->
        <text x="10" y="18" font-family="'Manrope', system-ui, sans-serif" font-size="11" font-weight="700" fill="var(--ink, #0f172a)">
          ${escapeXml(row.hardware.name.length > 25 ? row.hardware.name.slice(0, 24) + '…' : row.hardware.name)}
        </text>
        <text x="10" y="32" font-family="'DM Sans', system-ui, sans-serif" font-size="9" fill="var(--muted, #64748b)">
          Min Safe: ${row.minSafe} ${escapeXml(row.hardware.unit)} | Value: ${formatPKR(row.itemValue)}
        </text>

        <!-- Stock level bar gauge -->
        <rect x="10" y="38" width="130" height="10" rx="3" fill="var(--bg-subtle, #f1f5f9)" />
        <rect x="10" y="38" width="${barW}" height="10" rx="3" fill="${itemColor}" />

        <!-- Quantity Pill -->
        <rect x="155" y="24" width="70" height="24" rx="4" fill="${row.itemStatus === 'depleted' ? '#fee2e2' : (row.itemStatus === 'low-stock' ? '#fef3c7' : 'var(--bg-subtle, #f1f5f9)')}" />
        <text x="190" y="40" font-family="monospace" font-size="12" font-weight="800" text-anchor="middle" fill="${itemColor}">
          ${row.onHand} <tspan font-size="9" font-weight="500">${escapeXml(row.hardware.unit)}</tspan>
        </text>
      </g>
    `;
  });

  return `
    <svg class="chart-svg van-inventory-svg nav-fluid-svg" viewBox="0 0 ${width} ${height}" width="100%" role="img"
      aria-label="Technician Vehicle Cargo Bay Inventory Rack Visualizer">
      <defs>
        <linearGradient id="vanRoofGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#334155" />
          <stop offset="100%" stop-color="#1e293b" />
        </linearGradient>
      </defs>

      <!-- Vehicle Hull Outline -->
      <rect x="10" y="10" width="540" height="280" rx="12" fill="var(--bg-subtle, #f8fafc)" stroke="var(--line-strong, #cbd5e1)" stroke-width="1.5" />

      <!-- Vehicle Header Strip -->
      <path d="M 10 22 C 10 15, 15 10, 22 10 L 538 10 C 545 10, 550 15, 550 22 L 550 44 L 10 44 Z" fill="url(#vanRoofGrad)" />
      <text x="25" y="32" font-family="'Manrope', system-ui, sans-serif" font-size="12" font-weight="800" fill="#ffffff">
        ${escapeXml(vehicle.name)} [${escapeXml(vehicle.code)}]
      </text>
      <text x="400" y="32" font-family="'DM Sans', system-ui, sans-serif" font-size="10" font-weight="600" fill="#94a3b8">
        Plate: ${escapeXml(vehicle.licensePlate)} | ${escapeXml(vehicle.primarySector)}
      </text>

      <!-- Shelves Grid -->
      ${shelvesSvg}

      <!-- Bottom Chassis Toolbar -->
      <rect x="25" y="266" width="510" height="18" rx="3" fill="var(--bg-card, #ffffff)" stroke="var(--line, #e2e8f0)" />
      <text x="35" y="279" font-family="'DM Sans', system-ui, sans-serif" font-size="10" fill="var(--muted, #64748b)">
        Custodians: <tspan font-weight="700" fill="var(--ink, #0f172a)">${escapeXml(vehicle.technician)}</tspan>
      </text>
      <text x="350" y="279" font-family="'DM Sans', system-ui, sans-serif" font-size="10" font-weight="700" fill="${statusColor}">
        ${statusLabel} (${lowStockCount} Low / ${depletedCount} Depleted)
      </text>
    </svg>
  `;
}

/**
 * Generates an official technician stock transfer authorization slip formatted for WhatsApp.
 */
export function generateVehicleTransferReceipt(transfer) {
  if (!transfer || typeof transfer !== 'object') return 'No transfer record available.';
  const qtyRaw = strictNum(_safeGet(transfer, 'quantity', null));
  const quantity = qtyRaw !== null && qtyRaw >= 1 ? Math.min(10000, Math.floor(qtyRaw)) : 1;
  const sVehicle = _matchById(SHAHDARA_VEHICLE_FLEET, _safeGet(transfer, 'sourceVehicleId', null)) || { name: cleanText(_safeGet(transfer, 'sourceVehicleId', null), 'Unknown'), technician: 'Unknown' };
  const dVehicle = _matchById(SHAHDARA_VEHICLE_FLEET, _safeGet(transfer, 'destVehicleId', null)) || { name: cleanText(_safeGet(transfer, 'destVehicleId', null), 'Unknown'), technician: 'Unknown' };
  const hardware = _matchById(SHAHDARA_STANDARD_HARDWARE, _safeGet(transfer, 'itemId', null)) || { name: cleanText(_safeGet(transfer, 'itemId', null), 'Unknown item'), unit: 'units', unitValuePkr: 0, category: 'General' };
  const unitRaw = strictNum(hardware.unitValuePkr);
  const estValuePkr = (unitRaw !== null && unitRaw >= 0 ? unitRaw : 0) * quantity;
  const iso = validIso(_safeGet(transfer, 'timestamp', null)) || new Date().toISOString();
  const dateStr = iso.replace('T', ' ').slice(0, 19);
  const refId = cleanText(_safeGet(transfer, 'id', null), 'N/A');
  const note = cleanText(_safeGet(transfer, 'transferNote', null), 'Road-side emergency restock during active work order.');
  const approvedBy = cleanText(_safeGet(transfer, 'authorizedBy', null), 'Duty Dispatcher');

  return [
    `================================================================`,
    `SHAHDARA ISP FIELD STOCK TRANSFER RECEIPT & CUSTODY SLIP`,
    `Transfer Ref: [${refId}] | Logged: ${dateStr} PKT`,
    `================================================================`,
    `ORIGIN / SOURCE VEHICLE:`,
    `  - Unit       : ${sVehicle.name} (${sVehicle.code || 'DEPOT'})`,
    `  - Custodian  : ${sVehicle.technician}`,
    ``,
    `DESTINATION VEHICLE:`,
    `  - Unit       : ${dVehicle.name} (${dVehicle.code || 'FIELD'})`,
    `  - Custodian  : ${dVehicle.technician}`,
    ``,
    `TRANSFERRED MATERIAL:`,
    `  - Item Name  : ${hardware.name}`,
    `  - SKU / Part : ${cleanText(hardware.sku, 'N/A')} (${cleanText(hardware.category, 'General')})`,
    `  - Quantity   : ${quantity} ${cleanText(hardware.unit, 'units')}`,
    `  - Book Value : ${formatPKR(estValuePkr)}`,
    ``,
    `TRANSFER PURPOSE & DISPATCH NOTES:`,
    `  - Reason/Note: ${note}`,
    `  - Approved By: ${approvedBy}`,
    `================================================================`,
    `* Digital Chain of Custody Confirmed across Shahdara Mobile Network *`
  ].join('\n');
}

/**
 * Sets up and wires the Technician Vehicle Quick-Transfer Modal dialog.
 */
export function setupVehicleTransferModal(options = {}) {
  options = options && typeof options === 'object' ? options : {};
  const getState = _safeGet(options, 'getState', () => ({}));
  const storage = _safeGet(options, 'storage', null);
  const onToast = _safeGet(options, 'onToast', null);
  const clipboard = _safeGet(options, 'clipboard', null);

  if (typeof document === 'undefined') return { open: () => {}, close: () => {} };

  const modal = document.getElementById('vehicleTransferModal');
  const openTriggers = document.querySelectorAll('[data-open-van-transfer], [data-sheet-action="van-transfer"], [data-speed-action="van-transfer"], [data-mobile-more="van-transfer"]');
  const closeBtn = document.getElementById('vehicleTransferModalClose');
  const currentVehicleSelect = document.getElementById('vanCurrentVehicleSelect');
  const sourceSelect = document.getElementById('transferSourceSelect');
  const destSelect = document.getElementById('transferDestSelect');
  const itemSelect = document.getElementById('transferItemSelect');
  const qtyInput = document.getElementById('transferQtyInput');
  const noteInput = document.getElementById('transferNoteInput');
  const submitBtn = document.getElementById('vehicleTransferSubmitBtn');
  const copySlipBtn = document.getElementById('vehicleTransferCopySlipBtn');
  const chartWrap = document.getElementById('vanInventoryChartWrap');
  const tableBody = document.getElementById('vanInventoryTableBody');
  const transfersLogList = document.getElementById('vanRecentTransfersList');

  // Quick qty buttons
  const qtyPlus1 = document.getElementById('transferQtyPlus1');
  const qtyPlus5 = document.getElementById('transferQtyPlus5');
  const qtyPlus10 = document.getElementById('transferQtyPlus10');

  // KPI elements
  const kpiVehicleName = document.getElementById('vanKpiVehicleName');
  const kpiTotalItems = document.getElementById('vanKpiTotalItems');
  const kpiInventoryValue = document.getElementById('vanKpiInventoryValue');
  const kpiStatusBadge = document.getElementById('vanKpiStatusBadge');

  let activeVehicleId = 'van-01';
  let lastRecordedTransfer = null;

  function refreshView() {
    let state = {};
    try { state = typeof getState === 'function' ? (getState() || {}) : {}; } catch { state = {}; }
    const summary = calculateVehicleStock(state, activeVehicleId, storage);

    if (kpiVehicleName) {
      kpiVehicleName.textContent = `${summary.vehicle.name} (${summary.vehicle.technician})`;
    }
    if (kpiTotalItems) {
      kpiTotalItems.textContent = `${summary.totalItemsCount} units`;
    }
    if (kpiInventoryValue) {
      kpiInventoryValue.textContent = formatPKR(summary.totalValuePkr);
    }
    if (kpiStatusBadge) {
      kpiStatusBadge.textContent = summary.statusLabel;
      kpiStatusBadge.className = `sim-delta-badge ${summary.badgeClass}`;
    }

    if (chartWrap) {
      chartWrap.innerHTML = renderVehicleInventorySvg(summary);
    }

    // Populate stock table
    if (tableBody) {
      tableBody.innerHTML = summary.stockRows.map(row => {
        const h = row.hardware;
        const color = row.itemStatus === 'depleted' ? '#ef4444' : (row.itemStatus === 'low-stock' ? '#f59e0b' : '#10b981');
        return `
          <tr>
            <td>
              <strong>${escapeXml(h.name)}</strong>
              <div class="nav-inline-meta">${escapeXml(h.category)} [${h.sku}]</div>
            </td>
            <td><strong>${row.onHand}</strong> ${h.unit}</td>
            <td>${row.minSafe} ${h.unit}</td>
            <td>${formatPKR(row.itemValue)}</td>
            <td>
              <span class="sim-delta-badge van-stock-badge" style="background:${color}22; color:${color};">
                ${row.itemStatus.toUpperCase()}
              </span>
            </td>
          </tr>
        `;
      }).join('');
    }

    // Populate recent transfers
    if (transfersLogList) {
      if (summary.recentTransfers.length === 0) {
        transfersLogList.innerHTML = `<li class="transfer-log-empty van-transfer-empty">No stock transfers recorded yet.</li>`;
      } else {
        transfersLogList.innerHTML = summary.recentTransfers.map(t => {
          const s = SHAHDARA_VEHICLE_FLEET.find(v => v.id === t.sourceVehicleId)?.code || t.sourceVehicleId;
          const d = SHAHDARA_VEHICLE_FLEET.find(v => v.id === t.destVehicleId)?.code || t.destVehicleId;
          const h = SHAHDARA_STANDARD_HARDWARE.find(i => i.id === t.itemId)?.name || t.itemId;
          const time = t.timestamp ? t.timestamp.slice(11, 16) : '';
          return `
            <li class="transfer-log-item van-transfer-item">
              <div>
                <strong>${t.quantity}x ${escapeXml(h)}</strong>
                <span class="nav-muted-text"> (${escapeXml(s)} &rarr; ${escapeXml(d)})</span>
              </div>
              <span class="nav-inline-mono nav-muted-text">${time}</span>
            </li>
          `;
        }).join('');
      }
    }

    // Update navigation badge counters
    document.querySelectorAll('[data-nav-badge="van-transfer"]').forEach(b => {
      if (summary.depletedCount > 0) {
        b.textContent = `${summary.depletedCount}!`;
        b.className = 'bottom-nav-badge badge-danger';
        b.removeAttribute('hidden');
      } else if (summary.lowStockCount > 0) {
        b.textContent = `${summary.lowStockCount}`;
        b.className = 'bottom-nav-badge badge-warning';
        b.removeAttribute('hidden');
      } else {
        b.setAttribute('hidden', '');
      }
    });
  }

  // Populate vehicle dropdowns
  function populateSelects() {
    if (currentVehicleSelect && currentVehicleSelect.children.length === 0) {
      SHAHDARA_VEHICLE_FLEET.forEach(v => {
        const opt = document.createElement('option');
        opt.value = v.id;
        opt.textContent = `${v.name} [${v.code}]`;
        if (v.id === activeVehicleId) opt.selected = true;
        currentVehicleSelect.appendChild(opt);
      });
    }

    if (sourceSelect && sourceSelect.children.length === 0) {
      SHAHDARA_VEHICLE_FLEET.forEach(v => {
        const opt = document.createElement('option');
        opt.value = v.id;
        opt.textContent = `${v.name} (${v.technician})`;
        if (v.id === 'warehouse') opt.selected = true;
        sourceSelect.appendChild(opt);
      });
    }

    if (destSelect && destSelect.children.length === 0) {
      SHAHDARA_VEHICLE_FLEET.forEach(v => {
        const opt = document.createElement('option');
        opt.value = v.id;
        opt.textContent = `${v.name} (${v.technician})`;
        if (v.id === 'van-01') opt.selected = true;
        destSelect.appendChild(opt);
      });
    }

    if (itemSelect && itemSelect.children.length === 0) {
      SHAHDARA_STANDARD_HARDWARE.forEach(h => {
        const opt = document.createElement('option');
        opt.value = h.id;
        opt.textContent = `${h.name} (${h.category})`;
        itemSelect.appendChild(opt);
      });
    }
  }

  populateSelects();

  function openModal() {
    triggerHaptic('light');
    populateSelects();
    refreshView();
    if (typeof modal?.showModal === 'function') {
      try { modal.showModal(); } catch { modal.setAttribute('open', ''); }
    } else if (modal) {
      modal.setAttribute('open', '');
    }
  }

  function closeModal() {
    triggerHaptic('light');
    if (typeof modal?.close === 'function') {
      try { modal.close(); } catch { modal.removeAttribute('open'); }
    } else if (modal) {
      modal.removeAttribute('open');
    }
  }

  // Wire trigger clicks
  openTriggers.forEach(btn => {
    if (!btn.dataset.vanWired) {
      btn.dataset.vanWired = 'true';
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        openModal();
      });
    }
  });

  if (closeBtn && !closeBtn.dataset.vanWired) {
    closeBtn.dataset.vanWired = 'true';
    closeBtn.addEventListener('click', closeModal);
  }

  if (modal && !modal.dataset.vanWired) {
    modal.dataset.vanWired = 'true';
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
  }

  if (currentVehicleSelect && !currentVehicleSelect.dataset.vanWired) {
    currentVehicleSelect.dataset.vanWired = 'true';
    currentVehicleSelect.addEventListener('change', () => {
      activeVehicleId = currentVehicleSelect.value;
      if (destSelect) destSelect.value = activeVehicleId;
      refreshView();
    });
  }

  // Quick Qty helpers
  if (qtyPlus1 && !qtyPlus1.dataset.vanWired) {
    qtyPlus1.dataset.vanWired = 'true';
    qtyPlus1.addEventListener('click', () => {
      if (qtyInput) qtyInput.value = (Number(qtyInput.value) || 0) + 1;
    });
  }
  if (qtyPlus5 && !qtyPlus5.dataset.vanWired) {
    qtyPlus5.dataset.vanWired = 'true';
    qtyPlus5.addEventListener('click', () => {
      if (qtyInput) qtyInput.value = (Number(qtyInput.value) || 0) + 5;
    });
  }
  if (qtyPlus10 && !qtyPlus10.dataset.vanWired) {
    qtyPlus10.dataset.vanWired = 'true';
    qtyPlus10.addEventListener('click', () => {
      if (qtyInput) qtyInput.value = (Number(qtyInput.value) || 0) + 10;
    });
  }

  // Transfer Submit
  if (submitBtn && !submitBtn.dataset.vanWired) {
    submitBtn.dataset.vanWired = 'true';
    submitBtn.addEventListener('click', () => {
      const srcId = sourceSelect?.value || 'warehouse';
      const dstId = destSelect?.value || 'van-01';
      const itmId = itemSelect?.value || 'onu-gpon';
      const qtyParsed = strictNum(qtyInput?.value);
      const qty = qtyParsed !== null && qtyParsed >= 1 ? Math.floor(qtyParsed) : 1;
      const note = noteInput?.value || '';

      if (srcId === dstId) {
        if (typeof onToast === 'function') onToast('Source and destination vehicles must be different.');
        return;
      }

      triggerHaptic('medium');
      const transfer = recordVehicleTransfer({
        sourceVehicleId: srcId,
        destVehicleId: dstId,
        itemId: itmId,
        quantity: qty,
        transferNote: note,
        authorizedBy: 'Technician Field Terminal'
      }, storage);

      if (!transfer) {
        if (typeof onToast === 'function') onToast('Transfer could not be recorded. Check stock and try again.');
        refreshView();
        return;
      }
      lastRecordedTransfer = transfer;
      if (typeof onToast === 'function') {
        const itemObj = SHAHDARA_STANDARD_HARDWARE.find(h => h.id === itmId);
        onToast(`Transferred ${transfer.quantity}x ${itemObj?.name || 'hardware'} successfully!`);
      }

      if (qtyInput) qtyInput.value = '1';
      if (noteInput) noteInput.value = '';
      refreshView();
    });
  }

  // Copy Slip
  if (copySlipBtn && !copySlipBtn.dataset.vanWired) {
    copySlipBtn.dataset.vanWired = 'true';
    copySlipBtn.addEventListener('click', async () => {
      const store = getVehicleInventoryStore(storage);
      const targetTransfer = lastRecordedTransfer || store.transfers[0];
      if (!targetTransfer) {
        if (typeof onToast === 'function') onToast('No transfer record to copy.');
        return;
      }

      const text = generateVehicleTransferReceipt(targetTransfer);
      const clip = clipboard || (typeof navigator !== 'undefined' ? navigator.clipboard : null);
      if (clip && typeof clip.writeText === 'function') {
        try {
          await clip.writeText(text);
          triggerHaptic('success');
          if (typeof onToast === 'function') onToast('Transfer custody receipt copied to clipboard!');
        } catch {
          if (typeof onToast === 'function') onToast('Failed to copy transfer slip.');
        }
      } else if (typeof onToast === 'function') {
        onToast('Clipboard API not available.');
      }
    });
  }

  // Initial update
  refreshView();

  return {
    open: openModal,
    close: closeModal,
    refresh: refreshView,
    getActiveVehicle: () => activeVehicleId,
    setActiveVehicle: (vid) => {
      activeVehicleId = vid;
      if (currentVehicleSelect) currentVehicleSelect.value = vid;
      refreshView();
    }
  };
}
