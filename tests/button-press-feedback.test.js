// Global button-press feedback: synthesized tap click (Web Audio API) +
// light haptic + global :active press feel, gated by the More-menu
// Settings toggle ('Button Press Sound', default ON).
//
// The module is pure (no DOM, no imports, no side effects on import):
// tests inject a fake AudioContext that records oscillator/gain calls,
// a fake document that records the ONE pointerdown listener, and a fake
// storage. No real audio runs in Node. All fixtures are generic; no real
// customer data, no real phone numbers, no parity totals in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRANSLATIONS } from '../nav-language.js';
import { STORAGE_KEYS_CATALOG } from '../qa-backup-csv-import.js';
import {
  BUTTON_SOUND_STORAGE_KEY,
  BUTTON_CLICK_VARIANTS,
  BUTTON_PRESS_SELECTOR,
  isButtonSoundEnabled,
  setButtonSoundEnabled,
  variantForButton,
  playButtonClick,
  syncButtonSoundToggle,
  setupButtonPressFeedback
} from '../button-press-sound.js';

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const appJs = read('app.js');
const moduleSrc = read('button-press-sound.js');
const stylesCss = read('styles.css');
const navCss = read('nav.css');
const indexHtml = read('index.html');
const ownerUiJs = read('owner-ui.js');

// ---- fakes ---------------------------------------------------------------

function makeStorage(initial = {}) {
  const store = { ...initial };
  return {
    getItem: (key) => (key in store ? store[key] : null),
    setItem: (key, value) => { store[key] = String(value); },
    _store: store
  };
}

// Fake AudioContext: every oscillator/gain is a fresh object per call and
// every call is recorded, so the tests can assert the exact synthesis.
function makeAudioContext({ state = 'running' } = {}) {
  const record = { oscillators: [], gains: [], resumeCalls: 0, starts: [], stops: [] };
  const ctx = {
    currentTime: 7.5,
    state,
    destination: {},
    resume: () => { record.resumeCalls += 1; return Promise.resolve(); },
    createOscillator: () => {
      const osc = {
        type: null,
        frequency: {
          setCalls: [],
          setValueAtTime(v, t) { this.setCalls.push([v, t]); }
        },
        connect: () => {},
        start: (t) => { record.starts.push(t); },
        stop: (t) => { record.stops.push(t); }
      };
      record.oscillators.push(osc);
      return osc;
    },
    createGain: () => {
      const gain = {
        gain: {
          setCalls: [],
          rampCalls: [],
          setValueAtTime(v, t) { this.setCalls.push([v, t]); },
          exponentialRampToValueAtTime(v, t) { this.rampCalls.push([v, t]); }
        },
        connect: () => {}
      };
      record.gains.push(gain);
      return gain;
    }
  };
  return { ctx, record };
}

function makeDocument() {
  const listeners = {};
  return {
    listeners,
    addEventListener: (type, fn, opts) => { (listeners[type] ??= []).push({ fn, opts }); },
    removeEventListener: (type, fn) => {
      listeners[type] = (listeners[type] || []).filter((l) => l.fn !== fn);
    },
    fire: (type, event) => { for (const l of listeners[type] || []) l.fn(event); }
  };
}

// A fake tap target. `matches` lists the selector fragments its
// closest() answers with the element itself for (tag name, classes, or
// the Call-link anchor class); anything else returns null.
function makeTarget({ matches = ['button'], disabled = false, ariaDisabled = false } = {}) {
  const el = {
    disabled,
    getAttribute: (name) => (name === 'aria-disabled' && ariaDisabled ? 'true' : null),
    closest: (selector) => {
      const parts = selector.split(',').map((s) => s.trim());
      return parts.some((part) => matches.includes(part)) ? el : null;
    }
  };
  return el;
}

// ---- the setting --------------------------------------------------------

test('isButtonSoundEnabled: absent key defaults ON; OFF values disable; unreadable storage defaults ON', () => {
  assert.equal(BUTTON_SOUND_STORAGE_KEY, 'app_button_sound_enabled');
  assert.equal(isButtonSoundEnabled(makeStorage()), true);
  assert.equal(isButtonSoundEnabled(null), true);
  assert.equal(isButtonSoundEnabled({ getItem: () => { throw new Error('private mode'); } }), true);
  assert.equal(isButtonSoundEnabled(makeStorage({ [BUTTON_SOUND_STORAGE_KEY]: '1' })), true);
  assert.equal(isButtonSoundEnabled(makeStorage({ [BUTTON_SOUND_STORAGE_KEY]: '0' })), false);
  assert.equal(isButtonSoundEnabled(makeStorage({ [BUTTON_SOUND_STORAGE_KEY]: 'false' })), false);
  assert.equal(isButtonSoundEnabled(makeStorage({ [BUTTON_SOUND_STORAGE_KEY]: 'garbage' })), true);
});

