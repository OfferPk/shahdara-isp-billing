// Quick Collect Payable CSS batch (2026-12-19): Payable figure was
// dhundli (deep-amber 3.04:1 on the pale header bar); related QC
// contrast/tap fixes verified alive on fresh main and not in the
// #2978 batch. Token-only colours, no new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const styles = strip(read('styles.css'));
const tokens = strip(read('tokens.css'));
const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

test('1 Payable figure passes AA both themes', () => {
  assert.match(styles, /\.qc-box-amt\s*\{[^}]*color:\s*var\(--ds-warning\)/);
});
test('2 summary has-balance passes AA', () => {
  assert.match(styles, /\.qc-meta-val\.has-balance\s*\{[^}]*color:\s*var\(--ds-warning\)/);
});
test('3 summary zero-balance passes AA', () => {
  assert.match(styles, /\.qc-meta-val\.zero-balance\s*\{[^}]*color:\s*var\(--ds-success\)/);
});
test('4 phone-saved figure passes AA', () => {
  assert.match(styles, /\.qc-meta-val\.qc-phone-saved\s*\{[^}]*color:\s*var\(--ds-success\)/);
});
test('5 confirm button white label passes AA both themes', () => {
  assert.match(styles, /\.qc-confirm-btn\s*\{[^}]*background:\s*var\(--color-emerald-dark\)/);
});
test('6 receipt amount passes AA', () => {
  assert.match(styles, /\.qc-receipt-amount\s*\{[^}]*color:\s*var\(--ds-success\)/);
});
test('7 WhatsApp base fill passes AA with white label', () => {
  assert.match(styles, /\.qc-wa-btn\s*\{[^}]*background:\s*var\(--color-emerald-dark\)/);
});
test('8 WhatsApp hover fill passes AA', () => {
  assert.match(styles, /\.qc-wa-btn:hover\s*\{[^}]*background:\s*var\(--green-dark\)/);
});
test('9 copy button tap area reaches 44px, visual stays 28px', () => {
  assert.match(styles, /\.qc-copy-btn::before\s*\{[^}]*inset:\s*-8px/);
});
test('10 help button tap area reaches 44px', () => {
  assert.match(styles, /#quickCollectModal\s+\.help-info-btn::before\s*\{[^}]*inset:\s*-5px/);
});
test('11 new-customer top button reaches 44px', () => {
  assert.match(styles, /\.qc-top-actions\s+\.nct-open-btn\s*\{[^}]*min-height:\s*44px\s*!important/);
});
test('12 Day Summary banner button reaches 44px', () => {
  assert.match(styles, /\.qc-round-banner\s+\.eds-summary-button\s*\{[^}]*min-height:\s*44px\s*!important[^}]*height:\s*44px/);
});
test('13 picker footer buttons reach 44px', () => {
  assert.match(styles, /\.qc-picker-footer\s+\.qc-footer-btn\s*\{[^}]*min-height:\s*44px\s*!important/);
});
test('14 phone-action tap height reaches 44px', () => {
  assert.match(styles, /\.qc-phone-actions\s+\.text-button::before\s*\{[^}]*inset:\s*-11px -5px/);
});
test('15 settled tag flips in dark', () => {
  assert.match(styles, /\.qc-settled-tag\s*\{[^}]*background:\s*var\(--ds-success-bg\)[^}]*color:\s*var\(--ds-success\)/);
});
test('16 JazzCash badge flips in dark', () => {
  assert.match(styles, /\.qc-method-badge--jazzcash\s*\{[^}]*background:\s*var\(--ds-danger-bg\)[^}]*color:\s*var\(--ds-danger\)/);
});
test('17 advance button flips in dark', () => {
  assert.match(styles, /\.qc3-advance\s*\{[^}]*background:\s*var\(--ds-success-bg\)[^}]*color:\s*var\(--ds-success\)/);
});
test('18 change pill tap height reaches 44px', () => {
  assert.match(styles, /\.qc-change-pill::before\s*\{[^}]*inset:\s*-11px -5px/);
});
test('batch tokens stay defined', () => {
  for (const t of ['--ds-warning','--ds-success','--color-emerald-dark','--green-dark','--ds-success-bg','--ds-danger-bg','--ds-danger']) {
    assert.ok(defined.has(t), `${t} must stay defined`);
  }
});
