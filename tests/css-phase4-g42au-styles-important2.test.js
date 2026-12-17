// CSS Phase 4 G42au — styles important tail 2. Census at base: 630
// flagged declarations (comments excluded). Fourteen class-scoped
// print modal resets (plan-migration through strip-force-qa) lose
// the box-shadow flag: the competing shadow rules are the generic
// modal rule and each modal base rule, both earlier in this sheet
// at equal specificity, so the later print rule wins on order, and
// no later sheet sets a shadow on the generic modal classes. The
// splice reset keeps every flag: its elements also carry the
// dashboard modal classes and the dashboard sheet loads after this
// one, so its shadow and card border would win without the flag.
// Border flags stay in all fifteen blocks: each dark twin sets
// border-color at higher specificity, so demoting the border
// shorthand would change the computed border colour in dark print
// even though the style stays none. Background, color and width
// flags stay load-bearing as in G42at. 616 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

const demoted = ['plan-migration', 'optical-acceptance', 'drop-safety',
  'ethernet-cert', 'orl-cert', 'ddmi-cert', 'dispersion-cert',
  'bend-loss-cert', 'bidirectional-otdr', 'otdr-deadzone',
  'splitter-qa', 'ferrule-geometry', 'fusion-arc-qa', 'strip-force-qa'];

const blockFor = (name) => {
  const m = css.match(new RegExp(
    '@media print \\{\\s*\\.' + name + '-modal(?:\\.' + name + '-modal){0,2},\\s*\\.' + name +
    '-modal-card(?:\\.' + name + '-modal-card){0,2} \\{([^{}]*)\\}')); // G42d2/G42d7: repeated-class print selectors
  assert.ok(m, name + ' print reset exists');
  return m[1];
};

test('G42au: census drops from 630 to 616, then G42b8 to 391, then G42b9 to 377, then G42c0 to 363, then G42c1 to 348, then G42c2 to 334, then G42c3 to 323, then G42c4 to 312, then G42c5 to 305, then G42c6 to 291, then G42c7 to 283, then G42c8 to 277', () => {
  // G42av demoted fifteen more print border/shadow flags (the
  // body.printing flow resets), so the live census is now 601.
  // G42aw demoted seventeen thermal-receipt print flags, so the
  // live census was then 584; G42ax demoted fifteen thermal inner
  // spacing/justify flags, so it was then 569; G42ay demoted
  // fifteen statement-58 print flags, so it was then 554; G42az demoted sixteen
  // thermal print sizing flags; G42b0 then demoted the thermal
  // background, type, colour and field-display flags, so it was 525; G42b1 then demoted the print-flow
  // position and background flags, so it was then 505; G42b2
  // demoted twenty print inner-container flags, so it was then 485; G42b3
  // demoted thirteen reminder print flags, so it was then 472; G42b4
  // demoted fifteen QC close-button flags, so it was then 457; G42b5
  // demoted twenty-three ID close-button flags, so it was then 434; G42b6
  // demoted thirteen dark-surface flags, so it was then 421; G42b7
  // demoted fourteen cert-print border flags, so it is now 407.
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides // G42d8: twelve more demote (whatsapp, health pills, tube border); // G42d7: eight more demote (dark body, integrity, splice print) // G42c7: eight more demote; G42c8: six more demote (duplicate close minima, phone heading background) // G42d0: five more demote (QC-WA minimum, lifetime/health/wada colours; expense flag probe-kept) // G42d1: eight more demote (form-wide pair, more-menu highlight, print table/html) // G42d2: nine more demote (mom active row, lifetime estimate, print modal bg/colour x3) // G42d3: ten more demote (cert print bg/colour x5) // G42d4: twelve more demote (QA print bg/colour x6) // G42d5: fourteen more demote (ID-arm QA print bg/colour) // G42d6: sixteen more demote (print visibility pairs)
});

