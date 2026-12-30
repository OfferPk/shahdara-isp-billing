// Batch23 Due List (Chief, 2026-12-29):
// 1) Duplicate mahina tartib — canonical month ek muntakhib row,
//    priced tarjeeh; Due=profile har tartib mein, customer ghayb nahi.
// 2) Waada draft — asal waada + ab baqi naam se, jhoota
//    "still outstanding" nahi jab hissa ada ho chuka ho.
// 3) Legacy customerPhone — alias primary ke baad WhatsApp mein,
//    edit save wahi number update, stale alias nahi.
// 4) Installation pill + search lafz + editor poori chaudi satar +
//    Bill Reminder label t(...) EN/UR. Score/QC tiers achhootay.
// Pattern-fake only — asal customer data kabhi nahi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};

const { buildSmartDuesRecovery } = await import('../owner-insights.js');
const { totalOutstandingFigures } = await import('../manual-baqaya.js');
const {
  whatsappPhoneFor, receiptPhoneSaveField, updateCustomerProfile
} = await import('../core.js');
const {
  recoveryPhoneLines, recoveryRowMatches, recoveryDraftDetails
} = await import('../owner-ui.js');
const { createWhatsAppFollowupDraft } = await import('../profile-ui.js');
const { billReminderButtonMarkup } = await import('../bill-reminder-tracker.js');
const { TRANSLATIONS, setAppLanguage } = await import('../nav-language.js');

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-29T12:00:00+05:00');
const rowsOf = (r) => r.groups.flatMap((g) => g.customers);
const rowOf = (r, id) => rowsOf(r).find((row) => row.customerId === id);

let n = 0;
const bill = (month, dueAmount, payments = [], extra = {}) => ({
  id: `b${++n}`, month, dueAmount, status: 'pending', payments,
  dueDate: `${/^\d{4}-\d{2}$/.test(month) ? month : '2026-01'}-05`, ...extra
});
// December paid, taake missing-current synthetic is hisaab mein na aaye.
const decPaid = () => bill('2026-12', 2000,
  [{ id: `p-dec-${++n}`, amount: 2000, date: '2026-12-05', method: 'Cash' }]);
const cust = (id, extra = {}) => ({
  id, customerNumber: 1, name: `Pattern ${id}`, phone: '03001234567',
  mohalla: 'Pattern Mohalla', packageSpeed: '10 Mbps',
  monthlySellingAmount: 2000, serviceStatus: 'active', archived: false,
  bills: [], manualBaqaya: [], ...extra
});

// ---------- 1) Duplicate mahina tartib ----------
test('B23 Due1: zero pehle priced baad — customer list mein, Due=profile', () => {
  const c = cust('zero-first', {
    bills: [bill('2026-11', 0), bill('2026-11', 2000), decPaid()]
  });
  const row = rowOf(buildSmartDuesRecovery({ customers: [c] }, REF, null, new Map()), 'zero-first');
  assert.ok(row, 'priced duplicate ke bawajood customer ghayb nahi');
  assert.equal(row.outstanding, 2000);
  assert.equal(row.openBillCount, 1);
  assert.equal(totalOutstandingFigures(c).total, 2000);
  assert.equal(row.outstanding, totalOutstandingFigures(c).total);
});

test('B23 Due1: priced pehle zero baad — priced tarjeeh, Due=profile', () => {
  const c = cust('priced-first', {
    bills: [bill('2026-11', 2000), bill('2026-11', 0), decPaid()]
  });
  const row = rowOf(buildSmartDuesRecovery({ customers: [c] }, REF, null, new Map()), 'priced-first');
  assert.ok(row);
  assert.equal(row.outstanding, 2000);
  assert.equal(row.openBillCount, 1);
  assert.equal(totalOutstandingFigures(c).total, 2000);
  assert.equal(row.outstanding, totalOutstandingFigures(c).total);
});

test('B23 Due1: spelling duplicate (2026-1 / 2026-01) dono tartibon mein Due=profile', () => {
  for (const [id, bills] of [
    ['spell-a', [bill('2026-01', 0), bill('2026-1', 1000)]],
    ['spell-b', [bill('2026-1', 1000), bill('2026-01', 0)]],
    ['spell-c', [bill('2026-1', 0), bill('2026-01', 1000)]],
    ['spell-d', [bill('2026-01', 1000), bill('2026-1', 0)]]
  ]) {
    const c = cust(id, { bills: [...bills, decPaid()] });
    const row = rowOf(buildSmartDuesRecovery({ customers: [c] }, REF, null, new Map()), id);
    assert.ok(row, id);
    assert.equal(row.outstanding, 1000, id);
    assert.equal(row.openBillCount, 1, id);
    assert.equal(totalOutstandingFigures(c).total, 1000, id);
    assert.equal(row.outstanding, totalOutstandingFigures(c).total, id);
  }
});

