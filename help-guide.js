/**
 * help-guide.js — OWNER-HELP: per-feature ℹ️ guide popups.
 *
 * Owner request (ALEX, voice note 2026-10-31): the app has many features
 * whose purpose is not obvious to a new user — the advanced ones most of
 * all (how an optical/Rx reading works, what a dry run is for, …). Every
 * feature therefore carries a small ℹ️ button; tapping it opens ONE
 * shared popup with a short 2–3 line guide: what the feature is for and
 * how it works, in the app's current language (English / اردو).
 *
 * Design (house patterns only):
 * - HELP_TOPICS is the single registry: topic key -> the nav-language.js
 *   dictionary keys for its title and body. Content lives in the
 *   TRANSLATIONS dictionaries (help_<topic>_title / help_<topic>_body),
 *   never as literals here, so both languages are audited the same way
 *   every other string in the app is.
 * - The popup is ONE static <dialog id="helpGuideDialog"> in index.html,
 *   class "billing-modal" (the shared shell whose surface is
 *   var(--modal-surface)) with the unified close button
 *   (class="close-btn", PR #453 / SISP-87 conforming). QC Modal Fix:
 *   the close is the unified 34px soft-slate SVG X, and a
 *   prominent "✓ Got it, Thanks" button dismisses the popup — the
 *   dialog is a nested overlay (data-nested-dialog) that opens ON
 *   TOP of the screen it was tapped from and never navigates away
 *   from it: the #215 one-dialog rule used to close the host dialog
 *   the moment this one opened, which is what sent the operator
 *   back to Home when they tapped ⓘ in Quick Collect.
 * - Wiring is ONE delegated document click handler: any element with
 *   data-help="<topic>" opens the popup for that topic. Feature code
 *   only renders the button; it never wires its own listener.
 * - This module reads and writes NO ledger data. It imports only
 *   nav-language.js (no cycle risk: nav-language imports nothing here).
 *
 * Plan W — Operator handbook: the registry now covers every primary
 * flow (add, collect, void, correct, Waada, kist payoff, backup /
 * restore), and the same dialog doubles as a searchable index:
 * searchHelpTopics filters by title/body text, openHandbookIndex
 * lists every topic with a live search box, and each index row is a
 * data-help button that opens its single-page guide.
 */

import { t } from './nav-language.js';

export const HELP_DIALOG_ID = 'helpGuideDialog';
export const HELP_TITLE_ID = 'helpGuideTitle';
export const HELP_BODY_ID = 'helpGuideBody';
export const HELP_CLOSE_ID = 'helpGuideCloseBtn';
// QC Modal Fix: the prominent "Got it, Thanks" dismiss button at
// the bottom of the guide popup.
export const HELP_GOT_IT_ID = 'helpGuideGotItBtn';
// Plan W — the searchable handbook index inside the same dialog.
export const HELP_INDEX_ID = 'helpGuideIndex';
export const HELP_SEARCH_ID = 'helpGuideSearch';
export const HELP_INDEX_LIST_ID = 'helpGuideIndexList';

/**
 * The topic registry. Keys are the values used in data-help="…"
 * attributes across index.html and the JS renderers. Every entry's
 * title/body keys MUST exist in BOTH the en and ur dictionaries —
 * tests/help-guide.test.js pins that, plus the reverse direction
 * (no registry entry without a mount, no mount without an entry).
 */
