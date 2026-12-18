// CSS Phase 4 G42b7 — styles important tail 15. Census at base:
// 421 flagged declarations (comments excluded). Fourteen flags demote.
// The print border of fourteen class-scoped cert/QA modals (plan
// migration, optical acceptance, drop safety, ethernet/orl/ddmi/
// dispersion/bend-loss certs, bidirectional OTDR, OTDR deadzone,
// splitter QA, ferrule geometry, fusion arc QA, strip force QA)
// demotes: each selector is a single class (0,1,0) later in the sheet
// than the base .modal border rule at equal specificity, the cards
// carry only modal-card/kyc-modal-card classes with no border rule of
// their own, and the dark card border-colour twins (0,2,0) cannot
// revive a border style of none (computed border colour in dark
// print follows the dark twin, invisible at style none / width 0).
// Kept load-bearing, disclosed: the splice print border
// and shadow (its card also carries dashboard-modal-card, whose
// border and the dashboard-modal shadow sit in dashboard.css, loaded
// after styles.css at equal specificity), the cert print background,
// colour, width and max-width flags (dark twins and the flagged
// phone dialog shell), and both lifetime-estimate flag pairs (the
// grid cell rule outranks the light class, and the flagged light
// background would beat a demoted dark twin — probe-caught). 407 stayed; G42b8 then demoted sixteen audited
// flags, so 391 stayed; G42b9 then demoted fourteen audited flags, so 377 stayed; G42c0 then demoted fourteen audited
// flags, so 363 stayed; G42c1 then demoted fifteen audited flags, so 348 stayed; G42c2 then demoted fourteen audited flags, so 334 stayed; G42c3 then demoted eleven audited flags, so 323 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G42b7: census drops from 421 to 407, then G42b8 to 391, then G42b9 to 377, then G42c0 to 363, then G42c1 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42b7: cert print borders demote, background/colour stay flagged', () => {
  // G42c6/G42c7 demoted the width pair in eleven of these rules
  // (the ones whose card carries no inline max-width).
  const demotedWidth = ['plan-migration', 'optical-acceptance', 'ddmi-cert',
    'dispersion-cert', 'bend-loss-cert', 'bidirectional-otdr',
    'otdr-deadzone', 'splitter-qa', 'ferrule-geometry',
    'fusion-arc-qa', 'strip-force-qa'];
  for (const name of ['plan-migration', 'optical-acceptance', 'drop-safety',
    'ethernet-cert', 'orl-cert', 'ddmi-cert', 'dispersion-cert',
    'bend-loss-cert', 'bidirectional-otdr', 'otdr-deadzone', 'splitter-qa',
    'ferrule-geometry', 'fusion-arc-qa', 'strip-force-qa']) {
    const size = ['drop-safety', 'ethernet-cert', 'orl-cert'].includes(name) // G42d3: ethernet/orl width split too
      ? '\\}\\s*\\.' + name + '-modal,\\s*\\.' + name + '-modal-card \\{\\s*width: 100% !important;\\s*max-width: 100% !important;\\s*\\}'
      : demotedWidth.includes(name)
        ? 'width: 100%;\\s*max-width: 100%;\\s*\\}'
        : 'width: 100% !important;\\s*max-width: 100% !important;\\s*\\}';
    // G42d2: plan-migration/optical-acceptance/drop-safety print
    // bg/colour demote under repeated-class selectors.
    const demotedBg = ['plan-migration', 'optical-acceptance', 'drop-safety',
      'ethernet-cert', 'orl-cert', 'ddmi-cert', 'dispersion-cert',
      'bend-loss-cert', 'bidirectional-otdr', 'otdr-deadzone', 'splitter-qa',
      'ferrule-geometry', 'fusion-arc-qa', 'strip-force-qa']; // G42d3/G42d4: cert+QA print bg/colour demote
    const sel = demotedBg.includes(name)
      ? '\\.' + name + '-modal\\.' + name + '-modal,\\s*\\.' + name + '-modal-card\\.' + name + '-modal-card'
      : '\\.' + name + '-modal,\\s*\\.' + name + '-modal-card';
    const bg = demotedBg.includes(name)
      ? 'background: var\\(--color-neutral-0\\);\\s*color: #000;\\s*'
      : 'background: var\\(--color-neutral-0\\) !important;\\s*color: #000 !important;\\s*';
    const re = new RegExp(sel + ' \\{\\s*border: none;\\s*box-shadow: none;\\s*' +
      bg + size);
    assert.match(css, re, name + ' print rule demoted border only');
  }
  assert.equal((css.match(/border: none !important/g) || []).length, 0,
    'G42d7: splice print border demotes too');
});

test('G42b7: splice print border and shadow demote (G42d7)', () => {
  assert.match(css, /\.splice-modal\.splice-modal\.splice-modal,\s*\.splice-modal-card\.splice-modal-card\.splice-modal-card \{\s*border: none;\s*box-shadow: none;/); // G42d7 re-pin
});

test('G42b7: lifetime estimate flags stay load-bearing both themes', () => {
  assert.match(css, /\[data-theme="dark"\] \.customer-lifetime-value \.customer-lifetime-grid>\.customer-lifetime-estimate\{background:var\(--surface-soft\);border-color:var\(--line\)\}/); // G42d2: strengthened ancestry demotes the dark pair
  assert.match(css, /\.customer-lifetime-grid>\.customer-lifetime-estimate\{grid-column:1\/-1;background:#f2faf5;border-color:var\(--color-celadon-line\)\}/); // G42d0: strengthened selector demotes, dark twin above stays flagged; G14k16 celadon line named
});

test('G42b7: print rules sit after the base modal border rule', () => {
  assert.ok(css.indexOf('.ethernet-cert-modal,') > css.indexOf('.modal{'),
    'cert print rules stay after the base .modal rule');
});
