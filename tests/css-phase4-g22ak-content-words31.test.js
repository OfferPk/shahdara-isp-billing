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

// CSS Phase 4 G22ak (content-words slice 31): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// diagram aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22AK = {
  'Milestone': 'سنگ میل',
  'Stage': 'مرحلہ',
  'Reflectance': 'انعکاس',
  'Coverage Sector': 'کوریج سیکٹر',
  'Cumulative Loss': 'مجموعی نقصان',
  'Span ID': 'اسپین شناخت',
  'Fiber Specification': 'فائبر تفصیل',
  'Reports': 'رپورٹس',
  'Collection': 'وصولی',
  'Billing month': 'بلنگ مہینہ'
};

const G22AK_ARIA = {
  'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot': 'آپٹیکل ماڈیولیشن خاکہ نمائش',
  'OTN ITU-T G.709 4-Row Frame Structure and Telemetry Diagram': 'او ٹی این خاکہ نمائش',
  'Carrier MPLS-TP 1:1 Dual-Rail Path Architecture and OAM Pulse Diagram': 'کیریئر ایم پی ایل ایس خاکہ نمائش',
  'Carrier L3VPN Multi-VRF Architecture and Label Stack Diagram': 'کیریئر ایل تھری وی پی این خاکہ نمائش',
  'Carrier DWDM Cascaded EDFA Chain and Power Profile Diagram': 'کیریئر ڈی ڈبلیو ڈی ایم خاکہ نمائش',
  'Carrier PTP Telecom Boundary Clock Phase Synchronization Diagram': 'کیریئر پی ٹی پی خاکہ نمائش'
};

test('G22ak: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22AK)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22ak: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22AK)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22ak: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22AK_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const tags = html.match(new RegExp(`<[^>]*aria-label="${en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22ak: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Three hundred seventy-five visible entries before this slice,
  // ten added here; one hundred fifty-six aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 565); // G22bc slice 49 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 270); // G22bc slice 49 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22ak: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
  const meterEl = ariaEl('Carrier PTP Telecom Boundary Clock Phase Synchronization Diagram');
  const otherEl = ariaEl('Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'آپٹیکل ماڈیولیشن خاکہ نمائش');
  assert.equal(meterEl.attrs['aria-label'], 'کیریئر پی ٹی پی خاکہ نمائش');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
  assert.equal(meterEl.attrs['aria-label'], 'Carrier PTP Telecom Boundary Clock Phase Synchronization Diagram');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
});
