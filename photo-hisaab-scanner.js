/**
 * photo-hisaab-scanner.js - Photo se Hisaab: browser glue.
 *
 * TWO entry points (Photo se Hisaab advanced, 2026-12-01; the Home
 * Hisaab button is gone): Quick Collect (payment receipts) and the
 * Expenses header (Nayatel / electricity / shop bills). Pick a photo
 * (file input, or the camera via capture="environment") -> Tesseract.js
 * reads it on-device (eng + urd, CDN first-fetch then IndexedDB-cached;
 * photos never leave the phone) -> the review screen shows the typed
 * extraction with EVERY field as an editable input (high-confidence
 * fields shown normally, low/missing fields highlighted amber; a
 * missing field is an empty input, a wrong value is corrected before
 * Confirm) -> Confirm PREFILLS the host form (Quick Collect payment
 * form, or the expense / upstream-bill form) — the host's own Save /
 * submit is the only write. The one exception is shop stock: the
 * scanner still writes the stock-receive movements on Confirm
 * (scanner-owned), because the stock has no native form to prefill.
 * A wrong-kind photo (a bill in Quick Collect, a payment receipt in
 * Expenses) is refused with a named hint, never silently routed.
 *
 * The OCR engine is loaded lazily (dynamic import) so the app bundle
 * and the first load never pay for it. The import targets the
 * PREBUILT ESM bundle (tesseract.js/dist/tesseract.esm.min.js), NOT
 * the package's CJS entry: esbuild wraps CJS with a __commonJS shim
 * that lands in its own chunk, and that extra file would push dist
 * over the 25-file budget. The ESM bundle exports default-only, which
 * resolveCreateWorker() handles. The worker script, WASM core and
 * language models come from the jsDelivr CDN on first use and are
 * cached in IndexedDB by tesseract.js itself (cacheMethod 'write').
 *
 * No DOM work happens at import time: setupPhotoHisaabScanner only
 * builds the dialog on first open, so app.js can wire it at module
 * level next to the other scan buttons.
 */

import { t } from './nav-language.js';
import { pktDate } from './phase3.js';
import {
  buildReviewModel,
  applyReviewEdits,
  buildWriteSummary,
  buildShopNotes
} from './photo-hisaab-extract.js';
import {
  applyScannedShopStock,
  resolveOperatorNumbers,
  checkPaymentReceiver
} from './photo-hisaab-apply.js';
import { PHOTO_HISAAB_THUMB_MAX_BYTES } from './photo-hisaab-thumbs.js';
import { getDigitalPaymentsSettings } from './digital-payments-settings.js';
import { normalizeEasypaisaPhone } from './easypaisa-parser.js';
import { findDuplicatePaymentReference } from './core.js';
import { findCandidateBillMonth } from './payments-inbox.js';
import { dsIcon } from './ds-icons.js';

export const PHOTO_HISAAB_OCR_MAX_DIMENSION = 1600;
export const PHOTO_HISAAB_THUMB_MAX_DIMENSION = 480;
const PHOTO_HISAAB_THUMB_QUALITIES = [0.72, 0.55, 0.4];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

function validCalendarDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

// ---------------------------------------------------------------------------
// Tesseract loading (lazy; esbuild CJS default-export shape handled here)
// ---------------------------------------------------------------------------

/**
 * tesseract.js v5 ships CJS; its prebuilt ESM bundle exports
 * default-only. A direct ESM build would expose createWorker named;
 * both shapes resolve here.
 */
export function resolveCreateWorker(mod) {
  if (!mod || (typeof mod !== 'object' && typeof mod !== 'function')) return null;
  try {
    if (typeof mod.createWorker === 'function') return mod.createWorker;
  } catch { /* a throwing getter must not kill the scan */ }
  try {
    const def = mod.default;
    if (def && typeof def.createWorker === 'function') return def.createWorker;
  } catch { /* same guard for the default shape */ }
  return null;
}

const PHOTO_HISAAB_DIGIT_FOLD = {
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '０': '0', '１': '1', '２': '2', '３': '3', '４': '4', '５': '5', '６': '6', '７': '7', '８': '8', '９': '9',
  '٬': ',', '٫': '.',
};

