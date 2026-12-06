// WhatsApp Templates 5 upgrades: placeholder chips insert at the caret,
// the three campaign filters open the bottom-sheet picker over hidden
// value-store selects, and the campaign language is a state var.
// No bare parity digits in this file or its comments — the plan591 G5a
// sweep counts them (the parity pin itself lives in
// tests/whatsapp-templates-tabs.test.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { TRANSLATIONS } from '../nav-language.js';
import {
  WA_PLACEHOLDER_KEYS, getWaTemplates, insertWaPlaceholder,
  waStudioDraftKey, captureWaStudioDraft, waStudioDraftBody
} from '../whatsapp-templates.js';

const appSrc = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const stylesSrc = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

// A textarea-like object with faithful setRangeText semantics (mode 'end'
// collapses the selection to the end of the inserted text).
function fakeArea(value, start, end) {
  const area = {
    value,
    selectionStart: start,
    selectionEnd: end,
    focused: false,
    focus() { this.focused = true; },
    setRangeText(token, s, e, mode) {
      this.value = this.value.slice(0, s) + token + this.value.slice(e);
      const caret = mode === 'end' ? s + token.length : s;
      this.selectionStart = caret;
      this.selectionEnd = caret;
    }
  };
  return area;
}

test('chips: insert at the caret — middle, start, end, and selection replaced', () => {
  // Middle of text.
  const mid = fakeArea('Hello  world', 6, 6);
  assert.equal(insertWaPlaceholder(mid, 'name'), true);
  assert.equal(mid.value, 'Hello {name} world');
  assert.equal(mid.selectionStart, 12);
  assert.equal(mid.selectionEnd, 12);
  assert.equal(mid.focused, true);
  // Start of text.
  const atStart = fakeArea('world', 0, 0);
  insertWaPlaceholder(atStart, 'package');
  assert.equal(atStart.value, '{package}world');
  assert.equal(atStart.selectionStart, 9);
  // End of text.
  const atEnd = fakeArea('Total due: ', 11, 11);
  insertWaPlaceholder(atEnd, 'totalDue');
  assert.equal(atEnd.value, 'Total due: {totalDue}');
  assert.equal(atEnd.selectionStart, 21);
  // A selection is replaced, not appended to.
  const sel = fakeArea('Hello world', 0, 5);
  insertWaPlaceholder(sel, 'name');
  assert.equal(sel.value, '{name} world');
  assert.equal(sel.selectionStart, 6);
  // No caret (unfocused textarea) falls back to the end of the text.
  const noCaret = fakeArea('abc', null, null);
  insertWaPlaceholder(noCaret, 'zone');
  assert.equal(noCaret.value, 'abc{zone}');
});

test('chips: every placeholder key inserts, and a bad area is a no-op', () => {
  for (const key of WA_PLACEHOLDER_KEYS) {
    const area = fakeArea('', 0, 0);
    assert.equal(insertWaPlaceholder(area, key), true);
    assert.equal(area.value, `{${key}}`);
  }
  assert.equal(WA_PLACEHOLDER_KEYS.length, 8, 'exactly 8 placeholder keys');
  assert.equal(insertWaPlaceholder(null, 'name'), false);
  assert.equal(insertWaPlaceholder({ value: 'x' }, 'name'), false, 'no setRangeText → no-op');
  assert.equal(insertWaPlaceholder({ value: 42, setRangeText() {} }, 'name'), false, 'non-string value → no-op');
});

test('chips: an inserted token is a live edit — it survives a language switch via the draft path', () => {
  const drafts = {};
  const id = 'billGenerated';
  const savedRoman = getWaTemplates(null).find(entry => entry.id === id).roman;
  const savedUrdu = getWaTemplates(null).find(entry => entry.id === id).urdu;
  const area = fakeArea(savedRoman, savedRoman.length, savedRoman.length);
  assert.equal(insertWaPlaceholder(area, 'name'), true);
  captureWaStudioDraft(drafts, id, 'roman', area.value);
  assert.ok(waStudioDraftBody(drafts, id, 'roman', savedRoman).includes('{name}'), 'token survives in the Roman draft');
  assert.equal(waStudioDraftBody(drafts, id, 'urdu', savedUrdu), savedUrdu, 'no cross-variant leak');
  assert.equal(waStudioDraftKey(id, 'urdu'), 'billGenerated:urdu');
});

