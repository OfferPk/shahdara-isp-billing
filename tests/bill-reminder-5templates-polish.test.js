// Bill Reminder 5 templates polish pins (Chief 2026-12-22 21:31).
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BILL_REMINDER_STAGES, BUILTIN_BILL_REMINDER_STYLES,
  buildBillReminderModel, computeBillReminderLayoutForStyle,
  nextBillReminderStage, billReminderBillingNumber
} from '../bill-reminder.js';
import { sanitizeBillReminderTemplate } from '../bill-reminder-design.js';

const cust = () => ({
  id: 'c1', customerNumber: '000', name: 'Pattern Fake', mohalla: 'Pattern Area',
  phone: '0300 0000000', packageSpeed: '5 Mbps'
});
const model = (stage) => buildBillReminderModel(cust(), {
  month: '2026-12', stage, amount: 1500, today: '2026-12-10'
});
const texts = (l) => l.commands.filter((c) => c.type === 'text' || c.type === 'pill');
const src = readFileSync(new URL('../bill-reminder.js', import.meta.url), 'utf8');

test('1 Sent 0/1/2+ = Stage 1/2/3, patti aur Urdu ek hi stage (5 templates)', () => {
  assert.equal(nextBillReminderStage(0), 1);
  assert.equal(nextBillReminderStage(1), 2);
  assert.equal(nextBillReminderStage(2), 3);
  assert.equal(nextBillReminderStage(7), 3);
  const marker = { 1: 'یکم سے پانچ تاریخ', 2: 'یہ دوسری یاد دہانی ہے', 3: 'آخری یاد دہانی:' };
  for (const style of BUILTIN_BILL_REMINDER_STYLES) {
    for (const sent of [0, 1, 2]) {
      const stage = nextBillReminderStage(sent);
      const layout = computeBillReminderLayoutForStyle(model(stage), style);
      const all = texts(layout).map((c) => c.text).join(' ').replace(/\s+/g, ' ');
      assert.ok(all.includes(BILL_REMINDER_STAGES[stage].badge), `${style.id} sent${sent} patti`);
      assert.ok(all.replace(/ /g, '').includes(marker[stage].replace(/ /g, '')), `${style.id} sent${sent} Urdu stage${stage}`);
      for (const other of [1, 2, 3].filter((s) => s !== stage)) {
        assert.ok(!all.replace(/ /g, '').includes(marker[other].replace(/ /g, '')),
          `${style.id} sent${sent} doosri stage Urdu nahi`);
      }
      if (stage === 3) assert.ok(all.replace(/ /g, '').includes('بندکیجاسکتیہے'), 'stage3 service band tanbeeh');
    }
  }
});

test('2 Urdu Bold Nastaliq 700, darmiyan barabar, satar fasla 88 (5 templates)', () => {
  for (const style of BUILTIN_BILL_REMINDER_STYLES) {
    const layout = computeBillReminderLayoutForStyle(model(2), style);
    const urdu = texts(layout).filter((c) => c.rtl && c.font.includes('40px') && c.y > 800);
    assert.ok(urdu.length >= 2, style.id);
    for (const line of urdu) {
      assert.match(line.font, /^700 40px 'Noto Nastaliq Urdu'/, `${style.id} bold nastaliq`);
      assert.equal(line.align, 'center', `${style.id} darmiyan`);
      assert.equal(line.x, 540, `${style.id} center x`);
    }
    for (let i = 1; i < urdu.length; i += 1) {
      assert.equal(urdu[i].y - urdu[i - 1].y, 88, `${style.id} line fasla`);
    }
  }
});