/**
 * Strict scanned-amount parse: Urdu/Arabic/fullwidth digits fold to
 * ASCII, but bool/array/hex/scientific/valueOf fakes are refused
 * (Number(true) === 1 must never prefill a payment). Returns NaN for
 * anything that is not a plain decimal amount.
 */
export function parsePhotoHisaabAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value !== 'string') return NaN;
  const folded = value.trim().replace(/[۰-۹٠-٩０-９٬٫]/g, (ch) => PHOTO_HISAAB_DIGIT_FOLD[ch] ?? ch)
    .replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(folded)) return NaN;
  const amount = Number(folded);
  return Number.isFinite(amount) ? amount : NaN;
}

/** Mean OCR word confidence, clamped to 0-100; fake words ignored. */
export function photoHisaabConfidence(words) {
  if (!Array.isArray(words)) return 0;
  const values = words
    .map((w) => (w && typeof w.confidence === 'number' && Number.isFinite(w.confidence)
      ? Math.min(100, Math.max(0, w.confidence)) : null))
    .filter((v) => v !== null);
  return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : 0;
}

function isPlaceholderPhotoText(value) {
  const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  if (!text) return true;
  if (!text.replace(/[\u200b-\u200f\ufeff\u00ad]/g, '').trim()) return true;
  return ['-', '--', '---', '...', 'n/a', 'na', 'none', 'null', 'unknown', 'tbd']
    .includes(text.toLowerCase());
}

function isArchivedCustomer(customer) {
  // A forged archived:'false' string must not hide a live customer.
  const flag = customer?.archived;
  return flag === true || flag === 1
    || (typeof flag === 'string' && flag.trim().toLowerCase() === 'true');
}

let photoHisaabWorkerPromise = null;

export async function loadPhotoHisaabWorker({ onProgress } = {}) {
  if (photoHisaabWorkerPromise) return photoHisaabWorkerPromise;
  photoHisaabWorkerPromise = (async () => {
    // Prebuilt ESM bundle (see the module header): the CJS entry
    // would make esbuild emit a __commonJS shim chunk of its own,
    // and that extra file would push dist over the 25-file budget.
    const mod = await import('tesseract.js/dist/tesseract.esm.min.js');
    const createWorker = resolveCreateWorker(mod);
    if (!createWorker) throw new Error('Photo reader could not start.');
    const OEM = mod.OEM ?? mod.default?.OEM;
    const worker = await createWorker(['eng', 'urd'], OEM?.LSTM_ONLY ?? 1, {
      logger: (m) => { if (onProgress) onProgress(m); },
      cacheMethod: 'write'
    });
    return worker;
  })();
  photoHisaabWorkerPromise.catch(() => { photoHisaabWorkerPromise = null; });
  return photoHisaabWorkerPromise;
}

// ---------------------------------------------------------------------------
// Image prep (canvas; deps injectable so node tests can stub the canvas)
// ---------------------------------------------------------------------------

function decodeImageDefault(file) {
  if (typeof createImageBitmap !== 'function') throw new Error('This browser cannot read photos.');
  return createImageBitmap(file);
}

function drawCanvasDefault(image, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(image, 0, 0, width, height);
  return canvas;
}

function encodeDataUrlDefault(canvas, quality) {
  return canvas.toDataURL('image/jpeg', quality);
}

function encodeBlobDefault(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Image could not be encoded.'))),
      'image/jpeg',
      quality
    );
  });
}

