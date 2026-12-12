// CSS Phase 4 G28 — content-visibility lists (4b-9) + overscroll
// (31-2), small-file lane only. Every scroll container in the lane
// gets overscroll-behavior: contain so the page behind a list/modal
// no longer chains; long-list rows get content-visibility: auto
// with contain-intrinsic-size auto <probe-measured height> so
// offscreen rows skip rendering and the browser remembers each
// row's real height after first paint. styles/nav/dashboard/
// components containers and the customer-list rows are the parent
// lanes' parts, named in the PR body, not touched here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

// Split a stylesheet into [selector, body] rules (flat scan; nested
// @media bodies still surface their inner rules as their own match).
function rules(css) {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => [m[1].trim(), m[2]]);
}

const LANE = [
  'bulk-collect.css', 'customer-import.css', 'profile-ui.css',
  'screen-router.css', 'ui-feedback.css', 'dark-contrast.css',
  'payments-list.css',
];

test('G28: every lane scroll container contains its overscroll', () => {
  const missing = [];
  for (const f of LANE) {
    for (const [sel, body] of rules(read(f))) {
      if (/overflow(?:-[xy])?:\s*(?:auto|scroll)/.test(body)
        && !/overscroll-behavior/.test(body)) {
        missing.push(`${f} ${sel}`);
      }
    }
  }
  assert.deepEqual(missing, []);
});

test('G28: bulk-collect containers carry overscroll contain', () => {
  const css = read('bulk-collect.css');
  for (const sel of ['.bc-pick-list', '.bc-review-list', '.cs-list']) {
    const rule = rules(css).find(([s]) => s === sel);
    assert.ok(rule, `${sel} rule exists`);
    assert.match(rule[1], /overscroll-behavior:\s*contain/);
  }
  const pills = rules(css).find(([s]) => s === '.bc-mohalla-pills');
  assert.match(pills[1], /overscroll-behavior-x:\s*contain/);
});

test('G28: import lists and add-customer dialog contain overscroll', () => {
  const ci = read('customer-import.css');
  for (const sel of ['.ci-rows', '.bog-rows']) {
    const rule = rules(ci).find(([s]) => s === sel);
    assert.ok(rule, `${sel} rule exists`);
    assert.match(rule[1], /overscroll-behavior:\s*contain/);
  }
  const dialog = rules(read('ui-feedback.css'))
    .find(([s]) => s === '#addCustomerDialog');
  assert.match(dialog[1], /overscroll-behavior:\s*contain/);
});

test('G28: long-list rows skip offscreen rendering', () => {
  const rows = [
    ['bulk-collect.css', '.bc-row', '44px'],
    ['bulk-collect.css', '.bc-review-item', '44px'],
    ['bulk-collect.css', '.cs-row', '38px'],
    ['customer-import.css', '.ci-row', '54px'],
    ['customer-import.css', '.bog-row', '92px'],
  ];
  for (const [f, sel, size] of rows) {
    const rule = rules(read(f)).find(([s]) => s === sel);
    assert.ok(rule, `${f} ${sel} rule exists`);
    assert.match(rule[1], /content-visibility:\s*auto/, `${sel} cv auto`);
    assert.match(
      rule[1],
      new RegExp(`contain-intrinsic-size:\\s*auto ${size}`),
      `${sel} intrinsic ${size}`,
    );
  }
});

test('G28: screen-router customer pane overscroll stays', () => {
  const css = read('screen-router.css');
  assert.match(css, /#customerPane \{[^}]*overscroll-behavior:\s*contain/);
});
