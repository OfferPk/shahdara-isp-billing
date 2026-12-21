/**
 * connector-polish-guard.js — SISP-167: SC/UPC (Blue) vs. SC/APC (Green)
 * Connector Polish Mismatch Guard.
 *
 * Problem: a blue SC/UPC patch cord mated to a green SC/APC splitter port
 * (or the reverse) leaves an air gap at the ferrule angle — roughly a
 * 3–5 dB return-loss penalty and a classic "weak signal, no visible fault"
 * complaint. The guard compares the polish recorded for the customer's
 * splitter box against the polish recorded for the customer's ONU and
 * warns only when BOTH sides are known and different.
 *
 * Storage (nothing is seeded, everything starts unknown):
 *   - customer.onuConnectorType: 'UPC' | 'APC' | '' (unknown) on the
 *     customer record, beside the SISP-24 optical fields; validated in
 *     core.js (addCustomer / updateCustomerProfile / readState /
 *     validateBackupState).
 *   - Box polish lives OUTSIDE the ledger state under its own
 *     localStorage key (sisp_splitter_polish_v1), a plain map
 *     { [splitterBoxId]: 'UPC' | 'APC' } keyed by the derived box id
 *     exactly as splitter-map.js's buildSplitterBoxes names boxes —
 *     splitter boxes are derived from customer records, so there is no
 *     box registry to hang the field on. It travels inside JSON backups
 *     as an optional `settings.splitterPolish` section under the SISP-15
 *     safe-merge rule (adopt only when this device has none, else a
 *     conflict is reported and nothing is overwritten).
 *
 * This module imports nothing, on purpose: core.js imports the
 * sanitizers from here for backup restore, and splitter-map.js imports
 * the evaluator for port badges — an import in either direction would
 * be a cycle. The box/port reads below mirror splitter-map.js's
 * normalizeOpticalFields rules (trimmed box id, integer port 1–16).
 *
 * Tests use synthetic data only.
 */

export const SPLITTER_POLISH_KEY = 'sisp_splitter_polish_v1';

export const CONNECTOR_POLISH_TYPES = Object.freeze(['UPC', 'APC']);

/** Display labels — technical names stay as-is in every language. */
// Guard helpers: fullwidth/tatweel forms of the same uppercase UPC/APC letters
// canonicalize for matching only; lowercase or slash forms stay unknown (a
// physical fact is never guessed). Stored box ids keep canonical shape.
function _norm(v){if(typeof v!=='string'&&typeof v!=='number')return '';return String(v).replace(/[\uFF01-\uFF5E]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0)).replace(/\u3000/g,' ').replace(/[\u0660-\u0669]/g,c=>String(c.charCodeAt(0)%16)).replace(/[\u06F0-\u06F9]/g,c=>String(c.charCodeAt(0)%16)).replace(/\u066B/g,'.').replace(/\u066C/g,'').replace(/\u2212/g,'-').replace(/\u0640/g,'').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g,'');}
function _num(v){if(typeof v==='boolean'||v==null)return NaN;if(typeof v==='number')return Number.isFinite(v)?v:NaN;if(typeof v==='string'){const s=_norm(v).trim().replace(/,/g,'');if(!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s))return NaN;const n=Number(s);return Number.isFinite(n)?n:NaN;}return NaN;}
function _isPlaceholder(v){if(v==null)return true;if(typeof v!=='string'&&typeof v!=='number')return false;const s=_norm(v).trim().toLowerCase();if(!s)return true;if(/[\u0600-\u06FF]/.test(s))return false;const t=s.split(/[^a-z0-9]+/).filter(Boolean);if(!t.length)return true;if(t.length===1&&(t[0]==='a'||t[0]==='n'))return false;return t.every(x=>['sample','test','demo','placeholder','unknown','na','n','a','not','set','none','null','undefined','tbd','missing','available','recorded','customer','subscriber','technician'].includes(x));}
const _THROW=Symbol('qa-throw');
function _get(o,k){try{return o?o[k]:undefined;}catch{return _THROW;}}

export function polishLabel(type) {
  const clean = sanitizeOnuConnectorType(type);
  if (clean === 'UPC') return 'SC/UPC (Blue)';
  if (clean === 'APC') return 'SC/APC (Green)';
  return '';
}

function cleanText(value) {
  if (typeof value !== 'string') return '';
  const s = _norm(value).trim();
  return _isPlaceholder(s) ? '' : s;
}

/**
 * Normalizes any raw connector-polish value to 'UPC' | 'APC' | ''.
 * Anything else (lowercase, free text, numbers, objects) is unknown —
 * a physical fact is never guessed from a near-match.
 */
export function sanitizeOnuConnectorType(value) {
  if (typeof value !== 'string') return '';
  const s = _norm(value);
  return CONNECTOR_POLISH_TYPES.includes(s) ? s : '';
}

/**
 * Normalizes a raw splitter-polish map into { [boxId]: 'UPC' | 'APC' }.
 * Entries with a blank/overlong box id or a non-UPC/APC value are
 * dropped, never thrown on; non-object input becomes {}.
 */
const _protoKey = (id) => id === '__proto__' || id === 'constructor' || id === 'prototype';

export function sanitizeSplitterPolishMap(value) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  const conflicted = new Set();
  let keys = [];
  try { keys = Object.keys(value); } catch { return out; }
  for (const rawBoxId of keys) {
    const rawType = _get(value, rawBoxId);
    if (rawType === _THROW) continue;
    const boxId = cleanText(rawBoxId);
    if (!boxId || boxId.length > 100 || _protoKey(boxId) || conflicted.has(boxId)) continue;
    const type = sanitizeOnuConnectorType(rawType);
    if (!type) continue;
    if (Object.prototype.hasOwnProperty.call(out, boxId) && out[boxId] !== type) {
      delete out[boxId];
      conflicted.add(boxId);
      continue;
    }
    out[boxId] = type;
  }
  return out;
}