test('setButtonSoundEnabled writes 1/0 and never throws on broken storage', () => {
  const storage = makeStorage();
  setButtonSoundEnabled(storage, false);
  assert.equal(storage._store[BUTTON_SOUND_STORAGE_KEY], '0');
  assert.equal(isButtonSoundEnabled(storage), false);
  setButtonSoundEnabled(storage, true);
  assert.equal(storage._store[BUTTON_SOUND_STORAGE_KEY], '1');
  assert.equal(isButtonSoundEnabled(storage), true);
  assert.doesNotThrow(() => setButtonSoundEnabled({ setItem: () => { throw new Error('nope'); } }, true));
  assert.doesNotThrow(() => setButtonSoundEnabled(null, true));
});

// ---- sound synthesis -----------------------------------------------------

test('playButtonClick: standard variant is a triangle 1500 Hz / 30 ms pop with an exponential decay to 0.0001', () => {
  const { ctx, record } = makeAudioContext();
  const returned = playButtonClick('standard', {
    audioCtx: ctx,
    createAudioContext: () => { throw new Error('must not create a second context'); },
    vibrate: () => {},
    enabled: true
  });
  assert.equal(returned, ctx);
  assert.equal(record.oscillators.length, 1);
  assert.equal(record.oscillators[0].type, 'triangle');
  assert.deepEqual(record.oscillators[0].frequency.setCalls, [[1500, 7.5]]);
  assert.equal(record.gains.length, 1);
  assert.deepEqual(record.gains[0].gain.setCalls, [[0.08, 7.5]]);
  assert.deepEqual(record.gains[0].gain.rampCalls, [[0.0001, 7.5 + 0.03]]);
  assert.deepEqual(record.starts, [7.5]);
  assert.deepEqual(record.stops, [7.5 + 0.03]);
});

test('playButtonClick: soft is a sine 1000 Hz / 25 ms pop at 0.05; primary is a triangle 1800 Hz / 35 ms pop at 0.12', () => {
  const soft = makeAudioContext();
  playButtonClick('soft', { audioCtx: soft.ctx, vibrate: () => {}, enabled: true });
  assert.equal(soft.record.oscillators[0].type, 'sine');
  assert.deepEqual(soft.record.oscillators[0].frequency.setCalls, [[1000, 7.5]]);
  assert.deepEqual(soft.record.gains[0].gain.setCalls, [[0.05, 7.5]]);
  assert.deepEqual(soft.record.stops, [7.5 + 0.025]);

  const primary = makeAudioContext();
  playButtonClick('primary', { audioCtx: primary.ctx, vibrate: () => {}, enabled: true });
  assert.equal(primary.record.oscillators[0].type, 'triangle');
  assert.deepEqual(primary.record.oscillators[0].frequency.setCalls, [[1800, 7.5]]);
  assert.deepEqual(primary.record.gains[0].gain.setCalls, [[0.12, 7.5]]);
  assert.deepEqual(primary.record.stops, [7.5 + 0.035]);
});

test('playButtonClick: the three variant constants are the single source of truth', () => {
  assert.deepEqual(BUTTON_CLICK_VARIANTS.standard, { type: 'triangle', frequency: 1500, durationMs: 30, peakGain: 0.08 });
  assert.deepEqual(BUTTON_CLICK_VARIANTS.soft, { type: 'sine', frequency: 1000, durationMs: 25, peakGain: 0.05 });
  assert.deepEqual(BUTTON_CLICK_VARIANTS.primary, { type: 'triangle', frequency: 1800, durationMs: 35, peakGain: 0.12 });
});

test('playButtonClick: disabled is a no-op — no context created, no vibrate, no oscillator', () => {
  let created = 0;
  let vibrated = 0;
  const returned = playButtonClick('standard', {
    audioCtx: null,
    createAudioContext: () => { created += 1; return makeAudioContext().ctx; },
    vibrate: () => { vibrated += 1; },
    enabled: false
  });
  assert.equal(returned, null);
  assert.equal(created, 0);
  assert.equal(vibrated, 0);
});

test('playButtonClick: a suspended context is resumed fire-and-forget; the blip is still scheduled', () => {
  const { ctx, record } = makeAudioContext({ state: 'suspended' });
  playButtonClick('standard', { audioCtx: ctx, vibrate: () => {}, enabled: true });
  assert.equal(record.resumeCalls, 1);
  assert.equal(record.oscillators.length, 1);
  const running = makeAudioContext({ state: 'running' });
  playButtonClick('standard', { audioCtx: running.ctx, vibrate: () => {}, enabled: true });
  assert.equal(running.record.resumeCalls, 0);
});

