/**
 * voice-parse.js — Voice payment transcript parser (Voice Payment Option 1).
 *
 * Pure module: reads no storage, makes no network calls, never throws.
 * Turns a Whisper transcript ("Sikandar 3000 cash", "تین ہزار سکندر نقد")
 * into a structured payment {customerId, amount, remaining, method, month}
 * plus the high-confidence auto-save decision (voiceSaveDecision).
 *
 * Reuses normalizeOcrText verbatim (photo-hisaab-extract.js) for NFKC +
 * Eastern/Extended Arabic digits -> Latin, and the frozen PAYMENT_METHODS
 * strings from core.js. Number words are handled in BOTH scripts because
 * Whisper with language 'ur' returns Urdu script, while the user may also
 * speak Roman Urdu.
 *
 * Pattern-fake data only in tests — never real customer names.
 */

// normalizeOcrText, copied verbatim from photo-hisaab-extract.js:48 —
// NFKC + Eastern/Extended Arabic digits -> Latin + space collapse. It is
// inlined (not imported) on purpose: importing photo-hisaab-extract.js
// would pull its payments-inbox graph into the voice entry's shared chunk
// and cost one first-load request (the 25-request budget has no headroom).
// The same digit map already lives inline in easypaisa-parser.js.
function normalizeOcrText(text) {
  if (!text || typeof text !== 'string') return '';
  return String(text)
    .replace(/[\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .normalize('NFKC')
    .replace(/[٠-٩۰-۹]/g, digit => {
      const code = digit.codePointAt(0);
      return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
    })
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim();
}
import { PAYMENT_METHODS, isDigitalPaymentMethod } from './core.js';

// Amount range guard (whole rupees). Outside it -> warning, amount unusable.
export const VOICE_MIN_AMOUNT = 1;
export const VOICE_MAX_AMOUNT = 100000;

// ---------------------------------------------------------------------------
// Pakistan date helpers (Asia/Karachi). The date is ALWAYS today; the year
// is never taken from speech.
// ---------------------------------------------------------------------------
export function pakistanToday(date = new Date()) {
  const safe = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(safe);
}

const VOICE_BIDI_RE = /[\u202a-\u202e\u2066-\u2069\ufeff]/g;
function voiceCleanText(value) {
  return typeof value === 'string'
    ? value.replace(VOICE_BIDI_RE, '').replace(/\s+/g, ' ').trim() : '';
}
function voiceIsArchived(value) {
  if (value === true || value === 1) return true;
  return typeof value === 'string'
    && ['true', 'yes', 'archived'].includes(value.trim().toLowerCase());
}
function voiceIsPlaceholderId(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return true;
  const id = String(value).trim().toLowerCase();
  return !id || ['null', 'undefined', 'unknown', '-', '—'].includes(id)
    || id.startsWith('placeholder');
}
function voiceValidMonth(value) {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
    && Number(value.slice(0, 4)) >= 1;
}
function voiceValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return y >= 1 && dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1
    && dt.getUTCDate() === d;
}

export function pakistanCurrentMonth(date = new Date()) {
  return pakistanToday(date).slice(0, 7);
}

// ---------------------------------------------------------------------------
// Number words — Latin (Roman Urdu) and Urdu script. Values: 1-99 singles,
// 100 = sau/so/سو, 1000 = hazaar/ہزار, 100000 = lakh/لاکھ.
// The 21-99 single words are the common spoken forms; anything unlisted
// simply does not parse and the confirmation sheet takes over.
// ---------------------------------------------------------------------------
export const VOICE_NUMBER_WORDS = Object.freeze({
  // 1-19 Latin
  ek: 1, one: 1, do: 2, two: 2, teen: 3, three: 3, chaar: 4, four: 4,
  paanch: 5, five: 5, chhe: 6, six: 6, saat: 7, seven: 7, aath: 8, eight: 8,
  nau: 9, nine: 9, das: 10, ten: 10, gyarah: 11, eleven: 11, barah: 12,
  twelve: 12, terah: 13, thirteen: 13, chaudah: 14, fourteen: 14,
  pandrah: 15, fifteen: 15, solah: 16, sixteen: 16, satrah: 17,
  seventeen: 17, atharah: 18, eighteen: 18, unnees: 19, nineteen: 19,
  // 20-90 tens Latin
  bees: 20, twenty: 20, tees: 30, thirty: 30, chalees: 40, forty: 40,
  pachaas: 50, fifty: 50, saath: 60, sixty: 60, sattar: 70, seventy: 70,
  assi: 80, eighty: 80, nabbe: 90, ninety: 90,
  // 21-99 single-word Latin forms
  ikkees: 21, baees: 22, taees: 23, chobees: 24, pachees: 25, pachis: 25,
  chhabbees: 26, sattaees: 27, atthaees: 28, untees: 29, iktees: 31,
  battees: 32, taintees: 33, chauttees: 34, paintees: 35, chhattees: 36,
  saintees: 37, arttees: 38, untaalees: 39, iktaalees: 41, bayalees: 42,
  taintaalees: 43, chawalees: 44, paintaalees: 45, chhiyaalees: 46,
  saintalees: 47, artaalees: 48, unchaas: 49, pachas: 50, ikyawan: 51,
  baawan: 52, trepan: 53, chauwan: 54, pachpan: 55, chhappan: 56,
  satawan: 57, atthaawan: 58, unsath: 59, iksath: 61, baasath: 62,
  tresath: 63, chausath: 64, painsath: 65, chhiyaasath: 66, sarsath: 67,
  arsath: 68, unhattar: 69, ikhattar: 71, bahattar: 72, tehattar: 73,
  chauhattar: 74, pachhattar: 75, chhihattar: 76, satahattar: 77,
  athhattar: 78, unaasi: 79, ikyaasi: 81, bayaasi: 82, teraasi: 83,
  chawraasi: 84, pachaasi: 85, chhiyaasi: 86, sataasi: 87, athaasi: 88,
  navasi: 89, ikyanwe: 91, baanwe: 92, tiranwe: 93, chawranwe: 94,
  pachanwe: 95, chhiyaanwe: 96, sataanwe: 97, athaanwe: 98, ninaanwe: 99,
  // Multipliers Latin — 'so' (sau) is deliberately NOT in this table: it is
  // also the English word "so", so parseNumberWordRun only treats it as 100
  // when it continues a run ("paanch so"), never when it starts one.
  sau: 100, hazaar: 1000, hazar: 1000, lakh: 100000,
  // 1-19 Urdu script
  'ایک': 1, 'دو': 2, 'تین': 3, 'چار': 4, 'پانچ': 5, 'چھ': 6, 'سات': 7,
  'آٹھ': 8, 'نو': 9, 'دس': 10, 'گیارہ': 11, 'بارہ': 12, 'تیرہ': 13,
  'چودہ': 14, 'پندرہ': 15, 'سولہ': 16, 'سترہ': 17, 'اٹھارہ': 18,
  'انیس': 19,
  // 20-90 tens Urdu script
  'بیس': 20, 'تیس': 30, 'چالیس': 40, 'پچاس': 50, 'ساٹھ': 60, 'ستر': 70,
  'اسی': 80, 'نوے': 90,
  // 21-99 single-word Urdu script forms
  'اکیس': 21, 'بائیس': 22, 'تیئیس': 23, 'چوبیس': 24, 'پچیس': 25,
  'چھبیس': 26, 'ستائیس': 27, 'اٹھائیس': 28, 'انتیس': 29, 'اکتیس': 31,
  'بتیس': 32, 'تینتیس': 33, 'چونتیس': 34, 'پینتیس': 35, 'چھتیس': 36,
  'سینتیس': 37, 'اڑتیس': 38, 'انتالیس': 39, 'اکتالیس': 41, 'بیالیس': 42,
  'تینتالیس': 43, 'چوالیس': 44, 'پینتالیس': 45, 'چھیالیس': 46,
  'سینتالیس': 47, 'اڑتالیس': 48, 'انچاس': 49, 'اکیاون': 51, 'باون': 52,
  'تریپن': 53, 'چون': 54, 'پچپن': 55, 'چھپن': 56, 'ستاون': 57,
  'اٹھاون': 58, 'انسٹھ': 59, 'اکسٹھ': 61, 'باسٹھ': 62, 'تریسٹھ': 63,
  'چونسٹھ': 64, 'پینسٹھ': 65, 'چھیاسٹھ': 66, 'سڑسٹھ': 67, 'اڑسٹھ': 68,
  'انہتر': 69, 'اکہتر': 71, 'بہتر': 72, 'تہتر': 73, 'چوہتر': 74,
  'پچھتر': 75, 'چھہتر': 76, 'ستتر': 77, 'اٹھتر': 78, 'اناسی': 79,
  'اکیاسی': 81, 'بیاسی': 82, 'تراسی': 83, 'چوراسی': 84, 'پچاسی': 85,
  'چھیاسی': 86, 'ستاسی': 87, 'اٹھاسی': 88, 'نواسی': 89, 'اکانوے': 91,
  'بانوے': 92, 'ترانوے': 93, 'چورانوے': 94, 'پچانوے': 95, 'چھیانوے': 96,
  'ستانوے': 97, 'اٹھانوے': 98, 'ننانوے': 99,
  // multipliers Urdu script
  'سو': 100, 'ہزار': 1000, 'لاکھ': 100000,
});

/** Parse a maximal run of number-word tokens starting at index i. */
export function parseNumberWordRun(tokens, i) {
  if (!Array.isArray(tokens) || !Number.isInteger(i) || i < 0) return null;
  let total = 0;
  let current = 0;
  let consumed = 0;
  let j = i;
  while (j < tokens.length) {
    const word = tokens[j] && typeof tokens[j].text === 'string' ? tokens[j].text : '';
    // 'so' is the English word "so" as often as it is sau (100) — only a
    // continuation of a run may read it as 100, never a run start.
    let value = Object.hasOwn(VOICE_NUMBER_WORDS, word)
      ? VOICE_NUMBER_WORDS[word] : undefined;
    if (value === undefined && word === 'so' && consumed > 0) value = 100;
    if (value === undefined) break;
    consumed += 1;
    if (value < 100) {
      current += value;
    } else if (value === 100) {
      current = (current || 1) * 100;
    } else {
      total += (current || 1) * value;
      current = 0;
    }
    j += 1;
  }
  if (!consumed) return null;
  return { value: total + current, consumed };
}

// ---------------------------------------------------------------------------
// Month words — Urdu script, Roman Urdu and English. A spoken month maps to
// YYYY-MM: a month later in the year than today is last year's (billing
// months are past/current), "is mahine" is the current month.
// ---------------------------------------------------------------------------
const VOICE_MONTH_WORDS = Object.freeze({
  'جنوری': 1, janwari: 1, january: 1, jan: 1,
  'فروری': 2, farwari: 2, february: 2, feb: 2,
  'مارچ': 3, march: 3, mar: 3,
  'اپریل': 4, aprail: 4, april: 4, apr: 4,
  'مئی': 5, mai: 5, may: 5,
  'جون': 6, joon: 6, june: 6, jun: 6,
  'جولائی': 7, jolai: 7, july: 7, jul: 7,
  'اگست': 8, agast: 8, august: 8, aug: 8,
  'ستمبر': 9, satambar: 9, september: 9, sep: 9, sept: 9,
  'اکتوبر': 10, aktoobar: 10, october: 10, oct: 10,
  'نومبر': 11, navambar: 11, november: 11, nov: 11,
  'دسمبر': 12, dasambar: 12, december: 12, dec: 12,
});

const CURRENT_MONTH_WORDS = new Set([
  'is', 'mahine', 'maheene', 'month', 'اس', 'مہینے', 'مہینہ',
]);

const LAST_MONTH_WORDS = new Set([
  'pichle', 'pichla', 'last', 'گزشتہ', 'پچھلے', 'پچھلا',
]);

function monthForWord(word, currentMonth) {
  const monthNum = Object.hasOwn(VOICE_MONTH_WORDS, word)
    ? VOICE_MONTH_WORDS[word] : undefined;
  if (!monthNum || !voiceValidMonth(currentMonth)) return null;
  const [year, month] = currentMonth.split('-').map(Number);
  // A month later in the year than today must be last year's bill.
  const useYear = monthNum > month ? year - 1 : year;
  return `${useYear}-${String(monthNum).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Remaining (bakaya) words. A figure attached to one of these is the
// REMAINING, not the amount. "kuch bakaya nahi" = remaining 0.
// ---------------------------------------------------------------------------
const REMAINING_WORDS = new Set([
  // 'gaye'/'gaya' are NOT here: "aa gaye" (came) would false-claim the
  // amount as remaining. The phrase is marked by 'reh' ("reh gaye").
  'bakaya', 'bakayah', 'baqaya', 'baqi', 'baaqi', 'baki', 'reh',
  'rehta', 'rehte', 'remaining', 'balance', 'bacha', 'bachay',
  'بقایا', 'باقی', 'رہ', 'رہتا', 'بچا', 'بقایہ',
]);
const REMAINING_NEGATIONS = new Set([
  'nahi', 'nahin', 'nai', 'no', 'zero', 'kuch', 'koi', 'نہیں', 'نہی', 'صفر',
]);

// ---------------------------------------------------------------------------
// Method keywords -> exact PAYMENT_METHODS strings. Shop phrases are checked
// BEFORE the bare 'cash' word ("cash at Hassan shop" is a shop method, not
// Cash). 'hassan' alone is ambiguous (Hassan shop vs Hassan Balla shop).
// ---------------------------------------------------------------------------
const VOICE_METHOD_RULES = [
  { words: ['hassan balla', 'حسن بالا'], method: 'Cash at Hassan Balla shop' },
  { words: ['balla', 'بالا'], method: 'Cash at Balla shop' },
  { words: ['waseem', 'وسیم'], method: 'Cash at Waseem Abbasi shop' },
  { words: ['hassan shop', 'حسن شاپ', 'hassan dukaan', 'حسن دکان'], method: 'Cash at Hassan shop' },
  { words: ['jazzcash', 'jazz cash', 'جاز کیش', 'جازکیش'], method: 'JazzCash' },
  { words: ['easypaisa', 'easy paisa', 'ایزی پیسہ', 'ایزی پیسا'], method: 'Easypaisa' },
  { words: ['nayapay', 'naya pay', 'نیا پے'], method: 'NayaPay' },
  { words: ['raast', 'راست'], method: 'Raast' },
  { words: ['bank', 'بینک'], method: 'Bank Transfer' },
  { words: ['cash', 'nagad', 'naqad', 'nakad', 'نقد'], method: 'Cash' },
];

function parseMethod(restText) {
  // Punctuation is stripped first: "cash," must still read as cash.
  const text = ` ${String(restText).replace(/[.,!?؛،۔"''"“”()]+/g, ' ').replace(/\s+/g, ' ')} `;
  for (const rule of VOICE_METHOD_RULES) {
    for (const word of rule.words) {
      if (text.includes(` ${word} `)) {
        return { method: rule.method, ambiguous: false };
      }
    }
  }
  // 'hassan' / 'online' / bare 'shop' alone cannot map to one exact method.
  if (text.includes(' hassan ') || text.includes(' حسن ')) {
    return { method: null, ambiguous: true, ambiguousWord: 'hassan' };
  }
  if (text.includes(' online ') || text.includes(' آن لائن ')) {
    return { method: null, ambiguous: true, ambiguousWord: 'online' };
  }
  if (text.includes(' shop ') || text.includes(' دکان ') || text.includes(' dukaan ')) {
    return { method: null, ambiguous: true, ambiguousWord: 'shop' };
  }
  // Default: Cash (most collections are cash; the sheet corrects a miss).
  return { method: 'Cash', ambiguous: false, defaulted: true };
}

// ---------------------------------------------------------------------------
// Name matching. Urdu script drops short vowels, so a roster name is matched
// in three spaces: Latin substring, Urdu-form substring (Latin -> Urdu
// consonants), and consonant-skeleton equality on the transliterated
// transcript. Fuzzy (edit distance <= 2) is the last resort and never
// auto-saves.
// ---------------------------------------------------------------------------
const URDU_TO_LATIN = Object.freeze({
  'ا': 'a', 'آ': 'a', 'ب': 'b', 'پ': 'p', 'ت': 't', 'ٹ': 't', 'ث': 's',
  'ج': 'j', 'چ': 'ch', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ڈ': 'd', 'ذ': 'z',
  'ر': 'r', 'ڑ': 'r', 'ز': 'z', 'ژ': 'zh', 'س': 's', 'ش': 'sh', 'ص': 's',
  'ض': 'z', 'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'q',
  'ک': 'k', 'گ': 'g', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ں': 'n', 'و': 'w',
  'ہ': 'h', 'ھ': 'h', 'ی': 'y', 'ے': 'e', 'ء': '', 'ئ': 'y', 'ؤ': 'w',
  'ۃ': 'h',
});

const LATIN_TO_URDU = Object.freeze({
  b: 'ب', c: 'ک', d: 'د', f: 'ف', g: 'گ', h: 'ہ', j: 'ج', k: 'ک', l: 'ل',
  m: 'م', n: 'ن', p: 'پ', q: 'ق', r: 'ر', s: 'س', t: 'ت', v: 'و', w: 'و',
  x: 'کس', y: 'ی', z: 'ز',
});

const URDU_DIGRAPHS = Object.freeze({
  ch: 'چ', sh: 'ش', gh: 'غ', kh: 'خ', ph: 'ف', th: 'ت', zh: 'ژ',
});

/** Urdu-script text -> rough Latin (for skeleton matching). */
export function transliterateUrduToLatin(text) {
  let out = '';
  for (const ch of voiceCleanText(text)) {
    if (/[\u064b-\u0652\u0670]/.test(ch)) continue; // diacritics
    out += URDU_TO_LATIN[ch] !== undefined ? URDU_TO_LATIN[ch] : ch;
  }
  return out;
}

/** Latin roster name -> Urdu-script form (consonant skeleton + final ہ). */
export function urduFormOfName(name) {
  const lower = voiceCleanText(name).toLowerCase().replace(/[^a-z ]/g, ' ');
  return lower.split(/\s+/).filter(Boolean).map((word) => {
    let out = '';
    let i = 0;
    let firstVowelSeen = false;
    while (i < word.length) {
      const two = word.slice(i, i + 2);
      if (URDU_DIGRAPHS[two]) { out += URDU_DIGRAPHS[two]; i += 2; continue; }
      const ch = word[i];
      if (i === 0 && 'aeiou'.includes(ch)) { out += 'ا'; firstVowelSeen = true; i += 1; continue; }
      if ('aeiou'.includes(ch)) {
        // The FIRST vowel, when it is 'a', is written as ا in Urdu
        // (Raja -> راجہ, Nasir -> ناصر); later vowels drop
        // (Sikandar -> سکندر). A medial long 'a' the Latin form cannot
        // tell apart (Kamal -> کامل, Urdu کمال) still matches by skeleton.
        if (ch === 'a' && !firstVowelSeen) out += 'ا';
        firstVowelSeen = true;
        i += 1;
        continue;
      }
      out += LATIN_TO_URDU[ch] || '';
      i += 1;
    }
    // A name ending in 'a' takes a final ہ in Urdu (Raja -> راجہ);
    // a final 'i' takes ی (Ali -> علی), a final 'u'/'o' takes و.
    if (word.endsWith('a') && !out.endsWith('ہ')) out += 'ہ';
    else if (word.endsWith('i') && !out.endsWith('ی')) out += 'ی';
    else if ((word.endsWith('u') || word.endsWith('o')) && !out.endsWith('و')) out += 'و';
    return out;
  }).join(' ');
}

/** Urdu-script form variants of a Latin roster name. The base form writes an
 * initial vowel as ا; the variant writes it as ع (Ali -> علی, Usman ->
 * عثمان, Umar -> عمر) — Latin cannot tell them apart, so the matcher tries
 * both. Only the initial vowel varies. */
export function urduFormVariants(name) {
  const form = urduFormOfName(name);
  if (form.startsWith('ا')) return [form, `ع${form.slice(1)}`];
  return [form];
}

/** Consonant skeleton: strip vowels, collapse doubles. */
export function consonantSkeleton(word) {
  return voiceCleanText(word).toLowerCase().replace(/[aeiou]/g, '').replace(/(.)\1+/g, '$1');
}

export function editDistance(a, b) {
  a = typeof a === 'string' ? a : '';
  b = typeof b === 'string' ? b : '';
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i += 1) {
    const cur = [i];
    for (let j = 1; j <= n; j += 1) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[n];
}

function tokenizeWithSpans(text) {
  const tokens = [];
  const re = /\S+/g;
  let match;
  while ((match = re.exec(text)) !== null) {
    const raw = match[0];
    const cleaned = raw.replace(/^[.,!?؛،۔"''"“”()]+|[.,!?؛،۔"''"“”()]+$/g, '');
    if (cleaned) tokens.push({ text: cleaned.toLowerCase(), start: match.index, end: match.index + raw.length });
  }
  return tokens;
}

function blankSpan(text, start, end) {
  return text.slice(0, start) + ' '.repeat(Math.max(0, end - start)) + text.slice(end);
}

// Method phrases blanked BEFORE name matching, so a method word is never
// read as a customer name ("Test Khan 1500 Hassan shop" is Test Khan, not
// Hassan). Bare 'hassan'/'waseem' are NOT blanked — they may BE the name;
// only the full shop phrases and unambiguous method words are blanked.
// Blanking preserves length, so all spans stay valid in the original text.
const METHOD_PHRASE_BLANKS = [
  'hassan balla', 'hassan shop', 'hassan dukaan', 'balla',
  'waseem abbasi shop', 'waseem abbasi dukaan',
  'jazzcash', 'jazz cash', 'easypaisa', 'easy paisa', 'nayapay', 'naya pay',
  'raast', 'bank transfer', 'bank', 'cash', 'nagad', 'naqad', 'nakad',
  'حسن بالا', 'حسن شاپ', 'حسن دکان', 'بالا', 'وسیم عباسی شاپ',
  'وسیم عباسی دکان', 'جاز کیش', 'جازکیش', 'ایزی پیسہ', 'ایزی پیسا',
  'نیا پے', 'راست', 'بینک ٹرانسفر', 'بینک', 'نقد',
];

function blankMethodPhrases(text, tokens) {
  let out = text;
  const phrases = [...METHOD_PHRASE_BLANKS]
    .sort((a, b) => b.split(' ').length - a.split(' ').length || b.length - a.length);
  for (const phrase of phrases) {
    const words = phrase.split(' ');
    for (let i = 0; i + words.length <= tokens.length; i += 1) {
      if (words.every((w, k) => tokens[i + k].text === w)) {
        out = blankSpan(out, tokens[i].start, tokens[i + words.length - 1].end);
      }
    }
  }
  return out;
}

// A bare method word used as a name ("hassan") is dropped from the hit list
// when another name also matched — the customer is the other name.
const METHOD_NAME_WORDS = new Set(['hassan', 'حسن']);

function dropMethodNameHits(hits) {
  if (hits.length <= 1) return hits;
  const kept = hits.filter((h) => !METHOD_NAME_WORDS.has(String(h.customer.name).toLowerCase().trim()));
  return kept.length ? kept : hits;
}

/**
 * Match roster names against the transcript.
 * Returns { customerId, candidates, nameMatch, nameSpan }.
 * candidates: at most 5 {id, name, mohalla, totalDuesCents} when ambiguous.
 */
function matchName(tokens, normalized, roster) {
  const seenIds = new Set();
  const cleanRoster = (Array.isArray(roster) ? roster : []).filter((c) => {
    if (!c || typeof c !== 'object' || voiceIsPlaceholderId(c.id)
      || !voiceCleanText(c.name)) return false;
    const key = String(c.id);
    if (seenIds.has(key)) return false;
    seenIds.add(key);
    return true;
  });
  const active = cleanRoster.filter((c) => !voiceIsArchived(c.archived));
  const archived = cleanRoster.filter((c) => voiceIsArchived(c.archived));
  if ((!active.length && !archived.length) || !tokens.length) {
    return { customerId: null, candidates: [], nameMatch: 'none', nameSpan: null };
  }
  const padded = ` ${String(normalized).replace(/\s+/g, ' ')} `;
  const transliterated = transliterateUrduToLatin(normalized);

  // Level 1: full-name substring, Latin or Urdu form (either ا/ع variant).
  let strong = [];
  for (const customer of active) {
    const nameLower = voiceCleanText(customer.name).toLowerCase();
    let span = null;
    const latinIdx = padded.indexOf(` ${nameLower} `);
    if (latinIdx >= 0) span = { start: latinIdx, end: latinIdx + nameLower.length };
    else {
      for (const urduForm of urduFormVariants(nameLower)) {
        const urduIdx = padded.indexOf(` ${urduForm} `);
        if (urduIdx >= 0) { span = { start: urduIdx, end: urduIdx + urduForm.length }; break; }
      }
    }
    if (span) strong.push({ customer, span });
  }
  strong = dropMethodNameHits(strong);
  if (strong.length === 1) {
    return { customerId: strong[0].customer.id, candidates: [], nameMatch: 'exact', nameSpan: strong[0].span };
  }
  if (strong.length > 1) {
    return {
      customerId: null,
      candidates: strong.slice(0, 5).map((s) => toCandidate(s.customer)),
      nameMatch: 'exact', nameSpan: null,
    };
  }

  // Archived check: the full spoken name (2+ tokens) belongs to an archived
  // customer. Never silently substitute a different active customer who
  // shares a token ("Archived Raja" is not Raja Shani) — the sheet takes
  // over. Single-token archived names do not block: the token may belong
  // to an active customer too.
  for (const customer of archived) {
    const nameLower = voiceCleanText(customer.name).toLowerCase();
    if (nameLower.split(/\s+/).length < 2) continue;
    let span = null;
    const latinIdx = padded.indexOf(` ${nameLower} `);
    if (latinIdx >= 0) span = { start: latinIdx, end: latinIdx + nameLower.length };
    else {
      for (const urduForm of urduFormVariants(nameLower)) {
        const urduIdx = padded.indexOf(` ${urduForm} `);
        if (urduIdx >= 0) { span = { start: urduIdx, end: urduIdx + urduForm.length }; break; }
      }
    }
    if (span) return { customerId: null, candidates: [], nameMatch: 'archived', nameSpan: span };
  }

  // Level 2: a distinctive token (>= 4 chars) as a whole word, either script.
  let tokenHits = [];
  for (const customer of active) {
    const nameLower = voiceCleanText(customer.name).toLowerCase();
    const latinTokens = nameLower.split(/\s+/).filter((t) => t.length >= 4);
    const urduTokens = urduFormVariants(nameLower)
      .flatMap((form) => form.split(/\s+/)).filter((t) => t.length >= 2);
    let hit = null;
    for (const token of tokens) {
      if (latinTokens.includes(token.text) || urduTokens.includes(token.text)) {
        hit = { start: token.start, end: token.end };
        break;
      }
    }
    if (hit) tokenHits.push({ customer, span: hit });
  }
  tokenHits = dropMethodNameHits(tokenHits);
  if (tokenHits.length === 1) {
    return { customerId: tokenHits[0].customer.id, candidates: [], nameMatch: 'token', nameSpan: tokenHits[0].span };
  }
  if (tokenHits.length > 1) {
    return {
      customerId: null,
      candidates: tokenHits.slice(0, 5).map((s) => toCandidate(s.customer)),
      nameMatch: 'token', nameSpan: null,
    };
  }

  // Level 3: consonant-skeleton equality (>= 4 chars) on the transliterated
  // transcript — the Urdu-script workhorse (سکندر -> skndr == sikandar).
  // Transliteration preserves token order/count, so translit token k is
  // original token k — the span always comes from the ORIGINAL token.
  const skeletonHits = [];
  const translitTokens = tokenizeWithSpans(transliterated);
  for (const customer of active) {
    const nameLower = voiceCleanText(customer.name).toLowerCase();
    const skeletons = nameLower.split(/\s+/).map(consonantSkeleton).filter((s) => s.length >= 4);
    if (!skeletons.length) continue;
    let hit = null;
    for (let k = 0; k < translitTokens.length; k += 1) {
      if (skeletons.includes(consonantSkeleton(translitTokens[k].text))) {
        const original = tokens[k];
        if (original) hit = { start: original.start, end: original.end };
        break;
      }
    }
    if (hit) skeletonHits.push({ customer, span: hit });
  }
  const skeletonKept = dropMethodNameHits(skeletonHits);
  if (skeletonKept.length === 1) {
    return { customerId: skeletonKept[0].customer.id, candidates: [], nameMatch: 'skeleton', nameSpan: skeletonKept[0].span };
  }
  if (skeletonKept.length > 1) {
    return {
      customerId: null,
      candidates: skeletonKept.slice(0, 5).map((s) => toCandidate(s.customer)),
      nameMatch: 'skeleton', nameSpan: null,
    };
  }

  // Level 4: fuzzy — edit distance <= 2 on Latin tokens >= 4 chars.
  const fuzzyHits = [];
  for (const customer of active) {
    const nameLower = voiceCleanText(customer.name).toLowerCase();
    const latinTokens = nameLower.split(/\s+/).filter((t) => t.length >= 4);
    let hit = null;
    for (const token of tokens) {
      if (token.text.length < 4) continue;
      if (latinTokens.some((nt) => editDistance(nt, token.text) <= 2)) {
        hit = { start: token.start, end: token.end };
        break;
      }
    }
    if (hit) fuzzyHits.push({ customer, span: hit });
  }
  const fuzzyKept = dropMethodNameHits(fuzzyHits);
  if (fuzzyKept.length === 1) {
    return { customerId: fuzzyKept[0].customer.id, candidates: [], nameMatch: 'fuzzy', nameSpan: fuzzyKept[0].span };
  }
  if (fuzzyKept.length > 1) {
    return {
      customerId: null,
      candidates: fuzzyKept.slice(0, 5).map((s) => toCandidate(s.customer)),
      nameMatch: 'fuzzy', nameSpan: null,
    };
  }
  return { customerId: null, candidates: [], nameMatch: 'none', nameSpan: null };
}

function toCandidate(customer) {
  return {
    id: customer.id,
    name: customer.name,
    mohalla: customer.mohalla || '',
    totalDuesCents: typeof customer.totalDuesCents === 'number' ? customer.totalDuesCents : null,
  };
}

// ---------------------------------------------------------------------------
// Amount figures: digit figures (Latin digits after normalizeOcrText) and
// number-word runs. Each figure: {value (rupees), start, end, rsPrefixed,
// fromWords, hadDecimal}.
// ---------------------------------------------------------------------------
const RS_PREFIX_WORDS = new Set(['rs', 'pkr', 'rupees', 'rupee', 'rupay', 'rupay', 'روپے', 'روپیہ']);

function collectFigures(tokens, normalized) {
  const figures = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    // Digit figure, optionally Rs-prefixed ("Rs 3000", "rs.3000", "3000").
    const digitMatch = token.text.match(/^(?:rs\.?|pkr|rupees?|rupay)?([\d,]+(?:\.\d{1,2})?)$/);
    if (digitMatch && /[\d]/.test(digitMatch[1])) {
      const raw = digitMatch[1].replace(/,/g, '');
      const hadDecimal = raw.includes('.');
      const value = Math.floor(parseFloat(raw));
      const prev = tokens[i - 1];
      const rsPrefixed = token.text.startsWith('rs') || token.text.startsWith('pkr')
        || (prev && RS_PREFIX_WORDS.has(prev.text));
      figures.push({
        value, start: token.start, end: token.end, rsPrefixed, fromWords: false, hadDecimal,
      });
      continue;
    }
    // Number-word run ("teen hazaar paanch so" -> 3500).
    const run = parseNumberWordRun(tokens, i);
    if (run) {
      figures.push({
        value: run.value,
        start: tokens[i].start,
        end: tokens[i + run.consumed - 1].end,
        rsPrefixed: false, fromWords: true, hadDecimal: false,
      });
      i += run.consumed - 1;
    }
  }
  return figures;
}

/**
 * Find the ONE remaining figure: the figure nearest an active bakaya word
 * (<= 2 tokens away; ties prefer the figure BEFORE the word — "1000 bakaya"
 * is the common order). A bakaya word that is itself negated ("kuch bakaya
 * nahi" = nothing left) claims no figure. Exactly one figure can be the
 * remaining; every other figure is an amount candidate.
 */
function findRemainingFigure(tokens, figures) {
  const activeWords = [];
  for (let k = 0; k < tokens.length; k += 1) {
    if (!REMAINING_WORDS.has(tokens[k].text)) continue;
    const negated = tokens.some((t, j) => REMAINING_NEGATIONS.has(t.text) && Math.abs(j - k) <= 2);
    if (!negated) activeWords.push(k);
  }
  if (!activeWords.length || !figures.length) return null;
  let best = null;
  for (const figure of figures) {
    const startIdx = tokens.findIndex((t) => t.start === figure.start);
    const endIdx = tokens.findIndex((t) => t.end === figure.end);
    let minDist = Infinity;
    let before = false;
    for (const w of activeWords) {
      const d = Math.min(
        startIdx >= 0 ? Math.abs(w - startIdx) : 99,
        endIdx >= 0 ? Math.abs(w - endIdx) : 99,
      );
      if (d < minDist) {
        minDist = d;
        before = (endIdx >= 0 ? endIdx : startIdx) < w;
      }
    }
    if (minDist > 2) continue;
    if (!best || minDist < best.dist || (minDist === best.dist && before && !best.before)) {
      best = { figure, dist: minDist, before };
    }
  }
  return best ? best.figure : null;
}

// ---------------------------------------------------------------------------
// parseTranscript — the main entry point.
// ---------------------------------------------------------------------------
export function parseTranscript(transcript, roster, opts = {}) {
  const warnings = [];
  const safeOpts = opts && typeof opts === 'object' ? opts : {};
  const rawTranscript = typeof transcript === 'string' ? transcript : '';
  const normalized = normalizeOcrText(rawTranscript).toLowerCase();
  const now = safeOpts.now instanceof Date && !Number.isNaN(safeOpts.now.getTime())
    ? safeOpts.now : new Date();
  const today = voiceValidDate(safeOpts.today) ? safeOpts.today : pakistanToday(now);
  const currentMonth = voiceValidMonth(safeOpts.currentMonth)
    ? safeOpts.currentMonth : today.slice(0, 7);
  const result = {
    transcript: normalized,
    rawTranscript,
    customerId: null,
    candidates: [],
    nameMatch: 'none',
    amount: null,
    amountCents: null,
    remaining: null,
    remainingCents: null,
    method: null,
    methodAmbiguous: false,
    month: null,
    date: today,
    warnings,
  };
  if (!normalized) {
    warnings.push('empty-transcript');
    return result;
  }

  const tokens = tokenizeWithSpans(normalized);

  // 1. Name — matched on the method-phrase-blanked text, so a method word
  // is never read as a customer name. Spans stay in original coordinates
  // (blanking preserves length).
  const nameText = blankMethodPhrases(normalized, tokens);
  const nameTokens = tokenizeWithSpans(nameText);
  const name = matchName(nameTokens, nameText, roster);
  result.customerId = name.customerId;
  result.candidates = name.candidates;
  result.nameMatch = name.nameMatch;
  if (name.nameMatch === 'fuzzy') warnings.push('name-fuzzy');
  if (name.nameMatch === 'archived') warnings.push('name-archived');
  if (name.nameMatch === 'none') warnings.push('no-name');

  // The name span is excised before method/month parsing so a name word
  // ("Hassan") is never read as a method word.
  let rest = normalized;
  if (name.nameSpan) rest = blankSpan(rest, name.nameSpan.start, name.nameSpan.end);

  // 2. Figures: exactly one figure is the remaining (nearest a bakaya word);
  // every other figure is an amount candidate. Prefer a figure AFTER the
  // name; fall back to one before it. Rs-prefixed beats a bare one.
  const figures = collectFigures(tokens, normalized);
  const remainingFigure = findRemainingFigure(tokens, figures);
  const amountCandidates = figures.filter((f) => f !== remainingFigure);
  let amountFigure = null;
  if (amountCandidates.length) {
    let pool = amountCandidates;
    if (name.nameSpan) {
      const after = amountCandidates.filter((f) => f.start > name.nameSpan.end);
      if (after.length) pool = after;
    }
    amountFigure = pool.find((f) => f.rsPrefixed) || pool[0];
  }
  // "kuch bakaya nahi" / "koi bakaya nahi" -> remaining 0 (no figure attached).
  if (!remainingFigure) {
    const hasRemainingWord = tokens.some((t) => REMAINING_WORDS.has(t.text));
    const hasNegation = tokens.some((t) => REMAINING_NEGATIONS.has(t.text));
    if (hasRemainingWord && hasNegation) {
      result.remaining = 0;
      result.remainingCents = 0;
    }
  }
  if (amountCandidates.length > 1
    && amountCandidates.filter((x) => x.rsPrefixed).length !== 1) {
    warnings.push('multiple-amounts');
  }
  if (amountFigure) {
    if (amountFigure.hadDecimal) warnings.push('amount-decimal-dropped');
    if (amountFigure.value < VOICE_MIN_AMOUNT || amountFigure.value > VOICE_MAX_AMOUNT) {
      warnings.push('amount-out-of-range');
    } else {
      result.amount = amountFigure.value;
      result.amountCents = Math.round(amountFigure.value * 100);
    }
  } else {
    warnings.push('no-amount');
  }
  if (remainingFigure) {
    if (remainingFigure.value < 0 || remainingFigure.value > VOICE_MAX_AMOUNT) {
      warnings.push('remaining-out-of-range');
    } else {
      result.remaining = remainingFigure.value;
      result.remainingCents = Math.round(remainingFigure.value * 100);
    }
  }

  // 3. Method (on the name-excised text).
  const method = parseMethod(rest);
  result.method = method.method;
  result.methodAmbiguous = !!method.ambiguous;
  if (method.ambiguous) warnings.push(`method-ambiguous-${method.ambiguousWord || 'unknown'}`);
  // Two distinct spoken methods ("cash jazzcash") must not silently pick
  // one by rule order. Phrase-scan consumes longest phrases first; a bare
  // Cash beside a shop-cash phrase is the same cash, not a conflict.
  {
    const restToks = tokenizeWithSpans(rest).map((t) => t.text);
    const used = new Array(restToks.length).fill(false);
    const found = new Set();
    const phrases = VOICE_METHOD_RULES
      .flatMap((r) => r.words.map((w) => ({ words: w.split(' '), method: r.method })))
      .sort((a, b) => b.words.length - a.words.length);
    for (const ph of phrases) {
      for (let i = 0; i + ph.words.length <= restToks.length; i += 1) {
        if (ph.words.every((w, k) => !used[i + k] && restToks[i + k] === w)) {
          ph.words.forEach((w, k) => { used[i + k] = true; });
          found.add(ph.method);
        }
      }
    }
    if (found.has('Cash') && [...found].some((m) => m.startsWith('Cash at '))) {
      found.delete('Cash');
    }
    if (found.size > 1) {
      result.method = null;
      result.methodAmbiguous = true;
      warnings.push('method-ambiguous-multiple');
    }
  }

  // 4. Month (on the name-excised text). "is mahine" -> current month.
  const restTokens = tokenizeWithSpans(rest);
  for (let i = 0; i < restTokens.length; i += 1) {
    const token = restTokens[i];
    const next = restTokens[i + 1];
    // 'mai' is also Roman Urdu for "I" — "mai ne" is a person, not May.
    if (token.text === 'mai' && next && next.text === 'ne') continue;
    const month = monthForWord(token.text, currentMonth);
    if (month) { result.month = month; break; }
    if (CURRENT_MONTH_WORDS.has(token.text)) {
      // "is mahine" / "is month" — needs the pair, or 'is' + month word.
      if (next && (next.text === 'mahine' || next.text === 'maheene' || next.text === 'month' || next.text === 'مہینے' || next.text === 'مہینہ')) {
        result.month = currentMonth;
        break;
      }
      if (token.text === 'mahine' || token.text === 'maheene' || token.text === 'month' || token.text === 'مہینے' || token.text === 'مہینہ') {
        result.month = currentMonth;
        break;
      }
    }
    if (LAST_MONTH_WORDS.has(token.text)) {
      if (next && (next.text === 'mahine' || next.text === 'maheene' || next.text === 'month' || next.text === 'مہینے' || next.text === 'مہینہ')) {
        const [y, m] = currentMonth.split('-').map(Number);
        const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
        result.month = prev;
        break;
      }
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// voiceSaveDecision — the high-confidence auto-save gate. Auto-save only when
// EVERY check passes; anything else goes to the confirmation sheet.
// ctx: { totalDuesCents, openMonths[], currentMonth, largeCashThresholdCents }
// ---------------------------------------------------------------------------
export function voiceSaveDecision(parsed, ctx = {}) {
  const reasons = [];
  const safeCtx = ctx && typeof ctx === 'object' ? ctx : {};
  const totalDuesCents = Number.isInteger(safeCtx.totalDuesCents)
    && safeCtx.totalDuesCents >= 0 ? safeCtx.totalDuesCents : null;
  const openMonths = Array.isArray(safeCtx.openMonths)
    ? safeCtx.openMonths.filter(voiceValidMonth) : [];
  const currentMonth = voiceValidMonth(safeCtx.currentMonth)
    ? safeCtx.currentMonth : null;
  const largeCashThresholdCents = safeCtx.largeCashThresholdCents === undefined
    ? 1000000 // PKR 10,000 default
    : (Number.isInteger(safeCtx.largeCashThresholdCents)
      && safeCtx.largeCashThresholdCents > 0
      ? safeCtx.largeCashThresholdCents : null);
  if (largeCashThresholdCents === null) reasons.push('damaged-context');

  if (!parsed || typeof parsed !== 'object') return { decision: 'sheet', reasons: ['no-parse'] };
  if (parsed.customerId && voiceIsPlaceholderId(parsed.customerId)) {
    reasons.push('placeholder-customer');
  }
  if (Array.isArray(parsed.warnings) && parsed.warnings.includes('multiple-amounts')) {
    reasons.push('multiple-amounts');
  }
  const amountSane = Number.isInteger(parsed.amount)
    && parsed.amount >= VOICE_MIN_AMOUNT && parsed.amount <= VOICE_MAX_AMOUNT
    && parsed.amountCents === parsed.amount * 100;
  if (parsed.amount != null && !amountSane) reasons.push('damaged-amount');
  const remainingSane = parsed.remaining == null
    || (Number.isInteger(parsed.remaining) && parsed.remaining >= 0
      && parsed.remaining <= VOICE_MAX_AMOUNT
      && parsed.remainingCents === parsed.remaining * 100);
  if (!remainingSane) reasons.push('damaged-remaining');
  if (parsed.method && !PAYMENT_METHODS.includes(parsed.method)) {
    reasons.push('unknown-method');
  }
  if (!parsed.customerId && parsed.candidates && parsed.candidates.length > 1) {
    reasons.push('ambiguous-name');
  } else if (!parsed.customerId) {
    reasons.push(parsed.nameMatch === 'archived' ? 'name-archived' : 'no-name-match');
  }
  if (parsed.nameMatch === 'fuzzy') reasons.push('name-fuzzy');
  if (parsed.amount == null || parsed.amountCents == null) {
    reasons.push(parsed.warnings && parsed.warnings.includes('amount-out-of-range') ? 'amount-out-of-range' : 'no-amount');
  }
  if (parsed.methodAmbiguous) reasons.push('method-ambiguous');
  if (!parsed.method) reasons.push('no-method');
  if (parsed.method && isDigitalPaymentMethod(parsed.method)) reasons.push('digital-needs-tid');
  if (totalDuesCents == null) {
    reasons.push('no-dues-info');
  } else if (totalDuesCents <= 0) {
    reasons.push('no-dues');
  } else if (parsed.amountCents != null && parsed.amountCents > totalDuesCents) {
    reasons.push('amount-exceeds-dues');
  }
  // Dues cross-check: spoken amount + spoken remaining must equal dues.
  if (parsed.remainingCents != null && parsed.amountCents != null && totalDuesCents != null) {
    if (parsed.amountCents + parsed.remainingCents !== totalDuesCents) {
      reasons.push('dues-mismatch');
    }
  }
  if (parsed.method === 'Cash' && parsed.amountCents != null
    && largeCashThresholdCents !== null
    && parsed.amountCents > largeCashThresholdCents) {
    reasons.push('large-cash-needs-approval');
  }
  if (parsed.month && currentMonth && !openMonths.includes(parsed.month) && parsed.month !== currentMonth) {
    reasons.push('month-not-open');
  }
  return { decision: reasons.length ? 'sheet' : 'auto', reasons };
}

export { PAYMENT_METHODS };
