/**
 * package-success-message.js — amount to package message for the Quick
 * Collect success screen.
 *
 * Given a package identity, it returns the Urdu package message for
 * that package, or null when the identity matches no catalogue
 * package. The receipt line is selected by the customer's actual
 * package (label), NEVER by the amount just collected: a partial
 * payment whose amount happens to equal another package's price
 * must not claim that other package was applied. A package lasts
 * thirty days; the Rs 3000 and Rs 3999 packages are unlimited.
 */


export const DEFAULT_SUCCESS_MESSAGE =
  'The transaction is saved locally and ledger balances are updated.';

export const PACKAGE_SUCCESS_MESSAGES = Object.freeze([
  Object.freeze({
    price: 1000,
    message: 'آپ کا ایک ہزار والا پیکج لگ گیا ہے، ڈیٹا سو جی بی ہے، ختم ہونے کی صورت میں دوبارہ کروانا ہو گا۔ پیکج کی مدت تیس دن ہوتی ہے۔'
  }),
  Object.freeze({
    price: 1500,
    message: 'آپ کا پندرہ سو والا پیکج لگ گیا ہے، ڈیٹا ڈیڑھ سو جی بی ہے، ختم ہونے کی صورت میں دوبارہ کروانا ہو گا۔ پیکج کی مدت تیس دن ہوتی ہے۔'
  }),
  Object.freeze({
    price: 1600,
    message: 'آپ کا سولہ سو والا پیکج لگ گیا ہے، ڈیٹا تین سو جی بی ہے، ختم ہونے کی صورت میں دوبارہ کروانا ہو گا۔ پیکج کی مدت تیس دن ہوتی ہے۔'
  }),
  Object.freeze({
    price: 2000,
    message: 'آپ کا دو ہزار والا پیکج لگ گیا ہے، ڈیٹا دو سو جی بی ہے، ختم ہونے پہ پیکج دوبارہ کروانا پڑ سکتا ہے۔ پیکج کی مدت تیس دن ہوتی ہے۔'
  }),
  Object.freeze({
    price: 2500,
    message: 'آپ کا پچیس سو والا پیکج لگ گیا ہے، ڈیٹا پانچ سو جی بی ہے، ختم ہونے کی صورت میں دوبارہ کروانا ہو گا۔ پیکج کی مدت تیس دن ہوتی ہے۔'
  }),
  Object.freeze({
    price: 3000,
    message: 'آپ کا تین ہزار والا پیکج لگ گیا ہے — جتنا چاہیں انٹرنیٹ استعمال کریں۔ پیکج کی مدت تیس دن ہوتی ہے۔'
  }),
  Object.freeze({
    price: 3999,
    message: 'آپ کا تین ہزار نو سو ننانوے والا پیکج لگ گیا ہے — جتنا چاہیں انٹرنیٹ استعمال کریں۔ پیکج کی مدت تیس دن ہوتی ہے۔'
  })
]);

/**
 * The package message for an amount collected, or null when the amount
 * matches no package price. Numeric strings are accepted ('2000' counts);
 * anything non-numeric, non-positive, or fractional never matches.
 *
 * @param {number|string} amount
 * @returns {string|null}
 */
// Urdu (۰-۹), Arabic-Indic (٠-٩) and fullwidth (０-９) digits fold to
// ASCII, so a counter-typed ۲۰۰۰ identifies the same package as 2000.
const foldDigits = (value) => String(value).replace(/[\u06F0-\u06F9\u0660-\u0669\uFF10-\uFF19]/g, (ch) => {
  const code = ch.charCodeAt(0);
  const base = code >= 0xFF10 ? 0xFF10 : code >= 0x06F0 ? 0x06F0 : 0x0660;
  return String(code - base);
});

export function packageSuccessMessage(amount) {
  // Only a real number or a plain decimal string may identify a
  // package: arrays/objects/booleans coerce through Number() and
  // hex/exponent strings ('0x7d0', '2e3') are not counter amounts.
  let value;
  if (typeof amount === 'number') {
    value = amount;
  } else if (typeof amount === 'string') {
    const cleaned = foldDigits(amount).trim().replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/,/g, '');
    if (!/^\+?\d+(?:\.0+)?$/.test(cleaned)) return null;
    value = Number(cleaned);
  } else {
    return null;
  }
  if (!Number.isFinite(value)) return null;
  const hit = PACKAGE_SUCCESS_MESSAGES.find((entry) => entry.price === value);
  return hit ? hit.message : null;
}

/**
 * The package message for an amount collected, falling back to the
 * existing English success line when the amount matches no package.
 *
 * @param {number|string} amount
 * @returns {string}
 */
export function packageSuccessMessageOrDefault(amount) {
  return packageSuccessMessage(amount) ?? DEFAULT_SUCCESS_MESSAGE;
}

/**
 * The package message for the customer's actual package label
 * (catalogue identity), or null when the label matches no catalogue
 * package. This is the receipt selection: partial, full and over
 * payments all print the line of the package the customer is on,
 * because the amount paid never identifies the package.
 *
 * @param {string} label
 * @returns {string|null}
 */
const PACKAGE_PRICE_BY_LABEL = {
  '3Mbps / 100GB': 1000,
  '5Mbps / 150GB': 1500,
  '3Mbps / 300GB': 1600,
  '5Mbps / 200GB': 2000,
  '5Mbps / 500GB': 2500,
  '15Mbps Unlimited': 3000,
  '29Mbps Unlimited': 3999,
};

export function packageSuccessMessageForPackage(label) {
  // Stored labels drift in case, spacing (incl. NBSP) and digit script;
  // normalize all three before the catalogue lookup. Matching against
  // the catalogue's own keys keeps prototype keys ('constructor')
  // from ever matching.
  const key = foldDigits(String(label ?? ''))
    .replace(/[\s\u00a0]+/g, ' ')
    .trim()
    .toLowerCase();
  const canonical = Object.keys(PACKAGE_PRICE_BY_LABEL)
    .find((name) => name.toLowerCase() === key);
  const price = canonical ? PACKAGE_PRICE_BY_LABEL[canonical] : undefined;
  return price ? packageSuccessMessage(price) : null;
}
