// Chief seedha hukm 2027-01-02 11:45 + 12:04 PKT: Extra Charges /
// Extra Device category + Saad doosra number.
// Pattern-fake sirf, asal customer data nahi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  EXTRA_CHARGE_ITEMS, extraChargePriceCents, normalizeExtraChargeStore,
  addExtraChargeEntry, editExtraChargeEntry, voidExtraChargeEntry,
  extraChargeAggregate, extraChargeReceiptText, extraChargeCsv,
} from '../extra-charges.js';
import {
  addManualBaqayaEntry, manualBaqayaOutstandingCents,
  manualBaqayaEntriesWithRemaining, createJsonBackup, previewJsonBackupMerge,
} from '../core.js';
import { buildExportPack, exportPackCsv } from '../export-pack.js';
import { SAAD_SUPPORT_NUMBERS, RECEIPT_SUPPORT_LINE, receiptTermsNoteText, receiptTermsNoteHtml } from '../receipt-terms.js';
import { BILL_REMINDER_HELPLINE, BILL_REMINDER_HELPLINE_2, buildBillReminderModel, computeBillReminderLayout, computeBillReminderLayoutForStyle, BUILTIN_BILL_REMINDER_STYLES } from '../bill-reminder.js';
import { TRANSLATIONS } from '../nav-language.js';

const DATE = '2027-01-02';
const fakeCustomer = { id: 'fake-1', customerNumber: 101, name: 'Pattern Ali', mohalla: 'Pattern Mohalla', bills: [], manualBaqaya: [] };

function chargerEntry(store, overrides = {}) {
  return addExtraChargeEntry(store, {
    date: DATE, customerId: 'fake-1', customerNumber: 101, customerName: 'Pattern Ali',
    itemKey: 'charger', itemLabel: 'Charger', qty: 1, unitPriceCents: 30000,
    method: 'cash', createdAt: `${DATE}T10:00:00.000Z`, ...overrides,
  });
}

test('Charger default Rs 300, baqi items ki default price bhi set', () => {
  assert.equal(extraChargePriceCents(null, 'charger'), 30000);
  for (const item of EXTRA_CHARGE_ITEMS) {
    assert.ok(extraChargePriceCents(null, item.key) > 0, item.key);
  }
  assert.deepEqual(EXTRA_CHARGE_ITEMS.map((i) => i.key),
    ['charger', 'device', 'cable', 'connector', 'onu', 'router', 'service']);
});

test('Payment Add: record save, kul qty x price, badli price agli baar yaad', () => {
  const first = chargerEntry(null, { qty: 2, unitPriceCents: 35000 });
  assert.equal(first.status, 'created');
  assert.equal(first.entry.totalCents, 70000);
  assert.equal(extraChargePriceCents(first.store, 'charger'), 35000);
  const second = chargerEntry(first.store, { unitPriceCents: extraChargePriceCents(first.store, 'charger') });
  assert.equal(second.entry.unitPriceCents, 35000);
  assert.notEqual(second.entry.id, first.entry.id);
});

test('ghalat input par store achhoota, entry nahi banti', () => {
  for (const bad of [
    { qty: 0 }, { unitPriceCents: 0 }, { itemKey: 'olt' }, { date: '2027-02-30' },
    { customerId: '' }, { method: 'bank' },
  ]) {
    const result = chargerEntry(null, bad);
    assert.equal(result.status, 'invalid', JSON.stringify(bad));
    assert.equal(result.store.entries.length, 0);
  }
});

