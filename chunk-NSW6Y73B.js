import{a as L}from"./chunk-UAHEWJSB.js";import{Dq as x,Gr as le,Te as se,Ze as re,c as ee,d as X,f as te,gh as R,hh as ae,ih as oe,qr as E,sr as ie,vb as ne,vh as G,vr as de,wh as _}from"./chunk-E4OZ2DWJ.js";var ve="Asia/Karachi",we=/[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u061c\u0640]/g;function h(t){return String(t??"").replace(we,"")}function D(t){if(t===!0||t===1)return!0;if(t===!1||t===0||t===null||t===void 0)return!1;if(typeof t=="string"){let e=h(t).trim().toLowerCase().replace(/[.!]+$/,"");if(["true","yes","y","1","01","recorded","archived","void","voided"].includes(e))return!0;if(["false","no","n","0","00","","unrecorded","active"].includes(e))return!1}return!!t}function M(t){return D(t?.recorded)}function Y(t){return D(t?.archived)}function C(t){if(t==null)return"";let e=h(t).trim();return/^(?:n\/?a|none|null|undefined|-|—|–|\(none\))\.?$/i.test(e)?"":e}function K(t){let e=h(t).trim(),n=/^(\d{4})[-/.](\d{1,2})$/.exec(e);if(!n)return"";let s=Number(n[2]);return s>=1&&s<=12?`${n[1]}-${String(s).padStart(2,"0")}`:""}function J(t){let e=h(t?.date||(t?.datetimeIso?String(t.datetimeIso).slice(0,10):"")).trim(),n=/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(e);if(!n)return e;let s=Number(n[2]),r=Number(n[3]);return s<1||s>12||r<1||r>31?e:`${n[1]}-${String(s).padStart(2,"0")}-${String(r).padStart(2,"0")}`}function W(t){return h(t?.datetimeIso||t?.date||"").trim()}function P(t){return h(t).replace(/[۰-۹]/g,e=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(e))).replace(/[٠-٩]/g,e=>String("٠١٢٣٤٥٦٧٨٩".indexOf(e)))}function k(t=new Date){let e=t instanceof Date?t:new Date(t);Number.isNaN(e.getTime())&&(e=new Date);let n=Object.fromEntries(new Intl.DateTimeFormat("en-US",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:ve}).formatToParts(e).filter(s=>s.type!=="literal").map(s=>[s.type,s.value]));return`${n.year}-${n.month}-${n.day}`}var ge="easypaisaInbox.items",be="easypaisaInbox.settings",ce=2e3,B={sheetUrl:"",ownerNumber:"",autoMatchPhone:!0};function A(){try{let t=localStorage.getItem(be);if(!t)return{...B};let e=JSON.parse(t);return{sheetUrl:typeof e.sheetUrl=="string"?e.sheetUrl.trim():B.sheetUrl,ownerNumber:typeof e.ownerNumber=="string"&&R(e.ownerNumber)||B.ownerNumber,autoMatchPhone:e.autoMatchPhone===void 0?!0:D(e.autoMatchPhone)}}catch{return{...B}}}function Se(t){try{let e=A(),n=t&&typeof t=="object"&&!Array.isArray(t)?t:{},s={sheetUrl:typeof n.sheetUrl=="string"?n.sheetUrl.trim():e.sheetUrl,ownerNumber:R(n.ownerNumber||e.ownerNumber),autoMatchPhone:n.autoMatchPhone===void 0?e.autoMatchPhone:D(n.autoMatchPhone)};return localStorage.setItem(be,JSON.stringify(s)),s}catch{return A()}}function ue(){try{let t=localStorage.getItem(ge);if(!t)return[];let e=JSON.parse(String(t).replace(/^\ufeff/,""));return Array.isArray(e)?e.filter(n=>n&&typeof n=="object"&&!Array.isArray(n)):[]}catch{return[]}}function $e(t=[]){let e=Array.isArray(t)?t:[],n=e.filter(d=>!M(d)),s=e.filter(d=>M(d));if(n.length>ce)return{saved:e,dropped:0,droppedUnrecorded:0,droppedRecorded:0,wouldDropUnrecorded:!0};let r=ce-n.length,i=[...s].sort((d,p)=>W(p).localeCompare(W(d))||I(p).localeCompare(I(d))),l=new Set(i.slice(0,r)),o=e.filter(d=>!M(d)||l.has(d)),a=s.length-l.size;return{saved:o,dropped:a,droppedUnrecorded:0,droppedRecorded:a,wouldDropUnrecorded:!1}}function T(t){let e=$e(t);if(e.wouldDropUnrecorded)return{...e,ok:!1,refused:!0};try{return localStorage.setItem(ge,JSON.stringify(e.saved)),{...e,ok:!0,refused:!1}}catch{return{saved:[],dropped:0,droppedUnrecorded:0,droppedRecorded:0,wouldDropUnrecorded:!1,ok:!1,refused:!1}}}function q(t){let e=Math.floor(Number(t?.dropped));return Number.isFinite(e)&&e>0?` · ${e} dropped at cap`:""}function Ie(t=[],e=new Date){let n=k(e),s=n.slice(0,7),r=0,i=0,l=0,o=0,a=0,d=0,p=0,u=0,S=0,c=0,g=0,y=0,b=0,$=(Array.isArray(t)?t:[]).filter(f=>f&&typeof f=="object"&&!Array.isArray(f));for(let f of $){let v=typeof f.amount=="string"?P(f.amount).trim():f.amount,F=typeof v=="string"&&/^[+-]?0x[0-9a-f]+$/i.test(v),N=F?0:Number(v||0),w=F||f.amount!==null&&f.amount!==void 0&&f.amount!==""&&!Number.isFinite(Number(v));w&&b++;let Z=J(f),O=Z===n,j=Z.slice(0,7)===s;h(f.status).trim().toLowerCase()==="needs review"&&y++;let Q=h(f.direction).trim().toLowerCase();Q==="received"?(w||(S+=N,O&&(r+=N),j&&(a+=N)),O&&i++,j&&d++,M(f)||g++):Q==="sent"&&(w||(c+=N,O&&(l+=N),j&&(p+=N)),O&&o++,j&&u++)}return{today:{date:n,received:Math.round(r*100)/100,receivedCount:i,sent:Math.round(l*100)/100,sentCount:o},month:{month:s,received:Math.round(a*100)/100,receivedCount:d,sent:Math.round(p*100)/100,sentCount:u},total:{received:Math.round(S*100)/100,sent:Math.round(c*100)/100,unrecordedCount:g,needsReviewCount:y,unreadableCount:b,totalCount:$.length}}}function pe(t,e=[]){let n={match:null,matches:[],ambiguous:!1};if(!t||!Array.isArray(e))return n;let s=R(t);if(!s)return n;let r=[],i=new Set;for(let l of e){if(!l||typeof l!="object"||Y(l))continue;let o=[R(l.phone),R(l.customerPhone)],a=l.id===null||l.id===void 0||l.id===""?l:String(l.id);o.includes(s)&&!i.has(a)&&(i.add(a),r.push(l))}return{match:r.length===1?r[0]:null,matches:r,ambiguous:r.length>1}}var Ce=new Set(["mr","mrs","miss","ms","dr","ch","chaudhry","chaudhary","raja","malik","haji","mian","syed","shah","bibi","begum"]);function me(t){return!t||typeof t!="string"||/^(?:n\/?a|none|null|undefined|-|—|–|\(none\))\.?$/i.test(h(t).trim())?"":h(t).normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[.,;:'"()\[\]{}]/g," ").replace(/[^a-z0-9\s]/g," ").split(/\s+/).filter(Boolean).filter(n=>!Ce.has(n)).join(" ")}function Fe(t,e=[]){let n={match:null,matches:[],ambiguous:!1},s=me(t);if(!s||!Array.isArray(e))return n;let r=s.split(" "),i=[],l=new Set;for(let d of e){if(!d||typeof d!="object"||Y(d))continue;let p=d.id===null||d.id===void 0||d.id===""?d:String(d.id);if(l.has(p))continue;l.add(p);let u=me(typeof d.name=="string"?d.name:"");u&&i.push({customer:d,norm:u})}let o=i.filter(d=>d.norm===s).map(d=>d.customer);if(o.length)return{match:o.length===1?o[0]:null,matches:o,ambiguous:o.length>1};let a=i.filter(d=>{let p=new Set(d.norm.split(" "));return r.every(u=>p.has(u))}).map(d=>d.customer);return{match:a.length===1?a[0]:null,matches:a,ambiguous:a.length>1}}function z(t,e,n=new Date){let s=k(n).slice(0,7);if(!t||!Array.isArray(t.bills))return s;let r=t.bills.filter(o=>o&&typeof o=="object"&&K(o.month)).map(o=>({...o,month:K(o.month)})).sort((o,a)=>o.month.localeCompare(a.month)),i=null;try{i=le({customers:[t]})}catch{i=null}for(let o of r)if(i){let a=i.forMonth(t.id,o.month)?.balanceDueCents;if(typeof a=="number"&&a>0)return o.month}else{let a=Number(P(o.dueAmount??"").replace(/[^0-9.+-]/g,"")||0),d=(Array.isArray(o.payments)?o.payments:[]).filter(p=>!D(p?.voided)).reduce((p,u)=>p+(Number(P(u?.amount??""))||0),0);if(a>d||h(o.status).trim().toLowerCase()==="pending")return o.month}let l=K(h(e).trim().slice(0,7));return l||s}function I(t){return!t||typeof t!="object"?"":C(t.mergeKey)||C(t.txnId)}function xe(t){let e=[t?.date||t?.datetimeIso||"",String(t?.amount??""),t?.senderName||"",t?.senderNumber||"",t?.rawText||""].join("|");return`INBOX-REVIEW-${ae(e)}`}function fe(t){let e={...t};return!C(e.txnId)&&!C(e.mergeKey)&&(e.mergeKey=xe(e)),C(e.txnId)||(e.status="Needs review"),e}function Ne(t,e){let n=[],s=i=>i==null||i===""?"—":String(i),r=i=>i==null||i===""?"":Number(i);return r(t.amount)!==r(e.amount)&&n.push(`amount ${s(t.amount)} → ${s(e.amount)}`),(t.senderName||"")!==(e.senderName||"")&&n.push(`sender '${t.senderName||""}' → '${e.senderName||""}'`),(t.senderNumber||"")!==(e.senderNumber||"")&&n.push(`sender number '${t.senderNumber||""}' → '${e.senderNumber||""}'`),(t.date||"")!==(e.date||"")&&n.push(`date ${t.date||""} → ${e.date||""}`),n.length?`Re-import changed ${n.join("; ")}`:null}function V(t){let e=i=>{let l=Math.floor(Number(i));return Number.isFinite(l)&&l>0?l:0},n=e(t?.kept),s=e(t?.dropped),r=e(t?.duplicates);return`kept ${n} · dropped ${s} (no TID) · ${r} duplicates`}function U(t=[],e=[]){let n=new Map,s=0,r=0,i=0;for(let o of Array.isArray(t)?t:[]){if(!o||typeof o!="object"||Array.isArray(o))continue;let a=fe(o);n.set(I(a),a)}for(let o of Array.isArray(e)?e:[]){if(!o||typeof o!="object"||Array.isArray(o)){r++;continue}let a=fe(o),d=I(a),p=n.get(d);if(p){i++;let u={...a,recorded:M(p),recordedPaymentId:p.recordedPaymentId||null,recordedMonth:p.recordedMonth||null,recordedCustomerId:p.recordedCustomerId||null};M(p)?(u.amount=p.amount,u.senderName=p.senderName,u.senderNumber=p.senderNumber,u.date=p.date,u.datetime=p.datetime,u.datetimeIso=p.datetimeIso,u.importConflict=Ne(p,a)):u.importConflict=null,n.set(d,u)}else s++,n.set(d,{...a,importConflict:a.importConflict??null})}return{items:Array.from(n.values()).sort((o,a)=>W(a).localeCompare(W(o))||I(a).localeCompare(I(o))),kept:s,dropped:r,duplicates:i}}function Oe(t=[],e=[]){return U(t,e).items}function he(t=[],e={},n=null,s=new Date){let r=e&&typeof e=="object"?e:{},i=h(r.query??"").trim().toLowerCase(),l=h(r.direction||"all").trim().toLowerCase()||"all",o=h(r.status||"all").trim().toLowerCase()||"all",a=h(r.dateRange||"all").trim().toLowerCase()||"all",d=k(s),p=d.slice(0,7);return(Array.isArray(t)?t:[]).filter(u=>{if(!u||typeof u!="object"||Array.isArray(u)||l!=="all"&&h(u.direction).trim().toLowerCase()!==l)return!1;if(o==="recorded"){if(!(M(u)||n&&C(u.txnId)&&E(n,C(u.txnId))))return!1}else if(o==="unrecorded"){if(M(u)||n&&C(u.txnId)&&E(n,C(u.txnId))||h(u.direction).trim().toLowerCase()!=="received")return!1}else if(o==="review"&&h(u.status).trim().toLowerCase()!=="needs review")return!1;let S=J(u);if(a==="today"){if(S!==d)return!1}else if(a==="month"&&!S.startsWith(p))return!1;if(i){let c=h(u.txnId??"").toLowerCase().includes(i),g=h(u.senderName??"").toLowerCase().includes(i)||h(u.senderNumber??"").includes(i),y=h(u.receiverName??"").toLowerCase().includes(i)||h(u.receiverNumber??"").includes(i),b=P(u.amount??"").includes(P(i));if(!c&&!g&&!y&&!b)return!1}return!0})}function Me({state:t,txn:e,customerId:n,month:s,referenceDate:r=new Date,method:i="Easypaisa",screenshot:l}){if(!t||!Array.isArray(t.customers))throw new Error("Invalid app state");if(!e||!C(e.txnId))throw new Error("Invalid transaction record: missing transaction ID");let o=C(e.txnId),a=oe(e.amount)??Number(P(e.amount??""));if(!Number.isFinite(a)||a<=0)throw new Error("Invalid transaction amount for payment recording");let d=E(t,o);if(d)throw new Error(`Transaction ${o} was already recorded for #${d.customerNumber} ${d.customerName} in ${d.month}.`);let p=t.customers.find(v=>v&&String(v.id)===String(n));if(!p)throw new Error("Selected customer not found in CRM");if(Y(p))throw new Error("Archived customers cannot receive payments. Unarchive the customer first.");let u=J(e)||k(r),S=K(s)||z(p,u,r),c={date:u,amount:a,method:i,paidBy:h(typeof e.senderName=="string"&&e.senderName.trim()?e.senderName:p.name||"").slice(0,100),transactionId:o,...typeof l=="string"&&l.startsWith("data:image/")?{screenshot:l}:{}},g=ie(t,p.id,S,c,r),b=g.customers.find(v=>String(v.id)===String(p.id))?.bills?.find(v=>v.month===S),$=b?.payments?.find(v=>C(v.transactionId)===o)||b?.payments?.[b.payments.length-1],f={...e,recorded:!0,recordedPaymentId:$?.id||null,recordedMonth:S,recordedCustomerId:p.id};return{nextState:g,payment:$,txn:f}}function Ae({customers:t=[],month:e,settlements:n=[],suspenseEntries:s=[]}={}){let r=ne(Array.isArray(t)?t:[],e,Array.isArray(n)?n:[]),i=new Set;for(let d of Array.isArray(t)?t:[])for(let p of Array.isArray(d?.bills)?d.bills:[])for(let u of Array.isArray(p?.payments)?p.payments:[])D(u?.voided)&&u.id&&i.add(u.id);let l=(Array.isArray(r?.pendingVerification)?r.pendingVerification:[]).filter(d=>!i.has(d.paymentId)),o=(Array.isArray(r?.duplicateGroups)?r.duplicateGroups:[]).map(d=>({...d,payments:d.payments.filter(p=>!i.has(p.paymentId))})).filter(d=>d.payments.length>=2),a=se(Array.isArray(s)?s:[]);return{month:e,pending:l,duplicateGroups:o,unclaimed:a}}var H=class{constructor(e={}){this.options=e,this.container=null,this.items=[],this.filters={query:"",direction:"all",status:"all",dateRange:"all"},this.selectedCustomerMatches=new Map,this.capDroppedTotal=0}init(){this.container=document.getElementById("easypaisaView"),this.container&&(this.items=ue(),this.render(),this.bindEvents(),window.addEventListener("hashchange",()=>{window.location.hash.includes("easypaisa")&&this.refresh()}))}getState(){return typeof this.options.getState=="function"?this.options.getState():window.quickCollectModalController?.getState?window.quickCollectModalController.getState():null}commitState(e){if(typeof this.options.onSaveState=="function"){this.options.onSaveState(e);return}window.quickCollectModalController?.commitState&&window.quickCollectModalController.commitState(e)}notify(e,n={}){typeof window.toast=="function"?window.toast(e,n):console.log(`[Inbox Toast] ${e}`)}applySaveResult(e){return e?.ok&&(this.items=e.saved,e.dropped>0&&(this.capDroppedTotal+=e.dropped)),e}async confirm(e){return typeof window.appConfirm=="function"?await window.appConfirm(e):window.confirm(e.message||"Are you sure?")}refresh(){this.items=ue(),this.render()}async syncSheet(){let e=A();if(!e.sheetUrl){this.openSettingsModal(),this.notify("Please enter your Google Sheet published CSV link first.",{type:"info",title:"Setup Needed"});return}let n=this.container.querySelector("#easypaisaSyncBtn");n&&(n.disabled=!0,n.textContent="Syncing...");try{this.notify("Fetching Easypaisa sheet CSV...",{type:"info"});let s=await fetch(e.sheetUrl,{cache:"no-cache"});if(!s.ok)throw new Error(`Failed to fetch sheet (HTTP ${s.status})`);let r=await s.text(),i=_(r,{ownerNumber:e.ownerNumber});if(!i.length){this.notify("Sheet reached, but no transaction rows were found.",{type:"warning"});return}let l=U(this.items,i),o=this.applySaveResult(T(l.items));if(!o.ok&&o.refused){this.notify("Inbox full — record or clear older transfers first.",{type:"warning"});return}if(!o.ok){this.items=l.items,this.render(),this.notify("Inbox could not be saved — storage may be full. The new rows are shown but not stored; free space and re-sync.",{type:"error"});return}this.render(),this.notify(`Synced ${i.length} transactions from Google Sheet — ${V(l)}${q(o)}.`,{type:"success",title:"Sheet Synced"})}catch(s){this.notify(`Sync failed: ${s.message}`,{type:"error",title:"Sync Error"})}finally{n&&(n.disabled=!1,n.textContent="Sync Sheet")}}render(){if(!this.container)return;let e=A(),n=this.getState(),s=Ie(this.items),r=he(this.items,this.filters,n),i=n?.customers?.filter(l=>!l.archived)||[];this.pruneStaleCustomerMatches(i),this.container.innerHTML=`
      <div class="easypaisa-inbox-shell">
        <!-- Top Action Bar -->
        <div class="easypaisa-top-bar">
          <div class="easypaisa-top-actions">
            <button type="button" id="easypaisaSyncBtn" class="primary-button easypaisa-btn-sync">
              <span aria-hidden="true">↻</span> Sync Sheet
            </button>
            <button type="button" id="easypaisaImportManualBtn" class="secondary-button">
              <span class="ds-icon-tile ds-icon-tile--sm" aria-hidden="true">${L("ClipboardList",14)}</span> Paste SMS / CSV
            </button>
            <button type="button" id="easypaisaSettingsBtn" class="secondary-button" title="Configure Sheet URL & Owner Number" aria-label="Configure Sheet URL & Owner Number">
              <span aria-hidden="true">⚙</span>
            </button>
          </div>
        </div>

        <!-- KPI Summary Cards -->
        <div class="easypaisa-kpi-grid">
          <div class="easypaisa-kpi-card highlight-green">
            <div class="kpi-label">Today Received</div>
            <div class="kpi-value">${x(s.today.received)}</div>
            <div class="kpi-sub">${s.today.receivedCount} incoming payment(s)</div>
          </div>
          <div class="easypaisa-kpi-card highlight-blue">
            <div class="kpi-label">Today Sent</div>
            <div class="kpi-value">${x(s.today.sent)}</div>
            <div class="kpi-sub">${s.today.sentCount} outgoing transfer(s)</div>
          </div>
          <div class="easypaisa-kpi-card highlight-green">
            <div class="kpi-label">This Month Received</div>
            <div class="kpi-value">${x(s.month.received)}</div>
            <div class="kpi-sub">${s.month.receivedCount} incoming transfer(s)</div>
          </div>
          <div class="easypaisa-kpi-card highlight-blue">
            <div class="kpi-label">Inbox Status</div>
            <div class="kpi-value">${s.total.unrecordedCount} Pending</div>
            <div class="kpi-sub">${s.total.totalCount} total (${s.total.needsReviewCount} review)${s.total.unreadableCount>0?` · ${s.total.unreadableCount} unreadable amount${s.total.unreadableCount===1?"":"s"}`:""}${this.capDroppedTotal>0?` · ${this.capDroppedTotal} dropped at cap`:""}</div>
          </div>
        </div>

        <!-- Wallet review: the ledger's unverified digital payments,
             duplicate TIDs and unclaimed suspense, reviewable here.
             Rendered only when there is something to review. -->
        ${this.renderWalletReview(n)}

        <!-- Filter & Search Toolbar: hidden while the inbox itself is
             empty — there is nothing to search or filter yet. -->
        ${this.items.length===0?"":`
        <div class="easypaisa-filter-toolbar">
          <div class="filter-search-group">
            <input type="search" id="easypaisaSearchInput" class="easypaisa-search-input" placeholder="Search by TID, name, phone, or amount" value="${m(this.filters.query)}">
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
          ${r.length===0?this.renderEmptyState():this.renderTransactionsList(r,i,n)}
        </div>
      </div>

      <!-- Settings Dialog -->
      <dialog id="easypaisaSettingsModal" class="modal-dialog easypaisa-modal">
        <div class="modal-heading">
          <h2>Easypaisa Sheet Settings</h2>
          <button type="button" class="close-btn" data-close-settings aria-label="Close">${L("X",16)}</button>
        </div>
        <form id="easypaisaSettingsForm" class="easypaisa-form">
          <div class="form-group">
            <label for="settingSheetUrl">Published Google Sheet CSV URL</label>
            <input type="url" id="settingSheetUrl" name="sheetUrl" class="form-input" placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv" value="${m(e.sheetUrl)}">
            <small class="form-hint">Publish your Google Sheet: File &gt; Share &gt; Publish to web &gt; Select 'Easypaisa Transactions' sheet tab &gt; CSV.</small>
          </div>
          <div class="form-group">
            <label for="settingOwnerNumber">Your Registered Easypaisa Mobile Number <span class="required-star" aria-hidden="true">*</span></label>
            <input type="tel" id="settingOwnerNumber" name="ownerNumber" class="form-input" placeholder="Your Easypaisa number, e.g. 03XX-XXXXXXX" value="${m(e.ownerNumber)}" required>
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
          <button type="button" class="close-btn" data-close-import aria-label="Close">${L("X",16)}</button>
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
    `}renderWalletReview(e){if(!e||!Array.isArray(e.customers))return"";let n=k(new Date).slice(0,7),s=Ae({customers:e.customers,month:n,suspenseEntries:re()}),{pending:r,duplicateGroups:i,unclaimed:l}=s;if(r.length===0&&i.length===0&&l.length===0)return"";let o=[];return r.length>0&&o.push(`${r.length} pending verification`),i.length>0&&o.push(`${i.length} duplicate TID${i.length===1?"":"s"}`),l.length>0&&o.push(`${l.length} unclaimed suspense`),`
      <section class="easypaisa-wallet-review" aria-label="Wallet review">
        <div class="wallet-review-heading">
          <div>
            <h3>Wallet review — ${m(n)}</h3>
            <p>${m(o.join(" · "))} · from the ledger, not the inbox sync</p>
          </div>
          <button type="button" class="secondary-button wallet-review-open-ledger" data-open-wallet-ledger>Open ledger</button>
        </div>
        ${r.length>0?`
        <div class="wallet-review-group">
          <h4>Unverified digital payments</h4>
          ${r.map(a=>`
          <article class="wallet-review-row">
            <div class="wallet-review-main">
              <strong>#${m(String(a.customerNumber))} ${m(a.customerName)}</strong>
              <span>${m(a.date)} · ${m(a.method)}${a.transactionId?` · TID ${m(a.transactionId)}`:""}${a.senderLabel?` · ${m(a.senderLabel)}`:""}</span>
            </div>
            <div class="wallet-review-side">
              <strong class="wallet-review-amount">${m(x(a.amount))}</strong>
              <button type="button" class="secondary-button wallet-review-verify" data-wallet-toggle="${m(a.customerId)}|${m(a.billMonth)}|${m(a.paymentId)}|verified">Mark verified ✓</button>
            </div>
          </article>`).join("")}
        </div>`:""}
        ${i.length>0?`
        <div class="wallet-review-group">
          <h4>Duplicate TIDs — check before re-logging</h4>
          ${i.map(a=>`
          <article class="wallet-review-dup">
            <p><strong>⚠️ Duplicate TID ${m(a.displayTid)}</strong></p>
            <ul>${a.payments.map(d=>`<li>#${m(String(d.customerNumber))} ${m(d.customerName)} · ${m(d.date)} · ${m(x(d.amount))} · ${m(d.method)}</li>`).join("")}</ul>
            <p class="wallet-review-note">The same TID is logged more than once. Correct or delete the extra payment from the customer profile — do not log it again.</p>
          </article>`).join("")}
        </div>`:""}
        ${l.length>0?`
        <div class="wallet-review-group">
          <h4>Unclaimed suspense transfers</h4>
          ${l.map(a=>`
          <article class="wallet-review-row">
            <div class="wallet-review-main">
              <strong>${m(a.wallet||"Wallet")} · ${m(a.suspenseId||"")}</strong>
              <span>${m(a.date||"")}${a.tid?` · TID ${m(a.tid)}`:""}${a.senderName?` · ${m(a.senderName)}`:""}</span>
            </div>
            <div class="wallet-review-side">
              <strong class="wallet-review-amount">${m(x(a.amount))}</strong>
              <button type="button" class="secondary-button" data-suspense-review>Review &amp; claim</button>
            </div>
          </article>`).join("")}
        </div>`:""}
      </section>
    `}renderEmptyState(){return`
      <div class="easypaisa-empty-state">
        <div class="empty-icon">${L("Inbox",40)}</div>
        <h3>No Easypaisa transactions found</h3>
        <p>Sync your Google Sheet or paste an Easypaisa email to populate the inbox.</p>
        <div class="empty-actions">
          <button type="button" class="secondary-button" id="emptyPasteBtn">Paste SMS / CSV</button>
        </div>
      </div>
    `}renderTransactionsList(e,n,s){return`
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
            ${e.map(r=>this.renderTransactionRow(r,n,s)).join("")}
          </tbody>
        </table>
      </div>
    `}renderTransactionRow(e,n,s){let r=e.recorded||s&&e.txnId&&E(s,e.txnId),i=e.direction==="Received",l=e.status==="Needs review",o=null,a=!1,d=this.selectedCustomerMatches.get(I(e));if(d)o=n.find(c=>c.id===d);else if(r&&typeof r=="object"&&r.customerId)o=n.find(c=>c.id===r.customerId);else if(e.recordedCustomerId)o=n.find(c=>c.id===e.recordedCustomerId);else if(i&&e.senderNumber){let c=pe(e.senderNumber,n);o=c.match,a=c.ambiguous}if(r&&!o){let c=d||r&&typeof r=="object"&&r.customerId||e.recordedCustomerId;c&&(o=(s?.customers||[]).find(g=>g.id===c)||null)}let p=i?'<span class="badge badge-received">Received</span>':e.direction==="Sent"?'<span class="badge badge-sent">Sent</span>':'<span class="badge badge-review">Review</span>',u=r?'<span class="badge badge-recorded" title="Recorded on CRM ledger">✓ Recorded</span>':l?'<span class="badge badge-review">Needs review</span>':i?'<span class="badge badge-pending">Unrecorded</span>':'<span class="badge badge-sent">Sent Transfer</span>',S=o?z(o,e.date||e.datetimeIso?.slice(0,10)):"";return`
      <tr class="easypaisa-row ${r?"row-recorded":""}" data-txn-id="${m(I(e))}">
        <td class="col-date">
          <div class="date-primary">${m(e.date||e.datetime?.slice(0,11)||"")}</div>
          <div class="date-secondary">${m(e.datetime||"")}</div>
          <div class="row-status-mobile">${u}</div>
        </td>
        <td class="col-txnid">
          <code class="txnid-badge">${m(e.txnId||e.mergeKey||"")}</code>
          <div class="txnid-type">${m(e.type||"")}</div>
          ${e.importConflict?`<div class="import-conflict text-muted">${m(e.importConflict)}</div>`:""}
        </td>
        <td class="col-direction">
          ${p}
        </td>
        <td class="col-amount">
          <strong class="amount-val">${x(e.amount)}</strong>
          ${e.fee?`<span class="fee-val">Fee: ${x(e.fee)}</span>`:""}
        </td>
        <td class="col-party">
          ${i?`<div><strong>From:</strong> ${m(e.senderName||"Anonymous")}</div><div class="phone-num">${m(e.senderNumber||"")}</div>`:`<div><strong>To:</strong> ${m(e.receiverName||"Recipient")}</div><div class="phone-num">${m(e.receiverNumber||"")}</div>`}
        </td>
        <td class="col-match">
          ${r?`<div class="matched-cust-badge">✓ #${m(o?.customerNumber||"")} ${m(o?.name||"Customer")} (${m(e.recordedMonth||S)})</div>`:i?`<select class="easypaisa-customer-select" data-select-match="${m(I(e))}" aria-label="Match Customer">
                  <option value="">${o?`✓ Matched: #${o.customerNumber} ${o.name}`:a?"needs review — shared number":"-- Link to Customer --"}</option>
                  ${n.filter(c=>!c.archived).map(c=>`<option value="${m(c.id)}" ${o?.id===c.id?"selected":""}>#${m(c.customerNumber)} ${m(c.name)} (${m(c.area||"No Area")})</option>`).join("")}
                </select>`:'<span class="text-muted">—</span>'}
        </td>
        <td class="col-actions">
          ${r?'<span class="text-success-label">Ledger Updated</span>':i&&!l&&e.txnId?`<button type="button" class="primary-button btn-record-payment" data-record-txn="${m(I(e))}">
                  Record Payment
                </button>`:l?'<span class="text-muted">Review Required</span>':'<span class="text-muted">Outgoing</span>'}
        </td>
      </tr>
    `}bindEvents(){this.container&&(this.container.addEventListener("click",async e=>{if(e.target.closest("#easypaisaSyncBtn")){this.syncSheet();return}if(e.target.closest("#easypaisaSettingsBtn")){this.openSettingsModal();return}if(e.target.closest("[data-close-settings]")){this.container.querySelector("#easypaisaSettingsModal")?.close();return}if(e.target.closest("#easypaisaImportManualBtn, #emptyPasteBtn")){let c=this.container.querySelector("#easypaisaImportModal");typeof c?.showModal=="function"?c.showModal():c?.setAttribute("open","");return}if(e.target.closest("[data-close-import]")){this.container.querySelector("#easypaisaImportModal")?.close();return}let n=e.target.closest("[data-wallet-toggle]");if(n){let[c,g,y,b]=n.dataset.walletToggle.split("|"),$=this.getState();if(!$){this.notify("Unable to access live CRM state.",{type:"error"});return}try{let f=de($,c,g,y,b==="verified");this.commitState(f),this.render(),this.notify(b==="verified"?"Marked verified in statement.":"Marked pending verification.")}catch(f){this.notify(f.message,{type:"error"})}return}if(e.target.closest("[data-open-wallet-ledger]")){let c=document.getElementById("openWalletLedgerModalBtn");c?c.click():this.notify("Wallet ledger is not available on this screen.",{type:"info"});return}if(e.target.closest("[data-suspense-review]")){let c=typeof window<"u"?window.suspensePaymentsModalController:null;c?.open?c.open():this.notify("Suspense register is not available on this screen.",{type:"info"});return}if(e.target.closest("#easypaisaClearFiltersBtn")){this.filters={query:"",direction:"all",status:"all",dateRange:"all"},this.render();return}if(e.target.closest("#manualPasteSubmitBtn")){let c=this.container.querySelector("#manualPasteInput")?.value||"";if(!c.trim()){this.notify("Please paste email or SMS notification text.",{type:"warning"});return}let g=A(),y=G(c,{ownerNumber:g.ownerNumber});if(!y.length){this.notify("Could not detect any valid Easypaisa transactions.",{type:"error"});return}let b=U(this.items,y),$=this.applySaveResult(T(b.items));if(!$.ok&&$.refused){this.notify("Inbox full — record or clear older transfers first.",{type:"warning"});return}if(!$.ok){this.items=b.items,this.render(),this.notify("Inbox could not be saved — storage may be full. The new rows are shown but not stored; free space and re-import.",{type:"error"});return}let f=this.container.querySelector("#manualPasteInput");f&&(f.value=""),this.container.querySelector("#easypaisaImportModal")?.close(),this.render(),this.notify(`Parsed ${y.length} transaction(s) — ${V(b)}${q($)}.`,{type:"success"});return}let s=e.target.closest("[data-record-txn]");if(!s)return;let r=s.dataset.recordTxn,i=this.items.find(c=>I(c)===r);if(!i)return;let l=this.getState();if(!l){this.notify("Unable to access live CRM state.",{type:"error"});return}let o=l.customers?.filter(c=>!c.archived)||[],a=this.selectedCustomerMatches.get(r);if(!a&&i.senderNumber){let c=pe(i.senderNumber,o);c.match&&(a=c.match.id)}if(!a){this.notify("Please choose a customer from the dropdown first.",{type:"warning"}),s.closest("tr")?.querySelector(".easypaisa-customer-select")?.focus();return}let d=o.find(c=>c.id===a);if(!d){if((l.customers||[]).find(g=>g.id===a)?.archived){this.notify("Archived customers cannot receive payments. Unarchive the customer first.",{type:"error"});return}this.notify("Selected customer not found.",{type:"error"});return}let p=i.date||k(new Date),u=z(d,p);if(await this.confirm({title:"Record Easypaisa Payment",message:`Record ${x(i.amount)} from #${d.customerNumber} ${d.name} for ${u}? (Txn ID: ${i.txnId})`,confirmLabel:"Record Payment",tone:"default"})){s.disabled=!0,s.textContent="Recording...";try{let c=Me({state:l,txn:i,customerId:a,month:u});this.commitState(c.nextState),this.items=this.items.map(y=>I(y)===r?c.txn:y),this.applySaveResult(T(this.items));let g={label:"Undo",onAction:()=>{try{let y=this.getState();if(!y)return;let f=(((y.customers||[]).find(w=>w&&w.id===a)?.bills||[]).find(w=>w&&w.month===u)?.payments||[]).find(w=>w&&w.id===c.payment.id);if(f&&(Array.isArray(f.ticketCharges)&&f.ticketCharges.length>0||Array.isArray(f.addonCharges)&&f.addonCharges.length>0)){this.notify("This payment settled a ticket charge — void it from the profile instead.",{type:"error"});return}let v=ee(),{state:F,voidRecord:N}=te(y,a,u,c.payment.id,{voidReason:"Inbox recording undone"});if(this.commitState(F),!X([...v,N])){this.commitState(y),X(v),this.notify("Void log could not be saved — nothing was changed. Check storage and try again.",{type:"error"});return}this.items=this.items.map(w=>I(w)===r?{...w,recorded:!1,recordedPaymentId:null,recordedMonth:null,recordedCustomerId:null}:w),this.applySaveResult(T(this.items)),this.render(),this.notify("Payment voided. Ledger restored.",{type:"info"})}catch(y){this.notify(`Undo failed: ${y.message}`,{type:"error"})}}};this.notify(`Payment of ${x(i.amount)} recorded for #${d.customerNumber} ${d.name} (${u}).`,{type:"success",title:"Payment Recorded",actions:[g]}),this.render()}catch(c){this.notify(`Failed to record payment: ${c.message}`,{type:"error",title:"Payment Error"}),s.disabled=!1,s.textContent="Record Payment"}}}),this.container.addEventListener("change",async e=>{if(e.target.matches("#csvFileInput")){let s=e.target.files?.[0];if(!s)return;let r=new FileReader;r.onload=i=>{try{let l=i.target.result,o=A(),a=_(l,{ownerNumber:o.ownerNumber});if(!a.length){this.notify("No valid transaction rows found in CSV.",{type:"warning"});return}let d=U(this.items,a),p=this.applySaveResult(T(d.items));if(!p.ok&&p.refused){this.notify("Inbox full — record or clear older transfers first.",{type:"warning"});return}if(!p.ok){this.items=d.items,this.render(),this.notify("Inbox could not be saved — storage may be full. The new rows are shown but not stored; free space and re-import.",{type:"error"});return}this.container.querySelector("#easypaisaImportModal")?.close(),this.render(),this.notify(`Imported ${a.length} transaction(s) from CSV — ${V(d)}${q(p)}.`,{type:"success"})}catch(l){this.notify(`CSV import failed: ${l.message}`,{type:"error"})}},r.readAsText(s);return}if(e.target.matches("#pdfFileInput")){let s=e.target.files?.[0];if(!s)return;this.notify("Processing PDF statement...",{type:"info"});try{let r=await Re(s),i=A(),l=G(r,{ownerNumber:i.ownerNumber});if(!l.length){this.notify("No recognizable transactions in PDF.",{type:"warning"});return}let o=U(this.items,l),a=this.applySaveResult(T(o.items));if(!a.ok&&a.refused){this.notify("Inbox full — record or clear older transfers first.",{type:"warning"});return}if(!a.ok){this.items=o.items,this.render(),this.notify("Inbox could not be saved — storage may be full. The new rows are shown but not stored; free space and re-import.",{type:"error"});return}this.container.querySelector("#easypaisaImportModal")?.close(),this.render(),this.notify(`Imported ${l.length} transaction(s) from statement — ${V(o)}${q(a)}.`,{type:"success"})}catch(r){this.notify(`PDF import error: ${r.message}`,{type:"error"})}return}if(e.target.matches("#easypaisaFilterDirection")){this.filters.direction=e.target.value,this.updateListOnly();return}if(e.target.matches("#easypaisaFilterStatus")){this.filters.status=e.target.value,this.updateListOnly();return}if(e.target.matches("#easypaisaFilterDate")){this.filters.dateRange=e.target.value,this.updateListOnly();return}let n=e.target.closest("[data-select-match]");if(n){let s=n.dataset.selectMatch,r=n.value;r?this.selectedCustomerMatches.set(s,r):this.selectedCustomerMatches.delete(s)}}),this.container.addEventListener("input",e=>{e.target.matches("#easypaisaSearchInput")&&(this.filters.query=e.target.value,this.updateListOnly())}),this.container.addEventListener("submit",e=>{if(e.target.matches("#easypaisaSettingsForm")){e.preventDefault();let n=e.target,s=n.sheetUrl.value.trim(),r=n.ownerNumber.value.trim();Se({sheetUrl:s,ownerNumber:r}),this.container.querySelector("#easypaisaSettingsModal")?.close(),this.notify("Settings saved. You can now sync your Google Sheet.",{type:"success"}),this.render()}}))}openSettingsModal(){let e=this.container?.querySelector("#easypaisaSettingsModal");e&&(typeof e.showModal=="function"?e.showModal():e.setAttribute("open",""))}pruneStaleCustomerMatches(e){for(let[n,s]of this.selectedCustomerMatches)e.some(r=>r.id===s)||this.selectedCustomerMatches.delete(n)}updateListOnly(){let e=this.getState(),n=e?.customers?.filter(i=>!i.archived)||[];this.pruneStaleCustomerMatches(n);let s=he(this.items,this.filters,e),r=this.container?.querySelector(".easypaisa-list-container");r&&(r.innerHTML=s.length===0?this.renderEmptyState():this.renderTransactionsList(s,n,e))}};async function Re(t){if(typeof window<"u"&&window.pdfjsLib){let i=await t.arrayBuffer(),l=await window.pdfjsLib.getDocument({data:i}).promise,o="";for(let a=1;a<=l.numPages;a++){let u=(await(await l.getPage(a)).getTextContent()).items.map(S=>S.str);o+=u.join(" ")+`
`}return o}let e=await t.arrayBuffer(),s=new TextDecoder("latin1").decode(e),r=[...s.matchAll(/\((.*?)\)\s*Tj/g)].map(i=>i[1]);return r.length>0?r.join(" "):s}function m(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}function ye(t={}){let e=new H(t);return e.init(),typeof window<"u"&&(window.paymentsInboxController=e),e}typeof window<"u"&&typeof document<"u"&&(document.readyState==="loading"?document.addEventListener("DOMContentLoaded",()=>ye()):ye());export{ve as a,k as b,ge as c,be as d,ce as e,B as f,A as g,Se as h,ue as i,$e as j,T as k,q as l,Ie as m,pe as n,me as o,Fe as p,z as q,I as r,xe as s,V as t,U as u,Oe as v,he as w,Me as x,Ae as y,H as z,ye as A};
