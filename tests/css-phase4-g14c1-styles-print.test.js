// CSS Phase 4 G14c1 — styles print, cert/QA modal tail
// (styles.css only). Census at base: thirty-three real print
// blocks; twenty-two of them whiten only the shell of twenty-nine
// cert/QA modals, leaving flipped dark tokens and literal dark
// inner pieces to print inside that white shell. One appended
// grouped print block resets the flipped tokens on each modal
// root and corrects the splice/migration literal dark pieces.
// Fences: no new distinct hex, no important flag in the block,
// receipt/batch/reminder/thermal flows get no selector.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const css = root('styles.css');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function printBlocks() {
  const blocks = [];
  let at = bare.indexOf('@media print');
  while (at > -1) {
    let depth = 0;
    for (let i = bare.indexOf('{', at); i < bare.length; i++) {
      if (bare[i] === '{') depth++;
      if (bare[i] === '}' && --depth === 0) {
        blocks.push(bare.slice(at, i + 1));
        at = bare.indexOf('@media print', i);
        break;
      }
    }
  }
  return blocks;
}
const blocks = printBlocks();
const tail = blocks[blocks.length - 1];

const ROOTS = [
  '.splice-modal', '.plan-migration-modal', '.optical-acceptance-modal',
  '.drop-safety-modal', '.ethernet-cert-modal', '.orl-cert-modal',
  '.ddmi-cert-modal', '.dispersion-cert-modal', '.bend-loss-cert-modal',
  '.bidirectional-otdr-modal', '.otdr-deadzone-modal', '.splitter-qa-modal',
  '.ferrule-geometry-modal', '.fusion-arc-qa-modal', '.strip-force-qa-modal',
  '#spliceMfdOffsetModal', '#spliceSleeveCureModal', '#fiberCleaveQualityModal',
  '#otdrGhostArtifactModal', '#ribbonSpliceQaModal', '#fastConnectorQaModal',
  '#adssSagTensionModal', '#armoredCableCrushModal', '#cableJettingModal',
  '#tubeSlittingAccessModal', '#conduitPullingModal',
  '#spectralAttenuationModal', '#foscSealModal', '#thermalCyclingModal',
];

test('G14c1-1: print census — thirty-four real blocks, tail is the cert reset', () => {
  assert.equal(blocks.length, 34, 'thirty-three at base plus the grouped tail');
  assert.ok(tail.includes('--ink: rgb\(23 46 41\);'), 'tail carries the token reset');
  // Every cert root already had a shell-whitening print block at base.
  const earlier = blocks.slice(0, -1).join('\n');
  for (const r of ROOTS) assert.ok(earlier.includes(r), `${r} had a shell print block`);
});

test('G14c1-2: flipped tokens reset on all twenty-nine modal roots', () => {
  const m = tail.match(/([^{}]*)\{\s*--ink: rgb\(23 46 41\);([^}]*)\}/);
  assert.ok(m, 'token reset rule exists');
  for (const r of ROOTS) assert.ok(m[1].includes(r), `reset scope includes ${r}`);
  for (const decl of [
    '--muted: rgb(88 110 101);',
    '--line: rgb(220 230 225);',
    '--surface: rgb(255 255 255);',
    '--surface-soft: rgb(246 249 247);',
    '--surface-subtle: rgb(248 250 249);',
    '--bg-card: rgb(255 255 255);',
    '--dk-ink: rgb(23 46 41);',
    '--ds-line: rgb(226 232 240);',
  ]) {
    assert.ok(m[2].includes(decl), `reset includes ${decl}`);
  }
});

test('G14c1-3: literal dark inner pieces corrected, dark-scoped and outranking', () => {
  for (const sel of [
    '[data-theme="dark"] .splice-form.splice-form',
    '[data-theme="dark"] .splice-kpi-card.splice-kpi-card',
    '[data-theme="dark"] .mig-subscriber-banner.mig-subscriber-banner',
    '[data-theme="dark"] .mig-proration-summary.mig-proration-summary',
  ]) {
    assert.ok(tail.includes(sel), `dark inner scope includes ${sel}`);
  }
  assert.match(tail, /background: rgb\(246 249 247\);\s*border-color: rgb\(220 230 225\);/);
  assert.match(tail, /\.mig-section-title\.mig-section-title \{\s*color: rgb\(23 46 41\);/);
  assert.match(tail, /\.mig-total-lbl\.mig-total-lbl \{\s*color: rgb\(88 110 101\);/);
});

test('G14c1-4: warning banner reuses the light trio already in the sheet', () => {
  const m = tail.match(/\.mig-warning-banner\.mig-warning-banner \{([^}]*)\}/);
  assert.ok(m, 'warning correction exists');
  assert.ok(m[1].includes('background: rgb(254 243 199);'), 'light warning background');
  assert.ok(m[1].includes('color: rgb(146 64 14);'), 'light warning ink');
  // The same values already paint the light-theme banner at base.
  assert.ok((css.match(/#fef3c7/g) || []).length >= 1, 'value pre-exists in sheet');
});

test('G14c1 fences: no new distinct hex, no important, print flows untouched', () => {
  const hexes = new Set([...bare.matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g)].map((x) => x[0].toLowerCase()));
  assert.equal(hexes.size, 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, 'distinct hex' /* G14j2 danger-ink-deep fully ridden */);
  assert.ok(!tail.includes('!important'), 'no important flag in the tail block');
  for (const flow of ['printing-receipt', 'printing-batch', 'printing-reminder', 'printing-thermal', 'receiptPrintArea']) {
    assert.ok(!tail.includes(flow), `${flow} absent from the tail block`);
  }
});