export const HELP_TOPICS = Object.freeze({
  field_mode: { titleKey: 'help_field_mode_title', bodyKey: 'help_field_mode_body' },
  optical_rx: { titleKey: 'help_optical_rx_title', bodyKey: 'help_optical_rx_body' },
  signal_area: { titleKey: 'help_signal_area_title', bodyKey: 'help_signal_area_body' },
  splitter_map: { titleKey: 'help_splitter_map_title', bodyKey: 'help_splitter_map_body' },
  splitter_sim: { titleKey: 'help_splitter_sim_title', bodyKey: 'help_splitter_sim_body' },
  gps_pins: { titleKey: 'help_gps_pins_title', bodyKey: 'help_gps_pins_body' },
  dry_run: { titleKey: 'help_dry_run_title', bodyKey: 'help_dry_run_body' },
  commission: { titleKey: 'help_commission_title', bodyKey: 'help_commission_body' },
  router_vault: { titleKey: 'help_router_vault_title', bodyKey: 'help_router_vault_body' },
  footer_studio: { titleKey: 'help_footer_studio_title', bodyKey: 'help_footer_studio_body' },
  feeder_host: { titleKey: 'help_feeder_host_title', bodyKey: 'help_feeder_host_body' },
  waada: { titleKey: 'help_waada_title', bodyKey: 'help_waada_body' },
  waada_score: { titleKey: 'help_waada_score_title', bodyKey: 'help_waada_score_body' },
  group_billing: { titleKey: 'help_group_billing_title', bodyKey: 'help_group_billing_body' },
  suspense: { titleKey: 'help_suspense_title', bodyKey: 'help_suspense_body' },
  daily_closing: { titleKey: 'help_daily_closing_title', bodyKey: 'help_daily_closing_body' },
  owner_khata: { titleKey: 'help_owner_khata_title', bodyKey: 'help_owner_khata_body' },
  khata_doctor: { titleKey: 'help_khata_doctor_title', bodyKey: 'help_khata_doctor_body' },
  mikrotik: { titleKey: 'help_mikrotik_title', bodyKey: 'help_mikrotik_body' },
  qr_scanner: { titleKey: 'help_qr_scanner_title', bodyKey: 'help_qr_scanner_body' },
  bad_debt: { titleKey: 'help_bad_debt_title', bodyKey: 'help_bad_debt_body' },
  prepay: { titleKey: 'help_prepay_title', bodyKey: 'help_prepay_body' },
  kist: { titleKey: 'help_kist_title', bodyKey: 'help_kist_body' },
  // Profile Billing tab M3 (Specs P+Q+R, 2026-11-22) — the six
  // section explainers live behind (i) buttons instead of always
  // visible paragraphs. Each topic reuses its section's own heading
  // as the title and its explainer as the body, so no new i18n keys
  // are added (parity stays 5,222). The help-guide key-scheme test
  // carries a named exception for exactly these six topics.
  billing_cycle: { titleKey: 'prv_bc_heading', bodyKey: 'prv_bc_explainer' },
  payment_channel: { titleKey: 'prv_pch_heading', bodyKey: 'prv_pch_explainer' },
  statement_draft: { titleKey: 'dft_statement_heading', bodyKey: 'dft_statement_explainer' },
  balance_reply: { titleKey: 'dft_balance_heading', bodyKey: 'dft_balance_explainer' },
  payment_slip: { titleKey: 'dft_slip_heading', bodyKey: 'dft_slip_explainer' },
  credit_balance: { titleKey: 'dft_credit_heading', bodyKey: 'dft_credit_explainer' },
  complaints: { titleKey: 'help_complaints_title', bodyKey: 'help_complaints_body' },
  uptime: { titleKey: 'help_uptime_title', bodyKey: 'help_uptime_body' },
  revenue_leak: { titleKey: 'help_revenue_leak_title', bodyKey: 'help_revenue_leak_body' },
  loyalty: { titleKey: 'help_loyalty_title', bodyKey: 'help_loyalty_body' },
  // Reports Register & audit polish: the collapsed Win-Back + Hardware
  // Audit rows mount their own (i) buttons, so both topics are
  // registered here (the bodies reuse the cards' sub-paragraph wording).
  winback: { titleKey: 'help_winback_title', bodyKey: 'help_winback_body' },
  hwaudit: { titleKey: 'help_hwaudit_title', bodyKey: 'help_hwaudit_body' },
  additional_pending: { titleKey: 'help_additional_pending_title', bodyKey: 'help_additional_pending_body' },
  // Plan W — Operator handbook: the primary flows. Waada and the general
  // kist plan already had topics; these six close the remaining gaps so
  // every primary flow (add, collect, void, correct, kist payoff,
  // backup/restore) has a findable page on its own screen.
  add_customer: { titleKey: 'help_add_customer_title', bodyKey: 'help_add_customer_body' },
  collect_payment: { titleKey: 'help_collect_payment_title', bodyKey: 'help_collect_payment_body' },
  void_payment: { titleKey: 'help_void_payment_title', bodyKey: 'help_void_payment_body' },
  correct_payment: { titleKey: 'help_correct_payment_title', bodyKey: 'help_correct_payment_body' },
  kist_payoff: { titleKey: 'help_kist_payoff_title', bodyKey: 'help_kist_payoff_body' },
  backup_restore: { titleKey: 'help_backup_restore_title', bodyKey: 'help_backup_restore_body' },
});

/** All registered topic keys, in registry order. */
export const HELP_TOPIC_KEYS = Object.freeze(Object.keys(HELP_TOPICS));

/**
 * The shared ℹ️ button markup for JS renderers (profile sections).
 * Static mounts in index.html write the same markup by hand.
 * The button is deliberately NOT a close control: no close class, no
 * data-close, no "close" in its id or aria-label (SISP-87 audit).
 */
