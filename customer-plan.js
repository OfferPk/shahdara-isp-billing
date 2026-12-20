/**
 * Package, monthly fee and connection date on "Add a customer" (#289).
 *
 * The Add Customer form only asked for name / CNIC / phone / address / area / zone, so a new
 * connection had no fee and never showed up in Quick Collect or Bulk Collect until the owner
 * found Customer Info → Edit. This module adds three optional fields to the form:
 *  - Package: a pick from the package catalogue (BILL_PACKAGES), which fills in the fee;
 *  - Monthly fee (PKR): editable, so a custom price works too;
 *  - Connection date: defaults to today (Pakistan date).
 * After the app saves the new customer (its own validation and duplicate check are untouched),
 * the plan goes through the existing billing logic: core updateCustomerProfile (the same path as
 * the profile Edit form, keeping package history) and generateMonthlyBillsThroughCurrentMonth,
 * committed via the app's normal save (quickCollectModalController.commitState). The customer
 * is pending in Quick Collect / Bulk Collect straight away. Name-only adds still work.
 *
 * The profile Edit form already has Package / speed, Monthly selling amount and Connection date;
 * it gets the same package picker, which fills both fields.
 */
import { updateCustomerProfile, generateMonthlyBillsThroughCurrentMonth } from './core.js';
import { BILL_PACKAGES } from './package-catalog.js';
import { getPakistanLocalDate } from './nav-quick-collect.js';
import { dsIcon } from './ds-icons.js';
import { t } from './nav-language.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const pkr = n => `PKR ${Number(n || 0).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;
// Invisible/bidi marks and tatweel never split a fee, package label or
// id into a different one (comparison-only; stored values untouched).
const PLAN_INVISIBLE_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u061C\u0640\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
const planSafeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };
const PLAN_PLACEHOLDERS = new Set(['', 'na', 'null', 'none', 'nil', 'unknown', 'undefined', 'false', 'notset', 'tbd', 'pending', 'notapplicable']);
const planPlaceholder = value => PLAN_PLACEHOLDERS.has(String(value ?? '').normalize('NFKC').replace(PLAN_INVISIBLE_RE, '').toLowerCase().replace(/[\s./_-]+/g, ''));
function planIdKey(value) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value);
  if (typeof value !== 'string') return '';
  const id = value.normalize('NFKC').replace(PLAN_INVISIBLE_RE, '').trim()
    .replace(/[\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) - 0x0660))
    .toLowerCase();
  if (planPlaceholder(id)) return '';
  return /^\d+$/.test(id) ? id.replace(/^0+(?=\d)/, '') : id;
}

export const PLAN_FEE_ERROR = 'Monthly fee must be greater than zero, or leave it empty.';
export const PLAN_PACKAGE_ERROR = 'Choose one of the available packages.';
export const PLAN_DATE_ERROR = 'Enter a valid connection date.';

/**
 * Parse a fee typed/pasted/imported at the plan layer. Urdu (۰-۹) and
 * Arabic-Indic (٠-٩) digits, Arabic decimal/thousands separators and
 * grouped thousands ("1,500", "1 500") read as the amount the operator
 * meant instead of NaN. Returns null for empty, NaN for junk.
 */
export function parsePlanFee(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return value;
  // Forged non-text fee is junk, never an empty box.
  if (typeof value !== 'string') return NaN;
  const typed = value.normalize('NFKC').replace(PLAN_INVISIBLE_RE, '').trim();
  if (!typed) return null;
  const grouped = typed
    .replace(/[۰-۹]/g, ch => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[٠-٩]/g, ch => String(ch.charCodeAt(0) - 0x0660))
    .replace(/٫/g, '.')
    .replace(/^(?:rs\.?|pkr|₨)\s*:?\s*/i, '')
    .replace(/\s*(?:\/-|rs\.?|pkr|rupees?)$/i, '');
  // A malformed grouping ("1,50", "15 00") is junk, never a different
  // fee: only proper thousands groups may carry a separator.
  const [intPart, ...fracParts] = grouped.replace(/^-/, '').split('.');
  if (/[,٬\s]/.test(intPart) && !/^\d{1,3}([,٬\s]\d{3})+$/.test(intPart)) return NaN;
  if (fracParts.some(part => /[,٬\s]/.test(part))) return NaN;
  const text = typed
    .replace(/[۰-۹]/g, ch => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[٠-٩]/g, ch => String(ch.charCodeAt(0) - 0x0660))
    .replace(/٫/g, '.')
    // Currency marks: "Rs 1,500" / "PKR 1500/-" = 1500.
    .replace(/^(?:rs\.?|pkr|₨)\s*:?\s*/i, '')
    .replace(/\s*(?:\/-|rs\.?|pkr|rupees?)$/i, '')
    .replace(/[٬,\s]/g, '');
  // Plain decimal only: hex/scientific spellings are junk.
  return /^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) ? Number(text) : NaN;
}

