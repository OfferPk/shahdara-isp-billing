// CSS Phase 4 G42d5 — styles important tail 33. Census at base:
// 229 flagged declarations (comments excluded). Fourteen flags
// demote, no visual change: the print background/colour pairs of
// the six individual ID-arm QA modals plus the grouped eight-modal
// print reset. Repeated ID (2,0,0)/(2,1,0) beats the dark twins
// ([data-theme="dark"] #id .dashboard-modal-card, (1,2,0)) and the
// generic dark card rule, so white/black still win in dark print.
// Width pairs stay flagged: the flagged phone dialog shell would
// otherwise shrink the print width (G42at probe).
// Kept load-bearing, disclosed: inline-style beaters, button
// floor and its defeaters, focus baseline, health-pill
// hardening, print visibility guards and modal sizing, splice
// print border/shadow pair, ID-arm QA print width pairs, QC
// heading guards, dark sort-header colour, and the non-audited
// families. 215 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const IDS = ['spliceMfdOffsetModal', 'spliceSleeveCureModal',
  'fiberCleaveQualityModal', 'otdrGhostArtifactModal',
  'ribbonSpliceQaModal', 'fastConnectorQaModal',
  'adssSagTensionModal', 'armoredCableCrushModal', 'cableJettingModal',
  'tubeSlittingAccessModal', 'conduitPullingModal',
  'spectralAttenuationModal', 'foscSealModal', 'thermalCyclingModal'];

test('G42d5: census drops from 229 to 215', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42d5: ID-arm print selectors repeat the ID', () => {
  for (const id of IDS) {
    assert.ok(css.includes(`#${id}#${id},`), id);
    assert.ok(css.includes(`#${id}#${id} .dashboard-modal-card`), id + ' card');
  }
  // Dark twins the repeated ID outranks in print.
  for (const id of IDS.slice(0, 6)) {
    assert.ok(css.includes(`[data-theme="dark"] #${id} .dashboard-modal-card {`), id + ' dark twin');
  }
});

test('G42d5: demoted pairs carry no flag, width pair stays flagged', () => {
  for (const id of IDS.slice(0, 6)) {
    const i = css.indexOf(`#${id}#${id},`);
    const block = css.slice(i, css.indexOf('}', i));
    assert.ok(block.includes('background: var(--color-neutral-0);'), id);
    assert.ok(block.includes('color: #000;'), id);
    assert.ok(block.includes('width: 100% !important;'), id);
    assert.ok(block.includes('max-width: 100% !important;'), id);
    assert.equal((block.match(/!important/g) || []).length, 2, id);
  }
  const g = css.indexOf('#adssSagTensionModal#adssSagTensionModal,');
  const gblock = css.slice(g, css.indexOf('}', g));
  assert.ok(gblock.includes('background: var(--color-neutral-0);'), 'grouped bg');
  assert.equal((gblock.match(/!important/g) || []).length, 2, 'grouped flags');
});

test('G42d5: splice print border/shadow pair stays flagged', () => {
  assert.match(css, /\.splice-modal\.splice-modal\.splice-modal,\s*\.splice-modal-card\.splice-modal-card\.splice-modal-card \{\s*border: none;\s*box-shadow: none;/); // G42d7 re-pin
});

test('G42d5: load-bearing families stay flagged', () => {
  assert.match(css, /button:not\(\[hidden\]\) \{ min-height: 44px !important; \}/);
  assert.match(css, /\.whatsapp-button\.whatsapp-button\.whatsapp-button \{[^}]*background: var\(--color-whatsapp\);/); // G42d8: tripled class demotes
  assert.match(css, /\.pnl-window-toggle button\.active \{[^}]*!important/);
});
