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

// CSS Phase 4 G22af (content-words slice 26): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// diagram aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22AF = {
  'Checker': 'جانچ کنندہ',
  'Filter': 'منتخب کنندہ',
  'Update date': 'تازہ کاری تاریخ',
  'Add a dated follow-up / remove': 'تاریخ والا فالو اپ شامل کریں / حذف کریں',
  'Splitter': 'اسپلٹر',
  'Export performance notes CSV': 'کارکردگی نوٹس سی ایس وی برآمد کریں',
  'Record a performance note': 'کارکردگی نوٹ درج کریں',
  'Claim date': 'دعویٰ تاریخ',
  'Partner': 'شراکت دار',
  'Date set': 'تاریخ مقرر'
};

const G22AF_ARIA = {
  'OLT PON DBA Burst Schedule and Latency Distribution Diagram': 'او ایل ٹی پی او این خاکہ نمائش',
  'Fusion Splicer Core Alignment and Electrode Degradation Diagram': 'فیوژن اسپلائسر خاکہ نمائش',
  'BGP Peering Topology and Flap Damping Simulation Diagram': 'بی جی پی رابطہ خاکہ نمائش',
  'IPTV Multicast Timing and OLT Distribution Diagram': 'آئی پی ٹی وی خاکہ نمائش',
  'Edge DNS Latency Distribution and DNSSEC Trust Chain Diagram': 'ایڈج ڈی این ایس خاکہ نمائش',
  'DWDM Optical Link Budget and Cascaded OSNR Waterfall Diagram': 'ڈی ڈبلیو ڈی ایم خاکہ نمائش'
};

test('G22af: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22AF)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22af: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22AF)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22af: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22AF_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const tags = html.match(new RegExp(`<[^>]*aria-label="${en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22af: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Three hundred twenty-five visible entries before this slice,
  // ten added here; one hundred twenty-six aria entries before, six
  // added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 375); // G22aj slice 30 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 156); // G22aj slice 30 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22af: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('OLT PON DBA Burst Schedule and Latency Distribution Diagram');
  const meterEl = ariaEl('DWDM Optical Link Budget and Cascaded OSNR Waterfall Diagram');
  const otherEl = ariaEl('Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'او ایل ٹی پی او این خاکہ نمائش');
  assert.equal(meterEl.attrs['aria-label'], 'ڈی ڈبلیو ڈی ایم خاکہ نمائش');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'OLT PON DBA Burst Schedule and Latency Distribution Diagram');
  assert.equal(meterEl.attrs['aria-label'], 'DWDM Optical Link Budget and Cascaded OSNR Waterfall Diagram');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
});
