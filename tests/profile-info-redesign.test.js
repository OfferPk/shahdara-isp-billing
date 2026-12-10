// Profile Info-tab redesign (user decision 2026-11-22) — the Network,
// Hardware and History sections render as native rows in ONE grouped
// inset list instead of three <details> boxes; Connection renders as a
// one-tap strip below the phone in the top profile card (user spec
// 2026-12-07 — supersedes the 2026-12-04 own-card decision). A row tap
// opens a bottom sheet with that section's fields; the Danger zone box
// is gone, replaced by a slim standalone Delete Customer row opening a
// confirmation bottom sheet; the top tabs lose their number prefixes.
// NOT pinning, 0 parity literals.
//
// Harness: source-level, like the neighbour pin tests — read app.js,
// index.html, styles.css, nav.js, nav.css and profile-sections.js as
// text and assert on the rendered shapes. profile-sections.js is
// imported directly (pure module, no DOM) to pin its store intact.
// Synthetic data only — no real customer names, no realistic phone
// numbers (pattern-fake digits only).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(join(dir, '..', name), 'utf8');
const app = read('app.js');
const index = read('index.html');
const styles = read('styles.css');
const navJs = read('nav.js');
const navCss = read('nav.css');
const profileSections = await import(pathToFileURL(join(dir, '..', 'profile-sections.js')).href);

const SECTION_KEYS = ['connection', 'network', 'hardware', 'history'];

// The grouped-list rows live in the profile view render; slice it out.
function viewSlice() {
  const start = app.indexOf('const profileSectionCustomerHtml = profileDetailSectionHtml(');
  const end = app.indexOf("$('#customerProfileView').innerHTML =", start);
  assert.notEqual(start, -1, 'profile view render must exist');
  assert.notEqual(end, -1, 'profile view innerHTML assignment must exist');
  return app.slice(start, end);
}

// The delete routine block. The delegated handler body moved into the
// shared requestDeleteCustomer routine (user decision 2026-12-02 — the
// directory card exposes the same delete), so the sheet + snapshot +
// purge + delete + Undo sequence is sliced from the routine now, not
// from the delegation branch.
function deleteHandlerSlice() {
  const start = app.indexOf('function requestDeleteCustomer(customer)');
  assert.notEqual(start, -1, 'shared delete routine must exist');
  const end = app.indexOf('});', start);
  assert.notEqual(end, -1, 'delete routine must close');
  return app.slice(start, end);
}

