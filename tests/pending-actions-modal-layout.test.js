// Pending Actions modal layout — the 4 fixes from the user spec
// (2026-12-06): the 4 filter pills in a symmetrical 2x2 grid, the
// utility buttons in a 2-column grid with Clear full-width, Copy +
// close as identical 34x34 circles, and the phone on its own line so
// the meta line ends cleanly at the month (no trailing bullet).
//
// Measured (probe re-run, 360x800, 0 exceptions, fallback font —
// on-phone is the arbiter):
//   header 51px (was 61px); Copy 34x34 circle, radius 50%, padding 0,
//   icon-only; close 34x34 circle, bg #f1f5f9, glyph #334155.
//   Tabs 2x2 grid, container 96px (was 194px); each tile 137x44;
//   "Offline Queue" fits on one line at the <=480px 9px 10px padding
//   (D4 fallback; the spec 9px 12px applies above 480px).
//   Tools grid: Schedule 137 + Mark All Shared 137 on row 1, Clear
//   282 full-width on row 2; toolbar 201px (was 297px). Hidden
//   variant (both tools hidden): Schedule spans both columns, 282x34.
//   Meta line 20px, ONE line (was 40px, 2 lines), ends "Dec 2026";
//   phone on its own line below (18px, nowrap). Modal 679px (was
//   738px). The probe's phoneWrapped flag reads true because the phone
//   sits below the meta BY DESIGN now, on its own block line.
//
// This file pins the structure + CSS values that produce those
// numbers. It must NOT contain the bare parity digits (the plan591
// sweep counts every test file containing them) — so the parity total
// is never spelled out here, in code or comments.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const pageSrc = read('index.html');
const navSrc = read('nav.css');
const compSrc = read('components.css');
const pendingSrc = read('nav-pending-actions.js');
const langSrc = read('nav-language.js');

function rule(src, selector) {
  const at = src.indexOf(selector);
  assert.ok(at !== -1, `rule ${selector} must exist`);
  const close = src.indexOf('}', at);
  assert.ok(close !== -1, `rule ${selector} must close`);
  return src.slice(at, close + 1);
}

// --- §1: the 4 filter pills are a 2x2 grid ---

