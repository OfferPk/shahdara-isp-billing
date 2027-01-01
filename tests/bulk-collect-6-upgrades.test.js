import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PAYMENT_METHODS } from '../core.js';
import {
  bulkMethodGroups, bulkMethodSheetHtml, bulkCalendarTitle, bulkCalendarHtml,
  bulkShortDate, pickRowHtml
} from '../bulk-collect.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = file => readFileSync(path.join(__dirname, '..', file), 'utf8');

// ---- Bulk Collect 6 upgrades (2026-12-06, user-told) ----

test('bulkMethodGroups: Digital / Bank first, Shop Cash counters second, never hardcoded', () => {
  const { digital, shop } = bulkMethodGroups(PAYMENT_METHODS);
  assert.deepEqual(digital, ['Cash', 'JazzCash', 'Easypaisa', 'NayaPay', 'Bank Transfer', 'Raast']);
  assert.deepEqual(shop, ['Cash at Waseem Abbasi shop', 'Cash at Hassan shop']);
  assert.deepEqual([...digital, ...shop].sort(), PAYMENT_METHODS.filter(m => !['Cash at Balla shop', 'Cash at Hassan Balla shop'].includes(m)).sort(), 'show list mein Balla shaklein nahi, ek hi Hassan naam');
  // The split derives from the "Cash at " prefix, not a hardcoded list.
  const custom = bulkMethodGroups(['Cash', 'Cash at Test shop', 'Raast']);
  assert.deepEqual(custom.digital, ['Cash', 'Raast']);
  assert.deepEqual(custom.shop, ['Cash at Test shop']);
  assert.deepEqual(bulkMethodGroups(null), { digital: [], shop: [] });
});

test('bulkMethodSheetHtml: every method exactly once, groups in order, selected marked', () => {
  const html = bulkMethodSheetHtml(PAYMENT_METHODS, 'JazzCash');
  for (const m of PAYMENT_METHODS) {
    const shown = !['Cash at Balla shop', 'Cash at Hassan Balla shop'].includes(m);
    assert.equal((html.match(new RegExp(`data-bulk-method-option="${m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`, 'g')) || []).length, shown ? 1 : 0, `${m} ${shown ? 'appears exactly once' : 'Balla shakl show nahi'}`);
  }
  assert.ok(html.indexOf('Digital / Bank') < html.indexOf('Shop Cash counters'), 'Digital / Bank group first');
  assert.ok(html.indexOf('Raast') < html.indexOf('Cash at Waseem Abbasi shop'), 'shop counters after the digital methods');
  assert.equal((html.match(/is-selected/g) || []).length, 1, 'exactly one selected option');
  assert.match(html, /data-bulk-method-option="JazzCash"[^>]*>[\s\S]*?✓/, 'the selected option carries the emerald check');
  assert.ok(!html.includes('<select'), 'the sheet has no native select in it');
  // A custom list renders from the argument — the sheet can never drift
  // from the array it is given.
  const custom = bulkMethodSheetHtml(['Cash', 'Cash at Test shop'], 'Cash');
  assert.ok(custom.includes('data-bulk-method-option="Cash at Test shop"'));
  assert.ok(!custom.includes('JazzCash'));
});

test('bulkCalendarTitle: "December 2026"', () => {
  assert.equal(bulkCalendarTitle(2026, 12), 'December 2026');
  assert.equal(bulkCalendarTitle(2027, 1), 'January 2027');
  assert.equal(bulkCalendarTitle(2024, 2), 'February 2024');
});

