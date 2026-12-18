// Quick Collect contrast finish (slot 1, babar priority 2026-12-18):
// computed-colour census in Chrome over pattern-fake picker/form/
// success markup, both themes. Dark brand fill flips bright, so
// fixed white text read 2.52:1 on Collect and the selected pill,
// tinted High/All/Paid pill text read 1.48:1 on that fill, and
// count badges stayed white on translucent white. Light success
// green text read 3.58-3.77:1, Review white on bright green
// 3.30:1, WhatsApp gradient white about 2:1 at the bright end.
// The 360px screenshot pass also showed the title ellipsised by
// 9px. Token-only overrides live in bulk-collect.css, which
// already hosts Quick Collect rules and loads after styles.css.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../bulk-collect.css', import.meta.url), 'utf8');

test('dark Collect and selected tint pills use dark ink on bright fill', () => {
  assert.ok(css.includes(
    '[data-theme="dark"] #quickCollectModal .qc3-collect {\n  color: var(--dk-bg);\n}'),
    'Collect dark text');
  assert.ok(css.includes(
    '[data-theme="dark"] #quickCollectModal .quick-collect-filter-chip[class*="qc-filter-"].is-active {\n  color: var(--dk-bg);\n}'),
    'selected High/All/Paid pill dark text');
  assert.ok(css.includes(
    '[data-theme="dark"] #quickCollectModal .quick-collect-filter-chip.is-active .qc-count-badge {\n  color: var(--dk-bg);\n}'),
    'selected pill count badge dark text');
});

test('light success green text rides the flipping ds-success token', () => {
  assert.ok(css.includes('#quickCollectModal .qc-hero-amount,'), 'hero amount scoped');
  assert.ok(css.includes('#quickCollectModal .rqp-collected-amount {'), 'recent amount scoped');
  assert.ok(css.includes(
    '#quickCollectModal.qc-success-open .qc-change-pill,'), 'change pill scoped');
  assert.ok(css.includes('color: var(--ds-success);'), 'ds-success pairing');
});

test('Review button and WhatsApp gradient pass with white text', () => {
  assert.ok(css.includes(
    '#quickCollectModal .secondary-button.qc-confirm-btn {\n  background: var(--color-emerald-dark);\n}'),
    'Review emerald-dark fill, neon primaries untouched');
  assert.ok(css.includes(
    'background: linear-gradient(90deg, var(--color-emerald-dark), var(--green-dark));'),
    'WhatsApp gradient darkened at both ends');
});

test('phone title fits whole at 360px, no new hex in the sheet', () => {
  const rule = '#quickCollectModal.qc-success-open #quickCollectTitle {\n    font-size: var(--text-sm) !important;\n  }';
  assert.ok(css.includes(rule), 'title small token rule');
  const at = css.indexOf(rule);
  const mediaAt = css.lastIndexOf('@media (max-width: 480px)', at);
  assert.ok(mediaAt >= 0 && at - mediaAt < 300, 'title rule inside phone block');
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const hex = new Set(stripped.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.ok(hex.size <= 4, `bulk-collect distinct hex ${hex.size} within cap 4`);
});
