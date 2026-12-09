import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseTranscript,
  voiceSaveDecision,
  parseNumberWordRun,
  pakistanToday,
  pakistanCurrentMonth,
  transliterateUrduToLatin,
  urduFormOfName,
  consonantSkeleton,
  VOICE_MIN_AMOUNT,
  VOICE_MAX_AMOUNT,
} from '../voice-parse.js';

// Pattern-fake data only — never real customer names.
const ROSTER = [
  { id: 'c-sikandar', name: 'Sikandar', mohalla: 'Chamyaa' },
  { id: 'c-shani', name: 'Raja Shani', mohalla: 'Chamyaa' },
  { id: 'c-khan', name: 'Test Khan', mohalla: 'Gangall' },
  { id: 'c-bibi', name: 'Demo Bibi', mohalla: 'Barrian' },
  { id: 'c-hassan', name: 'Hassan', mohalla: 'Malla' },
  { id: 'c-waseem', name: 'Waseem Abbasi', mohalla: 'Thali' },
  { id: 'c-ali', name: 'Ali', mohalla: 'Malla' },
  { id: 'c-archived', name: 'Archived Raja', mohalla: 'Nakar', archived: true },
];
const NOW = new Date('2026-12-09T10:00:00+05:00');
const CTX = {
  totalDuesCents: 600000,
  openMonths: ['2026-11', '2026-12'],
  currentMonth: '2026-12',
};

function parse(text, roster = ROSTER) {
  return parseTranscript(text, roster, { now: NOW });
}

function decide(text, ctx = CTX) {
  return voiceSaveDecision(parse(text), ctx);
}

test('parser: plain Latin digit payment auto-saves', () => {
  const p = parse('Sikandar 3000 cash');
  assert.equal(p.customerId, 'c-sikandar');
  assert.equal(p.nameMatch, 'exact');
  assert.equal(p.amount, 3000);
  assert.equal(p.amountCents, 300000);
  assert.equal(p.remaining, null);
  assert.equal(p.method, 'Cash');
  assert.equal(p.date, '2026-12-09');
  assert.deepEqual(p.warnings, []);
  assert.deepEqual(decide('Sikandar 3000 cash'), { decision: 'auto', reasons: [] });
});

test('parser: amount without a method defaults to Cash', () => {
  const p = parse('Sikandar 5000');
  assert.equal(p.amount, 5000);
  assert.equal(p.method, 'Cash');
  assert.deepEqual(decide('Sikandar 5000'), { decision: 'auto', reasons: [] });
});

test('parser: commas and Rs prefix on digit figures', () => {
  assert.equal(parse('Sikandar 3,000 cash').amount, 3000);
  assert.equal(parse('Sikandar Rs 3000 cash').amount, 3000);
  assert.equal(parse('Sikandar Rs. 3,000 cash').amount, 3000);
  // Rs-prefixed figure beats an earlier bare one.
  assert.equal(parse('Sikandar 500 Rs 3000 cash').amount, 3000);
});

test('parser: amount before the name still parses', () => {
  const p = parse('3000 Sikandar cash');
  assert.equal(p.customerId, 'c-sikandar');
  assert.equal(p.amount, 3000);
});

test('parser: number words in Latin script', () => {
  assert.equal(parse('sikandar teen hazaar cash').amount, 3000);
  assert.equal(parse('Sikandar do hazaar paanch so cash').amount, 2500);
  assert.equal(parse('Sikandar paanch hazaar cash').amount, 5000);
  assert.equal(parse('Sikandar ek hazaar cash').amount, 1000);
  assert.equal(parse('Sikandar sau cash').amount, 100);
  assert.equal(parse('Sikandar pachees hazaar cash').amount, 25000);
});

test('parser: number words in Urdu script', () => {
  assert.equal(parse('تین ہزار سکندر نقد').amount, 3000);
  assert.equal(parse('سکندر دو ہزار پانچ سو نقد').amount, 2500);
  assert.equal(parse('سکندر پانچ ہزار نقد').amount, 5000);
  assert.equal(parse('سکندر پچیس ہزار نقد').amount, 25000);
});

test('parser: Urdu-script digits normalise to Latin', () => {
  assert.equal(parse('سکندر ۳۰۰۰ نقد').amount, 3000);
  assert.equal(parse('Sikandar ۳۰۰۰ cash').amount, 3000);
});

