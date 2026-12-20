// CSS Phase 4 G13bm — dashboard spacing/size tail 1
// (dashboard.css only). Re-census first: exact-scale spacing
// literals are already exhausted in dashboard.css (G49b/G49e
// tokenized them; the remaining hardcoded padding/margin/gap
// values are off-scale — 2, 6, 14px and friends — with no
// existing token, so exact-value migration has nothing left
// there). This slice therefore takes the remaining exact-scale
// size literals (icon tiles, dots, bars, one summary min-height)
// onto the same spacing scale, value-identical. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

const SCALE = {
  '4px': '--space-1', '8px': '--space-2', '10px': '--space-2-5',
  '12px': '--space-3', '16px': '--space-4', '20px': '--space-5',
  '24px': '--space-6', '28px': '--space-7', '32px': '--space-8',
};
const DECL = /(?<![-\w])(padding|margin|gap|row-gap|column-gap|width|height|min-width|min-height|padding-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end)|margin-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end))\s*:\s*([^;{}]+);/g;

function decls(props) {
  return [...bare.matchAll(DECL)]
    .filter((m) => props.includes(m[1]))
    .map((m) => [m[1], m[2].trim()]);
}

test('G13bm-1: spacing scale tokens used here stay defined at exact values', () => {
  for (const [px, name] of Object.entries(SCALE)) {
    assert.ok(tokens.includes(`${name}: ${px};`), `${name}: ${px}`);
  }
});

test('G13bm-2: exact-scale spacing literals stay exhausted (off-scale tail only)', () => {
  const spacing = decls(['padding', 'margin', 'gap', 'row-gap', 'column-gap'])
    .concat([...bare.matchAll(DECL)].filter((m) => /^(padding|margin)-/.test(m[1]))
      .map((m) => [m[1], m[2].trim()]));
  const exact = spacing.flatMap(([p, v]) =>
    [...v.matchAll(/(?<![\w.-])\d+(?:\.\d+)?px/g)]
      .filter((m) => m[0] in SCALE)
      .map((m) => `${p}: ${m[0]}`));
  assert.deepEqual(exact, []);
});

test('G13bm-3: migrated size sites ride the spacing scale', () => {
  const sites = [
    '.acquisition-roi-bar {', 'height: var(--space-4);',
    'min-width: var(--space-3);',
    'width: var(--space-2-5);', 'height: var(--space-2-5);',
    'width: var(--space-7);', 'height: var(--space-7);',
    'width: var(--space-8);', 'height: var(--space-8);',
    'height: var(--space-1);',
    'width: var(--space-2);', 'height: var(--space-2);',
    'min-height: var(--space-7);',
  ];
  for (const s of sites) assert.ok(bare.includes(s), s);
  // Fifteen new token rides in this slice.
  assert.equal((bare.match(/var\(--space/g) || []).length, 736) // receipt-unify pill: +3 space reads; // slot4 hisaab-metric tile padding // slot4 selected-state outline offset // slot4 intrinsic rows: two single-token reserves become calc sums // fuel month input: calc(space-8 + space-1) -> btn-min-h // G14g7: +37 (geometry scale sums); G14g1: +26 (icon, nudge, offset, intrinsic, size sums); G14f7: +16 (outline, bar, nudge, underline, intrinsic rides) // G13dj: +106 (58 odd/one-off sites ride token sums); G13cv: +80 (forty 14px sites); G13cy: +16 (eight 18/22/30px sites now ride a two-token scale sum); G13dg: +95 (47 2px + 48 6px sites ride the new half-step tokens)
});

test('G13bm-4: no exact-scale size literal remains', () => {
  const sizes = decls(['width', 'height', 'min-width', 'min-height']);
  const exact = sizes.flatMap(([p, v]) =>
    [...v.matchAll(/(?<![\w.-])\d+(?:\.\d+)?px/g)]
      .filter((m) => m[0] in SCALE)
      .map((m) => `${p}: ${m[0]}`));
  assert.deepEqual(exact, []);
});

test('G13bm-5: no new hex in dashboard.css (distinct fence 2)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0); // G13k2: print ink respelled, hex census zero
});
