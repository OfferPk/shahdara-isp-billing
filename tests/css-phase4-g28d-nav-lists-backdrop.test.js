// CSS Phase 4 G28d — nav lane: overscroll containment (31-2),
// content-visibility on long uniform lists (4b-9), backdrop
// -webkit- prefix pairs (4ag-2) and the reduced-transparency pass
// (33-2). Grouped rules at the end of nav.css cover the census, so
// these tests collect selectors across the whole sheet: any future
// scroll container or backdrop surface added without its overscroll
// / prefix pair / reduced-transparency entry fails here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

// Flat [selector, body] scan; @media inner rules surface as matches.
function rules(text) {
  return [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => [m[1].trim(), m[2]]);
}
const ALL = rules(css);
const selectorsOf = (sel) => sel.split(',').map((s) => s.trim()).filter(Boolean);

test('G28d: every nav scroll container contains its overscroll', () => {
  const contained = new Set();
  for (const [sel, body] of ALL) {
    if (/overscroll-behavior(?:-x)?:\s*contain/.test(body)) {
      for (const s of selectorsOf(sel)) contained.add(s);
    }
  }
  const missing = [];
  for (const [sel, body] of ALL) {
    if (!/overflow(?:-[xy])?:\s*(?:auto|scroll)/.test(body)) continue;
    for (const s of selectorsOf(sel)) {
      // The page itself while the drawer is open is not a container.
      if (s === 'body.drawer-open') continue;
      if (!contained.has(s)) missing.push(s);
    }
  }
  assert.deepEqual([...new Set(missing)], []);
});

test('G28d: long uniform nav lists skip off-screen rows', () => {
  const rows = [
    '.command-palette-results > *',
    '.offline-queue-list > *',
    '.optical-customers-roster > *',
    '.pending-actions-list > *',
    '.route-stops-container .field-route-stops-list > *',
    '.work-order-cards-container > *',
  ];
  for (const row of rows) {
    const hit = ALL.some(([sel, body]) => selectorsOf(sel).includes(row)
      && /content-visibility:\s*auto/.test(body)
      && /contain-intrinsic-size:\s*auto \d+px/.test(body));
    assert.ok(hit, `${row} needs content-visibility + intrinsic size`);
  }
});

test('G28d: every backdrop-filter surface carries the -webkit- pair', () => {
  const plain = new Set();
  const prefixed = new Set();
  for (const [sel, body] of ALL) {
    if (/(?<!-webkit-)backdrop-filter:\s*blur/.test(body)) {
      for (const s of selectorsOf(sel)) plain.add(s);
    }
    if (/-webkit-backdrop-filter:\s*blur/.test(body)) {
      for (const s of selectorsOf(sel)) prefixed.add(s);
    }
  }
  assert.deepEqual([...plain].filter((s) => !prefixed.has(s)), []);
});

test('G28d: reduced transparency drops nav blur, banner goes opaque', () => {
  const block = css.match(
    /@media \(prefers-reduced-transparency: reduce\) \{([\s\S]*?)\n\}/,
  );
  assert.ok(block, 'nav.css needs a reduced-transparency block');
  const inner = rules(block[1]);
  const noBlur = new Set();
  for (const [sel, body] of inner) {
    if (/backdrop-filter:\s*none/.test(body)) {
      for (const s of selectorsOf(sel)) noBlur.add(s);
    }
  }
  // G43b: the six per-dialog backdrop overrides were deleted from
  // nav.css (34-3 unify); the global dialog backdrop rule in
  // styles.css carries their reduced-transparency kill now, so only
  // the non-dialog scrims stay pinned here.
  const surfaces = [
    '.nav-drawer-backdrop', '.mobile-action-sheet-backdrop',
    '.speed-dial-backdrop',
    '.offline-sync-banner', '.swipe-nav-indicator',
  ];
  assert.deepEqual(surfaces.filter((s) => !noBlur.has(s)), []);
  const opaque = inner.some(([sel, body]) =>
    selectorsOf(sel).includes('.offline-sync-banner')
    && /background:\s*var\(--ds-card\)/.test(body));
  assert.ok(opaque, 'banner/indicator go opaque on the card token');
});
