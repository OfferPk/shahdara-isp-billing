// CSS Phase 4 G45f — components inline 2. The wada + installation
// dashboards carried the same pie/legend/plain-list inline styles in
// JS; they now ride ds-pie / ds-plain-list classes in components.css.
// The annual summary, month snapshots, dispute resolutions, status
// reply and balance reply panels carried the same 12px note inline
// style; they now ride the G45c ds-note-text class. Dynamic slice
// colours stay inline. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const PIE_FILES = ['wada-dashboard.js', 'installation-dashboard.js'];
const NOTE_FILES = ['annual-summary.js', 'month-snapshots.js',
  'dispute-resolutions.js', 'status-reply.js', 'balance-reply.js'];

test('G45f: pie dashboards keep only the dynamic slice colours inline', () => {
  for (const f of PIE_FILES) {
    const src = read(f);
    assert.equal((src.match(/style="/g) || []).length, 2, `${f} dynamic colours only`);
    assert.ok(src.includes('class="ds-legend-swatch" style="background:${slice.color};"'));
    assert.ok(src.includes('class="ds-pie" style="background:conic-gradient(${stops});"'));
  }
});

test('G45f: pie and plain-list classes are used across both dashboards', () => {
  const all = PIE_FILES.map(read).join('\n');
  for (const cls of ['ds-pie-wrap', 'ds-pie-legend']) {
    assert.equal((all.match(new RegExp(`class="${cls}"`, 'g')) || []).length, 2, cls);
  }
  assert.equal((all.match(/class="ds-plain-list"/g) || []).length, 3);
  assert.equal((all.match(/class="ds-list-row"/g) || []).length, 3);
  assert.equal((all.match(/class="ds-status-good"/g) || []).length, 1);
  assert.equal((all.match(/class="ds-status-bad"/g) || []).length, 3);
});

test('G45f: note panels ride ds-note-text, no 12px inline left', () => {
  const all = NOTE_FILES.map(read).join('\n');
  assert.ok(!all.includes('style="font-size: 12px;"'));
  assert.equal((all.match(/class="ds-note-text"/g) || []).length, 13);
  assert.ok(all.includes('<pre class="ds-note-text ds-note-text--prewrap">'));
});

test('G45f: class values match the inline declarations they replace', () => {
  const css = strip(read('components.css'));
  // G13ce: exact rules now also carry the clip-tail overflow-wrap.
  assert.ok(css.includes('.ds-pie-wrap { display: flex; gap: var(--space-4); align-items: center; flex-wrap: wrap; overflow-wrap: anywhere; }'));
  assert.ok(css.includes('.ds-pie { width: 140px; height: 140px; border-radius: 50%; flex: none; }'));
  // G13ae: ds-pie-legend also break-word now; values unchanged.
  assert.ok(css.includes('.ds-pie-legend { list-style: none; margin: 0; padding: 0; font-size: 13px; line-height: 1.9; overflow-wrap: break-word; }'));
  // G14d3: swatch radius rides the exact --radius-2 token; value unchanged.
  assert.ok(css.includes('.ds-legend-swatch { display: inline-block; width: 12px; height: 12px; border-radius: var(--radius-2); }'));
  // G13ci: ds-plain-list also break-word now; values unchanged.
  assert.ok(css.includes('.ds-plain-list { list-style: none; margin: var(--space-2) 0 0; padding: 0; overflow-wrap: break-word; }'));
  // G13ae: ds-list-row also break-word now; values unchanged.
  assert.ok(css.includes('.ds-list-row { padding: 6px 0; border-top: var(--border-width) solid var(--line); overflow-wrap: break-word; }')); // G13z9: width rides exact token
  assert.ok(css.includes('.ds-status-good { color: var(--ds-success); font-weight: 700; overflow-wrap: break-word; }'));
  assert.ok(css.includes('.ds-status-bad { color: var(--ds-danger); font-weight: 700; overflow-wrap: break-word; }'));
});

test('G45f: tokens used are defined and components.css stays hex-free', () => {
  const tokens = strip(read('tokens.css'));
  for (const t of ['--space-2', '--space-4', '--line', '--ds-success', '--ds-danger']) {
    assert.ok(new RegExp(t + '\\s*:').test(tokens), `${t} defined`);
  }
  const distinct = new Set(strip(read('components.css')).match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