test('C1: Network, Hardware and History render as rows in ONE grouped inset list, not three <details> boxes; Connection is the strip below the phone', () => {
  const view = viewSlice();
  // One container holds the three rows now: the standalone Connection
  // card is gone (user spec 2026-12-07 — the one-tap strip below the
  // phone in the top profile card replaced it; one entry point only).
  assert.ok(
    view.includes('profile-info-grouped-list'),
    'the view must render the grouped-list container for the three sections',
  );
  for (const key of ['network', 'hardware', 'history']) {
    assert.ok(
      view.includes(`data-profile-info-row="${key}"`),
      `${key} must render as a grouped-list row`,
    );
    assert.ok(
      !view.includes(`profileDetailSectionHtml({ key: '${key}'`),
      `${key} must no longer render as a <details> section shell`,
    );
  }
  assert.ok(
    !view.includes('data-profile-info-row="connection"'),
    'connection must no longer render as a grouped-list row — the strip replaced it',
  );
  assert.ok(
    !view.includes(`profileDetailSectionHtml({ key: 'connection'`),
    'connection must no longer render as a <details> section shell',
  );
  assert.equal(
    (view.match(/<div class="profile-info-grouped-list/g) || []).length,
    1,
    'exactly one grouped-list container (the lower list)',
  );
  const stripAt = index.indexOf('id="profileConnectionStrip"');
  assert.notEqual(stripAt, -1, 'the connection strip must exist in the static header markup');
  assert.ok(app.includes("connectionStrip.onclick = () => openProfileSectionSheet('connection')"), 'the strip opens the connection sheet on tap');
});

test('C1b: the Connection strip replaces the card between the yellow Next due strip and Customer Information, and the lower list holds exactly Network, Hardware and History', () => {
  // Source-level order pin (same assembly-line slice as the phase-A
  // order test): header strip < customer, no connection card between
  // them; the strip itself is static HTML below the phone actions
  // (user spec 2026-12-07 — the card is gone, one entry point only).
  const start = app.indexOf("$('#customerProfileView').innerHTML = ");
  assert.notEqual(start, -1, 'view assembly must exist');
  const assembly = app.slice(start, app.indexOf('\n', start));
  const stripAt = assembly.indexOf('${profileHeaderStripSectionHtml}');
  const customerAt = assembly.indexOf('${profileSectionCustomerHtml}');
  assert.ok(stripAt !== -1 && customerAt !== -1, 'header strip and customer must both be in the assembly');
  assert.ok(stripAt < customerAt, 'the header strip must precede Customer Information');
  assert.ok(!assembly.includes('${profileInfoConnectionRowHtml}'), 'no connection card in the assembly — the strip replaced it');
  const stripEl = index.indexOf('id="profileConnectionStrip"');
  assert.notEqual(stripEl, -1, 'the strip must exist in the static header markup');
  assert.ok(stripEl > index.indexOf('id="profileWhatsAppButtonDisabled"'), 'the strip must sit below the phone actions');
  const listAt = app.indexOf('const profileInfoGroupedListHtml = ');
  assert.notEqual(listAt, -1, 'profileInfoGroupedListHtml must exist');
  const list = app.slice(listAt, listAt + 4000);
  for (const key of ['network', 'hardware', 'history']) {
    assert.ok(list.includes(`data-profile-info-row="${key}"`), `${key} must stay in the lower grouped list`);
  }
  assert.ok(!list.includes('data-profile-info-row="connection"'), 'connection must not be duplicated in the lower list');
});

test('C2: each row is a 56px native touch target with squircle + title + subtitle + one right chevron, no Edit, no down-chevron; Connection is the strip', () => {
  const view = viewSlice();
  // Connection is the strip below the phone now (user spec 2026-12-07),
  // not a fourth row — the row shape pins cover the three live rows.
  for (const key of ['network', 'hardware', 'history']) {
    const rowStart = view.indexOf(`data-profile-info-row="${key}"`);
    assert.notEqual(rowStart, -1, `${key} row must exist`);
    const rowEnd = view.indexOf('</button>', rowStart);
    const row = view.slice(rowStart, rowEnd === -1 ? rowStart + 1200 : rowEnd);
    assert.ok(row.includes('profile-info-row-icon'), `${key} row must carry the icon squircle`);
    assert.ok(row.includes('profile-info-row-title'), `${key} row must carry a 1-line title`);
    assert.ok(row.includes('profile-info-row-subtitle'), `${key} row must carry a 1-line subtitle`);
    assert.ok(row.includes('ChevronRight') || row.includes('profile-info-row-chevron'), `${key} row must carry a single right chevron`);
    assert.ok(!row.includes('profile-section-edit'), `${key} row must carry no Edit button`);
    assert.ok(!row.includes('⌄'), `${key} row must carry no downward chevron`);
  }
  // The row rules: 56px floor, squircle 36px, subtitle truncation.
  assert.match(styles, /\.profile-info-row\{[^}]*min-height:\s*56px/, 'row rule must set the 56px touch target');
  assert.match(styles, /\.profile-info-row-icon\{[^}]*width:\s*36px/, 'squircle rule must be 36px (w-9)');
  assert.match(styles, /\.profile-info-row-subtitle\{[^}]*text-overflow:\s*ellipsis/, 'subtitle rule must truncate');
  // The strip is the connection entry point now: a button with the
  // plug glyph, the title, a live summary and the chevron.
  const stripAt = index.indexOf('id="profileConnectionStrip"');
  assert.notEqual(stripAt, -1, 'the connection strip must exist in the static header markup');
  const strip = index.slice(stripAt, stripAt + 600);
  assert.ok(strip.includes('🔌'), 'the strip carries the plug glyph');
  assert.ok(strip.includes('id="profileConnectionStripTitle"'), 'the strip carries its title');
  assert.ok(strip.includes('id="profileConnectionStripSummary"'), 'the strip carries its live summary');
  assert.ok(strip.includes('›'), 'the strip carries the chevron');
});

test('C3: row subtitles show real values or muted Not set — never the bare dash pair', () => {
  // The subtitle helper is new code: it must exist, it must build the
  // subtitles from the same per-part dash expressions the old
  // summaries used, and it must map a fully-empty subtitle to the
  // muted Not set text instead of rendering '— · —'. The helper's
  // connection branch is now unused (user spec 2026-12-07 — the strip
  // uses profileConnectionStripSummary instead) but stays, with its
  // per-part dash expressions pinned.
  const at = app.indexOf('profileInfoRowSubtitle');
  assert.notEqual(at, -1, 'a row-subtitle helper must exist');
  const helper = app.slice(at, at + 2500);
  assert.ok(helper.includes('customer.connectionDate ? humanDate(customer.connectionDate) : PROFILE_EMPTY_DASH'), 'connection subtitle must still dash an empty date per part');
  assert.ok(helper.includes('profileEmptyMoney(customer.connectionFee)'), 'connection subtitle must still dash an empty fee per part');
  assert.ok(helper.includes('profileEmptyText(customer.pppoeUsername)'), 'network subtitle must still dash an empty PPPoE username per part');
  assert.ok(helper.includes('profileEmptyText(customer.macAddress)'), 'network subtitle must still dash an empty MAC per part');
  assert.ok(helper.includes('profileEmptyText(customer.routerModel)'), 'hardware subtitle must still dash an empty router model per part');
  assert.ok(helper.includes('profileEmptyText(custodyFields.serialNumber)'), 'hardware subtitle must still dash an empty custody serial per part');
  assert.ok(helper.includes("t('prof_not_set')"), 'a fully-empty row subtitle must read the Not set text');
  // …and the three live rows must use the helper for their subtitles.
  // Connection is the strip now (user spec 2026-12-07) — its summary
  // comes from profileConnectionStripSummary, not this helper.
  const view = viewSlice();
  for (const key of ['network', 'hardware', 'history']) {
    assert.ok(view.includes(`profileInfoRowSubtitle('${key}'`) || view.includes(`profileInfoRowSubtitle("${key}"`), `${key} row must use the subtitle helper`);
  }
  assert.ok(app.includes('profileConnectionStripSummary(customer)'), 'the strip summary comes from its own builder');
});

test('C4: tapping a row opens a slide-up bottom sheet with drag handle + backdrop', () => {
  // The sheet element + backdrop exist in the static markup and reuse
  // the mobile-action-sheet slide-up pattern (nav.css:950-1000).
  assert.ok(index.includes('id="profileSectionSheet"'), 'the section sheet element must exist');
  assert.ok(index.includes('id="profileSectionSheetBackdrop"'), 'the section sheet backdrop must exist');
  assert.ok(index.includes('sheet-handle'), 'the sheet must carry a drag handle');
  assert.ok(navCss.includes('.mobile-action-sheet'), 'the sheet must reuse the slide-up sheet CSS');
  // Row taps are delegated to an open function.
  assert.ok(app.includes('openProfileSectionSheet('), 'a sheet-open function must exist');
  assert.ok(/data-profile-info-row/.test(app), 'row taps must be delegated by data attribute');
});

test('C5: the sheet shows that section’s fields and an Edit entry into the form', () => {
  // The sheet-open function is new code: it must exist, and within its
  // neighbourhood it must render the section body HTML verbatim (the
  // same bodies the <details> sections showed — no field lost or
  // rebuilt) plus an Edit control that opens the form at the section.
  const at = app.indexOf('openProfileSectionSheet');
  assert.notEqual(at, -1, 'the sheet-open function must exist');
  const fn = app.slice(at, at + 4000);
  for (const key of SECTION_KEYS) {
    const bodyVar = `profileSection${key[0].toUpperCase() + key.slice(1)}Body`;
    assert.ok(fn.includes(bodyVar), `${key} body must be rendered inside the sheet`);
  }
  assert.ok(fn.includes('data-profile-section-edit'), 'the sheet must carry an Edit control per section');
  assert.ok(fn.includes('openProfileFormAtSection('), 'the sheet Edit must open the form at the section');
});

test('C6: the bulky Danger zone box is gone; Delete is a static button in the header action group (no slim row stands alone any more)', () => {
  assert.ok(!app.includes('class="profile-danger-zone"'), 'the danger-zone box must be gone from app.js');
  assert.ok(!index.includes('profile-danger-zone'), 'the danger-zone box must be gone from index.html');
  assert.ok(!styles.includes('.profile-danger-zone'), 'the danger-zone CSS must be gone');
  assert.ok(!app.includes("t('prof_danger_zone_title')"), 'the Danger zone heading must be gone from the render');
  // Profile Archive | Delete (user decision 2026-12-06) REVERSES the
  // 2026-11-22 Info-tab move: Delete is static markup in the header
  // action group, not a row rendered by app.js. The id lives exactly
  // once in index.html …
  assert.equal((index.match(/id="deleteCustomerButton"/g) || []).length, 1, 'exactly one static Delete control keeps the id');
  // … plus the single direct load-time listener in app.js.
  assert.equal((app.match(/deleteCustomerButton/g) || []).length, 1, 'exactly one reference in app.js: the direct load-time listener');
  assert.ok(!app.includes('profile-delete-row'), 'the slim delete row is gone from app.js');
  assert.ok(app.includes("t('prof_action_delete')"), 'the card Delete label still reuses the existing Delete customer key');
});

test('C7: the delete row opens a confirmation bottom sheet; confirm still snapshots, purges, deletes and offers the 5-second Undo', () => {
  const handler = deleteHandlerSlice();
  // No appConfirm dialog for this button any more — the row opens a sheet.
  assert.ok(!handler.includes('appConfirm'), 'the delete tap must not open the old appConfirm dialog');
  assert.ok(handler.includes('Sheet') || handler.includes('sheet'), 'the delete tap must open a confirmation sheet');
  // The destructive sequence is verbatim.
  assert.ok(handler.includes('snapshotBeforeDestructiveAction'), 'confirm must snapshot before deleting');
  assert.ok(handler.includes('purgeCustomerHistoryFromStorage'), 'confirm must purge the per-customer history stores');
  assert.ok(handler.includes('deleteCustomer(state, customer.id)'), 'confirm must delete the customer record');
  assert.ok(handler.includes('duration:5000'), 'the deleted toast must keep the 5-second Undo window');
  assert.ok(handler.includes("actionLabel:'Undo'"), 'the deleted toast must keep the Undo action');
  assert.ok(handler.includes('restoreCustomerHistoryToStorage'), 'Undo must restore the purged history');
});

test('C8: the top tabs read Billing, Info, Complaints, Baqaya with no number prefixes', () => {
  assert.ok(!index.includes('profile-tab-number'), 'no number span may remain in the tab bar');
  for (const [id, key] of [['profileTabBilling', 'prof_tab_billing'], ['profileTabInfo', 'prof_tab_info'], ['profileTabComplaints', 'prof_tab_complaints'], ['profileTabBaqaya', 'prof_tab_baqaya']]) {
    const at = index.indexOf(`id="${id}"`);
    assert.notEqual(at, -1, `${id} must exist`);
    const btn = index.slice(at, index.indexOf('</button>', at));
    assert.ok(btn.includes(`data-i18n="${key}"`), `${id} must keep its label key`);
    assert.ok(!btn.includes('1·') && !btn.includes('2·') && !btn.includes('3·') && !btn.includes('4·'), `${id} must carry no number prefix`);
  }
});

test('S1: Customer, Service and Financial sections still render as <details> shells', () => {
  const view = viewSlice();
  for (const key of ['customer', 'service', 'financial']) {
    assert.ok(view.includes(`profileDetailSectionHtml({ key: '${key}'`), `${key} must keep its <details> shell`);
  }
});

test('S2: the new grouped-list / row / sheet / delete-row rules use tokens only (no new hex)', () => {
  const rules = styles.match(/\.profile-info-(grouped-list|row|row-icon|row-title|row-subtitle|row-chevron)[^{]*\{[^}]*\}|\.profile-delete-row[^{]*\{[^}]*\}|\.profile-section-sheet[^{]*\{[^}]*\}/g) || [];
  const stripped = styles.replace(/\.profile-info-(grouped-list|row|row-icon|row-title|row-subtitle|row-chevron)[^{]*\{[^}]*\}|\.profile-delete-row[^{]*\{[^}]*\}|\.profile-section-sheet[^{]*\{[^}]*\}/g, '');
  const baselineHexes = new Set((stripped.match(/#[0-9a-fA-F]{3,8}/g) || []).map((h) => h.toLowerCase()));
  for (const rule of rules) {
    for (const hex of rule.match(/#[0-9a-fA-F]{3,8}/g) || []) {
      assert.ok(baselineHexes.has(hex.toLowerCase()), `new hex ${hex} in ${rule.slice(0, 60)}`);
    }
  }
});

test('S3: profile-sections.js is untouched — the open/closed store still covers all seven keys', () => {
  assert.deepEqual(profileSections.PROFILE_SECTION_KEYS, ['customer', 'service', 'financial', 'connection', 'network', 'hardware', 'history']);
  assert.equal(profileSections.PROFILE_SECTION_OPEN_KEY, 'shahdara_profile_section_open_v1');
  assert.deepEqual(profileSections.PROFILE_SECTION_DEFAULT_OPEN, {
    customer: true, service: true, financial: true,
    connection: false, network: false, hardware: false, history: false,
  });
});

test('B1: the History row carries no Edit entry (zero form fields, as today)', () => {
  const view = viewSlice();
  const rowStart = view.indexOf('data-profile-info-row="history"');
  assert.notEqual(rowStart, -1, 'history row must exist');
  const rowEnd = view.indexOf('</button>', rowStart);
  const row = view.slice(rowStart, rowEnd === -1 ? rowStart + 1200 : rowEnd);
  assert.ok(!row.includes('profile-section-edit'), 'history row must carry no Edit button');
});

test('B2: the section sheet closes via backdrop tap, Escape and swipe-down (the mobile-action-sheet behaviours)', () => {
  const sheetJs = app + '\n' + navJs;
  assert.ok(sheetJs.includes('profileSectionSheetBackdrop'), 'the sheet backdrop must be wired');
  assert.ok(/Escape/.test(sheetJs), 'Escape must close a sheet');
  assert.ok(navJs.includes('touchmove') || app.includes('touchmove'), 'swipe-down must dismiss the sheet');
});
