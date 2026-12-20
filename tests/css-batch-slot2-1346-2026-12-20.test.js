import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const dash = read('dashboard.css'), sty = read('styles.css'), app = read('app.js'), idx = read('index.html');
const lines = idx.split('\n');
const line = (id) => lines.find((l) => l.includes(`id="${id}"`)) || '';
test('hisaab provider summary 44px flex tap target, FAB clearance kept', () => {
  const m = dash.match(/\.hisaab-provider-summary\s*\{([^}]*)\}/);
  assert.ok(m, 'rule exists');
  assert.match(m[1], /display: flex/);
  assert.match(m[1], /align-items: center/);
  assert.match(m[1], /min-height: var\(--btn-min-h\)/);
  assert.match(m[1], /padding-inline-end: calc\(var\(--space-8\) \+ var\(--space-8\) \+ var\(--space-2\)\)/);
});
test('reminder phone notice colours are flipping tokens, no hex', () => {
  assert.ok(app.includes("reminderPhoneNotice.style.color = 'var(--ds-success)'"));
  assert.ok(app.includes("reminderPhoneNotice.style.color = 'var(--ds-warning)'"));
  assert.ok(!app.includes("reminderPhoneNotice.style.color = '#"));
});
test('wada broken count and promised amount ride flipping tokens', () => {
  assert.ok(sty.includes('strong.wada-kpi-val.wada-broken-val {\n  color: var(--ds-danger-strong);\n}'));
  assert.ok(sty.includes('.wada-amount-pill {\n  font-weight: 700;\n  color: var(--color-warning);\n}'));
});
test('billing audit filter select and findings badge are token styled', () => {
  assert.match(dash, /\.disc-filter-select \{[^}]*background: var\(--surface\)[^}]*color: var\(--ink\)/);
  assert.match(dash, /\.badge-status-pill \{[^}]*background: var\(--surface-soft\)[^}]*color: var\(--muted\)/);
});
test('fosc QA form controls 16px floor (15)', () => {
  for (const id of ['foscPresetSelect','foscEnclosureTypeSelect','foscSealingTechSelect','foscEnvironmentSelect','foscWaterHeadInput','foscReentryInput','foscInitialPressureInput','foscFinalPressureInput','foscDurationInput','foscTempInitialInput','foscTempFinalInput','foscClampRetentionInput','foscCableTypeSelect','foscSubscriberInput','foscTechnicianInput'])
    assert.ok(line(id).includes('font-size: 16px'), id);
});
test('cnd QA form controls 16px floor (14)', () => {
  for (const id of ['cndPresetSelect','cndCableTypeSelect','cndConduitTypeSelect','cndLengthInput','cndCableCountInput','cndBend90Input','cndBend45Input','cndBendRadiusInput','cndLubricantSelect','cndDirectionSelect','cndSubscriberInput','cndRouteInput','cndTechnicianInput','cndNotesInput'])
    assert.ok(line(id).includes('font-size: 16px'), id);
});
test('thm QA form controls 16px floor (13)', () => {
  for (const id of ['thmPresetSelect','thmProfileSelect','thmPolymerSelect','thmGelSelect','thmMinTempInput','thmMaxTempInput','thmSpanInput','thmFiberCountInput','thmMeasuredDriftInput','thmSubscriberInput','thmRouteInput','thmTechnicianInput','thmNotesInput'])
    assert.ok(line(id).includes('font-size: 16px'), id);
});
test('spt QA form controls 16px floor (10)', () => {
  for (const id of ['sptPresetSelect','sptFiberTypeSelect','sptMoistureSelect','sptSpanInput','sptSpliceInput','sptConnectorInput','sptSubscriberInput','sptRouteInput','sptTechnicianInput','sptNotesInput'])
    assert.ok(line(id).includes('font-size: 16px'), id);
});
