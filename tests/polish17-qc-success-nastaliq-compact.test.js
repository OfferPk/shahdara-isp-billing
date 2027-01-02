// G38d re-pin: 10px padding/margin in space-token form (value-identical).
// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// Polish 17 (Req 1) — Quick Collect success screen: the Urdu package
// message and the receipt-card terms USED TO render in Noto Nastaliq
// Urdu in mixed animated colours (Telegram style), on-screen only.
// Receipt-instructions move (2026-12-05): BOTH blocks left the modal
// entirely — they now render only on the canvas receipt image
// (plan576 G9/G10 pins them there). This file now pins the ABSENCE of
// every modal surface they left behind, while the subset + font-face
// + font-load pins stay: the Nastaliq face is the already-bundled
// urdu-font.css subset, loaded for the canvas image by the generator's
// ensureUrduFont() call; the subset must still cover every glyph the
// six messages + the two terms lines need, because the canvas draws
// them. Pure-module + wiring tests on pattern-fake data only: the real
// support number lives solely in receipt-terms.js (a disclosed ratchet
// exemption) and is never re-typed here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import {
  PACKAGE_SUCCESS_MESSAGES,
} from '../package-success-message.js';
import {
  RECEIPT_TERMS_PHRASE,
  RECEIPT_SUPPORT_LINE,
  receiptTermsNoteHtml,
} from '../receipt-terms.js';
import { renderQuickCollectReceiptCardHtml } from '../nav-quick-collect.js';
import { renderSplitReceiptCardHtml } from '../split-tender-collect.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const stylesSrc = read('styles.css');
const quickCollectSrc = read('nav-quick-collect.js');
const splitSrc = read('split-tender-collect.js');
const termsSrc = read('receipt-terms.js');
const receiptSrc = read('receipt.js');
const pngReceiptSrc = read('png-receipt.js');
const fontCss = read('urdu-font.css');

// --- Subset coverage: every glyph the six messages + the two terms lines
// need must exist in the bundled Nastaliq subset. The subset is a woff2
// (base64 data URI in urdu-font.css); the test parses its cmap the same
// way a font loader would: woff2 header + table directory (UIntBase128
// lengths) + brotli-compressed tables, then the cmap subtables
// (format 4 and format 12). ---

function woff2DecompressedTables(css) {
  const match = css.match(/url\(data:font\/woff2;base64,([A-Za-z0-9+/=]+)\)/);
  assert.ok(match, 'urdu-font.css must carry a base64 woff2 data URI');
  const woff2 = Buffer.from(match[1], 'base64');
  assert.equal(woff2.subarray(0, 4).toString('latin1'), 'wOF2', 'payload must be a woff2 font');
  const numTables = woff2.readUInt16BE(12);
  const readBase128 = (buf, off) => {
    let result = 0;
    for (let i = 0; i < 5; i++) {
      const b = buf[off++];
      result = (result << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) break;
    }
    return [result, off];
  };
  // WOFF2 known-tag order (spec table 5); tag index 63 means a literal tag.
  const KNOWN_TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];
  let off = 48;
  const tables = [];
  for (let i = 0; i < numTables; i++) {
    const flags = woff2[off++];
    const tagIndex = flags & 0x3f;
    let tag;
    if (tagIndex === 63) {
      tag = woff2.subarray(off, off + 4).toString('latin1');
      off += 4;
    } else {
      tag = KNOWN_TAGS[tagIndex];
    }
    let origLength;
    [origLength, off] = readBase128(woff2, off);
    // glyf/loca carry a transformLength field; every other table's
    // stored length is its transform length.
    let transformLength = origLength;
    if (tag === 'glyf' || tag === 'loca') [transformLength, off] = readBase128(woff2, off);
    tables.push({ tag, transformLength });
  }
  const data = brotliDecompressSync(woff2.subarray(off));
  return { tables, data };
}

