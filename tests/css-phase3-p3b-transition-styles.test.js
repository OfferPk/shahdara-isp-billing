// CSS Phase 3 P3-3b: `transition: all` in styles.css replaced by explicit
// property lists (one file at a time — dashboard.css was P3-3c and must
// stay at 0; nav.css was P3-3a and must stay at 0).
//
// Each entry pins the exact replacement for one of the 10 styles.css sites:
// the properties that actually change in its paired state rule (hover /
// global `:active` press / `.is-active` / `.active` class), with the same
// duration/easing as the old `all` — 0.15s is the --motion-med token (150ms);
// the theme-toggle's `.2s cubic-bezier(.4, 0, .2, 1)` matches no motion
// token and stays literal. `ease` / `ease-in-out` stay literal everywhere
// (they are not --motion-ease).
//
// Every site is a <button>, so every list keeps `transform` + `filter`:
// the global press rule (`button:not(:disabled):active`, scale 0.95 +
// brightness(0.94)) must still animate. No site has a :focus-visible rule,
// so no outline-color/outline-offset anywhere here. The waive-late-fee
// button's hover changes only the background — background-color + press
// transform/filter is the whole list. No real customer data; no parity
// totals in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const stylesCss = read('styles.css');
const navCss = read('nav.css');
const dashboardCss = read('dashboard.css');
const tokensCss = read('tokens.css');

const MED = 'var(--motion-med) ease';
const MED_IO = 'var(--motion-med) ease-in-out';
// The theme-toggle easing matches no motion token, so it stays literal.
const TOGGLE = '.2s cubic-bezier(.4, 0, .2, 1)';

// selector -> exact expected transition value (order pinned).
const EXPECTED = {
  '.theme-toggle': `background-color ${TOGGLE}, color ${TOGGLE}, border-color ${TOGGLE}, transform ${TOGGLE}, filter ${TOGGLE}`,
  '.target-preset-chip': `background-color ${MED}, border-color ${MED}, transform ${MED}, filter ${MED}`,
  '.aging-tab-btn': `background-color ${MED}, color ${MED}, box-shadow ${MED}, transform ${MED}, filter ${MED}`,
  // Hover changes only the background (light + dark); press is transform/filter.
  '.waive-late-fee-btn': `background-color ${MED}, transform ${MED}, filter ${MED}`,
  '.customer-view-btn': `background-color ${MED_IO}, color ${MED_IO}, border-color ${MED_IO}, transform ${MED_IO}, filter ${MED_IO}`,
  '.export-roster-btn': `background-color ${MED_IO}, border-color ${MED_IO}, transform ${MED_IO}, filter ${MED_IO}`,
  '.quick-method-chip': `background-color ${MED}, border-color ${MED}, color ${MED}, box-shadow ${MED}, transform ${MED}, filter ${MED}`,
  '.bwb-other': `background-color ${MED}, border-color ${MED}, color ${MED}, box-shadow ${MED}, transform ${MED}, filter ${MED}`,
  '.wada-tab-btn': `background-color ${MED}, color ${MED}, border-color ${MED}, transform ${MED}, filter ${MED}`,
  '.inline-bill-quick-picks .chip-btn': `background-color ${MED}, border-color ${MED}, color ${MED}, transform ${MED}, filter ${MED}`
};

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// The base rule block for a selector: the first `selector { ... }` at line
// start (dark-theme and media-query variants come later in the file).
function baseRuleBlock(css, selector) {
  const re = new RegExp(`^${escapeRegExp(selector)} \\{([\\s\\S]*?)\\n\\}`, 'm');
  const m = css.match(re);
  assert.ok(m, `base rule for ${selector} exists in styles.css`);
  return m[1];
}

function transitionValue(block, selector) {
  const m = block.match(/transition:\s*([^;]+);/);
  assert.ok(m, `${selector} still declares a transition`);
  return m[1].trim();
}

test('P3-3b: no `transition: all` remains in styles.css', () => {
  assert.equal((stylesCss.match(/transition\s*:\s*all\b/g) || []).length, 0);
});

test('P3-3b: all 10 styles.css sites list explicit properties with preserved timing', () => {
  assert.equal(Object.keys(EXPECTED).length, 10);
  for (const [selector, expected] of Object.entries(EXPECTED)) {
    const block = baseRuleBlock(stylesCss, selector);
    assert.equal(
      transitionValue(block, selector),
      expected,
      `${selector}: transition list must be exactly the P3-3b replacement`
    );
    assert.doesNotMatch(block, /transition\s*:\s*none\b/, `${selector}: transition must not be killed`);
  }
});

test('P3-3b: the motion token used resolves to the old literal duration', () => {
  assert.match(tokensCss, /--motion-med:\s*150ms/);
});

test('P3-3b: `transition: none` rules and reduced-motion kills untouched', () => {
  // 4: minified line 1 (transition:none!important), 836, 1947, plus
  // the G17a dialog::backdrop reduced-motion kill (39-7 trap).
  assert.equal((stylesCss.match(/transition:\s*none/g) || []).length, 4);
  assert.match(stylesCss, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?transition: none !important;/);
});

test('P3-3b: nav.css still 0 and dashboard.css `transition: all` gone (P3-3c)', () => {
  assert.equal((navCss.match(/transition: all/g) || []).length, 0);
  assert.equal((dashboardCss.match(/transition: all/g) || []).length, 0);
});
