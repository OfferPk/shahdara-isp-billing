// CSS Phase 4 G42d4 — styles important tail 32. Census at base:
// 241 flagged declarations (comments excluded). Twelve flags
// demote, no visual change: the print background/colour pairs of
// the bidirectional OTDR, OTDR deadzone, splitter QA, ferrule
// geometry, fusion arc QA and strip force QA modals. Repeated
// class (0,2,0) ties their dark twins (both (0,2,0)) and the
// print blocks sit later in the file, so white/black still win
// in dark print. Width pairs were already unflagged and the
// repeated class still loses to the flagged phone shell, so
// print width is unchanged.
// Kept load-bearing, disclosed: inline-style beaters, button
// floor and its defeaters, focus baseline, health-pill
// hardening, print visibility guards and modal sizing, splice
// print border/shadow pair, remaining ID-arm QA print pairs and
// width pairs, QC heading guards, dark sort-header colour, and
// the non-audited families. 229 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const NAMES = ['bidirectional-otdr-modal', 'otdr-deadzone-modal', 'splitter-qa-modal', 'ferrule-geometry-modal', 'fusion-arc-qa-modal', 'strip-force-qa-modal'];

test('G42d4: census drops from 241 to 229', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42d4: QA print background/colour pairs demote (repeated class)', () => {
  for (const name of NAMES) {
    assert.ok(css.includes(`.${name}.${name},`), name);
    assert.ok(css.includes(`.${name}-card.${name}-card {`), name + '-card');
    // Dark twin the repeated class ties and out-orders in print.
    assert.ok(css.includes(`[data-theme="dark"] .${name}-card {`), name + ' dark twin');
  }
});

test('G42d4: demoted pairs carry no flag, width stays unflagged', () => {
  for (const name of NAMES) {
    const i = css.indexOf(`.${name}.${name},`);
    const block = css.slice(i, css.indexOf('}', i));
    assert.ok(block.includes('background: var(--color-neutral-0);'), name);
    assert.ok(block.includes('color: #000;'), name);
    assert.ok(block.includes('width: 100%;'), name);
    assert.ok(!block.includes('!important'), name);
  }
});

test('G42d4: ID-arm QA print pairs demote in G42d5 (repeated ID)', () => {
  assert.match(css, /#spliceMfdOffsetModal#spliceMfdOffsetModal,[\s\S]*?background: var\(--color-neutral-0\);/);
  assert.match(css, /#spectralAttenuationModal#spectralAttenuationModal,[\s\S]*?background: var\(--color-neutral-0\);/);
});

test('G42d4: load-bearing families stay flagged', () => {
  assert.match(css, /button:not\(\[hidden\]\) \{ min-height: 44px !important; \}/);
  assert.match(css, /\.whatsapp-button\.whatsapp-button\.whatsapp-button \{[^}]*background: var\(--color-whatsapp\);/); // G42d8: tripled class demotes
  assert.match(css, /\.splice-modal\.splice-modal\.splice-modal,\s*\.splice-modal-card\.splice-modal-card\.splice-modal-card \{\s*border: none;\s*box-shadow: none;/); // G42d7 re-pin
  assert.match(css, /\.pnl-window-toggle button\.active \{[^}]*!important/);
});