test('parser: parseNumberWordRun composes hundreds and thousands', () => {
  const tokens = (text) => text.split(' ').map((t, i) => ({ text: t, start: i, end: i + 1 }));
  assert.deepEqual(parseNumberWordRun(tokens('teen hazaar paanch so'), 0), { value: 3500, consumed: 4 });
  assert.deepEqual(parseNumberWordRun(tokens('do hazaar'), 0), { value: 2000, consumed: 2 });
  assert.deepEqual(parseNumberWordRun(tokens('ek lakh'), 0), { value: 100000, consumed: 2 });
  assert.equal(parseNumberWordRun(tokens('cash'), 0), null);
  // 'so' starts no run on its own (it is also the English word "so").
  assert.equal(parseNumberWordRun(tokens('so'), 0), null);
  assert.deepEqual(parseNumberWordRun(tokens('paanch so'), 0), { value: 500, consumed: 2 });
});

test('parser: remaining figure attaches to the nearest bakaya word', () => {
  const p = parse('Sikandar 5000 aa gaye 1000 bakaya');
  assert.equal(p.amount, 5000);
  assert.equal(p.remaining, 1000);
  assert.deepEqual(decide('Sikandar 5000 aa gaye 1000 bakaya'), { decision: 'auto', reasons: [] });
  const q = parse('Sikandar 3000 500 bakaya');
  assert.equal(q.amount, 3000);
  assert.equal(q.remaining, 500);
  const r = parse('bakaya 1000 Sikandar 5000 cash');
  assert.equal(r.amount, 5000);
  assert.equal(r.remaining, 1000);
  const s = parse('سکندر 5000 آ گئے 1000 بقایا');
  assert.equal(s.amount, 5000);
  assert.equal(s.remaining, 1000);
});

test('parser: only the remaining spoken means no amount', () => {
  const p = parse('Sikandar teen hazaar paanch so bakaya');
  assert.equal(p.amount, null);
  assert.equal(p.remaining, 3500);
  assert.deepEqual(decide('Sikandar teen hazaar paanch so bakaya').decision, 'sheet');
});

test('parser: dues cross-check mismatch goes to the sheet', () => {
  // 3000 + 500 = 3500, dues are 6000.
  assert.deepEqual(decide('Sikandar 3000 500 bakaya'), {
    decision: 'sheet', reasons: ['dues-mismatch'],
  });
  // 5000 + 7000 = 12000, dues are 6000.
  assert.deepEqual(decide('Sikandar 5000 7000 bakaya').reasons, ['dues-mismatch']);
  // 4000 + 2000 = 6000 = dues.
  assert.deepEqual(decide('Sikandar 4000 2000 bakaya'), { decision: 'auto', reasons: [] });
});

test('parser: "kuch bakaya nahi" means remaining 0', () => {
  const p = parse('Sikandar kuch bakaya nahi 5000 cash');
  assert.equal(p.amount, 5000);
  assert.equal(p.remaining, 0);
  // 5000 + 0 != 6000 dues, so the sheet (never an auto-save on mismatch).
  assert.deepEqual(decide('Sikandar kuch bakaya nahi 5000 cash').reasons, ['dues-mismatch']);
  // Exact dues + nothing left auto-saves.
  const q = parse('Sikandar kuch bakaya nahi 6000 cash');
  assert.equal(q.amount, 6000);
  assert.equal(q.remaining, 0);
  assert.deepEqual(decide('Sikandar kuch bakaya nahi 6000 cash'), { decision: 'auto', reasons: [] });
});

test('parser: method table maps to exact PAYMENT_METHODS strings', () => {
  assert.equal(parse('Sikandar 3000 jazzcash').method, 'JazzCash');
  assert.equal(parse('Sikandar 3000 easypaisa').method, 'Easypaisa');
  assert.equal(parse('Sikandar 3000 nayapay').method, 'NayaPay');
  assert.equal(parse('Sikandar 3000 raast').method, 'Raast');
  assert.equal(parse('Sikandar 3000 bank transfer').method, 'Bank Transfer');
  assert.equal(parse('Sikandar 3000 nagad').method, 'Cash');
  assert.equal(parse('Sikandar 3000 naqad').method, 'Cash');
  assert.equal(parse('Sikandar 3000 balla').method, 'Cash at Balla shop');
  assert.equal(parse('Test Khan 1500 Hassan shop').method, 'Cash at Hassan shop');
  assert.equal(parse('Test Khan 1500 hassan balla').method, 'Cash at Hassan Balla shop');
  assert.equal(parse('Test Khan 1500 waseem').method, 'Cash at Waseem Abbasi shop');
  assert.equal(parse('سکندر 3000 جاز کیش').method, 'JazzCash');
  assert.equal(parse('سکندر 3000 ایزی پیسہ').method, 'Easypaisa');
});

