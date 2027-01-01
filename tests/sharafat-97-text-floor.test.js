// Slot6 IPTV re-audit re-pin: dashboard-iptv.js .iptv-sub inline style moved 393 -> 445 (helper expansion), size stays 11px floor.
// G45q: vfl fault badge and splitter date inline rows are gone —
// they ride nav.css classes at the 12px floor token.
// G45p: optical/attenuator badge, van category/badge and cleaver
// meta/loss inline rows are gone — they ride nav.css classes at
// the 12px floor token.
// G45o: the three connector-cleaning audit inline rows are gone —
// meta/badge/risk now ride nav.css classes at the 12px floor token.
// G45j: dashboard meta/badge inline rows migrated to dashboard.css .dash-meta (12px floor).
// G45l: the three audit Inspect-button inline rows are gone — the
// label now rides .nav-audit-inspect at the 12px floor token.
// G45d: aerial/mpo inline rows migrated to nav.css classes (12px floor).
// G35f: seven more styles label STAY rows (dt/lbl) raised to the floor.
// G35e: nine styles label STAY rows raised to the 12px floor.
// G35d re-pin: exact spacing/radius in token form (value-identical); labels at the 12px floor.
// Sharafat 97 — content text floor 11px.
//
// Port of the implementer's repro (~/workspace/.sharafat97-scratch/repro.mjs):
// one test() per classified row, so a failure names the site. 294 tests:
// 209 RAISE (166 CSS + 43 JS) + 1 RAISE10 + 56 DEAD + 23 STAY + 1 whole-file
// sweep + 2 C-guards + 1 kbd-absent guard + 1 DS-0 badge guard.
//
// Profile Info-tab redesign (user decision 2026-11-22) — the
// .profile-tab-number RAISE row is REMOVED with its rule: the number
// spans are gone, so there is no 10px site left to raise.
//
// SPEC CORRECTION (prep §0, parent-verified): the spec's §97 names five
// selectors as evidence. Three already render 12px via later rules and were
// NEVER defects — .month-status, .customer-number-line and .report-status
// (styles.css second pass, badge group :289 / :287). Only .incident-count
// (9px) is a real defect among the named five; .eyebrow (10px) is the exempt
// eyebrow. Do NOT claim the three as fixes; the real fix set is the 211 RAISE
// rows below.
//
// SCOPE CORRECTION FOUND AT IMPLEMENTATION (prep §2e was wrong on 8 rows):
// the 8 JS rows below are PRINT templates, not screen text, and are EXCLUDED
// per the parent decision D4 (print is a separate item). They stay 10px/9px:
//  - dashboard-top-defaulters.js:701/:702/:705 — inside
//    generateTopDefaultersPrintHtml (:636, "Formal A4 Report"); the screen
//    table (:981) uses .badge / .unpaid-month-tag classes, not these styles.
//  - dashboard-pnl.js:822/:827/:832/:837 — inside generatePnlPrintHtml
//    (:687, format 'a4'/'80mm'), called only from the Print buttons.
//  - dashboard-collection-target.js:634 — the 9px footer inside the POS slip
//    branch of generateCollectionTargetReportHtml (:596), printed via
//    window.open + document.write from the Print buttons.
// The repro still fails on those 8 lines by design (its data predates this
// correction); this test file is authoritative for the in-scope set.
//
// DS-0 EXCEPTION (found by the full gate, not the prep sweep — the prep's
// pin sweep searched font-size: assertions only and missed this font:
// shorthand pin): .bottom-nav-badge stays 10px. ds0-design-system.test.js
// pins it verbatim — 'badge text must be 10px on an 18px line' — because the
// badge is a deliberate DS-0 18px pill docked to a 22px icon. Raising it to
// 11px would rewrite a blessed design-system proportion, not preserve intent,
// so the badge is EXCLUDED from the floor (like the user-specified 32px close
// in 96) and guarded below. The parent may override DS-0; until then it stays.
//
// The kbd C-guard from the repro is NOT ported: the .command-palette-trigger
// kbd rule was deleted by Sharafat 96 and does not exist on this base. The
// guard below asserts the whole rule set is absent instead (same as 96 D4).
//
// RENDERED-SIZE MODEL: sizes are resolved as EFFECTIVE sizes (last applicable
// rule for the selector in the row's media; selector lists count, :where()
// has specificity 0 and never wins). A declaration that never renders is a
// DEAD row — do not touch it (plan-d-mobile.test.js:324 pins the dead
// .service-choice 10px string verbatim). Fixture data: none — pure
// CSS/JS-source assertions, no names or numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { TRANSLATIONS } from '../nav-language.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

function parseCss(rawText, baseOff = 0) {
  const text = rawText.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  const rules = [];
  const n = text.length;
  let i = 0;
  const stack = [];
  while (i < n) {
    const j = text.indexOf('{', i);
    const k = text.indexOf('}', i);
    if (j === -1 && k === -1) break;
    if (k !== -1 && (j === -1 || k < j)) {
      if (stack.length) stack.pop();
      i = k + 1;
      continue;
    }
    const sel = text.slice(i, j).trim();
    const line = text.slice(0, i).split('\n').length;
    let depth = 1;
    let p = j + 1;
    while (p < n && depth > 0) {
      if (text[p] === '{') depth += 1;
      else if (text[p] === '}') depth -= 1;
      p += 1;
    }
    const body = text.slice(j + 1, p - 1);
    if (sel.startsWith('@layer')) {
      // G09: the shared-layer wrapper is transparent here —
      // its rules keep their own media context, unchanged.
      for (const r of parseCss(body, baseOff + j + 1)) {
        rules.push({ ...r, line: line + r.line - 1 });
      }
    } else if (sel.startsWith('@media') || sel.startsWith('@supports')) {
      stack.push(sel);
      for (const r of parseCss(body, baseOff + j + 1)) {
        rules.push({ ...r, line: line + r.line - 1, media: [...stack, ...r.media].join(' | ') });
      }
      stack.pop();
    } else if (!sel.startsWith('@')) {
      rules.push({ selector: sel, body, line, media: stack.join(' | ') });
    }
    i = p;
  }
  return rules;
}

function fontSizes(body) {
  const out = [];
  for (const m of body.matchAll(/font-size\s*:\s*([\d.]+)(px|rem)/g)) {
    out.push({ value: parseFloat(m[1]), unit: m[2] });
  }
  for (const m of body.matchAll(/font\s*:\s*[^;{}]*?\b([\d.]+)(px|rem)\b/g)) {
    out.push({ value: parseFloat(m[1]), unit: m[2] });
  }
  // G22e: .ds-status base sets font-size via var(--text-xs) (12px in
  // tokens.css); migrated badges (register-advance) carry no literal
  // size any more, so resolve that one token or the floor check sees
  // no size at all.
  // G35c: dashboard label floors now resolve through text tokens in
  // both font-size and font shorthand; resolve the scale tokens.
  for (const [token, px] of [['--text-xs', 12], ['--text-sm', 14], ['--text-md', 16], ['--text-table-head', 11]]) {
    if (new RegExp(`font(?:-size)?\\s*:[^;{}]*var\\(${token}\\)`).test(body)) {
      out.push({ value: px, unit: 'px' });
    }
  }
  return out;
}

const cssCache = {};
function cssRules(file) {
  if (!cssCache[file]) cssCache[file] = parseCss(read(file));
  return cssCache[file];
}

const normM = (m) => (m || '').replace(/\s+/g, '');
function mediaApplies(ruleMedia, rowMedia) {
  const rm = normM(ruleMedia);
  const qm = normM(rowMedia);
  if (!rm) return true;
  if (!qm) return false;
  if (rm === qm) return true;
  if (qm.includes('620') && rm.includes('700')) return true;
  return false;
}

function effectiveSize(file, selector, rowMedia) {
  const all = cssRules(file).filter((r) => mediaApplies(r.media, rowMedia || ''));
  let best = null;
  for (const r of all) {
    if (r.selector.includes(':where(')) continue;
    const comps = r.selector.split(',').map((c) => c.trim());
    if (!comps.includes(selector) && r.selector !== selector) continue;
    const sz = fontSizes(r.body);
    if (sz.length) best = { ...sz[sz.length - 1], line: r.line };
  }
  return best;
}

