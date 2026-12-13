// CSS Phase 4 G49c — components spacing tail (components.css only).
// The last exact-scale spacing literals ride their tokens,
// value-identical: lineman sub indent, system-health findings indent,
// and the daisy-node hop indent multiplier inside calc. After this
// slice zero exact-scale padding/margin/gap/border-radius literals
// remain in components.css. Off-scale values (no token at that size,
// e.g. the 6px gap/margin family and 6/7/9px radii) stay literal,
// as in the G49a small-lane tail. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

const SPACE_SCALE = new Set(['4', '8', '10', '12', '16', '20', '24', '28', '32']);
const RADIUS_SCALE = new Set(['8', '10', '14', '18', '24', '999']);

function exactLiterals(props, scale) {
  const found = [];
  const re = new RegExp(
    `(${props})(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?\\s*:\\s*([^;{}]+)`,
    'g',
  );
  for (const m of bare.matchAll(re)) {
    for (const px of m[2].matchAll(/(?<![\w.-])(\d+(?:\.\d+)?)px\b/g)) {
      if (scale.has(px[1])) found.push(`${m[1]}: ${px[1]}px`);
    }
  }
  return found;
}

test('G49c-1: lineman sub indent rides the space token', () => {
  assert.match(bare, /\.lineman-card \.lineman-sub \{[^}]*padding-inline-start:\s*var\(--space-3\);/);
});

test('G49c-2: system-health findings indent rides the space token', () => {
  assert.match(bare, /\.system-health-findings \{[^}]*padding-inline-start:\s*var\(--space-5\);/);
});

test('G49c-3: daisy-node hop indent multiplier rides the space token', () => {
  assert.match(bare, /\.daisy-node \{[^}]*margin-inline-start:\s*calc\(\(min\(var\(--hop, 1\), 6\) - 1\) \* var\(--space-4\)\);/);
  assert.match(bare, /\.daisy-node \{[^}]*width:\s*calc\(100% - \(min\(var\(--hop, 1\), 6\) - 1\) \* var\(--space-4\)\);/);
});

test('G49c-4: zero exact-scale spacing literals remain', () => {
  assert.deepEqual(
    exactLiterals('padding|margin|gap|row-gap|column-gap', SPACE_SCALE),
    [],
  );
});

test('G49c-5: zero exact-scale radius literals remain', () => {
  assert.deepEqual(
    exactLiterals('border-radius|border-(?:top|bottom)-(?:left|right)-radius', RADIUS_SCALE),
    [],
  );
});
