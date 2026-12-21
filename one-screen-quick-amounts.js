// Plan 430 — quick amount buttons for the one-screen payment flow:
// one row of three buttons under the one screen's amount field —
// full dues, half dues, package price. Each button fills the amount
// field with the figure it names and nothing else: tapping never
// posts the payment, and the filled amount stays freely editable
// afterwards, exactly as if it had been typed. The row only fills;
// it never changes any bill, payment, or customer record by itself.
//
// The normal entry form already carries its own row of quick chips,
// including the same three figures. The one screen has no row at
// all, so this module is only the one screen's row — it does not
// rebuild the entry form's chips, and it never touches them.
//
// Figures come from the caller, never from storage, the page, the
// clock, or the network: the full dues are the amount default the
// one screen already fills the field with, and the package price is
// the customer's own package price when it is known. A button whose
// figure cannot be known shows plain words and fills nothing — it
// never guesses a figure. Half dues are half the full dues, rounded
// to whole rupees — the same shared rule the entry form's Full and
// 50% chips follow (Plan 521): all three surfaces fill from the
// Plan 429 full-dues default, and when half the dues work out to
// nothing every surface fills nothing instead of guessing a figure.
//
// Money is rupees throughout, PKR only, never converted. Inputs
// are never mutated.

// Typed figures arrive from whichever keyboard the operator last
// used: Urdu digits (U+06F0..), Arabic-Indic digits (U+0660..) and
// full-width digits all name the same rupees as ASCII digits, and
// the Urdu decimal separator (U+066B) is the same dot. Invisible
// joiner/space characters ride along on pasted figures and name
// nothing, so they are dropped. Grouping commas and inner spaces
// stay rejected exactly as before: a grouped figure is not the
// plain typed amount these helpers read.
function foldTypedDigits(text) {
  return text
    .normalize('NFKC')
    .replace(/[\u200b-\u200d\ufeff\u202a-\u202e\u2066-\u2069\u200e\u200f\u0640\u00ad]/g, '')
    .replace(/\u066c/g, '')
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0966-\u096f]/g, (ch) => String(ch.charCodeAt(0) - 0x0966))
    .replace(/([0-9])\ufe0f?\u20e3/g, '$1')
    .replace(/\u066b/g, '.');
}

// A usable rupee figure: a finite number greater than zero, or a
// plain typed decimal string naming one. Anything else is "not a
// number", never a figure: null, undefined, blank, boolean, and
// every object shape (an array wrapping a figure, a date whose
// timestamp is a huge positive number, a symbol that would throw
// on conversion) resolve to null instead of filling the field.
// Hex, exponent and signed strings are not plain typed amounts
// either, so they never fill a figure they do not name.
// A figure a button may fill is exact to the paisa: a sub-paisa
// fraction fills nothing instead of naming rupees no bill carries.
function usableRupees(amount) {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const cents = amount * 100;
  if (Math.abs(cents - Math.round(cents)) > 1e-6) return null;
  return amount;
}

function finitePositiveRupees(value) {
  if (typeof value === 'number') return usableRupees(value);
  if (typeof value !== 'string') return null;
  let text = foldTypedDigits(value).trim();
  text = text.replace(/^(?:rs\.?|pkr|\u0631\u0648\u067e\u06d2)\s*:?\s*/i, '')
    .replace(/\s*(?:rs\.?|pkr|\u0631\u0648\u067e\u06d2)$/i, '')
    .replace(/\s*\/-$/, '').trim();
  const word = text.match(/^(\d+(?:\.\d*)?|\.\d+)\s+(lakh|lac|hazar|\u0644\u0627\u06a9\u06be|\u06c1\u0632\u0627\u0631)$/i);
  if (word) {
    const mult = /^(lakh|lac|\u0644\u0627\u06a9\u06be)$/i.test(word[2]) ? 100000 : 1000;
    return usableRupees(Number(word[1]) * mult);
  }
  if (/^\d{1,3}(?: \d{2,3})+$/.test(text)) {
    const groups = text.split(' ');
    if (groups[groups.length - 1].length !== 3) return null;
    text = groups.join('');
  }
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
  return usableRupees(Number(text));
}

