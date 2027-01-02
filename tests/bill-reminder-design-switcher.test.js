// Bill Reminder Design Switcher + Custom Template Builder
// (Chief Phase 2, 2026-12-22). Pattern-fake fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  buildBillReminderModel, computeBillReminderLayout,
  computeBillReminderLayoutForStyle, renderBillReminder, generateBillReminderPNG
} from '../bill-reminder.js';
import {
  BUILTIN_BILL_REMINDER_STYLES, sanitizeBillReminderDesigns,
  sanitizeBillReminderTemplate, loadBillReminderDesigns, saveBillReminderDesigns,
  resolveBillReminderStyle, sectionPrefsForStyle, upsertBillReminderTemplate,
  deleteBillReminderTemplate, setDefaultBillReminderStyle,
  resetBillReminderDesignToClassic, setBillReminderSectionPref,
  isDefaultBillReminderDesigns
} from '../bill-reminder-design.js';
import { createInitialState, createJsonBackup, previewJsonBackupMerge } from '../core.js';

const cust = () => ({
  id: 'c1', customerNumber: '000', name: 'Pattern Fake', mohalla: 'Pattern Area',
  phone: '0300 0000000', packageSpeed: '5 Mbps'
});
const model = (extra = {}) => buildBillReminderModel(cust(), {
  month: '2026-12', stage: 1, amount: 1500, today: '2026-12-10',
  billingNumber: '0300 0000000', ...extra
});
const hash = (cmds) => createHash('sha256').update(JSON.stringify(cmds)).digest('hex');
const texts = (layout) => layout.commands.filter((c) => c.type === 'text' || c.type === 'pill').map((c) => c.text);
const src = readFileSync(new URL('../bill-reminder.js', import.meta.url), 'utf8');
const fakeStorage = (initial = {}) => {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    map
  };
};
const customTpl = (extra = {}) => ({
  id: 'my-style', name: 'My Style', headerFrom: '#0c4a6e', headerTo: '#0284c7',
  accent: '#0284c7', amountColor: '#0369a1', bgMode: 'tint', layout: 'framed',
  radius: 'shadow', urduBold: true, showFlag: true, showOverdue: true,
  showPaymentMethods: true, showContacts: true, showPackageDetails: true,
  showDueAmount: true, subtitle: '', messageOverride: '', ...extra
});

// Classic baseline: Chief Saad doosra number hukm 2027-01-02 ke baad fresh
// naap (pattern-fake model above); is se pehle wala hash superseded.
test('1 Classic default exact card (teeno stage hash barabar)', () => {
  const expected = {
    1: '10f12c696019309424faf36f9924f6b9515d963c5e4438766c590ab021a53ad0',
    2: '7dca16f2fb816bf2e7b96ef3f539768dbd664668a086f546fd36878d9a9f0609',
    3: 'fddd87ef80626e59b13a6a27a3f6d1cd6b156c8fedaf83ea2eda7f8e4942b6c5'
  };
  for (const stage of [1, 2, 3]) {
    const layout = computeBillReminderLayout(model({ stage }));
    assert.equal(layout.width, 1600);
    assert.equal(layout.height, 3161);
    assert.equal(hash(layout.commands), expected[stage], `stage ${stage}`);
    assert.ok(!layout.commands.some((c) => c.type === 'flag'), 'Classic mein flag kabhi nahi');
  }
});

test('2 Classic style delegate bhi exact wahi layout', () => {
  const classic = BUILTIN_BILL_REMINDER_STYLES[0];
  assert.equal(classic.id, 'classic');
  assert.deepEqual(
    computeBillReminderLayoutForStyle(model(), classic),
    computeBillReminderLayout(model())
  );
});

test('3 Classic section toggles: height exact 84/252/336 kam, khaali jagah nahi', () => {
  const full = computeBillReminderLayout(model());
  const pkgOff = computeBillReminderLayout(model(), { showPackageDetails: false });
  const dueOff = computeBillReminderLayout(model(), { showDueAmount: false });
  const bothOff = computeBillReminderLayout(model(), { showPackageDetails: false, showDueAmount: false });
  assert.equal(full.designHeight - pkgOff.designHeight, 84);
  assert.equal(full.designHeight - dueOff.designHeight, 252);
  assert.equal(full.designHeight - bothOff.designHeight, 336);
  assert.ok(!texts(pkgOff).includes('5 Mbps'));
  assert.ok(!texts(dueOff).some((t) => t.includes('DUE AMOUNT')));
  assert.ok(!texts(bothOff).some((t) => t.includes('DUE AMOUNT') || t === '5 Mbps'));
  // Neeche wala hissa oopar shift: Urdu box ki y exact kam.
  const urduY = (l) => l.commands.find((c) => c.type === 'text' && c.text.includes('السلام')).y;
  assert.equal(urduY(full) - urduY(bothOff), 336);
});

