// Quick Collect CSS batch (2026-12-19, css-bug-log items verified
// alive on fresh main; items already fixed in bulk-collect.css /
// dark-contrast.css / inline JS styles are not re-counted here).
// Token-only colours, no new hex, dark-contrast.css untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const styles = strip(read('styles.css'));
const tokens = strip(read('tokens.css'));
const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

test('1 Day Summary close disc flips in dark (was 1.05:1)', () => {
  assert.match(styles, /\.eds-panel-dismiss\s*\{[^}]*background:\s*var\(--color-slate-100\)/);
  assert.ok(tokens.includes('--color-slate-100: #1e293b;'), 'slate-100 has a dark value');
});

test('2 Day Summary close tap area reaches 44px, disc stays 28px', () => {
  assert.match(styles, /\.eds-panel-dismiss::before\s*\{[^}]*inset:\s*-8px/);
  assert.match(styles, /button:not\(\[hidden\]\)\.eds-panel-dismiss\s*\{[^}]*width:\s*28px/);
});

test('3 one-screen Save gradient passes AA in light, dark preserved', () => {
  assert.match(styles, /\.qc-one-screen-save\s*\{[^}]*linear-gradient\(180deg,\s*var\(--color-emerald-dark\),\s*var\(--ds-success\)\)/);
  assert.match(styles, /\[data-theme="dark"\]\s*\.qc-one-screen-save[^{]*\{[^}]*var\(--dk-accent\)/);
});

test('4 concession Apply amber passes AA, dark fill preserved', () => {
  assert.match(styles, /\.apply-late-fee-btn\s*\{[^}]*background:\s*var\(--ds-warning\)/);
  assert.match(styles, /\.apply-late-fee-btn:hover\s*\{[^}]*background:\s*var\(--color-warning\)/);
  assert.match(styles, /\[data-theme="dark"\]\s*\.apply-late-fee-btn[^{]*\{[^}]*background:\s*var\(--dk-line\)/);
});

test('5 still-owes has-balance text passes AA both themes', () => {
  assert.match(styles, /#quickCollectModal\.qc-success-open\s+\.sow-still-owes\s+\.has-balance\s*\{[^}]*color:\s*var\(--ds-warning\)/);
});

test('6 still-owes zero-balance text passes AA both themes', () => {
  assert.match(styles, /#quickCollectModal\.qc-success-open\s+\.sow-still-owes\s+\.zero-balance\s*\{[^}]*color:\s*var\(--ds-success\)/);
});

test('7 confirm receipt preview labels readable in dark', () => {
  assert.match(styles, /\[data-theme="dark"\][^{]*\.rpv-preview-box[^{]*\.receipt-field dt\s*\{[^}]*color:\s*var\(--dk-muted\)/);
});

test('8 confirm receipt preview values readable in dark', () => {
  assert.match(styles, /\[data-theme="dark"\][^{]*\.rpv-preview-box[^{]*\.receipt-field dd\s*\{[^}]*color:\s*var\(--dk-ink\)[^}]*border-bottom-color:\s*var\(--dk-line\)/);
});

test('9 concession box lays out as a wrapping row when filled', () => {
  assert.match(styles, /\.qc-concession-box:not\(:empty\)\s*\{[^}]*display:\s*flex[^}]*flex-wrap:\s*wrap/);
});

test('10 concession round50 select meets 44px and 16px floors', () => {
  assert.match(styles, /\.qc-concession-box select\s*\{[^}]*min-height:\s*44px[^}]*font-size:\s*1rem/);
});

test('11 name-prefix suggestion list is capped and scrolls inside', () => {
  assert.match(styles, /#quickCollectModal\s+\.qc-name-prefix-list[^{]*\{[^}]*max-height:\s*340px[^}]*overflow-y:\s*auto/);
});

test('12 last-four suggestion list is capped and scrolls inside', () => {
  assert.match(styles, /\.qc-last-four-list\s*\{[^}]*max-height:\s*340px[^}]*overflow-y:\s*auto/);
});

test('13 share-draft toggle tap height reaches 44px', () => {
  assert.match(styles, /\.rsd-share-draft-toggle::before\s*\{[^}]*inset:\s*-11px 0/);
});

test('14 share-draft copy tap height reaches 44px without overlap', () => {
  assert.match(styles, /\.rsd-share-draft-copy::before\s*\{[^}]*inset:\s*-11px -4px/);
});

test('15 override summary tap row reaches 44px', () => {
  assert.match(styles, /\.qc-override-summary\s*\{[^}]*min-height:\s*44px/);
});

test('16 more-options summaries tap row reaches 44px', () => {
  assert.match(styles, /#quickCollectModal\s+\.qc-more-options-summary\s*\{[^}]*min-height:\s*44px/);
});

test('17 picker Collect gradient passes AA in light, dark preserved', () => {
  assert.match(styles, /\.qc3-collect\s*\{[^}]*linear-gradient\(180deg,\s*var\(--color-emerald-dark\),\s*var\(--ds-success\)\)/);
  assert.match(styles, /\[data-theme="dark"\]\s*\.qc3-collect\s*\{[^}]*var\(--dk-accent\)/);
});

test('batch tokens stay defined', () => {
  for (const t of ['--color-slate-100', '--color-emerald-dark', '--ds-success',
    '--dk-accent', '--ds-warning', '--color-warning', '--dk-line', '--dk-muted',
    '--dk-ink', '--space-2', '--space-2-5', '--line', '--surface', '--ink',
    '--radius-sm']) {
    assert.ok(defined.has(t), `${t} must stay defined`);
  }
});
