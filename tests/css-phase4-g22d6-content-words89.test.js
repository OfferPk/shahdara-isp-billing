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

// CSS Phase 4 G22d6 (content-words slice 89): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22D6 = {
  'Strict Isolation (No Unauthorized Leak)': 'سخت علیحدگی (کوئی غیر مجاز رساؤ نہیں)',
  'Dynamic Gain Equalizer (DGE)': 'متحرک گین ایکولائزر (DGE)',
  'Lockout of Protection (LOP)': 'حفاظت کی تالا بندی (LOP)',
  'Revertive (Auto-return after WTR timer)': 'واپسی والا (WTR ٹائمر کے بعد خودکار واپسی)',
  'Non-Revertive (Remain on Protection)': 'غیر واپسی والا (حفاظت پر برقرار)',
  'Save incident': 'واقعہ محفوظ کریں',
  'Saved monthly closings': 'محفوظ ماہانہ بندشیں',
  'Compare two months': 'دو مہینوں کا موازنہ کریں',
  'Earlier / first month': 'پہلا / ابتدائی مہینہ',
  'Later / second month': 'دوسرا / بعد والا مہینہ'
};

const G22D6_ARIA = {
  'Select Talk Set Preset': 'ٹاک سیٹ پری سیٹ منتخب کریں',
  'Select Intermediate Splitter': 'درمیانی اسپلٹر منتخب کریں',
  'Fiber Optic Talk Set Schematic': 'فائبر آپٹک ٹاک سیٹ خاکہ',
  'Close WDM Spectrum modal': 'WDM اسپیکٹرم بند کریں',
  'Select WDM Preset': 'WDM پری سیٹ منتخب کریں',
  'Select Grid Standard': 'گرڈ معیار منتخب کریں'
};

test('G22d6: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22D6)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22d6: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22D6)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22d6: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22D6_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22d6: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Nine hundred fifty-five visible entries before this slice,
  // ten added here; five hundred four aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 1675); // G22k7 slice 160 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 863); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22d6: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Select Talk Set Preset');
  const meterEl = ariaEl('Close WDM Spectrum modal');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'ٹاک سیٹ پری سیٹ منتخب کریں');
  assert.equal(meterEl.attrs['aria-label'], 'WDM اسپیکٹرم بند کریں');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Select Talk Set Preset');
  assert.equal(meterEl.attrs['aria-label'], 'Close WDM Spectrum modal');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
