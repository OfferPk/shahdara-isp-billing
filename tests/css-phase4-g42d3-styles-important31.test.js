// CSS Phase 4 G42d3 — styles important tail 31. Census at base:
// 251 flagged declarations (comments excluded). Ten flags demote,
// no visual change: the print background/colour pairs of the
// ethernet, ORL, DDMI, dispersion and bend-loss cert modals.
// Repeated class (0,2,0) ties their dark twins and the dark KYC
// card rule (both (0,2,0)) and the print blocks sit later in the
// file, so white/black still win in dark print. The ethernet/ORL
// print width pairs stay flagged under their original selector —
// the repeated class would out-rank the flagged phone shell.
// Kept load-bearing, disclosed: inline-style beaters, button floor
// and its defeaters, focus baseline, health-pill hardening, print
// visibility guards and modal sizing, splice print border/shadow
// pair, remaining cert print pairs and ID-arm width pairs, QC
// heading guards, dark sort-header colour, and the non-audited
// families. 241 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G42d3: census drops from 251 to 241', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42d3: cert print background/colour pairs demote (repeated class)', () => {
  for (const name of ['ethernet-cert-modal', 'orl-cert-modal', 'ddmi-cert-modal', 'dispersion-cert-modal', 'bend-loss-cert-modal']) {
    assert.ok(css.includes(`.${name}.${name},`), name);
    assert.ok(css.includes(`.${name}-card.${name}-card {`), name + '-card');
    // Dark twin the repeated class ties and out-orders in print.
    assert.ok(css.includes(`[data-theme="dark"] .${name}-card {`), name + ' dark twin');
  }
  // Dark KYC card rival (cert cards also carry kyc-modal-card).
  assert.ok(css.includes('[data-theme="dark"] .kyc-modal-card {'));
});

test('G42d3: ethernet/ORL print width pairs stay flagged, original selector', () => {
  for (const name of ['ethernet-cert-modal', 'orl-cert-modal']) {
    assert.match(css, new RegExp(`\\.${name},\\s*\\.${name}-card \\{\\s*width: 100% !important;\\s*max-width: 100% !important;\\s*\\}`), name);
  }
});

test('G42d3: demoted pairs carry no flag', () => {
  for (const name of ['ethernet-cert-modal', 'orl-cert-modal', 'ddmi-cert-modal', 'dispersion-cert-modal', 'bend-loss-cert-modal']) {
    const i = css.indexOf(`.${name}.${name},`);
    const block = css.slice(i, css.indexOf('}', i));
    assert.ok(block.includes('background: var(--color-neutral-0);'), name);
    assert.ok(block.includes('color: #000;'), name);
    assert.ok(!block.includes('!important'), name);
  }
});

test('G42d3: load-bearing families stay flagged', () => {
  assert.match(css, /button:not\(\[hidden\]\) \{ min-height: 44px !important; \}/);
  assert.match(css, /\.whatsapp-button\.whatsapp-button\.whatsapp-button \{[^}]*background: var\(--color-whatsapp\);/); // G42d8: tripled class demotes
  assert.match(css, /\.splice-modal\.splice-modal\.splice-modal,\s*\.splice-modal-card\.splice-modal-card\.splice-modal-card \{\s*border: none;\s*box-shadow: none;/); // G42d7 re-pin
  assert.match(css, /\.pnl-window-toggle button\.active \{[^}]*!important/);
});
