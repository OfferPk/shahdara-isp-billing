// G38e re-pin: 8px padding/margin in space-token form (value-identical).
// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// G35e: exact gap pins follow the space-token form (same values).
// QC list modal polish — 7 items (user spec 2026-12-05, parent D1–D9).
// Probe-measured at 360x800 (headless Chrome, .qc-list-polish-scratch):
// top stack 470 -> 449px; cards 167.3 -> 166.1px (2.77 visible in the
// 460px list, 2.57 by true pitch); header clip 10px/8px -> 0; top
// buttons single-line EN + UR at 12px; 'All 99' badge readable under
// the 96% mask. Fixture data only — generic fixture names,
// pattern-fake phones (03012345678 family), no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const html = read('index.html');
const styles = read('styles.css');
const filterSrc = read('quick-collect-mohalla-filter.js');
const navSrc = read('nav-quick-collect.js');

function ruleBlock(src, selector) {
  const start = src.indexOf(selector);
  assert.ok(start >= 0, `missing ${selector} rule`);
  return src.slice(start, src.indexOf('}', start));
}

// --- Item 2: picker header -----------------------------------------------

test('item 2: picker header is 12px 16px with top: 0; (i) and (X) are 34px grouped on the right', () => {
  const heading = ruleBlock(styles, '#quickCollectModal:not(.qc-success-open) .modal-heading {');
  assert.ok(heading.includes('padding: var(--space-3) var(--space-4)'), 'the picker header must be 12px 16px');
  assert.ok(heading.includes('top: 0'), 'the sticky offset must be neutralised so the header never clips');
  // The 34px sizes live in picker-scoped :not(.qc-success-open) rules
  // — the unscoped §4.1.3/(9) rules still say 40px/36px, and the
  // success header keeps those (probe: picker (i)/(X) render 34px).
  const info = ruleBlock(styles, '#quickCollectModal:not(.qc-success-open) .help-info-btn {');
  assert.ok(info.includes('width: 34px'), '(i) must be 34px on the picker');
  assert.ok(info.includes('height: 34px'), '(i) must be 34px tall');
  const close = ruleBlock(styles, '#quickCollectModal:not(.qc-success-open) #closeQuickCollectModalBtn {');
  // G42b4: width demoted from the important tier (ID selector
  // wins); the 34px picker size is unchanged.
  assert.ok(close.includes('width: 34px;'), '(X) must be 34px on the picker');
  assert.ok(close.includes('height: 34px'), '(X) must be 34px tall');
  // Rebase onto 9dd6fa16: #1646's redesign already groups (i)+(X) as
  // .qc-header-actions, so the rule targets that class — same group,
  // same declarations; only the class name changed at rebase time.
  const actions = ruleBlock(styles, '#quickCollectModal .modal-heading .qc-header-actions {');
  assert.ok(actions.includes('display: flex'), 'the (i) and (X) must sit in a right-side flex group');
  assert.ok(actions.includes('gap: var(--space-2)'), 'the group must keep an 8px gap');
  assert.ok(actions.includes('flex: none'), 'the group must not shrink into the title');
  // The DOM move: (i) lives inside the actions group with (X), not
  // in the title <div> — the success header keeps its own (i) seat.
  // No id changes: the (i) never had one, the (X) keeps its id.
  assert.ok(html.includes('class="qc-header-actions"'), 'the heading actions group must exist in the modal header');
  assert.ok(html.includes('data-help="collect_payment"'), 'the (i) keeps its help topic in its new seat');
  assert.ok(html.includes('id="closeQuickCollectModalBtn"'), 'the (X) keeps its id in the group');
  assert.ok(!html.includes('id="qc-header-actions"'), 'the group adds no new id');
});

// --- Item 4: DUE badge stacks under the PKR amount ------------------------

test('item 4: the DUE badge stacks under the PKR amount (column figures)', () => {
  const figures = ruleBlock(styles, '#quickCollectModal .qc3-figure-value {');
  assert.ok(figures.includes('flex-direction: column'), 'the figure value must stack the badge under the amount');
  assert.ok(figures.includes('gap: 2px'), 'the stack must keep a 2px gap');
  // CSS-only: the base rule stays a row, so Field Mode is untouched.
  const baseFigures = ruleBlock(styles, '.qc3-figure-value {');
  assert.ok(!baseFigures.includes('flex-direction'), 'the base figure rule must stay a row for Field Mode');
});

// --- Item 6: summary line — bold PKR, no period, escaped mohalla ---------

test('item 6: the summary PKR rides bold; the period is gone; the mohalla stays escaped', () => {
  const strong = ruleBlock(styles, '#quickCollectModal .mhf-summary strong {');
  assert.ok(strong.includes('font-weight: 700'), 'the summary PKR must be bold');
  // QC search + colours (user instruction 2026-12-08): the whole
  // summary line reads yellow, so the strong PKR rides the same
  // amber — superseding its earlier --text-main (#0f172a).
  assert.ok(strong.includes('color: var(--amber)'), 'the summary PKR must be amber, with the whole line');
  const summary = ruleBlock(styles, '#quickCollectModal .mhf-summary {');
  assert.ok(summary.includes('color: var(--amber)'), 'the summary line must be amber');
  assert.ok(filterSrc.includes(' · <strong>PKR '), 'the summary builder must wrap the PKR in a <strong>');
  assert.ok(filterSrc.includes('escapeHtml(place)'), 'the mohalla must stay escaped in the new HTML path (normalised to `place`, then escaped)');
  assert.ok(!filterSrc.includes("customers.'"), 'no summary return may end with a period');
  assert.ok(!filterSrc.includes("customer.'"), 'no summary return may end with a period');
  // The setters render HTML now (textContent cannot carry the <strong>).
  assert.ok(navSrc.includes('mohallaFilterSummary.innerHTML = quickCollectMohallaFilterSummaryText('), 'the summary setters must use innerHTML');
  assert.ok(!navSrc.includes('mohallaFilterSummary.textContent = quickCollectMohallaFilterSummaryText('), 'no summary setter may still use textContent');
});

// --- Item 7: action-button shadows -----------------------------------------

test('item 7: Call, Map and Collect carry the subtle depth shadow', () => {
  // Call/Map share one combined rule (BEM modifiers); Collect has
  // its own rule. The shadow lives in those rules, not in per-button
  // #quickCollectModal .qc3-call/.qc3-map rules (none exist).
  const callMap = ruleBlock(styles, '#quickCollectModal .qc3-action-btn--call,');
  assert.ok(callMap.includes('box-shadow: 0 2px 6px rgba(15, 23, 42, 0.12)'), 'Call and Map must carry the depth shadow');
  const collect = ruleBlock(styles, '#quickCollectModal .qc3-collect {');
  assert.ok(collect.includes('box-shadow: 0 2px 6px rgba(15, 23, 42, 0.12)'), 'Collect must carry the depth shadow');
});

// --- D3: the compensating tightening keeps cards at the 167px budget -------

test('D3: the compensating tightening keeps cards at the 167px budget', () => {
  // Item 4 as specified grows every card +10.8px (167.3 -> 178.1px);
  // the tightening recovers it inside the same cards: card gap 6px,
  // card padding 8px 12px, card-main gap 6px (probe: 166.1px, 2.77
  // visible in the 460px list). No tightening outside the cards.
  const card = ruleBlock(styles, '#quickCollectModal .qc-customer-card.qc3-card {');
  assert.ok(card.includes('gap: var(--space-1)'), 'the modal card gap must tighten to 4px');
  assert.ok(card.includes('padding: var(--space-2) var(--space-3)'), 'the modal card padding must tighten to 8px 12px');
});