test('B23 Due1: priced+priced duplicate ek dafa, unpriced payment ghayb nahi', () => {
  const diff = cust('priced-diff', {
    bills: [bill('2026-11', 2000), bill('2026-11', 1500), decPaid()]
  });
  const diffRow = rowOf(buildSmartDuesRecovery({ customers: [diff] }, REF, null, new Map()), 'priced-diff');
  assert.equal(diffRow.outstanding, 1500);
  assert.equal(diffRow.openBillCount, 1);
  assert.equal(diffRow.outstanding, totalOutstandingFigures(diff).total);
  // Zero satar par pari payment priced satar ka baqaya kam karti hai,
  // dono tartibon mein — paisa ghayb nahi, dugna nahi.
  for (const [id, bills] of [
    ['pay-a', [bill('2026-11', 0, [{ id: 'pz-a', amount: 500, date: '2026-11-10', method: 'Cash' }]),
      bill('2026-11', 2000)]],
    ['pay-b', [bill('2026-11', 2000),
      bill('2026-11', 0, [{ id: 'pz-b', amount: 500, date: '2026-11-10', method: 'Cash' }])]]
  ]) {
    const c = cust(id, { bills: [...bills, decPaid()] });
    const row = rowOf(buildSmartDuesRecovery({ customers: [c] }, REF, null, new Map()), id);
    assert.equal(row.outstanding, 1500, id);
    assert.equal(totalOutstandingFigures(c).total, 1500, id);
  }
  // Sirf zero duplicate: koi baqaya nahi, customer list mein nahi.
  const zeroOnly = cust('zero-only', { bills: [bill('2026-11', 0), bill('2026-11', 0), decPaid()] });
  assert.equal(rowOf(buildSmartDuesRecovery({ customers: [zeroOnly] }, REF, null, new Map()), 'zero-only'),
    undefined);
  assert.equal(totalOutstandingFigures(zeroOnly).total, 0);
});

// ---------- 2) Waada draft ----------
const waadaRow = (over = {}) => ({
  outstanding: 500, billDues: 500, manualBaqaya: 0, ticketCharges: 0, boostCharges: 0,
  billArrearsCents: 50000, arrearsCents: 50000, currentMonthCents: 0,
  oldestDueDate: '2026-12-05', package: '5 Mbps',
  promiseDate: '2026-12-20', promiseAmount: 2000, ...over
});
const waadaDraft = (over, template = 'friendly') => createWhatsAppFollowupDraft(
  '03001234567', { name: 'Pattern Waada' },
  recoveryDraftDetails(waadaRow(over), null, '2026-12-29'), template);

test('B23 Due2: hissa ada — asal waada + ab baqi naam se, jhoota still-outstanding nahi', () => {
  for (const template of ['friendly', 'overdue', 'final']) {
    const draft = waadaDraft({}, template);
    assert.ok(draft.message.includes(
      'Waada promise: PKR 2,000 was due on Dec 20 2026; now remaining PKR 500.'), template);
    assert.ok(!draft.message.includes('PKR 2,000 was due on Dec 20 2026 and is still outstanding'),
      template);
    assert.ok(draft.message.includes('Total payable: PKR 500'), template);
  }
  const today = waadaDraft({ promiseDate: '2026-12-29' });
  assert.ok(today.message.includes(
    'Waada promise: PKR 2,000 due today (Dec 29 2026); now remaining PKR 500.'));
  const future = waadaDraft({ promiseDate: '2027-01-05' });
  assert.ok(future.message.includes(
    'Waada promise: PKR 2,000 due on Jan 5 2027; now remaining PKR 500.'));
});

