/**
 * qc-operatorpin-photohisaab-voiceworker-js.test.js — Quick Collect JS
 * batch (20 fixes): operator-note-pin, photo-hisaab-scanner and
 * voice-transcribe-worker guards. Probe-first: orig 1/24 (only the
 * already-correct escapeHtml pin passed, not counted), fixed 24/24.
 * Pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  normalizeOperatorNotePin,
  normalizeOperatorNotePinList,
  isOperatorNotePinActive,
  findOperatorNotePin,
  recordOperatorNotePin,
  unpinOperatorNotePin,
  activeOperatorNotePins,
  operatorNotePinsInDisplayOrder,
  operatorNotePinHtml,
  operatorNotePinCsv,
} from '../operator-note-pin.js';
import {
  resolveCreateWorker,
  compressPhotoHisaabThumb,
  downscaleImageForOcr,
  parsePhotoHisaabAmount,
  photoHisaabConfidence,
} from '../photo-hisaab-scanner.js';

const dir = dirname(fileURLToPath(import.meta.url));
const scannerSrc = readFileSync(join(dir, '..', 'photo-hisaab-scanner.js'), 'utf8');
const workerSrc = readFileSync(join(dir, '..', 'voice-transcribe-worker.js'), 'utf8');
const pin = (o = {}) => ({
  id: 'ONP-1', noteRef: 'Fragile segment Mohalla 4', pinnedBy: 'Saad',
  datePinned: '2026-11-05', ...o,
});

// 1. Placeholder / invisible / reserved pin fields refuse.
test('pin placeholder, invisible and reserved fields refuse', () => {
  for (const o of [{ id: '---' }, { id: '​‍' }, { noteRef: 'N/A' },
    { noteRef: '...' }, { pinnedBy: 'unknown' }, { pinnedBy: '-' }]) {
    assert.equal(normalizeOperatorNotePin(pin(o)), null, JSON.stringify(o));
  }
  assert.ok(normalizeOperatorNotePin(pin()));
});

// 2. CR/LF/tab collapse in pin text (CSV row safe).
test('pin text collapses CR/LF/tab so the CSV keeps one row per pin', () => {
  const p = normalizeOperatorNotePin(pin({
    noteRef: 'Fragile\r\nsegment\tMohalla 4', pinnedBy: 'Saad\nKhan',
  }));
  assert.equal(p.noteRef, 'Fragile segment Mohalla 4');
  assert.equal(p.pinnedBy, 'Saad Khan');
  assert.equal(operatorNotePinCsv([pin({ noteRef: 'a\r\nb' })]).split('\n').length, 2);
});

// 3. Duplicate pin id case-variant counts once (list + record).
test('duplicate pin id case-variant counts once', () => {
  assert.equal(normalizeOperatorNotePinList([pin(), pin({ id: 'onp-1', noteRef: 'other' })]).length, 1);
  assert.equal(recordOperatorNotePin([pin()], pin({ id: 'onp-1', noteRef: 'other note' })).length, 1);
});

// 4. Duplicate active pin for one note (natural variant) counts once;
//    the display order never shows the note twice.
test('duplicate active pin for one note counts once in list and display', () => {
  const list = [pin(), pin({ id: 'ONP-2', noteRef: ' fragile  segment mohalla 4 ' })];
  assert.equal(activeOperatorNotePins(list).length, 1);
  const order = operatorNotePinsInDisplayOrder(list, ['Fragile segment Mohalla 4', 'Other note']);
  assert.equal(order.filter((x) => x.pinned).length, 1);
  assert.equal(order.length, 2);
  // Unpinned history for the same note is still kept.
  const withHistory = normalizeOperatorNotePinList([
    pin({ id: 'ONP-0', unpinReason: 'done' }), pin(),
  ]);
  assert.equal(withHistory.length, 2);
});

// 5+6. Unpin guards: a date before the pin is forged; a placeholder
//      reason never unpins.
test('unpin before the pin date or with a placeholder reason stays active', () => {
  assert.equal(normalizeOperatorNotePin(pin({ unpinDate: '2026-11-01' })).unpinDate, '');
  assert.equal(isOperatorNotePinActive(
    unpinOperatorNotePin([pin()], pin().noteRef, { unpinDate: '2026-11-01' })[0]), true);
  for (const r of ['---', 'N/A', '​', '...']) {
    assert.equal(isOperatorNotePinActive(pin({ unpinReason: r })), true, r);
  }
  assert.equal(isOperatorNotePinActive(
    unpinOperatorNotePin([pin()], pin().noteRef, { unpinReason: '---' })[0]), true);
  assert.equal(isOperatorNotePinActive(
    unpinOperatorNotePin([pin()], pin().noteRef, { unpinReason: 'done' })[0]), false);
});

// 7. CSV formula guard, quoted or not; plain negative exempt.
test('pin CSV formula guard covers quoted cells, plain negative exempt', () => {
  const csv = operatorNotePinCsv([
    pin({ noteRef: '=2+5', pinnedBy: '+cmd', unpinReason: '@x' }),
    pin({ id: 'ONP-2', noteRef: '-5' }),
  ]);
  assert.ok(csv.includes("'=2+5"), csv);
  assert.ok(csv.includes("'+cmd"));
  assert.ok(csv.includes("'@x"));
  assert.ok(!csv.includes("'-5"));
});

// 8. Find/unpin match through whitespace-collapse variants.
test('find and unpin match whitespace-collapse note variants', () => {
  assert.ok(findOperatorNotePin([pin()], '  Fragile   segment\nMohalla 4 '));
  const out = unpinOperatorNotePin([pin()], 'Fragile  segment Mohalla 4', { unpinReason: 'done' });
  assert.equal(isOperatorNotePinActive(out[0]), false);
});

// 9. Forged pin years refuse.
test('forged pin years 0001 and 9999 refuse', () => {
  assert.equal(normalizeOperatorNotePin(pin({ datePinned: '0001-01-01' })), null);
  assert.equal(normalizeOperatorNotePin(pin({ datePinned: '9999-12-31' })), null);
  assert.ok(normalizeOperatorNotePin(pin({ datePinned: '2026-11-05' })));
});

// escapeHtml entity pin (already correct before this batch — pinned
// so it can never shift, not counted as a fix).
test('pin html escapes every entity separately', () => {
  const html = operatorNotePinHtml(pin({ noteRef: '<b>"x" & \'y\'' }));
  for (const e of ['&lt;', '&gt;', '&quot;', '&amp;', '&#39;']) assert.ok(html.includes(e), e);
  assert.ok(!html.includes('<b>'));
});

// 10. resolveCreateWorker survives throwing getters and the
//     default-function shape.
test('resolveCreateWorker survives throwing getters and default-fn shape', () => {
  const fn = () => {};
  assert.equal(resolveCreateWorker({
    get createWorker() { throw new Error('x'); }, default: { createWorker: fn },
  }), fn);
  const defFn = function () {};
  defFn.createWorker = fn;
  assert.equal(resolveCreateWorker({ default: defFn }), fn);
  assert.equal(resolveCreateWorker('nope'), null);
  assert.equal(resolveCreateWorker(null), null);
});

// 11. Image dimensions strict: bool/string-hex/Infinity refuse.
test('image dimensions refuse bool, string-hex and Infinity', async () => {
  for (const img of [{ width: true, height: 100 }, { width: '0x640', height: 100 },
    { width: Infinity, height: 100 }, { width: 100, height: NaN }]) {
    await assert.rejects(() => downscaleImageForOcr(img, {
      decodeImage: async (f) => f,
      drawCanvas: (i, w, h) => ({ w, h }),
      encodeBlob: async () => ({}),
    }), /could not be read/);
  }
});

// 12. Thumbnail must be a real jpeg base64 data URL.
test('thumbnail refuses a fake jpeg data-url prefix', async () => {
  await assert.rejects(() => compressPhotoHisaabThumb({ width: 800, height: 600 }, {
    decodeImage: async (f) => f,
    drawCanvas: (i, w, h) => ({ w, h }),
    encodeDataUrl: async () => `data:image/jpegNOTBASE64,${'a'.repeat(100)}`,
  }), /too large/);
});

// 13. Strict scanned amount: Urdu/Arabic/fullwidth fold, fakes refuse,
//     and every confirm site uses it.
test('strict scanned amount folds Urdu digits and refuses fakes', () => {
  assert.equal(parsePhotoHisaabAmount('۱۵۰۰'), 1500);
  assert.equal(parsePhotoHisaabAmount('１,５００.５０'), 1500.5);
  assert.equal(parsePhotoHisaabAmount(1500), 1500);
  for (const v of [true, [1500], '0x5dc', '1.5e3', { valueOf: () => 1500 }, '']) {
    assert.ok(!Number.isFinite(parsePhotoHisaabAmount(v)), String(v));
  }
  assert.ok((scannerSrc.match(/parsePhotoHisaabAmount\(/g) || []).length >= 4, 'amount sites');
  assert.ok(!scannerSrc.includes('Number(edited.amount)'));
  assert.ok(!scannerSrc.includes('Number(edited.total)'));
  assert.ok(!scannerSrc.includes('Number(edited.txn?.amount)'));
});

// 14. OCR confidence clamped 0-100, fake words ignored.
test('OCR confidence clamps to 0-100 and ignores fake words', () => {
  assert.equal(photoHisaabConfidence([
    { confidence: 150 }, { confidence: -20 }, { confidence: true },
    { confidence: '80' }, {},
  ]), 50);
  assert.equal(photoHisaabConfidence([]), 0);
  assert.equal(photoHisaabConfidence(null), 0);
});

// 15. Sent-direction guard folds case and spaces.
test('sent-direction guard folds case and spaces (source pin)', () => {
  assert.ok(/trim\(\)\.toLowerCase\(\) === 'sent'/.test(scannerSrc));
});

// 16. Placeholder / invisible transaction ID refuses.
test('placeholder transaction ID refuses (source pin)', () => {
  assert.ok(/isPlaceholderPhotoText\(edited\.txn\?\.txnId\)/.test(scannerSrc));
});

// 17. Forged archived:'false' never hides a live customer.
test('forged archived string never hides a customer (source pin)', () => {
  assert.ok(!scannerSrc.includes('!c.archived'));
  assert.ok(!scannerSrc.includes('customer.archived)'));
  assert.ok(/isArchivedCustomer\(/.test(scannerSrc));
});

// 18. Photo file type: raster allowlist, case-folded, svg refused.
test('photo file type is a case-folded raster allowlist (source pin)', () => {
  assert.ok(scannerSrc.includes('image\\/(png|jpeg|jpg|webp|heic|heif|gif|bmp)'));
});

// 19. Voice progress NaN/Infinity/negative clamps.
test('voice progress clamps NaN, Infinity and negatives (source pin)', () => {
  assert.ok(/Number\.isFinite\(loaded\)/.test(workerSrc));
  assert.ok(/Number\.isFinite\(total\)/.test(workerSrc));
});

// 20. Voice audio: empty/NaN/too-long refused or cleaned; unknown
//     message still replies; failure resets device and keeps string
//     error text.
test('voice audio guards and error path reply (source pin)', () => {
  assert.ok(/audio\.length === 0/.test(workerSrc), 'empty audio');
  assert.ok(/Number\.isFinite\(sample\)/.test(workerSrc), 'finite sample');
  assert.ok(/MAX_AUDIO_SAMPLES/.test(workerSrc), 'length cap');
  assert.ok(/Unknown voice worker message/.test(workerSrc), 'unknown type reply');
  assert.ok(/readyDevice = null/.test(workerSrc), 'device reset');
  assert.ok(/typeof err === 'string'/.test(workerSrc), 'string error');
});
