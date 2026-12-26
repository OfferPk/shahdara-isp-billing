// G38d re-pin: 10px padding/margin in space-token form (value-identical).
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
// Polish #26: Customers screen — clean placement, style and design for the
// ledger, search and new-customers panel.
//
// The header actions were one undifferentiated inline flow (four ragged
// rows on 360px): the daily add action was hidden in screen mode so Bulk
// add posed as the primary, the five bulk/import tools sat beside it in a
// different style, the toolbar row floated unlabelled, the search help was
// a permanent 9px grey wall, and the month panel's "Month" label was
// stranded mid-row by margin-left:auto. This polish groups the screen:
// ADD group (labelled primary add + Bulk add + help), BULK TOOLS behind a
// closed disclosure, VIEW group (Filters & sort + Compact list), search
// help behind a closed "How search works" affordance, and the month panel
// as a 2x2 chip grid with the Month row on its own full-width row. No
// action, filter, search behaviour, sort, view toggle, export, bulk tool
// or month control is removed or reworded; the customer list cards and
// the roster pill bar are untouched; the bottom nav is untouched
// (polish #25). All money shown in PKR only (no money touched here).
//
// DESIGN CORRECTIONS (verified against the 603d0b07 base before changing
// anything):
// - RC1 said ".pane-heading-actions has NO display:flex rule anywhere".
//   That missed the runtime-added class: setupCustomerSection
//   (ui-feedback.js) adds .cust-add-actions, which sets display:flex
//   (ui-feedback.css:178) — with flex-wrap overridden to wrap by the
//   later #customerPane rule (:192). So the container was already flex;
//   the ragged rows came from inline flow of unlike buttons, not from a
//   missing flex. This polish keeps that mechanism and adds the real
//   fix: two labelled group rows with an 8px gap.
// - The "+" hiding rule the design cited at screen-router.css:129 lives
//   at ui-feedback.css:177 instead ("body.sr-screen-mode
//   #addCustomerButton { display: none !important; }"). D2 removes that
//   rule (not the screen-router one): the screen header keeps its own
//   "+ Add Customer" action (srPrimaryAction), and the pane gets its own
//   labelled primary in the ADD group — the header scrolls away on
//   phones, so the in-ledger add entry is the one the operator sees.
// - D7 needs no renderer change: the month panel renderer
//   (app.js:3545-3551) already emits .new-customers-controls and
//   .new-customers-month; the grid is a CSS-only change on those hooks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, f), 'utf8');

const html = read('index.html');
const styles = read('styles.css');
const components = read('components.css');
const dashboard = read('dashboard.css');
const uiFeedbackCss = read('ui-feedback.css');
const uiFeedbackJs = read('ui-feedback.js');
const customerImportJs = read('customer-import.js');

const flat = (s) => s.replace(/\s+/g, ' ');

// First top-level rule for a selector: the base rule, not a :hover /
// .is-active / [data-theme] variant and not a rule inside a media
// block. The next non-space char after the selector must be "{" (so
// ".cust-action-group" never matches ".cust-action-group-foo").
function baseRule(css, selector) {
  const flatCss = flat(css);
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = flatCss.match(new RegExp(`${escaped}\\s*\\{[^}]*\\}`));
  assert.ok(m, `expected a base rule for ${selector}`);
  return m[0];
}

function decl(rule, prop) {
  const m = rule.match(new RegExp(`${prop}:\\s*([^;]+);`));
  assert.ok(m, `expected ${prop} in rule ${rule.slice(0, 80)}`);
  return m[1].trim();
}

// ---- D1: the header actions are two labelled groups ------------------

test('header actions: container is a real flex layout with an 8px gap', () => {
  const rule = baseRule(uiFeedbackCss, '#customerPane .pane-heading-actions');
  assert.equal(decl(rule, 'display'), 'flex');
  assert.equal(decl(rule, 'flex-wrap'), 'wrap');
  assert.equal(decl(rule, 'gap'), 'var(--space-2)'); // G38a: 8px on the spacing token
  assert.equal(decl(rule, 'align-items'), 'center');
});

