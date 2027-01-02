// Bill Reminder 1-tap Design Switcher + Custom Template Builder
// (Chief Phase 2, 2026-12-22). Pure module: style definitions,
// custom-template sanitizer/storage and styled layout commands.
// Classic card is NOT built here — bill-reminder.js delegates the
// classic style to its original renderer untouched, so the default
// card stays byte-geometry identical. Styled cards reuse the same
// command shape (gradientRect/rect/roundRect/text/pill/line) plus
// one additive 'flag' command, so preview and the 1600px HD PNG
// always come from one pipeline.
export const BILL_REMINDER_DESIGNS_KEY = 'sisp_bill_reminder_designs_v1';
export const BILL_REMINDER_DESIGN_WIDTH = 1080;
export const BILL_REMINDER_DESIGN_SCALE = 1600 / BILL_REMINDER_DESIGN_WIDTH;

// Chief pill rang (2027-01-01): Due Date peela, tareekh guzar jaye
// to laal; Today Date, naam, account, mohalla aur number sabz;
// Billing Month neela. Har jora contrast >= 4.5:1 (test pin).
export const BILL_REMINDER_PILL_COLOURS = Object.freeze({
  due: Object.freeze({ fill: '#fde047', stroke: '#eab308', color: '#111827' }),
  duePassed: Object.freeze({ fill: '#b91c1c', stroke: '#7f1d1d', color: '#ffffff' }),
  green: Object.freeze({ fill: '#166534', stroke: '#14532d', color: '#ffffff' }),
  month: Object.freeze({ fill: '#1d4ed8', stroke: '#1e3a8a', color: '#ffffff' })
});

/** Pill dabbe ki chauraai ka mehfooz andaza (canvas-free layout):
 *  har harf font ka ~0.58 hissa + dono taraf padding, maxWidth par
 *  ruk jata hai taake dabba card se bahar kabhi na jaye. Asal text
 *  maxWidth ke andar condense hota hai, kata nahi. */
export function billReminderPillWidth(text, fontSize, maxWidth) {
  const chars = [...String(text ?? '')].length;
  const wanted = Math.ceil(chars * fontSize * 0.58) + 56;
  return Math.max(120, Math.min(maxWidth, wanted));
}

const FONT_LATIN = 'system-ui, sans-serif';
const FONT_URDU = `'Noto Nastaliq Urdu', 'Noto Naskh Arabic', system-ui, sans-serif`;
const lri = (v) => `\u2066${v}\u2069`;
const HEX = /^#[0-9a-fA-F]{6}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{0,47}$/;
export const DESIGN_BG_MODES = Object.freeze(['light', 'tint', 'dark']);
export const DESIGN_LAYOUTS = Object.freeze(['classic-header', 'framed', 'official-table', 'minimal']);
export const DESIGN_RADII = Object.freeze(['rounded', 'sharp', 'shadow']);

const base = {
  bgMode: 'light', layout: 'classic-header', radius: 'rounded', urduBold: true,
  showFlag: true, showOverdue: true, showPaymentMethods: true, showContacts: true,
  showPackageDetails: true, showDueAmount: true, subtitle: '', messageOverride: ''
};
export const BUILTIN_BILL_REMINDER_STYLES = Object.freeze([
  Object.freeze({ ...base, id: 'classic', name: 'Classic (Default)', builtin: true, headerFrom: '#2e1065', headerTo: '#4c1d95', accent: '#4c1d95', amountColor: '#dc2626' }),
  Object.freeze({ ...base, id: 'dark-gold-vip', name: 'Dark Gold VIP', builtin: true, headerFrom: '#0f172a', headerTo: '#1e293b', accent: '#f59e0b', amountColor: '#f59e0b', bgMode: 'dark', layout: 'framed', radius: 'shadow' }),
  Object.freeze({ ...base, id: 'emerald-official', name: 'Emerald Official', builtin: true, headerFrom: '#064e3b', headerTo: '#047857', accent: '#047857', amountColor: '#047857', bgMode: 'tint', layout: 'official-table' }),
  Object.freeze({ ...base, id: 'soft-minimal', name: 'Soft Minimal', builtin: true, headerFrom: '#bae6fd', headerTo: '#fef3c7', accent: '#0e7a5f', amountColor: '#0e7a5f', bgMode: 'light', layout: 'minimal' }),
  Object.freeze({ ...base, id: 'high-alert', name: 'High-Alert Notice', builtin: true, headerFrom: '#7f1d1d', headerTo: '#dc2626', accent: '#dc2626', amountColor: '#dc2626', bgMode: 'tint', layout: 'framed', radius: 'sharp' })
]);
export const BUILTIN_STYLE_IDS = Object.freeze(BUILTIN_BILL_REMINDER_STYLES.map((s) => s.id));