test('parser: bare "hassan" as a method is ambiguous', () => {
  const p = parse('Sikandar 3000 hassan');
  assert.equal(p.method, null);
  assert.equal(p.methodAmbiguous, true);
  assert.ok(p.warnings.includes('method-ambiguous-hassan'));
  assert.deepEqual(decide('Sikandar 3000 hassan').reasons, ['method-ambiguous', 'no-method']);
});

test('parser: digital methods always go to the sheet (no TID in v1)', () => {
  assert.deepEqual(decide('Raja Shani 2000 easypaisa').reasons, ['digital-needs-tid']);
  assert.deepEqual(decide('Test Khan 3000 jazzcash').reasons, ['digital-needs-tid']);
  assert.deepEqual(decide('Sikandar 3000 bank transfer').reasons, ['digital-needs-tid']);
});

test('parser: method words never steal the customer name', () => {
  assert.equal(parse('Test Khan 1500 Hassan shop').customerId, 'c-khan');
  assert.equal(parse('Hassan 3000 Hassan shop').customerId, 'c-hassan');
  assert.equal(parse('Hassan 3000 Hassan shop').method, 'Cash at Hassan shop');
  assert.equal(parse('Waseem Abbasi 3000 cash').customerId, 'c-waseem');
  assert.equal(parse('Sikandar 3000 hassan').customerId, 'c-sikandar');
});

test('parser: month words map to YYYY-MM', () => {
  assert.equal(parse('Sikandar 3000 November').month, '2026-11');
  assert.equal(parse('Sikandar 3000 نومبر').month, '2026-11');
  assert.equal(parse('Sikandar 3000 December').month, '2026-12');
  assert.equal(parse('Sikandar 3000 is mahine').month, '2026-12');
  assert.equal(parse('Sikandar 3000 is month').month, '2026-12');
  assert.equal(parse('Demo Bibi 3000 pichle mahine').month, '2026-11');
  // A month later in the year than today is last year's bill.
  assert.equal(parse('Sikandar 3000 January').month, '2026-01');
  // 'mai ne' is a person, not May.
  assert.equal(parse('Sikandar 3000 mai ne diye').month, null);
  assert.equal(parse('Sikandar 3000 May').month, '2026-05');
});

test('parser: month outside open months goes to the sheet', () => {
  // May is neither open (Nov/Dec) nor current (Dec).
  assert.deepEqual(decide('Sikandar 3000 May').reasons, ['month-not-open']);
  assert.deepEqual(decide('Sikandar 3000 November'), { decision: 'auto', reasons: [] });
});

test('parser: Urdu-script names match by skeleton', () => {
  assert.equal(parse('سکندر 3000 نقد').customerId, 'c-sikandar');
  assert.equal(parse('سکندر 3000 نقد').nameMatch, 'exact');
  assert.equal(parse('راجہ شانی 2000 نقد').customerId, 'c-shani');
  assert.equal(parse('ٹیسٹ خان 1500 نقد').customerId, 'c-khan');
});

test('parser: archived customers never match', () => {
  const p = parse('Archived Raja 3000 cash');
  assert.equal(p.customerId, null);
  assert.equal(p.nameMatch, 'archived');
  assert.ok(p.warnings.includes('name-archived'));
  assert.deepEqual(decide('Archived Raja 3000 cash').reasons, ['name-archived']);
});

test('parser: unknown name goes to the sheet with no candidates', () => {
  const p = parse('Unknown Person 3000 cash');
  assert.equal(p.customerId, null);
  assert.deepEqual(p.candidates, []);
  assert.deepEqual(decide('Unknown Person 3000 cash').reasons, ['no-name-match']);
});

test('parser: two names in one transcript give candidates, not a guess', () => {
  const p = parse('Sikandar Raja Shani 3000 cash');
  assert.equal(p.customerId, null);
  assert.ok(p.candidates.length >= 2);
  assert.ok(p.candidates.length <= 5);
  assert.ok(p.candidates.some((c) => c.id === 'c-sikandar'));
  assert.ok(p.candidates.some((c) => c.id === 'c-shani'));
});

