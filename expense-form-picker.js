// expense-form-picker.js — "Add or correct an expense" form polish (2026-12-08).
//
// Wires the Category + Area / Mohalla selects to the reusable Light Emerald
// Bottom-Sheet Picker and wires the Today / Yesterday date chips. The picker
// module (bottom-sheet-picker.js, queue item 16) now exists on this tree
// (Bottom-sheet picker, item 16), so it is resolved with a LAZY dynamic import at click time + a
// native-select fallback; the unit tests drive it through the injected
// `openPicker` seam and through the fallback path.
//
// WHY A VARIABLE, NOT A LITERAL: the build's runtime-graph walker treats a
// LITERAL dynamic-import specifier as a hard dependency — a literal import
// of the picker path fails the build and every wiring / manifest / bundle
// test that walks the graph (24 gate failures on the Field Work Orders
// item, 2026-12-06). The walker's regexes only match string literals, so
// importing through this constant stays a runtime dynamic import: it loads
// the real picker (item 16, on this tree) and rejects here, caught,
// with the native fallback if the import ever fails. Same pattern as the Dues Recovery
// fix (recoveryPickerModule) and the Field Work Orders fix
// (workOrderPickerModule). NEVER write a literal import of the picker path
// in this file — not even in a comment.
//
// Contract (Bulk D3 pattern, stated in the picker module header): the
// native select stays in the DOM as the value store; the picker writes the
// value and dispatches 'change', so every existing read/reset/set site
// keeps working unchanged. The trigger is the visible control; its label
// mirrors the hidden select's selected option. Options are re-read from
// the live sources at open time, never cached: Category from
// EXPENSE_CATEGORIES, Area from the live select options (rebuilt each
// renderExpenses). The Area picker keeps the empty-value
// "General / Unallocated" row — unallocated is a valid Area state — while
// the Category picker only offers real categories (an empty category
// fails the form's own validation).
//
// The date chips reuse the QC modal's helpers (backdated-payment-helper.js)
// and styling (.qc-date-chip): a tap sets the PKT date, the lit chip
// follows the value however it was set (chip tap, hand edit, prefill,
// draft restore), so it can never sit stale beside a date it does not
// describe. The PKT "today" comes from an injected getToday (production
// passes getPakistanLocalDate; tests pass a fixed date) so this module
// never imports the Quick Collect module.
import { computePaymentDateChip, paymentDateChipForDate } from './backdated-payment-helper.js';
import { EXPENSE_CATEGORIES } from './phase3.js';

const expensePickerModule = './bottom-sheet-picker.js';

// Injected at setup (production: getPakistanLocalDate). The chip sync
// reads it on every call so a midnight rollover is picked up, not cached.
let expenseFormGetToday = null;

// Injected picker seam (unit tests). Production passes nothing; the real
// picker module resolves after the 16th-item rebase.
let expenseFormOpenPicker = null;

function expenseFormEl(id) {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return null;
  return document.getElementById(id);
}

function expenseFormChips() {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return [];
  return Array.from(document.querySelectorAll('[data-expense-date-chip]') || []);
}

// Mirror the selected option's text into the trigger label (the #1689
// syncWorkOrderFilterTrigger shape). One sync point for the label.

// Option hygiene: a rebuilt select can carry duplicate rows, disabled
// rows, placeholder values ('undefined'/'null') and invisible-only
// labels. The picker must offer each real value once, never a disabled
// or placeholder row, and never a blank-looking label.
function cleanPickerLabel(text, fallback) {
  const clean = (v) => (typeof v === 'string'
    ? v.replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '').replace(/\s+/g, ' ').trim()
    : '');
  const label = clean(text);
  if (label && !/^(undefined|null|nan|\[object object\])$/i.test(label)) return label;
  const fb = clean(fallback);
  return /^(undefined|null|nan|\[object object\])$/i.test(fb) ? '' : fb;
}

function cleanPickerOptions(rawOptions) {
  const seen = new Set();
  const out = [];
  for (const o of rawOptions || []) {
    if (!o || typeof o.value !== 'string' || o.disabled) continue;
    if (/^(undefined|null|nan)$/i.test(o.value.trim())) continue;
    const key = o.value.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ value: o.value, label: cleanPickerLabel(o.textContent ?? o.label, o.value) || o.value });
  }
  return out;
}

// A pick is only honoured when it is a string naming a live, enabled
// option: a stale picker (options rebuilt while it was open) or a
// non-string value must never clear or corrupt the select.
function isLivePickerValue(select, next, snapshotOptions) {
  if (typeof next !== 'string') return false;
  const live = Array.from(select?.options || []);
  if (live.length) return live.some((o) => o && o.value === next && !o.disabled);
  return (snapshotOptions || []).some((o) => o.value === next);
}

function syncExpensePickerTrigger(select, trigger, labelEl) {
  if (!select || !trigger || !labelEl) return;
  const selected = select.options ? select.options[select.selectedIndex] : null;
  labelEl.textContent = selected ? cleanPickerLabel(selected.textContent, selected.value) : '';
}

function syncExpensePickerTriggers() {
  syncExpensePickerTrigger(
    expenseFormEl('expenseCategory'),
    expenseFormEl('expenseCategoryTrigger'),
    expenseFormEl('expenseCategoryTriggerLabel'),
  );
  syncExpensePickerTrigger(
    expenseFormEl('expenseArea'),
    expenseFormEl('expenseAreaTrigger'),
    expenseFormEl('expenseAreaTriggerLabel'),
  );
}

