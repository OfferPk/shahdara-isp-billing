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

// CSS Phase 4 G22n (content-words slice 8): the G22l tail — the
// Yes/No/Done answers and the remaining screen/section words join the
// exact-match visible-text map, and the next unkeyed aria-labels join
// the exact-match aria map applied by the same switch-time pass.
// Neither map is a TRANSLATIONS key set, so i18n parity does not move
// (the en and ur key counts stay equal, re-derived at base).
const G22N = {
  'Yes': 'ہاں',
  'No': 'نہیں',
  'Done': 'مکمل',
  'Customers': 'گاہک',
  'Expenses': 'اخراجات',
  'Payments': 'ادائیگیاں',
  'Address': 'پتہ',
  'Total': 'کل',
  'Balance': 'بقایا',
  'Field Diagnostics': 'فیلڈ تشخیص'
};

const G22N_ARIA = {
  'Field Diagnostics': 'فیلڈ تشخیص',
  'Audit Notes': 'آڈٹ نوٹس',
  'Filter by priority': 'ترجیح سے منتخب کریں',
  'Toggle password visibility': 'پاس ورڈ دکھائیں/چھپائیں',
  'Search customers': 'گاہک تلاش کریں',
  'Field Route Sheet': 'فیلڈ روٹ شیٹ'
};

test('G22n: every migrated answer/section word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22N)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22n: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22N)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22n: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22N_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const tags = html.match(new RegExp(`<[^>]*aria-label="${en}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22n: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One hundred forty-five visible entries before this slice, ten
  // added here; eighteen aria entries before, six added here. The
  // G22o slice added ten more visible words and six more aria-labels.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 375); // G22aj slice 30 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 156); // G22aj slice 30 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22n: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const auditEl = ariaEl('Audit Notes');
  const searchEl = ariaEl('Search customers');
  const otherEl = ariaEl('Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [auditEl, searchEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(auditEl.attrs['aria-label'], 'آڈٹ نوٹس');
  assert.equal(searchEl.attrs['aria-label'], 'گاہک تلاش کریں');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(auditEl.attrs['aria-label'], 'Audit Notes');
  assert.equal(searchEl.attrs['aria-label'], 'Search customers');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
});
