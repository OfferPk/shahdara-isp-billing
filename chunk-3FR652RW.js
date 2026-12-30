import{a as He}from"./chunk-N7Z3KX7D.js";import{B as Vt,Ba as fe,C as le,D as re,E as ce,Gg as Ne,Hg as ke,Ic as we,Mc as Ae,Nq as s,Pm as Zt,Pq as Be,Qm as Te,Rm as _e,Sm as Ie,Sp as Pe,Sq as Re,Wr as Oe,Xa as p,Yb as qt,Yc as De,Zc as Ee,ab as Wt,b as ie,bb as ge,db as me,eb as Rt,ec as Se,gb as ye,hb as Ce,lb as Yt,nb as be,nr as Me,oa as de,qa as pe,qb as xe,sa as ue,sb as $e,tr as Le,ua as he,ub as ve,ur as Mt}from"./chunk-ZKJK77UU.js";var P=t=>String(t??"").replace(/[&<>"']/g,a=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[a]),qe=t=>String(t).replace(/[\uff10-\uff19]/g,a=>String(a.charCodeAt(0)-65296)).replace(/[\u06f0-\u06f9\u0660-\u0669]/g,a=>String(a.charCodeAt(0)-(a.charCodeAt(0)>=1776?1776:1632))),nn=t=>String(t??"").replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,""),ot=(t,a)=>{try{return t?.[a]}catch{return}},Ct=t=>t===!0||t===1||typeof t=="string"&&["true","yes","y"].includes(t.trim().toLowerCase()),an=new Set(["","-","—","unknown","tbd","n/a","na","null","undefined","none","نامعلوم","?"]),Ke=t=>{let a=nn(t).trim();return an.has(a.toLowerCase().replace(/\u0640/g,""))?"":a},_t=t=>{let a=null;if(typeof t=="number")a=Number.isFinite(t)?t:null;else if(typeof t=="string"){let e=qe(t).replace(/\u066b/g,".").replace(/\u066c/g,",").trim();/^-?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?$/.test(e)&&(a=Number(e.replace(/,/g,"")))}return a===null||!Number.isFinite(a)||Math.abs(a)>1e14?null:Math.round(a)},zt=t=>!!t&&typeof t=="object"&&!Array.isArray(t)&&!Ct(ot(t,"deleted")),sn=t=>{let a=typeof t=="string"?qe(t).trim():"",e=/^(\d{4})-(\d{2})-(\d{2})$/.exec(a);if(!e||Number(e[1])<1)return String(t??"");let n=new Date(Date.UTC(2e3,Number(e[2])-1,Number(e[3])));return n.setUTCFullYear(Number(e[1])),`${String(n.getUTCFullYear()).padStart(4,"0")}-${String(n.getUTCMonth()+1).padStart(2,"0")}-${String(n.getUTCDate()).padStart(2,"0")}`===a?new Intl.DateTimeFormat(void 0,{dateStyle:"medium",timeZone:"UTC"}).format(n):String(t??"")};function on(t,a=null){let e=null;try{e=a&&typeof ot(a,"forMonth")=="function"?a:Oe({customers:[t]})}catch{e=null}let n=0,i=new Set,o=ot(t,"bills");for(let y of Array.isArray(o)?o:[]){let b=Be(ot(y,"month"));if(!b||i.has(b))continue;i.add(b);let D=null;try{D=e?.forMonth(ot(t,"id"),b)}catch{D=null}let u=_t(ot(D,"balanceDueCents"));u!==null&&u>0&&(n+=u)}let d=null;try{d=_t(Mt(t))}catch{try{let y={};for(let b of Object.keys(t??{}))y[b]=ot(t,b);y.bills=[],d=_t(Mt(y))}catch{d=null}}let h=d!==null&&d>0?d:0,c=n+h;return{billDuesCents:n,manualBaqayaCents:h,totalCents:c,billDues:n/100,manualBaqaya:h/100,total:c/100}}function Kn(t){if(!zt(t)||Ct(ot(t,"isFreeConnection")))return"";let a=0;try{a=_t(Mt(t))??0}catch{a=0}return a<=0?"":`<span class="manual-baqaya-badge">${P(p("baqaya_card_badge",null,{amount:s(a/100)}))}</span>`}function qn(t,a=null){if(!zt(t)||Ct(ot(t,"archived"))||Ct(ot(t,"isFreeConnection")))return"";let e=on(t,a),n=`<button type="button" class="additional-pending-btn" data-additional-pending="${P(t.id)}" aria-label="${P(p("addpend_edit"))}">`;return e.manualBaqayaCents<=0?`<span class="additional-pending-controls">${n}${P(p("addpend_add"))}</button></span>`:`<span class="additional-pending-controls"><span class="additional-pending-total">${P(p("addpend_total_label",null,{amount:s(e.totalCents/100)}))}</span><span class="additional-pending-breakdown">${P(p("addpend_breakdown",null,{bill:s(e.billDuesCents/100),additional:s(e.manualBaqayaCents/100)}))}</span>${n}✎</button></span>`}function zn(t){if(!zt(t)||Ct(ot(t,"isFreeConnection")))return"";let a=0;try{a=_t(Mt(t))??0}catch{a=0}return a<=0?"":`<article class="profile-summary-stat manual-baqaya-stat"><span>${P(p("baqaya_stat_label"))}</span><strong>${P(s(a/100))}</strong><small>${P(p("baqaya_stat_sub"))}</small></article>`}function ln(t){return t.remainingCents<=0?t.settledCents<=0&&(t.adjustedCents??0)>0?{key:"adjusted",label:p("baqaya_status_adjusted")}:{key:"paid",label:p("baqaya_status_paid")}:t.settledCents>0?{key:"partial",label:p("baqaya_status_partial")}:(t.adjustedCents??0)>0?{key:"adjusted_partial",label:p("baqaya_status_adjusted_partial")}:{key:"pending",label:p("baqaya_status_pending")}}function jn(t,{archived:a=!1}={}){let e=Le(t),n=e.reduce((d,h)=>{let c=_t(h?.remainingCents);return d+(c!==null&&c>0?c:0)},0),i=zt(t)&&!Ct(a)&&!Ct(ot(t,"archived"))&&!Ct(ot(t,"isFreeConnection")),o=e.map(d=>{let h=ln(d),c=d.settledCents>0?`<small class="manual-baqaya-settled">${P(p("baqaya_entry_settled_part",null,{amount:s(d.settledCents/100)}))}</small>`:"",y=(d.adjustedCents??0)>0?`<small class="manual-baqaya-settled">${P(p("baqaya_entry_adjusted_part",null,{amount:s(d.adjustedCents/100)}))}</small>`:"",D=d.settledCents>0&&d.remainingCents>0?i?`<span class="manual-baqaya-actions"><button type="button" class="text-button" data-edit-baqaya="${P(d.id)}">${P(p("baqaya_edit"))}</button></span><span class="manual-baqaya-locked">${P(p("baqaya_amount_locked_note"))}</span>`:`<span class="manual-baqaya-locked">${P(p("baqaya_locked_note"))}</span>`:d.settledCents>0?`<span class="manual-baqaya-locked">${P(p("baqaya_locked_note"))}</span>`:i?`<span class="manual-baqaya-actions"><button type="button" class="text-button" data-edit-baqaya="${P(d.id)}">${P(p("baqaya_edit"))}</button><button type="button" class="text-button danger" data-remove-baqaya="${P(d.id)}">${P(p("baqaya_remove"))}</button></span>`:"";return`<li class="manual-baqaya-row">
      <span class="manual-baqaya-main"><strong>${P(s(d.amount))}</strong><small>${P(p("baqaya_entry_for",null,{date:sn(d.date)}))}</small>${Ke(d.note)?`<small class="manual-baqaya-note" dir="auto">${P(Ke(d.note))}</small>`:""}</span>
      <span class="manual-baqaya-side"><span class="manual-baqaya-status manual-baqaya-status-${h.key}">${P(h.label)}</span><strong>${P(p("baqaya_entry_remaining",null,{amount:s(d.remainingCents/100)}))}</strong>${c}${y}${D}</span>
    </li>`}).join("");return`<div class="manual-baqaya-heading"><h3>${P(p("baqaya_title"))}</h3>${i?`<button type="button" class="secondary-button" data-add-baqaya>${P(p("baqaya_add"))}</button>`:""}</div>
  ${n>0?`<p class="manual-baqaya-total">${P(p("baqaya_total_label",null,{amount:s(n/100)}))}</p>`:""}
  ${o?`<ul class="manual-baqaya-list">${o}</ul>`:`<p class="manual-baqaya-empty">${P(p("baqaya_empty"))}</p>`}
  <p class="manual-baqaya-hint">${P(p("baqaya_collect_hint"))}</p>`}var Jt="shahdara_daily_cash_handovers_v1";function te(t){return String(t).replace(/[\u06f0-\u06f9]/g,a=>String(a.charCodeAt(0)-1776)).replace(/[\u0660-\u0669]/g,a=>String(a.charCodeAt(0)-1632)).replace(/[\uff10-\uff19]/g,a=>String(a.charCodeAt(0)-65296))}function Qt(t){if(typeof t=="number")return Number.isFinite(t)&&t>=0?Math.round(t*100)/100:null;if(typeof t!="string")return null;let a=te(t.trim()).replace(/[,٬]/g,"");if(!/^\d+(\.\d{1,2})?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)?Math.round(e*100)/100:null}function jt(t){return t===!0||t===1||typeof t=="string"&&t.trim().toLowerCase()==="true"}function K(t){if(typeof t!="string")return"";let a=t.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,"").replace(/\s+/g," ").trim(),e=a.toLowerCase();return["","n/a","na","not set","not-set","notset","-","--","none","null","undefined"].includes(e)?"":a}function Nt(t){return typeof t!="string"?"":te(t.trim()).slice(0,10)}function rn(t){if(typeof t!="string"||!/^\d{4}-\d{2}-\d{2}$/.test(t))return!1;let a=new Date(`${t}T00:00:00Z`);return!Number.isNaN(a.getTime())&&a.toISOString().slice(0,10)===t&&t.slice(0,4)!=="0000"}function cn(t){if(typeof t!="string")return t;let a=t.trimStart();return/^[=+\-@|%]/.test(a)&&!/^-\d+(\.\d+)?$/.test(a)?`'${t}`:t}function Ft(t){return typeof t=="string"&&K(t)?`s:${t.trim()}`:typeof t=="number"&&Number.isFinite(t)?`n:${t}`:""}function Et(t){return!!t&&typeof t=="object"&&!Array.isArray(t)}function dn(t){if(typeof t=="number")return Number.isFinite(t)?Math.round(t*100)/100:null;if(typeof t!="string")return null;let a=te(t.trim()).replace(/[,٬]/g,"");if(!/^-?\d+(\.\d{1,2})?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)?Math.round(e*100)/100:null}function ze(t){let a=Pe(t)!==null,e=a?dn(t?.amount):Qt(t?.amount);return e===null||e===0||e<0&&!a?null:e}function lt(t){return K(t).toLowerCase().replace(/\s+/g," ")}function m(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function gt(t){return m(t)}function bt(t=new Date){if(!t||isNaN(t.getTime()))return"";let a=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Karachi",year:"numeric",month:"2-digit",day:"2-digit"}),e=Object.fromEntries(a.formatToParts(t).filter(n=>n.type!=="literal").map(n=>[n.type,n.value]));return`${e.year}-${e.month}-${e.day}`}function Lt(t){let a=K(t);if(!a)return!0;let e=a.toLowerCase();return e.includes("jazzcash")||e.includes("easypaisa")||e.includes("bank")||e.includes("raast")||e.includes("online")||e.includes("portal")?!1:e.includes("cash")||e===""}function je(t,a=""){let e=K(t).toLowerCase(),n=K(a).toLowerCase();return e.includes("waseem")||n.includes("waseem")?"Waseem Abbasi Shop":e.includes("hassan")||n.includes("hassan")||e.includes("balla")||n.includes("balla")?"Hassan Balla Shop":Lt(t)?"Direct Field / Doorstep Cash":"Digital & Online Wallets"}function Fe(t,a=""){let e=K(a);if(e)return e;let n=K(t).toLowerCase();return n.includes("waseem")?"Waseem Abbasi":n.includes("hassan")||n.includes("balla")?"Hassan":Lt(t)?"Direct / Counter Till":"Online / Digital Settlement"}function xt(t={},a=new Date,e={}){let n=Nt(e?.selectedDate),i=rn(n)?n:bt(a)||bt(new Date),o=i.slice(0,7),[d,h]=o.split("-"),c=parseInt(d,10)||2026,y=parseInt(h,10)||10,b=new Date(c,y,0).getDate()||30,D=0,u=new Set;for(let g of Array.isArray(t?.customers)?t.customers:[]){if(!Et(g)||jt(g.archived))continue;let N=Ft(g.id);if(N){if(u.has(N))continue;u.add(N)}for(let{month:T,bill:U}of Re(g)){if(T!==o)continue;let j=Qt(U.dueAmount);j!==null&&j>0&&(D+=Math.round(j*100))}}let l=Math.round(D/100),E=l>0?Math.round(l/b):0,f=0,S=0,q=0,I=0,_=new Map,z=new Map,M=new Map,L=new Map,G=[],X=new Set;for(let g of Array.isArray(t?.customers)?t.customers:[]){if(!Et(g)||jt(g.archived))continue;let N=Array.isArray(g.bills)?g.bills:[];for(let T of N){if(!Et(T))continue;let U=Array.isArray(T.payments)?T.payments:[];for(let j of U)if(Et(j)&&!jt(j.voided)&&Nt(j.date)===i){let tt=ze(j),A=Ft(j.id);if(tt!==null&&!(A&&X.has(A))){A&&X.add(A);let Z=Math.round(tt*100);f+=Z,tt>0&&S++;let st=K(j.method)||"Cash",nt=lt(st),v=_.get(nt)||{name:st,amount:0};_.set(nt,{name:v.name,amount:v.amount+tt}),tt>0&&z.set(nt,(z.get(nt)||0)+1);let C=Lt(st);C?q+=Z:I+=Z;let w=je(st,j.paidBy),k=M.get(w)||{amount:0,count:0,isCash:C};M.set(w,{amount:k.amount+tt,count:k.count+(tt>0?1:0),isCash:C});let O=Fe(st,j.paidBy),H=lt(O),F=L.get(H)||{name:O,amount:0,count:0};L.set(H,{name:F.name,amount:F.amount+tt,count:F.count+(tt>0?1:0)}),G.push({id:j.id,customerId:g.id,customerNumber:g.customerNumber,customerName:K(g.name)||"Subscriber",mohalla:K(g.mohalla)||K(g.zone)||"Shahdara",billMonth:T.month,amount:tt,method:st,paidBy:K(j.paidBy),date:j.date,isCash:C,...tt<0?{isReversal:!0}:{},shopName:w,collectorName:O})}}}}if(!G.some(g=>g.amount>0)&&Array.isArray(t?.billing)&&t.billing.length>0)for(let g of t.billing){if(!Et(g))continue;let N=Array.isArray(g.payments)?g.payments:g.amount&&Nt(g.date)===i?[g]:[];for(let T of N)if(!(!Et(T)||jt(T.voided))&&Nt(T.date)===i){let U=ze(T),j=Ft(T.id||g.id);if(U!==null&&!(j&&X.has(j))){j&&X.add(j);let tt=Math.round(U*100);f+=tt,U>0&&S++;let A=K(T.method)||K(T.paymentMethod)||K(g.paymentMethod)||"Cash",Z=lt(A),st=_.get(Z)||{name:A,amount:0};_.set(Z,{name:st.name,amount:st.amount+U}),U>0&&z.set(Z,(z.get(Z)||0)+1);let nt=Lt(A);nt?q+=tt:I+=tt;let v=K(T.paidBy)||K(T.collector)||K(T.collectorName)||K(g.collectorName),C=je(A,v),w=M.get(C)||{amount:0,count:0,isCash:nt};M.set(C,{amount:w.amount+U,count:w.count+(U>0?1:0),isCash:nt});let k=Fe(A,v),O=lt(k),H=L.get(O)||{name:k,amount:0,count:0};L.set(O,{name:H.name,amount:H.amount+U,count:H.count+(U>0?1:0)}),G.push({id:T.id||g.id,customerId:g.customerId||T.customerId||"",customerNumber:g.customerNumber||T.customerNumber||"",customerName:K(g.customerName)||K(T.customerName)||"Subscriber",mohalla:K(g.mohalla)||"Shahdara",billMonth:g.month||o,amount:U,method:A,paidBy:v,date:T.date,isCash:nt,...U<0?{isReversal:!0}:{},shopName:C,collectorName:k})}}}let $=Math.round(f/100),W=Math.round(q/100),ht=Math.round(I/100),dt=E>0?Math.round($/E*100):$>0?100:0,pt=S>0?Math.round($/S):0,mt=[..._.entries()].map(([g,N])=>({method:N.name,amount:N.amount,count:z.get(g)||0,percent:$>0?Math.round(N.amount/$*100):0,isCash:Lt(N.name)})).sort((g,N)=>N.amount-g.amount),vt=[...M.entries()].map(([g,N])=>({name:g,amount:N.amount,count:N.count,percent:$>0?Math.round(N.amount/$*100):0,isCash:N.isCash})).sort((g,N)=>N.amount-g.amount),ut=[...L.values()].map(g=>({name:g.name,amount:g.amount,count:g.count,percent:$>0?Math.round(g.amount/$*100):0})).sort((g,N)=>N.amount-g.amount),St=0,it=new Map,R=[],wt=new Set;for(let g of Array.isArray(t?.expenses)?t.expenses:[])if(Et(g)&&Nt(g.date)===i){let N=Qt(g.amount),T=Ft(g.id);if(N!==null&&N>0&&!(T&&wt.has(T))){T&&wt.add(T),St+=Math.round(N*100);let U=K(g.category)||"General";it.set(U,(it.get(U)||0)+N),R.push({id:g.id,category:U,amount:N,notes:K(g.notes),date:g.date})}}let Y=Math.round(St/100),x=R.length,J=[...it.entries()].map(([g,N])=>({category:g,amount:N,count:R.filter(T=>T.category===g).length,percent:Y>0?Math.round(N/Y*100):0})).sort((g,N)=>N.amount-g.amount),et=W-Y,rt=$-Y,kt=$>0?Math.round(W/$*100):0,yt=$>0?Math.round(ht/$*100):0,ct=G.length?"reversal-only":"no-activity",At=G.length?"Reversal Only Today":"No Activity Today";return S>0&&(dt>=100?(ct="exceeded",At="Target Met (100%+)"):dt>=60?(ct="on-track",At="On Track"):(ct="below-target",At="Below Target")),{todayStr:i,currentMonth:o,todayCollected:$,todayCount:S,dailyTarget:E,targetAttainment:dt,averageTicket:pt,methods:mt,shops:vt,collectors:ut,cashCollected:W,digitalCollected:ht,cashSharePct:kt,digitalSharePct:yt,todayExpenses:Y,todayExpenseCount:x,expensesList:R,expenseCategories:J,netCashInHand:et,netDayBalance:rt,receipts:G,closingStatus:ct,statusLabel:At}}function Ue(t,a=new Date,e={}){let n=xt(t,a,e),i=["💰 SHAHDARA ISP — DAILY REGISTER CLOSING",`Date: ${n.todayStr} PKT`,"-----------------------------------------",`• Total Collections Today: ${s(n.todayCollected)} (${n.todayCount} transactions)`,`• Daily Benchmark Target: ${s(n.dailyTarget)} (${n.targetAttainment}% attainment)`,`• Average Ticket Size: ${s(n.averageTicket)}`,`• Closing Status: ${n.statusLabel}`,"","[ CASH RECONCILIATION & TILL ]",`• Physical Cash In: ${s(n.cashCollected)} (${n.cashSharePct}%)`,`• Digital / Online In: ${s(n.digitalCollected)} (${n.digitalSharePct}%)`,`• Expenses Paid Today: ${s(n.todayExpenses)} (${n.todayExpenseCount} items)`,`• 💵 Net Cash in Hand: ${s(n.netCashInHand)}`,`• 📊 Net Day Balance: ${s(n.netDayBalance)}`,"","[ PAYMENT METHODS TODAY ]"];if(n.methods.length>0?n.methods.forEach(o=>{i.push(`• ${o.method}: ${s(o.amount)} (${o.percent}%)`)}):i.push(`• No receipts recorded for ${n.todayStr}`),n.shops.length>0&&(i.push("","[ SHOP & COLLECTOR TOTALS ]"),n.shops.forEach(o=>{i.push(`• ${o.name}: ${s(o.amount)} (${o.count} receipts · ${o.percent}%)`)}),n.collectors.length>0)){let o=n.collectors.map(d=>`${d.name}: ${s(d.amount)} (${d.count})`).join(" | ");i.push(`• Collectors / Handlers: ${o}`)}return n.expensesList.length>0&&(i.push("","[ EXPENSES PAID TODAY ]"),n.expensesList.forEach(o=>{i.push(`• ${o.category}: ${s(o.amount)}${o.notes?` (${o.notes})`:""}`)})),i.push("-----------------------------------------","Verified Local Device Register · Shahdara ISP"),i.join(`
`)}function pn(t,a=new Date,e={}){let n=xt(t,a,e),i=["*💰 شاہدرہ آئی ایس پی — یومیہ رجسٹر کلوزنگ*","*SHAHDARA ISP — DAILY REGISTER CLOSING*",`📅 تاریخ / Date: *${n.todayStr} PKT*`,"━━━━━━━━━━━━━━━━━━━━━━",`• کل وصولیاں / Collections: *${s(n.todayCollected)}* (${n.todayCount} رسیدیں / txs)`,`• یومیہ ٹارگٹ / Benchmark Target: ${s(n.dailyTarget)} (${n.targetAttainment}% attainment)`,`• اوسط فی کسٹمر / Average Ticket: ${s(n.averageTicket)}`,`• یومیہ کیفیت / Status: *${n.statusLabel}*`,"","*💵 کیش اور دراز کا کھاتہ / Cash in Till*",`• نقد کیش وصولی / Cash In: *${s(n.cashCollected)}* (${n.cashSharePct}%)`,`• ڈیجیٹل و آن لائن / Digital In: *${s(n.digitalCollected)}* (${n.digitalSharePct}%)`,`• آج کے اخراجات / Expenses Paid: *${s(n.todayExpenses)}* (${n.todayExpenseCount} items)`,`• 🟢 *خالص نقد کیش دراز میں / Net Cash in Hand: ${s(n.netCashInHand)}*`,`• 📊 مجموعی یومیہ بیلنس / Net Day Balance: *${s(n.netDayBalance)}*`,"","*🏪 دوکان و کلیکشن پوائنٹس / Shops & Points*"];return n.shops.length>0?n.shops.forEach(o=>{i.push(`• ${o.name}: ${s(o.amount)} (${o.count} txs)`)}):i.push("• کوئی وصولی درج نہیں / No collections recorded"),n.expensesList.length>0&&(i.push("","*📋 آج کے ادا شدہ اخراجات / Expenses Paid*"),n.expensesList.forEach(o=>{i.push(`• ${o.category}: ${s(o.amount)}${o.notes?` (${o.notes})`:""}`)})),i.push("━━━━━━━━━━━━━━━━━━━━━━","_تصدیق شدہ آف لائن رجسٹر · شاہدرہ نیٹ ورک_"),i.join(`
`)}function un(t){function a(n){return n==null?'""':`"${String(cn(n)).replace(/"/g,'""')}"`}let e=[];e.push(["SHAHDARA ISP — DAILY CASH REGISTER & CLOSING AUDIT"]),e.push(["Date",t.todayStr,"Month",t.currentMonth]),e.push(["Total Collections (PKR)",t.todayCollected,"Receipts Count",t.todayCount]),e.push(["Daily Target (PKR)",t.dailyTarget,"Target Attainment %",`${t.targetAttainment}%`]),e.push(["Physical Cash In (PKR)",t.cashCollected,"Digital Collections (PKR)",t.digitalCollected]),e.push(["Expenses Paid Today (PKR)",t.todayExpenses,"Net Cash in Hand (PKR)",t.netCashInHand]),e.push(["Net Day Balance (PKR)",t.netDayBalance,"Closing Status",t.statusLabel]),e.push([]),e.push(["--- PAYMENT METHODS & CHANNELS ---"]),e.push(["Method Name","Type","Amount (PKR)","Count","Share %"]);for(let n of t.methods??[])e.push([n.method,n.isCash?"Physical Cash":"Digital/Bank",n.amount,n.count,`${n.percent}%`]);e.push([]),e.push(["--- SHOP & POINT ATTRIBUTION ---"]),e.push(["Shop / Point Name","Amount (PKR)","Count","Share %"]);for(let n of t.shops??[])e.push([n.name,n.amount,n.count,`${n.percent}%`]);e.push([]),e.push(["--- OPERATING EXPENSES TODAY ---"]),e.push(["Expense ID","Date","Category","Amount (PKR)","Description / Notes"]);for(let n of t.expensesList??[])e.push([n.id,n.date,n.category,n.amount,n.notes]);(t.expensesList??[]).length===0&&e.push(["None",t.todayStr,"N/A",0,"No operational expenses recorded today"]),e.push([]),e.push(["--- CUSTOMER RECEIPTS RECORDED TODAY ---"]),e.push(["Customer #","Subscriber Name","Mohalla / Area","Bill Month","Amount (PKR)","Payment Method","Paid By / Collector","Shop Attribution"]);for(let n of t.receipts??[])e.push([n.customerNumber,n.customerName,n.mohalla,n.billMonth,n.amount,n.method,n.paidBy,n.shopName]);return(t.receipts??[]).length===0&&e.push(["N/A","No receipts","N/A","N/A",0,"N/A","N/A","N/A"]),"\uFEFF"+e.map(n=>n.map(a).join(",")).join(`\r
`)}function Ge(t,{format:a="a4",title:e="Shahdara ISP Daily Closing",ispName:n="Shahdara ISP Network Operations"}={}){return a==="pos"||a==="thermal"?`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${m(e)} - 80mm POS</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Courier New', Courier, monospace, sans-serif;
      font-size: 11px;
      line-height: 1.35;
      color: #000;
      background: #fff;
      margin: 0;
      padding: 4px;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .bold { font-weight: bold; }
    .divider { border-top: 1px dashed #000; margin: 6px 0; }
    .double-divider { border-top: 2px solid #000; margin: 6px 0; }
    .header h1 { font-size: 14px; margin: 0 0 2px 0; text-transform: uppercase; }
    .header p { margin: 1px 0; font-size: 10px; }
    .flex-row { display: flex; justify-content: space-between; margin: 2px 0; }
    .table { width: 100%; border-collapse: collapse; margin: 4px 0; }
    .table th { text-align: left; border-bottom: 1px solid #000; padding: 2px 0; font-size: 10px; }
    .table td { padding: 2px 0; font-size: 10px; }
    .highlight-box { border: 1px solid #000; padding: 4px; margin: 6px 0; text-align: center; }
    .highlight-val { font-size: 15px; font-weight: bold; }
    .signature-area { margin-top: 15px; text-align: center; font-size: 9px; }
  </style>
</head>
<body>
  <div class="header text-center">
    <h1 class="bold">${m(n)}</h1>
    <p class="bold">DAILY REGISTER CLOSING (روزنامچہ)</p>
    <p>Date: ${m(t.todayStr)} PKT</p>
    <p>Status: ${m(t.statusLabel)}</p>
  </div>

  <div class="divider"></div>

  <div class="flex-row">
    <span>Total Collections:</span>
    <span class="bold">${m(s(t.todayCollected))}</span>
  </div>
  <div class="flex-row">
    <span>Receipts Count:</span>
    <span>${t.todayCount} txs</span>
  </div>
  <div class="flex-row">
    <span>Daily Target:</span>
    <span>${m(s(t.dailyTarget))} (${t.targetAttainment}%)</span>
  </div>
  <div class="flex-row">
    <span>Average Ticket:</span>
    <span>${m(s(t.averageTicket))}</span>
  </div>

  <div class="divider"></div>

  <div class="bold" style="margin-bottom: 3px;">TILL & CASH RECONCILIATION:</div>
  <div class="flex-row">
    <span>• Physical Cash In:</span>
    <span class="bold">${m(s(t.cashCollected))}</span>
  </div>
  <div class="flex-row">
    <span>• Digital / Online In:</span>
    <span>${m(s(t.digitalCollected))}</span>
  </div>
  <div class="flex-row">
    <span>• Expenses Paid Today:</span>
    <span>-${m(s(t.todayExpenses))}</span>
  </div>

  <div class="highlight-box">
    <div style="font-size: 10px;">NET CASH IN HAND (DRAWER FLOAT)</div>
    <div class="highlight-val">${m(s(t.netCashInHand))}</div>
    <div style="font-size: 9px;">Net Day Balance: ${m(s(t.netDayBalance))}</div>
  </div>

  <div class="divider"></div>

  <div class="bold" style="margin-bottom: 3px;">SHOP / POINT BREAKDOWN:</div>
  ${(t.shops??[]).map(o=>`
    <div class="flex-row">
      <span>${m(o.name)}:</span>
      <span class="bold">${m(s(o.amount))} (${o.count})</span>
    </div>
  `).join("")}

  ${(t.expensesList??[]).length>0?`
    <div class="divider"></div>
    <div class="bold" style="margin-bottom: 3px;">EXPENSES PAID TODAY:</div>
    ${(t.expensesList??[]).map(o=>`
      <div class="flex-row">
        <span>${m(o.category)}:</span>
        <span>${m(s(o.amount))}</span>
      </div>
    `).join("")}
  `:""}

  <div class="double-divider"></div>

  <div class="signature-area">
    <p>Cashier / Drawer Checked: ________________</p>
    <p style="margin-top: 10px;">Manager / Proprietor Sign: ________________</p>
    <p style="margin-top: 6px; font-size: 8px;">Offline Local Device Record · Shahdara ISP</p>
  </div>
</body>
</html>`:`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${m(e)} - A4 Register Closing Statement</title>
  <style>
    @page { size: A4 portrait; margin: 12mm 15mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      font-size: 12px;
      color: #1e293b;
      background: #fff;
      margin: 0;
      padding: 0;
    }
    .header-table { width: 100%; border-bottom: 2px solid #0e5b4d; padding-bottom: 8px; margin-bottom: 12px; }
    .header-logo { font-size: 20px; font-weight: 800; color: #0e5b4d; margin: 0; }
    .header-subtitle { font-size: 11px; color: #64748b; margin: 2px 0 0 0; }
    .meta-box { text-align: right; font-size: 11px; color: #475569; }
    .kpi-grid { display: flex; gap: 8px; margin-bottom: 14px; }
    .kpi-card { flex: 1; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; background: #f8fafc; }
    .kpi-card.highlight { background: #f0fdf4; border-color: #86efac; }
    .kpi-label { font-size: 9px; text-transform: uppercase; color: #64748b; font-weight: 700; margin-bottom: 2px; }
    .kpi-value { font-size: 16px; font-weight: 800; color: #0f172a; }
    .kpi-card.highlight .kpi-value { color: #0e5b4d; }
    .kpi-sub { font-size: 10px; color: #64748b; margin-top: 2px; }
    .section-title { font-size: 12px; font-weight: 700; color: #0e5b4d; margin: 12px 0 6px 0; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; }
    .side-by-side { display: flex; gap: 12px; margin-bottom: 10px; }
    .half-col { flex: 1; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 8px; }
    th { background: #f1f5f9; color: #334155; font-weight: 700; text-align: left; padding: 5px 8px; border: 1px solid #cbd5e1; }
    td { padding: 4px 8px; border: 1px solid #cbd5e1; }
    .text-right { text-align: right; }
    .text-center { text-align: center; }
    .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 9px; font-weight: 700; }
    .badge-cash { background: #dcfce7; color: #166534; }
    .badge-digital { background: #dbeafe; color: #1e40af; }
    .signatures { display: flex; justify-content: space-between; margin-top: 30px; padding-top: 10px; }
    .sig-line { width: 45%; border-top: 1px solid #000; text-align: center; font-size: 10px; padding-top: 4px; }
  </style>
</head>
<body>
  <table class="header-table">
    <tr>
      <td>
        <h1 class="header-logo">${m(n)}</h1>
        <p class="header-subtitle">Executive Daily Cash Register &amp; Till Closing Statement (یومیہ روزنامچہ)</p>
      </td>
      <td class="meta-box">
        <div><strong>Closing Date:</strong> ${m(t.todayStr)} PKT</div>
        <div><strong>Register Month:</strong> ${m(t.currentMonth)}</div>
        <div><strong>Closing Status:</strong> ${m(t.statusLabel)}</div>
      </td>
    </tr>
  </table>

  <div class="kpi-grid">
    <div class="kpi-card">
      <div class="kpi-label">Total Collections</div>
      <div class="kpi-value">${m(s(t.todayCollected))}</div>
      <div class="kpi-sub">${t.todayCount} total receipts</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Physical Cash In</div>
      <div class="kpi-value">${m(s(t.cashCollected))}</div>
      <div class="kpi-sub">${t.cashSharePct}% of day collections</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Expenses Paid Today</div>
      <div class="kpi-value" style="color: #b91c1c;">${m(s(t.todayExpenses))}</div>
      <div class="kpi-sub">${t.todayExpenseCount} expense vouchers</div>
    </div>
    <div class="kpi-card highlight">
      <div class="kpi-label">Net Cash in Hand (Till)</div>
      <div class="kpi-value">${m(s(t.netCashInHand))}</div>
      <div class="kpi-sub">Drawer physical balance</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Target Attainment</div>
      <div class="kpi-value">${t.targetAttainment}%</div>
      <div class="kpi-sub">Target: ${m(s(t.dailyTarget))}/day</div>
    </div>
  </div>

  <div class="side-by-side">
    <div class="half-col">
      <div class="section-title">Shop &amp; Channel Attribution</div>
      <table>
        <thead>
          <tr>
            <th>Shop / Method</th>
            <th>Type</th>
            <th class="text-right">Receipts</th>
            <th class="text-right">Amount (PKR)</th>
          </tr>
        </thead>
        <tbody>
          ${(t.shops??[]).map(o=>`
            <tr>
              <td><strong>${m(o.name)}</strong></td>
              <td><span class="badge ${o.isCash?"badge-cash":"badge-digital"}">${o.isCash?"Cash":"Online"}</span></td>
              <td class="text-right">${o.count}</td>
              <td class="text-right"><strong>${m(s(o.amount))}</strong></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>

    <div class="half-col">
      <div class="section-title">Today's Operating Expenses</div>
      <table>
        <thead>
          <tr>
            <th>Category</th>
            <th>Notes / Details</th>
            <th class="text-right">Amount (PKR)</th>
          </tr>
        </thead>
        <tbody>
          ${(t.expensesList??[]).length>0?(t.expensesList??[]).map(o=>`
            <tr>
              <td><strong>${m(o.category)}</strong></td>
              <td>${m(o.notes||"-")}</td>
              <td class="text-right" style="color: #b91c1c;"><strong>${m(s(o.amount))}</strong></td>
            </tr>
          `).join(""):`
            <tr>
              <td colspan="3" class="text-center" style="color: #64748b; padding: 10px;">No operational expenses paid today.</td>
            </tr>
          `}
        </tbody>
      </table>
    </div>
  </div>

  <div class="section-title">Customer Receipts Ledger (${t.todayCount} entries today)</div>
  <table>
    <thead>
      <tr>
        <th style="width: 50px;">Cust #</th>
        <th>Customer Name</th>
        <th>Area / Mohalla</th>
        <th>Bill Month</th>
        <th>Method</th>
        <th>Paid By / Collector</th>
        <th class="text-right">Amount (PKR)</th>
      </tr>
    </thead>
    <tbody>
      ${(t.receipts??[]).length>0?(t.receipts??[]).map(o=>`
        <tr>
          <td>#${o.customerNumber}</td>
          <td><strong>${m(o.customerName)}</strong></td>
          <td>${m(o.mohalla)}</td>
          <td>${m(o.billMonth)}</td>
          <td><span class="badge ${o.isCash?"badge-cash":"badge-digital"}">${m(o.method)}</span></td>
          <td>${m(o.paidBy||"-")}</td>
          <td class="text-right"><strong>${m(s(o.amount))}</strong></td>
        </tr>
      `).join(""):`
        <tr>
          <td colspan="7" class="text-center" style="color: #64748b; padding: 12px;">No payment receipts recorded for this date.</td>
        </tr>
      `}
    </tbody>
  </table>

  <div class="signatures">
    <div class="sig-line">
      Cashier / Till Reconciler Signature<br>
      <span style="font-size: 9px; color: #64748b;">(Verified physical cash in register drawer)</span>
    </div>
    <div class="sig-line">
      Proprietor / Operations Manager Signature<br>
      <span style="font-size: 9px; color: #64748b;">(Approved closing &amp; register ledger)</span>
    </div>
  </div>
</body>
</html>`}function hn(t){let n=t.todayCollected||0,i=t.cashCollected||0,o=t.digitalCollected||0,d=t.todayExpenses||0,h=t.netCashInHand,c=380,y=n>0?Math.max(2,Math.round(i/n*c)):0,b=n>0?Math.max(0,c-y):0,D=t.dailyTarget||1,u=Math.min(100,t.targetAttainment||0),l=Math.round(u/100*c),E=t.closingStatus==="exceeded"?"#10b981":t.closingStatus==="on-track"?"#3b82f6":t.closingStatus==="below-target"?"#f59e0b":"#94a3b8";return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 180" width="100%" class="daily-closing-svg" role="img" aria-label="Daily register closing visualization">
  <defs>
    <linearGradient id="dcCashGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#10b981"/>
      <stop offset="100%" stop-color="#059669"/>
    </linearGradient>
    <linearGradient id="dcDigitalGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#3b82f6"/>
      <stop offset="100%" stop-color="#2563eb"/>
    </linearGradient>
    <linearGradient id="dcCardGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f8fafc"/>
      <stop offset="100%" stop-color="#f1f5f9"/>
    </linearGradient>
  </defs>

  <rect width="640" height="180" rx="10" fill="var(--card-bg, #ffffff)" stroke="var(--border-color, #e2e8f0)" stroke-width="1"/>

  <!-- Title & Date -->
  <text x="20" y="28" font-size="13" font-weight="700" fill="var(--text-primary, #0f172a)">Daily Register &amp; Till Status</text>
  <text x="20" y="44" font-size="11" fill="var(--text-muted, #64748b)">Date: ${gt(t.todayStr)} PKT · ${t.todayCount} Receipts</text>

  <!-- Right Till Telemetry Card -->
  <rect x="420" y="16" width="200" height="148" rx="8" fill="url(#dcCardGrad)" stroke="var(--border-color, #cbd5e1)" stroke-width="1"/>
  <text x="432" y="38" font-size="10" font-weight="700" fill="#64748b" letter-spacing="0.05em">NET CASH IN HAND (TILL)</text>
  <text x="432" y="66" font-size="18" font-weight="800" fill="${h>=0?"#0e5b4d":"#b91c1c"}">${gt(s(h))}</text>
  <text x="432" y="86" font-size="10" fill="#64748b">Physical cash left in drawer</text>

  <line x1="432" y1="96" x2="608" y2="96" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3,3"/>

  <text x="432" y="112" font-size="10" fill="#475569">Expenses Paid: <tspan font-weight="700" fill="#b91c1c">-${gt(s(d))}</tspan></text>
  <text x="432" y="128" font-size="10" fill="#475569">Net Day Balance: <tspan font-weight="700" fill="#0f172a">${gt(s(t.netDayBalance))}</tspan></text>
  
  <rect x="432" y="136" width="100" height="18" rx="4" fill="${E}" opacity="0.2"/>
  <text x="440" y="149" font-size="9" font-weight="700" fill="${E}">${gt(t.statusLabel)}</text>

  <!-- Collections Stacked Bar -->
  <text x="20" y="68" font-size="10" font-weight="700" fill="var(--text-muted, #64748b)">COLLECTIONS MIX (${gt(s(n))})</text>
  <rect x="20" y="76" width="${c}" height="20" rx="4" fill="#e2e8f0"/>
  ${n>0?`
    <rect x="20" y="76" width="${y}" height="20" rx="4" fill="url(#dcCashGrad)"/>
    <rect x="${20+y}" y="76" width="${b}" height="20" rx="4" fill="url(#dcDigitalGrad)"/>
  `:""}

  <!-- Legend -->
  <circle cx="25" cy="108" r="4" fill="#10b981"/>
  <text x="33" y="112" font-size="10" fill="var(--text-primary, #334155)">Cash In: ${gt(s(i))} (${t.cashSharePct}%)</text>

  <circle cx="210" cy="108" r="4" fill="#3b82f6"/>
  <text x="218" y="112" font-size="10" fill="var(--text-primary, #334155)">Digital / Online: ${gt(s(o))} (${t.digitalSharePct}%)</text>

  <!-- Benchmark Run Rate Gauge -->
  <text x="20" y="134" font-size="10" font-weight="700" fill="var(--text-muted, #64748b)">DAILY TARGET ATTAINMENT (${t.targetAttainment}%)</text>
  <rect x="20" y="142" width="${c}" height="10" rx="5" fill="#e2e8f0"/>
  <rect x="20" y="142" width="${l}" height="10" rx="5" fill="${E}"/>
  <text x="20" y="164" font-size="9" fill="var(--text-muted, #64748b)">Benchmark: ${gt(s(t.dailyTarget))}/day · ${t.todayCount} receipts</text>
</svg>`}function Zn(t,a=new Date,e={}){let n=e.onToast,i=e.clipboard,o=typeof e.getState=="function"?e.getState:typeof t=="function"?t:()=>t,d=o()||t,h=e.getReferenceDate?e.getReferenceDate():a||new Date,c=xt(d,h),y=document.getElementById("dashboardDailyClosingValue"),b=document.getElementById("dashboardDailyClosingPeriod"),D=document.getElementById("dashboardClosingStatusBadge"),u=document.getElementById("quickActionDailyClosingSlip");y&&(y.textContent=c.todayCount>0?p("dash_closing_value",null,{amount:s(c.todayCollected),count:c.todayCount}):p("dash_no_payments")),b&&(c.todayCount>0||c.todayExpenses>0?b.textContent=p("dash_closing_target",null,{target:s(c.dailyTarget),pct:c.targetAttainment,cash:s(c.netCashInHand)}):b.textContent=p("dash_closing_target_alt",null,{target:s(c.dailyTarget),pct:c.targetAttainment}));let l={"no-activity":"dash_closing_status_no",exceeded:"dash_closing_status_met","on-track":"dash_closing_status_track","below-target":"dash_closing_status_below"};if(D){let E=l[c.closingStatus];D.textContent=E?p(E):c.statusLabel,D.className=`closing-badge badge-${c.closingStatus}`}u&&((u.dataset?u.dataset.wired:u.getAttribute?.("data-wired"))||(u.dataset?u.dataset.wired="true":u.setAttribute&&u.setAttribute("data-wired","true"),u.addEventListener("click",async()=>{let f=o()||t,q=Ue(f,new Date),I=!1,_=i||(typeof navigator<"u"?navigator.clipboard:null);if(_&&typeof _.writeText=="function")try{await _.writeText(q),I=!0}catch{I=!1}if(!I&&typeof document<"u")try{let M=document.createElement("textarea");M.value=q,M.style.position="fixed",M.style.opacity="0",document.body.appendChild(M),M.select(),I=document.execCommand("copy"),document.body.removeChild(M)}catch{I=!1}typeof n=="function"&&n(I?p("dash_closing_copied"):p("dash_closing_ready"));let z=document.getElementById("dailyClosingModal");z&&typeof z.showModal=="function"&&!z.open&&z.showModal()})))}function fn(t=[],a=""){if(!Array.isArray(t))return[];let e=String(a||"").trim().toLowerCase();return e?t.filter(n=>{if(!n)return!1;let i=String(n.customerNumber||"").toLowerCase(),o=String(n.customerName||"").toLowerCase(),d=String(n.mohalla||"").toLowerCase(),h=String(n.billMonth||"").toLowerCase(),c=String(n.method||"").toLowerCase(),y=String(n.paidBy||"").toLowerCase(),b=String(n.amount||"");return i.includes(e)||o.includes(e)||d.includes(e)||h.includes(e)||c.includes(e)||y.includes(e)||b.includes(e)}):[...t]}function gn(t=[],a="customerNumber",e=!0){return Array.isArray(t)?[...t].sort((i,o)=>{let d=i?i[a]:void 0,h=o?o[a]:void 0;if(a==="customerNumber"||a==="amount"){let D=Number(d)||0,u=Number(h)||0;return e?D-u:u-D}let c=String(d||"").toLowerCase(),y=String(h||"").toLowerCase(),b=c.localeCompare(y);return e?b:-b}):[]}function It(t=typeof localStorage<"u"?localStorage:null,a=null){if(!t||typeof t.getItem!="function")return[];try{let e=t.getItem(Jt);if(!e)return[];let n=JSON.parse(e);return Array.isArray(n)?a?n.filter(i=>i&&i.date===a):n:[]}catch{return[]}}function Xt(t={},a,e="all"){let n=a||bt(new Date),i=xt(t,new Date,{selectedDate:n}),o=(i.receipts||[]).filter(u=>u.isCash),d=new Map,h=u=>{let l=lt(u);l&&!d.has(l)&&d.set(l,K(u))};h("All Physical Cash / General Till"),(i.collectors||[]).forEach(u=>h(u.name)),(i.shops||[]).forEach(u=>{u.isCash&&h(u.name)});let c=lt(e),y=!e||c==="all"||c===lt("All Physical Cash / General Till"),b=o.filter(u=>y?!0:lt(u.collectorName)===c||lt(u.shopName)===c||lt(u.paidBy)===c),D=0;return b.forEach(u=>{D+=Math.round(Number(u.amount||0)*100)}),{date:n,collectorName:y?"All Physical Cash / General Till":e,expectedCash:Math.round(D/100),receiptCount:b.filter(u=>Number(u.amount)>0).length,receipts:b,availableCollectors:Array.from(d.values())}}function mn(t={},a=typeof localStorage<"u"?localStorage:null){if(!t.date)return{success:!1,error:"Handover date is required."};let e=(t.collectorName||"All Physical Cash / General Till").trim(),n=Math.max(0,Math.round(Number(t.countedCash||0)*100)/100),i=Math.max(0,Math.round(Number(t.expectedCash||0)*100)/100),o=Math.round((n-i)*100)/100,d=t.denominationCount!=null?Ne(t.denominationCount):null,h="balanced";o<0?h="shortage":o>0&&(h="surplus");let c=a||(typeof localStorage<"u"?localStorage:null),y=It(c),b=y.findIndex(l=>Nt(l?.date)===Nt(t.date)&&lt(l?.collectorName)===lt(e)),D=new Date().toISOString();if(b>=0){let l=y[b];if(!t.correctionReason)return{success:!1,error:`Correction reason is mandatory. Handover for ${e} on ${t.date} was already signed off. Direct edits are forbidden; please provide a correction reason to record an audit log.`,existingRecord:l,requiresCorrectionReason:!0};let E={id:`corr-${Date.now()}-${Math.random().toString(36).slice(2,6)}`,timestamp:D,previousCounted:l.countedCash,previousCountedCash:l.countedCash,previousExpectedCash:l.expectedCash,previousVariance:l.variance,previousStatus:l.status,newCounted:n,newCountedCash:n,newExpectedCash:i,newVariance:o,newStatus:h,reason:String(t.correctionReason||"Correction recorded").trim(),editedBy:String(t.handedOverTo||"Owner").trim()},f={...l,countedCash:n,expectedCash:i,variance:o,status:h,handedOverTo:String(t.handedOverTo||l.handedOverTo||"Owner").trim(),notes:String(t.notes||l.notes||"").trim(),lastModifiedAt:D,corrections:[...l.corrections||[],E]};if(d&&(f.denominationCount=d),y[b]=f,c&&typeof c.setItem=="function")try{c.setItem(Jt,JSON.stringify(y))}catch{}return{success:!0,record:f,handover:f,isCorrection:!0}}let u={id:`handover-${t.date}-${Date.now()}-${Math.random().toString(36).slice(2,6)}`,date:t.date,collectorName:e,expectedCash:i,countedCash:n,variance:o,status:h,handedOverTo:String(t.handedOverTo||"Owner").trim(),notes:String(t.notes||"").trim(),supervisorSignature:String(t.supervisorSignature||"").trim(),handedOverAt:D,corrections:[]};if(d&&(u.denominationCount=d),y.push(u),c&&typeof c.setItem=="function")try{c.setItem(Jt,JSON.stringify(y))}catch{}return{success:!0,record:u,handover:u,isCorrection:!1}}function yn(t){if(!t)return"No handover record provided.";let a=["🤝 SHAHDARA ISP — CASH HANDOVER AUDIT",`Date: ${t.date} PKT`,`Collector / Handler: ${t.collectorName}`,`Handed Over To: ${t.handedOverTo||"Owner"}`,`Timestamp: ${t.handedOverAt||new Date().toISOString()}`,"-----------------------------------------",`• Expected Cash: PKR ${Number(t.expectedCash||0).toLocaleString()}`,`• Physical Counted: PKR ${Number(t.countedCash||0).toLocaleString()}`,`• Variance:      ${t.variance>=0?"+":""}PKR ${Number(t.variance||0).toLocaleString()} [${(t.status||"balanced").toUpperCase()}]`,t.notes?`• Notes: ${t.notes}`:null].filter(Boolean);return t.denominationCount&&(a.push("","[ DENOMINATION COUNT ]"),a.push(...ke(t.denominationCount).split(`
`))),Array.isArray(t.corrections)&&t.corrections.length>0&&(a.push("","[ AUDITED CORRECTION HISTORY ]"),t.corrections.forEach((e,n)=>{a.push(`${n+1}. At ${e.timestamp}: was PKR ${Number(e.previousCountedCash).toLocaleString()} (var: ${e.previousVariance}), corrected to PKR ${Number(e.newCountedCash).toLocaleString()} (var: ${e.newVariance})`),a.push(`   Reason: ${e.reason} · By: ${e.editedBy||"Owner"}`)})),a.push("-----------------------------------------","Tamper-Resistant Local Register · Shahdara ISP"),a.join(`
`)}function Cn(t){if(!t)return"";let a=t.variance===0?"برابر / متوازن (Balanced)":t.variance<0?`کمی / شارٹیج (-PKR ${Math.abs(t.variance).toLocaleString()})`:`اضافی / سرپلس (+PKR ${t.variance.toLocaleString()})`,e=["*🤝 شاہدرہ آئی ایس پی — یومیہ کیش ہینڈ اوور و تصدیق*","*SHAHDARA ISP — CASH HANDOVER AUDIT*",`📅 تاریخ / Date: *${t.date} PKT*`,`👤 وصول کنندہ / Collector: *${t.collectorName}*`,`🏢 وصول شدہ برائے / Handed Over To: *${t.handedOverTo||"Owner"}*`,"━━━━━━━━━━━━━━━━━━━━━━",`• متوقع نقد کیش / Expected: *PKR ${Number(t.expectedCash||0).toLocaleString()}*`,`• گن کر وصول کیش / Counted: *PKR ${Number(t.countedCash||0).toLocaleString()}*`,`• فرق و پڑتال / Variance: *${a}*`,t.notes?`• تفصیلات / Notes: ${t.notes}`:null,`⏰ وقت تصدیق / Time: ${t.handedOverAt||""}`].filter(Boolean);return Array.isArray(t.corrections)&&t.corrections.length>0&&(e.push("","*📝 آڈٹ لاگ برائے درستگی / Correction Audit:*"),t.corrections.forEach((n,i)=>{e.push(`${i+1}. ${n.timestamp}: Counted PKR ${n.newCountedCash} (وجہ: ${n.reason})`)})),e.push("━━━━━━━━━━━━━━━━━━━━━━","_محفوظ آف لائن تصدیق · شاہدرہ نیٹ ورک_"),e.join(`
`)}function bn(t,{title:a="Cash Handover Audit"}={}){return t?`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${m(a)} - ${m(t.date)}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    body { font-family: monospace, sans-serif; font-size: 11px; color: #000; padding: 4px; margin: 0 auto; max-width: 320px; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .bold { font-weight: bold; }
    .divider { border-top: 1px dashed #000; margin: 6px 0; }
    .row { display: flex; justify-content: space-between; margin: 3px 0; }
  </style>
</head>
<body>
  <div class="text-center bold" style="font-size: 14px;">SHAHDARA ISP NETWORK</div>
  <div class="text-center bold" style="font-size: 12px;">DAILY CASH HANDOVER SLIP</div>
  <div class="text-center" style="font-size: 9px; color: #475569;">(80mm thermal / A4 Register Statement)</div>
  <div class="divider"></div>
  <div class="row"><span>Date:</span><span class="bold">${m(t.date)}</span></div>
  <div class="row"><span>Collector:</span><span class="bold">${m(t.collectorName)}</span></div>
  <div class="row"><span>Received By:</span><span>${m(t.handedOverTo||"Owner")}</span></div>
  <div class="row"><span>Timestamp:</span><span>${m(t.handedOverAt?t.handedOverAt.slice(0,19).replace("T"," "):"")}</span></div>
  <div class="divider"></div>
  <div class="row"><span>Expected Cash:</span><span class="bold">PKR ${Number(t.expectedCash||0).toLocaleString()}</span></div>
  <div class="row"><span>Counted Cash:</span><span class="bold">PKR ${Number(t.countedCash||0).toLocaleString()}</span></div>
  <div class="row" style="font-size: 12px;"><span>Variance:</span><span class="bold">${t.variance>=0?"+":""}PKR ${Number(t.variance||0).toLocaleString()} (${m(t.status||"balanced")})</span></div>
  ${t.notes?`<div class="divider"></div><div><strong>Notes:</strong> ${m(t.notes)}</div>`:""}
  <div class="divider"></div>
  <div style="margin-top: 24px; display: flex; justify-content: space-between; font-size: 10px;">
    <div>Collector Signature: ____________</div>
    <div>Receiver Signature: ____________</div>
  </div>
  <div class="text-center" style="font-size: 9px; margin-top: 15px; color: #555;">Audited Local Closing · Non-Repudiable Entry</div>
</body>
</html>`:"<p>No handover record provided.</p>"}function Xn(t,{referenceDate:a=new Date,onToast:e,onHandoverSaved:n}={}){let i=document.getElementById("dailyClosingModal");if(!i)return null;let o=document.getElementById("dailyClosingDateInput"),d=document.getElementById("dailyClosingPrevDateBtn"),h=document.getElementById("dailyClosingNextDateBtn"),c=document.getElementById("dailyClosingTodayDateBtn"),y=document.getElementById("dcKpiTotal"),b=document.getElementById("dcKpiCount"),D=document.getElementById("dcKpiCash"),u=document.getElementById("dcKpiDigital"),l=document.getElementById("dcKpiExpenses"),E=document.getElementById("dcKpiNetCash"),f=document.getElementById("dcKpiNetBalance"),S=document.getElementById("dcKpiAttainment"),q=document.getElementById("dailyClosingSvgContainer"),I=document.getElementById("dailyClosingShopsTableBody"),_=document.getElementById("dailyClosingExpensesTableBody"),z=document.getElementById("dailyClosingReceiptsTableBody"),M=document.getElementById("dailyClosingReceiptsEmpty"),L=document.getElementById("dailyClosingExpensesEmpty"),G="customerNumber",X=!0,$="",W=document.getElementById("dailyClosingReceiptsSearch"),ht=document.getElementById("dailyClosingReceiptsCount"),dt=document.getElementById("resetDailyClosingReceiptsBtn"),pt=i&&typeof i.querySelectorAll=="function"?i.querySelectorAll("th[data-sort-dcr]"):[],mt=document.getElementById("dcCopySlipBtn"),vt=document.getElementById("dcShareWhatsAppBtn"),ut=document.getElementById("dcPrintA4Btn"),St=document.getElementById("dcPrintPosBtn"),it=document.getElementById("dcExportCsvBtn"),R=document.getElementById("handoverCollectorSelect"),wt=document.getElementById("handoverExpectedCashDisplay"),Y=document.getElementById("handoverCountedCashInput"),x=document.getElementById("handoverVarianceBadge"),J=document.getElementById("handoverToInput"),et=document.getElementById("handoverNotesInput"),rt=document.getElementById("handoverStatusBanner"),kt=document.getElementById("handoverCorrectionWrap"),yt=document.getElementById("handoverCorrectionReasonInput"),ct=document.getElementById("recordHandoverBtn"),At=document.getElementById("copyHandoverSlipBtn"),g=document.getElementById("shareHandoverWhatsAppBtn"),N=document.getElementById("printHandoverSlipBtn"),T=document.getElementById("closeDailyClosingModalBtn"),U=document.getElementById("closeDailyClosingSecondaryBtn"),j=document.getElementById("openDailyClosingModalBtn"),tt=document.getElementById("quickActionDailyClosing"),A=o&&o.value?o.value:bt(a);function Z(){let v=typeof t=="function"?t():{},C=xt(v,new Date,{selectedDate:A});if(o&&(o.value=A),y&&(y.textContent=s(C.todayCollected)),b&&(b.textContent=`${C.todayCount} Receipts`),D&&(D.textContent=`${s(C.cashCollected)} (${C.cashSharePct}%)`),u&&(u.textContent=`${s(C.digitalCollected)} (${C.digitalSharePct}%)`),l&&(l.textContent=`-${s(C.todayExpenses)}`),E&&(E.textContent=s(C.netCashInHand),E.style.color=C.netCashInHand>=0?"#0e5b4d":"#b91c1c"),f&&(f.textContent=s(C.netDayBalance)),S&&(S.textContent=`${C.targetAttainment}% (${C.statusLabel})`),q&&(q.innerHTML=hn(C)),I&&(C.shops.length>0?I.innerHTML=C.shops.map(V=>`
          <tr>
            <td style="padding: 8px 10px; font-weight: 600;">${m(V.name)}</td>
            <td style="padding: 8px 10px; text-align: center;">
              <span class="badge ${V.isCash?"badge-cash":"badge-digital"}" style="padding: 2px 6px; border-radius: 4px; font-size: 11px; font-weight: 700; background: ${V.isCash?"#dcfce7":"#dbeafe"}; color: ${V.isCash?"#166534":"#1e40af"};">
                ${V.isCash?"Physical Cash":"Digital/Bank"}
              </span>
            </td>
            <td style="padding: 8px 10px; text-align: right;">${V.count}</td>
            <td style="padding: 8px 10px; text-align: right; font-weight: 700;">${m(s(V.amount))}</td>
            <td style="padding: 8px 10px; text-align: right; color: var(--muted);">${V.percent}%</td>
          </tr>
        `).join(""):I.innerHTML=`<tr><td colspan="5" class="dash-empty-cell dash-empty-cell-muted">No collections recorded on ${m(A)}.</td></tr>`),_&&(C.expensesList.length>0?(L&&(L.hidden=!0),_.innerHTML=C.expensesList.map(V=>`
          <tr>
            <td style="padding: 8px 10px; font-weight: 600; color: var(--ds-danger);">${m(V.category)}</td>
            <td style="padding: 8px 10px;">${m(V.notes||"-")}</td>
            <td style="padding: 8px 10px; text-align: right; font-weight: 700; color: var(--ds-danger);">${m(s(V.amount))}</td>
          </tr>
        `).join("")):(L&&(L.hidden=!1),_.innerHTML="")),z){let V=fn(C.receipts,$),Bt=gn(V,G,X);if(ht&&(C.receipts.length===0?ht.textContent="0 Receipts":$?ht.textContent=`${V.length} of ${C.receipts.length} Receipts`:ht.textContent=`${C.receipts.length} Receipts`),dt&&(dt.style.display=$?"inline-block":"none"),pt&&pt.length&&pt.forEach(Q=>{let Dt=Q.getAttribute("data-sort-dcr"),ft=Q.querySelector(".sort-indicator");Dt===G?(Q.setAttribute("aria-sort",X?"ascending":"descending"),ft&&(ft.textContent=X?"▲":"▼")):(Q.setAttribute("aria-sort","none"),ft&&(ft.textContent="⇅"))}),Bt.length>0)M&&(M.hidden=!0),z.innerHTML=Bt.map(Q=>`
          <tr>
            <td style="padding: 8px 10px; font-family: monospace;">#${Q.customerNumber}</td>
            <td style="padding: 8px 10px; font-weight: 600;">${m(Q.customerName)}</td>
            <td style="padding: 8px 10px; color: var(--muted);">${m(Q.mohalla)}</td>
            <td style="padding: 8px 10px; font-family: monospace;">${m(Q.billMonth)}</td>
            <td style="padding: 8px 10px; text-align: right; font-weight: 700; color: var(--green);">${m(s(Q.amount))}</td>
            <td style="padding: 8px 10px;">
              <span class="badge ${Q.isCash?"badge-cash":"badge-digital"}" style="padding: 2px 6px; border-radius: 4px; font-size: 11px; font-weight: 700; background: ${Q.isCash?"#dcfce7":"#dbeafe"}; color: ${Q.isCash?"#166534":"#1e40af"};">
                ${m(Q.method)}
              </span>
            </td>
            <td style="padding: 8px 10px; color: var(--muted);">${m(Q.paidBy||"-")}</td>
          </tr>
        `).join("");else{if(M)if(M.hidden=!1,C.receipts.length>0){M.innerHTML=`No receipts matching &ldquo;<strong>${m($)}</strong>&rdquo; on this date. <button type="button" id="dailyClosingReceiptsClearInlineBtn" class="link-btn" style="background:none; border:none; color:var(--green); text-decoration:underline; cursor:pointer; font-size:11px; padding:0; margin-left:4px;">Clear search</button>`;let Q=document.getElementById("dailyClosingReceiptsClearInlineBtn");Q&&Q.addEventListener("click",()=>{$="",W&&(W.value=""),Z(),W&&W.focus()})}else M.textContent="No customer receipts recorded for this date.";z.innerHTML=""}}let w=R&&R.value||"All Physical Cash / General Till",k=Xt(v,A,w);if(R){let V=R.value,Bt=k.availableCollectors||["All Physical Cash / General Till"],Q=Array.from(R.options||[]).map(Dt=>Dt.value);Bt.join("|")!==Q.join("|")&&(R.innerHTML="",Bt.forEach(Dt=>{let ft=document.createElement("option");ft.value=Dt,ft.textContent=Dt,Dt===V&&(ft.selected=!0),R.appendChild(ft)}))}wt&&(wt.textContent=s(k.expectedCash));let O=R&&R.value||w,F=It(void 0,A).find(V=>V.collectorName===O);if(F){if(Y&&document.activeElement!==Y&&(Y.value=F.countedCash),J&&document.activeElement!==J&&(J.value=F.handedOverTo||"Owner"),et&&document.activeElement!==et&&(et.value=F.notes||""),rt){rt.hidden=!1;let V=Array.isArray(F.corrections)?F.corrections.length:0;rt.innerHTML=`
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
            <span>🔒 <strong>Signed Off:</strong> ${m(F.handedOverAt?F.handedOverAt.slice(0,16).replace("T"," "):"")} to <strong>${m(F.handedOverTo||"Owner")}</strong></span>
            <span class="badge" style="background: ${F.status==="balanced"?"#dcfce7":F.status==="surplus"?"#e0f2fe":"#fee2e2"}; color: ${F.status==="balanced"?"#166534":F.status==="surplus"?"#0369a1":"#991b1b"}; font-weight: 700; padding: 2px 6px; border-radius: 4px;">
              Variance: ${F.variance>=0?"+":""}${m(s(F.variance))} (${m(F.status)})
            </span>
          </div>
          ${V>0?`<div style="font-size: 11px; color: var(--muted); margin-top: 4px;">📝 ${V} Audited Correction(s) logged on this handover.</div>`:""}
        `}kt&&(kt.hidden=!1),ct&&(ct.textContent="Record Handover Correction (Audited)")}else rt&&(rt.hidden=!0),kt&&(kt.hidden=!0),ct&&(ct.textContent="Sign Off & Record Handover");let Tt=Number(Y?.value||0),Ut=Number(k.expectedCash||0),Kt=Math.round((Tt-Ut)*100)/100;x&&(Kt===0?(x.textContent="PKR 0 (Exact Match / متوازن)",x.style.background="#dcfce7",x.style.color="#166534"):Kt<0?(x.textContent=`-PKR ${Math.abs(Kt).toLocaleString()} (Shortage / کیش کم ہے)`,x.style.background="#fee2e2",x.style.color="#991b1b"):(x.textContent=`+PKR ${Kt.toLocaleString()} (Surplus / کیش زیادہ ہے)`,x.style.background="#e0f2fe",x.style.color="#0369a1"))}function st(){A=bt(new Date),$="",W&&(W.value=""),Z(),typeof i.showModal=="function"?i.showModal():i.setAttribute("open","")}function nt(){typeof i.close=="function"?i.close():i.removeAttribute("open")}return T&&T.addEventListener("click",nt),U&&U.addEventListener("click",nt),j&&j.addEventListener("click",st),tt&&tt.addEventListener("click",st),i.addEventListener("click",v=>{v.target===i&&nt()}),o&&o.addEventListener("change",()=>{o.value&&(A=o.value,Z())}),d&&d.addEventListener("click",()=>{let v=new Date(`${A}T12:00:00+05:00`);v.setDate(v.getDate()-1),A=bt(v),Z()}),h&&h.addEventListener("click",()=>{let v=new Date(`${A}T12:00:00+05:00`);v.setDate(v.getDate()+1),A=bt(v),Z()}),c&&c.addEventListener("click",()=>{A=bt(new Date),Z()}),mt&&mt.addEventListener("click",async()=>{let v=typeof t=="function"?t():{},C=Ue(v,new Date,{selectedDate:A});try{navigator?.clipboard?.writeText?(await navigator.clipboard.writeText(C),e&&e("Daily closing slip copied to clipboard!")):e&&e("Clipboard unavailable.")}catch{e&&e("Copy failed.")}}),vt&&vt.addEventListener("click",()=>{let v=typeof t=="function"?t():{},C=pn(v,new Date,{selectedDate:A}),w=encodeURIComponent(C);window.open(`https://wa.me/?text=${w}`,"_blank"),e&&e("Opened WhatsApp daily closing briefing draft.")}),ut&&ut.addEventListener("click",()=>{let v=typeof t=="function"?t():{},C=xt(v,new Date,{selectedDate:A}),w=Ge(C,{format:"a4"}),k=window.open("","_blank");k&&(k.document.open(),k.document.write(w),k.document.close(),k.focus(),k.print())}),St&&St.addEventListener("click",()=>{let v=typeof t=="function"?t():{},C=xt(v,new Date,{selectedDate:A}),w=Ge(C,{format:"pos"}),k=window.open("","_blank");k&&(k.document.open(),k.document.write(w),k.document.close(),k.focus(),k.print())}),it&&it.addEventListener("click",()=>{let v=typeof t=="function"?t():{},C=xt(v,new Date,{selectedDate:A}),w=un(C),k=new Blob([w],{type:"text/csv;charset=utf-8;"}),O=URL.createObjectURL(k),H=document.createElement("a");H.href=O,H.download=`shahdara_daily_closing_${A}.csv`,document.body.appendChild(H),H.click(),document.body.removeChild(H),URL.revokeObjectURL(O),e&&e(`Exported daily closing CSV for ${A}`)}),W&&W.addEventListener("input",()=>{$=W.value||"",Z()}),dt&&dt.addEventListener("click",()=>{$="",W&&(W.value=""),Z(),W&&W.focus()}),pt&&pt.length&&pt.forEach(v=>{let C=()=>{let w=v.getAttribute("data-sort-dcr");w&&(G===w?X=!X:(G=w,X=w!=="amount"),Z())};v.addEventListener("click",C),v.addEventListener("keydown",w=>{(w.key==="Enter"||w.key===" ")&&(w.preventDefault(),C())})}),R&&R.addEventListener("change",()=>{Z()}),Y&&Y.addEventListener("input",()=>{let v=typeof t=="function"?t():{},C=R&&R.value||"All Physical Cash / General Till",w=Xt(v,A,C),k=Number(Y.value||0),O=Number(w.expectedCash||0),H=Math.round((k-O)*100)/100;x&&(H===0?(x.textContent="PKR 0 (Exact Match / متوازن)",x.style.background="#dcfce7",x.style.color="#166534"):H<0?(x.textContent=`-PKR ${Math.abs(H).toLocaleString()} (Shortage / کیش کم ہے)`,x.style.background="#fee2e2",x.style.color="#991b1b"):(x.textContent=`+PKR ${H.toLocaleString()} (Surplus / کیش زیادہ ہے)`,x.style.background="#e0f2fe",x.style.color="#0369a1"))}),ct&&ct.addEventListener("click",()=>{let v=typeof t=="function"?t():{},C=R&&R.value||"All Physical Cash / General Till",w=Xt(v,A,C),k=Number(Y?.value||0),H=!!It(void 0,A).find(Ut=>Ut.collectorName===C),F=yt?yt.value.trim():"";if(H&&!F){e&&e("Please enter a correction reason before updating signed-off handover."),yt&&yt.focus();return}let Tt=mn({date:A,collectorName:C,expectedCash:w.expectedCash,countedCash:k,handedOverTo:J?J.value.trim():"Owner",notes:et?et.value.trim():"",correctionReason:F,isCorrection:H});if(!Tt.success)e&&e(Tt.error||"Failed to record handover.");else{yt&&(yt.value=""),e&&e(Tt.isCorrection?"Handover correction recorded and audited.":"Handover signed off successfully!"),Z();try{typeof n=="function"&&n(Tt)}catch{}}}),At&&At.addEventListener("click",async()=>{let v=R?R.value:"All Physical Cash / General Till",C=It(void 0,A),w=C.find(O=>O.collectorName===v)||C[0];if(!w){e&&e("No saved handover record to copy.");return}let k=yn(w);try{navigator?.clipboard?.writeText?(await navigator.clipboard.writeText(k),e&&e("Cash handover slip copied to clipboard!")):e&&e("Clipboard unavailable.")}catch{e&&e("Copy failed.")}}),g&&g.addEventListener("click",()=>{let v=R?R.value:"All Physical Cash / General Till",C=It(void 0,A),w=C.find(H=>H.collectorName===v)||C[0];if(!w){e&&e("No saved handover record to share.");return}let k=Cn(w),O=encodeURIComponent(k);window.open(`https://wa.me/?text=${O}`,"_blank"),e&&e("Opened WhatsApp cash handover briefing draft.")}),N&&N.addEventListener("click",()=>{let v=R?R.value:"All Physical Cash / General Till",C=It(void 0,A),w=C.find(H=>H.collectorName===v)||C[0];if(!w){e&&e("No saved handover record to print.");return}let k=bn(w),O=window.open("","_blank");O&&(O.document.open(),O.document.write(k),O.document.close(),O.focus(),O.print())}),{open:st,close:nt,render:Z}}var xn=/^\d{4}-\d{2}$/,$n=864e5,vn=[31,28,31,30,31,30,31,31,30,31,30,31];function ee(t){return String(t).replace(/[۰-۹٠-٩０-９]/g,a=>{let e=a.charCodeAt(0);return e>=1776&&e<=1785?String(e-1776):e>=1632&&e<=1641?String(e-1632):String(e-65296)})}function Ot(t){if(typeof t!="string")return"";let a=ee(t.trim()),e=/^(\d{4})-(\d{2})-(\d{2})$/.exec(a);if(!e)return"";let n=Number(e[1]),i=Number(e[2]),o=Number(e[3]);if(n<1||i<1||i>12)return"";let d=n%4===0&&n%100!==0||n%400===0,h=i===2&&d?29:vn[i-1];return o>=1&&o<=h?a:""}function Sn(t){if(typeof t!="string")return"";let a=ee(t.trim());if(!xn.test(a))return"";let e=Number(a.slice(5,7));return Number(a.slice(0,4))>=1&&e>=1&&e<=12?a:""}function $t(t){if(typeof t=="number")return Number.isFinite(t)&&Math.abs(t)<=Number.MAX_SAFE_INTEGER?t:null;if(typeof t!="string")return null;let a=ee(t.trim()).replace(/,/g,"");if(!/^-?\d+(\.\d+)?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)&&Math.abs(e)<=Number.MAX_SAFE_INTEGER?e:null}function Ve(t){return Rt(t).replace(/[\u00ad\u200b-\u200f\ufeff]/g,"").replace(/\s+/g," ").trim().toLowerCase()}function wn(t){return Rt(t).replace(/[\u00ad\u200b-\u200f\ufeff]/g,"").replace(/\s+/g," ").trim()}function We(t,a){let e=Ot(t),n=Ot(a);if(!e||!n)return null;let i=Date.parse(`${e}T00:00:00Z`),o=Date.parse(`${n}T00:00:00Z`);return!Number.isFinite(i)||!Number.isFinite(o)?null:Math.round((i-o)/$n)}function Ye(t){return Math.round(t*10)/10}function An(t){let a=$t(t);return a===null?0:a}function at(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function Ze(t,a,e,n=new Date){let i=n instanceof Date&&!Number.isNaN(n.getTime())?n:new Date,o=ge(i),d=Sn(e)||o.slice(0,7),h=be(Array.isArray(a)?a:[]),c=Ce(t,h,i),y=new Map(c.map(f=>[Ve(f.shop),An(f.unsettled)])),b=new Map,D=f=>{let S=Ve(f);return S?(b.has(S)||b.set(S,{shop:wn(f),collected:0,sharePct:null,unsettled:y.get(S)??0,oldestUnsettledDate:null,oldestUnsettledDays:null,unsettledWarning:!1,avgSettlementLagDays:null,settlementsInMonth:0,lagSamples:0}),b.get(S)):null};for(let f of c)D(f.shop);for(let f of ye(t)){let S=D(f.shop);if(!S)continue;let q=Ot(f.date),I=$t(f.amount);q&&q.slice(0,7)===d&&I!==null&&I!==0&&(S.collected+=I);let _=$t(f.remaining);_!==null&&_>0&&q&&q<=o&&(!S.oldestUnsettledDate||q<S.oldestUnsettledDate)&&(S.oldestUnsettledDate=q)}let u=new Set;for(let f of h){if(!f||typeof f.shop!="string"||!f.shop)continue;let S=Ot(f.date);if(!S||S.slice(0,7)!==d)continue;let q=typeof f.id=="string"?f.id.trim().toLowerCase():"";if(q){if(u.has(q))continue;u.add(q)}let I=D(f.shop);if(!I)continue;I.settlementsInMonth+=1;let _=I._lagSum||0,z=I.lagSamples,M=new Set;for(let L of Array.isArray(f.allocations)?f.allocations:[]){let G=L?`${String(L.paymentId??"").trim().toLowerCase()}|${Ot(L.date)}|${$t(L.amount)}`:"";if(G){if(M.has(G))continue;M.add(G)}let X=We(S,L&&L.date);X===null||X<0||(_+=X,z+=1)}I._lagSum=_,I.lagSamples=z}let l=[...b.values()],E=l.reduce((f,S)=>f+S.collected,0);for(let f of l){if(f.sharePct=E>0?Ye(f.collected/E*100):null,f.oldestUnsettledDate){let S=We(o,f.oldestUnsettledDate);f.oldestUnsettledDays=S===null?null:Math.max(0,S)}f.unsettledWarning=f.oldestUnsettledDays!==null&&f.oldestUnsettledDays>7,f.avgSettlementLagDays=f.lagSamples>0?Ye((f._lagSum||0)/f.lagSamples):null,delete f._lagSum}return l.sort((f,S)=>S.collected-f.collected||String(f.shop).localeCompare(String(S.shop))),{month:d,today:o,totalCollected:E,shops:l}}function Xe(t,a=null){let e=at(p("shopscore_title",a)),n=t&&Array.isArray(t.shops)?t.shops:[];if(n.length===0)return`<article class="owner-khata-section shop-scorecard-section"><h3>${e}</h3><p>${at(p("shopscore_empty",a))}</p></article>`;let i=n.map(o=>{let d=y=>{let b=$t(y);return b===null||b<0?"—":at(p("shopscore_days",a,{count:b}))},h=$t(o.sharePct),c=h===null?"—":`${at(String(Math.min(100,Math.max(0,h))))}%`;return`
      <article class="shop-scorecard-card${o.unsettledWarning===!0?" shop-scorecard-card-warn":""}">
        <h4>${at(o.shop)}</h4>
        <p><span>${at(p("shopscore_collected",a))}</span><strong>${at(Wt($t(o.collected)))}</strong></p>
        <p><span>${at(p("shopscore_share",a))}</span><strong>${c}</strong></p>
        <p><span>${at(p("shopscore_unsettled",a))}</span><strong>${at(Wt($t(o.unsettled)))}</strong></p>
        <p><span>${at(p("shopscore_oldest",a))}</span><strong>${d(o.oldestUnsettledDays)}</strong></p>
        <p><span>${at(p("shopscore_lag",a))}</span><strong>${d(o.avgSettlementLagDays)}</strong></p>
        ${o.unsettledWarning===!0?`<p class="shop-scorecard-warn">⚠️ ${at(p("shopscore_warn",a))}</p>`:""}
      </article>`}).join("");return`<article class="owner-khata-section shop-scorecard-section"><h3>${e}</h3><div class="shop-scorecard-cards">${i}</div><p class="shop-scorecard-note">${at(p("shopscore_note",a))}</p></article>`}var Ht=/^\d{4}-\d{2}$/,Dn=/nayapay|bandwidth|upstream|field/i;var En="Direct Cash",Nn={"۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9","٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9"};function Qe(t){return typeof t=="string"?t.replace(/[۰-۹٠-٩]/g,a=>Nn[a]):t}function Pt(t){if(typeof t=="number")return Number.isFinite(t)?t:null;if(typeof t!="string")return null;let a=Qe(t).trim().replace(/,/g,"");if(!/^-?\d+(\.\d+)?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)?e:null}function ne(t){return t===!0||t===1?!0:typeof t=="string"?["true","yes","1","voided","archived","deleted"].includes(t.trim().toLowerCase()):!1}function kn(t){if(!t||typeof t!="object")return!1;if(ne(t.voided)||ne(t.archived)||ne(t.deleted))return!0;let a=typeof t.status=="string"?t.status.trim().toLowerCase():"";return["voided","void","archived","deleted","cancelled","canceled"].includes(a)}function tn(t){if(typeof t!="string")return"";let a=Qe(t).trim(),e=a.match(/^(\d{4})-(\d{2})-(\d{2})$/);if(!e)return"";let n=Number(e[1]),i=Number(e[2]),o=Number(e[3]),d=new Date(Date.UTC(n,i-1,o));return d.getUTCFullYear()===n&&d.getUTCMonth()===i-1&&d.getUTCDate()===o?a:""}function Je(t){return String(t??"").replace(/[\r\n\u2028\u2029]+/g," ").replace(/\s+/g," ").trim()}function en(t){let a=tn(t);return a?a.slice(0,7):""}function Tn(t){let a=me(t?.method,t?.paidBy);return a?{channel:a,kind:"shop"}:$e(t?.method)?{channel:ve(t?.method),kind:"wallet"}:{channel:En,kind:"cash"}}function _n(t,a){let e=new Map;for(let{payment:c}of Vt(t)){if(!c||typeof c!="object"||en(c.date)!==a)continue;let{channel:y,kind:b}=Tn(c),D=`${b}:${y}`,u=Pt(c.amount);if(u===null||u<=0)continue;let l=e.get(D)??{channel:y,kind:b,amount:0,count:0};l.amount+=u,l.count+=1,e.set(D,l)}let n=[...e.values()],i=n.filter(c=>c.kind==="cash"),o=n.filter(c=>c.kind==="shop").sort((c,y)=>y.amount-c.amount||c.channel.localeCompare(y.channel)),d=xe.map(c=>e.get(`wallet:${c}`)).filter(Boolean),h=[...i,...o,...d];for(let c of n)h.includes(c)||h.push(c);return h.map(c=>({channel:c.channel,kind:c.kind,amount:B(c.amount),count:c.count}))}function Gt(t){let a=Pt(t);return a!==null&&a>0?a:0}function In(t,a){let e=0,n=0,i=0,o=0,d=Array.isArray(t?.customers)?t.customers:[];for(let h of d){let c=Array.isArray(h?.bills)?h.bills:[];for(let y of c)!y||y.month!==a||(e+=Gt(y.concessionAmount),n+=Gt(y.referralCreditAmount),i+=Gt(y.depositOffsetAmount),o+=Gt(y.feederHostCreditAmount))}return{concessionsTotal:B(e),referralCreditsTotal:B(n),depositOffsetsTotal:B(i),feederHostCreditsTotal:B(o)}}function se(t){let a=t?.nonCashAdjustments??{};return{concessionsTotal:B(a.concessionsTotal),referralCreditsTotal:B(a.referralCreditsTotal),depositOffsetsTotal:B(a.depositOffsetsTotal),feederHostCreditsTotal:B(a.feederHostCreditsTotal)}}function oe(t){return t.concessionsTotal+t.referralCreditsTotal+t.depositOffsetsTotal+t.feederHostCreditsTotal}function Pn(t,a){let e=0,n=0,i=0;for(let{payment:o}of Vt(t)){if(!o||typeof o!="object"||en(o.date)!==a||ie(o))continue;let d=Me(o),h=Pt(o.amount),c=h===null?0:Math.round(h*100);n+=d,e+=Math.max(0,c-d),d>0&&(i+=1)}return{billCollections:B(e/100),ticketChargesCollected:B(n/100),ticketChargeReceiptCount:i}}function Bn(t,a){let e=0,n=0;for(let i of De(t)){if(i.billingType!=="billed"||i.status!=="Resolved"||!(i.billedAmount>0))continue;let o=String(i.resolvedAt||"").slice(0,7);if(!(!Ht.test(o)||o>a)){if(i.chargePaid){let d=String(i.chargePaidAt||"").slice(0,7);if(!Ht.test(d)||d<=a)continue}e+=i.billedAmount,n+=1}}return{ticketChargesPending:B(e),ticketChargesPendingCount:n}}function r(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function B(t){let a=Number(t||0);return Number.isFinite(a)?Math.round(a):0}function ae(t){if(!Ht.test(String(t||"")))return"—";try{return new Intl.DateTimeFormat(void 0,{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(`${t}-01T00:00:00Z`))}catch{return String(t)}}function Rn(t,a,e={}){let n=Ht.test(String(a||""))?String(a):"",i=Array.isArray(e.complaints)?e.complaints:[],o=Array.isArray(e.settlements)?e.settlements:[],d=Array.isArray(e.tickets)?e.tickets:[],h=Array.isArray(e.roznamchaDays)?e.roznamchaDays:[],c=e.notes&&typeof e.notes=="object"?e.notes:{},y=e.savedSnapshot&&typeof e.savedSnapshot=="object"?e.savedSnapshot:null,b=e.referenceDate instanceof Date?e.referenceDate:new Date;if(!n)return{month:"",validMonth:!1,collected:0,receiptCount:0,pendingArrears:0,arrearsBillCount:0,arrearsCutoff:"",arrearsPartial:!1,shopSettled:0,shopSettledCount:0,shopSettledByShop:[],collectionChannels:[],closingCashInHand:null,nonCashAdjustments:{concessionsTotal:0,referralCreditsTotal:0,depositOffsetsTotal:0,feederHostCreditsTotal:0},billCollections:0,ticketChargesCollected:0,ticketChargeReceiptCount:0,ticketChargesPending:0,ticketChargesPendingCount:0,expenses:0,expenseCount:0,expenseCategories:[],bandwidthFieldExpenses:0,profit:0,isLoss:!1,nasirShare:0,aqibShare:0,installationNet:0,installationSurplus:0,installationSubsidy:0,installationCount:0,installationRecordedCount:0,installationPartial:!1,installationCapexIncluded:!1,distributableProfit:0,totalComplaints:0,totalDowntime:0,areaOutageComplaints:0,areaOutageDowntime:0,topCauses:[],savedSnapshot:null,note:"",badDebtWrittenOff:0,badDebtCustomerCount:0};let u=ce(t,n,b).summary||{},l=he(t?.customers,n),E=e.includeInstallationCapexInSplit===!0,f=B(u.profit),S=E?f-B(l.subsidy):f,q=E?S>0?Math.round(S*re):0:B(u.share),I=de(e.charityReservePct),_=I>0?ue(S,I):null,z=_?_.shareEach:q,M=Array.isArray(u.categoryBreakdown)?u.categoryBreakdown:[],L=M.filter(x=>Dn.test(String(x.category||""))).reduce((x,J)=>x+B(J.amount),0),G=le(t,n,b),X=new Set,$=o.filter(x=>{if(!x||typeof x!="object"||kn(x))return!1;let J=tn(x.date);if(!J||J.slice(0,7)!==n)return!1;let et=Pt(x.amount);if(et===null||et<=0)return!1;let rt=typeof x.id=="string"?x.id.trim():"";if(rt){if(X.has(rt))return!1;X.add(rt)}return!0}),W=new Map;for(let x of $){let J=Rt(String(x.shop||""))||"Unknown shop",et=W.get(J)??{shop:J,amount:0,count:0};et.amount+=B(Pt(x.amount)),et.count+=1,W.set(J,et)}let ht=[...W.values()].sort((x,J)=>J.amount-x.amount),dt=_n(t,n),pt=In(t,n),mt=Pn(t,n),vt=Bn(d,n),ut=Ae(t,h,n,o),St=ut?{balance:B(ut.balance),monthEndDate:ut.monthEndDate,lastClosedDate:ut.lastClosedDate,monthEndClosed:ut.monthEndClosed===!0}:null,it=e.badDebt&&typeof e.badDebt=="object"?e.badDebt:{},R=B(Number.isFinite(Number(it.activeTotal))?Number(it.activeTotal):0),wt=Number.isSafeInteger(Number(it.activeCount))&&Number(it.activeCount)>0?Number(it.activeCount):0,Y=He(i,n);return{month:n,validMonth:!0,collected:B(u.revenue),receiptCount:Number(u.receiptCount||0),pendingArrears:B(G.total),arrearsBillCount:Number(G.billCount||0),arrearsCutoff:String(G.cutoff||""),arrearsPartial:G.partial===!0,shopSettled:$.reduce((x,J)=>x+B(Pt(J.amount)),0),shopSettledCount:$.length,shopSettledByShop:ht,collectionChannels:dt,closingCashInHand:St,nonCashAdjustments:pt,billCollections:mt.billCollections,ticketChargesCollected:mt.ticketChargesCollected,ticketChargeReceiptCount:mt.ticketChargeReceiptCount,ticketChargesPending:vt.ticketChargesPending,ticketChargesPendingCount:vt.ticketChargesPendingCount,expenses:B(u.expenses),expenseCount:Number(u.expenseCount||0),expenseCategories:M,bandwidthFieldExpenses:L,profit:f,isLoss:u.isLoss===!0,nasirShare:z,aqibShare:z,..._&&_.charityReserve>0?{charityReservePct:_.charityReservePct,charityReserve:_.charityReserve}:{},installationNet:B(l.net),installationSurplus:B(l.surplus),installationSubsidy:B(l.subsidy),installationCount:l.installCount,installationRecordedCount:l.recordedCount,installationPartial:l.hasPartial===!0,installationCapexIncluded:E,distributableProfit:_&&_.charityReserve>0?_.distributableProfit:S,totalComplaints:Number(Y.totalComplaints||0),totalDowntime:Number(Y.totalDowntime||0),areaOutageComplaints:Number(Y.areaOutageComplaints||0),areaOutageDowntime:Number(Y.areaOutageDowntime||0),topCauses:(Array.isArray(Y.byCause)?Y.byCause:[]).filter(x=>Number(x.incidents||0)>0).map(x=>({category:x.category,incidents:x.incidents,totalDowntime:x.totalDowntime})),badDebtWrittenOff:R,badDebtCustomerCount:wt,savedSnapshot:y&&y.month===n?{savedAt:String(y.savedAt||""),collection:B(y.collection),pending:B(y.pending),profit:B(y.profit)}:null,note:Ie(c,n)}}function Mn(t){if(!t||!t.validMonth)return"Owner Khata Closing: koi mahina muntakhib nahi.";let a=[`📕 Owner Khata Closing — ${ae(t.month)}`,`Total Bills Collected: ${s(t.collected)} (${t.receiptCount} receipts)`,`Pending Arrears: ${s(t.pendingArrears)}`,`Shop Cash Settled: ${s(t.shopSettled)} (${t.shopSettledCount} handovers)`,`Expenses: ${s(t.expenses)} (${t.expenseCount} entries)`,`NayaPay Bandwidth + Field Expenses: ${s(t.bandwidthFieldExpenses)}`,`Net Profit: ${s(t.profit)}${t.isLoss?" (loss)":""}`,`Nasir share (50%): ${s(t.nasirShare)} · Aqib share (50%): ${s(t.aqibShare)}`,`Complaints: ${t.totalComplaints} · Network Offline: ${t.totalDowntime} h (zone-wide: ${t.areaOutageComplaints} faults, ${t.areaOutageDowntime} h)`];if((t.ticketChargesCollected>0||t.ticketChargesPending>0)&&a.splice(2,0,`Ticket Charges Collected: ${s(t.ticketChargesCollected)}`,`Ticket Charges Pending: ${s(t.ticketChargesPending)}`),t.charityReserve>0){let n=a.findIndex(o=>o.startsWith("Nasir share")),i=`Charity / Sadqah & Emergency Reserve (${t.charityReservePct}%): ${s(t.charityReserve)} — set aside before the 50/50 split`;n>=0?a.splice(n,0,i):a.push(i)}if(t.closingCashInHand){let n=t.closingCashInHand;a.splice(2,0,`Closing Cash-in-Hand (Roznamcha): ${s(n.balance)}${n.monthEndClosed?` · drawer band ${n.monthEndDate}`:" · expected (mahina abhi band nahi hua)"}`)}Array.isArray(t.collectionChannels)&&t.collectionChannels.length&&a.splice(2,0,`Channel Split: ${t.collectionChannels.map(n=>`${Je(n.channel)} ${s(n.amount)}`).join(" · ")}`);let e=se(t);return oe(e)>0&&a.push(`Non-Cash Adjustments: Concessions ${s(e.concessionsTotal)} · Referral Credits ${s(e.referralCreditsTotal)} · Deposit Offsets ${s(e.depositOffsetsTotal)}${e.feederHostCreditsTotal>0?` · Feeder Host Credits ${s(e.feederHostCreditsTotal)}`:""}`),t.installationCount>0&&(t.installationSubsidy>0||t.installationSurplus>0)&&(a.push(t.installationNet>=0?`Installation surplus: ${s(t.installationSurplus)}`:`Installation subsidy (borne by the ISP): ${s(t.installationSubsidy)}`),t.installationCapexIncluded&&a.push(`Distributable profit (after installation subsidy): ${s(t.distributableProfit)}`)),t.badDebtWrittenOff>0&&a.push(`Bad Debt Written Off: ${s(t.badDebtWrittenOff)} (${t.badDebtCustomerCount} customer${t.badDebtCustomerCount===1?"":"s"})`),t.note&&a.push(`Owner note: ${Je(t.note)}`),a.push("Ye report sirf khulasa hai — is se koi bill, payment ya khata tabdeel nahi hota."),a.join(`
`)}function Ln(t){if(!t||!t.validMonth)return"<!doctype html><html><body><p>No month selected.</p></body></html>";let a=t.expenseCategories.map(c=>`<tr><td>${r(c.category)}</td><td>${r(String(c.count))}</td><td>${r(s(c.amount))}</td></tr>`).join(""),e=t.shopSettledByShop.map(c=>`<tr><td>${r(c.shop)}</td><td>${r(String(c.count))}</td><td>${r(s(c.amount))}</td></tr>`).join(""),n=(Array.isArray(t.collectionChannels)?t.collectionChannels:[]).map(c=>`<tr><td>${r(c.channel)}</td><td>${r(String(c.count))}</td><td>${r(s(c.amount))}</td></tr>`).join(""),i=t.topCauses.map(c=>`<tr><td>${r(c.category)}</td><td>${r(String(c.incidents))}</td><td>${r(String(c.totalDowntime))} h</td></tr>`).join(""),o=se(t),d=oe(o)>0?`<h2>Non-cash adjustments</h2>
  <div class="pair"><span>Concessions</span><strong>${r(s(o.concessionsTotal))}</strong></div>
  <div class="pair"><span>Referral credits</span><strong>${r(s(o.referralCreditsTotal))}</strong></div>
  <div class="pair"><span>Security deposit offsets</span><strong>${r(s(o.depositOffsetsTotal))}</strong></div>${o.feederHostCreditsTotal>0?`
  <div class="pair"><span>Feeder host bijli credits</span><strong>${r(s(o.feederHostCreditsTotal))}</strong></div>`:""}`:"",h=t.installationCount>0?`
  <div class="pair"><span>${t.installationNet>=0?"Net installation surplus":"Net installation subsidy (borne by the ISP)"} (${r(String(t.installationCount))} new installation${t.installationCount===1?"":"s"})</span><strong>${r(s(Math.abs(t.installationNet)))}</strong></div>${t.installationCapexIncluded?`
  <div class="pair"><span>Distributable profit (after installation subsidy)</span><strong>${r(s(t.distributableProfit))}</strong></div>`:""}`:"";return`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Owner Khata Closing — ${r(ae(t.month))}</title><style>
    body{font-family:system-ui,Arial,sans-serif;color:#111;max-width:720px;margin:24px auto;padding:0 16px}
    h1{font-size:20px}h2{font-size:16px;margin-top:24px;border-bottom:1px solid #ccc;padding-bottom:4px}
    table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:6px 4px;border-bottom:1px solid #eee}td:last-child,th:last-child{text-align:right}
    .pair{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #eee}.note{background:#f6f6f6;padding:12px;border-radius:8px;white-space:pre-wrap}
    .foot{color:#555;font-size:12px;margin-top:24px}
  </style></head><body>
  <h1>📕 Monthly Business &amp; Network Health Report</h1>
  <p><strong>Shahdara ISP</strong> · ${r(ae(t.month))}</p>
  <h2>Financials</h2>
  <div class="pair"><span>Total Bills Collected (${r(String(t.receiptCount))} receipts)</span><strong>${r(s(t.collected))}</strong></div>
  <div class="pair"><span>Ticket Charges Collected${t.ticketChargeReceiptCount?` (${r(String(t.ticketChargeReceiptCount))} receipts)`:""}</span><strong>${r(s(t.ticketChargesCollected))}</strong></div>
  <div class="pair"><span>Pending Arrears${t.arrearsPartial?" (month still open)":""}</span><strong>${r(s(t.pendingArrears))}</strong></div>
  <div class="pair"><span>Ticket Charges Pending (month end${t.ticketChargesPendingCount?`, ${r(String(t.ticketChargesPendingCount))} tickets`:""})</span><strong>${r(s(t.ticketChargesPending))}</strong></div>
  <div class="pair"><span>Shop Cash Settled (${r(String(t.shopSettledCount))} handovers)</span><strong>${r(s(t.shopSettled))}</strong></div>
  <div class="pair"><span>Expenses (${r(String(t.expenseCount))} entries)</span><strong>${r(s(t.expenses))}</strong></div>
  <div class="pair"><span>NayaPay Bandwidth + Field Expenses (keyword-matched)</span><strong>${r(s(t.bandwidthFieldExpenses))}</strong></div>
  <div class="pair"><span>Net Profit${t.isLoss?" (loss)":""}</span><strong>${r(s(t.profit))}</strong></div>
  ${t.charityReserve>0?`<div class="pair"><span>Charity / Sadqah &amp; Emergency Reserve (${r(String(t.charityReservePct))}% — set aside before the 50/50 split)</span><strong>${r(s(t.charityReserve))}</strong></div>`:""}
  <div class="pair"><span>Nasir share (50% of positive profit)</span><strong>${r(s(t.nasirShare))}</strong></div>
  <div class="pair"><span>Aqib share (50% of positive profit)</span><strong>${r(s(t.aqibShare))}</strong></div>${h}
  ${e?`<h2>Shop cash settled by shop</h2><table><tr><th>Shop</th><th>Handovers</th><th>Amount</th></tr>${e}</table>`:""}
  ${n?`<h2>Collections by channel</h2><table><tr><th>Channel</th><th>Receipts</th><th>Amount</th></tr>${n}</table>`:""}
  ${t.closingCashInHand?`<div class="pair"><span>Closing Cash-in-Hand (Roznamcha) — ${t.closingCashInHand.monthEndClosed?`drawer closed ${r(t.closingCashInHand.monthEndDate)}`:"expected, month-end day not closed"}</span><strong>${r(s(t.closingCashInHand.balance))}</strong></div>`:""}
  ${d}
  ${a?`<h2>Expenses by category</h2><table><tr><th>Category</th><th>Entries</th><th>Amount</th></tr>${a}</table>`:""}
  <h2>Network reliability</h2>
  <div class="pair"><span>Total Complaints</span><strong>${r(String(t.totalComplaints))}</strong></div>
  <div class="pair"><span>Total Network Offline Hours</span><strong>${r(String(t.totalDowntime))} h</strong></div>
  <div class="pair"><span>Zone-wide faults</span><strong>${r(String(t.areaOutageComplaints))} faults · ${r(String(t.areaOutageDowntime))} h</strong></div>
  ${i?`<h2>Outages by cause</h2><table><tr><th>Cause</th><th>Incidents</th><th>Hours</th></tr>${i}</table>`:""}
  ${t.savedSnapshot?`<h2>Saved monthly closing</h2><div class="pair"><span>Saved at</span><strong>${r(t.savedSnapshot.savedAt)}</strong></div><div class="pair"><span>Saved collection / profit</span><strong>${r(s(t.savedSnapshot.collection))} / ${r(s(t.savedSnapshot.profit))}</strong></div>`:"<h2>Saved monthly closing</h2><p>No saved monthly closing snapshot for this month.</p>"}
  ${t.note?`<h2>Owner closing note</h2><div class="note">${r(t.note)}</div>`:""}
  <p class="foot">This report only summarizes the ledger — it never changes bills, payments, expenses, or customers. Pending Arrears counts unpaid balances on bills through this month, with payments counted through ${r(t.arrearsCutoff||"month end")}.</p>
  </body></html>`}function ya(t,{onToast:a}={}){let e=typeof document<"u"?document.getElementById("ownerKhataModal"):null;if(!e)return null;let n=l=>e.querySelector(`#${l}`),i=qt();function o(){let l=t(),E=(l.monthlyClosings??[]).find(f=>f.month===i)??null;return Rn(l,i,{complaints:Se(),settlements:Yt(),tickets:Ee(),notes:Zt(),roznamchaDays:we(),charityReservePct:pe().charityReservePct,savedSnapshot:E,includeInstallationCapexInSplit:fe().includeInstallationCapexInSplit})}function d(){let l=o(),E=n("ownerKhataSummaryLine");E&&(E.textContent=l.validMonth?`Collected ${s(l.collected)} · Arrears ${s(l.pendingArrears)} · Expenses ${s(l.expenses)} · Net profit ${s(l.profit)} · ${l.totalComplaints} complaints · ${l.totalDowntime} h offline`:"Choose a month to see its closing report.");let f=n("ownerKhataBody");if(f){let q=l.shopSettledByShop.map($=>`<p><span>${r($.shop)}</span><strong>${r(s($.amount))}</strong><small> · ${r(String($.count))} handovers</small></p>`).join(""),I=l.expenseCategories.map($=>`<p><span>${r($.category)}</span><strong>${r(s($.amount))}</strong><small> · ${r(String($.count))} entries</small></p>`).join(""),_=l.topCauses.map($=>`<p><span>${r($.category)}</span><strong>${r(String($.incidents))} faults · ${r(String($.totalDowntime))} h</strong></p>`).join(""),z=l.collectionChannels.map($=>`<p><span>${r($.kind==="cash"?p("khata2_channel_direct_cash"):$.channel)}</span><strong>${r(s($.amount))}</strong><small> · ${r(p($.count===1?"khata2_receipt_sing":"khata2_receipt_plur",null,{count:$.count}))}</small></p>`).join(""),M=l.closingCashInHand?`<p><span>${r(p("khata2_cash_in_hand"))}</span><strong>${r(s(l.closingCashInHand.balance))}</strong><small> · ${r(l.closingCashInHand.monthEndClosed?p("khata2_cash_closed_through",null,{date:l.closingCashInHand.monthEndDate}):p("khata2_cash_expected"))}</small></p>`:"",L=se(l),G=oe(L)>0?`
          <p><span>${r(p("khata2_noncash_title"))}</span></p>
          <p><span>${r(p("khata2_noncash_concessions"))}</span><strong>${r(s(L.concessionsTotal))}</strong></p>
          <p><span>${r(p("khata2_noncash_referral"))}</span><strong>${r(s(L.referralCreditsTotal))}</strong></p>
          <p><span>${r(p("khata2_noncash_deposit"))}</span><strong>${r(s(L.depositOffsetsTotal))}</strong></p>${L.feederHostCreditsTotal>0?`
          <p><span>${r(p("khata2_noncash_feeder"))}</span><strong>${r(s(L.feederHostCreditsTotal))}</strong></p>`:""}`:"",X=l.charityReserve>0?`<p><span>${r(p("charity_reserve_label"))}</span><strong>${r(s(l.charityReserve))}</strong><small> · ${r(p("charity_reserve_share_note",null,{pct:l.charityReservePct}))}</small></p>`:"";f.innerHTML=`
        <article class="owner-khata-section"><h3>Financials</h3>
          <p><span>Total Bills Collected</span><strong>${r(s(l.collected))}</strong><small> · ${r(String(l.receiptCount))} receipts</small></p>
          <p><span>${r(p("khata2_ticket_collected"))}</span><strong>${r(s(l.ticketChargesCollected))}</strong>${l.ticketChargeReceiptCount?`<small> · ${r(p(l.ticketChargeReceiptCount===1?"khata2_receipt_sing":"khata2_receipt_plur",null,{count:l.ticketChargeReceiptCount}))}</small>`:""}</p>
          <p><span>Pending Arrears</span><strong>${r(s(l.pendingArrears))}</strong><small> · ${r(String(l.arrearsBillCount))} bills · through ${r(l.arrearsCutoff||"month end")}${l.arrearsPartial?" (month still open)":""}</small></p>
          <p><span>${r(p("khata2_ticket_pending"))}</span><strong>${r(s(l.ticketChargesPending))}</strong>${l.ticketChargesPendingCount?`<small> · ${r(p(l.ticketChargesPendingCount===1?"khata2_ticket_sing":"khata2_ticket_plur",null,{count:l.ticketChargesPendingCount}))}</small>`:""}</p>
          <p><span>Shop Cash Settled</span><strong>${r(s(l.shopSettled))}</strong><small> · ${r(String(l.shopSettledCount))} handovers</small></p>
          ${q}
          ${z?`<p><span>${r(p("khata2_channels_title"))}</span></p>${z}`:""}
          ${G}
          <p><span>Expenses</span><strong>${r(s(l.expenses))}</strong><small> · ${r(String(l.expenseCount))} entries</small></p>
          <p><span>NayaPay Bandwidth + Field Expenses</span><strong>${r(s(l.bandwidthFieldExpenses))}</strong><small> · keyword-matched categories</small></p>
          ${I}
          <p><span>Net Profit${l.isLoss?" (loss)":""}</span><strong>${r(s(l.profit))}</strong></p>
          ${X}
          <p><span>Nasir share (50%)</span><strong>${r(s(l.nasirShare))}</strong></p>
          <p><span>Aqib share (50%)</span><strong>${r(s(l.aqibShare))}</strong></p>
          ${l.installationCount>0?`<p><span>${r(p(l.installationNet>=0?"capex_net_surplus":"capex_net_subsidy"))}</span><strong>${r(s(Math.abs(l.installationNet)))}</strong><small> · ${r(p("capex_install_count",null,{count:l.installationCount}))}${l.installationPartial?` · ${r(p("capex_partial_note"))}`:""}</small></p>`:""}
          ${l.installationCount>0&&l.installationCapexIncluded?`<p><span>${r(p("capex_distributable_profit"))}</span><strong>${r(s(l.distributableProfit))}</strong></p>`:""}
          ${l.installationCount>0&&!l.installationCapexIncluded?`<p><span>${r(p("capex_tracked_separately"))}</span></p>`:""}
          ${M}
        </article>
        ${Xe(Ze(t(),Yt(),i))}
        <article class="owner-khata-section"><h3>Network reliability</h3>
          <p><span>Total Complaints</span><strong>${r(String(l.totalComplaints))}</strong></p>
          <p><span>Total Network Offline Hours</span><strong>${r(String(l.totalDowntime))} h</strong></p>
          <p><span>Zone-wide faults</span><strong>${r(String(l.areaOutageComplaints))} faults · ${r(String(l.areaOutageDowntime))} h</strong></p>
          ${_}
        </article>
        <article class="owner-khata-section"><h3>Saved monthly closing</h3>
          ${l.savedSnapshot?`<p><span>Saved at</span><strong>${r(l.savedSnapshot.savedAt)}</strong></p><p><span>Saved collection / profit</span><strong>${r(s(l.savedSnapshot.collection))} / ${r(s(l.savedSnapshot.profit))}</strong></p>`:"<p>No saved monthly closing snapshot for this month.</p>"}
        </article>
        <p class="owner-khata-footnote">This report only summarizes the ledger — it never changes bills, payments, expenses, or customers. Same month, same ledger → same numbers.</p>`}let S=n("ownerKhataNote");S&&(S.value=l.note)}let h=n("ownerKhataMonth");h&&(h.value=i,h.addEventListener("change",()=>{i=h.value||qt(),d()}));let c=n("ownerKhataSaveNoteBtn");c&&c.addEventListener("click",()=>{let l=n("ownerKhataNote"),E=_e(Zt(),i,l?l.value:"");Te(E)?(a&&a("Closing note saved for this month."),d()):a&&a("Closing note could not be saved on this device.")});let y=n("ownerKhataPrintBtn");y&&y.addEventListener("click",()=>{let l=Ln(o()),E=typeof window<"u"?window.open("","_blank"):null;if(!E){a&&a("Pop-up blocked — allow pop-ups, then tap Print again.");return}E.document.write(l),E.document.close(),E.focus()});let b=n("ownerKhataCopyBtn");b&&b.addEventListener("click",async()=>{let l=Mn(o());try{typeof navigator<"u"&&navigator.clipboard&&navigator.clipboard.writeText?(await navigator.clipboard.writeText(l),a&&a("Closing summary copied — paste it into WhatsApp.")):a&&a("Copy is not available on this device.")}catch{a&&a("Copy failed — try again.")}});let D=n("ownerKhataCloseBtn");D&&D.addEventListener("click",()=>e.close());let u=typeof document<"u"?document.getElementById("openOwnerKhataModalBtn"):null;return u&&u.addEventListener("click",()=>{i=qt(),h&&(h.value=i),d(),e.showModal()}),{open(l={}){Ht.test(String(l.month||""))&&(i=String(l.month)),h&&(h.value=i),d(),e.showModal()},refresh(){d()}}}export{on as a,Kn as b,qn as c,zn as d,jn as e,Jt as f,m as g,bt as h,Lt as i,je as j,Fe as k,xt as l,Zn as m,It as n,Xt as o,Xn as p,r as q,Rn as r,ya as s};