test('playButtonClick: an unknown variant falls back to standard; a throwing vibrate never breaks the click', () => {
  const { ctx, record } = makeAudioContext();
  playButtonClick('nope', { audioCtx: ctx, vibrate: () => { throw new Error('no haptics'); }, enabled: true });
  assert.equal(record.oscillators[0].type, 'triangle');
  assert.deepEqual(record.oscillators[0].frequency.setCalls, [[1500, 7.5]]);
});

// ---- variant selection ---------------------------------------------------

test('variantForButton: primary wins for Collect/Save, soft for nav/tabs/segmented/close, standard otherwise', () => {
  assert.equal(variantForButton({ closest: (sel) => (sel.includes('.qc3-collect') ? {} : null) }), 'primary');
  assert.equal(variantForButton({ closest: (sel) => (sel.includes('.primary-button') ? {} : null) }), 'primary');
  assert.equal(variantForButton({ closest: (sel) => (sel.includes('[data-card-collect]') ? {} : null) }), 'primary');
  assert.equal(variantForButton({ closest: (sel) => (sel.includes('.mobile-bottom-nav') ? {} : null) }), 'soft');
  assert.equal(variantForButton({ closest: (sel) => (sel.includes('.ds-segmented') ? {} : null) }), 'soft');
  assert.equal(variantForButton({ closest: (sel) => (sel.includes('.close-button') ? {} : null) }), 'soft');
  assert.equal(variantForButton({ closest: () => null }), 'standard');
  assert.equal(variantForButton(null), 'standard');
});

// ---- the delegated listener ----------------------------------------------

test('setupButtonPressFeedback: wires exactly ONE document pointerdown listener, passive, and the teardown removes it', () => {
  const doc = makeDocument();
  const fb = setupButtonPressFeedback({
    document: doc,
    storage: makeStorage(),
    createAudioContext: () => makeAudioContext().ctx,
    vibrate: () => {}
  });
  assert.equal(doc.listeners.pointerdown.length, 1);
  assert.deepEqual(doc.listeners.pointerdown[0].opts, { passive: true });
  fb.teardown();
  assert.equal(doc.listeners.pointerdown.length, 0);
});

test('setupButtonPressFeedback: one tap plays one click + one vibrate; a second tap reuses the same context', () => {
  const doc = makeDocument();
  const factory = makeAudioContext();
  let created = 0;
  let vibrated = 0;
  setupButtonPressFeedback({
    document: doc,
    storage: makeStorage(),
    createAudioContext: () => { created += 1; return factory.ctx; },
    vibrate: () => { vibrated += 1; }
  });
  const btn = makeTarget();
  doc.fire('pointerdown', { button: 0, target: btn });
  doc.fire('pointerdown', { button: 0, target: btn });
  assert.equal(created, 1, 'the AudioContext is created lazily once, on the first tap that needs sound');
  assert.equal(vibrated, 2, 'exactly one haptic pulse per handled tap');
  assert.equal(factory.record.oscillators.length, 2);
});

test('setupButtonPressFeedback: no sound, no vibrate, no context while the setting is OFF', () => {
  const doc = makeDocument();
  let created = 0;
  let vibrated = 0;
  setupButtonPressFeedback({
    document: doc,
    storage: makeStorage({ [BUTTON_SOUND_STORAGE_KEY]: '0' }),
    createAudioContext: () => { created += 1; return makeAudioContext().ctx; },
    vibrate: () => { vibrated += 1; }
  });
  doc.fire('pointerdown', { button: 0, target: makeTarget() });
  assert.equal(created, 0);
  assert.equal(vibrated, 0);
});

test('setupButtonPressFeedback: skips disabled + aria-disabled buttons, right-clicks, and non-button targets — and never throws', () => {
  const doc = makeDocument();
  const factory = makeAudioContext();
  let vibrated = 0;
  setupButtonPressFeedback({
    document: doc,
    storage: makeStorage(),
    createAudioContext: () => factory.ctx,
    vibrate: () => { vibrated += 1; }
  });
  doc.fire('pointerdown', { button: 0, target: makeTarget({ disabled: true }) });
  doc.fire('pointerdown', { button: 0, target: makeTarget({ ariaDisabled: true }) });
  doc.fire('pointerdown', { button: 2, target: makeTarget() });
  doc.fire('pointerdown', { button: 0, target: makeTarget({ matches: [] }) });
  doc.fire('pointerdown', { button: 0, target: null });
  doc.fire('pointerdown', { button: 0, target: { closest: 'not-a-function' } });
  doc.fire('pointerdown', null);
  assert.equal(vibrated, 0);
  assert.equal(factory.record.oscillators.length, 0);
});

