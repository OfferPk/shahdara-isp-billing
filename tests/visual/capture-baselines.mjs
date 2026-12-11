// capture-baselines.mjs — CSS Phase 4 G02 visual baseline harness.
//
// Captures the 5 guard screens (home, customers, collection, baqaya,
// reports) at 360px + 768px, English + Urdu, light + dark (40 WebP images)
// from the built app in dist/, seeded ONLY with the synthetic roster
// ("Test Customer NN", tests/e2e/seed-roster.mjs). No real ledger
// data ever enters a baseline: the browser profile is fresh, the
// roster is pattern-fake, and the clock is frozen so month/date
// labels cannot drift between captures.
//
// Usage (from the repo root, after `node build.mjs`):
//   node tests/visual/capture-baselines.mjs           # --check (default)
//   node tests/visual/capture-baselines.mjs --check   # diff vs baselines
//   node tests/visual/capture-baselines.mjs --update  # rewrite baselines
//                                                     # + manifest.json
//   node tests/visual/capture-baselines.mjs --check --only home,reports
//
// --check exits 1 when any screen differs from its baseline by more
// than DIFF_RATIO_LIMIT of pixels (per-channel tolerance below), so a
// CSS PR can run it before/after and see exactly which screens moved.
// Intentional visual changes land with --update in the same PR; the
// unit test tests/css-phase4-g02-visual-baselines.test.js pins the
// manifest hashes so baselines cannot change silently.
//
// Why not Playwright toHaveScreenshot in CI: pixel rendering (fonts,
// antialiasing) differs between this VM's Chromium and the CI runner,
// so CI pixel-diffing would flake on every PR. The harness runs where
// the probes run (same Chromium + fonts as the baselines), and CI
// guards baseline integrity through the manifest unit test instead.
//
// Chrome: $CHROME_BIN, else /opt/meta-chromium/chrome, else
// google-chrome / chromium on PATH. The app is loaded via file://
// (Chrome 158 blocks http://127.0.0.1 through Local Network Access).

import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildSyntheticRosterState } from '../e2e/seed-roster.mjs';
import { STORAGE_KEY } from '../../core.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(path.dirname(HERE));
const BASELINE_DIR = path.join(HERE, 'baselines');
const MANIFEST_PATH = path.join(BASELINE_DIR, 'manifest.json');
const DIST_INDEX = path.join(ROOT, 'dist', 'index.html');

export const SCREENS = ['home', 'customers', 'collection', 'baqaya', 'reports'];
export const WIDTHS = [
  { width: 360, height: 740 },
  { width: 768, height: 1024 },
];
export const LANGS = ['en', 'ur'];
export const THEMES = ['light', 'dark'];
// A pixel counts as changed when any channel moves by more than this.
const CHANNEL_TOLERANCE = 16;
// --check fails when the changed-pixel ratio exceeds this (0.5%).
const DIFF_RATIO_LIMIT = 0.005;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- WebP
// Baselines are WebP (quality 85): ~5x smaller than PNG at this
// fidelity, and a 256-colour palette PNG was measured to destroy
// light-grey small text. Pixel diffing decodes both images in the
// capture browser's canvas (below), so no image codec dependency.
export function parseWebpSize(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') {
    throw new Error('not a WebP');
  }
  const kind = buf.toString('ascii', 12, 16);
  if (kind === 'VP8 ') {
    // Lossy frame: 3-byte tag, 3-byte magic, then 14-bit dims.
    const off = 20 + 3 + 3;
    return { width: buf.readUInt16LE(off) & 0x3fff, height: buf.readUInt16LE(off + 2) & 0x3fff };
  }
  if (kind === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (kind === 'VP8X') {
    // Extended: 4 flag/reserved bytes, then 24-bit (width-1, height-1).
    return {
      width: buf.readUIntLE(24, 3) + 1,
      height: buf.readUIntLE(27, 3) + 1,
    };
  }
  throw new Error(`unsupported WebP chunk ${kind}`);
}

