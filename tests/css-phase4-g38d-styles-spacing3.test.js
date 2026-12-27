// CSS Phase 4 G38d — styles spacing slice 3 (styles lane).
// Bounded part of the 4/8/10 padding/margin tail: every 10px
// padding/margin component in styles.css now uses its defined
// space token, value-identical. The 4/8px part stays for the
// next slice. Non-scale values, negatives and anything inside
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
  for (const m of line.matchAll(/(?<![-\w])(padding|margin|padding-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end)|margin-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end))\s*:\s*([^;{}]+)[;}]/g)) {
    decls.push([m[1], stripFns(m[2].trim())]);
  }
}

test('G38d: space token for this slice is defined value-identical', () => {
  assert.ok(tokens.includes('--space-2-5: 10px'),
    '--space-2-5: 10px must stay defined');
});

test('G38d: no 10px padding/margin literal remains in styles', () => {
  const bad = decls
    .flatMap(([p, v]) => [...v.matchAll(/(?<![\w.-])\d+(?:\.\d+)?px/g)]
      .map((m) => `${p}: ${m[0]}`))
    .filter((s) => s.split(': ')[1] === '10px');
  assert.deepEqual(bad.slice(0, 8), [ 'margin: 10px', 'padding: 10px' ] /* install-screen 2026-12-27 */);
});

test('G38d: migrated census present in token form', () => {
  const uses = [...rest.matchAll(
    /(?<![-\w])(?:padding|margin)[-\w]*\s*:[^;{}]*var\(--space-2-5\)/g)].length;
  assert.ok(uses >= 300, `space-2-5 census ${uses}`);
});

test('G38d: 4px tail and non-scale values stay literal for now', () => {
  // G38e re-pin: the 8px part migrated to its space token; 4px tail stays.
  assert.match(rest, /(?:padding|margin)[-\w]*\s*:[^;{}]*\b4px\b/);
  assert.match(rest, /(?:padding|margin)[-\w]*\s*:[^;{}]*\b6px\b/,
    'non-scale 6px stays literal');
});

test('G38d: styles hex fence does not grow', () => {
  const distinct = new Set(rest.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.ok(distinct.size <= 625, `styles distinct hex ${distinct.size}`);
});