const cleanText = (v, max) => (typeof v === 'string' || typeof v === 'number')
  ? [...String(v).replace(/[\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim()].slice(0, max).join('') : '';
const cleanHex = (v, fallback) => (typeof v === 'string' && HEX.test(v.trim()) ? v.trim().toLowerCase() : fallback);
const cleanEnum = (v, allowed, fallback) => (allowed.includes(v) ? v : fallback);
const cleanBool = (v, fallback = true) => (typeof v === 'boolean' ? v : fallback);

/** Sanitize one custom template; null when id/name unusable or a
 *  built-in id is being overwritten. Unknown fields are dropped. */
export function sanitizeBillReminderTemplate(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = typeof raw.id === 'string' ? raw.id.trim().toLowerCase() : '';
  if (!SLUG.test(id) || BUILTIN_STYLE_IDS.includes(id)) return null;
  const name = cleanText(raw.name, 40);
  if (!name) return null;
  return {
    id, name, builtin: false,
    headerFrom: cleanHex(raw.headerFrom, '#2e1065'),
    headerTo: cleanHex(raw.headerTo, '#4c1d95'),
    accent: cleanHex(raw.accent, '#0e7a5f'),
    amountColor: cleanHex(raw.amountColor, '#dc2626'),
    bgMode: cleanEnum(raw.bgMode, DESIGN_BG_MODES, 'light'),
    layout: cleanEnum(raw.layout, DESIGN_LAYOUTS, 'classic-header'),
    radius: cleanEnum(raw.radius, DESIGN_RADII, 'rounded'),
    urduBold: cleanBool(raw.urduBold, true),
    showFlag: cleanBool(raw.showFlag), showOverdue: cleanBool(raw.showOverdue),
    showPaymentMethods: cleanBool(raw.showPaymentMethods), showContacts: cleanBool(raw.showContacts),
    showPackageDetails: cleanBool(raw.showPackageDetails), showDueAmount: cleanBool(raw.showDueAmount),
    subtitle: cleanText(raw.subtitle, 60),
    messageOverride: cleanText(raw.messageOverride, 400)
  };
}

const sanitizeSectionPrefs = (raw) => {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, prefs] of Object.entries(raw)) {
    if (!BUILTIN_STYLE_IDS.includes(id) || !prefs || typeof prefs !== 'object') continue;
    const entry = {
      showPackageDetails: cleanBool(prefs.showPackageDetails),
      showDueAmount: cleanBool(prefs.showDueAmount)
    };
    if (!entry.showPackageDetails || !entry.showDueAmount) out[id] = entry;
  }
  return out;
};

/** Whole designs state; corrupt input falls back to Classic. */
export function sanitizeBillReminderDesigns(raw) {
  const fallback = { templates: [], defaultStyleId: 'classic', sectionPrefs: {} };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const seen = new Set();
  const templates = [];
  if (Array.isArray(raw.templates)) {
    for (const item of raw.templates) {
      const tpl = sanitizeBillReminderTemplate(item);
      if (tpl && !seen.has(tpl.id) && templates.length < 24) { seen.add(tpl.id); templates.push(tpl); }
    }
  }
  const wanted = typeof raw.defaultStyleId === 'string' ? raw.defaultStyleId.trim().toLowerCase() : 'classic';
  const defaultStyleId = BUILTIN_STYLE_IDS.includes(wanted) || seen.has(wanted) ? wanted : 'classic';
  return { templates, defaultStyleId, sectionPrefs: sanitizeSectionPrefs(raw.sectionPrefs) };
}

export function isDefaultBillReminderDesigns(state) {
  const s = sanitizeBillReminderDesigns(state);
  return s.templates.length === 0 && s.defaultStyleId === 'classic'
    && Object.keys(s.sectionPrefs).length === 0;
}

