// G42aa: stable-token quintet migrated; ratchet re-pinned.
// Mic permission flow (user, 2026-12-10): the app itself asks for mic
// access — query/probe BEFORE the model download, a denied-site guide
// with "Dobara check karein", and no session latch (the old
// micDeniedThisSession flag trapped every later tap behind a toast
// until reload). Pattern-fake data only; no live data. The mic button's
// 🎙 glyph is batch 22's item — this file pins it UNTOUCHED, it only
// checks the permission state badge beside it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { TRANSLATIONS } from '../nav-language.js';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// Fresh module instance per load: voice-payment.js keeps module-level
// state (dialog, worker, loadPromise), so each test imports it under a
// new ?v= query — Node treats the query as a distinct module, and the
// shared imports (voice-parse, core, nav-language, ds-icons) stay
// stateless. Without this, one test's denial would leak into the next.
let importCounter = 0;

function makeTrack() {
  return { stopped: false, stop() { this.stopped = true; } };
}

function makeFakeElement(tag = 'div') {
  const handlers = {};
  const el = {
    tagName: String(tag || 'div').toUpperCase(),
    children: [],
    style: {},
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    hidden: false,
    open: false,
    textContent: '',
    _html: '',
    _selectors: {},
    set innerHTML(v) { this._html = String(v); },
    get innerHTML() { return this._html; },
    setAttribute() {},
    getAttribute() { return null; },
    appendChild(child) { this.children.push(child); return child; },
    addEventListener(type, fn) { (handlers[type] ||= []).push(fn); },
    removeEventListener() {},
    remove() {},
    focus() {},
    click() { (handlers.click || []).slice().forEach((fn) => fn({ preventDefault() {} })); },
    showModal() { this.open = true; },
    close() { this.open = false; },
    querySelector(sel) { return (this._selectors[sel] ||= makeFakeElement('button')); },
    querySelectorAll() { return []; },
  };
  return el;
}

function makeFakeDocument() {
  const created = [];
  const doc = {
    documentElement: {
      getAttribute: () => 'en',
      setAttribute() {},
      classList: { add() {}, remove() {} },
    },
    head: { appendChild() {} },
    body: { appendChild(el) { created.push(el); return el; } },
    getElementById: () => null,
    createElement: (tag) => { const el = makeFakeElement(tag); created.push(el); return el; },
  };
  return { doc, created };
}

function makeFakeWorkerClass(calls) {
  return class FakeWorker {
    constructor() { calls.workers += 1; }
    postMessage(msg) {
      // The fake model "loads" instantly: a load request resolves ready.
      if (msg && msg.type === 'load' && typeof this.onmessage === 'function') {
        this.onmessage({ data: { type: 'ready', device: 'wasm' } });
      }
    }
    terminate() {}
  };
}

// permissionState: the Permissions API state ('granted'|'prompt'|'denied').
// gumBehavior: 'grant' or an Error name getUserMedia must reject with.
// permissionsApi: false simulates iOS Safari (no navigator.permissions).
async function loadVoiceModule({ permissionState = 'granted', gumBehavior = 'grant', permissionsApi = true } = {}) {
  const holder = { state: permissionState };
  const calls = { gum: 0, workers: 0 };
  const tracks = [];
  const { doc, created } = makeFakeDocument();
  globalThis.document = doc;
  const nav = {
    mediaDevices: {
      getUserMedia: async () => {
        calls.gum += 1;
        if (gumBehavior === 'grant') {
          const track = makeTrack();
          tracks.push(track);
          return { getTracks: () => tracks };
        }
        const err = new Error(gumBehavior);
        err.name = gumBehavior;
        throw err;
      },
    },
    storage: { persist: async () => true },
  };
  if (permissionsApi) {
    nav.permissions = {
      query: async () => ({ state: holder.state, onchange: null }),
    };
  }
  globalThis.navigator = nav;
  globalThis.Worker = makeFakeWorkerClass(calls);
  const mod = await import(`../voice-payment.js?v=${++importCounter}`);
  const dialog = () => created.find((el) => el.tagName === 'DIALOG');
  return { mod, holder, calls, tracks, doc, created, dialog };
}

