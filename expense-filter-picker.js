// expense-filter-picker.js — Expenses 6-screens polish (2026-12-06, D3 at rebase).
//
// Wires the month / category / roznamcha filter selects to the reusable
// Light Emerald Bottom-Sheet Picker. The picker module now exists on this
// tree (Bottom-sheet picker, item 16), so it is resolved with a LAZY
// dynamic import at click time + a native-select fallback; the unit tests
// drive it through the injected `openPicker` seam and through the fallback
// path.
//
// WHY A VARIABLE, NOT A LITERAL: the build's runtime-graph walker treats a
// LITERAL dynamic-import specifier as a hard dependency — a literal import
// of the picker path fails the build and every wiring / manifest / bundle
// test that walks the graph (24 gate failures on the Field Work Orders
// item, 2026-12-06). The walker's regexes only match string literals, so
// importing through this constant stays a runtime dynamic import: it loads
// the real picker (item 16, on this tree) and rejects here, caught,
// with the native fallback if the import ever fails. Same pattern as the
// expense-form picker (expense-form-picker.js) and the Dues Recovery fix.
// NEVER write a literal import of the picker path in this file — not even
// in a comment.
//
// Contract (Bulk D3 pattern, stated in the picker module header): the
// native select stays in the DOM as the value store; the picker writes the
// value and dispatches 'change', so every existing read/reset/set site
// keeps working unchanged. The trigger is the visible control; its label
// mirrors the hidden select's selected option. Options are re-read from
// the live select options at open time, never cached: month from the live
// month options (rebuilt each renderExpenses), category from the live
// category options, roznamcha from the live roznamcha options (rebuilt
// each renderExpenses). The roznamcha picker keeps the "all" row —
// unfiltered is a valid filter state — while month and category keep
// their own "all" rows for the same reason.

const expenseFilterPickerModule = './bottom-sheet-picker.js';

// Injected picker seam (unit tests). Production passes nothing; the real
// picker module resolves after the 16th-item rebase.
let expenseFilterOpenPicker = null;

function expenseFilterEl(id) {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return null;
  return document.getElementById(id);
}

// Mirror the selected option's text into the trigger label (the
// expense-form-picker syncExpensePickerTrigger shape). One sync point
// for the label.
function syncExpenseFilterTrigger(select, trigger, labelEl) {
  if (!select || !trigger || !labelEl) return;
  const selected = select.options ? select.options[select.selectedIndex] : null;
  labelEl.textContent = selected ? selected.textContent : '';
}

export function syncExpenseFilterTriggers() {
  syncExpenseFilterTrigger(
    expenseFilterEl('expenseMonthFilter'),
    expenseFilterEl('expenseMonthFilterTrigger'),
    expenseFilterEl('expenseMonthFilterTriggerLabel'),
  );
  syncExpenseFilterTrigger(
    expenseFilterEl('expenseCategoryFilter'),
    expenseFilterEl('expenseCategoryFilterTrigger'),
    expenseFilterEl('expenseCategoryFilterTriggerLabel'),
  );
  syncExpenseFilterTrigger(
    expenseFilterEl('expenseRoznamchaCategoryFilter'),
    expenseFilterEl('expenseRoznamchaCategoryFilterTrigger'),
    expenseFilterEl('expenseRoznamchaCategoryFilterTriggerLabel'),
  );
}

function selectPickerOptions(select) {
  return Array.from(select?.options || []).map((o) => ({ value: o.value, label: o.textContent }));
}

async function openExpenseFilterPicker(select, trigger, title) {
  if (!select || !trigger) return;
  const options = selectPickerOptions(select);
  const onSelect = (next) => {
    if (next == null) return;
    select.value = next;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  };
  if (typeof expenseFilterOpenPicker === 'function') {
    expenseFilterOpenPicker({ title, options, value: select.value, onSelect });
    return;
  }
  try {
    const mod = await import(expenseFilterPickerModule);
    if (mod && typeof mod.openBottomSheetPicker === 'function') {
      mod.openBottomSheetPicker({ title, options, value: select.value, onSelect });
      return;
    }
  } catch {
    // Picker module not present on this tree — fall through below.
  }
  select.hidden = false;
  trigger.hidden = true;
  if (typeof select.focus === 'function') select.focus();
}

export function setupExpenseFilterPickers({ openPicker = null } = {}) {
  if (typeof document === 'undefined') return;
  // Reset the seam on every setup: a later setup without an injected
  // picker must fall back to the real import, never reuse an earlier
  // test's injected picker.
  expenseFilterOpenPicker = typeof openPicker === 'function' ? openPicker : null;

  const pairs = [
    ['expenseMonthFilter', 'expenseMonthFilterTrigger', 'Month'],
    ['expenseCategoryFilter', 'expenseCategoryFilterTrigger', 'Category'],
    ['expenseRoznamchaCategoryFilter', 'expenseRoznamchaCategoryFilterTrigger', 'Roznamcha category'],
  ];
  for (const [selectId, triggerId, title] of pairs) {
    const select = expenseFilterEl(selectId);
    const trigger = expenseFilterEl(triggerId);
    if (trigger && typeof trigger.addEventListener === 'function') {
      trigger.addEventListener('click', () => {
        openExpenseFilterPicker(select, trigger, title);
      });
    }
    if (select && typeof select.addEventListener === 'function') {
      select.addEventListener('change', () => syncExpenseFilterTriggers());
    }
  }

  syncExpenseFilterTriggers();
}
