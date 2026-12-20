// G42c8: duplicate close minimum / splice print flags demoted; generic flagged close rule and later print rule still govern.
// G38d re-pin: 10px padding/margin in space-token form (value-identical).
// G42j: slate muted literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
// Connection & Installation strip + sheet fixes (user spec 2026-12-07):
// a one-tap shortcut strip directly below the phone in the top Customer
// Profile card replaces the old standalone Connection row (one entry
// point only); the install-group cards lose the 999px oval; the duplicate
// lineman fee row is gone; the sheet sits above the bottom nav (1055,
// below the 1060 toast); the ✕ close becomes a 34×34 circle with a 16px
// SVG X. Pattern-fake values only — no figure from any user screenshot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const dir = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(join(dir, '..', name), 'utf8');
const app = read('app.js');
const index = read('index.html');
const styles = read('styles.css');
const navCss = read('nav.css');

const CLOSE_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

// The strip summary builder is pure (formatAmount + t are the only free
// names) — extract it and run it with stubbed formatters.
function stripSummaryFn() {
  const start = app.indexOf('function profileConnectionStripSummary(customer) {');
  assert.notEqual(start, -1, 'profileConnectionStripSummary must exist');
  const end = app.indexOf('\nfunction renderDetail() {', start);
  assert.notEqual(end, -1, 'the summary function must end before renderDetail');
  const src = app.slice(start, end);
  const formatAmount = (n) => `PKR ${Number(n).toLocaleString('en-US')}`;
  const t = (key) => (key === 'prof_not_set' ? 'Not set' : key);
  return new Function('formatAmount', 't', `${src}\nreturn profileConnectionStripSummary;`)(formatAmount, t);
}

test('strip: the static element sits below the title row in the top profile card, spanning its full width, with the user-spec’d emerald style', () => {
  const stripAt = index.indexOf('id="profileConnectionStrip"');
  assert.notEqual(stripAt, -1, 'the strip must exist in the static header markup');
  assert.ok(stripAt > index.indexOf('id="profileWhatsAppButtonDisabled"'), 'the strip must sit below the phone actions');
  // The strip is a direct child of the card, directly under the title
  // row (name + phone + badge) — NOT inside the identity copy: the
  // 360px probe showed the title truncating to "Conn…" in the ~235px
  // identity column, while the full card width fits title + summary.
  assert.ok(stripAt > index.indexOf('profile-status-stack'), 'the strip must sit below the title row');
  assert.ok(stripAt < index.indexOf('profileTopPhoneRow'), 'the strip must sit above the phone field row');
  assert.ok(index.includes('id="profileConnectionStripTitle"'), 'the strip title has its own span for the i18n fill');
  assert.ok(index.includes('id="profileConnectionStripSummary"'), 'the strip summary has its own span for the live fill');
  assert.ok(index.includes('🔌'), 'the strip keeps the user-specified plug glyph');
  const rule = styles.match(/\.profile-connection-strip\{[^}]*\}/);
  assert.ok(rule, 'the strip rule must exist');
  for (const part of ['background:var(--ds-success-bg)', 'border:1px solid var(--color-success-border-soft)', 'border-radius:var(--radius-sm)', 'padding:9px var(--space-3)', 'justify-content:space-between', 'color:var(--ink)', 'width:100%', 'font:600 12px/1.3 var(--font-sans)']) {
    assert.ok(rule[0].includes(part), `the strip rule must carry ${part}`);
  }
  assert.ok(styles.includes('#profileConnectionStripTitle{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'),
    'the title still truncates with an ellipsis as a safety net for very long summaries — it must not wrap or overflow');
});

test('strip: renderDetail fills the title + summary from the existing keys; the wiring opens the sheet', () => {
  assert.ok(app.includes("connectionStripTitle.textContent = t('prof_sec_connection')"),
    'the strip title uses the existing prof_sec_connection key');
  assert.ok(app.includes('profileConnectionStripSummary(customer)'),
    'the strip summary comes from the summary builder');
  assert.ok(app.includes("connectionStrip.onclick = () => openProfileSectionSheet('connection')"),
    'tapping the strip opens the connection sheet');
  assert.ok(!app.includes('prof_connection_strip'), 'no new i18n key — the strip reuses existing keys');
});