function woff2TableSlice(tables, data, tag) {
  let cursor = 0;
  for (const table of tables) {
    if (table.tag === tag) return data.subarray(cursor, cursor + table.transformLength);
    cursor += table.transformLength;
  }
  return null;
}

function woff2CmapCoverage(css) {
  const { tables, data } = woff2DecompressedTables(css);
  const cmapSlice = woff2TableSlice(tables, data, 'cmap');
  assert.ok(cmapSlice, 'woff2 must contain a cmap table');
  const subtableCount = cmapSlice.readUInt16BE(2);
  const covered = new Set();
  for (let i = 0; i < subtableCount; i++) {
    const subOff = cmapSlice.readUInt32BE(8 + i * 8);
    const format = cmapSlice.readUInt16BE(subOff);
    if (format === 12) {
      const groupCount = cmapSlice.readUInt32BE(subOff + 12);
      for (let g = 0; g < groupCount; g++) {
        const start = cmapSlice.readUInt32BE(subOff + 16 + g * 12);
        const end = cmapSlice.readUInt32BE(subOff + 20 + g * 12);
        for (let cp = start; cp <= end; cp++) covered.add(cp);
      }
    } else if (format === 4) {
      const segCount = cmapSlice.readUInt16BE(subOff + 6) / 2;
      const endBase = subOff + 14;
      const startBase = endBase + segCount * 2 + 2;
      const deltaBase = startBase + segCount * 2;
      const rangeBase = deltaBase + segCount * 2;
      for (let s = 0; s < segCount; s++) {
        const endCode = cmapSlice.readUInt16BE(endBase + s * 2);
        const startCode = cmapSlice.readUInt16BE(startBase + s * 2);
        const delta = cmapSlice.readInt16BE(deltaBase + s * 2);
        const rangeOffset = cmapSlice.readUInt16BE(rangeBase + s * 2);
        for (let cp = startCode; cp <= endCode; cp++) {
          if (rangeOffset === 0) {
            if (((cp + delta) & 0xffff) !== 0) covered.add(cp);
          } else {
            const glyph = cmapSlice.readUInt16BE(rangeBase + s * 2 + rangeOffset + (cp - startCode) * 2);
            if (glyph !== 0) covered.add(cp);
          }
        }
      }
    }
  }
  return covered;
}

test('subset coverage: every glyph in the six package messages + the two terms lines is in the bundled Nastaliq subset', () => {
  const covered = woff2CmapCoverage(fontCss);
  assert.ok(covered.size > 0, 'subset must cover at least one code point');
  const strings = [
    ...PACKAGE_SUCCESS_MESSAGES.map((entry) => entry.message),
    RECEIPT_TERMS_PHRASE,
    RECEIPT_SUPPORT_LINE,
  ];
  const unique = [...new Set(strings.join(''))];
  const missing = unique.filter((ch) => ch !== '\n' && !covered.has(ch.codePointAt(0))); // Chief 2027-01-02: doosra number alag satar, newline glyph nahi
  assert.deepEqual(
    missing,
    [],
    `subset is missing glyphs the receipt image renders: ${missing.map((ch) => `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')} ${JSON.stringify(ch)}`).join(', ')}`
  );
});

test('subset face: the @font-face stays the Noto Nastaliq Urdu variable face (weight 400 700, display swap)', () => {
  assert.ok(fontCss.includes("font-family: 'Noto Nastaliq Urdu'"), 'family must stay Noto Nastaliq Urdu');
  assert.ok(fontCss.includes('font-weight: 400 700'), 'variable weight range must stay 400 700');
  assert.ok(fontCss.includes('font-display: swap'), 'display swap must stay (fallback first, then Nastaliq)');
});

