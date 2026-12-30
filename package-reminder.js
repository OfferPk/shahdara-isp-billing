// Package Reminder HD picture (owner spec 2026-12-18, final design
// reference kept outside the app — nothing here embeds that image).
// Single tap on a Quick Collect / Dues List card builds the picture
// fully offline on a 1080px canvas (pure model -> pure layout
// commands -> canvas render -> PNG blob -> navigator.share files
// with a download fallback, same pipeline shape as bill-reminder.js)
// and opens the share sheet (WhatsApp). The account name/number come
// from Digital Payments settings (owner-specified defaults live only
// in digital-payments-settings.js, disclosed privacy-ratchet
// exemption); the customer name/package/due in the picture are only
// that customer's. Bell, clock, hand + 500-rupee notes and the
// Easypaisa / JazzCash marks are canvas vector drawing — no emoji,
// no internet asset, so colours are identical on every phone.
import { getDigitalPaymentsSettings } from './digital-payments-settings.js';
import { canonicalMoneyCents, isArchivedCustomer } from './core.js';
import { packageReminderCount, packageReminderMonthlyCount, packageReminderMonthKey, packageReminderCountBadgeHtml, recordPackageReminderSent, setPackageReminderCount } from './package-reminder-counter.js';
export { sanitizePackageReminders, sanitizePackageReminderMonths, packageReminderCount, packageReminderMonthlyCount, packageReminderMonthKey, recordPackageReminderSent, setPackageReminderCount, packageReminderCountBadgeHtml } from './package-reminder-counter.js';

export const PACKAGE_REMINDER_WIDTH = 1080;
export const PACKAGE_REMINDER_HEIGHT = 1620;
export const PACKAGE_REMINDER_MIME = 'image/png';
export const PACKAGE_REMINDER_URDU_LINES = Object.freeze([
  'آپ کا پیکج ختم ہو گیا ہے،',
  'نیا پیکج کروا لیں۔ شکریہ'
]);
export const PACKAGE_REMINDER_PAY_URDU = 'پیمنٹ ایزی پیسہ یا جیز کیش سے بھیج دیں';