// ---------------------------------------------------------------- CDP
class Ws {
  constructor(wsUrl) {
    const u = new URL(wsUrl);
    this.host = u.hostname; this.port = Number(u.port);
    this.path = u.pathname + u.search;
    this.buf = Buffer.alloc(0); this.handlers = []; this.id = 0;
    this.pending = new Map();
  }

  connect() {
    return new Promise((resolve, reject) => {
      const key = crypto.randomBytes(16).toString('base64');
      this.sock = net.connect(this.port, this.host, () => {
        this.sock.write(`GET ${this.path} HTTP/1.1\r\nHost: ${this.host}:${this.port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
      });
      let hs = Buffer.alloc(0); let done = false;
      this.sock.on('data', (chunk) => {
        if (!done) {
          hs = Buffer.concat([hs, chunk]);
          const idx = hs.indexOf('\r\n\r\n');
          if (idx === -1) return;
          done = true; this.buf = hs.subarray(idx + 4); this.drain(); resolve();
        } else { this.buf = Buffer.concat([this.buf, chunk]); this.drain(); }
      });
      this.sock.on('error', reject);
    });
  }

  drain() {
    for (;;) {
      if (this.buf.length < 2) return;
      const fin = (this.buf[0] & 0x80) !== 0;
      const op = this.buf[0] & 0x0f;
      let len = this.buf[1] & 0x7f; let off = 2;
      if (len === 126) { if (this.buf.length < 4) return; len = this.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (this.buf.length < 10) return; len = Number(this.buf.readBigUInt64BE(2)); off = 10; }
      if (this.buf.length < off + len) return;
      const payload = this.buf.subarray(off, off + len);
      this.buf = this.buf.subarray(off + len);
      if (op === 1 && fin) {
        let msg; try { msg = JSON.parse(payload.toString('utf8')); } catch { continue; }
        if (msg.id && this.pending.has(msg.id)) {
          this.pending.get(msg.id)(msg); this.pending.delete(msg.id);
        } else this.handlers.forEach((h) => h(msg));
      }
    }
  }

  send(method, params = {}) {
    const id = ++this.id;
    const data = Buffer.from(JSON.stringify({ id, method, params }));
    const mask = crypto.randomBytes(4);
    let header;
    if (data.length < 126) header = Buffer.from([0x81, 0x80 | data.length]);
    else if (data.length < 65536) {
      header = Buffer.alloc(4); header[0] = 0x81; header[1] = 0x80 | 126;
      header.writeUInt16BE(data.length, 2);
    } else {
      header = Buffer.alloc(10); header[0] = 0x81; header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(data.length), 2);
    }
    const masked = Buffer.alloc(data.length);
    for (let i = 0; i < data.length; i++) masked[i] = data[i] ^ mask[i % 4];
    this.sock.write(Buffer.concat([header, mask, masked]));
    return new Promise((resolve, reject) => {
      this.pending.set(id, resolve);
      setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); reject(new Error(`cdp timeout ${method}`)); }
      }, 30000);
    });
  }

  onEvent(fn) { this.handlers.push(fn); }
}

function httpJson(port, pathName) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: pathName }, (res) => {
      let d = ''; res.on('data', (c) => { d += c; });
      res.on('end', () => { try { resolve(JSON.parse(d)); } catch { reject(new Error('bad json')); } });
    }).on('error', reject);
  });
}

function chromeBin() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  if (existsSync('/opt/meta-chromium/chrome')) return '/opt/meta-chromium/chrome';
  return 'google-chrome';
}

async function launchChrome() {
  const port = 9300 + (process.pid % 400);
  const profile = path.join(os.tmpdir(), `g02-visual-profile-${process.pid}`);
  const flags = [
    '--headless=new', '--no-sandbox', '--ignore-certificate-errors',
    '--allow-file-access-from-files', '--hide-scrollbars',
    '--force-device-scale-factor=1', '--disable-lcd-text',
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  ];
  const webglFile = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
  if (existsSync(webglFile)) {
    flags.push(`--hatch-webgl-allowed-domains-file=${webglFile}`);
    flags.push('--hatch-webgl-allowed-domains-sha256=8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6');
  }
  const proc = spawn(chromeBin(), [...flags, 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 40; i++) {
    try {
      const targets = await httpJson(port, '/json/list');
      const page = targets.find((t) => t.type === 'page');
      if (page) return { proc, page };
    } catch { /* not up yet */ }
    await sleep(500);
  }
  proc.kill();
  throw new Error('Chrome did not start (set CHROME_BIN)');
}

// Determinism script, evaluated before any app code on every load:
// synthetic roster only, chosen theme/language, frozen clock
// (11 Dec 2026 10:00 local — a fixed billing month), seeded RNG.
function initScript(lang, theme, seedState) {
  return `(() => {
    try {
      if (!localStorage.getItem(${JSON.stringify(STORAGE_KEY)})) {
        localStorage.setItem(${JSON.stringify(STORAGE_KEY)}, ${JSON.stringify(JSON.stringify(seedState))});
      }
      localStorage.setItem('shahdara_theme', ${JSON.stringify(theme)});
      localStorage.setItem('shahdara_language_v1', ${JSON.stringify(lang)});
    } catch {}
    const RealDate = Date;
    const FIXED = new RealDate(2026, 11, 11, 10, 0, 0).getTime();
    class FrozenDate extends RealDate {
      constructor(...args) { super(...(args.length ? args : [FIXED])); }
      static now() { return FIXED; }
    }
    window.Date = FrozenDate;
    let s = 123456789;
    Math.random = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  })()`;
}

// Near-zero durations, NOT animation:none — removing the animation
// strands fade-in screens at their base opacity (pale baselines);
// completing instantly lands every element on its final state.
const FREEZE_CSS = `*,*::before,*::after{animation-duration:0.01ms!important;animation-delay:0ms!important;animation-iteration-count:1!important;transition-duration:0.01ms!important;transition-delay:0ms!important;caret-color:transparent!important;scroll-behavior:auto!important}`;

async function captureAll(only, baselines = null) {
  if (!existsSync(DIST_INDEX)) {
    throw new Error('dist/index.html missing — run `node build.mjs` first');
  }
  const seedState = buildSyntheticRosterState();
  const { proc, page } = await launchChrome();
  const exceptions = [];
  const shots = new Map(); // file -> Buffer (encoded PNG)
  try {
    const ws = new Ws(page.webSocketDebuggerUrl);
    await ws.connect();
    ws.onEvent((m) => {
      if (m.method === 'Runtime.exceptionThrown') {
        exceptions.push(m.params.exceptionDetails?.text || 'exception');
      }
    });
    await ws.send('Page.enable');
    await ws.send('Runtime.enable');
    const evalJs = async (expr) => {
      const r = await ws.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.result?.exceptionDetails) {
        throw new Error(`eval: ${JSON.stringify(r.result.exceptionDetails).slice(0, 300)}`);
      }
      return r.result?.result?.value;
    };
    const waitFor = async (expr, label) => {
      for (let i = 0; i < 60; i++) {
        if (await evalJs(`Boolean(${expr})`)) return;
        await sleep(500);
      }
      throw new Error(`timeout waiting for ${label}`);
    };
    const settle = async () => {
      await evalJs(`(async () => {
        const st = document.createElement('style');
        st.textContent = ${JSON.stringify(FREEZE_CSS)};
        document.head.appendChild(st);
        window.scrollTo(0, 0);
        try { await document.fonts.ready; } catch {}
        return 'ok';
      })()`);
      await sleep(700);
      await evalJs('window.scrollTo(0,0); "ok"');
      await sleep(200);
    };
    const shot = async (name) => {
      const r = await ws.send('Page.captureScreenshot', { format: 'webp', quality: 85 });
      shots.set(name, Buffer.from(r.result.data, 'base64'));
    };
    const goto = async (hash) => {
      await evalJs(`location.hash = ${JSON.stringify(hash)}; 'ok'`);
      await sleep(400);
    };

    const base = pathToFileURL(DIST_INDEX).href;
    for (const { width, height } of WIDTHS) {
      for (const lang of LANGS) {
        for (const theme of THEMES) {
          const tag = `${width}-${lang}-${theme}`;
          const want = (screen) => !only || only.includes(screen);
          await ws.send('Emulation.setDeviceMetricsOverride', {
            width, height, deviceScaleFactor: 1, mobile: width < 500,
          });
          const { result } = await ws.send('Page.addScriptToEvaluateOnNewDocument', {
            source: initScript(lang, theme, seedState),
          });
          // Hop through about:blank: navigating to the same URL with a
          // new hash is a same-document jump and the init script
          // (theme/language/seed) would never re-run.
          await ws.send('Page.navigate', { url: 'about:blank' });
          await sleep(300);
          await ws.send('Page.navigate', { url: `${base}#/home` });
          await waitFor(`document.querySelector('#billingDashboard')`, 'home');
          await sleep(1500);
          // Theme init reads the data-theme attribute, not storage
          // (app.js initTheme), so set it directly; then prove both
          // axes applied — identical baselines across lang/theme are
          // the failure this guard exists to catch.
          await evalJs(`document.documentElement.setAttribute('data-theme', ${JSON.stringify('THEME')}); 'ok'`.replace('THEME', theme));
          const applied = await evalJs(`({
            theme: document.documentElement.getAttribute('data-theme'),
            lang: document.documentElement.lang,
            dir: document.documentElement.dir,
          })`);
          if (applied.theme !== theme || applied.lang !== lang) {
            throw new Error(`combo ${tag} did not apply: ${JSON.stringify(applied)}`);
          }
          if (want('home')) { await settle(); await shot(`home-${tag}.webp`); }

          if (want('customers') || want('baqaya')) {
            await goto('#/customers');
            await waitFor(`document.querySelector('#customerList [data-customer-id]')`, 'customers');
            if (want('customers')) { await settle(); await shot(`customers-${tag}.webp`); }
          }
          if (want('baqaya')) {
            await evalJs(`document.querySelector('#customerList [data-customer-id]').click(); 'ok'`);
            await waitFor(`document.querySelector('#profileTabBaqaya')`, 'profile');
            await sleep(600);
            await evalJs(`document.querySelector('#profileTabBaqaya').click(); 'ok'`);
            await waitFor(
              `!document.querySelector('#profilePanelBaqaya').hidden`,
              'baqaya panel',
            );
            await settle();
            // At 768px the profile sits below the fold; bring the
            // Baqaya panel itself into view or the baseline would
            // duplicate the customers screen.
            await evalJs(`document.querySelector('#profilePanelBaqaya').scrollIntoView({ block: 'start' }); 'ok'`);
            await sleep(400);
            await shot(`baqaya-${tag}.webp`);
          }
          if (want('reports')) {
            await goto('#/reports');
            await waitFor(`document.body.dataset.screen === 'reports'`, 'reports');
            await settle();
            await shot(`reports-${tag}.webp`);
          }
          if (want('collection')) {
            await goto('#/collect');
            await waitFor(
              `(() => { const m = document.querySelector('#quickCollectModal');
                 return m && (m.open || getComputedStyle(m).display !== 'none'); })()`,
              'quick collect',
            );
            await settle();
            await shot(`collection-${tag}.webp`);
          }
          await ws.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: result.identifier });
          console.log(`captured ${tag}`);
        }
      }
    }
    if (baselines) {
      // Decode baseline + fresh capture in the page canvas and diff.
      var ratios = new Map();
      for (const [file, buf] of shots) {
        const base = baselines.get(file);
        if (!base) { ratios.set(file, null); continue; }
        const ratio = await evalJs(`(async () => {
          const load = async (b64) => {
            const img = new Image();
            img.src = 'data:image/webp;base64,' + b64;
            await img.decode();
            const c = document.createElement('canvas');
            c.width = img.naturalWidth; c.height = img.naturalHeight;
            const x = c.getContext('2d', { willReadFrequently: true });
            x.drawImage(img, 0, 0);
            return { w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data };
          };
          const A = await load(${JSON.stringify('BASE64_A')});
          const B = await load(${JSON.stringify('BASE64_B')});
          if (A.w !== B.w || A.h !== B.h) return 1;
          let changed = 0;
          for (let i = 0; i < A.d.length; i += 4) {
            if (Math.abs(A.d[i] - B.d[i]) > ${CHANNEL_TOLERANCE}
              || Math.abs(A.d[i + 1] - B.d[i + 1]) > ${CHANNEL_TOLERANCE}
              || Math.abs(A.d[i + 2] - B.d[i + 2]) > ${CHANNEL_TOLERANCE}) changed++;
          }
          return changed / (A.w * A.h);
        })()`.replace('BASE64_A', base.toString('base64')).replace('BASE64_B', buf.toString('base64')));
        ratios.set(file, ratio);
      }
    }
  } finally {
    proc.kill();
  }
  if (exceptions.length) {
    throw new Error(`page exceptions during capture: ${exceptions.slice(0, 3).join(' | ')}`);
  }
  return { shots, ratios: typeof ratios !== 'undefined' ? ratios : null };
}

