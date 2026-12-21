/**
 * photo-hisaab-thumbs.js - Photo se Hisaab audit thumbnails (D5).
 *
 * A scanned photo's full resolution never lands in the ledger: only a
 * compressed thumbnail (<=100 KB) is kept, attached to the created
 * record by key, for audit. The store is a plain object in one
 * localStorage key so it never touches the ledger state shape, and it
 * caps itself at 50 entries (oldest dropped first) so a shared phone
 * never grows the store without bound.
 *
 * Pure functions over a storage-like object ({getItem, setItem,
 * removeItem}) — the browser passes localStorage, tests pass a
 * Map-backed fake. No DOM, no imports.
 */

export const PHOTO_HISAAB_THUMBS_KEY = 'photoHisaabThumbs.v1';
export const PHOTO_HISAAB_THUMB_MAX_BYTES = 100 * 1024;
export const PHOTO_HISAAB_THUMB_MAX_ENTRIES = 50;

/** Approximate decoded bytes of a data: URL (base64 length x 3/4). */
export function photoHisaabThumbBytes(dataUrl) {
  if (typeof dataUrl !== 'string') return 0;
  const comma = dataUrl.indexOf(',');
  // MIME-wrapped base64 carries whitespace that is not image bytes;
  // counting it refuses valid thumbnails near the cap.
  const body = (comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl).replace(/\s+/g, '');
  const padding = Math.min(2, (body.match(/=+$/) || [''])[0].length);
  return Math.max(0, Math.floor((body.length * 3) / 4) - padding);
}

/**
 * A storable audit thumbnail: a raster image data URL with a real
 * base64 body inside the cap. Case-insensitive MIME (DATA:IMAGE/PNG
 * is the same image), but an empty body, a non-base64 body (an SVG
 * script is not an audit photo) or junk charset never stores.
 */
function validThumbDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return false;
  const match = dataUrl.trim().match(/^data:image\/(?:png|jpe?g|gif|webp|bmp)(?:;[a-z0-9-]+(?:=[^;,]+)?)*;base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return false;
  const body = match[1].replace(/\s+/g, '');
  // Padding only at the end, at most two: a mid-body or triple
  // pad is not a decodable image body.
  if (body.length < 4 || body.length % 4 === 1 || !/^[^=]+={0,2}$/.test(body)) return false;
  if (body.includes('=') && body.length % 4 !== 0) return false;
  const bytes = photoHisaabThumbBytes(dataUrl);
  return bytes > 0 && bytes <= PHOTO_HISAAB_THUMB_MAX_BYTES;
}

/** Canonical record key: trimmed, invisible controls out, so a
 *  padded save and a plain read land on the same thumbnail. */
function canonicalRecordKey(recordKey) {
  if (typeof recordKey !== 'string') return '';
  return recordKey.normalize('NFKC')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u0640\ufe00-\ufe0f]/g, '')
    .replace(/\s+/g, ' ').trim();
}

function isPlaceholderText(text) {
  if (/[^\x00-\x7f]/.test(String(text))) return false;
  const key = String(text).toLowerCase().replace(/[^a-z0-9]+/g, '');
  return ['', 'na', 'none', 'null', 'nil', 'unknown', 'notset',
    'notavailable', 'missing', 'blank', 'tbd'].includes(key);
}

/** A real record key: non-blank text, never a compound placeholder
 *  (whole key or the id after the colon). Urdu keys stay valid. */
function validRecordKey(recordKey) {
  const key = canonicalRecordKey(recordKey);
  if (!key || isPlaceholderText(key)) return false;
  const suffix = key.includes(':') ? key.slice(key.lastIndexOf(':') + 1) : '';
  return !suffix || !isPlaceholderText(suffix);
}

/** The stored key matching a canonical key (legacy padded rows too). */
function storedKeyFor(entries, canonical) {
  return Object.keys(entries).find(key => canonicalRecordKey(key) === canonical) ?? null;
}

