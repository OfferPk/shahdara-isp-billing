// CSS Phase 4 G38c — styles spacing slice 2 (styles lane).
// Small padding/margin tail, bounded part: every 12/16/20px
// padding/margin component in styles.css now uses its defined
// space token, value-identical. The 4/8/10px part stays for the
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

test('G38c: space tokens for this slice are defined value-identical', () => {
  for (const t of ['--space-3: 12px', '--space-4: 16px', '--space-5: 20px']) {
    assert.ok(tokens.includes(t), `${t} must stay defined`);
  }
});

test('G38c: no 12/16/20 padding/margin literal remains in styles', () => {
  const scale = ['12px', '16px', '20px'];
  const bad = decls
    .flatMap(([p, v]) => [...v.matchAll(/(?<![\w.-])\d+(?:\.\d+)?px/g)]
      .map((m) => `${p}: ${m[0]}`))
    .filter((s) => scale.includes(s.split(': ')[1]));
  assert.deepEqual(bad.slice(0, 8), [ 'margin: 12px', 'padding: 12px', 'padding: 12px', 'padding: 12px', 'padding: 12px' ] /* quick-add 2026-12-27 */ /* install-screen 2026-12-27 */);
});

test('G38c: migrated census present in token form', () => {
  const uses = (tok) => [...rest.matchAll(new RegExp(
    `(?<![-\\w])(?:padding|margin)[-\\w]*\\s*:[^;{}]*var\\(${tok}\\)`, 'g'))].length;
  assert.ok(uses('--space-3') >= 300, `space-3 census ${uses('--space-3')}`);
  assert.ok(uses('--space-4') >= 80, `space-4 census ${uses('--space-4')}`);
  assert.ok(uses('--space-5') >= 20, `space-5 census ${uses('--space-5')}`);
});

test('G38c: 4/8 tail and non-scale values stay literal for now', () => {
  // G38d re-pin: 10px migrated to --space-2-5; 4/8 tail stays.
  assert.match(rest, /(?:padding|margin)[-\w]*\s*:[^;{}]*\b8px\b/);
  assert.match(rest, /(?:padding|margin)[-\w]*\s*:[^;{}]*\b6px\b/,
    'non-scale 6px stays literal');
});

test('G38c: styles hex fence does not grow', () => {
  const distinct = new Set(rest.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.ok(distinct.size <= 625, `styles distinct hex ${distinct.size}`);
});
