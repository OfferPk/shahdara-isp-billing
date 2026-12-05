// QC Share Image filename + title (2026-12-05): the share sheet
// used to show the legacy "Payment Receipt RCPT-…" title (and the
// download used the same legacy name), while the modal, the image
// and the WhatsApp draft already showed the sequential display
// number. The filename/title now come from qcImageShareName — the
// display number at runtime, never a hardcoded number.
//
// The Share Image handler is a closure inside setupQuickCollectModal
// over module-level activeReceipt, and no existing test drives a full
// save to reach it — so the name construction was extracted to the
// exported pure helper below and is tested directly here, and the
// handler's payload shape is pinned by a source assertion (the
// plan443 pattern: helpers + wiring assertions, no full-modal drive).
//
// Synthetic data only — the 284 sequence below is a pattern-fake
// fixture value, never a real receipt number.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { qcImageShareName } from '../nav-quick-collect.js';

const wiringSrc = readFileSync(new URL('../nav-quick-collect.js', import.meta.url), 'utf8');

// --- qcImageShareName: filename + title from the display number ---

test('qc-share-image: a sequenced receipt shares as Shahdara-Receipt-0284.png with title Receipt #0284', () => {
  const out = qcImageShareName({ receiptSequence: 284, receiptNumber: 'RCPT-41-202612-01', customerName: 'Synthetic Customer' });
  assert.equal(out.filename, 'Shahdara-Receipt-0284.png', 'filename is the display number with the leading # stripped');
  assert.equal(out.title, 'Receipt #0284', 'title keeps the # (the number the modal and image already show)');
});

test('qc-share-image: a string sequence counts the same as a number', () => {
  const out = qcImageShareName({ receiptSequence: '284', receiptNumber: 'RCPT-41-202612-01' });
  assert.equal(out.filename, 'Shahdara-Receipt-0284.png', 'string sequence formats the same way');
  assert.equal(out.title, 'Receipt #0284', 'string sequence title matches');
});

test('qc-share-image: a legacy receipt without a sequence falls back to its stored number, never blank', () => {
  const out = qcImageShareName({ receiptNumber: 'RCPT-41-202611-01', customerName: 'Synthetic Customer' });
  assert.equal(out.filename, 'Shahdara-Receipt-RCPT-41-202611-01.png', 'no sequence → the stored RCPT form is the filename');
  assert.equal(out.title, 'Receipt RCPT-41-202611-01', 'no sequence → the stored RCPT form is the title');
});

test('qc-share-image: a receipt with neither sequence nor stored number never yields a blank name', () => {
  const out = qcImageShareName({ customerName: 'Synthetic Customer' });
  assert.equal(out.filename, 'Shahdara-Receipt-slip.png', 'neither → the slip fallback, never blank');
  assert.equal(out.title, 'Payment Receipt', 'neither → the generic title, never blank');
});

test('qc-share-image: the filename never carries a leading #', () => {
  for (const receipt of [{ receiptSequence: 7 }, { receiptSequence: 12345 }, { receiptNumber: 'RCPT-41-202611-01' }]) {
    const out = qcImageShareName(receipt);
    assert.ok(!out.filename.includes('#'), `filename must not contain #: ${out.filename}`);
    assert.ok(out.filename.endsWith('.png'), `filename keeps the .png extension: ${out.filename}`);
  }
});

// --- The handler's payload shape (source assertions on the real call site) ---

function shareImageBlock() {
  // The Share Image handler is the only navigator.share call that
  // passes `files: [file]` in this module — scope every assertion to
  // it, never to a stray share call elsewhere.
  const idx = wiringSrc.indexOf('await navigator.share({');
  assert.ok(idx >= 0, 'no navigator.share call found in nav-quick-collect.js');
  const end = wiringSrc.indexOf('});', idx);
  assert.ok(end > idx, 'navigator.share call has no closing');
  // Include the object's closing brace (the first char of '});').
  return wiringSrc.slice(idx, end + 1);
}

test('qc-share-image: the share payload is { files, title } ONLY — no text, no url', () => {
  const call = shareImageBlock();
  assert.match(call, /\{\s*title,\s*files:\s*\[file\]\s*\}/,
    `share call must pass exactly { title, files: [file] }: ${call}`);
  assert.ok(!/text\s*:/.test(call), `the old text field must be gone from the share call: ${call}`);
  assert.ok(!/url\s*:/.test(call), `no url field may ride along with the files: ${call}`);
});

test('qc-share-image: the handler builds filename + title from qcImageShareName, never the raw stored number', () => {
  assert.ok(wiringSrc.includes('qcImageShareName(activeReceipt)'),
    'the Share Image handler must call qcImageShareName(activeReceipt) for its filename/title');
  assert.ok(!wiringSrc.includes('receipt-${activeReceipt.receiptNumber'),
    'the old legacy filename template must be gone');
  assert.ok(!wiringSrc.includes('Payment Receipt ${activeReceipt.receiptNumber}'),
    'the old legacy share title must be gone');
});

test('qc-share-image: the canShare gate and the PNG fallback are unchanged, and the fallback reuses the same filename', () => {
  assert.ok(wiringSrc.includes('navigator.canShare({ files: [file] })'),
    'the canShare({ files: [file] }) gate must stay — share only runs inside it');
  assert.ok(wiringSrc.includes('a.download = filename;'),
    'the PNG fallback download must reuse the same filename variable, so the download name is fixed free');
});