function readStore(storage) {
  try {
    if (!storage || typeof storage.getItem !== 'function') return { entries: {} };
    const raw = storage.getItem(PHOTO_HISAAB_THUMBS_KEY);
    if (!raw) return { entries: {} };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { entries: {} };
    const entries = parsed.entries && typeof parsed.entries === 'object' && !Array.isArray(parsed.entries) ? parsed.entries : {};
    return { entries };
  } catch {
    return { entries: {} };
  }
}

function writeStore(storage, entries) {
  try {
    if (!storage || typeof storage.setItem !== 'function') return false;
    storage.setItem(PHOTO_HISAAB_THUMBS_KEY, JSON.stringify({ entries }));
    return true;
  } catch {
    return false;
  }
}

/**
 * Stores a thumbnail data URL under `recordKey` (e.g.
 * "expense:<id>" / "providerBill:<billId>"). Rejects anything that is
 * not a data:image URL or is over the 100 KB cap — the caller must
 * compress first (photo-hisaab-scanner.js does). Returns true when
 * stored, false when refused (never throws for a bad thumbnail: the
 * ledger write it audits must not fail over a photo).
 */
export function savePhotoHisaabThumb(storage, recordKey, dataUrl) {
  if (!storage || !validRecordKey(recordKey)) return false;
  if (!validThumbDataUrl(dataUrl)) return false;
  const key = canonicalRecordKey(recordKey);
  const { entries } = readStore(storage);
  const legacy = storedKeyFor(entries, key);
  const base = { ...entries };
  if (legacy && legacy !== key) delete base[legacy];
  const next = { ...base, [key]: { dataUrl: dataUrl.trim(), savedAt: new Date().toISOString() } };
  const keys = Object.keys(next);
  if (keys.length > PHOTO_HISAAB_THUMB_MAX_ENTRIES) {
    const overflow = keys.length - PHOTO_HISAAB_THUMB_MAX_ENTRIES;
    // Oldest first, insertion order breaking ties; the thumbnail just
    // saved is never the one evicted, even when damaged rows carry
    // future-dated savedAt stamps.
    const byAge = keys
      .map((rowKey, index) => ({
        key: rowKey, index,
        at: typeof next[rowKey]?.savedAt === 'string' ? next[rowKey].savedAt : '',
        // A damaged row (unreadable thumbnail) is evicted before
        // any valid audit photo, whatever its savedAt claims.
        damaged: !next[rowKey] || typeof next[rowKey] !== 'object' || !validThumbDataUrl(next[rowKey].dataUrl)
      }))
      .filter(row => row.key !== key)
      .sort((a, b) => (a.damaged === b.damaged ? 0 : a.damaged ? -1 : 1)
        || String(a.at).localeCompare(String(b.at)) || a.index - b.index);
    for (let i = 0; i < overflow && i < byAge.length; i++) delete next[byAge[i].key];
  }
  return writeStore(storage, next);
}

export function readPhotoHisaabThumb(storage, recordKey) {
  if (!storage || !validRecordKey(recordKey)) return '';
  const { entries } = readStore(storage);
  const storedKey = storedKeyFor(entries, canonicalRecordKey(recordKey));
  const row = storedKey !== null && Object.hasOwn(entries, storedKey) ? entries[storedKey] : null;
  // A tampered store row (over-cap, non-image, script body) reads
  // blank: what save would refuse, read must not hand back.
  return row && validThumbDataUrl(row.dataUrl) ? row.dataUrl.trim() : '';
}

export function removePhotoHisaabThumb(storage, recordKey) {
  if (!storage || !validRecordKey(recordKey)) return false;
  const { entries } = readStore(storage);
  const storedKey = storedKeyFor(entries, canonicalRecordKey(recordKey));
  if (storedKey === null || !Object.hasOwn(entries, storedKey)) return false;
  delete entries[storedKey];
  return writeStore(storage, entries);
}
