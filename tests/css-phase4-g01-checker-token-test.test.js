// CSS Phase 4 G01 — checker + token-name test (4m-3 + 4i-6).
//
// Pins the guard, not today's counts: parallel Phase 4 lanes move
// duplicate-selector / !important / hex totals legitimately, so
// those stay CLI warnings. What must never regress:
//   1. No NEW invalid CSS value (the -var( / linear-space( class of
//      bug the browser drops silently) past the recorded baseline.
//   2. No NEW undefined token name, and no growth in undefined
//      tokens used without a fallback (dropped declarations).
//      Defining tokens (G07) shrinks the baseline; update
//      scripts/css-check.mjs in that PR.
//   3. Defined token names stay kebab-case custom properties.
//   4. CI runs the checker warning-first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  analyzeCss,
  readRootCss,
  BASELINE_UNDEFINED_TOKENS,
  JS_SET_TOKENS,
} from '../scripts/css-check.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const result = analyzeCss(readRootCss(root));

test('G01 checker catches the 35-1 / 37-5 invalid-value class', () => {
  const fixture = analyzeCss({
    'fixture.css': [
      ':root { --space-4: 16px; --ink: #111; }',
      '.a { margin: 0 -var(--space-4); }',
      '.b { background: linear-space(135deg, #0284c7, #0369a1); }',
      '.c { color: var(--ink); background: linear-gradient(135deg, #0284c7, #0369a1); }',
      '.d { margin: calc(-1 * var(--space-4)); }',
    ].join('\n'),
  });
  const details = fixture.errors.map((e) => e.detail).sort();
  assert.deepEqual(details, ['-var(', 'linear-space(']);
});

test('G01 checker flags undefined token without fallback, not with one', () => {
  const fixture = analyzeCss({
    'fixture.css': [
      ':root { --ink: #111; }',
      '.a { color: var(--missing-token); }',
      '.b { color: var(--also-missing, #222); }',
      '.c { color: var(--ink); }',
    ].join('\n'),
  });
  assert.deepEqual(
    fixture.errors.map((e) => e.token),
    ['--missing-token'],
  );
  assert.deepEqual(
    fixture.warnings.map((w) => w.token),
    ['--also-missing'],
  );
});

test('G01 current tree has no new checker errors past baseline', () => {
  assert.deepEqual(
    result.errors.map((e) => `${e.rule} ${e.file || ''} ${e.detail}`),
    [],
    'new invalid CSS or undefined-token-no-fallback growth — fix it, do not extend the baseline',
  );
  // WHY (CSS Phase 4 G07 rebase, 2026-12-11): this pin asserted the
  // baseline findings stay visible (the G03/G06 invalid pair+typo and
  // the G07 no-fallback token set). All three groups have now landed
  // — G03/G06 fixed the invalid functions and G07 defined every
  // undefined token, emptying the baselines — so the known-error set
  // is exactly empty. Any future baseline entry must update this pin
  // with its owning PR named.
  assert.deepEqual(result.knownErrors, [], 'no baseline findings remain (G03/G06/G07 landed)');
});

test('G01 token-name: no undefined token outside the recorded baseline', () => {
  const allowed = new Set([...BASELINE_UNDEFINED_TOKENS, ...JS_SET_TOKENS]);
  const fresh = result.undefinedTokens.filter((t) => !allowed.has(t));
  assert.deepEqual(
    fresh,
    [],
    'define new tokens in tokens.css (G07 owns the baseline list)',
  );
});

test('G01 token-name: defined token names are kebab-case', () => {
  const bad = result.definedTokens.filter(
    (t) => !/^--[a-z0-9]+(-[a-z0-9]+)*$/.test(t),
  );
  assert.deepEqual(bad, []);
});

test('G01 checker reports per-file warning totals for every stylesheet', () => {
  const names = Object.keys(result.perFile);
  assert.ok(names.includes('styles.css') && names.includes('tokens.css'));
  for (const totals of Object.values(result.perFile)) {
    for (const key of ['duplicateSelectors', 'important', 'hex']) {
      assert.equal(typeof totals[key], 'number');
      assert.ok(totals[key] >= 0);
    }
  }
});

test('G01 CI runs the checker warning-first', () => {
  const ci = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8');
  assert.ok(ci.includes('node scripts/css-check.mjs'), 'CI runs css-check');
  assert.ok(ci.includes('continue-on-error: true'), 'warning-first in CI');
});
