// G13q3: border width spelling rides --border-width (exact 1px).
// G13p8: border width spelling rides --border-width (exact 1px).
// CSS Phase 4 G31c — small motion + contrast tail 2. Census at
// base: every small-lane sheet already had forced-colors and
// prefers-contrast tails except dark-contrast.css, which had
// neither; a few state rules still sat outside the existing
// tails (in-batch rows, status chip, txnid badge, collect link,
// spinner, old toast, busy button, complaint rows). No new hex;
// literal progress durations (loading slide, spinner token)
// stay, global reduced-motion kill already covers animations.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

test('G31c: dark-contrast gains forced-colors, pending never colour alone', () => {
  const css = strip(read('dark-contrast.css'));
  assert.ok(css.includes('@media (forced-colors: active)'));
  assert.ok(css.includes('border: 1px solid CanvasText;'));
  assert.ok(css.includes('.status-pending'));
  assert.ok(css.includes('border-style: dashed;'));
});

test('G31c: dark-contrast prefers-contrast firms borders', () => {
  const css = strip(read('dark-contrast.css'));
  assert.ok(css.includes('@media (prefers-contrast: more)'));
  assert.ok(css.includes('border: 1px solid var(--dk-muted);'));
});

test('G31c: every small-lane sheet now has both contrast tails', () => {
  for (const f of ['bulk-collect.css', 'customer-import.css', 'dark-contrast.css',
    'field-view.css', 'new-customer-tag.css', 'payments-inbox.css',
    'payments-list.css', 'profile-ui.css', 'screen-router.css', 'ui-feedback.css']) {
    assert.ok(strip(read(f)).includes('@media (forced-colors: active)'), f);
    assert.ok(strip(read(f)).includes('@media (prefers-contrast: more)'), f);
  }
});

test('G31c: leftover state rules join the existing tails', () => {
  assert.ok(strip(read('bulk-collect.css')).includes('.bc-row.is-in-batch { opacity: 1; }'));
  // G13p4: width spelling rides --border-width (exact 1px).
  assert.ok(strip(read('payments-list.css')).includes('.tx-status-chip { border: var(--border-width) solid currentColor; }'));
  assert.ok(strip(read('payments-inbox.css')).includes('.col-txnid .txnid-badge { border: var(--border-width) solid var(--muted); }'));
  assert.ok(strip(read('screen-router.css')).includes('.overdue-collect-link { border: var(--border-width) solid CanvasText; }'));
  assert.ok(strip(read('ui-feedback.css')).includes('.tsx-stack > .tsx-old { opacity: 1; }'));
  assert.ok(strip(read('profile-ui.css')).includes('.profile-complaints-list li { border: var(--border-width) solid CanvasText; }'));
});

test('G31c: motion census — only progress literals remain in lane', () => {
  // Loading slide keeps its literal duration (progress indicator);
  // every transition rides a motion token and the global
  // reduced-motion kill in styles.css beats all animations.
  const lane = ['bulk-collect.css', 'customer-import.css', 'dark-contrast.css',
    'field-view.css', 'new-customer-tag.css', 'payments-inbox.css',
    'payments-list.css', 'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
  for (const f of lane) {
    assert.ok(!/transition:[^;]*\d(\.\d+)?(ms|s)\b/.test(strip(read(f))), f);
  }
  assert.ok(strip(read('screen-router.css')).includes('animation: sr-loading-slide 1s linear infinite;'));
  assert.ok(strip(read('styles.css')).includes('animation: none !important;'));
});
