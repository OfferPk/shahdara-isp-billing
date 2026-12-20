// Update Refresh visible-entry-only root fix (2026-12-20 21:10 PKT).
// Chief phone report: Refresh answered "Finish the open entry first"
// with no entry open, again after the phase-5 lazy-placeholder fix.
// Probe-proven root: the busy check counted shell/section loading
// aria-busy (<main id="main">, sr-header, dashboard details, status
// regions, lazy trigger buttons) and dirty/busy nodes inside closed
// dialogs/details or hidden/inert/aria-hidden subtrees, stale
// disconnected nodes, and open-but-invisible dialogs. Busy now means
// visible entry work only; a real open dialog / visible dirty /
// saving-in-form still blocks, with a reason and a way out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  defaultSwUpdateBusyCheck, swUpdateBusyReason, swUpdateBusyMessage,
  setupSwUpdatePrompt, SW_UPDATE_STRINGS
} from '../nav-pwa.js';

function el(tag, opts = {}, parent = null) {
  const e = {
    tagName: tag.toUpperCase(), id: opts.id || '', hidden: !!opts.hidden, open: !!opts.open,
    isConnected: opts.isConnected !== false, parentElement: parent, children: [],
    attrs: opts.attrs || {}, className: opts.className || '', style: opts.style || {},
    _computed: opts.computed || null,
    getAttribute(n) { return n in this.attrs ? this.attrs[n] : null; },
    hasAttribute(n) { return n in this.attrs; },
    getBoundingClientRect() { return opts.rect || { width: 320, height: 200 }; }
  };
  e.classList = { contains: c => e.className.split(/\s+/).includes(c) };
  if (opts.checkVisibility) e.checkVisibility = opts.checkVisibility;
  if (parent) parent.children.push(e);
  return e;
}
function match(e, sel) {
  return sel.split(',').some(s => {
    s = s.trim();
    if (s === 'dialog[open]') return e.tagName === 'DIALOG' && e.open;
    if (s === '.is-dirty') return e.classList.contains('is-dirty');
    if (s === '[aria-busy="true"]') return e.attrs['aria-busy'] === 'true';
    return false;
  });
}
const winOf = all => ({
  document: {
    querySelector: sel => all.find(e => match(e, sel)) || null,
    querySelectorAll: sel => all.filter(e => match(e, sel)),
    getElementById: () => null,
    addEventListener: () => {}
  },
  getComputedStyle: e => e._computed || { display: 'block', visibility: 'visible' }
});
const busy = all => defaultSwUpdateBusyCheck(winOf(all));

test('shell loading aria-busy never blocks: main, sr-header, details, status, lazy trigger', () => {
  assert.equal(busy([el('main', { id: 'main', attrs: { 'aria-busy': 'true' } })]), false);
  assert.equal(busy([el('header', { className: 'sr-header', attrs: { 'aria-busy': 'true' } })]), false);
  assert.equal(busy([el('details', { open: true, attrs: { 'aria-busy': 'true' } })]), false);
  assert.equal(busy([el('section', { attrs: { 'aria-busy': 'true', role: 'status' } })]), false);
  assert.equal(busy([el('button', { attrs: { 'aria-busy': 'true' } })]), false, 'lazy trigger loading is not entry');
  assert.equal(busy([el('section', { attrs: { 'data-lazy-view': 'analytics', 'aria-busy': 'true' } })]), false);
});

test('dirty/busy inside closed dialog or closed details never blocks', () => {
  const d = el('dialog', {}); const b = el('button', { className: 'is-dirty' }, d);
  assert.equal(busy([d, b]), false);
  const d2 = el('dialog', {}); const b2 = el('button', { attrs: { 'aria-busy': 'true' } }, d2);
  assert.equal(busy([d2, b2]), false);
  const det = el('details', {}); const b3 = el('button', { className: 'is-dirty' }, det);
  assert.equal(busy([det, b3]), false);
});

test('dirty under hidden ancestors never blocks: display, aria-hidden, .hidden, inert, computed, hidden attr', () => {
  for (const parent of [
    el('div', { style: { display: 'none' } }),
    el('div', { attrs: { 'aria-hidden': 'true' } }),
    el('div', { className: 'hidden' }),
    el('div', { attrs: { inert: '' } }),
    el('div', { computed: { display: 'none', visibility: 'visible' } }),
    el('section', { hidden: true })
  ]) {
    const b = el('button', { className: 'is-dirty' }, parent);
    assert.equal(busy([parent, b]), false);
  }
});