// --- fvar axis: the Bold (700) instance must be REAL, not faux-bold.
// The embedded woff2 is a variable font; its fvar table carries the wght
// axis (min/default/max as Fixed 16.16). The receipt generator requests
// '700 18px "Noto Nastaliq Urdu"' — if the axis topped out at 400, the
// browser would synthesize faux-bold (or ignore the weight) and the
// boxes would not actually be bold. This test FAILS on a static-400
// subset and PASSES on the current variable font. ---
function woff2FvarWght(css) {
  const { tables, data } = woff2DecompressedTables(css);
  const fvar = woff2TableSlice(tables, data, 'fvar');
  assert.ok(fvar, 'woff2 must contain an fvar table (variable font)');
  const axesArrayOffset = fvar.readUInt16BE(4);
  const axisCount = fvar.readUInt16BE(8);
  const axisSize = fvar.readUInt16BE(10);
  for (let i = 0; i < axisCount; i++) {
    const off = axesArrayOffset + i * axisSize;
    const tag = fvar.subarray(off, off + 4).toString('latin1');
    if (tag !== 'wght') continue;
    const fixed = (v) => v / 65536;
    return {
      min: fixed(fvar.readInt32BE(off + 4)),
      default: fixed(fvar.readInt32BE(off + 8)),
      max: fixed(fvar.readInt32BE(off + 12)),
    };
  }
  assert.fail('woff2 fvar table has no wght axis');
  return null;
}

test('subset face: the embedded woff2 fvar wght axis spans 400–700 — the 700 instance is real, not faux-bold', () => {
  const wght = woff2FvarWght(fontCss);
  assert.equal(wght.min, 400, 'wght axis must start at 400');
  assert.equal(wght.default, 400, 'wght axis default must be 400');
  assert.equal(wght.max, 700, 'wght axis must reach 700 — the Bold instance the receipt requests');
});

// --- Font load: the QC modal loads the bundled Nastaliq face. ---

test('font load: ensureUrduFont is imported and called by the canvas generator (the modal no longer loads it)', () => {
  // Receipt-instructions move (2026-12-05): the modal no longer
  // renders Nastaliq anywhere, so openModal no longer calls
  // ensureUrduFont() — the canvas generator is now the sole loader
  // for this surface (it draws both Urdu boxes, and the image is also
  // rendered from Transactions > Recent receipts, where the modal
  // never opened). The face must still be loaded before the boxes
  // draw, or the raster canvas is permanently Naskh.
  assert.match(quickCollectSrc, /ensureUrduFont/, 'nav-quick-collect.js must reference ensureUrduFont');
  assert.match(
    quickCollectSrc,
    /from '\.\/nav-language\.js'/,
    'the import must come from nav-language.js'
  );
  const genStart = quickCollectSrc.indexOf('export async function generateReceiptImageBlob(');
  assert.ok(genStart >= 0, 'generateReceiptImageBlob missing');
  const genEnd = quickCollectSrc.indexOf('\n}\n', genStart);
  const genBody = quickCollectSrc.slice(genStart, genEnd === -1 ? undefined : genEnd);
  assert.ok(genBody.includes('ensureUrduFont()'), 'generateReceiptImageBlob must call ensureUrduFont() so the face is ready before the Urdu boxes draw');
  // Bold Nastaliq (2026-12-10, D8): the generator must AWAIT the
  // stylesheet load — a bare call races the @font-face parse and the
  // first share after a fresh install draws Naskh permanently.
  assert.ok(genBody.includes('await ensureUrduFont()'), 'generateReceiptImageBlob must await ensureUrduFont() before its document.fonts.load calls');
  const openStart = quickCollectSrc.indexOf('function openModal(');
  assert.ok(openStart >= 0, 'openModal missing');
  const openEnd = quickCollectSrc.indexOf('\n  function ', openStart + 1);
  const openBody = quickCollectSrc.slice(openStart, openEnd === -1 ? undefined : openEnd);
  assert.ok(!openBody.includes('ensureUrduFont()'), 'openModal must NOT call ensureUrduFont() any more (no modal surface renders Nastaliq)');
});

test('success scope: showStep toggles a qc-success-open class on the modal (the header/compact rules hang off it)', () => {
  assert.ok(quickCollectSrc.includes("modal.classList.toggle('qc-success-open', stepName === 'success')"), 'showStep must toggle qc-success-open on the modal');
});

