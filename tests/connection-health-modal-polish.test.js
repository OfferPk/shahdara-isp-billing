// Connection & Storage Health modal polish (user, 2026-12-06): 34px
// soft-slate ✕ close, SVG icon chips, pulsing live dot, white cards with
// 3px accents, balanced full-width footer. Pattern-fake figures only;
// no live data. No bare parity digits (plan591 G5a sweep).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

function modalBlock() {
  const index = read('index.html');
  const start = index.indexOf('<dialog id="networkHealthModal"');
  const end = index.indexOf('</dialog>', start);
  assert.ok(start >= 0 && end > start, 'networkHealthModal dialog exists');
  return index.slice(start, end);
}

test('connection-health polish: close is a 34px soft-slate SVG X, shared rule is the sweep slate', () => {
  const index = read('index.html');
  // Global close-button sweep (2026-12-06, rebased 2026-12-10): the bare ✕ became the 16px SVG X.
  assert.match(index, /<button id="networkHealthModalClose" class="close-button" type="button" aria-label="Close connection health modal"><svg/,
    'header close keeps the shared class + Close aria-label, glyph is the 16px SVG X');
  const styles = read('styles.css');
  const defeater = styles.match(/#networkHealthModal #networkHealthModalClose \{[^}]*\}/s);
  assert.ok(defeater, 'id-scoped close defeater exists in styles.css');
  // G42b5 demoted the ID close flags (two-ID selector outranks the
  // shared rule); values unchanged, only min-height keeps its flag.
  assert.match(defeater[0], /width: 34px;/, 'close is 34px wide');
  assert.match(defeater[0], /height: 34px;/, 'close is 34px tall');
  assert.match(defeater[0], /min-height: 34px;/, 'close 34px; generic flagged close defeater beats the floor (G42c8)');
  assert.match(defeater[0], /background: var\(--color-slate-100\);/, 'close bg is the soft-slate token');
  assert.match(defeater[0], /color: var\(--color-slate-700\);/, 'close text is the slate token');
  assert.match(defeater[0], /font-size: 16px;/, 'close glyph is 16px');
  // Global close-button sweep (2026-12-06, rebased 2026-12-10): the shared
  // rule IS touched — retargeted from overdue-red to the sweep slate.
  // The SISP-87 audit pin is superseded; the close stays 34px soft-slate.
  const comp = read('components.css');
  assert.ok(comp.includes('background: var(--color-slate-100);'), 'shared close rule is the sweep slate');
});

test('connection-health polish: three 38px tinted SVG icon chips, no raw emoji left', () => {
  const navCss = read('nav.css');
  const chip = navCss.match(/\.health-stat-icon \{[^}]*\}/s);
  assert.ok(chip, 'icon chip rule exists');
  assert.match(chip[0], /width: var\(--control-38\);/, 'chip is 38px wide');
  assert.match(chip[0], /height: var\(--control-38\);/, 'chip is 38px tall');
  assert.match(navCss, /\.health-stat-icon svg \{[^}]*width: var\(--space-4-5\);[^}]*\}/s, 'chip icon is 18px'); // G14g9: 18px rides --space-4-5);
  assert.match(navCss, /\.health-stat-card--network \.health-stat-icon \{[^}]*background: var\(--qc-mint-bg\);[^}]*color: var\(--qc-mint-strong-text\);/s, 'Network chip is mint');
  assert.match(navCss, /\.health-stat-card--cache \.health-stat-icon \{[^}]*background: var\(--qc-blue-bg\);[^}]*color: var\(--qc-blue-text\);/s, 'Cache chip is blue');
  assert.match(navCss, /\.health-stat-card--storage \.health-stat-icon \{[^}]*background: var\(--qc-purple-bg\);[^}]*color: var\(--qc-purple-text\);/s, 'Storage chip is purple');
  const modal = modalBlock();
  assert.ok(modal.includes('data-ds-icon="Globe"'), 'Network icon is the Globe ds-icon hook');
  assert.ok(modal.includes('data-ds-icon="Package"'), 'Cache icon is the Package ds-icon hook');
  assert.ok(modal.includes('data-ds-icon="Cylinder"'), 'Storage icon is the Cylinder ds-icon hook');
  assert.ok(modal.includes('data-ds-icon="RotateCcw"'), 'Test Connection icon is the RotateCcw ds-icon hook');
  assert.ok(!/🌐|📦|💾|🔄/.test(modal), 'no raw emoji left in the modal markup');
});

