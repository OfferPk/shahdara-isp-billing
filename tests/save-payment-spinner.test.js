// Save Payment spinner overlay + instant double-tap lock (38th queue item,
// user spec 2026-12-06): the visual half of the Plan 437 guard — a frosted
// processing overlay with a 52px banking spinner + amount pill, the save
// button's label swap to a mini-spinner + "Saving...", and one paint-frame
// yield before the ledger write, in Quick Collect, Bulk Collect and the
// Add Payment form. The helper is tested directly with a minimal fake DOM;
// the three wirings are pinned by source text (the established
// CSS/contract style) — the harness measures the true computed layout at
// 360px and records the numbers in the PR body.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SAVE_OVERLAY_TITLE,
  SAVE_OVERLAY_SUBTITLE,
  SAVE_OVERLAY_SAVING_LABEL,
  paintYield,
  showSaveOverlay,
  hideSaveOverlay,
  swapSaveButtonToSaving,
  restoreSaveButtonLabel,
} from '../save-payment-overlay.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const qcSrc = read('nav-quick-collect.js');
const bulkSrc = read('bulk-collect.js');
const appSrc = read('app.js');
const stylesSrc = read('styles.css');
const helperSrc = read('save-payment-overlay.js');
const guardSrc = read('double-tap-save-guard.js');

// The appended overlay block in styles.css (everything from its header
// comment to the end of the file), so the no-new-hex / no-new-keyframes
// pins read only this item's rules, not the whole stylesheet.
const overlayCss = stylesSrc.slice(stylesSrc.indexOf('/* Save Payment spinner overlay (38th queue item'));

// --- A minimal fake DOM: enough of Element/Document for the helper ---
// createElement, appendChild, removeChild, remove, setAttribute,
// removeAttribute, textContent (which replaces children, like the real
// DOM), querySelector('.save-payment-overlay'), firstChild.
class FakeText {
  constructor(text) { this.textContent = text; this.parentNode = null; }
}
class FakeNode {
  constructor(tagName = 'div') {
    this.tagName = String(tagName).toUpperCase();
    this.className = '';
    this.children = [];
    this.parentNode = null;
    this.attributes = new Map();
  }
  get firstChild() { return this.children[0] ?? null; }
  get textContent() { return this.children.map(c => c.textContent).join(''); }
  set textContent(value) {
    this.children = [];
    if (value !== '' && value !== null && value !== undefined) this.children = [new FakeText(String(value))];
  }
  appendChild(child) { if (child) { child.parentNode = this; this.children.push(child); } return child; }
  removeChild(child) { const i = this.children.indexOf(child); if (i >= 0) this.children.splice(i, 1); return child; }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null; }
  removeAttribute(name) { this.attributes.delete(name); }
  querySelector(selector) {
    const wanted = String(selector).replace(/^\./, '');
    const walk = (node) => {
      if (!Array.isArray(node.children)) return null;
      for (const child of node.children) {
        if (String(child.className || '').split(/\s+/).includes(wanted)) return child;
        const found = walk(child);
        if (found) return found;
      }
      return null;
    };
    return walk(this);
  }
}
const fakeDocument = {
  createElement: (tag) => new FakeNode(tag),
  createTextNode: (text) => new FakeText(text),
};
const withFakeDocument = (fn) => {
  globalThis.document = fakeDocument;
  try { return fn(); } finally { delete globalThis.document; }
};
const countOverlays = (container) => {
  let count = 0;
  const walk = (node) => {
    if (!Array.isArray(node.children)) return;
    for (const child of node.children) {
      if (String(child.className || '').split(/\s+/).includes('save-payment-overlay')) count += 1;
      walk(child);
    }
  };
  walk(container);
  return count;
};

// --- The helper, directly ---

test('helper: the paint yield resolves at once without a page', async () => {
  // Node has no requestAnimationFrame: the yield is a resolved promise,
  // so a save still runs right after it in tests.
  assert.equal(typeof requestAnimationFrame, 'undefined');
  await paintYield();
});

