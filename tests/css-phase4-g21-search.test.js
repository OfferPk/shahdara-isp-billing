// CSS Phase 4 G21 — search (4e-4 one search box + 33-1 double x), nav lane.
//
// The command-palette markup uses command-palette-* class names, but
// nav.css styled palette-* names that exist nowhere in HTML/JS, so the
// palette search row/input/results/footer rendered unstyled (input was
// the 242px browser-default inset box). G21 repoints the dead
// selectors at the live classes and deletes the dead close-btn rules
// (live markup uses .close-button). It also hides the browser-native
// search cancel x on exactly the five search inputs that carry their
// own clear button; every other search input keeps the native x.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const navCss = fs.readFileSync(path.join(ROOT, 'nav.css'), 'utf8');
const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const noComments = navCss.replace(/\/\*[\s\S]*?\*\//g, '');

test('G21: palette search selectors name live markup classes', () => {
  for (const cls of [
    'command-palette-box', 'command-palette-search-row',
    'command-palette-input', 'command-palette-results',
    'command-palette-footer',
  ]) {
    assert.ok(indexHtml.includes(cls), cls + ' is live markup');
    assert.ok(noComments.includes('.' + cls), cls + ' is styled in nav.css');
  }
  // Dead names stay gone (no markup or JS ever used them).
  for (const dead of [
    '.command-palette-card', '.palette-search-box', '.palette-input',
    '.palette-close-btn', '.palette-results', '.palette-footer {',
  ]) {
    assert.ok(!noComments.includes(dead), dead + ' removed');
  }
});

test('G21: palette input is the one-search-box shape', () => {
  const rule = noComments.match(/\.command-palette-input \{([^}]*)\}/)[1];
  assert.match(rule, /flex: 1;/);
  assert.match(rule, /min-width: 0;/); // shrinks beside icon/close/Esc at 360px
  assert.match(rule, /min-height: var\(--btn-min-h\);/); // G14f6: 44px rides the button token
  assert.match(rule, /border: none;/);
  assert.match(rule, /font: 600 var\(--text-md\)\/var\(--leading-1-3\) var\(--font-sans\)/); // no tap-zoom (G13l1: --text-md is exact 16px; G33e dead-name cleanup; G13n9: 1.3 leading rides --leading-1-3)
  assert.match(noComments, /\.command-palette-search-row \{[^}]*display: flex;/);
  assert.match(noComments, /\.command-palette-search-row:focus-within \{/);
  assert.match(noComments, /\.command-palette-results \{[^}]*max-height: var\(--geom-380\);/); // G14i2: 380px rides --geom-380
  assert.match(noComments, /\.command-palette-footer \{[^}]*display: flex;/);
});

test('G21: dark twins follow the repointed selectors', () => {
  for (const cls of [
    'command-palette-box', 'command-palette-search-row',
    // G43b: command-palette-input dark twin only repeated the base
    // ink token and was deleted; the token carries its dark value.
    'command-palette-footer',
  ]) {
    assert.ok(
      noComments.includes('[data-theme="dark"] .' + cls),
      'dark twin for ' + cls,
    );
  }
});

test('G21: native cancel x hidden only where an own clear button exists', () => {
  // Each scoped input is paired in index.html with its own clear button:
  // globalCustomerSearch/clearGlobalSearch, customerListSearch/
  // clearCustomerListSearch, field-mode-search/fieldModeSearchClearBtn,
  // fcs-search-input/fastCustomerSearchClearBtn,
  // qc-search-input/quickCollectSearchClearBtn.
  const scoped = [
    '#globalCustomerSearch', '#customerListSearch', '.field-mode-search',
    '.fcs-search-input', '.qc-search-input',
  ];
  for (const sel of scoped) {
    assert.ok(
      noComments.includes(sel + '::-webkit-search-cancel-button'),
      sel + ' native x hidden',
    );
  }
  // Exactly one cancel rule, scoped to those five — no blanket
  // input[type=search] removal (inputs without an own button, and the
  // command palette, keep the native x as their only clear).
  const rules = noComments.match(/[^{}]*::-webkit-search-cancel-button[^{}]*\{/g) || [];
  assert.equal(rules.length, 1);
  assert.ok(!/input\[type=.?search/.test(rules[0]));
  assert.ok(!rules[0].includes('command-palette-input'));
  const body = noComments.match(/::-webkit-search-cancel-button \{([^}]*)\}/)[1];
  assert.match(body, /display: none;/);
});

test('G21: nav.css CRLF census unchanged', () => {
  assert.equal((navCss.match(/\r\n/g) || []).length, 309);
});
