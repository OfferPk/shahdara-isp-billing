/**
 * backup-health.js — SISP-10: Backup Health Badge & Checksum Transfer.
 *
 * Pure module, zero imports, so it runs unchanged in the browser bundle and
 * in Node unit tests. Two jobs:
 *
 * 1. Checksum-verified transfer: every JSON backup created by
 *    `createJsonBackup` (core.js) carries a top-level `checksum` field — a
 *    CRC-32 over a canonical (key-sorted) form of the rest of the document.
 *    `previewJsonBackupMerge` apply-blocks a backup whose checksum
 *    mismatches (corrupted or edited in transit — the preview reports
 *    `checksumStatus: 'mismatch'` and `canApply: false`, so no data is ever
 *    overwritten) and reports `checksumStatus: 'unverified'` for legacy
 *    backups that predate the field, which still import with a warning.
 *    Deep validation still runs before the checksum verdict, so specific
 *    validation errors are never masked by a mismatch. Old app versions
 *    ignore the unknown field, so backups stay compatible in both directions.
 *
 * 2. Backup health assessment: the top-bar badge thresholds from the spec —
 *    Safe when the last off-device export is < 24h ago, Due at 1–3 days,
 *    Critical past 3 days, or once 10+ new payments land after the last
 *    export (the spec's test criterion: 10 payments flip the indicator).
 *    Never exported is Critical.
 */

// ---------------------------------------------------------------- CRC-32 --
// IEEE 802.3 CRC-32 (polynomial 0xEDB88320), computed over UTF-8 bytes.
// Synchronous on purpose: `createJsonBackup` / `previewJsonBackupMerge` are
// synchronous, and CRC is what the spec allows ("SHA-256 / CRC").


const foldDigits = (v) => String(v ?? '').replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) % 16));
const PLACEHOLDER_WORDS = new Set(['name','customer','customer name','device','label','id','date','version','format','kind','type','unknown','n/a','-','null','undefined','false','true','yes','no']);
const isPlaceholder = (v) => typeof v === 'string' && PLACEHOLDER_WORDS.has(v.trim().toLowerCase());
function numFold(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (typeof v !== 'string' || isPlaceholder(v)) return NaN;
  const t = foldDigits(v).trim().replace(/[,\u066C\s]/g, '');
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}
function dateKeyFold(v) {
  if (typeof v !== 'string') return null;
  const t = foldDigits(v).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (!m || Number(m[1]) < 1900) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? t : null;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function utf8Bytes(text) {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text);
  // Fallback for environments without TextEncoder.
  const encoded = unescape(encodeURIComponent(text));
  const bytes = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) bytes[i] = encoded.charCodeAt(i);
  return bytes;
}

