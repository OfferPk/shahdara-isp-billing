// G35e: exact gap pins follow the space-token form (same values).
// QC card-overlap fix — Quick Collect customer cards crush and overlap
// (user-reported 2026-11-10, two phone screenshots). In the "⚡ Quick
// Collect Cash" modal the Call / Location action row sat on top of the
// name + mohalla text, the PKR due line at the bottom of each card was
// half-hidden behind the next card, and successive cards overlapped
// vertically; the first card was clean.
//
// Root cause (proven by a read-only investigation in a real Chromium
// render): `.qc-customer-list` is a `max-height: 380px` column flex
// container holding all 100 cards, and every card shrank to its
// explicit `min-height: 54px` instead of its ~170px natural height
// (flex-shrink defaults to 1; the explicit min-height replaces the
// content-based minimum per the flexbox automatic-minimum-size rule).
// The overflow then painted over the next card — disabled Call /
// Location buttons stayed visible over the next card because their
// `opacity: 0.55` creates a stacking context, while the enabled
// Collect button was hidden behind it.
//
// Fix (styles.css only): `flex-shrink: 0` on the card wrapper rule so
// a card can never be crushed below its content height; `flex-wrap:
// wrap` on the action row so at very narrow widths the third button
// drops to a second row instead of clipping; `white-space: nowrap` on
// the action buttons so "📍 Location" stays on one line. The list's
// `max-height: 380px` / `overflow-y: auto` scrolling is intended and
// stays; the base card `min-height: 54px` stays (with `flex-shrink:
// 0` it never binds as a crush floor).
//
// Quick Collect CSS tightening (user instruction 2026-11-13): the
// MODAL action row REVERSES the wrap valve above — it is a GRID
// (auto auto 1fr, 38px: Call / Map size to their labels, Collect
// takes the rest) so three cards fit on screen. The base wrap
// harness must prove the modal row at 360px AND 320px — the valve
// existed because a 360px card "cannot fit all three labels on one
// line" (see tests/qc-modal-overhaul-2-fit.test.js).
//
// Stylesheet-value approach (polish #17/#21/#25/#27, QC-2/QC-3
// pattern): read the CSS as text and assert the values; no browser
// needed. Fixture data only — generic fixture names, pattern-fake
// phone (03012345678 family), no real customer data of any kind in
// this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderQuickCollectCustomerListHtml } from '../nav-quick-collect.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const stylesSrc = read('styles.css');

// The rule block starting at the given selector text, up to its
// closing brace — scoped the same way the QC-3 test scopes its pins.
function ruleBlock(selector) {
  const start = stylesSrc.indexOf(selector);
  assert.ok(start >= 0, `missing ${selector} rule`);
  return stylesSrc.slice(start, stylesSrc.indexOf('}', start));
}

// --- Pins: the fix ---------------------------------------------------------

test('qc card wrapper never shrinks below its content height', () => {
  const block = ruleBlock('.qc-customer-card.qc3-card,');
  assert.ok(block.includes('flex-direction: column'), 'the wrapper must still stack the tap target over the action row');
  assert.ok(block.includes('flex-shrink: 0'), 'the card wrapper must not shrink — without this the 100-card column flex container crushes every card to its 54px min-height and the cards overlap');
});

