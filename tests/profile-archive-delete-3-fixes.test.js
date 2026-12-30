// Profile Archive | Delete + 2 clip fixes (user decision 2026-12-06,
// "BIG WHALE", screenshots 1:42 PM + 1:43 PM).
//
// (1) Delete moves back into the header action group beside Archive
//     (reversing the 2026-11-22 Info-tab move): Archive | Delete share
//     a 50/50 row at ≤620px (Unarchive | Delete when archived).
// (2) The '✓ All Dues Cleared' badge clips its final 'd' (14px at
//     360px, probe-measured) — the label shortens to '✓ Dues Cleared',
//     which fits at 14px with room. No font-size change.
// (3) The 'Complaints' tab truncates (16px clip at 13px) — the
//     ≤620px fit rule now carries 12px + flex:1 1 auto, so the tabs
//     take content-based widths and Complaints fits with counts
//     (clip 0, probe-measured). Desktop keeps the 13px equal-share
//     model. This reverses Sharafat-100 D5 at ≤620px only.
//
// Source-level pins (like the neighbour tests) + a rendered probe
// re-run. No live customer data — source text only.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const lang = readFileSync(new URL('../nav-language.js', import.meta.url), 'utf8');

// The ≤620px profile block (the block opening with .detail-head).
function block620() {
  const at = styles.indexOf('@media(max-width:620px){.detail-head{margin-bottom:0}');
  assert.ok(at >= 0, '≤620px profile block exists');
  return styles.slice(at, styles.indexOf('\n', at));
}

// The Sharafat 100 ≤620px tab-fit rule block.
function fitRuleBlock() {
  const marker = styles.indexOf('Sharafat 100 (D3/D6)');
  assert.ok(marker >= 0, 'the Sharafat 100 fit rule must be present');
  const media = styles.indexOf('@media (max-width: 620px) {', marker);
  assert.ok(media >= 0, 'the fit rule must live in its own ≤620px media block');
  let depth = 0;
  let i = styles.indexOf('{', media);
  for (; i < styles.length; i += 1) {
    if (styles[i] === '{') depth += 1;
    else if (styles[i] === '}') { depth -= 1; if (depth === 0) break; }
  }
  return styles.slice(media, i + 1);
}

test('Archive | Delete: exactly one Delete button, static in index.html beside Archive — app.js renders none', () => {
  assert.strictEqual((index.match(/id="deleteCustomerButton"/g) || []).length, 1, 'exactly one Delete control, in the static markup');
  assert.ok(!app.includes('id="deleteCustomerButton"'), 'app.js renders no Delete button');
  assert.ok(!app.includes('class="profile-delete-row"'), 'the rendered delete row is gone from app.js');
  const groupAt = index.indexOf('class="profile-action-group"');
  const archiveAt = index.indexOf('id="archiveCustomerButton"', groupAt);
  const deleteAt = index.indexOf('id="deleteCustomerButton"', groupAt);
  const detailsAt = index.indexOf('id="profileMoreActionsDetails"', groupAt);
  assert.ok(deleteAt > archiveAt && deleteAt < detailsAt, 'Delete sits beside Archive in the header action group, ahead of More actions');
  const tag = index.match(/<button[^>]*id="deleteCustomerButton"[^>]*>/);
  assert.ok(tag, 'Delete button tag exists');
  assert.ok(tag[0].includes('profile-delete-btn'), 'Delete reuses the existing .profile-delete-btn class');
  // The icon + label live on inner spans (the Archive pattern) — the
  // button tag itself closes before them.
  const btnHtml = index.slice(index.indexOf('id="deleteCustomerButton"'), index.indexOf('</button>', index.indexOf('id="deleteCustomerButton"')));
  // Global delete-icon sweep (2026-12-10, D3): the 🗑️ emoji wins over
  // the profile Trash2 SVG — the span is replaced, not duplicated.
  assert.ok(btnHtml.includes('<span class="del-emoji" aria-hidden="true">🗑️</span>'), 'Delete carries the 🗑️ del-emoji span');
  assert.ok(!btnHtml.includes('data-ds-icon="Trash2"'), 'the profile Trash2 SVG is gone (replaced, not duplicated)');
  assert.ok(btnHtml.includes('data-i18n="prof_action_delete"'), 'Delete label is the existing key, not a hardcoded string');
});

test('Archive | Delete: the moved button has a direct load-time listener — no delegation, and the safety guard is untouched', () => {
  assert.ok(app.includes("$('#deleteCustomerButton').addEventListener('click'"), 'Delete gets a direct load-time listener like Archive');
  assert.ok(!app.includes("event.target.closest('#deleteCustomerButton')"), 'the old #customerProfileView delegation is gone');
  const at = app.indexOf("$('#deleteCustomerButton').addEventListener('click'");
  const body = app.slice(at, app.indexOf('\n});', at));
  assert.ok(body.includes('requestDeleteCustomer(customer)'), 'the listener routes to the shared delete routine');
  assert.ok(body.includes('selectedCustomer()'), 'the listener resolves the selected record like Archive does');
  // The modal IS the guard (D2): centred dialog + snapshot + purge +
  // 5s Undo + owner-only gate — all untouched by this item.
  assert.ok(app.includes('function requestDeleteCustomer(customer)'), 'the shared delete routine still exists');
  assert.ok(app.includes('function openProfileDeleteConfirmSheet'), 'the confirm sheet still exists');
  assert.ok(app.includes('snapshotBeforeDestructiveAction()'), 'the safety snapshot still runs before deleting');
  assert.ok(app.includes("actionLabel:'Undo'"), 'the 5-second Undo window still exists');
});

