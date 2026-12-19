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

// Only scalar option values/labels are real: an object value would render
// as "[object Object]" and a null entry as a phantom blank row that
// silently selects '' (clearing the field) when tapped.
function scalarText(value) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}

// One normalisation point for every option list that reaches the sheet:
// invalid entries dropped, duplicate values deduped first-wins (two rows
// with one value both rendered aria-current and made the pick ambiguous),
// counts floored to a non-negative integer or omitted (NaN/-3/2.7/Infinity
// pills). Returns fresh objects, so a caller mutating its array after
// opening the picker cannot change the rows mid-pick.
export function normalizePickerOptions(options) {
  const list = Array.isArray(options) ? options : [];
  const seen = new Set();
  const out = [];
  for (const option of list) {
    if (!option || typeof option !== 'object') continue;
    const rawValue = scalarText(option.value);
    const value = rawValue === null ? null : rawValue.trim();
    const rawLabel = scalarText(option.label);
    const label = rawLabel === null ? '' : rawLabel.trim();
    // Placeholder labels are not pickable rows.
    if (value === null || !label || /^(?:[-–—.]+|n\/?a|none|null|unknown)$/i.test(label) || seen.has(value)) continue;
    seen.add(value);
    const entry = { value, label };
    const countText = typeof option.count === 'string'
      ? option.count.trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
        .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[０-９]/g, (d) => String(d.charCodeAt(0) - 0xff10)) : null;
    const countNum = typeof option.count === 'number' ? option.count
      : countText !== null && /^\d+$/.test(countText) ? Number(countText) : null;
    if (countNum !== null && Number.isFinite(countNum) && countNum >= 0) {
      entry.count = Math.min(999999, Math.floor(countNum));
    }
    out.push(entry);
  }
  return out;
}

export function shouldShowSearch(options) {
  // The threshold counts rows the user will actually see: 9 entries with
  // a duplicate/invalid one are 8 rows and need no search box.
  return normalizePickerOptions(options).length > PICKER_SEARCH_THRESHOLD;
}

