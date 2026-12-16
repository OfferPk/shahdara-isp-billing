// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
// CSS Phase 4 G16 — modal programme A (31-5 desktop height, 40-2 shell).
// 36-1 (vh before dvh) was already done in G12; pinned below so the
// pair cannot silently flip back.
//
// Measured on base 551461f3 (probe, real dialogs, 1024x600): billing
// and modal-dialog shells had no desktop width/border/radius/padding
// of their own, so UA defaults showed (border 3px, radius 0, padding
// 16px, near-full-width). Dialogs with their own shell rule (for
// example the 1040px correctness modal, the 880/960px report modals)
// must keep it: the shared shell therefore uses :where() so its
// specificity stays (0,0,1) and loses to every class rule.
// modal-dialog-lg was inert (all 14 are also dashboard-modal, capped
// at 680px); the lg rule beats that cap on width only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const styles = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function ruleBody(selector) {
  const at = styles.indexOf(selector + ' {');
  assert.notEqual(at, -1, 'missing rule ' + selector);
  const end = styles.indexOf('}', at);
  return styles.slice(at, end);
}

test('G16 31-5: bare dialog max-height vh fallback then dvh, overflow auto', () => {
  const body = ruleBody('\ndialog');
  const vh = body.indexOf('max-height: calc(100vh - 32px);');
  const dvh = body.indexOf('max-height: calc(100dvh - 32px);');
  assert.ok(vh !== -1 && dvh !== -1 && vh < dvh, body);
  assert.match(body, /overflow-y: auto;/);
});

test('G16 40-2: billing/modal-dialog shell via :where, 720 cap, no UA border', () => {
  const body = ruleBody('dialog:where(.billing-modal, .modal-dialog)');
  assert.match(body, /width: min\(720px, calc\(100vw - 32px\)\);/);
  assert.match(body, /border: 0;/);
  assert.match(body, /border-radius: var\(--radius-lg\);/);
  assert.match(body, /padding: var\(--space-5\);/);
  // A plain dialog.billing-modal shell would outrank own-width rules.
  assert.equal(styles.includes('\ndialog.billing-modal {\n  width:'), false);
});

test('G16 40-2: modal-dialog-lg beats the 680 dashboard cap on width only', () => {
  const body = ruleBody('dialog.modal-dialog-lg');
  assert.match(body, /width: min\(920px, calc\(100vw - 32px\)\);/);
  assert.match(body, /max-width: min\(920px, calc\(100vw - 32px\)\);/);
  assert.equal(/padding|border-radius/.test(body), false, body);
});

test('G16 census: dialog classes the shell serves stay as measured', () => {
  const dialogs = html.match(/<dialog[^>]*>/g) || [];
  assert.equal(dialogs.length, 256); // receipt-history dialog (2026-12-16)
  const count = (cls) => dialogs.filter((d) =>
    new RegExp('class="[^"]*\\b' + cls + '\\b').test(d)).length;
  assert.equal(count('billing-modal'), 85); // receipt-history dialog rides billing-modal
  assert.equal(count('modal-dialog-lg'), 14);
  // modal-dialog as a whole class token (modal-dialog-lg and
  // worklist-modal-dialog are different tokens, not counted here).
  const plain = dialogs.filter((d) => {
    const m = d.match(/class="([^"]+)"/);
    return m && m[1].split(/\s+/).includes('modal-dialog');
  }).length;
  assert.equal(plain, 8);
});

test('G16 36-1: phone shell keeps vh before dvh (done in G12, do not flip)', () => {
  const phone = styles.slice(styles.indexOf('@media (max-width: 640px)'));
  const vh = phone.indexOf('max-height: calc(100vh - 32px) !important;');
  const dvh = phone.indexOf('max-height: calc(100dvh - 32px) !important;');
  assert.ok(vh !== -1 && dvh !== -1 && vh < dvh);
});
