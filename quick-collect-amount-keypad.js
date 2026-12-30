// Plan 442 — Quick Collect on-screen numeric keypad for the amount:
// the phone's own keyboard is small and easy to mistype on, and it
// covers half the screen, so the amount field gets big one-thumb
// keys instead. The keypad enters digits only: every digit key
// appends exactly its digit to the whole-rupee figure, backspace
// drops the last digit, and clear empties the field. It posts
// nothing and changes no bill, payment, or customer record — the
// caller writes the returned figure into the amount field and the
// ordinary form submit records it, exactly like a typed amount.
// A figure is read as its whole-rupee digit string: a paisa tail
// is dropped, never rounded up and never guessed, and a missing or
// unusable figure reads as no digits at all. Batch28 QC1: a figure
// that still CARRIES its paisa tail (a chip / prefill wrote
// 2000.00) is never edited in one blind step — the first keypress
// only clears the tail (2000.00 + backspace = 2000, never 200;
// 1500.50 + 0 = 1500, never 15000), and the next keypress edits
// the whole-rupee figure the operator now sees.
export const AMOUNT_KEYPAD_KEYS = Object.freeze([
  '1', '2', '3',
  '4', '5', '6',
  '7', '8', '9',
  'clear', '0', 'backspace',
]);

export const AMOUNT_KEYPAD_CLEAR_KEY = 'clear';

export const AMOUNT_KEYPAD_BACKSPACE_KEY = 'backspace';

// Urdu, Arabic-Indic and fullwidth digits read as the same figure
// as ASCII digits, wherever they arrive from.
function foldKeypadDigits(text) {
  return text
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.codePointAt(0) % 16))
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.codePointAt(0) - 0x0966))
    .replace(/[\u09E6-\u09EF]/g, (ch) => String(ch.codePointAt(0) - 0x09E6))
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.codePointAt(0) - 0xFF10));
}
function canonicalDigitKey(key) {
  if (typeof key !== 'string') return '';
  // Invisible joiner/bidi marks ride along on a pasted digit and
  // name nothing; compatibility spellings (superscript, fullwidth)
  // fold to the plain digit before the check.
  const folded = foldKeypadDigits(key.normalize('NFKC')
    .replace(/[\u00AD\u061C\u0640\u200B-\u200F\u202A-\u202E\u2060\u20E3\uFE0F\uFEFF]/g, '')).trim();
  return /^[0-9]$/.test(folded) ? folded : '';
}
// Clear and backspace arrive under variant spellings from some
// keyboards and wirings; they are the same two keys.
function canonicalControlKey(key) {
  if (typeof key !== 'string') return '';
  const cleaned = key.normalize('NFKC')
    .replace(/[\u00AD\u061C\u0640\u200B-\u200F\u202A-\u202E\u2060\u20E3\uFE0F\uFEFF]/g, '').trim()
    // Arabic kaf/yeh/heh spellings of the Urdu keys are the same
    // keys, and a ؟/۔ tail names nothing either.
    .replace(/\u0643/g, '\u06A9').replace(/\u064A/g, '\u06CC').replace(/\u0647/g, '\u06C1')
    .replace(/[!.,:،۔؟?]+$/, '');
  // Urdu صاف / واپس and the DEL / arrow spellings are the same two
  // keys; a capitalised English word stays an unknown key (pinned).
  // The spoken Urdu phrases صاف کریں (clear it), مٹائیں / حذف (erase)
  // and پیچھے (back) are the same two keys.
  if (cleaned === 'clear' || cleaned === 'C' || cleaned === 'صاف' || cleaned === 'صاف کریں'
    || cleaned === 'سب صاف کریں' || cleaned === 'سب صاف' || cleaned === 'صاف کرو'
    || cleaned === 'clear all' || cleaned === 'all clear' || cleaned === 'صاف کر دیں') return AMOUNT_KEYPAD_CLEAR_KEY;
  if (cleaned === 'backspace' || cleaned === '\u232B' || cleaned === '\u2326'
    || cleaned === 'DEL' || cleaned === 'delete' || cleaned === '\u2190' || cleaned === 'واپس'
    || cleaned === 'مٹائیں' || cleaned === 'حذف' || cleaned === 'پیچھے'
    || cleaned === 'واپس جائیں' || cleaned === 'حذف کریں' || cleaned === 'مٹاؤ'
    || cleaned === 'پیچھے جائیں' || cleaned === 'حذف کرو'
    || cleaned === 'erase' || cleaned === 'back' || cleaned === 'مٹا دیں' || cleaned === 'واپس کریں'
    || cleaned === '\u27F5' || cleaned === '\u2421' || cleaned === '\u2408') {
    return AMOUNT_KEYPAD_BACKSPACE_KEY;
  }
  return '';
}

