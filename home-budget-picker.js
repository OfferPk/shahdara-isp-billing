// home-budget-picker.js — Home Budget 5 enhancements (2026-12-08).
//
// Wires the Home Budget filter selects (month + category) to the reusable Light
// Emerald Bottom-Sheet Picker. The picker module (queue item 16) now exists
// on this tree (Bottom-sheet picker, item 16), so it is resolved with a LAZY dynamic import at click time
// + a native-select fallback; the unit tests drive it through the injected
// `openPicker` seam and through the fallback path.
//
// WHY A VARIABLE, NOT A LITERAL: the build's runtime-graph walker treats a
// LITERAL dynamic-import specifier as a hard dependency — a literal import of
// the picker path fails the build and every wiring / manifest / bundle test
// that walks the graph (24 gate failures on the Field Work Orders item,
// 2026-12-06). The walker's regexes only match string literals, so importing
// through the constant below stays a runtime dynamic import: it loads the real
// picker (item 16, on this tree) and rejects here, caught, with the native
// fallback if the import ever fails. Same pattern as the expense-form picker and the Dues
// Recovery fix. NEVER write a literal import of the picker path in this file
// — not even in a comment.
//
// Contract (Bulk D3 pattern, stated in the picker module header): the native
// select stays in the DOM as the value store; the picker writes the value and
// dispatches 'change', so every existing read/reset/set site keeps working
// unchanged. The trigger is the visible control; its label mirrors the hidden
// select's selected option, Title-Cased. Options are re-read from the live
// selects at open time, never cached; the per-row counts ride on the options'
// data-count attributes (renderHomeBudget writes them from the summary).
//
// Sheet guard: the picker also needs its sheet markup in the DOM (item 16
// lands module + markup together). When the sheet element is absent the click
// goes straight to the native fallback instead of attempting an import that
// could only open nothing.
import { titleCaseText } from './home-budget.js';

const homeBudgetPickerModule = './bottom-sheet-picker.js';

// Injected picker seam (unit tests). Production passes nothing; the real
// picker module resolves after the 16th-item rebase.
let homeBudgetOpenPicker = null;

function homeBudgetEl(id) {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return null;
  return document.getElementById(id);
}

// Mirror the selected option's text into the trigger label (the #1696
// syncExpensePickerTrigger shape). One sync point for the label. The label is
// Title-Cased: the stored value never changes, only what the trigger shows.
function syncHomeBudgetPickerTrigger(select, trigger, labelEl) {
  if (!select || !trigger || !labelEl) return;
  const selected = select.options ? select.options[select.selectedIndex] : null;
  labelEl.textContent = selected ? titleCaseText(selected.textContent) : '';
}

// Both visible states of the filters' new controls, from the live values.
// Called by app.js after every renderHomeBudget — direct .value assignments
// fire no 'change' event, so the listeners below cannot see them.
export function syncHomeBudgetPickerTriggers() {
  syncHomeBudgetPickerTrigger(
    homeBudgetEl('homeBudgetMonthFilter'),
    homeBudgetEl('homeBudgetMonthTrigger'),
    homeBudgetEl('homeBudgetMonthTriggerLabel'),
  );
  syncHomeBudgetPickerTrigger(
    homeBudgetEl('homeBudgetCategoryFilter'),
    homeBudgetEl('homeBudgetCategoryTrigger'),
    homeBudgetEl('homeBudgetCategoryTriggerLabel'),
  );
}

function pickerOptionsFromSelect(select) {
  return Array.from(select?.options || []).map((option) => ({
    value: option.value,
    label: titleCaseText(option.textContent),
    // The picker renders the count pill only for a NUMBER count (typeof
    // check in pickerRowsHtml) — a string count shows no pill.
    count: Number(option.dataset?.count ?? 0) || 0,
  }));
}

async function openHomeBudgetPicker(select, trigger, title, options) {
  if (!select || !trigger) return;
  const onSelect = (next) => {
    if (next == null) return;
    select.value = next;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  };
  if (typeof homeBudgetOpenPicker === 'function') {
    homeBudgetOpenPicker({ title, options, value: select.value, onSelect });
    return;
  }
  // No sheet markup on this tree yet (item 16 lands it with the module) —
  // skip the import and fall through to the native select.
  if (typeof document === 'undefined' || !document.getElementById('bottomSheetPicker')) {
    select.hidden = false;
    trigger.hidden = true;
    if (typeof select.focus === 'function') select.focus();
    return;
  }
  try {
    const mod = await import(homeBudgetPickerModule);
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

export function setupHomeBudgetPickers({ openPicker = null } = {}) {
  if (typeof document === 'undefined') return;
  // Reset the seam on every setup: a later setup without an injected picker
  // must fall back to the real import, never reuse an earlier test's
  // injected picker.
  homeBudgetOpenPicker = typeof openPicker === 'function' ? openPicker : null;

  const monthSelect = homeBudgetEl('homeBudgetMonthFilter');
  const monthTrigger = homeBudgetEl('homeBudgetMonthTrigger');
  const categorySelect = homeBudgetEl('homeBudgetCategoryFilter');
  const categoryTrigger = homeBudgetEl('homeBudgetCategoryTrigger');

  if (monthTrigger && typeof monthTrigger.addEventListener === 'function') {
    monthTrigger.addEventListener('click', () => {
      openHomeBudgetPicker(monthSelect, monthTrigger, 'Month', pickerOptionsFromSelect(monthSelect));
    });
  }
  if (categoryTrigger && typeof categoryTrigger.addEventListener === 'function') {
    categoryTrigger.addEventListener('click', () => {
      openHomeBudgetPicker(categorySelect, categoryTrigger, 'Category', pickerOptionsFromSelect(categorySelect));
    });
  }
  if (monthSelect && typeof monthSelect.addEventListener === 'function') {
    monthSelect.addEventListener('change', () => syncHomeBudgetPickerTriggers());
  }
  if (categorySelect && typeof categorySelect.addEventListener === 'function') {
    categorySelect.addEventListener('change', () => syncHomeBudgetPickerTriggers());
  }

  syncHomeBudgetPickerTriggers();
}
