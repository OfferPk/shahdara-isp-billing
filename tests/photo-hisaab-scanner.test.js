/**
 * photo-hisaab-scanner.test.js - Photo se Hisaab: browser glue helpers.
 *
 * Only the parts that run without a camera, a dialog or the network:
 * the esbuild CJS shape of tesseract.js, and the canvas image prep
 * with stubbed canvas deps. The live Tesseract worker
 * (loadPhotoHisaabWorker / recognizePhotoText) is NOT unit-tested —
 * it fetches the worker script + language models from the CDN on
 * first use and needs a real browser; the review screen's manual
 * type-pick + empty-field path covers the no-OCR case instead.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import {
  resolveCreateWorker,
  compressPhotoHisaabThumb,
  downscaleImageForOcr,
  PHOTO_HISAAB_OCR_MAX_DIMENSION,
  PHOTO_HISAAB_THUMB_MAX_DIMENSION
} from '../photo-hisaab-scanner.js';
import { PHOTO_HISAAB_THUMB_MAX_BYTES } from '../photo-hisaab-thumbs.js';

const SCANNER_SRC = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'photo-hisaab-scanner.js'), 'utf8');

test('the scanner imports the prebuilt ESM bundle, not the CJS entry (dist budget)', () => {
  // The CJS entry makes esbuild emit a __commonJS shim chunk of its
  // own — one file over the 25-file budget. The ESM bundle exports
  // default-only and bundles as a single lazy chunk.
  assert.ok(SCANNER_SRC.includes("import('tesseract.js/dist/tesseract.esm.min.js')"));
  assert.ok(!SCANNER_SRC.includes("import('tesseract.js')"));
});

test('resolveCreateWorker handles the esbuild CJS default-export shape and the named shape', () => {
  const fn = () => {};
  assert.equal(resolveCreateWorker({ createWorker: fn }), fn);
  assert.equal(resolveCreateWorker({ default: { createWorker: fn } }), fn);
  assert.equal(resolveCreateWorker({ default: {} }), null);
  assert.equal(resolveCreateWorker({}), null);
  assert.equal(resolveCreateWorker(null), null);
  assert.equal(resolveCreateWorker(undefined), null);
});

function stubImage(width, height) {
  return { width, height, close: () => {} };
}

test('compressPhotoHisaabThumb downscales to the thumb size and keeps a small-enough JPEG', async () => {
  const seen = [];
  const dataUrl = await compressPhotoHisaabThumb(stubImage(2000, 1000), {
    decodeImage: async (file) => file,
    drawCanvas: (image, width, height) => {
      seen.push({ width, height });
      return { width, height };
    },
    encodeDataUrl: async () => `data:image/jpeg;base64,${'a'.repeat(1000)}`
  });
  assert.ok(dataUrl.startsWith('data:image/jpeg'));
  assert.deepEqual(seen, [{ width: PHOTO_HISAAB_THUMB_MAX_DIMENSION, height: 240 }]);
});

test('compressPhotoHisaabThumb throws when even the smallest quality is over the cap', async () => {
  const oversized = `data:image/jpeg;base64,${'a'.repeat(PHOTO_HISAAB_THUMB_MAX_BYTES * 2)}`;
  await assert.rejects(() => compressPhotoHisaabThumb(stubImage(2000, 1000), {
    decodeImage: async (file) => file,
    drawCanvas: (image, width, height) => ({ width, height }),
    encodeDataUrl: async () => oversized
  }), /too large/);
});

test('downscaleImageForOcr caps the long edge at the OCR size', async () => {
  const seen = [];
  const blob = await downscaleImageForOcr(stubImage(3200, 1800), {
    decodeImage: async (file) => file,
    drawCanvas: (image, width, height) => {
      seen.push({ width, height });
      return { width, height };
    },
    encodeBlob: async () => ({ type: 'image/jpeg' })
  });
  assert.equal(blob.type, 'image/jpeg');
  assert.deepEqual(seen, [{ width: PHOTO_HISAAB_OCR_MAX_DIMENSION, height: 900 }]);
});

test('downscaleImageForOcr leaves a small photo at its own size', async () => {
  const seen = [];
  await downscaleImageForOcr(stubImage(800, 600), {
    decodeImage: async (file) => file,
    drawCanvas: (image, width, height) => {
      seen.push({ width, height });
      return { width, height };
    },
    encodeBlob: async () => ({ type: 'image/jpeg' })
  });
  assert.deepEqual(seen, [{ width: 800, height: 600 }]);
});

test('compressPhotoHisaabThumb rejects an unreadable photo', async () => {
  await assert.rejects(() => compressPhotoHisaabThumb({ width: 0, height: 0 }, {
    decodeImage: async (file) => file,
    drawCanvas: (image, width, height) => ({ width, height }),
    encodeDataUrl: async () => 'data:image/jpeg;base64,aaaa'
  }), /could not be read/);
});