// Hisaab H3 re-pin (why-comment): the three new dashboard-pnl.js exports
// (calculateLifetimePnl + formatHisaabDuration + formatHisaabDate) added
// 116 lines after calculatePnlAnalytics, so the five dashboard-pnl.js
// inline-style pins below moved +116 (1059→1175, 1099→1215, 1101→1217,
// 1102→1218, 1106→1222). The pinned sizes are unchanged (all 11px).
// Hisaab H5 re-pin (why-comment): formatHisaabDuration gained a labels
// param (JSDoc +9, destructure +4 = +13 lines), so the same five pins
// moved +13 (1175→1188, 1215→1228, 1217→1230, 1218→1231, 1222→1235).
// The pinned sizes are unchanged (all 11px).
// Business-counter re-pin (why-comment): the counter/averages/milestones
// block (BUSINESS_START_DATE + countBusinessDays + calculateHisaabAverages
// + ACHIEVEMENT_MILESTONES + checkAchievements) added 97 lines before
// formatHisaabDuration, so the same five pins moved +97 (1188→1285,
// 1228→1325, 1230→1327, 1231→1328, 1235→1332). The pinned sizes are
// unchanged (all 11px).
// Reports Closing polish re-pin (why-comment): the new exported
// formatSavedAt (27 lines, JSDoc included) sits next to
// formatHisaabDate, so the same five pins moved +27 (1285→1312,
// 1325→1352, 1327→1354, 1328→1355, 1332→1359). The pinned sizes are
// unchanged (all 10px inline styles).
// BFD/BGP/BOTDA re-pin (why-comment): strict-guard helper block in
// dashboard-bgp.js moved the .bgp-sub 11px site 388->446. Size unchanged.
// OTDR trace re-pin (why-comment): helper/guard block in nav-otdr-trace.js
// moved the same .otdr-t-label 11px site 418->466. Pinned size unchanged.
// OTDR trace re-audit re-pin (why-comment): fullwidth/compound-placeholder/
// tatweel/getter/canonical guard block moved the same site 466->501.
// Pinned size unchanged (11px).
// Dues mom-growth re-pin (why-comment): strict month/money/date guard
// helpers in dashboard-mom-growth.js moved the ACTIVE current-month
// tag 11px site 851->905 (+54). Pinned size unchanged.
// Dues collection re-pin (why-comment): identity/flag/row guards in
// dashboard-area-collections.js moved the parent-area and active-count
// 11px sub-lines 1015->1056 and 1019->1060 (+41). Pinned size unchanged.
// Batch32 re-pin (why-comment): closing canonical method block moved
// the same three 11px inline sites 1746->1769, 1820->1843, 1898->1921
// (+23). Pinned size unchanged.
const DATA = [{"file":"components.css","line":887,"size":12,"selector":".field-mode-hud-label","disp":"STAY","post96":887,"note":"label: user spec (Field Mode lower half + card middle 7 fixes 2026-12-06) mandates a 10px uppercase micro-label; the KPI below it is 1.15rem","media":""},{"file":"components.css","line":1683,"size":10,"selector":".reassign-channel","disp":"RAISE","post96":1683,"note":"content text","media":""},{"file":"components.css","line":1720,"size":10,"selector":".void-payment","disp":"RAISE","post96":1720,"note":"content text","media":""},{"file":"components.css","line":2064,"size":9,"selector":".register-advance-badge","disp":"RAISE","post96":2064,"note":"content text","media":""},{"file":"components.css","line":2067,"size":10,"selector":".register-reference","disp":"RAISE","post96":2067,"note":"content text","media":""},{"file":"components.css","line":2068,"size":10,"selector":".register-customer-sub","disp":"RAISE","post96":2068,"note":"content text","media":""},{"file":"components.css","line":2242,"size":10,"selector":".morning-pill-label","disp":"RAISE","post96":2242,"note":"content text","media":""},{"file":"components.css","line":2297,"size":10,"selector":".uptime-month-label","disp":"RAISE","post96":2297,"note":"content text","media":""},{"file":"components.css","line":2331,"size":9,"selector":".uptime-stat > span","disp":"RAISE","post96":2331,"note":"content text","media":""},{"file":"components.css","line":2416,"size":10,"selector":".uptime-period-head span","disp":"RAISE","post96":2416,"note":"content text","media":""},{"file":"components.css","line":3940,"size":9,"selector":".report-tag","disp":"RAISE","post96":3940,"note":"content text","media":""},{"file":"components.css","line":3968,"size":9,"selector":".mohalla-metric-label","disp":"RAISE","post96":3968,"note":"content text","media":""},{"file":"dashboard.css","line":119,"size":9.5,"selector":".closing-badge","disp":"RAISE","post96":119,"note":"content text","media":""},{"file":"dashboard.css","line":900,"size":10.5,"selector":".briefing-slip-footer","disp":"RAISE","post96":900,"note":"content text","media":""},{"file":"dashboard.css","line":2786,"size":10.5,"selector":".srv6-stat-label","disp":"RAISE","post96":2786,"note":"content text","media":""},{"file":"dashboard.css","line":3149,"size":9.5,"selector":".home-kpi-sub","disp":"RAISE","post96":3149,"note":"content text","media":""},{"file":"dashboard.css","line":3493,"size":9,"selector":".home-kpi-label","disp":"RAISE","post96":3493,"note":"content text","media":"@media (max-width: 620px)"},{"file":"dashboard.css","line":3499,"size":8.5,"selector":".home-kpi-sub","disp":"RAISE","post96":3499,"note":"content text","media":"@media (max-width: 620px)"},{"file":"dashboard.css","line":3520,"size":9.5,"selector":".home-primary-subtitle","disp":"RAISE","post96":3520,"note":"content text","media":"@media (max-width: 620px)"},{"file":"dashboard.css","line":3680,"size":10.5,"selector":".worklists-card-kpi-sub","disp":"RAISE","post96":3680,"note":"content text","media":""},{"file":"dashboard.css","line":3914,"size":10.5,"selector":".worklist-tag","disp":"RAISE","post96":3914,"note":"content text","media":""},{"file":"dashboard.css","line":3951,"size":10.5,"selector":".worklist-amount-col .amount-label","disp":"RAISE","post96":3951,"note":"content text","media":""},{"file":"nav.css","line":127,"size":10.5,"selector":".nav-drawer-subtitle","disp":"RAISE","post96":127,"note":"content text","media":""},{"file":"nav.css","line":171,"size":10,"selector":".nav-drawer-group-title","disp":"RAISE","post96":171,"note":"content text","media":""},{"file":"nav.css","line":233,"size":10,"selector":".nav-drawer-badge","disp":"RAISE","post96":233,"note":"content text","media":""},{"file":"nav.css","line":915,"size":10,"selector":".mobile-action-toggle-btn","disp":"RAISE","post96":915,"note":"content text","media":""},{"file":"nav.css","line":1077,"size":10,"selector":".sheet-context-tag","disp":"RAISE","post96":1077,"note":"content text","media":""},{"file":"nav.css","line":1369,"size":9,"selector":".palette-type-tag","disp":"RAISE","post96":1339,"note":"content text; -30","media":""},{"file":"nav.css","line":1720,"size":10,"selector":".mobile-bottom-nav button","disp":"RAISE","post96":1671,"note":"landscape (max-height:520px) block; button label","media":"@media (max-height: 520px) and (orientation: landscape)"},{"file":"nav.css","line":1761,"size":10,"selector":".summary-period","disp":"RAISE","post96":1712,"note":"landscape (max-height:520px) block; period label in landscape","media":"@media (max-height: 520px) and (orientation: landscape)"},{"file":"nav.css","line":2504,"size":10,"selector":".queue-status-tag","disp":"RAISE","post96":2455,"note":"content text; -49","media":""},{"file":"nav.css","line":4288,"size":10.5,"selector":".conflict-type-tag","disp":"RAISE","post96":4239,"note":"content text; -49","media":""},{"file":"nav.css","line":4532,"size":10.5,"selector":".optical-stat-label","disp":"RAISE","post96":4483,"note":"content text; -49","media":""},{"file":"nav.css","line":4727,"size":9.5,"selector":".van-kpi-label","disp":"RAISE","post96":4678,"note":"content text; -49","media":""},{"file":"nav.css","line":4865,"size":10.5,"selector":".van-stock-table th","disp":"RAISE","post96":4816,"note":"content text; -49","media":""},{"file":"nav.css","line":5238,"size":10.5,"selector":".budget-kpi-label","disp":"RAISE","post96":5189,"note":"content text; -49","media":""},{"file":"nav.css","line":5335,"size":10.5,"selector":".optical-breakdown-table th","disp":"RAISE","post96":5286,"note":"content text; -49","media":""},{"file":"nav.css","line":6255,"size":10,"selector":".olts-metric-label","disp":"RAISE","post96":6206,"note":"content text; -49","media":""},{"file":"nav.css","line":6348,"size":10,"selector":".identifier-metric-label","disp":"RAISE","post96":6299,"note":"content text; -49","media":""},{"file":"nav.css","line":6441,"size":10,"selector":".mpo-metric-label","disp":"RAISE","post96":6392,"note":"content text; -49","media":""},{"file":"nav.css","line":8291,"size":10,"selector":".more-menu-badge","disp":"RAISE","post96":8241,"note":"content text; -50","media":""},{"file":"screen-router.css","line":720,"size":10,"selector":".pkr-note-chip","disp":"RAISE","post96":720,"note":"content text","media":""},{"file":"screen-router.css","line":721,"size":10,"selector":".pkr-note-remainder","disp":"RAISE","post96":721,"note":"content text","media":""},{"file":"styles.css","line":1,"size":10,"selector":".eyebrow","disp":"STAY","post96":1,"note":"eyebrow: spec-named 10px allowance via --text-2xs","media":""},{"file":"styles.css","line":1,"size":10,"selector":".avatar","disp":"DEAD","post96":1,"note":"never renders: later same-selector rule sets >=11px (sweep4-verified)","media":""},{"file":"styles.css","line":1,"size":10,"selector":".optional-label","disp":"DEAD","post96":1,"note":"never renders: later list-rule sets >=11px — :837 .optional-label, .detail-number 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":1,"size":10,"selector":".month-status","disp":"DEAD","post96":1,"note":"never renders: later list-rule sets >=11px — :288 badge group 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":1,"size":10,"selector":".form-grid .field-label","disp":"DEAD","post96":1,"note":"never renders: later same-selector rule sets >=11px (sweep4-verified)","media":""},{"file":"styles.css","line":1,"size":10,"selector":".edit-payment","disp":"RAISE","post96":1,"note":"content text","media":""},{"file":"styles.css","line":9,"size":9,"selector":".month-status","disp":"DEAD","post96":9,"note":"never renders: later list-rule sets >=11px — :288 badge group 12px (sweep5b-verified)","media":"@media(max-width:620px)"},{"file":"styles.css","line":13,"size":9,"selector":".summary-period","disp":"DEAD","post96":13,"note":"never renders: later list-rule sets >=11px — :270 .summary-period, .phase3-metric small 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":13,"size":10,"selector":".dashboard-method","disp":"DEAD","post96":13,"note":"never renders: later list-rule sets >=11px — :532 list 13px (sweep5b-verified)","media":""},{"file":"styles.css","line":13,"size":9,"selector":".customer-profit-line","disp":"DEAD","post96":13,"note":"never renders: later list-rule sets >=11px — :286 .customer-number-line, .customer-profit-line 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":13,"size":10,"selector":".profile-help","disp":"DEAD","post96":13,"note":"never renders: later list-rule sets >=11px — :825 list 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":15,"size":10,"selector":".dashboard-units","disp":"RAISE","post96":15,"note":"content text","media":"@media(max-width:620px)"},{"file":"styles.css","line":15,"size":10,"selector":".summary-label","disp":"DEAD","post96":15,"note":"never renders: later list-rule sets >=11px — :551 .summary-label, .phase3-metric span 13px (<=700) (sweep5b-verified)","media":"@media(max-width:620px)"},{"file":"styles.css","line":15,"size":9,"selector":".summary-period","disp":"DEAD","post96":15,"note":"never renders: later same-selector rule sets >=11px (sweep4-verified)","media":"@media(max-width:620px)"},{"file":"styles.css","line":15,"size":10,"selector":".dashboard-exclusions","disp":"DEAD","post96":15,"note":"never renders: later list-rule sets >=11px — :532 list 13px (sweep5b-verified)","media":"@media(max-width:620px)"},{"file":"styles.css","line":15,"size":9,"selector":".dashboard-method","disp":"DEAD","post96":15,"note":"never renders: later list-rule sets >=11px — :532 list 13px (sweep5b-verified)","media":"@media(max-width:620px)"},{"file":"styles.css","line":15,"size":9,"selector":".customer-profit-line","disp":"DEAD","post96":15,"note":"never renders: later list-rule sets >=11px — :286 .customer-number-line, .customer-profit-line 12px (sweep5b-verified)","media":"@media(max-width:620px)"},{"file":"styles.css","line":18,"size":10,"selector":".global-search-help","disp":"DEAD","post96":18,"note":"never renders: later list-rule sets >=11px — :825 list 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":18,"size":10,"selector":".global-result-contact","disp":"RAISE","post96":18,"note":"content text","media":""},{"file":"styles.css","line":18,"size":10,"selector":".global-result-count","disp":"DEAD","post96":18,"note":"never renders: later list-rule sets >=11px — :326 .global-search-label, .global-result-count 14px (sweep5b-verified)","media":""},{"file":"styles.css","line":18,"size":9,"selector":".customer-number-line","disp":"DEAD","post96":18,"note":"never renders: later list-rule sets >=11px — :286 .customer-number-line, .customer-profit-line 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":18,"size":10,"selector":".detail-number","disp":"DEAD","post96":18,"note":"never renders: later list-rule sets >=11px — :837 .optional-label, .detail-number 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":18,"size":10,"selector":".transaction-filters label,.report-month-label","disp":"RAISE","post96":18,"note":"label: acceptance says headings/labels unchanged (parent decision D-labels)","media":""},{"file":"styles.css","line":18,"size":10,"selector":".transaction-meta,.transaction-context","disp":"RAISE","post96":18,"note":"content text","media":""},{"file":"styles.css","line":18,"size":10,"selector":".transaction-actions .edit-payment,.payment-actions .edit-payment","disp":"RAISE","post96":18,"note":"content text","media":""},{"file":"styles.css","line":18,"size":10,"selector":".delete-payment","disp":"RAISE","post96":18,"note":"content text","media":""},{"file":"styles.css","line":18,"size":9,"selector":".report-cell-label","disp":"DEAD","post96":18,"note":"never renders: later same-selector rule sets >=11px (sweep4-verified)","media":""},{"file":"styles.css","line":18,"size":9,"selector":".report-status","disp":"DEAD","post96":18,"note":"never renders: later list-rule sets >=11px — :288 badge group 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":18,"size":10,"selector":".report-not-set-note","disp":"DEAD","post96":18,"note":"never renders: later list-rule sets >=11px — :532 list 13px (sweep5b-verified)","media":""},{"file":"styles.css","line":20,"size":9,"selector":".global-search-help","disp":"DEAD","post96":20,"note":"never renders: later same-selector rule sets >=11px (sweep4-verified)","media":"@media(max-width:620px)"},{"file":"styles.css","line":20,"size":10,"selector":".view-nav-button","disp":"DEAD","post96":20,"note":"never renders: later same-selector rule sets >=11px (sweep4-verified)","media":"@media(max-width:620px)"},{"file":"styles.css","line":20,"size":10,"selector":".report-filter-button","disp":"DEAD","post96":20,"note":"never renders: later same-selector rule sets >=11px (sweep4-verified)","media":"@media(max-width:620px)"},{"file":"styles.css","line":20,"size":8,"selector":".report-status","disp":"DEAD","post96":20,"note":"never renders: later list-rule sets >=11px — :288 badge group 12px (sweep5b-verified)","media":"@media(max-width:620px)"},{"file":"styles.css","line":23,"size":10,"selector":".incident-manual-note","disp":"DEAD","post96":23,"note":"never renders: later list-rule sets >=11px — :825 list 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":23,"size":9,"selector":".incident-count","disp":"RAISE","post96":23,"note":"content text","media":""},{"file":"styles.css","line":23,"size":10,"selector":".incident-field","disp":"DEAD","post96":23,"note":"never renders: later list-rule sets >=11px — :496 .phase3-form label, .incident-field 13px (sweep5b-verified)","media":""},{"file":"styles.css","line":23,"size":10,"selector":".incident-empty","disp":"DEAD","post96":23,"note":"never renders: later list-rule sets >=11px — :532 list 13px (sweep5b-verified)","media":""},{"file":"styles.css","line":23,"size":9,"selector":".incident-card-state","disp":"DEAD","post96":23,"note":"never renders: later list-rule sets >=11px — :288 badge group 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":23,"size":10,"selector":".incident-reported","disp":"DEAD","post96":23,"note":"never renders: later list-rule sets >=11px — :522 .incident-times dt, ... 13px (sweep5b-verified)","media":""},{"file":"styles.css","line":23,"size":9,"selector":".incident-times dt","disp":"DEAD","post96":23,"note":"never renders: later list-rule sets >=11px — :522 .incident-times dt, ... 13px (sweep5b-verified)","media":""},{"file":"styles.css","line":23,"size":10,"selector":".incident-times dd","disp":"DEAD","post96":23,"note":"never renders: later list-rule sets >=11px — :522 .incident-times dt, ... 13px (sweep5b-verified)","media":""},{"file":"styles.css","line":23,"size":10,"selector":".incident-note","disp":"DEAD","post96":23,"note":"never renders: later list-rule sets >=11px — :522 .incident-times dt, ... 13px (sweep5b-verified)","media":""},{"file":"styles.css","line":23,"size":10,"selector":".incident-audit summary","disp":"DEAD","post96":23,"note":"never renders: later list-rule sets >=11px — :522 .incident-times dt, ... 13px (sweep5b-verified)","media":""},{"file":"styles.css","line":23,"size":9,"selector":".incident-audit li","disp":"RAISE","post96":23,"note":"content text","media":""},{"file":"styles.css","line":23,"size":10,"selector":".incident-actions .delete-incident","disp":"DEAD","post96":23,"note":"never renders: later list-rule sets >=11px — :338 .transaction-actions ... 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":24,"size":10,"selector":".preview-notice","disp":"DEAD","post96":24,"note":"never renders: later list-rule sets >=11px — :532 list 13px (sweep5b-verified)","media":""},{"file":"styles.css","line":26,"size":10,"selector":".preview-notice strong","disp":"RAISE","post96":26,"note":"content text","media":""},{"file":"styles.css","line":26,"size":9,"selector":".payment-allocation","disp":"DEAD","post96":26,"note":"never renders: later list-rule sets >=11px — :518 .payment-meta, .payment-allocation, ... 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":26,"size":9,"selector":".carry-credit-source","disp":"DEAD","post96":26,"note":"never renders: later list-rule sets >=11px — :518 .payment-meta, .payment-allocation, ... 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":26,"size":9,"selector":".bill-snapshot-note","disp":"RAISE","post96":26,"note":"content text","media":""},{"file":"styles.css","line":26,"size":9,"selector":".bill-audit","disp":"RAISE","post96":26,"note":"content text","media":""},{"file":"styles.css","line":26,"size":9,"selector":".report-credit-value","disp":"RAISE","post96":26,"note":"content text","media":""},{"file":"styles.css","line":27,"size":9,"selector":".preview-notice","disp":"DEAD","post96":27,"note":"never renders: later list-rule sets >=11px — :532 list 13px (sweep5b-verified)","media":"@media(max-width:620px)"},{"file":"styles.css","line":27,"size":9,"selector":".preview-notice strong","disp":"RAISE","post96":27,"note":"content text","media":"@media(max-width:620px)"},{"file":"styles.css","line":27,"size":9,"selector":".payment-allocation","disp":"DEAD","post96":27,"note":"never renders: later list-rule sets >=11px — :518 .payment-meta, .payment-allocation, ... 12px (sweep5b-verified)","media":"@media(max-width:620px)"},{"file":"styles.css","line":27,"size":9,"selector":".report-credit-value","disp":"RAISE","post96":27,"note":"content text","media":"@media(max-width:620px)"},{"file":"styles.css","line":45,"size":10,"selector":".provider-cost-explainer,.provider-cost-empty","disp":"RAISE","post96":45,"note":"content text","media":""},{"file":"styles.css","line":49,"size":9,"selector":".provider-breakdown-meta","disp":"RAISE","post96":49,"note":"content text","media":""},{"file":"styles.css","line":53,"size":10,"selector":".archive-state-badge","disp":"DEAD","post96":53,"note":"never renders: later list-rule sets >=11px — :288 badge group 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":53,"size":10,"selector":".field-help","disp":"DEAD","post96":53,"note":"never renders: later list-rule sets >=11px — :825 list 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":55,"size":10,"selector":".data-loss-warning","disp":"DEAD","post96":55,"note":"never renders: later list-rule sets >=11px — :532 list 13px (sweep5b-verified)","media":"@media(max-width:620px)"},{"file":"styles.css","line":55,"size":10,"selector":".backup-actions .secondary-button","disp":"DEAD","post96":55,"note":"never renders: later same-selector rule sets >=11px (sweep4-verified)","media":"@media(max-width:620px)"},{"file":"styles.css","line":63,"size":10,"selector":".report-status-paid,.report-status-pending,.report-status-partial,.report-status-not-set","disp":"RAISE","post96":63,"note":"content text","media":""},{"file":"styles.css","line":65,"size":10,"selector":".customer-filter-month","disp":"RAISE","post96":65,"note":"content text","media":""},{"file":"styles.css","line":69,"size":9,"selector":".customer-filter-label","disp":"RAISE","post96":69,"note":"content text","media":""},{"file":"styles.css","line":70,"size":10,"selector":".customer-filter-button,.report-filter-button","disp":"RAISE","post96":70,"note":"content text","media":""},{"file":"styles.css","line":74,"size":9,"selector":".customer-filter-note","disp":"DEAD","post96":74,"note":"never renders: later list-rule sets >=11px — :825 list 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":78,"size":9,"selector":".customer-billing-badge","disp":"DEAD","post96":78,"note":"never renders: later list-rule sets >=11px — :288 badge group 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":80,"size":9,"selector":".service-choice","disp":"DEAD","post96":80,"note":"never renders: later same-selector rule sets >=11px (sweep4-verified)","media":""},{"file":"styles.css","line":85,"size":10,"selector":".service-choice.is-selected::before","disp":"STAY","post96":85,"note":"decorative glyph, not readable text","media":""},{"file":"styles.css","line":94,"size":10,"selector":".customer-filter-button,.report-filter-button","disp":"RAISE","post96":94,"note":"content text","media":"@media(max-width:620px)"},{"file":"styles.css","line":95,"size":10,"selector":".service-choice","disp":"DEAD","post96":95,"note":"never renders: later same-selector rule sets >=11px (sweep4-verified)","media":"@media(max-width:620px)"},{"file":"styles.css","line":97,"size":10,"selector":".customer-billing-badge","disp":"DEAD","post96":97,"note":"never renders: later list-rule sets >=11px — :288 badge group 12px (sweep5b-verified)","media":"@media(max-width:620px)"},{"file":"styles.css","line":109,"size":10,"selector":".local-only-badge","disp":"RAISE","post96":109,"note":"content text","media":""},{"file":"styles.css","line":110,"size":10,"selector":".phase3-metric span","disp":"RAISE","post96":110,"note":"content text","media":""},{"file":"styles.css","line":110,"size":9,"selector":".phase3-metric small","disp":"DEAD","post96":110,"note":"never renders: later list-rule sets >=11px — :270 .summary-period, .phase3-metric small 12px (sweep5b-verified)","media":""},{"file":"styles.css","line":126,"size":10,"selector":".chart-axis-label,.chart-month-label","disp":"RAISE","post96":126,"note":"content text","media":""},{"file":"styles.css","line":126,"size":10,"selector":".chart-legend","disp":"DEAD","post96":126,"note":"never renders: later same-selector rule sets >=11px (sweep4-verified)","media":""},{"file":"styles.css","line":126,"size":10,"selector":".online-snapshot-values","disp":"RAISE","post96":126,"note":"content text","media":""},{"file":"styles.css","line":127,"size":9,"selector":".table-scroll thead th","disp":"DEAD","post96":127,"note":"never renders: later same-selector rule sets >=11px (sweep4-verified)","media":""},{"file":"styles.css","line":127,"size":10,"selector":".network-issues-list li","disp":"DEAD","post96":127,"note":"never renders: later list-rule sets >=11px — :532 list 13px (sweep5b-verified)","media":""},{"file":"styles.css","line":127,"size":10,"selector":".phase3-form label","disp":"DEAD","post96":127,"note":"never renders: later list-rule sets >=11px — :496 .phase3-form label, .incident-field 13px (sweep5b-verified)","media":""},{"file":"styles.css","line":128,"size":9,"selector":".phase3-form label","disp":"DEAD","post96":128,"note":"never renders: later list-rule sets >=11px — :496 .phase3-form label, .incident-field 13px (sweep5b-verified)","media":"@media(max-width:700px)"},{"file":"styles.css","line":128,"size":10,"selector":".package-history-list","disp":"DEAD","post96":128,"note":"never renders: later same-selector rule sets >=11px (sweep4-verified)","media":"@media(max-width:700px)"},{"file":"styles.css","line":129,"size":9,"selector":".chart-axis-label,.chart-month-label","disp":"RAISE","post96":129,"note":"content text","media":"@media(max-width:360px)"},{"file":"styles.css","line":134,"size":10,"selector":".service-state-counts","disp":"RAISE","post96":134,"note":"content text","media":""},{"file":"styles.css","line":152,"size":9,"selector":".location-summary-type","disp":"RAISE","post96":152,"note":"content text","media":""},{"file":"styles.css","line":159,"size":10,"selector":".summary-explainer,.summary-unassigned-note","disp":"RAISE","post96":159,"note":"content text","media":"@media(max-width:700px)"},{"file":"styles.css","line":1016,"size":10,"selector":".customer-service-badge","disp":"RAISE","post96":1016,"note":"content text","media":""},{"file":"styles.css","line":1068,"size":10,"selector":".customer-card-strip-badge","disp":"RAISE","post96":1068,"note":"content text","media":""},{"file":"styles.css","line":1101,"size":10,"selector":".customer-card-meta-line","disp":"RAISE","post96":1101,"note":"content text — Round 2: meta-pill rule deleted, replaced by the muted line (0.78rem, above the 11px floor)","media":""},{"file":"styles.css","line":1102,"size":10,"selector":".customer-card-lifetime-pill","disp":"RAISE","post96":1102,"note":"content text","media":""},{"file":"styles.css","line":1117,"size":10,"selector":".customer-card-tenure-pill","disp":"RAISE","post96":1117,"note":"content text","media":""},{"file":"styles.css","line":1132,"size":10,"selector":".customer-card-health-pill","disp":"RAISE","post96":1132,"note":"content text","media":""},{"file":"styles.css","line":1170,"size":10,"selector":".customer-card-rows .customer-billing-badge","disp":"RAISE","post96":1170,"note":"content text","media":""},{"file":"styles.css","line":1184,"size":9,"selector":".customer-card-row-sub","disp":"RAISE","post96":1184,"note":"content text","media":""},{"file":"styles.css","line":1239,"size":10,"selector":".customer-card-clear-dues","disp":"RAISE","post96":1239,"note":"content text","media":""},{"file":"styles.css","line":1319,"size":10,"selector":".customer-card-controls .customer-billing-badge","disp":"RAISE","post96":1319,"note":"content text","media":""},{"file":"styles.css","line":1321,"size":10,"selector":".customer-card-controls .service-choice","disp":"RAISE","post96":1321,"note":"content text","media":""},{"file":"styles.css","line":1374,"size":10,"selector":".profile-summary-stat small","disp":"RAISE","post96":1374,"note":"content text","media":""},{"file":"styles.css","line":1390,"size":10,"selector":".receipt-month-heading span","disp":"RAISE","post96":1390,"note":"content text","media":""},{"file":"styles.css","line":1409,"size":10,"selector":".receipt-month-row > span","disp":"RAISE","post96":1409,"note":"content text","media":""},{"file":"styles.css","line":1411,"size":9,"selector":".receipt-month-row small","disp":"RAISE","post96":1411,"note":"content text","media":""},{"file":"styles.css","line":1467,"size":10,"selector":".current-bill-stat>span","disp":"RAISE","post96":1467,"note":"content text","media":""},{"file":"styles.css","line":1500,"size":10,"selector":".profile-readonly-field dt","disp":"RAISE","post96":1500,"note":"label: acceptance says headings/labels unchanged (parent decision D-labels)","media":""},{"file":"styles.css","line":1542,"size":10,"selector":".global-result-ledger .customer-billing-badge","disp":"RAISE","post96":1542,"note":"content text","media":""},{"file":"styles.css","line":1545,"size":10,"selector":".receipt-whatsapp-action,.receipt-phone-help","disp":"RAISE","post96":1545,"note":"content text","media":""},{"file":"styles.css","line":1549,"size":10,"selector":".whatsapp-receipt-unavailable","disp":"RAISE","post96":1549,"note":"content text","media":""},{"file":"styles.css","line":1551,"size":10,"selector":".global-result-ledger,.global-result-receipt","disp":"RAISE","post96":1551,"note":"content text","media":"@media(max-width:620px)"},{"file":"styles.css","line":1569,"size":10,"selector":".customer-list-search-label","disp":"RAISE","post96":1569,"note":"content text","media":""},{"file":"styles.css","line":1569,"size":9,"selector":".customer-list-search-help","disp":"RAISE","post96":1569,"note":"content text","media":""},{"file":"styles.css","line":1570,"size":10,"selector":".backup-controls-panel .backup-actions .secondary-button","disp":"RAISE","post96":1570,"note":"content text","media":"@media(max-width:620px)"},{"file":"styles.css","line":1575,"size":10,"selector":".backup-manager-heading span","disp":"RAISE","post96":1575,"note":"content text","media":""},{"file":"styles.css","line":1577,"size":9,"selector":".backup-summary dt","disp":"RAISE","post96":1577,"note":"label: acceptance says headings/labels unchanged (parent decision D-labels)","media":""},{"file":"styles.css","line":1577,"size":10,"selector":".backup-local-note","disp":"RAISE","post96":1577,"note":"content text","media":""},{"file":"styles.css","line":1587,"size":10,"selector":".safety-badge","disp":"RAISE","post96":1587,"note":"content text","media":""},{"file":"styles.css","line":1615,"size":10,"selector":".detail-number","disp":"RAISE","post96":1615,"note":"content text","media":""},{"file":"styles.css","line":1616,"size":9,"selector":".profile-identity-copy .eyebrow","disp":"RAISE10","post96":1616,"note":"eyebrow family at 9px -> raise to the 10px eyebrow allowance","media":""},{"file":"styles.css","line":1629,"size":10,"selector":".profile-service-status,.archive-state-badge","disp":"RAISE","post96":1629,"note":"content text","media":""},{"file":"styles.css","line":1758,"size":10,"selector":".current-bill-stat>span","disp":"RAISE","post96":1758,"note":"content text","media":""},{"file":"styles.css","line":1764,"size":9,"selector":".detail-number","disp":"RAISE","post96":1764,"note":"content text","media":"@media(max-width:620px)"},{"file":"styles.css","line":1767,"size":9,"selector":".receipt-network-note","disp":"RAISE","post96":1767,"note":"content text","media":""},{"file":"styles.css","line":1767,"size":10,"selector":".print-receipt-button","disp":"RAISE","post96":1767,"note":"content text","media":""},{"file":"styles.css","line":1780,"size":10,"selector":".receipt-field dt","disp":"STAY","post96":1780,"note":"label: acceptance says headings/labels unchanged (parent decision D-labels)","media":""},{"file":"styles.css","line":1860,"size":10,"selector":".closing-card-head span,.closing-status-note,.closing-previous-note","disp":"RAISE","post96":1860,"note":"content text","media":""},{"file":"styles.css","line":1863,"size":10,"selector":".closing-metrics span,.comparison-metric>span","disp":"RAISE","post96":1863,"note":"content text","media":""},{"file":"styles.css","line":1865,"size":9,"selector":".closing-metrics small","disp":"RAISE","post96":1865,"note":"content text","media":""},{"file":"styles.css","line":1868,"size":10,"selector":".comparison-metric strong small","disp":"RAISE","post96":1868,"note":"content text","media":""},{"file":"styles.css","line":1873,"size":9,"selector":".comparison-bar-pair small","disp":"RAISE","post96":1873,"note":"content text","media":""},{"file":"styles.css","line":1874,"size":10,"selector":".comparison-bar-pair strong","disp":"RAISE","post96":1874,"note":"content text","media":""},{"file":"styles.css","line":1880,"size":9,"selector":".comparison-package-list small","disp":"RAISE","post96":1880,"note":"content text","media":""},{"file":"styles.css","line":1890,"size":10,"selector":".owner-result-main span","disp":"RAISE","post96":1890,"note":"content text","media":""},{"file":"styles.css","line":1903,"size":10,"selector":".recovery-customer-identity>span","disp":"RAISE","post96":1903,"note":"content text","media":""},{"file":"styles.css","line":1906,"size":10,"selector":".recovery-age-badge","disp":"RAISE","post96":1906,"note":"content text","media":""},{"file":"styles.css","line":1907,"size":9,"selector":".recovery-baqaya-line","disp":"RAISE","post96":1907,"note":"content text","media":""},{"file":"styles.css","line":1910,"size":10,"selector":".recovery-reasons","disp":"RAISE","post96":1910,"note":"content text","media":""},{"file":"styles.css","line":1919,"size":10,"selector":".recovery-no-contact","disp":"RAISE","post96":1919,"note":"content text","media":""},{"file":"styles.css","line":1926,"size":10,"selector":".recovery-summary-stat span","disp":"RAISE","post96":1926,"note":"content text","media":""},{"file":"styles.css","line":1933,"size":10,"selector":".customer-health-badge","disp":"RAISE","post96":1933,"note":"content text","media":""},{"file":"styles.css","line":1938,"size":10,"selector":".customer-health-summary details","disp":"RAISE","post96":1938,"note":"content text","media":""},{"file":"styles.css","line":1951,"size":9,"selector":".more-menu-section-label","disp":"STAY","post96":1951,"note":"label: acceptance says headings/labels unchanged (parent decision D-labels)","media":"@media(max-width:620px)"},{"file":"styles.css","line":2006,"size":9.5,"selector":".mobile-more-menu .more-menu-ops-details .quick-action-sub","disp":"RAISE","post96":2006,"note":"content text","media":"@media(max-width:620px)"},{"file":"styles.css","line":2067,"size":10,"selector":".smart-alert-heading span","disp":"RAISE","post96":2067,"note":"content text","media":""},{"file":"styles.css","line":2096,"size":9,"selector":".area-intel-level","disp":"RAISE","post96":2096,"note":"content text","media":""},{"file":"styles.css","line":2099,"size":10,"selector":".area-intel-metric>span","disp":"RAISE","post96":2099,"note":"content text","media":""},{"file":"styles.css","line":2122,"size":10,"selector":".home-budget-item-category","disp":"RAISE","post96":2122,"note":"content text","media":""},{"file":"styles.css","line":2141,"size":10,"selector":".customer-lifetime-grid dt","disp":"RAISE","post96":2141,"note":"label: acceptance says headings/labels unchanged (parent decision D-labels)","media":""},{"file":"styles.css","line":2141,"size":10,"selector":".customer-lifetime-grid small","disp":"RAISE","post96":2141,"note":"content text","media":""},{"file":"styles.css","line":2141,"size":10,"selector":".customer-lifetime-note","disp":"RAISE","post96":2141,"note":"content text","media":""},{"file":"styles.css","line":2141,"size":10,"selector":".owner-result-estimate","disp":"RAISE","post96":2141,"note":"content text","media":""},{"file":"styles.css","line":2141,"size":10,"selector":".customer-lifetime-grid .customer-lifetime-basis","disp":"RAISE","post96":2141,"note":"content text","media":""},{"file":"styles.css","line":2175,"size":10,"selector":".business-health-heading .eyebrow","disp":"RAISE","post96":2175,"note":"eyebrow: spec-named 10px allowance via --text-2xs","media":""},{"file":"styles.css","line":2191,"size":10,"selector":".business-health-status","disp":"RAISE","post96":2191,"note":"content text","media":""},{"file":"styles.css","line":2210,"size":10,"selector":".isp-insights-heading .eyebrow","disp":"RAISE","post96":2210,"note":"eyebrow: spec-named 10px allowance via --text-2xs","media":""},{"file":"styles.css","line":2213,"size":10,"selector":".isp-card span","disp":"RAISE","post96":2213,"note":"content text","media":""},{"file":"styles.css","line":2215,"size":10.5,"selector":".isp-card small","disp":"RAISE","post96":2215,"note":"content text","media":""},{"file":"styles.css","line":2219,"size":10.5,"selector":".isp-trend small","disp":"RAISE","post96":2219,"note":"content text","media":""},{"file":"styles.css","line":2226,"size":10,"selector":".area-breakdown-heading .eyebrow","disp":"RAISE","post96":2226,"note":"eyebrow: spec-named 10px allowance via --text-2xs","media":""},{"file":"styles.css","line":2230,"size":10,"selector":".area-breakdown-totals span","disp":"RAISE","post96":2230,"note":"content text","media":""},{"file":"styles.css","line":2238,"size":10,"selector":".area-breakdown-metrics span","disp":"RAISE","post96":2238,"note":"content text","media":""},{"file":"styles.css","line":3063,"size":10,"selector":".stock-status-pill","disp":"RAISE","post96":3063,"note":"content text","media":""},{"file":"styles.css","line":3136,"size":10,"selector":".inventory-item-chip","disp":"RAISE","post96":3136,"note":"content text","media":""},{"file":"styles.css","line":3362,"size":10,"selector":".batch-slip-brand span","disp":"RAISE","post96":3362,"note":"content text","media":""},{"file":"styles.css","line":3401,"size":10,"selector":".batch-field-label","disp":"RAISE","post96":3401,"note":"label: acceptance says headings/labels unchanged (parent decision D-labels)","media":""},{"file":"styles.css","line":3415,"size":10,"selector":".batch-slip-footer","disp":"RAISE","post96":3415,"note":"content text","media":""},{"file":"styles.css","line":4629,"size":10.5,"selector":".reminder-due-tag","disp":"RAISE","post96":4629,"note":"content text","media":""},{"file":"styles.css","line":4974,"size":10,"selector":".party-label","disp":"RAISE","post96":4974,"note":"label: acceptance says headings/labels unchanged (parent decision D-labels)","media":""},{"file":"styles.css","line":5758,"size":10,"selector":".pay-method-badge","disp":"RAISE","post96":5758,"note":"content text","media":""},{"file":"styles.css","line":5914,"size":10,"selector":".adj-cust-tag","disp":"RAISE","post96":5914,"note":"content text","media":""},{"file":"styles.css","line":6243,"size":10,"selector":".preview-lbl","disp":"RAISE","post96":6243,"note":"label: acceptance says headings/labels unchanged (parent decision D-labels)","media":""},{"file":"styles.css","line":6383,"size":10,"selector":".ribbon-lbl","disp":"RAISE","post96":6383,"note":"label: acceptance says headings/labels unchanged (parent decision D-labels)","media":""},{"file":"styles.css","line":6851,"size":10.5,"selector":".splice-kpi-label","disp":"RAISE","post96":6851,"note":"content text","media":""},{"file":"styles.css","line":7066,"size":10,"selector":".mig-sub-label","disp":"RAISE","post96":7066,"note":"label: acceptance says headings/labels unchanged (parent decision D-labels)","media":""},{"file":"styles.css","line":7170,"size":9.5,"selector":".mig-total-lbl","disp":"RAISE","post96":7170,"note":"label: acceptance says headings/labels unchanged (parent decision D-labels)","media":""},{"file":"styles.css","line":12045,"size":10,"selector":".target-kpi-label","disp":"RAISE","post96":12046,"note":"content text; +1","media":""},{"file":"styles.css","line":12841,"size":10,"selector":".bucket-count-badge","disp":"RAISE","post96":12842,"note":"content text; +1","media":""},{"file":"styles.css","line":13670,"size":10,"selector":".csv-badge","disp":"RAISE","post96":13671,"note":"content text; +1","media":""},{"file":"styles.css","line":14709,"size":10,"selector":".dc-attainment-badge","disp":"RAISE","post96":14710,"note":"content text; +1","media":""},{"file":"styles.css","line":14917,"size":10,"selector":".daily-closing-receipts-wrap th[data-sort-dcr] .sort-indicator","disp":"STAY","post96":14918,"note":"decorative glyph, not readable text; +1","media":""},{"file":"styles.css","line":16008,"size":10.5,"selector":".wada-kpi-label","disp":"RAISE","post96":16009,"note":"content text; +1","media":""},{"file":"styles.css","line":16718,"size":10,"selector":".customer-billing-badge","disp":"RAISE","post96":16719,"note":"content text; +1","media":""},{"file":"styles.css","line":17125,"size":9,"selector":".profile-info-group .profile-readonly-field dt","disp":"RAISE","post96":17126,"note":"label: acceptance says headings/labels unchanged (parent decision D-labels); +1","media":"@media(max-width:620px)"},{"file":"styles.css","line":17157,"size":10,"selector":".month-summary > span.month-summary-stat","disp":"RAISE","post96":17158,"note":"profile-tabs @media(max-width:620px); stat label on phones","media":"@media (max-width: 620px)"},{"file":"styles.css","line":17242,"size":10,"selector":".wada-quick-form label","disp":"RAISE","post96":17243,"note":"label: acceptance says headings/labels unchanged (parent decision D-labels); +1","media":""},{"file":"styles.css","line":17249,"size":10,"selector":".wada-history-remove","disp":"RAISE","post96":17250,"note":"content text; +1","media":""},{"file":"styles.css","line":17263,"size":10,"selector":".chn-form label","disp":"RAISE","post96":17264,"note":"content text; +1","media":""},{"file":"styles.css","line":17274,"size":10,"selector":".sln-form label","disp":"RAISE","post96":17275,"note":"content text; +1","media":""},{"file":"styles.css","line":17291,"size":10,"selector":".gai-form label","disp":"RAISE","post96":17292,"note":"content text; +1","media":""},{"file":"styles.css","line":17302,"size":10,"selector":".pvt-form label","disp":"RAISE","post96":17303,"note":"content text; +1","media":""},{"file":"styles.css","line":17306,"size":10,"selector":".pvt-fields legend","disp":"STAY","post96":17307,"note":"label: acceptance says headings/labels unchanged (parent decision D-labels); +1","media":""},{"file":"styles.css","line":17312,"size":10,"selector":".taw-form label","disp":"RAISE","post96":17313,"note":"content text; +1","media":""},{"file":"styles.css","line":17325,"size":10,"selector":".emc-form label","disp":"RAISE","post96":17326,"note":"content text; +1","media":""},{"file":"styles.css","line":17339,"size":10,"selector":".sin-form label","disp":"RAISE","post96":17340,"note":"content text; +1","media":""},{"file":"styles.css","line":17360,"size":10,"selector":".pcd-form label","disp":"RAISE","post96":17361,"note":"content text; +1","media":""},{"file":"styles.css","line":17388,"size":10,"selector":".oqs-mark","disp":"RAISE","post96":17389,"note":"content text; +1","media":""},{"file":"styles.css","line":8496,"size":0.68,"selector":".qc-due-tag","disp":"RAISE","post96":8497,"note":"rem (10.4/10.88px at 16px root): status tag in QC card","media":""},{"file":"styles.css","line":8505,"size":0.68,"selector":".qc-settled-tag","disp":"RAISE","post96":8506,"note":"rem (10.4/10.88px at 16px root): status tag in QC card","media":""},{"file":"styles.css","line":8539,"size":0.68,"selector":".qc2-tier-label","disp":"RAISE","post96":8540,"note":"rem (10.4/10.88px at 16px root): tier label in QC card","media":""},{"file":"styles.css","line":10602,"size":0.68,"selector":".qc2-high-balance-tag","disp":"RAISE","post96":10604,"note":"rem (10.4/10.88px at 16px root): balance tag in QC card; +1","media":""},{"file":"styles.css","line":11546,"size":0.65,"selector":".fcs-status-tag","disp":"RAISE","post96":11548,"note":"rem (10.4/10.88px at 16px root): status tag in field-collection screen; +1","media":""},{"file":"styles.css","line":11576,"size":0.68,"selector":".fcs-dues-label","disp":"RAISE","post96":11578,"note":"rem (10.4/10.88px at 16px root): dues label in field-collection screen; +1","media":""},{"file":"styles.css","line":12346,"size":0.65,"selector":".mqp-detail-label","disp":"RAISE","post96":12348,"note":"rem (10.4/10.88px at 16px root): detail label; +1","media":""},{"file":"styles.css","line":19106,"size":10,"selector":".new-customers-totals .ds-stat-box__label","disp":"RAISE","post96":19106,"note":"label: user spec (New customers by month polish 2026-12-04) mandates 10px uppercase stat labels; measured wrap is the design","media":""},{"file":"customer-import.css","line":57,"size":12,"selector":".ci-f","disp":"STAY","post96":57,"note":"G35a: raised to var(--text-xs) 12px label floor (4b-3 supersedes 97 STAY): import-form field wrapper","media":""},{"file":"customer-import.css","line":114,"size":12,"selector":".bog-f","disp":"STAY","post96":114,"note":"G35a: raised to var(--text-xs) 12px label floor (4b-3 supersedes 97 STAY): import-form field wrapper","media":""},{"file":"dashboard-area-collections.js","line":1056,"size":10,"selector":"(inline style)","disp":"RAISE","post96":null,"note":"JS on-screen inline style: parent-area sub-line in area table","media":""},{"file":"dashboard-area-collections.js","line":1060,"size":10,"selector":"(inline style)","disp":"RAISE","post96":null,"note":"JS on-screen inline style: active-count sub-line in area table","media":""},{"file":"dashboard-package-revenue.js","line":1165,"size":10,"selector":"(inline style)","disp":"RAISE","post96":null,"note":"JS on-screen inline style: data-limit sub-line in package table","media":""},{"file":"dashboard-package-revenue.js","line":1171,"size":10,"selector":"(inline style)","disp":"RAISE","post96":null,"note":"JS on-screen inline style: active-count sub-line in package table","media":""},{"file":"dashboard-package-revenue.js","line":1186,"size":10,"selector":"(inline style)","disp":"RAISE","post96":null,"note":"JS on-screen inline style: status badge in package table","media":""},{"file":"dashboard-package-revenue.js","line":1191,"size":10,"selector":"(inline style)","disp":"RAISE","post96":null,"note":"JS on-screen inline style: filter button in package table","media":""},{"file":"dashboard-pnl.js","line":1389,"size":10,"selector":"(inline style)","disp":"RAISE","post96":null,"note":"JS on-screen inline style: entry-count sub-line","media":""},{"file":"dashboard-pnl.js","line":1429,"size":10,"selector":"(inline style)","disp":"RAISE","post96":null,"note":"JS on-screen inline style: status badge in PnL table","media":""},{"file":"dashboard-pnl.js","line":1431,"size":10,"selector":"(inline style)","disp":"RAISE","post96":null,"note":"JS on-screen inline style: status badge in PnL table","media":""},{"file":"dashboard-pnl.js","line":1432,"size":10,"selector":"(inline style)","disp":"RAISE","post96":null,"note":"JS on-screen inline style: status badge in PnL table","media":""},{"file":"dashboard-pnl.js","line":1436,"size":10,"selector":"(inline style)","disp":"RAISE","post96":null,"note":"JS on-screen inline style: (Selected) tag in PnL table","media":""},{"file":"dashboard.css","line":6628,"size":12,"selector":".dash-meta","disp":"RAISE","post96":null,"note":"G45j: port-standard sub-line migrated from inline to class at 12px floor","media":""},{"file":"dashboard.css","line":6628,"size":12,"selector":".dash-meta","disp":"RAISE","post96":null,"note":"G45j: P99 latency sub-line migrated from inline to class at 12px floor","media":""},{"file":"dashboard.css","line":6628,"size":12,"selector":".dash-meta","disp":"RAISE","post96":null,"note":"G45j: differential-loss sub-line migrated from inline to class at 12px floor","media":""},{"file":"dashboard.css","line":6628,"size":12,"selector":".dash-meta","disp":"RAISE","post96":null,"note":"G45j: sim-delta badge migrated from inline to class at 12px floor","media":""},{"file":"dashboard.css","line":6628,"size":12,"selector":".dash-meta","disp":"RAISE","post96":null,"note":"G45j: unit sub-line migrated from inline to class at 12px floor","media":""},{"file":"dashboard.css","line":6628,"size":12,"selector":".dash-meta","disp":"RAISE","post96":null,"note":"G45j: event severity badge migrated from inline to class at 12px floor","media":""},{"file":"dashboard-mom-growth.js","line":905,"size":10,"selector":"(inline style)","disp":"RAISE","post96":null,"note":"JS on-screen inline style: Current month tag","media":""},{"file":"dashboard.css","line":6628,"size":12,"selector":".dash-meta","disp":"RAISE","post96":null,"note":"G45j: sim-delta badge migrated from inline to class at 12px floor","media":""},{"file":"dashboard.css","line":6628,"size":12,"selector":".dash-meta","disp":"RAISE","post96":null,"note":"G45j: sim-delta badge migrated from inline to class at 12px floor","media":""},{"file":"dashboard-daily-closing.js","line":1769,"size":10,"selector":"(inline style)","disp":"RAISE","post96":null,"note":"JS on-screen inline style: cash/digital badge in closing list","media":""},{"file":"dashboard-daily-closing.js","line":1843,"size":10,"selector":"(inline style)","disp":"RAISE","post96":null,"note":"JS on-screen inline style: cash/digital badge in closing list","media":""},{"file":"dashboard-daily-closing.js","line":1921,"size":10,"selector":"(inline style)","disp":"RAISE","post96":null,"note":"JS on-screen inline style: audited-corrections note","media":""},{"file":"nav.css","line":8745,"size":12,"selector":".nav-inline-meta","disp":"RAISE","post96":null,"note":"G45d: aerial sub-lines migrated from inline to class at 12px floor","media":""},{"file":"nav.css","line":8749,"size":12,"selector":".nav-inline-role","disp":"RAISE","post96":null,"note":"G45d: SR4 role tag migrated from inline to class at 12px floor","media":""},{"file":"nav-otdr-trace.js","line":501,"size":10,"selector":"(inline style)","disp":"RAISE","post96":null,"note":"JS on-screen inline style: SVG chart label (.otdr-t-label)","media":""},{"file":"dashboard-bgp.js","line":446,"size":10,"selector":"(inline style)","disp":"RAISE","post96":null,"note":"JS on-screen inline style: SVG chart sub-label (.bgp-sub)","media":""},{"file":"dashboard-iptv.js","line":445,"size":10,"selector":"(inline style)","disp":"RAISE","post96":null,"note":"JS on-screen inline style: SVG chart sub-label (.iptv-sub)","media":""}];