test('ADD group: labelled primary add, then help; Bulk add lands between them at runtime', () => {
  // Static markup: the ADD group holds the labelled primary and the help
  // button, in that order. Bulk add is runtime-created and inserted right
  // after #addCustomerButton (customer-import.js), so it lands between
  // the primary and the help button — the design's ADD order.
  const addGroup = html.match(/<div class="cust-action-group cust-add-group">([\s\S]*?)<\/div>\s*<\/div>\s*<details/);
  assert.ok(addGroup, 'expected the ADD group wrapper before the BULK TOOLS disclosure');
  const inner = addGroup[1];
  assert.match(inner, /<p class="eyebrow" data-i18n="cust_group_add">ADD<\/p>/, 'ADD eyebrow');
  const addIdx = inner.indexOf('id="addCustomerButton"');
  const helpIdx = inner.indexOf('class="help-info-btn"');
  assert.ok(addIdx >= 0 && helpIdx > addIdx, 'primary add first, help button after it');
  assert.match(
    customerImportJs,
    /addBtn\.insertAdjacentElement\('afterend', b\)/,
    'Bulk add is inserted right after #addCustomerButton, inside the ADD group'
  );
  // setupCustomerSection keeps runtime buttons in their groups instead of
  // yanking them back into the bare actions container.
  assert.match(uiFeedbackJs, /cust-add-group \.cust-action-row/, 'setup moves Bulk add into the ADD group row');
  assert.match(uiFeedbackJs, /cust-bulk-tools \.cust-action-row/, 'setup moves Wizard into the BULK TOOLS row');
  assert.doesNotMatch(
    uiFeedbackJs,
    /actions\.insertBefore\(b, doc\.getElementById\('addCustomerButton'\)\)/,
    'the old yank-into-actions move is gone'
  );
});

test('BULK TOOLS disclosure: closed by default, holds all five tools', () => {
  const details = html.match(/<details class="cust-bulk-tools">([\s\S]*?)<\/details>/);
  assert.ok(details, 'expected the BULK TOOLS <details>');
  const inner = details[1];
  assert.doesNotMatch(details[0].slice(0, details[0].indexOf('>') + 1), /\bopen\b/, 'disclosure is closed by default');
  // Customers search toolbar (user, 2026-11-21): the redundant BULK TOOLS
  // eyebrow is gone — the summary reads "Bulk tools" once (the chevron is
  // still the CSS ::after). The old assertion pinned the eyebrow span.
  assert.doesNotMatch(inner, /<span class="eyebrow" data-i18n="cust_group_bulk_tools">BULK TOOLS<\/span>/, 'BULK TOOLS eyebrow removed');
  assert.match(inner, /<span data-i18n="cust_bulk_tools">Bulk tools<\/span>/, 'summary reads "Bulk tools"');
  for (const id of [
    'openEnrollmentWizardBtn',
    'bulkImportOpenBtn',
    'rosterImportOpenBtn',
    'bulkSetupOpenBtn',
    'speedEntryOpenBtn',
  ]) {
    assert.ok(inner.includes(`id="${id}"`), `disclosure holds ${id}`);
  }
  // The summary follows the Plan 492 More actions precedent: flex row,
  // 44px, chevron that rotates open.
  const summary = baseRule(uiFeedbackCss, '.cust-bulk-tools-summary');
  assert.equal(decl(summary, 'display'), 'flex');
  assert.equal(decl(summary, 'min-height'), '44px');
  assert.match(baseRule(uiFeedbackCss, '.cust-bulk-tools-summary::after'), /content:\s*'▾'/);
  assert.match(baseRule(uiFeedbackCss, '.cust-bulk-tools[open] .cust-bulk-tools-summary::after'), /transform:\s*rotate\(180deg\)/);
});

// ---- D2: the labelled Add customer primary ---------------------------