test('bulkCalendarHtml: December 2026 — 31 days, Tuesday 1st, today circled, future disabled', () => {
  const html = bulkCalendarHtml(2026, 12, { today: '2026-12-06', selected: '2026-12-06' });
  assert.equal((html.match(/data-bulk-cal-day="/g) || []).length, 31, '31 day buttons');
  assert.equal((html.match(/bc-cal-blank/g) || []).length, 2, 'Dec 1 2026 is a Tuesday: Sun + Mon blanks');
  assert.match(html, /<span class="bc-cal-blank" aria-hidden="true"><\/span><span class="bc-cal-blank" aria-hidden="true"><\/span><button[^>]*data-bulk-cal-day="2026-12-01"/, 'blanks lead, then the 1st');
  const today = html.match(/<button[^>]*data-bulk-cal-day="2026-12-06"[^>]*>/)[0];
  assert.ok(today.includes('is-today'), 'today is circled');
  assert.ok(today.includes('is-selected'), 'the batch date is the selected day');
  assert.ok(today.includes('aria-current="date"'), 'today carries aria-current');
  assert.ok(!today.includes('disabled'), 'today is tappable');
  assert.equal((html.match(/ disabled/g) || []).length, 25, 'days 7–31 are disabled (past today)');
  assert.ok(html.includes('data-bulk-cal-day="2026-12-07" disabled'), 'the 7th is disabled');
  assert.ok(html.includes('data-bulk-cal-day="2026-12-01"'), 'the 1st is enabled');
  assert.ok(html.includes('>31</button>'), 'the 31st renders');
});

test('bulkCalendarHtml: month boundaries — leap February, Sunday 1st, invalid month', () => {
  const leap = bulkCalendarHtml(2024, 2, { today: '2024-02-29', selected: '' });
  assert.equal((leap.match(/data-bulk-cal-day="/g) || []).length, 29, 'Feb 2024 has 29 days');
  assert.equal((leap.match(/bc-cal-blank/g) || []).length, 4, 'Feb 1 2024 is a Thursday: 4 blanks');
  const feb26 = bulkCalendarHtml(2026, 2, { today: '2026-02-01', selected: '' });
  assert.equal((feb26.match(/data-bulk-cal-day="/g) || []).length, 28, 'Feb 2026 has 28 days');
  assert.equal((feb26.match(/bc-cal-blank/g) || []).length, 0, 'Feb 1 2026 is a Sunday: no blanks');
  assert.equal(bulkCalendarHtml(2026, 13, { today: '2026-12-06' }), '', 'invalid month renders nothing');
  assert.equal(bulkCalendarHtml(2026, 0, { today: '2026-12-06' }), '', 'month 0 renders nothing');
});

test('bulkShortDate: M/D/YYYY, empty reads —, anything else passes through', () => {
  assert.equal(bulkShortDate('2026-12-06'), '12/6/2026');
  assert.equal(bulkShortDate('2026-01-05'), '1/5/2026');
  assert.equal(bulkShortDate(''), '—');
  assert.equal(bulkShortDate('not-a-date'), 'not-a-date');
});

test('PIN: open() always starts with the settings collapsed (fix #2)', () => {
  const src = read('bulk-collect.js');
  const openFn = src.slice(src.indexOf('function open()'), src.indexOf('function close()'));
  assert.ok(openFn.includes("card.classList.remove('bc-settings-open')"), 'open() removes the settings-open class');
  assert.ok(openFn.includes("settingsToggle.setAttribute('aria-expanded', 'false')"), 'open() resets aria-expanded');
  assert.ok(openFn.includes('syncMethodButton()'), 'open() re-syncs the method button');
  assert.ok(openFn.includes('syncDateButton()'), 'open() re-syncs the date button');
});

test('PIN: the method sheet writes through the hidden select change (fix #3)', () => {
  const src = read('bulk-collect.js');
  assert.ok(src.includes('<select id="bulkCollectMethod" hidden aria-hidden="true" tabindex="-1">'), 'the select stays in the DOM, hidden, as the value store');
  assert.ok(src.includes('bulkMethodSheetHtml(PAYMENT_METHODS, methodSelect.value'), 'the sheet renders from PAYMENT_METHODS at open time');
  assert.ok(src.includes("methodSelect.value = opt.getAttribute('data-bulk-method-option')"), 'a sheet tap sets the select value');
  assert.ok(src.includes("methodSelect.dispatchEvent(new Event('change'"), 'a sheet tap dispatches change, so the existing listener applies it');
  assert.ok(src.includes('<aside id="bulkCollectMethodSheet" class="mobile-action-sheet'), 'the sheet reuses the .mobile-action-sheet system');
  // The per-line review selects stay native — batch default scope only.
  assert.ok(src.includes('class="bc-review-method"'), 'review-line method selects are untouched');
});

test('PIN: the date sheet writes YYYY-MM-DD through the hidden date input change (fix #4)', () => {
  const src = read('bulk-collect.js');
  assert.ok(src.includes('<input id="bulkCollectDate" type="date" hidden required>'), 'the date input stays in the DOM, hidden, as the value store');
  assert.ok(src.includes("computePaymentDateChip(chip.getAttribute('data-bulk-date-chip')"), 'Today / Yesterday chips use the QC chip helpers');
  assert.ok(src.includes('dateInput.value = value;'), 'a chip / day tap writes the date input');
  assert.ok(src.includes("dateInput.dispatchEvent(new Event('change'"), 'a tap dispatches change, so the existing listener sets batch.date');
  assert.ok(src.includes('calGrid.innerHTML = bulkCalendarHtml(calYear, calMonth'), 'the calendar grid renders from the pure builder');
  assert.ok(src.includes("if (calNext) calNext.disabled = calYear === ty && calMonth === tm;"), 'next month is capped at the current month');
  assert.ok(src.includes('<aside id="bulkCollectDateSheet" class="mobile-action-sheet'), 'the date sheet reuses the .mobile-action-sheet system');
  assert.ok(src.includes('data-bulk-date-chip="today"'), 'Today chip exists');
  assert.ok(src.includes('data-bulk-date-chip="yesterday"'), 'Yesterday chip exists');
  assert.ok(!src.includes('showPicker'), 'no native date picker is invoked anywhere in bulk');
});

test('PIN: Esc closes the top sheet first, never the modal behind it', () => {
  const src = read('bulk-collect.js');
  const cancel = src.slice(src.indexOf("modal.addEventListener('cancel'"), src.indexOf("modal.addEventListener('close'"));
  assert.ok(cancel.includes('if (anySheetOpen()) { e.preventDefault(); closeOpenSheets(); return; }'), 'sheet-first Esc handling');
  assert.ok(!src.includes("doc.addEventListener('keydown'"), 'no separate document keydown handler racing the dialog cancel event');
});

test('PIN: the pills row keeps scrollbar-width none and carries the right-edge-only fade (fix #6)', () => {
  const css = read('bulk-collect.css');
  // G28 (31-2): pills row also contains its horizontal overscroll.
  assert.ok(css.includes('.bc-mohalla-pills { display: flex; gap: var(--space-1-5); overflow-x: auto; overflow-y: hidden; overscroll-behavior-x: contain; padding: var(--space-0-5); scrollbar-width: none;'), 'pills stay scrollbar-free');
  assert.ok(css.includes('mask-image: linear-gradient(to right, black 96%, transparent);'), 'right-edge-only fade at 96% (QC precedent)');
  // Slot6w: the left fade exists only as the [dir=rtl] mirror, where
  // inline-end is left; LTR still has no left fade dimming "All".
  assert.ok(css.includes('[dir="rtl"] .bc-mohalla-pills { mask-image: linear-gradient(to left'), 'RTL mirror fade');
  assert.equal((css.match(/mask-image: linear-gradient\(to left/g) || []).length, 2, 'left fade only in the RTL mirror pair');
});

test('PIN: no new i18n keys — bulk-collect.js stays hardcoded English', () => {
  const src = read('bulk-collect.js');
  assert.ok(!src.includes('i18n'), 'zero i18n references, so the new strings need no keys');
});

test('pickRowHtml keeps data-bulk-amount / data-bulk-add and the pending-dues prefill (fix #1)', () => {
  const row = { id: 'd', customerNumber: 45, name: 'Customer 45', area: 'Chamyaa', phone: '03000000045', status: 'due', totalDues: 1800, inBatch: false };
  const html = pickRowHtml(row, { amountValue: '1800' });
  assert.match(html, /<input class="bc-amount"[^>]*value="1800"[^>]*data-bulk-amount="d"/, 'amount prefill is the pending dues');
  assert.match(html, /<button[^>]*data-bulk-add="d"[^>]*>\+ Add<\/button>/, 'Add button keeps its delegation hook');
  assert.ok(html.includes('Customer 45'), 'name in the row');
  assert.ok(html.includes('Chamyaa · Due PKR 1,800'), 'area + due in the meta line');
});
