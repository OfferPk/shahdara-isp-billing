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

// CSS Phase 4 G22bc (content-words slice 49): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the next unkeyed
// UI aria-labels join the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22BC = {
  'Covering person': 'متبادل فرد',
  'Entered by': 'درج کنندہ',
  'Escalation id': 'ایسکلیشن شناخت',
  'Achievement': 'کامیابی',
  'Schedule id': 'شیڈول شناخت',
  'Field skill': 'فیلڈ مہارت',
  'Delay reason': 'تاخیر کی وجہ',
  'Show delayed jobs': 'تاخیر شدہ کام دکھائیں',
  'Show returns': 'واپسیاں دکھائیں',
  'Reconcile': 'ملان کریں'
};

const G22BC_ARIA = {
  'Carrier BFD Protocol Heartbeat and Failover Chart': 'کیریئر بی ایف ڈی پروٹوکول دھڑکن اور فیل اوور چارٹ',
  'Carrier MPLS VPLS Mesh Topology and Loop Prevention Chart': 'کیریئر ایم پی ایل ایس وی پی ایل ایس میش خاکہ اور لوپ روک تھام چارٹ',
  'Brillouin Optical Time Domain Distributed Temperature and Strain Sensing Chart': 'بریلوئن آپٹیکل ٹائم ڈومین تقسیم شدہ درجہ حرارت اور کھچاؤ حس چارٹ',
  'Carrier Grade NAT Port Block Allocation and Session Concurrency Chart': 'کیریئر گریڈ نیٹ پورٹ بلاک تقسیم اور سیشن ہم وقتی چارٹ',
  'Optical OLT Chassis Line Card Slot Elevation and Splitter Link Budget Chart': 'آپٹیکل او ایل ٹی چیسس لائن کارڈ سلاٹ بلندی اور اسپلٹر لنک بجٹ چارٹ',
  'Carrier Segment Routing over IPv6 Network Programming and Path MTU Chart': 'کیریئر سیگمنٹ روٹنگ بر آئی پی وی سکس نیٹ ورک پروگرامنگ اور راستہ ایم ٹی یو چارٹ'
};

test('G22bc: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22BC)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22bc: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22BC)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22bc: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22BC_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[؀-ۿ]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const pattern = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '(?:&|&amp;)');
    const tags = html.match(new RegExp(`<[^>]*aria-label="${pattern}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22bc: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Five hundred fifty-five visible entries before this slice,
  // ten added here; two hundred sixty-four aria entries before,
  // six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 565); // G22bc slice 49 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 270); // G22bc slice 49 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22bc: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Carrier BFD Protocol Heartbeat and Failover Chart');
  const meterEl = ariaEl('Carrier Segment Routing over IPv6 Network Programming and Path MTU Chart');
  const otherEl = ariaEl('Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'کیریئر بی ایف ڈی پروٹوکول دھڑکن اور فیل اوور چارٹ');
  assert.equal(meterEl.attrs['aria-label'], 'کیریئر سیگمنٹ روٹنگ بر آئی پی وی سکس نیٹ ورک پروگرامنگ اور راستہ ایم ٹی یو چارٹ');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Carrier BFD Protocol Heartbeat and Failover Chart');
  assert.equal(meterEl.attrs['aria-label'], 'Carrier Segment Routing over IPv6 Network Programming and Path MTU Chart');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Fiber Constellation Error Vector Magnitude and Dispersion Matrix Chart');
});