function dummyContext(micButton = null) {
  return {
    surface: 'qc',
    micButton,
    roster: [],
    getDues: () => null,
    prefill: () => true,
    submit: () => true,
  };
}

// ---------------------------------------------------------------------------
// queryMicPermission
// ---------------------------------------------------------------------------
test('mic permission: query returns the Permissions API state verbatim', async () => {
  for (const state of ['granted', 'prompt', 'denied']) {
    const { mod } = await loadVoiceModule({ permissionState: state });
    assert.equal(await mod.queryMicPermission(), state, `query returns ${state}`);
  }
});

test('mic permission: query returns unknown without a Permissions API (iOS Safari)', async () => {
  const { mod } = await loadVoiceModule({ permissionsApi: false });
  assert.equal(await mod.queryMicPermission(), 'unknown');
});

test('mic permission: query returns unknown when the query itself throws', async () => {
  const { doc } = makeFakeDocument();
  globalThis.document = doc;
  globalThis.navigator = {
    mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) },
    permissions: { query: async () => { throw new Error('nope'); } },
  };
  globalThis.Worker = class {};
  const mod = await import(`../voice-payment.js?v=${++importCounter}`);
  assert.equal(await mod.queryMicPermission(), 'unknown');
});

// ---------------------------------------------------------------------------
// classifyMicError + probeMic
// ---------------------------------------------------------------------------
test('mic permission: error names split into denied / missing / busy / cancelled / failed', async () => {
  const { mod } = await loadVoiceModule();
  const named = (name) => { const e = new Error(name); e.name = name; return e; };
  assert.equal(mod.classifyMicError(named('NotAllowedError')), 'denied');
  assert.equal(mod.classifyMicError(named('SecurityError')), 'denied');
  assert.equal(mod.classifyMicError(named('NotFoundError')), 'missing');
  assert.equal(mod.classifyMicError(named('OverconstrainedError')), 'missing');
  assert.equal(mod.classifyMicError(named('NotReadableError')), 'busy');
  assert.equal(mod.classifyMicError(named('AbortError')), 'cancelled');
  assert.equal(mod.classifyMicError(named('TypeError')), 'failed');
  assert.equal(mod.classifyMicError(null), 'failed');
  assert.equal(mod.classifyMicError({}), 'failed');
});

test('mic permission: probe grants and stops every track immediately', async () => {
  const { mod, calls, tracks } = await loadVoiceModule({ permissionState: 'prompt' });
  assert.equal(await mod.probeMic(), 'granted');
  assert.equal(calls.gum, 1, 'probe called getUserMedia once');
  assert.equal(tracks.length, 1, 'probe got a stream');
  assert.equal(tracks[0].stopped, true, 'probe stopped the track — no leaked stream');
});

test('mic permission: probe returns the classified kind on rejection', async () => {
  for (const [name, kind] of [['NotAllowedError', 'denied'], ['NotFoundError', 'missing'], ['NotReadableError', 'busy'], ['AbortError', 'cancelled']]) {
    const { mod } = await loadVoiceModule({ permissionState: 'prompt', gumBehavior: name });
    assert.equal(await mod.probeMic(), kind, `${name} probes as ${kind}`);
  }
});

// ---------------------------------------------------------------------------
// The gate: denied → guide, recheck → proceed, no latch trap
// ---------------------------------------------------------------------------
test('mic permission: denied state shows the guide, never probes, never loads the model', async () => {
  const micButton = makeFakeElement('button');
  const { mod, calls, dialog } = await loadVoiceModule({ permissionState: 'denied' });
  const ok = await mod.startVoicePayment(dummyContext(micButton));
  assert.equal(ok, false, 'denied does not proceed');
  assert.equal(calls.gum, 0, 'no getUserMedia call on a denied origin (it cannot re-prompt)');
  assert.equal(calls.workers, 0, 'no model load attempted while denied');
  const dlg = dialog();
  assert.ok(dlg && dlg.open, 'guide dialog is open');
  assert.match(dlg.innerHTML, /Microphone is blocked for this site/, 'guide title, not the generic one-liner');
  assert.match(dlg.innerHTML, /Open Chrome first/, 'guide sends the user to Chrome first (PWA has no address bar)');
  assert.match(dlg.innerHTML, /Site settings/, 'guide names site settings');
  assert.match(dlg.innerHTML, /Check again/, 'guide has a re-check button');
  assert.equal(micButton.dataset.mic, 'denied', 'mic button carries the denied state');
});

