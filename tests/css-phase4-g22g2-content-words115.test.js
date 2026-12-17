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

// CSS Phase 4 G22g2 (content-words slice 115): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22G2 = {
  'Location / ODF Rack:': 'مقام / ODF ریک:',
  'Polarity Wiring Method:': 'پولیریٹی وائرنگ طریقہ:',
  'Ribbon Fiber Count:': 'ربن فائبر تعداد:',
  'End A Ferrule Gender:': 'سرا A فیرول جنس:',
  'End B Ferrule Gender:': 'سرا B فیرول جنس:',
  'Fast Connector Termination Preset:': 'فاسٹ کنیکٹر ٹرمینیشن پیش سیٹ:',
  'Area / Distribution Zone:': 'علاقہ / تقسیم زون:',
  'Technician / Linesman:': 'ٹیکنیشن / لائن مین:',
  'Connector Type / Polish:': 'کنیکٹر قسم / پالش:',
  'Index-Matching Gel Reservoir:': 'انڈیکس میچنگ جیل ذخیرہ:'
};

const G22G2_ARIA = {
  'Customers matching the typed name': 'ٹائپ کردہ نام سے مماثل گاہک',
  'Customers whose phone ends with the typed four digits': 'وہ گاہک جن کا فون ٹائپ کردہ چار ہندسوں پر ختم ہوتا ہے',
  'Recently collected customers': 'حال ہی میں وصول شدہ گاہک',
  'Customer filter': 'گاہک فلٹر',
  'End-of-day summary': 'دن کے اختتام کا خلاصہ',
  'Subscribers list': 'صارفین کی فہرست'
};

test('G22g2: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22G2)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22g2: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22G2)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22g2: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22G2_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22g2: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One thousand two hundred fifteen visible entries before
  // this slice, ten added here; six hundred sixty aria
  // entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 2065); // G22o6 slice 199 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 864); // G22j5 slice 148 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22g2: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Customers matching the typed name');
  const meterEl = ariaEl('Subscribers list');
  const otherEl = ariaEl('QR code for shop counter lookup'); // G22j5 slice 148 mapped the old example
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'ٹائپ کردہ نام سے مماثل گاہک');
  assert.equal(meterEl.attrs['aria-label'], 'صارفین کی فہرست');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Customers matching the typed name');
  assert.equal(meterEl.attrs['aria-label'], 'Subscribers list');
  assert.equal(otherEl.attrs['aria-label'], 'QR code for shop counter lookup');
});
