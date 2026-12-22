// Shahdara Packages List + 1-tap HD WhatsApp picture (Chief order
// 2026-12-22 21:43, execution haan 21:59). Pure model -> pure layout
// -> canvas -> PNG -> navigator.share (download fallback), same shape
// as bill-reminder.js. Catalogue stays the single price source; owner
// price edits are overrides only, keyed by stable package id, kept in
// localStorage and carried in backup settings.packagePrices.
// Customer data never enters the picture.
import { BILL_PACKAGES } from './package-catalog.js';
import { getDefaultDigitalPaymentsSettings } from './digital-payments-settings.js';

export const PACKAGES_WIDTH = 1600;
export const PACKAGES_MIME = 'image/png';
export const PACKAGES_STORAGE_KEY = 'sisp_package_prices_v1';
// Number lives only in digital-payments-settings.js (privacy ratchet
// disclosed exemption); read + format it here, never re-type it.
const _payDigits = String(getDefaultDigitalPaymentsSettings().packageReminderAccountNumber || '').replace(/\D/g, '');
export const PACKAGES_PAYMENT_NUMBER = _payDigits.length === 11
  ? `${_payDigits.slice(0, 4)}-${_payDigits.slice(4)}` : _payDigits;
export const PACKAGES_PAYMENT_NAME = 'Aqib Ejaz';
export const PACKAGES_PAYMENT_LINE = `Easypaisa / JazzCash: ${PACKAGES_PAYMENT_NUMBER} — ${PACKAGES_PAYMENT_NAME}`;

// Chief ki tartib, pehchan se bandhi (catalogue tartib alag hai).
export const PACKAGES_ORDER = Object.freeze([
  '3mbps-100gb', '3mbps-300gb', '5mbps-150gb', '5mbps-200gb',
  '5mbps-500gb', '15mbps-unlimited', '29mbps-unlimited'
]);
export const PACKAGES_BADGES = Object.freeze({
  '15mbps-unlimited': 'Best Value',
  '29mbps-unlimited': 'New Package'
});
export const PACKAGES_PRICE_MIN = 1;
export const PACKAGES_PRICE_MAX = 99999;

const latinDigits = (v) => String(v ?? '').normalize('NFKC')
  .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
  .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));

/** Parse an owner-typed price. Returns {ok, price} or {ok:false,error}. */
export function parsePackagePrice(value) {
  if (value === null || value === undefined) return { ok: false, error: 'empty' };
  const raw = latinDigits(value).replace(/[,٬\s]/g, '').replace(/^(?:rs\.?|pkr)/i, '');
  if (!raw) return { ok: false, error: 'empty' };
  if (/^-/.test(raw) || raw === '0') return { ok: false, error: 'not-positive' };
  if (/^\d+\.\d+$/.test(raw)) return { ok: false, error: 'not-whole' };
  if (!/^\d+$/.test(raw)) return { ok: false, error: 'not-digits' };
  const price = Number(raw);
  if (!Number.isSafeInteger(price) || price < PACKAGES_PRICE_MIN) return { ok: false, error: 'not-positive' };
  if (price > PACKAGES_PRICE_MAX) return { ok: false, error: 'too-big' };
  return { ok: true, price };
}

/** Keep only known ids with valid prices that differ from catalogue. */
export function sanitizePackagePriceOverrides(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const id of PACKAGES_ORDER) {
    let value;
    try { value = raw[id]; } catch { continue; }
    if (value === undefined || value === null || value === '') continue;
    const parsed = parsePackagePrice(value);
    const base = BILL_PACKAGES.find((p) => p.id === id);
    if (parsed.ok && base && parsed.price !== base.price) out[id] = parsed.price;
  }
  return out;
}

export function loadPackagePriceOverrides(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(PACKAGES_STORAGE_KEY);
    return sanitizePackagePriceOverrides(raw ? JSON.parse(raw) : null);
  } catch { return {}; }
}

