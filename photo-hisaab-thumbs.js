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
  const body = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const padding = (body.match(/=+$/) || [''])[0].length;
  return Math.max(0, Math.floor((body.length * 3) / 4) - padding);
}

function readStore(storage) {
  if (!storage || typeof storage.getItem !== 'function') return { entries: {} };
  try {
    const raw = storage.getItem(PHOTO_HISAAB_THUMBS_KEY);
    if (!raw) return { entries: {} };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { entries: {} };
    const entries = parsed.entries && typeof parsed.entries === 'object' ? parsed.entries : {};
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
  if (!storage || typeof recordKey !== 'string' || !recordKey) return false;
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return false;
  if (photoHisaabThumbBytes(dataUrl) > PHOTO_HISAAB_THUMB_MAX_BYTES) return false;
  const { entries } = readStore(storage);
  const next = { ...entries, [recordKey]: { dataUrl, savedAt: new Date().toISOString() } };
  const keys = Object.keys(next);
  if (keys.length > PHOTO_HISAAB_THUMB_MAX_ENTRIES) {
    const overflow = keys.length - PHOTO_HISAAB_THUMB_MAX_ENTRIES;
    const byAge = keys
      .map(key => ({ key, at: next[key]?.savedAt || '' }))
      .sort((a, b) => String(a.at).localeCompare(String(b.at)));
    for (let i = 0; i < overflow; i++) delete next[byAge[i].key];
  }
  return writeStore(storage, next);
}

export function readPhotoHisaabThumb(storage, recordKey) {
  if (!storage || typeof recordKey !== 'string' || !recordKey) return '';
  const { entries } = readStore(storage);
  const row = entries[recordKey];
  return row && typeof row.dataUrl === 'string' ? row.dataUrl : '';
}

export function removePhotoHisaabThumb(storage, recordKey) {
  if (!storage || typeof recordKey !== 'string' || !recordKey) return false;
  const { entries } = readStore(storage);
  if (!Object.hasOwn(entries, recordKey)) return false;
  delete entries[recordKey];
  return writeStore(storage, entries);
}