test('B23 Due2: waada baqaya ke barabar ya kam — purani sachhi satar barqarar', () => {
  const equal = waadaDraft({ outstanding: 2000, billDues: 2000, billArrearsCents: 200000 });
  assert.ok(equal.message.includes(
    'Waada promise: PKR 2,000 was due on Dec 20 2026 and is still outstanding.'));
  assert.ok(!equal.message.includes('now remaining'));
  const less = waadaDraft({ outstanding: 3000, billDues: 3000, promiseAmount: 1500 });
  assert.ok(less.message.includes(
    'Waada promise: PKR 1,500 was due on Dec 20 2026 and is still outstanding.'));
  assert.ok(less.message.includes('Total payable: PKR 3,000'));
  const noAmount = waadaDraft({ promiseAmount: null });
  assert.ok(noAmount.message.includes('Waada promise: was due on Dec 20 2026 and is still outstanding.'));
  // Card chip wali EN/UR ab-baqi i18n dono maujood.
  assert.equal(TRANSLATIONS.en.due_waada_remaining_now, 'now remaining {amount}');
  assert.equal(TRANSLATIONS.ur.due_waada_remaining_now, 'اب باقی {amount}');
});

// ---------- 3) Legacy customerPhone ----------
test('B23 Due3: alias primary ke baad — WhatsApp number alias se bhi banta hai', () => {
  assert.equal(whatsappPhoneFor({ phone: '', customerPhone: '03007654321' }), '03007654321');
  assert.equal(whatsappPhoneFor({ phone: '03001234567', customerPhone: '03007654321' }),
    '03001234567', 'primary pehle');
  assert.equal(whatsappPhoneFor({
    whatsappPhone: '03001112222', phone: '03001234567', customerPhone: '03007654321'
  }), '03001112222', 'dedicated WhatsApp sab se pehle');
  assert.equal(whatsappPhoneFor({ phone: '123', customerPhone: '03007654321' }),
    '03007654321', 'naqabil-e-istemal primary usable alias ko nahi rokta');
  assert.equal(whatsappPhoneFor({ phone: '', customerPhone: '' }), '');
  // Card satar asal field batati hai taake editor bhara khulay.
  assert.deepEqual(recoveryPhoneLines({ phone: '', customerPhone: '03007654321' }),
    [{ kind: 'call-whatsapp', field: 'customerPhone', value: '03007654321' }]);
  assert.deepEqual(recoveryPhoneLines({ phone: '03001234567', customerPhone: '03007654321' }),
    [{ kind: 'call-whatsapp', field: 'phone', value: '03001234567' }]);
  assert.equal(receiptPhoneSaveField({ phone: '', customerPhone: '03007654321' }, '03007654321'),
    'phone', 'alias edit primary mein save hota hai, sync saath');
});

test('B23 Due3: edit save wahi number update — stale alias nahi bachta', () => {
  const state = { customers: [cust('alias', { phone: '', customerPhone: '03007654321' })] };
  // Due editor wala raasta: phone + customerPhone dono naya number.
  const edited = updateCustomerProfile(state, 'alias',
    { phone: '03009998888', customerPhone: '03009998888' });
  assert.equal(edited.customers[0].phone, '03009998888');
  assert.equal(edited.customers[0].customerPhone, '03009998888');
  assert.equal(whatsappPhoneFor(edited.customers[0]), '03009998888');
  // Sirf primary edit bhi alias sync kar deta hai.
  const phoneOnly = updateCustomerProfile(state, 'alias', { phone: '03009998888' });
  assert.equal(phoneOnly.customers[0].customerPhone, '03009998888');
  // Ghair-mutaliqa save (primary waisa ka waisa) mukhtalif alias nahi urata.
  const both = { customers: [cust('both', { phone: '03001234567', customerPhone: '03007654321' })] };
  const unrelated = updateCustomerProfile(both, 'both', { phone: '03001234567', address: 'Pattern Street' });
  assert.equal(unrelated.customers[0].customerPhone, '03007654321');
  // Naya record shape waisa ka waisa — customerPhone zabardasti nahi judta.
  const fresh = { customers: [cust('fresh', { phone: '03001234567' })] };
  const saved = updateCustomerProfile(fresh, 'fresh', { phone: '03009998888' });
  assert.equal('customerPhone' in saved.customers[0], false);
  // Owner-ui save mapping pin.
  const ownerUi = read('owner-ui.js');
  assert.ok(ownerUi.includes("field==='customerPhone'?{phone:value,customerPhone:value}"));
});

// ---------- 4) Installation pill + editor + reminder label ----------
const installRow = (over = {}) => ({
  customerId: 'inst', customerNumber: 7, name: 'Pattern Install', area: 'Pattern Mohalla',
  package: '10 Mbps', group: 'Low Priority', waadaDue: false, chargesCents: 0,
  installationPendingCents: 500000, ...over
});