test('picker: the three triggers open the bottom-sheet picker over the hidden selects', () => {
  // The picker module arrives with the 16th item, so it is loaded through
  // a loader that takes the URL as a PARAMETER (customer-import.js
  // pattern) — a literal specifier, or a const holding one (which the
  // bundler follows into the import), would fail the build-output
  // reference scan while the file is absent.
  assert.ok(appSrc.includes('const waLoadPickerModule = (url) => import(/* @vite-ignore */ url)'), 'picker loaded through a parameterised loader');
  assert.ok(appSrc.includes("await waLoadPickerModule('./bottom-sheet-picker.js?v=1.11.0')"), 'loader called with the picker URL');
  assert.ok(!appSrc.includes("import('./bottom-sheet-picker.js"), 'no literal dynamic import of the picker');
  assert.ok(!appSrc.includes('await import(pickerUrl)'), 'no const-held specifier — the bundler follows it into the import');
  // Each trigger is wired once, with its picker title key.
  for (const [trigger, select, key] of [
    ['waCampaignZoneTrigger', 'waCampaignZone', 'select_zone'],
    ['waCampaignTierTrigger', 'waCampaignTier', 'select_waada_tier'],
    ['waCampaignTemplateTrigger', 'waCampaignTemplate', 'select_template']
  ]) {
    assert.ok(appSrc.includes(`waWirePickerTrigger('${trigger}', '${select}', '${key}')`), `${trigger} wired to ${select} with ${key}`);
  }
  // Row tap writes through the hidden select (value + change) and syncs
  // the trigger label — the Start-click reads keep working untouched.
  assert.ok(appSrc.includes('select.value = value;'), 'picker writes the select value');
  assert.ok(appSrc.includes("select.dispatchEvent(new Event('change'));"), 'picker dispatches change');
  assert.ok(appSrc.includes('waSyncPickerTrigger(select, trigger);'), 'picker syncs the trigger label');
  // Options come from the select's live options at open time (the select
  // is the source of truth — zone population + the auto template stay).
  assert.ok(appSrc.includes('[...(select?.options || [])].map(option => ({ value: option.value, label: option.textContent }))'), 'options derived from the live select');
  assert.ok(appSrc.includes("'<option value=\"auto\" selected>Auto — by risk segment</option>'"), 'auto stays the default template');
});

test('picker: the campaign language is a state var, never a select read', () => {
  assert.ok(appSrc.includes("let waCampaignLang = 'roman';"), 'campaign language defaults to roman');
  assert.ok(appSrc.includes('variant: waCampaignLang }'), 'Start handler reads the var');
  assert.ok(!appSrc.includes("$('#waCampaignLang')"), 'no language select read remains');
  assert.ok(appSrc.includes('waCampaignLang = btn.dataset.waCampaignLang;'), 'toggle flips the var');
});

test('i18n: the three picker titles are keyed in EN + UR', () => {
  assert.equal(TRANSLATIONS.en.select_zone, 'Select Zone');
  assert.equal(TRANSLATIONS.ur.select_zone, 'زون منتخب کریں');
  assert.equal(TRANSLATIONS.en.select_waada_tier, 'Select Waada Tier');
  assert.equal(TRANSLATIONS.ur.select_waada_tier, 'وعدہ درجہ منتخب کریں');
  assert.equal(TRANSLATIONS.en.select_template, 'Select Template');
  assert.equal(TRANSLATIONS.ur.select_template, 'ٹیمپلیٹ منتخب کریں');
});

test('css: the picker triggers, the 2-column toolbar and the chip row are styled', () => {
  assert.ok(stylesSrc.includes('.wa-picker-trigger { display: flex;'), 'trigger is a flex row');
  assert.ok(stylesSrc.includes('.wa-picker-trigger-label {'), 'trigger label ellipsizes');
  assert.ok(stylesSrc.includes('#waCampaignPanel .table-filter-toolbar { display: grid;'), 'toolbar is a 2-column grid at phone widths');
  assert.ok(stylesSrc.includes('#waCampaignPanel .table-filter-toolbar .wa-toolbar-full { grid-column: 1 / -1; }'), 'template + toggle span both columns');
  assert.ok(stylesSrc.includes('#waCampaignPanel #waCampaignStart { width: 100%; }'), 'Start is full-width');
  assert.ok(stylesSrc.includes('.wa-placeholder-chips{display:flex;flex-wrap:wrap;gap:6px}'), 'chip row wraps');
  assert.ok(stylesSrc.includes('.wa-placeholder-chip{background:#f1f5f9;border:1px solid #cbd5e1;border-radius:6px;padding:3px 8px;'), 'chip colours + shape per spec');
  assert.ok(stylesSrc.includes('button:not([hidden]).wa-placeholder-chip { min-height: 0 !important; }'), 'chip defeater beats the 44px floor');
});
