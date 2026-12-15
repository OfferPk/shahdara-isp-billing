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

// CSS Phase 4 G22aq (content-words slice 37): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22AQ = {
  'Site': 'سائٹ',
  'Show link': 'لنک دکھائیں',
  'Route': 'راستہ',
  'Show ticket': 'ٹکٹ دکھائیں',
  'Record entry': 'اندراج درج کریں',
  'Due list': 'واجبات فہرست',
  'Check date': 'چیک تاریخ',
  'Record check': 'چیک درج کریں',
  'Remove visit id': 'دورہ شناخت حذف کریں',
  'Remove visit': 'دورہ حذف کریں'
};

const G22AQ_ARIA = {
  'Pin LAN Cable QA to favorites': 'LAN کیبل QA پسندیدہ میں پن کریں',
  'Pin ORL Reflectance QA to favorites': 'ORL عکاسی QA پسندیدہ میں پن کریں',
  'Pin DDMI Telemetry QA to favorites': 'DDMI ٹیلی میٹری QA پسندیدہ میں پن کریں',
  'Pin Dispersion QA to favorites': 'انتشار QA پسندیدہ میں پن کریں',
  'Pin Bend Loss QA to favorites': 'موڑ نقصان QA پسندیدہ میں پن کریں',
  'Pin OTDR Bidirectional QA to favorites': 'OTDR دو طرفہ QA پسندیدہ میں پن کریں'
};

test('G22aq: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22AQ)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22aq: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22AQ)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22aq: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22AQ_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    // index.html escapes the ampersand in two of these labels.
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22aq: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Four hundred thirty-five visible entries before this slice,
  // ten added here; one hundred ninety-two aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 565); // G22bc slice 49 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 270); // G22bc slice 49 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22aq: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Pin LAN Cable QA to favorites');
  const meterEl = ariaEl('Pin Dispersion QA to favorites');
  const otherEl = ariaEl('Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'LAN کیبل QA پسندیدہ میں پن کریں');
  assert.equal(meterEl.attrs['aria-label'], 'انتشار QA پسندیدہ میں پن کریں');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Pin LAN Cable QA to favorites');
  assert.equal(meterEl.attrs['aria-label'], 'Pin Dispersion QA to favorites');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
});