test('stale disconnected dirty never blocks; open-but-invisible dialog never blocks', () => {
  assert.equal(busy([el('button', { className: 'is-dirty', isConnected: false })]), false);
  assert.equal(busy([el('dialog', { open: true, style: { display: 'none' } })]), false);
  assert.equal(busy([el('dialog', { open: true, attrs: { 'aria-hidden': 'true' } })]), false);
  assert.equal(busy([el('dialog', { open: true, computed: { display: 'block', visibility: 'hidden' } })]), false);
  assert.equal(busy([el('dialog', { open: true, rect: { width: 0, height: 0 } })]), false);
  assert.equal(busy([el('dialog', { open: true, checkVisibility: () => false })]), false);
  assert.equal(busy([el('dialog', { open: true, attrs: { 'data-lazy-dialog': '' } })]), false, 'lazy placeholder sheet is loading, not entry');
});

test('real visible entry still blocks, with kind and id', () => {
  const dlg = el('dialog', { id: 'quickCollectModal', open: true });
  assert.deepEqual(swUpdateBusyReason(winOf([dlg])), { busy: true, kind: 'dialog', id: 'quickCollectModal' });
  const form = el('form', { id: 'customerProfileForm' });
  const dirty = el('button', { className: 'is-dirty' }, form);
  assert.equal(swUpdateBusyReason(winOf([form, dirty])).kind, 'dirty');
  const form2 = el('form', {});
  const saving = el('button', { attrs: { 'aria-busy': 'true' } }, form2);
  assert.equal(swUpdateBusyReason(winOf([form2, saving])).kind, 'saving');
  const dlg2 = el('dialog', { open: true });
  const saving2 = el('button', { attrs: { 'aria-busy': 'true' } }, dlg2);
  assert.equal(busy([dlg2, saving2]), true);
  assert.equal(busy([el('main', { id: 'main' })]), false, 'clean shell is free');
  assert.equal(defaultSwUpdateBusyCheck({}), false);
  assert.equal(defaultSwUpdateBusyCheck(null), false);
});

test('busy wording names the way out, both languages, generic kept', () => {
  for (const lang of ['en', 'ur']) {
    for (const key of ['busy', 'busyDialog', 'busyDirty', 'busySaving']) {
      assert.ok(SW_UPDATE_STRINGS[lang][key]?.length > 10, `${lang}.${key}`);
    }
  }
  assert.ok(SW_UPDATE_STRINGS.en.busyDialog.includes('close the open dialog'));
  assert.ok(SW_UPDATE_STRINGS.en.busyDirty.includes('save or discard'));
  assert.ok(SW_UPDATE_STRINGS.ur.busyDialog.includes('بند کر کے'));
  assert.ok(swUpdateBusyMessage({ kind: 'dialog' }).includes('Finish the open entry'));
  assert.ok(swUpdateBusyMessage(null).includes('Finish the open entry'));
});

function promptWith(all) {
  const worker = { scriptURL: 'https://x.test/sw.js?v=2.0.0', messages: [], postMessage(m) { this.messages.push(m); } };
  const registration = { waiting: worker, update: async () => {}, addEventListener: () => {} };
  const base = winOf(all);
  const win = {
    ...base,
    navigator: { serviceWorker: { controller: {}, addEventListener: () => {}, getRegistration: async () => registration } },
    location: { reloads: 0, reload() { this.reloads += 1; } },
    history: {},
    addEventListener: () => {},
    __swUpdatePending: { scriptURL: worker.scriptURL, hasController: true },
    __swUpdateRegistration: registration
  };
  const store = new Map();
  const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  const calls = [];
  const controller = setupSwUpdatePrompt({ win, storage, onToast: (msg, opts) => calls.push({ msg, opts }) });
  return { controller, worker, calls, win };
}

test('Refresh works when only shell loading aria-busy is present (Chief recurrence)', () => {
  const { controller, worker, calls } = promptWith([
    el('main', { id: 'main', attrs: { 'aria-busy': 'true' } }),
    el('header', { className: 'sr-header', attrs: { 'aria-busy': 'true' } })
  ]);
  assert.equal(controller.refresh(), true, 'no open entry: Refresh activates');
  assert.deepEqual(worker.messages, [{ type: 'SKIP_WAITING' }]);
  assert.equal(calls.length, 0, 'no false busy toast');
});

test('Refresh waits with a clear reason when a real dialog is open', () => {
  const { controller, worker, calls } = promptWith([el('dialog', { id: 'quickCollectModal', open: true })]);
  assert.equal(controller.refresh(), false);
  assert.deepEqual(worker.messages, [], 'worker not asked mid-entry');
  assert.equal(calls.length, 1);
  assert.ok(calls[0].msg.includes('close the open dialog'), 'toast names the way out');
});

test('source pins: reason export wired into refresh, ledger/backup keys untouched', () => {
  const nav = readFileSync(new URL('../nav-pwa.js', import.meta.url), 'utf8');
  assert.ok(nav.includes('export function swUpdateBusyReason'));
  assert.ok(nav.includes('swUpdateBusyMessage(swUpdateBusyReason(win))'));
  assert.ok(!nav.includes("removeItem('shahdara-isp-billing-v1')"));
  assert.ok(!nav.includes('shahdara-isp-billing-local-backups-v1'), 'backup store untouched by update lane');
});