test('setupButtonPressFeedback: the customer-card Call <a> clicks like its Collect/Profile siblings', () => {
  assert.ok(BUTTON_PRESS_SELECTOR.includes('a.customer-card-action-btn'), 'the delegated selector covers the tel: Call link');
  const doc = makeDocument();
  const factory = makeAudioContext();
  setupButtonPressFeedback({
    document: doc,
    storage: makeStorage(),
    createAudioContext: () => factory.ctx,
    vibrate: () => {}
  });
  doc.fire('pointerdown', { button: 0, target: makeTarget({ matches: ['a.customer-card-action-btn'] }) });
  assert.equal(factory.record.oscillators.length, 1);
});

test('preview-click ordering: OFF silences the tap; flipping ON then playing the preview clicks exactly once', () => {
  const doc = makeDocument();
  const storage = makeStorage({ [BUTTON_SOUND_STORAGE_KEY]: '0' });
  const factory = makeAudioContext();
  let vibrated = 0;
  const fb = setupButtonPressFeedback({
    document: doc,
    storage,
    createAudioContext: () => factory.ctx,
    vibrate: () => { vibrated += 1; }
  });
  // OFF → user taps the toggle to turn it ON: the delegated pointerdown
  // fires first, while the setting is still OFF, so it plays nothing.
  doc.fire('pointerdown', { button: 0, target: makeTarget() });
  assert.equal(factory.record.oscillators.length, 0);
  assert.equal(vibrated, 0);
  // The toggle handler then writes ON and plays the preview explicitly.
  setButtonSoundEnabled(storage, true);
  fb.playClick('standard');
  assert.equal(factory.record.oscillators.length, 1);
  assert.equal(vibrated, 1);
  // ON → user taps the toggle to turn it OFF: the delegated pointerdown
  // fires first, while the setting is still ON, so it plays one click;
  // the handler writes OFF and plays nothing extra.
  doc.fire('pointerdown', { button: 0, target: makeTarget() });
  assert.equal(factory.record.oscillators.length, 2);
  assert.equal(vibrated, 2);
  setButtonSoundEnabled(storage, false);
  doc.fire('pointerdown', { button: 0, target: makeTarget() });
  assert.equal(factory.record.oscillators.length, 2, 'every tap after OFF stays silent');
  assert.equal(vibrated, 2);
});

// ---- the toggle ----------------------------------------------------------

test('syncButtonSoundToggle: reflects the stored setting on aria-checked, and is a no-op without an element', () => {
  const el = { attrs: {}, setAttribute: function (k, v) { this.attrs[k] = v; } };
  syncButtonSoundToggle(el, makeStorage());
  assert.equal(el.attrs['aria-checked'], 'true');
  syncButtonSoundToggle(el, makeStorage({ [BUTTON_SOUND_STORAGE_KEY]: '0' }));
  assert.equal(el.attrs['aria-checked'], 'false');
  assert.doesNotThrow(() => syncButtonSoundToggle(null, makeStorage()));
  assert.doesNotThrow(() => syncButtonSoundToggle({}, makeStorage()));
});

test('toggle row in index.html: inside #mobileMoreMenu right after the Settings & Tools label, a role=switch button — never a menu-closing button', () => {
  const menuIdx = indexHtml.indexOf('id="mobileMoreMenu"');
  const labelIdx = indexHtml.indexOf('more_menu_group_settings');
  const toggleIdx = indexHtml.indexOf('id="buttonSoundToggle"');
  const nextBtnIdx = indexHtml.indexOf('id="mobileMoreDigitalSettingsBtn"');
  assert.ok(menuIdx > -1 && labelIdx > menuIdx, 'the More menu and its Settings & Tools label exist');
  assert.ok(toggleIdx > labelIdx, 'the toggle row sits immediately after the Settings & Tools label');
  assert.ok(nextBtnIdx > toggleIdx, 'the toggle is the first row in the Settings group');
  const toggleOpen = indexHtml.slice(indexHtml.lastIndexOf('<button', toggleIdx), indexHtml.indexOf('>', toggleIdx) + 1);
  assert.ok(toggleOpen.includes('role="switch"'), 'the toggle is a role=switch button');
  assert.ok(toggleOpen.includes('aria-checked="true"'), 'the toggle ships checked (default ON)');
  assert.ok(toggleOpen.includes('class="more-menu-toggle-row"'), 'the toggle carries the toggle-row class');
  assert.ok(!toggleOpen.includes('data-mobile-more'), 'the toggle must NOT carry data-mobile-more or tapping it closes the menu');
  assert.ok(!toggleOpen.includes('quick-action-tile'), 'the toggle must NOT be a .quick-action-tile or tapping it closes the menu');
  assert.ok(indexHtml.includes('data-i18n="more_menu_button_sound"'), 'the label is translated via data-i18n');
  assert.ok(indexHtml.includes('data-i18n="more_menu_button_sound_sub"'), 'the subtitle is translated via data-i18n');
});