/** Fee in whole paisa, like core checkPositiveAmount; rounds-to-zero is no fee. */
function cleanFeeAmount(amount) {
  const rounded = Math.round(Number(amount) * 100) / 100;
  // Importer ceiling: an extra zero must not bill a million-plus.
  if (!Number.isFinite(amount) || amount <= 0 || rounded <= 0 || rounded > 999999) throw new Error(PLAN_FEE_ERROR);
  return rounded;
}

/**
 * Connection date guard at the plan layer: junk or impossible calendar
 * dates (2026-02-30) are refused BEFORE the customer is saved, instead
 * of the save succeeding and the whole package/fee being lost after it.
 * Surrounding whitespace (draft/import) is trimmed. Future dates stay
 * allowed — a scheduled connection is a real state in this app.
 */
function cleanConnectionDate(value) {
  // Urdu/Arabic-Indic/fullwidth digits are the same calendar date;
  // canonical ASCII is what gets stored.
  const text = String(value ?? '').normalize('NFKC').replace(PLAN_INVISIBLE_RE, '').trim()
    .replace(/[\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) - 0x0660));
  if (!text) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error(PLAN_DATE_ERROR);
  const year = Number(text.slice(0, 4));
  if (year < 2000 || year > 2100) throw new Error(PLAN_DATE_ERROR);
  const parsed = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== text) throw new Error(PLAN_DATE_ERROR);
  return text;
}

/** Read the plan fields. Returns null when nothing billing-related was entered. */
export function normalizePlan(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const packageId = planSafeGet(input, 'packageId') ?? '';
  const fee = planSafeGet(input, 'fee') ?? '';
  const connectionDate = planSafeGet(input, 'connectionDate') ?? '';
  const packageKey = String(packageId ?? '').normalize('NFKC').replace(PLAN_INVISIBLE_RE, '').trim().toLowerCase();
  // Fullwidth/label/spacing variants of a package still match.
  const squash = s => String(s).normalize('NFKC').replace(PLAN_INVISIBLE_RE, '')
    .replace(/[۰-۹]/g, ch => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[٠-٩]/g, ch => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\s/_-]+/g, '').toLowerCase();
  // A placeholder package ("unknown", "tbd" from an import sheet) is
  // no package, not a wrong package: the typed fee still applies.
  // A real but unknown label is still refused.
  const plan = packageKey && !planPlaceholder(packageKey)
    ? BILL_PACKAGES.find(p => p.id.toLowerCase() === packageKey || squash(p.id) === squash(packageKey) || squash(p.label) === squash(packageKey))
    : null;
  if (packageKey && !plan && !planPlaceholder(packageKey)) throw new Error(PLAN_PACKAGE_ERROR);
  const date = cleanConnectionDate(connectionDate);
  const parsedFee = parsePlanFee(fee);
  const amount = parsedFee === null ? (plan ? plan.price : null) : cleanFeeAmount(parsedFee);
  if (!plan && amount === null) return date ? { packageLabel: '', fee: null, connectionDate: date } : null;
  return { packageLabel: plan ? plan.label : '', fee: amount, connectionDate: date };
}

/**
 * Apply a plan to a (new) customer with the existing billing logic and create this month's bill.
 * Returns { nextState, billed } where billed is the current month's bill (or null).
 */