for (const row of DATA) {
  const name = `${row.disp} ${row.file}:${row.line} ${row.selector} (${row.size}${row.size < 1 ? 'rem' : 'px'}${row.media ? ' ' + row.media : ''})`;
  test(name, () => {
    if (row.file.endsWith('.js')) {
      const lines = read(row.file).split('\n');
      const ln = lines[row.line - 1] || '';
      const m = ln.match(/font-size\s*:\s*([\d.]+)px/);
      assert.ok(m, `no font-size on line ${row.line} (line moved?)`);
      assert.ok(parseFloat(m[1]) >= 11, `inline font-size is ${m[1]}px, floor is 11px`);
      return;
    }
    if (row.disp === 'DEAD') {
      const allRules = cssRules(row.file).filter((r) => mediaApplies(r.media, row.media || ''));
      const later = allRules.filter((r) => r.line > row.line);
      const shadow = later.filter((r) => {
        const comps = r.selector.split(',').map((c) => c.trim());
        return (comps.includes(row.selector) || r.selector === row.selector) && fontSizes(r.body).length > 0;
      });
      assert.ok(shadow.length > 0, 'no later rule sets a font-size for this selector — the declaration is not dead');
      return;
    }
    if (row.disp === 'STAY') {
      const eff = effectiveSize(row.file, row.selector, row.media || '');
      assert.ok(eff, 'no rule sets a size for this selector');
      if (eff.unit === 'px') assert.equal(eff.value, row.size, `effective size moved from ${row.size}px`);
      else assert.ok(Math.abs(eff.value - row.size) < 1e-9, `effective size moved from ${row.size}rem`);
      return;
    }
    const floor = row.disp === 'RAISE10' ? 10 : 11;
    const eff = effectiveSize(row.file, row.selector, row.media || '');
    assert.ok(eff, 'no rule sets a size for this selector');
    const px = eff.unit === 'px' ? eff.value : eff.value * 16;
    assert.ok(px >= floor, `effective size is ${eff.value}${eff.unit} (line ${eff.line}), floor is ${floor}px`);
  });
}