/** Persist overrides; empty set removes the key. Returns true if saved. */
export function savePackagePriceOverrides(overrides, storage = globalThis.localStorage) {
  const clean = sanitizePackagePriceOverrides(overrides);
  if (!storage || typeof storage.setItem !== 'function'
      || typeof storage.removeItem !== 'function') return false;
  try {
    if (!Object.keys(clean).length) storage.removeItem(PACKAGES_STORAGE_KEY);
    else storage.setItem(PACKAGES_STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch { return false; }
}

/** Backup slice: undefined when nothing edited (old backups unchanged). */
export function packagePricesForBackup(overrides) {
  const clean = sanitizePackagePriceOverrides(overrides);
  return Object.keys(clean).length ? clean : undefined;
}

/**
 * Restore merge: never crush an existing local edit silently.
 * Returns {overrides, applied:[ids], conflicts:[ids], skipped:[ids]}.
 */
export function mergePackagePricesFromBackup(current, incoming) {
  const local = sanitizePackagePriceOverrides(current);
  const next = { ...local };
  const applied = [], conflicts = [], skipped = [];
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
    return { overrides: next, applied, conflicts, skipped };
  }
  for (const key of Object.keys(incoming)) {
    if (!PACKAGES_ORDER.includes(key)) { skipped.push(key); continue; }
    const parsed = parsePackagePrice(incoming[key]);
    if (!parsed.ok) { skipped.push(key); continue; }
    const clean = sanitizePackagePriceOverrides({ [key]: incoming[key] });
    if (!(key in clean)) {
      // Valid incoming equals catalogue price: conflict only if local differs.
      if (key in local) conflicts.push(key); else skipped.push(key);
      continue;
    }
    if (key in local && local[key] !== clean[key]) { conflicts.push(key); continue; }
    next[key] = clean[key]; applied.push(key);
  }
  return { overrides: next, applied, conflicts, skipped };
}

/** Pure model in Chief order with effective prices and badges. */
export function buildPackagesModel(overrides = {}, { lang = 'ur' } = {}) {
  const clean = sanitizePackagePriceOverrides(overrides);
  const rows = PACKAGES_ORDER.map((id) => {
    const base = BILL_PACKAGES.find((p) => p.id === id);
    const price = clean[id] ?? base.price;
    return {
      id,
      speedMbps: base.speedMbps,
      speedLabel: `${base.speedMbps} Mbps`,
      dataLabel: base.dataLimit || 'Unlimited',
      price,
      basePrice: base.price,
      edited: price !== base.price,
      badge: PACKAGES_BADGES[id] || ''
    };
  });
  return {
    lang: lang === 'en' ? 'en' : 'ur',
    title: 'SHAHDARA FIBER NETWORK',
    subtitle: lang === 'en' ? 'Internet Packages' : 'انٹرنیٹ پیکیجز',
    rows,
    paymentLine: PACKAGES_PAYMENT_LINE,
    paymentNumber: PACKAGES_PAYMENT_NUMBER,
    paymentName: PACKAGES_PAYMENT_NAME,
    filename: 'Shahdara-Packages.png'
  };
}

const FONT_LATIN = 'system-ui, sans-serif';
const FONT_URDU = `'Noto Nastaliq Urdu', 'Noto Naskh Arabic', system-ui, sans-serif`;
const INK = '#111827', PAPER = '#ffffff', MUTED = '#5a6b64';
const HAIRLINE = '#d8dee0', EMERALD = '#0e7a5f', DEEP = '#064e3b';
const lri = (v) => `\u2066${v}\u2069`;
export const formatPackagePrice = (price) =>
  `Rs ${new Intl.NumberFormat('en-PK').format(Number(price) || 0)}`;

/** Pure layout commands, 1080 design space scaled to 1600 HD. */
export function computePackagesLayout(model = buildPackagesModel()) {
  const W = 1080, pad = 64, scale = PACKAGES_WIDTH / W;
  const cmds = [];
  const push = (c) => cmds.push(c);
  push({ type: 'gradientRect', x: 0, y: 0, w: W, h: 310, from: DEEP, to: EMERALD });
  push({ type: 'text', text: model.title, x: W / 2, y: 92, font: `800 56px ${FONT_LATIN}`, fill: PAPER, align: 'center', maxWidth: W - pad * 2 });
  push({ type: 'text', text: model.subtitle, x: W / 2, y: 238, font: `700 52px ${FONT_URDU}`, fill: PAPER, align: 'center', rtl: model.lang !== 'en', maxWidth: W - pad * 2 });
  let y = 310;
  model.rows.forEach((row, i) => {
    const h = 132;
    if (i % 2 === 0) push({ type: 'rect', x: 0, y, w: W, h, fill: '#f2f8f5' });
    push({ type: 'text', text: row.speedLabel, x: pad, y: y + 62, font: `800 48px ${FONT_LATIN}`, fill: INK, align: 'left', maxWidth: 330 });
    push({ type: 'text', text: row.dataLabel, x: pad, y: y + 112, font: `600 36px ${FONT_LATIN}`, fill: MUTED, align: 'left', maxWidth: 330 });
    if (row.badge) {
      push({ type: 'pill', text: row.badge, cx: W / 2 + 60, y: y + 38, h: 56, fill: row.badge === 'Best Value' ? '#f59e0b' : EMERALD, color: PAPER, font: `800 32px ${FONT_LATIN}`, maxWidth: 330 });
    }
    push({ type: 'text', text: formatPackagePrice(row.price), x: W - pad, y: y + 88, font: `800 52px ${FONT_LATIN}`, fill: DEEP, align: 'right', maxWidth: 360 });
    push({ type: 'line', x1: pad, x2: W - pad, y: y + h, stroke: HAIRLINE });
    y += h;
  });
  push({ type: 'roundRect', x: pad, y: y + 28, w: W - pad * 2, h: 216, r: 24, fill: '#eef6f3', stroke: EMERALD });
  push({ type: 'text', text: model.lang === 'en' ? 'Activation & Billing' : 'فعال کرنا اور بل جمع کروانا', x: W / 2, y: y + 118, font: `700 38px ${FONT_URDU}`, fill: INK, align: 'center', rtl: model.lang !== 'en', maxWidth: W - pad * 2 - 48 });
  push({ type: 'text', text: lri(model.paymentLine), x: W / 2, y: y + 198, font: `800 42px ${FONT_LATIN}`, fill: INK, align: 'center', ltr: true, nowrap: true, maxWidth: W - pad * 2 - 48 });
  y += 272;
  push({ type: 'text', text: 'Shahdara Fiber Network · Shukriya!', x: W / 2, y: y + 44, font: `500 28px ${FONT_LATIN}`, fill: MUTED, align: 'center', maxWidth: W - pad * 2 });
  y += 80;
  return { width: PACKAGES_WIDTH, height: Math.round(y * scale), designWidth: W, designHeight: y, scale, commands: cmds };
}

/** Execute layout on any 2D context (real or stubbed in tests). */
export function renderPackages(ctx, layout = computePackagesLayout()) {
  if (!ctx) throw new Error('canvas 2d context unavailable');
  const scale = Number(layout.scale) > 0 ? layout.scale : 1;
  if (typeof ctx.save === 'function') ctx.save();
  if (scale !== 1 && typeof ctx.scale === 'function') ctx.scale(scale, scale);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, layout.designWidth, layout.designHeight);
  for (const c of layout.commands) {
    if (c.type === 'rect') { ctx.fillStyle = c.fill; ctx.fillRect(c.x, c.y, c.w, c.h); }
    else if (c.type === 'gradientRect') {
      const g = ctx.createLinearGradient(c.x, c.y, c.x + c.w, c.y + c.h);
      g.addColorStop(0, c.from); g.addColorStop(1, c.to);
      ctx.fillStyle = g; ctx.fillRect(c.x, c.y, c.w, c.h);
    } else if (c.type === 'roundRect') {
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(c.x, c.y, c.w, c.h, c.r);
      else ctx.rect(c.x, c.y, c.w, c.h);
      ctx.fillStyle = c.fill; ctx.fill();
      if (c.stroke) { ctx.strokeStyle = c.stroke; ctx.lineWidth = 3; ctx.stroke(); }
    } else if (c.type === 'line') {
      ctx.beginPath(); ctx.moveTo(c.x1, c.y); ctx.lineTo(c.x2, c.y);
      ctx.strokeStyle = c.stroke; ctx.lineWidth = 2; ctx.stroke();
    } else if (c.type === 'pill') {
      ctx.font = c.font;
      const w = Math.min(c.maxWidth || 330,
        (typeof ctx.measureText === 'function' ? ctx.measureText(c.text).width : c.text.length * 18) + 52);
      const x = c.cx - w / 2;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(x, c.y, w, c.h, c.h / 2);
      else ctx.rect(x, c.y, w, c.h);
      ctx.fillStyle = c.fill; ctx.fill();
      ctx.fillStyle = c.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(c.text, c.cx, c.y + c.h / 2 + 2, c.maxWidth);
    } else if (c.type === 'text') {
      ctx.font = c.font; ctx.fillStyle = c.fill;
      ctx.textAlign = c.align || 'left'; ctx.textBaseline = 'alphabetic';
      try { ctx.direction = c.ltr ? 'ltr' : (c.rtl ? 'rtl' : 'inherit'); } catch {}
      if (c.maxWidth) ctx.fillText(c.text, c.x, c.y, c.maxWidth);
      else ctx.fillText(c.text, c.x, c.y);
    }
  }
  if (typeof ctx.restore === 'function') ctx.restore();
}

