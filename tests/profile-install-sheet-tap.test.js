// G42c8: duplicate close minimum / splice print flags demoted; generic flagged close rule and later print rule still govern.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { runInNewContext } from 'node:vm';

const dir = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(join(dir, '..', name), 'utf8');
const app = read('app.js');
const index = read('index.html');
const styles = read('styles.css');

// Connection & Installation sheet fix (user spec 2026-12-05, 9:34 PM
// screenshot): tapping ANY field did nothing, the close button was a big
// red circle with a back arrow, and the literal text
// "profile-info-group-install" leaked as visible text next to the first
// field. D1: tap a field opens its editor; D2: close redesigned as the
// sixth documented ✕ exception; D3: the leak is removed at the source in
// all four groups (location/install/network/hardware). Pattern-fake
// values only — no figure from the user's screenshot anywhere.

function groupsLiteral() {
  const start = app.indexOf('const profileInfoGroupFragments = {');
  assert.notEqual(start, -1, 'fragments object must exist');
  return app.slice(start, app.indexOf('\n', start));
}

function groupMarkupFunctions() {
  // Same extraction as profile-polish-d: the two functions are pure
  // except for the escapeHtml + PROFILE_EMPTY_DASH sandbox.
  const start = app.indexOf('function profileReadonlyField(');
  assert.notEqual(start, -1, 'profileReadonlyField must exist');
  const markupStart = app.indexOf('function profileInfoGroupMarkup(');
  assert.notEqual(markupStart, -1, 'profileInfoGroupMarkup must exist');
  const end = app.indexOf('\n}\n', markupStart);
  assert.notEqual(end, -1, 'profileInfoGroupMarkup must end cleanly');
  const src = app.slice(start, end + 3);
  const escapeHtml = (value) => String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return runInNewContext(`${src}\nprofileInfoGroupMarkup;`, { escapeHtml, PROFILE_EMPTY_DASH: '—' });
}

function installSlice() {
  // Dedicated Installations section (Phase 11, D5): the 12 install row
  // tuples moved out of the fragments literal into their own const
  // (installSheetRows) so the sheet can hide the empty ones — the
  // tuples themselves are byte-identical, so the D1 tap targets and
  // derived markers are pinned here, at the const.
  const start = app.indexOf('const installSheetRows = ');
  assert.notEqual(start, -1, 'installSheetRows must exist');
  return app.slice(start, app.indexOf('\n', start));
}

function openSheetSlice() {
  const start = app.indexOf('function openProfileSectionSheet(key)');
  assert.notEqual(start, -1, 'openProfileSectionSheet must exist');
  const end = app.indexOf('\n  // Polish #28 Phase A', start);
  assert.notEqual(end, -1, 'openProfileSectionSheet must end cleanly');
  return app.slice(start, end);
}

function wiringHelperSlice() {
  const start = app.indexOf('function wireProfileSectionSheetFieldTaps(content)');
  assert.notEqual(start, -1, 'wireProfileSectionSheetFieldTaps must exist');
  const end = app.indexOf('\n  // Profile Info-tab redesign', start);
  assert.notEqual(end, -1, 'wireProfileSectionSheetFieldTaps must end cleanly');
  return app.slice(start, end);
}

test('install sheet: direct rows carry their edit-form control ids (D1)', () => {
  const install = installSlice();
  const targets = {
    connStart: "'connectionDateInput'",
    connFee: "'connectionFeeInput'",
    fiber: "'fiberMetersInput'",
    lineman: "'linemanInstallFeeInput'",
    fiberRate: "'fiberPerMeterRateInput'",
    routerPrice: "'routerPriceInput'",
    mcCost: "'mediaConverterCostInput'",
    installOther: "'otherInstallCostInput'",
  };
  for (const [field, id] of Object.entries(targets)) {
    assert.ok(install.includes(id), `${field} must tap to ${id}`);
  }
  // Fiber cost is derived (meters x rate) — it opens the meters control,
  // the primary input; the rate has its own row above.
  assert.ok(install.includes("[t('prof_field_fiber_cost'), breakdownRow(investmentBreakdown.fiber), false, '', 'fiberMetersInput']"),
    'fiber cost taps to the meters control');
});

