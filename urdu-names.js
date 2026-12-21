// Profile UI polish: Roman → Urdu customer-name transliteration (DISPLAY ONLY).
//
// When the app language is Urdu, customer names shown on screen (dashboard
// overdue lists, customer list, profile header) render in Urdu script, e.g.
// ALI KHAN → علی خان. Receipt drafts, WhatsApp drafts and exports keep
// the saved Roman name so records always match.
//
// Two layers, in order:
//   1. A per-customer manual override (customer.nameUrdu) always wins.
//   2. Otherwise a rule-based transliterator: a common-name/word dictionary
//      override first, then phoneme rules for anything else. Transliteration
//      is best-effort — when it yields nothing (empty / digits-only names)
//      the caller falls back to the Roman name.

export const URDU_NAME_WORDS = {
  // People — common first names
  RAJA: 'راجہ', FAISAL: 'فیصل', ALI: 'علی', KHAN: 'خان', AHMED: 'احمد',
  AHMAD: 'احمد', HUSSAIN: 'حسین', HASSAN: 'حسن', MUHAMMAD: 'محمد',
  MOHAMMAD: 'محمد', MOHAMED: 'محمد', USMAN: 'عثمان', UMAR: 'عمر',
  OMAR: 'عمر', BILAL: 'بلال', HAMZA: 'حمزہ', TALHA: 'طلحہ',
  ZAIN: 'زین', ABDULLAH: 'عبداللہ', ABDUL: 'عبد', REHMAN: 'رحمان',
  RAHMAN: 'رحمان', KARIM: 'کریم', RAZA: 'رضا', NAWAZ: 'نواز',
  SHARIF: 'شریف', ANWAR: 'انور', AKHTER: 'اختر', AKHTAR: 'اختر',
  JAVED: 'جاوید', ASLAM: 'اسلم', ARSHAD: 'ارشد', SHAFIQ: 'شفیق',
  LATIF: 'لطیف', HABIB: 'حبیب', YOUSUF: 'یوسف', YUSUF: 'یوسف',
  ISMAIL: 'اسماعیل', IBRAHIM: 'ابراہیم', SULEMAN: 'سلیمان',
  DAWOOD: 'داؤد', HAROON: 'ہارون', MUSA: 'موسیٰ', ISA: 'عیسیٰ',
  IQBAL: 'اقبال', AZHAR: 'اظہر', NASIR: 'ناصر', SAAD: 'سعد',
  AQIB: 'عاقب', WASEEM: 'وسیم',
  // People — common family / caste names
  ABBASI: 'عباسی', MALIK: 'ملک', CHAUDHRY: 'چوہدری', CHAUDRY: 'چوہدری',
  CH: 'چوہدری', BAJWA: 'باجوہ',
  SHAH: 'شاہ', MIRZA: 'مرزا', QURESHI: 'قریشی', ANSARI: 'انصاری',
  SHEIKH: 'شیخ', SYED: 'سید', BUKHARI: 'بخاری', GILLANI: 'گیلانی',
  NAQVI: 'نقوی', ZAIDI: 'زیدی', KAZMI: 'کاظمی', RIZVI: 'رضوی',
  SARDAR: 'سردار', NAWAB: 'نواب', JAN: 'جان', GUL: 'گل', SHER: 'شیر',
  BANGISH: 'بنگش', BANGASH: 'بنگش',
  // Women — common first names
  MARYAM: 'مریم', FATIMA: 'فاطمہ', AYESHA: 'عائشہ', ZAINAB: 'زینب',
  HAFSA: 'حفصہ', KHADIJA: 'خدیجہ', AMNA: 'آمنہ', AAMNA: 'آمنہ',
  NOOR: 'نور', SHABANA: 'شبانہ', RUKHSANA: 'رخسانہ', NASEEM: 'نسیم',
  FARIDA: 'فریدہ', SALMA: 'سلمیٰ', BANO: 'بانو', BIBI: 'بی بی',
  // Places / areas / generic words (Shahdara mohallas + common suffixes)
  MOHALLA: 'محلہ', SHAHDARA: 'شاہدرہ', PALALIYAA: 'پلالیہ',
  PALALIYA: 'پلالیہ', CHAMYAA: 'چمیہ', CHARYAA: 'چڑیہ',
  KISHTI: 'کشتی', BARRIAN: 'بریاں', MALLA: 'ملہ', THALII: 'تھلی',
  NAKAR: 'نکر', BANI: 'بنی', SODAA: 'سوڈا', HAVELI: 'حویلی',
  CHUDRIYAA: 'چوڑیہ', PULL: 'پل', PARK: 'پارک', TOWN: 'ٹاؤن',
  HOUSE: 'ہاؤس', SHOP: 'دکان', STORE: 'اسٹور', MASJID: 'مسجد',
  MOSQUE: 'مسجد'
};