test('mic permission: guide re-check proceeds when the site is allowed — no reload needed', async () => {
  const { mod, holder, dialog } = await loadVoiceModule({ permissionState: 'denied' });
  await mod.startVoicePayment(dummyContext(makeFakeElement('button')));
  const dlg = dialog();
  assert.match(dlg.innerHTML, /Microphone is blocked for this site/, 'guide is showing');
  holder.state = 'granted';
  dlg.querySelector('[data-voice-recheck]').click();
  await sleep(30);
  assert.match(dlg.innerHTML, /First time it takes/, 're-check flips into the model load prompt');
});

test('mic permission: no latch trap — a later tap proceeds once the site is allowed', async () => {
  // Regression: the old micDeniedThisSession flag was set on the first
  // denial and never cleared, so every later tap showed only a toast
  // even after the user unblocked the site. Only a reload escaped it.
  const { mod, holder, dialog } = await loadVoiceModule({ permissionState: 'denied' });
  const first = await mod.startVoicePayment(dummyContext(makeFakeElement('button')));
  assert.equal(first, false, 'first tap while denied does not proceed');
  holder.state = 'granted';
  const second = await mod.startVoicePayment(dummyContext(makeFakeElement('button')));
  assert.equal(second, true, 'second tap after allowing proceeds');
  assert.match(dialog().innerHTML, /First time it takes/, 'second tap reaches the load prompt');
});

test('mic permission: prompt state probes BEFORE the model download', async () => {
  const { mod, calls, tracks, dialog } = await loadVoiceModule({ permissionState: 'prompt' });
  const ok = await mod.startVoicePayment(dummyContext(makeFakeElement('button')));
  assert.equal(ok, true, 'probe-granted proceeds');
  assert.equal(calls.gum, 1, 'exactly one getUserMedia call — the probe, before any model work');
  assert.equal(calls.workers, 0, 'model not touched before the mic is known-good');
  assert.equal(tracks[0].stopped, true, 'probe track stopped before the load prompt');
  assert.match(dialog().innerHTML, /First time it takes/, 'load prompt renders after the probe');
});

test('mic permission: granted state skips the probe and goes straight to the load prompt', async () => {
  const { mod, calls, dialog } = await loadVoiceModule({ permissionState: 'granted' });
  const ok = await mod.startVoicePayment(dummyContext(makeFakeElement('button')));
  assert.equal(ok, true);
  assert.equal(calls.gum, 0, 'granted needs no probe');
  assert.match(dialog().innerHTML, /First time it takes/, 'load prompt renders');
});

// ---------------------------------------------------------------------------
// startRecording catch split (end to end through Load now)
// ---------------------------------------------------------------------------
test('mic permission: record-time denial shows the guide and marks the button denied', async () => {
  const micButton = makeFakeElement('button');
  const { mod, dialog } = await loadVoiceModule({ permissionState: 'granted', gumBehavior: 'NotAllowedError' });
  await mod.startVoicePayment(dummyContext(micButton));
  dialog().querySelector('[data-voice-load-now]').click();
  await sleep(50);
  const dlg = dialog();
  assert.match(dlg.innerHTML, /Microphone is blocked for this site/, 'denial at record time shows the guide, not the generic error');
  assert.equal(micButton.dataset.mic, 'denied', 'button marked denied');
  assert.equal(micButton.dataset.model, 'ready', 'model-ready flip ran on load success');
});