// Numeric settings/names coerce instead of silently falling back
// to a different account; bidi controls are stripped so a pasted
// name/number cannot visually reorder on the shared picture.
const text = (v) => (typeof v === 'string' || typeof v === 'number')
  ? String(v).replace(/[\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim() : '';
const idText = (v) => (typeof v === 'string' || typeof v === 'number') ? String(v).trim() : '';
const FONT_LATIN = 'system-ui, sans-serif';
const FONT_URDU = `'Noto Nastaliq Urdu', 'Noto Naskh Arabic', system-ui, sans-serif`;
// Canvas brand palette (picture drawing only; no CSS hex is added).
export const PACKAGE_REMINDER_COLORS = Object.freeze({
  purpleFrom: '#2e1065',
  purpleTo: '#5b21b6',
  purple: '#6d28d9',
  purpleSoft: '#f1eafd',
  purpleRing: '#c4b5fd',
  navy: '#14213d',
  greenStrip: '#00a651',
  greenBox: '#e7f7e9',
  greenBorder: '#b7e4c7',
  greenInk: '#14713a',
  easypaisa: '#4caf50',
  bellGold: '#f7b500',
  bellGoldDeep: '#e08a00',
  jazzYellow: '#ffc20e',
  jazzRed: '#e31e24',
  paper: '#ffffff',
  ink: '#111827',
  muted: '#5a6b64',
  hairline: '#d8dee0',
  notePaper: '#dcead2',
  noteGreen: '#2e7d4f',
  skin: '#d9a066'
});

const escapeHtml = (v) => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** 1-tap entry button markup (wired by setupPackageReminder). */
export function packageReminderButtonMarkup(customer, className = 'secondary-button package-reminder-btn') {
  if (!customer || isArchivedCustomer(customer)) return '';
  const id = customer.id == null ? '' : String(customer.id).trim();
  if (!id) return '';
  // The 44px/full-row rule lives on .package-reminder-btn: guarantee
  // that class on every surface, whatever class the caller passed,
  // so the button can never render unstyled/tang on one card type.
  const classes = [...new Set(String(className || '').split(/\s+/).filter(Boolean))];
  if (!classes.includes('package-reminder-btn')) classes.push('package-reminder-btn');
  const who = text(customer.name) || (idText(customer.customerNumber) ? `#${idText(customer.customerNumber)}` : '');
  const month = packageReminderMonthKey();
  const count = packageReminderMonthlyCount(customer, month);
  const total = packageReminderCount(customer);
  const label = (who ? `Package Reminder — ${who}` : 'Package Reminder')
    + ` — is mahine ${count} baar bheja gaya / sent ${count} time${count === 1 ? '' : 's'} this month (${month}), kul ${total} / total ${total}`;
  const badge = packageReminderCountBadgeHtml(customer);
  // Owner correction sits beside the button only once a count
  // exists: tap it to type the right number (0 resets the badge).
  const fix = (count || total) ? `<button type="button" class="package-reminder-count-fix" data-package-reminder-count-fix="${escapeHtml(id)}" aria-label="Package Reminder ginti theek karein / fix the sent count (${count})" title="Ginti theek karein / fix count — 0 = reset">↺</button>` : '';
  return `<button type="button" class="${escapeHtml(classes.join(' '))}" data-package-reminder="${escapeHtml(id)}" aria-label="${escapeHtml(label)}" title="HD Package Reminder picture — single tap WhatsApp share"><span aria-hidden="true">🔔</span> <span class="package-reminder-label">Package Reminder</span>${badge}</button>${fix}`;
}

/**
 * Pure picture model. Settings default through
 * getDigitalPaymentsSettings()/sanitize (?? fallback to the
 * owner-specified defaults), so a blank saved field can never blank
 * the account box. Customer fields are this customer's only.
 */
export function buildPackageReminderModel(customer, { settings = null, amount = 0 } = {}) {
  const resolved = settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : getDigitalPaymentsSettings();
  const fallback = getDigitalPaymentsSettings(null);
  const accountName = text(resolved.packageReminderAccountName) || fallback.packageReminderAccountName;
  const accountNumber = text(resolved.packageReminderAccountNumber) || fallback.packageReminderAccountNumber;
  // Batch28 Due: rakam ek sach — paisa exact rehta hai
  // (1,500.50 tasveer par 1,501 nahi banta), canonical reader
  // comma/Urdu-digit shaklein bhi wohi parhta hai jo Due card.
  const dueCents = Math.max(0, canonicalMoneyCents(amount) ?? 0);
  const due = dueCents / 100;
  const customerLine = [
    idText(customer?.customerNumber) ? `#${idText(customer.customerNumber)}` : '',
    text(customer?.name),
    (text(customer?.packageSpeed) || text(customer?.package) || text(customer?.packageName)).replace(/(\b\d+(?:\.\d+)? ?Mbps\b)(?:\s+\1)+/gi, '$1'),
    due > 0 ? `Due PKR ${due.toLocaleString('en-PK', { minimumFractionDigits: Number.isInteger(due) ? 0 : 2, maximumFractionDigits: 2 })}` : ''
  ].filter(Boolean).join(' · ');
  return {
    accountName,
    accountNumber,
    customerLine,
    filename: `Package-Reminder-${idText(customer?.customerNumber).replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/g, '') || 'customer'}.png`
  };
}

/**
 * Pure layout: model -> draw commands, fixed HD 1080x1620.
 * Every Urdu / account text is a fitText command: the renderer
 * measures and shrinks the font until the whole line fits its
 * maxWidth, so text is never clipped.
 */
export function computePackageReminderLayout(model = {}) {
  model = model && typeof model === 'object' ? model : {};
  const W = PACKAGE_REMINDER_WIDTH;
  const C = PACKAGE_REMINDER_COLORS;
  const pad = 56;
  const cmds = [];
  const push = (c) => cmds.push(c);
  // Thin green strip + purple header (rounded bottom corners).
  push({ type: 'rect', x: 0, y: 0, w: W, h: 12, fill: C.greenStrip });
  push({ type: 'headerBand', x: 0, y: 12, w: W, h: 196, r: 40, from: C.purpleFrom, to: C.purpleTo });
  push({ type: 'fiberMotif', cx: 930, cy: 105, r: 120, stroke: C.paper });
  push({ type: 'text', text: 'SHAHDARA FIBER NETWORK', x: pad, y: 92, font: `700 50px ${FONT_LATIN}`, fill: C.paper, align: 'left', maxWidth: 760 });
  push({ type: 'line', x1: pad, x2: 700, y: 122, stroke: C.purpleRing });
  push({ type: 'text', text: 'PACKAGE REMINDER', x: pad, y: 172, font: `600 36px ${FONT_LATIN}`, fill: '#d9ccff', align: 'left' });
  push({ type: 'text', text: '/', x: 452, y: 172, font: `600 36px ${FONT_LATIN}`, fill: '#d9ccff', align: 'left' });
  push({ type: 'fitText', text: 'ادائیگی کی یاد دہانی', x: 492, y: 182, size: 42, minSize: 28, weight: 600, family: FONT_URDU, fill: '#e6dcff', align: 'left', rtl: true, maxWidth: 320 });
  // Golden bell in a light-purple circle + clock badge (vector).
  push({ type: 'circle', cx: W / 2, cy: 392, r: 122, fill: C.purpleSoft, stroke: C.purpleRing, lineWidth: 16 });
  push({ type: 'bell', cx: W / 2, cy: 392, size: 150, fill: C.bellGold, deep: C.bellGoldDeep });
  push({ type: 'clockBadge', cx: W / 2 + 104, cy: 486, r: 52, fill: C.paper, stroke: C.purple, ink: C.purple });
  // Big navy Nastaliq message, two fit-checked lines.
  PACKAGE_REMINDER_URDU_LINES.forEach((line, i) => {
    push({ type: 'fitText', text: line, x: W / 2, y: 668 + i * 138, size: 72, minSize: 40, weight: 700, family: FONT_URDU, fill: C.navy, align: 'center', rtl: true, maxWidth: W - pad * 2 });
  });
  // This customer's line only (name/package/due), when known.
  if (model.customerLine) {
    push({ type: 'fitText', text: model.customerLine, x: W / 2, y: 902, size: 34, minSize: 22, weight: 600, family: FONT_LATIN, fill: C.muted, align: 'center', maxWidth: W - pad * 2 });
  }
  // Light-green payment box; hand + notes overlap its left edge.
  const greenY = 936;
  push({ type: 'roundRect', x: pad, y: greenY, w: W - pad * 2, h: 292, r: 36, fill: C.greenBox, stroke: C.greenBorder });
  push({ type: 'fitText', text: PACKAGE_REMINDER_PAY_URDU, x: 690, y: greenY + 118, size: 52, minSize: 30, weight: 700, family: FONT_URDU, fill: C.greenInk, align: 'center', rtl: true, maxWidth: 640 });
  push({ type: 'handNotes', x: 8, y: greenY + 6, w: 300, h: 300 });
  // Easypaisa + JazzCash white pills.
  push({ type: 'brandPill', brand: 'easypaisa', x: 356, y: greenY + 176, w: 300, h: 84, fill: C.paper, stroke: C.greenBorder, ink: C.ink, mark: C.easypaisa });
  push({ type: 'brandPill', brand: 'jazzcash', x: 680, y: greenY + 176, w: 300, h: 84, fill: C.paper, stroke: C.hairline, ink: C.ink, mark: C.jazzYellow, mark2: C.jazzRed });
  // Light-purple account box with right accent bar.
  const acctY = 1264;
  push({ type: 'roundRect', x: pad, y: acctY, w: W - pad * 2, h: 252, r: 36, fill: C.purpleSoft, stroke: C.purpleRing });
  push({ type: 'rect', x: W - pad - 12, y: acctY + 24, w: 12, h: 204, fill: C.purple });
  push({ type: 'personIcon', cx: 150, cy: acctY + 66, r: 42, fill: '#e3d7ff', ink: C.purple });
  push({ type: 'text', text: 'Account Name:', x: 216, y: acctY + 80, font: `600 36px ${FONT_LATIN}`, fill: C.purpleFrom, align: 'left' });
  push({ type: 'fitText', text: text(model.accountName), x: 500, y: acctY + 84, size: 58, minSize: 28, weight: 700, family: FONT_LATIN, fill: C.navy, align: 'left', maxWidth: 468 });
  push({ type: 'line', x1: 110, x2: W - pad - 44, y: acctY + 126, stroke: C.purpleRing });
  push({ type: 'walletIcon', cx: 150, cy: acctY + 190, r: 42, fill: '#e3d7ff', ink: C.purple });
  push({ type: 'text', text: 'Account Number:', x: 216, y: acctY + 204, font: `600 36px ${FONT_LATIN}`, fill: C.purpleFrom, align: 'left' });
  push({ type: 'fitText', text: `\u2066${text(model.accountNumber)}\u2069`, x: 548, y: acctY + 208, size: 58, minSize: 28, weight: 700, family: FONT_LATIN, fill: C.navy, align: 'left', maxWidth: 420, ltr: true, nowrap: true });
  // Footer.
  push({ type: 'line', x1: pad, x2: W - pad, y: 1544, stroke: C.hairline });
  push({ type: 'text', text: 'Shahdara Fiber Network · Shukriya!', x: W / 2, y: 1588, font: `500 30px ${FONT_LATIN}`, fill: C.muted, align: 'center' });
  return { width: W, height: PACKAGE_REMINDER_HEIGHT, commands: cmds };
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

/** Execute layout commands on any 2D context (real or stubbed). */
export function renderPackageReminder(ctx, layout) {
  if (!ctx) throw new Error('canvas 2d context unavailable');
  if (!layout || !Array.isArray(layout.commands)) layout = computePackageReminderLayout({});
  const C = PACKAGE_REMINDER_COLORS;
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, layout.width, layout.height);
  for (const c of layout.commands) {
    if (c.type === 'rect') { ctx.fillStyle = c.fill; ctx.fillRect(c.x, c.y, c.w, c.h); }
    else if (c.type === 'headerBand') {
      const g = ctx.createLinearGradient(c.x, c.y, c.x + c.w, c.y + c.h);
      g.addColorStop(0, c.from); g.addColorStop(1, c.to);
      ctx.beginPath();
      ctx.moveTo(c.x, c.y); ctx.lineTo(c.x + c.w, c.y); ctx.lineTo(c.x + c.w, c.y + c.h - c.r);
      ctx.quadraticCurveTo(c.x + c.w, c.y + c.h, c.x + c.w - c.r, c.y + c.h);
      ctx.lineTo(c.x + c.r, c.y + c.h);
      ctx.quadraticCurveTo(c.x, c.y + c.h, c.x, c.y + c.h - c.r);
      ctx.closePath(); ctx.fillStyle = g; ctx.fill();
    } else if (c.type === 'roundRect') {
      roundRectPath(ctx, c.x, c.y, c.w, c.h, c.r);
      ctx.fillStyle = c.fill; ctx.fill();
      if (c.stroke) { ctx.strokeStyle = c.stroke; ctx.lineWidth = 3; ctx.stroke(); }
    } else if (c.type === 'circle') {
      ctx.beginPath(); ctx.arc(c.cx, c.cy, c.r, 0, Math.PI * 2);
      ctx.fillStyle = c.fill; ctx.fill();
      if (c.stroke) { ctx.strokeStyle = c.stroke; ctx.lineWidth = c.lineWidth || 3; ctx.stroke(); }
    } else if (c.type === 'line') {
      ctx.beginPath(); ctx.moveTo(c.x1, c.y); ctx.lineTo(c.x2, c.y);
      ctx.strokeStyle = c.stroke; ctx.lineWidth = 2; ctx.stroke();
    } else if (c.type === 'text') {
      ctx.font = c.font; ctx.fillStyle = c.fill; ctx.textAlign = c.align;
      ctx.direction = c.rtl ? 'rtl' : 'ltr';
      if (c.maxWidth) ctx.fillText(c.text, c.x, c.y, c.maxWidth);
      else ctx.fillText(c.text, c.x, c.y);
      ctx.direction = 'ltr';
    } else if (c.type === 'fitText') {
      // Fit check: shrink until the measured line fits maxWidth —
      // the whole Urdu/account text always shows, never clipped.
      let size = c.size;
      ctx.direction = c.rtl ? 'rtl' : 'ltr';
      ctx.font = `${c.weight} ${size}px ${c.family}`;
      const measure = () => (typeof ctx.measureText === 'function' ? ctx.measureText(c.text).width : 0);
      while (size > c.minSize && measure() > c.maxWidth) {
        size -= 2;
        ctx.font = `${c.weight} ${size}px ${c.family}`;
      }
      ctx.fillStyle = c.fill; ctx.textAlign = c.align;
      // Final guard: even at minSize a very long account/customer
      // line condenses inside maxWidth instead of overflowing the
      // box or running off the canvas edge.
      ctx.fillText(c.text, c.x, c.y, c.maxWidth);
      ctx.direction = 'ltr';
    } else if (c.type === 'fiberMotif') {
      ctx.save(); ctx.strokeStyle = c.stroke; ctx.fillStyle = c.stroke; ctx.globalAlpha = 0.55; ctx.lineWidth = 2;
      for (let i = 0; i < 9; i++) {
        const a = -2.4 + i * 0.34;
        const x2 = c.cx + Math.cos(a) * c.r;
        const y2 = c.cy + Math.sin(a) * c.r * 0.72;
        ctx.beginPath(); ctx.moveTo(c.cx, c.cy);
        ctx.quadraticCurveTo(c.cx + Math.cos(a) * c.r * 0.55, c.cy + Math.sin(a) * c.r * 0.3, x2, y2); ctx.stroke();
        ctx.beginPath(); ctx.arc(x2, y2, 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.beginPath(); ctx.arc(c.cx, c.cy, 7, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (c.type === 'bell') {
      const s = c.size;
      ctx.save(); ctx.translate(c.cx, c.cy);
      // Sound arcs.
      ctx.strokeStyle = c.deep; ctx.lineWidth = 9; ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * s * 0.42, -s * 0.34);
        ctx.quadraticCurveTo(side * s * 0.58, -s * 0.12, side * s * 0.46, s * 0.08);
        ctx.stroke();
      }
      // Dome + skirt.
      const g = ctx.createLinearGradient(0, -s * 0.5, 0, s * 0.42);
      g.addColorStop(0, '#ffd34d'); g.addColorStop(1, c.fill);
      ctx.beginPath();
      ctx.moveTo(-s * 0.38, s * 0.34);
      ctx.quadraticCurveTo(-s * 0.34, s * 0.05, -s * 0.3, -s * 0.12);
      ctx.quadraticCurveTo(-s * 0.26, -s * 0.42, 0, -s * 0.44);
      ctx.quadraticCurveTo(s * 0.26, -s * 0.42, s * 0.3, -s * 0.12);
      ctx.quadraticCurveTo(s * 0.34, s * 0.05, s * 0.38, s * 0.34);
      ctx.quadraticCurveTo(0, s * 0.46, -s * 0.38, s * 0.34);
      ctx.closePath(); ctx.fillStyle = g; ctx.fill();
      ctx.beginPath(); ctx.arc(0, -s * 0.47, s * 0.07, 0, Math.PI * 2); ctx.fillStyle = c.deep; ctx.fill();
      ctx.beginPath(); ctx.arc(0, s * 0.52, s * 0.09, 0, Math.PI * 2); ctx.fillStyle = c.deep; ctx.fill();
      ctx.restore();
    } else if (c.type === 'clockBadge') {
      ctx.beginPath(); ctx.arc(c.cx, c.cy, c.r, 0, Math.PI * 2);
      ctx.fillStyle = c.fill; ctx.fill(); ctx.strokeStyle = c.stroke; ctx.lineWidth = 7; ctx.stroke();
      ctx.fillStyle = c.ink;
      for (let i = 0; i < 12; i += 3) {
        const a = i * Math.PI / 6;
        ctx.beginPath(); ctx.arc(c.cx + Math.sin(a) * c.r * 0.74, c.cy - Math.cos(a) * c.r * 0.74, 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = c.ink; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(c.cx, c.cy); ctx.lineTo(c.cx, c.cy - c.r * 0.55); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(c.cx, c.cy); ctx.lineTo(c.cx + c.r * 0.42, c.cy + c.r * 0.28); ctx.stroke();
    } else if (c.type === 'handNotes') {
      // Fanned 500-rupee notes held from the left edge (vector).
      ctx.save(); ctx.translate(c.x, c.y);
      const note = (angle, dx, dy) => {
        ctx.save(); ctx.translate(dx, dy); ctx.rotate(angle);
        roundRectPath(ctx, 0, 0, 150, 280, 10);
        ctx.fillStyle = C.notePaper; ctx.fill();
        ctx.strokeStyle = C.noteGreen; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = C.noteGreen;
        ctx.beginPath(); ctx.arc(75, 92, 42, 0, Math.PI * 2); ctx.globalAlpha = 0.28; ctx.fill(); ctx.globalAlpha = 1;
        // Portrait silhouette (abstract, no likeness claim).
        ctx.beginPath(); ctx.arc(75, 78, 24, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(75, 128, 34, 22, 0, Math.PI, 0); ctx.fill();
        ctx.font = `700 44px ${FONT_LATIN}`; ctx.textAlign = 'center';
        ctx.fillText('500', 75, 205);
        ctx.font = `600 21px ${FONT_URDU}`; ctx.direction = 'rtl';
        ctx.fillText('پانچ سو روپے', 75, 240);
        ctx.direction = 'ltr';
        ctx.strokeStyle = C.noteGreen; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(16, 36); ctx.lineTo(134, 36); ctx.stroke();
        ctx.restore();
      };
      note(-0.42, 66, 26);
      note(-0.18, 96, 10);
      note(0.08, 128, 16);
      // Hand gripping the fan from the left edge.
      ctx.fillStyle = C.skin;
      ctx.beginPath(); ctx.ellipse(18, 252, 66, 38, -0.25, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(84, 262, 42, 15, 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(108, 238, 30, 12, -0.35, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (c.type === 'brandPill') {
      roundRectPath(ctx, c.x, c.y, c.w, c.h, c.h / 2);
      ctx.fillStyle = c.fill; ctx.fill();
      ctx.strokeStyle = c.stroke; ctx.lineWidth = 3; ctx.stroke();
      const midY = c.y + c.h / 2;
      if (c.brand === 'easypaisa') {
        // Green "e" mark: open ring + cross bar.
        ctx.strokeStyle = c.mark; ctx.lineWidth = 11; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(c.x + 52, midY, 24, Math.PI * 0.25, Math.PI * 1.9); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(c.x + 30, midY - 2); ctx.lineTo(c.x + 76, midY - 2); ctx.stroke();
        ctx.font = `700 40px ${FONT_LATIN}`; ctx.fillStyle = c.ink; ctx.textAlign = 'left';
        ctx.fillText('Easypaisa', c.x + 92, midY + 14);
      } else {
        // JazzCash JC mark: yellow crescent + red crescent, black word.
        ctx.fillStyle = c.mark;
        ctx.beginPath(); ctx.ellipse(c.x + 44, midY, 20, 30, 0, Math.PI * 0.5, Math.PI * 1.5); ctx.fill();
        ctx.fillStyle = c.mark2;
        ctx.beginPath(); ctx.ellipse(c.x + 72, midY, 20, 30, 0, Math.PI * 1.5, Math.PI * 0.5); ctx.fill();
        ctx.font = `700 40px ${FONT_LATIN}`; ctx.fillStyle = c.ink; ctx.textAlign = 'left';
        ctx.fillText('JazzCash', c.x + 104, midY + 14);
      }
    } else if (c.type === 'personIcon') {
      ctx.beginPath(); ctx.arc(c.cx, c.cy, c.r, 0, Math.PI * 2); ctx.fillStyle = c.fill; ctx.fill();
      ctx.fillStyle = c.ink;
      ctx.beginPath(); ctx.arc(c.cx, c.cy - 12, 15, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(c.cx, c.cy + 26, 24, 16, 0, Math.PI, 0); ctx.fill();
    } else if (c.type === 'walletIcon') {
      ctx.beginPath(); ctx.arc(c.cx, c.cy, c.r, 0, Math.PI * 2); ctx.fillStyle = c.fill; ctx.fill();
      roundRectPath(ctx, c.cx - 26, c.cy - 18, 52, 38, 8);
      ctx.fillStyle = c.ink; ctx.fill();
      ctx.fillStyle = c.fill;
      ctx.beginPath(); ctx.arc(c.cx + 14, c.cy + 1, 6, 0, Math.PI * 2); ctx.fill();
    }
  }
}

/** Browser entry: model -> HD PNG { blob, dataUrl, width, height, filename }. */
export async function generatePackageReminderPNG(model, { documentRef = globalThis.document, fonts = globalThis.document?.fonts } = {}) {
  if (!model || typeof model !== 'object') model = buildPackageReminderModel(null);
  const layout = computePackageReminderLayout(model);
  try { await fonts?.load?.(`700 72px 'Noto Nastaliq Urdu'`); await fonts?.ready; } catch { /* fallback stack still renders */ }
  if (!documentRef?.createElement) throw new Error('canvas unavailable');
  const canvas = documentRef.createElement('canvas');
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) throw new Error('canvas 2d context unavailable');
  renderPackageReminder(ctx, layout);
  if (typeof canvas.toBlob !== 'function') throw new Error('canvas PNG blob unavailable');
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, PACKAGE_REMINDER_MIME));
  if (!blob) throw new Error('canvas PNG blob unavailable');
  let dataUrl = '';
  try { dataUrl = canvas.toDataURL(PACKAGE_REMINDER_MIME); } catch { /* blob is still shareable */ }
  return { blob, dataUrl, width: layout.width, height: layout.height, filename: model.filename || 'Package-Reminder.png', canvas };
}

/**
 * Share the PNG via the Android share sheet (WhatsApp) — files only,
 * no url property. Download fallback when share is unavailable.
 * Returns 'shared' | 'downloaded' | 'cancelled'.
 */
export async function shareOrDownloadPackageReminder({ blob, filename } = {}, { navigatorRef = globalThis.navigator, documentRef = globalThis.document, urlRef = globalThis.URL } = {}) {
  if (!blob) return 'error';
  filename = String(filename || 'Package-Reminder.png').replace(/[\\/:*?"<>|]+/g, '-').replace(/^\.+/, '').slice(0, 120) || 'Package-Reminder.png';
  if (!/\.png$/i.test(filename)) filename += '.png';
  let file = null;
  try { file = typeof File === 'function' ? new File([blob], filename, { type: PACKAGE_REMINDER_MIME }) : null; } catch { file = null; }
  let canShareFiles = false;
  try { canShareFiles = Boolean(file && navigatorRef?.canShare?.({ files: [file] })); } catch { canShareFiles = false; }
  if (file && canShareFiles && typeof navigatorRef.share === 'function') {
    try {
      await navigatorRef.share({ files: [file], title: 'Package Reminder' });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
      // fall through to download
    }
  }
  let href = '';
  try {
    href = urlRef.createObjectURL(blob);
    const a = documentRef.createElement('a');
    a.href = href; a.download = filename;
    (documentRef.body || documentRef.documentElement).appendChild(a);
    a.click(); a.remove?.();
  } catch {
    if (href) { try { urlRef.revokeObjectURL(href); } catch { /* already gone */ } }
    return 'error';
  }
  setTimeout(() => { try { urlRef.revokeObjectURL(href); } catch { /* already gone */ } }, 4000);
  return 'downloaded';
}

const BUTTON_CSS = `
.package-reminder-row{display:flex;gap:6px;align-items:stretch}
.package-reminder-btn{position:relative;flex:1 1 auto;min-width:0;box-sizing:border-box;min-height:44px;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:8px 12px;border-radius:12px;border:1px solid var(--qc-purple-border,var(--border-color));background:var(--qc-purple-bg,var(--surface-muted));color:var(--qc-purple-text,var(--text-main));font-family:inherit;font-weight:700;font-size:.9rem;cursor:pointer;white-space:nowrap}
.package-reminder-label{min-width:0;overflow:hidden;text-overflow:ellipsis}
.reminder-count-badge{flex:0 0 auto;min-width:22px;height:22px;box-sizing:border-box;padding:0 6px;display:inline-flex;align-items:center;justify-content:center;border-radius:999px;border:1px solid currentColor;font-size:.78rem;font-weight:800;line-height:1;pointer-events:none}
.reminder-count-badge--zero{background:#e2e8f0;color:#475569}.reminder-count-badge--one{background:#ede9fe;color:#6d28d9}.reminder-count-badge--two{background:#fef3c7;color:#92400e}.reminder-count-badge--many{background:#fee2e2;color:#991b1b}
@media(prefers-color-scheme:dark){.reminder-count-badge{border-color:rgba(255,255,255,.65)}}
@media(forced-colors:active){.reminder-count-badge{forced-color-adjust:none;border:1px solid CanvasText}}
@media print{.reminder-count-badge{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
@media(prefers-reduced-motion:reduce){.reminder-count-badge{transition:none;animation:none}}
.reminder-btn-label{min-width:0;overflow:hidden;text-overflow:ellipsis}
.package-reminder-count{position:absolute;top:-8px;inset-inline-end:-6px;min-width:22px;height:22px;box-sizing:border-box;padding:0 6px;display:inline-flex;align-items:center;justify-content:center;border-radius:999px;border:2px solid var(--surface-main,var(--surface-muted));background:var(--qc-purple-text,var(--text-main));color:var(--surface-main,var(--surface-muted));font-size:.78rem;font-weight:800;line-height:1;pointer-events:none}
.package-reminder-count-fix{flex:0 0 44px;min-height:44px;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;border-radius:12px;border:1px solid var(--qc-purple-border,var(--border-color));background:var(--qc-purple-bg,var(--surface-muted));color:var(--qc-purple-text,var(--text-main));font-family:inherit;font-size:1.05rem;font-weight:700;cursor:pointer}
.package-reminder-btn:focus-visible,.package-reminder-count-fix:focus-visible{outline:2px solid var(--qc-purple-text,var(--text-main));outline-offset:2px}
.package-reminder-btn:disabled{opacity:.6;cursor:wait}
`;

/**
 * Wire single-tap delegation for [data-package-reminder] buttons
 * (Quick Collect + Dues List cards): tap -> HD picture -> share
 * sheet, no modal in between. Host callbacks: getState(),
 * onToast(msg), dueAmount(state, customer) optional.
 */
// Keep every surface's badge (Quick Collect, Dues/Top Defaulters,
// Customers) showing the same count without waiting for re-render.
function syncPackageReminderBadges(customer) {
  if (typeof document === 'undefined' || !customer) return;
  const month = packageReminderMonthKey();
  const count = packageReminderMonthlyCount(customer, month);
  const total = packageReminderCount(customer);
  const tone = count === 0 ? 'zero' : count === 1 ? 'one' : count === 2 ? 'two' : 'many';
  const id = String(customer.id ?? '');
  document.querySelectorAll?.('[data-package-reminder]').forEach((btn) => {
    if (btn.dataset?.packageReminder !== id) return;
    let badge = btn.querySelector?.('.reminder-count-badge');
    if (!badge) { badge = document.createElement('span'); btn.appendChild(badge); }
    badge.className = `reminder-count-badge reminder-count-badge--${tone}`;
    badge.textContent = String(count);
    badge.setAttribute?.('data-reminder-kind', 'package');
    badge.setAttribute?.('data-reminder-month', month);
    badge.setAttribute?.('data-reminder-count', String(count));
    badge.setAttribute?.('data-package-reminder-count', String(count));
    badge.setAttribute?.('aria-hidden', 'true');
  });
  if (!count && !total) document.querySelectorAll?.('[data-package-reminder-count-fix]').forEach((f) => { if (f.dataset?.packageReminderCountFix === id) f.remove?.(); });
}
let packageReminderWired = false;
let packageReminderActiveSend = null;
let packageReminderActiveFix = null;
const packageReminderInFlight = new Set();
export function setupPackageReminder({ getState, onToast, dueAmount, onPersist, onAfterChange } = {}) {
  if (typeof document === 'undefined') return null;
  const toast = (msg) => { try { onToast?.(msg); } catch { /* host toast must not break the share flow */ } };
  if (!document.getElementById('packageReminderStyles')) {
    const style = document.createElement('style');
    style.id = 'packageReminderStyles';
    style.textContent = BUTTON_CSS;
    document.head.appendChild(style);
  }
  const inFlight = packageReminderInFlight;
  const send = async (customerId, btn) => {
    const key = String(customerId ?? '');
    if (!key || inFlight.has(key)) return 'busy';
    inFlight.add(key);
    if (btn) { btn.disabled = true; btn.setAttribute?.('aria-busy', 'true'); }
    try {
      const state = typeof getState === 'function' ? getState() : null;
      const customer = Array.isArray(state?.customers)
        ? state.customers.find((c) => String(c.id) === key) : null;
      if (!customer || isArchivedCustomer(customer)) { toast('Customer not found.'); return 'missing'; }
      const amount = typeof dueAmount === 'function' ? dueAmount(state, customer) : 0;
      const model = buildPackageReminderModel(customer, { amount });
      const png = await generatePackageReminderPNG(model);
      const result = await shareOrDownloadPackageReminder(png);
      // Counter (owner 2026-12-19): a completed send counts +1 and
      // the badge updates at once; cancel/error never counts. This
      // is the Package counter only — Bill Reminder count untouched.
      let sentCount = packageReminderCount(customer);
      if (result === 'shared' || result === 'downloaded') {
        const updated = recordPackageReminderSent(customer);
        sentCount = packageReminderCount(updated);
        try { onPersist?.(updated); } catch { /* host persist must not break the share flow */ }
        syncPackageReminderBadges(updated);
        try { onAfterChange?.(updated); } catch { /* re-render is host-side */ }
      }
      toast(result === 'shared' ? `Package Reminder shared. (${sentCount} baar bheja gaya)`
        : result === 'cancelled' ? 'Share cancelled.'
        : result === 'error' ? 'Could not generate the Package Reminder image.'
        : `Package Reminder image downloaded. (${sentCount} baar bheja gaya)`);
      return result;
    } catch {
      toast('Could not generate the Package Reminder image.');
      return 'error';
    } finally {
      inFlight.delete(key);
      if (btn) { btn.disabled = false; btn.removeAttribute?.('aria-busy'); }
    }
  };
  // Wire delegation once: a second setup call must not stack a
  // second listener and double-share on a single tap.
  // Owner correction: type the right count (0 resets). Kept on the
  // active handler so a re-setup never stacks a second prompt.
  const fixCount = (customerId) => {
    const state = typeof getState === 'function' ? getState() : null;
    const customer = Array.isArray(state?.customers)
      ? state.customers.find((c) => String(c.id) === String(customerId ?? '')) : null;
    if (!customer || isArchivedCustomer(customer)) { toast('Customer not found.'); return 'missing'; }
    const current = packageReminderCount(customer);
    const typed = typeof window !== 'undefined' && typeof window.prompt === 'function'
      ? window.prompt(`Package Reminder kitni baar bheja gaya? / How many times sent? (0 = reset)`, String(current))
      : null;
    if (typed === null) return 'cancelled';
    const updated = setPackageReminderCount(customer, typed);
    if (!updated) { toast('Ginti sirf number likhein / type a whole number.'); return 'invalid'; }
    try { onPersist?.(updated); } catch { /* host persist must not break correction */ }
    syncPackageReminderBadges(updated);
    try { onAfterChange?.(updated); } catch { /* re-render is host-side */ }
    toast(packageReminderCount(updated)
      ? `Package Reminder ginti ${packageReminderCount(updated)} kar di.`
      : 'Package Reminder ginti reset kar di.');
    return 'fixed';
  };
  packageReminderActiveSend = send;
  packageReminderActiveFix = fixCount;
  if (!packageReminderWired) {
    packageReminderWired = true;
    document.addEventListener('click', (event) => {
      const fixBtn = event.target.closest?.('[data-package-reminder-count-fix]');
      if (fixBtn && !fixBtn.disabled) { event.preventDefault(); packageReminderActiveFix?.(fixBtn.dataset.packageReminderCountFix); return; }
      const btn = event.target.closest?.('[data-package-reminder]');
      if (btn && !btn.disabled) { event.preventDefault(); packageReminderActiveSend?.(btn.dataset.packageReminder, btn); }
    });
  }
  return { send, fixCount };
}
