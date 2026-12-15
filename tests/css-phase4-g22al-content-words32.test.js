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

// CSS Phase 4 G22al (content-words slice 32): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// diagram aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22AL = {
  'Area / Mohalla': 'علاقہ / محلہ',
  'Archive': 'آرکائیو',
  'Adjustment': 'ایڈجسٹمنٹ',
  'Remove sheet': 'شیٹ حذف کریں',
  'Save profile': 'پروفائل محفوظ کریں',
  'Export': 'برآمد کریں',
  'Pending Dues': 'زیر التوا واجبات',
  'Show all mohallas': 'تمام محلے دکھائیں',
  'High': 'زیادہ',
  'Low': 'کم'
};

const G22AL_ARIA = {
  'Splice Closure Tray Stack & Curvature Diagram': 'اسپلائس کلوزر خاکہ نمائش',
  'Underground Duct Jetting Trajectory & Bore Fill Diagram': 'زیر زمین ڈکٹ خاکہ نمائش',
  'Carrier BGP Route Origin Validation and Flap Damping Diagram': 'کیریئر بی جی پی خاکہ نمائش',
  'Carrier Coherent Optical Polarization and DSP Equalizer Diagram': 'کیریئر کوہیرنٹ خاکہ نمائش',
  'Carrier RoCEv2 Lossless Fabric and PFC Diagram': 'کیریئر آر او سی ای خاکہ نمائش',
  'Carrier Optical Line Protection and Fast Optical Switch Diagram': 'کیریئر آپٹیکل لائن پروٹیکشن خاکہ نمائش'
};

test('G22al: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22AL)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22al: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22AL)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22al: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22AL_ARIA)) {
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

test('G22al: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Three hundred eighty-five visible entries before this slice,
  // ten added here; one hundred sixty-two aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 565); // G22bc slice 49 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 270); // G22bc slice 49 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22al: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Splice Closure Tray Stack & Curvature Diagram');
  const meterEl = ariaEl('Carrier Optical Line Protection and Fast Optical Switch Diagram');
  const otherEl = ariaEl('Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'اسپلائس کلوزر خاکہ نمائش');
  assert.equal(meterEl.attrs['aria-label'], 'کیریئر آپٹیکل لائن پروٹیکشن خاکہ نمائش');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Splice Closure Tray Stack & Curvature Diagram');
  assert.equal(meterEl.attrs['aria-label'], 'Carrier Optical Line Protection and Fast Optical Switch Diagram');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
});
