// CSS Phase 4 G32 — skeletons (4ac-1) + glass/backdrop pass
// (4b-7, 33-2, 4ag-2), small-file lane only. Census at base: the
// lane holds exactly one backdrop-blur surface (the sticky screen
// header, already near-opaque) and it lacked the webkit prefix;
// no prefers-reduced-transparency rule existed anywhere; the
// add-customer sticky submit bar fades in from translucent. The
// skeleton itself (.ds-skeleton + ds-pulse) lives in components.css
// and is only wired in styleguide.html so far — wiring it into
// screens is HTML/JS lane work, named in the PR body. Here we pin
// that its pulse (and the lane loading animations) stay covered by
// the global reduced-motion kill, and that glass stays restrained.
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

test('G32: lane backdrop blur is one surface, prefixed pair (4ag-2, 4b-7)', () => {
  const hits = [];
  for (const f of LANE) {
    for (const m of read(f).matchAll(/(-webkit-)?backdrop-filter:\s*([^;]+);/g)) {
      hits.push(`${f} ${m[1] || ''}backdrop-filter: ${m[2].trim()}`);
    }
  }
  // Header blur (prefixed + standard) and its reduced-transparency
  // none pair. Any new glass surface in the lane must be reviewed
  // against the glass-only-in-special-places rule before this pin
  // moves.
  assert.deepEqual(hits, [
    'screen-router.css -webkit-backdrop-filter: blur(10px)',
    'screen-router.css backdrop-filter: blur(10px)',
    'screen-router.css -webkit-backdrop-filter: none',
    'screen-router.css backdrop-filter: none',
  ]);
});

test('G32: reduced transparency makes the header opaque (33-2)', () => {
  const css = read('screen-router.css');
  const block = css.match(
    /@media \(prefers-reduced-transparency: reduce\) \{([\s\S]*?)\n\}/);
  assert.ok(block, 'reduced-transparency block exists');
  assert.match(block[1], /\.sr-screen-header/);
  assert.match(block[1], /\[data-theme="dark"\] \.sr-screen-header/);
  assert.match(block[1], /background: var\(--ds-card\);/);
  assert.match(block[1], /backdrop-filter: none;/);
});

test('G32: reduced transparency makes the submit bar solid (33-2)', () => {
  const css = read('ui-feedback.css');
  const block = css.match(
    /@media \(prefers-reduced-transparency: reduce\) \{([\s\S]*?)\n\}/);
  assert.ok(block, 'reduced-transparency block exists');
  assert.match(block[1], /#addCustomerDialog \.add-customer-actions/);
  assert.match(block[1],
    /\[data-theme="dark"\] #addCustomerDialog \.add-customer-actions/);
  assert.match(block[1], /background: var\(--ds-card\);/);
});

test('G32: skeleton pulse exists and reduced motion kills it (4ac-1)', () => {
  const comp = read('components.css');
  assert.match(comp, /\.ds-skeleton \{[^}]*animation: ds-pulse/);
  assert.match(comp, /@keyframes ds-pulse/);
  // The global kill in styles.css covers every animation, skeleton
  // pulse, router loading bar and button spinner included.
  const styles = read('styles.css');
  assert.match(styles,
    /@media \(prefers-reduced-motion: reduce\) \{[^@]*\*,\s*\*::before,\s*\*::after \{[^}]*animation: none !important;/);
});

test('G32: lane loading animations are the known set', () => {
  const anims = [];
  for (const f of LANE) {
    for (const m of read(f).matchAll(/animation(?:-name)?:\s*([a-z-]+)/g)) {
      if (m[1] !== 'none') anims.push(`${f} ${m[1]}`);
    }
  }
  assert.deepEqual(anims.sort(), [
    'screen-router.css sr-loading-slide',
    'ui-feedback.css pf-spin',
    'ui-feedback.css tsx-in',
    'ui-feedback.css tsx-in-top',
    'ui-feedback.css tsx-progress',
  ]);
});