test('helper: the overlay builds with spinner, title, amount pill and subtitle', () => {
  withFakeDocument(() => {
    const container = new FakeNode('dialog');
    const overlay = showSaveOverlay(container, { amountText: 'PKR 3,000' });
    assert.ok(overlay, 'overlay created');
    assert.equal(container.querySelector('.save-payment-overlay'), overlay);
    assert.equal(overlay.getAttribute('role'), 'status');
    const byClass = (name) => overlay.children.find(c => String(c.className || '').split(/\s+/).includes(name));
    assert.ok(byClass('save-payment-spinner'), '52px spinner present');
    assert.equal(byClass('save-payment-overlay-title').textContent, SAVE_OVERLAY_TITLE);
    assert.equal(byClass('save-payment-overlay-amount').textContent, 'PKR 3,000');
    assert.equal(byClass('save-payment-overlay-subtitle').textContent, SAVE_OVERLAY_SUBTITLE);
  });
});

test('helper: no amount pill when no amount is given', () => {
  withFakeDocument(() => {
    const container = new FakeNode('dialog');
    const overlay = showSaveOverlay(container, {});
    assert.ok(overlay);
    assert.equal(overlay.children.find(c => String(c.className || '').includes('save-payment-overlay-amount')), undefined);
  });
});

test('helper: showing again never stacks two overlays', () => {
  withFakeDocument(() => {
    const container = new FakeNode('dialog');
    showSaveOverlay(container, { amountText: 'PKR 3,000' });
    showSaveOverlay(container, { amountText: 'PKR 3,000' });
    assert.equal(countOverlays(container), 1, 'one overlay per container');
  });
});

test('helper: hide removes the overlay and is safe when none is showing', () => {
  withFakeDocument(() => {
    const container = new FakeNode('dialog');
    assert.doesNotThrow(() => hideSaveOverlay(container));
    showSaveOverlay(container, { amountText: 'PKR 3,000' });
    hideSaveOverlay(container);
    assert.equal(container.querySelector('.save-payment-overlay'), null);
    assert.doesNotThrow(() => hideSaveOverlay(container));
  });
});

test('helper: show and hide are no-ops without a page', () => {
  assert.equal(typeof document, 'undefined');
  const container = new FakeNode('dialog');
  assert.equal(showSaveOverlay(container, { amountText: 'PKR 3,000' }), null);
  assert.doesNotThrow(() => hideSaveOverlay(container));
  assert.doesNotThrow(() => hideSaveOverlay(null));
  assert.doesNotThrow(() => showSaveOverlay(null, {}));
});

test('helper: the button swaps to mini-spinner + Saving... and restores its label', () => {
  withFakeDocument(() => {
    const button = new FakeNode('button');
    button.textContent = '✓ Save Payment';
    swapSaveButtonToSaving(button);
    assert.match(button.textContent, /Saving\.\.\./);
    assert.ok(button.children.find(c => String(c.className || '').includes('save-button-mini-spinner')), 'mini spinner present');
    assert.equal(button.getAttribute('aria-busy'), 'true');
    restoreSaveButtonLabel(button);
    assert.equal(button.textContent, '✓ Save Payment');
    assert.equal(button.getAttribute('aria-busy'), null);
  });
});

test('helper: restore with an explicit text wins over the saved label', () => {
  withFakeDocument(() => {
    const button = new FakeNode('button');
    button.textContent = '✓ Save Payment';
    swapSaveButtonToSaving(button);
    restoreSaveButtonLabel(button, '✓ Save Payment (PKR 3,000)');
    assert.equal(button.textContent, '✓ Save Payment (PKR 3,000)');
  });
});

test('helper: a second swap is a no-op, so the original label survives', () => {
  withFakeDocument(() => {
    const button = new FakeNode('button');
    button.textContent = '✓ Save Payment';
    swapSaveButtonToSaving(button);
    swapSaveButtonToSaving(button);
    restoreSaveButtonLabel(button);
    assert.equal(button.textContent, '✓ Save Payment', 'the saved label was the resting one, never "Saving..."');
  });
});