export function helpButtonMarkup(topicKey) {
  if (typeof topicKey !== 'string' || !Object.hasOwn(HELP_TOPICS, topicKey)) return '';
  return `<button class="help-info-btn" type="button" data-help="${escapeHelpHtml(topicKey)}" aria-label="${escapeHelpHtml(t('help_aria_label'))}">ℹ️</button>`;
}

/**
 * Resolve a topic to its display strings in the requested (or active)
 * language. Returns null for an unknown topic — an unregistered
 * data-help value is a wiring bug the tests pin, never a popup with a
 * raw dictionary key in it.
 */
export function helpTopicContent(topicKey, lang = null) {
  if (typeof topicKey !== 'string' || !Object.hasOwn(HELP_TOPICS, topicKey)) return null;
  const topic = HELP_TOPICS[topicKey];
  if (!topic) return null;
  const foldedLang = typeof lang === 'string' && ['en', 'ur'].includes(lang.trim().toLowerCase())
    ? lang.trim().toLowerCase() : null;
  return { title: t(topic.titleKey, foldedLang), body: t(topic.bodyKey, foldedLang) };
}

/**
 * Plan W — searchable handbook. Every token of the query must appear in
 * the topic's title or body (case-insensitive); an empty query lists
 * every topic in registry order. Pure over the dictionary strings, so
 * it is testable without a DOM.
 */