/** Reads the saved box-polish map; {} on missing/corrupt storage. */
export function loadSplitterPolish(storage) {
  try {
    const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    if (!store) return {};
    const raw = store.getItem(SPLITTER_POLISH_KEY);
    if (!raw) return {};
    return sanitizeSplitterPolishMap(JSON.parse(raw));
  } catch {
    return {};
  }
}

/** Persists the box-polish map (sanitized); never throws. */
export function saveSplitterPolish(map, storage) {
  try {
    const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    if (!store) return false;
    store.setItem(SPLITTER_POLISH_KEY, JSON.stringify(sanitizeSplitterPolishMap(map)));
    return true;
  } catch {
    return false;
  }
}

/**
 * Pure: returns a NEW polish map with `boxId` set to `type`. An empty /
 * unknown type REMOVES the box's entry (back to unknown). The input map
 * is never mutated.
 */
export function setSplitterPolish(map, boxId, type) {
  const clean = sanitizeSplitterPolishMap(map);
  const id = cleanText(boxId);
  if (!id || id.length > 100 || _protoKey(id)) return clean;
  const cleanType = sanitizeOnuConnectorType(type);
  if (!cleanType) {
    delete clean[id];
    return clean;
  }
  return { ...clean, [id]: cleanType };
}

/** The polish recorded for one box: 'UPC' | 'APC' | '' (unknown). */
export function boxPolishFor(polishMap, boxId) {
  const clean = sanitizeSplitterPolishMap(polishMap);
  const id = cleanText(boxId);
  return Object.prototype.hasOwnProperty.call(clean, id) ? clean[id] : '';
}

/**
 * The guard itself. Mismatch ONLY when both sides are known and
 * different; either side unknown → 'unknown' (no warning anywhere —
 * a physical fact is never guessed).
 *
 * Returns { status: 'match' | 'mismatch' | 'unknown', boxPolish, onuType }
 * with boxPolish / onuType each 'UPC' | 'APC' | ''.
 */
export function evaluateConnectorMismatch(customer, polishMap) {
  const boxId = _isObjCustomer(customer) ? cleanText(_get(customer, 'splitterBoxId')) : '';
  const onuType = _isObjCustomer(customer) ? sanitizeOnuConnectorType(_get(customer, 'onuConnectorType')) : '';
  const boxPolish = boxId ? boxPolishFor(polishMap, boxId) : '';
  if (!boxPolish || !onuType) return { status: 'unknown', boxPolish, onuType };
  return { status: boxPolish === onuType ? 'match' : 'mismatch', boxPolish, onuType };
}
function _isObjCustomer(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

function assignedPort(customer) {
  const raw = _get(customer, 'splitterPort');
  if (raw === _THROW || raw === '' || raw === null || raw === undefined || typeof raw === 'boolean' || typeof raw === 'object') return null;
  const n = _num(raw);
  return Number.isInteger(n) && n >= 1 && n <= 16 ? n : null;
}

function _archived(customer) {
  const v = _get(customer, 'archived');
  if (v === _THROW) return true;
  if (v === true || v === 1) return true;
  if (typeof v === 'string') { const s = _norm(v).trim().toLowerCase(); return s === '1' || s === 'true'; }
  if (typeof v === 'number') return v === 1;
  return false;
}

function _customerNumber(customer) {
  const raw = _get(customer, 'customerNumber');
  if (raw === _THROW || typeof raw === 'boolean' || raw === null || raw === undefined || typeof raw === 'object') return null;
  const n = _num(raw);
  return Number.isFinite(n) ? Math.max(0, Math.min(999999, Math.trunc(n))) : null;
}

/**
 * Fleet view: every ACTIVE customer assigned to a splitter box port
 * whose box↔ONU polish pair mismatches. Box-less customers are excluded
 * (nothing to compare), port-less assignments are excluded (not on a
 * port), archived customers are excluded. Accepts the app state object
 * or a bare customers array. Read-only — the input is never mutated.
 */
export function buildPolishMismatchReport(state, polishMap) {
  const rawCustomers = Array.isArray(state) ? state : _get(state, 'customers');
  const customers = Array.isArray(rawCustomers) ? rawCustomers : [];
  const mismatches = [];
  const seenIds = new Set();
  for (const customer of customers) {
    if (!_isObjCustomer(customer) || _archived(customer)) continue;
    const rawId = _get(customer, 'id');
    if (rawId === _THROW) continue;
    if (rawId !== null && rawId !== undefined) {
      const idKey = (typeof rawId === 'string' || typeof rawId === 'number') ? _norm(rawId).trim() : rawId;
      if (seenIds.has(idKey)) continue;
      seenIds.add(idKey);
    }
    const boxId = cleanText(_get(customer, 'splitterBoxId'));
    if (!boxId) continue;
    const port = assignedPort(customer);
    if (port === null) continue;
    const result = evaluateConnectorMismatch(customer, polishMap);
    if (result.status !== 'mismatch') continue;
    const rawName = _get(customer, 'name');
    const customerName = typeof rawName === 'string' && !_isPlaceholder(rawName) ? _norm(rawName).trim().slice(0, 100) : '';
    mismatches.push({
      customerId: rawId ?? null,
      customerName,
      customerNumber: _customerNumber(customer),
      boxId,
      splitterPort: port,
      boxPolish: result.boxPolish,
      onuType: result.onuType
    });
  }
  mismatches.sort((a, b) => (a.boxId < b.boxId ? -1 : a.boxId > b.boxId ? 1 : (a.splitterPort - b.splitterPort)));
  return { mismatches, count: mismatches.length };
}
