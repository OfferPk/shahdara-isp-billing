// CSS Phase 4 G13v8 — styles breakpoint rare tail (styles.css only).
// The de-facto scale is 380/480/620/640/700/800/900/1150 (G25
// decision). Seventeen rare sites aligned to it: 360x8 to 380,
// 420 and 500 to 480, 720 to 700, 768 to 800, min-860 to 900, 960 to below-900 range, 1050x2 and 1100 to 1150. The single 320 site stays
// for the last slice (G13d). Band shifts are named in the PR
// body and probed at each changed band. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
const widths = [...bare.matchAll(/@media[^{]*?\((?:min|max)-width:\s*([\d.]+)px\)/g)]
  .map((m) => Number(m[1]));
const count = (v) => widths.filter((w) => w === v).length;

test('G13v8-1: rare values gone, only scale plus the held 320 remain', () => {
  for (const gone of [360, 420, 500, 720, 768, 860, 960, 1050, 1100]) {
    assert.equal(count(gone), 0, `${gone} aligned away`);
  }
  const allowed = new Set([320, 380, 480, 620, 640, 700, 800, 900, 1150]);
  assert.ok(widths.every((w) => allowed.has(w)), 'width census on scale');
  assert.equal(count(320), 1, '320 held for the last slice');
});

test('G13v8-2: scale census after alignment', () => {
  assert.equal(count(380), 12); /* Business Khooji bar-row <=380 (house scale) +1 2026-12-29 */
  assert.equal(count(480), 11); /* search-placeholder <=480 block +1 */
  assert.equal(count(700), 15);
  assert.equal(count(800), 12);
  assert.equal(count(900), 1);
  assert.equal(count(1150), 7);
});

test('G13v8-3: small-phone rules now ride 380 and 480', () => {
  assert.ok(bare.includes('@media(max-width:380px){.quick-payment-button'));
  assert.ok(bare.includes('@media (max-width: 380px) {\n  .topbar'));
  assert.ok(bare.includes('@media(max-width:480px){#addCustomerDialog'));
  assert.ok(bare.includes('@media (max-width: 480px) {\n  #quickCollectModal.qc-success-open .qc-modal-grabber'));
});

test('G13v8-4: mid rules now ride 700, 800 and 900', () => {
  assert.ok(bare.includes('@media (max-width: 700px) {\n  .register-tables-grid'));
  assert.ok(bare.includes('@media (max-width: 800px) {\n  .mig-form-grid'));
  assert.ok(bare.includes('@media (min-width: 900px) {\n  .pnl-dual-panel'));
  assert.ok(bare.includes('@media (width < 900px) { .transaction-filters'));
});

test('G13v8-5: wide rules now ride 1150, declarations kept', () => {
  assert.equal(bare.split('@media(max-width:1150px){.phase3-metric-grid').length - 1, 2);
  assert.ok(bare.includes('@media(max-width:1150px){.report-row{grid-template-columns:repeat(3,minmax(0,1fr))}'));
  assert.ok(bare.includes('.mig-form-grid {\n  display: grid;\n  grid-template-columns: 1fr 1fr;'));
  assert.ok(bare.includes('.pnl-dual-panel {\n  display: grid;\n  grid-template-columns: 1fr;'));
});
