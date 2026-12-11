// CSS Phase 3 P3-3c: `transition: all` in dashboard.css replaced by explicit
// property lists (last of the P3-3 trio — nav.css was P3-3a, styles.css
// P3-3b, both must stay at 0).
//
// Each entry pins the exact replacement for one of the 8 dashboard.css
// sites: the properties that actually change in its paired state rule
// (hover / global `:active` press / `.is-active` / `.active` class), with
// the same duration/easing as the old `all` — 0.15s is the --motion-med
// token (150ms); the 0.12s `.action-btn-sm` is --motion-fast (120ms).
// `ease` stays literal everywhere (it is not --motion-ease).
//
// Every site is a <button> (verified in index.html), so every list keeps
// `transform` + `filter`: the global press rule
// (`button:not(:disabled):active`, scale 0.95 + brightness(0.94)) must
// still animate. `.chart-range-btn` / `.chart-action-link` have
// :focus-visible rules, but their outline colour is constant
// (var(--green) in both states), so no outline-color/outline-offset
// anywhere here. `.daily-slip-btn` elements also carry `.action-btn-sm`,
// so both rules animate background-color on hover. No `transition: none`
// rule exists in dashboard.css (count 0, pinned). No real customer data;
// no parity totals in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const dashboardCss = read('dashboard.css');
const stylesCss = read('styles.css');
const navCss = read('nav.css');
const tokensCss = read('tokens.css');

const MED = 'var(--motion-med) ease';
const FAST = 'var(--motion-fast) ease';

// selector -> exact expected transition value (order pinned).
const EXPECTED = {
  // Hover changes background + colour (Reports Closing slip buttons).
  '.daily-slip-btn': `background-color ${MED}, color ${MED}, transform ${MED}, filter ${MED}`,
  // Hover changes colour; .is-active adds background + box-shadow.
  '.chart-range-btn': `background-color ${MED}, color ${MED}, box-shadow ${MED}, transform ${MED}, filter ${MED}`,
  // Hover changes only the background.
  '.chart-action-link': `background-color ${MED}, transform ${MED}, filter ${MED}`,
  // Hover changes only the background; 0.12s is the --motion-fast token.
  '.action-btn-sm': `background-color ${FAST}, transform ${FAST}, filter ${FAST}`,
  // Hover changes only the background (one per health variant).
  '.health-filter-btn': `background-color ${MED}, transform ${MED}, filter ${MED}`,
  // Hover changes colour; .is-active adds background + box-shadow.
  '.heatmap-filter-btn': `background-color ${MED}, color ${MED}, box-shadow ${MED}, transform ${MED}, filter ${MED}`,
  // Hover changes background + colour + border (light and dark themes).
  '.sim-preset-btn': `background-color ${MED}, color ${MED}, border-color ${MED}, transform ${MED}, filter ${MED}`,
  // Hover changes background + colour; .active adds background + box-shadow.
  '.worklist-tab-btn': `background-color ${MED}, color ${MED}, box-shadow ${MED}, transform ${MED}, filter ${MED}`
};

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// The base rule block for a selector: the first `selector { ... }` at line
// start (dark-theme and media-query variants come later in the file).
function baseRuleBlock(css, selector) {
  const re = new RegExp(`^${escapeRegExp(selector)} \\{([\\s\\S]*?)\\n\\}`, 'm');
  const m = css.match(re);
  assert.ok(m, `base rule for ${selector} exists in dashboard.css`);
  return m[1];
}

function transitionValue(block, selector) {
  const m = block.match(/transition:\s*([^;]+);/);
  assert.ok(m, `${selector} still declares a transition`);
  return m[1].trim();
}

test('P3-3c: no `transition: all` remains in dashboard.css', () => {
  assert.equal((dashboardCss.match(/transition\s*:\s*all\b/g) || []).length, 0);
});

test('P3-3c: all 8 dashboard.css sites list explicit properties with preserved timing', () => {
  assert.equal(Object.keys(EXPECTED).length, 8);
  for (const [selector, expected] of Object.entries(EXPECTED)) {
    const block = baseRuleBlock(dashboardCss, selector);
    assert.equal(
      transitionValue(block, selector),
      expected,
      `${selector}: transition list must be exactly the P3-3c replacement`
    );
    assert.doesNotMatch(block, /transition\s*:\s*none\b/, `${selector}: transition must not be killed`);
  }
});

test('P3-3c: the motion tokens used resolve to the old literal durations', () => {
  assert.match(tokensCss, /--motion-med:\s*150ms/);
  assert.match(tokensCss, /--motion-fast:\s*120ms/);
});

test('P3-3c: no `transition: none` in dashboard.css and the global reduced-motion kill is intact', () => {
  assert.equal((dashboardCss.match(/transition:\s*none/g) || []).length, 0);
  assert.match(stylesCss, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?transition: none !important;/);
});

test('P3-3c: nav.css and styles.css still at 0 `transition: all` (P3-3a/b scope)', () => {
  assert.equal((navCss.match(/transition: all/g) || []).length, 0);
  assert.equal((stylesCss.match(/transition: all/g) || []).length, 0);
});