export function searchHelpTopics(query, lang = null) {
  const foldSearch = (value) => String(value ?? '').normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
    .toLowerCase()
    .replace(/[_\-–—/\\.,:;!?()\[\]{}'"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const tokens = [...new Set(foldSearch(query).split(/\s+/).filter(Boolean))].slice(0, 12);
  return HELP_TOPIC_KEYS.map((key) => ({ key, ...helpTopicContent(key, lang) })).filter(
    ({ key, title, body }) => {
      if (!tokens.length) return true;
      const haystack = foldSearch(`${key} ${title ?? ''} ${body ?? ''}`);
      return tokens.every((token) => haystack.includes(token));
    },
  );
}

function escapeHelpHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Plan W — handbook index list markup for search results. Titles are
 * escaped; each row is a data-help button, so the existing delegated
 * click handler opens its topic (which restores the single-page view).
 */
export function handbookIndexListHtml(results) {
  const seen = new Set();
  const rows = (Array.isArray(results) ? results : []).filter((row) => {
    if (!row || typeof row !== 'object') return false;
    if (typeof row.key !== 'string' || !row.key.trim()) return false;
    if (typeof row.title !== 'string' || !row.title.trim()) return false;
    if (seen.has(row.key)) return false;
    seen.add(row.key);
    return true;
  });
  if (!rows.length) return `<p class="help-guide-empty">${escapeHelpHtml(t('help_handbook_empty'))}</p>`;
  return rows
    .map(
      ({ key, title }) =>
        `<button class="help-index-row" type="button" data-help="${escapeHelpHtml(key)}">${escapeHelpHtml(title)}</button>`,
    )
    .join('');
}

function showHelpBodyView(root) {
  const bodyEl = root.getElementById(HELP_BODY_ID);
  const indexEl = root.getElementById(HELP_INDEX_ID);
  if (bodyEl && typeof bodyEl.removeAttribute === 'function') bodyEl.removeAttribute('hidden');
  else if (bodyEl) bodyEl.hidden = false;
  if (indexEl) indexEl.hidden = true;
}

function showHelpIndexView(root) {
  const bodyEl = root.getElementById(HELP_BODY_ID);
  const indexEl = root.getElementById(HELP_INDEX_ID);
  if (bodyEl) bodyEl.hidden = true;
  if (indexEl && typeof indexEl.removeAttribute === 'function') indexEl.removeAttribute('hidden');
  else if (indexEl) indexEl.hidden = false;
}

/** Plan W — render the index list for a query; -1 when the dialog is absent. */
export function renderHandbookIndex(doc, query = '') {
  try {
  const root = resolveDocument(doc);
  if (!root || typeof root.getElementById !== 'function') return -1;
  const listEl = root.getElementById(HELP_INDEX_LIST_ID);
  if (!listEl) return -1;
  const results = searchHelpTopics(query);
  listEl.innerHTML = handbookIndexListHtml(results);
  return results.length;
  } catch { return -1; }
}

function showHelpDialog(root) {
  const dialog = root.getElementById(HELP_DIALOG_ID);
  if (!dialog) return false;
  if (typeof dialog.showModal === 'function') {
    try {
      if (!dialog.open) dialog.showModal();
    } catch {
      dialog.hidden = false;
    }
  } else {
    dialog.hidden = false;
  }
  return true;
}

/**
 * Plan W — open the handbook index: the dialog title, a search box and
 * the full topic list (filtered live by the search box). Returns false
 * when the dialog is absent.
 */
export function openHandbookIndex(doc = null) {
  try {
  const root = resolveDocument(doc);
  if (!root || typeof root.getElementById !== 'function') return false;
  const dialog = root.getElementById(HELP_DIALOG_ID);
  if (!dialog) return false;
  const titleEl = root.getElementById(HELP_TITLE_ID);
  if (titleEl) titleEl.textContent = t('help_handbook_title');
  showHelpIndexView(root);
  renderHandbookIndex(root, '');
  const searchEl = root.getElementById(HELP_SEARCH_ID);
  if (searchEl) searchEl.value = '';
  return showHelpDialog(root);
  } catch { return false; }
}

function resolveDocument(doc) {
  if (doc) return doc;
  return typeof document !== 'undefined' ? document : null;
}

/**
 * Open the shared guide popup for a topic. Returns true when the popup
 * was shown, false for an unknown topic or a missing dialog (never
 * throws — a help button must never break the screen it sits on).
 */
export function openHelpTopic(topicKey, doc = null) {
  try {
  const content = helpTopicContent(topicKey);
  const root = resolveDocument(doc);
  if (!content || !root || typeof root.getElementById !== 'function') return false;
  const dialog = root.getElementById(HELP_DIALOG_ID);
  if (!dialog) return false;
  const titleEl = root.getElementById(HELP_TITLE_ID);
  const bodyEl = root.getElementById(HELP_BODY_ID);
  if (titleEl) titleEl.textContent = content.title;
  if (bodyEl) bodyEl.textContent = content.body;
  // Plan W: a topic opened from the index restores the single-page view.
  showHelpBodyView(root);
  return showHelpDialog(root);
  } catch { return false; }
}

/** Close the shared guide popup (no-op when it is not open). */
export function closeHelpGuide(doc = null) {
  try {
  const root = resolveDocument(doc);
  if (!root || typeof root.getElementById !== 'function') return false;
  const dialog = root.getElementById(HELP_DIALOG_ID);
  if (!dialog) return false;
  if (typeof dialog.close === 'function') {
    try { dialog.close(); } catch { dialog.hidden = true; }
  } else dialog.hidden = true;
  // Plan W: closing resets the dialog to the single-page view, so the
  // next open never lands on a stale search list.
  showHelpBodyView(root);
  return true;
  } catch { return false; }
}

let helpGuidesWired = false;

/**
 * Register the ONE delegated click handler + the popup's own close
 * button. Idempotent: app.js calls this once at startup; later calls
 * are no-ops. The handler matches the house delegation style
 * (event.target.closest('[data-…]')) used across app.js.
 */
export function initHelpGuides(doc = null) {
  const root = resolveDocument(doc);
  if (!root || helpGuidesWired) return false;
  if (typeof root.addEventListener !== 'function') return false;
  try {
  // Plan W: the header handbook button opens the searchable index, and
  // typing in the index search box re-renders the list live.
  const handbookBtn = typeof root.getElementById === 'function' ? root.getElementById('handbookButton') : null;
  if (handbookBtn && typeof handbookBtn.addEventListener === 'function') {
    handbookBtn.addEventListener('click', () => openHandbookIndex(root));
  }
  // QC Modal Fix: the "Got it, Thanks" button dismisses the popup —
  // the same close the ✕ does, so the operator always has an
  // explicit, unmissable way out that never navigates anywhere.
  const gotItBtn = typeof root.getElementById === 'function' ? root.getElementById(HELP_GOT_IT_ID) : null;
  if (gotItBtn && typeof gotItBtn.addEventListener === 'function') {
    gotItBtn.addEventListener('click', () => closeHelpGuide(root));
  }
  root.addEventListener('input', (event) => {
    const target = event && event.target;
    if (!target || target.id !== HELP_SEARCH_ID) return;
    renderHandbookIndex(root, target.value || '');
  });
  root.addEventListener('click', (event) => {
    const target = event && event.target;
    if (!target || typeof target.closest !== 'function') return;
    if (target.closest(`#${HELP_CLOSE_ID}`)) {
      closeHelpGuide(root);
      return;
    }
    const trigger = target.closest('[data-help]');
    if (trigger && typeof trigger.getAttribute === 'function') {
      openHelpTopic(trigger.getAttribute('data-help'), root);
    }
  });
  } catch { helpGuidesWired = false; return false; }
  helpGuidesWired = true;
  return true;
}