// Digraphs first (longest match wins), then single letters. These are the
// standard Urdu phonemes; anything unlisted falls back letter by letter.
const URDU_DIGRAPHS = [
  ['KH', 'خ'], ['GH', 'غ'], ['SH', 'ش'], ['CH', 'چ'], ['ZH', 'ژ'],
  ['TH', 'تھ'], ['PH', 'پھ'], ['DH', 'دھ'], ['BH', 'بھ'], ['JH', 'جھ'],
  ['NG', 'نگ']
];

const URDU_LETTERS = {
  A: 'ا', B: 'ب', C: 'ک', D: 'د', E: 'ے', F: 'ف', G: 'گ', H: 'ہ',
  I: 'ی', J: 'ج', K: 'ک', L: 'ل', M: 'م', N: 'ن', O: 'و', P: 'پ',
  Q: 'ق', R: 'ر', S: 'س', T: 'ت', U: 'و', V: 'و', W: 'و', X: 'کس',
  Y: 'ی', Z: 'ز'
};

function transliterateWord(word) {
  const upper = word.toUpperCase();
  if (URDU_NAME_WORDS[upper]) return URDU_NAME_WORDS[upper];
  let out = '';
  let i = 0;
  while (i < upper.length) {
    let matched = false;
    for (const [pair, urdu] of URDU_DIGRAPHS) {
      if (upper.startsWith(pair, i)) { out += urdu; i += pair.length; matched = true; break; }
    }
    if (!matched) {
      out += URDU_LETTERS[upper[i]] ?? '';
      i += 1;
    }
  }
  return out;
}

// A stored name as display text: only a real string counts (an
// object/array/boolean name must fall back, never render as
// "[object Object]"), and invisible/bidi forge marks plus line
// breaks are stripped so a name can never forge a second line or
// flip the text around it on screen.
const URDU_NAME_PLACEHOLDERS = new Set([
  '', 'not set', 'not-set', 'not_set', 'notset', '-', '--', '\u2013', '\u2014',
  'null', 'undefined', 'n/a', 'n.a', 'unknown', 'tbd',
  'not set yet', 'no data', 'none', 'nil', 'no name', 'not recorded',
  '\u0646\u0627\u0645\u0639\u0644\u0648\u0645', '\u06a9\u0648\u0626\u06cc \u0646\u06c1\u06cc\u06ba',
]);

