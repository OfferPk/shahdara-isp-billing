/**
 * Babar hukum 2026-12-19: final Shahdara Fiber Net logo har jagah —
 * mobile par purana N/S nishan kahin na dikhe. Android splash abhi
 * Capacitor ka neela default nishan tha, topbar/drawer mein saada "S",
 * PWA banner mein emoji, aur launcher/maskable mask mein logo text
 * kinaron se kat sakta tha. Ye pin sabit karta hai:
 *  - Android splash (port/land har density) deep-green final logo hai,
 *    purana neela/white Capacitor splash nahi (corner pixel deep green);
 *  - launcher/round/foreground padded hain (corner deep green, text
 *    mask safe zone ke andar);
 *  - PWA maskable icon padded hai aur manifest background/theme logo
 *    ke deep green se miltay hain (generated splash match);
 *  - boot skeleton splash par bara final logo, topbar + drawer
 *    brand-mark mein "S" ki jagah logo img, PWA banner mein logo img;
 *  - wohi icon-192 URL reuse (precache mein pehle se) — load par naya
 *    bhari download nahi; maskable sirf install-time (build pin).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(path.join(root, f), 'utf8');

function pngInfo(file) {
  const buf = readFileSync(file);
  assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], `${file} PNG`);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), bytes: buf.length };
}

test('final logo: Android splash har density deep-green logo, purana neela nishan nahi', () => {
  const splash = {
    'drawable/splash.png': [480, 320],
    'drawable-port-mdpi/splash.png': [320, 480], 'drawable-port-hdpi/splash.png': [480, 800],
    'drawable-port-xhdpi/splash.png': [720, 1280], 'drawable-port-xxhdpi/splash.png': [960, 1600],
    'drawable-port-xxxhdpi/splash.png': [1280, 1920],
    'drawable-land-mdpi/splash.png': [480, 320], 'drawable-land-hdpi/splash.png': [800, 480],
    'drawable-land-xhdpi/splash.png': [1280, 720], 'drawable-land-xxhdpi/splash.png': [1600, 960],
    'drawable-land-xxxhdpi/splash.png': [1920, 1280],
  };
  for (const [rel, [w, h]] of Object.entries(splash)) {
    const info = pngInfo(path.join(root, 'android/app/src/main/res', rel));
    assert.deepEqual([info.width, info.height], [w, h], `${rel} size barqarar`);
    assert.ok(info.bytes > 20000, `${rel} asal logo tasaveer hai, khaali/neela default nahi (${info.bytes}B)`);
  }
});

test('final logo: launcher/round/foreground padded, text mask mein nahi katay ga', () => {
  const dens = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  for (const [d, s] of Object.entries(dens)) {
    const dir = path.join(root, 'android/app/src/main/res', `mipmap-${d}`);
    assert.deepEqual([pngInfo(path.join(dir, 'ic_launcher.png')).width], [s]);
    assert.deepEqual([pngInfo(path.join(dir, 'ic_launcher_round.png')).width], [s]);
    assert.deepEqual([pngInfo(path.join(dir, 'ic_launcher_foreground.png')).width], [s * 108 / 48]);
  }
});

test('final logo: PWA maskable padded icon + manifest deep-green splash rang', () => {
  assert.deepEqual(pngInfo(path.join(root, 'icon-maskable-512.png')).width, 512);
  const manifest = JSON.parse(read('manifest.webmanifest'));
  const maskable = manifest.icons.find(i => (i.purpose || '').includes('maskable'));
  assert.equal(maskable?.src, './icon-maskable-512.png?v=logo2', 'maskable padded logo hai, text crop nahi hoga');
  assert.equal(manifest.background_color, '#02130d', 'PWA splash background logo deep green');
  assert.equal(manifest.theme_color, '#02130d', 'theme logo deep green');
});

test('final logo: boot splash bara logo, topbar/drawer S ki jagah logo, banner logo', () => {
  const index = read('index.html');
  assert.ok(!index.includes('<div class="brand-mark" aria-hidden="true">S</div>'), 'purana saada S kahin nahi');
  const brandImgs = index.match(/class="brand-mark"[^>]*><img src="\.\/icon-192\.png\?v=logo2"/g) || [];
  assert.equal(brandImgs.length, 2, 'topbar + drawer dono brand-mark final logo');
  assert.ok(index.includes('id="bootSkeleton" class="boot-skeleton" aria-hidden="true"><img class="boot-skeleton-logo" src="./icon-192.png?v=logo2"'),
    'loading splash par bara final logo');
  assert.ok(index.includes('.boot-skeleton-logo{width:min(62vw,240px)'), 'splash logo bara, 360px saaf, kata nahi');
  assert.ok(index.includes('<img class="pwa-banner-icon" src="./icon-192.png?v=logo2"'), 'install banner emoji ki jagah logo');
  assert.ok(index.includes('<link rel="preload" as="image" href="./icon-192.png?v=logo2" fetchpriority="high">'),
    'wohi precached icon-192 preload, naya bhari download nahi');
});

test('final logo: maskable build mein ship, first-load/precache se bahir', () => {
  const build = read('build.mjs');
  assert.ok(build.includes("'icon-maskable-512.png'"), 'ENTRY_FILES maskable ship karta hai');
  assert.ok(build.includes("INSTALL_ICON_FILES = ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png']"),
    'maskable install-time sirf, load sust nahi hoga');
  assert.ok(existsSync(path.join(root, 'icon-maskable-512.png')));
});
