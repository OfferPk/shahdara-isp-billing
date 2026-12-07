/**
 * save-payment-overlay.js — Save Payment spinner overlay + instant
 * double-tap lock (38th queue item, user spec 2026-12-06).
 *
 * The visual half of the Plan 437 double-tap guard, shared by the three
 * save paths (Quick Collect, Bulk Collect, Add Payment): a frosted
 * processing overlay inside the modal/form while the ledger write runs,
 * a 52px banking spinner, the exact amount pill, and the save button's
 * label swap to a mini-spinner + "Saving...".
 *
 * Why a shared helper: the three handlers are separate (there is no
 * single shared save function), but the overlay markup, the spinner,
 * the label swap and the paint yield are identical in all three — one
 * helper, one CSS rule, per-modal elements. Each modal keeps its own
 * guard instance (a shared guard would block a Bulk save while a QC
 * save is in flight); only the visible half is shared.
 *
 * The overlay text is hardcoded English (Plan 634 precedent — the
 * overlay is transient, the amount pill is numeric, and no new i18n
 * key is added, so parity stays 5,317). The amount pill must be
 * passed in already formatted with formatPKR (never a hardcoded
 * "Rs. ").
 *
 * No top-level document access: every function guards
 * `typeof document === 'undefined'`, so the module imports cleanly
 * in node tests (the yield then resolves at once, and the overlay
 * calls are no-ops without a page).
 */

export const SAVE_OVERLAY_TITLE = 'Saving Payment...';
export const SAVE_OVERLAY_SUBTITLE = 'Recording payment & preparing receipt — please wait';
export const SAVE_OVERLAY_SAVING_LABEL = 'Saving...';

/** The label each swapped button had before the swap, keyed by button. */
const savedButtonLabels = new WeakMap();

/**
 * Yield one browser paint frame, so the overlay and its spinner render
 * before the synchronous ledger write blocks the main thread. Without
 * a page (node tests) there is no frame to yield to, so the promise
 * resolves at once and the save still runs right after.
 */
export function paintYield() {
  if (typeof requestAnimationFrame !== 'function') return Promise.resolve();
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 30));
  });
}

/**
 * Show the processing overlay inside `container` (a modal dialog or a
 * form card — the container is the positioning context). One overlay
 * per container: showing again first removes the old one, so a
 * resubmit can never stack two. Returns the overlay element, or null
 * without a page. The amount pill is shown only when `amountText` is
 * non-empty.
 */
export function showSaveOverlay(container, { amountText = '', title = SAVE_OVERLAY_TITLE, subtitle = SAVE_OVERLAY_SUBTITLE } = {}) {
  if (!container || typeof container !== 'object') return null;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  hideSaveOverlay(container);
  const overlay = document.createElement('div');
  overlay.className = 'save-payment-overlay';
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');
  const spinner = document.createElement('span');
  spinner.className = 'save-payment-spinner';
  spinner.setAttribute('aria-hidden', 'true');
  overlay.appendChild(spinner);
  const titleEl = document.createElement('p');
  titleEl.className = 'save-payment-overlay-title';
  titleEl.textContent = title;
  overlay.appendChild(titleEl);
  if (String(amountText || '').trim() !== '') {
    const pill = document.createElement('p');
    pill.className = 'save-payment-overlay-amount';
    pill.textContent = amountText;
    overlay.appendChild(pill);
  }
  const subtitleEl = document.createElement('p');
  subtitleEl.className = 'save-payment-overlay-subtitle';
  subtitleEl.textContent = subtitle;
  overlay.appendChild(subtitleEl);
  if (typeof container.appendChild === 'function') container.appendChild(overlay);
  return overlay;
}

/** Remove the overlay from `container`, if one is showing. Safe to call when none is. */
export function hideSaveOverlay(container) {
  if (!container || typeof container !== 'object') return;
  if (typeof container.querySelector !== 'function') return;
  const overlay = container.querySelector('.save-payment-overlay');
  if (overlay && typeof overlay.remove === 'function') overlay.remove();
}

/**
 * Swap a save button to its busy label: a mini spinner + "Saving...".
 * The resting label is saved (first swap only), so the restore never
 * hardcodes a string — a dynamic label (Bulk's count/total) comes
 * back exactly as it was. The disable itself stays with the guard
 * (doubleTapSaveGuardSetDisabled); this is only the visible half.
 * Without a page the label still swaps to plain "Saving..." text.
 */
export function swapSaveButtonToSaving(button) {
  if (!button || typeof button !== 'object') return;
  if (savedButtonLabels.has(button)) return;
  savedButtonLabels.set(button, typeof button.textContent === 'string' ? button.textContent : '');
  if (typeof button.setAttribute === 'function') button.setAttribute('aria-busy', 'true');
  // The mini spinner rides beside the label — but only when the page
  // offers the whole DOM surface (createElement + createTextNode +
  // appendChild). A partial mock document (the QC submit tests stub
  // createElement only) falls back to the plain "Saving..." text, so
  // the swap never throws on a host that cannot build the span.
  const canBuildBusyContent = typeof document !== 'undefined'
    && typeof document.createElement === 'function'
    && typeof document.createTextNode === 'function'
    && typeof button.appendChild === 'function';
  if (canBuildBusyContent) {
    if (typeof button.textContent === 'string') button.textContent = '';
    while (button.firstChild && typeof button.removeChild === 'function') button.removeChild(button.firstChild);
    const mini = document.createElement('span');
    mini.className = 'save-button-mini-spinner';
    mini.setAttribute('aria-hidden', 'true');
    button.appendChild(mini);
    button.appendChild(document.createTextNode(` ${SAVE_OVERLAY_SAVING_LABEL}`));
  } else if (typeof button.textContent === 'string') {
    button.textContent = SAVE_OVERLAY_SAVING_LABEL;
  }
}

/**
 * Restore a swapped button's resting label. `restoreText`, when given,
 * wins (the caller re-derives the label — Quick Collect's
 * quickCollectOneScreenSaveLabel, Add Payment's i18n value); otherwise
 * the label saved at swap time comes back (Bulk's dynamic count/total
 * label). A button that was never swapped is left alone.
 */
export function restoreSaveButtonLabel(button, restoreText) {
  if (!button || typeof button !== 'object') return;
  if (!savedButtonLabels.has(button)) return;
  const saved = savedButtonLabels.get(button);
  savedButtonLabels.delete(button);
  if (typeof button.removeAttribute === 'function') button.removeAttribute('aria-busy');
  const text = typeof restoreText === 'string' ? restoreText : (typeof saved === 'string' ? saved : '');
  if (typeof button.textContent === 'string') button.textContent = text;
}
