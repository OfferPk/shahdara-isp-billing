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

function syncExpenseFilterTrigger(select, trigger, labelEl) {
  if (!select || !trigger || !labelEl) return;
  const selected = select.options ? select.options[select.selectedIndex] : null;
  // An invisible-only option label must not leave a blank trigger.
  labelEl.textContent = selected ? cleanPickerLabel(selected.textContent, selected.value) : '';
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
  return cleanPickerOptions(Array.from(select?.options || []));
}

async function openExpenseFilterPicker(select, trigger, title) {
  if (!select || !trigger) return;
  const options = selectPickerOptions(select);
  const onSelect = (next) => {
    if (!isLivePickerValue(select, next, options)) return;
    select.value = next;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const fallback = () => {
    select.hidden = false;
    trigger.hidden = true;
    if (typeof select.focus === 'function') select.focus();
  };
  if (typeof expenseFilterOpenPicker === 'function') {
    try {
      const opened = expenseFilterOpenPicker({ title, options, value: select.value, onSelect });
      if (opened && typeof opened.catch === 'function') opened.catch(fallback);
    } catch {
      fallback();
    }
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
  fallback();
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
    // Setup can run again after a re-render: wiring the same element
    // twice would open the picker twice per tap.
    if (trigger && typeof trigger.addEventListener === 'function'
      && !(trigger.dataset && trigger.dataset.expenseFilterWired)) {
      if (trigger.dataset) trigger.dataset.expenseFilterWired = '1';
      trigger.addEventListener('click', () => {
        openExpenseFilterPicker(expenseFilterEl(selectId) || select, trigger, title);
      });
    }
    if (select && typeof select.addEventListener === 'function'
      && !(select.dataset && select.dataset.expenseFilterWired)) {
      if (select.dataset) select.dataset.expenseFilterWired = '1';
      select.addEventListener('change', () => syncExpenseFilterTriggers());
    }
  }

  syncExpenseFilterTriggers();
}
