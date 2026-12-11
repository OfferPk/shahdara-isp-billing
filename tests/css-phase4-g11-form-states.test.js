// CSS Phase 4 G11 — form states (styles.css; components.css readonly
// rule deferred while G15b holds that file — see PR body).
// Fixes: 4b-8 remaining (user-valid green + shared placeholder),
// 4ag-1 Tier 1 (shared required-star rule; Tier 2 HTML star sweep is
// a separate PR), 42-4 (.adj-field), 4x-2 (disabled dedupe +
// sheet-close opacity fix; scoped opacity zoo documented, not unified).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const stylesCss = read('styles.css');
const indexHtml = read('index.html');

test('4b-8: user-valid success state exists, plain :valid does not paint fields', () => {
  assert.ok(stylesCss.includes(
    ':where(input, select, textarea):user-valid:not([aria-invalid="true"]) {'));
  assert.ok(stylesCss.includes('border-color: var(--ds-success);'));
  // No bare :valid field rule (would paint prefilled fields on load).
  assert.equal((stylesCss.match(/:where\(input, select, textarea\):valid/g) || []).length, 0);
  // Invalid rule untouched.
  assert.ok(stylesCss.includes(':where(input, select, textarea):user-invalid,'));
});

test('4b-8: one shared placeholder rule, scoped rules remain', () => {
  const shared = stylesCss.match(/^::placeholder \{[^}]*\}/m);
  assert.ok(shared, 'shared ::placeholder rule present');
  assert.ok(shared[0].includes('color: var(--muted);'));
  assert.ok(shared[0].includes('opacity: 1;'));
  assert.ok(stylesCss.includes('.global-search-control input::placeholder'));
});

test('4ag-1 Tier 1: shared required-star rule covers bare .required', () => {
  assert.ok(stylesCss.includes('.required-star, .qc-required, .required {'));
  assert.ok(stylesCss.includes('color: var(--color-danger);'));
  // Standalone qc-required hex rule removed (shared rule governs).
  assert.equal((stylesCss.match(/^\.qc-required \{/gm) || []).length, 0);
  // The 5 bare stars exist in the adjustment form labels.
  assert.equal((indexHtml.match(/<span class="required">\*<\/span>/g) || []).length, 5);
});

test('42-4: adj-field layout rules exist beside adj-calc-result', () => {
  assert.ok(stylesCss.includes('.adj-field {'));
  assert.ok(stylesCss.includes('.adj-field label {'));
  assert.ok(stylesCss.includes('.adj-field input {'));
  const fieldAt = stylesCss.indexOf('.adj-field {');
  const resultAt = stylesCss.indexOf('.adj-calc-result {');
  assert.ok(fieldAt > 0 && resultAt > fieldAt, 'adj-field sits before adj-calc-result');
  // No fixed height on adj inputs: the 44px base min-height governs.
  const inputRule = stylesCss.match(/\.adj-field input \{[^}]*\}/)[0];
  assert.ok(!/(^|[^-])height:/.test(inputRule));
});

test('4x-2: shared disabled rule exists exactly once, with saturate', () => {
  const occurrences = stylesCss.match(
    /button:disabled, button\[aria-disabled="true"\],\n\[role="button"\]\[aria-disabled="true"\] \{/g) || [];
  assert.equal(occurrences.length, 1);
  assert.ok(stylesCss.includes('filter: saturate(.65);'));
});

test('4x-2: profile-delete badge opacity stays deliberate', () => {
  // The centred delete sheet's top-right badge is decorative
  // (disabled + aria-hidden, user decision 2026-12-05): opacity 1 is
  // deliberate so the global disabled dimming does not wash it out.
  // G11 does not change it; profile-delete-confirm-centered pins it.
  const rule = stylesCss.match(
    /\.mobile-action-sheet\.profile-delete-centered \.sheet-close-btn:disabled \{[^}]*\}/)[0];
  assert.ok(rule.includes('opacity: 1;'));
});
