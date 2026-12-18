import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ARIA_LABEL_TEXT_UR,
  TRANSLATIONS,
  VISIBLE_TEXT_UR,
  translateVisibleElements,
  translateVisibleText
} from '../nav-language.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

// CSS Phase 4 G22g6 (content-words slice 119): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22G6 = {
  'Fusion Splices (0.05 dB):': 'فیوژن اسپلائس (0.05 dB):',
  'Connectors (0.25 dB):': 'کنیکٹرز (0.25 dB):',
  'Headset Volume (%):': 'ہیڈسیٹ آواز (%):',
  'Field Notes / Coordination Remarks:': 'فیلڈ نوٹس / رابطہ تبصرے:',
  'WDM Field Spectrum Preset:': 'WDM فیلڈ اسپیکٹرم پیش سیٹ:',
  'WDM Grid Standard:': 'WDM گرڈ معیار:',
  'Noise Floor (dBm):': 'شور کی سطح (dBm):',
  'Resolution Bandwidth (nm):': 'ریزولوشن بینڈوڈتھ (nm):',
  'Field Technician / Engineer:': 'فیلڈ ٹیکنیشن / انجینئر:',
  'Mid-Span Shaving Preset:': 'درمیانی حصہ چھیلنے کا پیش سیٹ:'
};

const G22G6_ARIA = {
  'Risk Level': 'خطرے کی سطح',
  // 'Waada promise tier' graduated 2026-12-18 (Dues waada filter
  // batch): the select aria-label is now keyed
  // (data-i18n-aria-label="due_waada_filter_aria", full meaning both
  // languages), so it leaves the unkeyed census check below. The
  // ARIA_LABEL_TEXT_UR entry stays (map count pin unmoved).
  'Bakaya type': 'بقایا قسم',
  'Top defaulters debt concentration visualizer': 'بڑے نادہندگان قرض ارتکاز نقشہ',
  'Generated MikroTik RouterOS script': 'تیار کردہ MikroTik RouterOS اسکرپٹ',
  'Customers to update': 'تازہ ہونے والے گاہک'
};

test('G22g6: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22G6)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22g6: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22G6)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22g6: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22G6_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22g6: waada aria graduated to a keyed full-meaning label', () => {
  const html = read('index.html');
  assert.ok(html.includes('data-i18n-aria-label="due_waada_filter_aria"'),
    'waada select aria rides the due_waada_filter_aria key');
  assert.equal(ARIA_LABEL_TEXT_UR['Waada promise tier'], 'وعدہ درجہ',
    'census map entry retained, count pin unmoved');
});

test('G22g6: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand two hundred fifty-five visible entries before
  // this slice, ten added here; six hundred eighty-four aria
  // entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2415); // G22q2 slice 215 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22g6: the switch-time pass translates the new aria-labels and restores English', () => {
  const ariaEl = label => {
    const attrs = { 'aria-label': label };
    return {
      dataset: {}, children: [], childNodes: [], textContent: '',
      querySelectorAll: () => [],
      getAttribute: name => (name in attrs ? attrs[name] : null),
      setAttribute: (name, value) => { attrs[name] = value; },
      hasAttribute: name => name in attrs,
      attrs
    };
  };
  const closeEl = ariaEl('Risk Level');
  const meterEl = ariaEl('Customers to update');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'خطرے کی سطح');
  assert.equal(meterEl.attrs['aria-label'], 'تازہ ہونے والے گاہک');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Risk Level');
  assert.equal(meterEl.attrs['aria-label'], 'Customers to update');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