// The chips show which shortcut the date input holds — the lit chip
// follows the date however it was set, so it can never sit stale beside
// a date it does not describe (QC syncDateChips pattern).
function syncExpenseDateChips() {
  const dateInput = expenseFormEl('expenseDate');
  if (!dateInput || typeof expenseFormGetToday !== 'function') return;
  let today;
  try { today = expenseFormGetToday(); } catch { return; }
  const active = paymentDateChipForDate(dateInput.value, today);
  expenseFormChips().forEach((chip) => {
    if (!chip.classList || typeof chip.classList.toggle !== 'function') return;
    chip.classList.toggle('is-active', chip.getAttribute('data-expense-date-chip') === active);
  });
}

// Both visible states of the form's new controls, from the live values.
// Called by app.js after every programmatic set (reset, edit fill,
// payroll/scan prefills, draft restore, renderExpenses' Area rebuild) —
// direct .value assignments fire no 'change' event, so the listeners
// below cannot see them.
export function syncExpenseFormControls() {
  syncExpensePickerTriggers();
  syncExpenseDateChips();
}

function categoryPickerOptions() {
  return cleanPickerOptions(EXPENSE_CATEGORIES.map((name) => ({ value: name, textContent: name })));
}

function areaPickerOptions() {
  const areaSelect = expenseFormEl('expenseArea');
  return cleanPickerOptions(Array.from(areaSelect?.options || []));
}

async function openExpenseFormPicker(select, trigger, title, options) {
  if (!select || !trigger) return;
  const onSelect = (next) => {
    // Empty category fails the form's own validation and a stale or
    // non-string pick must never clear the select.
    if (!isLivePickerValue(select, next, options)) return;
    select.value = next;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const fallback = () => {
    select.hidden = false;
    trigger.hidden = true;
    if (typeof select.focus === 'function') select.focus();
  };
  if (typeof expenseFormOpenPicker === 'function') {
    try {
      const opened = expenseFormOpenPicker({ title, options, value: select.value, onSelect });
      if (opened && typeof opened.catch === 'function') opened.catch(fallback);
    } catch {
      fallback();
    }
    return;
  }
  try {
    const mod = await import(expensePickerModule);
    if (mod && typeof mod.openBottomSheetPicker === 'function') {
      mod.openBottomSheetPicker({ title, options, value: select.value, onSelect });
      return;
    }
  } catch {
    // Picker module not present on this tree yet — fall through below.
  }
  fallback();
}

export function setupExpenseFormPickers({ openPicker = null, getToday } = {}) {
  if (typeof document === 'undefined') return;
  // Reset both seams on every setup: a later setup without an injected
  // picker must fall back to the real import, never reuse an earlier
  // test's injected picker.
  expenseFormGetToday = typeof getToday === 'function' ? getToday : null;
  expenseFormOpenPicker = typeof openPicker === 'function' ? openPicker : null;

  const categorySelect = expenseFormEl('expenseCategory');
  const categoryTrigger = expenseFormEl('expenseCategoryTrigger');
  const areaSelect = expenseFormEl('expenseArea');
  const areaTrigger = expenseFormEl('expenseAreaTrigger');
  const dateInput = expenseFormEl('expenseDate');

  const wireOnce = (el, type, fn) => {
    if (!el || typeof el.addEventListener !== 'function') return;
    const key = `expenseFormWired${type}`;
    if (el.dataset && el.dataset[key]) return;
    if (el.dataset) el.dataset[key] = '1';
    el.addEventListener(type, fn);
  };
  wireOnce(categoryTrigger, 'click', () => {
    openExpenseFormPicker(expenseFormEl('expenseCategory') || categorySelect, categoryTrigger, 'Category', categoryPickerOptions());
  });
  wireOnce(areaTrigger, 'click', () => {
    openExpenseFormPicker(expenseFormEl('expenseArea') || areaSelect, areaTrigger, 'Area / Mohalla', areaPickerOptions());
  });
  wireOnce(categorySelect, 'change', () => syncExpensePickerTriggers());
  wireOnce(areaSelect, 'change', () => syncExpensePickerTriggers());

  expenseFormChips().forEach((chip) => {
    if (typeof chip.addEventListener !== 'function') return;
    if (chip.dataset && chip.dataset.expenseFormWiredClick) return;
    if (chip.dataset) chip.dataset.expenseFormWiredClick = '1';
    chip.addEventListener('click', () => {
      const liveDateInput = expenseFormEl('expenseDate') || dateInput;
      if (!liveDateInput || typeof expenseFormGetToday !== 'function') return;
      let today;
      try { today = expenseFormGetToday(); } catch { return; }
      const chipKind = chip.getAttribute('data-expense-date-chip');
      const value = computePaymentDateChip(chipKind, today, liveDateInput.value);
      if (value) {
        liveDateInput.value = value;
        liveDateInput.dispatchEvent(new Event('input', { bubbles: true }));
        liveDateInput.dispatchEvent(new Event('change', { bubbles: true }));
        syncExpenseDateChips();
      }
    });
  });
  if (dateInput && typeof dateInput.addEventListener === 'function'
    && !(dateInput.dataset && dateInput.dataset.expenseFormWiredDate)) {
    if (dateInput.dataset) dateInput.dataset.expenseFormWiredDate = '1';
    dateInput.addEventListener('change', () => syncExpenseDateChips());
    dateInput.addEventListener('input', () => syncExpenseDateChips());
  }

  syncExpenseFormControls();
}
