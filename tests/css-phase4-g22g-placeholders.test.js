import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { PLACEHOLDER_TEXT_UR, TRANSLATIONS } from '../nav-language.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

// CSS Phase 4 G22g (content-words slice 3): the highest-frequency form-hint
// placeholders from the G22f census join the exact-match placeholder map.
// Map entries are not TRANSLATIONS keys, so i18n parity does not move.
const G22G = {
  'Optional': 'اختیاری',
  'auto if left blank': 'خالی چھوڑیں تو خودکار',
  'blank shows all': 'خالی = سب نظر آئیں گے',
  'Filter by mohalla (or Unassigned)': 'محلے سے منتخب کریں (یا غیر مقرر)',
  'blank shows the picker note': 'خالی = منتخب کرنے والے کا نوٹ',
  'Enter actual amount': 'اصل رقم لکھیں',
  'Optional short note': 'اختیاری مختصر نوٹ',
  'Leave blank if not known': 'معلوم نہ ہو تو خالی چھوڑ دیں',
  'Enter only if charged': 'صرف چارج ہو تو لکھیں',
  'Pick a mohalla or type a new one': 'محلہ منتخب کریں یا نیا لکھیں'
};

test('G22g: every migrated placeholder has its Urdu exact-match entry', () => {
  for (const [en, ur] of Object.entries(G22G)) {
    assert.equal(PLACEHOLDER_TEXT_UR[en], ur, `placeholder Urdu for ${JSON.stringify(en)}`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${JSON.stringify(en)} translation contains Urdu script`);
  }
});

test('G22g: each migrated English placeholder really occurs in index.html', () => {
  const html = read('index.html');
  for (const en of Object.keys(G22G)) {
    assert.ok(html.includes(`placeholder="${en}"`), `index.html uses placeholder ${JSON.stringify(en)}`);
  }
});

test('G22g: placeholder map grew by exactly the migrated group, parity unmoved', () => {
  // Seventeen entries before this slice, ten added here.
  assert.equal(Object.keys(PLACEHOLDER_TEXT_UR).length, 27);
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});
