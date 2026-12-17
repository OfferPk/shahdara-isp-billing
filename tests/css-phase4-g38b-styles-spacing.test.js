// CSS Phase 4 G38b — styles spacing + radius tokens (G39/G40
// padding/margin, G41 radius; styles lane). Every padding, margin
// and border-radius component in styles.css, plus large (24/28/32)
// padding/margin, uses the defined token, value-identical. Small
// padding/margin (4-20) remains for the next slices.
// Non-scale values, negatives and anything inside
// calc/var/env/max/min/clamp stay literal by design. The minified
// head (first eleven lines) is untouched, so sweeps start after it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const rest = css.split('\n').slice(12) /* G09: wrapper line above the minified head */.join('\n')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

function stripFns(v) {
  let out = ''; let depth = 0;
  for (let i = 0; i < v.length; i++) {
    if (depth === 0 && /^(calc|var|env|max|min|clamp)\(/.test(v.slice(i))) {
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
const decls = [];
for (const line of rest.split('\n')) {
  for (const m of line.matchAll(/(?<![-\w])(padding|margin|border-radius|padding-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end)|margin-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end)|border-(?:top|bottom)-(?:left|right)-radius)\s*:\s*([^;{}]+)[;}]/g)) {
    decls.push([m[1], stripFns(m[2].trim())]);
  }
}

test('G38b: spacing and radius tokens used by styles are defined', () => {
  for (const t of ['--space-1: 4px', '--space-2: 8px', '--space-2-5: 10px',
    '--space-3: 12px', '--space-4: 16px', '--space-5: 20px',
    '--space-6: 24px', '--space-7: 28px', '--space-8: 32px',
    '--radius-xs: 8px', '--radius-sm: 10px', '--ds-radius: 12px',
    '--radius-md: 14px', '--radius-lg: 18px', '--radius-xl: 24px',
    '--radius-pill: 999px']) {
    assert.ok(tokens.includes(t), `${t} must stay defined`);
  }
});

test('G38b: no large padding/margin literal remains in styles', () => {
  // Slice scope: 24/28/32 now; 4-20 padding/margin is the tail.
  const scale = ['24px', '28px', '32px'];
  const bad = decls
    .filter(([p]) => !p.includes('radius'))
    .flatMap(([p, v]) => [...v.matchAll(/(?<![\w.-])\d+(?:\.\d+)?px/g)]
      .map((m) => `${p}: ${m[0]}`))
    .filter((s) => scale.includes(s.split(': ')[1]));
  assert.deepEqual(bad.slice(0, 8), []);
});

test('G38b: no exact-scale border-radius literal remains in styles', () => {
  const scale = ['8px', '10px', '12px', '14px', '18px', '24px', '999px'];
  const bad = decls
    .filter(([p]) => p.includes('radius'))
    .flatMap(([p, v]) => [...v.matchAll(/(?<![\w.-])\d+(?:\.\d+)?px/g)]
      .map((m) => `${p}: ${m[0]}`))
    .filter((s) => scale.includes(s.split(': ')[1]));
  assert.deepEqual(bad.slice(0, 8), []);
});

test('G38b: migrated census present, non-scale values stay literal', () => {
  const spaceUses = [...rest.matchAll(/(?<![-\w])(?:padding|margin)[-\w]*\s*:[^;{}]*var\(--space-/g)].length;
  const radiusUses = [...rest.matchAll(/border-radius\s*:[^;{}]*var\(--(?:radius|ds-radius)/g)].length;
  assert.ok(spaceUses >= 40, `expected migrated spacing census, got ${spaceUses}`);
  assert.ok(radiusUses >= 400, `expected migrated radius census, got ${radiusUses}`);
  assert.match(rest, /border-radius:\s*9px/, 'non-scale 9px radius stays literal');
});

test('G38b: styles hex fence does not grow', () => {
  const distinct = new Set(rest.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.ok(distinct.size <= 625, `styles distinct hex ${distinct.size}`);
});
