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

// CSS Phase 4 G22g5 (content-words slice 118): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22G5 = {
  'Bulkhead Connector Type:': 'بلک ہیڈ کنیکٹر قسم:',
  'Target Output Power (-7 to +7 dBm):': 'ہدف آؤٹ پٹ پاور (-7 سے +7 dBm):',
  'Laser Warm-Up Time (≥ 10 min):': 'لیزر گرم ہونے کا وقت (≥ 10 منٹ):',
  'Ambient Temperature (Nominal 25°C):': 'ماحولی درجہ حرارت (معمول 25°C):',
  'Field Notes / Dispatch Remarks:': 'فیلڈ نوٹس / روانگی تبصرے:',
  'Talk Set Field Configuration Preset:': 'ٹاک سیٹ فیلڈ ترتیب پیش سیٹ:',
  'Central Office (Unit A) Tech:': 'مرکزی دفتر (یونٹ A) ٹیکنیشن:',
  'Field Remote (Unit B) Tech:': 'فیلڈ ریموٹ (یونٹ B) ٹیکنیشن:',
  'Intermediate Optical Splitter:': 'درمیانی آپٹیکل اسپلٹر:',
  'Fiber Length Span (km):': 'فائبر لمبائی فاصلہ (کلومیٹر):'
};

const G22G5_ARIA = {
  'Dues aging distribution chart': 'بقایا عمر تقسیم چارٹ',
  'Filter by aging bucket': 'عمر درجہ کے لحاظ سے چھانٹیں',
  'Owner policy configuration': 'مالک پالیسی ترتیب',
  'Select all': 'سب منتخب کریں',
  'Search defaulters': 'نادہندگان تلاش کریں',
  'Account Limit': 'کھاتا حد'
};

test('G22g5: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22G5)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22g5: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22G5)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22g5: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22G5_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22g5: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand two hundred forty-five visible entries before
  // this slice, ten added here; six hundred seventy-eight aria
  // entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2125); // G22p2 slice 205 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22g5: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Dues aging distribution chart');
  const meterEl = ariaEl('Account Limit');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'بقایا عمر تقسیم چارٹ');
  assert.equal(meterEl.attrs['aria-label'], 'کھاتا حد');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Dues aging distribution chart');
  assert.equal(meterEl.attrs['aria-label'], 'Account Limit');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