test('qc action row wraps and action buttons stay on one line', () => {
  const actions = ruleBlock('.qc3-card-actions {');
  assert.ok(actions.includes('display: flex'), 'the action row must stay flex (three buttons side by side)');
  assert.ok(actions.includes('flex-wrap: wrap'), 'the BASE action row must wrap — Field Mode keeps the wrap valve, so at very narrow widths the third button drops to a second row instead of clipping');
  // QC True 1-Row Tightening (item A): the MODAL row is a GRID
  // (auto auto 1fr, 38px) — Call / Map size to their labels,
  // Collect takes the rest — so three cards fit on screen. The
  // flex wrap valve is GONE for the modal: at 320px the gap drops
  // to 6px (parent decision D-A10) so the labelled row still fits
  // (239.4px for 236px at gap 8px — the Collect min-content
  // trap), never by dropping Collect or going icon-only. The
  // harness must prove the row at 360px AND 320px.
  const modalActions = ruleBlock('#quickCollectModal .qc3-card-actions {');
  assert.ok(modalActions.includes('display: grid'), 'the modal action row must be a grid, not flex');
  assert.ok(modalActions.includes('grid-template-columns: auto auto 1fr'), 'Call / Map must size to their labels and Collect must take the rest');
  assert.ok(modalActions.includes('gap: var(--space-2)'), 'the modal action row must keep an 8px gap at 360px');
  assert.ok(stylesSrc.includes('@media (max-width: 320px)'), 'the 320px media block must exist for the gap fix');
  assert.ok(stylesSrc.includes('gap: 6px'), 'the 320px gap fix must drop the row gap to 6px');
  const btn = ruleBlock('.qc3-action-btn {');
  // The BASE rule keeps flex (Field Mode still wraps); the MODAL
  // rules carry no flex sizing — the grid sizes them.
  const modalCall = ruleBlock('#quickCollectModal .qc3-action-btn--call,');
  assert.ok(!modalCall.includes('flex:'), 'modal Call / Map must carry no flex sizing — the grid sizes them');
  const modalCollect = ruleBlock('#quickCollectModal .qc3-collect {');
  assert.ok(!modalCollect.includes('flex:'), 'modal Collect must carry no flex sizing — the grid sizes it');
  assert.ok(btn.includes('white-space: nowrap'), 'an action button label such as "📍 Map" must stay on one line');
});

// --- Pins: what the fix must NOT change ------------------------------------

test('qc list still scrolls at 460px and the base card min-height stays', () => {
  // QC Modal Overhaul 2: the cap rises 380px -> 460px (measured:
  // 124.7px settled / 178.3px badged cards at 360px after the
  // Quick Collect polish — was 118px plain / 151.5px chips-row
  // after the CSS tightening — 2 full + ~49% of a third in a 460px
  // list; the "2.5–3 cards on screen" target is not met any more,
  // recorded not blessed: the Row 2 subtitle + 2-line name cost
  // height). The list still scrolls; the fix is the card shrink
  // AND the taller list.
  // Name-size change (2026-12-02, user decision): the pick-list name
  // shrank 0.95rem -> 0.72rem, so 2-line-name badged cards measure
  // 167px at 360px (probe, -11px) — 2 full + ~66% of a third in the
  // 460px list; the "2.5–3 cards" target stays unmet. Recorded,
  // not blessed.
  const list = ruleBlock('.qc-customer-list {');
  assert.ok(list.includes('max-height: 460px'), 'the list must cap at 460px and scroll');
  assert.ok(list.includes('overflow-y: auto'), 'the list must still scroll vertically');
  const base = ruleBlock('.qc-customer-card {');
  assert.ok(base.includes('min-height: 54px'), 'the base card min-height stays — with flex-shrink: 0 it never binds as a crush floor');
});

test('qc overlap fix adds no new hex', () => {
  // Same pattern as the QC-3 hex check: a hex that already appears
  // elsewhere in the sheet adds no distinct hex. The three changed
  // blocks are not contiguous, so exclude each block's exact range.
  const selectors = ['.qc-customer-card.qc3-card,', '.qc3-card-actions {', '.qc3-action-btn {'];
  const ranges = selectors.map((sel) => {
    const start = stylesSrc.indexOf(sel);
    assert.ok(start >= 0, `missing ${sel} rule`);
    return [start, stylesSrc.indexOf('}', start)];
  });
  const changed = ranges.map(([s, e]) => stylesSrc.slice(s, e)).join('\n');
  // Remove highest-start ranges first so earlier indices stay valid.
  const rest = ranges
    .sort((a, b) => b[0] - a[0])
    .reduce((src, [s, e]) => src.slice(0, s) + src.slice(e), stylesSrc);
  const addedHex = [...new Set(changed.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [])];
  for (const hex of addedHex) {
    assert.ok(rest.includes(hex), `QC overlap fix introduces new hex ${hex} — reuse tokens`);
  }
});

// --- Pins: the card markup order (the crush needs this DOM order) ----------

