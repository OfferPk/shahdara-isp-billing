// Quick Collect big wallet method buttons (Plan 438): one row of big
// method buttons on the Quick Collect screen — Cash, JazzCash and
// Easypaisa, the three methods used at the counter — plus the full
// method list for anything else. A button selects only: it writes the
// method into the form's hidden method select, the single source of
// truth, exactly as the existing method chips already do. It never
// posts the payment and never changes any bill, payment, or customer
// record by itself.
//
// What already existed, and what this plan adds:
//   - The form already carried one small chip per common method, and
//     the hidden select already carried every offered method. What
//     was missing was (a) the three counter methods as BIG buttons
//     the operator's thumb can hit without hunting, and (b) any way
//     to reach the full list at all — the select was hidden, so a
//     method with no chip of its own could not be picked on this
//     form. This module adds only those two pieces: the big-three
//     list, and the "anything else" rule that lights the Other button
//     and shows the full list. The Bank and Raast chips stay exactly
//     as they were, and the select still carries every offered
//     method, so no method loses a way in.
//   - The one-screen flow keeps its own method select and is
//     untouched; this row lives on the normal Quick Collect form
//     only.
//   - A cash-family method (plain Cash or a shop method) keeps Cash
//     lit, per the shop-chip rule — the Other button never lights
//     for cash, because cash already has its own row below.
//   - The module is pure and import-free: the caller supplies the
//     method, the offered list and the cash-family answer. It never
//     reads storage, the clock, or the network, and never mutates
//     an input. Money is rupees throughout, PKR only, never
//     converted.

export const BIG_WALLET_METHODS = Object.freeze(['Cash', 'JazzCash', 'Easypaisa']);

// QC method JS batch: one folded key for method labels, so a stored
// or imported spelling (' jazzcash ', 'JAZZ-CASH', 'EasyPaisa') is
// the same method as the canonical button label, never a stranger
// that lights Other or vanishes from the big row.
// Re-audit guards: one fold for method spellings — fullwidth,
// tatweel, bidi isolates, soft hyphens and zero-width marks read as
// the plain label, and spacing, hyphen and underscore spellings are
// the same method, never a stranger that lights Other or vanishes.
function bigWalletMethodLabel(method) {
  if (typeof method !== 'string') return '';
  return method
    .normalize('NFKC')
    .replace(/[\u0640\u00AD\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .trim()
    .replace(/\s+/g, ' ');
}

function bigWalletMethodKey(method) {
  return bigWalletMethodLabel(method).toLowerCase().replace(/[\s\-_./]+/g, '');
}

const BIG_WALLET_PLACEHOLDERS = new Set([
  '', 'unknown', 'n/a', 'na', 'none', 'null', 'undefined', '-', '--',
  '?', 'tbd', 'select', 'select method', 'choose', 'choose method',
]);

function bigWalletMethodIsPlaceholder(method) {
  return BIG_WALLET_PLACEHOLDERS.has(bigWalletMethodLabel(method).toLowerCase());
}

function bigWalletSafeList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (let i = 0; i < list.length; i += 1) {
    try {
      out.push(list[i]);
    } catch {
      // One damaged element skips that element only.
    }
  }
  return out;
}

const BIG_WALLET_METHOD_KEYS = new Set(BIG_WALLET_METHODS.map(bigWalletMethodKey));

// True exactly for the three big-button methods. Anything else —
// another method, a blank, a non-string — is not a big-button
// method, never a guess.
export function bigWalletMethodIsBigMethod(method) {
  return BIG_WALLET_METHOD_KEYS.has(bigWalletMethodKey(method));
}

// The offered methods that are NOT big-button methods, in the
// caller's order. These are the methods the full list covers: the
// big three are already one tap away, everything else comes from
// the list. A non-array offers nothing, never a guessed list.
export function bigWalletMethodOtherMethods(methods) {
  if (!Array.isArray(methods)) return [];
  // The full list shows each other method once: duplicate spellings
  // collapse to the first offered label, and blank or non-string
  // entries (nothing an operator could pick) never reach the list.
  const seen = new Set();
  const others = [];
  for (const method of bigWalletSafeList(methods)) {
    if (typeof method !== 'string' || bigWalletMethodIsPlaceholder(method)) continue;
    if (bigWalletMethodIsBigMethod(method)) continue;
    const key = bigWalletMethodKey(method);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    others.push(bigWalletMethodLabel(method));
  }
  return others;
}

// True exactly while the Other button should show as the active
// choice: the method is one the app actually offers, it is none of
// the three big-button methods, and it is not a cash-family method
// (cash keeps Cash lit). A damaged value — not offered, blank, not
// a string — is never "other": nothing lights and no list is shown
// for a value that cannot be recorded.
export function bigWalletMethodIsOtherMethod(method, offeredMethods, isCashFamily) {
  if (typeof method !== 'string' || bigWalletMethodIsPlaceholder(method)) return false;
  if (!Array.isArray(offeredMethods)) return false;
  // Offered means the same method, not the same spelling: case,
  // spacing, hyphen and fullwidth variants still light Other, and a
  // placeholder entry in the offered list offers nothing.
  const key = bigWalletMethodKey(method);
  const offered = bigWalletSafeList(offeredMethods).some((candidate) => typeof candidate === 'string'
    && !bigWalletMethodIsPlaceholder(candidate)
    && bigWalletMethodKey(candidate) === key);
  if (!offered) return false;
  // Only a real true is cash-family; a damaged 'false' string from
  // storage must not suppress the Other button.
  if (isCashFamily === true) return false;
  return !bigWalletMethodIsBigMethod(method);
}

// The pressed state for the whole row, for aria-pressed: exactly
// one button is pressed for a valid method (a cash-family method
// keeps Cash pressed, per the shop-chip rule), and none is pressed
// for a damaged or unoffered value — never two lit at once, and
// the visual is-active class and aria-pressed can never disagree
// when both read this one answer.
export function bigWalletMethodPressedState(method, offeredMethods, isCashFamily) {
  const state = { Cash: false, JazzCash: false, Easypaisa: false, Other: false };
  if (typeof method !== 'string' || bigWalletMethodIsPlaceholder(method)) return Object.freeze(state);
  const big = BIG_WALLET_METHODS.find(
    (candidate) => bigWalletMethodKey(candidate) === bigWalletMethodKey(method),
  );
  if (big) {
    state[big] = true;
    return Object.freeze(state);
  }
  if (isCashFamily === true) {
    state.Cash = true;
    return Object.freeze(state);
  }
  state.Other = bigWalletMethodIsOtherMethod(method, offeredMethods, isCashFamily);
  return Object.freeze(state);
}
