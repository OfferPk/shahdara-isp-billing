// Slot 4 dashboard dark text: six dark-scoped text/icon rules rode
// tokens that do not lighten in dark mode. The slate-300/400 tokens
// darken in the dark block (they serve borders/backgrounds there),
// and the strip blue/purple tokens hold one mid value in every
// block, so the offline health filter sat at about 1.6:1 on its
// dark tint, the standby/other role labels and the OTDR reset
// button at about 2.4-3.1:1, and the customer/closing home icons
// at about 2.9-3.2:1. The muted trio now rides the dark muted ink,
// standby rides the flipping info-strong token its light rule
// already uses, and the two icons ride the dark accent tokens
// their own backgrounds already use. Light rules untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));

const rule = (sel) => {
  const i = css.indexOf(sel + ' {');
  assert.ok(i >= 0, sel);
  return css.slice(i, css.indexOf('}', i));
};

test('slot4: muted dark text rides the dark muted ink', () => {
  for (const sel of [
    '[data-theme="dark"] .health-btn-offline',
    '[data-theme="dark"] .role-other',
    '[data-theme="dark"] .otdr-reset-btn',
  ]) assert.match(rule(sel), /color: var\(--dk-muted\);/, sel);
});

test('slot4: standby label and home icons ride flipping dark tokens', () => {
  assert.match(rule('[data-theme="dark"] .role-standby'),
    /color: var\(--color-info-strong\);/);
  assert.match(rule('[data-theme="dark"] .primary-action-customer .home-primary-icon'),
    /color: var\(--dash-accent-customer-dark\);/);
  assert.match(rule('[data-theme="dark"] .primary-action-closing .home-primary-icon'),
    /color: var\(--dash-accent-closing-dark\);/);
});

test('slot4: fence - no dark text on slate-300/400 or strip tokens', () => {
  assert.ok(!/color: var\(--color-slate-300\)/.test(css));
  assert.ok(!/color: var\(--color-slate-400\)/.test(css));
  for (const sel of [
    '[data-theme="dark"] .role-standby',
    '[data-theme="dark"] .primary-action-customer .home-primary-icon',
    '[data-theme="dark"] .primary-action-closing .home-primary-icon',
  ]) assert.ok(!/color: var\(--ds-strip-/.test(rule(sel)), sel);
});

test('slot4: replacement tokens hold light dark values', () => {
  const defsOf = (t) => [...tokens.matchAll(
    new RegExp(t + '\\s*:\\s*([^;]+);', 'g'))].map((m) => m[1].trim());
  assert.ok(defsOf('--dk-muted').length >= 1);
  assert.ok(defsOf('--color-info-strong').length >= 2);
  assert.ok(defsOf('--dash-accent-customer-dark').length >= 1);
  assert.ok(defsOf('--dash-accent-closing-dark').length >= 1);
});
