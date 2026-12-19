import{a as k}from"./chunk-YLDGKUNO.js";import{Cq as $,Fr as H,Te as X,Ze as K,c as j,d as L,f as V,gh as x,hh as G,pr as P,rr as _,uh as U,ur as z,vb as W,vh as F}from"./chunk-G2Y5G6AV.js";var re="Asia/Karachi";function T(s=new Date){let e=s instanceof Date?s:new Date(s),n=Object.fromEntries(new Intl.DateTimeFormat("en-US",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:re}).formatToParts(e).filter(a=>a.type!=="literal").map(a=>[a.type,a.value]));return`${n.year}-${n.month}-${n.day}`}var ne="easypaisaInbox.items",ae="easypaisaInbox.settings",Y=2e3,M={sheetUrl:"",ownerNumber:"",autoMatchPhone:!0};function R(){try{let s=localStorage.getItem(ae);if(!s)return{...M};let e=JSON.parse(s);return{sheetUrl:typeof e.sheetUrl=="string"?e.sheetUrl.trim():M.sheetUrl,ownerNumber:typeof e.ownerNumber=="string"&&x(e.ownerNumber)||M.ownerNumber,autoMatchPhone:e.autoMatchPhone!==!1}}catch{return{...M}}}function oe(s){try{let e=R(),n={...e,...s,ownerNumber:x(s.ownerNumber||e.ownerNumber)};return localStorage.setItem(ae,JSON.stringify(n)),n}catch{return{...M,...s}}}function J(){try{let s=localStorage.getItem(ne);if(!s)return[];let e=JSON.parse(s);return Array.isArray(e)?e:[]}catch{return[]}}function ie(s=[]){let e=Array.isArray(s)?s:[],n=e.filter(l=>!l?.recorded),a=e.filter(l=>l?.recorded);if(n.length>Y)return{saved:e,dropped:0,droppedUnrecorded:0,droppedRecorded:0,wouldDropUnrecorded:!0};let r=Y-n.length,o=[...a].sort((l,c)=>{let m=l.datetimeIso||l.date||"";return(c.datetimeIso||c.date||"").localeCompare(m)||S(c).localeCompare(S(l))}),d=new Set(o.slice(0,r)),i=e.filter(l=>!l?.recorded||d.has(l)),t=a.length-d.size;return{saved:i,dropped:t,droppedUnrecorded:0,droppedRecorded:t,wouldDropUnrecorded:!1}}function N(s){let e=ie(s);if(e.wouldDropUnrecorded)return{...e,ok:!1,refused:!0};try{return localStorage.setItem(ne,JSON.stringify(e.saved)),{...e,ok:!0,refused:!1}}catch{return{saved:[],dropped:0,droppedUnrecorded:0,droppedRecorded:0,wouldDropUnrecorded:!1,ok:!1,refused:!1}}}function A(s){let e=s?.dropped||0;return e>0?` \xB7 ${e} dropped at cap`:""}function de(s=[],e=new Date){let n=T(e),a=n.slice(0,7),r=0,o=0,d=0,i=0,t=0,l=0,c=0,m=0,b=0,u=0,v=0,f=0,w=0;for(let y of s){let h=Number(y.amount||0),I=y.amount!==null&&y.amount!==void 0&&y.amount!==""&&!Number.isFinite(Number(y.amount));I&&w++;let D=y.date||(y.datetimeIso?y.datetimeIso.slice(0,10):""),C=D===n,g=D.slice(0,7)===a;y.status==="Needs review"&&f++,y.direction==="Received"?(I||(b+=h,C&&(r+=h),g&&(t+=h)),C&&o++,g&&l++,y.recorded||v++):y.direction==="Sent"&&(I||(u+=h,C&&(d+=h),g&&(c+=h)),C&&i++,g&&m++)}return{today:{date:n,received:Math.round(r*100)/100,receivedCount:o,sent:Math.round(d*100)/100,sentCount:i},month:{month:a,received:Math.round(t*100)/100,receivedCount:l,sent:Math.round(c*100)/100,sentCount:m},total:{received:Math.round(b*100)/100,sent:Math.round(u*100)/100,unrecordedCount:v,needsReviewCount:f,unreadableCount:w,totalCount:s.length}}}function Z(s,e=[]){let n={match:null,matches:[],ambiguous:!1};if(!s||!Array.isArray(e))return n;let a=x(s);if(!a)return n;let r=[],o=new Set;for(let d of e){if(!d||d.archived)continue;[x(d.phone),x(d.customerPhone)].includes(a)&&!o.has(d.id)&&(o.add(d.id),r.push(d))}return{match:r.length===1?r[0]:null,matches:r,ambiguous:r.length>1}}var le=new Set(["mr","mrs","miss","ms","dr","ch","chaudhry","chaudhary","raja","malik","haji","mian","syed","shah","bibi","begum"]);function Q(s){return!s||typeof s!="string"?"":String(s).normalize("NFKC").toLowerCase().replace(/[.,;:'"()\[\]{}]/g," ").replace(/[^a-z0-9\s]/g," ").split(/\s+/).filter(Boolean).filter(n=>!le.has(n)).join(" ")}function Ce(s,e=[]){let n={match:null,matches:[],ambiguous:!1},a=Q(s);if(!a||!Array.isArray(e))return n;let r=a.split(" "),o=[];for(let t of e){if(!t||t.archived)continue;let l=Q(t.name||"");l&&o.push({customer:t,norm:l})}let d=o.filter(t=>t.norm===a).map(t=>t.customer);if(d.length)return{match:d.length===1?d[0]:null,matches:d,ambiguous:d.length>1};let i=o.filter(t=>{let l=new Set(t.norm.split(" "));return r.every(c=>l.has(c))}).map(t=>t.customer);return{match:i.length===1?i[0]:null,matches:i,ambiguous:i.length>1}}function O(s,e,n=new Date){let a=T(n).slice(0,7);if(!s||!Array.isArray(s.bills))return a;let r=[...s.bills].sort((d,i)=>d.month.localeCompare(i.month)),o=null;try{o=H({customers:[s]})}catch{o=null}for(let d of r)if(o){let i=o.forMonth(s.id,d.month)?.balanceDueCents;if(typeof i=="number"&&i>0)return d.month}else{let i=Number(d.dueAmount||0),t=(d.payments??[]).filter(l=>l?.voided!==!0).reduce((l,c)=>l+Number(c.amount||0),0);if(i>t||d.status==="pending")return d.month}return e&&/^\d{4}-\d{2}/.test(e)?e.slice(0,7):a}function S(s){return!s||typeof s!="object"?"":s.mergeKey||s.txnId||""}function ce(s){let e=[s?.date||s?.datetimeIso||"",String(s?.amount??""),s?.senderName||"",s?.senderNumber||"",s?.rawText||""].join("|");return`INBOX-REVIEW-${G(e)}`}function ee(s){let e={...s};return!e.txnId&&!e.mergeKey&&(e.mergeKey=ce(e)),e.txnId||(e.status="Needs review"),e}function ue(s,e){let n=[],a=o=>o==null||o===""?"\u2014":String(o),r=o=>o==null||o===""?"":Number(o);return r(s.amount)!==r(e.amount)&&n.push(`amount ${a(s.amount)} \u2192 ${a(e.amount)}`),(s.senderName||"")!==(e.senderName||"")&&n.push(`sender '${s.senderName||""}' \u2192 '${e.senderName||""}'`),(s.senderNumber||"")!==(e.senderNumber||"")&&n.push(`sender number '${s.senderNumber||""}' \u2192 '${e.senderNumber||""}'`),(s.date||"")!==(e.date||"")&&n.push(`date ${s.date||""} \u2192 ${e.date||""}`),n.length?`Re-import changed ${n.join("; ")}`:null}function B(s){let e=s?.kept??0,n=s?.dropped??0,a=s?.duplicates??0;return`kept ${e} \xB7 dropped ${n} (no TID) \xB7 ${a} duplicates`}function E(s=[],e=[]){let n=new Map,a=0,r=0,o=0;for(let i of s){if(!i||typeof i!="object")continue;let t=ee(i);n.set(S(t),t)}for(let i of e){if(!i||typeof i!="object"){r++;continue}let t=ee(i),l=S(t),c=n.get(l);if(c){o++;let m={...t,recorded:c.recorded||!1,recordedPaymentId:c.recordedPaymentId||null,recordedMonth:c.recordedMonth||null,recordedCustomerId:c.recordedCustomerId||null};c.recorded?(m.amount=c.amount,m.senderName=c.senderName,m.senderNumber=c.senderNumber,m.date=c.date,m.datetime=c.datetime,m.datetimeIso=c.datetimeIso,m.importConflict=ue(c,t)):m.importConflict=null,n.set(l,m)}else a++,n.set(l,{...t,importConflict:t.importConflict??null})}return{items:Array.from(n.values()).sort((i,t)=>{let l=i.datetimeIso||i.date||"";return(t.datetimeIso||t.date||"").localeCompare(l)||S(t).localeCompare(S(i))}),kept:a,dropped:r,duplicates:o}}function xe(s=[],e=[]){return E(s,e).items}function te(s=[],e={},n=null,a=new Date){let r=(e.query||"").trim().toLowerCase(),o=e.direction||"all",d=e.status||"all",i=e.dateRange||"all",t=T(a),l=t.slice(0,7);return s.filter(c=>{if(o!=="all"&&c.direction?.toLowerCase()!==o.toLowerCase())return!1;if(d==="recorded"){if(!(c.recorded||n&&c.txnId&&P(n,c.txnId)))return!1}else if(d==="unrecorded"){if(c.recorded||n&&c.txnId&&P(n,c.txnId)||c.direction!=="Received")return!1}else if(d==="review"&&c.status!=="Needs review")return!1;let m=c.date||(c.datetimeIso?c.datetimeIso.slice(0,10):"");if(i==="today"){if(m!==t)return!1}else if(i==="month"&&!m.startsWith(l))return!1;if(r){let b=(c.txnId||"").toLowerCase().includes(r),u=(c.senderName||"").toLowerCase().includes(r)||(c.senderNumber||"").includes(r),v=(c.receiverName||"").toLowerCase().includes(r)||(c.receiverNumber||"").includes(r),f=String(c.amount||"").includes(r);if(!b&&!u&&!v&&!f)return!1}return!0})}function pe({state:s,txn:e,customerId:n,month:a,referenceDate:r=new Date,method:o="Easypaisa",screenshot:d}){if(!s||!Array.isArray(s.customers))throw new Error("Invalid app state");if(!e||!e.txnId)throw new Error("Invalid transaction record: missing transaction ID");let i=Number(e.amount);if(!Number.isFinite(i)||i<=0)throw new Error("Invalid transaction amount for payment recording");let t=P(s,e.txnId);if(t)throw new Error(`Transaction ${e.txnId} was already recorded for #${t.customerNumber} ${t.customerName} in ${t.month}.`);let l=s.customers.find(h=>h.id===n);if(!l)throw new Error("Selected customer not found in CRM");if(l.archived)throw new Error("Archived customers cannot receive payments. Unarchive the customer first.");let c=e.date||T(r),m=a||O(l,c,r),b={date:c,amount:i,method:o,paidBy:(e.senderName||l.name).slice(0,100),transactionId:e.txnId,...typeof d=="string"&&d.startsWith("data:image/")?{screenshot:d}:{}},u=_(s,n,m,b,r),f=u.customers.find(h=>h.id===n)?.bills?.find(h=>h.month===m),w=f?.payments?.find(h=>h.transactionId===e.txnId)||f?.payments?.[f.payments.length-1],y={...e,recorded:!0,recordedPaymentId:w?.id||null,recordedMonth:m,recordedCustomerId:n};return{nextState:u,payment:w,txn:y}}function me({customers:s=[],month:e,settlements:n=[],suspenseEntries:a=[]}={}){let r=W(s,e,n),o=new Set;for(let l of Array.isArray(s)?s:[])for(let c of Array.isArray(l?.bills)?l.bills:[])for(let m of Array.isArray(c?.payments)?c.payments:[])m?.voided===!0&&m.id&&o.add(m.id);let d=r.pendingVerification.filter(l=>!o.has(l.paymentId)),i=r.duplicateGroups.map(l=>({...l,payments:l.payments.filter(c=>!o.has(c.paymentId))})).filter(l=>l.payments.length>=2),t=X(a);return{month:e,pending:d,duplicateGroups:i,unclaimed:t}}var q=class{constructor(e={}){this.options=e,this.container=null,this.items=[],this.filters={query:"",direction:"all",status:"all",dateRange:"all"},this.selectedCustomerMatches=new Map,this.capDroppedTotal=0}init(){this.container=document.getElementById("easypaisaView"),this.container&&(this.items=J(),this.render(),this.bindEvents(),window.addEventListener("hashchange",()=>{window.location.hash.includes("easypaisa")&&this.refresh()}))}getState(){return typeof this.options.getState=="function"?this.options.getState():window.quickCollectModalController?.getState?window.quickCollectModalController.getState():null}commitState(e){if(typeof this.options.onSaveState=="function"){this.options.onSaveState(e);return}window.quickCollectModalController?.commitState&&window.quickCollectModalController.commitState(e)}notify(e,n={}){typeof window.toast=="function"?window.toast(e,n):console.log(`[Inbox Toast] ${e}`)}applySaveResult(e){return e?.ok&&(this.items=e.saved,e.dropped>0&&(this.capDroppedTotal+=e.dropped)),e}async confirm(e){return typeof window.appConfirm=="function"?await window.appConfirm(e):window.confirm(e.message||"Are you sure?")}refresh(){this.items=J(),this.render()}async syncSheet(){let e=R();if(!e.sheetUrl){this.openSettingsModal(),this.notify("Please enter your Google Sheet published CSV link first.",{type:"info",title:"Setup Needed"});return}let n=this.container.querySelector("#easypaisaSyncBtn");n&&(n.disabled=!0,n.textContent="Syncing...");try{this.notify("Fetching Easypaisa sheet CSV...",{type:"info"});let a=await fetch(e.sheetUrl,{cache:"no-cache"});if(!a.ok)throw new Error(`Failed to fetch sheet (HTTP ${a.status})`);let r=await a.text(),o=F(r,{ownerNumber:e.ownerNumber});if(!o.length){this.notify("Sheet reached, but no transaction rows were found.",{type:"warning"});return}let d=E(this.items,o),i=this.applySaveResult(N(d.items));if(!i.ok&&i.refused){this.notify("Inbox full \u2014 record or clear older transfers first.",{type:"warning"});return}if(!i.ok){this.items=d.items,this.render(),this.notify("Inbox could not be saved \u2014 storage may be full. The new rows are shown but not stored; free space and re-sync.",{type:"error"});return}this.render(),this.notify(`Synced ${o.length} transactions from Google Sheet \u2014 ${B(d)}${A(i)}.`,{type:"success",title:"Sheet Synced"})}catch(a){this.notify(`Sync failed: ${a.message}`,{type:"error",title:"Sync Error"})}finally{n&&(n.disabled=!1,n.textContent="Sync Sheet")}}render(){if(!this.container)return;let e=R(),n=this.getState(),a=de(this.items),r=te(this.items,this.filters,n),o=n?.customers?.filter(d=>!d.archived)||[];this.pruneStaleCustomerMatches(o),this.container.innerHTML=`
      <div class="easypaisa-inbox-shell">
        <!-- Top Action Bar -->
        <div class="easypaisa-top-bar">
          <div class="easypaisa-top-actions">
            <button type="button" id="easypaisaSyncBtn" class="primary-button easypaisa-btn-sync">
              <span aria-hidden="true">\u21BB</span> Sync Sheet
            </button>
            <button type="button" id="easypaisaImportManualBtn" class="secondary-button">
              <span class="ds-icon-tile ds-icon-tile--sm" aria-hidden="true">${k("ClipboardList",14)}</span> Paste SMS / CSV
            </button>
            <button type="button" id="easypaisaSettingsBtn" class="secondary-button" title="Configure Sheet URL & Owner Number" aria-label="Configure Sheet URL & Owner Number">
              <span aria-hidden="true">\u2699</span>
            </button>
          </div>
        </div>

        <!-- KPI Summary Cards -->
        <div class="easypaisa-kpi-grid">
          <div class="easypaisa-kpi-card highlight-green">
            <div class="kpi-label">Today Received</div>
            <div class="kpi-value">${$(a.today.received)}</div>
            <div class="kpi-sub">${a.today.receivedCount} incoming payment(s)</div>
          </div>
          <div class="easypaisa-kpi-card highlight-blue">
            <div class="kpi-label">Today Sent</div>
            <div class="kpi-value">${$(a.today.sent)}</div>
            <div class="kpi-sub">${a.today.sentCount} outgoing transfer(s)</div>
          </div>
          <div class="easypaisa-kpi-card highlight-green">
            <div class="kpi-label">This Month Received</div>
            <div class="kpi-value">${$(a.month.received)}</div>
            <div class="kpi-sub">${a.month.receivedCount} incoming transfer(s)</div>
          </div>
          <div class="easypaisa-kpi-card highlight-blue">
            <div class="kpi-label">Inbox Status</div>
            <div class="kpi-value">${a.total.unrecordedCount} Pending</div>
            <div class="kpi-sub">${a.total.totalCount} total (${a.total.needsReviewCount} review)${a.total.unreadableCount>0?` \xB7 ${a.total.unreadableCount} unreadable amount${a.total.unreadableCount===1?"":"s"}`:""}${this.capDroppedTotal>0?` \xB7 ${this.capDroppedTotal} dropped at cap`:""}</div>
          </div>
        </div>

        <!-- Wallet review: the ledger's unverified digital payments,
             duplicate TIDs and unclaimed suspense, reviewable here.
             Rendered only when there is something to review. -->
        ${this.renderWalletReview(n)}

        <!-- Filter & Search Toolbar: hidden while the inbox itself is
             empty \u2014 there is nothing to search or filter yet. -->
        ${this.items.length===0?"":`
        <div class="easypaisa-filter-toolbar">
          <div class="filter-search-group">
            <input type="search" id="easypaisaSearchInput" class="easypaisa-search-input" placeholder="Search by TID, name, phone, or amount" value="${p(this.filters.query)}">
          </div>
          <div class="filter-selects-group">
            <select id="easypaisaFilterDirection" class="table-filter-select">
              <option value="all" ${this.filters.direction==="all"?"selected":""}>All Directions</option>
              <option value="Received" ${this.filters.direction==="Received"?"selected":""}>Received (Incoming)</option>
              <option value="Sent" ${this.filters.direction==="Sent"?"selected":""}>Sent (Outgoing)</option>
            </select>
            <select id="easypaisaFilterStatus" class="table-filter-select">
              <option value="all" ${this.filters.status==="all"?"selected":""}>All Statuses</option>
              <option value="unrecorded" ${this.filters.status==="unrecorded"?"selected":""}>Unrecorded Only</option>
              <option value="recorded" ${this.filters.status==="recorded"?"selected":""}>Recorded on Ledger</option>
              <option value="review" ${this.filters.status==="review"?"selected":""}>Needs Review</option>
            </select>
            <select id="easypaisaFilterDate" class="table-filter-select">
              <option value="all" ${this.filters.dateRange==="all"?"selected":""}>All Dates</option>
              <option value="today" ${this.filters.dateRange==="today"?"selected":""}>Today</option>
              <option value="month" ${this.filters.dateRange==="month"?"selected":""}>This Month</option>
            </select>
            ${this.filters.query||this.filters.direction!=="all"||this.filters.status!=="all"||this.filters.dateRange!=="all"?'<button type="button" id="easypaisaClearFiltersBtn" class="secondary-button table-filter-clear">Clear</button>':""}
          </div>
        </div>`}

        <!-- Transactions Container -->
        <div class="easypaisa-list-container">
          ${r.length===0?this.renderEmptyState():this.renderTransactionsList(r,o,n)}
        </div>
      </div>

      <!-- Settings Dialog -->
      <dialog id="easypaisaSettingsModal" class="modal-dialog easypaisa-modal">
        <div class="modal-heading">
          <h2>Easypaisa Sheet Settings</h2>
          <button type="button" class="close-btn" data-close-settings aria-label="Close">${k("X",16)}</button>
        </div>
        <form id="easypaisaSettingsForm" class="easypaisa-form">
          <div class="form-group">
            <label for="settingSheetUrl">Published Google Sheet CSV URL</label>
            <input type="url" id="settingSheetUrl" name="sheetUrl" class="form-input" placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv" value="${p(e.sheetUrl)}">
            <small class="form-hint">Publish your Google Sheet: File &gt; Share &gt; Publish to web &gt; Select 'Easypaisa Transactions' sheet tab &gt; CSV.</small>
          </div>
          <div class="form-group">
            <label for="settingOwnerNumber">Your Registered Easypaisa Mobile Number <span class="required-star" aria-hidden="true">*</span></label>
            <input type="tel" id="settingOwnerNumber" name="ownerNumber" class="form-input" placeholder="Your Easypaisa number, e.g. 03XX-XXXXXXX" value="${p(e.ownerNumber)}" required>
            <small class="form-hint">Used to automatically classify transfers as Received vs Sent.</small>
          </div>
          <div class="modal-actions">
            <button type="submit" class="primary-button btn-neon-glass">Save Settings</button>
            <button type="button" class="secondary-button btn-glass-secondary" data-close-settings>Cancel</button>
          </div>
        </form>
      </dialog>

      <!-- Manual Import Modal -->
      <dialog id="easypaisaImportModal" class="modal-dialog easypaisa-modal">
        <div class="modal-heading">
          <h2>Import Easypaisa Transactions</h2>
          <button type="button" class="close-btn" data-close-import aria-label="Close">${k("X",16)}</button>
        </div>
        <div class="easypaisa-import-content">
          <div class="import-section">
            <h3>Option A: Paste Notification Email or SMS Text</h3>
            <textarea id="manualPasteInput" class="form-textarea" rows="6" placeholder="Paste standard Easypaisa notification email or SMS text here..."></textarea>
            <button type="button" id="manualPasteSubmitBtn" class="primary-button">Parse &amp; Add</button>
          </div>
          <hr class="modal-separator">
          <div class="import-section">
            <h3>Option B: Upload CSV File</h3>
            <input type="file" id="csvFileInput" accept=".csv,text/csv" class="form-file-input">
          </div>
          <hr class="modal-separator">
          <div class="import-section">
            <h3>Option C: Upload PDF Statement</h3>
            <input type="file" id="pdfFileInput" accept=".pdf,application/pdf" class="form-file-input">
            <small class="form-hint">Extracts transaction rows from Easypaisa monthly statements.</small>
          </div>
        </div>
        <div class="modal-actions">
          <button type="button" class="secondary-button btn-glass-secondary" data-close-import>Close</button>
        </div>
      </dialog>
    `}renderWalletReview(e){if(!e||!Array.isArray(e.customers))return"";let n=T(new Date).slice(0,7),a=me({customers:e.customers,month:n,suspenseEntries:K()}),{pending:r,duplicateGroups:o,unclaimed:d}=a;if(r.length===0&&o.length===0&&d.length===0)return"";let i=[];return r.length>0&&i.push(`${r.length} pending verification`),o.length>0&&i.push(`${o.length} duplicate TID${o.length===1?"":"s"}`),d.length>0&&i.push(`${d.length} unclaimed suspense`),`
      <section class="easypaisa-wallet-review" aria-label="Wallet review">
        <div class="wallet-review-heading">
          <div>
            <h3>Wallet review \u2014 ${p(n)}</h3>
            <p>${p(i.join(" \xB7 "))} \xB7 from the ledger, not the inbox sync</p>
          </div>
          <button type="button" class="secondary-button wallet-review-open-ledger" data-open-wallet-ledger>Open ledger</button>
        </div>
        ${r.length>0?`
        <div class="wallet-review-group">
          <h4>Unverified digital payments</h4>
          ${r.map(t=>`
          <article class="wallet-review-row">
            <div class="wallet-review-main">
              <strong>#${p(String(t.customerNumber))} ${p(t.customerName)}</strong>
              <span>${p(t.date)} \xB7 ${p(t.method)}${t.transactionId?` \xB7 TID ${p(t.transactionId)}`:""}${t.senderLabel?` \xB7 ${p(t.senderLabel)}`:""}</span>
            </div>
            <div class="wallet-review-side">
              <strong class="wallet-review-amount">${p($(t.amount))}</strong>
              <button type="button" class="secondary-button wallet-review-verify" data-wallet-toggle="${p(t.customerId)}|${p(t.billMonth)}|${p(t.paymentId)}|verified">Mark verified \u2713</button>
            </div>
          </article>`).join("")}
        </div>`:""}
        ${o.length>0?`
        <div class="wallet-review-group">
          <h4>Duplicate TIDs \u2014 check before re-logging</h4>
          ${o.map(t=>`
          <article class="wallet-review-dup">
            <p><strong>\u26A0\uFE0F Duplicate TID ${p(t.displayTid)}</strong></p>
            <ul>${t.payments.map(l=>`<li>#${p(String(l.customerNumber))} ${p(l.customerName)} \xB7 ${p(l.date)} \xB7 ${p($(l.amount))} \xB7 ${p(l.method)}</li>`).join("")}</ul>
            <p class="wallet-review-note">The same TID is logged more than once. Correct or delete the extra payment from the customer profile \u2014 do not log it again.</p>
          </article>`).join("")}
        </div>`:""}
        ${d.length>0?`
        <div class="wallet-review-group">
          <h4>Unclaimed suspense transfers</h4>
          ${d.map(t=>`
          <article class="wallet-review-row">
            <div class="wallet-review-main">
              <strong>${p(t.wallet||"Wallet")} \xB7 ${p(t.suspenseId||"")}</strong>
              <span>${p(t.date||"")}${t.tid?` \xB7 TID ${p(t.tid)}`:""}${t.senderName?` \xB7 ${p(t.senderName)}`:""}</span>
            </div>
            <div class="wallet-review-side">
              <strong class="wallet-review-amount">${p($(t.amount))}</strong>
              <button type="button" class="secondary-button" data-suspense-review>Review &amp; claim</button>
            </div>
          </article>`).join("")}
        </div>`:""}
      </section>
    `}renderEmptyState(){return`
      <div class="easypaisa-empty-state">
        <div class="empty-icon">${k("Inbox",40)}</div>
        <h3>No Easypaisa transactions found</h3>
        <p>Sync your Google Sheet or paste an Easypaisa email to populate the inbox.</p>
        <div class="empty-actions">
          <button type="button" class="secondary-button" id="emptyPasteBtn">Paste SMS / CSV</button>
        </div>
      </div>
    `}renderTransactionsList(e,n,a){return`
      <div class="easypaisa-table-card">
        <table class="easypaisa-table">
          <thead>
            <tr>
              <th>Status / Date</th>
              <th>Transaction ID</th>
              <th>Direction</th>
              <th>Amount</th>
              <th>Counterparty</th>
              <th>Customer Matching</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${e.map(r=>this.renderTransactionRow(r,n,a)).join("")}
          </tbody>
        </table>
      </div>
    `}renderTransactionRow(e,n,a){let r=e.recorded||a&&e.txnId&&P(a,e.txnId),o=e.direction==="Received",d=e.status==="Needs review",i=null,t=!1,l=this.selectedCustomerMatches.get(S(e));if(l)i=n.find(u=>u.id===l);else if(r&&typeof r=="object"&&r.customerId)i=n.find(u=>u.id===r.customerId);else if(e.recordedCustomerId)i=n.find(u=>u.id===e.recordedCustomerId);else if(o&&e.senderNumber){let u=Z(e.senderNumber,n);i=u.match,t=u.ambiguous}if(r&&!i){let u=l||r&&typeof r=="object"&&r.customerId||e.recordedCustomerId;u&&(i=(a?.customers||[]).find(v=>v.id===u)||null)}let c=o?'<span class="badge badge-received">Received</span>':e.direction==="Sent"?'<span class="badge badge-sent">Sent</span>':'<span class="badge badge-review">Review</span>',m=r?'<span class="badge badge-recorded" title="Recorded on CRM ledger">\u2713 Recorded</span>':d?'<span class="badge badge-review">Needs review</span>':o?'<span class="badge badge-pending">Unrecorded</span>':'<span class="badge badge-sent">Sent Transfer</span>',b=i?O(i,e.date||e.datetimeIso?.slice(0,10)):"";return`
      <tr class="easypaisa-row ${r?"row-recorded":""}" data-txn-id="${p(S(e))}">
        <td class="col-date">
          <div class="date-primary">${p(e.date||e.datetime?.slice(0,11)||"")}</div>
          <div class="date-secondary">${p(e.datetime||"")}</div>
          <div class="row-status-mobile">${m}</div>
        </td>
        <td class="col-txnid">
          <code class="txnid-badge">${p(e.txnId||e.mergeKey||"")}</code>
          <div class="txnid-type">${p(e.type||"")}</div>
          ${e.importConflict?`<div class="import-conflict text-muted">${p(e.importConflict)}</div>`:""}
        </td>
        <td class="col-direction">
          ${c}
        </td>
        <td class="col-amount">
          <strong class="amount-val">${$(e.amount)}</strong>
          ${e.fee?`<span class="fee-val">Fee: ${$(e.fee)}</span>`:""}
        </td>
        <td class="col-party">
          ${o?`<div><strong>From:</strong> ${p(e.senderName||"Anonymous")}</div><div class="phone-num">${p(e.senderNumber||"")}</div>`:`<div><strong>To:</strong> ${p(e.receiverName||"Recipient")}</div><div class="phone-num">${p(e.receiverNumber||"")}</div>`}
        </td>
        <td class="col-match">
          ${r?`<div class="matched-cust-badge">\u2713 #${p(i?.customerNumber||"")} ${p(i?.name||"Customer")} (${p(e.recordedMonth||b)})</div>`:o?`<select class="easypaisa-customer-select" data-select-match="${p(S(e))}" aria-label="Match Customer">
                  <option value="">${i?`\u2713 Matched: #${i.customerNumber} ${i.name}`:t?"needs review \u2014 shared number":"-- Link to Customer --"}</option>
                  ${n.filter(u=>!u.archived).map(u=>`<option value="${p(u.id)}" ${i?.id===u.id?"selected":""}>#${p(u.customerNumber)} ${p(u.name)} (${p(u.area||"No Area")})</option>`).join("")}
                </select>`:'<span class="text-muted">\u2014</span>'}
        </td>
        <td class="col-actions">
          ${r?'<span class="text-success-label">Ledger Updated</span>':o&&!d&&e.txnId?`<button type="button" class="primary-button btn-record-payment" data-record-txn="${p(S(e))}">
                  Record Payment
                </button>`:d?'<span class="text-muted">Review Required</span>':'<span class="text-muted">Outgoing</span>'}
        </td>
      </tr>
    `}bindEvents(){this.container&&(this.container.addEventListener("click",async e=>{if(e.target.closest("#easypaisaSyncBtn")){this.syncSheet();return}if(e.target.closest("#easypaisaSettingsBtn")){this.openSettingsModal();return}if(e.target.closest("[data-close-settings]")){this.container.querySelector("#easypaisaSettingsModal")?.close();return}if(e.target.closest("#easypaisaImportManualBtn, #emptyPasteBtn")){let u=this.container.querySelector("#easypaisaImportModal");typeof u?.showModal=="function"?u.showModal():u?.setAttribute("open","");return}if(e.target.closest("[data-close-import]")){this.container.querySelector("#easypaisaImportModal")?.close();return}let n=e.target.closest("[data-wallet-toggle]");if(n){let[u,v,f,w]=n.dataset.walletToggle.split("|"),y=this.getState();if(!y){this.notify("Unable to access live CRM state.",{type:"error"});return}try{let h=z(y,u,v,f,w==="verified");this.commitState(h),this.render(),this.notify(w==="verified"?"Marked verified in statement.":"Marked pending verification.")}catch(h){this.notify(h.message,{type:"error"})}return}if(e.target.closest("[data-open-wallet-ledger]")){let u=document.getElementById("openWalletLedgerModalBtn");u?u.click():this.notify("Wallet ledger is not available on this screen.",{type:"info"});return}if(e.target.closest("[data-suspense-review]")){let u=typeof window<"u"?window.suspensePaymentsModalController:null;u?.open?u.open():this.notify("Suspense register is not available on this screen.",{type:"info"});return}if(e.target.closest("#easypaisaClearFiltersBtn")){this.filters={query:"",direction:"all",status:"all",dateRange:"all"},this.render();return}if(e.target.closest("#manualPasteSubmitBtn")){let u=this.container.querySelector("#manualPasteInput")?.value||"";if(!u.trim()){this.notify("Please paste email or SMS notification text.",{type:"warning"});return}let v=R(),f=U(u,{ownerNumber:v.ownerNumber});if(!f.length){this.notify("Could not detect any valid Easypaisa transactions.",{type:"error"});return}let w=E(this.items,f),y=this.applySaveResult(N(w.items));if(!y.ok&&y.refused){this.notify("Inbox full \u2014 record or clear older transfers first.",{type:"warning"});return}if(!y.ok){this.items=w.items,this.render(),this.notify("Inbox could not be saved \u2014 storage may be full. The new rows are shown but not stored; free space and re-import.",{type:"error"});return}let h=this.container.querySelector("#manualPasteInput");h&&(h.value=""),this.container.querySelector("#easypaisaImportModal")?.close(),this.render(),this.notify(`Parsed ${f.length} transaction(s) \u2014 ${B(w)}${A(y)}.`,{type:"success"});return}let a=e.target.closest("[data-record-txn]");if(!a)return;let r=a.dataset.recordTxn,o=this.items.find(u=>S(u)===r);if(!o)return;let d=this.getState();if(!d){this.notify("Unable to access live CRM state.",{type:"error"});return}let i=d.customers?.filter(u=>!u.archived)||[],t=this.selectedCustomerMatches.get(r);if(!t&&o.senderNumber){let u=Z(o.senderNumber,i);u.match&&(t=u.match.id)}if(!t){this.notify("Please choose a customer from the dropdown first.",{type:"warning"}),a.closest("tr")?.querySelector(".easypaisa-customer-select")?.focus();return}let l=i.find(u=>u.id===t);if(!l){if((d.customers||[]).find(v=>v.id===t)?.archived){this.notify("Archived customers cannot receive payments. Unarchive the customer first.",{type:"error"});return}this.notify("Selected customer not found.",{type:"error"});return}let c=o.date||T(new Date),m=O(l,c);if(await this.confirm({title:"Record Easypaisa Payment",message:`Record ${$(o.amount)} from #${l.customerNumber} ${l.name} for ${m}? (Txn ID: ${o.txnId})`,confirmLabel:"Record Payment",tone:"default"})){a.disabled=!0,a.textContent="Recording...";try{let u=pe({state:d,txn:o,customerId:t,month:m});this.commitState(u.nextState),this.items=this.items.map(f=>S(f)===r?u.txn:f),this.applySaveResult(N(this.items));let v={label:"Undo",onAction:()=>{try{let f=this.getState();if(!f)return;let h=(((f.customers||[]).find(g=>g&&g.id===t)?.bills||[]).find(g=>g&&g.month===m)?.payments||[]).find(g=>g&&g.id===u.payment.id);if(h&&(Array.isArray(h.ticketCharges)&&h.ticketCharges.length>0||Array.isArray(h.addonCharges)&&h.addonCharges.length>0)){this.notify("This payment settled a ticket charge \u2014 void it from the profile instead.",{type:"error"});return}let I=j(),{state:D,voidRecord:C}=V(f,t,m,u.payment.id,{voidReason:"Inbox recording undone"});if(this.commitState(D),!L([...I,C])){this.commitState(f),L(I),this.notify("Void log could not be saved \u2014 nothing was changed. Check storage and try again.",{type:"error"});return}this.items=this.items.map(g=>S(g)===r?{...g,recorded:!1,recordedPaymentId:null,recordedMonth:null,recordedCustomerId:null}:g),this.applySaveResult(N(this.items)),this.render(),this.notify("Payment voided. Ledger restored.",{type:"info"})}catch(f){this.notify(`Undo failed: ${f.message}`,{type:"error"})}}};this.notify(`Payment of ${$(o.amount)} recorded for #${l.customerNumber} ${l.name} (${m}).`,{type:"success",title:"Payment Recorded",actions:[v]}),this.render()}catch(u){this.notify(`Failed to record payment: ${u.message}`,{type:"error",title:"Payment Error"}),a.disabled=!1,a.textContent="Record Payment"}}}),this.container.addEventListener("change",async e=>{if(e.target.matches("#csvFileInput")){let a=e.target.files?.[0];if(!a)return;let r=new FileReader;r.onload=o=>{try{let d=o.target.result,i=R(),t=F(d,{ownerNumber:i.ownerNumber});if(!t.length){this.notify("No valid transaction rows found in CSV.",{type:"warning"});return}let l=E(this.items,t),c=this.applySaveResult(N(l.items));if(!c.ok&&c.refused){this.notify("Inbox full \u2014 record or clear older transfers first.",{type:"warning"});return}if(!c.ok){this.items=l.items,this.render(),this.notify("Inbox could not be saved \u2014 storage may be full. The new rows are shown but not stored; free space and re-import.",{type:"error"});return}this.container.querySelector("#easypaisaImportModal")?.close(),this.render(),this.notify(`Imported ${t.length} transaction(s) from CSV \u2014 ${B(l)}${A(c)}.`,{type:"success"})}catch(d){this.notify(`CSV import failed: ${d.message}`,{type:"error"})}},r.readAsText(a);return}if(e.target.matches("#pdfFileInput")){let a=e.target.files?.[0];if(!a)return;this.notify("Processing PDF statement...",{type:"info"});try{let r=await he(a),o=R(),d=U(r,{ownerNumber:o.ownerNumber});if(!d.length){this.notify("No recognizable transactions in PDF.",{type:"warning"});return}let i=E(this.items,d),t=this.applySaveResult(N(i.items));if(!t.ok&&t.refused){this.notify("Inbox full \u2014 record or clear older transfers first.",{type:"warning"});return}if(!t.ok){this.items=i.items,this.render(),this.notify("Inbox could not be saved \u2014 storage may be full. The new rows are shown but not stored; free space and re-import.",{type:"error"});return}this.container.querySelector("#easypaisaImportModal")?.close(),this.render(),this.notify(`Imported ${d.length} transaction(s) from statement \u2014 ${B(i)}${A(t)}.`,{type:"success"})}catch(r){this.notify(`PDF import error: ${r.message}`,{type:"error"})}return}if(e.target.matches("#easypaisaFilterDirection")){this.filters.direction=e.target.value,this.updateListOnly();return}if(e.target.matches("#easypaisaFilterStatus")){this.filters.status=e.target.value,this.updateListOnly();return}if(e.target.matches("#easypaisaFilterDate")){this.filters.dateRange=e.target.value,this.updateListOnly();return}let n=e.target.closest("[data-select-match]");if(n){let a=n.dataset.selectMatch,r=n.value;r?this.selectedCustomerMatches.set(a,r):this.selectedCustomerMatches.delete(a)}}),this.container.addEventListener("input",e=>{e.target.matches("#easypaisaSearchInput")&&(this.filters.query=e.target.value,this.updateListOnly())}),this.container.addEventListener("submit",e=>{if(e.target.matches("#easypaisaSettingsForm")){e.preventDefault();let n=e.target,a=n.sheetUrl.value.trim(),r=n.ownerNumber.value.trim();oe({sheetUrl:a,ownerNumber:r}),this.container.querySelector("#easypaisaSettingsModal")?.close(),this.notify("Settings saved. You can now sync your Google Sheet.",{type:"success"}),this.render()}}))}openSettingsModal(){let e=this.container?.querySelector("#easypaisaSettingsModal");e&&(typeof e.showModal=="function"?e.showModal():e.setAttribute("open",""))}pruneStaleCustomerMatches(e){for(let[n,a]of this.selectedCustomerMatches)e.some(r=>r.id===a)||this.selectedCustomerMatches.delete(n)}updateListOnly(){let e=this.getState(),n=e?.customers?.filter(o=>!o.archived)||[];this.pruneStaleCustomerMatches(n);let a=te(this.items,this.filters,e),r=this.container?.querySelector(".easypaisa-list-container");r&&(r.innerHTML=a.length===0?this.renderEmptyState():this.renderTransactionsList(a,n,e))}};async function he(s){if(typeof window<"u"&&window.pdfjsLib){let o=await s.arrayBuffer(),d=await window.pdfjsLib.getDocument({data:o}).promise,i="";for(let t=1;t<=d.numPages;t++){let m=(await(await d.getPage(t)).getTextContent()).items.map(b=>b.str);i+=m.join(" ")+`
`}return i}let e=await s.arrayBuffer(),a=new TextDecoder("latin1").decode(e),r=[...a.matchAll(/\((.*?)\)\s*Tj/g)].map(o=>o[1]);return r.length>0?r.join(" "):a}function p(s){return s==null?"":String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}function se(s={}){let e=new q(s);return e.init(),typeof window<"u"&&(window.paymentsInboxController=e),e}typeof window<"u"&&typeof document<"u"&&(document.readyState==="loading"?document.addEventListener("DOMContentLoaded",()=>se()):se());export{re as a,T as b,ne as c,ae as d,Y as e,M as f,R as g,oe as h,J as i,ie as j,N as k,A as l,de as m,Z as n,Q as o,Ce as p,O as q,S as r,ce as s,B as t,E as u,xe as v,te as w,pe as x,me as y,q as z,se as A};
