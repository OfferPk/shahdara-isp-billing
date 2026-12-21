// receipt-image-history.js — Receipt screenshot history.
//
// When a payment is recorded (Quick Collect Cash or Record Payment),
// the receipt PNG slip is re-rendered from the stored payment data
// 15 seconds later and saved as a FROZEN copy: the PNG bytes in
// IndexedDB, one small metadata row in localStorage. The Transactions
// "Recent receipts" finder then shows the saved image, searches it by
// receipt number or customer name, refreshes it from the payment's
// current data, or deletes it — the payment itself is never touched
// by any of this.
//
// The image is a re-render through the exact path the PNG
// share/download button uses (buildPaymentReceipt +
// generateReceiptPNG), never a DOM screenshot: there is no capture
// library in the repo, and the HTML success card is a different
// rendering from the PNG slip. A saved copy is evidence of what was
// issued — correcting a payment never silently re-renders it; the row
// shows "stale" until the operator refreshes it.
//
// Storage split (deliberate): bytes NEVER go in localStorage (the
// ~5 MB quota would fill after ~20 receipts and then every app save
// would throw) and NEVER on the payment record (every backup and
// share would carry the bytes). IndexedDB holds the blobs; the
// localStorage list is only the search index. IndexedDB is NOT part
// of the JSON backup, so the finder labels the history "saved on
// this device".
//
// This module is side-effect free at import time: every global
// (IndexedDB, localStorage, timers, clock, toast, translator) arrives
// through the factory's deps, so unit tests inject fakes and the app
// passes the real ones. No DOM access here except the optional
// downscaler, which is itself injectable.

export const RECEIPT_IMAGE_DB_NAME = 'shahdara-receipt-images-v1';
export const RECEIPT_IMAGE_STORE_NAME = 'images';
export const RECEIPT_IMAGE_META_KEY = 'shahdara_receipt_images_v1';
export const RECEIPT_IMAGE_PENDING_KEY = 'shahdara_receipt_image_pending_v1';

/** The 15-second window between recording a payment and saving its receipt image. */
export const RECEIPT_IMAGE_SAVE_DELAY_MS = 15000;

/**
 * How long a saved image survives its payment being deleted: the
 * delete toasts offer Undo for 5 seconds, so the purge waits 10 s —
 * an undone delete brings the payment back and the image with it.
 */
export const RECEIPT_IMAGE_PURGE_DELAY_MS = 10000;

/** Oldest-first eviction once this many images are saved. */
export const RECEIPT_IMAGE_MAX_SAVED = 200;

/** Failed render/store attempts before a pending save is dropped. */
export const RECEIPT_IMAGE_MAX_FAILURES = 3;

/**
 * A stored PNG bigger than this is downscaled before it is stored.
 * Measured 2026-12-01 in headless Chromium from a real render
 * (buildPaymentReceipt + generateReceiptPNG, 1600 px wide slip):
 * plain receipt 417,372 bytes, kist receipt 445,519 bytes, receipt
 * with the Last-3-Payments block 504,528 bytes. A 500 KB cap would
 * downscale nearly every real receipt, so the cap sits above the
 * measured range and only true outliers shrink.
 */
export const RECEIPT_IMAGE_MAX_BYTES = 750 * 1024;

/** Downscale steps tried in order when a render exceeds the cap. */
export const RECEIPT_IMAGE_DOWNSCALE_FACTORS = Object.freeze([0.75, 0.5]);

/** How often the durable pending queue is swept (boot + interval). */
export const RECEIPT_IMAGE_SWEEP_INTERVAL_MS = 30000;

/** Longest operator note kept on a saved-image row. */
export const RECEIPT_IMAGE_NOTE_MAX_LENGTH = 120;

// ---------------------------------------------------------------------------
// IndexedDB store (modelled on backup-store.js: same promise helpers,
// same open-guard wording style, its own database + object store).
// ---------------------------------------------------------------------------

function idbRequestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Receipt image storage request failed.'));
  });
}

function idbTransactionResult(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Receipt image storage transaction failed.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Receipt image storage transaction was interrupted.'));
  });
}

export function createReceiptImageStore({ indexedDB = globalThis.indexedDB } = {}) {
  let databasePromise;
  function openDatabase() {
    if (!indexedDB?.open) {
      return Promise.reject(new Error('Receipt image storage is unavailable in this browser.'));
    }
    if (!databasePromise) {
      databasePromise = new Promise((resolve, reject) => {
        let request;
        try {
          request = indexedDB.open(RECEIPT_IMAGE_DB_NAME, 1);
        } catch {
          reject(new Error('Could not open receipt image storage.'));
          return;
        }
        request.onupgradeneeded = () => {
          const database = request.result;
          if (!database.objectStoreNames.contains(RECEIPT_IMAGE_STORE_NAME)) {
            database.createObjectStore(RECEIPT_IMAGE_STORE_NAME, { keyPath: 'paymentId' });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('Could not open receipt image storage.'));
        request.onblocked = () => reject(new Error('Receipt image storage is busy in another app window.'));
      }).catch((error) => {
        databasePromise = undefined;
        throw error;
      });
    }
    return databasePromise;
  }

  return Object.freeze({
    async put(paymentId, blob) {
      const database = await openDatabase();
      const transaction = database.transaction(RECEIPT_IMAGE_STORE_NAME, 'readwrite');
      const done = idbTransactionResult(transaction);
      // 7 and '7' are one image: the IDB key is always the canonical id.
      transaction.objectStore(RECEIPT_IMAGE_STORE_NAME).put({ paymentId: canonicalId(paymentId) || paymentId, blob });
      await done;
    },
    async get(paymentId) {
      const database = await openDatabase();
      const transaction = database.transaction(RECEIPT_IMAGE_STORE_NAME, 'readonly');
      const done = idbTransactionResult(transaction);
      const request = transaction.objectStore(RECEIPT_IMAGE_STORE_NAME).get(canonicalId(paymentId) || paymentId);
      const [record] = await Promise.all([idbRequestResult(request), done]);
      return record?.blob ?? null;
    },
    async remove(paymentId) {
      const database = await openDatabase();
      const transaction = database.transaction(RECEIPT_IMAGE_STORE_NAME, 'readwrite');
      const done = idbTransactionResult(transaction);
      transaction.objectStore(RECEIPT_IMAGE_STORE_NAME).delete(canonicalId(paymentId) || paymentId);
      await done;
    },
  });
}

// ---------------------------------------------------------------------------
// localStorage lists: metadata (the search index) + pending queue.
// Both are tiny JSON arrays, read/written with the same try/catch
// discipline as the other shahdara_*_v1 list stores. A damaged list
// reads as empty — the images are orphaned, never the payments.
// ---------------------------------------------------------------------------

function readList(storage, key) {
  if (!storage) return [];
  try {
    const raw = storage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeList(storage, key, rows) {
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(rows));
    return true;
  } catch {
    return false;
  }
}

function foldDigits(text) {
  return text.replace(/[۰-۹٠-٩０-９]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0xff10);
  });
}
function stripBidi(text) {
  // Tatweel, Arabic letter mark, zero-width marks, word joiner and
  // BOM are invisible decoration too: a marked id is the same
  // payment as the clean id, never a missing image.
  return text.replace(/[\u0640\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '');
}
function canonicalSource(value) {
  return typeof value === 'string' && stripBidi(value).trim().toLowerCase() === 'record' ? 'record' : 'qc';
}
function canonicalMonth(value) {
  return typeof value === 'string' ? foldDigits(stripBidi(value)).trim() : '';
}
const PLACEHOLDER_IDS = new Set(['', 'n/a', 'na', '-', '--', 'null', 'undefined', 'none', 'unknown']);
// Canonical id: trimmed string form of a string/number id, '' when the
// value is missing or a placeholder (never a fake shared identity).
function canonicalId(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const id = stripBidi(String(value)).trim();
  return PLACEHOLDER_IDS.has(id.toLowerCase()) ? '' : id;
}
function parseAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value !== 'string') return 0;
  const cleaned = stripBidi(foldDigits(value)).trim().replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/[,\uff0c\s]/g, '');
  if (!cleaned) return 0;
  const amount = Number(cleaned);
  return Number.isFinite(amount) ? amount : 0;
}
function isVoidedPayment(payment) {
  const v = payment?.voided;
  if (v === true || v === 1) return true;
  return typeof v === 'string' && ['true', 'yes', 'y', '1', 'voided'].includes(v.trim().toLowerCase());
}

