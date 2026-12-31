/**
 * business-mashir.js — Business Khooji (AI business advisor) pure core.
 *
 * Chief faisla 2026-12-29: no paid key. Chief's own Google Gemini Pro
 * account key, entered in the app like Music Downloader, tested and saved
 * on the phone only (gemini-keys.js store, localStorage `aiGeminiKeys`).
 * Billing is not a condition; the Free/Pro limits are written plainly in
 * the UI. Only aggregate numbers ever leave the phone.
 *
 * Privacy is structural, not a promise: buildBusinessMashirAggregate()
 * reads the ledger but copies ONLY whitelisted aggregate numbers into the
 * payload. Customer name / phone / address / CNIC / one customer's amount
 * are never read into the payload object, so they cannot be sent. The
 * test suite proves pattern-fake names/numbers stay absent.
 *
 * This module is pure (no DOM). Storage and the provider call are
 * injected so tests run against fakes. The key itself never passes
 * through here — callGemini (gemini-keys.js) owns key selection.
 *
 * Batch 23 allocation parity: baqi / billed / bill counts / baqaya-age
 * ab apna hisaab nahi — dashboard wala allocation engine
 * (core.js calculatePaymentAllocations) hi chalta hai, taake advance
 * credit, discount, reversal aur duplicate-copy ka asar Khooji aur
 * dashboard par ek jaisa ho. Voided ki har shakl shared
 * isVoidedPayment se parkhi jati hai. Ticket/addon/manual hissa
 * collectionBreakdown mein alag labelled hai, manual baqaya aur
 * installation pending otherDues mein alag — ek customer wali raqam
 * har jagah roki jati hai (headlineSuppressed).
 *
 * Batch 24 (researcher K1-K7): chhota-harf naam + ka/ki/ko/se, Urdu
 * script naam + کا/کی/کو/سے aur customer/baqaya/wala ke saath 3-4
 * digit raqam par warning; roadmap step giray to wajah ki gintee
 * (roadmapDropped, step ka text kabhi nahi); prompt mein sawal ek
 * dafa (JSON mein dobara nahi); roadmap cap par naye step ki gintee
 * saaf; chart mein negative munafa alag nishan ke saath.
 *
 * Batch 26 (researcher): duplicate record (ek hi customer id do
 * record) contributor gintee mein ek hi shakhs hai — headline
 * suppression index par nahi, normalized id token par hai, rakam
 * jama dashboard wali hi rehti hai. Naam warning ne/par/wala aur
 * نے/پر/والا par bhi. Payload dashboard se mutazaad nahi: baghair
 * reversal-link negative satar collection nahi ghatati (asal linked
 * reversal net rehta hai), '2026-1' canonical mahina gintaa hai,
 * aanay walay mahinay ka bill baqayaAge.futureMonth mein alag hai
 * (currentMonth mein nahi), aur is mahinay ke unpriced bill sirf
 * gintee (unpricedBills) jatay hain taake settlement priced hadd
 * saaf rahe. Hukm zabaan Roman verb shaklein (qeemat barhana,
 * connection band karna chahiye) bhi pakarti hai.
 *
 * Batch 27 (researcher): adhoora/blocked jawab (finishReason
 * MAX_TOKENS/safety) save nahi hota, roadmap nahi badalta, aur
 * "{" se shuru adhoora JSON plain mashwara nahi banta; naam subject
 * kitna/kitni/kitne/kab aur کتنا/کتنی/کتنے/کب par bhi warning hai;
 * jawab ki lafzon wali raqam (paanch lakh / پانچ لاکھ) bhi payload
 * ke asal numeric field se milni chahiye — sawal/roadmap/purana
 * mashwara ke text number allowed nahi; salary lafz category mein
 * kahin bhi ho shakhs token hai aur unknown category ka contributor
 * usi normalized category text hai, entry nahi. Phone guard harf
 * ghusa number (0300x1234567, 03OO1234567) bhi rokta hai, aur hukm
 * zabaan rate/package mehnga + English increase prices bhi pakarti
 * hai. Haddain waisi hi: sirf majmooi number preview+confirm ke
 * baad, naam/phone/pata/CNIC/ek ki raqam kabhi nahi, mashwara sirf
 * mashwara, record/paisa auto-change kabhi nahi.
 *
 * Batch 28 (researcher): phone/CNIC chhotay harf-lafz separator
 * paar bhi exact parkha jata hai ('35202 x 1234567 x 1',
 * '0300 dash 1234567'); naam subject fe'l shakl ('patternfake bill
 * nahi deta', Urdu wali) warning hai; ek shakhs ki raqam wala
 * roadmap step / purana mashwara amount wajah se girta hai
 * (majmooi raqam preview mein asal text ke saath dikh kar jati
 * hai); preview satrein payload ka har bheja field dikhati hain —
 * breakdown, category, baqaya-age, settlement, unpriced, expected
 * profit, kul/archived gintee, roadmap/purana asal text, roka gaya
 * pichhla mahina labelled, held gintee category/age samait; hukm
 * shaklein kaatna/nikaalna + Urdu + English cut/remove bhi; lafz
 * raqam dhai/saade/paune aur Indian comma grouping (2,50,000)
 * exact parhi jati hai; mukammal English mashwara Urdu-script
 * tanasub par rukta hai, wajah + retry ke saath. Haddain waisi hi.
 *
 * Batch 29 (researcher chart baqaya/delta): kul baqaya ka farq
 * pichhle mahine ke hisse (baqi.previous) se nahi niklta — baqaya
 * bar par previous/delta nahi, sirf hisse satar (is mahina /
 * pichhla / purana+manual+aanay wala residual; residual negative
 * ho to satar rukti hai). Jaari mahina asOfDay/daysInMonth ke
 * saath jata hai taake Gemini adhooray mahinay ko poore pichhle
 * se girawat na samjhe; collection/munafa farq chart par pichhle
 * mahine ke pehle utnay hi dinon (same-days) se hai — same-days
 * sirf phone ke local chart mein hai, bheje payload mein nahi,
 * is liye suppression ka bojh nahi. Farq raqam hamesha dikhti
 * hai; percent sirf bunyaad positive, sign-flip na ho aur hadd
 * ke andar ho, warna lafz (nuqsan se munafa / pichhla zero /
 * chhoti bunyaad). Bar scale mein previous bhi shamil hai,
 * marker + legend ke saath; customer 115/130 shakl mein naye/
 * chhoray note samait. Haddain waisi hi.
 *
 * Batch 30 (researcher kharcha category delta + canonical):
 * pichhle mahine ki kharcha categories bhi wohi foldSmallCells
 * hifazat se expenses.byCategoryPrevious mein jati hain (residual
 * complementary; na banay to null + byCategoryPreviousSuppressed),
 * chart mein kharcha bar aur category satrein same-days bunyaad
 * par hain (same-days sirf phone ke localChart mein, sanitize
 * hatata hai), delta sirf dono taraf named/shown category par —
 * folded raqam subtraction se nahi khulti. Naam warning darmiyani
 * known cheez (baqaya/bill/collection/wasooli, بقایا/بل/وصولی)
 * ke baad kitna/kab/fe'l par bhi hai, aam sawal mehfooz hai.
 * Collection dashboard canonical reader par hai
 * (canonicalPaymentDate, canonicalMoneyCents, paymentCopyKey —
 * slash/Urdu-digit tareekh, '1,000' raqam, copy ki har shakl ek
 * dafa, Feb31 andazay se kisi mahinay mein nahi). Archived har
 * jagah isArchivedCustomer se hai (archived:'false' zinda hai)
 * aur kharcha raqam canonicalMoneyCents se hai; kharcha tareekh
 * dashboard qaiday (mahina slice) se aagay nahi badli. Haddain
 * waisi hi: key sirf phone, backup kabhi nahi; sirf majmooi
 * number preview+confirm ke baad; naam/phone/CNIC/ek ki raqam
 * kabhi nahi; mashwara sirf mashwara, faisla Chief ka.
 *
 * Batch 31 (researcher zero-contributor + lafz-raqam + jawab
 * validation + naye/chhoray canonical): zero-raqam kharcha entry
 * contributor/cell nahi banati (Salary asal + zero doosra shakhs
 * named nahi khulta; Other/Cable zero padding bhi nahi; negative
 * refund asal contributor rehta hai) — jaari/pichhla/same-days
 * teenon shaklein. Lafzon wali raqam (paanch lakh / پانچ لاکھ)
 * warning aur ek-shakhs jaanch mein hai, majmooi shakl roadmap
 * par chalti hai, gintee shakl (teen hazar customer) nahi
 * phansti; owes shakhs-fe'l hai. Jawab mein saal payload ke
 * mahinon ke ±1 saal tak jaiz hai ('2026 lakh' ghari raqam hi
 * hai), Urdu hukm دو shaklein (بند کر دو) bhi rukti hain, aur
 * English rok mashwara ke saath qadam/steps par bhi hai. Naye/
 * chhoray gintee dashboard qaiday par hai: canonical tareekh
 * (slash/Urdu digit, namumkin bahar), connection pehle warna
 * addedOn, duplicate canonical id ek dafa, archived dashboard
 * gone pehchan se. Provider throw wajah ke saath rukta hai
 * (retry button waisa hi), same-days label pichhle mahine ke
 * asal dinon par hai (Feb 28). Haddain waisi hi.
 */

import {
  calculatePaymentAllocations, canonicalBillMonth, manualBaqayaOutstandingCents,
  paymentTicketChargeCents, paymentAddonChargeCents, paymentManualBaqayaCents,
  canonicalPaymentDate, canonicalMoneyCents, paymentCopyKey, isArchivedCustomer
} from './core.js';
import { isVoidedPayment } from './payment-void-audit.js';
import { reversalLinkOf } from './reversal-link.js';

export const MASHIR_ADVICE_STORAGE_KEY = 'sisp_business_mashir_advice_v1';
export const MASHIR_ROADMAP_STORAGE_KEY = 'sisp_business_mashir_roadmap_v1';
export const MASHIR_MAX_ROADMAP_STEPS = 20;

// Expense categories are whitelisted (mirrors phase3.js EXPENSE_CATEGORIES)
// so a free-text category typed by hand can never smuggle a name out;
// anything unknown folds into "Other expenses" as a bare total.
// Batch 21 P0: "Salary — <naam>" categories NEVER leave with the name —
// every salary entry folds into one majmooi "Salary" total. A breakdown
// cell built from fewer than MASHIR_MIN_BUCKET_BILLS bills/entries can be
// one person's exact amount, so small expense categories fold into
// "Other expenses" and small baqaya-age buckets fold into "otherAge"
// (complementary folding: the residual bucket itself must also reach the
// minimum, otherwise total-minus-named would reveal it by subtraction;
// when even that is impossible the breakdown amount is rok diya jata hai
// — amount: null — rather than sent).
export const MASHIR_EXPENSE_CATEGORIES = Object.freeze([
  'Nayatel bill', 'Electricity', 'Salary — Saad', 'Salary — Umair', 'Cable',
  'ONU', 'Routers', 'Charger', 'Repairs', 'OLT', 'Tools',
  'RADIUS server bill', 'Other expenses'
]);
export const MASHIR_MIN_BUCKET_BILLS = 3;
export const MASHIR_SALARY_CATEGORY = 'Salary';
export const MASHIR_OTHER_CATEGORY = 'Other expenses';

// Batch 27: salary lafz category mein kahin bhi ho — "Salary
// PatternFake", "Salary (PatternFake)", "PatternFake salary",
// "Salary — PatternFake" sab ek hi shakhs token hain. Tankhwah /
// تنخواہ bhi wahi tankhwah hai, woh bhi Salary majmooi mein jati
// hai. "Salaryman" jaisa jura lafz salary nahi hai (word boundary).
const SALARY_WORD_RE = /\b(?:salary|tankhwah)\b|تنخواہ/i;
const SALARY_GENERIC_WORDS = new Set([
  'monthly', 'mahina', 'mahinay', 'staff', 'expense', 'expenses',
  'payment', 'paid', 'total', 'majmooi', 'kharcha', 'kharchay'
]);

/**
 * Output category for one expense: salary names stripped, unknowns Other.
 * Batch 22: salary shakhs ki tadaad bhi ginni jati hai (naam kabhi bahar
 * nahi jata, sirf andar distinct gintee ke liye) — ek hi shakhs ki teen
 * salary entries bhi ek shakhs ki tankhwah hai, teen ki majmooi nahi.
 * Bina naam wali "Salary" ek ghair-maloom shakhs ginni jati hai.
 * Batch 27: salary lafz kahin bhi ho to baqi text shakhs token hai
 * (generic lafz — monthly/staff/expense — shakhs nahi hain); aur
 * unknown category ka contributor usi normalized category text hai,
 * har entry alag nahi — ek hi unknown category ki teen entries ek
 * hi zariya/shakhs ho sakti hain, un ki exact raqam headline ya
 * Other se nahi khulti. Teen mukhtalif unknown category teen
 * contributor hain, un ka Other majmooi chalta hai. Known whitelist
 * category ki har entry apna contributor rehti hai.
 */