test('B23 Due4: Installation pill sirf pending baqaya walay, score/group achhoota', () => {
  const customer = cust('inst', { name: 'Pattern Install' });
  assert.equal(recoveryRowMatches(installRow(), customer, { priority: 'installation' }), true);
  assert.equal(recoveryRowMatches(installRow({ installationPendingCents: 0 }), customer,
    { priority: 'installation' }), false, 'unknown/clear pill mein nahi');
  assert.equal(recoveryRowMatches(installRow(), customer, { priority: 'all' }), true);
  assert.equal(recoveryRowMatches(installRow(), customer, { priority: 'Low Priority' }), true);
  assert.equal(recoveryRowMatches(installRow(), customer, { priority: 'High Priority' }), false);
  const index = read('index.html');
  assert.ok(index.includes('data-recovery-priority="installation"'));
  const ownerUi = read('owner-ui.js');
  assert.ok(ownerUi.includes('installation:0'), 'pill count state');
  assert.ok(ownerUi.includes('if(row.installationPendingCents>0)pillCounts.installation++;'));
  assert.ok(ownerUi.includes("installation:'recovery_pill_installation'"));
  assert.ok(ownerUi.includes("recoveryFilter.priority==='installation'?row.installationPendingCents>0"));
  assert.ok(ownerUi.includes("t('due_showing_install'"), 'showing subtotal naam se');
  assert.equal(TRANSLATIONS.en.recovery_pill_installation, 'Installation');
  assert.equal(TRANSLATIONS.ur.recovery_pill_installation, 'انسٹالیشن');
});

test('B23 Due4: search lafz installation / انسٹالیشن pending walon ko dhoondta hai', () => {
  const customer = cust('inst', { name: 'Pattern Install' });
  for (const query of ['installation', 'install', 'انسٹالیشن', 'pattern installation']) {
    assert.equal(recoveryRowMatches(installRow(), customer, { query }), true, query);
  }
  assert.equal(recoveryRowMatches(installRow({ installationPendingCents: 0 }), customer,
    { query: 'installation' }), false);
  assert.equal(recoveryRowMatches(installRow(), customer, { query: 'other installation' }), false,
    'naam + installation AND hai');
});

test('B23 Due4: editor poori chaudi satar, reminder label t(...) EN/UR', () => {
  const ownerUi = read('owner-ui.js');
  assert.ok(ownerUi.includes('<div class="recovery-install-editor">'));
  assert.ok(!ownerUi.includes('${installLine}${futureLine}${installEditor}'),
    'editor tang amount column mein nahi');
  assert.ok(ownerUi.includes('</div>${breakdownHtml}${installEditor}${facePhoneHtml}'),
    'editor head ke neechay poori satar');
  assert.ok(ownerUi.includes("billReminderButtonMarkup(customerById.get(row.customerId),undefined,null,`📩 ${t('due_bill_reminder')}`)"));
  const css = read('styles.css');
  assert.match(css, /\.recovery-install-editor\{display:flex;[^}]*width:100%;box-sizing:border-box/);
  assert.match(css, /\.recovery-install-editor input\{flex:1 1 auto;min-width:0;min-height:44px/);
  assert.match(css, /\.recovery-install-editor \.secondary-button\{[^}]*min-height:44px/);
  assert.equal(TRANSLATIONS.en.due_bill_reminder, 'Bill Reminder');
  assert.equal(TRANSLATIONS.ur.due_bill_reminder, 'بل یاد دہانی');
  setAppLanguage('en');
  assert.ok(billReminderButtonMarkup({ id: 'c1' }).includes('📩 Bill Reminder'));
  setAppLanguage('ur');
  const ur = billReminderButtonMarkup({ id: 'c1' });
  assert.ok(ur.includes('📩 بل یاد دہانی'), 'Urdu mode mein Urdu label');
  assert.ok(!ur.includes('>📩 Bill Reminder<'), 'Urdu mode mein English label nahi');
  setAppLanguage('en');
});

test('B23 Due: nayi i18n keys EN+UR dono, parity barabar', () => {
  for (const key of ['recovery_pill_installation', 'due_bill_reminder']) {
    assert.ok(TRANSLATIONS.en[key], `en ${key}`);
    assert.ok(TRANSLATIONS.ur[key], `ur ${key}`);
  }
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});