test('menu stays open after a toggle tap: the only closers are [data-mobile-more], .quick-action-tile, outside clicks and Escape', () => {
  // owner-ui.js closes the menu for [data-mobile-more] buttons and for
  // .quick-action-tile clicks inside the menu; the outside-click closer
  // only fires when the click target is NOT inside the menu. The toggle
  // is none of those, so none of the closers can match it.
  assert.ok(ownerUiJs.includes("document.querySelectorAll('[data-mobile-more]')"));
  assert.ok(ownerUiJs.includes("document.querySelectorAll('#mobileMoreMenu .quick-action-tile')"));
  assert.ok(ownerUiJs.includes('!menu.contains(e.target)'));
});

test('app.js wiring: the feedback is set up once, the toggle handler plays the preview ONLY on OFF→ON', () => {
  assert.equal(appJs.split('setupButtonPressFeedback({').length - 1, 1, 'exactly one setup call');
  assert.ok(appJs.includes("vibrate: () => triggerHaptic('light')"), 'haptics reuse triggerHaptic(light), no second vibrate path');
  assert.ok(appJs.includes('window.AudioContext'), 'the context factory uses the native AudioContext');
  assert.ok(appJs.includes("document.getElementById('buttonSoundToggle')"), 'the toggle is wired by id');
  assert.ok(appJs.includes("if (nextEnabled) buttonPressFeedback.playClick('standard');"),
    'the preview click plays only when the new value is ON (OFF→ON); ON→OFF plays nothing extra');
  assert.equal(appJs.split('playClick(').length - 1, 1, 'exactly one explicit play call in app.js — no double click on the toggle');
  assert.ok(appJs.includes("document.getElementById('mobileMoreButton')?.addEventListener('click'"),
    'the toggle re-syncs when the menu opens');
});

// ---- module purity --------------------------------------------------------

test('button-press-sound.js stays pure: no imports, no DOM access, no navigator.vibrate, no AudioContext at load', () => {
  assert.doesNotMatch(moduleSrc, /^import /m, 'the module must not import anything');
  assert.doesNotMatch(moduleSrc, /navigator\.vibrate/, 'vibrate comes in as an injected dependency, never called directly');
  assert.doesNotMatch(moduleSrc, /new\s+AudioContext/, 'no AudioContext is created at module load — only via the injected factory, on a tap');
  assert.doesNotMatch(moduleSrc, /document\./, 'the module touches no DOM on its own; the document is injected by the caller');
  assert.doesNotMatch(moduleSrc, /localStorage/, 'storage is injected; the module never reaches for the global');
});

// ---- CSS ------------------------------------------------------------------

test('styles.css: the global :active rule now presses (scale 0.95 + dim) instead of translating 1px', () => {
  assert.ok(stylesCss.includes('button:not(:disabled):active { transform: scale(0.95); filter: brightness(0.94); }'),
    'the :229 declaration is replaced in place, same selector');
  assert.ok(!stylesCss.includes('button:not(:disabled):active { transform: translateY(1px); }'),
    'the old translateY(1px) declaration is gone');
  assert.ok(stylesCss.includes('[role="button"]:active:not(:disabled), .btn:active:not(:disabled) { transform: scale(0.95); filter: brightness(0.94); }'),
    'non-button role=button / .btn elements get the same press');
  assert.ok(!stylesCss.includes('.nav-item'), '.nav-item matches nothing in this app — no rule is written for it');
});

// Phase 3 (parent decision 2026-12-11): the press duration is --motion-fast
// (120ms), which supersedes the press-feedback spec's hardcoded 0.08s. The
// intent is unchanged — transform/filter transitions exist on the base button
// rule, now spelled with the motion tokens.
test('styles.css: the base button transition keeps background/border/color and gains transform/filter on the motion tokens', () => {
  const baseRule = stylesCss.slice(stylesCss.indexOf('button {'), stylesCss.indexOf('button:disabled'));
  assert.ok(baseRule.includes('background-color .16s ease'), 'background transition survives');
  assert.ok(baseRule.includes('border-color .16s ease'), 'border transition survives');
  assert.ok(baseRule.includes('color .16s ease'), 'color transition survives');
  assert.ok(baseRule.includes('transform var(--motion-fast) var(--motion-ease)'), 'press transform runs on --motion-fast/--motion-ease per Phase 3');
  assert.ok(baseRule.includes('filter var(--motion-fast) var(--motion-ease)'), 'press filter runs on --motion-fast/--motion-ease per Phase 3');
  assert.ok(!baseRule.includes('transform .12s ease'), 'the old 0.12s transform is gone');
  assert.ok(!baseRule.includes('.08s'), 'no hardcoded 0.08s press duration remains on the base button rule');
  assert.ok(stylesCss.includes('-webkit-tap-highlight-color: transparent;'), 'no grey tap flash on button surfaces');
});