test('connection-health polish: live dot sits beside the Network value and follows the card class', () => {
  const index = read('index.html');
  assert.ok(index.indexOf('health-live-dot') >= 0 && index.indexOf('health-live-dot') < index.indexOf('id="healthNetworkState"'),
    'live dot span sits before #healthNetworkState (a sibling, never a child — textContent wipes children)');
  const navCss = read('nav.css');
  const dot = navCss.match(/\.health-live-dot \{[^}]*\}/s);
  assert.ok(dot, 'live dot rule exists');
  assert.match(dot[0], /width: var\(--nav-dot-7\);/, 'dot is 7px'); // G14i9: 7px rides --nav-dot-7
  assert.match(dot[0], /height: var\(--nav-dot-7\);/, 'dot is 7px tall'); // G14i9
  // G23b (4d-4): pulse only on warning — base dot is still, the
  // offline rule carries the pulse-warn animation.
  assert.doesNotMatch(dot[0], /animation:/, 'dot still while online');
  assert.match(navCss, /\.health-stat-card\.is-offline \.health-live-dot \{[^}]*animation: pulse-warn 2s infinite ease-in-out;/s, 'dot pulses only offline');
  assert.match(navCss, /\.health-stat-card\.is-offline \.health-live-dot \{[^}]*background: var\(--color-overdue\);/s, 'dot turns red when the card is offline');
  const navJs = read('nav.js');
  const toggles = navJs.match(/healthNetworkCard\.classList\.toggle\('is-online', online\);/g) || [];
  assert.equal(toggles.length, 2, 'is-online is toggled in both state-setting places (open + Test Connection)');
  const offToggles = navJs.match(/healthNetworkCard\.classList\.toggle\('is-offline', !online\);/g) || [];
  assert.equal(offToggles.length, 2, 'is-offline is toggled in both state-setting places');
});

test('connection-health polish: white cards with 3px coloured left accents', () => {
  const navCss = read('nav.css');
  const card = navCss.match(/\.health-stat-card \{[^}]*\}/s);
  assert.ok(card, 'card rule exists');
  assert.match(card[0], /background: var\(--surface/, 'card bg is white (surface token)');
  // G13p6: width rides --border-width (exactly 1px), colour unchanged.
  assert.match(card[0], /border: var\(--border-width\) solid var\(--ds-line\);/, 'card border is the ds-line token');
  assert.match(navCss, /\.health-stat-card--network \{[^}]*box-shadow: inset 3px 0 0 var\(--qc-mint-strong-text\);/s, 'Network accent is emerald');
  assert.match(navCss, /\.health-stat-card--cache \{[^}]*box-shadow: inset 3px 0 0 var\(--qc-blue-text\);/s, 'Cache accent is blue');
  assert.match(navCss, /\.health-stat-card--storage \{[^}]*box-shadow: inset 3px 0 0 var\(--qc-purple-text\);/s, 'Storage accent is purple');
  // Dark override stays (dark cards stay dark).
  assert.match(navCss, /\[data-theme="dark"\] \.health-stat-card \{[^}]*background: var\(--ds-card\);/s, 'dark card override kept (G42a near-duplicate to ds-card dark value)');
});