test('4 paanch built-in styles, Classic pehla/default', () => {
  assert.deepEqual(BUILTIN_BILL_REMINDER_STYLES.map((s) => s.id),
    ['classic', 'dark-gold-vip', 'emerald-official', 'soft-minimal', 'high-alert']);
  assert.equal(sanitizeBillReminderDesigns(null).defaultStyleId, 'classic');
});

test('5 Dark Gold VIP aur Emerald Official ke tay rang', () => {
  const gold = BUILTIN_BILL_REMINDER_STYLES[1];
  assert.equal(gold.headerFrom, '#0f172a'); assert.equal(gold.headerTo, '#1e293b');
  assert.equal(gold.accent, '#f59e0b'); assert.equal(gold.amountColor, '#f59e0b');
  const emerald = BUILTIN_BILL_REMINDER_STYLES[2];
  assert.equal(emerald.headerFrom, '#064e3b'); assert.equal(emerald.headerTo, '#047857');
});

test('6 har built-in style HD 1600, signature rang, flag maujood', () => {
  for (const style of BUILTIN_BILL_REMINDER_STYLES) {
    const layout = computeBillReminderLayoutForStyle(model(), style);
    assert.equal(layout.width, 1600, style.id);
    assert.ok(layout.height > 1600, style.id);
    if (style.id !== 'classic') {
      assert.ok(layout.commands.some((c) => c.type === 'flag'), `${style.id} flag`);
      assert.ok(JSON.stringify(layout.commands).includes(style.headerFrom), `${style.id} header rang`);
      assert.ok(texts(layout).some((t) => t.includes('Cash · Easypaisa · JazzCash')), `${style.id} payment`);
      assert.ok(texts(layout).some((t) => t.includes('سعد')), `${style.id} Saad`);
      assert.ok(texts(layout).some((t) => t.includes('عاقب عباسی')), `${style.id} Aqib Abbasi`);
    }
  }
});

test('7 toggle matrix: har style x 4 halatein, reflow saaf', () => {
  for (const style of BUILTIN_BILL_REMINDER_STYLES) {
    const on = computeBillReminderLayoutForStyle(model(), style);
    const pkgOff = computeBillReminderLayoutForStyle(model(), style, { showPackageDetails: false });
    const dueOff = computeBillReminderLayoutForStyle(model(), style, { showDueAmount: false });
    const bothOff = computeBillReminderLayoutForStyle(model(), style, { showPackageDetails: false, showDueAmount: false });
    assert.ok(pkgOff.designHeight < on.designHeight, `${style.id} pkg height`);
    assert.ok(dueOff.designHeight < on.designHeight, `${style.id} due height`);
    assert.ok(bothOff.designHeight < pkgOff.designHeight, `${style.id} both height`);
    assert.ok(!texts(bothOff).some((t) => t.includes('DUE AMOUNT')), style.id);
    assert.ok(texts(bothOff).some((t) => t.includes('SHAHDARA')), `${style.id} card mukammal`);
    for (const c of bothOff.commands) {
      if (typeof c.x === 'number' && typeof c.w === 'number') assert.ok(c.x + c.w <= 1080, `${style.id} overflow`);
    }
  }
});

test('8 custom template sanitizer: kharab hex/enum/bool mehfooz, unknown gira', () => {
  const tpl = sanitizeBillReminderTemplate(customTpl({
    headerFrom: 'red', bgMode: 'neon', layout: 'wild', radius: 'round',
    showFlag: 'yes', showDueAmount: false, junk: 'drop'
  }));
  assert.equal(tpl.headerFrom, '#2e1065');
  assert.equal(tpl.bgMode, 'light'); assert.equal(tpl.layout, 'classic-header');
  assert.equal(tpl.radius, 'rounded'); assert.equal(tpl.showFlag, true);
  assert.equal(tpl.showDueAmount, false);
  assert.equal(tpl.junk, undefined);
});

test('9 built-in id overwrite aur khaali naam refusal', () => {
  assert.equal(sanitizeBillReminderTemplate(customTpl({ id: 'classic' })), null);
  assert.equal(sanitizeBillReminderTemplate(customTpl({ name: '  ' })), null);
  assert.equal(sanitizeBillReminderTemplate(null), null);
});

