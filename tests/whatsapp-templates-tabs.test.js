// WhatsApp Templates & Campaign Queue polish: two tabs (Campaign Queue
// first, Templates second), the six editors as accordions, a segmented
// language toggle, and a draft that survives a language switch.
// PINNING FILE: asserts the NEW parity total. It must not contain the
// previous total in any form.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { TRANSLATIONS } from '../nav-language.js';
import {
  WA_TEMPLATE_IDS, getWaTemplates,
  waStudioDraftKey, captureWaStudioDraft, waStudioDraftBody, clearWaStudioDrafts
} from '../whatsapp-templates.js';
import { SCREENS } from '../screen-router.js';

const appSrc = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const indexSrc = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const stylesSrc = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const routerSrc = readFileSync(new URL('../screen-router.js', import.meta.url), 'utf8');

// The WhatsApp Templates view, from its opening section tag to the next
// top-level view — the only region these markup tests may search.
const waViewStart = indexSrc.indexOf('<section id="waTemplatesView"');
const waViewEnd = indexSrc.indexOf('<section id="easypaisaView"');
const waView = indexSrc.slice(waViewStart, waViewEnd);

// The studio renderer, from its declaration to the campaign-template
// helper that follows it.
const studioStart = appSrc.indexOf('function waRenderStudio()');
const studioEnd = appSrc.indexOf('function waCampaignTemplateFor(');
const studioSrc = appSrc.slice(studioStart, studioEnd);

test('tabs: Campaign Queue is the first tab and active by default; Templates starts hidden', () => {
  assert.ok(waView.includes('role="tablist"'), 'tab bar exists');
  const campaignTab = waView.indexOf('id="waTabCampaign"');
  const templatesTab = waView.indexOf('id="waTabTemplates"');
  assert.ok(campaignTab > -1 && templatesTab > -1, 'both tabs exist');
  assert.ok(campaignTab < templatesTab, 'Campaign Queue is the first tab');
  const campaignBtn = waView.slice(campaignTab, waView.indexOf('</button>', campaignTab));
  assert.ok(campaignBtn.includes('aria-selected="true"'), 'Campaign tab selected');
  assert.ok(campaignBtn.includes('aria-controls="waCampaignPanel"'), 'Campaign tab controls its panel');
  const templatesBtn = waView.slice(templatesTab, waView.indexOf('</button>', templatesTab));
  assert.ok(templatesBtn.includes('aria-selected="false"'), 'Templates tab not selected');
  assert.ok(templatesBtn.includes('aria-controls="waTemplatesPanel"'), 'Templates tab controls its panel');
  const campaignPanel = waView.indexOf('id="waCampaignPanel"');
  const templatesPanel = waView.indexOf('id="waTemplatesPanel"');
  assert.ok(campaignPanel > -1 && templatesPanel > -1, 'both panels exist');
  assert.ok(campaignPanel < templatesPanel, 'Campaign panel comes first in the DOM');
  const campaignPanelTag = waView.slice(campaignPanel, waView.indexOf('>', campaignPanel));
  assert.ok(!campaignPanelTag.includes('hidden'), 'Campaign panel visible by default');
  const templatesPanelTag = waView.slice(templatesPanel, waView.indexOf('>', templatesPanel));
  assert.ok(templatesPanelTag.includes('hidden'), 'Templates panel hidden by default');
  assert.equal((waView.match(/role="tab"/g) || []).length, 2, 'exactly two tabs');
});

test('tabs: the two tab labels are keyed in EN + UR', () => {
  assert.equal(TRANSLATIONS.en.wa_tab_campaign, 'Campaign Queue');
  assert.equal(TRANSLATIONS.ur.wa_tab_campaign, 'مہم کی قطار');
  assert.equal(TRANSLATIONS.en.wa_tab_templates, 'Templates');
  assert.equal(TRANSLATIONS.ur.wa_tab_templates, 'ٹیمپلیٹس');
  assert.ok(waView.includes('data-i18n="wa_tab_campaign"'), 'Campaign tab label is keyed');
  assert.ok(waView.includes('data-i18n="wa_tab_templates"'), 'Templates tab label is keyed');
});

