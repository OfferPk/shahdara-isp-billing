// CSS Phase 4 G43b — nav dark + backdrop tail (34-3): the six
// per-dialog backdrop overrides are deleted so nav dialogs use the
// one global dialog backdrop rule in styles.css, and dark twins
// that only repeated the base token declaration are deleted or
// stripped (the tokens already carry their dark values).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const nav = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const styles = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

const DIALOG_BACKDROPS = [
  '.command-palette-dialog::backdrop',
  '.field-tools-dialog::backdrop',
  '.queue-modal::backdrop',
  '.enrollment-wizard-modal::backdrop',
  '.pending-actions-modal::backdrop',
  '.pwa-status-dialog::backdrop',
];

test('G43b: no per-dialog backdrop override remains in nav.css', () => {
  for (const sel of DIALOG_BACKDROPS) {
    assert.ok(!nav.includes(sel), `${sel} must use the global backdrop`);
  }
  assert.ok(!nav.includes('::backdrop'), 'nav.css carries no dialog backdrop');
});

test('G43b: the global dialog backdrop carries dimming, blur pair, kills', () => {
  const rule = styles.match(/(?:^|\n)dialog::backdrop \{([^}]*)\}/);
  assert.ok(rule, 'styles.css keeps the global dialog backdrop');
  assert.match(rule[1], /background: rgba\(15, 23, 20, 0\.65\)/);
  assert.match(rule[1], /backdrop-filter: blur\(3px\)/);
  assert.match(rule[1], /-webkit-backdrop-filter: blur\(3px\)/);
  assert.match(styles, /@media \(prefers-reduced-transparency: reduce\) \{[^}]*dialog::backdrop/);
});

test('G43b: non-dialog nav scrims keep reduced-transparency kill', () => {
  const block = nav.match(
    /@media \(prefers-reduced-transparency: reduce\) \{([\s\S]*?)\n\}/,
  );
  assert.ok(block, 'nav.css keeps its reduced-transparency block');
  for (const sel of ['.nav-drawer-backdrop', '.mobile-action-sheet-backdrop', '.speed-dial-backdrop']) {
    assert.ok(block[1].includes(sel), `${sel} drops blur on request`);
  }
  assert.match(block[1], /backdrop-filter: none/);
});

test('G43b: redundant dark twins deleted, base tokens remain', () => {
  const gone = [
    '[data-theme="dark"] .nav-drawer-title',
    '[data-theme="dark"] .sheet-title',
    '[data-theme="dark"] .command-palette-input',
    '[data-theme="dark"] .wizard-label',
    '[data-theme="dark"] .diag-metric-value',
    '[data-theme="dark"] .route-card-name',
    '[data-theme="dark"] .view-nav-button:focus-visible',
  ];
  for (const sel of gone) assert.ok(!nav.includes(sel), `${sel} twin deleted`);
  assert.match(nav, /\.nav-drawer-title \{[^}]*color: var\(--ink\)/);
  assert.match(nav, /\.wizard-label \{[^}]*color: var\(--ink\)/);
});

test('G43b: load-bearing dark twins kept, dark census fenced', () => {
  // Twins whose value differs from the base rule must survive.
  assert.ok(nav.includes('[data-theme="dark"] .nav-drawer {'));
  assert.ok(nav.includes('[data-theme="dark"] .queue-modal {'));
  const darkCount = (nav.match(/\[data-theme="dark"\]/g) || []).length;
  // G45d: +1 load-bearing dark twin (resolved tag vs dashboard dark rule).
  // G45i: +1 load-bearing dark twin (outcome badges: token bg flips to a
  // light tint in dark, so badge text must flip to stable dark neutral to stay readable).
  // G43j: +18 load-bearing dark twins (info/success chips, emerald
  // text, advisory panels, tools, hairlines) whose base tokens never flip.
  assert.ok(darkCount <= 278, `dark selectors ${darkCount} over fence`);
});