test('styles.css: primary buttons press shallower (0.97) and lift on hover, guarded (Phase 3 P3-2a)', () => {
  // (0,3,1) beats the global (0,2,1) press rule; :active follows :hover at
  // equal specificity so the press wins while hovering.
  assert.ok(stylesCss.includes('button.primary-button:not(:disabled):active { transform: scale(0.97); }'),
    'primary :active scale 0.97 exists');
  assert.ok(stylesCss.indexOf('button.primary-button:not(:disabled):active') > stylesCss.indexOf('button.primary-button:not(:disabled):hover'),
    ':active comes after :hover so the press wins while hovering');
  assert.ok(stylesCss.includes('@media (hover: hover)'), 'the primary hover lift is hover-guarded');
  const lift = stylesCss.slice(stylesCss.indexOf('@media (hover: hover)'));
  assert.ok(lift.includes('button.primary-button:not(:disabled):hover { transform: translateY(-1px); }'),
    'primary hover lift exists inside the guard');
  // Base button + role=button press transitions are both tokenized the same way.
  const pressTransitions = stylesCss.split('transform var(--motion-fast) var(--motion-ease), filter var(--motion-fast) var(--motion-ease)').length - 1;
  assert.equal(pressTransitions, 2, 'base button + role=button press transitions are both tokenized');
});

// Phase 3 P3-2b: secondary buttons press shallower (0.98) than the global
// 0.95 — a lighter touch than primary (0.97). (0,3,1) beats the global
// (0,2,1) press rule; transform only, so the global filter dim still
// applies. No hover lift: the secondary :hover bg change is its only
// other feedback.
test('styles.css: secondary buttons press shallower (0.98), transform only, no unqualified rule (Phase 3 P3-2b)', () => {
  assert.ok(stylesCss.includes('button.secondary-button:not(:disabled):active { transform: scale(0.98); }'),
    'secondary :active scale 0.98 exists');
  assert.ok(stylesCss.indexOf('button.secondary-button:not(:disabled):active') > stylesCss.indexOf('button:not(:disabled):active { transform: scale(0.95);'),
    'secondary rule sits after the global press rule, with the primary press rule');
  assert.ok(!/\.secondary-button:active/.test(stylesCss),
    'no unqualified .secondary-button:active rule may exist — the plain (0,2,0) selector loses to the global (0,2,1) press rule and never renders');
  assert.ok(!stylesCss.includes('button.secondary-button:not(:disabled):hover { transform:'),
    'secondary has no hover lift — bg change only otherwise');
});