test('Baqaya: manualBaqaya khaatay se Dues mein, wasooli par band, duplicate nahi', () => {
  let state = { customers: [structuredClone(fakeCustomer)] };
  state = addManualBaqayaEntry(state, 'fake-1', { amount: 300, date: DATE, note: 'Extra: Charger x1 @ PKR 300' });
  const customer = state.customers[0];
  assert.equal(manualBaqayaOutstandingCents(customer), 30000);
  const linkedId = customer.manualBaqaya[0].id;
  const added = chargerEntry(null, { method: 'baqaya', manualBaqayaEntryId: linkedId });
  assert.equal(added.entry.status, 'baqaya');
  const remaining = { [added.entry.id]: manualBaqayaEntriesWithRemaining(customer)[0].remainingCents };
  let board = extraChargeAggregate(added.store, { today: DATE, month: '2027-01', remainingByEntryId: remaining });
  assert.equal(board.baqayaCents, 30000);
  assert.equal(board.todayCollectedCents, 0);
  // Wasooli ho gayi (remaining 0): baqaya band, wasooli ginni gayi.
  board = extraChargeAggregate(added.store, { today: DATE, month: '2027-01', remainingByEntryId: { [added.entry.id]: 0 } });
  assert.equal(board.baqayaCents, 0);
  assert.equal(board.todayCollectedCents, 30000);
  assert.equal(board.monthCollectedCents, 30000);
  assert.equal(board.itemCounts.charger, 1);
});

test('edit audit nishan ke saath, void record rehta hai hisaab se bahar', () => {
  const added = chargerEntry(null);
  const edited = editExtraChargeEntry(added.store, added.entry.id, { qty: 3, editedAt: `${DATE}T11:00:00.000Z` });
  assert.equal(edited.status, 'edited');
  assert.equal(edited.entry.totalCents, 90000);
  assert.ok(edited.entry.history.some((row) => row.action === 'edited' && row.detail.includes('30000')));
  const voided = voidExtraChargeEntry(edited.store, added.entry.id, { voidedAt: `${DATE}T12:00:00.000Z` });
  assert.equal(voided.entry.status, 'void');
  assert.equal(voided.store.entries.length, 1);
  const board = extraChargeAggregate(voided.store, { today: DATE, month: '2027-01' });
  assert.equal(board.todayCollectedCents, 0);
  assert.equal(board.itemCounts.charger, 0);
  assert.equal(editExtraChargeEntry(voided.store, added.entry.id, { qty: 1 }).status, 'invalid');
});

test('receipt asal record se, khaali note satar nahi, Saad dono number alag satar', () => {
  const added = chargerEntry(null, { qty: 2 });
  const text = extraChargeReceiptText(added.entry, {}, { saadNumbers: SAAD_SUPPORT_NUMBERS });
  assert.ok(text.includes('Pattern Ali (#101)'));
  assert.ok(text.includes('Charger x 2'));
  assert.ok(text.includes('PKR 600'));
  assert.ok(!text.includes('Note:'));
  const lines = text.split('\n');
  for (const number of SAAD_SUPPORT_NUMBERS) {
    assert.ok(lines.some((line) => line.includes(number)), number);
  }
});

test('backup/export mein entries + yaad price, restore safe-merge', () => {
  const added = chargerEntry(null, { unitPriceCents: 35000 });
  const state = { version: 1, customers: [], expenses: [] };
  const backup = createJsonBackup(state, new Date(), { extraCharges: added.store });
  const doc = JSON.parse(backup);
  assert.equal(doc.settings.extraCharges.entries.length, 1);
  assert.equal(doc.settings.extraCharges.prices.charger, 35000);
  const preview = previewJsonBackupMerge(state, backup, { currentExtraCharges: null, currentExtraChargesStored: false });
  assert.ok(preview.extraCharges);
  assert.equal(preview.extraCharges.entries[0].totalCents, 35000);
  const pack = buildExportPack({ customers: state.customers, exportDate: DATE, extraCharges: added.store });
  assert.equal(pack.extraChargeCount, 1);
  assert.ok(exportPackCsv(pack, 'extraCharges').includes('Charger'));
  assert.ok(extraChargeCsv(added.store).includes('350.00'));
});

