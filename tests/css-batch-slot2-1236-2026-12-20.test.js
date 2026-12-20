import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const comp = read('components.css'), idx = read('index.html');
const lines = idx.split('\n');
const line = (id) => lines.find((l) => l.includes(`id="${id}"`)) || '';
test('fiber cleave QA form controls 16px floor (10)', () => {
  for (const id of ['cleavePresetSelect','cleaveModelSelect','cleaveChannelInput','cleaveCountInput','cleaveBladeHeightSelect','cleaveAngleInput','cleaveDefectSelect','cleaveTechnicianInput','cleaveLocationInput','cleaveNotesInput'])
    assert.ok(line(id).includes('font-size: 16px'), id);
});
test('adss QA form controls 16px floor (10)', () => {
  for (const id of ['adssPresetSelect','adssCustInput','adssRouteInput','adssTechInput','adssCableTypeSelect','adssEnvConditionSelect','adssCrossingClassSelect','adssSpanLengthInput','adssPoleHeightInput','adssTensionInput'])
    assert.ok(line(id).includes('font-size: 16px'), id);
});
test('armored QA form controls 16px floor (11)', () => {
  for (const id of ['armoredPresetSelect','armoredCustInput','armoredRouteInput','armoredTechInput','armoredTypeSelect','armoredEnvSelect','armoredCrushLoadInput','armoredTupMassInput','armoredTupDropInput','armoredDepthInput','armoredOdInput'])
    assert.ok(line(id).includes('font-size: 16px'), id);
});
test('HUD telemetry grids auto-fit 130px, no fixed 4-col (4 modals)', () => {
  assert.equal((idx.match(/grid-template-columns: repeat\(4, 1fr\)/g) || []).length, 0);
  for (const m of ['conduitPullingModal','spectralAttenuationModal','foscSealModal','thermalCyclingModal']) {
    const i = lines.findIndex((l) => l.includes(`id="${m}"`));
    assert.ok(i >= 0, m);
    assert.ok(lines.slice(i, i + 220).join('\n').includes('repeat(auto-fit, minmax(130px, 1fr))'), m);
  }
});
test('reminder/field/stages checkbox 18px exemption', () => {
  assert.ok(comp.includes(':is(.reminder-cooldown-toggle,.field-mode-hide-contacted,.reminder-stages-table) input[type="checkbox"]{width:18px;height:18px;min-height:18px;flex:none;accent-color:var(--green)}'));
});
test('reminder stages mobile card <=640, template+timing visible', () => {
  assert.ok(comp.includes('@media (max-width:640px){.reminder-stages-table thead{display:none}'));
  assert.ok(comp.includes('.reminder-stages-table tr{display:grid;grid-template-columns:auto 1fr 1fr}'));
  assert.ok(comp.includes('.reminder-stages-table td:nth-child(2),.reminder-stages-table td:nth-child(4){grid-column:2/4}'));
  assert.ok(comp.includes('.reminder-stages-table td:nth-child(5){grid-column:1/4}'));
  assert.ok(comp.includes('.reminder-stages-table select{width:100%;min-width:0}'));
});