test('parser: fuzzy name match never auto-saves', () => {
  const p = parse('Sikandar 3000 cash');
  assert.equal(p.nameMatch, 'exact');
  // One-letter slip: "Sikandar" spoken as "Sikandar" with a typo lands fuzzy.
  const fuzzy = parse('Sikandarx 3000 cash');
  assert.equal(fuzzy.customerId, 'c-sikandar');
  assert.equal(fuzzy.nameMatch, 'fuzzy');
  assert.deepEqual(decide('Sikandarx 3000 cash').reasons, ['name-fuzzy']);
});

test('parser: amount guards', () => {
  assert.equal(VOICE_MIN_AMOUNT, 1);
  assert.equal(VOICE_MAX_AMOUNT, 100000);
  // Over the cap: no usable amount.
  const over = parse('Sikandar 150000 cash');
  assert.equal(over.amount, null);
  assert.ok(over.warnings.includes('amount-out-of-range'));
  assert.deepEqual(decide('Sikandar 150000 cash').reasons, ['amount-out-of-range']);
  // Zero is not a payment.
  const zero = parse('Sikandar 0 cash');
  assert.equal(zero.amount, null);
  // A decimal drops the paisa (whole rupees only).
  const dec = parse('Sikandar 3000.50 cash');
  assert.equal(dec.amount, 3000);
  assert.ok(dec.warnings.includes('amount-decimal-dropped'));
});

test('parser: amount over dues goes to the sheet', () => {
  assert.deepEqual(decide('Sikandar 7000 cash').reasons, ['amount-exceeds-dues']);
  // Cash strictly above the PKR 10,000 large-cash threshold needs approval.
  assert.deepEqual(decide('Sikandar 10001 cash', { ...CTX, totalDuesCents: 2000000 }).reasons, ['large-cash-needs-approval']);
  // Exactly at the threshold does not need approval.
  assert.deepEqual(decide('Sikandar 10000 cash', { ...CTX, totalDuesCents: 2000000 }), { decision: 'auto', reasons: [] });
});

test('parser: no dues means no auto-save', () => {
  assert.deepEqual(decide('Sikandar 3000 cash', { ...CTX, totalDuesCents: 0 }).reasons, ['no-dues']);
  assert.deepEqual(decide('Sikandar 3000 cash', { totalDuesCents: null, openMonths: [], currentMonth: '2026-12' }).reasons, ['no-dues-info']);
});

test('parser: empty and garbage transcripts never throw', () => {
  for (const bad of ['', '   ', 'hello world', '!!!', null, undefined, 42]) {
    assert.doesNotThrow(() => parseTranscript(bad, ROSTER, { now: NOW }));
    const p = parseTranscript(bad, ROSTER, { now: NOW });
    assert.equal(p.amount, null);
    assert.equal(p.customerId, null);
    assert.equal(decide(String(bad ?? '')).decision, 'sheet');
  }
  // A bare number IS an amount (just no name) — it goes to the sheet.
  assert.equal(parse('123').amount, 123);
  assert.equal(parse('123').customerId, null);
});

test('parser: transliteration helpers', () => {
  assert.equal(transliterateUrduToLatin('سکندر'), 'skndr');
  assert.equal(transliterateUrduToLatin('محمد'), 'mhmd');
  assert.equal(urduFormOfName('Sikandar'), 'سکندر');
  assert.equal(urduFormOfName('Raja'), 'راجہ');
  // The base form writes an initial vowel as ا; the matcher also tries the
  // ع variant (Ali -> علی), because Latin cannot tell them apart.
  assert.equal(urduFormOfName('Ali'), 'الی');
  assert.equal(parse('علی 3000 نقد').customerId, 'c-ali');
  assert.equal(consonantSkeleton('sikandar'), 'skndr');
  assert.equal(consonantSkeleton('Muhammad'), 'mhmd');
});

test('parser: Pakistan date is always today, never from speech', () => {
  assert.equal(pakistanToday(new Date('2026-12-09T10:00:00+05:00')), '2026-12-09');
  assert.equal(pakistanCurrentMonth(new Date('2026-12-09T10:00:00+05:00')), '2026-12');
  const p = parse('Sikandar 3000 cash');
  assert.equal(p.date, '2026-12-09');
});