test('helper: restore on a never-swapped button leaves it alone', () => {
  withFakeDocument(() => {
    const button = new FakeNode('button');
    button.textContent = '✓ Save Payment';
    restoreSaveButtonLabel(button);
    restoreSaveButtonLabel(button, '✓ Save Payment (PKR 3,000)');
    assert.equal(button.textContent, '✓ Save Payment');
  });
});

test('helper: the swap still swaps the label text without a page', () => {
  assert.equal(typeof document, 'undefined');
  const button = new FakeNode('button');
  button.textContent = '✓ Save Payment';
  swapSaveButtonToSaving(button);
  assert.equal(button.textContent, SAVE_OVERLAY_SAVING_LABEL);
  restoreSaveButtonLabel(button);
  assert.equal(button.textContent, '✓ Save Payment');
});

test('helper: the module is self-contained — no imports, no storage, no clock', () => {
  assert.equal(helperSrc.includes('localStorage'), false);
  assert.equal(helperSrc.includes('sessionStorage'), false);
  assert.equal(helperSrc.includes('fetch('), false);
  assert.equal(helperSrc.includes('new Date('), false);
  assert.equal(helperSrc.includes('Date.now('), false);
  assert.doesNotMatch(helperSrc, /^import /m, 'no imports at all');
});

// --- Quick Collect wiring ---

test('QC: the submit handler is async and yields before either ledger write', () => {
  assert.ok(qcSrc.includes("paymentForm?.addEventListener('submit', async (e) => {"), 'submit handler is async');
  const confirmAt = qcSrc.indexOf('saveConfirmationArmedKey = null;');
  assert.ok(confirmAt > 0, 'confirm key cleared before the save');
  const saveAt = qcSrc.indexOf('executeQuickCollection(state, {', confirmAt);
  const splitAt = qcSrc.indexOf('executeSplitTenderCollection(state, {', confirmAt);
  assert.ok(saveAt > confirmAt && splitAt > confirmAt, 'both save paths follow the confirm check');
  const beforeSave = qcSrc.slice(confirmAt, saveAt);
  assert.ok(beforeSave.includes('showSaveOverlay(modal, { amountText: formatPKR('), 'overlay shown before the save');
  assert.ok(beforeSave.includes('await paintYield();'), 'one paint frame yielded before the save');
  assert.ok(beforeSave.indexOf('await paintYield();') < beforeSave.indexOf('executeSplitTenderCollection(state, {'), 'yield before the split save too');
});

test('QC: the arm disables four buttons and swaps three labels (Review keeps its label)', () => {
  const armAt = qcSrc.indexOf('doubleTapSaveGuardTryStart(saveGuard, saveGuardKey)');
  const region = qcSrc.slice(armAt, armAt + 1200);
  assert.ok(region.includes('doubleTapSaveGuardSetDisabled(quickCollectConfirmBtn, true)'));
  assert.ok(region.includes('doubleTapSaveGuardSetDisabled(confirmSaveBtn, true)'));
  assert.ok(region.includes('doubleTapSaveGuardSetDisabled(directSaveBtn, true)'));
  assert.ok(region.includes('doubleTapSaveGuardSetDisabled(oneScreenSaveButton(), true)'), 'the one-screen button joins the disable set (D9)');
  assert.ok(region.includes('swapSaveButtonToSaving(directSaveBtn);'));
  assert.ok(region.includes('swapSaveButtonToSaving(confirmSaveBtn);'));
  assert.ok(region.includes('swapSaveButtonToSaving(oneScreenSaveButton());'));
  assert.equal(qcSrc.includes('swapSaveButtonToSaving(quickCollectConfirmBtn)'), false, 'the Review button never swaps (D7)');
});

test('QC: the finally hides the overlay and restores the labels', () => {
  const submitAt = qcSrc.indexOf("paymentForm?.addEventListener('submit'");
  const finallyAt = qcSrc.indexOf('} finally {', submitAt);
  const region = qcSrc.slice(finallyAt, finallyAt + 1100);
  assert.ok(region.includes('if (!saveGuardHeldForDialog)'));
  assert.ok(region.includes('doubleTapSaveGuardFinish(saveGuard)'));
  assert.ok(region.includes('doubleTapSaveGuardSetDisabled(oneScreenSaveButton(), false)'));
  assert.ok(region.includes('hideSaveOverlay(modal);'), 'overlay hides on every exit');
  assert.ok(region.includes('restoreQuickCollectSaveLabels();'), 'resting labels come back');
});

