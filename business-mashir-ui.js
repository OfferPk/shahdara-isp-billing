/**
 * business-mashir-ui.js — Business Khooji dashboard card controller.
 *
 * One card on the dashboard: "Aaj ka mashwara / Business Khooji".
 * - Key: simple Save / Test / Delete on the EXISTING gemini-keys.js
 *   store (localStorage `aiGeminiKeys`, the same store the Gemini Keys
 *   settings use). Masked sirf aakhri 4, kul keys ki tadaad saaf,
 *   multi-key par sab-delete ka raasta, type ki hui key DOM value mein
 *   kabhi wapas nahi, aur key backup/export/log/screenshot mein kabhi
 *   nahi (pinned by tests). Collector mode mein har action par
 *   isBlocked guard: pendingPayload + chart + mashwara DOM se saaf.
 * - No key: the app works exactly as before; the card only explains.
 * - Preview first: the exact aggregate payload is shown and Chief
 *   confirms before anything is sent. Roz pehli dafa the card shows a
 *   ready note, but it NEVER auto-sends without that preview — wajah:
 *   preview hadd lazmi hai, Chief har dafa dekhe ke kya ja raha hai.
 * - Advice is saved locally with its date; offline the last advice
 *   stays visible. Roadmap steps tick only by Chief's own hand.
 * - The chart is CSS bars drawn by the app from the real aggregate
 *   numbers — Gemini never makes a picture.
 * - Batch 24 (K2-K7): tick / sawal edit / data refresh par purana
 *   preview band ho jata hai aur naya preview mangta hai; shak walay
 *   sawal ki warning qism alag satar mein, ack par button ka lafz
 *   badalta hai aur foran double-tap nahi chalta; roadmap giray step
 *   ki wajah + cap ki gintee saaf, ho gaye step Chief ke haath se
 *   do-confirm par saaf; negative munafa alag rang + nuqsan lafz,
 *   chart par mahina; busy mein Ask/chip band aur bheja payload
 *   alag bandha variable; kamyab send par sawal khaali. Preview mein
 *   prompt ka khulasa aur sawal ek dafa, JSON wohi jo prompt mein
 *   jata hai (sawal JSON mein dobara nahi).
 * - Batch 27: adhoora (truncated) ya blocked jawab salees paighaam
 *   ke saath rukta hai — kuch save nahi hota, roadmap nahi badalta,
 *   purana mashwara waisa hi rehta hai. Key test asal model
 *   (gemini-2.5-flash) par hota hai taake quota ka farq saaf rahe,
 *   aur paste ki hui key ke andar ka whitespace saaf ho jata hai.
 * - Batch 28: preview satrein payload ka har bheja field dikhati
 *   hain (breakdown/category/age/settlement/unpriced/expected/
 *   kul-archived, roadmap/purana/sawal asal text, roka gaya
 *   pichhla mahina labelled); ek shakhs ki raqam wala roadmap
 *   step amount wajah ke saath rukta hai; mukammal English
 *   mashwara validation-language wajah + retry ke saath rukta hai.
 * - Batch 29 chart sachai: kul baqaya par previous/delta nahi,
 *   hisse satar hai; mahina jaari X/Y din; collection/munafa
 *   farq pichhle mahine ke pehle utnay hi dinon se, poora
 *   previous note + track marker/legend ke saath; farq raqam
 *   hamesha grouped, percent sirf saaf bunyaad par warna lafz;
 *   negative collection par bhi lafz; customer 115/130 naye/
 *   chhoray note ke saath; chart role=group, aria-label khulasa.
 * - Batch 30: chart mein kharcha bar (same-days farq, poora
 *   previous note/marker) aur us ke neeche category satrein —
 *   delta sirf dono taraf named/shown category par, folded
 *   category baghair delta ke "alag nahi dikhaya gaya" ke saath;
 *   preview mein pichhle mahine ki categories har leaf ke saath,
 *   roka gaya breakdown labelled. Satrein bm-note hain
 *   (overflow-wrap anywhere, dir auto) taake 360px Urdu RTL par
 *   lafz kata/chhupa/overlap na ho.
 * - Batch 31: provider throw wajah ke paighaam + retry button
 *   ke saath rukta hai (khaamoshi nahi, throw tafseel screen
 *   par nahi); same-days label pichhle mahine ke asal dinon
 *   par hai (Feb 28, "first 31 days" nahi).
 *
 * Injected { document, storage, fetchFn, getState, isBlocked } for tests.
 */

import { t, getAppLanguage } from './nav-language.js';
import {
  getGeminiKeys, addGeminiKey, removeGeminiKey, removeAllGeminiKeys, recordKeyTest,
  getNextUsableKey, testGeminiKey, maskGeminiKey, callGemini
} from './gemini-keys.js';
import {
  buildBusinessMashirAggregate, buildMashirPrompt, parseMashirAdvice,
  guardMashirQuestion, guardMashirPayload, mashirQuestionWarnings,
  mashirPromptPayload,
  createGeminiMashirProvider,
  loadMashirAdvice, saveMashirAdvice, mashirDailyAdviceDue,
  loadMashirRoadmap, saveMashirRoadmap, mergeMashirRoadmapStepsDetailed,
  clearMashirDoneRoadmapSteps,
  toggleMashirRoadmapStep, mashirChartBars, MASHIR_MAX_ROADMAP_STEPS,
  mashirPreviewLines, mashirAdviceFailureReason, mashirAdviceShortText
} from './business-mashir.js';