function planSize(srcWidth, srcHeight, maxDimension) {
  // Real image dimensions are numbers; bool/string-hex fakes refuse.
  const width = typeof srcWidth === 'number' ? srcWidth : NaN;
  const height = typeof srcHeight === 'number' ? srcHeight : NaN;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  const scale = Math.min(1, maxDimension / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

async function renderImage(file, maxDimension, deps) {
  const decodeImage = deps.decodeImage ?? decodeImageDefault;
  const drawCanvas = deps.drawCanvas ?? drawCanvasDefault;
  const image = await decodeImage(file);
  const srcWidth = image?.width ?? image?.naturalWidth;
  const srcHeight = image?.height ?? image?.naturalHeight;
  try {
    const plan = planSize(srcWidth, srcHeight, maxDimension);
    if (!plan) throw new Error('Photo could not be read.');
    return drawCanvas(image, plan.width, plan.height);
  } finally {
    if (typeof image?.close === 'function') { try { image.close(); } catch { /* already released */ } }
  }
}

/** Audit thumbnail: JPEG data URL, <=100 KB (D5). Throws when it cannot be shrunk enough. */
export async function compressPhotoHisaabThumb(file, deps = {}) {
  const encodeDataUrl = deps.encodeDataUrl ?? encodeDataUrlDefault;
  const canvas = await renderImage(file, PHOTO_HISAAB_THUMB_MAX_DIMENSION, deps);
  for (const quality of PHOTO_HISAAB_THUMB_QUALITIES) {
    const dataUrl = await encodeDataUrl(canvas, quality);
    if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/jpeg;base64,')) {
      const approxBytes = Math.floor((dataUrl.length * 3) / 4);
      if (approxBytes <= PHOTO_HISAAB_THUMB_MAX_BYTES) return dataUrl;
    }
  }
  throw new Error('Photo is too large to keep as a thumbnail.');
}

/** OCR input: downscaled JPEG blob (max 1600px), so recognition stays fast on a phone. */
export async function downscaleImageForOcr(file, deps = {}) {
  const encodeBlob = deps.encodeBlob ?? encodeBlobDefault;
  const canvas = await renderImage(file, PHOTO_HISAAB_OCR_MAX_DIMENSION, deps);
  return encodeBlob(canvas, 0.85);
}

/** Runs the worker over one photo file. Returns { text, confidence }. */
export async function recognizePhotoText(file, { onProgress } = {}) {
  const worker = await loadPhotoHisaabWorker({ onProgress });
  const blob = await downscaleImageForOcr(file);
  const result = await worker.recognize(blob);
  const rawText = result?.data?.text;
  const text = typeof rawText === 'string' ? rawText : '';
  return { text, confidence: photoHisaabConfidence(result?.data?.words) };
}

// ---------------------------------------------------------------------------
// Controller (dialog + review screen + confirm)
// ---------------------------------------------------------------------------

export function setupPhotoHisaabScanner(getState, options = {}) {
  const onToast = options.onToast ?? (() => {});
  const getProvidersData = options.getProvidersData ?? (() => ({ providers: [] }));
  // mode: 'payment' (Quick Collect) or 'expense' (Expenses header).
  // Confirm PREFILLS the host form via onPrefill — the host's own
  // Save / submit is the only write. onApply is kept for the one
  // scanner-owned write: the shop stock-receive movements.
  const mode = options.mode ?? null;
  const onPrefill = options.onPrefill ?? (() => {});
  const onApply = options.onApply ?? (() => {});
  let dialog = null;
  let current = null; // { file, thumbDataUrl, ocrText, model }

  const $ = (selector) => (dialog ? dialog.querySelector(selector) : null);
  const $$ = (selector) => (dialog ? [...dialog.querySelectorAll(selector)] : []);

  function ensureDialog() {
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.id = 'photoHisaabDialog';
    dialog.className = 'modal';
    dialog.setAttribute('aria-label', t('photo_hisaab_title'));
    dialog.innerHTML = `
      <div class="modal-heading"><h2 class="modal-title">${escapeHtml(t('photo_hisaab_title'))}</h2><form method="dialog" class="modal-close-form"><button class="modal-close" type="submit" aria-label="${escapeHtml(t('close'))}">${dsIcon('X', 16)}</button></form></div>
      <div class="photo-hisaab-body">
        <div data-step="pick">
          <p class="field-help">${escapeHtml(t('photo_hisaab_pick'))}</p>
          <div class="hisaab-actions">
            <button class="primary-button" type="button" data-action="choose">${escapeHtml(t('photo_hisaab_pick'))}</button>
            <button class="secondary-button" type="button" data-action="camera">${escapeHtml(t('photo_hisaab_camera'))}</button>
          </div>
          <input type="file" accept="image/*" data-input="choose" hidden>
          <input type="file" accept="image/*" capture="environment" data-input="camera" hidden>
        </div>
        <div data-step="scanning" hidden>
          <p class="field-help" role="status" data-status>${escapeHtml(t('photo_hisaab_scanning'))}</p>
        </div>
        <div data-step="review" hidden>
          <img class="photo-hisaab-thumb" data-thumb alt="" hidden>
          <p class="field-help" data-low-hint hidden>${escapeHtml(t('photo_hisaab_check_fields'))}</p>
          <div class="form-grid" data-fields></div>
          <div data-lines></div>
          <div data-customer></div>
          <p class="field-help" data-summary></p>
          <div data-warnings></div>
          <div class="hisaab-actions">
            <button class="primary-button" type="button" data-action="confirm">${escapeHtml(t('photo_hisaab_confirm'))}</button>
            <button class="secondary-button" type="button" data-action="discard">${escapeHtml(t('photo_hisaab_discard'))}</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(dialog);
    $('[data-action="choose"]')?.addEventListener('click', () => $('[data-input="choose"]')?.click());
    $('[data-action="camera"]')?.addEventListener('click', () => $('[data-input="camera"]')?.click());
    $('[data-input="choose"]')?.addEventListener('change', (event) => handleFile(event.currentTarget.files?.[0]));
    $('[data-input="camera"]')?.addEventListener('change', (event) => handleFile(event.currentTarget.files?.[0]));
    $('[data-action="confirm"]')?.addEventListener('click', () => { void handleConfirm(); });
    $('[data-action="discard"]')?.addEventListener('click', () => close());
    // Delegated: re-rendered fields must not accumulate listeners.
    dialog.addEventListener('input', () => { if (current?.model) refreshSummary(); });
    dialog.addEventListener('change', (event) => {
      const target = event.target;
      if (target?.name === 'ph-__type' && current?.model && target.value !== current.model.type) {
        current.model = buildReviewModel(current.ocrText, { ...reviewOptions(), type: target.value });
        renderReview();
      }
    });
    dialog.addEventListener('close', () => { current = null; setStep('pick'); });
    return dialog;
  }

  function setStep(name) {
    $$('[data-step]').forEach(el => { el.hidden = el.dataset.step !== name; });
  }

  function typeBadge(type) {
    const key = type === 'nayatel' ? 'photo_hisaab_type_nayatel'
      : type === 'electricity' ? 'Electricity'
        : type === 'shop' ? 'photo_hisaab_type_shop'
          : type === 'payment' ? 'photo_hisaab_type_payment'
            : 'photo_hisaab_type_review';
    // 'Electricity' has no dict key — t() falls back to the key itself,
    // which is the category word in both languages.
    return t(key);
  }

  // Types the review screen may switch between in this mode. A wrong
  // kind is refused at scan time; the select must not offer it either.
  function allowedTypes() {
    if (mode === 'payment') return ['payment'];
    if (mode === 'expense') return ['nayatel', 'electricity', 'shop'];
    return ['nayatel', 'electricity', 'shop', 'payment'];
  }

  function fieldInput(field) {
    const name = `ph-${field.key}`;
    const value = escapeHtml(field.value ?? '');
    const low = field.confidence !== 'high' ? ' photo-hisaab-field--low' : '';
    const label = `<span>${escapeHtml(t(field.label))}</span>`;
    if (field.input === 'select') {
      const opts = (field.options ?? []).map(opt =>
        `<option value="${escapeHtml(opt)}" ${String(opt) === String(field.value) ? 'selected' : ''}>${escapeHtml(opt)}</option>`).join('');
      return `<label class="field-label full photo-hisaab-field${low}" data-field="${field.key}">${label}<select name="${name}" class="full">${opts}</select></label>`;
    }
    const type = field.input === 'number' ? 'number' : field.input === 'date' ? 'date'
      : field.input === 'month' ? 'month' : field.input === 'tel' ? 'tel' : 'text';
    const extra = type === 'number' ? ' inputmode="decimal" step="0.01" min="0"' : '';
    return `<label class="field-label full photo-hisaab-field${low}" data-field="${field.key}">${label}<input name="${name}" type="${type}" class="full" value="${value}"${extra}></label>`;
  }

  function renderReview() {
    const model = current.model;
    const fieldsEl = $('[data-fields]');
    const thumbEl = $('[data-thumb]');
    if (thumbEl) {
      if (current.thumbDataUrl) { thumbEl.src = current.thumbDataUrl; thumbEl.hidden = false; }
      else thumbEl.hidden = true;
    }
    const lowHint = $('[data-low-hint]');
    if (lowHint) lowHint.hidden = !model.fields.some(f => f.confidence !== 'high');
    if (fieldsEl) {
      const typeField = `<label class="field-label full" data-field="__type"><span>${escapeHtml(t('photo_hisaab_type'))}</span><select name="ph-__type" class="full">${allowedTypes().map(type =>
        `<option value="${type}" ${type === model.type ? 'selected' : ''}>${escapeHtml(typeBadge(type))}</option>`).join('')}</select></label>`;
      fieldsEl.innerHTML = typeField + model.fields.map(fieldInput).join('');
    }
    renderLines();
    renderCustomer();
    renderWarnings();
    refreshSummary();
  }

  function renderLines() {
    const host = $('[data-lines]');
    if (!host) return;
    const model = current.model;
    if (model.type !== 'shop' || !model.lines.length) { host.innerHTML = ''; return; }
    host.innerHTML = model.lines.map((line, index) => `
      <div class="form-grid" data-line="${index}">
        <label class="field-label full"><span>${escapeHtml(t('photo_hisaab_shop'))} — ${index + 1}</span><input name="ph-line-name-${index}" type="text" class="full" value="${escapeHtml(line.name)}"></label>
        <label class="field-label"><span>Qty</span><input name="ph-line-qty-${index}" type="number" class="full" inputmode="numeric" min="1" step="1" value="${escapeHtml(line.qty)}"></label>
        <label class="field-label"><span>${escapeHtml(t('amount'))}</span><input name="ph-line-price-${index}" type="number" class="full" inputmode="decimal" step="0.01" min="0" value="${escapeHtml(line.unitPrice)}"></label>
      </div>`).join('');
  }

  function renderCustomer() {
    const host = $('[data-customer]');
    if (!host) return;
    const model = current.model;
    if (model.type !== 'payment') { host.innerHTML = ''; return; }
    const state = getState() ?? {};
    const customers = (state.customers ?? []).filter(c => !isArchivedCustomer(c))
      .slice().sort((a, b) => Number(a.customerNumber ?? 0) - Number(b.customerNumber ?? 0));
    const matched = model.customer?.match;
    const options = `<option value="">—</option>` + customers.map(c =>
      `<option value="${escapeHtml(c.id)}" ${matched && matched.id === c.id ? 'selected' : ''}>#${escapeHtml(c.customerNumber)} ${escapeHtml(c.name)} · ${escapeHtml(c.phone || c.customerPhone || '')}</option>`).join('');
    host.innerHTML = `
      <label class="field-label full" data-field="__customer"><span>${escapeHtml(t('photo_hisaab_customer'))}</span><select name="ph-__customer" class="full">${options}</select></label>
      ${matched ? `<p class="field-help">#${escapeHtml(matched.customerNumber)} ${escapeHtml(matched.name)}</p>` : ''}`;
  }

  function renderWarnings() {
    const host = $('[data-warnings]');
    if (!host) return;
    const model = current.model;
    const messages = {
      'dup-bill': t('photo_hisaab_dup_bill'),
      'wrong-receiver': t('photo_hisaab_wrong_receiver'),
      'customer-shared': t('photo_hisaab_customer_shared'),
      'customer-not-found': t('photo_hisaab_customer_not_found'),
      'sent-direction': 'This receipt shows money sent out, not received — it was not recorded.',
      'total-mismatch': 'The bill total does not match the sum of its lines — check the total.',
      'payment-total-mismatch': 'The total does not match the amount + fee — check the figures.',
      'no-lines': 'No item lines could be read — fill the total in by hand.',
      'unparsed': 'The receipt text could not be read — fill the fields in by hand.',
      'no-text': t('photo_hisaab_no_text')
    };
    const dup = model.warnings.find(w => w.code === 'dup-tid')?.dup;
    host.innerHTML = model.warnings.map(warning => {
      const text = warning.code === 'dup-tid' && dup
        ? t('photo_hisaab_dup_tid', null, { number: dup.customerNumber, name: dup.customerName, month: dup.month })
        : (messages[warning.code] || warning.code);
      return `<p class="notice" role="alert">${escapeHtml(text)}</p>`;
    }).join('');
  }

  function reviewOptions() {
    const state = getState() ?? {};
    return {
      state,
      providersData: getProvidersData(),
      operatorNumbers: resolveOperatorNumbers(getDigitalPaymentsSettings()),
      referenceDate: new Date()
    };
  }

  function readEdits() {
    // Changed fields only: applyReviewEdits treats an absent key as
    // "keep the extracted value", and for shop bills an absent total
    // means "follow the lines" — so an untouched total input must not
    // masquerade as an explicitly typed total.
    const edits = {};
    for (const field of current.model.fields) {
      const el = $(`[name="ph-${field.key}"]`);
      if (el && String(el.value) !== String(field.value ?? '')) edits[field.key] = el.value;
    }
    const lines = current.model.type === 'shop'
      ? current.model.lines.map((line, index) => ({
        name: $(`[name="ph-line-name-${index}"]`)?.value ?? line.name,
        qty: $(`[name="ph-line-qty-${index}"]`)?.value ?? line.qty,
        unitPrice: $(`[name="ph-line-price-${index}"]`)?.value ?? line.unitPrice,
        lineTotal: line.lineTotal,
        confidence: line.confidence
      }))
      : null;
    const customerId = $(`[name="ph-__customer"]`)?.value || null;
    return { edits, lines, customerId };
  }

  function refreshSummary() {
    const summaryEl = $('[data-summary]');
    if (!summaryEl || !current?.model) return;
    const { edits, lines, customerId } = readEdits();
    const edited = applyReviewEdits(current.model, edits, lines);
    if (!edited) { summaryEl.textContent = ''; return; }
    // buildWriteSummary reads the extraction/txn, so overlay the edits onto a copy of the model.
    const summaryModel = { ...current.model };
    if (current.model.type === 'nayatel') {
      summaryModel.extraction = {
        provider: edited.provider, amount: edited.amount, date: edited.date,
        billMonth: edited.billMonth, method: edited.method, note: edited.note
      };
    } else if (current.model.type === 'shop') {
      summaryModel.extraction = edited;
      summaryModel.lines = edited.lines;
    } else if (current.model.type === 'payment') {
      summaryModel.txn = edited.txn;
      summaryModel.targetMonth = edited.month;
      const state = getState() ?? {};
      const picked = (state.customers ?? []).find(c => c.id === customerId) ?? current.model.customer?.match ?? null;
      summaryModel.customer = { ...current.model.customer, match: picked };
    }
    let text = buildWriteSummary(summaryModel)?.text ?? '';
    if (current.model.type === 'shop' && (current.model.stockLines ?? []).length > 0) {
      text += ` · ${t('photo_hisaab_stock_note', null, { items: current.model.stockLines.length })}`;
    }
    if (current.model.type === 'payment' && current.model.customer?.matchBy === 'name') {
      text += ' · Matched by name — check the customer.';
    }
    // Confirm prefills the host form; the host's own Save / submit
    // records it. Say so, so the summary is never read as a write.
    if (mode === 'payment') text += ' · Confirm fills the Quick Collect form; Save records it.';
    else if (mode === 'expense') text += ' · Confirm fills the expense form; submit records it.';
    summaryEl.textContent = text;
  }

  async function handleFile(file) {
    if (!file) return;
    if (!file.type || !/^image\/(png|jpeg|jpg|webp|heic|heif|gif|bmp)$/i.test(String(file.type).trim())) {
      onToast('Choose a photo of the bill or receipt.', { type: 'error' });
      return;
    }
    ensureDialog();
    setStep('scanning');
    const statusEl = $('[data-status]');
    try {
      current = { file, thumbDataUrl: '', ocrText: '', model: null };
      try {
        current.thumbDataUrl = await compressPhotoHisaabThumb(file);
      } catch {
        current.thumbDataUrl = '';
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error(t('photo_hisaab_offline'));
      }
      const { text } = await recognizePhotoText(file, {
        onProgress: (m) => {
          if (!statusEl) return;
          const downloading = ['loading tesseract core', 'loading language traineddata', 'initializing tesseract', 'initializing api'].includes(m?.status);
          statusEl.textContent = downloading ? t('photo_hisaab_downloading') : t('photo_hisaab_scanning');
        }
      });
      current.ocrText = text;
      if (!text || !text.trim()) {
        current.model = buildReviewModel('', reviewOptions());
        renderReview();
        setStep('review');
        return;
      }
      current.model = buildReviewModel(text, reviewOptions());
      // Wrong-kind photo: refuse with a named hint, never silently
      // route it to the other tab. 'unknown' still shows the review
      // with the mode's restricted type options.
      const wrongKind = (mode === 'payment' && ['nayatel', 'electricity', 'shop'].includes(current.model.type))
        || (mode === 'expense' && current.model.type === 'payment');
      if (wrongKind) {
        onToast(mode === 'payment'
          ? 'This is a bill photo — scan it from Expenses, not Quick Collect.'
          : 'This is a payment receipt — scan it from Quick Collect, not Expenses.', { type: 'error', title: 'Wrong place' });
        setStep('pick');
        return;
      }
      renderReview();
      setStep('review');
    } catch (error) {
      onToast(error?.message || 'Photo could not be read.', { type: 'error', title: 'Photo not scanned' });
      setStep('pick');
    }
  }

  async function handleConfirm() {
    if (!current?.model) return;
    const model = current.model;
    const state = getState() ?? {};
    const { edits, lines, customerId } = readEdits();
    const edited = applyReviewEdits(model, edits, lines);
    if (!edited) return;
    const confirmBtn = $('[data-action="confirm"]');
    if (confirmBtn) { confirmBtn.disabled = true; confirmBtn.setAttribute('aria-busy', 'true'); }
    try {
      if (!mode) throw new Error('Scan mode is not set.');
      if (model.type === 'nayatel') {
        if (mode !== 'expense') throw new Error('A Nayatel bill is scanned from Expenses.');
        const amount = parsePhotoHisaabAmount(edited.amount);
        if (!Number.isFinite(amount) || amount <= 0) throw Object.assign(new Error('Enter the bill amount.'), { field: 'amount' });
        if (!validCalendarDate(edited.date)) throw Object.assign(new Error('Enter a valid bill date.'), { field: 'date' });
        if (!MONTH_RE.test(edited.billMonth || '')) throw Object.assign(new Error('Enter a valid bill month.'), { field: 'billMonth' });
        onPrefill({
          kind: 'nayatel', provider: edited.provider || 'Nayatel',
          amount, date: edited.date, billMonth: edited.billMonth,
          method: edited.method || '', note: edited.note || '',
          screenshot: current.thumbDataUrl || ''
        });
      } else if (model.type === 'electricity') {
        if (mode !== 'expense') throw new Error('An electricity bill is scanned from Expenses.');
        const amount = parsePhotoHisaabAmount(edited.amount);
        if (!Number.isFinite(amount) || amount <= 0) throw Object.assign(new Error('Enter the bill amount.'), { field: 'amount' });
        if (!validCalendarDate(edited.date)) throw Object.assign(new Error('Enter a valid bill date.'), { field: 'date' });
        if (!MONTH_RE.test(edited.billMonth || '')) throw Object.assign(new Error('Enter a valid bill month.'), { field: 'billMonth' });
        onPrefill({
          kind: 'electricity', provider: 'Electricity',
          amount, date: edited.date, billMonth: edited.billMonth,
          method: edited.method || '', note: edited.note || '',
          screenshot: current.thumbDataUrl || ''
        });
      } else if (model.type === 'shop') {
        if (mode !== 'expense') throw new Error('A shop bill is scanned from Expenses.');
        const amount = parsePhotoHisaabAmount(edited.total);
        if (!Number.isFinite(amount) || amount <= 0) throw Object.assign(new Error('Enter the bill total.'), { field: 'total' });
        if (!validCalendarDate(edited.date)) throw Object.assign(new Error('Enter a valid bill date.'), { field: 'date' });
        if (!edited.lines?.length) throw Object.assign(new Error('Add at least one item line.'), { field: 'total' });
        // Stock is the one scanner-owned write: the stock has no
        // native form to prefill. The expense itself is only prefilled.
        const stockResult = applyScannedShopStock({ state, extraction: edited, referenceDate: new Date() });
        if (stockResult.stock.length) {
          onApply({
            nextState: stockResult.state,
            toast: `Stock received: ${stockResult.stock.map(s => `${s.item.name} x${s.movement.quantity}`).join(', ')}.`
          });
        }
        onPrefill({
          kind: 'shop', shopName: edited.shopName || '',
          date: edited.date, total: amount, category: edited.category || 'Other expenses',
          notes: buildShopNotes(edited), lines: edited.lines,
          screenshot: current.thumbDataUrl || ''
        });
      } else if (model.type === 'payment') {
        if (mode !== 'payment') throw new Error('A payment receipt is scanned from Quick Collect.');
        const amount = parsePhotoHisaabAmount(edited.txn?.amount);
        if (!Number.isFinite(amount) || amount <= 0) throw Object.assign(new Error('Enter the payment amount.'), { field: 'amount' });
        if (!validCalendarDate(edited.txn?.date)) throw Object.assign(new Error('Enter a valid payment date.'), { field: 'date' });
        const senderNumber = normalizeEasypaisaPhone(edited.txn?.senderNumber || '');
        // App receipts mask the sender account, so the sender phone is
        // structurally absent — it is required only when no customer is
        // picked and no name match exists.
        if (!senderNumber && !customerId && !model.customer?.match) throw Object.assign(new Error('Enter the sender phone number.'), { field: 'senderNumber' });
        if (isPlaceholderPhotoText(edited.txn?.txnId)) throw Object.assign(new Error('Enter the transaction ID.'), { field: 'tid' });
        if (!MONTH_RE.test(edited.month || '')) throw Object.assign(new Error('Enter a valid bill month.'), { field: 'month' });
        if (!customerId) throw Object.assign(new Error(t('photo_hisaab_customer_not_found')), { field: '__customer' });
        const customer = (state.customers ?? []).find(c => c.id === customerId);
        if (!customer || isArchivedCustomer(customer)) throw Object.assign(new Error(t('photo_hisaab_customer_not_found')), { field: '__customer' });
        const receiver = checkPaymentReceiver(edited.txn, resolveOperatorNumbers(getDigitalPaymentsSettings()));
        if (!receiver.ok) throw Object.assign(new Error(t('photo_hisaab_wrong_receiver')), { field: 'receiverNumber' });
        if (String(edited.txn?.direction ?? '').trim().toLowerCase() === 'sent') throw Object.assign(new Error('This receipt shows money sent out, not received — it was not recorded.'), { field: 'tid' });
        const dup = findDuplicatePaymentReference(state, edited.txn.txnId);
        if (dup) throw Object.assign(new Error(t('photo_hisaab_dup_tid', null, { number: dup.customerNumber, name: dup.customerName, month: dup.month })), { field: 'tid' });
        const month = edited.month || findCandidateBillMonth(customer, edited.txn.date, new Date());
        onPrefill({
          kind: 'payment',
          app: edited.app || 'Easypaisa',
          amount, date: edited.txn.date, month,
          senderName: edited.txn.senderName || '',
          senderNumber,
          senderDigits: senderNumber ? senderNumber.slice(-4) : '',
          tid: edited.txn.txnId,
          customerId, customerName: customer.name,
          screenshot: current.thumbDataUrl || ''
        });
      } else {
        throw new Error(t('photo_hisaab_no_text'));
      }
      close();
    } catch (error) {
      onToast(error?.message || 'Could not fill the form from this photo.', { type: 'error', title: 'Photo not applied' });
      const fieldKey = error?.field;
      if (fieldKey) $(`[name="ph-${fieldKey}"]`)?.focus();
    } finally {
      if (confirmBtn) { confirmBtn.disabled = false; confirmBtn.removeAttribute('aria-busy'); }
    }
  }

  function open() {
    ensureDialog();
    current = null;
    setStep('pick');
    if (typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal();
    else if (dialog) dialog.hidden = false;
  }

  function close() {
    if (dialog?.open) dialog.close();
    else if (dialog) dialog.hidden = true;
  }

  return { open, close };
}