/** Canvas -> PNG blob (null when canvas unavailable). */
export async function packagesPngBlob(model, doc = globalThis.document) {
  const layout = computePackagesLayout(model);
  const canvas = doc?.createElement?.('canvas');
  if (!canvas) return null;
  canvas.width = layout.width; canvas.height = layout.height;
  renderPackages(canvas.getContext('2d'), layout);
  return new Promise((resolve) => {
    if (typeof canvas.toBlob === 'function') canvas.toBlob(resolve, PACKAGES_MIME);
    else resolve(null);
  });
}

/**
 * Share plan (pure): chosen customer -> share sheet + WhatsApp chat
 * hint for that customer; none -> general share. Image itself always
 * travels via share sheet/download; wa.me cannot carry a picture.
 */
export function packagesSharePlan(customer = null) {
  const digits = String(customer?.whatsappPhone || customer?.phone || '').replace(/\D/g, '');
  let intl = '';
  if (digits.startsWith('0092') && digits.length === 14) intl = digits.slice(2);
  else if (digits.startsWith('92') && digits.length === 12) intl = digits;
  else if (digits.startsWith('03') && digits.length === 11) intl = '92' + digits.slice(1);
  else if (digits.startsWith('3') && digits.length === 10) intl = '92' + digits;
  const chosen = Boolean(customer && !customer.archived && intl.startsWith('923') && intl.length === 12);
  return {
    mode: chosen ? 'customer' : 'general',
    hintUr: chosen ? 'واٹس ایپ میں اسی گاہک کو چنیں' : 'کسی بھی صارف کو بھیجیں',
    hintEn: chosen ? 'Choose this customer in WhatsApp' : 'Send to any user',
    chatUrl: chosen ? `https://wa.me/${intl}` : ''
  };
}

