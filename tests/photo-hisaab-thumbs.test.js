/**
 * photo-hisaab-thumbs.test.js - Photo se Hisaab audit thumbnails (D5).
 *
 * The thumbnail store is pure over a storage-like object; tests pass a
 * Map-backed fake instead of localStorage. Only a <=100 KB compressed
 * data URL is ever kept — the full photo is discarded after extraction.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PHOTO_HISAAB_THUMBS_KEY,
  PHOTO_HISAAB_THUMB_MAX_BYTES,
  PHOTO_HISAAB_THUMB_MAX_ENTRIES,
  photoHisaabThumbBytes,
  savePhotoHisaabThumb,
  readPhotoHisaabThumb,
  removePhotoHisaabThumb
} from '../photo-hisaab-thumbs.js';

class FakeStorage {
  constructor() { this.store = new Map(); }
  getItem(key) { return this.store.has(key) ? this.store.get(key) : null; }
  setItem(key, value) { this.store.set(key, String(value)); }
  removeItem(key) { this.store.delete(key); }
}

function thumbDataUrl(byteCount) {
  // Base64 body of ~4/3 * byteCount chars.
  const body = 'a'.repeat(Math.ceil((byteCount * 4) / 3));
  return `data:image/jpeg;base64,${body}`;
}

test('save / read / remove round-trips a thumbnail under its record key', () => {
  const storage = new FakeStorage();
  const dataUrl = thumbDataUrl(1000);
  assert.equal(savePhotoHisaabThumb(storage, 'expense:exp-1', dataUrl), true);
  assert.equal(readPhotoHisaabThumb(storage, 'expense:exp-1'), dataUrl);
  assert.equal(readPhotoHisaabThumb(storage, 'expense:missing'), '');
  assert.equal(removePhotoHisaabThumb(storage, 'expense:exp-1'), true);
  assert.equal(readPhotoHisaabThumb(storage, 'expense:exp-1'), '');
  assert.equal(removePhotoHisaabThumb(storage, 'expense:exp-1'), false);
});

test('oversized or non-image thumbnails are refused, never stored', () => {
  const storage = new FakeStorage();
  assert.equal(savePhotoHisaabThumb(storage, 'expense:big', thumbDataUrl(PHOTO_HISAAB_THUMB_MAX_BYTES + 1)), false);
  assert.equal(savePhotoHisaabThumb(storage, 'expense:png', 'data:image/png;base64,aaaa'), true);
  assert.equal(savePhotoHisaabThumb(storage, 'expense:text', 'not a data url'), false);
  assert.equal(savePhotoHisaabThumb(storage, 'expense:empty', ''), false);
  assert.equal(savePhotoHisaabThumb(null, 'expense:x', thumbDataUrl(10)), false);
  assert.equal(savePhotoHisaabThumb(storage, '', thumbDataUrl(10)), false);
  assert.equal(readPhotoHisaabThumb(storage, 'expense:big'), '');
});

test('the store caps at 50 entries, dropping the oldest first', () => {
  const storage = new FakeStorage();
  for (let i = 0; i < PHOTO_HISAAB_THUMB_MAX_ENTRIES + 3; i++) {
    assert.equal(savePhotoHisaabThumb(storage, `expense:e${i}`, thumbDataUrl(100)), true);
  }
  const raw = storage.getItem(PHOTO_HISAAB_THUMBS_KEY);
  const entries = JSON.parse(raw).entries;
  assert.equal(Object.keys(entries).length, PHOTO_HISAAB_THUMB_MAX_ENTRIES);
  assert.equal(entries['expense:e0'], undefined);
  assert.equal(entries['expense:e1'], undefined);
  assert.equal(entries['expense:e2'], undefined);
  assert.ok(entries[`expense:e${PHOTO_HISAAB_THUMB_MAX_ENTRIES + 2}`]);
});

test('photoHisaabThumbBytes estimates decoded bytes from a data URL', () => {
  assert.equal(photoHisaabThumbBytes('data:image/jpeg;base64,aaaa'), 3);
  assert.equal(photoHisaabThumbBytes('data:image/jpeg;base64,aaa='), 2);
  assert.equal(photoHisaabThumbBytes(''), 0);
  assert.equal(photoHisaabThumbBytes(null), 0);
});

test('a corrupt store reads as empty instead of throwing', () => {
  const storage = new FakeStorage();
  storage.setItem(PHOTO_HISAAB_THUMBS_KEY, '{not json');
  assert.equal(readPhotoHisaabThumb(storage, 'expense:x'), '');
  assert.equal(savePhotoHisaabThumb(storage, 'expense:x', thumbDataUrl(10)), true);
  assert.equal(readPhotoHisaabThumb(storage, 'expense:x'), thumbDataUrl(10));
});