/** True only for a single digit character, '0' through '9'
 *  (Urdu and fullwidth spellings of the digit count). */
export function amountKeypadIsDigit(key) {
  return canonicalDigitKey(key) !== '';
}

/**
 * The whole-rupee digit string of a field value: the digits before
 * any decimal point, with separators stripped. A paisa tail is
 * dropped, never rounded; a missing, empty, or boolean figure is
 * not a number and reads as no digits at all.
 */
export const AMOUNT_KEYPAD_MAX_DIGITS = 9;
export function amountKeypadDigitsOf(value) {
  // Only a real figure counts: an array or object carrying digits
  // is not an amount the operator typed.
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  if (typeof value === 'number' && !Number.isFinite(value)) return '';
  // Urdu / Arabic-Indic / fullwidth digits from an Urdu keyboard
  // read as the same figure, and an exponent tail is never glued
  // onto the digits. A leading minus stays a stripped separator
  // (pinned: the keypad reads the magnitude of a reversal figure).
  // A hex/binary/octal spelling is not a rupee figure at all, and
  // the Arabic decimal separator drops its paisa tail exactly like
  // a dot, instead of gluing the paisa onto the rupees.
  // A number so large it prints in exponent form names no figure
  // the keypad can read; its first digit is not the amount.
  if (typeof value === 'number' && /[eE]/.test(String(value))) return '';
  const ascii = foldKeypadDigits(String(value).normalize('NFKC'))
    .replace(/\u066C/g, ',').replace(/\u066B/g, '.');
  const trimmed = ascii.replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    .replace(/[\u00AD\u061C\u0640\u200B-\u200F\u202A-\u202E\u2060\u20E3\uFE0F\uFEFF]/g, '').trim()
    .replace(/^(?:pkr|rs\.?|rupees?|روپے|روپیہ|روپيہ|روپيه)\s*(?:\/-)?\s*:?\s*/i, '')
    // A currency tail may carry its colon, its Urdu full stop, or
    // the /- mark after the currency word; all name the same tail.
    .replace(/\s*(?:pkr|rs\.?|rupees?|روپے|روپیہ|روپيہ|روپيه)\s*(?:\/-)?\s*[:۔.]?\s*$/i, '')
    .replace(/\s*\/-\s*[:۔.]?\s*$/, '');
  // A lakh / hazar word figure is the same money in words:
  // 1.5 lakh, ۲ لاکھ and 2 ہزار read whole, paisa tail dropped.
  const wordFigure = /^([-+]?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d{1,3}(?: \d{3})+|\d{1,2}(?: \d{2})* \d{3}|\d+)(?:\.\d+)?)\s*(lakhs?|لاکھ|لاكھ|thousands?|ہزار|هزار|hundreds?|سو)$/i.exec(trimmed);
  // ڈیڑھ (one and a half), ڈھائی (two and a half) and آدھا (half)
  // before سو/ہزار/لاکھ are the same spoken figures.
  const derhFigure = /^(ڈیڑھ|ڈھائی|آدھا)\s*(lakhs?|لاکھ|لاكھ|thousands?|ہزار|هزار|hundreds?|سو)$/i.exec(trimmed);
  if (wordFigure || derhFigure) {
    const unit = wordFigure ? wordFigure[2] : derhFigure[2];
    const multiplier = /lakhs?|لاکھ|لاكھ/i.test(unit) ? 100000
      : /thousands?|ہزار|هزار/i.test(unit) ? 1000 : 100;
    const baseFigure = derhFigure ? (derhFigure[1] === 'ڈھائی' ? 2.5 : derhFigure[1] === 'آدھا' ? 0.5 : 1.5)
      : Math.abs(Number(wordFigure[1].replace(/[, ]/g, '')));
    const wholeRupees = Math.trunc(baseFigure * multiplier);
    return Number.isFinite(wholeRupees)
      ? String(wholeRupees).slice(0, AMOUNT_KEYPAD_MAX_DIGITS) : '';
  }
  if (/^[-+]?0[xXbBoO]/.test(trimmed)) return '';
  // A typed exponent tail is dropped whole, never glued (pinned).
  const noExponent = trimmed.replace(/([0-9])[eE][-+]?[0-9]+$/, '$1');
  // Letters, an underscore code-literal grouping, or a second
  // signed/slashed figure glued to the first name no single
  // amount: their digits are never merged into one figure.
  // Any remaining letter — Urdu نامعلوم riding on a figure as much
  // as Latin — names no single amount; only the currency words
  // stripped above may ride on a figure.
  if (/[\p{L}_]/u.test(noExponent)) return '';
  // A second decimal point is a damaged figure, never a paisa tail
  // to drop twice.
  if ((noExponent.match(/\./g) || []).length > 1) return '';
  if (/[-+/]/.test(noExponent.slice(1))) return '';
  // A clock or percent spelling is not an amount: its digits are
  // never merged into one figure.
  if (/[:%]/.test(noExponent)) return '';
  const whole = noExponent.split(/[.eE]/)[0];
  // Grouping must be a real western or lakh grouping; a damaged
  // grouping names no figure instead of merging its digits.
  const grouped = whole.trim().replace(/^[-+]/, '');
  if (grouped.includes(',')
    && !/^\d{1,3}(,\d{3})+$/.test(grouped)
    && !/^\d{1,2}(,\d{2})*,\d{3}$/.test(grouped)) return '';
  // Space grouping is grouping too: 1 500 and 1 50 000 read, a
  // damaged 1 50 0 never merges its digits.
  if (grouped.includes(' ')
    && !/^\d{1,3}( \d{3})+$/.test(grouped)
    && !/^\d{1,2}( \d{2})* \d{3}$/.test(grouped)) return '';
  return whole.replace(/\D/g, '').slice(0, AMOUNT_KEYPAD_MAX_DIGITS);
}

