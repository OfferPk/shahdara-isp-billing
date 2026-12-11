// CSS Phase 4 G02 — visual baseline integrity guard.
//
// The baselines in tests/visual/baselines/ (5 screens x 360/768px x
// English/Urdu x light/dark) are captured locally by
// tests/visual/capture-baselines.mjs, where Chromium + fonts match
// the capture environment. CI cannot pixel-diff them (font rendering
// differs on the runner and would flake every PR), so CI guards the
// next best thing: the full matrix exists, every WebP is valid with
// the expected dimensions, hashes match the manifest (baselines
// cannot change silently — an intentional visual change must run
// the harness --update in the same PR), and sizes stay repo-friendly.

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASELINE_DIR = path.join(HERE, 'visual', 'baselines');
const manifest = JSON.parse(readFileSync(path.join(BASELINE_DIR, 'manifest.json'), 'utf8'));

const SCREENS = ['home', 'customers', 'collection', 'baqaya', 'reports'];
const WIDTHS = [{ width: 360, height: 740 }, { width: 768, height: 1024 }];
const LANGS = ['en', 'ur'];
const THEMES = ['light', 'dark'];
const MAX_FILE_BYTES = 200 * 1024;
const MAX_TOTAL_BYTES = 2 * 1024 * 1024;

function expectedFiles() {
  const files = [];
  for (const screen of SCREENS) {
    for (const { width } of WIDTHS) {
      for (const lang of LANGS) {
        for (const theme of THEMES) files.push(`${screen}-${width}-${lang}-${theme}.webp`);
      }
    }
  }
  return files.sort();
}

test('G02 manifest covers the full 5-screen matrix', () => {
  assert.deepEqual(manifest.screens, SCREENS);
  assert.deepEqual(manifest.langs, LANGS);
  assert.deepEqual(manifest.themes, THEMES);
  assert.equal(manifest.entries.length, 40);
  assert.deepEqual(manifest.entries.map((e) => e.file).sort(), expectedFiles());
});

test('G02 baseline files on disk match the manifest exactly (no extras, no missing)', () => {
  const onDisk = readdirSync(BASELINE_DIR).filter((f) => f.endsWith('.webp')).sort();
  assert.deepEqual(onDisk, expectedFiles());
});

function webpSize(buf) {
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
  const kind = buf.toString('ascii', 12, 16);
  if (kind === 'VP8 ') {
    return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  }
  if (kind === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  assert.equal(kind, 'VP8X', `unsupported WebP chunk ${kind}`);
  return { width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 };
}

test('G02 every baseline is a valid WebP with expected dimensions and hash', () => {
  for (const entry of manifest.entries) {
    const buf = readFileSync(path.join(BASELINE_DIR, entry.file));
    const viewport = WIDTHS.find((w) => w.width === entry.width);
    const size = webpSize(buf);
    assert.equal(size.width, viewport.width, `${entry.file}: widthPx`);
    assert.equal(size.height, viewport.height, `${entry.file}: heightPx`);
    assert.equal(entry.widthPx, viewport.width, `${entry.file}: manifest widthPx`);
    assert.equal(entry.heightPx, viewport.height, `${entry.file}: manifest heightPx`);
    assert.equal(entry.bytes, buf.length, `${entry.file}: manifest bytes`);
    const sha = crypto.createHash('sha256').update(buf).digest('hex');
    assert.equal(entry.sha256, sha,
      `${entry.file}: hash drift — rerun capture-baselines.mjs --update in the same PR`);
  }
});

test('G02 baselines stay repo-friendly in size', () => {
  let total = 0;
  for (const entry of manifest.entries) {
    assert.ok(entry.bytes <= MAX_FILE_BYTES, `${entry.file}: ${entry.bytes} bytes over budget`);
    total += entry.bytes;
  }
  assert.ok(total <= MAX_TOTAL_BYTES, `total ${total} bytes over budget`);
});

test('G02 lang/theme axes are real: no duplicate baselines across the matrix', () => {
  // The capture failure this guards: theme/language silently not
  // applying, producing 40 files that are really 10 images x4.
  const hashes = manifest.entries.map((e) => e.sha256);
  assert.equal(new Set(hashes).size, hashes.length, 'duplicate baseline images found');
});

test('G02 harness exists and seeds only synthetic data', () => {
  const harness = path.join(HERE, 'visual', 'capture-baselines.mjs');
  assert.ok(existsSync(harness), 'capture harness missing');
  const src = readFileSync(harness, 'utf8');
  assert.match(src, /seed-roster\.mjs/, 'harness must seed the synthetic roster');
  assert.match(src, /--update/, 'harness must support --update');
  assert.match(src, /--check/, 'harness must support --check');
});