// --- Nastaliq + gradient classes on the two Urdu elements. ---

test('message: the Urdu message is GONE from the modal — no applyPackageSuccessMessage, no Nastaliq toggle, no message element', () => {
  // Receipt-instructions move (2026-12-05): the Urdu package message
  // left the success modal entirely — it renders only on the canvas
  // receipt image (plan576 G9 pins it there, via the same
  // packageSuccessMessage function). The function, its call sites,
  // the <p> element and the Nastaliq toggle are all gone; the
  // package message must never be re-added to the modal.
  assert.ok(!quickCollectSrc.includes('function applyPackageSuccessMessage('), 'applyPackageSuccessMessage must be gone');
  assert.ok(!quickCollectSrc.includes('applyPackageSuccessMessage('), 'no call site of applyPackageSuccessMessage may remain');
  assert.ok(!quickCollectSrc.includes('quickCollectSuccessMessage'), 'no reference to the message element may remain in the modal JS');
  // Rule-shaped matches only: a stale comment in the sheet still
  // names the deleted rule (left in place, attached to the callout
  // rule it describes) — the rules themselves must be gone.
  assert.ok(!stylesSrc.includes('#quickCollectSuccessMessage.qc-urdu-nastaliq {'), 'Nastaliq message rule must be gone');
  assert.ok(!stylesSrc.includes('#quickCollectSuccessMessage {'), 'message rule must be gone');
  assert.ok(!stylesSrc.includes('#quickCollectSuccessMessage::after'), 'message ::after bar rule must be gone');
});

// Pattern-fake receipt for the card builders: Test Customer, pattern-fake
// receipt number, no real names or transaction ids.
const CARD_RECEIPT = {
  id: 'receipt-12',
  receiptNumber: 'RCPT-12-202611-01',
  amount: 1000,
  customerName: 'Test Customer',
  customerNumber: 12,
  date: '2026-11-08',
  method: 'Easypaisa',
  area: 'Sodaa',
  payableRemaining: 0,
  newTotalDues: 0,
};

test('terms: the ordinary QC receipt card carries NO terms block any more (moved to the image)', () => {
  // Receipt-instructions move (2026-12-05): the terms block left the
  // modal entirely — the ordinary card renders no receipt-urdu-notice
  // and no Urdu classes any more. The text renders only on the canvas
  // receipt image (plan576 G10), the printed receipt and the WhatsApp
  // draft (plan570/plan577 pins).
  const html = renderQuickCollectReceiptCardHtml(CARD_RECEIPT);
  assert.ok(!html.includes('receipt-urdu-notice'), 'ordinary card must not carry the terms block any more');
  assert.ok(!html.includes('qc-urdu-nastaliq') && !html.includes('qc-urdu-gradient'), 'ordinary card must not carry the Urdu classes any more');
});

const SPLIT_COMBINED = {
  splitGroupId: 'grp-1',
  customerId: '12',
  customerNumber: 12,
  customerName: 'Test Customer',
  customerNameUrdu: '',
  phone: '03012345678',
  area: 'Sodaa',
  month: '2026-11',
  date: '2026-11-08',
  package: '5 Mbps',
  legs: [
    { leg: 1, paymentId: 'pay-a', receiptNumber: 'RCPT-12-202611-01', method: 'Cash', amount: 500, transactionId: '', date: '2026-11-08', voided: false },
    { leg: 2, paymentId: 'pay-b', receiptNumber: 'RCPT-12-202611-02', method: 'Easypaisa', amount: 500, transactionId: 'TID-000001', date: '2026-11-08', voided: false },
  ],
  totalReceivedCents: 100000,
  totalReceived: 1000,
  balanceDueCents: 0,
  status: 'PAID',
};

