// CSS Phase 4 G38a — small-files spacing/radius tokens (G37/G38 gap,
// G39/G40 padding/margin, G41 radius; small-file lane). Every gap,
// padding, margin and border-radius component in the small CSS files
// whose value matches a defined spacing or radius token uses the
// token, value-identical. Non-scale values and anything inside
// calc/var/env/max/min/clamp stay literal by design.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const FILES = ['bulk-collect.css', 'customer-import.css', 'profile-ui.css',
  'screen-router.css', 'ui-feedback.css', 'dark-contrast.css', 'payments-list.css'];
const sheets = FILES.map((f) => [f,
  fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')]);
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

const DECL = /(?<![-\w])(padding|margin|gap|row-gap|column-gap|border-radius|padding-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end)|margin-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end)|border-(?:top|bottom)-(?:left|right)-radius)\s*:\s*([^;{}]+);/g;
function stripFns(v) {
  let out = ''; let depth = 0;
  for (let i = 0; i < v.length; i++) {
    if (depth === 0 && /\b(calc|var|env|max|min|clamp)\(/.test(v.slice(i, i + 7))) {
      depth = 1; i += v.indexOf('(', i) - i; continue;
    }
    if (depth > 0) {
      if (v[i] === '(') depth++;
      if (v[i] === ')') depth--;
      continue;
    }
    out += v[i];
  }
  return out;
}
const decls = sheets.flatMap(([f, css]) =>
  [...css.matchAll(DECL)].map((m) => [f, m[1], stripFns(m[2].trim())]));

test('G38a: spacing and radius tokens used by small files are defined', () => {
  for (const t of ['--space-1: 4px', '--space-2: 8px', '--space-2-5: 10px',
    '--space-3: 12px', '--space-4: 16px', '--space-5: 20px',
    '--space-6: 24px', '--space-7: 28px', '--space-8: 32px',
    '--radius-xs: 8px', '--radius-sm: 10px', '--ds-radius: 12px',
    '--radius-md: 14px', '--radius-lg: 18px', '--radius-xl: 24px',
    '--radius-pill: 999px']) {
    assert.ok(tokens.includes(t), `${t} must stay defined`);
  }
});

test('G38a: no exact-scale gap/padding/margin literal remains in small files', () => {
  const scale = ['4px', '8px', '10px', '12px', '16px', '20px', '24px', '28px', '32px'];
  const bad = decls
    .filter(([, p]) => !p.includes('radius'))
    .flatMap(([f, p, v]) => [...v.matchAll(/(?<![\w.-])\d+(?:\.\d+)?px/g)]
      .map((m) => `${f} ${p}: ${m[0]}`))
    .filter((s) => scale.includes(s.split(': ')[1]));
  assert.deepEqual(bad, []);
});

test('G38a: no exact-scale border-radius literal remains in small files', () => {
  const scale = ['8px', '10px', '12px', '14px', '18px', '24px', '999px'];
  const bad = decls
    .filter(([, p]) => p.includes('radius'))
    .flatMap(([f, p, v]) => [...v.matchAll(/(?<![\w.-])\d+(?:\.\d+)?px/g)]
      .map((m) => `${f} ${p}: ${m[0]}`))
    .filter((s) => scale.includes(s.split(': ')[1]));
  assert.deepEqual(bad, []);
});

test('G38a: migrated census present, non-scale values stay literal', () => {
  const all = sheets.map(([, css]) => css).join('\n');
  const spaceUses = [...all.matchAll(/(?<![-\w])(?:padding|margin|gap|row-gap|column-gap)[-\w]*\s*:[^;{}]*var\(--space-/g)].length;
  const radiusUses = [...all.matchAll(/border-radius\s*:[^;{}]*var\(--(?:radius|ds-radius)/g)].length;
  assert.ok(spaceUses >= 150, `expected migrated spacing census, got ${spaceUses}`);
  assert.ok(radiusUses >= 40, `expected migrated radius census, got ${radiusUses}`);
  assert.match(all, /border-radius:\s*var\(--radius-9\)/, 'G13l0: 9px radius now rides its named token, same value');
});

test('G38a: dark-contrast.css carries no spacing/radius declarations to migrate', () => {
  const [, css] = sheets.find(([f]) => f === 'dark-contrast.css');
  const found = [...css.matchAll(DECL)].filter((m) =>
    ['4px', '8px', '10px', '12px', '16px', '20px', '24px', '28px', '32px']
      .some((s) => stripFns(m[2]).includes(s)));
  assert.deepEqual(found.map((m) => m[0]), []);
});