test('install sheet: the three derived rows carry the section fallback marker, not an invented control (D1)', () => {
  const install = installSlice();
  const markers = install.split("'', '', 'connection'").length - 1;
  assert.equal(markers, 3, 'exactly the three derived rows (install-cost line, total, recovery) carry the section marker');
  // Connection & Installation strip (user decision 2026-12-07): the
  // install-cost and total rows are full-width now and carry an 8th
  // tuple element (the summary tint class); the section marker is
  // unchanged and the recovery row is byte-identical to before.
  assert.ok(install.includes("[t('prof_field_install'), installationCostProfileLine(customer), true, '', '', '', 'connection', 'profile-readonly-field--summary-emerald']"),
    'install-cost line opens the form at the connection section');
  assert.ok(install.includes("[t('prof_field_install_total'), investmentTotalDisplay, true, '', '', '', 'connection', investmentBreakdown.missing.length ? 'profile-readonly-field--summary-amber' : '']"),
    'total investment opens the form at the connection section');
  assert.ok(install.includes("[t('prof_field_install_recovery'), investmentRecoveryDisplay, false, '', '', '', 'connection']"),
    'investment recovery opens the form at the connection section');
});

test('install sheet: a derived row renders the section marker tappable (renderer)', () => {
  const markup = groupMarkupFunctions();
  const html = markup('Connection', [['Total installation investment', 'Rs 1,000', false, '', '', '', 'connection']], '', 'profile-info-group--install');
  assert.ok(html.includes('data-profile-section-edit="connection"'), 'the section marker is the section key');
  assert.ok(html.includes('tabindex="0" role="button"'), 'keyboard-focusable with a button role');
  assert.ok(html.includes('profile-readonly-field--tap'), 'the tap class marks it tappable');
  assert.ok(!html.includes('data-profile-field-edit'), 'no invented control id on a derived row');
});

test('install sheet: a direct row renders its edit target (renderer)', () => {
  const markup = groupMarkupFunctions();
  const html = markup('Connection', [['Connection fee', 'Rs 1,000', false, '', 'connectionFeeInput']], '', 'profile-info-group--install');
  assert.ok(html.includes('data-profile-field-edit="connectionFeeInput"'), 'the tap target is the edit-form control id');
  assert.ok(html.includes('profile-readonly-field--tap'), 'the tap class marks it tappable');
});

test('install sheet: a row with neither target stays plain text (renderer)', () => {
  const markup = groupMarkupFunctions();
  const html = markup('Connection', [['Connection fee', '—']], '', 'profile-info-group--install');
  assert.ok(!html.includes('data-profile-field-edit'), 'no tap attribute without a target');
  assert.ok(!html.includes('data-profile-section-edit'), 'no section attribute without a marker');
  assert.ok(!html.includes('profile-readonly-field--tap'), 'no tap class without a target');
});

test('install sheet: the four groups ride the extraClass route — no leaked class text (D3)', () => {
  const groups = groupsLiteral();
  for (const group of ['location', 'network', 'hardware']) {
    assert.ok(groups.includes(`]], '', 'profile-info-group--${group}'`), `${group} takes its class via the 4th argument (extraClass)`);
    assert.ok(!groups.includes(`]], 'profile-info-group--${group}'`), `${group} must not pass its class as the 3rd argument (visible HTML)`);
  }
  // Dedicated Installations section (Phase 11, D5 — fixed 2026-12-09):
  // the VIEW fragment passes the full rows const — still with its class
  // as the 4th argument — and the SHEET body is a filtered sibling that
  // passes installSheetVisibleRows plus the prompt (the view keeps its
  // dash rows per Plan 502 / Phase B Req 3; only the sheet hides them).
  assert.ok(groups.includes(`installSheetRows, '', 'profile-info-group--install')`),
    'install takes its class via the 4th argument (extraClass), rows via the full const');
  assert.ok(app.includes("profileSectionConnectionBodySheet = `${profileInfoGroupMarkup(t('prof_group_connection'), installSheetVisibleRows, '', 'profile-info-group--install')}${installSheetPromptHtml}`"),
    'the sheet body renders the filtered rows plus the prompt');
  assert.ok(!groups.includes(`]], 'profile-info-group--install'`), 'install must not pass its class as the 3rd argument (visible HTML)');
});

test('install sheet: the install section carries its class, so the green pills render (D3)', () => {
  const markup = groupMarkupFunctions();
  const html = markup('Connection', [['Connection fee', 'Rs 1,000']], '', 'profile-info-group--install');
  assert.ok(html.startsWith('<section class="profile-info-group profile-info-group--install"><h4>Connection</h4>'),
    'the class lands on the section');
  assert.equal(html.split('profile-info-group--install').length - 1, 1,
    'the class string appears exactly once — in the class attribute, never as a bare text node');
});