const resolveStorage = (storage) => storage
  ?? (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);

export function loadBillReminderDesigns(storage = null) {
  try {
    const raw = resolveStorage(storage)?.getItem?.(BILL_REMINDER_DESIGNS_KEY);
    if (!raw) return sanitizeBillReminderDesigns(null);
    return sanitizeBillReminderDesigns(JSON.parse(raw));
  } catch { return sanitizeBillReminderDesigns(null); }
}

/** Returns {ok, state} — quota/private-mode failure keeps old data. */
export function saveBillReminderDesigns(state, storage = null) {
  const clean = sanitizeBillReminderDesigns(state);
  try {
    const store = resolveStorage(storage);
    if (!store?.setItem) return { ok: false, reason: 'unavailable', state: clean };
    store.setItem(BILL_REMINDER_DESIGNS_KEY, JSON.stringify(clean));
    return { ok: true, state: clean };
  } catch { return { ok: false, reason: 'quota', state: clean }; }
}

export function resolveBillReminderStyle(state, styleId) {
  const s = sanitizeBillReminderDesigns(state);
  return BUILTIN_BILL_REMINDER_STYLES.find((b) => b.id === styleId)
    ?? s.templates.find((t) => t.id === styleId)
    ?? BUILTIN_BILL_REMINDER_STYLES[0];
}

export function sectionPrefsForStyle(state, styleId) {
  const s = sanitizeBillReminderDesigns(state);
  const tpl = s.templates.find((t) => t.id === styleId);
  if (tpl) return { showPackageDetails: tpl.showPackageDetails, showDueAmount: tpl.showDueAmount };
  return s.sectionPrefs[styleId] ?? { showPackageDetails: true, showDueAmount: true };
}

export function upsertBillReminderTemplate(state, rawTemplate) {
  const s = sanitizeBillReminderDesigns(state);
  const tpl = sanitizeBillReminderTemplate(rawTemplate);
  if (!tpl) return { ok: false, reason: 'invalid', state: s };
  const templates = s.templates.filter((t) => t.id !== tpl.id);
  templates.push(tpl);
  return { ok: true, template: tpl, state: { ...s, templates } };
}

/** Built-in styles can never be deleted. */
export function deleteBillReminderTemplate(state, styleId) {
  const s = sanitizeBillReminderDesigns(state);
  if (BUILTIN_STYLE_IDS.includes(styleId)) return { ok: false, reason: 'builtin', state: s };
  if (!s.templates.some((t) => t.id === styleId)) return { ok: false, reason: 'missing', state: s };
  const templates = s.templates.filter((t) => t.id !== styleId);
  return {
    ok: true,
    state: { ...s, templates, defaultStyleId: s.defaultStyleId === styleId ? 'classic' : s.defaultStyleId }
  };
}

export function setDefaultBillReminderStyle(state, styleId) {
  const s = sanitizeBillReminderDesigns(state);
  const known = BUILTIN_STYLE_IDS.includes(styleId) || s.templates.some((t) => t.id === styleId);
  if (!known) return { ok: false, reason: 'missing', state: s };
  return { ok: true, state: { ...s, defaultStyleId: styleId } };
}

/** 1-tap back to the exact original card: Classic + both sections ON. */
export function resetBillReminderDesignToClassic(state) {
  const s = sanitizeBillReminderDesigns(state);
  const sectionPrefs = { ...s.sectionPrefs };
  delete sectionPrefs.classic;
  return { ...s, defaultStyleId: 'classic', sectionPrefs };
}

export function setBillReminderSectionPref(state, styleId, prefs) {
  const s = sanitizeBillReminderDesigns(state);
  if (!BUILTIN_STYLE_IDS.includes(styleId)) return s;
  const sectionPrefs = { ...s.sectionPrefs };
  const entry = {
    showPackageDetails: cleanBool(prefs?.showPackageDetails),
    showDueAmount: cleanBool(prefs?.showDueAmount)
  };
  if (entry.showPackageDetails && entry.showDueAmount) delete sectionPrefs[styleId];
  else sectionPrefs[styleId] = entry;
  return { ...s, sectionPrefs };
}

