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

// CSS Phase 4 G22ah (content-words slice 28): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// diagram aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22AH = {
  'In Progress': 'جاری ہے',
  'Resolved': 'حل شدہ',
  'Urgent': 'فوری',
  'Normal': 'معمول',
  'Lineman Technician': 'لائن مین ٹیکنیشن',
  'Time (PKT)': 'وقت (پی کے ٹی)',
  'Pass Only': 'صرف پاس',
  'Caution Only': 'صرف احتیاط',
  'Fail Only': 'صرف فیل',
  'Date/Time': 'تاریخ/وقت'
};

const G22AH_ARIA = {
  'BGP Flowspec Architecture Diagram': 'بی جی پی فلوسپیک خاکہ نمائش',
  'Optical Fiber Raman Distributed Gain Profile Diagram': 'آپٹیکل فائبر رامن خاکہ نمائش',
  'Carrier Segment Routing SR-MPLS TE Topology and Label Stack': 'کیریئر سیگمنٹ روٹنگ خاکہ نمائش',
  'DWDM Optical PMD Maxwellian Distribution Diagram': 'ڈی ڈبلیو ڈی ایم پی ایم ڈی خاکہ نمائش',
  'MP-BGP EVPN VXLAN Overlay Fabric Architecture Diagram': 'ایم پی بی جی پی خاکہ نمائش',
  'Optical Kerr Spectrum and Intermodulation Diagram': 'آپٹیکل کیر خاکہ نمائش'
};

test('G22ah: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22AH)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22ah: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22AH)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22ah: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22AH_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const tags = html.match(new RegExp(`<[^>]*aria-label="${en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22ah: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Three hundred forty-five visible entries before this slice,
  // ten added here; one hundred thirty-eight aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 375); // G22aj slice 30 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 156); // G22aj slice 30 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22ah: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('BGP Flowspec Architecture Diagram');
  const meterEl = ariaEl('Optical Kerr Spectrum and Intermodulation Diagram');
  const otherEl = ariaEl('Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'بی جی پی فلوسپیک خاکہ نمائش');
  assert.equal(meterEl.attrs['aria-label'], 'آپٹیکل کیر خاکہ نمائش');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'BGP Flowspec Architecture Diagram');
  assert.equal(meterEl.attrs['aria-label'], 'Optical Kerr Spectrum and Intermodulation Diagram');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
});