test('install sheet: the sheet wires field taps per open, closing first (D1 wiring)', () => {
  const sheet = openSheetSlice();
  assert.ok(sheet.includes('content.innerHTML = bodyByKey[key]'), 'the sheet content is injected per open');
  assert.ok(sheet.includes('wireProfileSectionSheetFieldTaps(content)'), 'the tap wiring runs after the content is set');
  const helper = wiringHelperSlice();
  assert.ok(helper.includes("content.querySelectorAll('[data-profile-field-edit]')"), 'the wiring queries the tap targets inside the sheet content');
  assert.ok(helper.includes("content.querySelectorAll('[data-profile-section-edit]')"), 'the wiring queries the section markers inside the sheet content');
  assert.ok(helper.includes("jumpToProfileErrorTarget({ kind: 'field', id: field.dataset.profileFieldEdit })"),
    'a direct tap jumps to the field, like the in-view wiring');
  assert.ok(helper.includes("openProfileFormAtSection(field.dataset.profileSectionEdit)"),
    'a derived tap opens the form at its section');
  assert.ok(helper.indexOf('closeProfileSectionSheet()') < helper.indexOf('jumpToProfileErrorTarget'),
    'the sheet closes before the form opens (or the form would open behind it)');
  assert.ok(helper.includes("if (event.key === 'Enter' || event.key === ' ')"), 'keyboard users get the same jump via Enter/Space');
});

test('install sheet: the close button is a 34px soft-slate circle with a 16px SVG X (D2, superseded 2026-12-07)', () => {
  // Connection & Installation strip (user decision 2026-12-07): the
  // 44px neutral ✕ square is superseded by the global close sweep's
  // unified form — a 34×34 circle with an SVG X. The static markup
  // carries the SVG; the id rule carries the circle.
  assert.ok(index.includes('id="profileSectionSheetClose" class="sheet-close-btn" type="button" aria-label="Close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>'),
    'the static close button shows the SVG X');
  const rule = styles.match(/\.profile-section-sheet:not\(\.profile-delete-centered\) #profileSectionSheetClose \{[^}]*\}/);
  assert.ok(rule, 'the id-scoped close override must exist');
  assert.ok(rule[0].includes('width: 34px') && rule[0].includes('height: 34px'), 'the close is a 34px tap target');
  assert.ok(rule[0].includes('min-height: 34px;'), 'the 34px minimum beats the 44px !important floor (the probe measured 34×44 before the !important)');
  assert.ok(rule[0].includes('border-radius: 50%'), 'the close is a circle');
  assert.ok(rule[0].includes('background: var(--color-slate-100)'), 'the close background is soft slate, not overdue-red (G14g2 hex7 token ride)');
  assert.ok(rule[0].includes('color: var(--color-slate-700)'), 'the close icon is slate (G14g2 hex7 token ride)');
  assert.ok(!rule[0].includes('width: 44px'), 'the override must not keep the 44px square');
  assert.ok(!rule[0].includes('var(--color-overdue)'), 'the override must not re-apply the red token');
});

test('install sheet: the delete-confirm trash badge still swaps in and restores the SVG X (D2 guard)', () => {
  // Connection & Installation strip (user decision 2026-12-07): restore
  // puts the SVG X back via innerHTML (the constant is byte-identical
  // to the static markup) — the bare ✕ glyph is gone everywhere.
  assert.ok(app.includes("dsIcon('Trash2', 20)"), 'the delete open still renders the Trash2 badge (20px)');
  const restore = app.slice(app.indexOf('function restoreProfileSectionSheetCloseButton()'));
  assert.ok(restore.startsWith("function restoreProfileSectionSheetCloseButton() {\n  const closeBtn = document.getElementById('profileSectionSheetClose');\n  if (!closeBtn) return;\n  closeBtn.innerHTML = PROFILE_SHEET_CLOSE_SVG;"),
    'the restore function puts the SVG X back, not ↩');
  const badge = styles.match(/\.mobile-action-sheet\.profile-delete-centered \.sheet-close-btn \{[^}]*\}/);
  assert.ok(badge && badge[0].includes('background: #fef2f2') && badge[0].includes('color: #dc2626'),
    'the soft-red badge rules are untouched');
});

test('install sheet: the month-picker sheet close is the unified SVG X (sweep, D2 scope)', () => {
  const monthMatch = index.match(/<button id="newCustomersMonthSheetClose"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(monthMatch, 'the month-picker sheet close exists');
  assert.ok(monthMatch[1].includes('<svg') && monthMatch[1].includes('M18 6 6 18'),
    'the month-picker sheet close is the SVG X (the sweep supersedes its ↩; the profile-sheet ✕ outlier above is untouched)');
});
