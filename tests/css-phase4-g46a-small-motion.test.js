// CSS Phase 4 G46a — small motion + contrast tail. Faded rows meet
// the .85 floor, the last per-dialog backdrop override in the small
// lane is gone (the global dialog backdrop covers it), the toast
// enter duration rides the motion token scale, and the small files
// that lacked them gain forced-colors / prefers-contrast tails.
// Census at base: no will-change and no pulse keyframes in the lane;
// remaining literal durations are the loading slide and spinner,
// which are progress indicators, not UI motion. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

test('G46a: faded rows meet the floor, disabled states untouched', () => {
  assert.ok(strip(read('bulk-collect.css')).includes('.bc-optional { font-weight: 500; opacity: .85; overflow-wrap: break-word; overflow-wrap: anywhere; }')); // G13av clip tail 10; G13ex clip tail 40 anywhere upgrade, fallback kept
  assert.ok(strip(read('customer-import.css')).includes('.ci-row:not(.is-included) .ci-fields { opacity: .85; }'));
  assert.ok(strip(read('new-customer-tag.css')).includes('.nct-row.is-untaggable { opacity: 0.85;'));
});

test('G46a: easypaisa backdrop override deleted, global backdrop only', () => {
  assert.ok(!strip(read('payments-inbox.css')).includes('.easypaisa-modal::backdrop'));
});

test('G46a: toast enter duration rides the motion token', () => {
  const css = strip(read('ui-feedback.css'));
  assert.ok(css.includes('animation: tsx-in var(--motion-slow) ease-out;'));
  assert.ok(!css.includes('.18s'));
});

test('G46a: forced-colors tails present in the small lane', () => {
  for (const f of ['new-customer-tag.css', 'payments-inbox.css', 'profile-ui.css', 'field-view.css']) {
    assert.ok(strip(read(f)).includes('@media (forced-colors: active)'), f);
    assert.ok(strip(read(f)).includes('CanvasText'), f);
  }
});

test('G46a: prefers-contrast tails present, pressed never colour alone', () => {
  for (const f of ['new-customer-tag.css', 'payments-inbox.css', 'profile-ui.css', 'field-view.css', 'screen-router.css']) {
    assert.ok(strip(read(f)).includes('@media (prefers-contrast: more)'), f);
  }
  assert.ok(strip(read('field-view.css')).includes('.field-view-outcome-btn.is-active { outline: 2px solid Highlight;'));
  assert.ok(strip(read('new-customer-tag.css')).includes('.nct-row.is-untaggable { opacity: 1; }'));
});