// Phase 3 P3-2c (parent decision 2026-12-11): danger/delete/void buttons
// get NO scale on press — colour deepen only. The grouped override sets
// transform: none, so the global filter brightness(0.94) still applies as
// the deepen. The [data-*] list is the item-21 global delete-icon sweep's
// list; the test keeps the two in sync so a new delete button added to
// the sweep also stops scaling.
test('styles.css: danger/delete/void buttons press with NO scale, dim only (Phase 3 P3-2c)', () => {
  const overrideStart = stylesCss.indexOf('button.danger-button:not(:disabled):active,');
  assert.ok(overrideStart > -1, 'the danger no-scale override exists');
  const overrideEnd = stylesCss.indexOf('{ transform: none; }', overrideStart);
  assert.ok(overrideEnd > overrideStart, 'the override sets transform: none');
  const override = stylesCss.slice(overrideStart, overrideEnd);
  // Source order: the override sits after the global, primary and
  // secondary press rules, so its (0,3,1) selectors tie the primary /
  // secondary rules and win, and beat the global (0,2,1) outright.
  assert.ok(overrideStart > stylesCss.indexOf('button:not(:disabled):active { transform: scale(0.95);'),
    'override is after the global press rule');
  assert.ok(overrideStart > stylesCss.indexOf('button.primary-button:not(:disabled):active { transform: scale(0.97); }'),
    'override is after the primary press rule');
  assert.ok(overrideStart > stylesCss.indexOf('button.secondary-button:not(:disabled):active { transform: scale(0.98); }'),
    'override is after the secondary press rule');
  // Every class-based danger/delete/void button is in the list.
  for (const sel of [
    'button.danger-button:not(:disabled):active',
    'button.text-button.danger:not(:disabled):active',
    'button.customer-card-delete-btn:not(:disabled):active',
    'button.delete-payment:not(:disabled):active',
    'button.delete-incident:not(:disabled):active',
    'button.void-payment:not(:disabled):active',
    'button.ds-btn--danger:not(:disabled):active',
    'button.bc-remove-btn:not(:disabled):active',
    'button.ci-remove:not(:disabled):active',
    'button#voidPaymentConfirmBtn:not(:disabled):active'
  ]) assert.ok(override.includes(sel), `override covers ${sel}`);
  // The [data-*] delete list matches the item-21 sweep's list exactly.
  const sweepStart = stylesCss.indexOf('[data-delete-payment], [data-transaction-delete]');
  const sweepEnd = stylesCss.indexOf(' { display:inline-flex;', sweepStart);
  const sweepAttrs = [...stylesCss.slice(sweepStart, sweepEnd).matchAll(/\[data-[a-z-]+\]/g)].map((m) => m[0]);
  assert.equal(sweepAttrs.length, 17, 'the item-21 sweep lists 17 delete data-attributes');
  const overrideAttrs = [...override.matchAll(/\[data-[a-z-]+\]/g)].map((m) => m[0]);
  assert.deepEqual([...overrideAttrs].sort(), [...sweepAttrs].sort(), 'the danger override covers exactly the item-21 delete list');
  // No scale anywhere on a danger/delete/void :active rule (the old
  // profile-delete-confirm 0.97 is gone with it). Comments are stripped
  // first: the global press why-comment itself mentions "danger", and
  // the scan must judge selectors, not prose.
  const noComments = stylesCss.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of noComments.matchAll(/([^{]+):active[^{]*\{[^}]*\}/g)) {
    // :not(...) arguments are exclusions, not the button: the sheet close
    // rule mentions .profile-delete-centered only to EXCLUDE the centred
    // delete dialog, and the close button itself is not a delete button.
    const sel = m[1].replace(/:not\([^)]*\)/g, '');
    if (/danger|delete|void|ds-btn--danger|bc-remove|ci-remove/i.test(sel)) {
      assert.ok(!m[0].includes('scale('), `no scale on danger :active rule: ${sel.trim().slice(-80)}`);
    }
  }
  assert.ok(!stylesCss.includes('.profile-sheet-actions .profile-delete-confirm:active{transform:scale(0.97)}'),
    'the old Delete :active 0.97 is gone');
  assert.ok(stylesCss.includes('.profile-sheet-actions .profile-delete-confirm:active{transform:none}'),
    'profile Delete :active is no-scale');
  assert.ok(stylesCss.includes('danger/delete/void buttons\n   get NO scale at all (below, P3-2c)'),
    'the global press why-comment records the danger no-scale');
});

