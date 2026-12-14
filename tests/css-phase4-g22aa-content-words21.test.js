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

// CSS Phase 4 G22aa (content-words slice 21): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the G22z tail of
// unkeyed filter and chart aria-labels joins the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22AA = {
  'Health Status': 'صحت کی حالت',
  'Capacity': 'گنجائش',
  'Area / Sector': 'علاقہ / سیکٹر',
  'Event Classification': 'واقعے کی درجہ بندی',
  'Step Loss': 'مرحلے کا نقصان',
  'Clearance': 'کلیئرنس',
  'Length': 'لمبائی',
  'Revenue Exposure': 'آمدنی کی زد',
  'Role': 'کردار',
  'Severity': 'شدت'
};

const G22AA_ARIA = {
  'Select payment methods filter': 'ادائیگی کے طریقوں کا فلٹر منتخب کریں',
  'Payment method breakdown and settlement distribution chart': 'ادائیگی کے طریقے کی تفصیل اور تصفیے کی تقسیم کا چارٹ',
  'Customer churn risk gauge and subscriber cohort breakdown': 'گاہک چھوڑنے کے خطرے کا پیمانہ اور صارف گروہ کی تفصیل',
  'Filter areas by collection recovery': 'وصولی کی بحالی کے حساب سے علاقے منتخب کریں',
  'Geographic collection heatmap and recovery rate chart': 'جغرافیائی وصولی ہیٹ میپ اور بحالی کی شرح کا چارٹ',
  'Seasonal cashflow metric': 'موسمی نقد بہاؤ کا پیمانہ'
};

test('G22aa: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22AA)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22aa: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22AA)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22aa: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22AA_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const tags = html.match(new RegExp(`<[^>]*aria-label="${en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22aa: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Two hundred seventy-five visible entries before this slice, ten
  // added here; ninety-six aria entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 375); // G22aj slice 30 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 156); // G22aj slice 30 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22aa: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Select payment methods filter');
  const meterEl = ariaEl('Filter areas by collection recovery');
  const otherEl = ariaEl('Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'ادائیگی کے طریقوں کا فلٹر منتخب کریں');
  assert.equal(meterEl.attrs['aria-label'], 'وصولی کی بحالی کے حساب سے علاقے منتخب کریں');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Select payment methods filter');
  assert.equal(meterEl.attrs['aria-label'], 'Filter areas by collection recovery');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
});