test('Add customer primary: visible in screen mode, labelled, 44px by its own rule', () => {
  // The old hiding rule is gone: the pane's add button is the labelled
  // primary in the ADD group (the screen header keeps its own action).
  assert.doesNotMatch(
    uiFeedbackCss,
    /body\.sr-screen-mode #addCustomerButton\s*\{\s*display:\s*none/,
    'no rule hides #addCustomerButton in screen mode any more'
  );
  const btn = html.match(/<button id="addCustomerButton"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(btn, 'expected #addCustomerButton');
  assert.match(btn[1], /<span aria-hidden="true">＋<\/span>/, 'full-width plus glyph kept');
  assert.match(btn[1], /<span data-i18n="cust_add_customer">Add customer<\/span>/, 'visible label reuses cust_add_customer');
  const rule = baseRule(uiFeedbackCss, '#customerPane #addCustomerButton');
  assert.equal(decl(rule, 'min-height'), '44px');
  assert.equal(decl(rule, 'width'), 'auto');
  assert.equal(decl(rule, 'display'), 'inline-flex');
});

// ---- D3: one shared button size in the header ------------------------

test('.action-btn-sm carries its own min-height 44px', () => {
  const rule = baseRule(dashboard, '.action-btn-sm');
  assert.equal(decl(rule, 'min-height'), 'var(--btn-min-h)'); // G14f7: exact 44px touch step
  // Nothing else about the small action buttons changed: same 11px
  // G33d: dead Manrope stack now rides var(--font-sans); same green tint, same padding.
  // G13n1: leading rides its exact-value token; value unchanged.
  assert.match(rule, /font:\s*700 var\(--text-xs\)\/var\(--leading-1-2\) var\(--font-sans\)/); // G35c: 12px label floor
  assert.match(rule, /padding:\s*var\(--space-1\) var\(--space-2\)/);
});

test('header help button is 44px in the header context only', () => {
  const rule = baseRule(components, '#customerPane .pane-heading-actions .help-info-btn');
  assert.equal(decl(rule, 'width'), '44px');
  assert.equal(decl(rule, 'height'), '44px');
  // Sharafat 96: the base circle is 40px now (was 28px) — still smaller
  // than the 44px header variant, and still a circle at 40px.
  assert.equal(decl(baseRule(components, '.help-info-btn'), 'width'), '40px');
  assert.equal(decl(baseRule(components, '.help-info-btn'), 'height'), '40px');
  // The field-mode 44px precedent is untouched.
  assert.match(components, /\.field-mode-head \.help-info-btn \{ width: 44px; height: 44px; \}/);
});

// ---- D4: the toolbar row is one 2-column row, no VIEW label ----------
// Customers search toolbar (user, 2026-11-21): the standalone VIEW label
// is gone and Compact list + Filters & sort share one 2-column grid row.
// The old test pinned the VIEW eyebrow (cust_group_view, eyebrow class,
// flex 1 1 100% rule) and a flex toolbar — all replaced by the grid.

test('toolbar: 2-column grid, no VIEW eyebrow; jump button unchanged', () => {
  assert.doesNotMatch(uiFeedbackJs, /cust_group_view/, 'setup no longer creates a VIEW eyebrow');
  assert.doesNotMatch(
    uiFeedbackJs,
    /eyebrow\.className = 'eyebrow cust-toolbar-eyebrow'/,
    'no toolbar eyebrow creation'
  );
  assert.doesNotMatch(uiFeedbackCss, /\.cust-list-toolbar \.eyebrow/, 'no toolbar eyebrow rule left');
  // Customers reorder (user, 2026-12-06): the toolbar is now the spec's
  // aligned flex row — the user explicitly overrode the deliberate
  // 2026-11-21 2-column grid design. Same gap and padding; no grid columns.
  assert.equal(decl(baseRule(uiFeedbackCss, '.cust-list-toolbar'), 'display'), 'flex');
  assert.equal(decl(baseRule(uiFeedbackCss, '.cust-list-toolbar'), 'align-items'), 'center');
  assert.doesNotMatch(baseRule(uiFeedbackCss, '.cust-list-toolbar'), /grid-template-columns/, 'no grid columns on the flex toolbar');
  assert.equal(decl(baseRule(uiFeedbackCss, '.cust-list-toolbar'), 'gap'), 'var(--space-2)'); // G38a
  assert.equal(decl(baseRule(uiFeedbackCss, '.cust-list-toolbar'), 'padding'), '0 22px var(--space-2-5)'); // G38a
});

// ---- D5: the filter panel gains a heading, stays put -----------------

test('filter panel: FILTERS & SORT heading on the stack summary, panel behind it', () => {
  // Customers stack batch: the panel sits behind a closed disclosure
  // and the summary carries the heading once; the old eyebrow inside
  // the panel is gone so the title never repeats when open.
  assert.match(
    html,
    /<summary class="cust-bulk-tools-summary cust-stack-summary"><span data-i18n="cust_filters_sort_heading">FILTERS &amp; SORT<\/span><span id="customerFiltersActiveSummary" class="cust-filters-active-summary" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:400;opacity:.75;margin-inline-start:8px" hidden><\/span><\/summary><section class="customer-filter-panel"/,
    'summary heading directly before the panel'
  );
  const panel = html.match(/<section class="customer-filter-panel"[^>]*>([\s\S]*?)<\/section>/);
  assert.ok(panel, 'expected the filter panel');
  assert.doesNotMatch(
    panel[1],
    /data-i18n="cust_filters_sort_heading"/,
    'heading not repeated inside the panel'
  );
  // No DOM move: the screen-router rule that puts the panel below the
  // list is untouched.
  assert.match(
    read('screen-router.css'),
    /body\.sr-screen-mode\[data-screen="customers"\] #customerPane > \.sr-moved-filters \{ order: 1; margin-top: 14px; \}/
  );
});

// ---- D6: the search help collapses -----------------------------------

test('search help: one closed details holding both sentences verbatim', () => {
  const details = html.match(/<details class="help-tip search-help"[^>]*>([\s\S]*?)<\/details>/);
  assert.ok(details, 'expected the search-help <details>');
  assert.doesNotMatch(details[0].slice(0, details[0].indexOf('>') + 1), /\bopen\b/, 'closed by default');
  // Customers search toolbar (user, 2026-11-21): the summary is icon-only
  // now — a 20px (i) next to the label, not a full-width "How search
  // works" row. The key survives as the summary's accessible name.
  assert.doesNotMatch(details[1], /<span data-i18n="cust_search_how_it_works">How search works<\/span>/, 'no full-width summary text left');
  assert.match(details[1], /<summary class="search-help-summary"[^>]*data-i18n-aria-label="cust_search_how_it_works"/, 'summary is named by the how-it-works key');
  assert.match(details[1], /<span class="help-icon" aria-hidden="true">i<\/span>/, 'the i affordance is kept');
  assert.ok(details[1].includes('data-i18n="cust_search_help"'), 'first sentence kept verbatim');
  assert.ok(details[1].includes('data-i18n="cust_search_field_help"'), 'second sentence kept verbatim');
  // The two permanent <p> walls are gone from outside the details.
  assert.doesNotMatch(html, /<p id="customerListSearchHelp" class="customer-list-search-help"/);
  // The input still describes itself by the help (id moved to the details).
  assert.match(html, /aria-describedby="customerListSearchHelp"/);
  assert.match(details[0], /id="customerListSearchHelp"/, 'id moved onto the details');
  // When open, the help renders at the 12px label floor (G35a 4b-3
  // raised it from 11px; intent preserved: never the old 9px).
  assert.equal(decl(baseRule(uiFeedbackCss, '.search-help .customer-list-search-help'), 'font-size'), 'var(--text-xs)');
  assert.match(baseRule(uiFeedbackCss, '.search-help:not([open]) .search-help-body'), /display:\s*none/);
});

test('search control row: field select capped, input is a full-width pill', () => {
  assert.equal(decl(baseRule(components, '.customer-search-field-select'), 'max-width'), '132px');
  // Customers search toolbar (user, 2026-11-21): the input is a full-width
  // pill in its own wrapper (icon + inline ✕), not a flex child sharing
  // the row with the select and an external Clear button. The old test
  // pinned flex: 1 1 0 + min-width: 0 on the input.
  const inputRule = baseRule(styles, '.customer-list-search-control input');
  assert.ok(/width:\s*100%/.test(inputRule), 'input is full-width');
  assert.equal(decl(inputRule, 'border-radius'), 'var(--radius-md)');
  assert.ok(/padding-inline-start:\s*38px/.test(inputRule), 'left padding clears the icon');
  assert.ok(/padding-inline-end:\s*48px/.test(inputRule), 'right padding clears the 44px inline ✕ (Customers E)');
  // The placeholder key is unchanged, so the full text still resolves.
  assert.match(html, /data-i18n-placeholder="cust_search_placeholder"/);
});

// ---- D7: the month panel is a grid -----------------------------------

test('month panel controls: two-column grid, Month row full-width', () => {
  const controls = baseRule(styles, '.new-customers-controls');
  assert.equal(decl(controls, 'display'), 'grid');
  assert.equal(decl(controls, 'grid-template-columns'), '1fr 1fr');
  assert.equal(decl(controls, 'gap'), '6px');
  const month = baseRule(styles, '.new-customers-month');
  assert.equal(decl(month, 'grid-column'), '1/-1');
  // Sharafat 95: the month label's zero offset is a logical margin now
  // (margin-inline-start: 0) so it stays on its own row in Urdu mode.
  assert.equal(decl(month, 'margin-inline-start'), '0');
  assert.doesNotMatch(month, /margin-inline-start:\s*auto/, 'no margin-inline-start:auto left to strand the label');
  // The native <select> is gone (2026-12-04: it opened Android's dark OS
  // radio popup) — the trigger button fills the row instead, keeping the
  // select's own 38px height / 8px radius / white input look.
  const trigger = baseRule(styles, '.new-customers-month-trigger');
  assert.equal(decl(trigger, 'flex'), '1');
  assert.equal(decl(trigger, 'height'), '38px');
  assert.equal(decl(trigger, 'border-radius'), 'var(--radius-xs)');
  // The rest of the panel is untouched: same margin, same list height.
  assert.match(baseRule(styles, '.new-customers-panel'), /margin:\s*0 var\(--space-2-5\) 14px/);
  assert.match(baseRule(styles, '.new-customers-list'), /max-height:\s*220px/);
});

// ---- New i18n keys ship in EN + UR -----------------------------------

test('new group labels ship in EN + UR together', async () => {
  const { TRANSLATIONS } = await import('../nav-language.js');
  const expected = {
    cust_group_add: ['ADD', 'شامل کریں'],
    cust_group_bulk_tools: ['BULK TOOLS', 'بلک ٹولز'],
    cust_bulk_tools: ['Bulk tools', 'بلک ٹولز'],
    cust_group_view: ['VIEW', 'منظر'],
    cust_search_how_it_works: ['How search works', 'تلاش کیسے کام کرتی ہے'],
    cust_filters_sort_heading: ['FILTERS & SORT', 'فلٹر اور ترتیب'],
  };
  for (const [key, [en, ur]] of Object.entries(expected)) {
    assert.equal(TRANSLATIONS.en[key], en, `en ${key}`);
    assert.equal(TRANSLATIONS.ur[key], ur, `ur ${key}`);
  }
});

// ---- No new hex; nothing else moved ----------------------------------

test('no new hex in any changed rule', () => {
  // Every rule this polish adds or touches is token-only (or reuses a
  // hex already in its file, which the design-tokens ratchet caps).
  for (const [css, selector] of [
    [uiFeedbackCss, '#customerPane .pane-heading-actions'],
    [uiFeedbackCss, '.cust-action-group'],
    [uiFeedbackCss, '.cust-action-row'],
    [uiFeedbackCss, '.cust-bulk-tools-summary'],
    [uiFeedbackCss, '#customerPane #addCustomerButton'],
    [uiFeedbackCss, '.search-help > summary'],
    [uiFeedbackCss, '.search-help .customer-list-search-help'],
    [styles, '.new-customers-controls'],
    [components, '#customerPane .pane-heading-actions .help-info-btn'],
    [components, '.customer-search-field-select'],
  ]) {
    assert.doesNotMatch(baseRule(css, selector), /#[0-9a-fA-F]{3,8}\b/, `${selector} adds no hex`);
  }
  // .action-btn-sm is hex-free since G42c dropped the defined-token
  // var(--green) fallback this polish originally left in place.
  assert.deepEqual(
    [...new Set(baseRule(dashboard, '.action-btn-sm').match(/#[0-9a-fA-F]{3,8}\b/g) || [])].sort(),
    [],
    '.action-btn-sm hex set empty (G42c)'
  );
  // .new-customers-month label colour rides the named
  // label-ink token since G14j9, so its hex set is empty.
  assert.deepEqual(
    [...new Set(baseRule(styles, '.new-customers-month').match(/#[0-9a-fA-F]{3,8}\b/g) || [])].sort(),
    [],
    '.new-customers-month hex set empty (G14j9)'
  );
});

test('the 17px side inset and the list-first order are untouched', () => {
  assert.match(uiFeedbackCss, /padding-inline: 17px;/, 'phone inset kept'); // slot6 RTL: same 17px inset, logical spelling
  // The roster pill bar and the customer list are untouched by this polish.
  assert.ok(html.includes('id="rosterPillBar"'), 'pill bar still present');
  assert.ok(html.includes('id="customerList"'), 'customer list still present');
  // The bottom nav is untouched (polish #25 owns it).
  assert.doesNotMatch(uiFeedbackCss, /\.mobile-bottom-nav/, 'no bottom-nav rule here');
});
