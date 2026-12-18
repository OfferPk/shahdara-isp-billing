// CSS Phase 4 G26 — dashboard breakpoint consolidation (dashboard.css only).
// De-facto breakpoint set {380, 480, 620, 640, 700, 900, 1150} plus the
// already-common 800 (parent decision 2026-12-12, prep
// css-phase4-g09g25-prep.md section 3). Three rare dashboard values move
// onto the set; each shifts layout only inside its band:
//   charts two-column 1100 -> 1150 (1101-1150 band: 3 cols -> 2 cols)
//   charts one-column  680 -> 700  (681-700 band: 2 cols -> 1 col)
//   home two-column    820 -> 800  (801-820 band: 2 cols -> desktop 4/5)
// No other dashboard change; no new hex (distinct fence 84, plan581).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function widthCensus() {
  const counts = {};
  for (const m of bare.matchAll(/@media \((?:max|min)-width: (\d+)px\)/g)) {
    counts[m[1]] = (counts[m[1]] || 0) + 1;
  }
  return counts;
}

function mediaBlock(width, opener) {
  const start = bare.indexOf(`@media (max-width: ${width}px) {\n  ${opener}`);
  assert.ok(start >= 0, `max-width ${width} block opening with ${opener} exists`);
  // Blocks here hold flat rules only; walk braces to the block end.
  let depth = 0;
  for (let i = bare.indexOf('{', start); i < bare.length; i++) {
    if (bare[i] === '{') depth++;
    if (bare[i] === '}' && --depth === 0) return bare.slice(start, i + 1);
  }
  assert.fail(`max-width ${width} block is closed`);
}

test('G26 census: only de-facto widths remain in dashboard.css', () => {
  assert.deepEqual(widthCensus(), {
    380: 2, 620: 5, 640: 2, 700: 1, 800: 2, 1150: 1, // slot4 hisaab-metric phone blocks
  });
});

test('G26 charts two-column step sits at 1150, not 1100', () => {
  assert.ok(!bare.includes('@media (max-width: 1100px)'), 'no 1100 block survives');
  const block = mediaBlock(1150, '.dashboard-charts-grid {');
  assert.ok(block.includes('grid-template-columns: 1fr 1fr;'), 'two columns in band');
  assert.ok(block.includes('.chart-card-trend {'), 'trend card rule in band');
  assert.ok(block.includes('grid-column: 1 / -1;'), 'trend spans full row in band');
});

test('G26 charts one-column step sits at 700, not 680', () => {
  assert.ok(!bare.includes('@media (max-width: 680px)'), 'no 680 block survives');
  const block = mediaBlock(700, '.dashboard-charts-region {');
  assert.ok(block.includes('grid-template-columns: 1fr;'), 'one column in band');
  assert.ok(block.includes('.dashboard-chart-card {'), 'card padding rule in band');
  assert.ok(block.includes('.chart-title {'), 'title size rule in band');
});

test('G26 home two-column step sits at 800, not 820', () => {
  assert.ok(!bare.includes('@media (max-width: 820px)'), 'no 820 block survives');
  const block = mediaBlock(800, '.home-primary-actions {');
  assert.ok(block.includes('.home-kpi-strip {'), 'KPI strip rule in band');
  assert.ok(block.includes('.home-kpi-card.kpi-card-active {'), 'active card span in band');
  assert.ok(block.includes('grid-column: 1 / -1;'), 'active card spans full row in band');
});

test('G26 base grids unchanged outside the bands', () => {
  assert.ok(bare.includes('.dashboard-charts-grid {\n  display: grid;\n  grid-template-columns: 1.5fr 1fr 1.2fr;'),
    'desktop charts grid stays three columns');
  assert.ok(bare.includes('.home-kpi-strip {\n  display: grid;\n  grid-template-columns: repeat(5, minmax(0, 1fr));'),
    'desktop KPI strip stays five columns');
  assert.ok(bare.includes('.home-primary-actions {\n  display: grid;\n  grid-template-columns: repeat(4, minmax(0, 1fr));'),
    'desktop primary actions stay four columns');
});
