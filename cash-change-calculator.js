// Plan 432 — Quick Collect cash change calculator.
//
// The street reality: a customer hands over a large note and the
// operator works the change out in their head, so change is sometimes
// wrong and the till is short at the end of the day. This module is
// the calculator only: cash received minus the payment amount, shown
// in plain words and figures, live as the cash figure is typed.
//
// What already exists, and what this plan does NOT rebuild: the
// loose-change chips tender a round amount and keep the excess as
// advance credit — they never show change due as cash to hand back.
// The quick amount buttons fill the amount field. The dues default
// fills the amount field with the full dues. None of them computes
// change due, so this module adds only the missing piece: the change
// arithmetic and the line text.
//
// Calculates ONLY. It posts nothing, reserves nothing, and changes no
// bill, payment, or customer record by itself. It keeps no store: the
// figures come from the two fields on the form, and the answer is
// computed fresh on every render. Cash below the amount never shows
// a negative change: the line says plainly how much more is needed.
// The line text carries only the module's own fixed words and figures
// the module itself formatted from parsed numbers, so raw typed text
// never reaches any markup.

// PKR amounts use the app's min-0 decimals: whole rupees print with
// no decimals, a paisa figure prints only the decimals it has.
// Only a real, finite, non-negative, safely-representable cent
// figure prints; a boolean, null, blank, array, negative, or
// overflow figure is not an amount and prints as ''.
export function formatCashChangeAmount(cents) {
  if (typeof cents !== 'number' || !Number.isFinite(cents) || cents < 0) return '';
  // Money moves in whole paisa: a fraction of a cent prints nothing
  // instead of a rounded figure the till never held.
  if (!Number.isInteger(cents)) return '';
  if (cents > Number.MAX_SAFE_INTEGER) return '';
  return `PKR ${(cents / 100).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

// Urdu (۰-۹) and Arabic-Indic (٠-٩) digits, the Arabic decimal
// separator, and the Arabic thousands separator read as their
// ASCII equivalents, so a figure typed on an Urdu keyboard works.
function asciiDigits(text) {
  return text
    .normalize('NFKC')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\u00ad\u0640]/g, '')
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/٫/g, '.')
    .replace(/٬/g, ',');
}

// A typed figure is usable only as a plain decimal: digits with
// optional proper comma grouping and an optional fraction. Hex,
// binary, octal, exponent, array, boolean, null, blank, and
// non-numeric input are "not a number", never zero and never a
// different number — a missing figure must never read as no cash
// or as a free payment (the defensive rule the dues default pins).
// The fraction converts exactly (half-up at the third decimal),
// and a figure whose cents exceed the safe-integer range is
// refused instead of being rounded into a wrong amount.
export function cashChangeFigureCents(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) return null;
    value = String(value);
  }
  if (typeof value !== 'string') return null;
  const text = asciiDigits(value).trim().replace(/\s/g, '');
  // Proper grouping in either system the operator may type: western
  // thousands (1,000,000) or lakh grouping (10,00,000). A grouping
  // that is neither is still not a plain typed figure.
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3}|\d+)(?:\.\d*)?$|^\.\d+$/.test(text)) return null;
  const plain = text.replace(/,/g, '');
  const dot = plain.indexOf('.');
  // Leading zeros name nothing: a long zero-padded figure is still
  // the small figure after them, never an overflow refusal.
  const whole = (dot === -1 ? plain : plain.slice(0, dot) || '0').replace(/^0+(?=\d)/, '');
  const fraction = dot === -1 ? '' : plain.slice(dot + 1);
  if (whole.length > 14) return null;
  let cents = Number(whole) * 100 + Number((fraction + '00').slice(0, 2));
  if (fraction.length > 2 && fraction[2] >= '5') cents += 1;
  if (!Number.isSafeInteger(cents)) return null;
  return cents;
}

// Change due in cents: cash received minus the payment amount. Null
// when either figure is not usable, when there is no payment amount
// to compare against, or when the cash falls short — a shortfall is
// not a negative change, so it is never returned here.
export function cashChangeCents(cashReceived, paymentAmount) {
  const cash = cashChangeFigureCents(cashReceived);
  const amount = cashChangeFigureCents(paymentAmount);
  if (cash === null || amount === null || amount <= 0) return null;
  if (cash < amount) return null;
  return cash - amount;
}

// How much more cash is needed, in cents: the payment amount minus
// the cash received. Null when either figure is not usable, when
// there is no payment amount, or when the cash already covers it.
export function cashChangeShortfallCents(cashReceived, paymentAmount) {
  const cash = cashChangeFigureCents(cashReceived);
  const amount = cashChangeFigureCents(paymentAmount);
  if (cash === null || amount === null || amount <= 0) return null;
  if (cash >= amount) return null;
  return amount - cash;
}

// The line the operator reads, in plain words and figures: the change
// due, the exact-amount confirmation, or how much more cash is
// needed. '' while either figure is missing — the line stays hidden
// until there is something to show.
export function cashChangeLineText(cashReceived, paymentAmount) {
  const cash = cashChangeFigureCents(cashReceived);
  const amount = cashChangeFigureCents(paymentAmount);
  if (cash === null || amount === null || amount <= 0) return '';
  if (cash === amount) return 'Exact amount — no change due';
  if (cash > amount) return `Change due: ${formatCashChangeAmount(cash - amount)}`;
  return `Not enough cash — ${formatCashChangeAmount(amount - cash)} more needed`;
}

// The line as markup, or '' when there is nothing to show. The text
// holds only the module's own fixed words and its own formatted
// figures, never raw typed text.
export function cashChangeLineHtml(cashReceived, paymentAmount) {
  const line = cashChangeLineText(cashReceived, paymentAmount);
  if (line === '') return '';
  return `<p class="chc-change-line">${line}</p>`;
}
