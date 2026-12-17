// CSS Phase 4 G39a — nav padding/margin + radius tokens (G39/G40
// padding/margin nav part, G41 radius nav part). Every padding,
// margin and border-radius component in nav.css whose value matches
// a defined spacing or radius token uses the token, value-identical,
// so both scales can move in one place. Non-scale values (padding
// 2/3/5/6/7/9/14/18px, radius 4/6/9/11/16/20px) and anything inside
// calc/var/env/max/min/clamp stay literal by design.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

const DECL = /(?<![-\w])(padding|margin|border-radius|padding-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end)|margin-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end)|border-(?:top|bottom)-(?:left|right)-radius)\s*:\s*([^;{}]+);/g;
const decls = [...css.matchAll(DECL)].map((m) => [m[1], m[2].trim()]);
// Strip function spans (calc/var/env/max/min/clamp, incl. var
// fallbacks) so only bare literal components are scanned.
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
const plain = decls.map(([p, v]) => [p, stripFns(v)]);

test('G39a: spacing and radius tokens used by nav are defined', () => {
  for (const t of ['--space-1: 4px', '--space-2: 8px', '--space-2-5: 10px',
    '--space-3: 12px', '--space-4: 16px', '--space-5: 20px',
    '--space-6: 24px', '--space-8: 32px', '--radius-xs: 8px',
    '--radius-sm: 10px', '--ds-radius: 12px', '--radius-md: 14px',
    '--radius-lg: 18px', '--radius-pill: 999px']) {
    assert.ok(tokens.includes(t), `${t} must stay defined`);
  }
});

test('G39a: no exact-scale padding/margin literal remains in nav.css', () => {
  const scale = ['4px', '8px', '10px', '12px', '16px', '20px', '24px', '28px', '32px'];
  const bad = plain
    .filter(([p]) => p.startsWith('padding') || p.startsWith('margin'))
    .flatMap(([p, v]) => [...v.matchAll(/(?<![\w.-])\d+(?:\.\d+)?px/g)]
      .map((m) => `${p}: ${m[0]}`))
    .filter((s) => scale.includes(s.split(': ')[1]));
  assert.deepEqual(bad, []);
});

test('G39a: no exact-scale border-radius literal remains in nav.css', () => {
  const scale = ['8px', '10px', '12px', '14px', '18px', '24px', '999px'];
  const bad = plain
    .filter(([p]) => p.includes('radius'))
    .flatMap(([p, v]) => [...v.matchAll(/(?<![\w.-])\d+(?:\.\d+)?px/g)]
      .map((m) => `${p}: ${m[0]}`))
    .filter((s) => scale.includes(s.split(': ')[1]));
  assert.deepEqual(bad, []);
});

test('G39a: migrated census is present and non-scale values stay literal', () => {
  const spaceUses = [...css.matchAll(/(?<![-\w])(?:padding|margin)[-\w]*\s*:[^;{}]*var\(--space-/g)].length;
  const radiusUses = [...css.matchAll(/border-radius\s*:[^;{}]*var\(--(?:radius|ds-radius)/g)].length;
  assert.ok(spaceUses >= 220, `expected migrated padding/margin census, got ${spaceUses}`);
  assert.ok(radiusUses >= 110, `expected migrated radius census, got ${radiusUses}`);
  assert.doesNotMatch(css, /padding:\s*14px/, 'G14g5 close: 14px padding rides --space-3-5');
  // G14i5 re-pin: 20px is an exact named step now
  // (--radius-20) and fully token-ridden.
  assert.match(css, /border-radius:\s*var\(--radius-20\)/, '20px radius rides --radius-20');
  assert.doesNotMatch(css, /border-radius:\s*20px;/);
  assert.doesNotMatch(css, /border-radius:\s*16px;/);
});

test('G39a: nav.css CRLF endings preserved', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
