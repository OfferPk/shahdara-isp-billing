/**
 * voice-transcribe-worker.js — Whisper transcription worker (Voice Payment
 * Option 1). A module Web Worker: the model runs off the main thread, so a
 * 5-15 s WASM transcription never freezes the collection screen.
 *
 * Loads the onnx-community whisper-tiny checkpoint (q8) from the repo's own
 * model files (./models/whisper-tiny/) with remote models disabled — nothing
 * is fetched from the network after the first load, and audio never leaves
 * the phone. WebGPU first (fast), WASM fallback (every phone). The single
 * JSEP WASM runtime (./wasm/ort-wasm-simd-threaded.jsep.wasm) serves both
 * backends.
 *
 * NOTE (2026-12-09 hotfix): the library resolves a local model as
 * localModelPath + MODEL_ID + filename (getModelFile): the MODEL_ID is
 * appended as a subdirectory. So localModelPath is the PARENT (./models/)
 * and MODEL_ID is the BARE dir name ('whisper-tiny'). The previous values
 * (localModelPath './models/whisper-tiny/' + MODEL_ID
 * 'onnx-community/whisper-tiny') resolved to
 * './models/whisper-tiny/onnx-community/whisper-tiny/config.json' — a path
 * that does not exist — and the first load 404d on every device. Never put
 * the org prefix in MODEL_ID, and never point localModelPath at the model
 * dir itself.
 *
 * Protocol (postMessage):
 *   in:  { type: 'load' }                          -> progress + 'ready'
 *   in:  { type: 'transcribe', audio: Float32Array } (16 kHz mono)
 *   out: { type: 'progress', file, loaded, total, overall }  (0..1)
 *   out: { type: 'ready', device }
 *   out: { type: 'result', text }
 *   out: { type: 'error', message }
 *
 * The worker is kept alive for the session once loaded: re-creating the
 * pipeline per mic tap would re-read ~45 MB of weights from the cache.
 */
import { pipeline, env } from '@huggingface/transformers';

// Local model only — never fetch weights from the network.
env.allowRemoteModels = false;
env.allowLocalModels = true;
// Parent dir only: getModelFile appends MODEL_ID as a subdirectory, so
// localModelPath + MODEL_ID + 'config.json' must be the shipped path
// './models/whisper-tiny/config.json' (see header note — 2026-12-09 hotfix).
env.localModelPath = './models/';
env.backends.onnx.wasm.wasmPaths = './wasm/';

const MODEL_ID = 'whisper-tiny';

let transcriberPromise = null;
let readyDevice = null;

function overallProgress(loaded, total) {
  // NaN/Infinity/negative progress must never reach the sheet as a
  // NaN percent; clamp to a plain 0..1 fraction.
  if (!Number.isFinite(loaded) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(1, Math.max(0, loaded / total));
}

// 16 kHz mono: two minutes is far beyond a spoken payment; anything
// longer is a stuck mic, not a payment, and must not hang the worker.
const MAX_AUDIO_SAMPLES = 16000 * 120;

function cleanAudioSamples(raw) {
  const audio = raw instanceof Float32Array ? raw : new Float32Array(raw || []);
  if (audio.length === 0) throw new Error('No voice was recorded. Try again.');
  if (audio.length > MAX_AUDIO_SAMPLES) throw new Error('That recording is too long. Keep it under two minutes.');
  const clean = new Float32Array(audio.length);
  for (let i = 0; i < audio.length; i += 1) {
    const sample = audio[i];
    clean[i] = Number.isFinite(sample) ? Math.min(1, Math.max(-1, sample)) : 0;
  }
  return clean;
}

async function loadTranscriber() {
  if (transcriberPromise) return transcriberPromise;
  transcriberPromise = (async () => {
    const devices = ['webgpu', 'wasm'];
    let lastError = null;
    for (const device of devices) {
      try {
        const transcriber = await pipeline('automatic-speech-recognition', MODEL_ID, {
          device,
          dtype: 'q8',
          progress_callback: (progress) => {
            // progress: { status, file, loaded, total } per file.
            if (progress && progress.status === 'progress') {
              self.postMessage({
                type: 'progress',
                file: progress.file || '',
                loaded: progress.loaded || 0,
                total: progress.total || 0,
                overall: overallProgress(progress.loaded, progress.total),
              });
            } else if (progress && progress.status === 'done') {
              self.postMessage({
                type: 'progress',
                file: progress.file || '',
                loaded: progress.total || 0,
                total: progress.total || 0,
                overall: 1,
              });
            }
          },
        });
        readyDevice = device;
        return transcriber;
      } catch (err) {
        // WebGPU unavailable or failed: fall through to WASM.
        lastError = err;
      }
    }
    throw lastError || new Error('Whisper model failed to load on every backend.');
  })();
  return transcriberPromise;
}

self.onmessage = async (event) => {
  const data = event.data || {};
  try {
    if (data.type === 'load') {
      await loadTranscriber();
      self.postMessage({ type: 'ready', device: readyDevice });
      return;
    }
    if (data.type === 'transcribe') {
      const transcriber = await loadTranscriber();
      const audio = cleanAudioSamples(data.audio);
      // Force Urdu: auto-detect mislabels Urdu as Hindi. The parser handles
      // both Urdu script and Roman Urdu transcripts.
      const output = await transcriber(audio, {
        language: 'ur',
        task: 'transcribe',
      });
      const text = typeof output === 'string' ? output : (output && output.text) || '';
      self.postMessage({ type: 'result', text: String(text).trim() });
      return;
    }
    // An unknown message must still get a reply — silence would leave
    // the voice sheet waiting forever.
    throw new Error('Unknown voice worker message.');
  } catch (err) {
    // A failed load must not poison later taps: drop the promise so the
    // next mic tap retries (e.g. after the user switches to WiFi).
    if (data.type === 'load' || data.type === 'transcribe') {
      transcriberPromise = null;
      readyDevice = null;
    }
    self.postMessage({
      type: 'error',
      message: typeof err === 'string' && err ? err
        : (err && err.message) ? String(err.message) : 'Transcription failed.',
    });
  }
};