test('terms: the split-tender receipt card carries NO terms block any more either', () => {
  // Receipt-instructions move (2026-12-05): same removal on the
  // split card — no terms block, no Urdu classes. The split's printed
  // sheet + WhatsApp draft keep the text (plan579/plan577 pins).
  const html = renderSplitReceiptCardHtml(SPLIT_COMBINED);
  assert.ok(!html.includes('receipt-urdu-notice'), 'split card must not carry the terms block any more');
  assert.ok(!html.includes('qc-urdu-nastaliq') && !html.includes('qc-urdu-gradient'), 'split card must not carry the Urdu classes any more');
});

test('shared helper untouched: receiptTermsNoteHtml still returns the bare notice (no QC call site adds the classes any more)', () => {
  // Receipt-instructions move (2026-12-05): the helper itself is
  // untouched — it still returns the bare notice, and still adds
  // neither class. What changed is the call sites: NO QC card adds
  // the classes any more (both card terms lines are gone), so the
  // helper's bare output is now what every remaining caller renders.
  const html = receiptTermsNoteHtml();
  assert.ok(html.startsWith('<div class="receipt-urdu-notice" dir="rtl" lang="ur">'), 'shared helper output must stay bare');
  assert.ok(!html.includes('qc-urdu-nastaliq'), 'shared helper must not add the Nastaliq class');
  assert.ok(!html.includes('qc-urdu-gradient'), 'shared helper must not add the gradient class');
  assert.ok(!termsSrc.includes('qc-urdu'), 'receipt-terms.js must not reference the QC classes');
});

test('global rule untouched: the shared .receipt-urdu-notice rule keeps its 12px/1.6 sizing (other surfaces unaffected)', () => {
  const start = stylesSrc.indexOf('.receipt-urdu-notice {');
  assert.ok(start >= 0, 'global .receipt-urdu-notice rule missing');
  const block = stylesSrc.slice(start, stylesSrc.indexOf('}', start));
  assert.ok(block.includes('margin: var(--space-4) 0'), 'global notice margin must stay 16px 0');
  assert.ok(block.includes('padding: var(--space-2-5) 14px'), 'global notice padding must stay 10px 14px');
  assert.ok(block.includes('font-size: 12px'), 'global notice font-size must stay 12px');
  assert.ok(block.includes('line-height: 1.6'), 'global notice line-height must stay 1.6');
  assert.ok(!block.includes('Noto Nastaliq Urdu'), 'global notice must not be re-fonted to Nastaliq');
});

// --- The Nastaliq + gradient rules themselves. ---

