// bottom-sheet-picker.js — Reusable Light Custom Bottom-Sheet Picker (2026-12-06).
// Generalises the new-customers month sheet (app.js openNewCustMonthSheet +
// styles.css .newcust-month-*): the same look — 18px top radius, 70dvh,
// blur(4px) backdrop, 0.2s slide-up, 13px/16px rows, #f1f5f9 dividers, the
// active row #ecfdf5/#065f46/600 with an emerald ✓, a count pill — plus a
// sticky search above the threshold and a 34px ✕ close. The month sheet is
// NOT a second system: it renders its rows through pickerRowsHtml and opens
// and closes through openSheetElements/closeSheetElements, so the two sheets
// can never drift apart.
// The sheet is an aside with popover="manual", NOT a dialog element: the
// first caller (Fast Customer Search) lives inside a showModal dialog, and a
// plain aside would render BELOW that top layer; a dialog picker would need
// ~8 !important overrides of the ≤640px dialog rule (styles.css:17127+),
// while the popover reaches the top layer with no dialog-rule fights.
// A popover alone is NOT enough: a modal dialog makes everything outside
// it inert, including a top-layer popover sibling — the sheet paints above
// the dialog but its rows can never be tapped (probe 2026-12-10: rows
// hit-test as the dialog, a real tap closes the picker without selecting).
// So openBottomSheetPicker moves the sheet INSIDE the invoking dialog for
// the duration of the pick (a descendant of a modal dialog is not inert)
// and closeBottomSheetPicker moves it back home (see the reparent helpers
// below).
// NOTE: no literal dialog tag is written in this file's comments — the
// modal-close audit regex-scans root .js files for dialog tags and a
// literal here would read as a phantom dialog.
// The native <select> stays in the DOM as the value store (Bulk D3 pattern):
// the picker writes the value and dispatches 'change', so every existing
// read/reset/set site keeps working unchanged.
// The search input appears only when options.length > PICKER_SEARCH_THRESHOLD
// (Mohalla 17 ✓, Method 10 ✓, Month up to 12 evaluated live).
import { t } from './nav-language.js';
import { canonicalMohalla, DEFAULT_MOHALLAS } from './phase3.js';
import { buildMohallaUserCounts } from './customer-search-filter.js';

// D7 (parent decision): the search input shows above this many options.
export const PICKER_SEARCH_THRESHOLD = 8;

export const PICKER_ROW_CLASSES = {
  row: 'bsp-row',
  name: 'bsp-row-name',
  count: 'bsp-row-count',
  check: 'bsp-row-check',
  active: 'bsp-row--active',
};

export function shouldShowSearch(options) {
  return Array.isArray(options) && options.length > PICKER_SEARCH_THRESHOLD;
}