export function applyCustomerPlan(state, customerId, plan, referenceDate = new Date()) {
  if (!plan || typeof plan !== 'object') return { nextState: state, billed: null };
  // A forged state is refused before any write (rollback): the caller
  // toasts the failure instead of a false success.
  if (!state || typeof state !== 'object' || !Array.isArray(planSafeGet(state, 'customers'))) {
    throw new Error('Customer record could not be read; package was not applied.');
  }
  // Direct callers (bulk import, inline edit) hand plan fields straight
  // in, so the same guards as normalizePlan run here: a grouped/Urdu
  // fee string parses, a whitespace-only label never wipes the saved
  // package, and a junk date is refused before any profile write.
  // A placeholder label ("unknown", "-") is no package: it must never
  // wipe the package already saved on the customer.
  const rawLabel = String(planSafeGet(plan, 'packageLabel') ?? '').replace(PLAN_INVISIBLE_RE, '').trim();
  const packageLabel = planPlaceholder(rawLabel) ? '' : rawLabel;
  const rawFee = planSafeGet(plan, 'fee');
  const parsedFee = rawFee === undefined ? null : parsePlanFee(rawFee);
  const fee = parsedFee === null ? null : cleanFeeAmount(parsedFee);
  const connectionDate = cleanConnectionDate(planSafeGet(plan, 'connectionDate'));
  const values = {};
  if (packageLabel) values.packageSpeed = packageLabel;
  if (fee !== null) values.monthlySellingAmount = fee;
  if (connectionDate) values.connectionDate = connectionDate;
  if (!Object.keys(values).length) return { nextState: state, billed: null };
  // Canonical id spelling (007, ۷, fullwidth) finds the same customer;
  // the stored id itself is never rewritten.
  const wantedKey = planIdKey(customerId);
  const current = state.customers.find(c => planSafeGet(c, 'id') === customerId)
    ?? state.customers.find(c => String(planSafeGet(c, 'id')) === String(customerId))
    ?? (wantedKey ? state.customers.find(c => planIdKey(planSafeGet(c, 'id')) === wantedKey) : undefined);
  const month = getPakistanLocalDate(referenceDate).slice(0, 7);
  const rawBills = planSafeGet(current, 'bills');
  if (current && rawBills !== undefined && !Array.isArray(rawBills)) {
    throw new Error('Customer record could not be read; package was not applied.');
  }
  const currentBills = Array.isArray(rawBills) ? rawBills : [];
  const currentBill = currentBills.find(b => planSafeGet(b, 'month') === month) ?? null;
  // Duplicate-save guard: the exact plan is already on the customer and
  // this month's bill exists, so a second apply (double submit, submit
  // + continue-anyway) is a no-op the caller can skip committing.
  const storedLabel = String(current?.packageSpeed ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (current
    && (!packageLabel || storedLabel === packageLabel.replace(/\s+/g, ' ').toLowerCase())
    && (fee === null || parsePlanFee(planSafeGet(current, 'monthlySellingAmount')) === fee)
    && (!connectionDate || current.connectionDate === connectionDate)
    && (fee === null || currentBill)) {
    return { nextState: state, billed: currentBill, alreadyApplied: true };
  }
  const rawStaff = String(planSafeGet(plan, 'staffName') ?? '').replace(PLAN_INVISIBLE_RE, '').trim();
  values.packageChangeStaffName = planPlaceholder(rawStaff) ? 'Add customer' : rawStaff;
  let next = updateCustomerProfile(state, current?.id ?? customerId, values, referenceDate);
  if (values.monthlySellingAmount) next = generateMonthlyBillsThroughCurrentMonth(next, referenceDate);
  const billedCustomer = (Array.isArray(planSafeGet(next, 'customers')) ? next.customers : [])
    .find(c => planSafeGet(c, 'id') === (current?.id ?? customerId));
  const billed = (Array.isArray(planSafeGet(billedCustomer, 'bills')) ? billedCustomer.bills : [])
    .find(b => planSafeGet(b, 'month') === month) ?? null;
  return { nextState: next, billed };
}

const packageOptions = (placeholder, placeholderKey = '') => `<option value=""${placeholderKey ? ` data-i18n="${placeholderKey}"` : ''}>${esc(placeholder)}</option>${BILL_PACKAGES.map(p =>
  `<option value="${esc(p.id)}" data-price="${p.price}">${esc(p.label)} · ${esc(pkr(p.price))}</option>`).join('')}`;

export function setupCustomerPlan({ win = window, doc = document, getController = () => win.quickCollectModalController } = {}) {
  const form = doc.getElementById('addCustomerForm');
  const fields = doc.getElementById('newCustomerFields');
  if (!form || !fields || doc.getElementById('newCustomerPackage')) return null;
  const today = () => getPakistanLocalDate();

  const group = doc.createElement('div');
  group.className = 'cp-plan-group';
  group.innerHTML = `
    <p class="cp-plan-heading"><span data-i18n="addcust_plan_heading">${esc(t('addcust_plan_heading'))}</span> <span class="optional-label" data-i18n="addcust_plan_note">${esc(t('addcust_plan_note'))}</span></p>
    <label class="field-label" for="newCustomerPackage"><span data-i18n="qcpkg_label">${esc(t('qcpkg_label'))}</span></label>
    <select id="newCustomerPackage" name="packageId">${packageOptions(t('addcust_plan_none'), 'addcust_plan_none')}</select>
    <div class="cp-plan-row">
      <div class="cp-plan-cell">
        <label class="field-label" for="newCustomerFee"><span data-i18n="addcust_monthly_fee">${esc(t('addcust_monthly_fee'))}</span></label>
        <input id="newCustomerFee" name="monthlyFee" type="number" min="1" step="1" inputmode="numeric" data-i18n-placeholder="addcust_monthly_fee_ph" placeholder="${esc(t('addcust_monthly_fee_ph'))}">
      </div>
      <div class="cp-plan-cell">
        <label class="field-label" for="newCustomerConnectionDate"><span data-i18n="addcust_connection_date">${esc(t('addcust_connection_date'))}</span></label>
        <input id="newCustomerConnectionDate" name="connectionDate" type="date">
      </div>
    </div>
    <p id="newCustomerPlanHint" class="cp-plan-hint" aria-live="polite"></p>`;
  const errorBox = doc.getElementById('addCustomerError');
  // Right after Name / CNIC / Phone, before the optional address fields.
  const anchor = doc.getElementById('newCustomerPhoneHint')?.nextElementSibling || errorBox || fields.lastElementChild;
  fields.insertBefore(group, anchor);

  const pkgSel = group.querySelector('#newCustomerPackage');
  const feeInput = group.querySelector('#newCustomerFee');
  const dateInput = group.querySelector('#newCustomerConnectionDate');
  const hint = group.querySelector('#newCustomerPlanHint');
  // An untouched default date rolls forward to today on reopen/reset
  // (value still equals the old default); a date the operator picked
  // or a restored draft carries is kept as-is.
  const setToday = () => {
    const t = today();
    dateInput.max = '';
    if (!dateInput.value || dateInput.value === dateInput.defaultValue) dateInput.value = t;
    dateInput.defaultValue = t;
  };
  setToday();

  // The fee the package picker last filled in by itself. Clearing the
  // package clears only that auto fee; a fee typed by hand is kept.
  let autoFee = '';
  let lastPlanErrorText = '';
  const clearPlanError = field => {
    field?.removeAttribute?.('aria-invalid');
    field?.removeAttribute?.('aria-describedby');
    if (errorBox && lastPlanErrorText && errorBox.textContent === lastPlanErrorText) {
      errorBox.textContent = '';
      errorBox.hidden = true;
      lastPlanErrorText = '';
    }
  };
  const showPlanError = err => {
    const field = err.message === PLAN_PACKAGE_ERROR ? pkgSel
      : err.message === PLAN_DATE_ERROR ? dateInput : feeInput;
    const text = err.message === PLAN_PACKAGE_ERROR ? t('addcust_plan_err_package')
      : err.message === PLAN_FEE_ERROR ? t('addcust_plan_err_fee') : err.message;
    if (errorBox) { errorBox.textContent = text; errorBox.hidden = false; }
    lastPlanErrorText = text;
    if (field === feeInput) feeInput.setAttribute('aria-invalid', 'true');
    else field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', 'addCustomerError');
    field.focus();
  };

  const updateHint = () => {
    // The hint must promise what save will do: a package with the fee
    // box cleared still bills at the package price (normalizePlan
    // fills it), and a typed-but-invalid fee is an error, not "no fee".
    const parsed = parsePlanFee(feeInput.value);
    if (parsed !== null && (!Number.isFinite(parsed) || parsed <= 0 || Math.round(parsed * 100) <= 0)) {
      hint.textContent = t('addcust_plan_err_fee');
      hint.dataset.state = 'error';
      return;
    }
    const packagePrice = Number(pkgSel.selectedOptions?.[0]?.dataset.price) || null;
    const fee = parsed !== null ? Math.round(parsed * 100) / 100 : packagePrice;
    hint.textContent = fee > 0
      ? t('addcust_plan_hint_billed', null, { amount: pkr(fee) })
      : t('addcust_plan_hint_none');
    hint.dataset.state = fee > 0 ? 'billed' : 'none';
  };
  pkgSel.addEventListener('change', () => {
    const price = pkgSel.selectedOptions[0]?.dataset.price;
    if (price) { feeInput.value = price; autoFee = String(price); }
    else if (autoFee && feeInput.value === autoFee) { feeInput.value = ''; autoFee = ''; }
    clearPlanError(pkgSel);
    updateHint();
  });
  feeInput.addEventListener('input', () => {
    // A typed fee keeps the package label but no longer has to match its list price.
    clearPlanError(feeInput);
    updateHint();
  });
  dateInput.addEventListener('input', () => clearPlanError(dateInput));
  dateInput.addEventListener('change', () => clearPlanError(dateInput));
  form.addEventListener('reset', () => win.setTimeout(() => { autoFee = ''; setToday(); updateHint(); }, 0));
  // Every entry path (home tile, list "+", speed-dial) goes through the
  // shared opener, which announces itself; refresh date/hint then, so a
  // restored draft also shows the right plan hint.
  doc.addEventListener('add-customer:opened', () => win.setTimeout(() => { setToday(); updateHint(); }, 0));
  doc.addEventListener('shahdara:language-change', () => updateHint());
  updateHint();

  // Apply the plan once the app has saved the customer (submit or "continue anyway").
  // One watch at a time: a double submit, or submit + continue-anyway in
  // the same tick, must not apply/commit/toast the plan twice.
  let saveWatchInFlight = false;
  const appliedCustomerIds = new Set();
  const nameKey = value => String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  function watchSave() {
    if (saveWatchInFlight) return null;
    const before = getController()?.getState?.();
    if (!before) return null;
    const known = new Set(before.customers.map(c => c.id));
    let plan;
    try {
      plan = normalizePlan({ packageId: pkgSel.value, fee: feeInput.value, connectionDate: dateInput.value });
    } catch (err) {
      return err; // reported by the capture listener
    }
    if (!plan) return null;
    const typedName = nameKey(doc.getElementById('newCustomerName')?.value);
    saveWatchInFlight = true;
    win.setTimeout(() => {
      saveWatchInFlight = false;
      const ctl = getController();
      const st = ctl?.getState?.();
      const unknowns = (st?.customers ?? []).filter(c => !known.has(c.id));
      // One new customer is the save; several means something else also
      // added records in the same tick, so only the name the operator
      // typed may receive this plan — never the first stranger.
      const added = unknowns.length === 1 ? unknowns[0]
        : unknowns.find(c => typedName && nameKey(c.name) === typedName);
      if (!added) {
        if (unknowns.length > 1 && typeof win.toast === 'function') {
          win.toast(t('addcust_plan_toast_failed', null, { message: 'more than one customer was added at once; set the package from Customer Info.' }), { type: 'error', title: t('addcust_plan_failed_title') });
        }
        return;
      }
      if (appliedCustomerIds.has(added.id)) return;
      try {
        const { nextState, billed, alreadyApplied } = applyCustomerPlan(st, added.id, plan);
        if (alreadyApplied) { appliedCustomerIds.add(added.id); return; }
        ctl.commitState(nextState);
        appliedCustomerIds.add(added.id);
        const due = billed ? Number(billed.dueAmount) || 0 : 0;
        if (typeof win.toast === 'function' && due > 0) {
          win.toast(t('addcust_plan_toast_billed', null, { number: added.customerNumber, amount: pkr(due) }), {
            actionLabel: t('addcust_plan_collect_first'), onAction: () => getController()?.open?.(added.id), duration: 6000
          });
        }
        doc.dispatchEvent(new win.CustomEvent('customer-plan:applied', { detail: { customerId: added.id, due } }));
      } catch (err) {
        if (typeof win.toast === 'function') win.toast(t('addcust_plan_toast_failed', null, { message: err.message }), { type: 'error', title: t('addcust_plan_failed_title') });
      }
    }, 0);
    return null;
  }
  form.addEventListener('submit', event => {
    const err = watchSave();
    if (err) {
      event.preventDefault();
      event.stopImmediatePropagation();
      showPlanError(err);
    }
  }, true);
  // "Continue anyway" must not silently save without the plan when the
  // fee/package/date is invalid — same refusal as the submit path.
  doc.getElementById('continueNewCustomerAnyway')?.addEventListener('click', event => {
    const err = watchSave();
    if (err) {
      event.preventDefault();
      event.stopImmediatePropagation();
      showPlanError(err);
    }
  }, true);

  // Profile Edit form: a package picker that fills Package / speed + Monthly selling amount.
  const speedInput = doc.getElementById('packageSpeedInput');
  const sellInput = doc.getElementById('monthlySellingAmountInput');
  const speedLabel = speedInput?.closest('label');
  if (speedLabel && sellInput && !doc.getElementById('profilePackagePicker')) {
    const pick = doc.createElement('label');
    pick.className = 'profile-field cp-profile-picker';
    pick.setAttribute('for', 'profilePackagePicker');
    pick.innerHTML = `<span class="field-label">Pick a package <span class="optional-label">Fills package and monthly amount · still editable</span></span><select id="profilePackagePicker">${packageOptions('Choose a package…')}</select>`;
    speedLabel.parentNode.insertBefore(pick, speedLabel);
    const sel = pick.querySelector('select');
    let autoSpeed = '';
    let autoSell = '';
    sel.addEventListener('change', () => {
      const plan = BILL_PACKAGES.find(p => p.id === sel.value);
      if (!plan) {
        // Back to "Choose a package…": clear only what the picker
        // itself filled; hand-edited speed/amount stay.
        if (!autoSpeed || speedInput.value !== autoSpeed || sellInput.value !== autoSell) return;
        speedInput.value = '';
        sellInput.value = '';
        autoSpeed = '';
        autoSell = '';
      } else {
        speedInput.value = plan.label;
        sellInput.value = String(plan.price);
        autoSpeed = plan.label;
        autoSell = String(plan.price);
      }
      for (const el of [speedInput, sellInput]) {
        el.dispatchEvent(new win.Event('input', { bubbles: true }));
        el.dispatchEvent(new win.Event('change', { bubbles: true }));
      }
    });
  }
  return { normalizePlan, applyCustomerPlan };
}

export function setupInlineBillEdit({ win = window, doc = document, getController = () => win.quickCollectModalController } = {}) {
  let dialog = doc.getElementById('inlineBillEditDialog');
  if (!dialog) {
    dialog = doc.createElement('dialog');
    dialog.id = 'inlineBillEditDialog';
    dialog.className = 'modal inline-bill-dialog';
    dialog.setAttribute('aria-labelledby', 'inlineBillEditTitle');
    dialog.innerHTML = `
      <div class="modal-content inline-bill-modal-content">
        <div class="modal-heading">
          <div>
            <p class="eyebrow" id="inlineBillEditEyebrow">MONTHLY BILL</p>
            <h2 id="inlineBillEditTitle">Set monthly bill</h2>
          </div>
          <button class="close-button" type="button" data-close-dialog aria-label="Close">${dsIcon('X', 16)}</button>
        </div>
        <form id="inlineBillEditForm" method="dialog" novalidate>
          <p id="inlineBillCustomerInfo" class="inline-bill-customer-info"></p>
          
          <div class="field-group">
            <label class="field-label" for="inlineBillFeeInput">Monthly fee (PKR) <span class="required-indicator">*</span></label>
            <input id="inlineBillFeeInput" name="monthlyFee" type="number" min="1" step="1" inputmode="numeric" placeholder="e.g. 1500" required>
          </div>

          <div class="inline-bill-quick-picks" aria-label="Quick pick common fees">
            <span class="quick-pick-label">Quick pick:</span>
            <div class="quick-pick-chips">
              <button type="button" class="chip-btn" data-fee="1000">Rs 1,000</button>
              <button type="button" class="chip-btn" data-fee="1500">Rs 1,500</button>
              <button type="button" class="chip-btn" data-fee="2000">Rs 2,000</button>
              <button type="button" class="chip-btn" data-fee="2500">Rs 2,500</button>
              <button type="button" class="chip-btn" data-fee="3000">Rs 3,000</button>
            </div>
          </div>

          <div class="field-group">
            <label class="field-label" for="inlineBillPackageSelect">Package <span class="optional-label">Optional · e.g. 15MBPS</span></label>
            <select id="inlineBillPackageSelect" name="packageId">
              ${packageOptions('No package yet / custom fee')}
            </select>
          </div>

          <p id="inlineBillError" class="field-error-message" role="alert" hidden></p>
          <p id="inlineBillHint" class="inline-bill-hint" aria-live="polite">
            This month's bill is created on save, so the customer shows as pending in Quick Collect and Bulk Collect.
          </p>

          <div class="modal-actions">
            <button id="inlineBillCancelBtn" class="secondary-button btn-glass-secondary" type="button" data-close-dialog>Cancel</button>
            <button id="inlineBillSaveBtn" class="primary-button btn-neon-glass" type="submit">Save Bill</button>
          </div>
        </form>
      </div>`;
    doc.body.appendChild(dialog);
  }
  // Setup twice would stack duplicate document/form listeners and
  // double-commit every inline save; the first wiring wins.
  if (dialog.dataset.inlineBillWired) return { open: dialog._inlineBillOpen };
  dialog.dataset.inlineBillWired = 'true';

  const form = dialog.querySelector('#inlineBillEditForm');
  const feeInput = dialog.querySelector('#inlineBillFeeInput');
  const pkgSelect = dialog.querySelector('#inlineBillPackageSelect');
  const eyebrowEl = dialog.querySelector('#inlineBillEditEyebrow');
  const titleEl = dialog.querySelector('#inlineBillEditTitle');
  const custInfoEl = dialog.querySelector('#inlineBillCustomerInfo');
  const errorBox = dialog.querySelector('#inlineBillError');
  const submitBtn = dialog.querySelector('#inlineBillSaveBtn');

  // Close handlers
  dialog.querySelectorAll('[data-close-dialog]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    });
  });

  let autoFee = '';
  const clearInlineError = () => {
    if (errorBox) errorBox.hidden = true;
    feeInput.removeAttribute?.('aria-invalid');
    feeInput.removeAttribute?.('aria-describedby');
  };

  // Package select changes fee; clearing it clears only the auto fee.
  pkgSelect.addEventListener('change', () => {
    const opt = pkgSelect.selectedOptions?.[0];
    const price = opt?.dataset.price;
    if (price) { feeInput.value = price; autoFee = String(price); }
    else if (autoFee && feeInput.value === autoFee) { feeInput.value = ''; autoFee = ''; }
    clearInlineError();
  });

  // Quick pick chips
  dialog.querySelectorAll('.inline-bill-quick-picks [data-fee]').forEach(btn => {
    btn.addEventListener('click', () => {
      feeInput.value = btn.dataset.fee;
      autoFee = '';
      clearInlineError();
      feeInput.focus();
    });
  });

  feeInput.addEventListener('input', clearInlineError);

  function open(customerId) {
    const ctl = getController();
    const st = ctl?.getState?.();
    // Card dataset ids are strings; a numeric stored id must still open.
    const customer = st?.customers?.find(c => String(c.id) === String(customerId));
    if (!customer) return;
    autoFee = '';

    dialog.dataset.customerId = customer.id;
    const hasFee = customer.monthlySellingAmount !== null && customer.monthlySellingAmount !== undefined && Number(customer.monthlySellingAmount) > 0;

    eyebrowEl.textContent = hasFee ? 'EDIT MONTHLY BILL' : 'SET MONTHLY BILL';
    titleEl.textContent = hasFee ? 'Edit monthly bill' : 'Set monthly bill';
    submitBtn.textContent = hasFee ? 'Update Bill' : 'Save Bill';

    custInfoEl.textContent = `#${customer.customerNumber} · ${customer.name}${customer.phone ? ` (${customer.phone})` : ''} · Area: ${customer.mohalla || customer.area || 'Not set'}`;

    feeInput.value = hasFee ? String(customer.monthlySellingAmount) : '';
    
    // Select package if matching
    pkgSelect.value = '';
    if (customer.packageSpeed) {
      const match = BILL_PACKAGES.find(p => p.label === customer.packageSpeed || p.id === customer.packageSpeed);
      if (match) pkgSelect.value = match.id;
    }

    if (errorBox) {
      errorBox.textContent = '';
      errorBox.hidden = true;
    }

    // showModal on an already-open dialog throws; a second card tap
    // while open just retargets the fields above.
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }

    win.setTimeout(() => {
      feeInput.focus();
      feeInput.select?.();
    }, 50);
  }

  let lastInlineSubmitKey = '';
  let lastInlineSubmitAt = 0;
  form.addEventListener('submit', event => {
    event.preventDefault();
    // Same Urdu/grouped-digit reading as the Add form fee.
    const parsedFee = parsePlanFee(feeInput.value);
    let feeVal;
    try {
      if (parsedFee === null) throw new Error(PLAN_FEE_ERROR);
      feeVal = cleanFeeAmount(parsedFee);
    } catch {
      if (errorBox) {
        errorBox.textContent = 'Monthly fee must be a positive number greater than zero.';
        errorBox.hidden = false;
      }
      feeInput.setAttribute('aria-invalid', 'true');
      feeInput.setAttribute('aria-describedby', 'inlineBillError');
      feeInput.focus();
      return;
    }
    clearInlineError();

    const ctl = getController();
    const beforeState = ctl?.getState?.();
    const customerId = dialog.dataset.customerId;
    const customer = beforeState?.customers?.find(c => String(c.id) === String(customerId));
    if (!customer) return;

    // Double-tap/double-submit of the same save commits once.
    const submitKey = `${customer.id}|${feeVal}|${pkgSelect.value}`;
    const nowMs = Date.now();
    if (submitKey === lastInlineSubmitKey && nowMs - lastInlineSubmitAt < 1000) return;
    lastInlineSubmitKey = submitKey;
    lastInlineSubmitAt = nowMs;

    const selectedPkg = BILL_PACKAGES.find(p => p.id === pkgSelect.value);
    const plan = {
      packageLabel: selectedPkg ? selectedPkg.label : (customer.packageSpeed || ''),
      fee: feeVal,
      connectionDate: customer.connectionDate || null,
      staffName: 'Inline edit'
    };

    try {
      const { nextState, alreadyApplied } = applyCustomerPlan(beforeState, customer.id, plan);
      if (!alreadyApplied) ctl.commitState(nextState);

      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');

      const custName = customer.name;
      const custNum = customer.customerNumber;
      if (typeof win.toast === 'function') {
        win.toast(`Monthly bill of PKR ${feeVal.toLocaleString()} set for #${custNum} ${custName}`, {
          type: 'success',
          actionLabel: 'Undo',
          duration: 8000,
          onAction: () => {
            // Undo restores only this customer into the CURRENT state;
            // committing the whole before-state would wipe any other
            // edit/payment made while the toast was on screen.
            const currentState = ctl.getState?.() ?? beforeState;
            const previousCustomer = beforeState.customers.find(c => c.id === customer.id);
            if (previousCustomer && currentState.customers?.some(c => c.id === customer.id)) {
              ctl.commitState({
                ...currentState,
                customers: currentState.customers.map(c => c.id === customer.id ? previousCustomer : c)
              });
            }
            if (typeof win.toast === 'function') {
              win.toast(`Restored previous billing for #${custNum} ${custName}`);
            }
          }
        });
      }

      // Fast entry: move focus to next unset customer card
      win.setTimeout(() => {
        const nextUnset = doc.querySelector('.customer-billing-badge[data-inline-bill-edit][data-bill-unset="true"]');
        if (nextUnset) {
          nextUnset.focus();
        }
      }, 50);
    } catch (err) {
      if (errorBox) {
        errorBox.textContent = err.message;
        errorBox.hidden = false;
      }
    }
  });

  // Wire delegated click & keyboard on document for customer cards
  doc.addEventListener('click', event => {
    const btn = event.target.closest('[data-inline-bill-edit]');
    if (btn) {
      event.preventDefault();
      event.stopPropagation();
      const customerId = btn.dataset.inlineBillEdit;
      if (customerId) {
        open(customerId);
      }
    }
  });

  doc.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      const btn = event.target.closest('[data-inline-bill-edit]');
      if (btn) {
        event.preventDefault();
        const customerId = btn.dataset.inlineBillEdit;
        if (customerId) {
          open(customerId);
        }
      }
    }
  });

  if (win) {
    win.openInlineBillEditor = open;
  }
  dialog._inlineBillOpen = open;

  return { open };
}

if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.body) {
  setupCustomerPlan();
  setupInlineBillEdit();
}
