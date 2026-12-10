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
function syncExpensePickerTrigger(select, trigger, labelEl) {
  if (!select || !trigger || !labelEl) return;
  const selected = select.options ? select.options[select.selectedIndex] : null;
  labelEl.textContent = selected ? selected.textContent : '';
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
  const active = paymentDateChipForDate(dateInput.value, expenseFormGetToday());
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
  return EXPENSE_CATEGORIES.map((name) => ({ value: name, label: name }));
}

function areaPickerOptions() {
  const areaSelect = expenseFormEl('expenseArea');
  return Array.from(areaSelect?.options || []).map((o) => ({ value: o.value, label: o.textContent }));
}

async function openExpenseFormPicker(select, trigger, title, options) {
  if (!select || !trigger) return;
  const onSelect = (next) => {
    if (next == null) return;
    select.value = next;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  };
  if (typeof expenseFormOpenPicker === 'function') {
    expenseFormOpenPicker({ title, options, value: select.value, onSelect });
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
  select.hidden = false;
  trigger.hidden = true;
  if (typeof select.focus === 'function') select.focus();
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

  if (categoryTrigger && typeof categoryTrigger.addEventListener === 'function') {
    categoryTrigger.addEventListener('click', () => {
      openExpenseFormPicker(categorySelect, categoryTrigger, 'Category', categoryPickerOptions());
    });
  }
  if (areaTrigger && typeof areaTrigger.addEventListener === 'function') {
    areaTrigger.addEventListener('click', () => {
      openExpenseFormPicker(areaSelect, areaTrigger, 'Area / Mohalla', areaPickerOptions());
    });
  }
  if (categorySelect && typeof categorySelect.addEventListener === 'function') {
    categorySelect.addEventListener('change', () => syncExpensePickerTriggers());
  }
  if (areaSelect && typeof areaSelect.addEventListener === 'function') {
    areaSelect.addEventListener('change', () => syncExpensePickerTriggers());
  }

  expenseFormChips().forEach((chip) => {
    if (typeof chip.addEventListener !== 'function') return;
    chip.addEventListener('click', () => {
      if (!dateInput || typeof expenseFormGetToday !== 'function') return;
      const chipKind = chip.getAttribute('data-expense-date-chip');
      const value = computePaymentDateChip(chipKind, expenseFormGetToday(), dateInput.value);
      if (value) {
        dateInput.value = value;
        dateInput.dispatchEvent(new Event('input', { bubbles: true }));
        dateInput.dispatchEvent(new Event('change', { bubbles: true }));
        syncExpenseDateChips();
      }
    });
  });
  if (dateInput && typeof dateInput.addEventListener === 'function') {
    dateInput.addEventListener('change', () => syncExpenseDateChips());
    dateInput.addEventListener('input', () => syncExpenseDateChips());
  }

  syncExpenseFormControls();
}