// Case-insensitive substring match on the label (search-as-you-type).
export function filterPickerOptions(options, query) {
  const list = Array.isArray(options) ? options : [];
  const needle = String(query ?? '').trim().toLowerCase();
  if (!needle) return [...list];
  return list.filter((option) => String(option?.label ?? '').toLowerCase().includes(needle));
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// The exact month-row shape (li > button, name + count pill + ✓, aria-current
// on the active row) so the month sheet and the generic picker render the
// same row. `classes` defaults to the picker classes; the month sheet passes
// its own classes inline (see app.js renderNewCustomersPanel).
export function pickerRowsHtml(options, value, classes = PICKER_ROW_CLASSES, valueAttr = 'data-bsp-value') {
  const list = Array.isArray(options) ? options : [];
  return list.map((option) => {
    const isActive = String(option?.value ?? '') === String(value ?? '');
    const count = typeof option?.count === 'number'
      ? `<span class="${classes.count}">${option.count}</span>`
      : '';
    return `<li><button type="button" class="${classes.row}${isActive ? ` ${classes.active}` : ''}" ${valueAttr}="${escapeHtml(option?.value ?? '')}"${isActive ? ' aria-current="true"' : ''}><span class="${classes.name}">${escapeHtml(option?.label ?? '')}</span>${count}<span class="${classes.check}" aria-hidden="true">✓</span></button></li>`;
  }).join('');
}

// D5 (parent decision): "All mohallas" carries the total count. The total is
// the count the blank filter matches — every non-archived customer, INCLUDING
// a customer with no mohalla set (the blank filter matches them). The per-row
// counts come from buildMohallaUserCounts, which only counts customers with a
// mohalla, so the rows can sum to less than the All total when no-mohalla
// customers exist. Every mohalla gets a row (a left join onto the fixed
// numbered list) so a zero-count mohalla shows 0, never disappears.
export function buildMohallaPickerOptions(customers, allLabel = 'All mohallas') {
  const roster = Array.isArray(customers) ? customers : [];
  const counts = buildMohallaUserCounts(roster);
  const byKey = new Map(counts.map((row) => [row.key, row.count]));
  const total = roster.filter((customer) => customer && !customer.archived).length;
  const options = [{ value: '', label: allLabel, count: total }];
  for (const stored of DEFAULT_MOHALLAS) {
    const canon = canonicalMohalla(stored);
    if (!canon) continue;
    options.push({ value: canon.stored, label: canon.label, count: byKey.get(canon.key) ?? 0 });
  }
  return options;
}

// Shared sheet primitives, mirroring the month sheet exactly: unhide + the
// 0.2s slide-up (.is-open) + focus the first focusable; close removes
// .is-open and hides immediately. A popover sheet reaches the top layer with
// showPopover(); a plain aside (the month sheet) uses hidden/aria-hidden.
// The .is-open class is added synchronously after a forced reflow — NOT via
// requestAnimationFrame: on a loaded device a frame can be delayed for
// seconds (probe: the slide-up settled only after ~15s), and the class would
// wait with it. The reflow commits the closed state (translateY(100%)) in
// the same task, so the transition still runs from closed to open; there is
// no paint between the two, so no flash.
export function openSheetElements({ sheet, backdrop, heading, title }) {
  if (!sheet) return;
  if (heading && typeof title === 'string') heading.textContent = title;
  if (sheet.hasAttribute('popover')) {
    if (typeof sheet.showPopover === 'function') {
      try {
        if (!sheet.matches(':popover-open')) sheet.showPopover();
      } catch {
        sheet.hidden = false;
      }
    } else {
      sheet.hidden = false;
    }
  } else {
    sheet.hidden = false;
    if (backdrop) {
      backdrop.hidden = false;
      backdrop.setAttribute('aria-hidden', 'false');
    }
    sheet.setAttribute('aria-hidden', 'false');
  }
  // Force a reflow so the closed state is committed before .is-open lands;
  // the 0.2s transition then runs from translateY(100%) to translateY(0).
  void sheet.offsetHeight;
  sheet.classList.add('is-open');
  if (backdrop) backdrop.classList.add('is-open');
  const focusable = sheet.querySelector('button:not([hidden]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
  if (focusable) focusable.focus();
}

export function closeSheetElements({ sheet, backdrop }) {
  if (!sheet) return;
  sheet.classList.remove('is-open');
  if (backdrop) backdrop.classList.remove('is-open');
  if (sheet.hasAttribute('popover')) {
    if (typeof sheet.hidePopover === 'function') {
      try {
        if (sheet.matches(':popover-open')) sheet.hidePopover();
      } catch {
        sheet.hidden = true;
      }
    } else {
      sheet.hidden = true;
    }
  } else {
    sheet.hidden = true;
    if (backdrop) {
      backdrop.hidden = true;
      backdrop.setAttribute('aria-hidden', 'true');
    }
    sheet.setAttribute('aria-hidden', 'true');
  }
}

let pickerWired = false;
let pickerState = null;
let pickerSwipeStartY = null;
// The sheet's home in index.html (parent + next sibling), recorded on the
// first open that moves it — see reparentPickerSheetForDialog.
let pickerHome = null;

// A modal dialog makes everything outside it inert, including a top-layer
// popover sibling: the sheet paints above the dialog but its rows can never
// be tapped (probe 2026-12-10: a real tap on a row hit-tests as the dialog
// and closes the picker without selecting). The picker is only ever opened
// by a tap, and while a modal dialog is open the only tappable trigger is
// inside that dialog — so if the focused trigger sits inside an open
// dialog, the sheet must live inside that dialog for the duration of the
// pick (a descendant of a modal dialog is not inert). The move is a
// reparent of the same node: listeners and state travel with it, and
// pickerEls() finds it by id wherever it lives. No move when there is no
// dialog (the expense form and home budget callers), and no move when the
// sheet is already inside the host dialog.
function reparentPickerSheetForDialog() {
  const els = pickerEls();
  if (!els) return;
  const trigger = pickerState?.trigger;
  const host = trigger?.closest?.('dialog[open]') ?? null;
  if (!host || host.contains(els.sheet)) return;
  if (!pickerHome) pickerHome = { parent: els.sheet.parentNode, next: els.sheet.nextSibling };
  host.appendChild(els.sheet);
}

// Move the sheet back to its index.html home on every close, so the next
// caller finds it where index.html put it. Runs after hidePopover (the
// sheet is hidden by then; moving a hidden node is free).
function restorePickerSheetHome() {
  const els = pickerEls();
  if (!els || !pickerHome) return;
  const { parent, next } = pickerHome;
  if (!parent || els.sheet.parentNode === parent) return;
  const ref = (next && next.parentNode === parent) ? next : null;
  parent.insertBefore(els.sheet, ref);
}

function pickerEls() {
  if (typeof document === 'undefined') return null;
  const sheet = document.getElementById('bottomSheetPicker');
  if (!sheet) return null;
  return {
    sheet,
    heading: document.getElementById('bottomSheetPickerHeading'),
    searchWrap: document.getElementById('bottomSheetPickerSearchWrap'),
    searchInput: document.getElementById('bottomSheetPickerSearch'),
    list: document.getElementById('bottomSheetPickerList'),
    closeBtn: document.getElementById('bottomSheetPickerClose'),
  };
}

function renderPickerRows() {
  const els = pickerEls();
  if (!els || !pickerState) return;
  const query = els.searchInput ? els.searchInput.value : '';
  els.list.innerHTML = pickerRowsHtml(filterPickerOptions(pickerState.options, query), pickerState.value);
}

function wirePickerOnce() {
  if (pickerWired) return;
  const els = pickerEls();
  if (!els) return;
  pickerWired = true;
  els.closeBtn?.addEventListener('click', () => closeBottomSheetPicker());
  els.list?.addEventListener('click', (event) => {
    const row = event.target?.closest?.('[data-bsp-value]');
    if (!row || !pickerState) return;
    const value = row.getAttribute('data-bsp-value') ?? '';
    const onSelect = pickerState.onSelect;
    closeBottomSheetPicker();
    if (typeof onSelect === 'function') onSelect(value);
  });
  els.searchInput?.addEventListener('input', () => renderPickerRows());
  // Escape closes ONLY the picker: preventDefault stops the enclosing
  // <dialog>'s native cancel (the FCS modal stays open), and the keydown is
  // scoped to the picker by document — the modal's trapModalFocus listens on
  // the modal element, which a picker keydown never reaches.
  // CAPTURE phase, not bubble: while the picker is open the sheet lives
  // INSIDE the invoking dialog (see reparentPickerSheetForDialog), so a
  // picker keydown bubbles THROUGH the dialog — the trap's bubble handler
  // would close the dialog too if this ran after it. Capture intercepts
  // first and stopPropagation keeps the dialog from ever seeing the key.
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !pickerState) return;
    event.preventDefault();
    event.stopPropagation();
    closeBottomSheetPicker();
  }, true);
  // Tap-outside closes the picker: the popover ::backdrop is NOT reliably
  // the topmost element when the picker is opened from inside a showModal
  // dialog (probe: a tap above the sheet targets the dialog, not the sheet,
  // so the sheet-level backdrop handler never fires). A document-level click
  // in the capture phase fires for ANY tap, including one on the dialog's
  // backdrop; if the tap is outside the sheet it closes the picker and
  // stops propagation, so the tapped control (e.g. the FCS trigger) cannot
  // reopen it in the same event. Taps inside the sheet are untouched.
  document.addEventListener('click', (event) => {
    if (!pickerState) return;
    const els = pickerEls();
    if (!els) return;
    if (els.sheet.contains(event.target)) return;
    event.stopPropagation();
    closeBottomSheetPicker();
  }, true);
  els.sheet.addEventListener('touchstart', (event) => {
    pickerSwipeStartY = event.changedTouches?.[0]?.clientY ?? null;
  }, { passive: true });
  els.sheet.addEventListener('touchmove', (event) => {
    if (pickerSwipeStartY === null) return;
    const y = event.changedTouches?.[0]?.clientY;
    if (typeof y === 'number' && y - pickerSwipeStartY > 75) {
      pickerSwipeStartY = null;
      closeBottomSheetPicker();
    }
  }, { passive: true });
  // The popover ::backdrop is part of the sheet: a click on it targets the
  // sheet itself, so a click on the sheet background (not a child) closes.
  els.sheet.addEventListener('click', (event) => {
    if (event.target === els.sheet) closeBottomSheetPicker();
  });
}