test('strip: the summary builder formats fee · fibre, or Not set', () => {
  const summary = stripSummaryFn();
  assert.equal(summary({ connectionFee: 15000, fiberMeters: 500 }), 'PKR 15,000 · 500m', 'fee + fibre join with ·');
  assert.equal(summary({ connectionFee: 15000 }), 'PKR 15,000', 'fee alone shows without a dangling separator');
  assert.equal(summary({ fiberMeters: 500 }), '500m', 'fibre alone shows without a dangling separator');
  assert.equal(summary({}), 'Not set', 'neither part set reads Not set');
  assert.equal(summary({ connectionFee: null, fiberMeters: undefined }), 'Not set', 'null/undefined parts read Not set');
  assert.equal(summary({ connectionFee: 0, fiberMeters: 0 }), 'PKR 0 · 0m', 'a real 0 is a figure — 0m counts as set');
  assert.equal(summary({ connectionFee: '15000', fiberMeters: '500' }), 'PKR 15,000 · 500m', 'numeric strings coerce');
  assert.equal(summary({ connectionFee: Number.NaN }), 'Not set', 'a non-finite fee reads Not set');
});

test('strip: the old connection row is gone — one entry point only', () => {
  assert.ok(!app.includes('profileInfoConnectionRowHtml'), 'the standalone connection card const is gone');
  assert.ok(!app.includes('${profileInfoConnectionRowHtml}'), 'the assembly no longer interpolates the old row');
  assert.ok(!app.includes('profile-info-grouped-list--top'), 'the --top wrapper class is gone from app.js');
  assert.ok(!styles.includes('profile-info-grouped-list--top'), 'the --top rule is gone from styles.css');
  const listAt = app.indexOf('const profileInfoGroupedListHtml = ');
  assert.notEqual(listAt, -1, 'the grouped list must still exist');
  const list = app.slice(listAt, listAt + 4000);
  for (const key of ['network', 'hardware', 'history']) {
    assert.ok(list.includes(`data-profile-info-row="${key}"`), `${key} must stay in the lower grouped list`);
  }
});

test('sheet: install cards are 12px neutral cards, not 999px ovals', () => {
  const rule = styles.match(/\.profile-info-group--install \.profile-readonly-field\{[^}]*\}/);
  assert.ok(rule, 'the install card rule must exist');
  for (const part of ['border-radius:var(--ds-radius)', 'padding:var(--space-2-5) var(--space-3)', 'background:#f8fafc', 'border:1px solid #e2e8f0']) {
    assert.ok(rule[0].includes(part), `the install card must carry ${part}`);
  }
  assert.ok(!/\.profile-info-group--install \.profile-readonly-field\{[^}]*999px/.test(styles),
    'no install card may keep the 999px oval');
  const dt = styles.match(/\.profile-info-group--install \.profile-readonly-field dt\{[^}]*\}/);
  assert.ok(dt && dt[0].includes('color:var(--color-slate-500)'), 'install labels are neutral slate');
  const dd = styles.match(/\.profile-info-group--install \.profile-readonly-field dd\{[^}]*\}/);
  assert.ok(dd && dd[0].includes('color:var(--color-slate-900)') && dd[0].includes('font-weight:700') && dd[0].includes('font-variant-numeric:tabular-nums'),
    'install values are bold dark tabular numbers');
  assert.ok(styles.includes('.profile-info-group--install .profile-readonly-field--summary-emerald{background:#dcfce7;border-color:var(--color-success-border-green)}'),
    'the install-cost summary row keeps the soft emerald tint');
  assert.ok(styles.includes('.profile-info-group--install .profile-readonly-field--summary-amber{background:#fef3c7;border-color:var(--color-pending-border)}'), // G14j5 pending-border ride
    'the partial total row takes the soft amber tint');
  assert.ok(styles.includes('[data-theme="dark"] .profile-info-group--install .profile-readonly-field dd{color:rgb(15 23 42)}'), // G42ap dark9 respelling, same value
    'the dark theme keeps dark values on the light cards (the shared dark dd rule would otherwise win)');
});

test('sheet: install-cost + total span full width; the lineman fee appears exactly once', () => {
  assert.ok(app.includes("[t('prof_field_install'), installationCostProfileLine(customer), true, '', '', '', 'connection', 'profile-readonly-field--summary-emerald']"),
    'the install-cost row is full-width with the emerald summary class');
  assert.ok(app.includes("[t('prof_field_install_total'), investmentTotalDisplay, true, '', '', '', 'connection', investmentBreakdown.missing.length ? 'profile-readonly-field--summary-amber' : '']"),
    'the total row is full-width with the amber class exactly when a component is missing');
  assert.equal((app.match(/prof_field_lineman_fee/g) || []).length, 2,
    'the lineman label appears twice in app.js: once as the install breakdown row, once as the edit-form label lookup (the stored-field duplicate row is gone)');
  // Dedicated Installations section (Phase 11, D5): the install rows moved
  // into the installSheetRows const — the lineman row lives there now, and
  // the fragments literal only passes the visible rows through.
  const installAt = app.indexOf('const installSheetRows = ');
  assert.notEqual(installAt, -1, 'the install rows const must exist');
  const install = app.slice(installAt, app.indexOf('\n', installAt));
  assert.equal((install.match(/prof_field_lineman_fee/g) || []).length, 1,
    'exactly one lineman fee row remains in the install group — the duplicate is gone');
  assert.ok(app.includes("[t('prof_field_lineman_fee'), breakdownRow(investmentBreakdown.lineman)"),
    'the kept row is the breakdown row');
  assert.ok(!app.includes('profileEmptyMoney(customer.linemanInstallFee)'),
    'the stored-field row is gone — the breakdown value IS the stored fee verbatim');
});