// Chief hukm 2026-12-30 naye keys (integrator nav-language EN+UR
// joday ga; tab tak yahi salees jumla fallback hai taake screen
// par khaam key ya lambi English na aaye).
const B27K_FALLBACK = {
  bm_subtitle_short: {
    en: 'Only aggregate numbers go. No name, phone, CNIC or one customer\u2019s amount — ever.',
    ur: 'صرف مجموعی نمبر جائیں گے۔ نام، فون، CNIC یا ایک گاہک کی رقم کبھی نہیں۔'
  },
  bm_limits_short: {
    en: 'Your own Gemini key, on this phone only. No paid key needed.',
    ur: 'آپ کی اپنی Gemini key، صرف اسی فون پر۔ پیسے والی key لازم نہیں۔'
  },
  bm_preview_lines_title: { en: 'This is what will be sent', ur: 'یہ بھیجا جائے گا' },
  bm_preview_code_toggle: { en: 'See the exact code (optional)', ur: 'اصل code دیکھیں (اختیاری)' },
  bm_preview_months: { en: 'Month {month} (previous {previous})', ur: 'مہینہ {month} (پچھلا {previous})' },
  bm_preview_customers_active: { en: 'Active customers: {count}', ur: 'چلتے گاہک: {count}' },
  bm_preview_customers_new: { en: 'New this month: {count}', ur: 'اس مہینے نئے: {count}' },
  bm_preview_customers_left: { en: 'Left this month: {count}', ur: 'اس مہینے چھوڑ گئے: {count}' },
  bm_preview_billed: { en: 'Billed this month: {value}', ur: 'اس مہینے بل بنا: {value}' },
  bm_preview_collection: { en: 'Collection this month: {value}', ur: 'اس مہینے وصولی: {value}' },
  bm_preview_baqi_total: { en: 'Total baqaya: {value}', ur: 'کل بقایا: {value}' },
  bm_preview_baqi_current: { en: 'This month baqaya: {value}', ur: 'اس مہینے کا بقایا: {value}' },
  bm_preview_rate: { en: 'Collection rate: {value}%', ur: 'وصولی کی شرح: {value}٪' },
  bm_preview_expenses: { en: 'Expenses this month: {value}', ur: 'اس مہینے خرچہ: {value}' },
  bm_preview_munafa: { en: 'Munafa this month: {value}', ur: 'اس مہینے منافع: {value}' },
  bm_preview_bills: {
    en: 'This month bills — paid {paid}, partial {partial}, unpaid {unpaid}',
    ur: 'اس مہینے کے بل — ادا {paid}، آدھے {partial}، باقی {unpaid}'
  },
  bm_preview_manual: { en: 'Manual baqaya: {value}', ur: 'دستی بقایا: {value}' },
  bm_preview_install: { en: 'Installation pending: {value}', ur: 'انسٹالیشن بقایا: {value}' },
  bm_preview_roadmap: { en: 'Roadmap: {done} done, {pending} pending', ur: 'روڈ میپ: {done} ہو گئے، {pending} باقی' },
  bm_preview_question_yes: { en: 'Your question will also go (shown above).', ur: 'آپ کا سوال بھی جائے گا (اوپر دکھایا ہے)۔' },
  bm_preview_question_no: { en: 'No question — only these numbers.', ur: 'سوال نہیں — صرف یہ نمبر۔' },
  bm_preview_previous_yes: { en: 'Last advice summary will also go.', ur: 'پچھلے مشورے کا خلاصہ بھی جائے گا۔' },
  bm_preview_previous_no: { en: 'No previous advice will go.', ur: 'پچھلا مشورہ نہیں جائے گا۔' },
  bm_preview_held: { en: '{count} small/unsafe item(s) held back for privacy.', ur: '{count} چھوٹی/غیر محفوظ چیز حفاظت میں روک لی گئی۔' },
  bm_preview_previous_month: { en: 'previous {value}', ur: 'پچھلا {value}' },
  bm_preview_held_value: { en: 'held back (small count)', ur: 'روکا گیا (چھوٹی تعداد)' },
  bm_retry: { en: 'Try again', ur: 'دوبارہ کوشش کریں' },
  bm_error_empty: {
    en: 'The reply came empty. Your key looks fine — please try again.',
    ur: 'جواب خالی آیا۔ آپ کی key ٹھیک لگتی ہے — دوبارہ کوشش کریں۔'
  },
  bm_error_validation_number: {
    en: 'The reply had a number that does not match your totals, so it was not saved. Please try again.',
    ur: 'جواب میں ایسا نمبر تھا جو آپ کے مجموعی نمبروں سے نہیں ملتا، اس لیے محفوظ نہیں ہوا۔ دوبارہ کوشش کریں۔'
  },
  bm_error_validation_privacy: {
    en: 'The reply had a name or personal detail, so it was not saved. Please try again.',
    ur: 'جواب میں نام یا ذاتی تفصیل تھی، اس لیے محفوظ نہیں ہوا۔ دوبارہ کوشش کریں۔'
  },
  bm_error_validation_hukm: {
    en: 'The reply gave an order instead of advice, so it was not saved. Please try again.',
    ur: 'جواب مشورے کی جگہ حکم دے رہا تھا، اس لیے محفوظ نہیں ہوا۔ دوبارہ کوشش کریں۔'
  },
  bm_chart_previous: { en: 'previous {value}', ur: 'پچھلا {value}' },
  bm_chart_delta: { en: '{delta}% vs previous month', ur: 'پچھلے مہینے سے {delta}٪' },
  bm_roadmap_empty_no_advice: {
    en: 'No steps yet — take the first advice and steps will fill from it.',
    ur: 'ابھی قدم نہیں — پہلا مشورہ لیں، قدم اسی سے بھریں گے۔'
  },
  bm_roadmap_empty_after_advice: {
    en: 'Advice came but no safe step could be made. Take advice again and steps will fill.',
    ur: 'مشورہ آیا مگر محفوظ قدم نہ بن سکا۔ دوبارہ مشورہ لیں، قدم بھریں گے۔'
  },
  bm_advice_more: { en: 'Read the rest', ur: 'باقی پڑھیں' },
  // Batch 28 naye keys (integrator nav-language EN+UR joday ga;
  // tab tak yahi fallback hai). Preview har bheja field dikhata
  // hai, is liye har nayi satar ka saaf jumla yahan hai.
  bm_preview_customers_total: { en: 'Total customers: {count}', ur: 'کل گاہک: {count}' },
  bm_preview_customers_archived: { en: 'Archived customers: {count}', ur: 'بند گاہک: {count}' },
  bm_preview_settlement: { en: 'This month settlement: {value}%', ur: 'اس مہینے کی ادائیگی شرح: {value}٪' },
  bm_preview_expected_profit: { en: 'Expected package profit: {value}', ur: 'متوقع پیکیج منافع: {value}' },
  bm_preview_unpriced: { en: 'Bills without price this month: {count}', ur: 'اس مہینے بغیر قیمت بل: {count}' },
  bm_preview_currency: { en: 'Currency: {value}', ur: 'کرنسی: {value}' },
  bm_preview_payload_kind: { en: 'Data kind: {value}', ur: 'ڈیٹا کی قسم: {value}' },
  bm_preview_breakdown_current: { en: 'Collection breakdown this month — {part}: {value}', ur: 'اس مہینے وصولی کی تفصیل — {part}: {value}' },
  bm_preview_breakdown_previous: { en: 'Collection breakdown previous month — {part}: {value}', ur: 'پچھلے مہینے وصولی کی تفصیل — {part}: {value}' },
  bm_preview_breakdown_bill_cash: { en: 'bill cash', ur: 'بل نقد' },
  bm_preview_breakdown_ticket: { en: 'ticket charges', ur: 'ٹکٹ چارج' },
  bm_preview_breakdown_addon: { en: 'addon charges', ur: 'اضافی چارج' },
  bm_preview_breakdown_manual: { en: 'manual baqaya settled', ur: 'دستی بقایا ادا' },
  bm_preview_expense_category: { en: 'Expense category {category}: {value}', ur: 'خرچہ قسم {category}: {value}' },
  bm_preview_expense_category_empty: { en: 'Expense categories this month: none', ur: 'اس مہینے خرچہ قسمیں: کوئی نہیں' },
  bm_preview_expense_category_suppressed: { en: 'Some expense category amount held back (small count).', ur: 'کچھ خرچہ قسم کی رقم روک لی گئی (چھوٹی تعداد)۔' },
  bm_preview_age: { en: 'Baqaya age {bucket}: {bills} bill(s), {value}', ur: 'بقایا عمر {bucket}: {bills} بل، {value}' },
  bm_preview_age_future: { en: 'future month', ur: 'آنے والا مہینہ' },
  bm_preview_age_current: { en: 'this month', ur: 'اس مہینے' },
  bm_preview_age_one: { en: 'one month old', ur: 'ایک مہینہ پرانا' },
  bm_preview_age_two: { en: 'two months old', ur: 'دو مہینے پرانا' },
  bm_preview_age_three_plus: { en: 'three plus months old', ur: 'تین یا زیادہ مہینے پرانا' },
  bm_preview_age_other: { en: 'other age (held together)', ur: 'دیگر عمر (اکٹھا روکا گیا)' },
  bm_preview_roadmap_step_done: { en: 'Roadmap step (done): {text}', ur: 'روڈ میپ قدم (ہو گیا): {text}' },
  bm_preview_roadmap_step_pending: { en: 'Roadmap step (pending): {text}', ur: 'روڈ میپ قدم (باقی): {text}' },
  bm_preview_previous_date: { en: 'Previous advice date: {value}', ur: 'پچھلے مشورے کی تاریخ: {value}' },
  bm_preview_previous_mashwara: { en: 'Previous advice: {text}', ur: 'پچھلا مشورہ: {text}' },
  bm_preview_previous_qadam: { en: 'Previous step: {text}', ur: 'پچھلا قدم: {text}' },
  bm_preview_not_available: { en: 'not available', ur: 'معلوم نہیں' },
  bm_preview_local_only: { en: 'Local chart only — this will not be sent.', ur: 'صرف فون کا چارٹ — یہ نہیں بھیجا جائے گا۔' },
  bm_roadmap_dropped_amount: {
    en: '{count} roadmap step(s) held back: one customer\u2019s amount.',
    ur: '{count} روڈ میپ قدم روک لیے گئے: ایک گاہک کی رقم۔'
  },
  bm_error_validation_language: {
    en: 'The reply came in English instead of salees Urdu, so it was not saved. Please try again.',
    ur: 'جواب سلیس اردو کی جگہ انگریزی میں آیا، اس لیے محفوظ نہیں ہوا۔ دوبارہ کوشش کریں۔'
  },
  // Batch 29 naye keys (integrator nav-language EN+UR joday ga;
  // tab tak yahi fallback hai). Gintee report mein hai.
  bm_preview_as_of: {
    en: 'Month so far: day {day} of {days}',
    ur: 'مہینہ اب تک: {days} دنوں میں سے دن {day}'
  },
  bm_chart_month_progress: {
    en: 'Month {month} in progress — day {day} of {days}',
    ur: 'مہینہ {month} جاری ہے — {days} دنوں میں سے دن {day}'
  },
  bm_chart_baqaya_parts: {
    en: 'This month {current} · previous month {previous} · older + manual + future {residual}',
    ur: 'اس مہینے {current} · پچھلے مہینے {previous} · پرانا + دستی + آنے والا {residual}'
  },
  bm_chart_customers_note: {
    en: 'New this month {newCount} · left this month {leftCount}',
    ur: 'اس مہینے نئے {newCount} · اس مہینے چھوڑ گئے {leftCount}'
  },
  bm_chart_previous_full: {
    en: 'previous full month {value}',
    ur: 'پچھلا پورا مہینہ {value}'
  },
  bm_chart_same_days: {
    en: 'previous month first {days} days {value}',
    ur: 'پچھلے مہینے کے پہلے {days} دن {value}'
  },
  bm_chart_delta_amount: { en: 'difference {delta}', ur: 'فرق {delta}' },
  bm_chart_delta_percent: { en: '{delta}%', ur: '{delta}٪' },
  bm_chart_delta_loss_to_profit: {
    en: 'from loss to profit — percent not shown',
    ur: 'نقصان سے منافع — فیصد نہیں دکھایا'
  },
  bm_chart_delta_profit_to_loss: {
    en: 'from profit to loss — percent not shown',
    ur: 'منافع سے نقصان — فیصد نہیں دکھایا'
  },
  bm_chart_delta_previous_zero: {
    en: 'previous was zero — percent not shown',
    ur: 'پچھلا صفر تھا — فیصد نہیں دکھایا'
  },
  bm_chart_delta_previous_negative: {
    en: 'previous was negative — percent not shown',
    ur: 'پچھلا منفی تھا — فیصد نہیں دکھایا'
  },
  bm_chart_delta_negative_current: {
    en: 'this month is negative — percent not shown',
    ur: 'اس مہینے منفی ہے — فیصد نہیں دکھایا'
  },
  bm_chart_delta_small_base: {
    en: 'previous base too small — percent not shown',
    ur: 'پچھلی بنیاد بہت چھوٹی ہے — فیصد نہیں دکھایا'
  },
  bm_chart_negative_collection: {
    en: 'negative collection',
    ur: 'منفی وصولی'
  },
  bm_chart_marker_legend: {
    en: 'The mark on the bar shows the previous full month.',
    ur: 'بار پر نشان پچھلا پورا مہینہ دکھاتا ہے۔'
  },
  // Batch 30 naye keys (integrator nav-language EN+UR joday ga;
  // tab tak yahi fallback hai). Gintee report mein hai.
  bm_chart_expenses: { en: 'Expenses this month', ur: 'اس مہینے خرچہ' },
  bm_chart_negative_expenses: {
    en: 'negative expenses',
    ur: 'منفی خرچہ'
  },
  bm_chart_category: {
    en: '{category}: {value}',
    ur: 'خرچہ قسم {category}: {value}'
  },
  bm_chart_category_not_shown: {
    en: 'not shown separately',
    ur: 'الگ نہیں دکھایا گیا'
  },
  bm_chart_category_previous_not_shown: {
    en: 'previous not shown separately',
    ur: 'پچھلا الگ نہیں دکھایا گیا'
  },
  bm_preview_expense_category_previous: {
    en: 'Expense category previous month {category}: {value}',
    ur: 'پچھلے مہینے خرچہ قسم {category}: {value}'
  },
  bm_preview_expense_category_previous_empty: {
    en: 'Expense categories previous month: none',
    ur: 'پچھلے مہینے خرچہ قسمیں: کوئی نہیں'
  },
  bm_preview_expense_category_previous_suppressed: {
    en: 'Previous month expense category breakdown held back (small count).',
    ur: 'پچھلے مہینے خرچہ قسموں کی تفصیل روک لی گئی (چھوٹی تعداد)۔'
  }
};
export function mashirUiText(key, params = {}, lang = null) {
  const translated = t(key, lang, params);
  if (translated !== key) return translated;
  const useLang = lang === 'ur' || lang === 'en' ? lang
    : (typeof getAppLanguage === 'function' && getAppLanguage() === 'ur' ? 'ur' : 'en');
  let text = B27K_FALLBACK[key]?.[useLang] ?? key;
  for (const [name, value] of Object.entries(params ?? {})) {
    text = text.replaceAll(`{${name}}`, String(value ?? ''));
  }
  return text;
}
const bmText = (key, params) => mashirUiText(key, params);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Cooldown tareekh insaani shakl mein (epoch ms -> "30 Dec 2026, 9:00 am"). */
export function formatMashirCooldownDate(ms) {
  if (!Number.isFinite(ms)) return '';
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-PK', {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit'
  });
}