test('tabs: the 4 filter pills are a symmetrical 2x2 grid', () => {
  const tabs = rule(navSrc, '.pending-actions-tabs {');
  assert.match(tabs, /display:\s*grid/, 'tabs container is a grid');
  assert.match(tabs, /grid-template-columns:\s*1fr 1fr/, 'two equal columns');
  assert.match(tabs, /gap:\s*var\(--space-2\)/, '8px gap (G35b spacing token)');
  assert.doesNotMatch(tabs, /flex-wrap\s*:/, 'no wrap on a grid container');
  assert.doesNotMatch(tabs, /overflow-x\s*:/, 'no scroll on a grid container');
  assert.ok(!navSrc.includes('.pending-actions-tabs::-webkit-scrollbar'), 'the scrollbar rule is gone');
  const tab = rule(navSrc, '.pending-actions-tab {');
  assert.match(tab, /display:\s*flex/, 'each tile is flex');
  assert.match(tab, /justify-content:\s*space-between/, 'label left + count right');
  assert.match(tab, /padding:\s*9px var\(--space-3\)/, 'spec tile padding (G39a: 12px spacing token)');
  assert.match(tab, /border-radius:\s*var\(--ds-radius\)/, 'tile radius (G39a: 12px radius token)');
  // The <=480px block tightens the tile padding (D4 fallback) so the
  // widest tile ("Offline Queue") fits its column at 360px.
  assert.match(navSrc, /\.pending-actions-tab\s*\{\s*padding:\s*9px var\(--space-2-5\);/, 'narrow tile padding is 9px 10px (D4 fallback, G39a spacing token)');
});

// --- §2: the tab labels are shortened (EN + UR) ---

test('labels: the tab labels are shortened (EN + UR), prefixes kept', () => {
  assert.ok(langSrc.includes("pending_tab_receipts: 'WhatsApp'"), 'EN receipts tab is WhatsApp');
  assert.ok(langSrc.includes("pending_tab_promises: '🤝 Promises'"), 'EN promises tab is Promises');
  assert.ok(langSrc.includes("pending_tab_receipts: 'واٹس ایپ'"), 'UR receipts tab is shortened');
  assert.ok(langSrc.includes("pending_tab_promises: '🤝 وعدے'"), 'UR promises tab is shortened');
  assert.ok(!langSrc.includes('WhatsApp Receipts'), 'the long receipts label is gone');
  assert.ok(!langSrc.includes('Promises Due'), 'the long promises label is gone');
  assert.ok(langSrc.includes("pending_tab_offline: '💾 Offline Queue'"), 'Offline Queue is NOT shortened (the user did not ask)');
  assert.ok(langSrc.includes("pending_tab_all: 'All Pending'"), 'All Pending is unchanged');
});

// --- §3: the utility buttons are a 2-column grid, Clear full-width ---

test('tools: Schedule + Mark All Shared share a row, Clear spans full-width', () => {
  const tools = rule(navSrc, '.pending-actions-quick-tools {');
  assert.match(tools, /display:\s*grid/, 'tools container is a grid');
  assert.match(tools, /grid-template-columns:\s*1fr 1fr/, 'two equal columns');
  assert.match(tools, /gap:\s*var\(--space-2\)/, '8px gap (G35b spacing token)');
  assert.doesNotMatch(tools, /flex-wrap\s*:/, 'no wrap on a grid container');
  const clear = rule(navSrc, '#pendingActionsModal #pendingActionsClearNoPhoneBtn {');
  assert.match(clear, /grid-column:\s*1 \/ -1/, 'Clear spans both columns');
  assert.match(clear, /width:\s*100%/, 'Clear is full-width');
  assert.match(clear, /justify-content:\s*center/, 'Clear label centres');
});

// --- §4: Copy + close are identical 34x34 circles ---

test('header buttons: Copy + close are identical 34x34 circles', () => {
  const copy = rule(compSrc, '#pendingActionsModal .pending-header-icon-btn {');
  assert.match(copy, /width:\s*34px;/, 'Copy is 34px wide (G44b flag-free, id scope wins)');
  assert.match(copy, /height:\s*34px;/, 'Copy is 34px tall (G44b)');
  assert.match(copy, /min-width:\s*34px;/, 'Copy min-width 34px (G44b)');
  assert.match(copy, /min-height:\s*34px !important/, 'Copy min-height 34px');
  assert.match(copy, /border-radius:\s*50%/, 'Copy is a circle');
  assert.match(copy, /padding:\s*0;/, 'Copy has no padding (G44b)');
  assert.match(copy, /background:\s*var\(--color-slate-100\)/, 'Copy uses the sweep background token');
  assert.match(copy, /color:\s*var\(--color-slate-700\)/, 'Copy uses the sweep glyph token');
  assert.match(copy, /border:\s*var\(--border-width\) solid var\(--ds-line\)/, 'Copy uses the sweep border token'); // G13z5: width rides exact token
  // G44d: double-id specificity wins without important flags.
  const close = rule(navSrc, '#pendingActionsModal #closePendingActionsModalBtn {');
  assert.match(close, /width:\s*var\(--control-34\)/, 'close is 34px wide');
  assert.match(close, /height:\s*var\(--control-34\)/, 'close is 34px tall');
  assert.match(close, /min-width:\s*var\(--control-34\)/, 'close min-width 34px');
  assert.match(close, /min-height:\s*var\(--control-34\)/, 'close min-height 34px');
  assert.match(close, /border-radius:\s*50%/, 'close is a circle');
  assert.match(close, /background:\s*var\(--color-slate-100\)/, 'close uses the sweep background token');
  assert.match(close, /color:\s*var\(--color-slate-700\)/, 'close uses the sweep glyph token');
  assert.match(close, /border:\s*var\(--border-width\) solid var\(--ds-line\)/, 'close uses the sweep border token'); // G13r3: 1px width rides the exact token
  // Copy is icon-only: no text span in the markup, aria-label kept.
  const copyAt = pageSrc.indexOf('pendingActionsCopyDigestBtn');
  const copyBtn = pageSrc.slice(copyAt, pageSrc.indexOf('</button>', copyAt));
  assert.ok(copyBtn.includes('aria-label="Copy action list"'), 'Copy keeps its aria-label');
  assert.ok(!copyBtn.includes('pending_copy_list'), 'Copy has no text span');
  assert.ok(copyBtn.includes('data-ds-icon="Copy"'), 'Copy keeps its icon');
  // The close keeps its text glyph (the sweep does the SVG conversion).
  assert.ok(pageSrc.includes('>✕</button>'), 'close keeps the text glyph');
  // The <=380px text-hiding rule is gone with the text span.
  assert.ok(!navSrc.includes('@media (max-width: 380px)'), 'the 380px text-hiding rule is gone');
  // The key is gone from the language file (unused after the span removal).
  assert.ok(!langSrc.includes('pending_copy_list'), 'pending_copy_list is removed');
});

// --- §5: the meta line ends at the month, the phone is on its own line ---

test('meta line: ends at the month, phone on its own block line', () => {
  // The metaLine template ends at the month — no phone, no trailing bullet.
  assert.ok(!pendingSrc.includes(' • <span class="pending-phone-nowrap">'), 'the phone is not in the meta line');
  assert.ok(pendingSrc.includes('const metaLine = `Rs.'), 'the metaLine template exists');
  // The phoneLine template carries the nowrap span (+ Add Phone when no phone).
  assert.ok(pendingSrc.includes('const phoneLine = `<span class="pending-phone-nowrap">'), 'the phoneLine template exists');
  assert.ok(pendingSrc.includes('+ Add Phone'), 'Add Phone lives on the phone line');
  // The card body renders both lines.
  assert.ok(pendingSrc.includes('<div class="pending-card-meta-line">${metaLine}</div>'), 'meta line div');
  assert.ok(pendingSrc.includes('<div class="pending-card-phone-line">${phoneLine}</div>'), 'phone line div');
  // The phone line is styled; the nowrap span is kept inside it.
  const phoneLineRule = rule(compSrc, '.pending-card-phone-line {');
  assert.match(phoneLineRule, /font-size:\s*0\.84rem/, 'phone line matches the meta size');
  const nowrap = rule(navSrc, '.pending-actions-modal .pending-phone-nowrap {');
  assert.match(nowrap, /white-space:\s*nowrap/, 'phone never splits');
});

// --- §6: the hidden states stay balanced (D7) ---

test('hidden states: a lone Schedule Promise spans both columns (D7)', () => {
  // The JS still hides the two buttons when their counts are zero.
  assert.ok(pendingSrc.includes('markAllSharedBtn.hidden = summary.counts.unsharedReceipts === 0'), 'Mark All Shared hides when nothing is unshared');
  assert.ok(pendingSrc.includes('clearNoPhoneBtn.hidden = noPhoneCount === 0'), 'Clear hides when nothing is no-phone');
  // The :has() rule spans the lone Schedule button across both columns.
  const d7 = rule(navSrc, '.pending-actions-quick-tools:has(> #pendingActionsMarkAllSharedBtn[hidden]) #toggleSchedulePromiseFormBtn {');
  assert.match(d7, /grid-column:\s*1 \/ -1/, 'lone Schedule spans both columns');
});
