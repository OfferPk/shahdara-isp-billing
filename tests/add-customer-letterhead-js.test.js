/**
 * add-customer-letterhead-js.test.js — Add Customer letterhead/print
 * JS batch (20 fixes). Pattern-fake data only.
 * Audit: Urdu-digit months/dates/amounts, duplicate customer/payment
 * rows, archived variants, print totals/escape/forge guards, dialog
 * double-open/double-print guards.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLetterheadStatement,
  generateLetterheadPrintHtml,
  letterheadMonthsInRange,
  shiftLetterheadMonth,
  setupLetterheadDialog,
  escapeHtml
} from '../business-letterhead-print.js';

const REF = new Date('2026-11-05T12:00:00Z');
const cust = (o = {}) => ({
  id: 'syn-1', name: 'Synthetic One', addedOn: '2026-07-15',
  archived: false, archivedAt: null, bills: [], ...o
});
const build = (customers, fromMonth = '2026-08', toMonth = '2026-08') =>
  buildLetterheadStatement({ customers, expenses: [] }, { fromMonth, toMonth, referenceDate: REF });
const voidCust = (amount, date, id = 'p1') => cust({
  bills: [{ month: '2026-08', payments: [{ id, amount, date, voided: true }] }]
});

test('1 Urdu-digit / spaced / ZWSP months normalize in range, shift and statement', () => {
  assert.deepEqual(letterheadMonthsInRange('۲۰۲۶-۰۸', '۲۰۲۶-۱۰'), ['2026-08', '2026-09', '2026-10']);
  assert.deepEqual(letterheadMonthsInRange(' 2026-08 ', '2026\u200b-09'), ['2026-08', '2026-09']);
  assert.equal(shiftLetterheadMonth('۲۰۲۶-۰۸', 1), '2026-09');
  const st = build([cust()], '۲۰۲۶-۰۸', '۲۰۲۶-۰۸');
  assert.equal(st.fromMonth, '2026-08');
  assert.equal(st.toMonth, '2026-08');
});

test('2 year 0000 refused, shift never emits NaN or 5-digit years', () => {
  assert.throws(() => letterheadMonthsInRange('0000-01', '0000-03'), /valid From and To month/);
  assert.equal(shiftLetterheadMonth('9999-12', 1), '');
  assert.equal(shiftLetterheadMonth('2026-08', 100000), '');
});

test('3 shift delta is a plain integer only (Urdu digits ok, bool/hex/frac/garbage refused)', () => {
  assert.equal(shiftLetterheadMonth('2026-08', '۲'), '2026-10');
  assert.equal(shiftLetterheadMonth('2026-08', '-1'), '2026-07');
  assert.equal(shiftLetterheadMonth('2026-08', 'abc'), '');
  assert.equal(shiftLetterheadMonth('2026-08', true), '');
  assert.equal(shiftLetterheadMonth('2026-08', '0x2'), '');
  assert.equal(shiftLetterheadMonth('2026-08', 1.5), '');
  assert.equal(shiftLetterheadMonth('2026-08', '1e1'), '');
});

test('4 voided amount accepts Urdu digits, commas and Rs prefix (paisa rounds)', () => {
  assert.equal(build([voidCust('۱۵۰۰', '2026-08-10')]).rows[0].voidedExcluded, 1500);
  assert.equal(build([voidCust('1,500', '2026-08-10')]).rows[0].voidedExcluded, 1500);
  assert.equal(build([voidCust('Rs 1500.555', '2026-08-10')]).rows[0].voidedExcluded, 1500.56);
});

test('5 voided amount rejects bool/hex/exp/array and negative rows', () => {
  for (const bad of [true, '0x10', '1e3', [1500], -500, '=SUM(A1)']) {
    assert.equal(build([voidCust(bad, '2026-08-10')]).rows[0].voidedExcluded, 0, String(bad));
  }
});

test('6 voided payment date accepts Urdu/non-padded/slash, rejects Feb 30 and bad time', () => {
  for (const good of ['۲۰۲۶-۰۸-۱۰', '2026-8-5', '2026/08/10']) {
    assert.equal(build([voidCust(700, good)]).rows[0].voidedExcluded, 700, good);
  }
  const feb = build([voidCust(700, '2026-02-30')], '2026-02', '2026-02');
  assert.equal(feb.rows[0].voidedExcluded, 0);
  assert.equal(build([voidCust(700, '2026-08-10T99:99')]).rows[0].voidedExcluded, 0);
});

test('7 duplicate customer id counts once for subscribers and engine income', () => {
  const paid = () => cust({
    bills: [{ month: '2026-08', dueAmount: 3000, payments: [{ id: 'p1', amount: 3000, date: '2026-08-05', method: 'Cash' }] }]
  });
  const st = build([paid(), paid(), { ...paid(), id: ' SYN-1 ' }]);
  assert.equal(st.rows[0].activeSubscribers, 1);
  assert.equal(st.rows[0].grossCollections, 3000);
  // Numeric id and its string form are the same customer; id-less rows stay separate.
  assert.equal(build([cust({ id: 7 }), cust({ id: '7' })]).rows[0].activeSubscribers, 1);
  assert.equal(build([cust({ id: null }), cust({ id: '' })]).rows[0].activeSubscribers, 2);
});

test('8 duplicate voided payment id is excluded once, not twice', () => {
  const c = cust({
    bills: [{
      month: '2026-08',
      payments: [
        { id: 'p1', amount: 700, date: '2026-08-10', voided: true },
        { id: ' P1 ', amount: 700, date: '2026-08-11', voided: true }
      ]
    }]
  });
  assert.equal(build([c]).rows[0].voidedExcluded, 700);
});

test('9 null / non-object customer rows never crash the statement', () => {
  const st = build([null, 'junk', 42, cust()]);
  assert.equal(st.rows[0].activeSubscribers, 1);
  assert.equal(st.limits.undatedCustomers, 0);
});

test('10 archived flag variants (true string / 1 / yes) stop the subscriber count', () => {
  for (const flag of ['true', 1, ' Yes ']) {
    const st = build([cust({ archived: flag, archivedAt: '2026-08-15' })]);
    assert.equal(st.rows[0].activeSubscribers, 0, String(flag));
  }
  const alive = build([cust({ archived: 'false', archivedAt: '2026-08-15' })]);
  assert.equal(alive.rows[0].activeSubscribers, 1);
});

test('11 archivedAt accepts Urdu/non-padded dates; Feb 30 surfaces as archivedUndated', () => {
  const urdu = build([cust({ archived: true, archivedAt: '۲۰۲۶-۰۸-۱۵' })], '2026-07', '2026-08');
  assert.deepEqual(urdu.rows.map((r) => r.activeSubscribers), [1, 0]);
  assert.equal(urdu.limits.archivedUndated, 0);
  const plain = build([cust({ archived: true, archivedAt: '2026-8-5' })], '2026-07', '2026-08');
  assert.deepEqual(plain.rows.map((r) => r.activeSubscribers), [1, 0]);
  const bad = build([cust({ archived: true, archivedAt: '2026-02-30' })]);
  assert.equal(bad.limits.archivedUndated, 1);
});

test('12 print rows sanitize subscribers, label and amounts (no undefined / Not set / formula)', () => {
  const st = build([cust()]);
  const html = generateLetterheadPrintHtml({
    statement: {
      ...st,
      rows: [{ ...st.rows[0], activeSubscribers: undefined, monthLabel: undefined, grossCollections: '=SUM(A1)', operatingExpenses: '۱,۵۰۰', netProfit: -1500 }]
    },
    generatedDate: '2026-11-05'
  });
  assert.ok(!html.includes('undefined'));
  assert.ok(!html.includes('Not set'));
  assert.ok(html.includes('PKR 1,500'));
  assert.ok(html.includes('2026-08'));
});

test('13 print totals are recomputed from the printed rows, never trusted blindly', () => {
  const st = build([cust()], '2026-08', '2026-09');
  const rows = st.rows.map((r, i) => ({ ...r, grossCollections: i ? 2000 : 1000, operatingExpenses: 500, netProfit: i ? 1500 : 500, activeSubscribers: i ? 3 : 2 }));
  const html = generateLetterheadPrintHtml({
    statement: { ...st, rows, totals: { grossCollections: 999999, operatingExpenses: 0, netProfit: 999999, activeSubscribersEnd: 99 } },
    generatedDate: '2026-11-05'
  });
  assert.ok(!html.includes('999,999'));
  assert.ok(html.includes('PKR 3,000'));
  assert.ok(html.includes('PKR 2,000'));
  assert.ok(!html.includes('>99<'));
});

test('14 print dedupes duplicate month rows and sorts by month', () => {
  const st = build([cust()], '2026-08', '2026-09');
  const html = generateLetterheadPrintHtml({
    statement: { ...st, rows: [st.rows[1], st.rows[0], st.rows[0]] },
    generatedDate: '2026-11-05'
  });
  assert.equal((html.match(/month-key">2026-08</g) || []).length, 1);
  assert.ok(html.indexOf('month-key">2026-08') < html.indexOf('month-key">2026-09'));
});

test('15 partner sign-off blocks dedupe, drop blanks and clean newline/bidi forgeries', () => {
  const st = build([cust()]);
  const html = generateLetterheadPrintHtml({
    statement: { ...st, partners: ['Nasir', ' nasir ', '', null, 'Aqib\nFAKE TOTAL', 'B\u202eidi'] },
    generatedDate: '2026-11-05'
  });
  assert.equal((html.match(/class="sig"/g) || []).length, 4); // prepared + Nasir + Aqib + Bidi
  assert.ok(!html.includes('FAKE TOTAL\n') && !html.includes('\nFAKE'));
  assert.ok(!html.includes('\u202e'));
});

test('16 generated date must be a real date (Urdu digits ok, forge/bad date becomes dash)', () => {
  const st = build([cust()]);
  const forge = generateLetterheadPrintHtml({ statement: st, generatedDate: '2026-08-01\nTOTAL PKR 999999' });
  assert.ok(!forge.includes('TOTAL PKR 999999'));
  const bad = generateLetterheadPrintHtml({ statement: st, generatedDate: '2026-02-30' });
  assert.ok(!bad.includes('2026-02-30'));
  const urdu = generateLetterheadPrintHtml({ statement: st, generatedDate: '۲۰۲۶-۱۱-۰۵' });
  assert.ok(urdu.includes('2026-11-05'));
});

test('17 Urdu print sheet carries lang/dir, English sheet too', () => {
  const st = build([cust()]);
  assert.ok(generateLetterheadPrintHtml({ statement: st, lang: 'ur' }).includes('<html lang="ur" dir="rtl">'));
  assert.ok(generateLetterheadPrintHtml({ statement: st, lang: 'en' }).includes('<html lang="en" dir="ltr">'));
});

test('18 escapeHtml strips bidi override/isolate controls', () => {
  assert.equal(escapeHtml('a\u202eevil\u2066x\u2069'), 'aevilx');
  assert.equal(escapeHtml('<b>&"\''), '&lt;b&gt;&amp;&quot;&#39;');
});

function fakeDom() {
  const els = {};
  const mk = (id) => (els[id] = {
    id, value: '', textContent: '', hidden: true, open: false, handlers: {},
    addEventListener(ev, fn) { this.handlers[ev] = fn; },
    showModal() { if (this.open) throw new Error('InvalidStateError'); this.open = true; this.hidden = false; },
    close() { this.open = false; this.hidden = true; }
  });
  ['letterheadDialog', 'letterheadOpenBtn', 'letterheadCloseBtn', 'letterheadCloseBtn2',
   'letterheadFromMonth', 'letterheadToMonth', 'letterheadPreview', 'letterheadPrintBtn'].forEach(mk);
  return els;
}

test('19 dialog open/close are idempotent (double open never throws)', () => {
  const els = fakeDom();
  const prevDoc = globalThis.document;
  globalThis.document = { getElementById: (id) => els[id] || null };
  try {
    const ctl = setupLetterheadDialog(() => ({ customers: [cust()], expenses: [] }));
    ctl.open('2026-08', '2026-08');
    ctl.open('2026-08', '2026-08');
    els.letterheadOpenBtn.handlers.click();
    assert.equal(els.letterheadDialog.open, true);
    ctl.close();
    ctl.close();
    assert.equal(els.letterheadDialog.open, false);
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
  }
});

test('20 dialog double-tap print opens exactly one print window', () => {
  const els = fakeDom();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  let opened = 0;
  globalThis.document = { getElementById: (id) => els[id] || null };
  globalThis.window = {
    open: () => {
      opened += 1;
      return { document: { write() {}, close() {} }, focus() {}, print() {} };
    }
  };
  try {
    const ctl = setupLetterheadDialog(() => ({ customers: [cust()], expenses: [] }));
    ctl.open('2026-08', '2026-08');
    els.letterheadPrintBtn.handlers.click();
    els.letterheadPrintBtn.handlers.click();
    assert.equal(opened, 1);
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
    if (prevWin === undefined) delete globalThis.window; else globalThis.window = prevWin;
  }
});