test('10 purana template (section field ghayab) default ON', () => {
  const old = customTpl();
  delete old.showPackageDetails; delete old.showDueAmount;
  const tpl = sanitizeBillReminderTemplate(old);
  assert.equal(tpl.showPackageDetails, true);
  assert.equal(tpl.showDueAmount, true);
});

test('11 save/reload dedicated key par barqarar', () => {
  const storage = fakeStorage();
  const state = upsertBillReminderTemplate(sanitizeBillReminderDesigns(null),
    customTpl({ showDueAmount: false })).state;
  assert.equal(saveBillReminderDesigns(state, storage).ok, true);
  const loaded = loadBillReminderDesigns(storage);
  assert.equal(loaded.templates.length, 1);
  assert.equal(loaded.templates[0].showDueAmount, false);
  assert.ok(storage.map.has('sisp_bill_reminder_designs_v1'));
});

test('12 kharab JSON par Classic default, crash nahi', () => {
  const storage = fakeStorage({ sisp_bill_reminder_designs_v1: '{broken' });
  assert.deepEqual(loadBillReminderDesigns(storage),
    { templates: [], defaultStyleId: 'classic', sectionPrefs: {} });
});

test('13 quota fail par ok:false, draft/state mehfooz', () => {
  const storage = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
  const result = saveBillReminderDesigns(sanitizeBillReminderDesigns(null), storage);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'quota');
});

test('14 Set as Default built-in/custom, Reset to Classic dono ON', () => {
  let state = upsertBillReminderTemplate(sanitizeBillReminderDesigns(null), customTpl()).state;
  state = setBillReminderSectionPref(state, 'classic', { showPackageDetails: false, showDueAmount: false });
  assert.deepEqual(sectionPrefsForStyle(state, 'classic'),
    { showPackageDetails: false, showDueAmount: false });
  state = setDefaultBillReminderStyle(state, 'my-style').state;
  assert.equal(state.defaultStyleId, 'my-style');
  state = setDefaultBillReminderStyle(state, 'dark-gold-vip').state;
  assert.equal(state.defaultStyleId, 'dark-gold-vip');
  assert.equal(setDefaultBillReminderStyle(state, 'missing').ok, false);
  state = resetBillReminderDesignToClassic(state);
  assert.equal(state.defaultStyleId, 'classic');
  assert.deepEqual(sectionPrefsForStyle(state, 'classic'),
    { showPackageDetails: true, showDueAmount: true });
  assert.equal(state.templates.length, 1, 'reset custom template nahi mitata');
});

test('15 custom edit/delete, built-in delete refusal, default delete par Classic', () => {
  let state = upsertBillReminderTemplate(sanitizeBillReminderDesigns(null), customTpl()).state;
  state = upsertBillReminderTemplate(state, customTpl({ name: 'Renamed' })).state;
  assert.equal(state.templates.length, 1);
  assert.equal(state.templates[0].name, 'Renamed');
  const refused = deleteBillReminderTemplate(state, 'classic');
  assert.equal(refused.ok, false); assert.equal(refused.reason, 'builtin');
  state = setDefaultBillReminderStyle(state, 'my-style').state;
  const deleted = deleteBillReminderTemplate(state, 'my-style');
  assert.equal(deleted.ok, true);
  assert.equal(deleted.state.templates.length, 0);
  assert.equal(deleted.state.defaultStyleId, 'classic');
});

test('16 ghayab default id Classic par girta hai', () => {
  const state = sanitizeBillReminderDesigns({ templates: [], defaultStyleId: 'ghost' });
  assert.equal(state.defaultStyleId, 'classic');
  assert.equal(resolveBillReminderStyle(state, 'ghost').id, 'classic');
});

test('17 builder toggles: flag/overdue/payment/contact OFF par hissa ghayab', () => {
  const tpl = sanitizeBillReminderTemplate(customTpl({
    showFlag: false, showOverdue: false, showPaymentMethods: false, showContacts: false
  }));
  const layout = computeBillReminderLayoutForStyle(model(), tpl);
  assert.ok(!layout.commands.some((c) => c.type === 'flag'));
  assert.ok(!texts(layout).some((t) => t.includes('Cash · Easypaisa')));
  assert.ok(!texts(layout).some((t) => t.includes('سعد')));
  assert.ok(!texts(layout).some((t) => t.includes('دن گزر گئے')));
  const on = computeBillReminderLayoutForStyle(model(), sanitizeBillReminderTemplate(customTpl()));
  assert.ok(layout.designHeight < on.designHeight);
});

