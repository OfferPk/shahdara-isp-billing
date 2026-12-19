// Installation PWA-install / help-guide / QA-loader JS batch (20 fixes).
// Pattern-fake only: no customer data, no storage, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isStandaloneMode, parsePwaActionFromUrl, parsePwaCustomerIdFromUrl,
  executePwaAction, decideSwUpdateCheck, swUpdateCheckDay,
  readSwUpdateCheckRecord, swUpdateVersionFromScriptUrl,
  swUpdateVersionFromCacheName, decideSwUpdatePrompt,
  requestSwUpdateActivation, createSwUpdateReloadGuard,
  isSwUpdatePromptBusy, createLazyModalController, deferLowPriorityInit,
} from '../nav-pwa.js';
import {
  helpButtonMarkup, helpTopicContent, searchHelpTopics,
  handbookIndexListHtml, openHelpTopic, closeHelpGuide,
  renderHandbookIndex, openHandbookIndex, initHelpGuides,
} from '../help-guide.js';
import { loadQaSetups, isQaSetupsLoaded, resetQaLoaderForTests } from '../lazy-qa.js';

test('1 standalone needs real boolean / real android-app referrer', () => {
  assert.equal(isStandaloneMode({ matchMedia: () => ({ matches: false }), navigator: { standalone: 'false' }, document: { referrer: 'https://x.test/?r=android-app://evil' } }), false);
  assert.equal(isStandaloneMode({ matchMedia: () => ({ matches: 'false' }), navigator: {}, document: { referrer: '' } }), false);
  assert.equal(isStandaloneMode({ navigator: { standalone: true }, document: {} }), true);
});
test('2 action delimiter forged refused, encoded valid folds', () => {
  assert.equal(parsePwaActionFromUrl('#quick-collect.evil'), null);
  assert.equal(parsePwaActionFromUrl('?action=add-customer.evil'), null);
  assert.equal(parsePwaActionFromUrl('?action=quick%2Dcollect'), 'quick-collect');
  assert.equal(parsePwaActionFromUrl('#quick-collect/seed-003'), 'quick-collect');
});
test('3 customer id placeholder/proto/encoded-slash/bidi refused', () => {
  assert.equal(parsePwaCustomerIdFromUrl('#quick-collect/undefined'), null);
  assert.equal(parsePwaCustomerIdFromUrl('#quick-collect/__proto__'), null);
  assert.equal(parsePwaCustomerIdFromUrl('#quick-collect/a%2Fb'), null);
  assert.equal(parsePwaCustomerIdFromUrl('#quick-collect/%E2%80%AEabc'), null);
  assert.equal(parsePwaCustomerIdFromUrl('#quick-collect/seed-003'), 'seed-003');
});
test('4 execute null context safe, action case/underscore folds', () => {
  let n = 0;
  assert.equal(executePwaAction('quick-collect', null), false);
  assert.equal(executePwaAction(' QUICK_COLLECT ', { onQuickCollect: () => n++ }), true);
  assert.equal(n, 1);
  assert.equal(executePwaAction('add-customer', []), false);
});
test('5 update-check throttle strict now/count/last and record shape', () => {
  const now = new Date(2026, 11, 19, 12).getTime();
  const day = swUpdateCheckDay(now);
  assert.equal(decideSwUpdateCheck({ now: NaN }).allowed, false);
  assert.equal(decideSwUpdateCheck({ now, record: { day, count: 1, last: now + 86400000 } }).allowed, true);
  assert.equal(decideSwUpdateCheck({ now, record: { day, count: '2.9', last: 0 } }).record.count, 1);
  assert.equal(readSwUpdateCheckRecord({ getItem: () => '[]' }), null);
  assert.equal(readSwUpdateCheckRecord({ getItem: () => '{"day":1,"count":"x","last":"y"}' }), null);
});
test('6 version identity malformed/uppercase/whitespace', () => {
  assert.notEqual(swUpdateVersionFromScriptUrl('./sw.js?v=%E0%A4%A'), undefined);
  assert.equal(swUpdateVersionFromCacheName('shahdara-isp-billing-v37-ABCDEF0123'), 'swu-abcdef0123');
  assert.equal(decideSwUpdatePrompt({ waitingVersion: '  ' }), false);
  assert.equal(decideSwUpdatePrompt({ waitingVersion: ' 2.0.0 ', dismissedVersion: '2.0.0' }), false);
});
test('7 activation/reload/busy never crash or stick', () => {
  assert.equal(requestSwUpdateActivation({ postMessage: () => { throw new Error('gone'); } }), false);
  assert.equal(isSwUpdatePromptBusy({ hasOpenDialog: 'false' }), false);
  const guard = createSwUpdateReloadGuard();
  assert.equal(guard.reloadOnce(() => { throw new Error('x'); }), false);
  let n = 0;
  assert.equal(guard.reloadOnce(() => n++), true);
  assert.equal(n, 1);
});
test('8 lazy controller then/symbol no init, defer null options safe', () => {
  let made = 0;
  const controller = createLazyModalController(() => { made++; return { open: () => 1 }; });
  assert.equal(controller.then, undefined);
  assert.equal(controller[Symbol.toPrimitive], undefined);
  assert.equal(made, 0);
  deferLowPriorityInit(() => {}, null);
});
test('9 help button markup escapes forged topic', () => {
  const html = helpButtonMarkup('x"><script>alert(1)</script>');
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('data-help="x">'));
});
test('10 proto/constructor topics refused', () => {
  assert.equal(helpTopicContent('__proto__'), null);
  assert.equal(helpTopicContent('constructor'), null);
  assert.equal(helpTopicContent('toString'), null);
  assert.notEqual(helpTopicContent('optical_rx', 'en'), null);
});
test('11 lang folds case/space, forged lang falls back', () => {
  assert.deepEqual(helpTopicContent('optical_rx', ' UR '), helpTopicContent('optical_rx', 'ur'));
  assert.equal(helpTopicContent('optical_rx', { toString: () => 'ur' }).title,
    helpTopicContent('optical_rx', 'en').title);
});
test('12 search NFKC fullwidth and bidi/zero-width folds', () => {
  assert.ok(searchHelpTopics('ＯＰＴＩＣＡＬ').some(r => r.key === 'optical_rx'));
  assert.ok(searchHelpTopics('\u202eoptical\u200b').some(r => r.key === 'optical_rx'));
});
test('13 handbook list null/forged/duplicate guarded', () => {
  assert.ok(handbookIndexListHtml(null).includes('help-guide-empty'));
  const html = handbookIndexListHtml([null,
    { key: 'optical_rx', title: 'Rx' }, { key: 'optical_rx', title: 'Rx2' },
    { key: 'forged', title: 'F' }, { key: 'x"><b>', title: undefined }]);
  assert.equal((html.match(/data-help="optical_rx"/g) || []).length, 1);
  assert.ok(!html.includes('forged') && !html.includes('undefined'));
});
test('14 dialog show/close throw never breaks host screen', () => {
  const els = {
    helpGuideDialog: { showModal: () => { throw new Error('open'); }, close: () => { throw new Error('close'); } },
    helpGuideTitle: {}, helpGuideBody: {}, helpGuideIndex: {},
  };
  const doc = { getElementById: id => els[id] || null };
  assert.equal(openHelpTopic('optical_rx', doc), false);
  assert.equal(closeHelpGuide(doc), false);
});
test('15 handbook render/open DOM throw safe', () => {
  const doc = { getElementById: () => { throw new Error('dom'); } };
  assert.equal(renderHandbookIndex(doc, 'x'), -1);
  assert.equal(openHandbookIndex(doc), false);
});
test('16 init wiring failure can retry', () => {
  const bad = { getElementById: () => null, addEventListener: () => { throw new Error('wire'); } };
  assert.equal(initHelpGuides(bad), false);
  const good = { getElementById: () => null, addEventListener: () => {} };
  assert.equal(initHelpGuides(good), true);
});
test('17 QA null module rejected, not loaded', async () => {
  resetQaLoaderForTests();
  await assert.rejects(() => loadQaSetups(() => Promise.resolve(null)));
  assert.equal(isQaSetupsLoaded(), false);
});
test('18 QA array/primitive module rejected, retry works', async () => {
  resetQaLoaderForTests();
  await assert.rejects(() => loadQaSetups(() => Promise.resolve([])));
  await assert.rejects(() => loadQaSetups(() => Promise.resolve('mod')));
  const mod = await loadQaSetups(() => Promise.resolve({ marker: true }));
  assert.equal(mod.marker, true);
  assert.equal(isQaSetupsLoaded(), true);
});
test('19 QA reset during flight: old resolve does not mark loaded', async () => {
  resetQaLoaderForTests();
  let resolveOld;
  const old = loadQaSetups(() => new Promise(r => { resolveOld = r; }));
  await Promise.resolve(); await Promise.resolve();
  resetQaLoaderForTests();
  resolveOld({ marker: 'old' });
  await old.catch(() => {});
  assert.equal(isQaSetupsLoaded(), false);
});
test('20 QA reset during flight: old reject does not clear fresh cache', async () => {
  resetQaLoaderForTests();
  let rejectOld;
  const old = loadQaSetups(() => new Promise((_, r) => { rejectOld = r; }));
  await Promise.resolve(); await Promise.resolve();
  resetQaLoaderForTests();
  let imports = 0;
  const fresh = loadQaSetups(() => { imports++; return Promise.resolve({ marker: 'fresh' }); });
  rejectOld(new Error('old fail'));
  await old.catch(() => {});
  assert.equal((await fresh).marker, 'fresh');
  assert.equal((await loadQaSetups(() => { imports++; return Promise.resolve({ marker: 'other' }); })).marker, 'fresh');
  assert.equal(imports, 1);
});