test('Archive | Delete: the pair shares one 50/50 row at ≤620px — neither button spans, and the archived state pairs Unarchive | Delete', () => {
  const block = block620();
  assert.ok(block.includes('.profile-action-group{grid-template-columns:repeat(2,minmax(0,1fr))'), 'the ≤620px grid stays 2-column');
  assert.ok(!block.includes('#archiveCustomerButton{grid-column:1/-1}'), 'Archive no longer spans the row');
  assert.ok(!block.includes('#unarchiveCustomerButton{grid-column:1/-1}'), 'Unarchive no longer spans the row');
  assert.ok(!block.includes('#deleteCustomerButton{grid-column'), 'Delete takes no span — it shares its row half-and-half');
  // DOM order (Archive, Unarchive [hidden unless archived], Delete):
  // active reads Archive | Delete; archived reads Unarchive | Delete.
  const groupAt = index.indexOf('class="profile-action-group"');
  const archiveAt = index.indexOf('id="archiveCustomerButton"', groupAt);
  const unarchiveAt = index.indexOf('id="unarchiveCustomerButton"', groupAt);
  const deleteAt = index.indexOf('id="deleteCustomerButton"', groupAt);
  assert.ok(archiveAt < unarchiveAt && unarchiveAt < deleteAt, 'DOM order is Archive, Unarchive, Delete — the hidden twin swaps in place');
  assert.ok(app.includes("$('#archiveCustomerButton').hidden = isArchivedCustomer(customer)"), 'Archive still hides on an archived profile');
  assert.ok(app.includes("$('#unarchiveCustomerButton').hidden = !isArchivedCustomer(customer)"), 'Unarchive still shows on an archived profile');
});

test('All Dues Cleared clip (D3): the short label fits — value change on the existing key, no new key, no font-size change', () => {
  assert.ok(lang.includes("prof_action_dues_cleared: '✓ Dues Cleared'"), 'EN label shortens to Dues Cleared (probe: clip 0 at 14px, vs 14px clip for the full label)');
  assert.ok(lang.includes("prof_action_dues_cleared: '✓ بقایا صاف'"), 'UR label shortens to match');
  assert.strictEqual((lang.match(/prof_action_dues_cleared:/g) || []).length, 2, 'the key appears exactly twice (EN + UR) — a value change, not a new key');
  // The fix is the label, not a size change: no scoped font rule on
  // the cleared state, and the button keeps its 14px !important rule.
  assert.ok(!styles.includes('.clear-dues-cleared{font-size'), 'no font-size rule is scoped to the cleared state');
});

test('Complaints tab (D4): the ≤620px fit rule carries 12px + content-based widths — desktop keeps the 13px equal-share model', () => {
  const fit = fitRuleBlock();
  assert.ok(fit.includes('font-size:12px'), 'the fit rule carries 12px at ≤620px');
  assert.ok(fit.includes('flex:1 1 auto'), 'the fit rule carries content-based widths');
  assert.ok(fit.includes('text-overflow:ellipsis'), 'the ellipsis stays as the safety net for longer labels');
  // Desktop is untouched: the base rule still reads 13px via
  // --text-tab with equal flex shares.
  const base = styles.slice(styles.indexOf('.profile-tabs .profile-tab-button{flex:1 1 0;'));
  assert.ok(base.startsWith('.profile-tabs .profile-tab-button{flex:1 1 0;font-size:var(--text-tab)}'), 'the base rule keeps 13px equal shares for desktop');
});

test('Archive | Delete: no new hex, no new element id — the dead .profile-delete-row rule is deliberately kept', () => {
  // The changed rules carry no hex: the fit-rule button declaration
  // and the span removals add nothing, and the short label is text.
  const fit = fitRuleBlock();
  const btnRule = fit.slice(fit.indexOf('.profile-tabs .profile-tab-button{'), fit.indexOf('}', fit.indexOf('.profile-tabs .profile-tab-button{')));
  assert.ok(!btnRule.includes('#'), 'the new fit-rule declaration carries no hex colour');
  // The .profile-delete-row CSS rule is now dead (no markup renders
  // it) but is deliberately KEPT: polish24:140 pins its presence in
  // styles.css, and removing it would churn eight pin files for zero
  // user-visible gain. Revisit in the orphaned-CSS cleanup (Phase 3).
  assert.ok(styles.includes('.profile-delete-row'), 'the dead delete-row rule is kept (pinned by polish24:140)');
});