test('18 message override: khaali=automatic stage Urdu, bhara=override', () => {
  const auto = computeBillReminderLayoutForStyle(model(),
    sanitizeBillReminderTemplate(customTpl()));
  assert.ok(texts(auto).some((t) => t.includes('السلام')));
  const custom = computeBillReminderLayoutForStyle(model(),
    sanitizeBillReminderTemplate(customTpl({ messageOverride: 'Pattern custom paigham' })));
  assert.ok(texts(custom).some((t) => t.includes('Pattern custom paigham')));
});

test('19 Urdu Standard vs Bold Nastaliq 700', () => {
  const bold = computeBillReminderLayoutForStyle(model(),
    sanitizeBillReminderTemplate(customTpl({ urduBold: true })));
  const standard = computeBillReminderLayoutForStyle(model(),
    sanitizeBillReminderTemplate(customTpl({ urduBold: false })));
  assert.ok(bold.commands.some((c) => c.font?.includes('700 40px')));
  assert.ok(standard.commands.some((c) => c.font?.includes('400 40px')));
});

test('20 layout presets aur radius/shadow farq', () => {
  for (const layoutName of ['classic-header', 'framed', 'official-table', 'minimal']) {
    const layout = computeBillReminderLayoutForStyle(model(),
      sanitizeBillReminderTemplate(customTpl({ layout: layoutName })));
    assert.equal(layout.width, 1600, layoutName);
    assert.ok(texts(layout).some((t) => t.includes('DUE AMOUNT')), layoutName);
  }
  const shadow = computeBillReminderLayoutForStyle(model(),
    sanitizeBillReminderTemplate(customTpl({ radius: 'shadow' })));
  assert.ok(shadow.commands.some((c) => c.fill === 'rgba(0,0,0,0.35)'));
  const sharp = computeBillReminderLayoutForStyle(model(),
    sanitizeBillReminderTemplate(customTpl({ radius: 'sharp' })));
  assert.ok(sharp.commands.some((c) => c.type === 'roundRect' && c.r === 4));
});

test('21 background modes Light/Soft Tint/Dark', () => {
  const bgOf = (mode) => computeBillReminderLayoutForStyle(model(),
    sanitizeBillReminderTemplate(customTpl({ bgMode: mode }))).commands[0].fill;
  assert.equal(bgOf('light'), '#ffffff');
  assert.equal(bgOf('tint'), '#f0fdf7');
  assert.equal(bgOf('dark'), '#0f172a');
});

test('22 har style HD PNG generate width 1600 (stub canvas)', async () => {
  for (const style of BUILTIN_BILL_REMINDER_STYLES) {
    let canvas;
    const documentRef = {
      createElement: () => (canvas = {
        width: 0, height: 0,
        getContext: () => ({
          save() {}, restore() {}, scale() {}, fillRect() {}, beginPath() {},
          rect() {}, roundRect() {}, fill() {}, stroke() {}, moveTo() {}, lineTo() {},
          arc() {}, strokeRect() {}, createLinearGradient: () => ({ addColorStop() {} }),
          measureText: (t) => ({ width: t.length * 10 }), fillText() {}
        }),
        toBlob: (cb) => cb(new Blob(['x'], { type: 'image/png' })),
        toDataURL: () => 'data:image/png;base64,x'
      })
    };
    const layout = computeBillReminderLayoutForStyle(model(), style);
    const png = await generateBillReminderPNG(model(), { documentRef, fonts: null, layout });
    assert.equal(png.width, 1600, style.id);
    assert.equal(canvas.width, 1600, style.id);
    assert.equal(png.height, layout.height, style.id);
  }
});

test('23 flag renderer canvas par banta hai, Classic render achhoota', () => {
  const fills = [];
  const ctx = {
    save() {}, restore() {}, scale() {}, beginPath() {}, rect() {}, roundRect() {},
    fill() {}, stroke() {}, moveTo() {}, lineTo() {}, arc() {}, strokeRect() {},
    fillRect: (...a) => fills.push(a),
    createLinearGradient: () => ({ addColorStop() {} }),
    measureText: (t) => ({ width: t.length * 10 }), fillText() {}
  };
  const gold = BUILTIN_BILL_REMINDER_STYLES[1];
  assert.doesNotThrow(() => renderBillReminder(ctx, computeBillReminderLayoutForStyle(model(), gold)));
  assert.ok(fills.length > 3);
});