function extractRule(css, selectorWithBrace) {
  const start = css.indexOf(selectorWithBrace);
  assert.ok(start >= 0, `missing rule ${selectorWithBrace}`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

function extractBalanced(css, marker) {
  const start = css.indexOf(marker);
  assert.ok(start >= 0, `missing block ${marker}`);
  const open = css.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}') {
      depth--;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  assert.fail(`unbalanced block at ${marker}`);
  return '';
}

test('Nastaliq rule: GONE — no Nastaliq rule may remain for the message or the QC card terms', () => {
  // Receipt-instructions move (2026-12-05): the message + both card
  // terms blocks left the modal, so the grouped Nastaliq rule and
  // the 14px message rule are deleted. Nastaliq on the receipt now
  // lives only in the canvas font stack (plan576 pins the font names
  // in the fills) — no stylesheet rule may re-add it to the modal.
  // Rule-shaped matches only: a stale comment in the sheet still
  // names the deleted rule (left in place, attached to the callout
  // rule it describes).
  assert.ok(!stylesSrc.includes('#quickCollectSuccessMessage.qc-urdu-nastaliq,'), 'grouped Nastaliq rule must be gone');
  assert.ok(!stylesSrc.includes('.qc-receipt-card .receipt-urdu-notice.qc-urdu-nastaliq {'), 'terms Nastaliq rule must be gone');
  assert.ok(!stylesSrc.includes('#quickCollectSuccessMessage.qc-urdu-nastaliq {'), 'message 14px Nastaliq rule must be gone');
  assert.ok(!stylesSrc.includes('font-family: var(--font-urdu)'), 'no rule may set the Urdu font family in the sheet any more');
});

test('gradient rule: GONE — no gradient fallback, no @supports gradient, no flow keyframes', () => {
  // Receipt-instructions move (2026-12-05): the animated gradient
  // lived only on the message + card terms classes — both are gone,
  // so the fallback rule, the @supports block and the qc-urdu-flow
  // keyframes are deleted with them. The canvas boxes use solid
  // #4c1d95 text (plan576 pins the fill), never a gradient.
  assert.ok(!stylesSrc.includes('.qc-urdu-gradient {'), 'gradient fallback rule must be gone');
  assert.ok(!stylesSrc.includes('@keyframes qc-urdu-flow'), 'gradient keyframes must be gone');
  assert.ok(!stylesSrc.includes('qc-urdu-flow'), 'no reference to the gradient flow may remain');
  assert.ok(!stylesSrc.includes('background-clip: text'), 'no background-clip:text gradient may remain in the sheet');
});

test('reduced motion: the gradient line is gone; the tick still goes static', () => {
  // Receipt-instructions move (2026-12-05): the gradient is gone, so
  // the reduced-motion block no longer mentions it — but the tick
  // half stays (the tick still animates on the success screen).
  const polishStart = stylesSrc.indexOf('/* Polish 17');
  assert.ok(polishStart >= 0, 'Polish 17 CSS block missing');
  const polishCss = stylesSrc.slice(polishStart, stylesSrc.indexOf('/* End Polish 17', polishStart));
  const reduced = extractBalanced(polishCss, '@media (prefers-reduced-motion: reduce)');
  assert.ok(!reduced.includes('.qc-urdu-gradient'), 'reduced-motion block must not cover the gradient any more (gradient gone)');
  assert.ok(reduced.includes('.qc-check-draw, .qc-success-check'), 'reduced-motion block must still cover the tick');
  assert.ok(reduced.includes('animation: none'), 'reduced-motion must stop the tick animation');
});

// --- Scope guard: the gradient never touches amounts, labels, print or PNG. ---

test('scope: the gradient + Nastaliq classes appear NOWHERE — the modal carries no Urdu surfaces any more', () => {
  // Receipt-instructions move (2026-12-05): no call site adds the
  // classes any more (both card terms lines + the message toggle are
  // gone), so the class names must not occur in any of the five
  // files — the canvas draws its Urdu boxes with the font stack in
  // the generator, never with these classes. (The subset test above
  // still pins the font coverage for the canvas.)
  const qcCount = (quickCollectSrc.match(/qc-urdu-gradient/g) || []).length;
  assert.equal(qcCount, 0, `nav-quick-collect.js must mention qc-urdu-gradient zero times (both card terms call sites gone), found ${qcCount}`);
  const splitCount = (splitSrc.match(/qc-urdu-gradient/g) || []).length;
  assert.equal(splitCount, 0, `split-tender-collect.js must mention qc-urdu-gradient zero times (split-card terms call site gone), found ${splitCount}`);
  assert.equal((receiptSrc.match(/qc-urdu-gradient/g) || []).length, 0, 'receipt.js (thermal/A4/print) must never get the gradient');
  assert.equal((pngReceiptSrc.match(/qc-urdu-gradient/g) || []).length, 0, 'png-receipt.js (canvas) must never get the gradient');
  assert.equal((termsSrc.match(/qc-urdu-gradient/g) || []).length, 0, 'receipt-terms.js must never get the gradient');
  assert.equal((quickCollectSrc.match(/qc-urdu-nastaliq/g) || []).length, 0, 'nav-quick-collect.js must mention qc-urdu-nastaliq zero times');
  assert.equal((splitSrc.match(/qc-urdu-nastaliq/g) || []).length, 0, 'split-tender-collect.js must mention qc-urdu-nastaliq zero times');
  assert.equal((termsSrc.match(/qc-urdu-nastaliq/g) || []).length, 0, 'receipt-terms.js must never get the Nastaliq class');
});
