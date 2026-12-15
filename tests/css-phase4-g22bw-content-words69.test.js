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

// CSS Phase 4 G22bw (content-words slice 69): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22BW = {
  'Router / Wi-Fi Config': 'راؤٹر / وائی فائی ترتیب',
  'CAT6 / Connector Fault': 'CAT6 / کنیکٹر خرابی',
  'WAPDA / Power Outage': 'واپڈا / بجلی بندش',
  'Media Converter / Charger Off': 'میڈیا کنورٹر / چارجر بند',
  'Female (Unpinned with Guide Holes)': 'فیمیل (گائیڈ سوراخوں کے ساتھ بغیر پن)',
  'Male (Pinned with Guide Pins)': 'میل (گائیڈ پنوں کے ساتھ پن شدہ)',
  'Link Health': 'لنک صحت',
  'Top Delinquent Subscriber Accounts': 'سرفہرست نادہندہ صارف کھاتے',
  'Dormant Equipment Recovery Candidates': 'غیر فعال آلات واپسی امیدوار',
  'Inspect Route Subscribers': 'روٹ صارفین کا جائزہ لیں'
};

const G22BW_ARIA = {
  'Next customer in queue': 'قطار میں اگلا گاہک',
  'Customer summary': 'گاہک خلاصہ',
  'Close offline queue modal': 'آف لائن قطار موڈل بند کریں',
  'Queue Filter': 'قطار فلٹر',
  'Close enrollment wizard': 'اندراج وزرڈ بند کریں',
  'Enrollment Steps': 'اندراج مراحل'
};

test('G22bw: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22BW)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22bw: each migrated English word really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22BW)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    assert.ok(inHtml,
      `index.html renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22bw: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22BW_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22bw: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Seven hundred fifty-five visible entries before this slice,
  // ten added here; three hundred eighty-four aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 865); // G22c6 slice 79 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 450); // G22c6 slice 79 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22bw: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Next customer in queue');
  const meterEl = ariaEl('Close offline queue modal');
  const otherEl = ariaEl('Interactive Optical Return Loss Wave Schematic Visualizer');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'قطار میں اگلا گاہک');
  assert.equal(meterEl.attrs['aria-label'], 'آف لائن قطار موڈل بند کریں');
  assert.equal(otherEl.attrs['aria-label'], 'Interactive Optical Return Loss Wave Schematic Visualizer', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Next customer in queue');
  assert.equal(meterEl.attrs['aria-label'], 'Close offline queue modal');
  assert.equal(otherEl.attrs['aria-label'], 'Interactive Optical Return Loss Wave Schematic Visualizer');
});
