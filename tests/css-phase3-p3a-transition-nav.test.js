// CSS Phase 3 P3-3a: `transition: all` in nav.css replaced by explicit
// property lists (one file at a time — dashboard.css was P3-3c and must
// stay at 0; styles.css was P3-3b and must stay at 0).
//
// Each entry pins the exact replacement for one of the 18 nav.css sites:
// the properties that actually change in its paired state rule (hover /
// :active press via the global rule / .is-active / .active / .is-* class /
// :focus-visible outline), with the same duration/easing as the old `all`
// — 0.15s is the --motion-med token (150ms), 0.2s the --motion-slow token
// (200ms); G31h: the off-scale durations now ride exact calc multiples
// of the scale (same computed timing, token spelling). `ease` stays literal everywhere (it is not --motion-ease).
// No real customer data; no parity totals in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const navCss = read('nav.css');
const stylesCss = read('styles.css');
const dashboardCss = read('dashboard.css');
const tokensCss = read('tokens.css');

const MED = 'var(--motion-med) ease';
const SLOW = 'var(--motion-slow) ease';

// selector -> exact expected transition value (order pinned).
const EXPECTED = {
  '.sidebar-rail-toggle': `background-color ${MED}, color ${MED}, transform ${MED}, filter ${MED}, outline-color ${MED}, outline-offset ${MED}`,
  '.network-status-pill': `background-color ${MED}, border-color ${MED}, color ${MED}, transform ${MED}, filter ${MED}, outline-color ${MED}, outline-offset ${MED}`,
  '.nav-drawer-status-pill': `background-color ${MED}, border-color ${MED}, color ${MED}, transform ${MED}, filter ${MED}`,
  '.nav-drawer-shortcuts-btn': `background-color ${MED}, border-color ${MED}, transform ${MED}, filter ${MED}`,
  '.shortcuts-help-button': `background-color ${MED}, border-color ${MED}, color ${MED}, transform ${MED}, filter ${MED}, outline-color ${MED}, outline-offset ${MED}`,
  // Div banner: no press transform; the is-* classes change only colours.
  // G31h: 250ms = slow token x 1.25, same timing.
  '.offline-sync-banner': 'background-color calc(var(--motion-slow) * 1.25) cubic-bezier(0.16, 1, 0.3, 1), border-color calc(var(--motion-slow) * 1.25) cubic-bezier(0.16, 1, 0.3, 1), color calc(var(--motion-slow) * 1.25) cubic-bezier(0.16, 1, 0.3, 1)',
  '.queue-filter-btn': `background-color ${MED}, border-color ${MED}, color ${MED}, transform ${MED}, filter ${MED}`,
  // G31h: 180ms = med token x 1.2, same timing.
  '.wizard-step-pill': 'background-color calc(var(--motion-med) * 1.2) ease, border-color calc(var(--motion-med) * 1.2) ease, color calc(var(--motion-med) * 1.2) ease, box-shadow calc(var(--motion-med) * 1.2) ease, transform calc(var(--motion-med) * 1.2) ease, filter calc(var(--motion-med) * 1.2) ease',
  '.wizard-trigger-btn': `background-color ${MED}, color ${MED}, transform ${MED}, filter ${MED}`,
  '.route-filter-tab': `background-color ${SLOW}, border-color ${SLOW}, color ${SLOW}, box-shadow ${SLOW}, transform ${SLOW}, filter ${SLOW}`,
  // The is-* states change only the inline-start border (a logical longhand
  // — `border-color` does not cover it), the background and the opacity.
  '.conflict-card': `background-color ${SLOW}, border-inline-start-color ${SLOW}, border-inline-start-width ${SLOW}, opacity ${SLOW}`,
  // The .btn-accept/.btn-keep/.btn-merge :hover rules change only the
  // background; the press changes transform/filter (global rule).
  '.btn-conflict-action': `background-color ${MED}, transform ${MED}, filter ${MED}`,
  '.weather-preset-btn': `background-color ${MED}, border-color ${MED}, color ${MED}, transform ${MED}, filter ${MED}`,
  '.language-toggle-btn': `background-color ${MED}, border-color ${MED}, color ${MED}, transform ${MED}, filter ${MED}, outline-color ${MED}, outline-offset ${MED}`,
  '.mobile-search-trigger': `background-color ${MED}, border-color ${MED}, color ${MED}, transform ${MED}, filter ${MED}, outline-color ${MED}, outline-offset ${MED}`,
  '.pending-actions-tab': `background-color ${MED}, border-color ${MED}, color ${MED}, transform ${MED}, filter ${MED}`,
  // Show/hide is via the [hidden] attribute (display — not transitionable);
  // only the dark-theme border/shadow change animates.
  '.pwa-install-banner': 'border-color var(--motion-slow) ease-in-out, box-shadow var(--motion-slow) ease-in-out',
  '.pwa-shortcut-btn': `background-color ${MED}, border-color ${MED}, transform ${MED}, filter ${MED}`
};

// The base rule block for a selector: the first `selector { ... }` at line
// start (dark-theme and media-query variants come later in the file).
function baseRuleBlock(css, selector) {
  const re = new RegExp(`^\\${selector} \\{([\\s\\S]*?)\\n\\}`, 'm');
  const m = css.match(re);
  assert.ok(m, `base rule for ${selector} exists in nav.css`);
  return m[1];
}

function transitionValue(block, selector) {
  const m = block.match(/transition:\s*([^;]+);/);
  assert.ok(m, `${selector} still declares a transition`);
  return m[1].trim();
}

test('P3-3a: no `transition: all` remains in nav.css', () => {
  assert.equal((navCss.match(/transition\s*:\s*all\b/g) || []).length, 0);
});

test('P3-3a: all 18 nav.css sites list explicit properties with preserved timing', () => {
  assert.equal(Object.keys(EXPECTED).length, 18);
  for (const [selector, expected] of Object.entries(EXPECTED)) {
    const block = baseRuleBlock(navCss, selector);
    assert.equal(
      transitionValue(block, selector),
      expected,
      `${selector}: transition list must be exactly the P3-3a replacement`
    );
    assert.doesNotMatch(block, /transition\s*:\s*none\b/, `${selector}: transition must not be killed`);
  }
});

test('P3-3a: the motion tokens used resolve to the old literal durations', () => {
  assert.match(tokensCss, /--motion-med:\s*150ms/);
  assert.match(tokensCss, /--motion-slow:\s*200ms/);
});

test('P3-3a: styles.css `transition: all` gone (P3-3b) and dashboard.css gone (P3-3c)', () => {
  assert.equal((stylesCss.match(/transition: all/g) || []).length, 0);
  assert.equal((dashboardCss.match(/transition: all/g) || []).length, 0);
});
