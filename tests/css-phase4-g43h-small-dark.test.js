// CSS Phase 4 G43h — small sheets dark tail.
// Census of the nine small sheets: most non-flipping foregrounds
// already carry in-sheet or dark-contrast twins. Four stragglers
// remained: the bulk selected-option check and the inbox success
// label on the non-flipping success token, the backdated-payment
// link on non-flipping brand-600, and the analytics header action
// keeping its white phone pill in dark. Dark twins ride flipping
// tokens; light rules untouched. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const bulk = strip(read('bulk-collect.css'));
const inbox = strip(read('payments-inbox.css'));
const feedback = strip(read('ui-feedback.css'));
const router = strip(read('screen-router.css'));
const tokens = strip(read('tokens.css'));
const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));

test('G43h: bulk selected-option check flips to ds-success in dark', () => {
  assert.ok(bulk.includes('[data-theme="dark"] .bc-sheet-option-check { color: var(--ds-success); }'));
  assert.ok(bulk.includes('.bc-sheet-option-check { flex: 0 0 auto; color: var(--color-success);'));
});

test('G43h: inbox success label flips to ds-success in dark', () => {
  assert.ok(inbox.includes('[data-theme="dark"] .text-success-label { color: var(--ds-success); }'));
  assert.ok(inbox.includes('color: var(--color-success);'));
});

test('G43h: backdated-payment link flips to dk-accent in dark', () => {
  assert.ok(feedback.includes('[data-theme="dark"] .backdated-payment-link { color: var(--dk-accent); }'));
  assert.ok(feedback.includes('.backdated-payment-link { justify-self: start; font-size: var(--text-tab); color: var(--color-brand-600);')); // G13j0: 13px via --text-tab
});

test('G43h: analytics header pill rides surface-soft and ink in dark', () => {
  assert.ok(router.includes('[data-theme="dark"] body.sr-screen-mode[data-screen="analytics"] #srPrimaryAction.sr-primary-action'));
  assert.ok(router.includes('background: var(--surface-soft);'));
  assert.ok(router.includes('background: var(--white);'));
});

test('G43h: tokens used stay defined and deliberate light chip stays', () => {
  for (const t of ['--ds-success', '--dk-accent', '--surface-soft', '--ink']) {
    assert.ok(defined.has(t), `${t} must stay defined`);
  }
  // The inbox empty-state icon is a deliberate light chip in dark
  // (documented in payments-inbox.css); it must not gain a twin here.
  assert.ok(!inbox.includes('[data-theme="dark"] .easypaisa-empty-state .empty-icon'));
});