test('mic permission: record-time missing mic shows the missing message, busy mic the busy message', async () => {
  for (const [name, snippet] of [['NotFoundError', 'No microphone on this device'], ['NotReadableError', 'Microphone is busy']]) {
    const { mod, dialog } = await loadVoiceModule({ permissionState: 'granted', gumBehavior: name });
    await mod.startVoicePayment(dummyContext(makeFakeElement('button')));
    dialog().querySelector('[data-voice-load-now]').click();
    await sleep(50);
    assert.match(dialog().innerHTML, new RegExp(snippet.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `${name} shows its own message`);
  }
});

test('mic permission: record-time abort closes silently, no error dialog', async () => {
  const { mod, dialog } = await loadVoiceModule({ permissionState: 'granted', gumBehavior: 'AbortError' });
  await mod.startVoicePayment(dummyContext(makeFakeElement('button')));
  dialog().querySelector('[data-voice-load-now]').click();
  await sleep(50);
  assert.equal(dialog().open, false, 'abort closes the dialog silently');
});

// ---------------------------------------------------------------------------
// Strings, CSS badge, wiring pins
// ---------------------------------------------------------------------------
test('mic permission: guide + busy strings exist in English and Urdu', () => {
  for (const lang of ['en', 'ur']) {
    for (const key of ['voice_mic_guide_title', 'voice_mic_guide_steps', 'voice_mic_recheck', 'voice_mic_busy']) {
      assert.equal(typeof TRANSLATIONS[lang][key], 'string', `${key} exists in ${lang}`);
      assert.ok(TRANSLATIONS[lang][key].length > 0, `${key} is non-empty in ${lang}`);
    }
  }
  assert.equal(TRANSLATIONS.en.voice_mic_guide_steps.split('\n').length, 4, 'EN guide has four numbered steps');
  assert.equal(TRANSLATIONS.ur.voice_mic_guide_steps.split('\n').length, 4, 'UR guide has four numbered steps');
});

test('mic permission: denied badge rule exists after the pending badge and uses token colours', () => {
  const styles = read('styles.css');
  const denied = styles.match(/\.voice-mic-btn\[data-mic="denied"\]::after \{[^}]*\}/s);
  assert.ok(denied, 'denied badge rule exists');
  assert.match(denied[0], /content: "!";/, 'denied badge is a "!"');
  assert.match(denied[0], /background: var\(--color-overdue\);/ /* G42aa: dead fallback dropped */, 'denied badge uses the overdue token');
  const pendingAt = styles.indexOf('.voice-mic-btn[data-model="pending"]::after');
  const deniedAt = styles.indexOf('.voice-mic-btn[data-mic="denied"]::after');
  assert.ok(pendingAt >= 0 && deniedAt > pendingAt, 'denied rule comes after the pending rule, so it wins at equal specificity');
});

test('mic permission: the session latch is gone and the gate runs before the model', () => {
  const voice = read('voice-payment.js');
  assert.ok(!voice.includes('micDeniedThisSession'), 'no session latch left — the trap dies with the variable, not with a clear');
  const entry = voice.slice(voice.indexOf('export async function startVoicePayment'));
  assert.match(entry, /await runMicGate\(dlg\)/, 'entry runs the mic gate');
  assert.ok(entry.indexOf('await runMicGate(dlg)') < entry.indexOf('renderLoadPrompt(dlg)'), 'gate runs before the load prompt');
});

test('mic permission: the three mic buttons keep their emoji glyph untouched (batch 22 owns it)', () => {
  const index = read('index.html');
  assert.match(index, /id="quickCollectVoiceMicBtn"[^>]*>🎙<\/button>/, 'QC mic button glyph untouched');
  assert.match(index, /id="fieldModeVoiceMicBtn"[^>]*>🎙<\/button>/, 'Field Mode mic button glyph untouched');
  const app = read('app.js');
  assert.ok(app.includes('data-voice-mic data-model="pending"') && app.includes('>🎙</button>'), 'profile mic button glyph untouched');
});