// A cents field is read separately: a damaged rupees field never
// hides a valid stored cents figure, and the two never mix.
function finitePositiveCents(value) {
  const cents = typeof value === 'string' && /^\d+$/.test(foldTypedDigits(value).trim())
    ? Number(foldTypedDigits(value).trim())
    : value;
  if (typeof cents !== 'number' || !Number.isFinite(cents) || cents <= 0) return null;
  return usableRupees(cents / 100);
}

// A damaged record whose field read throws is a missing figure, never
// a crash that takes the whole row down with it.
function safeFigureGet(object, key) {
  try {
    return object?.[key];
  } catch {
    return undefined;
  }
}

function formatRupees(amount) {
  return amount.toLocaleString('en-PK');
}

// The figure a button carries for the tap handler, as plain decimal
// digits: a very large whole figure must not shrink into exponent
// text ("1e+21") that no longer reads as the rupees on the label.
function plainAmountText(amount) {
  if (Number.isInteger(amount)) return BigInt(amount).toString();
  const text = String(amount);
  if (!/[eE]/.test(text)) return text;
  return amount.toFixed(20).replace(/0+$/, '').replace(/\.$/, '');
}

function buttonLabel(words, amount) {
  return amount === null ? words : `${words} (Rs ${formatRupees(amount)})`;
}

/**
 * The three quick amounts for the one screen, in rupees: the full
 * dues, half the full dues (rounded to whole rupees), and the
 * package price. Each is a positive finite figure or null when it
 * cannot be known — a zero, negative, blank, or non-numeric figure
 * is never an amount, and half of nothing is nothing.
 */
export function oneScreenQuickAmountFigures(input = {}) {
  const fullDues = safeFigureGet(input, 'fullDues');
  const packagePrice = safeFigureGet(input, 'packagePrice');
  const full = finitePositiveRupees(fullDues)
    ?? finitePositiveCents(safeFigureGet(input, 'fullDuesCents'));
  const half = full === null ? null : finitePositiveRupees(Math.round(full / 2));
  const packageAmount = finitePositiveRupees(packagePrice)
    ?? finitePositiveCents(safeFigureGet(input, 'packagePriceCents'));
  return { full, half, package: packageAmount };
}

/**
 * The buttons row for the one screen, in the order full dues, half
 * dues, package price. A button whose figure is known carries it in
 * data-qab-amount and shows it in its label; a button whose figure
 * cannot be known shows plain words and carries no amount, so
 * tapping it fills nothing. Buttons are type="button" — tapping one
 * never submits anything. QC Modal Fix: each button carries its
 * kind class (full / half / package) so the row is colour-coded —
 * Full dues emerald, Half dues amber, Package price blue — while
 * the figures and the fill behaviour stay exactly as before.
 */
export function oneScreenQuickAmountButtonsHtml(figures = {}) {
  const full = safeFigureGet(figures, 'full');
  const half = safeFigureGet(figures, 'half');
  const packageAmount = safeFigureGet(figures, 'package');
  const fullAmount = finitePositiveRupees(full)
    ?? finitePositiveCents(safeFigureGet(figures, 'fullCents'));
  let halfAmount = finitePositiveRupees(half)
    ?? finitePositiveCents(safeFigureGet(figures, 'halfCents'));
  // Half dues can never name more than the full dues: a damaged
  // figure pair renders the half button with plain words instead of
  // filling more than the customer owes.
  if (fullAmount !== null && halfAmount !== null && halfAmount > fullAmount) {
    halfAmount = null;
  }
  const buttons = [
    { words: 'Full dues', amount: fullAmount, kind: 'full' },
    { words: 'Half dues', amount: halfAmount, kind: 'half' },
    { words: 'Package price', amount: finitePositiveRupees(packageAmount)
      ?? finitePositiveCents(safeFigureGet(figures, 'packageCents')), kind: 'package' },
  ];
  return buttons.map(({ words, amount, kind }) => {
    const data = amount === null ? '' : ` data-qab-amount="${plainAmountText(amount)}"`;
    return `<button type="button" class="qab-amount-chip qab-amount-chip--${kind}"${data}>${buttonLabel(words, amount)}</button>`;
  }).join('');
}