// Card segments of the list HTML, in render order — split on the class
// attribute itself, not on the card tag (QC-3 pattern).
function cardSegments(listHtml) {
  return listHtml
    .split('class="qc-customer-card')
    .slice(1)
    .map((seg) => {
      const name = (seg.match(/<span class="qc-cust-name">([^<]+)<\/span>/) || [])[1];
      return { name, html: seg };
    });
}

test('all 100 cards render the tap target before the action row, in DOM order', () => {
  const fixtures = Array.from({ length: 100 }, (_, i) => ({
    id: `c-${i + 1}`,
    customerNumber: i + 1,
    name: `Fixture ${i + 1}`,
    area: 'BARRIAN',
    phone: '03012345678',
    totalDues: 1000,
  }));
  const html = renderQuickCollectCustomerListHtml(fixtures, null);
  const segments = cardSegments(html);
  assert.equal(segments.length, 100, 'all 100 fixture customers must render a card');
  for (const seg of segments) {
    assert.ok(seg.html.includes('qc3-card-main'), `${seg.name} must render its tap-target button`);
    assert.ok(seg.html.includes('data-qc3-action="call"'), `${seg.name} must render its Call button`);
    assert.ok(seg.html.includes('data-qc3-action="location"'), `${seg.name} must render its Location button`);
    assert.ok(seg.html.includes('data-qc3-action="collect"'), `${seg.name} must render its Collect button`);
    // The actions row must come AFTER the tap target in DOM order —
    // the row the fix keeps below the name/figures, never on top of them.
    assert.ok(
      seg.html.indexOf('qc3-card-main') < seg.html.indexOf('data-qc3-action'),
      `${seg.name}: the action row must follow the tap target in DOM order`,
    );
  }
});

// --- Quick Collect polish (2026-11-17): Row 2 subtitle + DUE pill ---

test('qc Row 2: the subtitle is a full-width second row, never crushed under the figures', () => {
  // D1/D8 (Row 2): the .qc-cust-meta span moved out of the narrow
  // .qc-card-left into .qc3-card-main after .qc3-figures, with
  // flex: 1 1 100% — it gets the full card width, so the subtitle
  // ("Mohalla • Package") no longer truncates and never sits under
  // the figures. The render order is name → figures → subtitle.
  const html = renderQuickCollectCustomerListHtml([{
    id: 'c-1', customerNumber: 1, name: 'Fixture One', area: 'BARRIAN',
    phone: '03012345678', totalDues: 1000,
  }], null);
  const nameAt = html.indexOf('qc-cust-name');
  const figuresAt = html.indexOf('qc3-figures');
  const metaAt = html.indexOf('qc-cust-meta');
  assert.ok(nameAt > -1 && figuresAt > -1 && metaAt > -1, 'name, figures and subtitle all render');
  assert.ok(nameAt < figuresAt && figuresAt < metaAt, 'order is name (Row 1), figures (Row 1), subtitle (Row 2)');
  const rule = ruleBlock('#quickCollectModal .qc3-card-main > .qc-cust-meta {');
  assert.ok(rule.includes('flex: 1 1 100%'), 'the subtitle spans the full card width');
});

test('qc DUE pill: the pill stays compact in the figures and never overlaps the subtitle', () => {
  // D7: the DUE pill stays at the shipped 0.69rem / 1px 6px. It
  // lives inside the figures on Row 1; the subtitle is on Row 2,
  // so the two can never overlap — the pill is beside the amount,
  // the subtitle is below both.
  const pill = ruleBlock('.qc-due-tag {');
  assert.ok(pill.includes('font-size: 0.69rem'), 'the DUE pill stays 0.69rem');
  assert.ok(pill.includes('padding: 1px 6px'), 'the DUE pill stays 1px 6px');
  const html = renderQuickCollectCustomerListHtml([{
    id: 'c-1', customerNumber: 1, name: 'Fixture One', area: 'BARRIAN',
    phone: '03012345678', totalDues: 1000,
  }], null);
  assert.ok(html.includes('qc-due-tag'), 'a dues card renders the DUE pill');
  assert.ok(html.indexOf('qc-due-tag') < html.indexOf('qc-cust-meta'),
    'the DUE pill comes before the subtitle in DOM order (Row 1, then Row 2)');
});