const defaultWrap = (value, maxChars) => {
  const limit = Math.max(8, Math.floor(Number(maxChars) || 44));
  const words = String(value ?? '').split(/\s+/).filter(Boolean)
    .flatMap((w) => {
      const chars = [...w];
      if (chars.length <= limit) return [w];
      const parts = [];
      for (let i = 0; i < chars.length; i += limit) parts.push(chars.slice(i, i + limit).join(''));
      return parts;
    });
  const lines = [];
  let line = '';
  for (const word of words) {
    if (line && [...`${line} ${word}`].length > limit) { lines.push(line); line = word; }
    else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
};
const defaultFormat = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `PKR ${new Intl.NumberFormat('en-PK', { maximumFractionDigits: 2 }).format(Math.max(0, amount))}` : 'Not set';
};

/**
 * Styled layout for every non-Classic style (built-in or custom).
 * opts: showPackageDetails/showDueAmount override the style's own
 * toggles (live modal switch); lines carries the published contact
 * strings from bill-reminder.js so numbers are never re-typed here.
 * Hidden sections emit no commands and take no height — no gap.
 */
export function computeStyledBillReminderLayout(model, style, opts = {}) {
  const s = style && typeof style === 'object' ? { ...base, ...style } : BUILTIN_BILL_REMINDER_STYLES[1];
  const showPackage = opts.showPackageDetails !== undefined ? Boolean(opts.showPackageDetails) : s.showPackageDetails !== false;
  const showDue = opts.showDueAmount !== undefined ? Boolean(opts.showDueAmount) : s.showDueAmount !== false;
  const lines = opts.lines ?? {};
  const wrap = typeof opts.wrap === 'function' ? opts.wrap : defaultWrap;
  const format = typeof opts.formatAmount === 'function' ? opts.formatAmount : defaultFormat;
  const W = BILL_REMINDER_DESIGN_WIDTH;
  const pad = 64;
  const dark = s.bgMode === 'dark';
  const ink = dark ? '#f8fafc' : '#111827';
  const muted = dark ? '#cbd5e1' : '#5a6b64';
  const paper = dark ? '#1e293b' : '#ffffff';
  const pageBg = dark ? '#0f172a' : s.bgMode === 'tint' ? '#f0fdf7' : '#ffffff';
  const hair = dark ? '#475569' : '#d8dee0';
  const radius = s.radius === 'sharp' ? 4 : 28;
  const urduWeight = s.urduBold === false ? 400 : 700;
  const cmds = [];
  const push = (c) => cmds.push(c);
  const box = (x, y, w, h, fill, stroke) => {
    if (s.radius === 'shadow') push({ type: 'roundRect', x: x + 8, y: y + 10, w, h, r: radius, fill: 'rgba(0,0,0,0.35)' });
    push({ type: 'roundRect', x, y, w, h, r: radius, fill, stroke });
  };
  const bg = { type: 'rect', x: 0, y: 0, w: W, h: 0, fill: pageBg };
  push(bg);
  // Header.
  const headerH = 300;
  push({ type: 'gradientRect', x: 0, y: 0, w: W, h: headerH, from: s.headerFrom, to: s.headerTo });
  push({ type: 'rect', x: 0, y: headerH, w: W, h: 10, fill: s.accent });
  const headerInk = s.id === 'soft-minimal' ? '#0f3d2e' : '#ffffff';
  push({ type: 'text', text: 'SHAHDARA FIBER NETWORK', x: s.showFlag !== false ? W / 2 - 64 : W / 2, y: 92, font: `800 54px ${FONT_LATIN}`, fill: headerInk, align: 'center', maxWidth: W - pad * 2 - 120 });
  push({
    type: 'text', text: cleanText(s.subtitle, 60) || 'BILL REMINDER / ماہانہ بل کی یاد دہانی',
    x: s.showFlag !== false ? W / 2 - 64 : W / 2, y: 168, font: `${urduWeight} 40px ${FONT_URDU}`, fill: headerInk, align: 'center', rtl: true, maxWidth: W - pad * 2 - 120
  });
  push({ type: 'pill', text: model.badge || model.theme?.badge || '', cx: W / 2, y: headerH - 95, h: 62, fill: '#ffffff', color: s.accent, font: `${urduWeight} 34px ${FONT_URDU}`, maxWidth: W - pad * 2 });
  if (s.showFlag !== false) push({ type: 'flag', x: W - pad - 104, y: 30, w: 104, h: 70 });
  let y = headerH + 10;
  if (s.id === 'high-alert') {
    push({ type: 'rect', x: 0, y, w: W, h: 84, fill: '#991b1b' });
    push({
      type: 'text',
      text: model.overdueLabel ? `🚨 فوری ادائیگی — ${model.overdueLabel}` : '🚨 فوری ادائیگی / URGENT PAYMENT',
      x: W / 2, y: y + 56, font: `${urduWeight} 38px ${FONT_URDU}`, fill: '#ffffff', align: 'center', rtl: true, maxWidth: W - pad * 2
    });
    y += 84;
  }
  // Meta row (due date yellow, today below — same reading order).
  // Lamba do-mahina Billing Month label full-width line leta hai,
  // due/today/din neeche shift; default layout purana wala.
  const monthText = `Billing Month: ${model.monthLabel}`;
  const monthLong = [...monthText].length > 32;
  const metaShift = monthLong ? 52 : 0;
  const monthW = billReminderPillWidth(monthText, monthLong ? 32 : 34, monthLong ? W - pad * 2 : (W - pad * 2) / 2 - 12);
  push({ type: 'roundRect', x: pad, y: y + 14, w: monthW, h: 60, r: 14, fill: BILL_REMINDER_PILL_COLOURS.month.fill, stroke: BILL_REMINDER_PILL_COLOURS.month.stroke });
  push({ type: 'text', text: monthText, x: pad + 28, y: y + 57, font: `700 ${monthLong ? 32 : 34}px ${FONT_LATIN}`, fill: BILL_REMINDER_PILL_COLOURS.month.color, align: 'left', maxWidth: monthW - 48 });
  const dueTone = model.duePassed ? BILL_REMINDER_PILL_COLOURS.duePassed : BILL_REMINDER_PILL_COLOURS.due;
  push({ type: 'roundRect', x: W - pad - 392, y: y + 14 + metaShift, w: 392, h: 60, r: 14, fill: dueTone.fill, stroke: dueTone.stroke });
  push({ type: 'text', text: `Due Date: ${model.dueDate}`, x: W - pad - 20, y: y + 57 + metaShift, font: `800 34px ${FONT_LATIN}`, fill: dueTone.color, align: 'right', maxWidth: 356 });
  if (model.todayDate) {
    push({ type: 'roundRect', x: W - pad - 392, y: y + 82 + metaShift, w: 392, h: 60, r: 14, fill: BILL_REMINDER_PILL_COLOURS.green.fill, stroke: BILL_REMINDER_PILL_COLOURS.green.stroke });
    push({ type: 'text', text: `Today Date: ${model.todayDate}`, x: W - pad - 20, y: y + 122 + metaShift, font: `700 34px ${FONT_LATIN}`, fill: BILL_REMINDER_PILL_COLOURS.green.color, align: 'right', maxWidth: 356 });
  }
  if (s.showOverdue !== false && model.overdueLabel) {
    push({ type: 'pill', text: `⚠️ ${model.overdueLabel}`, x: pad, y: y + 82 + metaShift, h: 66, fill: '#fef3c7', color: '#92400e', font: `${urduWeight} 30px ${FONT_URDU}`, align: 'left', maxWidth: (W - pad * 2) / 2 + 40 });
  }
  y += 156 + metaShift;
  push({ type: 'line', x1: pad, x2: W - pad, y, stroke: hair });
  // Subscriber: naam, account, mohalla aur number sabz pill mein
  // (Chief 2027-01-01). Khaali account/phone ka pill nahi banta;
  // lambi satar agli satar par wrap, card se bahar kabhi nahi.
  const nameW = billReminderPillWidth(model.name, 46, W - pad * 2);
  push({ type: 'roundRect', x: pad, y: y + 16, w: nameW, h: 84, r: 16, fill: BILL_REMINDER_PILL_COLOURS.green.fill, stroke: BILL_REMINDER_PILL_COLOURS.green.stroke });
  push({ type: 'text', text: model.name, x: pad + 28, y: y + 72, font: `800 46px ${FONT_LATIN}`, fill: BILL_REMINDER_PILL_COLOURS.green.color, align: 'left', maxWidth: nameW - 48 });
  const metaItems = [model.accountNo ? `Account #${lri(model.accountNo)}` : '', model.area, model.phone ? lri(model.phone) : ''].filter(Boolean);
  let metaX = pad;
  let metaY = y + 112;
  for (const item of metaItems) {
    const itemW = billReminderPillWidth(item, 30, W - pad * 2);
    if (metaX > pad && metaX + itemW > W - pad) { metaX = pad; metaY += 68; }
    push({ type: 'roundRect', x: metaX, y: metaY, w: itemW, h: 56, r: 14, fill: BILL_REMINDER_PILL_COLOURS.green.fill, stroke: BILL_REMINDER_PILL_COLOURS.green.stroke });
    push({ type: 'text', text: item, x: metaX + 24, y: metaY + 38, font: `700 30px ${FONT_LATIN}`, fill: BILL_REMINDER_PILL_COLOURS.green.color, align: 'left', maxWidth: itemW - 40 });
    metaX += itemW + 16;
  }
  y = metaY + 84;
  if (showPackage && model.packageLabel) {
    push({ type: 'pill', text: model.packageLabel, x: pad, y, h: 56, fill: dark ? '#334155' : '#eef6f3', color: s.accent, font: `700 32px ${FONT_LATIN}`, align: 'left', maxWidth: W - pad * 2 });
    y += 84;
  }
  if (showDue) {
    if (s.layout === 'official-table') {
      box(pad, y, W - pad * 2, 220, paper, s.accent);
      push({ type: 'line', x1: pad, x2: W - pad, y: y + 110, stroke: hair });
      push({ type: 'text', text: 'DUE AMOUNT / واجب الادا رقم', x: pad + 36, y: y + 72, font: `${urduWeight} 38px ${FONT_URDU}`, fill: muted, align: 'left', rtl: true, maxWidth: W - pad * 2 - 72 });
      push({ type: 'text', text: format(model.amount), x: W - pad - 36, y: y + 186, font: `800 84px ${FONT_LATIN}`, fill: s.amountColor, align: 'right', maxWidth: W - pad * 2 - 72 });
    } else if (s.layout === 'minimal') {
      push({ type: 'pill', text: `DUE AMOUNT / واجب الادا رقم  ${format(model.amount)}`, cx: W / 2, y: y + 30, h: 160, fill: s.accent, color: '#ffffff', font: `800 64px ${FONT_LATIN}`, maxWidth: W - pad * 2 });
    } else {
      box(pad, y, W - pad * 2, 220, dark ? '#0f172a' : s.id === 'high-alert' ? '#fef2f2' : paper, s.amountColor);
      push({ type: 'text', text: 'DUE AMOUNT / واجب الادا رقم', x: W / 2, y: y + 72, font: `${urduWeight} 38px ${FONT_URDU}`, fill: muted, align: 'center', rtl: true, maxWidth: W - pad * 2 - 48 });
      push({ type: 'text', text: format(model.amount), x: W / 2, y: y + 172, font: `800 92px ${FONT_LATIN}`, fill: s.amountColor, align: 'center', maxWidth: W - pad * 2 - 48 });
    }
    y += 252;
    // Batch22 Due: breakdown tasaveer par naam se, har style mein.
    const breakdownLines = Array.isArray(model.breakdownLines) ? model.breakdownLines : [];
    if (breakdownLines.length) {
      const boxH = 36 + breakdownLines.length * 52;
      box(pad, y, W - pad * 2, boxH, dark ? '#334155' : '#fffbeb', '#f59e0b');
      breakdownLines.forEach((line, i) => {
        push({ type: 'text', text: line, x: W / 2, y: y + 58 + i * 52, font: `${urduWeight} 34px ${FONT_URDU}`, fill: ink, align: 'center', rtl: true, maxWidth: W - pad * 2 - 48 });
      });
      y += boxH + 28;
    }
  }
  if (model.waada) {
    box(pad, y, W - pad * 2, 84, dark ? '#334155' : '#fffbeb', '#f59e0b');
    push({ type: 'text', text: `Last Waada / آخری وعدہ: ${model.waada}`, x: W / 2, y: y + 56, font: `${urduWeight} 36px ${FONT_URDU}`, fill: dark ? '#fde68a' : '#92400e', align: 'center', rtl: true, maxWidth: W - pad * 2 - 48 });
    y += 108;
  }
  if (model.note) {
    box(pad, y, W - pad * 2, 96, paper, hair);
    push({ type: 'text', text: `Note / نوٹ: ${model.note}`, x: W / 2, y: y + 62, font: `${urduWeight} 36px ${FONT_URDU}`, fill: ink, align: 'center', rtl: true, maxWidth: W - pad * 2 - 48 });
    y += 120;
  }
  // Urdu message (custom override wins; blank = stage automatic).
  const message = cleanText(s.messageOverride, 400) || model.theme?.urdu || '';
  const urduLines = wrap(message, 44);
  const payH = s.showPaymentMethods !== false ? 76 : 28;
  const urduH = 64 + urduLines.length * 88 + payH;
  box(pad, y, W - pad * 2, urduH, paper, hair);
  urduLines.forEach((line, i) => {
    push({ type: 'text', text: line, x: W - pad - 36, y: y + 92 + i * 88, font: `${urduWeight} 40px ${FONT_URDU}`, fill: ink, align: 'right', rtl: true, maxWidth: W - pad * 2 - 72 });
  });
  if (s.showPaymentMethods !== false) {
    push({ type: 'text', text: 'Cash · Easypaisa · JazzCash', x: W / 2, y: y + urduH - 28, font: `700 34px ${FONT_LATIN}`, fill: s.accent, align: 'center', maxWidth: W - pad * 2 - 72 });
  }
  y += urduH + 28;
  if (s.showContacts !== false) {
    const contactH = s.showPaymentMethods !== false ? 504 : 440;
    box(pad, y, W - pad * 2, contactH, dark ? '#1e293b' : '#eef6f3', s.accent);
    push({ type: 'text', text: lines.support ?? '', x: W / 2, y: y + 72, font: `${urduWeight} 36px ${FONT_URDU}`, fill: ink, align: 'center', rtl: true, maxWidth: W - pad * 2 - 48 });
    push({ type: 'text', text: `📞 💬 ${lri(lines.helpline ?? '')}`, x: W / 2, y: y + 140, font: `800 44px ${FONT_LATIN}`, fill: ink, align: 'center', ltr: true, nowrap: true, maxWidth: W - pad * 2 - 48 });
    if (lines.helpline2) push({ type: 'text', text: `📞 💬 ${lri(lines.helpline2)}`, x: W / 2, y: y + 208, font: `800 44px ${FONT_LATIN}`, fill: ink, align: 'center', ltr: true, nowrap: true, maxWidth: W - pad * 2 - 48 });
    push({ type: 'line', x1: pad + 36, x2: W - pad - 36, y: y + 240, stroke: hair });
    push({ type: 'text', text: lines.billing ?? '', x: W / 2, y: y + 308, font: `${urduWeight} 34px ${FONT_URDU}`, fill: ink, align: 'center', rtl: true, maxWidth: W - pad * 2 - 48 });
    push({ type: 'text', text: `📞 💬 ${lri(lines.billingNumber ?? model.billingNumber ?? '')}`, x: W / 2, y: y + 376, font: `800 44px ${FONT_LATIN}`, fill: ink, align: 'center', ltr: true, nowrap: true, maxWidth: W - pad * 2 - 48 });
    if (s.showPaymentMethods !== false) {
      push({ type: 'text', text: lines.payment ?? '', x: W / 2, y: y + 452, font: `${urduWeight} 36px ${FONT_URDU}`, fill: s.accent, align: 'center', rtl: true, maxWidth: W - pad * 2 - 48 });
    }
    y += contactH + 28;
  }
  push({ type: 'text', text: 'Shahdara ISP Billing & NOC Operations · Automated Bill Reminder · Shukriya!', x: W / 2, y: y + 44, font: `500 27px ${FONT_LATIN}`, fill: muted, align: 'center', maxWidth: W - pad * 2 });
  y += 84;
  if (s.layout === 'framed') {
    push({ type: 'roundRect', x: 18, y: 18, w: W - 36, h: y - 36, r: radius, fill: 'rgba(0,0,0,0)', stroke: s.accent });
  }
  bg.h = y;
  return {
    width: 1600, height: Math.round(y * BILL_REMINDER_DESIGN_SCALE),
    designWidth: W, designHeight: y, scale: BILL_REMINDER_DESIGN_SCALE, commands: cmds
  };
}
