/**
 * Finish-list (d) — final Shahdara Fiber Net logo as the app icon.
 *
 * The owner finalised the markhor/Wi-Fi logo (2026-12-17) with app-icon
 * exports at 512 and 192. Before this change the PWA manifest offered
 * only the old green "S" icon.svg and the Android launcher still
 * carried the Capacitor default blue icon, so neither install surface
 * showed the final logo. This pin proves:
 *   - icon-192.png / icon-512.png exist at the repo root, are real
 *     PNGs, and their IHDR dimensions match their names;
 *   - the manifest lists both PNGs (installability needs 192 + 512)
 *     and every shortcut icon points at a file that exists;
 *   - build.mjs ships both PNGs into dist/ (ENTRY_FILES), so the
 *     deployed PWA and the service-worker precache carry them;
 *   - the page favicon + apple-touch-icon are the final logo PNG, the
 *     manifest no longer offers the old icon.svg on any surface, and
 *     build/sw no longer ship or precache it;
 *   - every Android mipmap density carries launcher, round and
 *     adaptive-foreground PNGs at the platform sizes, and the
 *     adaptive background is the logo's deep green, not white.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function pngSize(file) {
  const buf = readFileSync(file);
  assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    `${file} is a PNG`);
  assert.equal(buf.toString('ascii', 12, 16), 'IHDR', `${file} starts with IHDR`);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

test('final logo: root icon PNGs exist at 192 and 512', () => {
  assert.deepEqual(pngSize(path.join(root, 'icon-192.png')), { width: 192, height: 192 });
  assert.deepEqual(pngSize(path.join(root, 'icon-512.png')), { width: 512, height: 512 });
});

test('final logo: manifest lists the PNG icons and shortcut icons resolve', () => {
  const manifest = JSON.parse(readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  const bySrc = new Map(manifest.icons.map(icon => [icon.src, icon]));
  assert.equal(bySrc.get('./icon-192.png?v=logo2')?.sizes, '192x192');
  assert.equal(bySrc.get('./icon-512.png?v=logo2')?.sizes, '512x512');
  assert.equal(bySrc.get('./icon-192.png?v=logo2')?.type, 'image/png');
  assert.equal(bySrc.get('./icon-512.png?v=logo2')?.type, 'image/png');
  for (const icon of manifest.icons) {
    assert.ok(existsSync(path.join(root, icon.src.replace('./', '').split('?')[0])),
      `manifest icon ${icon.src} exists`);
  }
  for (const shortcut of manifest.shortcuts) {
    for (const icon of shortcut.icons) {
      assert.ok(existsSync(path.join(root, icon.src.replace('./', '').split('?')[0])),
        `shortcut ${shortcut.short_name} icon ${icon.src} exists`);
    }
  }
});

test('final logo: build ships both PNGs into dist', () => {
  const build = readFileSync(path.join(root, 'build.mjs'), 'utf8');
  assert.ok(build.includes("'icon-192.png'"), 'ENTRY_FILES includes icon-192.png');
  assert.ok(build.includes("'icon-512.png'"), 'ENTRY_FILES includes icon-512.png');
  assert.ok(build.includes('isInstallIconFile'),
    'install icons are excluded from first load + precache (install-time fetch, #219 budget intact)');
});

test('final logo: favicon and apple-touch-icon are the final logo, old icon.svg gone', () => {
  const index = readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(index.includes('<link rel="icon" href="./icon-192.png?v=logo2" type="image/png" sizes="192x192">'),
    'favicon is the final-logo 192 PNG');
  assert.ok(index.includes('<link rel="apple-touch-icon" href="./icon-192.png?v=logo2" sizes="192x192">'),
    'apple-touch-icon is the final-logo 192 PNG (iOS home screen)');
  assert.ok(!index.includes('icon.svg'), 'index.html no longer references the old icon');
  const manifest = JSON.parse(readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  assert.ok(manifest.icons.every(icon => icon.src.split('?')[0].endsWith('.png')),
    'manifest offers only final-logo PNGs (no old svg maskable)');
  const maskable = manifest.icons.filter(icon => (icon.purpose || '').includes('maskable'));
  assert.deepEqual(maskable.map(icon => icon.src), ['./icon-maskable-512.png?v=logo2'],
    'sirf padded maskable icon maskable hai (logo 70% safe zone, text crop nahi hoga)');
  assert.ok(manifest.icons.filter(icon => (icon.purpose || '') === 'any')
    .every(icon => icon.src !== './icon-maskable-512.png?v=logo2'),
    'full-bleed any icons maskable dawa nahi karte');
  const build = readFileSync(path.join(root, 'build.mjs'), 'utf8');
  assert.ok(!build.includes("'icon.svg'"), 'build no longer ships icon.svg into dist');
  const sw = readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.ok(sw.includes("'./icon-192.png'") && !sw.includes('icon.svg'),
    'service-worker fallback precache carries the final logo, not the old icon');
  assert.ok(!existsSync(path.join(root, 'icon.svg')), 'old icon.svg file is deleted');
});

test('final logo: Android launcher mipmaps at every density, deep-green adaptive background', () => {
  const densities = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  for (const [density, size] of Object.entries(densities)) {
    const dir = path.join(root, 'android/app/src/main/res', `mipmap-${density}`);
    assert.deepEqual(pngSize(path.join(dir, 'ic_launcher.png')),
      { width: size, height: size }, `${density} launcher`);
    assert.deepEqual(pngSize(path.join(dir, 'ic_launcher_round.png')),
      { width: size, height: size }, `${density} round launcher`);
    const foreground = size * 108 / 48;
    assert.deepEqual(pngSize(path.join(dir, 'ic_launcher_foreground.png')),
      { width: foreground, height: foreground }, `${density} adaptive foreground`);
  }
  const background = readFileSync(
    path.join(root, 'android/app/src/main/res/values/ic_launcher_background.xml'), 'utf8');
  assert.ok(background.includes('#02120C'),
    'adaptive background is the final logo deep green');
});

test('APK wrapper version matches the package version (signing untouched)', () => {
  const gradle = readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(gradle.includes(`versionName "${pkg.version}"`),
    `android versionName matches package.json ${pkg.version}`);
  const code = Number(gradle.match(/versionCode (\d+)/)?.[1]);
  const [major, minor, patch] = pkg.version.split('.').map(Number);
  assert.equal(code, major * 10000 + minor * 100 + patch,
    'versionCode is the package version packed as MMmmpp, so updates install over');
  assert.ok(!gradle.includes('signingConfig'),
    'no signing config added here — the signing-key decision is the owner\'s');
});
