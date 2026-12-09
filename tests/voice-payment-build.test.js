import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, countFirstLoadRequests, VOICE_MODEL_FILES, VOICE_WASM_DIST, VOICE_LAZY_FILES, isVoiceLazyFile } from '../build.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAX_FILE_BYTES = 100 * 1024 * 1024;

async function listFiles(dir, prefix = '') {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...await listFiles(path.join(dir, entry.name), rel));
    else out.push(rel);
  }
  return out;
}

test('voice payment (Option 1): the Whisper model + WASM ship in dist, under the GitHub 100 MB file limit, and never in first load', async () => {
  const dist = await mkdtemp(path.join(os.tmpdir(), 'shahdara-dist-voice-'));
  try {
    const distFiles = await build({ root: ROOT, dist, quiet: true });
    const files = new Set(await listFiles(dist));

    // The exact shippable set: 13 q8 model files + 1 WASM runtime.
    for (const modelFile of VOICE_MODEL_FILES) {
      assert.ok(files.has(modelFile), `dist contains ${modelFile}`);
      const bytes = (await stat(path.join(dist, modelFile))).size;
      assert.ok(bytes < MAX_FILE_BYTES, `${modelFile} is ${bytes} bytes — under GitHub's 100 MB file limit`);
      assert.ok(bytes > 0, `${modelFile} is not empty`);
    }
    assert.ok(files.has(VOICE_WASM_DIST), `dist contains ${VOICE_WASM_DIST}`);
    assert.ok((await stat(path.join(dist, VOICE_WASM_DIST))).size < MAX_FILE_BYTES, 'WASM runtime is under the 100 MB file limit');

    // The lazy voice entries ship as real files with stable names.
    for (const lazyFile of VOICE_LAZY_FILES) {
      assert.ok(files.has(lazyFile), `dist contains ${lazyFile}`);
      assert.ok(distFiles.includes(lazyFile), `${lazyFile} is a build output`);
    }

    // First load is unchanged: the model, the WASM runtime and the voice
    // entries are lazy (first mic tap only), so they add zero requests
    // to the 25-request budget.
    const firstLoad = await countFirstLoadRequests(dist);
    assert.ok(firstLoad.length <= 25, `first load needs ${firstLoad.length} requests: ${firstLoad.join(', ')}`);
    for (const lazyFile of [...VOICE_MODEL_FILES, VOICE_WASM_DIST, ...VOICE_LAZY_FILES]) {
      assert.ok(!firstLoad.includes(lazyFile), `${lazyFile} is not in first load`);
    }
    assert.ok(firstLoad.every((f) => !isVoiceLazyFile(f)), 'no lazy voice file is in first load');

    // The service worker must NOT precache the model or the WASM runtime
    // (R4: cache.addAll is all-or-nothing, and Transformers.js owns
    // those files in the Cache API itself).
    const sw = await readFile(path.join(dist, 'sw.js'), 'utf8');
    const appFiles = JSON.parse(sw.match(/const APP_FILES = (\[[^\]]*\]);/)[1]);
    for (const lazyFile of [...VOICE_MODEL_FILES, VOICE_WASM_DIST, ...VOICE_LAZY_FILES]) {
      assert.ok(!appFiles.includes(`./${lazyFile}`), `sw precache excludes ${lazyFile}`);
    }
    assert.ok(!/models\/|wasm\//.test(sw), 'sw.js carries no models/ or wasm/ reference at all');
  } finally {
    await rm(dist, { recursive: true, force: true });
  }
});

test('voice payment (Option 1): the voice sheet survives inside Quick Collect and auto-save skips Review', async () => {
  // Probe-found fixes (360px probe, 2026-12-09): three defects that unit
  // tests never caught, each pinned here so a regression fails the gate.
  const voice = await readFile(path.join(ROOT, 'voice-payment.js'), 'utf8');
  const qc = await readFile(path.join(ROOT, 'nav-quick-collect.js'), 'utf8');

  // 1. Nested-dialog marker: the voice sheet opens FROM INSIDE the Quick
  // Collect dialog. Without data-nested-dialog, the Universal Dialog
  // Controller (#215) closes the host on showModal, the screen router
  // then steps history back off #/collect, and its popstate closes the
  // voice sheet too — the mic tap shows nothing.
  assert.ok(voice.includes("data-nested-dialog"), 'voice dialog carries the data-nested-dialog marker');

  // 2. transcribeWithTimeout unwraps the worker {type, text} into the bare
  // text string — the save path must pass the string through, not .text
  // (a string's .text is undefined, which handleTranscript reads as
  // "nothing heard" and the payment never saves).
  assert.ok(voice.includes('handleTranscript(result)') || voice.includes('handleTranscript(result,'), 'auto-save passes the unwrapped transcript text');
  assert.ok(!voice.includes('handleTranscript(result.text)'), 'no handleTranscript(result.text) — the .text read is the nothing-heard bug');

  // 3. QC voice submit uses the direct-save button: a plain requestSubmit
  // lands on the Review confirm step and waits for the user, so the
  // auto-save never completes. The direct-save click arms
  // requestDirectSave, and the submit handler skips confirm only while
  // the collection is standard (amount <= dues, cash, no TID) — exactly
  // what the voice auto-save decision guarantees; otherwise it falls
  // back to confirm.
  const voiceSubmit = qc.slice(qc.indexOf('voiceMicBtn.addEventListener'));
  assert.ok(voiceSubmit.includes('directSaveBtn'), 'QC voice submit goes through the direct-save button');
});

test('voice payment (Option 1): the worker is a self-contained module the browser can load', async () => {
  const dist = await mkdtemp(path.join(os.tmpdir(), 'shahdara-dist-voice-worker-'));
  try {
    await build({ root: ROOT, dist, quiet: true });
    const worker = await readFile(path.join(dist, 'voice-transcribe-worker.js'), 'utf8');
    // The worker is built standalone (splitting off, transformers inlined):
    // no bare npm import survives into dist, and the model path is the
    // repo-relative models/ dir the app ships.
    assert.ok(!/^import .* from '@huggingface\/transformers'/m.test(worker), 'worker inlines transformers — no bare npm import in dist');
    assert.ok(worker.includes('./models/whisper-tiny/'), 'worker loads the model from the shipped models/ dir');
    assert.ok(worker.includes('./wasm/'), 'worker loads the WASM runtime from the shipped wasm/ dir');
    assert.ok(worker.includes("language: 'ur'") || worker.includes('language:"ur"'), 'worker forces Urdu');
    assert.ok(worker.includes("dtype: 'q8'") || worker.includes('dtype:"q8"'), 'worker uses the q8 dtype');
    // The voice entry creates the worker by URL, never by a literal
    // dynamic import the static walker would follow into first load.
    const voice = await readFile(path.join(dist, 'voice-payment.js'), 'utf8');
    assert.ok(voice.includes('voice-transcribe-worker.js'), 'voice entry references the worker by name');
  } finally {
    await rm(dist, { recursive: true, force: true });
  }
});
