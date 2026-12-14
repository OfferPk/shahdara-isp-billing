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

// CSS Phase 4 G22o (content-words slice 9): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the G22n tail of
// unkeyed aria-labels joins the exact-match aria map applied by the
// same switch-time pass. Neither map is a TRANSLATIONS key set, so
// i18n parity does not move (the en and ur key counts stay equal,
// re-derived at base).
const G22O = {
  'Mohalla': 'محلہ',
  'Follow-up date': 'فالو اپ تاریخ',
  'Follow-up note': 'فالو اپ نوٹ',
  'Subscriber': 'صارف',
  'Item': 'شے',
  'Reset': 'ری سیٹ کریں',
  'Staff member': 'عملے کا فرد',
  'Operator': 'آپریٹر',
  'Device': 'آلہ',
  'Technician': 'ٹیکنیشن'
};

const G22O_ARIA = {
  'Field Work Orders': 'فیلڈ ورک آرڈر',
  'Sync Conflicts': 'ہم آہنگی کے تنازعات',
  'Optical Signal Map': 'آپٹیکل سگنل نقشہ',
  'Van Stock Transfer': 'وین اسٹاک منتقلی',
  'Voice payment': 'آواز سے ادائیگی',
  'Filter by home expense category': 'گھر کے خرچ کی قسم سے منتخب کریں'
};

test('G22o: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22O)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22o: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22O)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22o: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22O_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const tags = html.match(new RegExp(`<[^>]*aria-label="${en}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22o: maps grew by exactly the migrated groups, parity unmoved', () => {
  // One hundred fifty-five visible entries before this slice, ten
  // added here; twenty-four aria entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 375); // G22aj slice 30 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 156); // G22aj slice 30 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22o: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const voiceEl = ariaEl('Voice payment');
  const syncEl = ariaEl('Sync Conflicts');
  const otherEl = ariaEl('Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [voiceEl, syncEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(voiceEl.attrs['aria-label'], 'آواز سے ادائیگی');
  assert.equal(syncEl.attrs['aria-label'], 'ہم آہنگی کے تنازعات');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(voiceEl.attrs['aria-label'], 'Voice payment');
  assert.equal(syncEl.attrs['aria-label'], 'Sync Conflicts');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
});