test('24 backup export/import round-trip toggles samet', () => {
  const designs = upsertBillReminderTemplate(sanitizeBillReminderDesigns(null),
    customTpl({ showPackageDetails: false })).state;
  const withDefault = setDefaultBillReminderStyle(designs, 'my-style').state;
  const backup = createJsonBackup(createInitialState(), new Date('2026-12-22T10:00:00Z'),
    { billReminderDesigns: withDefault });
  const doc = JSON.parse(backup);
  assert.equal(doc.settings.billReminderDesigns.templates[0].showPackageDetails, false);
  const preview = previewJsonBackupMerge(createInitialState(), backup, {
    currentBillReminderDesigns: sanitizeBillReminderDesigns(null),
    currentBillReminderDesignsStored: false
  });
  assert.equal(preview.counts.billReminderDesignsRestored, 1);
  assert.equal(preview.billReminderDesigns.defaultStyleId, 'my-style');
  assert.equal(preview.billReminderDesigns.templates[0].showPackageDetails, false);
});

test('25 default designs backup mein section nahi (purana shape)', () => {
  const backup = createJsonBackup(createInitialState(), new Date('2026-12-22T10:00:00Z'),
    { billReminderDesigns: sanitizeBillReminderDesigns(null) });
  assert.equal(JSON.parse(backup).settings?.billReminderDesigns, undefined);
  assert.equal(isDefaultBillReminderDesigns(null), true);
});

test('26 purana backup device designs achhootay chhorta hai', () => {
  const oldBackup = createJsonBackup(createInitialState(), new Date('2026-12-22T10:00:00Z'));
  const preview = previewJsonBackupMerge(createInitialState(), oldBackup, {
    currentBillReminderDesigns: upsertBillReminderTemplate(
      sanitizeBillReminderDesigns(null), customTpl()).state,
    currentBillReminderDesignsStored: true
  });
  assert.equal(preview.billReminderDesigns, null);
  assert.equal(preview.counts.billReminderDesignsRestored, 0);
});

test('27 backup conflict par device copy mehfooz + conflict note', () => {
  const incoming = upsertBillReminderTemplate(sanitizeBillReminderDesigns(null),
    customTpl({ id: 'incoming', name: 'Incoming' })).state;
  const backup = createJsonBackup(createInitialState(), new Date('2026-12-22T10:00:00Z'),
    { billReminderDesigns: incoming });
  const preview = previewJsonBackupMerge(createInitialState(), backup, {
    currentBillReminderDesigns: upsertBillReminderTemplate(
      sanitizeBillReminderDesigns(null), customTpl()).state,
    currentBillReminderDesignsStored: true
  });
  assert.equal(preview.billReminderDesigns, null);
  assert.ok(preview.conflicts.some((c) => /card designs differ/.test(c.field)));
});

test('28 modal wiring pin: pill bar preview se oopar, sections, builder', () => {
  const barAt = src.indexOf('data-br-style-bar');
  const canvasAt = src.indexOf('<canvas class="bill-reminder-preview"');
  assert.ok(barAt > 0 && barAt < canvasAt, 'Card Style pill bar preview ke oopar');
  assert.match(src, /\+ Custom Style/);
  assert.match(src, /data-br-section="package"/);
  assert.match(src, /data-br-section="due"/);
  assert.match(src, /Due Amount tasaveer mein nahi dikhega/);
  assert.match(src, /data-br-set-default/);
  assert.match(src, /data-br-reset-classic/);
  assert.match(src, /data-br-builder-save/);
  assert.match(src, /aria-live="polite"/);
  assert.match(src, /min-height:48px/);
});

test('29 style switch state/counter achhoota (source pin)', () => {
  const handler = src.slice(src.indexOf("const styleBtn = event.target.closest('[data-br-style]')"),
    src.indexOf("const stageBtn = event.target.closest('[data-br-stage]')"));
  assert.ok(!handler.includes('commitSend'), 'design action counter nahi barhata');
  assert.ok(!handler.includes('current.amount ='), 'amount achhoota');
  assert.ok(!handler.includes('current.note ='), 'note achhoota');
  assert.match(handler, /current\?\.sending \|\| current\?\.designBusy/);
});

test('30 section toggle cache invalidate + preview redraw (source pin)', () => {
  const at = src.indexOf("event.target.matches('[data-br-section]')");
  const slice = src.slice(at, at + 1400);
  assert.match(slice, /cachedPng = null/);
  assert.match(slice, /drawPreview\(\)/);
});