/**
 * Batch28 QC1: true only when the field still carries a plain
 * figure's paisa tail — 2000.00, 1500.50, 1,500.50, the Arabic
 * decimal separator spelling — so the first keypress can clear
 * exactly that tail and nothing else. A word figure (1.5 lakh), an
 * exponent spelling, or a figure the digit reader refuses carries
 * no tail here: those keep their pinned reading, never a guess.
 */
export function amountKeypadHasDecimalTail(value) {
  if (!amountKeypadDigitsOf(value)) return false;
  const ascii = foldKeypadDigits(String(value).normalize('NFKC'))
    .replace(/\u066C/g, ',').replace(/\u066B/g, '.');
  const trimmed = ascii.replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    .replace(/[\u00AD\u061C\u0640\u200B-\u200F\u202A-\u202E\u2060\u20E3\uFE0F\uFEFF]/g, '').trim()
    .replace(/^(?:pkr|rs\.?|rupees?|روپے|روپیہ|روپيہ|روپيه)\s*(?:\/-)?\s*:?\s*/i, '')
    .replace(/\s*(?:pkr|rs\.?|rupees?|روپے|روپیہ|روپيہ|روپيه)\s*(?:\/-)?\s*[:۔.]?\s*$/i, '')
    .replace(/\s*\/-\s*[:۔.]?\s*$/, '');
  return /^[-+]?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d{1,3}(?: \d{3})+|\d{1,2}(?: \d{2})* \d{3}|\d+)\.\d*$/.test(trimmed);
}