function mashirExpenseCategory(rawCategory) {
  const category = String(rawCategory ?? '').trim();
  if (SALARY_WORD_RE.test(category)) {
    const person = category
      .replace(/\b(?:salary|tankhwah)\b/gi, ' ')
      .replace(/تنخواہ/g, ' ')
      .replace(/['’]s\b/gi, ' ')
      .toLocaleLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
      .split(/\s+/)
      .filter((word) => word && !SALARY_GENERIC_WORDS.has(word))
      .join(' ');
    return {
      category: MASHIR_SALARY_CATEGORY,
      person: person || 'unknown',
      contributor: null
    };
  }
  if (MASHIR_EXPENSE_CATEGORIES.includes(category)) {
    return { category, person: null, contributor: null };
  }
  const normalized = category.toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
  return {
    category: MASHIR_OTHER_CATEGORY,
    person: null,
    contributor: `unknown:${normalized}`
  };
}

/**
 * Folds breakdown cells smaller than the minimum into the residual cell.
 * cells: [{ key, count, amount, exempt, forceFold, contributors }] —
 * exempt cells (majmooi Salary from 2+ shakhs: already an aggregate of
 * more than one person) stay named; forceFold cells (ek shakhs ki
 * salary, chahe entries kitni bhi hon) hamesha milti hain. Batch 22:
 * hadd entries/bills par nahi, distinct contributors par hai —
 * contributors ek andar ka Set hai (customer index / salary shakhs /
 * expense entry token), kabhi payload mein nahi jata. Ek customer ke
 * teen bill ek hi shakhs ki raqam hai. If the residual still has
 * < minimum distinct contributors while named cells remain, the
 * smallest named cell folds too (complementary suppression), so the
 * residual can never be derived by subtraction. Returns
 * { named: Map, residual: {count, amount|null} } where a null residual
 * amount means "rok diya" (too few contributors to show safely).
 */
function foldSmallCells(cells, residualKey) {
  const effective = (cell) => (cell.contributors ? cell.contributors.size : cell.count);
  const named = new Map();
  let residualCount = 0;
  let residualAmount = 0;
  const residualContributors = new Set();
  let residualHasContributors = false;
  const foldable = [];
  const foldIntoResidual = (cell) => {
    residualCount += cell.count;
    residualAmount += cell.amount;
    if (cell.contributors) {
      residualHasContributors = true;
      for (const token of cell.contributors) residualContributors.add(token);
    }
  };
  for (const cell of cells) {
    if (cell.key === residualKey || cell.forceFold
        || (!cell.exempt && effective(cell) < MASHIR_MIN_BUCKET_BILLS)) {
      foldIntoResidual(cell);
    } else {
      named.set(cell.key, cell);
      if (!cell.exempt) foldable.push(cell);
    }
  }
  const residualEffective = () => (residualHasContributors ? residualContributors.size : residualCount);
  foldable.sort((a, b) => effective(a) - effective(b) || a.amount - b.amount);
  // Aakhri raasta: exempt cell (majmooi Salary) bhi mil jaye, warna
  // total-minus-Salary se chhoti category ki raqam khul jayegi.
  const exemptFoldable = [...named.values()].filter((cell) => cell.exempt);
  while (residualCount > 0 && residualEffective() < MASHIR_MIN_BUCKET_BILLS
      && (foldable.length || exemptFoldable.length)) {
    const cell = foldable.length ? foldable.shift() : exemptFoldable.shift();
    named.delete(cell.key);
    foldIntoResidual(cell);
  }
  const residualShown = residualEffective() >= MASHIR_MIN_BUCKET_BILLS;
  return {
    named,
    residual: {
      count: residualCount,
      amount: residualCount === 0 ? 0 : (residualShown ? round2(residualAmount) : null)
    }
  };
}

function defaultStorage() {
  if (typeof globalThis === 'undefined') return null;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
const round2 = (value) => Math.round(num(value) * 100) / 100;
const monthOf = (value) => {
  const text = String(value ?? '');
  return /^\d{4}-\d{2}/.test(text) ? text.slice(0, 7) : '';
};
// Batch 29 same-days: tareekh ka din (YYYY-MM-DD), warna null —
// din maloom na ho to woh satar same-days mein nahi gini jati.
const dayOf = (value) => {
  const match = /^\d{4}-\d{2}-(\d{2})/.exec(String(value ?? ''));
  if (!match) return null;
  const day = Number(match[1]);
  return day >= 1 && day <= 31 ? day : null;
};

export function mashirMonthKey(date = new Date()) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function mashirDayKey(date = new Date()) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  return `${mashirMonthKey(d)}-${String(d.getDate()).padStart(2, '0')}`;
}

function shiftMonth(month, delta) {
  const [year, mon] = month.split('-').map(Number);
  const d = new Date(year, mon - 1 + delta, 1);
  return mashirMonthKey(d);
}

function monthAge(currentMonth, month) {
  const [cy, cm] = currentMonth.split('-').map(Number);
  const [y, m] = month.split('-').map(Number);
  return (cy - y) * 12 + (cm - m);
}

/**
 * Recorded installation fee amount: finite number >= 0 (numeric string
 * bhi), warna null — record na ho to pending andazay se nahi banta
 * (dashboard-install-pending wali hi tareef).
 */
function recordedFeeAmount(value) {
  let n = null;
  if (typeof value === 'number') n = value;
  else if (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim())) n = Number(value.trim());
  if (n === null || !Number.isFinite(n) || n < 0) return null;
  return round2(n);
}

/**
 * Headline/bucket suppression ka contributor token (Batch 26): ek hi
 * customer id walay duplicate record ek hi shakhs hain — index par
 * gintee do contributor bana kar ek shakhs ki raqam headline mein
 * khol deti thi. Id normalized hai (trim, chhota harf, adad wali id
 * ke aglay zero khatam: '001' aur 1 ek hi), id na ho ya shakl ajeeb
 * ho to index token. Token sirf andar ki gintee hai, payload mein
 * kabhi nahi jata; phone kabhi nahi parha jata.
 */
function contributorToken(customer, customerIndex) {
  const raw = customer?.id;
  if (typeof raw === 'string' || typeof raw === 'number') {
    const text = String(raw).trim().toLocaleLowerCase();
    if (text) return `id:${/^\d+$/.test(text) ? String(Number(text)) : text}`;
  }
  return `idx:${customerIndex}`;
}

/**
 * Batch 31 naye/chhoray canonical qaida — dashboard
 * new-customers strip (dashboard-new-customers.js) wali hi
 * pehchan, yahan dohraai gayi hai taake pure core UI module na
 * kheenche: canonical tareekh (slash/dot, Urdu/Arabic/fullwidth
 * digit, bracket/invisible saaf; namumkin tareekh — Dec 32,
 * Feb 31 — khaali hai, andazay se kisi mahinay mein nahi jati),
 * placeholder, snake_case field, dashboard gone pehchan
 * (archived/isArchived/isDeleted/status deleted/cancelled...)
 * aur canonical customer id ('C-001' aur 'c-1' ek hi, '#7' aur
 * 7 ek hi) duplicate gintee ke liye. Asal record kabhi badla
 * nahi jata; ye sirf parhna hai.
 */
const mashirSafeGet = (obj, key) => {
  try { return obj?.[key]; } catch { return undefined; }
};
const mashirStripInvisible = (value) => String(value ?? '')
  .replace(/[\u034f\ufe0f\u061d\u0640\u00ad\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '');
const mashirCleanText = (value) => {
  let text = mashirStripInvisible(value).replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i += 1) {
    const match = /^([\[({])(.*)([\])}])$/.exec(text);
    if (!match || '([{'.indexOf(match[1]) !== ')]}'.indexOf(match[3])) break;
    text = mashirStripInvisible(match[2]).replace(/\s+/g, ' ').trim();
  }
  return text;
};
const mashirFoldKey = (value) => (typeof value === 'string'
  ? mashirStripInvisible(value.normalize('NFKC'))
    .trim().toLowerCase().replace(/^[\[({]+|[\])}]+$/g, '')
    .replace(/[.!?\u061f\u060c,;:()[\]]+$/u, '').trim()
  : '');
const mashirFlagTrue = (value) => value === true || value === 1
  || (typeof value === 'string' && ['true', 'yes', 'y', '1', 'on', 'haan', 'han', 'free',
    'free connection', '\u0645\u0641\u062a', '\u06c1\u0627\u06ba']
    .includes(mashirFoldKey(foldMashirDigits(value))));
const MASHIR_PLACEHOLDER_KEYS = new Set(['', '-', '--', '\u2014', '\u2013', '...', '?', '\u061f',
  'n/a', 'na', 'null', 'none', 'nil', 'unknown', 'not set', 'notset', 'tbd',
  '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
const mashirIsPlaceholder = (value) => {
  if (typeof value !== 'string') return false;
  const key = mashirFoldKey(value);
  if (MASHIR_PLACEHOLDER_KEYS.has(key)) return true;
  const parts = key.replace(/n\/a/g, 'na')
    .split(/\s*(?:\/|\||,|;|-|\u2013|\u2014)\s*/).filter(Boolean);
  return parts.length > 1 && parts.every((part) => MASHIR_PLACEHOLDER_KEYS.has(part));
};
const mashirPickField = (obj, keys) => {
  for (const key of keys) {
    const value = mashirSafeGet(obj, key);
    if (value !== null && value !== undefined && !mashirIsPlaceholder(value)
      && !(typeof value === 'string' && !value.trim())) return value;
  }
  return undefined;
};
const MASHIR_GONE_KEYS = new Set(
  ['deleted', 'voided', 'trashed', 'archived', 'cancelled', 'canceled']);
const mashirIsGoneCustomer = (customer) => mashirFlagTrue(mashirSafeGet(customer, 'archived'))
  || MASHIR_GONE_KEYS.has(mashirFoldKey(mashirSafeGet(customer, 'archived')))
  || mashirFlagTrue(mashirSafeGet(customer, 'isArchived'))
  || mashirFlagTrue(mashirSafeGet(customer, 'is_archived'))
  || mashirFlagTrue(mashirSafeGet(customer, 'isDeleted'))
  || mashirFlagTrue(mashirSafeGet(customer, 'is_deleted'))
  || mashirFoldKey(mashirSafeGet(customer, 'status')).split(/\s*(?:\/|\||,)\s*/)
    .some((part) => MASHIR_GONE_KEYS.has(part));
const mashirCanonicalCustomerId = (value) => {
  const text = mashirCleanText(String(value).normalize('NFKC'))
    .replace(/^#/, '').trim().toLowerCase();
  const match = /^([^0-9]*)([0-9]+)$/.exec(text);
  return match ? `${match[1]}${match[2].replace(/^0+(?=\d)/, '')}` : text;
};
function mashirValidDateKey(value) {
  if (typeof value !== 'string') return '';
  const raw = foldMashirDigits(mashirCleanText(value)).replace(/\//g, '-')
    .replace(/(\d)\.(\d)/g, (m, a, b) => `${a}-${b}`)
    .replace(/(\d)\.(\d)/g, (m, a, b) => `${a}-${b}`);
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(raw);
  if (!match) return '';
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 1990 || year > 2100) return '';
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return days && day >= 1 && day <= days ? raw.slice(0, 10) : '';
}

/**
 * Allocation engine ke liye mehfooz scoped copy: asal record ko haath
 * nahi lagta, sirf woh shaklein theek hoti hain jin par engine ruk
 * sakta hai (month/date/id missing) aur voided ki har shakl
 * ('true'/'yes'/1/...) shared isVoidedPayment se voided:true banti
 * hai — engine khud sirf ===true dekhta hai, is liye ye normalization
 * Khooji ki taraf se hai. Naam/phone/pata copy mein rehte hain magar
 * payload mein kabhi nahi parhe jatay (summary sirf number deta hai).
 * Batch 26: mahina canonicalBillMonth se canonical banta hai —
 * '2026-1' wahi mahina hai jo dashboard gintaa hai, scoped copy se
 * gira nahi diya jata; namumkin mahina (2026-13) phir bhi bahar hai.
 */
function engineScopedCustomers(customers) {
  return customers.map((customer, customerIndex) => {
    const bills = (Array.isArray(customer?.bills) ? customer.bills : [])
      .filter((bill) => bill && typeof bill === 'object'
        && canonicalBillMonth(bill.month) !== null)
      .map((bill, billIndex) => ({
        ...bill,
        month: canonicalBillMonth(bill.month),
        payments: (Array.isArray(bill.payments) ? bill.payments : [])
          .filter((payment) => payment && typeof payment === 'object')
          .map((payment, paymentIndex) => ({
            ...payment,
            // Batch 30: copy pehchan paymentCopyKey hai — id ki
            // asal shakl (' p1 ' ya adad wali id) scoped copy mein
            // mehfooz rehti hai taake engine bhi copy ek dafa
            // ginay; sirf ghayab id par andar ka token banta hai.
            id: (typeof payment.id === 'string' && payment.id.trim())
              ? payment.id
              : (typeof payment.id === 'number' && Number.isFinite(payment.id)
                ? String(payment.id)
                : `mashir-payment-${customerIndex}-${billIndex}-${paymentIndex}`),
            date: typeof payment.date === 'string' ? payment.date : '',
            ...(isVoidedPayment(payment) ? { voided: true } : {})
          }))
      }));
    return {
      ...(customer && typeof customer === 'object' ? customer : {}),
      id: customer?.id ?? `mashir-customer-${customerIndex}`,
      bills
    };
  });
}

/**
 * Builds the ONLY payload that may leave the phone: aggregate numbers.
 *
 * Definitions (kept plain so Chief can trust the figures):
 * - billed: allocation engine ka billAmount (base + late/shifting fee)
 *   us mahinay ke ghair-archived bills ka majmooa.
 * - collection: cash received in that month (payment date month),
 *   voided receipts (har shakl) excluded, exact duplicate copy ek
 *   dafa, baghair reversal-link negative satar bahar (asal linked
 *   reversal net) — dashboard wali hi tareef. Ticket/addon/manual hissa
 *   collectionBreakdown mein alag labelled hai; billCash baqi cash hai
 *   (purana baqaya aur advance wasooli samait).
 * - baqi (month) / bill counts / baqayaAge: allocation engine ke
 *   balanceDue se — advance credit aagay/pichhle arrears par, discount
 *   aur reversal engine ke usool se lagtay hain, apna hisaab nahi.
 * - totalBaqaya: dashboard total-due jab caller de (KPI se exact);
 *   warna engine bill baqaya + manual baqaya outstanding (dashboard
 *   wali hi jama). Manual hissa otherDues.manualBaqaya mein alag
 *   labelled hai; installationFeePendingRecorded baqi.total mein
 *   shamil NAHI, alag labelled hai.
 * - munafa: collection minus expenses for the month (cash basis);
 *   negative means nuqsan. expectedPackageProfit dashboard ka
 *   estimate hai, sirf tab jata hai jab complete profit profiles ki
 *   gintee maloom ho aur 2 ya zyada ho — ek customer ka munafa kabhi
 *   nahi, gintee na mile to bhi roka gaya (safe).
 * - collectionRatePercent: is mahinay ki cash / is mahinay ka billed
 *   (purani wasooli ki wajah se 100 se zyada ho sakta hai);
 *   currentMonthSettlementPercent: is mahinay ke bill par lagi
 *   cash/credit / billed (engine se, 100 se zyada nahi).
 * - paid/unpaid/partial: current-month priced bill counts (engine
 *   status: balance 0 paid, kuch laga ho to partial, warna unpaid).
 *   unpricedBills is mahinay ke baghair-qeemat billon ki sirf gintee
 *   hai; settlement priced hadd par hai.
 * - baqayaAge: counts + totals of bills still owing, by bill age;
 *   aanay walay mahinay ka bill futureMonth bucket mein alag hai.
 * - expenses.byCategoryCurrent jaari (adhooray) mahine ki aur
 *   byCategoryPrevious pichhle poore mahine ki category raqmain
 *   hain, dono wohi fold hifazat se; pichhla breakdown na banay
 *   to null + byCategoryPreviousSuppressed. Category ghayab ho
 *   to zero nahi — chhoti tadaad mein Other mein mili ho sakti
 *   hai, is liye delta sirf dono taraf named/shown par hai.
 *
 * Batch 22 headline suppression: breakdown rokna kaafi nahi tha —
 * baqi.current/total, expenses.current aur munafa.current exact jatay
 * thay, ek unpaid bill ya ek shakhs ki salary headline se khul jati
 * thi. Ab har headline number distinct contributors (customer / salary
 * shakhs / expense entry) par parkha jata hai: ek contributor wali
 * raqam null jati hai (headlineSuppressed mein naam ke saath, taake
 * null zero na samjha jaye), aur subtraction walay saathi number bhi
 * roke jatay hain (munafa = collection − expenses, baqi.total =
 * current + previous + purana, billed − collection ≈ baqi). Chart
 * ke liye forLocalChart sirf phone par dikhanay ke number deta hai —
 * woh payload bhejna mana hai, prompt builder usay rok deta hai.
 *
 * @param {Object} state — ledger state (customers, expenses)
 * @param {Object} [options] — { referenceDate, dashboard, roadmap, previousAdvice, question, forLocalChart }
 * @returns {Object} aggregate payload (numbers + month/category/step text only)
 */
export function buildBusinessMashirAggregate(state, options = {}) {
  const referenceDate = options.referenceDate instanceof Date
    && !Number.isNaN(options.referenceDate.getTime())
    ? options.referenceDate : new Date();
  const currentMonth = mashirMonthKey(referenceDate);
  const previousMonth = shiftMonth(currentMonth, -1);
  // Batch 29: jaari mahina kitna guzra — majmooi din gintee hai,
  // kisi shakhs ki maloomat nahi. Gemini aur preview dono ko
  // pata ho ke current adhoora hai, previous poora tha.
  const asOfDay = referenceDate.getDate();
  const daysInMonth = new Date(
    referenceDate.getFullYear(), referenceDate.getMonth() + 1, 0).getDate();
  const customers = Array.isArray(state?.customers) ? state.customers : [];
  const expenses = Array.isArray(state?.expenses) ? state.expenses : [];

  // Batch 23: dashboard wala allocation engine. Aam haalat mein asal
  // state hi engine ko jata hai taake dashboard ki memoised allocation
  // dobara istemaal ho (chart har render par banta hai); scoped copy
  // sirf tab banti hai jab koi shakl engine ko roke ya voided ki
  // ghair-boolean shakl normalize karni ho.
  const needsScope = customers.some((customer) => !customer
    || typeof customer !== 'object'
    || customer.id === undefined || customer.id === null
    || !Array.isArray(customer.bills)
    || customer.bills.some((bill) => !bill || typeof bill !== 'object'
      // Batch 26: ghair-canonical mahina ('2026-1', Urdu digit, slash
      // shakl) scoped copy mangta hai taake canonical ban kar ginay;
      // namumkin mahina bhi scoped copy mein bahar ho jata hai.
      || bill.month !== canonicalBillMonth(bill.month)
      || !Array.isArray(bill.payments)
      || bill.payments.some((payment) => !payment || typeof payment !== 'object'
        || typeof payment.id !== 'string' || !payment.id
        || typeof payment.date !== 'string'
        || (isVoidedPayment(payment) && payment.voided !== true))));
  const scopedCustomers = needsScope ? engineScopedCustomers(customers) : customers;
  const allocations = calculatePaymentAllocations(
    needsScope ? { customers: scopedCustomers }
      : (state && Array.isArray(state.customers) ? state : { customers }));

  let active = 0;
  let archived = 0;
  let newThisMonth = 0;
  let leftThisMonth = 0;
  const billed = { current: 0, previous: 0 };
  const collection = { current: 0, previous: 0 };
  // Batch 29 same-days (sirf phone): pichhle mahine ke pehle
  // asOfDay dinon ki collection/kharcha, taake chart ka farq
  // adhooray mahinay ko poore pichhle se na tolay.
  let collectionPreviousSameDays = 0;
  let expensePreviousSameDays = 0;
  const baqi = { current: 0, previous: 0 };
  let allBillsBaqi = 0;
  let appliedToCurrentBills = 0;
  let manualOutstanding = 0;
  const billCounts = { paid: 0, partial: 0, unpaid: 0 };
  // Batch 26: is mahinay ke unpriced bill sirf gintee mein jatay
  // hain (unpricedBills) — raqam maloom nahi, settlement sirf priced
  // billon ki hadd par hai, 100% kul wasooli ka daawa nahi banta.
  let unpricedBills = 0;
  const ageBuckets = {
    // Batch 26: aanay walay mahinay ka bill alag labelled bucket
    // mein hai, currentMonth ki umar mein ghula hua nahi.
    futureMonth: { bills: 0, amount: 0, contributors: new Set() },
    currentMonth: { bills: 0, amount: 0, contributors: new Set() },
    oneMonthOld: { bills: 0, amount: 0, contributors: new Set() },
    twoMonthsOld: { bills: 0, amount: 0, contributors: new Set() },
    threePlusMonthsOld: { bills: 0, amount: 0, contributors: new Set() }
  };
  // Headline suppression ke distinct contributors — sirf andar ki
  // gintee, index/token kabhi payload mein nahi jata.
  const billedFrom = { current: new Set(), previous: new Set() };
  const collectionFrom = { current: new Set(), previous: new Set() };
  const owingFrom = { current: new Set(), previous: new Set(), other: new Set(), total: new Set() };
  const manualOwingFrom = new Set();
  const breakdown = {
    current: { billCash: 0, ticketCharges: 0, addonCharges: 0, manualBaqayaSettled: 0 },
    previous: { billCash: 0, ticketCharges: 0, addonCharges: 0, manualBaqayaSettled: 0 }
  };
  const breakdownFrom = {
    current: { billCash: new Set(), ticketCharges: new Set(), addonCharges: new Set(), manualBaqayaSettled: new Set() },
    previous: { billCash: new Set(), ticketCharges: new Set(), addonCharges: new Set(), manualBaqayaSettled: new Set() }
  };

  // Installation pending: fee aur collected dono record hon tabhi
  // pending banta hai; ek hi customer ki duplicate record ek dafa
  // (aakhri record, installation queue wali hi tareef).
  const installByKey = new Map();
  customers.forEach((customer, customerIndex) => {
    // Batch 30: archived ki EK canonical pehchan — 'false' likha
    // customer zinda hai, truthiness usay band nahi karti.
    if (!customer || typeof customer !== 'object' || isArchivedCustomer(customer)) return;
    const fee = recordedFeeAmount(customer.connectionFee);
    const collected = recordedFeeAmount(customer.connectionFeeCollected);
    if (fee === null || collected === null) return;
    const key = contributorToken(customer, customerIndex);
    installByKey.set(key, { pending: round2(Math.max(0, fee - collected)), key });
  });
  let installationPending = 0;
  const installationFrom = new Set();
  for (const { pending, key } of installByKey.values()) {
    if (pending > 0) {
      installationPending += pending;
      installationFrom.add(key);
    }
  }

  // Batch 31: naye/chhoray duplicate canonical id par ek dafa —
  // alag set har gintee ka, taake jo is mahine aaya aur chhor
  // bhi gaya woh dono gintee mein aa sakay. Baghair id wala
  // record dashboard ki tarah alag gintaa hai.
  const seenNewIds = new Set();
  const seenLeftIds = new Set();
  customers.forEach((customer, customerIndex) => {
    // Batch 26: har contributor set isi token par hai — duplicate
    // record (ek id) ek hi contributor, rakam jama waisi hi.
    const token = contributorToken(customer, customerIndex);
    // Dashboard population: canonical archived ho to roster se
    // bahar (Batch 30 isArchivedCustomer — 'false' zinda hai).
    // Yahi ek pehchan billed/baqi/manual/installation/churn sab
    // par hai, apni truthiness kahin nahi.
    const isArchived = isArchivedCustomer(customer);
    if (isArchived) archived += 1;
    else active += 1;
    // Batch 31 naye gintee dashboard qaiday par: duplicate
    // canonical id ek dafa (pehla record qaida hai, dashboard
    // strip waisa hi), gone/archived dashboard pehchan se bahar,
    // connection tareekh pehle warna addedOn/joined — canonical
    // tareekh (slash/Urdu digit wahi din, namumkin bahar).
    // Placeholder connection tareekh nahi hai, addedOn qaida
    // hai; maujood magar namumkin connection addedOn rescue
    // rokta hai (dashboard waisa hi).
    const rawId = mashirSafeGet(customer, 'id');
    const canonicalId = rawId === null || rawId === undefined || rawId === ''
      ? null : mashirCanonicalCustomerId(rawId);
    const duplicateNew = canonicalId !== null && seenNewIds.has(canonicalId);
    if (canonicalId !== null) seenNewIds.add(canonicalId);
    if (!duplicateNew && customer && typeof customer === 'object'
        && !mashirIsGoneCustomer(customer)) {
      const connectionDate = mashirPickField(
        customer, ['connectionDate', 'connection_date']);
      const hasConnection = !mashirIsPlaceholder(connectionDate)
        && connectionDate !== null && connectionDate !== undefined
        && !(typeof connectionDate === 'string' && !connectionDate.trim());
      const joinedDate = hasConnection
        ? mashirValidDateKey(connectionDate)
        : mashirValidDateKey(mashirPickField(
          customer, ['addedOn', 'added_on', 'joinedDate', 'joined_date']));
      if (joinedDate && joinedDate.slice(0, 7) === currentMonth) {
        newThisMonth += 1;
      }
    }
    // Batch 31 chhoray gintee wohi canonical qaida: cancellation
    // tareekh canonical, warna gone/archived customer ki
    // archivedAt canonical; duplicate canonical id ek dafa.
    // Namumkin cancellation andazay se mahinay mein nahi jati;
    // archivedAt asal chhorne ka record hai, woh phir bhi
    // gintaa hai. Zinda customer ki archivedAt chhorna nahi.
    const duplicateLeft = canonicalId !== null && seenLeftIds.has(canonicalId);
    if (canonicalId !== null) seenLeftIds.add(canonicalId);
    if (!duplicateLeft && customer && typeof customer === 'object') {
      const cancellation = mashirValidDateKey(mashirPickField(
        customer, ['cancellationDate', 'cancellation_date']));
      const archivedDate = (isArchived || mashirIsGoneCustomer(customer))
        ? mashirValidDateKey(mashirPickField(
          customer, ['archivedAt', 'archived_at']))
        : '';
      const churn = (cancellation || archivedDate).slice(0, 7);
      if (churn === currentMonth) leftThisMonth += 1;
    }

    // Cash collection: archived samait sab, voided har shakl bahar,
    // exact duplicate copy (id+amount+date) ek dafa — engine wali hi
    // dedupe tareef, taake copy ki hui receipt do dafa cash na banay.
    const seenPaymentCopies = new Set();
    const bills = Array.isArray(customer?.bills) ? customer.bills : [];
    for (const bill of bills) {
      const payments = Array.isArray(bill?.payments) ? bill.payments : [];
      for (const payment of payments) {
        if (!payment || typeof payment !== 'object' || isVoidedPayment(payment)) continue;
        // Batch 30: dashboard canonical reader — raqam
        // canonicalMoneyCents ('1,000', '۱۰۰۰', '1000.00' wahi
        // raqam jo baqi gintaa hai), tareekh canonicalPaymentDate
        // ('2026/12/02', Urdu digit wahi din; Feb31 jaisi
        // namumkin tareekh null hai, andazay se kisi mahinay
        // mein nahi jati), copy pehchan paymentCopyKey (id
        // ' p1 ', raqam '1000.00', tareekh '2026-12-2' wali
        // copy bhi ek dafa). Asal record kabhi badla nahi jata.
        const amountCents = canonicalMoneyCents(payment.amount) ?? 0;
        // Batch 26: baghair reversal-link negative satar kharab
        // record hai, collection nahi ghatati — dashboard wali hi
        // tareef. Asal linked reversal apnay mahinay net rehta hai.
        if (amountCents < 0 && reversalLinkOf(payment) === null) continue;
        const copyKey = paymentCopyKey(payment);
        if (copyKey) {
          if (seenPaymentCopies.has(copyKey)) continue;
          seenPaymentCopies.add(copyKey);
        }
        const payDate = canonicalPaymentDate(payment.date);
        if (!payDate) continue;
        const payMonth = payDate.slice(0, 7);
        const which = payMonth === currentMonth ? 'current'
          : payMonth === previousMonth ? 'previous' : null;
        if (!which) continue;
        const amount = amountCents / 100;
        collection[which] += amount;
        if (which === 'previous') {
          const payDay = Number(payDate.slice(8, 10));
          if (payDay <= asOfDay) {
            collectionPreviousSameDays += amount;
          }
        }
        if (amount !== 0) collectionFrom[which].add(token);
        const ticketCharges = paymentTicketChargeCents(payment) / 100;
        const addonCharges = paymentAddonChargeCents(payment) / 100;
        const manualBaqayaSettled = paymentManualBaqayaCents(payment) / 100;
        const parts = {
          billCash: amount - ticketCharges - addonCharges - manualBaqayaSettled,
          ticketCharges, addonCharges, manualBaqayaSettled
        };
        for (const [part, value] of Object.entries(parts)) {
          breakdown[which][part] += value;
          if (value !== 0) breakdownFrom[which][part].add(token);
        }
      }
    }

    // Archived roster billed/baqi/counts/age/manual se bahar hai
    // (dashboard total wali hi population); cash upar gin liya gaya.
    if (isArchived) return;
    const scoped = scopedCustomers[customerIndex];
    const monthsSeen = new Set();
    for (const bill of scoped.bills) {
      // Ek customer ke ek mahinay ke duplicate bill ek hi summary
      // hain — dedupe canonical mahinay par ('2026-1' aur '2026-01'
      // ek hi mahina), do dafa baqaya nahi.
      const billMonth = canonicalBillMonth(bill.month);
      if (!billMonth || monthsSeen.has(billMonth)) continue;
      monthsSeen.add(billMonth);
      const summary = allocations.forMonth(scoped.id, billMonth);
      if (!summary) continue;
      const balance = summary.balanceDueCents === null || summary.balanceDueCents === undefined
        ? 0 : Math.max(0, summary.balanceDueCents / 100);
      const billAmount = summary.billAmountCents === null || summary.billAmountCents === undefined
        ? null : summary.billAmountCents / 100;
      const which = billMonth === currentMonth ? 'current'
        : billMonth === previousMonth ? 'previous' : null;
      if (which && billAmount !== null) {
        billed[which] += billAmount;
        if (billAmount > 0) billedFrom[which].add(token);
      }
      if (which) baqi[which] += balance;
      allBillsBaqi += balance;
      if (billMonth === currentMonth && billAmount === null) unpricedBills += 1;
      if (billMonth === currentMonth && billAmount !== null) {
        const appliedCents = (summary.sameMonthAppliedCents ?? 0)
          + (summary.creditAppliedCents ?? 0);
        appliedToCurrentBills += appliedCents / 100;
        if (balance <= 0) billCounts.paid += 1;
        else if (appliedCents > 0 || (summary.discountAppliedCents ?? 0) > 0) billCounts.partial += 1;
        else billCounts.unpaid += 1;
      }
      if (balance > 0) {
        owingFrom.total.add(token);
        if (which === 'current') owingFrom.current.add(token);
        else if (which === 'previous') owingFrom.previous.add(token);
        else owingFrom.other.add(token);
        const age = monthAge(currentMonth, billMonth);
        const bucket = age < 0 ? ageBuckets.futureMonth
          : age === 0 ? ageBuckets.currentMonth
            : age === 1 ? ageBuckets.oneMonthOld
              : age === 2 ? ageBuckets.twoMonthsOld
                : ageBuckets.threePlusMonthsOld;
        bucket.bills += 1;
        bucket.amount += balance;
        bucket.contributors.add(token);
      }
    }
    // Manual baqaya dashboard wali hi derivation se (scoped copy par,
    // taake voided shakl wala settlement stamp bhi na ginay).
    const manualCents = manualBaqayaOutstandingCents(scoped);
    if (manualCents > 0) {
      manualOutstanding += manualCents / 100;
      manualOwingFrom.add(token);
    }
  });

  // Batch 30: category cells teen shaklon mein — jaari mahina,
  // pichhla poora mahina (payload byCategoryPrevious) aur
  // pichhle ke pehle asOfDay din (sirf phone ke localChart
  // mein, chart delta ki bunyaad). Teeno par wohi foldSmallCells
  // hifazat hai: contributor token, Salary 2+ shakhs exempt, ek
  // shakhs ki salary force-fold, residual complementary.
  const expenseCells = new Map(); // jaari: output category -> cell
  const expenseCellsPrevious = new Map();
  const expenseCellsPreviousSameDays = new Map();
  const expenseTotal = { current: 0, previous: 0 };
  // Headline gintee: salary entry ka token shakhs hai, baqi har entry
  // apna token — ek shakhs ki kai salary entries ek hi contributor.
  const expenseFrom = { current: new Set(), previous: new Set() };
  const addExpenseCell = (cells, category, amount, token) => {
    const cell = cells.get(category)
      ?? { key: category, count: 0, amount: 0, contributors: new Set() };
    cell.count += 1;
    cell.amount += amount;
    cell.contributors.add(token);
    cells.set(category, cell);
  };
  expenses.forEach((expense, expenseIndex) => {
    // Kharcha tareekh dashboard qaiday par hai (mahina slice) —
    // is se aagay nahi badli gayi (Batch 30 hadd).
    const expMonth = monthOf(expense?.date);
    if (expMonth !== currentMonth && expMonth !== previousMonth) return;
    // Batch 30: kharcha raqam canonicalMoneyCents se — '60,000'
    // wahi 60000 hai jo dashboard gintaa hai, 200 nahi.
    const amount = (canonicalMoneyCents(expense?.amount) ?? 0) / 100;
    // Batch 31 P0: zero-raqam entry contributor/cell nahi
    // banati — Salary asal 77,777 ke saath zero wala doosra
    // shakhs majmooi Salary named kar ke ek ki tankhwah khol
    // deta tha, Other/Cable zero padding bhi waisa hi tha.
    // Teenon shaklein (jaari/pichhla/same-days) yahin rukti
    // hain; negative refund asal entry hai, contributor rehta
    // hai. Kul kharcha zero se waisa hi rehta hai.
    if (amount === 0) return;
    const { category, person, contributor } = mashirExpenseCategory(expense?.category);
    // Batch 27: salary shakhs token, unknown category normalized
    // text token, known category har entry apna token. Token sirf
    // andar ki gintee hai, payload mein kabhi nahi jata.
    const token = person ? `salary:${person}` : (contributor ?? `entry:${expenseIndex}`);
    const which = expMonth === currentMonth ? 'current' : 'previous';
    if (amount !== 0) expenseFrom[which].add(token);
    expenseTotal[which] += amount;
    addExpenseCell(
      which === 'current' ? expenseCells : expenseCellsPrevious,
      category, amount, token);
    if (which === 'previous') {
      const expDay = dayOf(expense?.date);
      if (expDay !== null && expDay <= asOfDay) {
        expensePreviousSameDays += amount;
        addExpenseCell(expenseCellsPreviousSameDays, category, amount, token);
      }
    }
  });
  // Majmooi Salary (2+ shakhs) stays named even under the minimum;
  // ek shakhs ki salary — entries kitni bhi hon — hamesha Other mein
  // milti hai, Salary naam se kabhi nahi jati. Ye qaida har
  // shakl (jaari / pichhla / same-days) par alag se lagta hai:
  // jaari mein 2 shakhs ki Salary named ho sakti hai jabke
  // pichhle mein ek shakhs ki Salary Other mein mili hogi —
  // delta tab nahi banta (chart qaida neeche).
  const foldedExpenseMap = (cells) => {
    for (const cell of cells.values()) {
      if (cell.key !== MASHIR_SALARY_CATEGORY) continue;
      cell.exempt = cell.contributors.size >= 2;
      cell.forceFold = cell.contributors.size < 2;
    }
    const folded = foldSmallCells([...cells.values()], MASHIR_OTHER_CATEGORY);
    const map = {};
    for (const cell of folded.named.values()) {
      map[cell.key] = round2(cell.amount);
    }
    const residualShown = folded.residual.count > 0
      && folded.residual.amount !== null;
    if (residualShown) map[MASHIR_OTHER_CATEGORY] = folded.residual.amount;
    return {
      map,
      residualShown,
      suppressed: folded.residual.count > 0 && folded.residual.amount === null
    };
  };
  const foldedCurrent = foldedExpenseMap(expenseCells);
  const foldedPrevious = foldedExpenseMap(expenseCellsPrevious);
  const foldedPreviousSameDays = foldedExpenseMap(expenseCellsPreviousSameDays);
  const expenseByCategory = foldedCurrent.map;
  const expenseBreakdownSuppressed = foldedCurrent.suppressed;
  // Pichhla breakdown residual complementary se bhi na banay to
  // poora null + byCategoryPreviousSuppressed — aadha named
  // hissa total se subtraction kar ke folded raqam nahi kholta.
  const expenseByCategoryPrevious = foldedPrevious.suppressed
    ? null : foldedPrevious.map;
  const expensePreviousBreakdownSuppressed = foldedPrevious.suppressed;
  const expenseCategoryPreviousSameDays = foldedPreviousSameDays.suppressed
    ? null : foldedPreviousSameDays.map;

  const dashboard = options.dashboard && typeof options.dashboard === 'object' ? options.dashboard : null;
  // Dashboard total na mile to wahi jama jo dashboard karta hai:
  // engine bill baqaya + manual baqaya outstanding.
  const totalBaqaya = dashboard && Number.isFinite(Number(dashboard.totalDue))
    ? round2(dashboard.totalDue)
    : round2(allBillsBaqi + manualOutstanding);
  const expectedPackageProfit = dashboard && Number.isFinite(Number(dashboard.expectedMonthlyPackageProfit))
    ? round2(dashboard.expectedMonthlyPackageProfit)
    : null;
  // Complete profit profiles ki gintee sirf dashboard se: seedhi
  // completeProfitProfiles, warna totalCustomers (active) minus
  // incompleteProfitProfiles. Gintee na mile ya shak wali ho to null
  // — expected profit roka jata hai, andaza nahi lagta. Active
  // customer ki gintee kaafi nahi: 2 active mein 1 complete ho to
  // munafa us ek customer ka hai.
  const validCount = (value) => (Number.isInteger(value) && value >= 0 ? value : null);
  const completeProfitProfiles = (() => {
    if (!dashboard) return null;
    const direct = validCount(dashboard.completeProfitProfiles);
    if (direct !== null) return direct;
    const total = validCount(dashboard.totalCustomers);
    const incomplete = validCount(dashboard.incompleteProfitProfiles);
    if (total !== null && incomplete !== null && total >= incomplete) return total - incomplete;
    return null;
  })();

  // Ek hi guard har bheji janay wali text par: sawal, roadmap step aur
  // purana mashwara — jo text phone/CNIC jaisa lage woh payload mein
  // jata hi nahi, aur privacyDropped preview mein saaf dikhta hai ke
  // kuch roka gaya (bina woh text dikhaye).
  const privacyDropped = [];
  // Batch 24 K4: giray step ki wajah ki gintee preview mein dikhti
  // hai (naam/pata/phone/CNIC), magar step ka text payload mein
  // kabhi nahi aata — sirf gintee, woh bhi majmooi.
  const roadmapDropped = {};
  const roadmapSteps = (Array.isArray(options.roadmap) ? options.roadmap : [])
    .slice(0, MASHIR_MAX_ROADMAP_STEPS)
    .map((step) => ({ text: String(step?.text ?? '').slice(0, 200), done: step?.done === true }))
    .filter((step) => {
      if (!step.text.trim()) return false;
      // Roadmap par structured rok: phone/CNIC ke saath naam/pata
      // shak aur ek shakhs ki raqam wala step bhi nahi jata
      // (Batch 28: '1500 wala customer se wasooli karein' amount
      // wajah se girta hai). Majmooi raqam wala step preview mein
      // asal text ke saath dikh kar chal sakta hai.
      const reason = mashirRoadmapDropReason(step.text);
      if (reason) {
        if (!privacyDropped.includes('roadmapStep')) privacyDropped.push('roadmapStep');
        roadmapDropped[reason] = (roadmapDropped[reason] ?? 0) + 1;
        return false;
      }
      return true;
    });
  const roadmap = {
    doneCount: roadmapSteps.filter((step) => step.done).length,
    pendingCount: roadmapSteps.filter((step) => !step.done).length,
    steps: roadmapSteps
  };

  // Baqaya-age buckets: <3 distinct customer wali bucket ki raqam
  // otherAge mein milti hai (ek customer ke kai bill bhi ek hi ki
  // raqam hai); otherAge bhi <3 reh jaye to complementary fold,
  // warna amount null (rok diya).
  const ageCells = Object.entries(ageBuckets).map(([key, bucket]) => ({
    key, count: bucket.bills, amount: bucket.amount, exempt: false,
    contributors: bucket.contributors
  }));
  const foldedAge = foldSmallCells(ageCells, 'otherAge');
  const baqayaAge = {};
  for (const [key, bucket] of Object.entries(ageBuckets)) {
    baqayaAge[key] = {
      bills: bucket.bills,
      amount: bucket.bills === 0 ? 0
        : foldedAge.named.has(key) ? round2(bucket.amount) : null
    };
  }
  baqayaAge.otherAge = {
    bills: foldedAge.residual.count,
    amount: foldedAge.residual.amount
  };

  // Headline suppression (Batch 22): ek contributor wali raqam null,
  // subtraction saathi bhi null. forLocalChart sirf phone ke chart ke
  // liye hai — woh payload kabhi bheja nahi jata (prompt rokta hai).
  const localChart = options.forLocalChart === true;
  const headlineSuppressed = [];
  const suppress = (field, condition) => {
    const hit = !localChart && condition;
    if (hit) headlineSuppressed.push(field);
    return hit;
  };
  const single = (set) => set.size === 1;
  const baqiCurrentSuppressed = suppress('baqi.current', single(owingFrom.current));
  const baqiPreviousSuppressed = suppress('baqi.previous', single(owingFrom.previous));
  // baqi.total = current + previous + purana + manual: koi hissa ek
  // customer ka ho to total exact rehne se woh subtraction se khul
  // jata hai. Manual baqaya total mein hamesha shamil hai (dashboard
  // tareef), is liye ek customer ka manual ho to total roka jata hai.
  const manualInTotal = manualOutstanding > 0;
  const baqiTotalSuppressed = suppress('baqi.total',
    single(owingFrom.total) || baqiCurrentSuppressed || baqiPreviousSuppressed
    || single(owingFrom.other)
    || (manualInTotal && manualOwingFrom.size <= 1));
  const collectionCurrentSuppressed = suppress('collection.current', single(collectionFrom.current));
  const collectionPreviousSuppressed = suppress('collection.previous', single(collectionFrom.previous));
  // billed − collection aam ledger mein baqi ke qareeb hota hai:
  // baqi ya collection ek customer ka ho to billed bhi roka jata hai.
  const billedCurrentSuppressed = suppress('billed.current',
    billedFrom.current.size >= 1
    && (single(billedFrom.current) || baqiCurrentSuppressed || collectionCurrentSuppressed));
  const billedPreviousSuppressed = suppress('billed.previous',
    billedFrom.previous.size >= 1
    && (single(billedFrom.previous) || baqiPreviousSuppressed || collectionPreviousSuppressed));
  const expensesCurrentSuppressed = suppress('expenses.current', single(expenseFrom.current));
  const expensesPreviousSuppressed = suppress('expenses.previous', single(expenseFrom.previous));
  // munafa = collection − expenses exact pehchan hai: ek taraf roki
  // ho to munafa bhi roka, warna subtraction se wohi raqam khulti hai.
  const munafaCurrentSuppressed = suppress('munafa.current',
    collectionCurrentSuppressed || expensesCurrentSuppressed);
  const munafaPreviousSuppressed = suppress('munafa.previous',
    collectionPreviousSuppressed || expensesPreviousSuppressed);
  const rateSuppressed = suppress('collectionRatePercent',
    billed.current > 0 && (billedCurrentSuppressed || collectionCurrentSuppressed));
  // Settlement percent billed/baqi se subtraction se banta hai: ek
  // taraf roki ho to ye bhi roka, warna baqi wapas nikal aata hai.
  const settlementSuppressed = suppress('currentMonthSettlementPercent',
    billed.current > 0 && (billedCurrentSuppressed || baqiCurrentSuppressed));
  // Batch 23: expected profit sirf complete profiles ki gintee par —
  // gintee 2 se kam ho ya maloom hi na ho to null + suppressed.
  const expectedSuppressed = suppress('munafa.expectedPackageProfit',
    expectedPackageProfit !== null
    && (completeProfitProfiles === null || completeProfitProfiles < 2));
  // Collection breakdown alag labelled hai magar subtraction se bandha
  // hai (billCash + ticket + addon + manual = collection): koi hissa
  // ek customer ka ho to poora breakdown us mahinay ka roka jata hai,
  // warna woh hissa baqi hisson se nikal aata hai.
  const breakdownSuppressed = {};
  for (const which of ['current', 'previous']) {
    const collectionSuppressed = which === 'current'
      ? collectionCurrentSuppressed : collectionPreviousSuppressed;
    breakdownSuppressed[which] = suppress(`collectionBreakdown.${which}`,
      collectionSuppressed
      || Object.entries(breakdown[which]).some(([part, value]) => value !== 0
        && breakdownFrom[which][part].size < 2));
  }
  const manualSuppressed = suppress('otherDues.manualBaqaya',
    manualOutstanding > 0 && manualOwingFrom.size < 2);
  const installationSuppressed = suppress('otherDues.installationFeePendingRecorded',
    installationPending > 0 && installationFrom.size < 2);
  const shown = (value, suppressed) => (suppressed ? null : round2(value));
  const breakdownShown = (which) => Object.fromEntries(
    Object.entries(breakdown[which]).map(([part, value]) => [
      part, breakdownSuppressed[which] ? null : round2(value)
    ]));
  // Batch 26: otherAge subtraction rok. Complementary fold mein
  // currentMonth/oneMonthOld bucket mil jaye to un ki raqam headline
  // baqi.current/previous se pehle hi maloom hai; residual mein us
  // ke ilawa sirf ek contributor reh jaye (maslan ek future bill)
  // to otherAge − baqi.current us ek ki raqam khol deta hai. Aisi
  // haalat mein residual raqam rok di jati hai (gintee rehti hai).
  if (!localChart && baqayaAge.otherAge.amount !== null) {
    const knownFolded = new Set([
      ...(baqiCurrentSuppressed ? [] : ['currentMonth']),
      ...(baqiPreviousSuppressed ? [] : ['oneMonthOld'])
    ]);
    const unknownContributors = new Set();
    for (const [key, bucket] of Object.entries(ageBuckets)) {
      if (bucket.bills === 0 || foldedAge.named.has(key) || knownFolded.has(key)) continue;
      for (const token of bucket.contributors) unknownContributors.add(token);
    }
    if (unknownContributors.size === 1) baqayaAge.otherAge.amount = null;
  }

  const payload = {
    kind: 'business-mashir-aggregate-v1',
    currency: 'PKR',
    currentMonth,
    previousMonth,
    asOfDay,
    daysInMonth,
    customers: {
      total: customers.length,
      active,
      archived,
      newThisMonth,
      leftThisMonth
    },
    billed: {
      current: shown(billed.current, billedCurrentSuppressed),
      previous: shown(billed.previous, billedPreviousSuppressed)
    },
    collection: {
      current: shown(collection.current, collectionCurrentSuppressed),
      previous: shown(collection.previous, collectionPreviousSuppressed)
    },
    baqi: {
      current: shown(baqi.current, baqiCurrentSuppressed),
      previous: shown(baqi.previous, baqiPreviousSuppressed),
      total: baqiTotalSuppressed ? null : totalBaqaya
    },
    collectionRatePercent: billed.current > 0 && !rateSuppressed
      ? Math.round((collection.current / billed.current) * 1000) / 10
      : null,
    currentMonthSettlementPercent: billed.current > 0 && !settlementSuppressed
      ? Math.round((appliedToCurrentBills / billed.current) * 1000) / 10
      : null,
    collectionBreakdown: {
      current: breakdownShown('current'),
      previous: breakdownShown('previous')
    },
    otherDues: {
      manualBaqaya: shown(manualOutstanding, manualSuppressed),
      installationFeePendingRecorded: shown(installationPending, installationSuppressed)
    },
    expenses: {
      current: shown(expenseTotal.current, expensesCurrentSuppressed),
      previous: shown(expenseTotal.previous, expensesPreviousSuppressed),
      byCategoryCurrent: expenseByCategory,
      // Batch 30: pichhle poore mahine ki categories, wohi fold
      // hifazat — kharcha kahani (Cable 60000->30000, Electricity
      // 6000->15000) ab payload mein hai. Null matlab roka gaya,
      // zero nahi.
      byCategoryPrevious: expenseByCategoryPrevious,
      ...(expenseBreakdownSuppressed ? { byCategorySuppressed: true } : {}),
      ...(expensePreviousBreakdownSuppressed
        ? { byCategoryPreviousSuppressed: true } : {})
    },
    munafa: {
      current: shown(collection.current - expenseTotal.current, munafaCurrentSuppressed),
      previous: shown(collection.previous - expenseTotal.previous, munafaPreviousSuppressed),
      expectedPackageProfit: expectedSuppressed ? null : expectedPackageProfit
    },
    currentMonthBills: billCounts,
    unpricedBills,
    baqayaAge,
    roadmap,
    ...(Object.keys(roadmapDropped).length ? { roadmapDropped } : {}),
    ...(headlineSuppressed.length ? { headlineSuppressed } : {}),
    // Batch 29: same-days sirf phone ke chart ke liye hai —
    // bheje payload mein ye field hai hi nahi, is liye is par
    // suppression ka bojh bhi nahi. Sanitize bhi isay har haal
    // mein hata deta hai (haath se bana payload bhi na bhej sakay).
    ...(localChart ? {
      localOnlyChart: true,
      localChart: {
        collectionPreviousSameDays: round2(collectionPreviousSameDays),
        munafaPreviousSameDays: round2(
          collectionPreviousSameDays - expensePreviousSameDays),
        // Batch 30: kharcha bar aur category satron ki same-days
        // bunyaad — sirf phone par, bheje payload mein nahi.
        expensesPreviousSameDays: round2(expensePreviousSameDays),
        expenseCategoryPreviousSameDays,
        ...(foldedPreviousSameDays.suppressed
          ? { expenseCategoryPreviousSameDaysSuppressed: true } : {})
      }
    } : {})
  };

  const previous = options.previousAdvice;
  if (previous && typeof previous === 'object' && typeof previous.mashwara === 'string' && previous.mashwara) {
    const mashwara = previous.mashwara.slice(0, 600);
    const qadam = String(previous.qadam ?? '').slice(0, 300);
    // Purana mashwara bhi structured rok par hai: phone/CNIC,
    // naam/pata shak ya ek shakhs ki raqam (Batch 28 amount) ho
    // to poora previousAdvice nahi jata. Majmooi raqam ka zikar
    // preview mein asal text ke saath dikh kar chal sakta hai —
    // woh payload se hi aaya tha.
    const previousWarnings = [...mashirQuestionWarnings(mashwara), ...mashirQuestionWarnings(qadam)];
    if (guardMashirQuestion(mashwara).ok && guardMashirQuestion(qadam).ok
        && !previousWarnings.includes('name') && !previousWarnings.includes('address')
        && !mashirPersonalAmount(mashwara) && !mashirPersonalAmount(qadam)) {
      payload.previousAdvice = {
        date: String(previous.date ?? '').slice(0, 10),
        mashwara,
        qadam
      };
    } else {
      privacyDropped.push('previousAdvice');
    }
  }
  if (typeof options.question === 'string' && options.question.trim()) {
    const question = options.question.trim().slice(0, 500);
    if (guardMashirQuestion(question).ok) {
      payload.question = question;
      // Naam/pata/raqam shak preview mein saaf dikhta hai; UI warning
      // ke baad dobara confirm mangta hai (wajah mashirQuestionWarnings
      // par likhi hai).
      const warnings = mashirQuestionWarnings(question);
      if (warnings.length) payload.questionWarnings = warnings;
    } else privacyDropped.push('question');
  }
  if (privacyDropped.length) payload.privacyDropped = privacyDropped;
  return payload;
}

/**
 * Folds Urdu/Arabic-Indic digits (۰-۹ U+06F0, ٠-٩ U+0660) and fullwidth
 * digits (０-９) to ASCII so a number typed in Urdu script is checked
 * exactly like one typed in English digits.
 */
export function foldMashirDigits(text) {
  return String(text ?? '').replace(/[٠-٩۰-۹０-９]/g, (ch) => {
    const code = ch.codePointAt(0);
    const digit = code >= 0xFF10 ? code - 0xFF10
      : code >= 0x06F0 ? code - 0x06F0
        : code - 0x0660;
    return String(digit);
  });
}

/**
 * Number-guard for every text that may leave the phone (sawal, roadmap
 * step, purana mashwara, jawab — ek hi guard): a phone number or CNIC
 * typed by hand must never be sent. Detects Pakistani mobiles
 * (03xx…, +92 3xx…) and CNICs (#####-#######-#). Batch 22: Urdu/Arabic
 * digits fold first, then HAR ghair-harf separator hataya jata hai —
 * space, dash, em-dash, colon, pipe, hash, dot, slash, bracket, comma,
 * underscore, zero-width, sab — sirf harf (letters) digit groups ko
 * alag rakhte hain. Is liye 0300—1234567, 0300:1234567,
 * 0300|1234567, 35202#1234567#1 sab pakray jatay hain, jabke
 * "2026 mein 300 ghar" jaisi aam baat harfon ki wajah se nahi phansti.
 * Batch 27: harf ghusa number bhi rukta hai — ek hi jure token mein
 * harf ghusa ho (0300x1234567) ya O zero ki jagah ho
 * (03OO1234567), aur "0300 x 1234567" jaisi ek-harf wali alag
 * satar bhi. Batch 28: chhotay harf-lafz separator paar digit
 * groups bhi joray jatay hain ("35202 x 1234567 x 1",
 * "0300 x 123 x 4567", "0300 dash 1234567"). Sirf exact
 * phone/CNIC shakl par rok hai, is liye "baqaya 50000 hai" ya
 * "2026 mein 300 ghar" aam baat chalti hai.
 * Ordinary amounts (230000) and years pass the hard guard; raqam shak
 * mashirQuestionWarnings alag se batata hai.
 * @returns {{ ok: boolean, reason: string|null }}
 */
export function guardMashirQuestion(text) {
  const digitFolded = foldMashirDigits(text);
  // Harf aur digit ke ilawa sab separator hai — sakht rok, koi
  // separator bypass nahi.
  const folded = digitFolded.replace(/[^\p{L}\p{N}]+/gu, '');
  if (/(?:92|0)3\d{9}/.test(folded)) return { ok: false, reason: 'phone' };
  if (/\d{13}/.test(folded)) return { ok: false, reason: 'cnic' };
  if (/\d{10,}/.test(folded)) return { ok: false, reason: 'phone' };
  // Batch 27 harf-ghusa number: token ke andar harf hata kar, aur
  // O ko zero parh kar, exact phone/CNIC shakl parkhi jati hai.
  // Generic lambi digit yahan nahi parkhi jati — aam majmooi raqam
  // harf ke saath ("baqaya50000") phone nahi hai.
  const letterInserted = (digits) => {
    if (/(?:92|0)3\d{9}/.test(digits)) return 'phone';
    if (/\d{13}/.test(digits)) return 'cnic';
    return null;
  };
  const tokens = digitFolded.match(/[\p{L}\p{N}]+/gu) ?? [];
  for (const token of tokens) {
    if (!/\d/.test(token) || !/\p{L}/u.test(token)) continue;
    const digitsOnly = token.replace(/\D/g, '');
    const lookalike = token.replace(/[Oo]/g, '0').replace(/\D/g, '');
    const reason = letterInserted(digitsOnly) ?? letterInserted(lookalike);
    if (reason) return { ok: false, reason };
  }
  // Batch 28 chhota harf-lafz separator: "35202 x 1234567 x 1",
  // "0300 x 123 x 4567", "0300 dash 1234567", "0300 ka number
  // 1234567" — digit groups chhotay lafz (1-4 harf, ya dash/
  // hyphen/minus/slash/colon/point/space/number jaisa separator
  // lafz, zyada se zyada do lafz) paar jor kar parkhay jatay hain.
  // Rok sirf exact phone (11/12 digit, 03/923 se shuru) ya exact
  // CNIC (13 digit) shakl par hai, is liye "2026 mein 300 ghar"
  // (2026300) aur "baqaya kitna hai" aam baat chalti hai.
  const separatorWords = new Set([
    'dash', 'hyphen', 'minus', 'slash', 'colon', 'point', 'space', 'number'
  ]);
  const isSeparatorWord = (token) => /^\p{L}+$/u.test(token)
    && ([...token].length <= 4 || separatorWords.has(token.toLocaleLowerCase()));
  for (let start = 0; start < tokens.length; start += 1) {
    if (!/^\d+$/.test(tokens[start])) continue;
    let joined = tokens[start];
    let cursor = start;
    for (;;) {
      if (/^(?:92|0)3\d{9}$/.test(joined) && cursor > start) {
        return { ok: false, reason: 'phone' };
      }
      if (/^\d{13}$/.test(joined) && cursor > start) {
        return { ok: false, reason: 'cnic' };
      }
      if (joined.length >= 13) break;
      // Agla digit group: foran baad, ya ek-do separator lafz baad.
      let next = cursor + 1;
      let separators = 0;
      while (next < tokens.length && separators < 2
          && isSeparatorWord(tokens[next])) {
        next += 1;
        separators += 1;
      }
      if (next >= tokens.length || !/^\d+$/.test(tokens[next])) break;
      if (separators === 0 && next !== cursor + 1) break;
      joined += tokens[next];
      cursor = next;
    }
    if (/^(?:92|0)3\d{9}$/.test(joined) && cursor > start) {
      return { ok: false, reason: 'phone' };
    }
    if (/^\d{13}$/.test(joined) && cursor > start) {
      return { ok: false, reason: 'cnic' };
    }
  }
  return { ok: true, reason: null };
}

const MASHIR_KNOWN_WORDS = new Set([
  'business', 'khooji', 'gemini', 'nayatel', 'pkr', 'rs', 'isp', 'onu',
  'olt', 'cable', 'salary', 'electricity', 'routers', 'charger',
  'repairs', 'tools', 'urdu', 'english', 'january', 'february', 'march',
  'april', 'may', 'june', 'july', 'august', 'september', 'october',
  'november', 'december', 'pakistan', 'whatsapp', 'easypaisa', 'jazzcash',
  'baqaya', 'collection', 'kharcha', 'kharchon', 'munafa', 'wasooli',
  'customer', 'qeemat', 'bill', 'mahina', 'mahinay', 'aaj', 'udhaar',
  'stock', 'cash', 'roadmap', 'step', 'number', 'sawal', 'mashwara',
  'qadam', 'naye', 'purana', 'puranay', 'ghar', 'dukaan',
  // Batch 24 K1: aam business lafz jo ka/ki/ko/se se pehle aatay hain
  // — ye naam nahi hain, in par warning aam sawal ko rok degi.
  'customers', 'bills', 'payment', 'payments', 'adayegi', 'kharchay',
  'munafay', 'bachat', 'nuqsan', 'faida', 'faiday', 'raqam', 'paisa',
  'paisay', 'hisaab', 'wajah', 'tareeqa', 'jawab', 'karobar', 'aamdani',
  'bijli', 'pani', 'kiraya', 'tankhwah', 'mulazim', 'worker', 'workers',
  'team', 'service', 'network', 'speed', 'area', 'package', 'packages',
  'connection', 'connections', 'router', 'fiber', 'internet', 'shahdara',
  'rate', 'discount', 'offer', 'complaint', 'complaints', 'fault',
  'repair', 'maintenance', 'petrol', 'diesel', 'generator', 'battery',
  'solar', 'bank', 'account', 'loan', 'qarz', 'investment', 'sarmaya',
  'khareed', 'farokht', 'sale', 'sales', 'saal', 'hafta', 'haftay',
  'roz', 'rozana', 'din', 'kal', 'waqt', 'naya', 'nayi', 'purani',
  'pehla', 'pehle', 'agla', 'zyada', 'kam', 'behtar', 'sab', 'kul',
  'total', 'mere', 'meri', 'mera', 'meray', 'aapka', 'aapki',
  'hamara', 'hamari', 'unka', 'inka', 'uska', 'iska',
  'apna', 'apne', 'apni', 'aap', 'hum',
  'kisi', 'koi', 'wala', 'walay', 'wali', 'walon', 'wale', 'logon',
  'karna', 'karnay', 'karne', 'karke', 'barhana', 'barhanay', 'barhane',
  'ghatana', 'ghatanay', 'rakhna', 'rakhnay', 'bhejna', 'bhejnay',
  'lena', 'lenay', 'dena', 'denay', 'dekhna', 'dekhnay', 'steps',
  // Batch 26: ne/par/wala trigger ke saath aam lafz — "customer ne",
  // "baqaya par", "customer wala package" naam nahi hain. Zameer,
  // jor walay lafz aur aam fe'l shaklein bhi, taake aam sawal
  // ("main ne wasooli ki", "chhornay walay kam") na phanse.
  'main', 'woh', 'wo', 'yeh', 'ye', 'us', 'is', 'un', 'in', 'jis',
  'kis', 'har', 'chief', 'malik', 'owner', 'staff', 'banda', 'banday',
  'aadmi', 'shakhs', 'log', 'gahak', 'gahakon', 'grahak', 'tareekh',
  'date', 'mahinon', 'gali', 'mohalla', 'block', 'sector', 'house',
  'plot', 'street', 'road', 'colony', 'town', 'pata', 'address',
  'aur', 'bhi', 'hi', 'to', 'na', 'nahi', 'nahin', 'mat', 'phir',
  'tab', 'jab', 'kab', 'kyun', 'kaise', 'kaisa', 'kaisi', 'kya',
  'kuch', 'kuchh', 'thoda', 'thodi', 'bohat', 'bahut', 'sara', 'sari',
  'saray', 'poora', 'poori', 'adha', 'aadha', 'chhornay', 'chhorna',
  'chhorne', 'roknay', 'rokna', 'laganay', 'lagana', 'hatanay',
  'hatana', 'badalnay', 'badalna', 'chalanay', 'chalana', 'kamana',
  'kamanay', 'bachana', 'bachanay', 'sochna', 'sochnay', 'samajhna',
  'samajhnay', 'batana', 'batanay', 'poochna', 'poochnay', 'mangna',
  'mangnay', 'milna', 'milnay', 'aana', 'aanay', 'jana', 'janay',
  'hona', 'honay', 'rehna', 'rehnay', 'chalna', 'chalnay', 'rukna',
  'ruknay', 'barhna', 'barhnay', 'ghatna', 'ghatnay', 'ghataana',
  // Batch 27: kitna/kab se pehle aam subject — "kaam kitna hua",
  // "wasooliyan kitni", "tankhwahen kab" naam nahi hain.
  'kaam', 'mehnat', 'cheez', 'cheezein', 'baat', 'baatein',
  'wasooliyan', 'tankhwahen', 'tankhwahain', 'mulazmeen', 'gahak',
  'dinon', 'saalon', 'gharon', 'dukanen', 'mahinon', 'hafton',
  'kitna', 'kitni', 'kitne', 'kitnay',
  // Batch 28 naam+fe'l shakl ke aam subject/fe'l: "customer bill
  // nahi deta", "fiber nahi chalta", "bijli nahi aati" naam nahi.
  'aata', 'aati', 'aatay', 'jata', 'jati', 'jatay', 'bharta', 'bharti',
  'mangta', 'mangti', 'chhorta', 'chhorti', 'light', 'signal', 'taar',
  'wire', 'pole', 'switch', 'ups', 'tower', 'adalat', 'daftar',
  'hoga', 'hogi', 'hongay', 'honge', 'hai', 'hain', 'tha', 'thi',
  'thay', 'aayega', 'aayegi', 'jayega', 'jayegi', 'milega', 'milegi',
  'dega', 'degi', 'deta', 'deti', 'leta', 'leti', 'karta', 'karti',
  'karoon', 'karein', 'chahiye', 'sakta', 'sakti', 'lagta', 'lagti',
  'raha', 'rahi', 'rahay', 'gaya', 'gayi', 'aaya', 'aayi', 'hua',
  'hui', 'huay',
  'par', 'mein', 'se', 'ko', 'ka', 'ki', 'ke', 'ne', 'tak', 'liye',
  // Batch 31: number/unit lafz naam nahi hain ("lakh par",
  // "paanch lakh ka baqaya"), owes/owe shakhs-fe'l hai magar
  // khud subject naam nahi, zameer bhi naam nahi hain.
  'ek', 'aik', 'do', 'teen', 'chaar', 'char', 'paanch', 'panch',
  'chhe', 'saat', 'aath', 'nau', 'das', 'bees', 'tees', 'sau',
  'hazar', 'hazaar', 'lakh', 'lac', 'crore', 'karor', 'rupay',
  'owes', 'owe', 'owed', 'he', 'she', 'they', 'theek', 'thik'
]);

// Urdu script ke aam business lafz (Batch 24 K1): ye کا/کی/کو/سے se
// pehle aayein to naam nahi hain.
const MASHIR_KNOWN_WORDS_URDU = new Set([
  'بقایا', 'وصولی', 'خرچہ', 'خرچے', 'خرچوں', 'منافع', 'گاہک', 'گاہکوں',
  'کسٹمر', 'بل', 'مہینہ', 'مہینے', 'سال', 'ہفتہ', 'ہفتے', 'روز', 'آج',
  'کل', 'کاروبار', 'آمدنی', 'ادھار', 'قیمت', 'گھر', 'دکان', 'بجلی',
  'پانی', 'کرایہ', 'تنخواہ', 'ملازم', 'ٹیم', 'سروس', 'نیٹ', 'انٹرنیٹ',
  'فائبر', 'کیبل', 'پیکیج', 'کنکشن', 'اس', 'ان', 'آپ', 'ہم', 'میرے',
  'میرا', 'ہماری', 'ہمارا',
  'میری', 'اپنے', 'اپنی', 'اپنا', 'ہر', 'سب', 'والا', 'والے', 'والی',
  'والوں', 'لوگوں', 'کسی', 'کوئی', 'نیا', 'نئے', 'نئی', 'پرانا',
  'پرانے', 'پہلا', 'پہلے', 'اگلا', 'زیادہ', 'کم', 'بہتر', 'بچت',
  'نقصان', 'فائدہ', 'فائدے', 'رقم', 'پیسے', 'پیسہ', 'حساب', 'قدم',
  'مشورہ', 'سوال', 'جواب', 'وجہ', 'طریقہ', 'وقت', 'دن', 'علاقہ',
  'محلے', 'شاہدرہ', 'آباد', 'پاکستان', 'بینک', 'بڑھانے', 'کرنے',
  'گھٹانے', 'رکھنے', 'بھیجنے', 'لینے', 'دینے', 'دیکھنے', 'سمجھنے',
  // Batch 26: نے/پر/والا trigger ke saath aam lafz — "گاہک نے",
  // "بقایا پر", "میں نے وصولی کی" naam nahi hain.
  'میں', 'وہ', 'یہ', 'کس', 'جس', 'تاریخ', 'گلی', 'محلہ', 'مکان',
  'پتہ', 'مالک', 'اسٹاف', 'لوگ', 'بندہ', 'بندے', 'آدمی', 'شخص',
  'اور', 'بھی', 'ہی', 'تو', 'نہ', 'نہیں', 'مت', 'پھر', 'تب', 'جب',
  'کب', 'کیوں', 'کیسے', 'کیسا', 'کیسی', 'کیا', 'کچھ', 'تھوڑا',
  'تھوڑی', 'بہت', 'سارا', 'ساری', 'سارے', 'پورا', 'پوری', 'آدھا',
  'چھوڑنے', 'روکنے', 'لگانے', 'ہٹانے', 'بدلنے', 'چلانے', 'کمانے',
  'بچانے', 'سوچنے', 'سمجھنے', 'بتانے', 'پوچھنے', 'مانگنے', 'ملنے',
  'آنے', 'جانے', 'ہونے', 'رہنے', 'چلنے', 'رکنے', 'بڑھنے', 'گھٹنے',
  // Batch 27: کتنا/کب se pehle aam subject — "کام کتنا ہوا",
  // "وصولی کتنی ہوئی", "تنخواہیں کب" naam nahi hain.
  'کام', 'محنت', 'چیز', 'بات', 'وصولیاں', 'تنخواہیں', 'ملازمین',
  'گھروں', 'دنوں', 'سالوں', 'مہینوں', 'ہفتوں', 'کتنا', 'کتنی', 'کتنے',
  // Batch 28 naam+fe'l shakl: "گاہک بل نہیں دیتا", "فائبر نہیں
  // چلتا", "بجلی نہیں آتی" naam nahi hain.
  'دیتا', 'دیتی', 'دیتے', 'لیتا', 'لیتی', 'کرتا', 'کرتی', 'آتا',
  'آتی', 'جاتا', 'جاتی', 'بھرتا', 'بھرتی', 'مانگتا', 'چھوڑتا',
  'چلتا', 'چلتی', 'ہوتا', 'ہوتی', 'روشنی', 'سگنل', 'تار', 'لائٹ',
  'ہو', 'ہے', 'ہیں', 'تھا', 'تھی', 'تھے', 'گیا', 'گئی', 'آیا',
  'آئی', 'دیا', 'رہا', 'رہی', 'رہے', 'گا', 'گی', 'گے',
  'پر', 'سے', 'کو', 'کا', 'کی', 'کے', 'نے', 'تک', 'لیے',
  // Batch 31: number/unit lafz naam nahi hain ("ایک گاہک پر",
  // "پانچ لاکھ کا بقایا").
  'ایک', 'دو', 'تین', 'چار', 'پانچ', 'چھ', 'سات', 'آٹھ', 'نو',
  'دس', 'بیس', 'تیس', 'سو', 'ہزار', 'لاکھ', 'کروڑ', 'روپے'
]);

/**
 * Naam / pata / raqam shak (Batch 22). Code se har naam pakka pehchanna
 * mumkin nahi — naam ki koi mukammal fehrist nahi hoti — is liye sakht
 * rok aam sawal bhi band kar degi aur jhooti tasalli bhi degi. Mehfooz
 * aur usable raasta ye chuna gaya: sawal par saaf Urdu warning ke
 * saath preview dobara dikhta hai aur Chief dobara confirm karte hain
 * (UI), jabke roadmap/purana mashwara/jawab par structured rok hai
 * (woh text Chief ne abhi preview mein nahi dekha hota). Heuristic
 * jaan boojh kar mehdood hai: laqab (Mr/Janab/sahab/bhai), "naam"
 * wala jumla, jumlay ke darmiyan bara harf wala lafz (known words ke
 * ilawa), pata ke lafz number/naam ke saath (gali/mohalla/block/house/
 * plot/sector/street/road), Urdu script ke naam/pata/mohalla/gali/
 * makan lafz, aur raqam (currency nishan, lakh/hazar, comma wali ya
 * 5+ digit raqam). Ye warning hai, guarantee nahi — preview hadd
 * asal hifazat hai.
 * Batch 24 K1 (researcher saboot): chhota-harf naam bhi pakra jata
 * hai — "patternfake ka baqaya" jaisa lafz + ka/ki/ko/se (known
 * business lafz chhor kar), Urdu script lafz + کا/کی/کو/سے (known
 * Urdu lafz chhor kar), aur customer/baqaya/wala ke saath 3-4 digit
 * raqam ("ek customer par 1500 baqaya", "1500 wala customer").
 * Aam sawal ("baqaya kyun barh raha hai", "300 customer hain",
 * "2026 mein naye customer") baghair warning chalta hai.
 * Batch 27: naam subject kitna/kitni/kitne/kab aur
 * کتنا/کتنی/کتنے/کب se foran pehle ho to bhi warning hai
 * ("patternfake kitna baqaya deta hai", "احمد کتنا بقایا دیتا ہے")
 * — aam subject ("baqaya kitna hai", "collection kitni hui",
 * "وصولی کتنی ہوئی") known lafz hai, warning nahi. Ye warning hi
 * hai, sakht rok nahi: sawal preview mein dobara confirm mangta
 * hai, roadmap/purana mashwara/jawab par structured rok rehti hai.
 * Batch 30: darmiyani known cheez wala jumla bhi warning hai —
 * "patternfake baqaya kitna hai", "patternfake bill kab dega",
 * "احمد بل کب دے گا": ghair-known subject + baqaya/bill/
 * collection/wasooli (بقایا/بل/وصولی) + kitna/kab/fe'l. Aam
 * sawal ("baqaya kitna hai", "collection kitni hui", "وصولی
 * کتنی ہوئی") subject known honay ki wajah se mehfooz hai.
 * @returns {string[]} subset of ['name','address','amount']
 */
export function mashirQuestionWarnings(text) {
  const raw = foldMashirDigits(text);
  if (!raw.trim()) return [];
  const warnings = new Set();
  // --- raqam ---
  if (/(?:\brs\.?|\bpkr\b|rupay|rupees?|روپے|روپیہ)\s*[\d,]+/i.test(raw)
      || /[\d,]+\s*(?:rupay|rupees?|lakh|lac|hazar|روپے|لاکھ|ہزار)\b/i.test(raw)
      // Western (250,000) aur Indian (2,50,000) dono comma shaklein.
      || /\b\d{1,3}(?:(?:,\d{2})*,\d{3}|(?:,\d{3})+)\b/.test(raw)
      || /\b\d{5,}\b/.test(raw)) {
    warnings.add('amount');
  }
  // Batch 31: lafzon wali raqam bhi raqam hai — "ek customer
  // par paanch lakh baqaya" pehle warning baghair roadmap mein
  // jata tha kyunke regex sirf digit dekhta tha. Wohi
  // mashirWordAmounts jaanch jo jawab validation mein hai.
  // Gintee shakl nahi phansti: raqam ke foran baad customer/
  // gahak ho aur qareeb baqaya/wala na ho to woh gintee hai
  // ("teen hazar customer hain"), raqam nahi. Majmooi shakl
  // ("kul baqaya paanch lakh") par warning aati hai — preview
  // confirm qaida hai, roadmap rok personal jaanch par hai.
  if (!warnings.has('amount')) {
    const wordTokens = raw.toLocaleLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? [];
    const countWords = new Set([
      'customer', 'customers', 'gahak', 'gahakon', 'grahak',
      'گاہک', 'گاہکوں', 'کسٹمر'
    ]);
    for (const span of mashirWordAmountSpans(raw)) {
      if (span.value <= 31) continue;
      // Baqaya/wala span ke qareeb ho to gintee nahi, raqam
      // hai; door ka aam wasooli zikar gintee ko nahi rokta.
      const moneyContext = wordTokens
        .slice(Math.max(0, span.start - 3), span.end + 4)
        .some((word) => [
          'baqaya', 'wala', 'walay', 'wali', 'walon', 'wale',
          'بقایا', 'والا', 'والے', 'والی', 'والوں'
        ].includes(word));
      const countShape = countWords.has(wordTokens[span.end] ?? '')
        && !moneyContext;
      if (!countShape) {
        warnings.add('amount');
        break;
      }
    }
  }
  // Lafz-bala-faz token: punctuation hata kar, taake neeche wali
  // padosi jaanch (naam + ka/ki/ko/se, raqam + customer/baqaya/wala)
  // saaf lafzon par chale. Urdu digit pehle hi fold ho chuke hain.
  const tokens = raw.split(/\s+/)
    .map((word) => word.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean);
  if (!warnings.has('amount')) {
    // Batch 24 K1: 3-4 digit raqam customer/baqaya/wala ke pados
    // mein ek shakhs ki raqam ho sakti hai. "300 customer hain"
    // gintee hai (raqam ke foran baad customer) — woh nahi phansti;
    // "2026 mein naye customer" saal hai — woh bhi nahi.
    const beforeTriggers = new Set([
      'customer', 'customers', 'baqaya', 'wala', 'walay', 'wali', 'walon',
      'گاہک', 'گاہکوں', 'کسٹمر', 'بقایا', 'والا', 'والے', 'والی', 'والوں'
    ]);
    const afterTriggers = new Set([
      'baqaya', 'wala', 'walay', 'wali', 'walon',
      'بقایا', 'والا', 'والے', 'والی', 'والوں'
    ]);
    for (let i = 0; i < tokens.length && !warnings.has('amount'); i += 1) {
      if (!/^\d{3,4}$/.test(tokens[i])) continue;
      const value = Number(tokens[i]);
      const next = (tokens[i + 1] ?? '').toLocaleLowerCase();
      for (let j = Math.max(0, i - 3); j <= Math.min(tokens.length - 1, i + 3); j += 1) {
        if (j === i) continue;
        const neighbour = tokens[j].toLocaleLowerCase();
        // "1500 ka customer" bhi ek shakhs ki raqam hai; sirf
        // "1500 customer" gintee hai, woh nahi phansti.
        const hit = j < i ? beforeTriggers.has(neighbour)
          : afterTriggers.has(neighbour)
            || (j === i + 2 && (neighbour === 'customer' || neighbour === 'گاہک')
              && ['ka', 'ki', 'کا', 'کی'].includes(next));
        if (!hit) continue;
        // Saal wali shakl: "2026 mein ..." raqam nahi hai, jab tak
        // raqam ke foran baad wala/baqaya na ho ("2026 wala customer"
        // raqam hi hai).
        if (value >= 2000 && value <= 2099 && (next === 'mein' || next === 'میں')
            && !(j === i + 1 && afterTriggers.has(neighbour))) continue;
        warnings.add('amount');
        break;
      }
    }
  }
  // --- pata ---
  if (/\b(?:gali|mohalla|block|sector|house|plot|street|road|colony|town)\s*(?:no\.?|number|#)?\s*(?:\d+|[A-Z][a-z]+)/i.test(raw)
      || /\b(?:pata|address)\s*(?:hai|:|=)/i.test(raw)
      || /(?:پتہ|محلہ|گلی|مکان|گھر\s*نمبر)/.test(raw)) {
    warnings.add('address');
  }
  // --- naam ---
  if (/\b(?:mr|mrs|miss|janab)\.?\s+\p{L}+/iu.test(raw)
      || /\p{L}+\s+(?:sahab|sahib)\b/iu.test(raw)
      || /\b(?:naam|name)\s*(?:hai|:|=)\s*\p{L}+/iu.test(raw)
      || /\p{L}+\s+naam\s+ke\b/iu.test(raw)
      || /نام/.test(raw)) {
    warnings.add('name');
  } else {
    const words = raw.split(/\s+/);
    // Jumlay ke shuru mein naam + ka/ki/ko: "Ahmed ka baqaya" —
    // aam business lafz (Baqaya/Collection...) known list mein hain.
    const first = (words[0] ?? '').replace(/[^\p{L}]/gu, '');
    if (/^[A-Z][a-z]{2,}$/.test(first)
        && !MASHIR_KNOWN_WORDS.has(first.toLocaleLowerCase())
        && /^(?:ka|ki|ke|ko|se|ne|par|wala|walay|wali|walon|wale)$/i.test((words[1] ?? '').replace(/[^\p{L}]/gu, ''))) {
      warnings.add('name');
    }
    // Andar bara harf wala jura lafz (CamelCase) naam jaisa lagta hai.
    if (!warnings.has('name')
        && words.some((word) => /^[A-Z][a-z]+(?:[A-Z][a-z]+)+$/
          .test(word.replace(/[^\p{L}]/gu, '')))) {
      warnings.add('name');
    }
    // Jumlay ke darmiyan bara harf: "... PatternFakeName ka baqaya" —
    // jumlay ka pehla lafz aur known words chhor kar.
    if (!warnings.has('name')) {
      for (let i = 1; i < words.length; i += 1) {
        const word = words[i].replace(/[^\p{L}]/gu, '');
        if (/^[A-Z][a-z]{2,}$/.test(word) && !MASHIR_KNOWN_WORDS.has(word.toLocaleLowerCase())) {
          warnings.add('name');
          break;
        }
      }
    }
    // Batch 24 K1 + Batch 26: chhota-harf naam — "patternfake ka
    // baqaya kitna hai?", "patternfake ne baqaya nahi diya",
    // "patternfake par baqaya hai", "patternfake wala customer".
    // Known business lafz ("baqaya ka", "customer ne", "baqaya par",
    // "customer wala package", "karnay ka") naam nahi hain.
    if (!warnings.has('name')) {
      for (let i = 0; i + 1 < tokens.length; i += 1) {
        if (/^[a-z]{3,}$/.test(tokens[i])
            && !MASHIR_KNOWN_WORDS.has(tokens[i])
            && ['ka', 'ki', 'ko', 'se', 'ne', 'par', 'wala', 'walay', 'wali', 'walon', 'wale'].includes(tokens[i + 1].toLocaleLowerCase())) {
          warnings.add('name');
          break;
        }
      }
    }
    // Batch 24 K1 + Batch 26: Urdu script naam — "احمد کا بقایا
    // کتنا ہے؟", "احمد نے بقایا نہیں دیا", "احمد پر بقایا ہے",
    // "احمد والا گاہک". Known Urdu lafz ("وصولی کا", "گاہک نے",
    // "بقایا پر", "مہینے کا منافع") naam nahi hain.
    if (!warnings.has('name')) {
      for (let i = 0; i + 1 < tokens.length; i += 1) {
        if (/^[\u0600-\u06FF]{2,}$/.test(tokens[i])
            && !MASHIR_KNOWN_WORDS_URDU.has(tokens[i])
            && ['کا', 'کی', 'کو', 'سے', 'نے', 'پر', 'والا', 'والے', 'والی', 'والوں'].includes(tokens[i + 1])) {
          warnings.add('name');
          break;
        }
      }
    }
    // Batch 27: naam subject + kitna/kitni/kitne/kab — "patternfake
    // kitna baqaya deta hai", "patternfake kab aayega". Subject
    // known business lafz ho ("baqaya kitna hai", "collection kitni
    // hui", "wasooli kab hogi") to warning nahi. Bara harf wala
    // subject jumlay ke shuru mein bhi pakra jata hai.
    if (!warnings.has('name')) {
      for (let i = 0; i + 1 < tokens.length; i += 1) {
        const subject = tokens[i].toLocaleLowerCase();
        if (/^[a-z]{3,}$/.test(subject)
            && !MASHIR_KNOWN_WORDS.has(subject)
            && ['kitna', 'kitni', 'kitne', 'kitnay', 'kab']
              .includes(tokens[i + 1].toLocaleLowerCase())) {
          warnings.add('name');
          break;
        }
      }
    }
    // Batch 27: Urdu naam subject + کتنا/کتنی/کتنے/کب — "احمد کتنا
    // بقایا دیتا ہے", "احمد کب آئے گا". Aam subject ("بقایا کتنا
    // ہے", "وصولی کتنی ہوئی", "تنخواہ کب ملے گی") known hai.
    if (!warnings.has('name')) {
      for (let i = 0; i + 1 < tokens.length; i += 1) {
        if (/^[\u0600-\u06FF]{2,}$/.test(tokens[i])
            && !MASHIR_KNOWN_WORDS_URDU.has(tokens[i])
            && ['کتنا', 'کتنی', 'کتنے', 'کب'].includes(tokens[i + 1])) {
          warnings.add('name');
          break;
        }
      }
    }
    // Batch 30: darmiyani known cheez — "patternfake baqaya
    // kitna hai", "patternfake bill kab dega", "patternfake
    // wasooli kab karega", "patternfake collection kitni deta
    // hai". Subject ghair-known ho, darmiyan mein baqaya/bill/
    // bills/collection/wasooli ho, aur us ke baad kitna/kab ya
    // shakhs-fe'l (nahi ke saath bhi) aaye to naam warning hai.
    // Known subject ("mera baqaya kitna hai", "kul collection
    // kitni hui", "customer bill kab dega") mehfooz hai — yahi
    // hifazat aam sawal ko warning se bachati hai.
    if (!warnings.has('name')) {
      const lower = tokens.map((token) => token.toLocaleLowerCase());
      const middles = new Set(['baqaya', 'bill', 'bills', 'collection', 'wasooli']);
      const triggers = new Set([
        'kitna', 'kitni', 'kitne', 'kitnay', 'kab',
        'deta', 'deti', 'dete', 'detay', 'dega', 'degi', 'denge', 'dengay',
        'leta', 'leti', 'lete', 'lega', 'legi',
        'karta', 'karti', 'kartay', 'karega', 'karegi',
        'aata', 'aati', 'aatay', 'aayega', 'aayegi',
        'jata', 'jati', 'jatay', 'jayega', 'jayegi',
        'bharta', 'bharti', 'bharega', 'bharegi',
        'mangta', 'mangti', 'chhorta', 'chhorti',
        'diya', 'aaya', 'aayi', 'gaya', 'gayi',
        // Batch 31: owes/owe shakhs-fe'l hai.
        'owes', 'owe', 'owed'
      ]);
      for (let i = 0; i + 2 < lower.length && !warnings.has('name'); i += 1) {
        if (!/^[a-z]{3,}$/.test(lower[i]) || MASHIR_KNOWN_WORDS.has(lower[i])) continue;
        if (!middles.has(lower[i + 1])) continue;
        const after = lower[i + 2];
        const after2 = lower[i + 3] ?? '';
        if (triggers.has(after)
            || ((after === 'nahi' || after === 'nahin') && triggers.has(after2))) {
          warnings.add('name');
        }
      }
    }
    // Batch 30: Urdu darmiyani known cheez — "احمد بقایا کتنا
    // ہے", "احمد بل کب دے گا", "احمد وصولی کب کرے گا". Known
    // subject ("بقایا کتنا ہے", "وصولی کتنی ہوئی", "گاہک بل کب
    // دے گا", "میرا بقایا کتنا ہے") mehfooz hai.
    if (!warnings.has('name')) {
      const middlesUrdu = new Set(['بقایا', 'بل', 'وصولی']);
      const triggersUrdu = new Set([
        'کتنا', 'کتنی', 'کتنے', 'کب',
        'دیتا', 'دیتی', 'دیتے',
        'لیتا', 'لیتی',
        'کرتا', 'کرتی',
        'آتا', 'آتی', 'جاتا', 'جاتی',
        'بھرتا', 'بھرتی', 'مانگتا', 'چھوڑتا',
        'دیا', 'آیا', 'آئی', 'گیا', 'گئی'
      ]);
      // Aanay wala waqt jori mein hai: دے گا / کرے گا / آئے گا.
      // Akela دیں hukm hai ("توجہ دیں"), shakhs-fe'l nahi —
      // woh trigger nahi hai, warna aam qadam phans jata hai.
      const futureStemsUrdu = new Set(['دے', 'لے', 'کرے', 'آئے', 'جائے']);
      const futureTailsUrdu = new Set(['گا', 'گی', 'گے']);
      for (let i = 0; i + 2 < tokens.length && !warnings.has('name'); i += 1) {
        if (!/^[\u0600-\u06FF]{2,}$/.test(tokens[i])
            || MASHIR_KNOWN_WORDS_URDU.has(tokens[i])) continue;
        if (!middlesUrdu.has(tokens[i + 1])) continue;
        const after = tokens[i + 2];
        const after2 = tokens[i + 3] ?? '';
        const after3 = tokens[i + 4] ?? '';
        if (triggersUrdu.has(after)
            || (futureStemsUrdu.has(after) && futureTailsUrdu.has(after2))
            || (after === 'نہیں' && (triggersUrdu.has(after2)
              || (futureStemsUrdu.has(after2) && futureTailsUrdu.has(after3))))) {
          warnings.add('name');
        }
      }
    }
    // Batch 28: naam subject + fe'l shakl — "patternfake bill nahi
    // deta", "patternfake nahi aata", "patternfake bill deta hai".
    // Subject ghair-known lafz ho aur aglay teen lafzon mein
    // shakhs-fe'l (deta/leta/karta/aata/jata/bharta...) aaye,
    // darmiyan mein object (bill/baqaya) ya nahi ho sakta hai.
    // Known subject ("customer bill nahi deta", "fiber nahi
    // chalta", "bijli nahi aati", "baqaya kitna hai") warning
    // nahi hai — known-word hifazat yahi hai.
    if (!warnings.has('name')) {
      const lower = tokens.map((token) => token.toLocaleLowerCase());
      const personVerbs = new Set([
        'deta', 'deti', 'dete', 'detay', 'leta', 'leti', 'lete',
        'karta', 'karti', 'kartay', 'aata', 'aati', 'aatay',
        'jata', 'jati', 'jatay', 'bharta', 'bharti', 'mangta',
        'mangti', 'chhorta', 'chhorti', 'diya', 'aaya', 'aayi',
        'gaya', 'gayi',
        // Batch 30: aanay walay waqt ki shaklein bhi shakhs-fe'l
        // hain — "patternfake dega", "patternfake bill nahi dega".
        'dega', 'degi', 'denge', 'dengay', 'lega', 'legi',
        'karega', 'karegi', 'aayega', 'aayegi', 'jayega', 'jayegi',
        'bharega', 'bharegi',
        // Batch 31: "patternfake owes 1500" ghayab jata tha —
        // owes/owe bhi shakhs-fe'l hai.
        'owes', 'owe', 'owed'
      ]);
      for (let i = 0; i < lower.length && !warnings.has('name'); i += 1) {
        if (!/^[a-z]{3,}$/.test(lower[i]) || MASHIR_KNOWN_WORDS.has(lower[i])) continue;
        const next = lower[i + 1] ?? '';
        const next2 = lower[i + 2] ?? '';
        const next3 = lower[i + 3] ?? '';
        const hit = personVerbs.has(next)
          || ((next === 'nahi' || next === 'nahin') && personVerbs.has(next2))
          || (next2 === 'nahi' || next2 === 'nahin') && personVerbs.has(next3)
          || personVerbs.has(next2);
        if (hit) warnings.add('name');
      }
    }
    // Batch 28: Urdu naam subject + fe'l — "احمد بل نہیں دیتا",
    // "احمد نہیں آتا", "احمد بل دیتا ہے". Known subject ("گاہک بل
    // نہیں دیتا", "فائبر نہیں چلتا", "بجلی نہیں آتی") mehfooz hai.
    if (!warnings.has('name')) {
      const personVerbsUrdu = new Set([
        'دیتا', 'دیتی', 'دیتے', 'لیتا', 'لیتی', 'کرتا', 'کرتی',
        'آتا', 'آتی', 'جاتا', 'جاتی', 'بھرتا', 'بھرتی', 'مانگتا',
        'چھوڑتا', 'دیا', 'آیا', 'آئی', 'گیا', 'گئی'
      ]);
      // Batch 30 aanay wala waqt jori mein: "احمد دے گا",
      // "احمد بل نہیں دے گا". Akela دیں hukm hai ("بقایا پر
      // توجہ دیں"), shakhs-fe'l nahi.
      const futureStemsUrdu = new Set(['دے', 'لے', 'کرے', 'آئے', 'جائے']);
      const futureTailsUrdu = new Set(['گا', 'گی', 'گے']);
      const futureAt = (stem, tail) => futureStemsUrdu.has(stem)
        && futureTailsUrdu.has(tail);
      for (let i = 0; i < tokens.length && !warnings.has('name'); i += 1) {
        if (!/^[\u0600-\u06FF]{2,}$/.test(tokens[i])
            || MASHIR_KNOWN_WORDS_URDU.has(tokens[i])) continue;
        const next = tokens[i + 1] ?? '';
        const next2 = tokens[i + 2] ?? '';
        const next3 = tokens[i + 3] ?? '';
        const next4 = tokens[i + 4] ?? '';
        const hit = personVerbsUrdu.has(next)
          || (next === 'نہیں' && personVerbsUrdu.has(next2))
          || (next2 === 'نہیں' && personVerbsUrdu.has(next3))
          || personVerbsUrdu.has(next2)
          || futureAt(next, next2)
          || futureAt(next2, next3)
          || (next === 'نہیں' && futureAt(next2, next3))
          || (next2 === 'نہیں' && futureAt(next3, next4));
        if (hit) warnings.add('name');
      }
    }
  }
  return [...warnings];
}

/**
 * Ek shakhs ki raqam shakl (Batch 28): amount warning har raqam
 * par aati hai, magar roadmap/purana mashwara sirf tab girta hai
 * jab raqam ek shakhs ki taraf ishara kare — "1500 wala customer
 * se wasooli karein", "ek customer par 50000 baqaya", "customer
 * se Rs 1500 lein", "۱۵۰۰ والا گاہک". Majmooi raqam ("Baqaya
 * 50000 kam karein", "Pichhla hadaf 98764 tha") preview mein
 * asal text ke saath dikh kar ja sakti hai; gintee ("300
 * customer hain") raqam hi nahi hai. Hadd pakki hai: ek ki
 * raqam preview-confirm se bhi kabhi nahi jati.
 */
export function mashirPersonalAmount(text) {
  const raw = foldMashirDigits(text);
  if (!raw.trim() || !mashirQuestionWarnings(raw).includes('amount')) return false;
  const tokens = raw.split(/\s+/)
    .map((word) => word.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean);
  const lower = tokens.map((token) => token.toLocaleLowerCase());
  const walaWords = new Set([
    'wala', 'walay', 'wali', 'walon', 'wale', 'والا', 'والے', 'والی', 'والوں'
  ]);
  const personWords = new Set([
    'customer', 'customers', 'gahak', 'gahakon', 'grahak', 'shakhs',
    'گاہک', 'گاہکوں', 'کسٹمر', 'شخص'
  ]);
  const amountAt = (index) => {
    const token = lower[index] ?? '';
    if (/^\d{3,}$/.test(token)) return Number(token);
    if (['lakh', 'lac', 'hazar', 'hazaar', 'crore', 'karor', 'لاکھ', 'ہزار', 'کروڑ']
      .includes(token)) return Number.MAX_SAFE_INTEGER;
    if (['rs', 'pkr', 'rupay', 'rupees', 'روپے', 'روپیہ'].includes(token)
        && /^\d+$/.test(lower[index + 1] ?? '')) return Number(lower[index + 1]);
    return null;
  };
  for (let i = 0; i < lower.length; i += 1) {
    const value = amountAt(i);
    if (value === null) continue;
    for (let j = Math.max(0, i - 3); j <= Math.min(lower.length - 1, i + 3); j += 1) {
      if (j === i) continue;
      const neighbour = lower[j];
      if (walaWords.has(neighbour) && Math.abs(j - i) <= 2) return true;
      if (!personWords.has(neighbour)) continue;
      // "300 customer hain" gintee hai: chhoti gintee foran
      // customer se pehle, wala/baqaya/wasooli baghair.
      const countShape = j === i + 1 && value < 1000
        && !lower.some((word) => walaWords.has(word)
          || ['baqaya', 'wasooli', 'بقایا', 'وصولی'].includes(word));
      if (!countShape) return true;
    }
  }
  // Batch 31: lafzon wali raqam ka span bhi ek-shakhs jaanch
  // mein hai — wala span ke qareeb ho ya shakhs lafz span ke
  // teen lafzon ke andar ho to ek ki raqam hai. Gintee shakl
  // warning tak aati hi nahi (upar qaida), majmooi shakl
  // ("kul baqaya paanch lakh kam karein") shakhs pados baghair
  // chalti hai.
  for (const span of mashirWordAmountSpans(raw)) {
    if (span.value <= 31) continue;
    for (let j = Math.max(0, span.start - 3);
      j <= Math.min(lower.length - 1, span.end + 2); j += 1) {
      if (j >= span.start && j < span.end) continue;
      const neighbour = lower[j];
      if (walaWords.has(neighbour)
          && (Math.abs(j - span.start) <= 2 || Math.abs(j - span.end) <= 2)) {
        return true;
      }
      if (personWords.has(neighbour)) {
        const countShape = j === span.end && span.value < 100000
          && !lower.slice(Math.max(0, span.start - 3), span.end + 4)
            .some((word) => walaWords.has(word)
              || ['baqaya', 'بقایا'].includes(word));
        if (!countShape) return true;
      }
    }
  }
  // "ek customer" / "ایک گاہک" ke saath koi bhi amount warning
  // ek shakhs ki raqam hai, faasla kitna bhi ho.
  for (let i = 0; i + 1 < lower.length; i += 1) {
    if ((lower[i] === 'ek' || lower[i] === 'aik' || lower[i] === 'ایک')
        && personWords.has(lower[i + 1])) return true;
  }
  return false;
}

/**
 * Roadmap step bhejnay se kyun roka gaya (Batch 24 K4): ek wajah
 * har step ki — phone/CNIC pehle, phir naam, phir pata, phir ek
 * shakhs ki raqam (Batch 28 amount: "1500 wala customer se
 * wasooli karein" payload mein gaya tha, ab nahi jata). Sirf
 * wajah ka naam wapas aata hai, step ka text kabhi nahi, taake
 * preview mein gintee + wajah dikh sakay baghair text bahar bheje.
 * @returns {'phone'|'cnic'|'name'|'address'|'amount'|null}
 */
export function mashirRoadmapDropReason(text) {
  const guard = guardMashirQuestion(text);
  if (!guard.ok) return guard.reason;
  const warnings = mashirQuestionWarnings(text);
  if (warnings.includes('name')) return 'name';
  if (warnings.includes('address')) return 'address';
  if (mashirPersonalAmount(text)) return 'amount';
  return null;
}

/**
 * The same guard over a whole payload, checked again right before
 * sending (preview ke baad payload badla ho to bhi number bahar na jaye).
 * @returns {{ ok: boolean, reason: string|null, field: string|null }}
 */
export function guardMashirPayload(payload) {
  if (!payload || typeof payload !== 'object') return { ok: true, reason: null, field: null };
  const checks = [
    ['question', payload.question],
    ['previousAdvice', payload.previousAdvice?.mashwara],
    ['previousAdvice', payload.previousAdvice?.qadam],
    ...(Array.isArray(payload.roadmap?.steps)
      ? payload.roadmap.steps.map((step) => ['roadmapStep', step?.text])
      : [])
  ];
  for (const [field, text] of checks) {
    if (typeof text !== 'string' || !text) continue;
    const guard = guardMashirQuestion(text);
    if (!guard.ok) return { ok: false, reason: guard.reason, field };
  }
  return { ok: true, reason: null, field: null };
}

/**
 * Last-line defence for the prompt builder: returns a copy of the
 * payload with any guarded text removed, so even a hand-built payload
 * cannot carry a phone/CNIC into the prompt.
 */
export function sanitizeMashirPayloadForSend(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  const clean = { ...payload };
  const dropped = new Set(Array.isArray(clean.privacyDropped) ? clean.privacyDropped : []);
  // Batch 29: same-days number sirf phone ka hai — prompt mein
  // kabhi nahi jata, chahe payload haath se bana ho.
  delete clean.localChart;
  for (const section of ['collection', 'munafa']) {
    if (clean[section] && typeof clean[section] === 'object'
        && 'previousSameDays' in clean[section]) {
      clean[section] = { ...clean[section] };
      delete clean[section].previousSameDays;
    }
  }
  // Batch 30: kharcha/category same-days bhi sirf phone ka hai —
  // haath se bana payload bhi woh number prompt mein nahi bhej
  // sakta. byCategoryPrevious (poora pichhla, fold hifazat ke
  // saath) bheja janay wala majmooi number hai, woh rehta hai.
  if (clean.expenses && typeof clean.expenses === 'object') {
    const sameDaysKeys = [
      'previousSameDays', 'byCategoryPreviousSameDays',
      'expenseCategoryPreviousSameDays',
      'expenseCategoryPreviousSameDaysSuppressed'
    ];
    if (sameDaysKeys.some((key) => key in clean.expenses)) {
      clean.expenses = { ...clean.expenses };
      for (const key of sameDaysKeys) delete clean.expenses[key];
    }
  }
  // Local chart payload galti se bhejnay ki koshish ho to headline
  // number prompt mein jatay hi nahi — chart sirf phone ke liye hai.
  if (clean.localOnlyChart === true) {
    delete clean.localOnlyChart;
    for (const section of ['billed', 'collection', 'baqi', 'expenses', 'munafa', 'otherDues']) {
      if (clean[section] && typeof clean[section] === 'object') {
        clean[section] = { ...clean[section] };
        for (const key of Object.keys(clean[section])) {
          if (typeof clean[section][key] === 'number') clean[section][key] = null;
        }
      }
    }
    if (clean.collectionBreakdown && typeof clean.collectionBreakdown === 'object') {
      clean.collectionBreakdown = { ...clean.collectionBreakdown };
      for (const which of Object.keys(clean.collectionBreakdown)) {
        const part = clean.collectionBreakdown[which];
        if (!part || typeof part !== 'object') continue;
        clean.collectionBreakdown[which] = { ...part };
        for (const key of Object.keys(clean.collectionBreakdown[which])) {
          if (typeof clean.collectionBreakdown[which][key] === 'number') {
            clean.collectionBreakdown[which][key] = null;
          }
        }
      }
    }
    clean.collectionRatePercent = null;
    clean.currentMonthSettlementPercent = null;
    clean.headlineSuppressed = ['localOnlyChart'];
  }
  if (typeof clean.question === 'string' && !guardMashirQuestion(clean.question).ok) {
    delete clean.question;
    delete clean.questionWarnings;
    dropped.add('question');
  }
  if (clean.previousAdvice) {
    const warnings = [
      ...mashirQuestionWarnings(clean.previousAdvice.mashwara),
      ...mashirQuestionWarnings(clean.previousAdvice.qadam)
    ];
    if (!guardMashirQuestion(clean.previousAdvice.mashwara).ok
        || !guardMashirQuestion(clean.previousAdvice.qadam).ok
        || warnings.includes('name') || warnings.includes('address')
        || mashirPersonalAmount(clean.previousAdvice.mashwara)
        || mashirPersonalAmount(clean.previousAdvice.qadam)) {
      delete clean.previousAdvice;
      dropped.add('previousAdvice');
    }
  }
  if (Array.isArray(clean.roadmap?.steps)) {
    const steps = [];
    const droppedCounts = { ...(clean.roadmapDropped ?? {}) };
    for (const step of clean.roadmap.steps) {
      const reason = mashirRoadmapDropReason(step?.text);
      if (reason) {
        dropped.add('roadmapStep');
        droppedCounts[reason] = (droppedCounts[reason] ?? 0) + 1;
      } else steps.push(step);
    }
    if (steps.length !== clean.roadmap.steps.length) {
      clean.roadmap = {
        ...clean.roadmap,
        steps,
        doneCount: steps.filter((step) => step?.done === true).length,
        pendingCount: steps.filter((step) => step?.done !== true).length
      };
    }
    if (Object.keys(droppedCounts).length) clean.roadmapDropped = droppedCounts;
  }
  if (dropped.size) clean.privacyDropped = [...dropped];
  return clean;
}

/**
 * The advisor prompt. Salees Urdu, tajir usool as principles with dukaan /
 * stock misalein — never a claim about a community, never an invented
 * story, never a figure that is not in the payload. JSON-only answer so
 * the app can show mashwara + one qadam + the number it rests on, and
 * save roadmap steps.
 */
/**
 * Woh JSON jo prompt ke andar jata hai (Batch 24): sanitized payload
 * baghair sawal ke — sawal prompt mein apni alag satar par ek hi
 * dafa jata hai, JSON mein dobara nahi. Preview bhi yehi JSON
 * dikhata hai aur sawal us ke oopar ek dafa, taake Chief ko exact
 * pata ho kya ja raha hai.
 */
export function mashirPromptPayload(rawPayload) {
  const clean = sanitizeMashirPayloadForSend(rawPayload);
  if (!clean || typeof clean !== 'object') return clean;
  const payload = { ...clean };
  delete payload.question;
  delete payload.questionWarnings;
  return payload;
}

export function buildMashirPrompt(rawPayload) {
  const sanitized = sanitizeMashirPayloadForSend(rawPayload);
  const payload = mashirPromptPayload(rawPayload);
  const lines = [
    'Aap ek tajurbakaar chhotay ISP ke business khooji hain. Neeche sirf majmooi number diye gaye hain (PKR), kisi ek customer ka naam, number ya raqam nahi hai.',
    'Usool: puranay tajir usool par mashwara dein — udhaar ki hadd, wasooli pehle, kharcha aamdani se bandha, stock aur cash ka farq — dukaan aur stock ki saada misal se samjhayein. Kisi qaum ya giroh ke baaray mein aam daawa na karein. Ghari hui kahani na sunayein. Jo number neeche nahi, woh daawa na karein.',
    'Agar previousAdvice diya hai to wohi baat dobara na kahein; roadmap mein jo step done hai woh ho gaya samjhein, pending par agla qadam dein.',
    'Jahan number null hai woh chhoti tadaad ki hifazat mein roka gaya hai — usay zero na samjhein aur us ka andaza daawa na karein. Jawab mein koi naam, pata, phone ya CNIC na likhein, aur koi naya number na gharrein: har raqam neeche diye gaye majmooi numberon se hi lein.',
    'Mahina jaari hai: currentMonth ke number asOfDay din tak ke hain, mahinay ke kul din daysInMonth hain — jaari mahinay ko poore pichhle mahinay se seedha toal kar girawat ya barhawa na kahein, rukh batatay hue guzray din lazmi ginain. baqi.current sirf is mahinay ke billon ka baqaya hissa hai aur baqi.previous sirf pichhle mahinay ke billon ka baqaya hissa hai — baqi.previous pichhle mahinay ka kul baqaya NAHI hai, is liye baqi.total aur baqi.previous ke farq se baqaya ka rukh ya percent kabhi na nikalein; baqi.total mein is mahinay, pichhle mahinay, puranay, manual aur aanay walay billon ka baqaya sab shamil hai.',
    'Kharcha categories ki tareef: expenses.byCategoryCurrent jaari mahinay ki categories hain aur jaari mahina adhoora hai (sirf asOfDay din tak), expenses.byCategoryPrevious pichhle poore mahinay ki categories hain — category ka farq toaltay hue adhoora jaari aur poora pichhla lazmi ginain, seedha girawat ya barhawa ka daawa na karein. byCategoryPrevious null ho to woh chhoti tadaad ki hifazat mein roka gaya hai, zero nahi hai. Koi category ek taraf ghayab ho to usay zero na samjhein — woh chhoti tadaad ki wajah se Other expenses mein mili ho sakti hai; jis category ka number dono taraf na ho us ka farq ya percent na nikalein, aur total se subtraction kar ke mili hui category ki raqam ka andaza daawa na karein.',
    'Numberon ki tareef: collection us mahinay ki kul cash hai (purana baqaya aur advance wasooli samait, is liye collectionRatePercent 100 se zyada ho sakta hai); baghair reversal-link negative satar collection mein shamil nahi, asal linked reversal net hai. collectionBreakdown mein ticket/addon/manual hissa alag hai aur billCash baqi cash hai. currentMonthSettlementPercent sirf is mahinay ke priced billon par lagi cash/credit ka hissa hai — unpricedBills is mahinay ke baghair-qeemat billon ki sirf gintee hai, un ki raqam maloom nahi, is liye settlement ko kul customer wasooli na samjhein. baqayaAge.futureMonth aanay walay mahinay ke bill hain, currentMonth mein shamil nahi, baqi.total mein shamil hain. otherDues.manualBaqaya baqi.total mein shamil hai, installationFeePendingRecorded baqi.total mein shamil nahi — dono ko dobara na jodein.',
    'Jawab sirf JSON mein dein, koi aur text nahi. Lambi English tafseel bilkul nahi — pehle salees Urdu, mukhtasar:',
    '{"mashwara":"salees Urdu script mein sirf 2 se 3 chhoti satar","qadam":"ek saaf agla qadam, ek chhoti satar","number":"woh majmooi number jis par mashwara bana","steps":["roadmap step 1","step 2","step 3"]}',
    'steps lazmi hain: theek 3 chhotay amal ke qabil step dein, khaali steps kabhi na dein. Mashwara sirf mashwara hai, faisla malik ka hai — qeemat ya customer badalnay ka hukm na dein, sirf soch dein.'
  ];
  if (sanitized?.question) {
    // Sawal ek hi dafa: ye satar. JSON mein sawal nahi hai
    // (mashirPromptPayload), is liye do dafa nahi jata.
    lines.push(`Malik ka sawal: ${sanitized.question}`);
    lines.push('Sawal ka jawab bhi inhi majmooi numberon ki roshni mein dein.');
  }
  lines.push('Majmooi number (JSON):');
  lines.push(JSON.stringify(payload));
  return lines.join('\n');
}

/**
 * Hukm zabaan (Batch 22 + Batch 26): mashwara sirf mashwara hai —
 * qeemat/customer/connection badalnay ka hukm, "foran/lazmi/must"
 * wali sakhti jawab mein save nahi hoti. Roman verb shaklein bhi
 * hukm hain: "Qeemat barhana behtar hai", "Qeemat ghataana",
 * "Connection band karna chahiye", "kaat/nikaal karne" — verb stem
 * (barhana/barhanay/ghataana) aur band/kaat/nikaal ke saath
 * karna/karne/chahiye/karein parkha jata hai. Aam qadam hukm nahi:
 * "wasooli pehle karein", "kharcha kam karna chahiye", "qeemat par
 * sochna chahiye" saaf chaltay hain.
 * Batch 27: "Rate barha dein", "Package mehnga kar dein" aur
 * English "Increase the prices now" bhi hukm hai — rate/package/
 * prices subject ke saath barha/ghata/mehnga/sasta, aur
 * increase/raise/hike ke saath price/rate/package. "Collection
 * rate barhana" wasooli ka hadaf hai, qeemat ka hukm nahi — woh
 * aam qadam chalta hai.
 */
export function mashirHukmLanguage(text) {
  const raw = String(text ?? '')
    // Collection/wasooli rate qeemat nahi hai — usay pehle hata kar
    // parkha jata hai taake aam wasooli qadam na phanse.
    .replace(/\b(?:collection|wasooli|settlement)\s+rate\b/gi, 'collection');
  return /\b(?:foran|fauran|lazmi|hukm|must|immediately)\b/i.test(raw)
    || /\b(?:qeemat|price|prices|rate|rates|package|packages)\b[^.۔]{0,40}\b(?:barha\w*|ghata\w*|mehnga\w*|sasta\w*|kam|zyada)\b/i.test(raw)
    || /\bmehnga\s+(?:kar\s+dein|karein|karain|karo)\b/i.test(raw)
    || /\b(?:increase|raise|hike)\b[^.۔]{0,30}\b(?:price|prices|rate|rates|package|packages)\b/i.test(raw)
    || /\b(?:band|kaat|nikaal|nikal)\b[^.۔]{0,30}\b(?:karna|karne|karnay|chahiye|karein|karain|karo|dein|do|den)\b/i.test(raw)
    || /\b(?:connection|customer|band|kaat|nikal|nikaal)\b[^.۔]{0,30}\b(?:dein|do|den)\b/i.test(raw)
    // Batch 28 verb-noun hukm: "Connection kaatna chahiye",
    // "Customer nikaalna behtar hoga" — kaatna/nikaalna subject
    // ke saath ya chahiye/behtar/hoga ke saath hukm hai. Aam
    // qadam "wasooli pehle karein" is mein nahi aata.
    || /\b(?:connection|connections|customer|customers|gahak)\b[^.۔]{0,30}\b(?:kaatna|kaatne|kaatnay|nikaalna|nikalna|nikaalne|nikalne|band\s+karna)\b/i.test(raw)
    || /\b(?:kaatna|kaatne|kaatnay|nikaalna|nikalna|nikaalne|nikalne)\b[^.۔]{0,30}\b(?:chahiye|behtar|hoga|hogi|karein|karain|karo)\b/i.test(raw)
    // Batch 28 English hukm: "Cut their connection", "Remove
    // unpaid customers" — cut/remove sirf connection/customer/
    // unpaid ke saath, "cut costs" jaisi aam baat nahi phansti.
    || /\b(?:disconnect|cut off|raise the price)\b/i.test(raw)
    || /\b(?:cut|remove|drop|terminate)\b[^.۔]{0,30}\b(?:connection|connections|customer|customers|unpaid)\b/i.test(raw)
    || /\b(?:connection|connections|customer|customers)\b[^.۔]{0,20}\b(?:cut|remove|disconnect)\b/i.test(raw)
    || /(?:فوراً|لازمی|حکم|بند کر دیں|کاٹ دیں|نکال دیں|قیمت بڑھا|بڑھا دیں|قیمت\s*(?:بڑھانا|بڑھانے|گھٹانا|گھٹانے)|(?:قیمت|پیکیج|ریٹ)\s*(?:بڑھا|گھٹا|مہنگا|سستا)|مہنگا\s*(?:کر دیں|کریں)|(?:بند|کاٹ|نکال)\s*(?:کرنا|کرنے|کریں))/.test(raw)
    // Batch 31: Urdu hukm دو shakl — "بند کر دو", "کاٹ دو",
    // "نکال دو", "بڑھا دو", "مہنگا کر دو" bach jatay thay.
    // دو gintee ke tor par ("دو گاہک", "قیمت دو ہزار") hukm
    // nahi hai: fe'l stem ke foran baad wala دو hi parkha
    // jata hai.
    || /(?:بند\s*کر|کاٹ|نکال|بڑھا|گھٹا|مہنگا\s*کر|سستا\s*کر)\s*دو(?=\s|$|[۔.!؟?])/.test(raw)
    // Batch 28 Urdu verb-noun hukm: "کنکشن کاٹنا چاہیے",
    // "کسٹمر نکالنا بہتر ہوگا".
    || /(?:کنکشن|کسٹمر|گاہک)[^۔]{0,30}(?:کاٹنا|کاٹنے|نکالنا|نکالنے|بند کرنا)/.test(raw)
    || /(?:کاٹنا|کاٹنے|نکالنا|نکالنے)[^۔]{0,30}(?:چاہیے|بہتر|ہوگا|ہوگی|کریں)/.test(raw);
}

/**
 * Payload ke asal numeric field — jawab ki raqam inhi se milni
 * chahiye. Batch 27: string text ke number allowed NAHI hain —
 * sawal, roadmap step, purana mashwara ya mahina string mein likha
 * number jawab ki raqam ko jaiz nahi banata. Sirf woh number jo
 * payload mein asal numeric field ki surat gaya tha.
 */
function mashirPayloadNumbers(payload) {
  const allowed = new Set();
  const visit = (value) => {
    if (typeof value === 'number' && Number.isFinite(value)) {
      allowed.add(value);
      allowed.add(Math.abs(value));
      allowed.add(Math.round(value));
      allowed.add(Math.abs(Math.round(value)));
    } else if (Array.isArray(value)) {
      value.forEach(visit);
    } else if (value && typeof value === 'object') {
      Object.values(value).forEach(visit);
    }
  };
  visit(payload ?? {});
  return allowed;
}

// Batch 27 lafzon wali raqam: Roman/Urdu/English number-lafz +
// hazar/lakh/crore (ہزار/لاکھ/کروڑ). "Paanch lakh" aur "پانچ لاکھ"
// dono 500000 hain — payload ke numeric field se na milein to woh
// satar ghari hui raqam hai. Mila hua jumla ("do lakh tees hazar"
// = 230000) ek hi raqam ginna jata hai.
const MASHIR_NUMBER_WORDS = new Map(Object.entries({
  ek: 1, do: 2, teen: 3, chaar: 4, char: 4, paanch: 5, panch: 5,
  chhe: 6, chheh: 6, chay: 6, saat: 7, aath: 8, nau: 9, das: 10,
  gyarah: 11, barah: 12, terah: 13, chaudah: 14, pandrah: 15,
  solah: 16, satrah: 17, atharah: 18, unnees: 19, bees: 20,
  ikkees: 21, baees: 22, tees: 30, chalees: 40, pachaas: 50,
  pachas: 50, saath: 60, sattar: 70, assi: 80, navvay: 90,
  nabbay: 90, sau: 100,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40,
  fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  hundred: 100,
  'ایک': 1, 'دو': 2, 'تین': 3, 'چار': 4, 'پانچ': 5, 'چھ': 6,
  'چھے': 6, 'سات': 7, 'آٹھ': 8, 'نو': 9, 'دس': 10, 'گیارہ': 11,
  'بارہ': 12, 'تیرہ': 13, 'چودہ': 14, 'پندرہ': 15, 'سولہ': 16,
  'سترہ': 17, 'اٹھارہ': 18, 'انیس': 19, 'بیس': 20, 'اکیس': 21,
  'بائیس': 22, 'تئیس': 23, 'چوبیس': 24, 'پچیس': 25, 'چھبیس': 26,
  'ستائیس': 27, 'اٹھائیس': 28, 'انتیس': 29, 'تیس': 30, 'اکتیس': 31,
  'بتیس': 32, 'تینتیس': 33, 'چونتیس': 34, 'پینتیس': 35,
  'چھتیس': 36, 'سینتیس': 37, 'اڑتیس': 38, 'انتالیس': 39,
  'چالیس': 40, 'اکتالیس': 41, 'بیالیس': 42, 'تینتالیس': 43,
  'چوالیس': 44, 'پینتالیس': 45, 'چھیالیس': 46, 'سینتالیس': 47,
  'اڑتالیس': 48, 'انچاس': 49, 'پچاس': 50, 'اکیاون': 51, 'باون': 52,
  'ترپن': 53, 'چون': 54, 'پچپن': 55, 'چھپن': 56, 'ستاون': 57,
  'اٹھاون': 58, 'انسٹھ': 59, 'ساٹھ': 60, 'اکسٹھ': 61, 'باسٹھ': 62,
  'ترسٹھ': 63, 'چونسٹھ': 64, 'پینسٹھ': 65, 'چھیاسٹھ': 66,
  'سڑسٹھ': 67, 'اڑسٹھ': 68, 'انہتر': 69, 'ستر': 70, 'اکہتر': 71,
  'بہتر': 72, 'تہتر': 73, 'چوہتر': 74, 'پچھتر': 75, 'چھہتر': 76,
  'ستتر': 77, 'اٹھہتر': 78, 'اناسی': 79, 'اسی': 80, 'اکاسی': 81,
  'بیاسی': 82, 'تراسی': 83, 'چوراسی': 84, 'پچاسی': 85,
  'چھیاسی': 86, 'ستاسی': 87, 'اٹھاسی': 88, 'نواسی': 89, 'نوے': 90,
  'اکانوے': 91, 'بانوے': 92, 'ترانوے': 93, 'چورانوے': 94,
  'پچانوے': 95, 'چھیانوے': 96, 'ستانوے': 97, 'اٹھانوے': 98,
  'ننانوے': 99, 'سو': 100
}));
const MASHIR_AMOUNT_UNITS = new Map(Object.entries({
  hazar: 1000, hazaar: 1000, thousand: 1000, 'ہزار': 1000,
  lakh: 100000, lakhs: 100000, lac: 100000, 'لاکھ': 100000,
  crore: 10000000, crores: 10000000, karor: 10000000,
  karod: 10000000, 'کروڑ': 10000000,
  rupay: 1, rupees: 1, rupee: 1, 'روپے': 1, 'روپیہ': 1
}));

/**
 * Text ki lafzon wali raqmain (number-lafz + unit), exact value
 * aur token span ke saath — span Batch 31 warning/personal
 * jaanch ke liye hai (gintee shakl aur shakhs pados span se
 * parkha jata hai).
 */
function mashirWordAmountSpans(text) {
  const tokens = (foldMashirDigits(text).toLocaleLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? []);
  const amounts = [];
  // Batch 28 kasr lafz: dhai (2.5), dedh (1.5), sawa (1.25 ya
  // sawa teen = 3.25), saade teen (3.5), paune teen (2.75) —
  // Roman aur Urdu script dono. "Dhai lakh" 250000 hai, payload
  // 230000 par woh satar ghari hui raqam hai.
  const fractionAt = (start) => {
    const token = tokens[start];
    const nextWord = MASHIR_NUMBER_WORDS.get(tokens[start + 1]);
    if (['dhai', 'adhai', 'ڈھائی', 'اڑھائی'].includes(token)) {
      return { value: 2.5, count: 1 };
    }
    if (['dedh', 'ڈیڑھ'].includes(token)) return { value: 1.5, count: 1 };
    if (['saade', 'sade', 'saarhe', 'ساڑھے'].includes(token)) {
      return nextWord !== undefined && nextWord < 100
        ? { value: nextWord + 0.5, count: 2 } : null;
    }
    if (['paune', 'paunay', 'pone', 'پونے'].includes(token)) {
      return nextWord !== undefined && nextWord >= 2 && nextWord < 100
        ? { value: nextWord - 0.25, count: 2 } : null;
    }
    if (['sawa', 'sawaa', 'سوا'].includes(token)) {
      return nextWord !== undefined && nextWord < 100
        ? { value: nextWord + 0.25, count: 2 }
        : { value: 1.25, count: 1 };
    }
    return null;
  };
  // Ek number jumla: "do sau pachaas" = 250, "sau" akela = 100.
  const phraseAt = (start) => {
    const fraction = fractionAt(start);
    if (fraction) return fraction;
    let value = 0;
    let count = 0;
    while (start + count < tokens.length && count < 5
        && MASHIR_NUMBER_WORDS.has(tokens[start + count])) {
      const word = MASHIR_NUMBER_WORDS.get(tokens[start + count]);
      value = word === 100 ? (value || 1) * 100 : value + word;
      count += 1;
    }
    return count ? { value, count } : null;
  };
  for (let i = 0; i < tokens.length; i += 1) {
    const first = phraseAt(i);
    if (!first) continue;
    let cursor = i + first.count;
    if (!MASHIR_AMOUNT_UNITS.has(tokens[cursor])) continue;
    let total = 0;
    let unit = MASHIR_AMOUNT_UNITS.get(tokens[cursor]);
    total += first.value * unit;
    cursor += 1;
    // Mila hua jumla: "do lakh tees hazar", "ek crore paanch lakh"
    // — chhoti unit wala hissa usi raqam mein judta hai.
    for (;;) {
      const next = phraseAt(cursor);
      if (!next) break;
      const nextUnit = MASHIR_AMOUNT_UNITS.get(tokens[cursor + next.count]);
      if (!nextUnit || nextUnit >= unit) break;
      total += next.value * nextUnit;
      unit = nextUnit;
      cursor += next.count + 1;
    }
    amounts.push({ value: total, start: i, end: cursor });
    i = cursor - 1;
  }
  return amounts;
}

function mashirWordAmounts(text) {
  return mashirWordAmountSpans(text).map((span) => span.value);
}

/**
 * Text ke number nikaalta hai (Urdu digit, comma, lakh/hazar/crore,
 * percent samait). Chhoti gintee (31 tak: din/ghar/step) aam baat
 * hai; us se bari ya currency wali raqam payload ke asal numeric
 * field se milni chahiye, warna ghari hui hai. Batch 27: lafzon
 * wali raqam ("paanch lakh", "پانچ لاکھ", "do lakh tees hazar")
 * bhi isi usool par hai — milti raqam chalti hai, na milti satar
 * girti hai.
 */
function mashirUnmatchedNumbers(text, allowed, allowedYears = new Set()) {
  const raw = foldMashirDigits(text);
  const unmatched = [];
  const isAllowed = (value) => [...allowed]
    .some((candidate) => Math.abs(candidate - value) <= 0.05);
  // Batch 28 Indian comma grouping pehle: "2,50,000" poora
  // 250000 hai, us ke andar ka "50,000" alag raqam nahi banta.
  // Western "250,000" bhi waisa hi chalta hai.
  for (const match of raw.matchAll(/(\d{1,3}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(crore|karor|karod|lakh|lac|hazar|hazaar|thousand|کروڑ|لاکھ|ہزار|%|percent)?/gi)) {
    let value = Number(match[1].replace(/,/g, ''));
    const unit = String(match[2] ?? '').toLocaleLowerCase();
    if (unit === 'crore' || unit === 'karor' || unit === 'karod' || unit === 'کروڑ') value *= 10000000;
    else if (unit === 'lakh' || unit === 'lac' || unit === 'لاکھ') value *= 100000;
    else if (unit === 'hazar' || unit === 'hazaar' || unit === 'thousand' || unit === 'ہزار') value *= 1000;
    const isPercent = unit === '%' || unit === 'percent';
    if (isPercent && value === 100) continue;
    if (!isPercent && value <= 31 && !match[1].includes(',')) continue;
    // Batch 31: saal ghari raqam nahi hai — payload ke mahinon
    // (current/previous) ke saal ke ±1 saal tak ka nanga saal
    // jaiz hai ("2026 mein", "2027 ka hadaf"), warna mashwara
    // sirf saal ki wajah se gir jata tha. Raqam wali shakl
    // jaiz nahi: '2026 lakh' unit ke saath ghari raqam hi hai,
    // '2026 rupay' / 'Rs 2026' bhi raqam hai, saal nahi.
    const bareYear = !unit && !match[1].includes(',')
      && !match[1].includes('.') && /^(?:19|20)\d{2}$/.test(match[1])
      && allowedYears.has(value)
      && !/^\s*(?:rupay|rupees?|rs\.?|pkr|روپے|روپیہ)\b/i
        .test(raw.slice(match.index + match[0].length))
      && !/(?:\brs\.?|\bpkr|روپے|روپیہ)\s*$/i
        .test(raw.slice(0, match.index));
    if (bareYear) continue;
    if (!isAllowed(value)) unmatched.push(value);
  }
  for (const value of mashirWordAmounts(text)) {
    if (value <= 31) continue;
    if (!isAllowed(value)) unmatched.push(value);
  }
  return unmatched;
}

/**
 * Chief hukm 2026-12-30: mashwara na aanay ki asal wajah ek naam
 * mein — UI isi par saaf paighaam aur dobara koshish dikhata hai,
 * khaam "The advice did not come" nahi. Validation par sab satar
 * gir jayein to wajah number/privacy/hukm hai; khaali jawab empty.
 */
export function mashirAdviceFailureReason(adviceOrResult) {
  const dropped = Array.isArray(adviceOrResult?.dropped) ? adviceOrResult.dropped : [];
  if (adviceOrResult?.error === 'truncated' || dropped.includes('truncated')) return 'truncated';
  if (adviceOrResult?.error === 'blocked') return 'blocked';
  if (adviceOrResult?.error === 'empty') return 'empty';
  if (dropped.includes('number')) return 'validation-number';
  if (dropped.includes('privacy')) return 'validation-privacy';
  if (dropped.includes('hukm')) return 'validation-hukm';
  if (dropped.includes('language')) return 'validation-language';
  if (!String(adviceOrResult?.mashwara ?? '').trim()) return 'empty';
  return null;
}

/**
 * Preview ki saaf satrein (Chief hukm 2026-12-30): khaam JSON code
 * ki jagah wohi majmooi number aasan satron mein — kya jayega,
 * kitna jayega, kya roka gaya. Sirf aggregate; naam/phone/CNIC/
 * ek ki raqam is fehrist mein kabhi nahi aati. value null matlab
 * chhoti tadaad ki hifazat mein roka gaya, zero nahi.
 * Batch 28: payload ka HAR bheja field saaf satar mein hai —
 * collectionBreakdown (dono mahinay, har hissa),
 * expenses.byCategoryCurrent + byCategoryPrevious (har
 * category, null roka gaya labelled), baqayaAge (har
 * bucket bill gintee + raqam/roka gaya), settlementPercent,
 * unpricedBills, expectedPackageProfit, customers kul/archived,
 * roadmap step asal text, purana mashwara asal text (date/
 * mashwara/qadam), sawal asal text. Roka gaya pichhla mahina
 * ghayab nahi hota: hasPrevious + previous null par UI "roka
 * gaya" likhta hai. Held gintee har qism ginti hai: headline,
 * privacy (roadmap step asal gintee), category suppression aur
 * baqaya-age suppression. Har satar par fields[] hai — payload
 * ke woh leaf path jo woh satar dikhati hai, taake test har
 * bheja field preview se mila sakay.
 */
export function mashirPreviewLines(payload) {
  const p = payload && typeof payload === 'object' ? payload : {};
  const lines = [];
  const headline = Array.isArray(p.headlineSuppressed) ? p.headlineSuppressed : [];
  const money = (id, value, previous, fields) => {
    if (value === undefined && previous === undefined) return;
    const hasPrevious = previous !== undefined;
    lines.push({
      id, kind: 'money', value: value ?? null,
      previous: hasPrevious ? (previous ?? null) : null,
      hasPrevious,
      held: value === null || value === undefined,
      previousHeld: hasPrevious && (previous === null || previous === undefined),
      fields: fields ?? []
    });
  };
  const count = (id, value, field) => {
    if (value === undefined) return;
    lines.push({ id, kind: 'count', value: value ?? null, fields: field ? [field] : [] });
  };
  if (p.kind !== undefined) {
    lines.push({ id: 'payloadKind', kind: 'text', value: p.kind, fields: ['kind'] });
  }
  if (p.currency !== undefined) {
    lines.push({ id: 'currency', kind: 'text', value: p.currency, fields: ['currency'] });
  }
  lines.push({
    id: 'months', kind: 'months',
    value: p.currentMonth ?? null, previous: p.previousMonth ?? null,
    fields: ['currentMonth', 'previousMonth']
  });
  // Batch 29: jaari mahinay ke din preview satar mein saaf — jo
  // Gemini ko jayega wohi Chief pehle dekhega.
  if (p.asOfDay !== undefined || p.daysInMonth !== undefined) {
    lines.push({
      id: 'asOf', kind: 'asOf',
      value: { asOfDay: p.asOfDay ?? null, daysInMonth: p.daysInMonth ?? null },
      fields: ['asOfDay', 'daysInMonth']
    });
  }
  count('customersTotal', p.customers?.total, 'customers.total');
  count('customersActive', p.customers?.active, 'customers.active');
  count('customersArchived', p.customers?.archived, 'customers.archived');
  count('customersNew', p.customers?.newThisMonth, 'customers.newThisMonth');
  count('customersLeft', p.customers?.leftThisMonth, 'customers.leftThisMonth');
  money('billed', p.billed?.current, p.billed?.previous,
    ['billed.current', 'billed.previous']);
  money('collection', p.collection?.current, p.collection?.previous,
    ['collection.current', 'collection.previous']);
  money('baqiTotal', p.baqi?.total, undefined, ['baqi.total']);
  money('baqiCurrent', p.baqi?.current, p.baqi?.previous,
    ['baqi.current', 'baqi.previous']);
  if (p.collectionRatePercent !== undefined) {
    lines.push({
      id: 'collectionRate', kind: 'percent',
      value: p.collectionRatePercent ?? null,
      held: p.collectionRatePercent === null
        && headline.includes('collectionRatePercent'),
      fields: ['collectionRatePercent']
    });
  }
  if (p.currentMonthSettlementPercent !== undefined) {
    lines.push({
      id: 'settlementPercent', kind: 'percent',
      value: p.currentMonthSettlementPercent ?? null,
      held: p.currentMonthSettlementPercent === null
        && headline.includes('currentMonthSettlementPercent'),
      fields: ['currentMonthSettlementPercent']
    });
  }
  // Collection breakdown: har hissa dono mahinon ka alag satar.
  for (const which of ['current', 'previous']) {
    const part = p.collectionBreakdown?.[which];
    if (!part || typeof part !== 'object') continue;
    for (const [name, value] of Object.entries(part)) {
      lines.push({
        id: `collectionBreakdown:${which}:${name}`, kind: 'money',
        value: value ?? null, previous: null, hasPrevious: false,
        held: value === null || value === undefined, previousHeld: false,
        which, part: name,
        fields: [`collectionBreakdown.${which}.${name}`]
      });
    }
  }
  money('manualBaqaya', p.otherDues?.manualBaqaya, undefined,
    ['otherDues.manualBaqaya']);
  money('installationPending', p.otherDues?.installationFeePendingRecorded,
    undefined, ['otherDues.installationFeePendingRecorded']);
  money('expenses', p.expenses?.current, p.expenses?.previous,
    ['expenses.current', 'expenses.previous']);
  const byCategory = p.expenses?.byCategoryCurrent;
  if (byCategory && typeof byCategory === 'object') {
    const entries = Object.entries(byCategory);
    if (!entries.length) {
      lines.push({
        id: 'expenseByCategory', kind: 'empty', value: {},
        fields: ['expenses.byCategoryCurrent']
      });
    }
    for (const [category, value] of entries) {
      lines.push({
        id: `expenseCategory:${category}`, kind: 'money',
        value: value ?? null, previous: null, hasPrevious: false,
        held: value === null || value === undefined, previousHeld: false,
        category,
        fields: [`expenses.byCategoryCurrent.${category}`]
      });
    }
  }
  if (p.expenses?.byCategorySuppressed !== undefined) {
    lines.push({
      id: 'expenseCategorySuppressed', kind: 'held',
      value: p.expenses.byCategorySuppressed === true,
      fields: ['expenses.byCategorySuppressed']
    });
  }
  // Batch 30: pichhle mahine ki categories bhi har leaf ke saath
  // preview mein hain — jo Gemini ko jayega wohi Chief pehle
  // dekhega. Null matlab poora breakdown roka gaya (zero nahi),
  // khaali {} matlab pichhle mahine kharcha category koi nahi.
  if (p.expenses && 'byCategoryPrevious' in p.expenses) {
    const byCategoryPrevious = p.expenses.byCategoryPrevious;
    if (byCategoryPrevious === null || byCategoryPrevious === undefined) {
      lines.push({
        id: 'expenseCategoryPrevious', kind: 'held', value: null,
        fields: [
          'expenses.byCategoryPrevious',
          ...(p.expenses.byCategoryPreviousSuppressed !== undefined
            ? ['expenses.byCategoryPreviousSuppressed'] : [])
        ]
      });
    } else if (typeof byCategoryPrevious === 'object') {
      const entries = Object.entries(byCategoryPrevious);
      if (!entries.length) {
        lines.push({
          id: 'expenseByCategoryPrevious', kind: 'empty', value: {},
          fields: ['expenses.byCategoryPrevious']
        });
      }
      for (const [category, value] of entries) {
        lines.push({
          id: `expenseCategoryPrevious:${category}`, kind: 'money',
          value: value ?? null, previous: null, hasPrevious: false,
          held: value === null || value === undefined, previousHeld: false,
          category,
          fields: [`expenses.byCategoryPrevious.${category}`]
        });
      }
      if (p.expenses.byCategoryPreviousSuppressed !== undefined) {
        lines.push({
          id: 'expenseCategoryPreviousSuppressed', kind: 'held',
          value: p.expenses.byCategoryPreviousSuppressed === true,
          fields: ['expenses.byCategoryPreviousSuppressed']
        });
      }
    }
  }
  money('munafa', p.munafa?.current, p.munafa?.previous,
    ['munafa.current', 'munafa.previous']);
  if (p.munafa && 'expectedPackageProfit' in p.munafa) {
    lines.push({
      id: 'expectedPackageProfit', kind: 'money',
      value: p.munafa.expectedPackageProfit ?? null,
      previous: null, hasPrevious: false,
      held: p.munafa.expectedPackageProfit === null
        && headline.includes('munafa.expectedPackageProfit'),
      previousHeld: false,
      fields: ['munafa.expectedPackageProfit']
    });
  }
  if (p.currentMonthBills && typeof p.currentMonthBills === 'object') {
    lines.push({
      id: 'bills', kind: 'bills',
      value: {
        paid: p.currentMonthBills.paid ?? 0,
        partial: p.currentMonthBills.partial ?? 0,
        unpaid: p.currentMonthBills.unpaid ?? 0
      },
      fields: [
        'currentMonthBills.paid', 'currentMonthBills.partial',
        'currentMonthBills.unpaid'
      ]
    });
  }
  count('unpricedBills', p.unpricedBills, 'unpricedBills');
  const ageSuppressed = [];
  if (p.baqayaAge && typeof p.baqayaAge === 'object') {
    for (const [bucket, cell] of Object.entries(p.baqayaAge)) {
      const bills = cell?.bills ?? 0;
      const amount = cell && 'amount' in cell ? cell.amount : null;
      const held = bills > 0 && (amount === null || amount === undefined);
      if (held) ageSuppressed.push(bucket);
      lines.push({
        id: `baqayaAge:${bucket}`, kind: 'age', bucket,
        value: { bills, amount: amount ?? null }, held,
        fields: [`baqayaAge.${bucket}.bills`, `baqayaAge.${bucket}.amount`]
      });
    }
  }
  if (p.roadmap && typeof p.roadmap === 'object') {
    lines.push({
      id: 'roadmap', kind: 'roadmap',
      value: { done: p.roadmap.doneCount ?? 0, pending: p.roadmap.pendingCount ?? 0 },
      fields: ['roadmap.doneCount', 'roadmap.pendingCount', 'roadmap.steps']
    });
    const steps = Array.isArray(p.roadmap.steps) ? p.roadmap.steps : [];
    steps.forEach((step, index) => {
      lines.push({
        id: `roadmapStep:${index}`, kind: 'roadmapStep',
        value: { text: String(step?.text ?? ''), done: step?.done === true },
        fields: [`roadmap.steps.${index}.text`, `roadmap.steps.${index}.done`]
      });
    });
  }
  const roadmapDropped = p.roadmapDropped && typeof p.roadmapDropped === 'object'
    ? p.roadmapDropped : {};
  for (const [reason, droppedCount] of Object.entries(roadmapDropped)) {
    lines.push({
      id: `roadmapDropped:${reason}`, kind: 'count',
      value: droppedCount ?? 0, reason,
      fields: [`roadmapDropped.${reason}`]
    });
  }
  lines.push({
    id: 'question', kind: 'yesno',
    value: typeof p.question === 'string' && p.question ? p.question : false,
    fields: p.question ? ['question'] : []
  });
  if (Array.isArray(p.questionWarnings) && p.questionWarnings.length) {
    lines.push({
      id: 'questionWarnings', kind: 'list', value: [...p.questionWarnings],
      fields: ['questionWarnings']
    });
  }
  lines.push({
    id: 'previousAdvice', kind: 'yesno', value: Boolean(p.previousAdvice),
    fields: []
  });
  if (p.previousAdvice && typeof p.previousAdvice === 'object') {
    if (p.previousAdvice.date !== undefined) {
      lines.push({
        id: 'previousAdviceDate', kind: 'text',
        value: p.previousAdvice.date, fields: ['previousAdvice.date']
      });
    }
    if (p.previousAdvice.mashwara !== undefined) {
      lines.push({
        id: 'previousAdviceMashwara', kind: 'text',
        value: p.previousAdvice.mashwara, fields: ['previousAdvice.mashwara']
      });
    }
    if (p.previousAdvice.qadam !== undefined) {
      lines.push({
        id: 'previousAdviceQadam', kind: 'text',
        value: p.previousAdvice.qadam, fields: ['previousAdvice.qadam']
      });
    }
  }
  if (p.localOnlyChart !== undefined) {
    lines.push({
      id: 'localOnlyChart', kind: 'yesno', value: p.localOnlyChart === true,
      fields: ['localOnlyChart']
    });
  }
  if (p.localChart !== undefined) {
    lines.push({
      id: 'localChart', kind: 'yesno', value: true,
      fields: ['localChart']
    });
  }
  // Held gintee har qism: headline field, privacy item (roadmap
  // step ki asal gintee roadmapDropped se, ek nishan nahi),
  // category suppression, baqaya-age suppression.
  const privacy = Array.isArray(p.privacyDropped) ? p.privacyDropped : [];
  const roadmapDroppedTotal = Object.values(roadmapDropped)
    .reduce((sum, value) => sum + (Number(value) || 0), 0);
  const privacyCount = privacy.reduce((sum, item) => sum
    + (item === 'roadmapStep' ? Math.max(1, roadmapDroppedTotal) : 1), 0);
  const categoryHeld = (p.expenses?.byCategorySuppressed === true ? 1 : 0)
    + (p.expenses?.byCategoryPreviousSuppressed === true ? 1 : 0);
  const held = headline.length + privacyCount + categoryHeld
    + ageSuppressed.length;
  if (held > 0) {
    lines.push({
      id: 'heldBack', kind: 'count', value: held,
      detail: {
        headline: [...headline],
        privacy: [...privacy],
        roadmapDropped: { ...roadmapDropped },
        categorySuppressed: p.expenses?.byCategorySuppressed === true,
        categoryPreviousSuppressed:
          p.expenses?.byCategoryPreviousSuppressed === true,
        ageSuppressed: [...ageSuppressed]
      },
      fields: [
        ...(headline.length ? ['headlineSuppressed'] : []),
        ...(privacy.length ? ['privacyDropped'] : [])
      ]
    });
  } else {
    // Field maujood magar khaali hon to bhi preview mein gintee
    // saaf hai (0 roka gaya), field ghayab nahi hota.
    if (Array.isArray(p.headlineSuppressed) || Array.isArray(p.privacyDropped)) {
      lines.push({
        id: 'heldBack', kind: 'count', value: 0,
        detail: {
          headline: [...headline], privacy: [...privacy],
          roadmapDropped: { ...roadmapDropped },
          categorySuppressed: false, categoryPreviousSuppressed: false,
          ageSuppressed: []
        },
        fields: [
          ...(Array.isArray(p.headlineSuppressed) ? ['headlineSuppressed'] : []),
          ...(Array.isArray(p.privacyDropped) ? ['privacyDropped'] : [])
        ]
      });
    }
  }
  return lines;
}

/**
 * Lamba mashwara mukhtasar pehle (Chief hukm 2026-12-30): pehli
 * 2 satar saamnay, baqi fold mein. Asal mashwara save waisa hi
 * rehta hai, ye sirf dikhawa hai.
 */
export function mashirAdviceShortText(mashwara) {
  const lines = String(mashwara ?? '')
    .split(/(?<=[.۔!?؟])\s+|\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  return {
    short: lines.slice(0, 2).join(' '),
    rest: lines.slice(2).join(' ')
  };
}

/**
 * Urdu script tanasub (Batch 28): mashwara salees Urdu script
 * mein manga gaya tha, mukammal English mashwara save ho jata
 * tha. Tanasub = Urdu/Arabic harf / (Urdu + Latin harf). Satr
 * tab English ginni jati hai jab Urdu tanasub kam ho AUR English
 * bandhan-lafz (the/and/to/of/is/are/you/your/should...) saaf
 * tadaad mein hon — Roman Urdu satar ("wasooli pehle karein",
 * "collection paanch lakh hai") English nahi hai aur chalti
 * hai, Urdu script satar hamesha chalti hai.
 */
export function mashirUrduScriptShare(text) {
  const raw = String(text ?? '');
  const urdu = (raw.match(/[\u0600-\u06FF]/g) ?? []).length;
  const latin = (raw.match(/[A-Za-z]/g) ?? []).length;
  return urdu + latin === 0 ? 1 : urdu / (urdu + latin);
}

const MASHIR_ENGLISH_STOPWORDS = new Set([
  'the', 'and', 'to', 'of', 'is', 'are', 'you', 'your', 'should',
  'will', 'with', 'for', 'this', 'that', 'from', 'have', 'has',
  'been', 'more', 'less', 'than', 'then', 'into', 'over', 'under',
  'on', 'in', 'at', 'by', 'an', 'be', 'it', 'its', 'they', 'them',
  'their', 'we', 'our', 'can', 'could', 'would', 'must', 'not',
  'but', 'if', 'so', 'as', 'do', 'does', 'did', 'was', 'were'
]);

/** Mukammal English satar hai ya nahi (Urdu tanasub + bandhan-lafz). */
export function mashirEnglishAdviceLine(line) {
  const words = (String(line ?? '').toLocaleLowerCase()
    .match(/[a-z]+/g) ?? []);
  if (words.length < 6) return false;
  if (mashirUrduScriptShare(line) >= 0.3) return false;
  const stopwords = words.filter((word) => MASHIR_ENGLISH_STOPWORDS.has(word)).length;
  return stopwords >= 3 && stopwords / words.length >= 0.2;
}

/**
 * Jawab validation save se pehle (Batch 22): mashwara/qadam/number/
 * steps par privacy guard (phone/CNIC), naam/pata shak, hukm zabaan
 * aur ghara number — jo satar/field phanse woh save nahi hota, baqi
 * mashwara bach jata hai. dropped mein wajah ke naam jatay hain taake
 * UI saaf warning dikha sakay. Mashwara khaali reh jaye to UI kuch
 * save nahi karta. Batch 28: ek shakhs ki raqam wali satar
 * privacy par girti hai, aur mukammal English mashwara satar
 * Urdu-script tanasub par 'language' wajah se girti hai — sab
 * satar gir jayein to error validation-language, UI wajah +
 * dobara koshish dikhata hai.
 */
export function validateMashirAdvice(advice, payload) {
  const allowed = mashirPayloadNumbers(payload);
  // Batch 31: jaiz saal payload ke mahinon se — current aur
  // previous mahine ke saal, har ek ke ±1 saal.
  const allowedYears = new Set();
  for (const month of [payload?.currentMonth, payload?.previousMonth]) {
    const match = /^(\d{4})-(?:0[1-9]|1[0-2])$/.exec(String(month ?? ''));
    if (!match) continue;
    const year = Number(match[1]);
    allowedYears.add(year - 1);
    allowedYears.add(year);
    allowedYears.add(year + 1);
  }
  const dropped = [];
  // Batch 31: English rok sirf mashwara par nahi, qadam aur
  // steps par bhi hai — mukammal English qadam/step save ho
  // jata tha. Number field is se bahar hai (woh number ki
  // bunyaad hai, jumla nahi).
  const lineBad = (line, checkLanguage = false) => {
    if (!guardMashirQuestion(line).ok) return 'privacy';
    const warnings = mashirQuestionWarnings(line);
    if (warnings.includes('name') || warnings.includes('address')) return 'privacy';
    if (mashirPersonalAmount(line)) return 'privacy';
    if (mashirHukmLanguage(line)) return 'hukm';
    if (mashirUnmatchedNumbers(line, allowed, allowedYears).length) return 'number';
    if (checkLanguage && mashirEnglishAdviceLine(line)) return 'language';
    return null;
  };
  const mashwaraLines = String(advice?.mashwara ?? '')
    .split(/(?<=[.۔!?؟])\s+|\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const keptLines = [];
  for (const line of mashwaraLines) {
    const bad = lineBad(line, true);
    if (bad) { if (!dropped.includes(bad)) dropped.push(bad); }
    else keptLines.push(line);
  }
  const cleanField = (value, field, checkLanguage = false) => {
    const text = String(value ?? '').trim();
    if (!text) return '';
    const bad = lineBad(text, checkLanguage);
    if (bad) {
      if (!dropped.includes(bad)) dropped.push(bad);
      if (!dropped.includes(field)) dropped.push(field);
      return '';
    }
    return text;
  };
  const steps = [];
  let stepsDropped = 0;
  for (const step of Array.isArray(advice?.steps) ? advice.steps : []) {
    const cleaned = cleanField(step, 'step', true);
    if (cleaned) steps.push(cleaned);
    // Batch 24 K4: rokay gaye step ki gintee saaf hai, taake UI
    // "kitne step nahi juday" bata sakay, khamoshi se ghayab nahi.
    else if (String(step ?? '').trim()) stepsDropped += 1;
  }
  const qadam = cleanField(advice?.qadam, 'qadam', true).slice(0, 400);
  const mashwara = keptLines.join(' ').slice(0, 1200);
  // Chief hukm 2026-12-30: mashwara aaye to roadmap steps lazmi
  // niklein — jawab ke steps khaali ya validation par giray hon to
  // pehle qadam, phir mashwaray ki saaf satron se steps bharay
  // jatay hain. Har derived step bhi wohi validation par hai;
  // ghara number/naam/hukm wala step kabhi nahi banta.
  let stepsDerived = 0;
  if (mashwara && steps.length === 0) {
    const seenSteps = new Set(steps.map((step) => step.toLocaleLowerCase()));
    for (const candidate of [qadam, ...keptLines]) {
      if (steps.length >= 3) break;
      const cleaned = String(candidate ?? '').trim().slice(0, 200);
      if (!cleaned || seenSteps.has(cleaned.toLocaleLowerCase())) continue;
      if (lineBad(cleaned, true)) continue;
      steps.push(cleaned);
      seenSteps.add(cleaned.toLocaleLowerCase());
      stepsDerived += 1;
    }
  }
  const result = {
    mashwara,
    qadam,
    number: cleanField(advice?.number, 'number').slice(0, 300),
    steps: steps.slice(0, 3),
    stepsDropped,
    stepsDerived,
    // Batch 28 Urdu-script tanasub asal mashwaray ka, taake
    // language rok ki wajah gintee ke saath saaf rahe.
    urduScriptShare: Math.round(
      mashirUrduScriptShare(advice?.mashwara ?? '') * 1000) / 1000,
    dropped
  };
  // Khaamoshi se drop nahi: mashwara khaali reh jaye to wajah
  // saaf hai taake UI "advice did not come" ki jagah asal wajah
  // aur dobara koshish dikha sakay.
  if (!result.mashwara) result.error = mashirAdviceFailureReason(result);
  return result;
}

/**
 * Parses the advisor answer. Tolerant: strips code fences, falls back to
 * plain text as the mashwara so a slightly-off answer still helps.
 * Batch 22: parse ke saath validation bhi — payload diya jaye to har
 * raqam usi ke asal numeric field se milti hai, warna sirf
 * privacy/hukm jaanch hoti hai aur bari raqam ghari hui ginni jati hai.
 * Batch 27: "{" se shuru jawab JSON hi hai — adhoora JSON (truncated
 * jawab) plain-text fallback mein mashwara nahi banta, khaali jawab
 * error 'truncated' ke saath wapas aata hai taake UI kuch save na
 * karay aur roadmap na badlay. Aam plain-text jawab waisa hi chalta hai.
 */
export function parseMashirAdvice(text, payload) {
  const raw = String(text ?? '').trim();
  if (!raw) return { mashwara: '', qadam: '', number: '', steps: [], stepsDropped: 0, stepsDerived: 0, dropped: [], error: 'empty' };
  const unfenced = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const looksJson = unfenced.startsWith('{') || unfenced.startsWith('[');
  try {
    const parsed = JSON.parse(unfenced);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return validateMashirAdvice({
        mashwara: String(parsed.mashwara ?? '').trim().slice(0, 1200),
        qadam: String(parsed.qadam ?? '').trim().slice(0, 400),
        number: String(parsed.number ?? '').trim().slice(0, 300),
        steps: (Array.isArray(parsed.steps) ? parsed.steps : [])
          .map((step) => String(step ?? '').trim().slice(0, 200))
          .filter(Boolean)
          .slice(0, 3)
      }, payload);
    }
    if (looksJson) {
      return {
        mashwara: '', qadam: '', number: '', steps: [],
        stepsDropped: 0, stepsDerived: 0, dropped: ['truncated'], error: 'truncated'
      };
    }
  } catch {
    if (looksJson) {
      return {
        mashwara: '', qadam: '', number: '', steps: [],
        stepsDropped: 0, stepsDerived: 0, dropped: ['truncated'], error: 'truncated'
      };
    }
    // fall through to plain text
  }
  return validateMashirAdvice(
    { mashwara: raw.slice(0, 1200), qadam: '', number: '', steps: [] }, payload);
}

/* ---------------- provider interface ----------------
 * One shape for every AI provider: { id, ask(promptText) } returning
 * { ok, text } or { ok: false, error }. Gemini is the first provider,
 * riding the existing callGemini key store/rotation. A second provider
 * (another key type) later only adds one factory here — the UI and the
 * aggregate builder never change.
 * Batch 27: finishReason aagay aata hai — MAX_TOKENS par error
 * 'truncated', safety/block par 'blocked', aur adhoora jawab text
 * samait wapas nahi jata, taake UI kuch save na karay aur roadmap
 * na badlay. STOP wala mukammal jawab waisa hi chalta hai.
 */
const MASHIR_BLOCKED_FINISH_REASONS = new Set([
  'SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII',
  'IMAGE_SAFETY', 'IMAGE_PROHIBITED_CONTENT'
]);
export function createGeminiMashirProvider({ callGeminiFn, storage, fetchFn } = {}) {
  return {
    id: 'gemini',
    async ask(promptText) {
      if (typeof callGeminiFn !== 'function') return { ok: false, error: 'error' };
      // Batch 31: provider throw/reject bhi wajah ke saath
      // rukta hai — UI generic paighaam + retry button dikhata
      // hai, khaamoshi ya unhandled rejection nahi. Throw ki
      // tafseel aagay nahi jati (us mein key jaisi cheez ho
      // sakti hai), sirf error qism jati hai.
      let result;
      try {
        result = await callGeminiFn({
          model: 'gemini-2.5-flash',
          contents: [{ role: 'user', parts: [{ text: String(promptText ?? '') }] }],
          // JSON mode + output hadd (Batch 22): jawab bandha hua JSON
          // aata hai, lambi ghari hui kahani ki gunjaish kam hoti hai.
          // callGemini generationConfig aagay bhejta hai; key/header ka
          // raasta bilkul waisa hi hai.
          generationConfig: {
            responseMimeType: 'application/json',
            maxOutputTokens: 2048,
            temperature: 0.3
          },
          storage,
          fetchFn
        });
      } catch {
        return { ok: false, error: 'error' };
      }
      if (!result?.ok) {
        // Error sachai aagay tak: ghalat key (invalid) aur quota khatam
        // ek paighaam mein na ghulay; cooldown tareekh bhi saath jaye.
        const failure = { ok: false, error: result?.error ?? 'error' };
        if (result?.reason) failure.reason = result.reason;
        if (Number.isFinite(result?.cooldownUntil)) failure.cooldownUntil = result.cooldownUntil;
        if (Number.isFinite(result?.httpStatus)) failure.httpStatus = result.httpStatus;
        return failure;
      }
      // Batch 27 truncated/blocked rok: finishReason callGemini se
      // aata hai, raw jawab se bhi parha jata hai (fake provider
      // dono shaklein de sakta hai). Adhoora text aagay nahi jata.
      const finishReason = typeof result.finishReason === 'string'
        ? result.finishReason
        : (typeof result.raw?.candidates?.[0]?.finishReason === 'string'
          ? result.raw.candidates[0].finishReason : null);
      const blockReason = typeof result.blockReason === 'string'
        ? result.blockReason
        : (typeof result.raw?.promptFeedback?.blockReason === 'string'
          ? result.raw.promptFeedback.blockReason : null);
      if (blockReason || MASHIR_BLOCKED_FINISH_REASONS.has(finishReason)) {
        return {
          ok: false, error: 'blocked',
          ...(finishReason ? { finishReason } : {}),
          ...(blockReason ? { blockReason } : {})
        };
      }
      if (finishReason && finishReason !== 'STOP'
          && finishReason !== 'FINISH_REASON_UNSPECIFIED') {
        // MAX_TOKENS asal adhoora jawab hai; LANGUAGE/OTHER jaisi
        // ghair-STOP wajah par bhi jawab mukammal nahi ginna jata.
        return { ok: false, error: 'truncated', finishReason };
      }
      if (!String(result.text ?? '').trim()) return { ok: false, error: 'empty' };
      return { ok: true, text: result.text };
    }
  };
}

export const MASHIR_PROVIDER_IDS = Object.freeze(['gemini']);

/* ---------------- local stores (advice + roadmap) ----------------
 * Both live ONLY in localStorage on this phone. They are deliberately
 * NOT added to backupExtras()/createJsonBackup sections: the API key
 * must never travel in a backup, and the advice/roadmap stay with the
 * phone that earned them. A test pins that absence.
 */

function readJson(storage, key) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Batch 23 storage sachai: likhna kaafi nahi, read-back tasdeeq bhi —
 * jo likha wahi wapas parha jaye tabhi true. Storage bhara ho, setItem
 * khamoshi se nakam ho ya purani value reh jaye to false, aur caller
 * jhoota "save ho gaya" paighaam nahi deta.
 */
function writeJson(storage, key, value) {
  if (!storage) return false;
  try {
    const serialized = JSON.stringify(value);
    storage.setItem(key, serialized);
    return storage.getItem(key) === serialized;
  } catch {
    return false;
  }
}

export function loadMashirAdvice(storage = defaultStorage()) {
  const parsed = readJson(storage, MASHIR_ADVICE_STORAGE_KEY);
  if (!parsed || typeof parsed !== 'object' || typeof parsed.mashwara !== 'string' || !parsed.mashwara) {
    return null;
  }
  return {
    date: String(parsed.date ?? '').slice(0, 10),
    mashwara: parsed.mashwara.slice(0, 1200),
    qadam: String(parsed.qadam ?? '').slice(0, 400),
    number: String(parsed.number ?? '').slice(0, 300)
  };
}

/**
 * Mashwara save karta hai aur sach batata hai: { ...record, saved }.
 * saved:false matlab storage mein nahi gaya — UI mashwara screen par
 * warning ke saath dikhata hai, "save ho gaya" nahi kehta. Khaali ya
 * phone/CNIC wala mashwara null hai (save ki koshish hi nahi hui).
 */
export function saveMashirAdvice(advice, storage = defaultStorage(), referenceDate = new Date()) {
  const record = {
    date: mashirDayKey(referenceDate),
    mashwara: String(advice?.mashwara ?? '').slice(0, 1200),
    qadam: String(advice?.qadam ?? '').slice(0, 400),
    number: String(advice?.number ?? '').slice(0, 300)
  };
  if (!record.mashwara) return null;
  // Aakhri hifazat: phone/CNIC wala mashwara save hi nahi hota, chahe
  // parse/validation se bach kar aaya ho.
  if (!guardMashirQuestion(record.mashwara).ok
      || !guardMashirQuestion(record.qadam).ok
      || !guardMashirQuestion(record.number).ok) return null;
  const saved = writeJson(storage, MASHIR_ADVICE_STORAGE_KEY, record);
  return { ...record, saved };
}

/**
 * Roz pehli dafa: true when a key exists and no advice was saved today.
 * The UI shows a ready note then — it never auto-sends, because the
 * preview-confirm step is mandatory (Chief must see the exact payload).
 */
export function mashirDailyAdviceDue(advice, hasKey, referenceDate = new Date()) {
  if (!hasKey) return false;
  return !advice || advice.date !== mashirDayKey(referenceDate);
}

export function loadMashirRoadmap(storage = defaultStorage()) {
  const parsed = readJson(storage, MASHIR_ROADMAP_STORAGE_KEY);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((step) => step && typeof step.text === 'string' && step.text.trim())
    .slice(0, MASHIR_MAX_ROADMAP_STEPS)
    .map((step) => ({ text: step.text.trim().slice(0, 200), done: step.done === true }));
}

/**
 * Roadmap save karta hai: { steps, saved } — saved read-back tasdeeq
 * ke baad hi true hai. Caller saved:false par warning dikhata hai aur
 * tick wapas purani haalat par render hota hai, jhooti tasalli nahi.
 */
export function saveMashirRoadmap(steps, storage = defaultStorage()) {
  const cleaned = (Array.isArray(steps) ? steps : [])
    .filter((step) => step && typeof step.text === 'string' && step.text.trim())
    .slice(0, MASHIR_MAX_ROADMAP_STEPS)
    .map((step) => ({ text: step.text.trim().slice(0, 200), done: step.done === true }));
  const saved = writeJson(storage, MASHIR_ROADMAP_STORAGE_KEY, cleaned);
  return { steps: cleaned, saved };
}

/**
 * Adds new advisor steps with an exact account (Batch 24 K4): kitne
 * juday, kitne cap (20) ki wajah se reh gaye, kitne hifazat ki wajah
 * se rokay gaye, kitne pehle se thay. Pehle cap par naye step
 * khamoshi se ghayab ho jatay thay — ab gintee UI mein saaf dikhti
 * hai aur Chief ho gaye step saaf karke jagah bana saktay hain.
 * A step already on the list (done or pending) is never duplicated.
 */
export function mergeMashirRoadmapStepsDetailed(existing, newSteps) {
  const steps = loadMashirRoadmapShape(existing);
  const seen = new Set(steps.map((step) => step.text.toLocaleLowerCase()));
  let added = 0;
  let droppedCap = 0;
  let droppedUnsafe = 0;
  let duplicate = 0;
  for (const text of Array.isArray(newSteps) ? newSteps : []) {
    const cleaned = String(text ?? '').trim().slice(0, 200);
    if (!cleaned) continue;
    if (seen.has(cleaned.toLocaleLowerCase())) { duplicate += 1; continue; }
    // Naya step save se pehle bhi parkha jata hai: phone/CNIC,
    // naam/pata shak, ek shakhs ki raqam (Batch 28 amount) ya
    // hukm wala step roadmap mein nahi jata.
    // Mojooda steps ko haath nahi lagta (zero deletion).
    if (mashirRoadmapDropReason(cleaned) || mashirHukmLanguage(cleaned)) {
      droppedUnsafe += 1;
      seen.add(cleaned.toLocaleLowerCase());
      continue;
    }
    if (steps.length >= MASHIR_MAX_ROADMAP_STEPS) {
      droppedCap += 1;
      seen.add(cleaned.toLocaleLowerCase());
      continue;
    }
    steps.push({ text: cleaned, done: false });
    seen.add(cleaned.toLocaleLowerCase());
    added += 1;
  }
  return { steps, added, droppedCap, droppedUnsafe, duplicate };
}

/** Adds new advisor steps; a step already on the list (done or pending) is never duplicated. */
export function mergeMashirRoadmapSteps(existing, newSteps) {
  return mergeMashirRoadmapStepsDetailed(existing, newSteps).steps;
}

/**
 * Ho gaye step saaf karna sirf Chief ke haath se (Batch 24 K4):
 * pending step waisay ke waisay rehtay hain, sirf done hat-tay hain
 * aur gintee wapas aati hai taake UI sach bata sakay. App khud kabhi
 * nahi saaf karti — UI ka button do dafa confirm mangta hai.
 */
export function clearMashirDoneRoadmapSteps(steps) {
  const cleaned = loadMashirRoadmapShape(steps);
  const pending = cleaned.filter((step) => !step.done);
  return { steps: pending, cleared: cleaned.length - pending.length };
}

function loadMashirRoadmapShape(steps) {
  return (Array.isArray(steps) ? steps : [])
    .filter((step) => step && typeof step.text === 'string' && step.text.trim())
    .slice(0, MASHIR_MAX_ROADMAP_STEPS)
    .map((step) => ({ text: step.text.trim().slice(0, 200), done: step.done === true }));
}

/** Chief ticks a step himself — the app never ticks on its own. */
export function toggleMashirRoadmapStep(steps, index) {
  const cleaned = loadMashirRoadmapShape(steps);
  if (!Number.isInteger(index) || index < 0 || index >= cleaned.length) return cleaned;
  cleaned[index] = { ...cleaned[index], done: !cleaned[index].done };
  return cleaned;
}

/**
 * Batch 29 delta percent hadd: is se bara percent chhoti bunyaad
 * ki wajah se be-maani hota hai (maslan bunyaad 1, farq 100000 =
 * +100000%) — farq raqam phir bhi hamesha dikhti hai, percent
 * ki jagah "chhoti bunyaad" lafz aata hai.
 */
export const MASHIR_DELTA_PERCENT_LIMIT = 500;

/**
 * Local chart data: the app draws CSS bars from the real aggregate
 * numbers itself — Gemini never makes a picture, so a bar can never
 * carry a wrong figure. Money bars share one scale; customers scale
 * against total customers.
 *
 * Batch 29 chart sachai:
 * - Baqaya bar kul baqaya (baqi.total) hai; us ka previous/delta
 *   NAHI banta kyunke baqi.previous sirf pichhle mahine ke billon
 *   ka hissa hai, pichhle mahine ka kul nahi — kul ko hisse se
 *   toalna +2000% jaisa jhoota rukh deta tha. Is ki jagah hisse
 *   satar hai: is mahina + pichhla + residual (purana + manual +
 *   aanay wala). Residual negative ho (dashboard total hisso se
 *   kam) to satar ruk jati hai, ulta hisaab nahi dikhta.
 * - Collection/munafa farq pichhle mahine ke pehle asOfDay dinon
 *   (same-days, sirf phone ke localChart mein) se hai, poore
 *   pichhle mahine se nahi — jaari mahina adhoora hai. Poora
 *   previous note/marker ke liye rehta hai. Same-days na mile
 *   (haath ka payload) to farq poore previous se banta hai aur
 *   deltaBasis ye saaf batata hai.
 * - Farq raqam hamesha; percent sirf bunyaad > 0, sign-flip na
 *   ho aur hadd ke andar ho. Warna deltaNote lafz deta hai:
 *   lossToProfit / profitToLoss / previousZero /
 *   previousNegative / negativeCurrent / smallBase.
 * - Scale (moneyMax) mein previous aur same-days bhi shamil
 *   hain, warna bar ki lambai rukh ulta dikhati thi; previous
 *   marker ki jagah previousPercent hai.
 * - Customers value active hai magar total/naye/chhoray saath
 *   jatay hain taake UI 115/130 aur note dikha sakay.
 * Batch 30 kharcha bar + category satrein:
 * - Kharcha bar collection/munafa wali hi same-days bunyaad par
 *   hai (localChart.expensesPreviousSameDays), poora previous
 *   note/marker ke liye rehta hai.
 * - Category satrein expenses bar ke saath hain: jaari shown
 *   raqam, same-days bunyaad se farq, poora previous note.
 *   Delta SIRF tab banta hai jab category dono taraf named/
 *   shown ho (jaari map mein bhi aur bunyaad map mein bhi) —
 *   folded category ka farq subtraction se us ki raqam khol
 *   deta, is liye woh satar baghair delta ke hai. Residual
 *   (Other expenses) par bhi yahi qaida hai: dono taraf shown
 *   ho tabhi delta. Same-days map na mile (haath ka payload)
 *   to bunyaad poora previous hai aur deltaBasis ye batata
 *   hai; same-days map roka gaya (null) ho to delta nahi
 *   banta, poora previous note phir bhi dikhta hai.
 * - Percent Batch 29 qaiday par hai: farq raqam hamesha,
 *   percent sirf saaf bunyaad par warna lafz.
 */
export function mashirChartBars(payload) {
  // Roka gaya (null) number chart par zero nahi banta — value null
  // rehta hai aur UI "chhoti tadaad, roka gaya" likhta hai. Phone ka
  // chart forLocalChart payload se banta hai, is liye wahan asal
  // number dikhta hai; bheja janay wala payload alag hai.
  const shownOrNull = (value) => (value === null || value === undefined ? null : num(value));
  const collection = shownOrNull(payload?.collection?.current);
  const baqaya = shownOrNull(payload?.baqi?.total);
  const baqiCurrent = shownOrNull(payload?.baqi?.current);
  const baqiPreviousPart = shownOrNull(payload?.baqi?.previous);
  const munafa = shownOrNull(payload?.munafa?.current);
  const collectionPrevious = shownOrNull(payload?.collection?.previous);
  const munafaPrevious = shownOrNull(payload?.munafa?.previous);
  const collectionSameDays = shownOrNull(
    payload?.localChart?.collectionPreviousSameDays
    ?? payload?.collection?.previousSameDays);
  const munafaSameDays = shownOrNull(
    payload?.localChart?.munafaPreviousSameDays
    ?? payload?.munafa?.previousSameDays);
  // Batch 30 kharcha bar: jaari, poora pichhla, same-days.
  const expenses = shownOrNull(payload?.expenses?.current);
  const expensesPrevious = shownOrNull(payload?.expenses?.previous);
  const expensesSameDays = shownOrNull(
    payload?.localChart?.expensesPreviousSameDays
    ?? payload?.expenses?.previousSameDays);
  // Category maps shown shakl mein hi hain (fold hifazat ke
  // baad) — chart inhi se satrein banata hai, raw cell kabhi
  // nahi parhta, is liye folded raqam chart se bhi nahi khulti.
  const categoryMapOf = (value) => (value && typeof value === 'object'
    && !Array.isArray(value) ? value : null);
  const categoryCurrentMap = categoryMapOf(payload?.expenses?.byCategoryCurrent);
  const categoryPreviousMap = categoryMapOf(payload?.expenses?.byCategoryPrevious);
  const hasLocalCategorySameDays = Boolean(payload?.localChart
    && typeof payload.localChart === 'object'
    && 'expenseCategoryPreviousSameDays' in payload.localChart);
  const categorySameDaysMap = hasLocalCategorySameDays
    ? categoryMapOf(payload.localChart.expenseCategoryPreviousSameDays)
    : null;
  const shownCategoryValue = (map, category) => {
    if (!map || !Object.prototype.hasOwnProperty.call(map, category)) return null;
    const value = map[category];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  };
  const categoryNames = [];
  for (const map of [categoryCurrentMap, categorySameDaysMap, categoryPreviousMap]) {
    if (!map) continue;
    for (const category of Object.keys(map)) {
      if (!categoryNames.includes(category)) categoryNames.push(category);
    }
  }
  const active = num(payload?.customers?.active);
  const total = num(payload?.customers?.total);
  const countOrNull = (value) => (value === null || value === undefined ? null : num(value));
  const newThisMonth = countOrNull(payload?.customers?.newThisMonth);
  const leftThisMonth = countOrNull(payload?.customers?.leftThisMonth);
  // Scale mein har dikhai denay wali money raqam: current, poora
  // previous, same-days aur baqaya ke hisse — marker/bar kabhi
  // track se bahar ya rukh ulta nahi.
  const moneyMax = Math.max(
    ...[collection, baqaya, baqiCurrent, baqiPreviousPart, munafa,
      collectionPrevious, munafaPrevious, collectionSameDays, munafaSameDays,
      expenses, expensesPrevious, expensesSameDays,
      ...categoryNames.flatMap((category) => [
        shownCategoryValue(categoryCurrentMap, category),
        shownCategoryValue(categoryPreviousMap, category),
        shownCategoryValue(categorySameDaysMap, category)
      ])]
      .map((value) => Math.abs(value ?? 0)),
    1);
  const scalePercent = (value) => (value === null
    ? null
    : Math.max(0, Math.min(100, Math.round((Math.abs(value) / moneyMax) * 1000) / 10)));

  const compare = (id, value, basisRaw, basisKind) => {
    const basis = shownOrNull(basisRaw);
    if (value === null || basis === null) {
      return {
        deltaBasis: null, deltaBasisValue: null,
        deltaAmount: null, deltaPercent: null, deltaNote: null
      };
    }
    const deltaAmount = round2(value - basis);
    let deltaPercent = null;
    let deltaNote = null;
    if (basis === 0) {
      if (value !== 0) deltaNote = 'previousZero';
    } else if (basis < 0) {
      // Sign-flip / negative bunyaad par percent be-maani hai
      // (+200 banam -200 par +200% jhoot hai) — lafz sach hai.
      deltaNote = id === 'munafa' && value > 0
        ? 'lossToProfit' : 'previousNegative';
    } else if (value < 0) {
      deltaNote = id === 'munafa' ? 'profitToLoss' : 'negativeCurrent';
    } else {
      const percent = Math.round(((value - basis) / basis) * 1000) / 10;
      if (Math.abs(percent) <= MASHIR_DELTA_PERCENT_LIMIT) deltaPercent = percent;
      else deltaNote = 'smallBase';
    }
    return {
      deltaBasis: basisKind,
      deltaBasisValue: round2(basis),
      deltaAmount,
      deltaPercent,
      deltaNote
    };
  };

  const moneyBar = (id, value, previous, sameDays) => ({
    id,
    value: value === null ? null : round2(value),
    percent: value === null ? 0 : scalePercent(value),
    // Batch 24 K5: negative munafa faiday jaisa na lage — nishan
    // alag hai taake UI alag rang aur "nuqsan" lafz laga sakay.
    // Width magnitude hi rehti hai (-1000 aur 1000 dono poori
    // chauraai), rang + lafz + minus nishan farq batatay hain.
    negative: value !== null && value < 0,
    previous: previous === null ? null : round2(previous),
    previousPercent: scalePercent(previous),
    sameDaysPrevious: sameDays === null ? null : round2(sameDays),
    ...compare(id, value,
      sameDays !== null ? sameDays : previous,
      sameDays !== null ? 'sameDays' : 'previousMonth')
  });

  // Batch 30 category satrein: delta sirf dono taraf named/
  // shown par. Jaari shown na ho ya bunyaad (same-days, warna
  // poora previous) shown na ho to delta null hai — satar phir
  // bhi hai taake kahani ghayab na ho, magar folded raqam
  // subtraction se nahi khulti. Residual (Other) bhi yahi.
  const expenseCategories = categoryNames.map((category) => {
    const currentValue = shownCategoryValue(categoryCurrentMap, category);
    const previousValue = shownCategoryValue(categoryPreviousMap, category);
    const sameDaysValue = shownCategoryValue(categorySameDaysMap, category);
    const basisValue = hasLocalCategorySameDays ? sameDaysValue : previousValue;
    const basisKind = hasLocalCategorySameDays ? 'sameDays' : 'previousMonth';
    const delta = currentValue !== null && basisValue !== null
      ? compare('expenses', currentValue, basisValue, basisKind)
      : {
        deltaBasis: null, deltaBasisValue: null,
        deltaAmount: null, deltaPercent: null, deltaNote: null
      };
    return {
      category,
      value: currentValue === null ? null : round2(currentValue),
      currentShown: currentValue !== null,
      previous: previousValue === null ? null : round2(previousValue),
      previousShown: previousValue !== null,
      sameDaysPrevious: sameDaysValue === null ? null : round2(sameDaysValue),
      sameDaysShown: sameDaysValue !== null,
      ...delta
    };
  }).sort((a, b) => Math.abs(b.value ?? b.previous ?? 0)
    - Math.abs(a.value ?? a.previous ?? 0)
    || a.category.localeCompare(b.category));

  // Baqaya hisse: residual = kul - is mahina - pichhla hissa
  // (purana + manual + aanay wala). Koi hissa roka gaya ho ya
  // residual negative ho to satar nahi banti.
  let baqayaComponents = null;
  if (baqaya !== null && baqiCurrent !== null && baqiPreviousPart !== null) {
    const residual = round2(baqaya - baqiCurrent - baqiPreviousPart);
    if (residual >= 0) {
      baqayaComponents = {
        current: round2(baqiCurrent),
        previous: round2(baqiPreviousPart),
        residual
      };
    }
  }

  return [
    moneyBar('collection', collection, collectionPrevious, collectionSameDays),
    {
      id: 'baqaya',
      value: baqaya === null ? null : round2(baqaya),
      percent: baqaya === null ? 0 : scalePercent(baqaya),
      negative: baqaya !== null && baqaya < 0,
      // Kul ka previous/delta jaan boojh kar nahi hai (upar wajah).
      previous: null,
      previousPercent: null,
      sameDaysPrevious: null,
      deltaBasis: null,
      deltaBasisValue: null,
      deltaAmount: null,
      deltaPercent: null,
      deltaNote: null,
      components: baqayaComponents
    },
    {
      id: 'customers',
      value: active,
      percent: total > 0
        ? Math.max(0, Math.min(100, Math.round((active / total) * 1000) / 10))
        : 0,
      negative: false,
      previous: null,
      previousPercent: null,
      sameDaysPrevious: null,
      deltaBasis: null,
      deltaBasisValue: null,
      deltaAmount: null,
      deltaPercent: null,
      deltaNote: null,
      total,
      newThisMonth,
      leftThisMonth
    },
    {
      ...moneyBar('expenses', expenses, expensesPrevious, expensesSameDays),
      categories: expenseCategories
    },
    moneyBar('munafa', munafa, munafaPrevious, munafaSameDays)
  ];
}