const CHIP_KEYS = ['bm_chip_collection', 'bm_chip_baqaya', 'bm_chip_kharcha', 'bm_chip_customer'];
const CHART_LABEL_KEYS = {
  collection: 'bm_chart_collection',
  baqaya: 'bm_chart_baqaya',
  customers: 'bm_chart_customers',
  expenses: 'bm_chart_expenses',
  munafa: 'bm_chart_munafa'
};
// Batch 24 K3: warning ki qism alag satar mein — naam, pata ya
// ek shakhs ki raqam, teeno ka paighaam alag hai.
const WARNING_KEYS = {
  name: 'bm_warn_name',
  address: 'bm_warn_address',
  amount: 'bm_warn_amount'
};
// Batch 24 K4: giray roadmap step ki wajah, gintee ke saath.
const ROADMAP_DROPPED_KEYS = {
  name: 'bm_roadmap_dropped_name',
  address: 'bm_roadmap_dropped_address',
  phone: 'bm_roadmap_dropped_phone',
  cnic: 'bm_roadmap_dropped_cnic',
  // Batch 28: ek shakhs ki raqam wala step amount wajah se girta hai.
  amount: 'bm_roadmap_dropped_amount'
};
/**
 * Shak walay sawal par ack ke baad itni muddat ke andar doosra tap
 * double-tap ginna jata hai aur nahi chalta (Batch 24 K3) — Chief
 * warning parh kar, badla hua button dekh kar, phir bhejein. Asal
 * browser click ka timeStamp istemal hota hai; baghair timestamp
 * wala programmatic event is rok se bahar hai.
 */
export const MASHIR_SUSPECT_ACK_DELAY_MS = 800;

/** Pure chart renderer: CSS bars from the aggregate, values in words too. */
export function renderMashirChartHtml(payload, translate = t) {
  const bars = mashirChartBars(payload);
  // Batch 29 grouping: har raqam comma ke saath (100,000), farq
  // raqam par nishan bhi saaf (+PKR 1,500 / -PKR 200).
  const money = (value) => `PKR ${Number(value).toLocaleString('en-PK', {
    maximumFractionDigits: 2
  })}`;
  const signedMoney = (value) => (value < 0
    ? `-PKR ${Math.abs(Number(value)).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`
    : value > 0 ? `+${money(value)}` : money(value));
  const grouped = (value) => Number(value).toLocaleString('en-PK', {
    maximumFractionDigits: 1
  });
  const DELTA_NOTE_KEYS = {
    lossToProfit: 'bm_chart_delta_loss_to_profit',
    profitToLoss: 'bm_chart_delta_profit_to_loss',
    previousZero: 'bm_chart_delta_previous_zero',
    previousNegative: 'bm_chart_delta_previous_negative',
    negativeCurrent: 'bm_chart_delta_negative_current',
    smallBase: 'bm_chart_delta_small_base'
  };
  const asOfDay = Number.isInteger(payload?.asOfDay) ? payload.asOfDay : null;
  const daysInMonth = Number.isInteger(payload?.daysInMonth)
    ? payload.daysInMonth : null;
  // Batch 31: same-days label asal dinon par hai — jaari mahina
  // 31 din ka ho aur pichhla Feb (28) ho to bunyaad pehle 28
  // din hain, label "first 31 days" jhoot tha.
  const previousMonthMatch = /^(\d{4})-(0[1-9]|1[0-2])$/
    .exec(String(payload?.previousMonth ?? ''));
  const previousMonthDays = previousMonthMatch
    ? new Date(Number(previousMonthMatch[1]),
      Number(previousMonthMatch[2]), 0).getDate()
    : null;
  const sameDaysCount = asOfDay === null ? null
    : (previousMonthDays === null
      ? asOfDay : Math.min(asOfDay, previousMonthDays));
  let hasMarker = false;
  const summaryParts = [];
  const rows = bars.map((bar) => {
    const labelKey = CHART_LABEL_KEYS[bar.id] ?? bar.id;
    const translatedLabel = translate(labelKey);
    // Batch 30: naya kharcha label nav-language mein aanay tak
    // fallback se aata hai — khaam key screen par kabhi nahi.
    const label = translatedLabel !== labelKey
      ? translatedLabel : bmText(labelKey);
    // Batch 24 K5 + Batch 29: negative munafa par nuqsan lafz,
    // negative collection par bhi saaf lafz — rang akela nahi.
    const value = bar.value === null
      ? translate('bm_suppressed_small')
      : bar.id === 'customers'
        ? `${grouped(bar.value)}/${grouped(bar.total > 0 ? bar.total : bar.value)}`
        : money(bar.value)
          + (bar.negative && bar.id === 'munafa'
            ? ` (${translate('bm_chart_nuqsan')})` : '')
          + (bar.negative && bar.id === 'collection'
            ? ` (${bmText('bm_chart_negative_collection')})` : '')
          + (bar.negative && bar.id === 'expenses'
            ? ` (${bmText('bm_chart_negative_expenses')})` : '');
    summaryParts.push(`${label}: ${value}`);
    let compare = '';
    if (bar.id === 'baqaya' && bar.components) {
      // Batch 29: kul baqaya ke hisse, previous/delta nahi.
      compare = `<div class="bm-note">${escapeHtml(bmText('bm_chart_baqaya_parts', {
        current: money(bar.components.current),
        previous: money(bar.components.previous),
        residual: money(bar.components.residual)
      }))}</div>`;
    } else if (bar.id === 'customers'
        && (bar.newThisMonth !== null && bar.newThisMonth !== undefined
          || bar.leftThisMonth !== null && bar.leftThisMonth !== undefined)) {
      compare = `<div class="bm-note">${escapeHtml(bmText('bm_chart_customers_note', {
        newCount: grouped(bar.newThisMonth ?? 0),
        leftCount: grouped(bar.leftThisMonth ?? 0)
      }))}</div>`;
    } else if (bar.id === 'collection' || bar.id === 'munafa'
        || bar.id === 'expenses') {
      const notes = [];
      if (bar.deltaAmount !== null && bar.deltaAmount !== undefined) {
        // Farq raqam hamesha; percent sirf saaf bunyaad par,
        // warna wajah ka lafz (Batch 29).
        const basisLabel = bar.deltaBasis === 'sameDays'
          ? bmText('bm_chart_same_days', {
            days: sameDaysCount ?? '',
            value: money(bar.deltaBasisValue)
          })
          : bmText('bm_chart_previous', { value: money(bar.deltaBasisValue) });
        let deltaText = `${basisLabel} · ${bmText('bm_chart_delta_amount', {
          delta: signedMoney(bar.deltaAmount)
        })}`;
        if (bar.deltaPercent !== null && bar.deltaPercent !== undefined) {
          deltaText += ` (${bmText('bm_chart_delta_percent', {
            delta: `${bar.deltaPercent > 0 ? '+' : ''}${grouped(bar.deltaPercent)}`
          })})`;
        } else if (bar.deltaNote && DELTA_NOTE_KEYS[bar.deltaNote]) {
          deltaText += ` · ${bmText(DELTA_NOTE_KEYS[bar.deltaNote])}`;
        }
        notes.push(deltaText);
      }
      // Poora pichhla mahina note rehta hai (same-days farq ke
      // saath bhi), taake kul tasveer ghayab na ho.
      if (bar.deltaBasis === 'sameDays'
          && bar.previous !== null && bar.previous !== undefined) {
        notes.push(bmText('bm_chart_previous_full', { value: money(bar.previous) }));
      }
      compare = notes.map((note) =>
        `<div class="bm-note">${escapeHtml(note)}</div>`).join('');
      // Batch 30 category satrein kharcha bar ke neeche: har
      // category alag bm-note satar (overflow-wrap anywhere,
      // dir auto) taake 360px Urdu RTL par lafz kata/chhupa/
      // overlap na ho. Delta sirf dono taraf named/shown par
      // hai (mashirChartBars qaida); folded category baghair
      // delta ke "alag nahi dikhaya gaya" ke saath aati hai.
      if (bar.id === 'expenses' && Array.isArray(bar.categories)) {
        compare += bar.categories.map((row) => {
          const parts = [bmText('bm_chart_category', {
            category: row.category,
            value: row.currentShown
              ? money(row.value) : bmText('bm_chart_category_not_shown')
          })];
          if (row.deltaAmount !== null && row.deltaAmount !== undefined) {
            const basisLabel = row.deltaBasis === 'sameDays'
              ? bmText('bm_chart_same_days', {
                days: sameDaysCount ?? '',
                value: money(row.deltaBasisValue)
              })
              : bmText('bm_chart_previous', { value: money(row.deltaBasisValue) });
            let deltaText = `${basisLabel} · ${bmText('bm_chart_delta_amount', {
              delta: signedMoney(row.deltaAmount)
            })}`;
            if (row.deltaPercent !== null && row.deltaPercent !== undefined) {
              deltaText += ` (${bmText('bm_chart_delta_percent', {
                delta: `${row.deltaPercent > 0 ? '+' : ''}${grouped(row.deltaPercent)}`
              })})`;
            } else if (row.deltaNote && DELTA_NOTE_KEYS[row.deltaNote]) {
              deltaText += ` · ${bmText(DELTA_NOTE_KEYS[row.deltaNote])}`;
            }
            parts.push(deltaText);
          }
          // Poora pichhla mahina note rehta hai — same-days
          // delta ke saath bhi, aur delta na banay tab bhi.
          if (row.previousShown
              && row.deltaBasis !== 'previousMonth') {
            parts.push(bmText('bm_chart_previous_full', {
              value: money(row.previous)
            }));
          } else if (!row.previousShown
              && (row.deltaAmount === null || row.deltaAmount === undefined)) {
            parts.push(bmText('bm_chart_category_previous_not_shown'));
          }
          return `<div class="bm-note" dir="auto">${escapeHtml(parts.join(' · '))}</div>`;
        }).join('');
      }
    }
    const marker = bar.previousPercent !== null
      && bar.previousPercent !== undefined
      && bar.previous !== null && bar.previous !== undefined
      ? `<span class="bm-bar-marker" style="inset-inline-start:max(0px,min(calc(${bar.previousPercent}% - 1.5px),calc(100% - 3px)))"></span>`
      : '';
    if (marker) hasMarker = true;
    // Nonzero bar kam az kam 3px dikhe (CSS class), zero bar
    // sach mein zero rahe.
    const nonzero = bar.value !== null && bar.value !== 0
      ? ' bm-bar-fill--nonzero' : '';
    return `<div class="bm-bar-row">`
      + `<span class="bm-bar-label">${escapeHtml(label)}</span>`
      + `<span class="bm-bar-track" aria-hidden="true"><span class="bm-bar-fill bm-bar-fill--${bar.id}${bar.negative ? ' bm-bar-fill--negative' : ''}${nonzero}" style="width:${bar.percent}%"></span>${marker}</span>`
      + `<span class="bm-bar-value">${escapeHtml(value)}</span>`
      + `</div>${compare}`;
  }).join('');
  // Chart kis mahinay ka hai aur mahina kitna guzra, saaf likha
  // hai (Batch 24 K5 + Batch 29 jaari X/Y din).
  const monthText = typeof payload?.currentMonth === 'string' && payload.currentMonth
    ? (asOfDay !== null && daysInMonth !== null
      ? bmText('bm_chart_month_progress', {
        month: payload.currentMonth, day: asOfDay, days: daysInMonth
      })
      : translate('bm_chart_month', null, { month: payload.currentMonth }))
    : '';
  const month = monthText
    ? `<p class="bm-note">${escapeHtml(monthText)}</p>` : '';
  const legend = hasMarker
    ? `<p class="bm-note">${escapeHtml(bmText('bm_chart_marker_legend'))}</p>` : '';
  // Batch 29: role=group (andar ka text parha ja sakay, img nahi)
  // aur aria-label mein poora khulasa.
  const ariaLabel = [translate('bm_chart_title'), monthText, ...summaryParts]
    .filter(Boolean).join('. ');
  return `<div class="bm-chart" role="group" aria-label="${escapeHtml(ariaLabel)}">${month}${rows}${legend}</div>`;
}

