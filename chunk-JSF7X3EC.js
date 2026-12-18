import{uc as N}from"./chunk-BROZ3HYI.js";import{a as M}from"./chunk-YLDGKUNO.js";import{Cq as T,G as C,Lq as F}from"./chunk-K3SN56ZW.js";var P=t=>String(t??"").replace(/[&<>"']/g,n=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[n]),q=t=>`PKR ${Number(t||0).toLocaleString("en-PK",{maximumFractionDigits:2})}`;function D({packageId:t="",fee:n="",connectionDate:c=""}={}){let e=t?C.find(u=>u.id===t):null;if(t&&!e)throw new Error("Choose one of the available packages.");let d=String(n??"").trim(),a=d===""?e?e.price:null:Number(d);if(a!==null&&(!Number.isFinite(a)||a<=0))throw new Error("Monthly fee must be greater than zero, or leave it empty.");return!e&&a===null?c?{packageLabel:"",fee:null,connectionDate:c}:null:{packageLabel:e?e.label:"",fee:a,connectionDate:c||null}}function x(t,n,c,e=new Date){if(!c)return{nextState:t,billed:null};let d={};if(c.packageLabel&&(d.packageSpeed=c.packageLabel),c.fee!==null&&c.fee!==void 0&&(d.monthlySellingAmount=c.fee),c.connectionDate&&(d.connectionDate=c.connectionDate),!Object.keys(d).length)return{nextState:t,billed:null};d.packageChangeStaffName=c.staffName||"Add customer";let a=F(t,n,d,e);d.monthlySellingAmount&&(a=T(a,e));let u=N(e).slice(0,7),h=a.customers.find(k=>k.id===n)?.bills?.find(k=>k.month===u)??null;return{nextState:a,billed:h}}var $=t=>`<option value="">${P(t)}</option>${C.map(n=>`<option value="${P(n.id)}" data-price="${n.price}">${P(n.label)} \xB7 ${P(q(n.price))}</option>`).join("")}`;function H({win:t=window,doc:n=document,getController:c=()=>t.quickCollectModalController}={}){let e=n.getElementById("addCustomerForm"),d=n.getElementById("newCustomerFields");if(!e||!d||n.getElementById("newCustomerPackage"))return null;let a=()=>N(),u=n.createElement("div");u.className="cp-plan-group",u.innerHTML=`
    <p class="cp-plan-heading">Package &amp; billing <span class="optional-label">Optional \xB7 makes the customer collectable today</span></p>
    <label class="field-label" for="newCustomerPackage">Package</label>
    <select id="newCustomerPackage" name="packageId">${$("No package yet / custom fee")}</select>
    <div class="cp-plan-row">
      <div class="cp-plan-cell">
        <label class="field-label" for="newCustomerFee">Monthly fee (PKR)</label>
        <input id="newCustomerFee" name="monthlyFee" type="number" min="1" step="1" inputmode="numeric" placeholder="e.g. 1500">
      </div>
      <div class="cp-plan-cell">
        <label class="field-label" for="newCustomerConnectionDate">Connection date</label>
        <input id="newCustomerConnectionDate" name="connectionDate" type="date">
      </div>
    </div>
    <p id="newCustomerPlanHint" class="cp-plan-hint" aria-live="polite"></p>`;let h=n.getElementById("addCustomerError"),k=n.getElementById("newCustomerPhoneHint")?.nextElementSibling||h||d.lastElementChild;d.insertBefore(u,k);let B=u.querySelector("#newCustomerPackage"),i=u.querySelector("#newCustomerFee"),E=u.querySelector("#newCustomerConnectionDate"),S=u.querySelector("#newCustomerPlanHint"),s=()=>{let l=a();E.max="",E.defaultValue=l,E.value||(E.value=l)};s();let r=()=>{let l=Number(i.value);S.textContent=l>0?`This month's bill of ${q(l)} is created on save, so the customer shows as pending in Quick Collect and Bulk Collect.`:"No fee: the customer is saved without a bill (set it later in Customer Info \u2192 Edit).",S.dataset.state=l>0?"billed":"none"};B.addEventListener("change",()=>{let l=B.selectedOptions[0]?.dataset.price;l&&(i.value=l),r()}),i.addEventListener("input",()=>{r()}),e.addEventListener("reset",()=>t.setTimeout(()=>{s(),r()},0)),n.addEventListener("add-customer:opened",()=>t.setTimeout(()=>{s(),r()},0)),r();function b(){let l=c()?.getState?.();if(!l)return;let y=new Set(l.customers.map(f=>f.id)),m;try{m=D({packageId:B.value,fee:i.value,connectionDate:E.value})}catch(f){return f}return t.setTimeout(()=>{let f=c(),I=f?.getState?.(),v=I?.customers?.find(L=>!y.has(L.id));if(!(!v||!m))try{let{nextState:L,billed:A}=x(I,v.id,m);f.commitState(L);let w=A&&Number(A.dueAmount)||0;typeof t.toast=="function"&&w>0&&t.toast(`Customer #${v.customerNumber} added \xB7 ${q(w)} bill created \u2014 pending in Quick Collect.`,{actionLabel:"Collect first payment",onAction:()=>c()?.open?.(v.id),duration:6e3}),n.dispatchEvent(new t.CustomEvent("customer-plan:applied",{detail:{customerId:v.id,due:w}}))}catch(L){typeof t.toast=="function"&&t.toast(`Customer saved, but the package/fee was not applied: ${L.message}`,{type:"error",title:"Package not applied"})}},0),null}e.addEventListener("submit",l=>{let y=b();y&&(l.preventDefault(),l.stopImmediatePropagation(),h&&(h.textContent=y.message,h.hidden=!1),i.setAttribute("aria-invalid","true"),i.setAttribute("aria-describedby","addCustomerError"),i.focus())},!0),n.getElementById("continueNewCustomerAnyway")?.addEventListener("click",()=>{b()},!0);let o=n.getElementById("packageSpeedInput"),g=n.getElementById("monthlySellingAmountInput"),p=o?.closest("label");if(p&&g&&!n.getElementById("profilePackagePicker")){let l=n.createElement("label");l.className="profile-field cp-profile-picker",l.setAttribute("for","profilePackagePicker"),l.innerHTML=`<span class="field-label">Pick a package <span class="optional-label">Fills package and monthly amount \xB7 still editable</span></span><select id="profilePackagePicker">${$("Choose a package\u2026")}</select>`,p.parentNode.insertBefore(l,p);let y=l.querySelector("select");y.addEventListener("change",()=>{let m=C.find(f=>f.id===y.value);if(m){o.value=m.label,g.value=String(m.price);for(let f of[o,g])f.dispatchEvent(new t.Event("input",{bubbles:!0})),f.dispatchEvent(new t.Event("change",{bubbles:!0}))}})}return{normalizePlan:D,applyCustomerPlan:x}}function R({win:t=window,doc:n=document,getController:c=()=>t.quickCollectModalController}={}){let e=n.getElementById("inlineBillEditDialog");e||(e=n.createElement("dialog"),e.id="inlineBillEditDialog",e.className="modal inline-bill-dialog",e.setAttribute("aria-labelledby","inlineBillEditTitle"),e.innerHTML=`
      <div class="modal-content inline-bill-modal-content">
        <div class="modal-heading">
          <div>
            <p class="eyebrow" id="inlineBillEditEyebrow">MONTHLY BILL</p>
            <h2 id="inlineBillEditTitle">Set monthly bill</h2>
          </div>
          <button class="close-button" type="button" data-close-dialog aria-label="Close">${M("X",16)}</button>
        </div>
        <form id="inlineBillEditForm" method="dialog" novalidate>
          <p id="inlineBillCustomerInfo" class="inline-bill-customer-info"></p>
          
          <div class="field-group">
            <label class="field-label" for="inlineBillFeeInput">Monthly fee (PKR) <span class="required-indicator">*</span></label>
            <input id="inlineBillFeeInput" name="monthlyFee" type="number" min="1" step="1" inputmode="numeric" placeholder="e.g. 1500" required>
          </div>

          <div class="inline-bill-quick-picks" aria-label="Quick pick common fees">
            <span class="quick-pick-label">Quick pick:</span>
            <div class="quick-pick-chips">
              <button type="button" class="chip-btn" data-fee="1000">Rs 1,000</button>
              <button type="button" class="chip-btn" data-fee="1500">Rs 1,500</button>
              <button type="button" class="chip-btn" data-fee="2000">Rs 2,000</button>
              <button type="button" class="chip-btn" data-fee="2500">Rs 2,500</button>
              <button type="button" class="chip-btn" data-fee="3000">Rs 3,000</button>
            </div>
          </div>

          <div class="field-group">
            <label class="field-label" for="inlineBillPackageSelect">Package <span class="optional-label">Optional \xB7 e.g. 15MBPS</span></label>
            <select id="inlineBillPackageSelect" name="packageId">
              ${$("No package yet / custom fee")}
            </select>
          </div>

          <p id="inlineBillError" class="field-error-message" role="alert" hidden></p>
          <p id="inlineBillHint" class="inline-bill-hint" aria-live="polite">
            This month's bill is created on save, so the customer shows as pending in Quick Collect and Bulk Collect.
          </p>

          <div class="modal-actions">
            <button id="inlineBillCancelBtn" class="secondary-button btn-glass-secondary" type="button" data-close-dialog>Cancel</button>
            <button id="inlineBillSaveBtn" class="primary-button btn-neon-glass" type="submit">Save Bill</button>
          </div>
        </form>
      </div>`,n.body.appendChild(e));let d=e.querySelector("#inlineBillEditForm"),a=e.querySelector("#inlineBillFeeInput"),u=e.querySelector("#inlineBillPackageSelect"),h=e.querySelector("#inlineBillEditEyebrow"),k=e.querySelector("#inlineBillEditTitle"),B=e.querySelector("#inlineBillCustomerInfo"),i=e.querySelector("#inlineBillError"),E=e.querySelector("#inlineBillSaveBtn");e.querySelectorAll("[data-close-dialog]").forEach(s=>{s.addEventListener("click",()=>{typeof e.close=="function"?e.close():e.removeAttribute("open")})}),u.addEventListener("change",()=>{let r=u.selectedOptions[0]?.dataset.price;r&&(a.value=r),i&&(i.hidden=!0)}),e.querySelectorAll(".inline-bill-quick-picks [data-fee]").forEach(s=>{s.addEventListener("click",()=>{a.value=s.dataset.fee,i&&(i.hidden=!0),a.focus()})}),a.addEventListener("input",()=>{i&&(i.hidden=!0)});function S(s){let o=c()?.getState?.()?.customers?.find(p=>p.id===s);if(!o)return;e.dataset.customerId=o.id;let g=o.monthlySellingAmount!==null&&o.monthlySellingAmount!==void 0&&Number(o.monthlySellingAmount)>0;if(h.textContent=g?"EDIT MONTHLY BILL":"SET MONTHLY BILL",k.textContent=g?"Edit monthly bill":"Set monthly bill",E.textContent=g?"Update Bill":"Save Bill",B.textContent=`#${o.customerNumber} \xB7 ${o.name}${o.phone?` (${o.phone})`:""} \xB7 Area: ${o.mohalla||o.area||"Not set"}`,a.value=g?String(o.monthlySellingAmount):"",u.value="",o.packageSpeed){let p=C.find(l=>l.label===o.packageSpeed||l.id===o.packageSpeed);p&&(u.value=p.id)}i&&(i.textContent="",i.hidden=!0),typeof e.showModal=="function"?e.showModal():e.setAttribute("open",""),t.setTimeout(()=>{a.focus(),a.select?.()},50)}return d.addEventListener("submit",s=>{s.preventDefault();let r=Number(a.value.trim());if(!Number.isFinite(r)||r<=0){i&&(i.textContent="Monthly fee must be a positive number greater than zero.",i.hidden=!1),a.focus();return}let b=c(),o=b?.getState?.(),g=e.dataset.customerId,p=o?.customers?.find(m=>m.id===g);if(!p)return;let l=C.find(m=>m.id===u.value),y={packageLabel:l?l.label:p.packageSpeed||"",fee:r,connectionDate:p.connectionDate||null,staffName:"Inline edit"};try{let{nextState:m}=x(o,p.id,y);b.commitState(m),typeof e.close=="function"?e.close():e.removeAttribute("open");let f=p.name,I=p.customerNumber;typeof t.toast=="function"&&t.toast(`Monthly bill of PKR ${r.toLocaleString()} set for #${I} ${f}`,{type:"success",actionLabel:"Undo",duration:8e3,onAction:()=>{b.commitState(o),typeof t.toast=="function"&&t.toast(`Restored previous billing for #${I} ${f}`)}}),t.setTimeout(()=>{let v=n.querySelector('.customer-billing-badge[data-inline-bill-edit][data-bill-unset="true"]');v&&v.focus()},50)}catch(m){i&&(i.textContent=m.message,i.hidden=!1)}}),n.addEventListener("click",s=>{let r=s.target.closest("[data-inline-bill-edit]");if(r){s.preventDefault(),s.stopPropagation();let b=r.dataset.inlineBillEdit;b&&S(b)}}),n.addEventListener("keydown",s=>{if(s.key==="Enter"||s.key===" "){let r=s.target.closest("[data-inline-bill-edit]");if(r){s.preventDefault();let b=r.dataset.inlineBillEdit;b&&S(b)}}}),t&&(t.openInlineBillEditor=S),{open:S}}typeof window<"u"&&typeof document<"u"&&document.body&&(H(),R());export{D as a,x as b,H as c,R as d};
