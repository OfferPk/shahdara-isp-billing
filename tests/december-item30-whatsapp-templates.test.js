// December item30 — WhatsApp Templates fresh re-derive (components
// lane). The parked templates PR stays open and is NOT superseded:
// picker triggers and tappable placeholder chips are JS work in busy
// lanes, not claimed here. These pins cover the five components.css
// fixes only, with pattern-fake-free static assertions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const components = readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');

function rule(selector) {
  const at = components.indexOf(selector);
  assert.ok(at > -1, `rule exists: ${selector}`);
  return components.slice(at, components.indexOf('}', at));
}

test('item30: campaign selects fill their group without overflow', () => {
  const r = rule('#waCampaignPanel .table-filter-select');
  assert.ok(r.includes('width: 100%'));
  assert.ok(r.includes('min-width: 0'));
  for (const id of ['waCampaignZone', 'waCampaignTier', 'waCampaignTemplate', 'waCampaignLang']) {
    assert.ok(index.includes(`id="${id}"`), `${id} still a native select (picker not claimed)`);
  }
});

test('item30: compact queue grid at phone width, template/language/Start full row', () => {
  const media = components.slice(components.indexOf('December item30'));
  assert.ok(media.includes('@media (max-width: 640px)'));
  assert.ok(rule('#waCampaignPanel .table-filter-toolbar').includes('grid-template-columns: 1fr 1fr'));
  const full = rule('#waCampaignPanel .table-filter-group:nth-child(n+3)');
  assert.ok(full.includes('#waCampaignStart') && full.includes('#waCampaignProgress'));
  assert.ok(full.includes('grid-column: 1 / -1'));
});

test('item30: duplicate inner heading hidden, summary stays the one label', () => {
  assert.ok(rule('.wa-template-accordion .table-heading').includes('display: none'));
  assert.ok(app.includes('<summary>${escapeHtml(WA_TEMPLATE_LABELS[template.id])}</summary>'),
    'summary label untouched in app.js');
});

test('item30: editor flips in dark and takes the parked polish', () => {
  const r = rule('#waStudioCards textarea.wa-template-text { min-height: 120px');
  assert.ok(r.includes('resize: none'));
  assert.ok(r.includes('line-height: 1.5'));
  assert.ok(r.includes('background: var(--surface)'), 'surface token flips, no white-in-dark');
  assert.ok(r.includes('border-color: var(--line)'));
  assert.ok(r.includes('border-radius: var(--radius-sm)'));
  assert.ok(!/#[0-9a-f]{3,8}/i.test(r), 'no new hex');
});

test('item30: placeholder strip is mono on a flipping surface', () => {
  const r = rule('.wa-template-accordion p:last-of-type');
  assert.ok(r.includes('font-family: var(--font-mono)'));
  assert.ok(r.includes('background: var(--surface-soft)'));
  assert.ok(r.includes('color: var(--muted)'));
  assert.ok(app.includes('Placeholders:'), 'placeholder copy untouched (chips not claimed)');
});

test('item30: Save template is full width', () => {
  assert.ok(rule('[data-wa-save]').includes('width: 100%'));
  assert.ok(app.includes('data-wa-save="${template.id}"'), 'save wiring untouched');
});