const PREVIEW_LINE_KEYS = {
  customersTotal: 'bm_preview_customers_total',
  customersActive: 'bm_preview_customers_active',
  customersArchived: 'bm_preview_customers_archived',
  customersNew: 'bm_preview_customers_new',
  customersLeft: 'bm_preview_customers_left',
  unpricedBills: 'bm_preview_unpriced',
  billed: 'bm_preview_billed',
  collection: 'bm_preview_collection',
  baqiTotal: 'bm_preview_baqi_total',
  baqiCurrent: 'bm_preview_baqi_current',
  expenses: 'bm_preview_expenses',
  munafa: 'bm_preview_munafa',
  expectedPackageProfit: 'bm_preview_expected_profit',
  manualBaqaya: 'bm_preview_manual',
  installationPending: 'bm_preview_install'
};
const PREVIEW_BREAKDOWN_PART_KEYS = {
  billCash: 'bm_preview_breakdown_bill_cash',
  ticketCharges: 'bm_preview_breakdown_ticket',
  addonCharges: 'bm_preview_breakdown_addon',
  manualBaqayaSettled: 'bm_preview_breakdown_manual'
};
const PREVIEW_AGE_KEYS = {
  futureMonth: 'bm_preview_age_future',
  currentMonth: 'bm_preview_age_current',
  oneMonthOld: 'bm_preview_age_one',
  twoMonthsOld: 'bm_preview_age_two',
  threePlusMonthsOld: 'bm_preview_age_three_plus',
  otherAge: 'bm_preview_age_other'
};
/**
 * Preview saaf satron mein — khaam JSON code fold mein rehta hai.
 * Batch 28: har bheja field satar mein hai; roadmap step aur
 * purana mashwara asal text ke saath, roka gaya pichhla mahina
 * "roka gaya" labelled (ghayab nahi), held gintee har qism ki.
 */
export function renderMashirPreviewLinesHtml(payload) {
  const moneyText = (value, held = true) => (value === null || value === undefined
    ? bmText(held ? 'bm_preview_held_value' : 'bm_preview_not_available')
    : `PKR ${Number(value).toLocaleString('en-PK')}`);
  const rows = mashirPreviewLines(payload).map((line) => {
    let text = '';
    if (line.id === 'months') {
      text = bmText('bm_preview_months', { month: line.value ?? '', previous: line.previous ?? '' });
    } else if (line.id === 'asOf') {
      text = bmText('bm_preview_as_of', {
        day: line.value.asOfDay ?? '', days: line.value.daysInMonth ?? ''
      });
    } else if (line.id === 'payloadKind') {
      text = bmText('bm_preview_payload_kind', { value: line.value ?? '' });
    } else if (line.id === 'currency') {
      text = bmText('bm_preview_currency', { value: line.value ?? '' });
    } else if (line.id.startsWith('collectionBreakdown:')) {
      text = bmText(
        line.which === 'previous'
          ? 'bm_preview_breakdown_previous' : 'bm_preview_breakdown_current',
        {
          part: bmText(PREVIEW_BREAKDOWN_PART_KEYS[line.part] ?? line.part),
          value: moneyText(line.value, line.held)
        });
    } else if (line.id.startsWith('expenseCategory:')) {
      text = bmText('bm_preview_expense_category', {
        category: line.category, value: moneyText(line.value, line.held)
      });
    } else if (line.id === 'expenseByCategory') {
      text = bmText('bm_preview_expense_category_empty');
    } else if (line.id === 'expenseCategorySuppressed') {
      text = line.value ? bmText('bm_preview_expense_category_suppressed') : '';
    } else if (line.id.startsWith('expenseCategoryPrevious:')) {
      text = bmText('bm_preview_expense_category_previous', {
        category: line.category, value: moneyText(line.value, line.held)
      });
    } else if (line.id === 'expenseByCategoryPrevious') {
      text = bmText('bm_preview_expense_category_previous_empty');
    } else if (line.id === 'expenseCategoryPrevious'
        || line.id === 'expenseCategoryPreviousSuppressed') {
      text = bmText('bm_preview_expense_category_previous_suppressed');
    } else if (line.kind === 'money' && PREVIEW_LINE_KEYS[line.id]) {
      text = bmText(PREVIEW_LINE_KEYS[line.id], {
        value: moneyText(line.value, line.held !== false)
      });
      // Roka gaya pichhla mahina ghayab nahi: hasPrevious ho to
      // previous satar hamesha aati hai, null par "roka gaya".
      if (line.hasPrevious) {
        text += ` · ${bmText('bm_preview_previous_month', {
          value: moneyText(line.previous, line.previousHeld !== false)
        })}`;
      }
    } else if (line.kind === 'count' && PREVIEW_LINE_KEYS[line.id]) {
      text = bmText(PREVIEW_LINE_KEYS[line.id], { count: line.value ?? 0 });
    } else if (line.id === 'collectionRate' || line.id === 'settlementPercent') {
      const key = line.id === 'collectionRate'
        ? 'bm_preview_rate' : 'bm_preview_settlement';
      text = line.value === null
        ? `${bmText(key, { value: '' })} ${bmText(line.held
          ? 'bm_preview_held_value' : 'bm_preview_not_available')}`
        : bmText(key, { value: line.value });
    } else if (line.id === 'bills') {
      text = bmText('bm_preview_bills', line.value);
    } else if (line.kind === 'age') {
      text = bmText('bm_preview_age', {
        bucket: bmText(PREVIEW_AGE_KEYS[line.bucket] ?? line.bucket),
        bills: line.value.bills,
        value: moneyText(line.value.amount, line.held)
      });
    } else if (line.id === 'roadmap') {
      text = bmText('bm_preview_roadmap', line.value);
    } else if (line.kind === 'roadmapStep') {
      text = bmText(line.value.done
        ? 'bm_preview_roadmap_step_done' : 'bm_preview_roadmap_step_pending',
      { text: line.value.text });
    } else if (line.id.startsWith('roadmapDropped:')) {
      const key = ROADMAP_DROPPED_KEYS[line.reason];
      text = key ? bmText(key, { count: line.value }) : '';
    } else if (line.id === 'question') {
      text = typeof line.value === 'string' && line.value
        ? bmText('bm_preview_question', { question: line.value })
        : bmText('bm_preview_question_no');
    } else if (line.id === 'previousAdvice') {
      text = bmText(line.value ? 'bm_preview_previous_yes' : 'bm_preview_previous_no');
    } else if (line.id === 'previousAdviceDate') {
      text = bmText('bm_preview_previous_date', { value: line.value ?? '' });
    } else if (line.id === 'previousAdviceMashwara') {
      text = bmText('bm_preview_previous_mashwara', { text: line.value ?? '' });
    } else if (line.id === 'previousAdviceQadam') {
      text = bmText('bm_preview_previous_qadam', { text: line.value ?? '' });
    } else if (line.id === 'localOnlyChart' || line.id === 'localChart') {
      text = line.value ? bmText('bm_preview_local_only') : '';
    } else if (line.id === 'heldBack') {
      text = line.value > 0
        ? bmText('bm_preview_held', { count: line.value }) : '';
    }
    return text ? `<p class="bm-note" dir="auto">${escapeHtml(text)}</p>` : '';
  }).join('');
  return `<p class="bm-preview-title">${escapeHtml(bmText('bm_preview_lines_title'))}</p>${rows}`;
}

