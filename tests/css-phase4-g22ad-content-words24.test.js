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

// CSS Phase 4 G22ad (content-words slice 24): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// chart and preset aria-labels joins the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22AD = {
  'Record rule': 'اصول درج کریں',
  'Remove rule id': 'اصول شناخت حذف کریں',
  'Record template': 'سانچہ درج کریں',
  'Record visit': 'دورہ درج کریں',
  'Filter by holder': 'رکھنے والے سے منتخب کریں',
  'Old unit': 'پرانی اکائی',
  'New unit': 'نئی اکائی',
  'Record feedback': 'رائے درج کریں',
  'Draft id': 'مسودہ شناخت',
  'Remove note': 'نوٹ حذف کریں'
};

const G22AD_ARIA = {
  'Customer Premises Equipment CPE and ONU Asset Lifecycle Chart': 'گاہک کے احاطے کے آلات اور او این یو اثاثہ زندگی چارٹ',
  'Power Outage Generator Backup and OLT Battery Health Chart': 'بجلی بندش جنریٹر بیک اپ اور او ایل ٹی بیٹری صحت چارٹ',
  'Area Collection Route Density and Collector Pacing Chart': 'علاقہ وصولی راستہ کثافت اور وصول کنندہ رفتار چارٹ',
  'Simulation quick presets': 'نقالی فوری پیش سیٹ',
  'Scenario presets': 'منظرنامہ پیش سیٹ',
  'CAC sensitivity presets': 'گاہک حصول لاگت حساسیت پیش سیٹ'
};

test('G22ad: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22AD)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22ad: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22AD)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22ad: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22AD_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const tags = html.match(new RegExp(`<[^>]*aria-label="${en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22ad: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Two hundred ninety-five visible entries before this slice, ten
  // added here; one hundred eight aria entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 375); // G22aj slice 30 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 156); // G22aj slice 30 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22ad: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Customer Premises Equipment CPE and ONU Asset Lifecycle Chart');
  const meterEl = ariaEl('CAC sensitivity presets');
  const otherEl = ariaEl('Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'گاہک کے احاطے کے آلات اور او این یو اثاثہ زندگی چارٹ');
  assert.equal(meterEl.attrs['aria-label'], 'گاہک حصول لاگت حساسیت پیش سیٹ');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Customer Premises Equipment CPE and ONU Asset Lifecycle Chart');
  assert.equal(meterEl.attrs['aria-label'], 'CAC sensitivity presets');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
});