test('QC: the duplicate-prompt answers restore the labels (the overlay was never shown there)', () => {
  const tidAt = qcSrc.indexOf('ask.then(ok => {');
  assert.ok(qcSrc.slice(tidAt, tidAt + 1400).includes('restoreQuickCollectSaveLabels();'), 'TID prompt answer restores the labels');
  const dupAt = qcSrc.indexOf('askDuplicatePayment(recentDuplicate, formatPKR).then(');
  assert.ok(qcSrc.slice(dupAt, dupAt + 1400).includes('restoreQuickCollectSaveLabels();'), 'recent-duplicate prompt answer restores the labels');
});

test('QC: closing the sheet can never leave a swapped label or a stuck overlay', () => {
  const closeAt = qcSrc.indexOf('function handleDialogClosed()');
  const region = qcSrc.slice(closeAt, closeAt + 2600);
  assert.ok(region.includes('doubleTapSaveGuardSetDisabled(oneScreenSaveButton(), false)'));
  assert.ok(region.includes('hideSaveOverlay(modal);'));
  assert.ok(region.includes('restoreQuickCollectSaveLabels();'));
});

test('QC: the share-image generation gets the overlay too (D5 — the save never generated the image)', () => {
  const genAt = qcSrc.indexOf('const blob = await generateReceiptImageBlob(imageReceipt);');
  assert.ok(genAt > 0, 'share-image generation found');
  const before = qcSrc.slice(genAt - 900, genAt);
  assert.ok(before.includes("showSaveOverlay(modal, { amountText:"), 'overlay shown around the generation');
  assert.ok(before.includes('await paintYield();'), 'one paint frame yielded before the generation');
  assert.ok(before.includes("title: 'Preparing Receipt...'"), 'the share overlay names the receipt, not the save');
  const catchAt = qcSrc.indexOf("onToast(t('qc_toast_share_failed'", genAt);
  const after = qcSrc.slice(catchAt, catchAt + 400);
  assert.ok(after.includes('} finally {'), 'the share handler has a finally');
  assert.ok(after.includes('hideSaveOverlay(modal);'), 'the share overlay hides on every exit');
});

// --- Bulk Collect wiring ---

test('Bulk: Bulk arms its own guard, and the save has a finally', () => {
  assert.ok(bulkSrc.includes('const bulkSaveGuard = createDoubleTapSaveGuard();'), 'module-local guard (never shared with QC)');
  assert.ok(bulkSrc.includes('doubleTapSaveGuardTryStart(bulkSaveGuard, bulkSaveKey)'), 'guard armed at the top of the click handler');
  assert.ok(bulkSrc.includes('doubleTapSaveGuardSetDisabled(saveBtn, true);'), 'button disabled at the arm');
  assert.ok(bulkSrc.includes('swapSaveButtonToSaving(saveBtn);'), 'label swapped at the arm');
  assert.ok(bulkSrc.includes('showSaveOverlay(modal, { amountText: pkr('), 'overlay shown with the batch total');
  assert.ok(bulkSrc.includes('await paintYield();'), 'one paint frame yielded before the commit');
  const clickAt = bulkSrc.indexOf("saveBtn.addEventListener('click', async () => {");
  assert.ok(clickAt > 0, 'click handler is async');
  const finallyAt = bulkSrc.indexOf('} finally {', clickAt);
  const region = bulkSrc.slice(finallyAt, finallyAt + 700);
  assert.ok(region.includes('hideSaveOverlay(modal);'), 'overlay hides on every exit');
  assert.ok(region.includes('doubleTapSaveGuardFinish(bulkSaveGuard);'), 'guard clears on every exit');
  assert.ok(region.includes('if (!saved) {'), 'label restore is error-path only');
  assert.ok(region.includes('restoreSaveButtonLabel(saveBtn);'), 'the dynamic label comes back on error (D11)');
});

