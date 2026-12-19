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
  const padding = (body.match(/=+$/) || [''])[0].length;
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
  const match = dataUrl.trim().match(/^data:image\/(?:png|jpe?g|gif|webp|bmp);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return false;
  const body = match[1].replace(/\s+/g, '');
  if (body.length < 4 || body.length % 4 === 1) return false;
  const bytes = photoHisaabThumbBytes(dataUrl);
  return bytes > 0 && bytes <= PHOTO_HISAAB_THUMB_MAX_BYTES;
}

/** A real record key: non-blank text, never a placeholder. */
function validRecordKey(recordKey) {
  return typeof recordKey === 'string' && recordKey.trim() !== ''
    && !/^(?:-|—|n\/?a|none|null|nil)$/i.test(recordKey.trim());
}

function readStore(storage) {
  if (!storage || typeof storage.getItem !== 'function') return { entries: {} };
  try {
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
  if (!storage || typeof storage.setItem !== 'function') return false;
  try {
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
  const { entries } = readStore(storage);
  const next = { ...entries, [recordKey]: { dataUrl: dataUrl.trim(), savedAt: new Date().toISOString() } };
  const keys = Object.keys(next);
  if (keys.length > PHOTO_HISAAB_THUMB_MAX_ENTRIES) {
    const overflow = keys.length - PHOTO_HISAAB_THUMB_MAX_ENTRIES;
    // Oldest first, insertion order breaking ties; the thumbnail just
    // saved is never the one evicted, even when damaged rows carry
    // future-dated savedAt stamps.
    const byAge = keys
      .map((key, index) => ({ key, index, at: typeof next[key]?.savedAt === 'string' ? next[key].savedAt : '' }))
      .filter(row => row.key !== recordKey)
      .sort((a, b) => String(a.at).localeCompare(String(b.at)) || a.index - b.index);
    for (let i = 0; i < overflow && i < byAge.length; i++) delete next[byAge[i].key];
  }
  return writeStore(storage, next);
}

export function readPhotoHisaabThumb(storage, recordKey) {
  if (!storage || !validRecordKey(recordKey)) return '';
  const { entries } = readStore(storage);
  const row = Object.hasOwn(entries, recordKey) ? entries[recordKey] : null;
  // A tampered store row (over-cap, non-image, script body) reads
  // blank: what save would refuse, read must not hand back.
  return row && validThumbDataUrl(row.dataUrl) ? row.dataUrl.trim() : '';
}

export function removePhotoHisaabThumb(storage, recordKey) {
  if (!storage || !validRecordKey(recordKey)) return false;
  const { entries } = readStore(storage);
  if (!Object.hasOwn(entries, recordKey)) return false;
  delete entries[recordKey];
  return writeStore(storage, entries);
}