const esc = (v) => String(v ?? '').replace(/[&<>"']/g,
  (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/** Section markup. Inline style only: no CSS bundle growth, 360px safe. */
export function packagesSectionHtml(model = buildPackagesModel(), plan = packagesSharePlan(), { canUndo = false } = {}) {
  const ur = model.lang !== 'en';
  const rows = model.rows.map((row) => `
    <div style="display:flex;align-items:center;gap:8px;min-height:56px;padding:6px 0;border-bottom:1px solid var(--border,#d8dee0)">
      <div style="flex:1 1 auto;min-width:0">
        <div dir="ltr" style="font-weight:800">${esc(row.speedLabel)} · ${esc(row.dataLabel)}</div>
        ${row.badge ? `<span dir="ltr" style="display:inline-block;margin-top:2px;padding:2px 10px;border-radius:999px;background:${row.badge === 'Best Value' ? '#f59e0b' : '#0e7a5f'};color:#fff;font-size:12px;font-weight:800">${esc(row.badge)}</span>` : ''}
      </div>
      <label style="display:flex;align-items:center;gap:4px" dir="ltr">Rs
        <input data-pkg-price="${esc(row.id)}" inputmode="numeric" value="${row.price}"
          aria-label="${esc(row.speedLabel)} ${esc(row.dataLabel)} price"
          style="width:84px;min-height:44px;font-size:16px;text-align:right;background:var(--surface,#fff);color:var(--text,#111827);border:1px solid var(--border,#d8dee0);border-radius:8px">
      </label>
      ${row.edited ? `<button type="button" data-pkg-reset="${esc(row.id)}" style="min-height:44px;min-width:44px" aria-label="Reset ${esc(row.speedLabel)}">${model.lang === 'en' ? 'Reset' : 'اصل'}</button>` : ''}
    </div>`).join('');
  return `
  <section id="packagesListSection" dir="${ur ? 'rtl' : 'ltr'}"
    style="max-width:100%;box-sizing:border-box;padding:12px;color:var(--text,#111827);background:var(--surface,#fff)">
    <h2 style="margin:0 0 4px">${ur ? 'پیکیجز کی فہرست' : 'Packages List'}</h2>
    <p dir="ltr" style="margin:0 0 8px;font-weight:700">${esc(model.paymentLine)}</p>
    ${rows}
    <p data-pkg-hint style="margin:10px 0 6px">${esc(ur ? plan.hintUr : plan.hintEn)}</p>
    <button type="button" data-pkg-share
      style="width:100%;min-height:52px;font-size:17px;font-weight:800;border-radius:12px;background:#0e7a5f;color:#fff;border:0">
      ${ur ? 'ایچ ڈی تصویر واٹس ایپ پر بھیجیں' : 'Send HD Picture on WhatsApp'}
    </button>
    ${plan.chatUrl ? `<a data-pkg-chat href="${esc(plan.chatUrl)}" target="_blank" rel="noopener"
      style="display:flex;align-items:center;justify-content:center;min-height:44px;margin-top:8px">
      ${ur ? 'اسی گاہک کی واٹس ایپ چیٹ کھولیں' : 'Open this customer WhatsApp chat'}</a>` : ''}
    <button type="button" data-pkg-reset-all style="width:100%;min-height:44px;margin-top:8px">
      ${ur ? 'اصل قیمتوں پر واپس' : 'Back to original prices'}
    </button>
    <button type="button" data-pkg-undo ${canUndo ? '' : 'disabled aria-disabled="true"'}
      style="width:100%;min-height:44px;margin-top:8px">
      ${ur ? 'پچھلی قیمتیں واپس' : 'Undo last price change'}
    </button>
    <p style="margin:8px 0 0;font-size:13px;opacity:.8">${ur
      ? 'خانہ خالی چھوڑنے سے قیمت نہیں بدلے گی۔ اصل قیمت کے لیے اوپر والا واپسی بٹن استعمال کریں۔'
      : 'Leaving a price box empty does not change the price. Use the reset button above for the original price.'}</p>
    <p data-pkg-status role="status" aria-live="polite" style="min-height:22px;margin:8px 0 0"></p>
  </section>`;
}

/**
 * Wire a mounted section. deps: {customer, lang, storage, nav, doc,
 * confirmFn, onOverridesChange}. Prepared PNG is invalidated on every
 * edit (generation counter: a stale render can never be shared).
 */
export function wirePackagesSection(root, deps = {}) {
  if (!root) return null;
  const doc = deps.doc || globalThis.document;
  const nav = deps.nav || globalThis.navigator;
  const storage = deps.storage || globalThis.localStorage;
  const lang = deps.lang === 'en' ? 'en' : 'ur';
  let overrides = loadPackagePriceOverrides(storage);
  let generation = 0, prepared = null, sharing = false, undoSnapshot = null;

  const status = (urText, enText) => {
    const el = root.querySelector('[data-pkg-status]');
    if (el) el.textContent = lang === 'en' ? enText : urText;
  };
  const rerender = () => {
    const model = buildPackagesModel(overrides, { lang });
    root.innerHTML = packagesSectionHtml(model, packagesSharePlan(deps.customer || null), { canUndo: Boolean(undoSnapshot) });
    bind();
    prepare();
  };
  const prepare = async () => {
    const gen = ++generation;
    prepared = null;
    const blob = await packagesPngBlob(buildPackagesModel(overrides, { lang }), doc).catch(() => null);
    if (gen === generation) prepared = blob; // stale render dropped
  };
  const commit = (next, urText, enText) => {
    const previous = overrides;
    const candidate = sanitizePackagePriceOverrides(next);
    if (!savePackagePriceOverrides(candidate, storage)) {
      rerender();
      status('قیمت محفوظ نہیں ہو سکی، پچھلی قیمت برقرار ہے',
             'Price could not be saved; previous price kept');
      return false;
    }
    undoSnapshot = previous;
    overrides = candidate;
    deps.onOverridesChange?.(overrides);
    rerender();
    status(urText, enText);
    return true;
  };
  const bind = () => {
    root.querySelectorAll('[data-pkg-price]').forEach((input) => {
      input.addEventListener('change', () => {
        const id = input.getAttribute('data-pkg-price');
        const parsed = parsePackagePrice(input.value);
        if (!parsed.ok) {
          rerender();
          status(parsed.error === 'empty'
              ? 'خانہ خالی ہے، پچھلی قیمت برقرار ہے'
              : 'قیمت درست لکھیں، پچھلی قیمت برقرار ہے',
            parsed.error === 'empty'
              ? 'Box is empty; previous price kept'
              : 'Write a valid price; previous price kept');
          return;
        }
        commit({ ...overrides, [id]: parsed.price },
               'قیمت محفوظ ہو گئی، نئی تصویر تیار ہے',
               'Price saved; new picture ready');
      });
    });
    root.querySelectorAll('[data-pkg-reset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = { ...overrides };
        delete next[btn.getAttribute('data-pkg-reset')];
        commit(next, 'اصل قیمت واپس آ گئی', 'Original price restored');
      });
    });
    root.querySelector('[data-pkg-reset-all]')?.addEventListener('click', async () => {
      if (!Object.keys(overrides).length) {
        status('اصل قیمتیں پہلے سے چل رہی ہیں', 'Original prices already active');
        return;
      }
      const ok = deps.confirmFn
        ? await deps.confirmFn(lang === 'en'
            ? 'Back to all original prices?' : 'سب اصل قیمتوں پر واپس جائیں؟')
        : true;
      if (ok) commit({}, 'اصل قیمتیں واپس آ گئیں', 'Original prices restored');
    });
    root.querySelector('[data-pkg-undo]')?.addEventListener('click', () => {
      if (!undoSnapshot) return;
      const target = undoSnapshot;
      if (commit(target, 'پچھلی قیمتیں واپس آ گئیں', 'Previous prices restored')) {
        undoSnapshot = null;
        rerender();
      }
    });
    root.querySelector('[data-pkg-share]')?.addEventListener('click', async (event) => {
      if (sharing) return; // double-tap guard
      // Same-tap pending edit: read typed prices BEFORE sharing, without
      // rerendering (rerender would replace this button and eat the tap).
      const typed = { ...overrides };
      let changed = false;
      for (const input of root.querySelectorAll('[data-pkg-price]')) {
        const id = input.getAttribute('data-pkg-price');
        const parsed = parsePackagePrice(input.value);
        if (!parsed.ok) {
          status('قیمت درست لکھیں، پچھلی قیمت برقرار ہے',
                 'Write a valid price; previous price kept');
          input.focus?.();
          return;
        }
        const base = BILL_PACKAGES.find((pkg) => pkg.id === id);
        if (base && parsed.price === base.price) {
          if (id in typed) { delete typed[id]; changed = true; }
        } else if (typed[id] !== parsed.price) { typed[id] = parsed.price; changed = true; }
      }
      if (changed) {
        if (!savePackagePriceOverrides(typed, storage)) {
          status('قیمت محفوظ نہیں ہو سکی، تصویر نہیں بھیجی گئی',
                 'Price could not be saved; picture not sent');
          return;
        }
        undoSnapshot = overrides;
        overrides = sanitizePackagePriceOverrides(typed);
        deps.onOverridesChange?.(overrides);
        prepared = null; generation++;
      }
      sharing = true;
      const btn = event.currentTarget;
      btn.disabled = true;
      const download = (blob) => {
        const url = URL.createObjectURL(blob);
        const a = doc.createElement('a');
        a.href = url; a.download = 'Shahdara-Packages.png';
        doc.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        status('تصویر محفوظ ہو گئی، واٹس ایپ چیٹ میں لگا دیں',
               'Picture downloaded; attach it in the WhatsApp chat');
      };
      try {
        if (!prepared) await prepare();
        const blob = prepared;
        if (!blob) {
          status('تصویر نہیں بن سکی، دوبارہ کوشش کریں', 'Picture could not be made; try again');
          return;
        }
        const file = new File([blob], 'Shahdara-Packages.png', { type: PACKAGES_MIME });
        if (nav?.canShare?.({ files: [file] }) && nav?.share) {
          try {
            await nav.share({ files: [file], title: 'Shahdara Packages' });
            status('تصویر بھیج دی گئی', 'Picture shared');
          } catch (err) {
            if (err?.name === 'AbortError') {
              status('بھیجنا منسوخ ہو گیا', 'Sharing cancelled');
            } else download(blob); // failure: fallback exactly once
          }
        } else download(blob);
      } catch (err) {
        if (err?.name !== 'AbortError') {
          status('تصویر نہیں بھیجی جا سکی', 'Picture could not be shared');
        }
      } finally {
        sharing = false;
        btn.disabled = false;
        if (changed) rerender();
      }
    });
  };
  rerender();
  return {
    getOverrides: () => ({ ...overrides }),
    undo: () => { if (undoSnapshot) commit(undoSnapshot, 'پچھلی قیمتیں واپس آ گئیں', 'Previous prices restored'); },
    refresh: rerender
  };
}