// Search text folding for the owner's two keyboards: Urdu (۰-۹) and
// Arabic-Indic (٠-٩) digits fold to Latin so "۱۰" finds "10 Mbps" and
// "2" finds a label written with ۲; Arabic-script spelling variants
// (ي/ك/ى/ة from an Arabic keyboard) fold to the Urdu forms (ی/ک/ی/ہ);
// vowel marks, tatweel and zero-width joiners are stripped; whitespace
// (including NBSP) collapses.
function normalizeSearchText(value) {
  return String(value ?? '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[０-９]/g, (d) => String(d.charCodeAt(0) - 0xff10))
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[\u200b-\u200f\ufeff]/g, '')
    .replace(/ي/g, 'ی') // Arabic yeh -> Urdu yeh
    .replace(/ك/g, 'ک') // Arabic kaf -> Urdu kaf
    .replace(/ى/g, 'ی') // alef maksura -> Urdu yeh
    .replace(/ة/g, 'ہ') // teh marbuta -> Urdu heh
    .replace(/ه/g, 'ہ') // Arabic heh -> Urdu heh
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// Multiword search-as-you-type: every query word must appear in the
// label (or value), in any order — "10 fiber" and "fiber   mbps" both
// find "Fiber 10 Mbps", where a plain substring match found nothing.
export function filterPickerOptions(options, query) {
  const list = normalizePickerOptions(options);
  const tokens = normalizeSearchText(query).split(' ').filter(Boolean);
  if (!tokens.length) return list;
  return list.filter((option) => {
    const haystack = `${normalizeSearchText(option.label)} ${normalizeSearchText(option.value)}`;
    return tokens.every((token) => haystack.includes(token));
  });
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
  const list = normalizePickerOptions(options);
  // A partial classes map (one caller overriding just the row class)
  // used to render class="undefined" on every other part of the row.
  const cls = { ...PICKER_ROW_CLASSES, ...(classes && typeof classes === 'object' ? classes : {}) };
  for (const key of Object.keys(cls)) {
    cls[key] = typeof cls[key] === 'string' && /^[\w-]+(?: [\w-]+)*$/.test(cls[key].trim())
      ? cls[key].trim() : (PICKER_ROW_CLASSES[key] ?? '');
  }
  const attr = typeof valueAttr === 'string' && /^[a-zA-Z][\w-]*$/.test(valueAttr) ? valueAttr : 'data-bsp-value';
  // An absent/invalid current value marks nothing active — it used to
  // coerce to '' and falsely check the blank ("All") row.
  const activeValue = scalarText(value);
  return list.map((option) => {
    const isActive = option.value === activeValue;
    const hasCount = typeof option.count === 'number';
    // The count pill is decoration for a screen reader (a bare number
    // after the name); the button's aria-label carries "label (count)".
    // dir="auto" keeps an Urdu label's word order right inside an
    // English sheet and vice versa.
    const count = hasCount
      ? `<span class="${cls.count}" aria-hidden="true">${option.count}</span>`
      : '';
    const ariaLabel = hasCount ? ` aria-label="${escapeHtml(`${option.label} (${option.count})`)}"` : '';
    return `<li><button type="button" class="${cls.row}${isActive ? ` ${cls.active}` : ''}" ${attr}="${escapeHtml(option.value)}"${isActive ? ' aria-current="true"' : ''}${ariaLabel}><span class="${cls.name}" dir="auto">${escapeHtml(option.label)}</span>${count}<span class="${cls.check}" aria-hidden="true">✓</span></button></li>`;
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
  const isArchived = (v) => v === true || v === 1
    || (typeof v === 'string' && ['true', 'yes', '1', 'archived'].includes(v.trim().toLowerCase()));
  const total = roster.filter((customer) => customer && !isArchived(customer.archived)).length;
  // A blank/null All label rendered a nameless first row; fall back.
  const allText = scalarText(allLabel)?.trim() || 'All mohallas';
  const options = [{ value: '', label: allText, count: total }];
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
// Focusable = actually reachable: the old selector matched hidden-type
// inputs, disabled controls and controls inside a [hidden] wrap (the
// search box when it is not shown), so opening could park focus on an
// invisible element.
const FOCUSABLE_SELECTOR = 'button:not([hidden]):not([disabled]), [href], input:not([type="hidden"]):not([hidden]):not([disabled]), select:not([hidden]):not([disabled]), textarea:not([hidden]):not([disabled]), [tabindex]:not([tabindex="-1"]):not([hidden])';

function sheetFocusables(sheet) {
  if (!sheet || typeof sheet.querySelectorAll !== 'function') return [];
  return [...sheet.querySelectorAll(FOCUSABLE_SELECTOR)]
    .filter((el) => !(typeof el.closest === 'function' && el.closest('[hidden]')));
}

function focusWithoutScroll(el) {
  if (!el || typeof el.focus !== 'function') return;
  try { el.focus({ preventScroll: true }); } catch { try { el.focus(); } catch { /* re-rendered */ } }
}

export function openSheetElements({ sheet, backdrop, heading, title } = {}) {
  if (!sheet) return;
  // A blank title must not blank the heading the sheet is labelled by.
  if (heading && typeof title === 'string' && title.trim()) heading.textContent = title;
  if (typeof sheet.hasAttribute === 'function' && sheet.hasAttribute('popover')) {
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
      backdrop.setAttribute?.('aria-hidden', 'false');
    }
    sheet.setAttribute?.('aria-hidden', 'false');
  }
  // Force a reflow so the closed state is committed before .is-open lands;
  // the 0.2s transition then runs from translateY(100%) to translateY(0).
  void sheet.offsetHeight;
  if (sheet.classList) sheet.classList.add('is-open');
  if (backdrop?.classList) backdrop.classList.add('is-open');
  // preventScroll: focusing during the slide-up used to scroll the page
  // behind the sheet on a phone.
  focusWithoutScroll(sheetFocusables(sheet)[0]);
}

export function closeSheetElements({ sheet, backdrop } = {}) {
  if (!sheet) return;
  // Move focus out before hiding/aria-hidden: hiding a subtree that
  // still holds focus strands keyboard/screen-reader users on <body>
  // with an aria-hidden ancestor warning.
  const active = typeof document !== 'undefined' ? document.activeElement : null;
  if (active && active !== sheet && typeof sheet.contains === 'function' && sheet.contains(active)
      && typeof active.blur === 'function') {
    try { active.blur(); } catch { /* already gone */ }
  }
  if (sheet.classList) sheet.classList.remove('is-open');
  if (backdrop?.classList) backdrop.classList.remove('is-open');
  if (typeof sheet.hasAttribute === 'function' && sheet.hasAttribute('popover')) {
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
      backdrop.setAttribute?.('aria-hidden', 'true');
    }
    sheet.setAttribute?.('aria-hidden', 'true');
  }
}

let pickerWired = false;
let pickerState = null;
let pickerSwipeStartY = null;
let pickerSwipeFromSearch = false;
// Last accepted pick (time + tap point) for the double-tap guard, and
// when the picker last closed for the held-Escape repeat guard.
let pickerLastSelect = null;
let pickerLastCloseAt = 0;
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
  if (!els || !els.list || !pickerState) return;
  const query = els.searchInput ? els.searchInput.value : '';
  els.list.innerHTML = pickerRowsHtml(filterPickerOptions(pickerState.options, query), pickerState.value);
}

function wirePickerOnce() {
  if (pickerWired) return;
  const els = pickerEls();
  if (!els) return;
  pickerWired = true;
  els.closeBtn?.addEventListener?.('click', () => closeBottomSheetPicker());
  els.list?.addEventListener?.('click', (event) => {
    const row = event.target?.closest?.('[data-bsp-value]');
    if (!row || !pickerState) return;
    // Double-tap guard: a second tap at (nearly) the same point within
    // 400ms of an accepted pick is the same gesture, not a new choice.
    // Without it, when onSelect chains straight into another picker the
    // second tap lands on the new sheet's row and selects it unasked.
    const now = Date.now();
    const x = typeof event.clientX === 'number' ? event.clientX : null;
    const y = typeof event.clientY === 'number' ? event.clientY : null;
    if (pickerLastSelect && now - pickerLastSelect.at < 400
        && x !== null && pickerLastSelect.x !== null
        && Math.abs(x - pickerLastSelect.x) < 24 && Math.abs(y - pickerLastSelect.y) < 24) {
      return;
    }
    pickerLastSelect = { at: now, x, y };
    const value = row.getAttribute('data-bsp-value') ?? '';
    const onSelect = pickerState.onSelect;
    closeBottomSheetPicker();
    if (typeof onSelect === 'function') onSelect(value);
  });
  els.searchInput?.addEventListener?.('input', () => renderPickerRows());
  // Escape closes ONLY the picker: preventDefault stops the enclosing
  // <dialog>'s native cancel (the FCS modal stays open), and the keydown is
  // scoped to the picker by document — the modal's trapModalFocus listens on
  // the modal element, which a picker keydown never reaches.
  // CAPTURE phase, not bubble: while the picker is open the sheet lives
  // INSIDE the invoking dialog (see reparentPickerSheetForDialog), so a
  // picker keydown bubbles THROUGH the dialog — the trap's bubble handler
  // would close the dialog too if this ran after it. Capture intercepts
  // first and stopPropagation keeps the dialog from ever seeing the key.
  // A stub document/sheet (unit-test mocks, a partially built page)
  // must not throw here: the caller treats a throw as "picker module
  // broken" and falls back to the native select.
  if (typeof document.addEventListener !== 'function') return;
  document.addEventListener('keydown', (event) => {
    if (!pickerState) {
      // Held-Escape auto-repeat: the first Escape closed the picker,
      // the repeats must not fall through and cancel the dialog under
      // it. Swallow repeats briefly after a picker close.
      if (event.key === 'Escape' && event.repeat && Date.now() - pickerLastCloseAt < 700) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    const els = pickerEls();
    if (!els) return;
    if (event.key === 'Tab') {
      // aria-modal="true" must be true: Tab used to walk out of the
      // sheet into the page behind it. Wrap within the sheet.
      const focusables = sheetFocusables(els.sheet);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      const inSheet = typeof els.sheet.contains === 'function' && els.sheet.contains(active);
      if (event.shiftKey && (active === first || !inSheet)) {
        event.preventDefault();
        focusWithoutScroll(last);
      } else if (!event.shiftKey && (active === last || !inSheet)) {
        event.preventDefault();
        focusWithoutScroll(first);
      }
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp'
        || event.key === 'Home' || event.key === 'End') {
      // Arrow-key row navigation (17 mohalla rows should not need 17
      // Tabs): Down from the search box lands on the first row, Up
      // from the first row returns to the search box, Home/End jump.
      const rows = els.list ? [...els.list.querySelectorAll('[data-bsp-value]')] : [];
      if (!rows.length) return;
      const active = document.activeElement;
      const index = rows.indexOf(active);
      const inSearch = els.searchInput && active === els.searchInput;
      if (event.key === 'Home' || event.key === 'End') {
        if (index === -1) return; // in the search box Home/End move the caret
        event.preventDefault();
        focusWithoutScroll(event.key === 'Home' ? rows[0] : rows[rows.length - 1]);
      } else if (event.key === 'ArrowDown') {
        if (inSearch) { event.preventDefault(); focusWithoutScroll(rows[0]); }
        else if (index !== -1 && index < rows.length - 1) { event.preventDefault(); focusWithoutScroll(rows[index + 1]); }
      } else if (index === 0 && els.searchInput && els.searchWrap && !els.searchWrap.hidden) {
        event.preventDefault();
        focusWithoutScroll(els.searchInput);
      } else if (index > 0) {
        event.preventDefault();
        focusWithoutScroll(rows[index - 1]);
      }
      return;
    }
    if (event.key !== 'Escape') return;
    // An Escape that cancels an Urdu-keyboard IME composition is not a
    // dismissal.
    if (event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    // First Escape clears a typed search (back to the full list);
    // a second Escape closes. Losing the whole picker for one
    // mistyped query was the old behaviour.
    if (els.searchInput && els.searchWrap && !els.searchWrap.hidden && els.searchInput.value) {
      els.searchInput.value = '';
      renderPickerRows();
      focusWithoutScroll(els.searchInput);
      return;
    }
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
    if (typeof els.sheet.contains === 'function' && els.sheet.contains(event.target)) return;
    event.stopPropagation();
    closeBottomSheetPicker();
  }, true);
  els.sheet.addEventListener?.('touchstart', (event) => {
    pickerSwipeStartY = event.changedTouches?.[0]?.clientY ?? null;
    // A swipe that starts in the search box is text selection, not a
    // dismissal gesture.
    pickerSwipeFromSearch = !!(els.searchInput && event.target
      && (event.target === els.searchInput
        || (typeof els.searchInput.contains === 'function' && els.searchInput.contains(event.target))));
  }, { passive: true });
  els.sheet.addEventListener?.('touchmove', (event) => {
    if (pickerSwipeStartY === null || pickerSwipeFromSearch) return;
    // Only a pull-down from the very top of the list dismisses: while
    // the list is scrolled, the same gesture is scrolling back up and
    // used to close the sheet mid-scroll after 75px.
    if (els.list && els.list.scrollTop > 0) return;
    const y = event.changedTouches?.[0]?.clientY;
    if (typeof y === 'number' && y - pickerSwipeStartY > 75) {
      pickerSwipeStartY = null;
      closeBottomSheetPicker();
    }
  }, { passive: true });
  const resetSwipe = () => { pickerSwipeStartY = null; pickerSwipeFromSearch = false; };
  els.sheet.addEventListener?.('touchend', resetSwipe, { passive: true });
  els.sheet.addEventListener?.('touchcancel', resetSwipe, { passive: true });
  // The popover ::backdrop is part of the sheet: a click on it targets the
  // sheet itself, so a click on the sheet background (not a child) closes.
  els.sheet.addEventListener?.('click', (event) => {
    if (event.target === els.sheet) closeBottomSheetPicker();
  });
}

// config: { titleKey | title, options: [{ value, label, count? }], value,
// onSelect(value) } — onSelect fires AFTER the sheet closes, with the row's
// value. The trigger that had focus is remembered and refocused on close.
export function openBottomSheetPicker(config = {}) {
  const els = pickerEls();
  if (!els) return;
  // openBottomSheetPicker(null) used to throw on config.options.
  const cfg = config && typeof config === 'object' ? config : {};
  // Normalized snapshot: invalid/duplicate rows never reach the sheet,
  // and later caller mutation cannot change rows mid-pick.
  const options = normalizePickerOptions(cfg.options);
  const title = cfg.titleKey ? t(cfg.titleKey) : (scalarText(cfg.title) ?? '');
  // Re-opening while already open (double-tap on the trigger, or a
  // chained picker) must keep the ORIGINAL trigger: the active element
  // is now the search box inside the sheet, and remembering it sent
  // focus back into the hidden sheet on close.
  const previousTrigger = pickerState?.trigger ?? null;
  const active = typeof document !== 'undefined' ? document.activeElement : null;
  const activeInSheet = !!(active && typeof els.sheet.contains === 'function' && els.sheet.contains(active));
  pickerState = {
    options,
    value: scalarText(cfg.value),
    onSelect: typeof cfg.onSelect === 'function' ? cfg.onSelect : null,
    trigger: previousTrigger ?? (activeInSheet ? null : active),
  };
  wirePickerOnce();
  if (els.searchWrap) els.searchWrap.hidden = options.length <= PICKER_SEARCH_THRESHOLD;
  if (els.searchInput) {
    els.searchInput.value = '';
    if (typeof els.searchInput.setAttribute === 'function') {
      els.searchInput.setAttribute('aria-controls', 'bottomSheetPickerList');
    }
  }
  renderPickerRows();
  // Inside the invoking dialog for the pick (see the reparent helper):
  // a sibling of a modal dialog is inert and untappable.
  reparentPickerSheetForDialog();
  openSheetElements({ sheet: els.sheet, heading: els.heading, title });
  // Focus the search when it is shown (the row the user types into); the
  // shared primitive focuses the first focusable (the ✕) otherwise.
  if (els.searchWrap && !els.searchWrap.hidden && els.searchInput) focusWithoutScroll(els.searchInput);
}

export function closeBottomSheetPicker() {
  const els = pickerEls();
  const trigger = pickerState?.trigger;
  const wasOpen = !!pickerState;
  pickerState = null;
  if (wasOpen) pickerLastCloseAt = Date.now();
  if (!els) return;
  closeSheetElements({ sheet: els.sheet });
  // Back home, so the next caller finds the sheet where index.html put it.
  restorePickerSheetHome();
  // Focus return only to a real, still-usable trigger: not <body>
  // (programmatic open — focusing it scroll-jumps the page), not a
  // disabled control, not one re-rendered away or hidden meanwhile.
  if (trigger && typeof trigger.focus === 'function' && trigger.isConnected
      && !trigger.disabled
      && trigger !== (typeof document !== 'undefined' ? document.body : null)
      && !(typeof trigger.closest === 'function' && trigger.closest('[hidden]'))) {
    focusWithoutScroll(trigger);
  }
}