export function initBusinessMashirCard(options = {}) {
  const doc = options.document
    || (typeof document !== 'undefined' && typeof document.getElementById === 'function' ? document : null);
  if (!doc) return null;
  const card = doc.getElementById(options.cardId || 'businessMashirCard');
  if (!card) return null;

  const storage = options.storage;
  const fetchFn = options.fetchFn;
  const getState = typeof options.getState === 'function' ? options.getState : () => null;
  const isBlocked = typeof options.isBlocked === 'function' ? options.isBlocked : () => false;
  const provider = options.provider || createGeminiMashirProvider({ callGeminiFn: callGemini, storage, fetchFn });

  let dashboardTotals = null;
  let pendingPayload = null;
  let message = '';
  let busy = false;
  let lastBlocked = null;
  // Naam/pata/raqam shak wala sawal: warning ke baad pehla confirm
  // sirf tasdeeq hai, doosra confirm bhejta hai (dobara preview).
  let questionSuspectAck = false;
  // Ack walay click ka timeStamp — foran double-tap rokne ke liye
  // (Batch 24 K3). Baghair timestamp walay event par rok nahi lagti.
  let questionSuspectAckAt = null;
  // Ho gaye step saaf karna do-confirm hai (Batch 24 K4): pehla tap
  // gintee dikhata hai, doosra saaf karta hai. Double-tap rok wohi.
  let clearDoneArmed = false;
  let clearDoneArmedAt = null;
  // Bhejtay hue (busy) tick/edit/refresh ho jaye to bheja payload
  // bandha rehta hai (K6), magar nakami par purana preview retry
  // ke liye nahi bachta — naya preview mangta hai (K2).
  let staleDuringSend = false;
  // Storage fail par aaya hua mashwara screen par rehta hai warning
  // ke saath — save honay ka jhoota daawa kabhi nahi.
  let unsavedAdvice = null;
  // Chief hukm 2026-12-30: nakami ki wajah + dobara koshish —
  // aakhri sawal aur wajah mehfooz, retry wohi preview dobara
  // kholta hai (bhejna phir bhi confirm se hoga).
  let lastFailure = null;
  let lastQuestion = undefined;

  const currentKey = () => {
    const usable = getNextUsableKey(storage);
    if (usable) return usable;
    const keys = getGeminiKeys(storage);
    // Sab exhausted hon to woh key dikhayein jis ka cooldown sab se
    // pehle khatam hota hai — tareekh sachhi aur kaam ki ho.
    const exhausted = keys
      .filter((entry) => entry.status === 'exhausted' && Number.isFinite(entry.cooldownUntil))
      .sort((a, b) => a.cooldownUntil - b.cooldownUntil);
    return exhausted[0] || keys[0] || null;
  };

  function aggregate(question) {
    return buildBusinessMashirAggregate(getState() ?? {}, {
      dashboard: dashboardTotals,
      roadmap: loadMashirRoadmap(storage),
      previousAdvice: loadMashirAdvice(storage),
      question
    });
  }

  // Chart sirf phone par dikhta hai: asal number wahan, bheja janay
  // wala payload headline suppression ke saath alag banta hai.
  function aggregateChart() {
    return buildBusinessMashirAggregate(getState() ?? {}, {
      dashboard: dashboardTotals,
      forLocalChart: true
    });
  }

  /**
   * Batch 24 K2: preview banay ke baad sawal edit, roadmap tick ya
   * data refresh ho to purana preview band — purana sawal/number
   * ghalti se nahi jata. Chief ko naya preview dekhna hoga.
   * @returns {boolean} preview band hua ya nahi
   */
  function invalidatePreview() {
    if (!pendingPayload) return false;
    pendingPayload = null;
    questionSuspectAck = false;
    questionSuspectAckAt = null;
    if (busy) staleDuringSend = true;
    message = t('bm_preview_stale');
    return true;
  }

  /** Sawaal input asal DOM mein bhi khaali (Batch 24 K7). */
  function clearQuestionInput() {
    const input = doc.getElementById('bmQuestionInput');
    if (input) input.value = '';
  }

  function render(preserve = {}) {
    const blocked = isBlocked();
    lastBlocked = blocked;
    if (blocked) {
      // Collector mode: preview payload, chart, mashwara, key — sab
      // DOM se saaf. Pending payload bhi khatam, taake mode wapas
      // owner honay par purana preview confirm na ho sakay.
      pendingPayload = null;
      questionSuspectAck = false;
      questionSuspectAckAt = null;
      clearDoneArmed = false;
      clearDoneArmedAt = null;
      unsavedAdvice = null;
      message = '';
      card.innerHTML = `<h3 class="bm-title">${escapeHtml(t('bm_title'))}</h3>`
        + `<p class="bm-note">${escapeHtml(t('bm_owner_only'))}</p>`;
      return;
    }
    const keys = getGeminiKeys(storage);
    const key = currentKey();
    const advice = loadMashirAdvice(storage);
    const roadmap = loadMashirRoadmap(storage);
    const done = roadmap.filter((step) => step.done).length;
    const dailyDue = mashirDailyAdviceDue(advice, keys.length > 0);

    const cooldownNote = key && key.status === 'exhausted'
      ? (Number.isFinite(key.cooldownUntil)
        ? `<p class="bm-note">${escapeHtml(t('bm_key_cooldown', null, { date: formatMashirCooldownDate(key.cooldownUntil) }))}</p>`
        : Number.isFinite(key.exhaustedAt)
          ? `<p class="bm-note">${escapeHtml(t('bm_key_exhausted_since', null, { date: formatMashirCooldownDate(key.exhaustedAt) }))}</p>`
          : `<p class="bm-note">${escapeHtml(t('bm_key_quota'))}</p>`)
      : '';
    const keyBlock = key
      ? `<p class="bm-note">${escapeHtml(t('bm_key_saved', null, { masked: maskGeminiKey(key.key) }))}</p>`
        // Multi-key sachai: kul tadaad saaf, aur sab delete ka raasta —
        // ek delete ke baad baqi keys chhupi nahi rehti.
        + `<p class="bm-note">${escapeHtml(t('bm_key_count', null, { count: keys.length }))}</p>`
        + cooldownNote
        + `<div class="bm-row">`
        + `<button type="button" class="secondary-button btn-sm" data-bm-action="test-key" ${busy ? 'disabled' : ''}>${escapeHtml(t('bm_key_test'))}</button>`
        + `<button type="button" class="secondary-button btn-sm" data-bm-action="delete-key" ${busy ? 'disabled' : ''}>${escapeHtml(t('bm_key_delete'))}</button>`
        + (keys.length > 1
          ? `<button type="button" class="secondary-button btn-sm" data-bm-action="delete-all-keys" ${busy ? 'disabled' : ''}>${escapeHtml(t('bm_key_delete_all'))}</button>`
          : '')
        + `</div>`
      : `<p class="bm-note">${escapeHtml(t('bm_key_none'))}</p>`
        + `<label class="bm-label" for="bmKeyInput">${escapeHtml(t('bm_key_label'))}</label>`
        + `<div class="bm-row">`
        // Type ki hui key DOM value mein kabhi wapas nahi likhi jati —
        // render par input hamesha khaali (screenshot/log hifazat).
        + `<input id="bmKeyInput" class="bm-input" type="password" maxlength="200" autocomplete="off" autocapitalize="none" spellcheck="false" value="">`
        + `<button type="button" class="primary-button btn-sm" data-bm-action="save-key" ${busy ? 'disabled' : ''}>${escapeHtml(t('bm_key_save'))}</button>`
        + `</div>`;

    const shownAdvice = unsavedAdvice || advice;
    const adviceBlock = shownAdvice
      ? `<div class="bm-advice">`
        + (unsavedAdvice
          ? `<p class="bm-warn" role="alert">${escapeHtml(t('bm_storage_advice_not_saved'))}</p>`
          : '')
        + `<p class="bm-advice-date">${escapeHtml(t('bm_advice_date', null, { date: shownAdvice.date }))}</p>`
        + (() => {
          const { short, rest } = mashirAdviceShortText(shownAdvice.mashwara);
          return `<p class="bm-advice-text" dir="auto">${escapeHtml(short || shownAdvice.mashwara)}</p>`
            + (rest
              ? `<details><summary>${escapeHtml(bmText('bm_advice_more'))}</summary>`
                + `<p class="bm-advice-text" dir="auto">${escapeHtml(rest)}</p></details>`
              : '');
        })()
        + (shownAdvice.qadam
          ? `<p class="bm-advice-qadam"><strong>${escapeHtml(t('bm_qadam'))}:</strong> <span dir="auto">${escapeHtml(shownAdvice.qadam)}</span></p>`
          : '')
        + (shownAdvice.number
          ? `<p class="bm-note"><strong>${escapeHtml(t('bm_number_basis'))}:</strong> <span dir="auto">${escapeHtml(shownAdvice.number)}</span></p>`
          : '')
        + `</div>`
      : `<p class="bm-note">${escapeHtml(t('bm_no_advice'))}</p>`;

    const roadmapBlock = roadmap.length
      ? `<p class="bm-note">${escapeHtml(t('bm_roadmap_count', null, { done, pending: roadmap.length - done }))}</p>`
        // Batch 24 K4: cap bhar jaye to saaf likha hai, aur ho gaye
        // step saaf karnay ka raasta Chief ke haath mein hai
        // (do-confirm, pending kabhi nahi hat-tay).
        + (roadmap.length >= MASHIR_MAX_ROADMAP_STEPS
          ? `<p class="bm-warn" role="alert">${escapeHtml(t('bm_roadmap_cap_note'))}</p>` : '')
        + roadmap.map((step, index) =>
          `<label class="bm-step"><input type="checkbox" data-bm-step="${index}" ${step.done ? 'checked' : ''}>`
          + `<span dir="auto">${escapeHtml(step.text)}</span></label>`).join('')
        + (done > 0
          ? `<div class="bm-row"><button type="button" class="secondary-button btn-sm" data-bm-action="clear-done-steps" ${busy ? 'disabled' : ''}>${escapeHtml(t(clearDoneArmed ? 'bm_roadmap_clear_done_confirm' : 'bm_roadmap_clear_done'))}</button></div>`
          : '')
      : `<p class="bm-note">${escapeHtml(bmText(shownAdvice
          ? 'bm_roadmap_empty_after_advice' : 'bm_roadmap_empty_no_advice'))}</p>`
        + `<div class="bm-row"><button type="button" class="primary-button btn-sm" data-bm-action="get-advice" ${busy ? 'disabled' : ''}>${escapeHtml(t('bm_get_advice'))}</button></div>`;

    const previewWarnings = pendingPayload && Array.isArray(pendingPayload.questionWarnings)
      ? pendingPayload.questionWarnings.filter((kind) => WARNING_KEYS[kind])
      : [];
    const previewSuspect = previewWarnings.length > 0;
    const previewBlock = pendingPayload
      ? `<div class="bm-preview">`
        + `<p class="bm-preview-title">${escapeHtml(t('bm_preview_title'))}</p>`
        // Batch 24 K3: warning ki qism alag satar mein — naam, pata
        // ya ek shakhs ki raqam, jo bhi shak hai wohi likha hai.
        + previewWarnings.map((kind) =>
          `<p class="bm-warn" role="alert">${escapeHtml(t(WARNING_KEYS[kind]))}</p>`).join('')
        // Batch 24 K4: giray roadmap step ki wajah + gintee card mein,
        // step ka text kabhi nahi.
        + Object.entries(pendingPayload.roadmapDropped ?? {})
          .filter(([reason, count]) => ROADMAP_DROPPED_KEYS[reason] && count > 0)
          .map(([reason, count]) =>
            `<p class="bm-warn" role="alert">${escapeHtml(bmText(ROADMAP_DROPPED_KEYS[reason], { count }))}</p>`).join('')
        + ((Array.isArray(pendingPayload.privacyDropped) && pendingPayload.privacyDropped.length)
            || (Array.isArray(pendingPayload.headlineSuppressed) && pendingPayload.headlineSuppressed.length)
          ? `<p class="bm-note">${escapeHtml(t('bm_preview_privacy_note'))}</p>` : '')
        // Batch 24: prompt ki hidayat ka khulasa preview mein hai, aur
        // sawal ek hi dafa — JSON wohi hai jo prompt mein jata hai,
        // us mein sawal dobara nahi hai. Batch 28: sawal asal text
        // preview satron mein aata hai (bm_preview_question), alag
        // note dobara nahi dikhata.
        + `<p class="bm-preview-title">${escapeHtml(t('bm_preview_prompt_title'))}</p>`
        + `<p class="bm-note">${escapeHtml(t('bm_preview_prompt_summary'))}</p>`
        + renderMashirPreviewLinesHtml(pendingPayload)
        + `<details><summary>${escapeHtml(bmText('bm_preview_code_toggle'))}</summary>`
        + `<pre class="bm-preview-json">${escapeHtml(JSON.stringify(mashirPromptPayload(pendingPayload), null, 2))}</pre></details>`
        + `<p class="bm-note">${escapeHtml(t('bm_preview_note'))}</p>`
        + `<div class="bm-row">`
        // Batch 24 K3: shak par pehla button tasdeeq ka hai, ack ke
        // baad lafz badal jata hai — dono dafa wohi button nahi.
        + `<button type="button" class="primary-button btn-sm" data-bm-action="confirm-send" ${busy ? 'disabled' : ''}>${escapeHtml(busy ? t('bm_sending')
          : previewSuspect && !questionSuspectAck ? t('bm_send_check_warning')
            : previewSuspect && questionSuspectAck ? t('bm_send_suspect_ack')
              : t('bm_send'))}</button>`
        + `<button type="button" class="secondary-button btn-sm" data-bm-action="cancel-send" ${busy ? 'disabled' : ''}>${escapeHtml(t('bm_cancel'))}</button>`
        + `</div></div>`
      : '';

    card.innerHTML = `<h3 class="bm-title">${escapeHtml(t('bm_title'))}</h3>`
      + `<p class="bm-note" dir="auto">${escapeHtml(bmText('bm_subtitle_short'))}</p>`
      + `<p class="bm-note" dir="auto">${escapeHtml(bmText('bm_limits_short'))}</p>`
      + keyBlock
      + (dailyDue && !pendingPayload ? `<p class="bm-daily">${escapeHtml(t('bm_daily_ready'))}</p>` : '')
      + `<div class="bm-row"><button type="button" class="primary-button btn-sm" data-bm-action="get-advice" ${busy ? 'disabled' : ''}>${escapeHtml(t('bm_get_advice'))}</button></div>`
      + previewBlock
      + (message ? `<p class="bm-message" role="status" dir="auto">${escapeHtml(message)}</p>` : '')
      + (lastFailure && !busy
        ? `<div class="bm-row"><button type="button" class="primary-button btn-sm" data-bm-action="retry-advice">${escapeHtml(bmText('bm_retry'))}</button></div>`
        : '')
      + adviceBlock
      + `<p class="bm-note">${escapeHtml(t('bm_offline_note'))}</p>`
      + `<h4 class="bm-subtitle">${escapeHtml(t('bm_chart_title'))}</h4>`
      + `<div id="bmChart">${renderMashirChartHtml(aggregateChart())}</div>`
      + `<h4 class="bm-subtitle">${escapeHtml(t('bm_roadmap_title'))}</h4>`
      + roadmapBlock
      + `<h4 class="bm-subtitle">${escapeHtml(t('bm_question_title'))}</h4>`
      + `<p class="bm-warn">${escapeHtml(t('bm_question_warn'))}</p>`
      // Batch 24 K6: busy mein chip/Ask band — jawab aanay tak naya
      // preview puranay bheje payload ki jagah nahi le sakta.
      + `<div class="bm-chips">${CHIP_KEYS.map((chipKey) =>
          `<button type="button" class="secondary-button btn-sm bm-chip" data-bm-chip="${chipKey}" ${busy ? 'disabled' : ''}>${escapeHtml(t(chipKey))}</button>`).join('')}</div>`
      + `<div class="bm-row">`
      + `<input id="bmQuestionInput" class="bm-input" type="text" maxlength="500" placeholder="${escapeHtml(t('bm_question_placeholder'))}" value="${escapeHtml(preserve.questionInput ?? '')}">`
      + `<button type="button" class="primary-button btn-sm" data-bm-action="ask" ${busy ? 'disabled' : ''}>${escapeHtml(t('bm_question_ask'))}</button>`
      + `</div>`
      + `<p class="bm-disclaimer">${escapeHtml(t('bm_disclaimer'))}</p>`;
  }

  function preserveInputs() {
    // Sirf sawal preserve hota hai; key kabhi nahi (DOM value mein
    // wapas likhna mana hai — render par key input khaali rehta hai).
    return {
      questionInput: doc.getElementById('bmQuestionInput')?.value ?? ''
    };
  }

  function startPreview(question) {
    if (isBlocked()) { render(); return; }
    // Batch 24 K6: busy mein naya preview nahi banta.
    if (busy) return;
    if (typeof question === 'string' && question.trim()) {
      const guard = guardMashirQuestion(question);
      if (!guard.ok) {
        pendingPayload = null;
        questionSuspectAck = false;
        questionSuspectAckAt = null;
        message = guard.reason === 'cnic' ? t('bm_guard_cnic') : t('bm_guard_phone');
        clearQuestionInput();
        render({ questionInput: '' });
        return;
      }
    }
    if (getGeminiKeys(storage).length === 0) {
      message = t('bm_error_no_key');
      render(preserveInputs());
      return;
    }
    pendingPayload = aggregate(question);
    lastQuestion = question;
    lastFailure = null;
    questionSuspectAck = false;
    questionSuspectAckAt = null;
    // Naam/pata/raqam shak: preview warning ke saath dobara dikhta
    // hai, pehla confirm sirf tasdeeq hoga (confirmSend mein).
    message = Array.isArray(pendingPayload.questionWarnings)
      && pendingPayload.questionWarnings.length ? t('bm_guard_suspect') : '';
    render(preserveInputs());
  }

  function sendErrorMessage(result) {
    // Batch 27: adhoora/blocked jawab alag salees paighaam — kuch
    // save nahi hua, roadmap nahi badla, dobara try karein.
    // Chief hukm 2026-12-30: khaali jawab aur validation drop ki
    // wajah bhi saaf — key theek honay par bhi mashwara kyun nahi
    // aaya, ye likha aata hai, khaam generic paighaam nahi.
    if (result.error === 'truncated') return t('bm_error_truncated');
    if (result.error === 'blocked') return t('bm_error_blocked');
    if (result.error === 'empty') return bmText('bm_error_empty');
    if (result.error === 'validation-number') return bmText('bm_error_validation_number');
    if (result.error === 'validation-privacy') return bmText('bm_error_validation_privacy');
    if (result.error === 'validation-hukm') return bmText('bm_error_validation_hukm');
    if (result.error === 'validation-language') return bmText('bm_error_validation_language');
    if (result.error === 'no-keys') return t('bm_error_no_key');
    if (result.error === 'network') return t('bm_error_network');
    if (result.error === 'timeout') return t('bm_error_timeout');
    if (result.error === 'all-exhausted' && result.reason === 'invalid') return t('bm_key_invalid');
    if (result.error === 'all-exhausted' && result.reason === 'quota') {
      return Number.isFinite(result.cooldownUntil)
        ? `${t('bm_error_quota')} ${t('bm_key_cooldown', null, { date: formatMashirCooldownDate(result.cooldownUntil) })}`
        : t('bm_error_quota');
    }
    return t('bm_error_generic');
  }

  async function confirmSend(eventTime = null) {
    if (isBlocked()) { render(); return; }
    if (!pendingPayload || busy) return;
    // Batch 24 K6: bheja payload alag bandha variable hai — busy ke
    // dauraan tick/edit/refresh pendingPayload band kar de to bhi
    // jawab isi bheje payload ke numberon par parkha jata hai.
    const sentPayload = pendingPayload;
    // Bhejnay se pehle ek hi guard dobara: sawal/roadmap/purana
    // mashwara — preview ke baad kuch badla ho to number bahar na jaye.
    const payloadGuard = guardMashirPayload(sentPayload);
    if (!payloadGuard.ok) {
      pendingPayload = null;
      questionSuspectAck = false;
      questionSuspectAckAt = null;
      message = payloadGuard.reason === 'cnic' ? t('bm_guard_cnic') : t('bm_guard_phone');
      render(preserveInputs());
      return;
    }
    // Shak wala sawal dobara preview par hai: pehla confirm warning
    // ki tasdeeq hai, bhejna doosray confirm par hoga.
    const suspect = (Array.isArray(sentPayload.questionWarnings)
      && sentPayload.questionWarnings.length > 0)
      || (typeof sentPayload.question === 'string'
        && mashirQuestionWarnings(sentPayload.question).length > 0);
    if (suspect && !questionSuspectAck) {
      questionSuspectAck = true;
      questionSuspectAckAt = Number.isFinite(eventTime) ? eventTime : null;
      message = t('bm_guard_suspect_confirm');
      render(preserveInputs());
      return;
    }
    // Batch 24 K3: ack ke foran baad wala tap double-tap hai, nahi
    // chalta — Chief badla hua button parh kar phir bhejein. Asal
    // click ke timeStamp par rok hai; baghair timestamp wala
    // programmatic event is se bahar hai.
    if (suspect && questionSuspectAck
        && Number.isFinite(eventTime) && Number.isFinite(questionSuspectAckAt)
        && eventTime - questionSuspectAckAt < MASHIR_SUSPECT_ACK_DELAY_MS) {
      message = t('bm_send_wait');
      render(preserveInputs());
      return;
    }
    busy = true;
    staleDuringSend = false;
    let sentQuestionCleared = false;
    render(preserveInputs());
    try {
      // Batch 31: provider throw bhi nakami hai, khaamoshi nahi —
      // wajah ka paighaam aur retry button aata hai, kuch save
      // nahi hota. Throw ki tafseel screen par nahi aati.
      let result;
      try {
        result = await provider.ask(buildMashirPrompt(sentPayload));
      } catch {
        result = { ok: false, error: 'error' };
      }
      if (isBlocked()) {
        // Jawab aanay tak mode collector ho gaya: mashwara save nahi,
        // card owner-only render hoga (finally mein).
        pendingPayload = null;
        questionSuspectAck = false;
        questionSuspectAckAt = null;
        message = '';
        return;
      }
      if (!result.ok) {
        lastFailure = result.error ?? 'error';
        // Busy ke dauraan preview band ho chuka ho to purana preview
        // retry ke liye nahi bachta — wajah saath likhi hai (K2).
        message = staleDuringSend
          ? `${sendErrorMessage(result)} ${t('bm_preview_stale')}`
          : sendErrorMessage(result);
        if (staleDuringSend) {
          pendingPayload = null;
          questionSuspectAck = false;
          questionSuspectAckAt = null;
        }
        return;
      }
      // Jawab validation save se pehle, bheje payload ke numberon par
      // (bandha sentPayload, K6): ghara number/phone/naam/hukm wali
      // satar save nahi hoti.
      const advice = parseMashirAdvice(result.text, sentPayload);
      if (!advice.mashwara) {
        // Batch 27: adhoora JSON bhi yahin rukta hai — save bilkul
        // nahi, roadmap nahi badalta, paighaam wajah ke saath saaf.
        // Chief hukm 2026-12-30: validation drop (ghara number/
        // naam/hukm) ki wajah alag likhi aati hai aur dobara
        // koshish ka button naya preview kholta hai — khaamoshi
        // se drop nahi, purana preview band hi rehta hai.
        const reason = mashirAdviceFailureReason(advice) ?? advice.error ?? 'empty';
        lastFailure = reason;
        pendingPayload = null;
        questionSuspectAck = false;
        questionSuspectAckAt = null;
        message = sendErrorMessage({ error: reason });
        return;
      }
      lastFailure = null;
      // Batch 24 K7: kamyab send par bheja sawal screen se khaali —
      // purana sawal aglay preview mein ghalti se nahi jata.
      clearQuestionInput();
      sentQuestionCleared = true;
      const savedAdvice = saveMashirAdvice(advice, storage);
      const warnings = [];
      if (advice.dropped && advice.dropped.length) warnings.push(t('bm_advice_cleaned'));
      if (!savedAdvice || savedAdvice.saved !== true) {
        // Mashwara screen par warning ke saath, save ka daawa nahi.
        unsavedAdvice = savedAdvice
          ? { date: savedAdvice.date, mashwara: savedAdvice.mashwara, qadam: savedAdvice.qadam, number: savedAdvice.number }
          : null;
        warnings.push(t('bm_storage_advice_not_saved'));
      } else {
        unsavedAdvice = null;
      }
      if (advice.steps.length || advice.stepsDropped > 0 || !loadMashirRoadmap(storage).length) {
        // Batch 24 K4: cap par reh gaye ya hifazat par rokay gaye
        // naye step ki gintee saaf dikhti hai, khamoshi se ghayab nahi.
        // Rokay gaye step parse par bhi girtay hain (stepsDropped) aur
        // merge par bhi (droppedUnsafe) — dono gintee judti hai.
        const merged = mergeMashirRoadmapStepsDetailed(
          loadMashirRoadmap(storage), advice.steps);
        const roadmapResult = saveMashirRoadmap(merged.steps, storage);
        if (!roadmapResult.saved) warnings.push(t('bm_storage_roadmap_not_saved'));
        if (merged.droppedCap > 0) {
          warnings.push(t('bm_roadmap_cap_full', null, { count: merged.droppedCap }));
        }
        const heldSteps = merged.droppedUnsafe + (advice.stepsDropped ?? 0);
        if (heldSteps > 0) {
          warnings.push(t('bm_roadmap_steps_held', null, { count: heldSteps }));
        }
        // Roadmap phir bhi khaali ho to wajah saaf — khaali roadmap
        // khaamoshi se nahi rehta.
        if (!merged.steps.length) warnings.push(bmText('bm_roadmap_empty_after_advice'));
      }
      pendingPayload = null;
      questionSuspectAck = false;
      questionSuspectAckAt = null;
      message = warnings.join(' ');
    } finally {
      busy = false;
      staleDuringSend = false;
      render(sentQuestionCleared ? { questionInput: '' } : preserveInputs());
    }
  }

  async function onAction(action, eventTime = null) {
    // Collector guard har action par — DOM mein purana button reh bhi
    // jaye to save/test/delete/send kuch nahi chalta, card saaf hota hai.
    if (isBlocked()) { render(); return; }
    // Batch 24 K6: busy mein Ask/get-advice/key/cancel/clear kuch
    // nahi chalta (button band bhi hain, ye doosri hifazat hai) —
    // sirf confirm-send apna busy guard khud dekhta hai.
    if (busy && action !== 'confirm-send') return;
    if (action === 'save-key') {
      const input = doc.getElementById('bmKeyInput');
      // Batch 27: paste ki hui key ke andar ka whitespace saaf —
      // asal key mein whitespace hota hi nahi.
      const value = String(input?.value ?? '').replace(/\s+/g, '');
      if (input) input.value = ''; // type ki hui key DOM mein na rahe
      if (!value) { message = t('bm_key_empty'); render(preserveInputs()); return; }
      if (value.length < 10) { message = t('bm_key_short'); render(preserveInputs()); return; }
      const result = addGeminiKey('Business Khooji', value, storage);
      if (!result.ok) {
        // Storage fail par key save nahi hui aur test bhi nahi chalta;
        // paighaam mein key ki value kabhi nahi aati.
        message = result.error === 'storage' ? t('bm_storage_key_save_failed')
          : result.error === 'duplicate' ? t('bm_key_saved', null, { masked: maskGeminiKey(value) })
            : result.error === 'limit' ? t('bm_key_limit')
              : t('bm_key_short');
        render(preserveInputs());
        return;
      }
      message = t('bm_key_saved', null, { masked: maskGeminiKey(result.entry.key) });
      render();
      // Music Downloader ki tarah: save ke saath test bhi, taake Chief ko
      // foran pata chale key chalti hai ya nahi.
      await onAction('test-key');
    } else if (action === 'test-key') {
      const key = currentKey();
      if (!key || busy) return;
      busy = true;
      render(preserveInputs());
      try {
        // Batch 27: test asal model par — models-list test model ka
        // quota khatam honay par bhi "key theek" keh deta tha.
        const result = await testGeminiKey(key.key, fetchFn, { model: 'gemini-2.5-flash' });
        const recorded = recordKeyTest(key.id, result, storage);
        if (isBlocked()) { message = ''; return; }
        message = result.status === 'ok' ? t('bm_key_works')
          : result.status === 'quota'
            ? (Number.isFinite(result.cooldownUntil)
              ? `${t('bm_key_quota')} ${t('bm_key_cooldown', null, { date: formatMashirCooldownDate(result.cooldownUntil) })}`
              : t('bm_key_quota'))
            : result.status === 'network' ? t('bm_key_network')
              : result.status === 'timeout' ? t('bm_error_timeout')
                : result.status === 'invalid' ? t('bm_key_invalid')
                  : t('bm_error_generic');
        if (!recorded) message = `${message} ${t('bm_storage_not_saved')}`;
      } finally {
        busy = false;
        render(preserveInputs());
      }
    } else if (action === 'delete-key') {
      const key = currentKey();
      if (key && !removeGeminiKey(key.id, storage)) {
        // Delete nahi hui to wahi sach dikhayein, preview bhi rehta hai.
        message = t('bm_storage_key_delete_failed');
        render(preserveInputs());
        return;
      }
      pendingPayload = null;
      questionSuspectAck = false;
      questionSuspectAckAt = null;
      message = t('bm_key_deleted');
      render();
    } else if (action === 'delete-all-keys') {
      if (removeAllGeminiKeys(storage) < 0) {
        message = t('bm_storage_key_delete_failed');
        render(preserveInputs());
        return;
      }
      pendingPayload = null;
      questionSuspectAck = false;
      questionSuspectAckAt = null;
      message = t('bm_keys_deleted_all');
      render();
    } else if (action === 'get-advice') {
      startPreview(undefined);
    } else if (action === 'ask') {
      const question = String(doc.getElementById('bmQuestionInput')?.value ?? '').trim();
      if (!question) return;
      const guard = guardMashirQuestion(question);
      if (!guard.ok) {
        pendingPayload = null;
        questionSuspectAck = false;
        questionSuspectAckAt = null;
        message = guard.reason === 'cnic' ? t('bm_guard_cnic') : t('bm_guard_phone');
        clearQuestionInput();
        render({ questionInput: '' });
        return;
      }
      startPreview(question);
    } else if (action === 'retry-advice') {
      // Dobara koshish: preview maujood ho to wohi confirm raasta,
      // warna aakhri sawal par naya preview — bhejna hamesha
      // Chief ke confirm se hoga, khudkaar send kabhi nahi.
      lastFailure = null;
      if (pendingPayload) await confirmSend(eventTime);
      else startPreview(lastQuestion);
    } else if (action === 'confirm-send') {
      await confirmSend(eventTime);
    } else if (action === 'cancel-send') {
      lastFailure = null;
      pendingPayload = null;
      questionSuspectAck = false;
      questionSuspectAckAt = null;
      message = '';
      render(preserveInputs());
    } else if (action === 'clear-done-steps') {
      // Batch 24 K4: ho gaye step sirf Chief ke haath se, do-confirm
      // par saaf hotay hain — pehla tap gintee dikhata hai, foran
      // double-tap nahi chalta, pending kabhi nahi hat-tay.
      const roadmap = loadMashirRoadmap(storage);
      const doneCount = roadmap.filter((step) => step.done).length;
      if (doneCount === 0) { clearDoneArmed = false; clearDoneArmedAt = null; return; }
      if (!clearDoneArmed) {
        clearDoneArmed = true;
        clearDoneArmedAt = Number.isFinite(eventTime) ? eventTime : null;
        message = t('bm_roadmap_clear_done_warn', null, { count: doneCount });
        render(preserveInputs());
        return;
      }
      if (Number.isFinite(eventTime) && Number.isFinite(clearDoneArmedAt)
          && eventTime - clearDoneArmedAt < MASHIR_SUSPECT_ACK_DELAY_MS) {
        message = t('bm_send_wait');
        render(preserveInputs());
        return;
      }
      const cleared = clearMashirDoneRoadmapSteps(roadmap);
      const saved = saveMashirRoadmap(cleared.steps, storage);
      clearDoneArmed = false;
      clearDoneArmedAt = null;
      if (!saved.saved) {
        message = t('bm_storage_roadmap_not_saved');
        render(preserveInputs());
        return;
      }
      // Roadmap badal gaya: purana preview bhi band (K2).
      const stale = invalidatePreview();
      message = t('bm_roadmap_done_cleared', null, { count: cleared.cleared })
        + (stale ? ` ${t('bm_preview_stale')}` : '');
      render(preserveInputs());
    }
  }

  card.addEventListener('click', (e) => {
    if (isBlocked()) { render(); return; }
    const target = e.target && typeof e.target.closest === 'function' ? e.target : null;
    if (!target) return;
    const chip = target.closest('[data-bm-chip]');
    if (chip) {
      // Batch 24 K6: busy mein chip band hai.
      if (busy) return;
      const question = t(chip.getAttribute('data-bm-chip'));
      const input = doc.getElementById('bmQuestionInput');
      if (input) input.value = question;
      startPreview(question);
      return;
    }
    const button = target.closest('[data-bm-action]');
    if (!button) return;
    void onAction(button.getAttribute('data-bm-action'),
      Number.isFinite(e.timeStamp) ? e.timeStamp : null);
  });

  card.addEventListener('change', (e) => {
    if (isBlocked()) { render(); return; }
    const target = e.target;
    if (!target || typeof target.getAttribute !== 'function') return;
    const index = target.getAttribute('data-bm-step');
    if (index === null || index === undefined) return;
    // Tick Chief khud karta hai; agli dafa payload mein done/pending jata hai.
    const roadmapResult = saveMashirRoadmap(
      toggleMashirRoadmapStep(loadMashirRoadmap(storage), Number(index)), storage);
    clearDoneArmed = false;
    clearDoneArmedAt = null;
    // Batch 24 K2: tick ke baad purana preview band — roadmap badal
    // gaya hai, purana done/pending bhejna ghalat hoga. Naya preview
    // mangta hai; storage fail ho to woh warning bhi saath hai.
    const stale = invalidatePreview();
    message = roadmapResult.saved
      ? (stale ? t('bm_preview_stale') : '')
      : t('bm_storage_roadmap_not_saved') + (stale ? ` ${t('bm_preview_stale')}` : '');
    render(preserveInputs());
  });

  // Batch 24 K2: preview banay ke baad sawal edit ho to purana
  // preview band — edit kiya sawal nahi, purana sawal ja raha hota.
  // Sirf pehli edit par re-render hota hai (preview band hotay hi),
  // focus aur caret wapas wahin rakha jata hai.
  card.addEventListener('input', (e) => {
    if (isBlocked()) { render(); return; }
    const target = e.target;
    if (!target || target.id !== 'bmQuestionInput') return;
    if (!pendingPayload) return;
    const typed = String(target.value ?? '');
    const caret = Number.isInteger(target.selectionStart) ? target.selectionStart : null;
    invalidatePreview();
    render({ questionInput: typed });
    const input = doc.getElementById('bmQuestionInput');
    if (input && typeof input.focus === 'function') {
      input.focus();
      if (caret !== null && typeof input.setSelectionRange === 'function') {
        try { input.setSelectionRange(caret, caret); } catch { /* caret na lage to bhi theek */ }
      }
    }
  });

  if (typeof globalThis !== 'undefined' && typeof globalThis.addEventListener === 'function'
      && options.listenLanguage !== false) {
    globalThis.addEventListener('shahdara:language-change', () => render(preserveInputs()));
  }

  // Mode switch par re-render (inhi files se mumkin hook): app.js abhi
  // mode-change event nahi bhejta, is liye teen raastay —
  // 1) 'shahdara:operator-mode-change' event jab coordinator app.js se
  //    dispatch karay (report mein likha hai),
  // 2) document click capture: mode badalnay ke baad pehli click par,
  //    kisi action se pehle, card saaf/owner-only ho jata hai,
  // 3) header mode toggle button par MutationObserver: switch par us
  //    ka text badalta hai, foran re-render.
  // Har haal mein onAction/confirmSend ka isBlocked guard asal hifazat
  // hai; ye hook sirf purana DOM collector ke saamnay rehnay nahi deta.
  function syncBlockedState() {
    const blocked = isBlocked();
    if (blocked !== lastBlocked) render(preserveInputs());
    else if (blocked && pendingPayload) render();
  }
  if (options.listenMode !== false) {
    if (typeof globalThis !== 'undefined' && typeof globalThis.addEventListener === 'function') {
      globalThis.addEventListener('shahdara:operator-mode-change', syncBlockedState);
    }
    if (doc && typeof doc.addEventListener === 'function') {
      doc.addEventListener('click', syncBlockedState, true);
    }
    const toggle = typeof doc.getElementById === 'function'
      ? doc.getElementById('operatorModeToggleBtn') : null;
    if (toggle && typeof MutationObserver !== 'undefined') {
      try {
        const observer = new MutationObserver(syncBlockedState);
        observer.observe(toggle, { childList: true, characterData: true, subtree: true });
      } catch { /* observer na chale to click-capture + guard maujood hain */ }
    }
  }

  render();

  return {
    render: () => render(preserveInputs()),
    // Dashboard har save par totals deta hai; sirf chart taaza hota hai,
    // likha hua sawal/key kabhi nahi urta. Batch 24 K2: preview khula
    // ho to refresh par woh band ho jata hai — number badal gaye hain,
    // purana preview bhejna ghalat hoga; naya preview mangta hai.
    refreshData(totals) {
      if (totals && typeof totals === 'object') dashboardTotals = totals;
      const blocked = isBlocked();
      if (blocked || blocked !== lastBlocked) {
        // Collector mein chart/preview saaf; owner wapas aaye to poora
        // card dobara — purana chart collector ko kabhi nahi dikhta.
        render(preserveInputs());
        return;
      }
      if (invalidatePreview()) {
        render(preserveInputs());
        return;
      }
      const chartEl = doc.getElementById('bmChart');
      if (chartEl) chartEl.innerHTML = renderMashirChartHtml(aggregateChart());
    },
    _pendingPayload: () => pendingPayload
  };
}
