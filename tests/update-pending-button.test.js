import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  SW_UPDATE_CHECK_INTERVAL_MS,
  SW_UPDATE_MAX_CHECKS_PER_DAY,
  decideSwUpdateCheck,
  swUpdateCheckOutcome,
  setupSwUpdatePrompt
} from '../nav-pwa.js';
import { TRANSLATIONS } from '../nav-language.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const HOUR = 60 * 60 * 1000;

test('update check throttle: max 3 a day, at least 4 hours apart', () => {
  const t0 = new Date(2026, 11, 16, 8, 0, 0).getTime();
  let decision = decideSwUpdateCheck({ now: t0, record: null });
  assert.equal(decision.allowed, true, 'first check of the day runs');
  assert.equal(decision.record.count, 1);

  decision = decideSwUpdateCheck({ now: t0 + HOUR, record: decision.record });
  assert.equal(decision.allowed, false, 'one hour later is too soon');
  assert.equal(decision.reason, 'too-soon');

  let record = { day: decision.record.day, count: 1, last: t0 };
  record = decideSwUpdateCheck({ now: t0 + 4 * HOUR, record }).record;
  assert.equal(record.count, 2, 'four hours later the second check runs');
  record = decideSwUpdateCheck({ now: t0 + 8 * HOUR, record }).record;
  assert.equal(record.count, SW_UPDATE_MAX_CHECKS_PER_DAY);
  const capped = decideSwUpdateCheck({ now: t0 + 12 * HOUR, record });
  assert.equal(capped.allowed, false, 'fourth check the same day is capped');
  assert.equal(capped.reason, 'daily-cap');

  const nextDay = decideSwUpdateCheck({ now: t0 + 24 * HOUR, record });
  assert.equal(nextDay.allowed, true, 'a new day resets the budget');
  assert.equal(nextDay.record.count, 1);
  assert.equal(SW_UPDATE_CHECK_INTERVAL_MS, 4 * HOUR);
});

test('manual check outcome is truthful, never a fake success', () => {
  assert.equal(swUpdateCheckOutcome({ hasWaiting: true }), 'pending');
  assert.equal(swUpdateCheckOutcome({ hasWaiting: false }), 'none');
  assert.equal(swUpdateCheckOutcome({ error: new Error('offline') }), 'failed');
  const navPwa = read('nav-pwa.js');
  assert.ok(!navPwa.includes("onToast('Offline cache is verified.')"), 'the old lying success toast is gone');
  assert.ok(navPwa.includes("checkForUpdate({ force: true })"), 'manual check bypasses the throttle');
});

test('pending bar markup: persistent, keyed i18n, under the header', () => {
  const index = read('index.html');
  const barAt = index.indexOf('id="swUpdatePendingBar"');
  assert.ok(barAt > index.indexOf('</header>'), 'bar sits under the header, app-wide');
  assert.ok(index.includes('data-i18n="sw_update_ready"'), 'label uses the existing keyed string');
  assert.ok(index.includes('id="swUpdatePendingBtn"'), 'update button exists');
  assert.ok(index.includes('id="swUpdatePendingSnooze"'), 'snooze button exists');
  const head = index.slice(0, index.indexOf('<body>'));
  assert.ok(!head.includes('registration.update()'), 'no unthrottled check on every open');
  const css = read('nav.css');
  assert.ok(css.includes('.sw-update-pending-bar[hidden]'), 'hidden guard beats the flex rule');
  assert.ok(!/\.sw-update-pending[^{]*\{[^}]*#[0-9a-f]{3,8}/i.test(css), 'bar CSS uses tokens, no new hex');
  assert.ok(TRANSLATIONS.en.sw_update_ready && TRANSLATIONS.ur.sw_update_ready, 'existing key both languages');
  const navPwa = read('nav-pwa.js');
  assert.ok(navPwa.includes('SW_UPDATE_STRINGS'), 'bar wording bilingual in-module, parity untouched');
});

test('worker waits: install does not skipWaiting, tap message still does', () => {
  const sw = read('sw.js');
  const install = sw.slice(sw.indexOf("addEventListener('install'"), sw.indexOf("addEventListener('activate'"));
  assert.ok(!install.includes('skipWaiting'), 'new worker waits for the owner tap');
  assert.ok(sw.includes("'SKIP_WAITING'"), 'tap activation message remains');
});

test('busy tap warns and never reloads mid-entry', () => {
  const worker = { scriptURL: 'https://x.test/sw.js?v=2.0.0', messages: [], postMessage(m) { this.messages.push(m); } };
  const registration = { waiting: worker, update: async () => {}, addEventListener: () => {} };
  const serviceWorker = {
    controller: {},
    addEventListener: () => {},
    getRegistration: async () => registration
  };
  const win = {
    navigator: { serviceWorker },
    location: { reloads: 0, reload() { this.reloads += 1; } },
    addEventListener: () => {},
    __swUpdatePending: { scriptURL: worker.scriptURL, hasController: true },
    __swUpdateRegistration: registration
  };
  const store = new Map();
  const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  const calls = [];
  const controller = setupSwUpdatePrompt({
    win, storage, onToast: (msg, opts) => calls.push({ msg, opts }), isBusy: () => true
  });
  assert.equal(controller.pendingVersion, '2.0.0', 'bar pending even while busy (non-blocking)');
  assert.equal(controller.refresh(), false, 'busy tap does not activate');
  assert.equal(win.location.reloads, 0, 'no reload mid-entry');
  assert.deepEqual(worker.messages, [], 'worker not asked to activate');
  assert.equal(calls.length, 1, 'owner is warned');
  assert.ok(calls[0].msg.includes('Finish the open entry first'));
});