test('connection-health polish: footer is a full-width row, Test Connection stretches', () => {
  const navCss = read('nav.css');
  const actions = navCss.match(/\.network-health-actions \{[^}]*\}/s);
  assert.ok(actions, 'footer actions rule exists');
  assert.match(actions[0], /width: 100%;/, 'footer spans the full width');
  assert.ok(!actions[0].includes('justify-content: flex-end'), 'footer is no longer right-aligned');
  assert.match(navCss, /#healthCheckConnectionBtn \{[^}]*flex: 1;/s, 'Test Connection stretches (flex: 1)');
  const closeBtn = navCss.match(/#healthCloseBtn \{[^}]*\}/s);
  assert.ok(closeBtn, 'footer Close rule exists');
  assert.match(closeBtn[0], /background: var\(--color-slate-100\);/, 'footer Close is compact slate');
  assert.match(closeBtn[0], /min-height: var\(--btn-min-h\);/, 'footer Close stays at the 44px floor (G14f6: rides --btn-min-h)');
});

test('connection-health polish: live-dot class follows online/offline at open + Test Connection', async () => {
  const { setupNetworkStatusIndicator } = await import('../nav.js');

  const cardClasses = new Set();
  const cardEl = {
    classList: {
      toggle(cls, force) { if (force) cardClasses.add(cls); else cardClasses.delete(cls); },
      contains(cls) { return cardClasses.has(cls); },
    },
  };
  const modalEl = {
    showModal() {}, close() {}, addEventListener() {},
  };
  const netStateEl = { textContent: '', style: {} };
  const netDetailEl = { textContent: '' };
  const storageDetailEl = { textContent: '' };
  const closeBtn = { dataset: {}, addEventListener() {} };
  const testBtn = { dataset: {}, addEventListener(ev, fn) { if (ev === 'click') this.onclick = fn; } };
  const pillEl = {
    dataset: {}, setAttribute() {}, classList: { toggle() {} },
    addEventListener(ev, fn) { if (ev === 'click') this.onclick = fn; },
  };

  const origDoc = globalThis.document;
  const origNav = globalThis.navigator;
  const origLocal = globalThis.localStorage;
  globalThis.navigator = { onLine: true };
  globalThis.localStorage = { length: 8 };
  globalThis.document = {
    getElementById(id) {
      if (id === 'networkHealthModal') return modalEl;
      if (id === 'healthNetworkCard') return cardEl;
      if (id === 'healthNetworkState') return netStateEl;
      if (id === 'healthNetworkDetail') return netDetailEl;
      if (id === 'healthStorageDetail') return storageDetailEl;
      if (id === 'networkHealthModalClose' || id === 'healthCloseBtn') return closeBtn;
      if (id === 'healthCheckConnectionBtn') return testBtn;
      if (id === 'networkStatusPill') return pillEl;
      return null;
    },
  };

  try {
    const net = setupNetworkStatusIndicator();
    // Open while online: dot class is online, text is Online.
    net.openHealthModal();
    assert.ok(cardClasses.has('is-online'), 'open (online) marks the Network card is-online');
    assert.ok(!cardClasses.has('is-offline'), 'open (online) clears is-offline');
    assert.ok(netStateEl.textContent.includes('Online'), 'open (online) sets Online text');
    // Go offline, tap Test Connection: dot class flips, text flips.
    globalThis.navigator.onLine = false;
    testBtn.onclick();
    assert.ok(cardClasses.has('is-offline'), 'Test Connection (offline) marks the Network card is-offline');
    assert.ok(!cardClasses.has('is-online'), 'Test Connection (offline) clears is-online');
    assert.ok(netStateEl.textContent.includes('Offline'), 'Test Connection (offline) sets Offline text');
    // Back online: flips back.
    globalThis.navigator.onLine = true;
    testBtn.onclick();
    assert.ok(cardClasses.has('is-online'), 'Test Connection (online) restores is-online');
  } finally {
    globalThis.document = origDoc;
    globalThis.navigator = origNav;
    globalThis.localStorage = origLocal;
  }
});
