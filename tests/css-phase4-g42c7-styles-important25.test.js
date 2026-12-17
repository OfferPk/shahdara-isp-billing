// CSS Phase 4 G42c7 — styles important tail 25. Census at base:
// 291 flagged declarations (comments excluded). Eight flags
// demote: the print width and max-width pair in the four
// remaining class-arm QA cert modal print rules (splitter-qa,
// ferrule-geometry, fusion-arc-qa, strip-force-qa). Each print
// rule sits later in styles.css than its modal/card base rules
// at the same single-class specificity, so the normal print pair
// still wins in print; at phone widths the flagged dialog shell
// (dialog.modal, heavier) already governed both values before
// this slice, so nothing changes there either. None of the four
// cards carries an inline width/max-width, and no later sheet
// names these classes. Kept load-bearing, disclosed: the seven
// ID-arm QA print width pairs (the flagged ID print rule beats
// the flagged phone dialog shell in narrow print; demoting
// shrinks the printed dialog from full width to the shell width
// — probe-caught, reverted before push), the cert print
// background/colour flags (dark twins are heavier), the
// splice/drop-safety/ethernet-cert/orl-cert print width pairs
// (inline max-width or a later-sheet max-width the flag must
// beat), print visibility guards and modal sizing, button floor
// and its defeaters, focus baseline, health-pill hardening,
// WhatsApp inline-style beaters, and the non-audited families.
// 283 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

const CLASS_ARM = [
  'splitter-qa', 'ferrule-geometry', 'fusion-arc-qa', 'strip-force-qa',
];
const ID_ARM = [
  'spliceMfdOffsetModal', 'spliceSleeveCureModal',
  'fiberCleaveQualityModal', 'otdrGhostArtifactModal',
  'ribbonSpliceQaModal', 'fastConnectorQaModal', 'thermalCyclingModal',
];

test('G42c7: census drops from 291 to 283, then G42c8 to 277', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c8: six more demote // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42c7: four class-arm QA print width pairs demote', () => {
  for (const name of CLASS_ARM) {
    const rule = new RegExp( // G42d4: repeated-class print selectors
      '\\.' + name + '-modal\\.' + name + '-modal,\\s*\\.' + name +
      '-modal-card\\.' + name + '-modal-card \\{[^}]*' +
      'width: 100%;\\s*max-width: 100%;\\s*\\}');
    assert.match(css, rule, name);
  }
});

test('G42c7: seven ID-arm QA print width pairs stay flagged', () => {
  for (const id of ID_ARM) {
    const rule = new RegExp( // G42d5: repeated-ID print selectors
      '#' + id + '#' + id + ',\\s*#' + id + '#' + id +
      ' \\.dashboard-modal-card \\{[^}]*' +
      'width: 100% !important;\\s*max-width: 100% !important;');
    assert.match(css, rule, id);
  }
});

test('G42c7: QA print background and colour demote (G42d4/G42d5)', () => {
  for (const name of CLASS_ARM) {
    const rule = new RegExp( // G42d4: QA print bg/colour demote, repeated class
      '\\.' + name + '-modal\\.' + name + '-modal,\\s*\\.' + name +
      '-modal-card\\.' + name + '-modal-card \\{[^}]*' +
      'background: var\\(--color-neutral-0\\);\\s*color: #000;');
    assert.match(css, rule, name);
  }
  for (const id of ID_ARM) {
    const rule = new RegExp( // G42d5: ID-arm bg/colour demote, repeated ID
      '#' + id + '#' + id + ',\\s*#' + id + '#' + id +
      ' \\.dashboard-modal-card \\{[^}]*' +
      'background: var\\(--color-neutral-0\\);\\s*color: #000;');
    assert.match(css, rule, id);
  }
});

test('G42c7: load-bearing neighbours stay flagged', () => {
  for (const name of ['splice', 'drop-safety', 'ethernet-cert', 'orl-cert']) {
    const rule = new RegExp(
      '\\.' + name + '-modal,\\s*\\.' + name + '-modal-card \\{[^}]*' +
      'width: 100% !important;\\s*max-width: 100% !important;'); // G42d2: drop-safety width pair keeps original selector, stays flagged
    assert.match(css, rule, name);
  }
  assert.match(css, /button:not\(\[hidden\]\) \{ min-height: 44px !important; \}/);
});