function cleanDisplayName(value) {
  if (typeof value !== 'string') return '';
  // NFKC folds fullwidth spellings; control characters are spacing,
  // never part of a name that reaches the screen.
  return value.normalize('NFKC')
    // Tatweel, soft hyphen and the Arabic letter mark never ride
    // into a shown name (a tatweel-only override is no override).
    .replace(/[\u00ad\u061c\u0640]/g, '')
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// A placeholder is not a name in either script: it must never be
// shown, transliterated into Urdu-looking nonsense, or win as the
// manual override over a real transliteration.
function realDisplayName(value) {
  const cleaned = cleanDisplayName(value);
  const bare = cleaned.toLowerCase()
    .replace(/^[\s\[\](){}<>!?:;*\u2022\u00b7'"\u201c\u201d\u2018\u2019]+/, '')
    .replace(/[\s\[\](){}<>!?:;*\u2022\u00b7'"\u201c\u201d\u2018\u2019.]+$/, '');
  return URDU_NAME_PLACEHOLDERS.has(bare) ? '' : cleaned;
}

// The saved Roman name under either field spelling the ledger
// has carried: name first, then the customerName alias.
function romanDisplayName(customer) {
  return realDisplayName(safeUrduGet(customer, 'name'))
    || realDisplayName(safeUrduGet(customer, 'customerName'));
}

// A throwing getter on a damaged customer row reads as absent.
function safeUrduGet(object, key) {
  try { return object?.[key]; } catch { return undefined; }
}

// The manual override wins only when it carries a real letter:
// a digits/punctuation-only override is damaged data, and the
// transliteration of the Roman name is the safer display.
function realUrduOverride(customer) {
  const override = realDisplayName(safeUrduGet(customer, 'nameUrdu'));
  return /\p{L}/u.test(override) ? override : '';
}

// Language in any spelling the app or the phone reports it:
// 'ur', 'ur-PK', 'UR', 'urdu', the Urdu word itself and 'nastaliq'
// all mean Urdu; everything else keeps the saved Roman name.
function isUrduLanguage(lang) {
  if (typeof lang !== 'string') return false;
  const folded = lang.normalize('NFKC').trim().toLowerCase()
    .replace(/\(.*\)/g, '').trim().replace(/[.]+$/, '')
    .replace(/[_\s]+/g, '-').replace(/-+$/, '');
  return folded === 'ur' || folded.startsWith('ur-') || folded === 'urdu'
    || folded.startsWith('urdu-') || folded === 'nastaliq'
    || cleanDisplayName(lang) === 'اردو';
}

// Transliterates a Roman-script name to Urdu script. Returns '' when the
// input yields no Urdu letters at all (empty / digits-only / symbols-only),
// so callers can fall back to the Roman name.
export function transliterateRomanToUrdu(name) {
  const cleaned = realDisplayName(name);
  if (!cleaned) return '';
  // Accented Roman spellings (Ali with a macron/accent from an
  // import) transliterate as their plain letters.
  const input = cleaned.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const parts = input.split(/([^A-Za-z]+)/);
  const rendered = parts.map(part => (/^[A-Za-z]+$/.test(part) ? transliterateWord(part) : part)).join('');
  return /[\u0600-\u06FF]/.test(rendered) ? rendered : '';
}

// The name to SHOW on screen for a customer in the given language.
// 'ur': manual nameUrdu override wins, then auto-transliteration, then Roman.
// Anything else: the saved Roman name, untouched.
export function displayCustomerName(customer, lang) {
  const roman = romanDisplayName(customer);
  if (!isUrduLanguage(lang)) return roman;
  const override = realUrduOverride(customer);
  if (override) return override;
  return transliterateRomanToUrdu(roman) || roman;
}

// The customer's Urdu-script name WITHOUT a Roman fallback: the manual
// nameUrdu override wins, else the rule-based transliteration, else ''.
// Callers that must always show a name use displayCustomerName instead;
// callers that show both scripts (SISP-26 bilingual headers) use this plus
// bilingualCustomerName below, so a missing Urdu rendering never invents one.
export function urduNameFor(customer) {
  const override = realUrduOverride(customer);
  if (override) return override;
  return transliterateRomanToUrdu(romanDisplayName(customer));
}

// SISP-26 bilingual header: "Urdu name (Roman name)" when an Urdu rendering
// exists and differs from the saved Roman name, else the Roman name alone.
// The Roman name is never dropped, so records always match the saved name.
export function bilingualCustomerName(customer) {
  const roman = romanDisplayName(customer);
  const urdu = urduNameFor(customer);
  // An Urdu override with no Roman name yet stands alone — never
  // "علی خان ()" with empty brackets.
  if (urdu && roman && urdu !== roman) return `${urdu} (${roman})`;
  return roman || urdu;
}

// Reads the app's current language without depending on one accessor: the
// language controller (getCurrentLanguage, else getLanguage), then the
// document language. Safe to call in node (no window) — returns 'en'.
export function currentAppLanguage(win) {
  try {
    const w = win ?? (typeof window !== 'undefined' ? window : null);
    // Each accessor stands alone: a throwing getCurrentLanguage
    // must not hide a working getLanguage or the document lang.
    const tryCall = (fn) => { try { return fn?.(); } catch { return undefined; } };
    const fromController = tryCall(() => w?.languageController?.getCurrentLanguage?.())
      ?? tryCall(() => w?.languageController?.getLanguage?.());
    // 'ur-PK' / 'urdu' from the controller or the document element
    // is Urdu, not a reason to fall back to English names.
    if (isUrduLanguage(fromController)) return 'ur';
    if (typeof fromController === 'string'
      && fromController.normalize('NFKC').trim().toLowerCase().replace(/[_\s]+/g, '-').startsWith('en')) return 'en';
    if (isUrduLanguage(w?.document?.documentElement?.lang)) return 'ur';
  } catch { /* fall through to 'en' */ }
  return 'en';
}