test('tabs: the header action is gone (the top Start Campaign only clicked the Campaign tab), and the tab wiring applies the tab state once', () => {
  // The top 'Start Campaign' was a router header action that only clicked
  // the Campaign tab — it never started a campaign. The toolbar's
  // #waCampaignStart below the filters is the one CTA.
  assert.equal(SCREENS.waTemplates.action, undefined, 'no header action on the WhatsApp Templates screen');
  assert.doesNotMatch(routerSrc, /waTemplates: \{[^}]*action:/, 'no action entry in the router');
  assert.ok(!routerSrc.includes("focus: '#waCampaignStart'"), 'no focus action on the Start button remains');
  assert.ok(appSrc.includes('campaignTab.dataset.waWired'), 'Campaign tab wired once');
  assert.ok(appSrc.includes('templatesTab.dataset.waWired'), 'Templates tab wired once');
  assert.ok(appSrc.includes('waSetTab(waShowTab)'), 'the stored tab is applied on render');
  const setter = appSrc.slice(appSrc.indexOf('function waSetTab('), appSrc.indexOf('function waRenderStudio()'));
  assert.ok(setter.includes("campaignPanel.hidden = name !== 'campaign'"), 'setter hides the Campaign panel off-tab');
  assert.ok(setter.includes("templatesPanel.hidden = name !== 'templates'"), 'setter hides the Templates panel off-tab');
  assert.ok(setter.includes("setAttribute('aria-selected'"), 'setter moves aria-selected');
});

test('copy: no duplicate heading, and the one description line counts six with no code variable in it', () => {
  assert.ok(!waView.includes('waTemplatesHeading'), 'no dangling heading id');
  assert.ok(!waView.includes('<h2'), 'no second h2 in the view');
  assert.ok(!waView.includes('five messages'), 'the wrong count is gone');
  assert.ok(waView.includes('Edit the six messages'), 'the corrected count is present');
  assert.ok(!waView.includes('lastRemindedAt'), 'no code variable leaks into user text');
  assert.ok(waView.includes('aria-label="WhatsApp Templates"'), 'section labelled without the removed heading');
  assert.ok(waView.includes('Local only'), 'the Local only badge stays');
});

test('copy: the campaign helper sits above the Start button, and the no-campaign card renders nothing', () => {
  const help = waView.indexOf('id="waCampaignHelp"');
  const toolbar = waView.indexOf('class="table-filter-toolbar"');
  const start = waView.indexOf('id="waCampaignStart"');
  assert.ok(help > -1 && toolbar > -1 && start > -1, 'helper, toolbar and Start button exist');
  assert.ok(help < toolbar && toolbar < start, 'helper is above the toolbar; Start is below the filters');
  // Start is a sibling below the toolbar, not inside it: the toolbar
  // closes (the language toggle is its last child) before the Start button.
  const langToggle = waView.indexOf('wa-campaign-lang');
  const langClose = waView.indexOf('</div>', langToggle);
  const toolbarClose = waView.indexOf('</div>', langClose + 6);
  assert.ok(toolbarClose > -1 && toolbarClose < start, 'Start is below the toolbar, not inside it');
  // Progress sits under Start, on its own line.
  const progress = waView.indexOf('id="waCampaignProgress"');
  assert.ok(progress > start, 'progress is under Start');
  assert.ok(waView.slice(help, waView.indexOf('</p>', help)).includes('Start a campaign to step through unpaid customers one by one.'), 'helper wording');
  assert.ok(!appSrc.includes('Start a campaign below'), 'the wrong "below" wording is gone');
  const cardFn = appSrc.slice(appSrc.indexOf('function waCampaignCardHtml()'), appSrc.indexOf('function waRenderCampaignCurrent()'));
  assert.ok(cardFn.includes("if (!waCampaign) return '';"), 'no-campaign branch renders nothing');
});

test('toggle: the language switch is a segmented control with a visible active state, never disabled', () => {
  assert.ok(studioSrc.includes('class="ds-segmented"'), 'segmented container');
  assert.ok(studioSrc.includes('class="ds-segmented__button"'), 'segmented buttons');
  assert.ok(studioSrc.includes('aria-selected="'), 'active state via aria-selected');
  assert.ok(studioSrc.includes('aria-pressed="'), 'active state via aria-pressed');
  assert.ok(!studioSrc.includes('disabled'), 'no disabled button in the studio');
  assert.ok(!studioSrc.includes('secondary-button'), 'no greyed secondary-button toggle');
  assert.ok(!studioSrc.includes('table-filter-toolbar'), 'the toggle no longer uses the filter toolbar');
});

test('toggle: an unsaved edit survives a language switch and never leaks across variants', () => {
  const drafts = {};
  const id = 'politeReminder';
  const savedRoman = getWaTemplates(null).find(entry => entry.id === id).roman;
  const savedUrdu = getWaTemplates(null).find(entry => entry.id === id).urdu;
  // Render in Roman Urdu, edit, switch to Urdu: the Urdu textarea shows
  // its saved text, not the Roman edit.
  assert.equal(waStudioDraftBody(drafts, id, 'roman', savedRoman), savedRoman);
  captureWaStudioDraft(drafts, id, 'roman', 'EDITED roman draft {name}');
  assert.equal(waStudioDraftBody(drafts, id, 'roman', savedRoman), 'EDITED roman draft {name}');
  assert.equal(waStudioDraftBody(drafts, id, 'urdu', savedUrdu), savedUrdu, 'no cross-variant leak');
  // Switch back: the Roman edit is still there.
  assert.equal(waStudioDraftBody(drafts, id, 'roman', savedRoman), 'EDITED roman draft {name}');
  // An empty edit is a real draft too — it must not fall back to saved text.
  captureWaStudioDraft(drafts, id, 'roman', '');
  assert.equal(waStudioDraftBody(drafts, id, 'roman', savedRoman), '');
});

