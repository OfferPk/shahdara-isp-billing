// QC receipt-terms / tax-figures / package-success-message JS batch
// (pattern-fake data only): digit-script fold, placeholder-as-empty,
// flag spelling, CSV formula guard, strict counter amounts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { packageSuccessMessage, packageSuccessMessageForPackage } from '../package-success-message.js';
import { receiptTermsNoteHtml } from '../receipt-terms.js';
import { normalizeTaxPack, taxPackStatus, taxPackCsv, taxPackHtml } from '../tax-figures.js';

const pack = (over = {}) => ({
  id: 'TF-1', name: 'Tax', period: '2025-26',
  figures: [{ figure: 'A', source: 'S', status: 'ready' }],
  ...over,
});

test('package amount folds Urdu/Arabic/fullwidth digits, commas, Rs prefix', () => {
  const want = packageSuccessMessage(2000);
  assert.equal(packageSuccessMessage('۲۰۰۰'), want);
  assert.equal(packageSuccessMessage('٢٠٠٠'), want);
  assert.equal(packageSuccessMessage('２０００'), want);
  assert.equal(packageSuccessMessage('2,000'), want);
  assert.equal(packageSuccessMessage('Rs 2000'), want);
  assert.equal(packageSuccessMessage('2000'), want);
});

test('package amount rejects coercion fakes and non-decimal strings', () => {
  assert.equal(packageSuccessMessage([2000]), null);
  assert.equal(packageSuccessMessage({ valueOf: () => 2000 }), null);
  assert.equal(packageSuccessMessage(true), null);
  assert.equal(packageSuccessMessage('0x7d0'), null);
  assert.equal(packageSuccessMessage('2e3'), null);
  assert.equal(packageSuccessMessage('2000.5'), null);
  assert.equal(packageSuccessMessage(''), null);
  assert.equal(packageSuccessMessage(null), null);
});

test('package label lookup ignores case, spacing, NBSP and digit script', () => {
  const want = packageSuccessMessage(2000);
  assert.equal(packageSuccessMessageForPackage('5mbps / 200gb'), want);
  assert.equal(packageSuccessMessageForPackage('5Mbps  /  200GB'), want);
  assert.equal(packageSuccessMessageForPackage('۵Mbps / ۲۰۰GB'), want);
  assert.equal(packageSuccessMessageForPackage('5Mbps\u00a0/\u00a0200GB'), want);
  assert.equal(packageSuccessMessageForPackage('constructor'), null);
  assert.equal(packageSuccessMessageForPackage('__proto__'), null);
});

test("receipt terms: written 'false'/'0' flag never enables contact actions", () => {
  assert.ok(!receiptTermsNoteHtml({ contactActions: 'false' }).includes('wa.me'));
  assert.ok(!receiptTermsNoteHtml({ contactActions: '0' }).includes('wa.me'));
  assert.ok(receiptTermsNoteHtml({ contactActions: true }).includes('wa.me'));
  assert.ok(receiptTermsNoteHtml({ contactActions: 'true' }).includes('wa.me'));
});

test('receipt terms: null options never crash the receipt', () => {
  assert.ok(receiptTermsNoteHtml(null).includes('receipt-urdu-notice'));
  assert.ok(receiptTermsNoteHtml().includes('receipt-urdu-notice'));
});

test('tax pack: placeholder source never completes a pack', () => {
  for (const source of ['N/A', '-', '—', 'none', '?']) {
    assert.equal(taxPackStatus(pack({ figures: [{ figure: 'A', source, status: 'ready' }] })), 'incomplete', source);
  }
  assert.equal(taxPackStatus(pack()), 'complete');
});

test('tax pack: placeholder figure/name/period refused', () => {
  assert.equal(normalizeTaxPack(pack({ figures: [{ figure: '—', source: 'S', status: 'ready' }] })), null);
  assert.equal(normalizeTaxPack(pack({ name: 'N/A' })), null);
  assert.equal(normalizeTaxPack(pack({ period: '-' })), null);
});

test('tax csv: formula cells are guarded, plain cells unchanged', () => {
  const csv = taxPackCsv([pack({ figures: [{ figure: '=SUM(A1:A9)', source: '+S', status: 'ready' }] })]);
  assert.ok(!csv.includes('"=SUM'));
  assert.ok(csv.includes('"\'=SUM(A1:A9)"'));
  assert.ok(taxPackCsv([pack()]).includes('"TF-1","Tax","2025-26","A","S","ready",""'));
});

test('tax pack: digit-script duplicate figures kept once', () => {
  const entry = normalizeTaxPack(pack({
    figures: [
      { figure: 'Figure 1', source: 'S', status: 'ready' },
      { figure: 'Figure ۱', source: 'X', status: 'missing' },
    ],
  }));
  assert.equal(entry.figures.length, 1);
  assert.equal(entry.figures[0].source, 'S');
});

test('tax pack: numeric id/period/figure kept as text', () => {
  const entry = normalizeTaxPack({ id: 7, name: 'Tax', period: 2026, figures: [{ figure: 2000, source: 'S', status: 'ready' }] });
  assert.equal(entry.id, '7');
  assert.equal(entry.period, '2026');
  assert.equal(entry.figures[0].figure, '2000');
});

test('tax pack: control and bidi-override characters stripped', () => {
  assert.equal(normalizeTaxPack(pack({ name: 'Ta\u202ex\u0007' })).name, 'Tax');
});

test("tax status: 'ready.' spelling counts ready, other words missing", () => {
  assert.equal(normalizeTaxPack(pack({ figures: [{ figure: 'A', source: 'S', status: 'ready.' }] })).figures[0].status, 'ready');
  assert.equal(normalizeTaxPack(pack({ figures: [{ figure: 'A', source: 'S', status: 'done' }] })).figures[0].status, 'missing');
});

test('tax html escapes single quotes too', () => {
  const html = taxPackHtml(pack({ name: "O'Brien" }));
  assert.ok(html.includes('O&#39;Brien'));
  assert.ok(!html.includes("O'Brien"));
});