test('sheet: z-index 1055 sits above the nav and below the toast; bottom padding honours the safe area', () => {
  // G13v9: sheet gained overflow-wrap anywhere in the nav clip close audit; z-index unchanged.
  // G14e0 re-pin: same 1055 step, now ridden on --z-1055.
  assert.ok(navCss.includes('#profileSectionSheet {\n  overflow-wrap: anywhere;\n  z-index: var(--z-1055);'), 'the sheet overrides to 1055, above the 1050 nav');
  assert.ok(navCss.includes('#profileSectionSheetBackdrop {\n  z-index: 1054;'), 'the backdrop sits one below the sheet');
  assert.ok(navCss.includes('padding-bottom: max(var(--space-6), env(safe-area-inset-bottom))'), 'the sheet bottom padding honours the safe area');
  // G10a (40-5): the shared sheet/backdrop rose above the nav too
  // (calc(var(--z-modal) + 10) = 1070 over var(--z-modal) = 1060);
  // the profile pair stays id-scoped at 1055/1054, still above the nav.
  assert.ok(/\.mobile-action-sheet \{[^}]*z-index: calc\(var\(--z-modal\) \+ 10\)/.test(navCss), 'the shared sheet class sits at calc(var\(--z-modal) + 10)');
  assert.ok(/\.mobile-action-sheet-backdrop \{[^}]*z-index: var\(--z-modal\)/.test(navCss), 'the shared backdrop class sits at var\(--z-modal)');
});

test('sheet: the close is a 34px circle with a 16px SVG X; restore puts the X back', () => {
  const button = index.match(/<button id="profileSectionSheetClose"[^>]*>(.*?)<\/button>/);
  assert.ok(button, 'the sheet close button must exist');
  assert.equal(button[1], CLOSE_SVG, 'the static close shows the 16px SVG X, not a bare ✕ glyph');
  const rule = styles.match(/\.profile-section-sheet:not\(\.profile-delete-centered\) #profileSectionSheetClose \{[^}]*\}/);
  assert.ok(rule, 'the id-scoped close override must exist');
  for (const part of ['width: 34px', 'height: 34px', 'min-width: 34px', 'min-height: 34px;', 'border-radius: 50%', 'background: var(--color-slate-100)', 'color: var(--color-slate-700)', 'border: 1px solid var(--ds-line)' /* G14g2 hex7: pair rides exact tokens */]) {
    assert.ok(rule[0].includes(part), `the close rule must carry ${part}`);
  }
  assert.ok(!rule[0].includes('width: 44px'), 'the close is no longer the 44px square');
  assert.ok(!rule[0].includes('var(--color-overdue)'), 'the override must not re-apply the red token');
  // P3-4a: the sweep hover rule now lives inside @media (hover: hover) —
  // same selector, same background; only the guard moved around it. The
  // old assertion pinned the unguarded literal text, so it is updated to
  // the guarded form (intent preserved: the close still has its sweep
  // hover state, and it must not apply on touch).
  assert.ok(styles.includes('@media (hover: hover) {\n  .profile-section-sheet:not(.profile-delete-centered) #profileSectionSheetClose:hover {\n    background: #e2e8f0;\n  }\n}'),
    'the close has the sweep hover state');
  assert.ok(styles.includes('.profile-section-sheet:not(.profile-delete-centered) #profileSectionSheetClose:active {\n  transform: scale(0.95);\n}'),
    'the close has the sweep press state');
  const svgConst = app.match(/const PROFILE_SHEET_CLOSE_SVG = '([^']*)';/);
  assert.ok(svgConst, 'the close SVG constant must exist');
  assert.equal(svgConst[1], CLOSE_SVG, 'the constant must stay byte-identical to the static markup');
  assert.ok(app.includes("closeBtn.innerHTML = PROFILE_SHEET_CLOSE_SVG;"), 'restore puts the SVG X back, not a text glyph');
  assert.ok(!app.includes("closeBtn.textContent = '✕'"), 'no restore path may put the bare ✕ glyph back');
});