function sanitizeNote(note) {
  const cleaned = stripBidi(String(note ?? ''))
    .replace(/[\r\n\u2028\u2029\t]+/g, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim().slice(0, RECEIPT_IMAGE_NOTE_MAX_LENGTH);
  // The cap must never split a surrogate pair into a lone half.
  return /[\ud800-\udbff]$/.test(cleaned) ? cleaned.slice(0, -1) : cleaned;
}

/** One metadata row, validated: anything without a payment id is dropped. */
export function sanitizeReceiptImageMetaRow(row) {
  if (!row || typeof row !== 'object') return null;
  const paymentId = canonicalId(row.paymentId);
  if (!paymentId) return null;
  const sequenceRaw = typeof row.receiptSequence === 'string' ? Number(foldDigits(row.receiptSequence).trim()) : row.receiptSequence;
  const receiptSequence = Number.isSafeInteger(sequenceRaw) && sequenceRaw > 0 ? sequenceRaw : null;
  return {
    paymentId,
    receiptSequence,
    receiptNumber: typeof row.receiptNumber === 'string' ? stripBidi(row.receiptNumber).trim().slice(0, 64) : '',
    customerId: canonicalId(row.customerId),
    customerNumber: typeof row.customerNumber === 'number' && Number.isFinite(row.customerNumber)
      ? row.customerNumber
      : (typeof row.customerNumber === 'string' && stripBidi(row.customerNumber).trim()
        && !PLACEHOLDER_IDS.has(stripBidi(row.customerNumber).trim().toLowerCase())
        ? foldDigits(stripBidi(row.customerNumber)).trim() : null),
    customerName: typeof row.customerName === 'string' ? stripBidi(row.customerName) : '',
    amount: parseAmount(row.amount),
    date: typeof row.date === 'string' ? foldDigits(stripBidi(row.date)).trim() : '',
    month: canonicalMonth(row.month),
    method: typeof row.method === 'string' ? row.method : '',
    source: canonicalSource(row.source),
    savedAt: typeof row.savedAt === 'string' ? row.savedAt : '',
    blobKey: canonicalId(row.blobKey) || paymentId,
    note: sanitizeNote(row.note),
    // null stays null: Number(null) is 0, which is finite, so a
    // cleared purge mark must be tested before the number coercion.
    // A blank string is missing, not epoch 0 (immediate purge).
    purgeAfter: row.purgeAfter === null || row.purgeAfter === undefined || (typeof row.purgeAfter === 'string' && !row.purgeAfter.trim()) || typeof row.purgeAfter === 'boolean' ? null : (Number.isFinite(Number(row.purgeAfter)) && Number(row.purgeAfter) > 0 ? Number(row.purgeAfter) : null),
  };
}

export function loadReceiptImageMeta(storage) {
  return readList(storage, RECEIPT_IMAGE_META_KEY).map(sanitizeReceiptImageMetaRow).filter(Boolean);
}

export function saveReceiptImageMeta(storage, rows) {
  return writeList(storage, RECEIPT_IMAGE_META_KEY, (Array.isArray(rows) ? rows : []).map(sanitizeReceiptImageMetaRow).filter(Boolean));
}

/** One pending row: a payment id + the time its image is due. */
export function sanitizeReceiptImagePendingRow(row) {
  if (!row || typeof row !== 'object') return null;
  const paymentId = canonicalId(row.paymentId);
  if (!paymentId) return null;
  return {
    paymentId,
    customerId: canonicalId(row.customerId),
    month: canonicalMonth(row.month),
    source: canonicalSource(row.source),
    dueAt: (() => { const n = typeof row.dueAt === 'string' ? Number(foldDigits(stripBidi(row.dueAt)).trim()) : Number(row.dueAt); return Number.isFinite(n) ? n : 0; })(),
    failures: (() => { const n = typeof row.failures === 'string' ? Number(foldDigits(stripBidi(row.failures)).trim()) : row.failures; return Number.isSafeInteger(n) && n > 0 ? n : 0; })(),
  };
}

export function loadReceiptImagePending(storage) {
  return readList(storage, RECEIPT_IMAGE_PENDING_KEY).map(sanitizeReceiptImagePendingRow).filter(Boolean);
}

export function saveReceiptImagePending(storage, rows) {
  return writeList(storage, RECEIPT_IMAGE_PENDING_KEY, (Array.isArray(rows) ? rows : []).map(sanitizeReceiptImagePendingRow).filter(Boolean));
}

// ---------------------------------------------------------------------------
// Payment lookup + staleness. The fingerprint is amount + date +
// method at save time; a corrected payment no longer matches it, so
// its row shows "stale" until the operator refreshes the image.
// ---------------------------------------------------------------------------

export function findReceiptImagePayment(state, { customerId, month, paymentId } = {}) {
  const customers = Array.isArray(state?.customers) ? state.customers : [];
  const wantedCustomer = canonicalId(customerId);
  const wantedPayment = canonicalId(paymentId);
  const customer = customers.find((entry) => entry && typeof entry === 'object' && canonicalId(entry.id) === wantedCustomer && wantedCustomer) ?? null;
  const bills = Array.isArray(customer?.bills) ? customer.bills : [];
  const wantedMonth = canonicalMonth(month);
  const bill = bills.find((entry) => entry && typeof entry === 'object' && wantedMonth && canonicalMonth(entry.month) === wantedMonth) ?? null;
  const payments = Array.isArray(bill?.payments) ? bill.payments : [];
  const payment = payments.find((entry) => entry && typeof entry === 'object' && canonicalId(entry.id) === wantedPayment && wantedPayment) ?? null;
  if (!customer || !bill || !payment) return null;
  return { customer, bill, payment };
}

/** Integer-cents amount + date + method: what "the same payment" means for a frozen image. */
export function receiptImageFingerprint(payment) {
  return {
    amountCents: Math.round(parseAmount(payment?.amount) * 100),
    date: foldDigits(stripBidi(String(payment?.date ?? ''))).trim().slice(0, 10).replace(/[/.]/g, '-'),
    method: stripBidi(String(payment?.method ?? '')).trim(),
  };
}

export function receiptImageIsStale(metaRow, payment) {
  if (!metaRow || !payment) return false;
  const saved = receiptImageFingerprint({ amount: metaRow.amount, date: metaRow.date, method: metaRow.method });
  const live = receiptImageFingerprint(payment);
  const methodKey = (m) => m.toLowerCase().replace(/[\s\-_]+/g, '');
  return saved.amountCents !== live.amountCents || saved.date !== live.date || methodKey(saved.method) !== methodKey(live.method);
}

/**
 * A metadata row as a listTransactions-shaped entry, so the saved
 * images search reuses findReceipts semantics exactly: digits match
 * receiptSequence first, customer-name substring, 2-char activation,
 * blank = newest first. The row's own frozen values are what the
 * finder shows; the live payment is only consulted for VOID/stale.
 */
export function receiptImageEntryForRow(row) {
  if (!row) return null;
  return {
    id: row.paymentId,
    paymentId: row.paymentId,
    voided: false,
    isAdvance: false,
    customerId: row.customerId,
    customerNumber: row.customerNumber,
    customerName: row.customerName,
    customerPhone: '',
    month: row.month,
    date: row.date,
    recordedAt: row.savedAt,
    amount: row.amount,
    method: row.method,
    paidBy: '',
    receiptNumber: row.receiptNumber,
    receiptSequence: row.receiptSequence,
    archived: false,
  };
}

export function receiptImageEntries(rows) {
  return (Array.isArray(rows) ? rows : []).map(receiptImageEntryForRow).filter(Boolean);
}

// ---------------------------------------------------------------------------
// Downscaler (default): redraw the PNG smaller until it fits the cap.
// Injectable — unit tests pass a stub; the app passes the real
// document/createImageBitmap. Without a canvas, the blob is kept
// as-is (never lose the image for want of a downscaler).
// ---------------------------------------------------------------------------

export async function defaultDownscalePngBlob(blob, { createImageBitmap: bitmapOf, document: doc } = {}) {
  const makeBitmap = bitmapOf ?? globalThis.createImageBitmap;
  const documentRef = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!blob || typeof blob.size !== 'number' || blob.size <= RECEIPT_IMAGE_MAX_BYTES) return { blob, downscaled: false };
  if (typeof makeBitmap !== 'function' || !documentRef?.createElement) return { blob, downscaled: false };
  try {
    const bitmap = await makeBitmap(blob);
    let current = blob;
    for (const factor of RECEIPT_IMAGE_DOWNSCALE_FACTORS) {
      const canvas = documentRef.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * factor));
      canvas.height = Math.max(1, Math.round(bitmap.height * factor));
      const ctx = canvas.getContext?.('2d');
      if (!ctx) break;
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const shrunk = await new Promise((resolve) => {
        try { canvas.toBlob((next) => resolve(next || null), 'image/png'); } catch { resolve(null); }
      });
      if (!shrunk) break;
      current = shrunk;
      if (current.size <= RECEIPT_IMAGE_MAX_BYTES) break;
    }
    if (typeof bitmap.close === 'function') bitmap.close();
    return { blob: current, downscaled: current !== blob };
  } catch {
    return { blob, downscaled: false };
  }
}