test('normalize kharab store ko saaf karta hai, kul dobara banta hai', () => {
  const store = normalizeExtraChargeStore({
    prices: { charger: 35000, olt: 999 },
    entries: [
      { id: 'XC-101', date: DATE, customerId: 'fake-1', itemKey: 'charger', qty: 2, unitPriceCents: 30000, totalCents: 1, method: 'cash', status: 'paid' },
      { id: 'XC-101', date: DATE, customerId: 'fake-1', itemKey: 'charger', qty: 1, unitPriceCents: 30000, method: 'cash', status: 'paid' },
      { id: 'bad', date: DATE, customerId: 'fake-1', itemKey: 'charger', qty: 1, unitPriceCents: 30000, method: 'cash', status: 'paid' },
    ],
  });
  assert.equal(store.entries.length, 1);
  assert.equal(store.entries[0].totalCents, 60000);
  assert.equal(store.prices.charger, 35000);
  assert.equal(store.prices.olt, undefined);
});

test('Saad dono number: purana barqarar, receipt text/html har number alag satar LTR', () => {
  assert.equal(SAAD_SUPPORT_NUMBERS.length, 2);
  assert.ok(SAAD_SUPPORT_NUMBERS[0].includes('341'));
  assert.ok(SAAD_SUPPORT_NUMBERS[1].includes('334'));
  for (const number of SAAD_SUPPORT_NUMBERS) {
    assert.ok(RECEIPT_SUPPORT_LINE.includes(number));
    assert.ok(receiptTermsNoteText().split('\n').some((line) => line.includes(number)));
  }
  const html = receiptTermsNoteHtml();
  for (const number of SAAD_SUPPORT_NUMBERS) assert.ok(html.includes(number));
  assert.ok(html.includes('dir="ltr"'));
  const actions = receiptTermsNoteHtml({ contactActions: true });
  assert.equal((actions.match(/wa\.me\//g) ?? []).length, 2);
});

test('Bill Reminder classic + styled dono number alag satar', () => {
  assert.equal(BILL_REMINDER_HELPLINE, SAAD_SUPPORT_NUMBERS[0]);
  assert.equal(BILL_REMINDER_HELPLINE_2, SAAD_SUPPORT_NUMBERS[1]);
  const model = buildBillReminderModel(
    { name: 'Pattern Ali', customerNumber: 101, mohalla: 'Pattern Mohalla' },
    { month: '2027-01', stage: 1, amount: 1500 });
  const textsOf = (layout) => layout.commands.filter((c) => c.type === 'text').map((c) => c.text ?? '');
  const classic = textsOf(computeBillReminderLayout(model));
  for (const number of SAAD_SUPPORT_NUMBERS) {
    assert.ok(classic.some((line) => line.includes(number)), `classic ${number}`);
  }
  const styled = BUILTIN_BILL_REMINDER_STYLES.find((style) => style.id !== 'classic');
  if (styled) {
    const lines = textsOf(computeBillReminderLayoutForStyle(model, styled));
    for (const number of SAAD_SUPPORT_NUMBERS) {
      assert.ok(lines.some((line) => line.includes(number)), `styled ${number}`);
    }
  }
});

test('i18n parity: har xcharge key EN + UR dono mein', () => {
  const en = TRANSLATIONS.en ?? TRANSLATIONS.english ?? {};
  const ur = TRANSLATIONS.ur ?? TRANSLATIONS.urdu ?? {};
  const enKeys = Object.keys(en).filter((key) => key.startsWith('xcharge_'));
  assert.ok(enKeys.length >= 50, `en keys ${enKeys.length}`);
  for (const key of enKeys) assert.ok(ur[key], `ur missing ${key}`);
});

test('app wiring: section Installation par, baqaya core raasta, backup/export', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('renderExtraCharges();'));
  assert.ok(app.includes("document.getElementById('installationsCards')"));
  assert.ok(app.includes('addManualBaqayaEntry(state, form.customer.id'));
  assert.ok(app.includes('extraCharges: loadExtraChargeStore()'));
  assert.ok(app.includes('currentExtraCharges: loadExtraChargeStore()'));
  assert.ok(app.includes('saveExtraChargeStore(pendingBackupPreview.extraCharges)'));
  assert.ok(app.includes('SAAD_SUPPORT_NUMBERS'));
});