// Phase 3 P3-2d: icon-only buttons press deeper (0.92) than the global
// 0.95 — a small round target reads as a firmer tap. (0,3,1) beats the
// global (0,2,1) press rule; transform only, so the global filter dim
// still applies. .close-button is scale ONLY — the 16px X size is
// deliberate (item 20) and untouched. Delete buttons are NOT here: they
// are danger (P3-2c, no scale), and no element carries both an icon
// class and a delete/danger class.
test('styles.css: icon-only buttons press deeper (0.92), transform only, no unqualified rule (Phase 3 P3-2d)', () => {
  const iconStart = stylesCss.indexOf('button.icon-button:not(:disabled):active,');
  assert.ok(iconStart > -1, 'the grouped icon press rule exists');
  const iconDecl = '{ transform: scale(0.92); }';
  const iconEnd = stylesCss.indexOf(iconDecl, iconStart);
  assert.ok(iconEnd > iconStart, 'the icon rule sets scale 0.92');
  const iconRule = stylesCss.slice(iconStart, iconEnd + iconDecl.length);
  assert.ok(iconRule.includes('button.close-button:not(:disabled):active'), 'the icon rule covers .close-button too');
  // Source order: after global, primary, secondary and danger, so its
  // (0,3,1) selectors beat the global (0,2,1) outright and tie the
  // danger override (no class overlap — no element carries both).
  assert.ok(iconStart > stylesCss.indexOf('button:not(:disabled):active { transform: scale(0.95);'),
    'icon rule is after the global press rule');
  assert.ok(iconStart > stylesCss.indexOf('button.primary-button:not(:disabled):active { transform: scale(0.97); }'),
    'icon rule is after the primary press rule');
  assert.ok(iconStart > stylesCss.indexOf('button.secondary-button:not(:disabled):active { transform: scale(0.98); }'),
    'icon rule is after the secondary press rule');
  assert.ok(iconStart > stylesCss.indexOf('button.danger-button:not(:disabled):active,'),
    'icon rule is after the danger no-scale override');
  // No delete/danger/void words in the rule itself (the why-comment above
  // it mentions them in prose only — the rule must stay clean so the P3-2c
  // no-scale scan never trips on it).
  assert.ok(!/danger|delete|void/i.test(iconRule), 'the icon rule mentions no delete/danger/void');
  assert.ok(!iconRule.includes('.customer-card-delete-btn') && !iconRule.includes('.ci-remove'),
    'delete buttons are not in the icon rule');
  // No unqualified icon/close/theme :active rule may exist — the plain
  // (0,2,0) selector loses to the global (0,2,1) press rule and never renders.
  assert.ok(!/\.icon-button:active/.test(stylesCss), 'no unqualified .icon-button:active rule may exist');
  assert.ok(!/\.close-button:active/.test(stylesCss), 'no unqualified .close-button:active rule may exist');
  assert.ok(!/\.theme-toggle:active/.test(stylesCss), 'no unqualified .theme-toggle:active rule may exist');
  // The three fixed site rules exist at (0,3,1), 0.92.
  assert.ok(stylesCss.includes('button.theme-toggle:not(:disabled):active {\n  transform: scale(0.92);\n}'),
    'theme-toggle presses 0.92');
  assert.ok(navCss.includes('button.scroll-top-button:not(:disabled):active {\n  transform: scale(0.92);\n}'),
    'scroll-top presses 0.92');
  assert.ok(navCss.includes('button.breadcrumb-back-btn:not(:disabled):active {\n  transform: scale(0.92);\n}'),
    'breadcrumb-back presses 0.92');
  // Old dead values are gone from their own rules (the remaining
  // translateY(0) is the sheet open state; the remaining 0.96s are the
  // bottom-nav press and the QC success pills — all unrelated).
  const scrollStart = navCss.indexOf('button.scroll-top-button:not(:disabled):active');
  const scrollRule = navCss.slice(scrollStart, navCss.indexOf('}', scrollStart));
  assert.ok(!scrollRule.includes('translateY(0)'), 'scroll-top no longer carries the dead translateY(0)');
  const crumbStart = navCss.indexOf('button.breadcrumb-back-btn:not(:disabled):active');
  const crumbRule = navCss.slice(crumbStart, navCss.indexOf('}', crumbStart));
  assert.ok(!crumbRule.includes('scale(0.96)'), 'breadcrumb-back no longer carries the dead 0.96');
  // The 16px close X is untouched: scale only, no size change in the rule.
  assert.ok(!iconRule.includes('width') && !iconRule.includes('height'),
    'icon rule changes no size — the 16px X stays');
});

test('styles.css: the toggle-row switch is pure CSS on aria-checked, token colours only', () => {
  assert.ok(stylesCss.includes('.mobile-more-menu button.more-menu-toggle-row'), 'the toggle row is scoped to the More menu');
  assert.ok(stylesCss.includes('.more-menu-toggle-switch'), 'the switch track exists');
  assert.ok(stylesCss.includes('.more-menu-toggle-row[aria-checked="true"] .more-menu-toggle-switch'), 'ON state is driven by aria-checked');
  assert.ok(stylesCss.includes('background:var(--green)'), 'ON track uses the brand-green token');
  assert.ok(stylesCss.includes('background:var(--line)'), 'OFF track uses the line token');
  assert.ok(stylesCss.includes('background:var(--surface)'), 'the knob uses the surface token (dark-safe, no new hex)');
});

// ---- i18n + catalog ------------------------------------------------------

test('i18n: both toggle keys exist in EN and UR with the spec wording', () => {
  assert.equal(TRANSLATIONS.en.more_menu_button_sound, 'Button Press Sound');
  assert.equal(TRANSLATIONS.en.more_menu_button_sound_sub, 'Play tactile click sound & tap feel on buttons');
  assert.equal(TRANSLATIONS.ur.more_menu_button_sound, 'بٹن دبانے کی آواز');
  assert.equal(TRANSLATIONS.ur.more_menu_button_sound_sub, 'بٹن دبانے پر ہلکی کلک آواز اور ٹچ کا احساس چلائیں');
});

test('storage catalog: the setting key is registered under category ui', () => {
  const entry = STORAGE_KEYS_CATALOG.find((item) => item.key === BUTTON_SOUND_STORAGE_KEY);
  assert.ok(entry, 'app_button_sound_enabled must be in STORAGE_KEYS_CATALOG');
  assert.equal(entry.category, 'ui');
  assert.equal(entry.critical, false);
});
