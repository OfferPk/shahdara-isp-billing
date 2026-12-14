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

// CSS Phase 4 G22l (content-words slice 7): the G22k tail — the
// Save/Delete/Edit/Search buttons and the remaining label/header
// words join the exact-match visible-text map, and the next unkeyed
// aria-labels join the exact-match aria map applied by the same
// switch-time pass. Neither map is a TRANSLATIONS key set, so i18n
// parity does not move (the en and ur key counts stay equal,
// re-derived at base).
const G22L = {
  'Save': 'محفوظ کریں',
  'Delete': 'حذف کریں',
  'Edit': 'ترمیم کریں',
  'Search': 'تلاش کریں',
  'Bill': 'بل',
  'Year': 'سال',
  'Time': 'وقت',
  'Description': 'تفصیل',
  'From': 'از',
  'To': 'تا'
};

const G22L_ARIA = {
  'Stock item': 'اسٹاک شے',
  'Filter by mohalla': 'محلے سے منتخب کریں',
  'Area Location': 'علاقے کا مقام',
  'Select Month': 'مہینہ منتخب کریں',
  'Report month': 'رپورٹ کا مہینہ',
  'Clear search': 'تلاش صاف کریں'
};

test('G22l: every migrated button/label word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22L)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22l: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22L)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22l: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22L_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const tags = html.match(new RegExp(`<[^>]*aria-label="${en}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22l: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One hundred thirty-five visible entries before this slice, ten
  // added here; twelve aria entries before, six added here. The
  // G22n slice added ten more visible words and six more aria-labels,
  // and the G22o slice ten and six more after that.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 375); // G22aj slice 30 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 156); // G22aj slice 30 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22l: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const stockEl = ariaEl('Stock item');
  const clearEl = ariaEl('Clear search');
  const otherEl = ariaEl('Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [stockEl, clearEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(stockEl.attrs['aria-label'], 'اسٹاک شے');
  assert.equal(clearEl.attrs['aria-label'], 'تلاش صاف کریں');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(stockEl.attrs['aria-label'], 'Stock item');
  assert.equal(clearEl.attrs['aria-label'], 'Clear search');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
});
