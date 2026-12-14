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

// CSS Phase 4 G22ac2 (content-words slice 23): the next census words —
// the highest-frequency label/header words still exact-match
// untranslated join the visible-text map, and the G22ac2 tail of
// unkeyed chart aria-labels joins the exact-match aria
// map applied by the same switch-time pass. Neither map is a
// TRANSLATIONS key set, so i18n parity does not move (the en and ur
// key counts stay equal, re-derived at base).
const G22AC2 = {
  'Save window': 'ونڈو محفوظ کریں',
  'Affected mohallas (comma-separated)': 'متاثرہ محلے (کوما سے الگ)',
  'Start': 'آغاز',
  'End': 'اختتام',
  'Mohallas (comma-separated)': 'محلے (کوما سے الگ)',
  'Advance': 'پیشگی',
  'Record follow-up': 'فالو اپ درج کریں',
  'As of date': 'تاریخ تک',
  'Filter by collector': 'وصول کنندہ سے منتخب کریں',
  'Job type': 'کام کی قسم'
};

const G22AC2_ARIA = {
  'Forward cashflow projection and churn scenario chart': 'آگے کے نقد بہاؤ کی پیش گوئی اور گاہک چھوڑنے کے منظرنامے کا چارٹ',
  'Upstream gateway and failover chart': 'اپ اسٹریم گیٹ وے اور فیل اوور چارٹ',
  'Acquisition channel ROI chart': 'حصول کے ذریعے کی سرمایہ کاری واپسی کا چارٹ',
  'Peak Traffic Bandwidth Utilization and Diurnal Traffic Curve': 'عروج ٹریفک بینڈوڈتھ استعمال اور روزانہ ٹریفک منحنی',
  'Fiber Distribution Hub and Optical Splitter Capacity Chart': 'فائبر تقسیم مرکز اور آپٹیکل اسپلٹر گنجائش چارٹ',
  'Delinquency Recovery Pipeline and Aging Escalation Chart': 'تاخیر وصولی سلسلہ اور مدت بڑھنے کا چارٹ'
};

test('G22ac2: every migrated census word has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22AC2)) {
    assert.equal(VISIBLE_TEXT_UR[en], ur, `visible Urdu for ${JSON.stringify(en)}`);
    assert.equal(translateVisibleText(en), ur);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22ac2: each migrated English word really occurs in index.html or JS templates', () => {
  const html = read('index.html');
  const app = read('app.js');
  for (const en of Object.keys(G22AC2)) {
    const inHtml = html.includes(`>${en} <`) || html.includes(`>${en}<`);
    const inJs = app.includes(`>${en} <`) || app.includes(`>${en}<`);
    assert.ok(inHtml || inJs,
      `index.html or app.js renders ${JSON.stringify(en)} as visible text`);
  }
});

test('G22ac2: every migrated aria-label occurs unkeyed in index.html and maps to Urdu', () => {
  const html = read('index.html');
  for (const [en, ur] of Object.entries(G22AC2_ARIA)) {
    assert.equal(ARIA_LABEL_TEXT_UR[en], ur, `aria Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} aria translation contains Urdu script`);
    const tags = html.match(new RegExp(`<[^>]*aria-label="${en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`, 'g')) || [];
    assert.ok(tags.length > 0, `index.html carries aria-label ${JSON.stringify(en)}`);
    assert.ok(tags.every(tag => !tag.includes('data-i18n-aria-label')),
      `aria-label ${JSON.stringify(en)} is not already keyed`);
  }
});

test('G22ac2: maps grew by exactly the migrated groups, parity unmoved', () => {
  // Two hundred ninety-five visible entries before this slice, ten
  // added here; one hundred eight aria entries before, six added here.
  assert.equal(Object.keys(VISIBLE_TEXT_UR).length, 375); // G22aj slice 30 grew the map
  assert.equal(Object.keys(ARIA_LABEL_TEXT_UR).length, 156); // G22aj slice 30 grew the map
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('G22ac2: the switch-time pass translates the new aria-labels and restores English', () => {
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
  const closeEl = ariaEl('Forward cashflow projection and churn scenario chart');
  const meterEl = ariaEl('Delinquency Recovery Pipeline and Aging Escalation Chart');
  const otherEl = ariaEl('Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
  const container = {
    querySelectorAll: selector => (selector === '[aria-label]' ? [closeEl, meterEl, otherEl] : [])
  };

  translateVisibleElements('ur', container);
  assert.equal(closeEl.attrs['aria-label'], 'آگے کے نقد بہاؤ کی پیش گوئی اور گاہک چھوڑنے کے منظرنامے کا چارٹ');
  assert.equal(meterEl.attrs['aria-label'], 'تاخیر وصولی سلسلہ اور مدت بڑھنے کا چارٹ');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot', 'unmapped aria-label untouched');

  translateVisibleElements('en', container);
  assert.equal(closeEl.attrs['aria-label'], 'Forward cashflow projection and churn scenario chart');
  assert.equal(meterEl.attrs['aria-label'], 'Delinquency Recovery Pipeline and Aging Escalation Chart');
  assert.equal(otherEl.attrs['aria-label'], 'Optical Modulation 2D Constellation Diagram and Error Vector Magnitude Scatter Plot');
});
