// Bill Reminder HD 1600 (babar hukum: reminder receipt jaisi HD).
// Pattern-fake fixtures only — no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BILL_REMINDER_WIDTH, buildBillReminderModel, computeBillReminderLayout,
  renderBillReminder, generateBillReminderPNG
} from '../bill-reminder.js';

const cust = () => ({ id: 'c1', customerNumber: 7, name: 'Test Subscriber', mohalla: 'Test Mohalla', phone: '03000000000', packageSpeed: '20 Mbps' });
const model = (extra = {}) => buildBillReminderModel(cust(), { month: '2026-12', stage: 2, amount: 3200, today: '2026-12-18', ...extra });
const src = readFileSync(new URL('../bill-reminder.js', import.meta.url), 'utf8');
const stubCtx = (extra = {}) => ({
  fillRect() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, stroke() {},
  moveTo() {}, lineTo() {}, measureText: (t) => ({ width: t.length * 10 }),
  createLinearGradient: () => ({ addColorStop() {} }), fillText() {}, ...extra
});

test('1 share PNG width receipt jaisi 1600', () => {
  assert.equal(BILL_REMINDER_WIDTH, 1600);
  assert.equal(computeBillReminderLayout(model()).width, 1600);
});

test('2 height usi nisbat se scale, aspect barqarar', () => {
  const l = computeBillReminderLayout(model());
  assert.equal(l.designWidth, 1080);
  assert.ok(Math.abs(l.height / l.designHeight - 1600 / 1080) < 0.001);
  assert.ok(Math.abs(l.scale - 1600 / 1080) < 1e-9);
});

test('3 layout commands design space mein, text kata nahi', () => {
  const l = computeBillReminderLayout(model({ displayName: 'A'.repeat(60) }));
  for (const c of l.commands) {
    if (c.maxWidth) assert.ok(c.maxWidth <= 1080 - 128, `${c.text} ${c.maxWidth}`);
    if (typeof c.x === 'number' && typeof c.w === 'number') assert.ok(c.x + c.w <= 1080);
  }
});

test('4 render ctx.scale 1600/1080 lagata hai', () => {
  const scales = [];
  renderBillReminder(stubCtx({ save() {}, restore() {}, scale: (x, y) => scales.push([x, y]) }), computeBillReminderLayout(model()));
  assert.equal(scales.length, 1);
  assert.ok(Math.abs(scales[0][0] - 1600 / 1080) < 1e-9);
  assert.equal(scales[0][0], scales[0][1]);
});

test('5 scale/save na ho to render crash nahi', () => {
  assert.doesNotThrow(() => renderBillReminder(stubCtx(), computeBillReminderLayout(model())));
});

test('6 generate PNG canvas aur return width 1600', async () => {
  let canvas;
  const documentRef = { createElement: () => (canvas = {
    width: 0, height: 0, getContext: () => stubCtx({ save() {}, restore() {}, scale() {} }),
    toBlob: (cb) => cb(new Blob(['x'], { type: 'image/png' })), toDataURL: () => 'data:image/png;base64,x'
  }) };
  const png = await generateBillReminderPNG(model(), { documentRef, fonts: null });
  assert.equal(canvas.width, 1600);
  assert.equal(png.width, 1600);
  assert.equal(png.height, canvas.height);
  assert.ok(png.height > 1600);
});

test('7 preview cache bhi layout width (1600) istemal karta hai', () => {
  assert.match(src, /canvas\.width = layout\.width; canvas\.height = layout\.height;/);
  assert.match(src, /cachedPng = \{ blob, filename: model\.filename, width: layout\.width, height: layout\.height \}/);
});

test('8 teeno stage 1600 chaure', () => {
  for (const stage of [1, 2, 3]) assert.equal(computeBillReminderLayout(model({ stage })).width, 1600);
});

test('9 waada+note par height scale ke saath barhti hai', () => {
  const bare = computeBillReminderLayout(model());
  const full = computeBillReminderLayout(model({ waada: '2026-12-20', note: 'test note' }));
  assert.ok(full.height > bare.height);
  assert.equal(full.width, 1600);
});

test('10 band button 44x44 gol, ellipse nahi', () => {
  assert.match(src, /\.bill-reminder-close\{[^}]*width:44px;height:44px/);
});

test('11 amount input dark mein bhi parha jaye (token rang)', () => {
  assert.match(src, /\.bill-reminder-field input\[data-br-amount\]\{color:var\(--ds-danger-strong/);
});

test('12 purana 1080 width pin baqi nahi', () => {
  assert.doesNotMatch(src, /BILL_REMINDER_WIDTH = 1080/);
  assert.doesNotMatch(src, /Width is fixed HD 1080/);
});