test('3 Custom Builder Urdu font toggle preview=HD (ek hi layout, 400/700 dono load)', () => {
  const base = {
    id: 'my-style', name: 'My Style', headerFrom: '#0c4a6e', headerTo: '#0284c7',
    accent: '#0284c7', amountColor: '#0369a1', bgMode: 'tint', layout: 'framed',
    radius: 'rounded', showFlag: true, showOverdue: true, showPaymentMethods: true,
    showContacts: true, showPackageDetails: true, showDueAmount: true,
    subtitle: '', messageOverride: ''
  };
  for (const [bold, weight] of [[true, '700'], [false, '400']]) {
    const tpl = sanitizeBillReminderTemplate({ ...base, urduBold: bold });
    const layout = computeBillReminderLayoutForStyle(model(1), tpl);
    const urdu = texts(layout).filter((c) => c.rtl && c.font.includes('40px') && c.y > 800);
    assert.ok(urdu.length >= 2 && urdu.every((c) => c.font.startsWith(`${weight} 40px`)), `weight ${weight}`);
  }
  assert.match(src, /load\?\.\(`700 40px 'Noto Nastaliq Urdu'`\), document\.fonts\?\.load\?\.\(`400 40px/);
  assert.match(src, /fonts\?\.load\?\.\(`700 40px 'Noto Nastaliq Urdu'`\), fonts\?\.load\?\.\(`400 40px/);
});

test('4 Soft Minimal raqam 2 satar: chhota label, bari raqam', () => {
  const soft = BUILTIN_BILL_REMINDER_STYLES.find((s) => s.id === 'soft-minimal');
  const layout = computeBillReminderLayoutForStyle(model(1), soft);
  const label = texts(layout).find((c) => c.text.startsWith('DUE AMOUNT'));
  const amount = texts(layout).find((c) => c.text === 'PKR 1,500');
  assert.ok(label && amount, 'label aur raqam alag satar');
  assert.ok(!label.text.includes('PKR'), 'label satar mein raqam nahi');
  assert.match(label.font, /38px/);
  assert.match(amount.font, /^800 92px/);
  assert.equal(amount.y - label.y, 100);
  assert.equal(label.align, 'center'); assert.equal(amount.align, 'center');
});

test('5 button bar ~52px ek satar Share/Done/Close', () => {
  assert.match(src, /\.bill-reminder-actions\{[^}]*padding:6px 12px calc\(6px \+ env\(safe-area-inset-bottom\)\)/);
  for (const cls of ['share', 'done', 'cancel']) {
    assert.match(src, new RegExp(`\\.bill-reminder-${cls}\\{[^}]*height:40px[^}]*white-space:nowrap`));
  }
  assert.match(src, /data-br-share aria-label="Tasaveer Share karein">📤 Share<\/button>/);
  assert.match(src, /data-br-done aria-label="[^"]*">✓ Done<\/button>/);
  assert.match(src, /data-br-close aria-label="[^"]*">Close<\/button>/);
});

test('6 title darmiyan aur Pakistan jhanda barabar (5 templates)', () => {
  for (const style of BUILTIN_BILL_REMINDER_STYLES) {
    const layout = computeBillReminderLayoutForStyle(model(1), style);
    const title = texts(layout).find((c) => c.text === 'SHAHDARA FIBER NETWORK');
    const flag = layout.commands.find((c) => c.type === 'flag');
    assert.ok(flag, `${style.id} flag`);
    assert.equal(title.x, 540, `${style.id} title darmiyan`);
    assert.equal(title.align, 'center');
    assert.deepEqual([flag.x, flag.y, flag.w, flag.h], [912, 38, 104, 70], `${style.id} flag jagah`);
  }
});

test('7 Aqib Abbasi number waisa hi, +92 nahi; toggles achhootay', () => {
  assert.equal(billReminderBillingNumber(), '03055669955');
  for (const style of BUILTIN_BILL_REMINDER_STYLES) {
    const layout = computeBillReminderLayoutForStyle(model(1), style);
    const all = texts(layout).map((c) => c.text).join(' ');
    assert.ok(all.includes('03055669955'), `${style.id} number`);
    assert.ok(!all.includes('+92 305'), `${style.id} +92 nahi`);
    const off = computeBillReminderLayoutForStyle(model(1), style,
      { showPackageDetails: false, showDueAmount: false });
    const offAll = texts(off).map((c) => c.text).join(' ');
    assert.ok(!offAll.includes('DUE AMOUNT'), `${style.id} due toggle off`);
    assert.ok(!offAll.includes('5 Mbps'), `${style.id} package toggle off`);
    assert.ok(off.designHeight < layout.designHeight, `${style.id} khaali jagah nahi`);
  }
});

test('8 purani tasaveer cache har tabdeeli par foran khatam (stale stage band)', () => {
  const draw = src.slice(src.indexOf('const drawPreview = async () => {'));
  const clearAt = draw.indexOf('cachedPng = null;');
  const seqAt = draw.indexOf('const seq = ++previewSeq;');
  assert.ok(clearAt > -1 && clearAt < seqAt, 'cache seq se pehle, fonts intezaar se pehle khatam');
  assert.match(src, /Khaali rakhein to Urdu stage ke saath badlegi/);
});
