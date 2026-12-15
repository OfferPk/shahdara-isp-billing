// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
// QC success tick in box — the green tick sits INSIDE the bordered
// heading row, on the right of the heading, instead of floating outside
// it to the left (user-reported 2026-11-10; the still-open polish #21
// phone-check feedback).
//
// Mechanism (proved by a Chromium repro at base fdf89ff0): there was NO
// bordered box in the markup — the "box" the user saw was the :focus
// outline drawn around the <h3> only (nav.css), and the tick was a flex
// sibling outside that element, so it was outside by construction. The
// fix gives the row itself a permanent 2px border, moves the tick after
// the heading, suppresses the heading's focus outline (the heading is
// focused programmatically for the screen-reader announcement only),
// and grows the tick 28 → 32px.
// Pattern-fake data only: no fixtures — source assertions only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const stylesSrc = read('styles.css');
const navSrc = read('nav.css');
const pageSrc = read('index.html');
const quickCollectSrc = read('nav-quick-collect.js');
const fitSrc = read('tests/polish17-qc-success-fit.test.js');

function ruleBlock(css, selectorWithBrace) {
  const start = css.indexOf(selectorWithBrace);
  assert.ok(start >= 0, `missing rule ${selectorWithBrace}`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

// The suppression rule's selector spans two lines, so find the first
// selector and take the block that follows it.
function suppressionBlock() {
  const start = navSrc.indexOf('.qc-success-banner h3:focus');
  assert.ok(start >= 0, 'missing .qc-success-banner h3:focus suppression rule');
  const open = navSrc.indexOf('{', start);
  const close = navSrc.indexOf('}', open);
  return {
    selectorText: navSrc.slice(start, open),
    block: navSrc.slice(open + 1, close),
  };
}

test('tick in box: the tick sits BEFORE the heading inside the heading row, 20px SVG, exactly one tick', () => {
  const row = pageSrc.indexOf('<div class="qc-success-heading-row">');
  assert.ok(row >= 0, 'heading row missing');
  const heading = pageSrc.indexOf('id="quickCollectSuccessHeading"', row);
  const tick = pageSrc.indexOf('<span class="qc-success-check"', row);
  // Receipt-instructions move (2026-12-05): the Urdu message <p> is
  // gone — the heading row holds the tick + heading only.
  assert.ok(!pageSrc.includes('id="quickCollectSuccessMessage"'), 'message paragraph must be gone (moved to the receipt image)');
  assert.ok(heading > row, 'heading must sit inside the heading row');
  // QC success modal redesign (2026-12-03, item 4 + D-merge): the check
  // sits LEFT of the title now (was after it) — the user spec puts the
  // check left of the title in the merged banner. This supersedes the
  // tick-in-box placement (tick after the heading); the focus-outline
  // concern behind it is moot — the heading's focus outline is
  // suppressed with !important (pinned below) and the banner is the box.
  assert.ok(tick < heading, 'tick must sit inside the heading row, BEFORE the heading (check left of title)');
  assert.equal((pageSrc.match(/class="qc-success-check"/g) || []).length, 1, 'exactly one tick on the screen — no hero row left');
  const spanEnd = pageSrc.indexOf('</span>', tick);
  const span = pageSrc.slice(tick, spanEnd);
  assert.ok(span.includes('aria-hidden="true"'), 'tick stays aria-hidden (the heading announces success)');
  assert.ok(!span.includes('✓'), 'tick must not be the text glyph');
  assert.ok(span.includes('<svg viewBox="0 0 24 24" width="20" height="20" fill="none">'), 'tick must be the 20px SVG');
  assert.ok(span.includes('<path class="qc-check-draw" d="M5 12.5l4.5 4.5L19 7.5"'), 'tick path must be the design check');
  assert.ok(span.includes('stroke="#16a34a"'), 'tick stroke must reuse the existing check green');
  assert.ok(span.includes('stroke-width="3"'), 'tick stroke must be 3px');
  assert.ok(span.includes('stroke-linecap="round"') && span.includes('stroke-linejoin="round"'), 'tick must have round caps and joins');
  const headingEnd = pageSrc.indexOf('</h3>', heading);
  const headingHtml = pageSrc.slice(heading, headingEnd);
  assert.ok(headingHtml.includes('tabindex="-1"'), 'heading keeps tabindex -1 (focus announcement)');
  assert.ok(headingHtml.includes('Payment Recorded Successfully'), 'heading wording unchanged');
});

test('tick in box: the heading row carries a permanent green border in both themes', () => {
  // The base rule (anchored at column 0 — the success-scoped rule below
  // shares the selector text, so a bare indexOf would land on it).
  const baseAt = stylesSrc.indexOf('\n.qc-success-heading-row {');
  assert.ok(baseAt >= 0, 'base heading-row rule missing');
  const row = ruleBlock(stylesSrc.slice(baseAt), '.qc-success-heading-row {');
  // QC success-receipt polish (TOP, 2026-11-19): the row is inline flow
  // now, not flex (see polish21 tick-inline) — the border, radius and
  // padding below are unchanged.
  assert.ok(row.includes('display: block'), 'heading row must be block (inline flow)');
  assert.ok(row.includes('text-align: center'), 'row must centre the heading + tick');
  // The permanent border is the "box" — it replaces the focus outline
  // that used to be the only box, and it wraps heading + tick together.
  assert.ok(row.includes('border: 2px solid var(--green, var(--color-brand-600))'), 'row must carry the permanent 2px green border');
  assert.ok(row.includes('border-radius: var(--ds-radius)'), 'row border radius must be 12px');
  // G38f: 4px spacing component rides --space-1, value-identical.
  assert.ok(row.includes('padding: var(--space-1) var(--space-3)'), 'row must have 4px 12px padding inside the border');
  const dark = ruleBlock(stylesSrc, '[data-theme="dark"] .qc-success-heading-row {');
  assert.ok(dark.includes('border-color: rgb(45 212 191)'), 'dark row border must reuse the dark focus teal'); // G42ap dark9 respelling
  const tickInRow = ruleBlock(stylesSrc, '.qc-success-heading-row .qc-success-check {');
  assert.ok(tickInRow.includes('margin-bottom: 0'), 'the base 8px bottom margin must not apply inside the row');
  assert.ok(tickInRow.includes('flex-shrink: 0'), 'the tick must never squeeze');
  // QC receipt-modal overhaul: on the success screen the border + padding
  // are removed (the banner is the box now) — the +12px cost is gone.
  const success = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-success-heading-row {');
  assert.ok(success.includes('border: none'), 'success must drop the heading-row border');
  assert.ok(success.includes('padding: 0'), 'success must drop the heading-row padding');
});

test('tick in box: no focus outline is drawn around the heading in either theme', () => {
  const { selectorText, block } = suppressionBlock();
  assert.ok(selectorText.includes(':focus-visible'), 'the suppression must cover :focus-visible too (the Issue-229 baseline would otherwise draw a blue box)');
  // !important beats the Issue-229 :focus-visible baseline in styles.css.
  assert.ok(block.includes('outline: none !important'), 'the heading focus outline must be suppressed with !important');
  // The old rules that drew the outline around the h3 only are gone —
  // the row border is the only box now.
  assert.ok(!navSrc.includes('.qc-success-banner h3:focus {'), 'old light :focus outline rule must be gone');
  assert.ok(!navSrc.includes('[data-theme="dark"] .qc-success-banner h3:focus {'), 'old dark :focus outline rule must be gone');
  // The Issue-229 baseline itself is one colour now (Plan 589 re-pin:
  // var(--green), light #145b4b / dark #29b88f) — it still rings every
  // other interactive element; only this heading is suppressed.
  assert.ok(stylesSrc.includes('outline: 3px solid var(--green) !important;'), 'Issue-229 :focus-visible baseline must be the single Plan 589 colour');
});

test('tick in box: the heading is still programmatically focused on every success entry', () => {
  // The focus() calls are untouched by the fix — the outline is
  // suppressed, not the announcement.
  const focusCalls = quickCollectSrc.match(/successHeading\?\.focus\(\)/g) || [];
  assert.equal(focusCalls.length, 2, 'both success paths (normal + split) must still focus the heading');
  const headingGets = quickCollectSrc.match(/getElementById\('quickCollectSuccessHeading'\)/g) || [];
  assert.ok(headingGets.length >= 2, 'both paths must resolve the heading by id');
});

test('tick in box: 24px circle on success', () => {
  const check = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-success-check {');
  // 32 → 24px (QC receipt micro-polish, 2026-11-20): the 32px check +
  // 16px title wrapped to two lines at 360px; 24px + the 14px title
  // fit one line. The 20px SVG stays inside the 24px span.
  assert.ok(check.includes('width: 24px') && check.includes('height: 24px'), 'inline tick must be 24px on success');
  assert.ok(!check.includes('animation:'), 'the pop must not live on the size rule any more (it is trigger-gated)');
});

test('tick in box: the +12px border/padding cost is gone on success (fit test records measured totals)', () => {
  // QC receipt-modal overhaul: the success-scoped rule removes the
  // heading-row border + padding, so the +12px cost no longer exists —
  // the old static savings model (and its -12 row) is retired with the
  // fit test rewrite, which records the harness-measured totals instead.
  const success = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-success-heading-row {');
  assert.ok(success.includes('border: none') && success.includes('padding: 0'), 'success must drop the border + padding');
  assert.ok(!fitSrc.includes("savings.push(['TICK-BOX row border + padding', -12])"), 'fit test must not book a retired cost');
  assert.ok(fitSrc.includes('MEASURED_360_PX'), 'fit test must record the measured totals');
});