test('Bulk: the error path never hardcodes the resting label', () => {
  assert.equal(bulkSrc.includes("saveBtn.textContent = 'Save payments'"), false, 'the count/total label is restored from the saved text, never hardcoded');
});

// --- Add Payment wiring ---

test('Add Payment: the overlay shows after the pre-checks and hides in the finally', () => {
  const disableAt = appSrc.indexOf("if (submitBtn) { submitBtn.disabled = true; submitBtn.setAttribute('aria-busy', 'true'); }");
  assert.ok(disableAt > 0, 'disable point found');
  const writeAt = appSrc.indexOf('state = addPayment(state, customerId, payMonth,', disableAt);
  assert.ok(writeAt > disableAt, 'the write follows the disable');
  const beforeWrite = appSrc.slice(disableAt, writeAt);
  assert.ok(beforeWrite.includes('swapSaveButtonToSaving(submitBtn);'), 'label swapped at the disable');
  assert.ok(beforeWrite.includes('showSaveOverlay(form, { amountText:'), 'overlay shown over the form, after the pre-checks');
  assert.ok(beforeWrite.includes('await paintYield();'), 'one paint frame yielded before the write');
  const finallyAt = appSrc.indexOf('doubleTapSaveGuardFinish(profilePaymentSaveGuard); if (submitBtn', disableAt);
  const region = appSrc.slice(finallyAt, finallyAt + 700);
  assert.ok(region.includes('hideSaveOverlay(form);'), 'overlay hides on every exit');
  assert.ok(region.includes("restoreSaveButtonLabel(submitBtn, t('prof_hist_pay_submit'))"), 'the label restores from the i18n value (D7)');
});

// --- The shared CSS ---

test('CSS: the overlay rule carries the spec frosted values and the token colours', () => {
  assert.ok(overlayCss.length > 0, 'overlay block found');
  assert.ok(overlayCss.includes('.save-payment-overlay{position:absolute;inset:0;z-index:50;'), 'absolute, full-bleed, above the form');
  assert.ok(overlayCss.includes('background:rgba(255,255,255,0.92);backdrop-filter:blur(4px)'), 'frosted white, 4px blur');
  assert.ok(overlayCss.includes('[data-theme="dark"] .save-payment-overlay{background:rgba(20,36,31,0.92)}'), 'dark value required (D6)');
  assert.ok(overlayCss.includes('.save-payment-spinner{width:52px;height:52px;'), '52px spinner');
  assert.ok(overlayCss.includes('border:4px solid var(--color-success-bg);border-top-color:var(--color-success);'), 'token colours, never literals');
  assert.ok(overlayCss.includes('animation:pullSpin .75s linear infinite'), 'the pullSpin keyframe is reused (D3)');
  assert.ok(overlayCss.includes('.save-payment-overlay-amount{'), 'amount pill rule present');
  assert.ok(overlayCss.includes('background:var(--color-success-bg);color:var(--color-success);'), 'pill in the token colours');
  assert.ok(overlayCss.includes('.save-button-mini-spinner{'), 'mini-spinner rule present');
});

test('CSS: no new keyframes, no new hex, no pointer-events rule in the overlay block', () => {
  // The pins read the rules only: the why-comments above them name
  // @keyframes and pointer-events in prose, so comments are stripped.
  const rules = overlayCss.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(rules, /@keyframes\s+[A-Za-z0-9_-]+\s*\{/, 'the spec 0.8s spin keyframe was not added (D3)');
  assert.doesNotMatch(rules, /#[0-9a-fA-F]{3,8}\b/, 'no hex literal in the new rules');
  assert.equal(rules.includes('pointer-events'), false, 'disabled = true is the lock; pointer-events is redundant (D8)');
  assert.ok(overlayCss.includes('.payment-form{position:relative}'), 'the form card is the overlay positioning context (D12)');
});

test('CSS: the guard module is untouched and no new element id exists', () => {
  assert.equal(guardSrc.includes('save-payment-overlay'), false, 'double-tap-save-guard.js unchanged by this item');
  assert.equal(guardSrc.includes('Save Payment'), false);
});