// ---------------------------------------------------------------------------
// History factory: scheduling, the durable pending queue, the sweep,
// and the per-image actions. The caller owns getState (the live
// ledger) and renderReceiptPng (the downloadPngReceipt render path
// without the share step); everything else is storage + timers.
// ---------------------------------------------------------------------------

export function createReceiptImageHistory({
  getState,
  renderReceiptPng,
  store = createReceiptImageStore(),
  storage = globalThis.localStorage,
  // Browser timers are methods of window: an unbound reference called
  // as a method of a plain object throws "TypeError: Illegal
  // invocation" in a real browser (2026-12-01: the default was
  // { setInterval: globalThis.setInterval, ... } and boot()'s
  // timers.setInterval(...) threw at app.js module level, which
  // blanked every sub-page — Home rendered, the rest stayed hidden).
  // These wrappers call each timer as a method of globalThis, so the
  // receiver is always right; fake timers in tests are plain
  // functions and never cared about a receiver.
  timers = {
    setTimeout: (...args) => globalThis.setTimeout(...args),
    clearTimeout: (...args) => globalThis.clearTimeout(...args),
    setInterval: (...args) => globalThis.setInterval(...args),
    clearInterval: (...args) => globalThis.clearInterval(...args),
  },
  clock = () => Date.now(),
  toast = () => {},
  translate = (key) => key,
  onChanged = () => {},
  downscalePngBlob = defaultDownscalePngBlob,
} = {}) {
  const timersByPayment = new Map();
  let intervalId = null;
  let booted = false;

  function loadMeta() { return loadReceiptImageMeta(storage); }
  function loadPending() { return loadReceiptImagePending(storage); }

  function armTimer(paymentId, delayMs) {
    disarmTimer(paymentId);
    if (typeof timers.setTimeout !== 'function') return;
    // Async callback (not fire-and-forget): callers that advance a
    // fake clock await the timer, so the sweep must settle before
    // the advance returns — otherwise a test (or a fast reload)
    // observes the save before it happened.
    const id = timers.setTimeout(async () => {
      timersByPayment.delete(paymentId);
      try { await sweep(); } catch { /* a failed sweep retries on the next one */ }
    }, delayMs);
    timersByPayment.set(paymentId, id);
  }

  function disarmTimer(paymentId) {
    const id = timersByPayment.get(paymentId);
    if (id !== undefined && typeof timers.clearTimeout === 'function') timers.clearTimeout(id);
    timersByPayment.delete(paymentId);
  }

  function upsertMetaRow(meta, row) {
    const index = meta.findIndex((entry) => entry.paymentId === row.paymentId);
    if (index >= 0) {
      // A re-render carries no note of its own — the operator's note
      // survives a refresh (and a re-save) instead of being wiped.
      const kept = meta[index];
      meta[index] = { ...kept, ...row, note: row.note ? row.note : (kept.note ?? '') };
    } else meta.push(row);
    return meta;
  }

  async function renderAndStore(state, entry) {
    if (typeof renderReceiptPng !== 'function') throw new Error('Receipt image rendering is not available.');
    const rendered = await renderReceiptPng(state, entry);
    let blob = rendered?.blob ?? null;
    if (!blob) throw new Error('Receipt image rendering produced no image.');
    if (typeof blob.size === 'number' && blob.size > RECEIPT_IMAGE_MAX_BYTES) {
      blob = (await downscalePngBlob(blob)).blob;
    }
    await store.put(entry.paymentId, blob);
    return blob;
  }

  function metaRowFor(state, entry, blob) {
    const found = findReceiptImagePayment(state, entry);
    const payment = found?.payment ?? null;
    const customer = found?.customer ?? null;
    return sanitizeReceiptImageMetaRow({
      paymentId: entry.paymentId,
      receiptSequence: payment?.receiptSequence ?? null,
      receiptNumber: payment?.receiptNumber ?? payment?.permanentReceiptNumber ?? '',
      customerId: entry.customerId,
      customerNumber: customer?.customerNumber ?? null,
      customerName: customer?.name ?? '',
      amount: payment?.amount ?? 0,
      date: payment?.date ?? '',
      month: entry.month,
      method: payment?.method ?? '',
      source: canonicalSource(entry.source),
      savedAt: new Date(clock()).toISOString(),
      blobKey: entry.paymentId,
      note: '',
      purgeAfter: null,
    });
  }

  async function sweep(now = clock()) {
    const state = typeof getState === 'function' ? getState() : null;
    let meta = loadMeta();
    let pending = loadPending();
    let metaChanged = false;
    let pendingChanged = false;
    let savedCount = 0;
    let evictedCount = 0;

    // 1. Due pending saves. A payment undone, voided or deleted inside
    // the 15 s window gets no image — the entry is dropped, never
    // rendered. A render/store failure stays pending for the next
    // sweep; after MAX_FAILURES it is dropped with one toast.
    for (const entry of [...pending]) {
      if (entry.dueAt > now) continue;
      const found = findReceiptImagePayment(state, entry);
      const payment = found?.payment ?? null;
      if (!payment || isVoidedPayment(payment)) {
        pending = pending.filter((row) => row !== entry);
        pendingChanged = true;
        continue;
      }
      try {
        await renderAndStore(state, entry);
        meta = upsertMetaRow(meta, metaRowFor(state, entry));
        metaChanged = true;
        pending = pending.filter((row) => row !== entry);
        pendingChanged = true;
        savedCount += 1;
      } catch (err) {
        // Log the real reason before counting the failure: the toast
        // stays generic, but the next failure in this path must be
        // diagnosable from the console instead of a bare toast
        // (2026-12-01: a wiring mismatch failed 3 sweeps silently).
        if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn(`Receipt image save failed for payment ${entry.paymentId}: ${err?.message || err}`);
        entry.failures = (entry.failures || 0) + 1;
        pendingChanged = true;
        if (entry.failures >= RECEIPT_IMAGE_MAX_FAILURES) {
          pending = pending.filter((row) => row !== entry);
          toast(translate('receipt_img_failed_toast'), { type: 'error' });
        }
      }
    }

    // 2. Reconcile saved rows with the live ledger. A missing payment
    // is purged only after the undo window (PURGE_DELAY): a delete
    // undone inside 5 s brings the payment back and the image with
    // it. A payment that returns clears the purge mark.
    for (const row of [...meta]) {
      const found = findReceiptImagePayment(state, row);
      if (!found) {
        if (!row.purgeAfter) {
          row.purgeAfter = now + RECEIPT_IMAGE_PURGE_DELAY_MS;
          metaChanged = true;
        } else if (now >= row.purgeAfter) {
          try { await store.remove(row.paymentId); } catch { /* blob already gone */ }
          meta = meta.filter((entry) => entry !== row);
          metaChanged = true;
        }
      } else if (row.purgeAfter) {
        row.purgeAfter = null;
        metaChanged = true;
      }
    }

    // 3. Cap: oldest first (by savedAt, then payment id for ties).
    if (meta.length > RECEIPT_IMAGE_MAX_SAVED) {
      const sorted = [...meta].sort((a, b) => String(a.savedAt ?? '').localeCompare(String(b.savedAt ?? '')) || String(a.paymentId).localeCompare(String(b.paymentId)));
      const surplus = sorted.slice(0, meta.length - RECEIPT_IMAGE_MAX_SAVED);
      for (const row of surplus) {
        try { await store.remove(row.paymentId); } catch { /* blob already gone */ }
        meta = meta.filter((entry) => entry !== row);
        evictedCount += 1;
      }
      metaChanged = true;
    }

    if (metaChanged) saveReceiptImageMeta(storage, meta);
    if (pendingChanged) saveReceiptImagePending(storage, pending);
    if (savedCount > 0) {
      toast(translate('receipt_img_saved_toast'), { type: 'success' });
      onChanged();
    }
    if (evictedCount > 0) {
      toast(translate('receipt_img_evicted_toast'), { type: 'info' });
      onChanged();
    }
    return { saved: savedCount, evicted: evictedCount, pending: pending.length, stored: meta.length };
  }

  function schedule(ref) {
    // A numeric payment/customer id is the same id the meta row
    // stores as text; a placeholder id is still refused.
    const paymentId = canonicalId(ref?.paymentId);
    const customerId = canonicalId(ref?.customerId);
    const month = canonicalMonth(ref?.month);
    if (!paymentId || !customerId || !month) return false;
    const pending = loadPending();
    const existing = pending.find((row) => row.paymentId === paymentId);
    if (!existing) {
      pending.push(sanitizeReceiptImagePendingRow({
        paymentId,
        customerId,
        month,
        source: canonicalSource(ref.source),
        dueAt: clock() + RECEIPT_IMAGE_SAVE_DELAY_MS,
        failures: 0,
      }));
      saveReceiptImagePending(storage, pending);
    }
    armTimer(paymentId, RECEIPT_IMAGE_SAVE_DELAY_MS);
    return true;
  }

  function cancelPending(rawPaymentId) {
    const paymentId = canonicalId(rawPaymentId);
    if (!paymentId) return false;
    disarmTimer(paymentId);
    const pending = loadPending();
    if (!pending.some((row) => row.paymentId === paymentId)) return false;
    saveReceiptImagePending(storage, pending.filter((row) => row.paymentId !== paymentId));
    return true;
  }

  /** A payment was deleted / voided / reversed: drop its pending save and mark its saved image for purge after the undo window. */
  function onPaymentRemoved(rawPaymentId) {
    const paymentId = canonicalId(rawPaymentId);
    if (!paymentId) return false;
    cancelPending(paymentId);
    const meta = loadMeta();
    const row = meta.find((entry) => entry.paymentId === paymentId);
    if (!row) return false;
    if (!row.purgeAfter) {
      row.purgeAfter = clock() + RECEIPT_IMAGE_PURGE_DELAY_MS;
      saveReceiptImageMeta(storage, meta);
    }
    return true;
  }

  /** Operator delete: the saved IMAGE + metadata row only — the payment stays in the ledger untouched. */
  async function deleteImage(rawPaymentId) {
    const paymentId = canonicalId(rawPaymentId);
    if (!paymentId) return false;
    cancelPending(paymentId);
    const meta = loadMeta();
    if (!meta.some((row) => row.paymentId === paymentId)) return false;
    saveReceiptImageMeta(storage, meta.filter((row) => row.paymentId !== paymentId));
    try { await store.remove(paymentId); } catch { /* blob already gone */ }
    onChanged();
    return true;
  }

  /** "Refresh image": re-render from the payment's CURRENT data and overwrite the frozen copy. */
  async function refreshImage(rawRef) {
    const paymentId = canonicalId(rawRef?.paymentId);
    if (!paymentId) return false;
    const ref = { ...rawRef, paymentId, customerId: canonicalId(rawRef.customerId) || rawRef.customerId, month: canonicalMonth(rawRef.month) || rawRef.month };
    const state = typeof getState === 'function' ? getState() : null;
    const found = findReceiptImagePayment(state, ref);
    if (!found?.payment) return false;
    // A render failure is a failed refresh, not a throw: callers toast
    // the outcome and must never see an unhandled rejection (2026-12-01).
    try {
      await renderAndStore(state, ref);
    } catch {
      return false;
    }
    const meta = loadMeta();
    upsertMetaRow(meta, metaRowFor(state, ref));
    saveReceiptImageMeta(storage, meta);
    onChanged();
    return true;
  }

  function updateNote(rawPaymentId, note) {
    const paymentId = canonicalId(rawPaymentId);
    if (!paymentId) return false;
    const meta = loadMeta();
    const row = meta.find((entry) => entry.paymentId === paymentId);
    if (!row) return false;
    row.note = sanitizeNote(note);
    saveReceiptImageMeta(storage, meta);
    return true;
  }

  async function getImageBlob(rawPaymentId) {
    const paymentId = canonicalId(rawPaymentId);
    if (!paymentId) return null;
    try {
      return await store.get(paymentId);
    } catch {
      return null;
    }
  }

  function boot() {
    if (booted) return;
    booted = true;
    sweep().catch(() => { /* a failed boot sweep retries on the next one */ });
    if (typeof timers.setInterval === 'function') {
      try {
        intervalId = timers.setInterval(() => {
          sweep().catch(() => { /* a failed sweep retries on the next one */ });
        }, RECEIPT_IMAGE_SWEEP_INTERVAL_MS);
      } catch {
        // A timer that cannot arm must never kill the app: boot() runs
        // at app.js module level, so this throw used to blank every
        // sub-page (2026-12-01). The boot sweep above already ran; the
        // interval just will not re-sweep.
        intervalId = null;
      }
    }
  }

  function dispose() {
    if (intervalId !== null && typeof timers.clearInterval === 'function') timers.clearInterval(intervalId);
    intervalId = null;
    booted = false;
    for (const paymentId of [...timersByPayment.keys()]) disarmTimer(paymentId);
  }

  return Object.freeze({
    schedule,
    cancelPending,
    onPaymentRemoved,
    deleteImage,
    refreshImage,
    updateNote,
    getImageBlob,
    sweep,
    boot,
    dispose,
    loadMeta,
    loadPending,
  });
}
