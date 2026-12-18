// CSS Phase 4 G31a — motion leftovers + contrast, small-file lane
// (35-5, 4d-4, 4v-3, 4v-2, 30-1, 4d-2, 36-5, 4l-1). Census at base:
// no will-change and no pulse keyframe in the lane (spinner already
// on --motion-spin, loading bar state-gated by .is-loading); eleven
// transition durations sat exactly on the motion scale; status
// error/ok colours were literal hexes beside defined ds tokens,
// and the onboarding status error had no dark twin at all, so its
// near-white background survived into dark mode.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

const LANE = [
  'bulk-collect.css', 'customer-import.css', 'profile-ui.css',
  'screen-router.css', 'ui-feedback.css', 'dark-contrast.css',
  'payments-list.css',
];

test('G31a: no will-change, no pulse keyframe in the lane (35-5, 4v-3)', () => {
  for (const f of LANE) {
    assert.doesNotMatch(read(f), /will-change/, f);
    assert.doesNotMatch(read(f), /@keyframes [a-z-]*pulse/, f);
  }
  // The one spinner is state-gated markup on the spin token, and
  // the loading slide only runs while .is-loading is set (4d-4).
  assert.match(read('ui-feedback.css'),
    /animation: pf-spin var\(--motion-spin\) linear infinite/);
  assert.match(read('screen-router.css'),
    /\.sr-loading-bar\.is-loading \{[^}]*animation: sr-loading-slide/);
});

test('G31a: exact-scale transition durations use motion tokens (4v-2)', () => {
  let med = 0; let slow = 0;
  for (const f of LANE) {
    const css = read(f);
    med += (css.match(/var\(--motion-med\)/g) || []).length;
    slow += (css.match(/var\(--motion-slow\)/g) || []).length;
    // No literal duration may sit on a scale step any more; the
    // loading slide is off-scale and stays; G46a put the toast
    // entrance on the slow token, so the slow count rose by one.
    for (const m of css.matchAll(/transition:[^;}]+/g)) {
      assert.doesNotMatch(m[0], /(?<![\w.-])(?:0\.15s|\.15s|150ms|0\.2s|\.2s|200ms)(?![\w])/,
        `${f}: ${m[0]}`);
    }
  }
  assert.equal(med, 8);
  assert.equal(slow, 4); // G46a toast entrance token
});

test('G31a: status pass/fail colours are ds tokens (36-5)', () => {
  const bc = read('bulk-collect.css');
  const ci = read('customer-import.css');
  const ui = read('ui-feedback.css');
  for (const sel of ['bc-status', 'ci-status', 'bog-status']) {
    const css = sel === 'bc-status' ? bc : ci;
    assert.match(css, new RegExp(
      `\\.${sel}\\[data-kind="error"\\] \\{ background: var\\(--ds-danger-bg\\); color: var\\(--ds-danger\\); \\}`), sel);
  }
  // Dark error twins survive in token form: the generic dark
  // status rule would otherwise repaint the error state mint.
  assert.match(bc, /\[data-theme="dark"\] \.bc-status\[data-kind="error"\]/);
  assert.match(ci, /\[data-theme="dark"\] \.ci-status\[data-kind="error"\]/);
  assert.match(ci, /\.ci-row\.is-ok \{ border-inline-start-color: var\(--ds-success\); \}/);
  assert.match(ci, /\.ci-row\.is-warn \{ border-inline-start-color: var\(--ds-warning\); \}/);
  assert.match(ci, /\.ci-row\.is-error \{ border-inline-start-color: var\(--ds-danger-strong\); \}/);
  assert.match(ci, /\.ci-chip-ok \{ background: var\(--ds-success-bg\); color: var\(--ds-success\); overflow-wrap: break-word; overflow-wrap: anywhere; \}/); // G13bi clip tail 14 // G13f9: anywhere upgrade, ds tokens kept
  assert.match(ui, /\.pf-error \{[^}]*color: var\(--ds-danger\);/);
  assert.match(ui, /\.qc-field-error \{[^}]*color: var\(--ds-danger\);/);
});

test('G31a: forced-colors keeps lane state visible (30-1)', () => {
  const expect = {
    'bulk-collect.css': [/\.bc-cal-day\.is-selected/, /outline: 2px solid Highlight/],
    // G13p4: width spelling rides --border-width (exact 1px).
    'customer-import.css': [/\.ci-chip,/, /border: var\(--border-width\) solid CanvasText/],
    // G13p8: width spelling rides --border-width (exact 1px).
    'ui-feedback.css': [/\.tsx-icon \{ border: var\(--border-width\) solid CanvasText; \}/],
    'screen-router.css': [/\.sr-loading-bar\.is-loading \{ outline: 2px solid Highlight; \}/],
    'payments-list.css': [/\.tx-method-chip, \.tx-status-chip \{ border: var\(--border-width\) solid CanvasText; \}/],
  };
  for (const [f, pats] of Object.entries(expect)) {
    const css = read(f);
    assert.match(css, /@media \(forced-colors: active\)/, f);
    for (const p of pats) assert.match(css, p, f);
  }
});

test('G31a: prefers-contrast firms faded lane text (4d-2, 4l-1)', () => {
  assert.match(read('bulk-collect.css'),
    /@media \(prefers-contrast: more\) \{[^@]*\.bc-optional \{ opacity: 1; \}/);
  assert.match(read('customer-import.css'),
    /@media \(prefers-contrast: more\) \{[^@]*\.ci-row:not\(\.is-included\) \.ci-fields \{ opacity: 1; \}/);
  assert.match(read('ui-feedback.css'),
    /@media \(prefers-contrast: more\) \{[^@]*\.tsx-message \{ color: var\(--white\); \}/);
  assert.match(read('payments-list.css'),
    /@media \(prefers-contrast: more\) \{[^@]*\.tx-method-chip \{ border: var\(--border-width\) solid currentColor; \}/);
});