/**
 * The digit string with one digit appended. A key that is not a
 * digit leaves the figure as it is (normalised to its digit
 * string); it never invents a digit. Batch28 QC1: on a figure
 * still carrying its paisa tail the press only clears the tail —
 * the digit is NOT glued onto the rupees (1500.50 + 0 = 1500,
 * never 15000); the next press appends as usual.
 */
export function amountKeypadAppendDigit(current, digit) {
  const digits = amountKeypadDigitsOf(current);
  if (amountKeypadHasDecimalTail(current)) return digits;
  const canonical = canonicalDigitKey(digit);
  if (!canonical) return digits;
  if (digits.length >= AMOUNT_KEYPAD_MAX_DIGITS) return digits;
  return digits + canonical;
}

/**
 * The digit string with its last digit dropped; empty stays empty.
 * Batch28 QC1: on a figure still carrying its paisa tail the press
 * only clears the tail — 2000.00 + backspace = 2000, never 200;
 * the next press drops a rupee digit as usual.
 */
export function amountKeypadBackspace(current) {
  const digits = amountKeypadDigitsOf(current);
  if (amountKeypadHasDecimalTail(current)) return digits;
  return digits.slice(0, -1);
}

/** The digit string cleared: no figure at all. */
export function amountKeypadClear() {
  return '';
}

/**
 * One key press applied to the current figure: a digit appends,
 * backspace drops the last digit, clear empties the field, and any
 * other key leaves the figure exactly as it is. On a figure still
 * carrying its paisa tail, a digit or backspace press only clears
 * the tail first (Batch28 QC1 — both keypads share this seam).
 */
export function amountKeypadApplyKey(current, key) {
  const control = canonicalControlKey(key);
  if (control === AMOUNT_KEYPAD_CLEAR_KEY) return amountKeypadClear();
  if (control === AMOUNT_KEYPAD_BACKSPACE_KEY) return amountKeypadBackspace(current);
  return amountKeypadAppendDigit(current, key);
}

/** The label printed on a key: the digit itself, 'C' to clear, the
 *  backspace mark, or '' for a key the keypad does not carry. */
export function amountKeypadLabel(key) {
  const control = canonicalControlKey(key);
  if (control === AMOUNT_KEYPAD_BACKSPACE_KEY) return '⌫';
  if (control === AMOUNT_KEYPAD_CLEAR_KEY) return 'C';
  return canonicalDigitKey(key);
}

/**
 * The keypad's buttons, in reading order — three columns of digits,
 * then clear, zero, and backspace. Each button carries its key in
 * `data-kpd-key` and is a plain button, never a submit: pressing
 * one can only change the amount field, never post a payment.
 * QC Modal Fix: each key carries its kind class (digit / clear /
 * backspace) so the one screen can style them apart — digits as
 * elevated tactile keys, C rose, backspace slate — while the keys
 * themselves stay exactly the same.
 */
export function amountKeypadHtml() {
  return AMOUNT_KEYPAD_KEYS.map((key) => {
    const label = amountKeypadLabel(key);
    const spoken = key === AMOUNT_KEYPAD_BACKSPACE_KEY
      ? 'backspace'
      : key === AMOUNT_KEYPAD_CLEAR_KEY
        ? 'clear'
        : key;
    const kind = key === AMOUNT_KEYPAD_BACKSPACE_KEY
      ? 'kpd-key--backspace'
      : key === AMOUNT_KEYPAD_CLEAR_KEY
        ? 'kpd-key--clear'
        : 'kpd-key--digit';
    return `<button type="button" class="kpd-key ${kind}" data-kpd-key="${key}" aria-label="Amount key ${spoken}">${label}</button>`;
  }).join('');
}