// config: { titleKey | title, options: [{ value, label, count? }], value,
// onSelect(value) } — onSelect fires AFTER the sheet closes, with the row's
// value. The trigger that had focus is remembered and refocused on close.
export function openBottomSheetPicker(config = {}) {
  const els = pickerEls();
  if (!els) return;
  const options = Array.isArray(config.options) ? config.options : [];
  const title = config.titleKey ? t(config.titleKey) : (config.title ?? '');
  pickerState = {
    options,
    value: config.value ?? '',
    onSelect: typeof config.onSelect === 'function' ? config.onSelect : null,
    trigger: (typeof document !== 'undefined' ? document.activeElement : null),
  };
  wirePickerOnce();
  if (els.searchWrap) els.searchWrap.hidden = !shouldShowSearch(options);
  if (els.searchInput) els.searchInput.value = '';
  renderPickerRows();
  // Inside the invoking dialog for the pick (see the reparent helper):
  // a sibling of a modal dialog is inert and untappable.
  reparentPickerSheetForDialog();
  openSheetElements({ sheet: els.sheet, heading: els.heading, title });
  // Focus the search when it is shown (the row the user types into); the
  // shared primitive focuses the first focusable (the ✕) otherwise.
  if (els.searchWrap && !els.searchWrap.hidden && els.searchInput) els.searchInput.focus();
}

export function closeBottomSheetPicker() {
  const els = pickerEls();
  const trigger = pickerState?.trigger;
  pickerState = null;
  if (!els) return;
  closeSheetElements({ sheet: els.sheet });
  // Back home, so the next caller finds the sheet where index.html put it.
  restorePickerSheetHome();
  if (trigger && typeof trigger.focus === 'function' && trigger.isConnected) {
    try { trigger.focus(); } catch { /* the trigger may have been re-rendered */ }
  }
}