test('sweep: no content text below 11px anywhere in the 5 CSS files or the 28 JS files', () => {
  const cssFiles = ['styles.css', 'nav.css', 'components.css', 'dashboard.css', 'screen-router.css'];
  const stay = new Set();
  for (const r of DATA.filter((x) => x.disp === 'STAY')) {
    for (const c of r.selector.split(',').map((x) => x.trim())) {
      stay.add(`${r.file}|${c}|${normM(r.media || '')}`);
    }
  }
  const raise10 = new Set(DATA.filter((r) => r.disp === 'RAISE10').map((r) => `${r.file}|${r.selector}`));
  // DS-0 exception: .bottom-nav-badge stays 10px by design (see header).
  const ds0Exceptions = new Set(['nav.css|.bottom-nav-badge']);
  // Hisaab-home polish: the Phase 1 (D12) .build-stamp exception is gone
  // with the stamp itself (the "d23" header text was removed at the
  // user's request) — no 9px exception remains.
  const phase1Exceptions = new Set([]);
  for (const f of cssFiles) {
    const rules = cssRules(f);
    const cands = new Map();
    for (const r of rules) {
      for (const s of fontSizes(r.body)) {
        const px = s.unit === 'px' ? s.value : s.value * 16;
        if (px < 11) {
          for (const c of r.selector.split(',').map((x) => x.trim())) {
            if (!cands.has(c)) cands.set(c, new Set());
            cands.get(c).add(r.media);
          }
        }
      }
    }
    for (const [sel, medias] of cands) {
      for (const med of [...medias, '']) {
        if (med.includes('print')) continue;
        const eff = effectiveSize(f, sel, med);
        if (!eff) continue;
        const px = eff.unit === 'px' ? eff.value : eff.value * 16;
        if (px < 11) {
          const ok = stay.has(`${f}|${sel}|${normM(med)}`) ||
            (raise10.has(`${f}|${sel}`) && eff.value === 10 && eff.unit === 'px') ||
            (ds0Exceptions.has(`${f}|${sel}`) && eff.value === 10 && eff.unit === 'px') ||
            (phase1Exceptions.has(`${f}|${sel}`) && eff.value === 9 && eff.unit === 'px');
          assert.ok(ok, `${f} ${sel} @${med || '(base)'} renders ${eff.value}${eff.unit} — a content site the table missed`);
        }
      }
    }
  }
  const jsFiles = [...new Set(DATA.filter((r) => r.file.endsWith('.js')).map((r) => r.file))];
  const printy = /print|slip|certificate|voucher|letterhead|manifest|report/i;
  for (const f of jsFiles) {
    const lines = read(f).split('\n');
    const fns = [];
    lines.forEach((ln, i) => {
      const m = ln.match(/^(?:export\s+)?(?:async\s+)?function\s+([A-Za-z0-9_$]+)\s*\(/) ||
                ln.match(/^export\s+const\s+([A-Za-z0-9_$]+)\s*=\s*(?:async\s*)?\(/);
      if (m) fns.push({ name: m[1], line: i + 1 });
    });
    lines.forEach((ln, i) => {
      const m = ln.match(/font-size\s*:\s*([\d.]+)px/);
      if (!m || parseFloat(m[1]) >= 11) return;
      let fn = null;
      for (const x of fns) {
        if (x.line <= i + 1) fn = x;
        else break;
      }
      assert.ok(fn && printy.test(fn.name),
        `${f}:${i + 1} (${m[1]}px) is on-screen text below the floor, in ${fn ? fn.name : '(no function)'}`);
    });
  }
});

test('C-guard: styles.css @media print block is untouched (still has 8px)', () => {
  const styles = read('styles.css');
  assert.ok(/@media print[\s\S]*?font-size:\s*8px/.test(styles), 'print block changed — print is out of scope for 97');
});

test('C-guard: QA modules are untouched (sample still 10px)', () => {
  const qa = read('qa-tube-slitting-access.js');
  assert.ok(/font-size:\s*10px/.test(qa), 'QA file changed — QA is out of scope for 97');
});

test('DS-0 exception: .bottom-nav-badge stays 10px on an 18px line', () => {
  // Deliberate DS-0 design pin (ds0-design-system.test.js: 'badge text must
  // be 10px on an 18px line'): the badge is an 18px pill docked to a 22px
  // icon. The 97 floor yields to it — see the file header. Do NOT "fix" this
  // to 11px without a parent decision overriding DS-0.
  const nav = read('nav.css');
  const m = nav.match(/\.bottom-nav-badge\s*\{([^}]*)\}/);
  assert.ok(m, '.bottom-nav-badge rule missing from nav.css');
  assert.ok(m[1].includes('font: 800 var(--text-2xs)/var(--leading-px-18)'), 'badge text must stay 10px on an 18px line (DS-0)'); // G13l3: 10px rides --text-2xs; G13n9: 18px line rides --leading-px-18, DS-0 value unchanged
  assert.ok(m[1].includes('height: var(--space-4-5)') && m[1].includes('min-width: var(--space-4-5)') , 'badge must stay an 18px pill'); // G14g6: 18px rides --space-4-5
});

test('Hisaab-home polish: the .build-stamp rule and the d23 header text are gone (Phase 1 D12 exception retired with the stamp)', () => {
  // The "d23" stamp was removed from the header at the user's request
  // (it read as stray debug text) — the 9px exception dies with it.
  // Do NOT re-add a sub-11px build label without a parent decision.
  const styles = read('styles.css');
  assert.ok(!/\.build-stamp\s*\{/.test(styles), '.build-stamp rule is back in styles.css');
  assert.ok(!read('index.html').includes('<span class="build-stamp"'), 'the d23 stamp is back in the header');
});

test('C-guard: the dead .command-palette-trigger rule set is absent (Sharafat 96 A3, kept absent)', () => {
  assert.ok(!read('nav.css').includes('.command-palette-trigger'), 'trigger rule set is back in nav.css');
  assert.ok(!read('dark-contrast.css').includes('.command-palette-trigger'), 'trigger rule set is back in dark-contrast.css');
});