test('accordion: six editors collapse into accordions, first open, one label each', () => {
  assert.equal(WA_TEMPLATE_IDS.length, 6, 'six templates');
  assert.ok(studioSrc.includes('<details class="profile-accordion wa-template-accordion"'), 'accordion cards');
  assert.ok(studioSrc.includes('data-wa-accordion="${template.id}"'), 'one accordion per template');
  assert.ok(studioSrc.includes("${open ? ' open' : ''}"), 'open attribute is conditional');
  assert.ok(studioSrc.includes('waStudioOpen === template.id'), 'open card follows the stored open id');
  assert.ok(appSrc.includes("let waStudioOpen = 'billGenerated';"), 'first template open by default');
  assert.ok(studioSrc.includes('<summary>${escapeHtml(WA_TEMPLATE_LABELS[template.id])}</summary>'), 'summary carries the label');
  assert.ok(!studioSrc.includes('<h3>${escapeHtml(WA_TEMPLATE_LABELS[template.id])}</h3>'), 'no duplicate h3 inside the body — the summary is the one label');
  assert.ok(!studioSrc.includes('<p class="eyebrow">'), 'no overline repeating the title');
  assert.ok(!studioSrc.includes('wa-template-card'), 'no fully-open card markup remains');
});

test('accordion: opening one card closes the others directly, without a re-render', () => {
  const toggleAt = studioSrc.indexOf("addEventListener('toggle'");
  assert.ok(toggleAt > -1, 'toggle handler exists');
  const handler = studioSrc.slice(toggleAt, studioSrc.indexOf("host.querySelectorAll('[data-wa-lang]')"));
  assert.ok(handler.includes('other.open = false'), 'other cards close directly');
  assert.ok(!handler.includes('waRenderStudio()'), 'closing never re-renders');
  assert.ok(handler.includes('waStudioOpen = card.dataset.waAccordion'), 'the open card is remembered');
});

test('textarea: the editor is a styled taller textarea, and hidden panels stay hidden', () => {
  assert.ok(studioSrc.includes('class="wa-template-text"'), 'classed textarea');
  assert.ok(studioSrc.includes('rows="6"'), 'six rows');
  assert.ok(!studioSrc.includes('rows="4"'), 'no four-row textarea remains');
  assert.ok(stylesSrc.includes('#waStudioCards textarea.wa-template-text{'), 'textarea rule exists');
  const ruleStart = stylesSrc.indexOf('#waStudioCards textarea.wa-template-text{');
  const rule = stylesSrc.slice(ruleStart, stylesSrc.indexOf('}', ruleStart));
  assert.ok(rule.includes('border:1px solid #dce6e1'), 'standard border');
  assert.ok(rule.includes('border-radius:10px'), 'polished radius');
  assert.ok(rule.includes('min-height:120px'), 'taller editor');
  assert.ok(rule.includes('line-height:1.5'), 'roomier lines');
  assert.ok(rule.includes('resize:none'), 'no resize handle');
  assert.ok(!stylesSrc.includes('#waStudioCards textarea.wa-template-text:focus'), 'no :focus rule — the global :focus-visible baseline (Plan 589) supplies the green ring, keeping the pinned 3px tally clean');
  assert.ok(stylesSrc.includes(':focus-visible {') && stylesSrc.includes('outline: 3px solid var(--green) !important'), 'global focus-visible baseline exists');
  assert.ok(stylesSrc.includes('.wa-tab-panel[hidden]{display:none!important}'), 'hidden panels stay hidden under .table-card display:grid');
});

test('drafts: saving clears both variant drafts and leaves other templates alone', () => {
  const drafts = {};
  captureWaStudioDraft(drafts, 'politeReminder', 'roman', 'roman edit');
  captureWaStudioDraft(drafts, 'politeReminder', 'urdu', 'urdu edit');
  captureWaStudioDraft(drafts, 'outageNotice', 'roman', 'other template edit');
  clearWaStudioDrafts(drafts, 'politeReminder');
  assert.equal(waStudioDraftBody(drafts, 'politeReminder', 'roman', 'saved'), 'saved');
  assert.equal(waStudioDraftBody(drafts, 'politeReminder', 'urdu', 'saved'), 'saved');
  assert.equal(waStudioDraftBody(drafts, 'outageNotice', 'roman', 'saved'), 'other template edit');
  assert.equal(waStudioDraftKey('politeReminder', 'urdu'), 'politeReminder:urdu');
  assert.equal(waStudioDraftKey('politeReminder', 'roman'), 'politeReminder:roman');
});

