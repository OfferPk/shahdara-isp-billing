// Package Reminder HD picture (owner spec 2026-12-18, final design).
// Pattern-fake fixtures only; the owner account default is asserted
// through the settings module, never re-typed here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PACKAGE_REMINDER_WIDTH, PACKAGE_REMINDER_HEIGHT, PACKAGE_REMINDER_COLORS,
  PACKAGE_REMINDER_URDU_LINES, PACKAGE_REMINDER_PAY_URDU,
  packageReminderButtonMarkup, buildPackageReminderModel,
  computePackageReminderLayout, renderPackageReminder,
  shareOrDownloadPackageReminder
} from '../package-reminder.js';
import {
  getDefaultDigitalPaymentsSettings, sanitizeDigitalPaymentsSettings,
  hasConfiguredDigitalPayments, formatDigitalPaymentWhatsAppText,
  formatDigitalPaymentReceiptNote
} from '../digital-payments-settings.js';

const cust = (extra = {}) => ({
  id: 'c-test-1', customerNumber: 7, name: 'Test Subscriber',
  packageSpeed: '5Mbps', phone: '03000000000', ...extra
});
const fakeSettings = {
  packageReminderAccountName: 'TEST ACCOUNT',
  packageReminderAccountNumber: '03001234567'
};

test('model: settings account wins, customer line is this customer only', () => {
  const m = buildPackageReminderModel(cust(), { settings: fakeSettings, amount: 1500 });
  assert.equal(m.accountName, 'TEST ACCOUNT');
  assert.equal(m.accountNumber, '03001234567');
  assert.match(m.customerLine, /#7 · Test Subscriber · 5Mbps · Due PKR 1,500/);
  assert.equal(m.filename, 'Package-Reminder-7.png');
  const bare = buildPackageReminderModel(cust({ name: '', packageSpeed: '' }), { settings: fakeSettings });
  assert.equal(bare.customerLine, '#7');
});

test('model: owner defaults apply when settings are absent or blank', () => {
  const defaults = getDefaultDigitalPaymentsSettings();
  assert.ok(defaults.packageReminderAccountName.length > 0);
  assert.match(defaults.packageReminderAccountNumber, /^03\d{9}$/);
  const m = buildPackageReminderModel(cust(), { settings: { packageReminderAccountName: '  ', packageReminderAccountNumber: '' } });
  assert.equal(m.accountName, defaults.packageReminderAccountName);
  assert.equal(m.accountNumber, defaults.packageReminderAccountNumber);
});

test('settings: sanitize ?? fallback, changed values survive (backup section)', () => {
  const defaults = getDefaultDigitalPaymentsSettings();
  const blank = sanitizeDigitalPaymentsSettings({});
  assert.equal(blank.packageReminderAccountName, defaults.packageReminderAccountName);
  assert.equal(blank.packageReminderAccountNumber, defaults.packageReminderAccountNumber);
  const empty = sanitizeDigitalPaymentsSettings({ packageReminderAccountName: '', packageReminderAccountNumber: ' ' });
  assert.equal(empty.packageReminderAccountName, defaults.packageReminderAccountName);
  assert.equal(empty.packageReminderAccountNumber, defaults.packageReminderAccountNumber);
  const changed = sanitizeDigitalPaymentsSettings(fakeSettings);
  assert.equal(changed.packageReminderAccountName, 'TEST ACCOUNT');
  assert.equal(changed.packageReminderAccountNumber, '03001234567');
  // A changed package account differs from factory, so the existing
  // settings.digitalPayments backup section carries it (core.js).
  assert.notDeepEqual(changed, sanitizeDigitalPaymentsSettings(defaults));
});

test('settings: default never leaks into receipts / WhatsApp drafts', () => {
  const defaults = getDefaultDigitalPaymentsSettings();
  assert.equal(hasConfiguredDigitalPayments(defaults), false);
  assert.equal(formatDigitalPaymentWhatsAppText(defaults), '');
  assert.equal(formatDigitalPaymentReceiptNote(defaults), '');
});

test('layout: HD 1080, final-design elements, fit-checked Urdu/account', () => {
  const layout = computePackageReminderLayout(
    buildPackageReminderModel(cust(), { settings: fakeSettings, amount: 1500 }));
  assert.equal(layout.width, PACKAGE_REMINDER_WIDTH);
  assert.equal(layout.width, 1080);
  assert.equal(layout.height, PACKAGE_REMINDER_HEIGHT);
  const texts = layout.commands
    .filter((c) => c.type === 'text' || c.type === 'fitText')
    .map((c) => c.text).join('\n');
  assert.match(texts, /SHAHDARA FIBER NETWORK/);
  assert.match(texts, /PACKAGE REMINDER/);
  assert.match(texts, /ادائیگی کی یاد دہانی/);
  for (const line of PACKAGE_REMINDER_URDU_LINES) assert.ok(texts.includes(line), line);
  assert.ok(texts.includes(PACKAGE_REMINDER_PAY_URDU));
  assert.match(texts, /Account Name:/);
  assert.match(texts, /TEST ACCOUNT/);
  assert.match(texts, /Account Number:/);
  assert.match(texts, /03001234567/);
  assert.match(texts, /Shahdara Fiber Network · Shukriya!/);
  // Golden bell + clock badge + hand/notes are vector commands.
  const bell = layout.commands.find((c) => c.type === 'bell');
  assert.equal(bell.fill, PACKAGE_REMINDER_COLORS.bellGold);
  assert.ok(layout.commands.some((c) => c.type === 'clockBadge'));
  assert.ok(layout.commands.some((c) => c.type === 'handNotes'));
  assert.ok(layout.commands.some((c) => c.type === 'fiberMotif'));
  // Brand pills: Easypaisa green mark, JazzCash yellow+red on white.
  const pills = layout.commands.filter((c) => c.type === 'brandPill');
  assert.deepEqual(pills.map((p) => p.brand), ['easypaisa', 'jazzcash']);
  assert.equal(pills[0].fill, '#ffffff');
  assert.equal(pills[1].fill, '#ffffff');
  assert.equal(pills[1].mark, PACKAGE_REMINDER_COLORS.jazzYellow);
  assert.equal(pills[1].mark2, PACKAGE_REMINDER_COLORS.jazzRed);
  // Every fitText stays inside the canvas width (never clipped).
  for (const c of layout.commands.filter((x) => x.type === 'fitText')) {
    assert.ok(c.maxWidth > 0 && c.maxWidth <= layout.width, c.text);
    assert.ok(c.minSize < c.size, c.text);
    if (c.align === 'center') assert.ok(c.maxWidth <= layout.width - 112, c.text);
    if (c.align === 'left') assert.ok(c.x + c.maxWidth <= layout.width, c.text);
  }
  const urdu = layout.commands.filter((c) => c.type === 'fitText' && PACKAGE_REMINDER_URDU_LINES.includes(c.text));
  assert.equal(urdu.length, 2);
  assert.ok(urdu.every((c) => c.fill === PACKAGE_REMINDER_COLORS.navy && c.rtl));
});

test('render executes on a stub ctx and fitText shrinks long lines', () => {
  const drawn = [];
  const ctx = {
    font: '', fillStyle: '', strokeStyle: '', lineWidth: 1, textAlign: '', direction: '', globalAlpha: 1, lineCap: '',
    fillRect() {}, beginPath() {}, rect() {}, roundRect() {}, fill() {}, stroke() {},
    moveTo() {}, lineTo() {}, quadraticCurveTo() {}, arc() {}, ellipse() {},
    save() {}, restore() {}, translate() {}, rotate() {}, closePath() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    measureText(t) {
      const size = Number(this.font.match(/(\d+)px/)?.[1] || 10);
      return { width: t.length * size * 0.9 };
    },
    fillText(t, x, y) { drawn.push({ t, font: this.font }); }
  };
  const layout = computePackageReminderLayout(
    buildPackageReminderModel(cust(), { settings: fakeSettings, amount: 1500 }));
  renderPackageReminder(ctx, layout);
  assert.ok(drawn.some((d) => d.t === PACKAGE_REMINDER_PAY_URDU));
  assert.ok(drawn.some((d) => d.t === 'Easypaisa'));
  assert.ok(drawn.some((d) => d.t === 'JazzCash'));
  assert.ok(drawn.some((d) => d.t === '500'));
  // The long green-box Urdu line shrank below its start size to fit.
  const pay = drawn.find((d) => d.t === PACKAGE_REMINDER_PAY_URDU);
  assert.ok(Number(pay.font.match(/(\d+)px/)[1]) < 52, pay.font);
});

test('share: files only, no url; cancel does not download', async () => {
  let shared = null;
  const nav = { canShare: () => true, share: async (arg) => { shared = arg; } };
  const blob = new Blob(['x'], { type: 'image/png' });
  assert.equal(await shareOrDownloadPackageReminder(
    { blob, filename: 'Package-Reminder-7.png' }, { navigatorRef: nav }), 'shared');
  assert.ok(!('url' in shared));
  assert.equal(shared.files[0].name, 'Package-Reminder-7.png');
  assert.equal(shared.title, 'Package Reminder');
  const abortNav = { canShare: () => true, share: async () => { const e = new Error('x'); e.name = 'AbortError'; throw e; } };
  assert.equal(await shareOrDownloadPackageReminder(
    { blob, filename: 'f.png' }, { navigatorRef: abortNav }), 'cancelled');
});

test('button markup + wiring pinned in source', () => {
  assert.match(packageReminderButtonMarkup(cust()), /data-package-reminder="c-test-1"[^>]*><span aria-hidden="true">🔔<\/span> <span class="package-reminder-label">Package Reminder<\/span>/);
  assert.equal(packageReminderButtonMarkup(cust({ archived: true })), '');
  assert.equal(packageReminderButtonMarkup(null), '');
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  // Every Quick Collect card + every Dues List (Top Defaulters) card.
  assert.match(read('nav-quick-collect.js'), /packageReminderButtonMarkup\(c,/);
  assert.match(read('dashboard-top-defaulters.js'), /packageReminderButtonMarkup\(acc,/);
  // Single-tap delegation wired once in app.js.
  assert.match(read('app.js'), /setupPackageReminder\(/);
  assert.match(read('package-reminder.js'), /\[data-package-reminder\]/);
  // Settings fields are JS-injected; index.html stays untouched.
  const settings = read('digital-payments-settings.js');
  assert.match(settings, /settingPackageReminderAccountName/);
  assert.match(settings, /settingPackageReminderAccountNumber/);
  assert.match(settings, /packageNameInput\.value = settings\.packageReminderAccountName/);
  assert.match(settings, /packageReminderAccountName: packageNameInput\?\.value/);
  assert.ok(!read('index.html').includes('settingPackageReminder'));
  // No internet asset / embedded reference image in the module.
  const mod = read('package-reminder.js');
  assert.ok(!/https?:\/\//.test(mod), 'offline only');
  assert.ok(!/\.webp|data:image/.test(mod), 'reference image is not embedded');
});

test('button: 44px class guaranteed, customer aria-label, no-id renders nothing', () => {
  const bare = packageReminderButtonMarkup(cust(), 'qc3-action-btn');
  assert.match(bare, /class="qc3-action-btn package-reminder-btn"/);
  assert.match(bare, /aria-label="Package Reminder — Test Subscriber — is mahine 0/);
  assert.equal(packageReminderButtonMarkup(cust({ id: '' })), '');
  assert.equal(packageReminderButtonMarkup(cust({ id: null })), '');
  const mod = readFileSync(new URL('../package-reminder.js', import.meta.url), 'utf8');
  assert.match(mod, /\.package-reminder-btn\{[^}]*min-height:44px/);
  assert.match(mod, /\.package-reminder-btn:focus-visible/);
});

test('model/share edges: infinite due, filename sanitize, null blob, canShare throw', async () => {
  const m = buildPackageReminderModel(cust({ customerNumber: '7/8 x' }), { settings: fakeSettings, amount: Infinity });
  assert.ok(!m.customerLine.includes('Due'));
  assert.equal(m.filename, 'Package-Reminder-7-8-x.png');
  assert.equal(await shareOrDownloadPackageReminder({ blob: null, filename: 'f.png' }), 'error');
  let downloaded = '';
  const doc = { createElement: () => ({ click() { downloaded = this.download; }, remove() {} }), body: { appendChild() {} } };
  const url = { createObjectURL: () => 'blob:x', revokeObjectURL() {} };
  const nav = { canShare: () => { throw new Error('no'); }, share: async () => {} };
  const blob = new Blob(['x'], { type: 'image/png' });
  assert.equal(await shareOrDownloadPackageReminder(
    { blob, filename: 'a/b.png' }, { navigatorRef: nav, documentRef: doc, urlRef: url }), 'downloaded');
  assert.equal(downloaded, 'a-b.png');
});