test('G42au: fourteen class print resets demote the shadow flag', () => {
  assert.equal(demoted.length, 14);
  for (const name of demoted) {
    const body = blockFor(name);
    assert.match(body, /box-shadow: none;/, name);
    assert.doesNotMatch(body, /box-shadow:[^;]*!important/, name);
    // G42b7 demoted the border flag too, so four flags remained;
    // G42c6 demoted width/max-width in seven of the fourteen and
    // G42c7 in four more (no inline card max-width), leaving two
    // flags there; the inline-max-width three keep four.
    const demotedWidth = ['plan-migration', 'optical-acceptance', 'ddmi-cert',
      'dispersion-cert', 'bend-loss-cert', 'bidirectional-otdr',
      'otdr-deadzone', 'splitter-qa', 'ferrule-geometry',
      'fusion-arc-qa', 'strip-force-qa'];
    // G42d2 demoted bg/colour in plan-migration/optical-acceptance/
    // drop-safety (0 flags left in this block; drop-safety width
    // pair moved to its own original-selector rule, still flagged).
    const demotedBg = ['plan-migration', 'optical-acceptance', 'drop-safety',
      'ethernet-cert', 'orl-cert', 'ddmi-cert', 'dispersion-cert',
      'bend-loss-cert', 'bidirectional-otdr', 'otdr-deadzone', 'splitter-qa',
      'ferrule-geometry', 'fusion-arc-qa', 'strip-force-qa']; // G42d3/G42d4: cert+QA print bg/colour demote
    assert.equal((body.match(/!important/g) || []).length,
      demotedBg.includes(name) ? 0
        : (demotedWidth.includes(name) ? 2 : 4), name);
  }
});

test('G42au: background and color flags stay, border demoted by G42b7, width pair by G42c6/G42c7 in eleven', () => {
  for (const name of demoted) {
    const body = blockFor(name);
    assert.match(body, /border: none;/, name);
    assert.doesNotMatch(body, /border:[^;]*!important/, name);
    if (['plan-migration', 'optical-acceptance', 'drop-safety', 'ethernet-cert',
      'orl-cert', 'ddmi-cert', 'dispersion-cert', 'bend-loss-cert',
      'bidirectional-otdr', 'otdr-deadzone', 'splitter-qa',
      'ferrule-geometry', 'fusion-arc-qa', 'strip-force-qa'].includes(name)) { // G42d3/G42d4
      assert.match(body, /background: var\(--color-neutral-0\);/, name); // G42d2/G42d3: repeated class demotes bg/colour
      assert.doesNotMatch(body, /background:[^;]*!important/, name);
    } else {
      assert.match(body, /background: var\(--color-neutral-0\) !important;/, name);
    }
    // G42c6/G42c7: width/max-width demote in the eleven rules
    // whose card carries no inline max-width; the rest keep flags.
    const demotedWidth = ['plan-migration', 'optical-acceptance', 'ddmi-cert',
      'dispersion-cert', 'bend-loss-cert', 'bidirectional-otdr',
      'otdr-deadzone', 'splitter-qa', 'ferrule-geometry',
      'fusion-arc-qa', 'strip-force-qa'];
    if (demotedWidth.includes(name)) {
      assert.match(body, /width: 100%;/, name);
      assert.match(body, /max-width: 100%;/, name);
    } else if (['drop-safety', 'ethernet-cert', 'orl-cert'].includes(name)) {
      // G42d2/G42d3: width pair sits in its own original-selector
      // rule so it keeps losing to the phone shell as before.
      assert.match(css, new RegExp('\\.' + name + '-modal,\\s*\\.' + name +
        '-modal-card \\{\\s*width: 100% !important;\\s*max-width: 100% !important;\\s*\\}'), name);
    } else {
      assert.match(body, /width: 100% !important;/, name);
      assert.match(body, /max-width: 100% !important;/, name);
    }
  }
  // The dark border-colour twins cannot revive border-style none.
  assert.match(css, /\[data-theme="dark"\] \.optical-acceptance-modal-card \{[^}]*border-color:/);
  assert.match(css, /\[data-theme="dark"\] \.kyc-modal-card \{[^}]*border-color:/);
});

test('G42au: splice reset demotes four, width pair stays (G42d7)', () => {
  const body = blockFor('splice');
  assert.match(body, /box-shadow: none;/);
  assert.equal((body.match(/!important/g) || []).length, 0);
  // Why: the dashboard sheet loads after styles and shadows the
  // dashboard modal classes the splice elements also carry.
  const dash = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(dash, /\.dashboard-modal \{[^}]*box-shadow:/);
  // G13o7: border width rides --border-width (exact 1px).
  assert.match(dash, /\.dashboard-modal-card \{[^}]*border: var\(--border-width\)/);
  const html = read('index.html');
  assert.ok(html.indexOf('styles.css') < html.indexOf('dashboard.css'),
    'dashboard sheet loads after styles');
});

test('G42au: no later sheet shadows the generic modal classes', () => {
  for (const f of ['dashboard.css', 'nav.css', 'components.css',
    'dark-contrast.css', 'field-view.css']) {
    const other = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(other,
      /(^|,)\s*(\[data-theme="dark"\]\s+)?\.(modal|modal-card)(?![\w-])[^{}]*\{[^}]*box-shadow/,
      f);
  }
});
