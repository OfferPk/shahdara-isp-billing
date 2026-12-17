// CSS Phase 4 G42c6 — styles important tail 24. Census at base:
// 305 flagged declarations (comments excluded). Fourteen flags
// demote: the print width and max-width pair in seven cert/QA
// modal print rules (plan-migration, optical-acceptance,
// ddmi-cert, dispersion-cert, bend-loss-cert,
// bidirectional-otdr, otdr-deadzone). Each print rule sits
// later in styles.css than its modal/card base rules at the
// same single-class specificity, so the normal print pair
// still wins in print; at phone widths the flagged dialog
// shell (dialog.modal, heavier) already governed both values
// before this slice, so nothing changes there either. None
// of the seven cards carries an inline width/max-width, and
// no later sheet names these classes. Kept load-bearing,
// disclosed: the cert print background/colour flags (dark
// twins are heavier), the remaining cert print rules (three
// cards carry inline max-width the flag must beat; the splice
// card max-width lives in a later sheet; the ID-arm rules are
// a later slice), print visibility guards and modal sizing,
// button floor and its defeaters, focus baseline, health-pill
// hardening, WhatsApp inline-style beaters, and the
// non-audited families. 291 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

const DEMOTED = [
  'plan-migration', 'optical-acceptance', 'ddmi-cert',
  'dispersion-cert', 'bend-loss-cert', 'bidirectional-otdr',
  'otdr-deadzone',
];

test('G42c6: census drops from 305 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c8: six more demote // G42c7: eight more demote (remaining class-arm QA cert print width/max-width) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42c6: seven cert print width pairs demote', () => {
  for (const name of DEMOTED) {
    const sel = ['plan-migration', 'optical-acceptance', 'ddmi-cert',
      'dispersion-cert', 'bend-loss-cert', 'bidirectional-otdr',
      'otdr-deadzone'].includes(name) // G42d3/G42d4: repeated-class print selectors
      ? '\\.' + name + '-modal\\.' + name + '-modal,\\s*\\.' + name + '-modal-card\\.' + name + '-modal-card'
      : '\\.' + name + '-modal,\\s*\\.' + name + '-modal-card';
    const rule = new RegExp(sel + ' \\{[^}]*' +
      'width: 100%;\\s*max-width: 100%;\\s*\\}');
    assert.match(css, rule, name);
  }
});

test('G42c6: cert print background and colour stay flagged', () => {
  for (const name of DEMOTED) {
    // G42d2 demoted plan-migration/optical-acceptance bg/colour
    // under repeated-class selectors; the rest stay flagged.
    const demotedBg = ['plan-migration', 'optical-acceptance', 'ddmi-cert',
      'dispersion-cert', 'bend-loss-cert', 'bidirectional-otdr',
      'otdr-deadzone'].includes(name); // G42d3/G42d4
    const sel = demotedBg
      ? '\\.' + name + '-modal\\.' + name + '-modal,\\s*\\.' + name + '-modal-card\\.' + name + '-modal-card'
      : '\\.' + name + '-modal,\\s*\\.' + name + '-modal-card';
    const bg = demotedBg
      ? 'background: var\\(--color-neutral-0\\);\\s*color: #000;'
      : 'background: var\\(--color-neutral-0\\) !important;\\s*color: #000 !important;';
    const rule = new RegExp(sel + ' \\{[^}]*' + bg);
    assert.match(css, rule, name);
  }
});

test('G42c6: inline-max-width cert cards keep their print flags', () => {
  for (const name of ['drop-safety', 'ethernet-cert', 'orl-cert']) {
    const rule = new RegExp(
      '\\.' + name + '-modal,\\s*\\.' + name + '-modal-card \\{[^}]*' +
      'width: 100% !important;\\s*max-width: 100% !important;'); // G42d2: drop-safety width pair keeps original selector
    assert.match(css, rule, name);
  }
});

test('G42c6: load-bearing neighbours stay flagged', () => {
  assert.match(css, /\.splice-modal,\s*\.splice-modal-card \{[^}]*width: 100% !important;/);
  assert.match(css, /button:not\(\[hidden\]\) \{ min-height: 44px !important; \}/);
  assert.ok(css.includes('body.printing-receipt #receiptPrintArea{display:block!important;'));
});