export function crc32Hex(text) {
  const bytes = utf8Bytes(String(text));
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  return ((crc ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, '0');
}

// Canonical JSON: recursively sort object keys so the checksum survives key
// reordering and pretty-printing (e.g. a backup opened and re-saved by an
// editor). Mirrors JSON.stringify semantics for undefined/function values.
export function canonicalize(value, seen = new Set()) {
  if (value === null || typeof value !== 'object') {
    try { return JSON.stringify(value) ?? 'null'; } catch { return undefined; }
  }
  if (seen.has(value)) return 'null';
  seen.add(value);
  if (Array.isArray(value)) { const out = `[${value.map(item => canonicalize(item, seen) ?? 'null').join(',')}]`; seen.delete(value); return out; }
  const keys = Object.keys(value).sort();
  const parts = [];
  for (const key of keys) {
    const rendered = canonicalize(value[key], seen);
    if (rendered !== undefined) parts.push(`${JSON.stringify(key)}:${rendered}`);
  }
  seen.delete(value);
  return `{${parts.join(',')}}`;
}

// Checksum over a backup document WITHOUT its own checksum field, so the
// field never has to hash itself. Callers pass the document object before
// the field is attached (export) or after stripping it (verify).
export function computeBackupChecksum(documentObject) {
  if (!documentObject || typeof documentObject !== 'object' || Array.isArray(documentObject)) return null;
  const { checksum: _ignored, ...rest } = documentObject;
  try { JSON.stringify(rest); } catch { return null; }
  return `crc32:${crc32Hex(canonicalize(rest))}`;
}

// A backup re-saved by an editor (or pasted as a sync code) can carry
// one leading UTF-8 BOM. The BOM is an encoding marker, not content —
// the checksum covers the canonical parsed document — so strip exactly
// one before parsing instead of calling a valid backup "not valid JSON".
export function stripBackupBom(text) {
  if (typeof text !== 'string') return text;
  let out = text;
  while (out.charCodeAt(0) === 0xFEFF) out = out.slice(1);
  return out;
}

// The formatVersion verdict shared by the standard restore preview
// (core.js) and the delta-merge gate, so both paths judge the same
// file the same way. The app has only ever written formatVersion 1;
// a backup old enough to predate the field simply lacks it ('legacy',
// treated as version 1). A present value that is neither 1 nor a
// newer number is malformed — no app version wrote it — and must not
// silently coerce to version 1.
export function classifyBackupFormatVersion(documentObject) {
  if (!documentObject || typeof documentObject !== 'object'
    || !Object.hasOwn(documentObject, 'formatVersion')) return 'legacy';
  const value = documentObject.formatVersion;
  const folded = numFold(value);
  if (folded === 1) return 'supported';
  if (Number.isInteger(folded) && folded > 1) return 'newer';
  return 'invalid';
}

// Verify a backup text. Never throws for malformed input — callers that
// already parsed the JSON only see 'verified' | 'unverified' | 'mismatch'.
// 'unverified' = legacy backup without a checksum field: still importable,
// but the UI must warn that integrity could not be confirmed. A checksum
// field that is PRESENT but malformed (empty, null, a number, an object)
// is not legacy — no app version wrote that shape — so it is corruption
// or tamper evidence and reports 'mismatch', which apply-blocks the
// restore exactly like a wrong checksum value.
export function verifyBackupChecksum(backupText) {
  let documentObject;
  try { documentObject = JSON.parse(stripBackupBom(backupText)); }
  catch { return { status: 'invalid', expected: null, actual: null }; }
  if (!documentObject || typeof documentObject !== 'object' || Array.isArray(documentObject)) {
    return { status: 'invalid', expected: null, actual: null };
  }
  if (!Object.hasOwn(documentObject, 'checksum')) {
    return { status: 'unverified', expected: null, actual: null };
  }
  const expected = typeof documentObject.checksum === 'string'
    ? documentObject.checksum.trim().toLowerCase() : documentObject.checksum;
  const actual = computeBackupChecksum(documentObject);
  if (typeof expected !== 'string' || !/^crc32:[0-9a-f]{8}$/.test(expected)) {
    return { status: 'mismatch', expected: typeof expected === 'string' ? expected : null, actual };
  }
  return expected === actual
    ? { status: 'verified', expected, actual }
    : { status: 'mismatch', expected, actual };
}

// ------------------------------------------------------------- health state --
// Off-device exports only (JSON download / share / encrypted export / sync-code
// copy). Local IndexedDB snapshots do NOT reset this record: a browser cache
// clear wipes them too, so only a copy that left the device counts as safe.
export const BACKUP_HEALTH_KEY = 'sisp_backup_health_v1';
export const BACKUP_HEALTH_PAYMENT_THRESHOLD = 10;
export const BACKUP_HEALTH_SAFE_MS = 24 * 60 * 60 * 1000;
export const BACKUP_HEALTH_DUE_MS = 3 * 24 * 60 * 60 * 1000;
export const BACKUP_HEALTH_STALE_RED_MS = 7 * 24 * 60 * 60 * 1000;

export function countAllPayments(state) {
  if (!state || !Array.isArray(state.customers)) return 0;
  let total = 0;
  for (const customer of state.customers) {
    if (!Array.isArray(customer?.bills)) continue;
    for (const bill of customer.bills) if (Array.isArray(bill?.payments)) total += bill.payments.length;
  }
  return total;
}

// Fallback counter for ledgers whose export predates the health record:
// payments dated strictly after the export's calendar date. Payment dates
// are YYYY-MM-DD only, so a payment recorded later on the SAME day as the
// export cannot be distinguished by date — the count-based record (written
// at export time) is exact, and this date fallback is only used until the
// first new-format export.
export function countPaymentsAfterDate(state, exportDateKey) {
  const key = dateKeyFold(exportDateKey);
  if (!state || !Array.isArray(state.customers) || !key) return 0;
  let total = 0;
  for (const customer of state.customers) {
    if (!Array.isArray(customer?.bills)) continue;
    for (const bill of customer.bills) {
      if (!Array.isArray(bill?.payments)) continue;
      for (const payment of bill.payments) {
        const d = dateKeyFold(payment?.date);
        if (d && d > key) total++;
      }
    }
  }
  return total;
}

// ------------------------------------------------------------ SISP-52 -----
// 1-Tap Off-Device Backup File Share (enhancing SISP-10). The Backup Health
// surface gets a single [Share Backup to WhatsApp / Drive] action: the file
// handed to the share handler is the exact export `createJsonBackup` builds
// for the download button — CRC-32 checksum stamp and SISP-46 branch-guard
// stamp included — and a completed share (or the download fallback) writes
// the health record below, so the badge resets to Safe. A cancelled share
// records nothing. The platform share call itself is injected (`shareFile`,
// backup-store.js `shareJsonBackupFile` in the app) so this flow stays pure
// and unit-testable; the checksum verdict is reported, never hidden.

// The record persisted under BACKUP_HEALTH_KEY after any off-device export.
function parseDateValue(v) {
  if (v instanceof Date) return v;
  if (typeof v === 'string') return new Date(foldDigits(v).trim());
  return new Date(v);
}
function cleanCount(v) {
  const n = numFold(v);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}
export function backupTextByteSize(text) {
  return typeof text === 'string' && text ? utf8Bytes(text).length : null;
}
export function createBackupHealthRecord(state, now = new Date(), options = {}) {
  const current = parseDateValue(now);
  if (!Number.isFinite(current.getTime())) return null;
  return {
    lastExportAt: current.toISOString(),
    paymentCountAtExport: countAllPayments(state),
    // Aggregate only: how many customers the exported copy covered and
    // how big the actual exported file was. Never a name or any record.
    customerCountAtExport: Array.isArray(state?.customers) ? state.customers.length : 0,
    sizeBytes: cleanCount(options?.sizeBytes ?? backupTextByteSize(options?.backupText))
  };
}

// Writes the health record to a localStorage-like storage. Returns the
// record, or null when storage is unavailable/unwritable — it never throws,
// so a storage hiccup can never turn a completed share into a failure.
export function recordBackupHealthExport(storage, state, now = new Date(), options = {}) {
  const record = createBackupHealthRecord(state, now, options);
  if (!record) return null;
  try {
    if (!storage || typeof storage.setItem !== 'function') return null;
    storage.setItem(BACKUP_HEALTH_KEY, JSON.stringify(record));
    return record;
  } catch {
    return null;
  }
}

// Orchestrates one 1-tap share: verify the checksum stamp, invoke the file
// share handler, and — only when a copy actually left the device (method
// 'share' or the 'download' fallback) — mark Backup Health Safe.
// `onExported(record)` runs right after the health record is written (the
// app uses it to keep the legacy last-backup timestamp in step).
export async function shareBackupOffDevice({
  backupText,
  filename,
  state,
  storage,
  shareFile,
  now = new Date(),
  onExported = null
} = {}) {
  if (typeof backupText !== 'string' || !backupText) {
    throw new Error('Backup data is empty or invalid.');
  }
  if (typeof shareFile !== 'function') {
    throw new Error('Backup file share handler is unavailable.');
  }
  const checksumStatus = verifyBackupChecksum(backupText).status;
  const rawResult = await shareFile({ backupText, filename });
  const method = typeof rawResult?.method === 'string' && !isPlaceholder(rawResult.method)
    ? rawResult.method.trim().toLowerCase() : rawResult?.method;
  const result = rawResult && typeof rawResult === 'object' ? { ...rawResult, method } : rawResult;
  let healthRecord = null;
  if (method === 'share' || method === 'download') {
    healthRecord = recordBackupHealthExport(storage, state, now, { backupText });
    if (healthRecord && typeof onExported === 'function') {
      try { onExported(healthRecord); } catch { /* the export already counts */ }
    }
  }
  const health = healthRecord
    ? assessBackupHealth({ lastExportAt: healthRecord.lastExportAt, paymentsSinceExport: 0, now })
    : null;
  return { ...result, checksumStatus, healthRecord, health };
}

// Spec thresholds: Safe < 24h; Due 1–3 days; Critical > 3 days, or 10+ new
// payments since the last export, or never exported.
export function assessBackupHealth({ lastExportAt, paymentsSinceExport, now = new Date() } = {}) {
  const current = parseDateValue(now);
  const exported = lastExportAt ? parseDateValue(lastExportAt) : null;
  const paymentsFolded = numFold(paymentsSinceExport);
  if (!exported || Number.isNaN(exported.getTime()) || Number.isNaN(current.getTime())) {
    return {
      status: 'critical', emoji: '🔴', label: 'Backup: Never',
      title: 'No off-device backup recorded. Tap to download a JSON backup now.',
      pulse: true
    };
  }
  // A last-export stamp far in the future (device clock moved back, or
  // a health record restored onto a corrected clock) must not silence
  // the reminder until that date arrives: past a day of future skew
  // the record cannot be trusted as "just exported", so it reads
  // Critical. Small skew keeps the clamped-age behaviour below.
  if (exported.getTime() - current.getTime() > BACKUP_HEALTH_SAFE_MS) {
    return {
      status: 'critical', emoji: '🔴', label: 'Backup: Critical',
      title: 'Last backup time is in the future, so it cannot be trusted. Tap to download a JSON backup now.',
      pulse: true
    };
  }
  if (Number.isFinite(paymentsFolded) && paymentsFolded >= BACKUP_HEALTH_PAYMENT_THRESHOLD) {
    return {
      status: 'critical', emoji: '🔴', label: 'Backup: Critical',
      title: `${Math.floor(paymentsFolded)} new payments since the last backup. Tap to download a JSON backup now.`,
      pulse: true
    };
  }
  const ageMs = Math.max(0, current.getTime() - exported.getTime());
  if (ageMs < BACKUP_HEALTH_SAFE_MS) {
    return {
      status: 'safe', emoji: '🟢', label: 'Backup: Safe',
      title: 'Last off-device backup was less than 24 hours ago. Tap to download a fresh copy.',
      pulse: false
    };
  }
  if (ageMs <= BACKUP_HEALTH_DUE_MS) {
    return {
      status: 'due', emoji: '🟡', label: 'Backup: Due',
      title: 'Last off-device backup is 1–3 days old. Tap to download a fresh JSON backup.',
      pulse: false
    };
  }
  return {
    status: 'critical', emoji: '🔴', label: 'Backup: Critical',
    title: 'Last off-device backup is over 3 days old. Tap to download a JSON backup now.',
    pulse: true
  };
}

// ------------------------------------------------------------ SISP-199 ----
// Pre-action safety prompt for the two bulk-change modals (Monthly Billing
// Cycle + Bulk Customer Import): whenever Backup Health is Due or Critical,
// the modal shows a non-blocking "share a backup first" banner. This is the
// single derivation the banner reads — it wraps assessBackupHealth and
// never recomputes thresholds: Safe → null (no banner); Due / Critical →
// the prompt model. `never` distinguishes the never-exported case (its own
// warning wording) from a merely stale or payment-heavy export history. A
// cancelled share records nothing (see shareBackupOffDevice), so the prompt
// naturally survives a cancelled share and clears after a real export.
export function backupPreActionPrompt({ lastExportAt, paymentsSinceExport, now = new Date() } = {}) {
  const health = assessBackupHealth({ lastExportAt, paymentsSinceExport, now });
  if (health.status === 'safe') return null;
  const exported = lastExportAt ? parseDateValue(lastExportAt) : null;
  const never = !exported || Number.isNaN(exported.getTime());
  return { status: health.status, never, emoji: health.emoji, label: health.label, title: health.title };
}

// ------------------------------------------------- detail nishan (2027-01-02)
// One detail model for the backup section + badge title + home chip:
// last off-device backup date, actual file size, aggregate customer
// count it covered, age, and the 7-day red mark. Old records that
// predate size/count report null for those fields — the UI says
// "not recorded", never an invented number. Never-exported is red.
export function backupHealthDetail({ record, currentCustomerCount = null, now = new Date() } = {}) {
  const current = parseDateValue(now);
  const exported = record?.lastExportAt ? parseDateValue(record.lastExportAt) : null;
  const sizeBytes = cleanCount(record?.sizeBytes);
  const customerCount = cleanCount(record?.customerCountAtExport);
  const currentCount = cleanCount(currentCustomerCount);
  const customersAddedSince = customerCount !== null && currentCount !== null
    ? Math.max(0, currentCount - customerCount) : null;
  if (!exported || Number.isNaN(exported.getTime()) || Number.isNaN(current.getTime())) {
    return { state: 'never', isRed: true, warning: true, ageDays: null, lastExportAt: null, sizeBytes: null, customerCount: null, customersAddedSince: null };
  }
  if (exported.getTime() - current.getTime() > BACKUP_HEALTH_SAFE_MS) {
    return { state: 'future', isRed: true, warning: true, ageDays: null, lastExportAt: exported.toISOString(), sizeBytes, customerCount, customersAddedSince };
  }
  const ageMs = Math.max(0, current.getTime() - exported.getTime());
  const ageDays = Math.floor(ageMs / (24 * 60 * 60 * 1000));
  const state = ageMs >= BACKUP_HEALTH_STALE_RED_MS ? 'stale7'
    : ageMs > BACKUP_HEALTH_DUE_MS ? 'old'
    : ageMs >= BACKUP_HEALTH_SAFE_MS ? 'aging' : 'fresh';
  return {
    state, isRed: state === 'stale7', warning: state === 'old' || state === 'stale7',
    ageDays, lastExportAt: exported.toISOString(), sizeBytes, customerCount, customersAddedSince
  };
}

// Injected by app.js (components.css/dashboard.css census untouched).
export const BACKUP_HEALTH_DETAIL_CSS = `
.backup-health-detail{margin:0 0 12px;padding:10px 12px;border:1px solid var(--line,#d8dee6);border-radius:10px;background:var(--surface,#fff);color:var(--ink,#17202a)}
.backup-health-detail.is-red{border:2px solid #c62828;background:rgba(198,40,40,.07)}
.backup-health-detail.is-warning{border-color:#b26a00;background:rgba(178,106,0,.07)}
.backup-health-detail-status{margin:0 0 8px;font-weight:700;font-size:13px;line-height:1.45;overflow-wrap:anywhere}
.backup-health-detail dl{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;margin:0}
.backup-health-detail dt{font-size:11px;color:var(--muted,#5b6b7a)}
.backup-health-detail dd{margin:0;font-size:13px;font-weight:600;overflow-wrap:anywhere}
@media (max-width:420px){.backup-health-detail dl{grid-template-columns:1fr 1fr}}
`;
