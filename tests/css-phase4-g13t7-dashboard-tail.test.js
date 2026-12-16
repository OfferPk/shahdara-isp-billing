// CSS Phase 4 G13t7 — dashboard tail (dashboard.css only).
// Pop-in delays: the 90ms stagger step is named once, scoped to
// #totalInstallationSection under its in-view class; tile delays
// are 0 / one step / two steps, so the computed stagger stays
// exactly 0/90/180ms and the literal delay census drops from
// three sites to the single step definition.
// Important audit: census re-derived at 19 and every flag was
// re-audited against its competing rule — dark chart fill vs the
// higher-specificity fill-inherit exceptions, four text-colour
// utilities vs later component colour rules (and the flagged
// dark text-danger rival), three print display guards vs inline
// section display, briefing dialog sizing vs the flagged phone
// dialog shell, briefing card/wrapper/slip print ink vs the dark
// twins, worklist eyebrow vs its inline size, worklist title vs
// the flagged phone modal-header rule. No safe demotion exists
// without a competing rule going first, so the lane stays closed
// at 19 and this file pins the close. No new hex, no new global
// token (the step is section-scoped), parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const print = css.slice(css.indexOf('@media print'));

test('G13t7-1: pop-in step named once, scoped to the in-view section', () => {
  assert.equal(css.split('--total-install-pop-step: 90ms;').length - 1, 1);
  assert.match(css, /#totalInstallationSection\.total-install-in-view \{\s*--total-install-pop-step: 90ms;\s*\}/);
  // The step definition sits inside the no-preference gate with
  // the pop-in rules it feeds.
  const gate = css.indexOf('@media (prefers-reduced-motion: no-preference)');
  assert.ok(gate >= 0 && css.indexOf('--total-install-pop-step: 90ms;') > gate);
});

test('G13t7-2: tile delays are 0 / one step / two steps, backwards fill', () => {
  const delays = ['0ms', 'var(--total-install-pop-step)',
    'calc(var(--total-install-pop-step) * 2)'];
  delays.forEach((delay, i) => {
    assert.ok(css.includes(
      `#totalInstallationSection.total-install-in-view .hisaab-metric:nth-child(${i + 1}) {\n`
      + `    animation: total-install-pop-in calc(var(--motion-med) * 3) ease-out ${delay} backwards;`),
    `tile ${i + 1} delay ${delay}`);
  });
  assert.ok(!css.includes('ease-out 90ms backwards'));
  assert.ok(!css.includes('ease-out 180ms backwards'));
  assert.ok(css.includes('@keyframes total-install-pop-in'));
});

test('G13t7-3: important census stays pinned at the load-bearing 19', () => {
  assert.equal((css.match(/!important/g) || []).length, 19);
});

test('G13t7-4: chart fill, text utilities and worklist sizes keep flags', () => {
  assert.match(css, /\[data-theme="dark"\] \.chart-svg text \{\s*fill: var\(--dk-muted\) !important;/);
  for (const name of ['success', 'warning', 'danger', 'muted']) {
    assert.match(css, new RegExp(`\\.text-${name} \\{ color: var\\(--[\\w-]+\\) !important; \\}`));
  }
  assert.match(css, /#workListModal \.worklist-modal-header \.eyebrow \{\s*font-size: var\(--text-2xs\) !important;/);
  assert.match(css, /#workListModal \.worklist-modal-header h2 \{\s*font-size: var\(--text-px-15-5\) !important;/);
});

test('G13t7-5: print guards and briefing ink keep flags, hex zero', () => {
  assert.equal((print.match(/display: none !important;/g) || []).length, 3);
  assert.match(print, /dialog#dashboardBriefingModal \{[^}]*padding: 0 !important;[^}]*margin: 0 !important;[^}]*max-width: 100% !important;[^}]*width: 100% !important;/);
  assert.match(print, /\.briefing-modal-card \{[^}]*background: transparent !important;/);
  assert.match(print, /\.briefing-slip-wrapper \{[^}]*background: transparent !important;/);
  assert.match(print, /\.briefing-slip \{[^}]*border: var\(--border-width\) solid rgb\(24 46 42\) !important;[^}]*background: var\(--surface\) !important;[^}]*color: black !important;/);
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []);
});
