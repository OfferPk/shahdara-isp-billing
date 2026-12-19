// QC voice-payment / thermal-printer / qr-scanner JS batch pins.
// Pattern-fake data only. Every case failed on the original code
// (probe voice 0/11, thermal+QR 0/9 of the counted set) and passes after.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyMicError,
  queryMicPermission,
  probeMic,
  isVoiceSupported,
  voiceMonthLabel,
  buildMonthOptions,
  voiceProgressPercent,
  cleanVoiceTid,
  voiceAmountValue,
  voiceLoadErrorMessage,
  voiceEscapeHtml
} from '../voice-payment.js';
import {
  buildEscPosReceipt,
  escPosFieldsFromPaymentReceipt,
  createThermalPrinter
} from '../thermal-printer.js';
import {
  parseScannedKhataPayload,
  createContinuousScanFlow,
  createQrScannerSession
} from '../qr-scanner.js';

const setNav = (nav) => Object.defineProperty(globalThis, 'navigator',
  { value: nav, configurable: true, writable: true });

test('1 mic error classification folds case/space and string errors', () => {
  assert.equal(classifyMicError({ name: ' notallowederror ' }), 'denied');
  assert.equal(classifyMicError('NotFoundError'), 'missing');
});
test('2 mic permission state folds case', async () => {
  setNav({ permissions: { query: async () => ({ state: 'GRANTED' }) } });
  assert.equal(await queryMicPermission(), 'granted');
});
test('3 mic probe with a null stream is not granted', async () => {
  setNav({ mediaDevices: { getUserMedia: async () => null } });
  assert.notEqual(await probeMic(), 'granted');
});
test('4 Worker present but not a constructor is not voice support', () => {
  globalThis.Worker = {};
  setNav({ mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) } });
  assert.equal(isVoiceSupported(), false);
});
test('5 month label rejects month 13 and folds Urdu digits', () => {
  assert.equal(voiceMonthLabel('2026-13'), '');
  assert.ok(voiceMonthLabel('۲۰۲۶-۱۲').includes('2026'));
});
test('6 month options drop invalid/duplicate months, target falls back', () => {
  const options = buildMonthOptions({ month: '2026-13' },
    { openMonths: ['2026-12', '2026-12', 'junk', '2026-11'], currentMonth: '2026-12' });
  assert.equal(options.length, 2);
  assert.equal(options[0].selected, true);
});
test('7 download progress clamps and is NaN-safe', () => {
  assert.equal(voiceProgressPercent({ loaded: 200, total: 100 }), 100);
  assert.equal(voiceProgressPercent({ loaded: NaN, total: 100 }), 0);
  assert.equal(voiceProgressPercent(null), 0);
});
test('8 TID placeholder is empty, Urdu digits fold', () => {
  assert.equal(cleanVoiceTid(' N/A '), '');
  assert.equal(cleanVoiceTid('not set'), '');
  assert.equal(cleanVoiceTid('۱۲۳ ۴۵۶'), '123456');
});
test('9 sheet amount is strict whole rupees with digit fold', () => {
  assert.equal(voiceAmountValue('۳٬۰۰۰'), 3000);
  assert.equal(voiceAmountValue('0x10'), null);
  assert.equal(voiceAmountValue(true), null);
  assert.equal(voiceAmountValue('3000.5'), null);
});
test('10 load error detail strips bidi/control characters', () => {
  assert.ok(!/[\u202a-\u202e\u0007]/.test(voiceLoadErrorMessage(new Error('bad\u202e\u0007 file'))));
});
test('11 escape drops objects and bidi characters', () => {
  assert.equal(voiceEscapeHtml({}), '');
  assert.ok(!voiceEscapeHtml('Fake\u202eName').includes('\u202e'));
  assert.equal(voiceEscapeHtml('<b>'), '&lt;b&gt;');
});
test('12 lowercase/padded VOID status still stamps the slip', () => {
  const r = buildEscPosReceipt({ businessName: 'Fake ISP', statusLabel: ' void ', amount: 'PKR 5' });
  assert.ok(r.lines.some((l) => l.includes('*** VOID ***')));
});
test('13 ESC/POS control bytes in fields cannot inject printer commands', () => {
  const r = buildEscPosReceipt({ businessName: 'Fake ISP', customerName: 'Fake\x1b@\x1dV\x00Name', amount: 'PKR 5' });
  assert.equal([...r.bytes].filter((b) => b === 0x1b).length, 7);
  assert.ok(!r.text.includes('\x1b'));
});
test('14 over-long row value wraps within the roll width', () => {
  const r = buildEscPosReceipt({ businessName: 'Fake ISP', reference: 'X'.repeat(60), amount: 'PKR 5' });
  assert.ok(r.lines.every((l) => l.length <= 32));
});
test('15 non-finite width falls back to the 58mm width', () => {
  const r = buildEscPosReceipt({ businessName: 'Fake ISP', amount: 'PKR 5' }, { widthChars: Infinity });
  assert.ok(r.lines.every((l) => l.length <= 32));
});
test('16 adapter: damaged money/date figures are omitted, Urdu reads', () => {
  const f = escPosFieldsFromPaymentReceipt({
    customerName: 'Fake', paidAmount: true, discount: '۵۰۰',
    balanceDueCents: Infinity, packageDate: 20261201, status: 'PAID'
  });
  assert.equal(f.amount, '');
  assert.equal(f.discount, 'PKR 500');
  assert.equal(f.balanceDue, '');
  assert.equal(f.monthLabel, '');
});
test('17 remembered printer with a damaged stored shape is null', () => {
  const p = createThermalPrinter({
    bluetooth: { requestDevice: async () => ({}) },
    storage: { getItem: () => '123', setItem() {}, removeItem() {} }
  });
  assert.equal(p.remembered(), null);
});
test('18 print rejects empty/non-bytes with a clear error', async () => {
  const p = createThermalPrinter({ bluetooth: { requestDevice: async () => ({}) }, storage: null });
  await assert.rejects(() => p.print('hello'), /bytes are empty/);
});
test('19 QR placeholder/bidi customer id is rejected; empty bases trust none', () => {
  assert.equal(parseScannedKhataPayload('?customer=not%20set&action=pay').ok, false);
  assert.equal(parseScannedKhataPayload('?customer=12%E2%80%8B3&action=pay').ok, false);
  assert.equal(parseScannedKhataPayload(
    'https://offerpk.github.io/shahdara-isp-billing/?customer=12&action=pay',
    { allowedBases: [] }).ok, false);
  assert.equal(parseScannedKhataPayload(
    'https://offerpk.github.io/shahdara-isp-billing/?customer=12&action=pay#').ok, false);
});
test('20 continuous "false" string never enables; whitespace scan keeps scanning', async () => {
  const flow = createContinuousScanFlow();
  flow.setContinuous('false');
  flow.beginScanCollection();
  flow.noteSaved();
  assert.equal(flow.isContinuous(), false);
  assert.equal(flow.endCollection(), false);
  const payloads = [];
  const frames = [];
  const session = createQrScannerSession({
    acquire: async () => 'h', release() {}, detect: async () => '   ',
    scheduleFrame: (cb) => { frames.push(cb); return frames.length; },
    cancelFrame() {}, onPayload: (t) => payloads.push(t)
  });
  await session.start();
  await frames.shift()();
  assert.equal(payloads.length, 0);
  assert.equal(session.isActive(), true);
  session.stop();
});