/**
 * Open the packages sheet over the current screen (background screen is
 * untouched, so scroll/search/filter survive). Returns a close fn.
 */
export function openPackagesSheet(deps = {}) {
  const doc = deps.doc || globalThis.document;
  if (!doc?.body || doc.querySelector('[data-pkg-sheet]')) return null;
  const lang = deps.lang === 'en' ? 'en' : 'ur';
  const opener = doc.activeElement || null;
  const overlay = doc.createElement('div');
  overlay.setAttribute('data-pkg-sheet', '');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', lang === 'en' ? 'Packages List' : 'پیکیجز کی فہرست');
  overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center';
  const panel = doc.createElement('div');
  panel.style.cssText = 'width:100%;max-width:560px;max-height:92dvh;overflow:auto;border-radius:16px 16px 0 0;background:var(--surface,#fff);color:var(--text,#111827);padding-bottom:env(safe-area-inset-bottom)';
  const bar = doc.createElement('div');
  bar.style.cssText = 'display:flex;justify-content:flex-end;padding:8px 12px 0';
  const closeBtn = doc.createElement('button');
  closeBtn.type = 'button';
  closeBtn.textContent = lang === 'en' ? 'Close' : 'بند کریں';
  closeBtn.style.cssText = 'min-height:44px;min-width:44px;padding:0 16px;font-weight:800';
  bar.appendChild(closeBtn);
  const host = doc.createElement('div');
  panel.appendChild(bar); panel.appendChild(host);
  overlay.appendChild(panel);
  doc.body.appendChild(overlay);
  const controller = wirePackagesSection(host, deps);
  const close = () => {
    overlay.remove();
    doc.removeEventListener?.('keydown', onKey);
    opener?.focus?.();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  doc.addEventListener?.('keydown', onKey);
  closeBtn.addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  closeBtn.focus?.();
  return { close, controller };
}