test('parity: EN + UR key counts are the new total', () => {
  // Re-pin (Reports Closing polish): parity 5,223 → 5,229 — the item adds exactly one i18n key, dash_khata_open ('Open Khata Closing ›'), EN + UR. The Reports Register polish (+5 keys) merged first, so this re-pin lands at 5,231 (was 5,229 via Reports Closing).
  // Re-pin (Bill card rebase 2026-11-23): parity 5,229 → 5,231 — L adds 2 keys, prof_hist_snapshot_footnote + prof_hist_due_on, EN + UR.
  // Re-pin (Billing history rebase 2026-11-23): parity 5,231 → 5,234 — M adds 3 keys, prof_hist_empty_months + prof_hist_mark_paid + prof_hist_empty_custom, EN + UR.
  // Re-pin (Recovery Pipeline redesign 2026-11-24): parity 5,234 → 5,271 — the item adds exactly one i18n key, dash_pending_manual_empty, EN + UR.
  // Re-pin (Receipt screenshot history 2026-12-01): parity 5,271 → 5,290 — the item adds 19 i18n keys, receipt_img_* (filter/search/badge/refresh/delete/toasts/device-note/stale/empty/dialog/note/evicted), EN + UR.
  // Re-pin (WhatsApp Templates 5 upgrades 2026-12-06): parity 5,317 → 5,320 — the item adds 3 i18n keys, select_zone + select_waada_tier + select_template, EN + UR.
  assert.equal(Object.keys(TRANSLATIONS.en).length, 5320);
  assert.equal(Object.keys(TRANSLATIONS.ur).length, 5320);
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

test('pickers: the three filters are picker triggers over hidden value-store selects, and the language is a segmented toggle', () => {
  // Zone / tier / template: the native <select> stays hidden as the value
  // store; the visible control is a trigger button that opens the picker.
  for (const [selectId, triggerId] of [['waCampaignZone', 'waCampaignZoneTrigger'], ['waCampaignTier', 'waCampaignTierTrigger'], ['waCampaignTemplate', 'waCampaignTemplateTrigger']]) {
    assert.ok(waView.includes(`id="${selectId}"`), `${selectId} exists`);
    const selectTag = waView.slice(waView.indexOf(`id="${selectId}"`), waView.indexOf('>', waView.indexOf(`id="${selectId}"`)));
    assert.ok(selectTag.includes('hidden'), `${selectId} is hidden`);
    assert.ok(waView.includes(`id="${triggerId}"`), `${triggerId} exists`);
    assert.ok(waView.includes(`data-wa-picker-for="${selectId}"`), `${triggerId} is wired to ${selectId}`);
  }
  // The language select is gone — replaced by the studio's segmented toggle.
  assert.ok(!waView.includes('id="waCampaignLang"'), 'no language <select> remains');
  assert.ok(waView.includes('wa-campaign-lang'), 'campaign language toggle exists');
  assert.ok(waView.includes('data-wa-campaign-lang="roman"'), 'Roman Urdu toggle button');
  assert.ok(waView.includes('data-wa-campaign-lang="urdu"'), 'Urdu toggle button');
  // Zone + tier share a 2-column row; template + toggle span both columns.
  assert.equal((waView.match(/wa-toolbar-full/g) || []).length, 2, 'template + toggle span the full row');
});

test('studio: placeholders are tappable chips and Save is full-width 42px', () => {
  assert.ok(studioSrc.includes('class="wa-placeholder-chips"'), 'chip row exists');
  assert.ok(studioSrc.includes('class="wa-placeholder-chip"'), 'chip buttons exist');
  assert.ok(studioSrc.includes('data-wa-placeholder="${key}"'), 'one chip per placeholder key');
  assert.ok(studioSrc.includes("addEventListener('mousedown'"), 'chips use mousedown (keeps the caret)');
  assert.ok(studioSrc.includes('event.preventDefault()'), 'mousedown prevents the blur');
  assert.ok(studioSrc.includes('insertWaPlaceholder(area, chip.dataset.waPlaceholder)'), 'insert goes through the caret helper');
  assert.ok(!studioSrc.includes('Placeholders: ${'), 'no plain-text placeholder line remains');
  assert.ok(stylesSrc.includes('#waStudioCards [data-wa-save]{width:100%;height:42px}'), 'Save is full-width 42px');
  assert.ok(stylesSrc.includes('button:not([hidden])[data-wa-save] { min-height: 42px !important; }'), 'Save defeater beats the 44px floor');
});