function manifestFor(shots) {
  const entries = [...shots.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([file, buf]) => {
    const { width, height } = parseWebpSize(buf);
    const [screen, w, lang, theme] = file.replace(/\.webp$/, '').split('-');
    return {
      file, screen, width: Number(w), lang, theme,
      widthPx: width, heightPx: height, bytes: buf.length,
      sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    };
  });
  return {
    version: 1,
    screens: SCREENS,
    widths: WIDTHS,
    langs: LANGS,
    themes: THEMES,
    seed: 'synthetic roster (tests/e2e/seed-roster.mjs), frozen clock 2026-12-11',
    entries,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const update = args.includes('--update');
  const onlyIdx = args.indexOf('--only');
  const only = onlyIdx >= 0 ? args[onlyIdx + 1].split(',') : null;
  if (only && update) throw new Error('--only cannot combine with --update (manifest must stay complete)');
  let baselines = null;
  if (!update) {
    baselines = new Map();
    if (existsSync(BASELINE_DIR)) {
      for (const f of readdirSync(BASELINE_DIR)) {
        if (f.endsWith('.webp')) baselines.set(f, readFileSync(path.join(BASELINE_DIR, f)));
      }
    }
  }
  const { shots, ratios } = await captureAll(only, baselines);
  mkdirSync(BASELINE_DIR, { recursive: true });
  if (update) {
    for (const [file, buf] of shots) writeFileSync(path.join(BASELINE_DIR, file), buf);
    writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifestFor(shots), null, 2)}\n`);
    const total = [...shots.values()].reduce((n, b) => n + b.length, 0);
    console.log(`updated ${shots.size} baselines, ${(total / 1024).toFixed(0)} KiB total`);
    return;
  }
  let failures = 0;
  for (const file of [...shots.keys()].sort()) {
    const ratio = ratios.get(file);
    if (ratio === null || ratio === undefined) {
      console.log(`MISSING baseline ${file}`);
      failures++;
      continue;
    }
    const pct = (ratio * 100).toFixed(3);
    if (ratio > DIFF_RATIO_LIMIT) {
      console.log(`DIFF ${file}: ${pct}% pixels changed (limit ${DIFF_RATIO_LIMIT * 100}%)`);
      failures++;
    } else {
      console.log(`ok   ${file}: ${pct}%`);
    }
  }
  if (failures) {
    console.log(`${failures} screen(s) moved vs baseline — intentional? rerun with --update in the same PR`);
    process.exit(1);
  }
  console.log('all baselines match');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => { console.error(err.message); process.exit(2); });
}
