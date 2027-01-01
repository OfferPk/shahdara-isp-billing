import{a as ze}from"./chunk-GDW34NNV.js";import{B as Vt,Ba as me,Br as Qt,C as ce,Cr as Ot,D as de,E as pe,Hg as _e,Ic as Ee,Ig as Te,Lq as Me,Mc as De,Nq as Le,Oq as Xt,Rm as Zt,Sm as Ie,Tm as Pe,Um as Be,Up as Re,Uq as s,Wq as Lt,Xa as p,Xq as Oe,Yb as Ft,Yc as Ne,Yq as Jt,Zc as ke,Zq as He,ab as Wt,b as Rt,bb as ye,cs as Ke,db as Ce,eb as Mt,ec as Ae,gb as be,hb as xe,lb as Yt,nb as $e,oa as ue,qa as he,qb as ve,sa as fe,sb as Se,ua as ge,ub as we,vr as qe}from"./chunk-PU4YKJXA.js";var D=t=>String(t??"").replace(/[&<>"']/g,a=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[a]),Fe=t=>String(t).replace(/[\uff10-\uff19]/g,a=>String(a.charCodeAt(0)-65296)).replace(/[\u06f0-\u06f9\u0660-\u0669]/g,a=>String(a.charCodeAt(0)-(a.charCodeAt(0)>=1776?1776:1632))),cn=t=>String(t??"").replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,""),at=(t,a)=>{try{return t?.[a]}catch{return}},ht=t=>t===!0||t===1||typeof t=="string"&&["true","yes","y"].includes(t.trim().toLowerCase()),dn=new Set(["","-","—","unknown","tbd","n/a","na","null","undefined","none","نامعلوم","?"]),je=t=>{let a=cn(t).trim();return dn.has(a.toLowerCase().replace(/\u0640/g,""))?"":a},St=t=>{let a=null;if(typeof t=="number")a=Number.isFinite(t)?t:null;else if(typeof t=="string"){let e=Fe(t).replace(/\u066b/g,".").replace(/\u066c/g,",").trim();/^-?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?$/.test(e)&&(a=Number(e.replace(/,/g,"")))}return a===null||!Number.isFinite(a)||Math.abs(a)>1e14?null:Math.round(a)},Ht=t=>!!t&&typeof t=="object"&&!Array.isArray(t)&&!ht(at(t,"deleted")),pn=t=>{let a=typeof t=="string"?Fe(t).trim():"",e=/^(\d{4})-(\d{2})-(\d{2})$/.exec(a);if(!e||Number(e[1])<1)return String(t??"");let n=new Date(Date.UTC(2e3,Number(e[2])-1,Number(e[3])));return n.setUTCFullYear(Number(e[1])),`${String(n.getUTCFullYear()).padStart(4,"0")}-${String(n.getUTCMonth()+1).padStart(2,"0")}-${String(n.getUTCDate()).padStart(2,"0")}`===a?new Intl.DateTimeFormat(void 0,{dateStyle:"medium",timeZone:"UTC"}).format(n):String(t??"")};function un(t,a=null){let e=null;try{e=a&&typeof at(a,"forMonth")=="function"?a:Ke({customers:[t]})}catch{e=null}let n=0,i=new Set,o=at(t,"bills");for(let f of Array.isArray(o)?o:[]){let b=Lt(at(f,"month"));if(!b||i.has(b))continue;i.add(b);let A=null;try{A=e?.forMonth(at(t,"id"),b)}catch{A=null}let u=St(at(A,"balanceDueCents"));u!==null&&u>0&&(n+=u)}let d=null;try{d=St(Ot(t))}catch{try{let f={};for(let b of Object.keys(t??{}))f[b]=at(t,b);f.bills=[],d=St(Ot(f))}catch{d=null}}let h=d!==null&&d>0?d:0,c=n+h;return{billDuesCents:n,manualBaqayaCents:h,totalCents:c,billDues:n/100,manualBaqaya:h/100,total:c/100}}function Un(t){if(!Ht(t)||ht(at(t,"isFreeConnection")))return"";let a=0;try{a=St(Ot(t))??0}catch{a=0}return a<=0?"":`<span class="manual-baqaya-badge">${D(p("baqaya_card_badge",null,{amount:s(a/100)}))}</span>`}function Vn(t,a=null){if(!Ht(t)||ht(at(t,"archived"))||ht(at(t,"isFreeConnection")))return"";let e=un(t,a),n=`<button type="button" class="additional-pending-btn" data-additional-pending="${D(t.id)}" aria-label="${D(p("addpend_edit"))}">`;return e.manualBaqayaCents<=0?`<span class="additional-pending-controls">${n}${D(p("addpend_add"))}</button></span>`:`<span class="additional-pending-controls"><span class="additional-pending-total">${D(p("addpend_total_label",null,{amount:s(e.totalCents/100)}))}</span><span class="additional-pending-breakdown">${D(p("addpend_breakdown",null,{bill:s(e.billDuesCents/100),additional:s(e.manualBaqayaCents/100)}))}</span>${n}✎</button></span>`}function Wn(t){if(!Ht(t)||ht(at(t,"isFreeConnection")))return"";let a=0;try{a=St(Ot(t))??0}catch{a=0}return a<=0?"":`<article class="profile-summary-stat manual-baqaya-stat"><span>${D(p("baqaya_stat_label"))}</span><strong>${D(s(a/100))}</strong><small>${D(p("baqaya_stat_sub"))}</small></article>`}function hn(t){return t.remainingCents<=0?t.settledCents<=0&&(t.adjustedCents??0)>0?{key:"adjusted",label:p("baqaya_status_adjusted")}:{key:"paid",label:p("baqaya_status_paid")}:t.settledCents>0?{key:"partial",label:p("baqaya_status_partial")}:(t.adjustedCents??0)>0?{key:"adjusted_partial",label:p("baqaya_status_adjusted_partial")}:{key:"pending",label:p("baqaya_status_pending")}}function Yn(t,{archived:a=!1}={}){let e=Qt(t),n=e.reduce((d,h)=>{let c=St(h?.remainingCents);return d+(c!==null&&c>0?c:0)},0),i=Ht(t)&&!ht(a)&&!ht(at(t,"archived"))&&!ht(at(t,"isFreeConnection")),o=e.map(d=>{let h=hn(d),c=d.settledCents>0?`<small class="manual-baqaya-settled">${D(p("baqaya_entry_settled_part",null,{amount:s(d.settledCents/100)}))}</small>`:"",f=(d.adjustedCents??0)>0?`<small class="manual-baqaya-settled">${D(p("baqaya_entry_adjusted_part",null,{amount:s(d.adjustedCents/100)}))}</small>`:"",A=d.settledCents>0&&d.remainingCents>0?i?`<span class="manual-baqaya-actions"><button type="button" class="text-button" data-edit-baqaya="${D(d.id)}">${D(p("baqaya_edit"))}</button></span><span class="manual-baqaya-locked">${D(p("baqaya_amount_locked_note"))}</span>`:`<span class="manual-baqaya-locked">${D(p("baqaya_locked_note"))}</span>`:d.settledCents>0?`<span class="manual-baqaya-locked">${D(p("baqaya_locked_note"))}</span>`:i?`<span class="manual-baqaya-actions"><button type="button" class="text-button" data-edit-baqaya="${D(d.id)}">${D(p("baqaya_edit"))}</button><button type="button" class="text-button danger" data-remove-baqaya="${D(d.id)}">${D(p("baqaya_remove"))}</button></span>`:"";return`<li class="manual-baqaya-row">
      <span class="manual-baqaya-main"><strong>${D(s(d.amount))}</strong><small>${D(p("baqaya_entry_for",null,{date:pn(d.date)}))}</small>${je(d.note)?`<small class="manual-baqaya-note" dir="auto">${D(je(d.note))}</small>`:""}</span>
      <span class="manual-baqaya-side"><span class="manual-baqaya-status manual-baqaya-status-${h.key}">${D(h.label)}</span><strong>${D(p("baqaya_entry_remaining",null,{amount:s(d.remainingCents/100)}))}</strong>${c}${f}${A}</span>
    </li>`}).join("");return`<div class="manual-baqaya-heading"><h3>${D(p("baqaya_title"))}</h3>${i?`<button type="button" class="secondary-button" data-add-baqaya>${D(p("baqaya_add"))}</button>`:""}</div>
  ${n>0?`<p class="manual-baqaya-total">${D(p("baqaya_total_label",null,{amount:s(n/100)}))}</p>`:""}
  ${o?`<ul class="manual-baqaya-list">${o}</ul>`:`<p class="manual-baqaya-empty">${D(p("baqaya_empty"))}</p>`}
  <p class="manual-baqaya-hint">${D(p("baqaya_collect_hint"))}</p>`}function Zn(t,{archived:a=!1}={}){if(!Ht(t))return"";let e=Qt(t),n=e.filter(f=>(St(f?.remainingCents)??0)>0),i=n.reduce((f,b)=>f+St(b.remainingCents),0),o=!ht(a)&&!ht(at(t,"archived"))&&!ht(at(t,"isFreeConnection")),d=i>0?`<p class="manual-baqaya-total"><bdi>${D(p("baqaya_total_label",null,{amount:s(i/100)}))}</bdi> · ${D(p("baqaya_top_count",null,{count:n.length}))}</p>`:`<p class="manual-baqaya-top-empty">${D(p("baqaya_top_empty"))}</p>`,h=o?`<button type="button" class="primary-button manual-baqaya-top-add" data-add-baqaya-top>${D(p("baqaya_add"))}</button>`:`<p class="manual-baqaya-top-locked">${D(p("baqaya_top_locked"))}</p>`,c=e.length>0?`<button type="button" class="secondary-button manual-baqaya-top-view" data-baqaya-open-tab>${D(p("baqaya_top_view"))}</button>`:"";return`<div class="manual-baqaya-heading"><h3>${D(p("baqaya_title"))}</h3></div>${d}<div class="manual-baqaya-top-actions">${h}${c}</div>`}var ee="shahdara_daily_cash_handovers_v1",aa=Object.freeze({cashInHand:"included",dailyClosing:"excluded",todayCard:"excluded"});function Xe(t){return String(t).replace(/[\u06f0-\u06f9]/g,a=>String(a.charCodeAt(0)-1776)).replace(/[\u0660-\u0669]/g,a=>String(a.charCodeAt(0)-1632)).replace(/[\uff10-\uff19]/g,a=>String(a.charCodeAt(0)-65296))}function ne(t){if(typeof t=="number")return Number.isFinite(t)&&t>=0?Math.round(t*100)/100:null;if(typeof t!="string")return null;let a=Xe(t.trim()).replace(/[,٬]/g,"");if(!/^\d+(\.\d{1,2})?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)?Math.round(e*100)/100:null}function j(t){if(typeof t!="string")return"";let a=t.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,"").replace(/\s+/g," ").trim(),e=a.toLowerCase();return["","n/a","na","not set","not-set","notset","-","--","none","null","undefined"].includes(e)?"":a}function bt(t){return Oe(t)??""}function fn(t){if(typeof t!="string"||!/^\d{4}-\d{2}-\d{2}$/.test(t))return!1;let a=new Date(`${t}T00:00:00Z`);return!Number.isNaN(a.getTime())&&a.toISOString().slice(0,10)===t&&t.slice(0,4)!=="0000"}function gn(t){if(typeof t!="string")return t;let a=t.trimStart();return/^[=+\-@|%]/.test(a)&&!/^-\d+(\.\d+)?$/.test(a)?`'${t}`:t}function Ge(t){return typeof t=="string"&&j(t)?`s:${t.trim()}`:typeof t=="number"&&Number.isFinite(t)?`n:${t}`:""}function kt(t){return!!t&&typeof t=="object"&&!Array.isArray(t)}function mn(t){if(typeof t=="number")return Number.isFinite(t)?Math.round(t*100)/100:null;if(typeof t!="string")return null;let a=Xe(t.trim()).replace(/[,٬]/g,"");if(!/^-?\d+(\.\d{1,2})?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)?Math.round(e*100)/100:null}function Ue(t){let a=Re(t)!==null,e=a?mn(t?.amount):ne(t?.amount);return e===null||e===0||e<0&&!a?null:e}function rt(t){return j(t).toLowerCase().replace(/\s+/g," ")}function m(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function Ct(t){return m(t)}function wt(t=new Date){if(!t||isNaN(t.getTime()))return"";let a=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Karachi",year:"numeric",month:"2-digit",day:"2-digit"}),e=Object.fromEntries(a.formatToParts(t).filter(n=>n.type!=="literal").map(n=>[n.type,n.value]));return`${e.year}-${e.month}-${e.day}`}var Ve=new Map([["jazz cash","JazzCash"],["easy paisa","Easypaisa"],["naya pay","NayaPay"],["bank","Bank Transfer"],["نقد","Cash"],["کیش","Cash"],["ایزی پیسہ","Easypaisa"],["ایزی پیسا","Easypaisa"],["جاز کیش","JazzCash"],["جازکیش","JazzCash"],["بینک ٹرانسفر","Bank Transfer"],["راست","Raast"],["نیا پے","NayaPay"]]);function ae(t){let a=typeof t=="string"?t.replace(/\s+/g," ").trim():"";if(!a)return"Unspecified";let e=a.toLowerCase().replace(/[-_.]+/g," ").replace(/\s+/g," ").trim(),n=Me.find(i=>i.toLowerCase()===e);return n||(Ve.get(e)??Ve.get(a.toLowerCase())??a)}function qt(t){return Le(ae(t))}function We(t,a=""){let e=j(t).toLowerCase(),n=j(a).toLowerCase();return e.includes("waseem")||n.includes("waseem")?"Waseem Abbasi Shop":e.includes("hassan")||n.includes("hassan")||e.includes("balla")||n.includes("balla")?"Hassan Balla Shop":qt(t)?"Direct Field / Doorstep Cash":"Digital & Online Wallets"}function Ye(t,a=""){let e=j(a);if(e)return e;let n=j(t).toLowerCase();return n.includes("waseem")?"Waseem Abbasi":n.includes("hassan")||n.includes("balla")?"Hassan":qt(t)?"Direct / Counter Till":"Online / Digital Settlement"}function At(t={},a=new Date,e={}){let n=bt(e?.selectedDate),i=fn(n)?n:wt(a)||wt(new Date),o=i.slice(0,7),[d,h]=o.split("-"),c=parseInt(d,10)||2026,f=parseInt(h,10)||10,b=new Date(c,f,0).getDate()||30,A=0,u=new Set;for(let x of Array.isArray(t?.customers)?t.customers:[]){if(!kt(x)||Xt(x))continue;let C=Ge(x.id);if(C){if(u.has(C))continue;u.add(C)}for(let{month:et,bill:P}of He(x)){if(et!==o)continue;let Z=ne(P.dueAmount);Z!==null&&Z>0&&(A+=Math.round(Z*100))}}let l=Math.round(A/100),E=l>0?Math.round(l/b):0,g=0,S=0,K=0,B=0,T=new Map,F=new Map,M=new Map,O=new Map,U=[];for(let x of Array.isArray(t?.customers)?t.customers:[]){if(!kt(x)||Xt(x))continue;let C=new Set,et=Array.isArray(x.bills)?x.bills:[];for(let P of et){if(!kt(P))continue;let Z=Array.isArray(P.payments)?P.payments:[];for(let tt of Z)if(kt(tt)&&!Rt(tt)&&bt(tt.date)===i){let J=Ue(tt),N=Jt(tt);if(J!==null&&!(N&&C.has(N))){N&&C.add(N);let G=Math.round(J*100);g+=G,J>0&&S++;let nt=ae(j(tt.method)||"Cash"),lt=rt(nt),v=T.get(lt)||{name:nt,amount:0};T.set(lt,{name:v.name,amount:v.amount+J}),J>0&&F.set(lt,(F.get(lt)||0)+1);let y=qt(nt);y?K+=G:B+=G;let w=We(nt,tt.paidBy),k=M.get(w)||{amount:0,count:0,isCash:y};M.set(w,{amount:k.amount+J,count:k.count+(J>0?1:0),isCash:y});let q=Ye(nt,tt.paidBy),z=rt(q),L=O.get(z)||{name:q,amount:0,count:0};O.set(z,{name:L.name,amount:L.amount+J,count:L.count+(J>0?1:0)}),U.push({id:tt.id,customerId:x.id,customerNumber:x.customerNumber,customerName:j(x.name)||"Subscriber",mohalla:j(x.mohalla)||j(x.zone)||"Shahdara",billMonth:Lt(P.month)??P.month,amount:J,method:nt,paidBy:j(tt.paidBy),date:bt(tt.date),isCash:y,...J<0?{isReversal:!0}:{},shopName:w,collectorName:q})}}}}if(!U.some(x=>x.amount>0)&&Array.isArray(t?.billing)&&t.billing.length>0){let x=new Set;for(let C of t.billing){if(!kt(C))continue;let et=Array.isArray(C.payments)?C.payments:C.amount&&bt(C.date)===i?[C]:[];for(let P of et)if(!(!kt(P)||Rt(P))&&bt(P.date)===i){let Z=Ue(P),tt=Jt({...P,id:P.id||C.id}),J=tt?`${C.customerId||C.id||""}|${tt}`:null;if(Z!==null&&!(J&&x.has(J))){J&&x.add(J);let N=Math.round(Z*100);g+=N,Z>0&&S++;let G=ae(j(P.method)||j(P.paymentMethod)||j(C.paymentMethod)||"Cash"),nt=rt(G),lt=T.get(nt)||{name:G,amount:0};T.set(nt,{name:lt.name,amount:lt.amount+Z}),Z>0&&F.set(nt,(F.get(nt)||0)+1);let v=qt(G);v?K+=N:B+=N;let y=j(P.paidBy)||j(P.collector)||j(P.collectorName)||j(C.collectorName),w=We(G,y),k=M.get(w)||{amount:0,count:0,isCash:v};M.set(w,{amount:k.amount+Z,count:k.count+(Z>0?1:0),isCash:v});let q=Ye(G,y),z=rt(q),L=O.get(z)||{name:q,amount:0,count:0};O.set(z,{name:L.name,amount:L.amount+Z,count:L.count+(Z>0?1:0)}),U.push({id:P.id||C.id,customerId:C.customerId||P.customerId||"",customerNumber:C.customerNumber||P.customerNumber||"",customerName:j(C.customerName)||j(P.customerName)||"Subscriber",mohalla:j(C.mohalla)||"Shahdara",billMonth:Lt(C.month)??C.month??o,amount:Z,method:G,paidBy:y,date:bt(P.date),isCash:v,...Z<0?{isReversal:!0}:{},shopName:w,collectorName:q})}}}}let I=Math.round(g/100),_=Math.round(K/100),W=Math.round(B/100),ft=E>0?Math.round(I/E*100):I>0?100:0,xt=S>0?Math.round(I/S):0,gt=[...T.entries()].map(([x,C])=>({method:C.name,amount:C.amount,count:F.get(x)||0,percent:I>0?Math.round(C.amount/I*100):0,isCash:qt(C.name)})).sort((x,C)=>C.amount-x.amount),$t=[...M.entries()].map(([x,C])=>({name:x,amount:C.amount,count:C.count,percent:I>0?Math.round(C.amount/I*100):0,isCash:C.isCash})).sort((x,C)=>C.amount-x.amount),Dt=[...O.values()].map(x=>({name:x.name,amount:x.amount,count:x.count,percent:I>0?Math.round(x.amount/I*100):0})).sort((x,C)=>C.amount-x.amount),ct=0,vt=new Map,it=[],H=new Set;for(let x of Array.isArray(t?.expenses)?t.expenses:[])if(kt(x)&&bt(x.date)===i){let C=ne(x.amount),et=Ge(x.id);if(C!==null&&C>0&&!(et&&H.has(et))){et&&H.add(et),ct+=Math.round(C*100);let P=j(x.category)||"General";vt.set(P,(vt.get(P)||0)+C),it.push({id:x.id,category:P,amount:C,notes:j(x.notes),date:x.date})}}let mt=Math.round(ct/100),Q=it.length,$=[...vt.entries()].map(([x,C])=>({category:x,amount:C,count:it.filter(et=>et.category===x).length,percent:mt>0?Math.round(C/mt*100):0})).sort((x,C)=>C.amount-x.amount),Y=_-mt,st=I-mt,dt=I>0?Math.round(_/I*100):0,_t=I>0?Math.round(W/I*100):0,pt=U.length?"reversal-only":"no-activity",ut=U.length?"Reversal Only Today":"No Activity Today";return S>0&&(ft>=100?(pt="exceeded",ut="Target Met (100%+)"):ft>=60?(pt="on-track",ut="On Track"):(pt="below-target",ut="Below Target")),{todayStr:i,currentMonth:o,todayCollected:I,todayCount:S,dailyTarget:E,targetAttainment:ft,averageTicket:xt,methods:gt,shops:$t,collectors:Dt,cashCollected:_,digitalCollected:W,cashSharePct:dt,digitalSharePct:_t,todayExpenses:mt,todayExpenseCount:Q,expensesList:it,expenseCategories:$,netCashInHand:Y,netDayBalance:st,receipts:U,closingStatus:pt,statusLabel:ut}}function Je(t,a=new Date,e={}){let n=At(t,a,e),i=["💰 SHAHDARA ISP — DAILY REGISTER CLOSING",`Date: ${n.todayStr} PKT`,"-----------------------------------------",`• Total Collections Today: ${s(n.todayCollected)} (${n.todayCount} transactions)`,`• Daily Benchmark Target: ${s(n.dailyTarget)} (${n.targetAttainment}% attainment)`,`• Average Ticket Size: ${s(n.averageTicket)}`,`• Closing Status: ${n.statusLabel}`,"","[ CASH RECONCILIATION & TILL ]",`• Physical Cash In: ${s(n.cashCollected)} (${n.cashSharePct}%)`,`• Digital / Online In: ${s(n.digitalCollected)} (${n.digitalSharePct}%)`,`• Expenses Paid Today: ${s(n.todayExpenses)} (${n.todayExpenseCount} items)`,`• 💵 Net Cash in Hand: ${s(n.netCashInHand)}`,`• 📊 Net Day Balance: ${s(n.netDayBalance)}`,"","[ PAYMENT METHODS TODAY ]"];if(n.methods.length>0?n.methods.forEach(o=>{i.push(`• ${o.method}: ${s(o.amount)} (${o.percent}%)`)}):i.push(`• No receipts recorded for ${n.todayStr}`),n.shops.length>0&&(i.push("","[ SHOP & COLLECTOR TOTALS ]"),n.shops.forEach(o=>{i.push(`• ${o.name}: ${s(o.amount)} (${o.count} receipts · ${o.percent}%)`)}),n.collectors.length>0)){let o=n.collectors.map(d=>`${d.name}: ${s(d.amount)} (${d.count})`).join(" | ");i.push(`• Collectors / Handlers: ${o}`)}return n.expensesList.length>0&&(i.push("","[ EXPENSES PAID TODAY ]"),n.expensesList.forEach(o=>{i.push(`• ${o.category}: ${s(o.amount)}${o.notes?` (${o.notes})`:""}`)})),i.push("-----------------------------------------","Verified Local Device Register · Shahdara ISP"),i.join(`
`)}function yn(t,a=new Date,e={}){let n=At(t,a,e),i=["*💰 شاہدرہ آئی ایس پی — یومیہ رجسٹر کلوزنگ*","*SHAHDARA ISP — DAILY REGISTER CLOSING*",`📅 تاریخ / Date: *${n.todayStr} PKT*`,"━━━━━━━━━━━━━━━━━━━━━━",`• کل وصولیاں / Collections: *${s(n.todayCollected)}* (${n.todayCount} رسیدیں / txs)`,`• یومیہ ٹارگٹ / Benchmark Target: ${s(n.dailyTarget)} (${n.targetAttainment}% attainment)`,`• اوسط فی کسٹمر / Average Ticket: ${s(n.averageTicket)}`,`• یومیہ کیفیت / Status: *${n.statusLabel}*`,"","*💵 کیش اور دراز کا کھاتہ / Cash in Till*",`• نقد کیش وصولی / Cash In: *${s(n.cashCollected)}* (${n.cashSharePct}%)`,`• ڈیجیٹل و آن لائن / Digital In: *${s(n.digitalCollected)}* (${n.digitalSharePct}%)`,`• آج کے اخراجات / Expenses Paid: *${s(n.todayExpenses)}* (${n.todayExpenseCount} items)`,`• 🟢 *خالص نقد کیش دراز میں / Net Cash in Hand: ${s(n.netCashInHand)}*`,`• 📊 مجموعی یومیہ بیلنس / Net Day Balance: *${s(n.netDayBalance)}*`,"","*🏪 دوکان و کلیکشن پوائنٹس / Shops & Points*"];return n.shops.length>0?n.shops.forEach(o=>{i.push(`• ${o.name}: ${s(o.amount)} (${o.count} txs)`)}):i.push("• کوئی وصولی درج نہیں / No collections recorded"),n.expensesList.length>0&&(i.push("","*📋 آج کے ادا شدہ اخراجات / Expenses Paid*"),n.expensesList.forEach(o=>{i.push(`• ${o.category}: ${s(o.amount)}${o.notes?` (${o.notes})`:""}`)})),i.push("━━━━━━━━━━━━━━━━━━━━━━","_تصدیق شدہ آف لائن رجسٹر · شاہدرہ نیٹ ورک_"),i.join(`
`)}function Cn(t){function a(n){return n==null?'""':`"${String(gn(n)).replace(/"/g,'""')}"`}let e=[];e.push(["SHAHDARA ISP — DAILY CASH REGISTER & CLOSING AUDIT"]),e.push(["Date",t.todayStr,"Month",t.currentMonth]),e.push(["Total Collections (PKR)",t.todayCollected,"Receipts Count",t.todayCount]),e.push(["Daily Target (PKR)",t.dailyTarget,"Target Attainment %",`${t.targetAttainment}%`]),e.push(["Physical Cash In (PKR)",t.cashCollected,"Digital Collections (PKR)",t.digitalCollected]),e.push(["Expenses Paid Today (PKR)",t.todayExpenses,"Net Cash in Hand (PKR)",t.netCashInHand]),e.push(["Net Day Balance (PKR)",t.netDayBalance,"Closing Status",t.statusLabel]),e.push([]),e.push(["--- PAYMENT METHODS & CHANNELS ---"]),e.push(["Method Name","Type","Amount (PKR)","Count","Share %"]);for(let n of t.methods??[])e.push([n.method,n.isCash?"Physical Cash":"Digital/Bank",n.amount,n.count,`${n.percent}%`]);e.push([]),e.push(["--- SHOP & POINT ATTRIBUTION ---"]),e.push(["Shop / Point Name","Amount (PKR)","Count","Share %"]);for(let n of t.shops??[])e.push([n.name,n.amount,n.count,`${n.percent}%`]);e.push([]),e.push(["--- OPERATING EXPENSES TODAY ---"]),e.push(["Expense ID","Date","Category","Amount (PKR)","Description / Notes"]);for(let n of t.expensesList??[])e.push([n.id,n.date,n.category,n.amount,n.notes]);(t.expensesList??[]).length===0&&e.push(["None",t.todayStr,"N/A",0,"No operational expenses recorded today"]),e.push([]),e.push(["--- CUSTOMER RECEIPTS RECORDED TODAY ---"]),e.push(["Customer #","Subscriber Name","Mohalla / Area","Bill Month","Amount (PKR)","Payment Method","Paid By / Collector","Shop Attribution"]);for(let n of t.receipts??[])e.push([n.customerNumber,n.customerName,n.mohalla,n.billMonth,n.amount,n.method,n.paidBy,n.shopName]);return(t.receipts??[]).length===0&&e.push(["N/A","No receipts","N/A","N/A",0,"N/A","N/A","N/A"]),"\uFEFF"+e.map(n=>n.map(a).join(",")).join(`\r
`)}function Ze(t,{format:a="a4",title:e="Shahdara ISP Daily Closing",ispName:n="Shahdara ISP Network Operations"}={}){return a==="pos"||a==="thermal"?`<!DOCTYPE html>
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
</html>`}function bn(t){let n=t.todayCollected||0,i=t.cashCollected||0,o=t.digitalCollected||0,d=t.todayExpenses||0,h=t.netCashInHand,c=380,f=n>0?Math.max(2,Math.round(i/n*c)):0,b=n>0?Math.max(0,c-f):0,A=t.dailyTarget||1,u=Math.min(100,t.targetAttainment||0),l=Math.round(u/100*c),E=t.closingStatus==="exceeded"?"#10b981":t.closingStatus==="on-track"?"#3b82f6":t.closingStatus==="below-target"?"#f59e0b":"#94a3b8";return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 180" width="100%" class="daily-closing-svg" role="img" aria-label="Daily register closing visualization">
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
  <text x="20" y="44" font-size="11" fill="var(--text-muted, #64748b)">Date: ${Ct(t.todayStr)} PKT · ${t.todayCount} Receipts</text>

  <!-- Right Till Telemetry Card -->
  <rect x="420" y="16" width="200" height="148" rx="8" fill="url(#dcCardGrad)" stroke="var(--border-color, #cbd5e1)" stroke-width="1"/>
  <text x="432" y="38" font-size="10" font-weight="700" fill="#64748b" letter-spacing="0.05em">NET CASH IN HAND (TILL)</text>
  <text x="432" y="66" font-size="18" font-weight="800" fill="${h>=0?"#0e5b4d":"#b91c1c"}">${Ct(s(h))}</text>
  <text x="432" y="86" font-size="10" fill="#64748b">Physical cash left in drawer</text>

  <line x1="432" y1="96" x2="608" y2="96" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3,3"/>

  <text x="432" y="112" font-size="10" fill="#475569">Expenses Paid: <tspan font-weight="700" fill="#b91c1c">-${Ct(s(d))}</tspan></text>
  <text x="432" y="128" font-size="10" fill="#475569">Net Day Balance: <tspan font-weight="700" fill="#0f172a">${Ct(s(t.netDayBalance))}</tspan></text>
  
  <rect x="432" y="136" width="100" height="18" rx="4" fill="${E}" opacity="0.2"/>
  <text x="440" y="149" font-size="9" font-weight="700" fill="${E}">${Ct(t.statusLabel)}</text>

  <!-- Collections Stacked Bar -->
  <text x="20" y="68" font-size="10" font-weight="700" fill="var(--text-muted, #64748b)">COLLECTIONS MIX (${Ct(s(n))})</text>
  <rect x="20" y="76" width="${c}" height="20" rx="4" fill="#e2e8f0"/>
  ${n>0?`
    <rect x="20" y="76" width="${f}" height="20" rx="4" fill="url(#dcCashGrad)"/>
    <rect x="${20+f}" y="76" width="${b}" height="20" rx="4" fill="url(#dcDigitalGrad)"/>
  `:""}

  <!-- Legend -->
  <circle cx="25" cy="108" r="4" fill="#10b981"/>
  <text x="33" y="112" font-size="10" fill="var(--text-primary, #334155)">Cash In: ${Ct(s(i))} (${t.cashSharePct}%)</text>

  <circle cx="210" cy="108" r="4" fill="#3b82f6"/>
  <text x="218" y="112" font-size="10" fill="var(--text-primary, #334155)">Digital / Online: ${Ct(s(o))} (${t.digitalSharePct}%)</text>

  <!-- Benchmark Run Rate Gauge -->
  <text x="20" y="134" font-size="10" font-weight="700" fill="var(--text-muted, #64748b)">DAILY TARGET ATTAINMENT (${t.targetAttainment}%)</text>
  <rect x="20" y="142" width="${c}" height="10" rx="5" fill="#e2e8f0"/>
  <rect x="20" y="142" width="${l}" height="10" rx="5" fill="${E}"/>
  <text x="20" y="164" font-size="9" fill="var(--text-muted, #64748b)">Benchmark: ${Ct(s(t.dailyTarget))}/day · ${t.todayCount} receipts</text>
</svg>`}function sa(t,a=new Date,e={}){let n=e.onToast,i=e.clipboard,o=typeof e.getState=="function"?e.getState:typeof t=="function"?t:()=>t,d=o()||t,h=e.getReferenceDate?e.getReferenceDate():a||new Date,c=At(d,h),f=document.getElementById("dashboardDailyClosingValue"),b=document.getElementById("dashboardDailyClosingPeriod"),A=document.getElementById("dashboardClosingStatusBadge"),u=document.getElementById("quickActionDailyClosingSlip");f&&(f.textContent=c.todayCount>0?p("dash_closing_value",null,{amount:s(c.todayCollected),count:c.todayCount}):p("dash_no_payments")),b&&(c.todayCount>0||c.todayExpenses>0?b.textContent=p("dash_closing_target",null,{target:s(c.dailyTarget),pct:c.targetAttainment,cash:s(c.netCashInHand)}):b.textContent=p("dash_closing_target_alt",null,{target:s(c.dailyTarget),pct:c.targetAttainment}));let l={"no-activity":"dash_closing_status_no",exceeded:"dash_closing_status_met","on-track":"dash_closing_status_track","below-target":"dash_closing_status_below"};if(A){let E=l[c.closingStatus];A.textContent=E?p(E):c.statusLabel,A.className=`closing-badge badge-${c.closingStatus}`}u&&((u.dataset?u.dataset.wired:u.getAttribute?.("data-wired"))||(u.dataset?u.dataset.wired="true":u.setAttribute&&u.setAttribute("data-wired","true"),u.addEventListener("click",async()=>{let g=o()||t,K=Je(g,new Date),B=!1,T=i||(typeof navigator<"u"?navigator.clipboard:null);if(T&&typeof T.writeText=="function")try{await T.writeText(K),B=!0}catch{B=!1}if(!B&&typeof document<"u")try{let M=document.createElement("textarea");M.value=K,M.style.position="fixed",M.style.opacity="0",document.body.appendChild(M),M.select(),B=document.execCommand("copy"),document.body.removeChild(M)}catch{B=!1}typeof n=="function"&&n(B?p("dash_closing_copied"):p("dash_closing_ready"));let F=document.getElementById("dailyClosingModal");F&&typeof F.showModal=="function"&&!F.open&&F.showModal()})))}function xn(t=[],a=""){if(!Array.isArray(t))return[];let e=String(a||"").trim().toLowerCase();return e?t.filter(n=>{if(!n)return!1;let i=String(n.customerNumber||"").toLowerCase(),o=String(n.customerName||"").toLowerCase(),d=String(n.mohalla||"").toLowerCase(),h=String(n.billMonth||"").toLowerCase(),c=String(n.method||"").toLowerCase(),f=String(n.paidBy||"").toLowerCase(),b=String(n.amount||"");return i.includes(e)||o.includes(e)||d.includes(e)||h.includes(e)||c.includes(e)||f.includes(e)||b.includes(e)}):[...t]}function $n(t=[],a="customerNumber",e=!0){return Array.isArray(t)?[...t].sort((i,o)=>{let d=i?i[a]:void 0,h=o?o[a]:void 0;if(a==="customerNumber"||a==="amount"){let A=Number(d)||0,u=Number(h)||0;return e?A-u:u-A}let c=String(d||"").toLowerCase(),f=String(h||"").toLowerCase(),b=c.localeCompare(f);return e?b:-b}):[]}function It(t=typeof localStorage<"u"?localStorage:null,a=null){if(!t||typeof t.getItem!="function")return[];try{let e=t.getItem(ee);if(!e)return[];let n=JSON.parse(e);return Array.isArray(n)?a?n.filter(i=>i&&i.date===a):n:[]}catch{return[]}}function te(t={},a,e="all"){let n=a||wt(new Date),i=At(t,new Date,{selectedDate:n}),o=(i.receipts||[]).filter(u=>u.isCash),d=new Map,h=u=>{let l=rt(u);l&&!d.has(l)&&d.set(l,j(u))};h("All Physical Cash / General Till"),(i.collectors||[]).forEach(u=>h(u.name)),(i.shops||[]).forEach(u=>{u.isCash&&h(u.name)});let c=rt(e),f=!e||c==="all"||c===rt("All Physical Cash / General Till"),b=o.filter(u=>f?!0:rt(u.collectorName)===c||rt(u.shopName)===c||rt(u.paidBy)===c),A=0;return b.forEach(u=>{A+=Math.round(Number(u.amount||0)*100)}),{date:n,collectorName:f?"All Physical Cash / General Till":e,expectedCash:Math.round(A/100),receiptCount:b.filter(u=>Number(u.amount)>0).length,receipts:b,availableCollectors:Array.from(d.values())}}function vn(t={},a=typeof localStorage<"u"?localStorage:null){if(!t.date)return{success:!1,error:"Handover date is required."};let e=(t.collectorName||"All Physical Cash / General Till").trim(),n=Math.max(0,Math.round(Number(t.countedCash||0)*100)/100),i=Math.max(0,Math.round(Number(t.expectedCash||0)*100)/100),o=Math.round((n-i)*100)/100,d=t.denominationCount!=null?_e(t.denominationCount):null,h="balanced";o<0?h="shortage":o>0&&(h="surplus");let c=a||(typeof localStorage<"u"?localStorage:null),f=It(c),b=f.findIndex(l=>bt(l?.date)===bt(t.date)&&rt(l?.collectorName)===rt(e)),A=new Date().toISOString();if(b>=0){let l=f[b];if(!t.correctionReason)return{success:!1,error:`Correction reason is mandatory. Handover for ${e} on ${t.date} was already signed off. Direct edits are forbidden; please provide a correction reason to record an audit log.`,existingRecord:l,requiresCorrectionReason:!0};let E={id:`corr-${Date.now()}-${Math.random().toString(36).slice(2,6)}`,timestamp:A,previousCounted:l.countedCash,previousCountedCash:l.countedCash,previousExpectedCash:l.expectedCash,previousVariance:l.variance,previousStatus:l.status,newCounted:n,newCountedCash:n,newExpectedCash:i,newVariance:o,newStatus:h,reason:String(t.correctionReason||"Correction recorded").trim(),editedBy:String(t.handedOverTo||"Owner").trim()},g={...l,countedCash:n,expectedCash:i,variance:o,status:h,handedOverTo:String(t.handedOverTo||l.handedOverTo||"Owner").trim(),notes:String(t.notes||l.notes||"").trim(),lastModifiedAt:A,corrections:[...l.corrections||[],E]};if(d&&(g.denominationCount=d),f[b]=g,c&&typeof c.setItem=="function")try{c.setItem(ee,JSON.stringify(f))}catch{}return{success:!0,record:g,handover:g,isCorrection:!0}}let u={id:`handover-${t.date}-${Date.now()}-${Math.random().toString(36).slice(2,6)}`,date:t.date,collectorName:e,expectedCash:i,countedCash:n,variance:o,status:h,handedOverTo:String(t.handedOverTo||"Owner").trim(),notes:String(t.notes||"").trim(),supervisorSignature:String(t.supervisorSignature||"").trim(),handedOverAt:A,corrections:[]};if(d&&(u.denominationCount=d),f.push(u),c&&typeof c.setItem=="function")try{c.setItem(ee,JSON.stringify(f))}catch{}return{success:!0,record:u,handover:u,isCorrection:!1}}function Sn(t){if(!t)return"No handover record provided.";let a=["🤝 SHAHDARA ISP — CASH HANDOVER AUDIT",`Date: ${t.date} PKT`,`Collector / Handler: ${t.collectorName}`,`Handed Over To: ${t.handedOverTo||"Owner"}`,`Timestamp: ${t.handedOverAt||new Date().toISOString()}`,"-----------------------------------------",`• Expected Cash: PKR ${Number(t.expectedCash||0).toLocaleString()}`,`• Physical Counted: PKR ${Number(t.countedCash||0).toLocaleString()}`,`• Variance:      ${t.variance>=0?"+":""}PKR ${Number(t.variance||0).toLocaleString()} [${(t.status||"balanced").toUpperCase()}]`,t.notes?`• Notes: ${t.notes}`:null].filter(Boolean);return t.denominationCount&&(a.push("","[ DENOMINATION COUNT ]"),a.push(...Te(t.denominationCount).split(`
`))),Array.isArray(t.corrections)&&t.corrections.length>0&&(a.push("","[ AUDITED CORRECTION HISTORY ]"),t.corrections.forEach((e,n)=>{a.push(`${n+1}. At ${e.timestamp}: was PKR ${Number(e.previousCountedCash).toLocaleString()} (var: ${e.previousVariance}), corrected to PKR ${Number(e.newCountedCash).toLocaleString()} (var: ${e.newVariance})`),a.push(`   Reason: ${e.reason} · By: ${e.editedBy||"Owner"}`)})),a.push("-----------------------------------------","Tamper-Resistant Local Register · Shahdara ISP"),a.join(`
`)}function wn(t){if(!t)return"";let a=t.variance===0?"برابر / متوازن (Balanced)":t.variance<0?`کمی / شارٹیج (-PKR ${Math.abs(t.variance).toLocaleString()})`:`اضافی / سرپلس (+PKR ${t.variance.toLocaleString()})`,e=["*🤝 شاہدرہ آئی ایس پی — یومیہ کیش ہینڈ اوور و تصدیق*","*SHAHDARA ISP — CASH HANDOVER AUDIT*",`📅 تاریخ / Date: *${t.date} PKT*`,`👤 وصول کنندہ / Collector: *${t.collectorName}*`,`🏢 وصول شدہ برائے / Handed Over To: *${t.handedOverTo||"Owner"}*`,"━━━━━━━━━━━━━━━━━━━━━━",`• متوقع نقد کیش / Expected: *PKR ${Number(t.expectedCash||0).toLocaleString()}*`,`• گن کر وصول کیش / Counted: *PKR ${Number(t.countedCash||0).toLocaleString()}*`,`• فرق و پڑتال / Variance: *${a}*`,t.notes?`• تفصیلات / Notes: ${t.notes}`:null,`⏰ وقت تصدیق / Time: ${t.handedOverAt||""}`].filter(Boolean);return Array.isArray(t.corrections)&&t.corrections.length>0&&(e.push("","*📝 آڈٹ لاگ برائے درستگی / Correction Audit:*"),t.corrections.forEach((n,i)=>{e.push(`${i+1}. ${n.timestamp}: Counted PKR ${n.newCountedCash} (وجہ: ${n.reason})`)})),e.push("━━━━━━━━━━━━━━━━━━━━━━","_محفوظ آف لائن تصدیق · شاہدرہ نیٹ ورک_"),e.join(`
`)}function An(t,{title:a="Cash Handover Audit"}={}){return t?`<!DOCTYPE html>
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
</html>`:"<p>No handover record provided.</p>"}function oa(t,{referenceDate:a=new Date,onToast:e,onHandoverSaved:n}={}){let i=document.getElementById("dailyClosingModal");if(!i)return null;let o=document.getElementById("dailyClosingDateInput"),d=document.getElementById("dailyClosingPrevDateBtn"),h=document.getElementById("dailyClosingNextDateBtn"),c=document.getElementById("dailyClosingTodayDateBtn"),f=document.getElementById("dcKpiTotal"),b=document.getElementById("dcKpiCount"),A=document.getElementById("dcKpiCash"),u=document.getElementById("dcKpiDigital"),l=document.getElementById("dcKpiExpenses"),E=document.getElementById("dcKpiNetCash"),g=document.getElementById("dcKpiNetBalance"),S=document.getElementById("dcKpiAttainment"),K=document.getElementById("dailyClosingSvgContainer"),B=document.getElementById("dailyClosingShopsTableBody"),T=document.getElementById("dailyClosingExpensesTableBody"),F=document.getElementById("dailyClosingReceiptsTableBody"),M=document.getElementById("dailyClosingReceiptsEmpty"),O=document.getElementById("dailyClosingExpensesEmpty"),U="customerNumber",I=!0,_="",W=document.getElementById("dailyClosingReceiptsSearch"),ft=document.getElementById("dailyClosingReceiptsCount"),xt=document.getElementById("resetDailyClosingReceiptsBtn"),gt=i&&typeof i.querySelectorAll=="function"?i.querySelectorAll("th[data-sort-dcr]"):[],$t=document.getElementById("dcCopySlipBtn"),Dt=document.getElementById("dcShareWhatsAppBtn"),ct=document.getElementById("dcPrintA4Btn"),vt=document.getElementById("dcPrintPosBtn"),it=document.getElementById("dcExportCsvBtn"),H=document.getElementById("handoverCollectorSelect"),mt=document.getElementById("handoverExpectedCashDisplay"),Q=document.getElementById("handoverCountedCashInput"),$=document.getElementById("handoverVarianceBadge"),Y=document.getElementById("handoverToInput"),st=document.getElementById("handoverNotesInput"),dt=document.getElementById("handoverStatusBanner"),_t=document.getElementById("handoverCorrectionWrap"),pt=document.getElementById("handoverCorrectionReasonInput"),ut=document.getElementById("recordHandoverBtn"),x=document.getElementById("copyHandoverSlipBtn"),C=document.getElementById("shareHandoverWhatsAppBtn"),et=document.getElementById("printHandoverSlipBtn"),P=document.getElementById("closeDailyClosingModalBtn"),Z=document.getElementById("closeDailyClosingSecondaryBtn"),tt=document.getElementById("openDailyClosingModalBtn"),J=document.getElementById("quickActionDailyClosing"),N=o&&o.value?o.value:wt(a);function G(){let v=typeof t=="function"?t():{},y=At(v,new Date,{selectedDate:N});if(o&&(o.value=N),f&&(f.textContent=s(y.todayCollected)),b&&(b.textContent=`${y.todayCount} Receipts`),A&&(A.textContent=`${s(y.cashCollected)} (${y.cashSharePct}%)`),u&&(u.textContent=`${s(y.digitalCollected)} (${y.digitalSharePct}%)`),l&&(l.textContent=`-${s(y.todayExpenses)}`),E&&(E.textContent=s(y.netCashInHand),E.style.color=y.netCashInHand>=0?"#0e5b4d":"#b91c1c"),g&&(g.textContent=s(y.netDayBalance)),S&&(S.textContent=`${y.targetAttainment}% (${y.statusLabel})`),K&&(K.innerHTML=bn(y)),B&&(y.shops.length>0?B.innerHTML=y.shops.map(V=>`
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
        `).join(""):B.innerHTML=`<tr><td colspan="5" class="dash-empty-cell dash-empty-cell-muted">No collections recorded on ${m(N)}.</td></tr>`),T&&(y.expensesList.length>0?(O&&(O.hidden=!0),T.innerHTML=y.expensesList.map(V=>`
          <tr>
            <td style="padding: 8px 10px; font-weight: 600; color: var(--ds-danger);">${m(V.category)}</td>
            <td style="padding: 8px 10px;">${m(V.notes||"-")}</td>
            <td style="padding: 8px 10px; text-align: right; font-weight: 700; color: var(--ds-danger);">${m(s(V.amount))}</td>
          </tr>
        `).join("")):(O&&(O.hidden=!1),T.innerHTML="")),F){let V=xn(y.receipts,_),Bt=$n(V,U,I);if(ft&&(y.receipts.length===0?ft.textContent="0 Receipts":_?ft.textContent=`${V.length} of ${y.receipts.length} Receipts`:ft.textContent=`${y.receipts.length} Receipts`),xt&&(xt.style.display=_?"inline-block":"none"),gt&&gt.length&&gt.forEach(X=>{let Nt=X.getAttribute("data-sort-dcr"),yt=X.querySelector(".sort-indicator");Nt===U?(X.setAttribute("aria-sort",I?"ascending":"descending"),yt&&(yt.textContent=I?"▲":"▼")):(X.setAttribute("aria-sort","none"),yt&&(yt.textContent="⇅"))}),Bt.length>0)M&&(M.hidden=!0),F.innerHTML=Bt.map(X=>`
          <tr>
            <td style="padding: 8px 10px; font-family: monospace;">#${X.customerNumber}</td>
            <td style="padding: 8px 10px; font-weight: 600;">${m(X.customerName)}</td>
            <td style="padding: 8px 10px; color: var(--muted);">${m(X.mohalla)}</td>
            <td style="padding: 8px 10px; font-family: monospace;">${m(X.billMonth)}</td>
            <td style="padding: 8px 10px; text-align: right; font-weight: 700; color: var(--green);">${m(s(X.amount))}</td>
            <td style="padding: 8px 10px;">
              <span class="badge ${X.isCash?"badge-cash":"badge-digital"}" style="padding: 2px 6px; border-radius: 4px; font-size: 11px; font-weight: 700; background: ${X.isCash?"#dcfce7":"#dbeafe"}; color: ${X.isCash?"#166534":"#1e40af"};">
                ${m(X.method)}
              </span>
            </td>
            <td style="padding: 8px 10px; color: var(--muted);">${m(X.paidBy||"-")}</td>
          </tr>
        `).join("");else{if(M)if(M.hidden=!1,y.receipts.length>0){M.innerHTML=`No receipts matching &ldquo;<strong>${m(_)}</strong>&rdquo; on this date. <button type="button" id="dailyClosingReceiptsClearInlineBtn" class="link-btn" style="background:none; border:none; color:var(--green); text-decoration:underline; cursor:pointer; font-size:11px; padding:0; margin-left:4px;">Clear search</button>`;let X=document.getElementById("dailyClosingReceiptsClearInlineBtn");X&&X.addEventListener("click",()=>{_="",W&&(W.value=""),G(),W&&W.focus()})}else M.textContent="No customer receipts recorded for this date.";F.innerHTML=""}}let w=H&&H.value||"All Physical Cash / General Till",k=te(v,N,w);if(H){let V=H.value,Bt=k.availableCollectors||["All Physical Cash / General Till"],X=Array.from(H.options||[]).map(Nt=>Nt.value);Bt.join("|")!==X.join("|")&&(H.innerHTML="",Bt.forEach(Nt=>{let yt=document.createElement("option");yt.value=Nt,yt.textContent=Nt,Nt===V&&(yt.selected=!0),H.appendChild(yt)}))}mt&&(mt.textContent=s(k.expectedCash));let q=H&&H.value||w,L=It(void 0,N).find(V=>V.collectorName===q);if(L){if(Q&&document.activeElement!==Q&&(Q.value=L.countedCash),Y&&document.activeElement!==Y&&(Y.value=L.handedOverTo||"Owner"),st&&document.activeElement!==st&&(st.value=L.notes||""),dt){dt.hidden=!1;let V=Array.isArray(L.corrections)?L.corrections.length:0;dt.innerHTML=`
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
            <span>🔒 <strong>Signed Off:</strong> ${m(L.handedOverAt?L.handedOverAt.slice(0,16).replace("T"," "):"")} to <strong>${m(L.handedOverTo||"Owner")}</strong></span>
            <span class="badge" style="background: ${L.status==="balanced"?"#dcfce7":L.status==="surplus"?"#e0f2fe":"#fee2e2"}; color: ${L.status==="balanced"?"#166534":L.status==="surplus"?"#0369a1":"#991b1b"}; font-weight: 700; padding: 2px 6px; border-radius: 4px;">
              Variance: ${L.variance>=0?"+":""}${m(s(L.variance))} (${m(L.status)})
            </span>
          </div>
          ${V>0?`<div style="font-size: 11px; color: var(--muted); margin-top: 4px;">📝 ${V} Audited Correction(s) logged on this handover.</div>`:""}
        `}_t&&(_t.hidden=!1),ut&&(ut.textContent="Record Handover Correction (Audited)")}else dt&&(dt.hidden=!0),_t&&(_t.hidden=!0),ut&&(ut.textContent="Sign Off & Record Handover");let Tt=Number(Q?.value||0),Ut=Number(k.expectedCash||0),jt=Math.round((Tt-Ut)*100)/100;$&&(jt===0?($.textContent="PKR 0 (Exact Match / متوازن)",$.style.background="#dcfce7",$.style.color="#166534"):jt<0?($.textContent=`-PKR ${Math.abs(jt).toLocaleString()} (Shortage / کیش کم ہے)`,$.style.background="#fee2e2",$.style.color="#991b1b"):($.textContent=`+PKR ${jt.toLocaleString()} (Surplus / کیش زیادہ ہے)`,$.style.background="#e0f2fe",$.style.color="#0369a1"))}function nt(){N=wt(new Date),_="",W&&(W.value=""),G(),typeof i.showModal=="function"?i.showModal():i.setAttribute("open","")}function lt(){typeof i.close=="function"?i.close():i.removeAttribute("open")}return P&&P.addEventListener("click",lt),Z&&Z.addEventListener("click",lt),tt&&tt.addEventListener("click",nt),J&&J.addEventListener("click",nt),i.addEventListener("click",v=>{v.target===i&&lt()}),o&&o.addEventListener("change",()=>{o.value&&(N=o.value,G())}),d&&d.addEventListener("click",()=>{let v=new Date(`${N}T12:00:00+05:00`);v.setDate(v.getDate()-1),N=wt(v),G()}),h&&h.addEventListener("click",()=>{let v=new Date(`${N}T12:00:00+05:00`);v.setDate(v.getDate()+1),N=wt(v),G()}),c&&c.addEventListener("click",()=>{N=wt(new Date),G()}),$t&&$t.addEventListener("click",async()=>{let v=typeof t=="function"?t():{},y=Je(v,new Date,{selectedDate:N});try{navigator?.clipboard?.writeText?(await navigator.clipboard.writeText(y),e&&e("Daily closing slip copied to clipboard!")):e&&e("Clipboard unavailable.")}catch{e&&e("Copy failed.")}}),Dt&&Dt.addEventListener("click",()=>{let v=typeof t=="function"?t():{},y=yn(v,new Date,{selectedDate:N}),w=encodeURIComponent(y);window.open(`https://wa.me/?text=${w}`,"_blank"),e&&e("Opened WhatsApp daily closing briefing draft.")}),ct&&ct.addEventListener("click",()=>{let v=typeof t=="function"?t():{},y=At(v,new Date,{selectedDate:N}),w=Ze(y,{format:"a4"}),k=window.open("","_blank");k&&(k.document.open(),k.document.write(w),k.document.close(),k.focus(),k.print())}),vt&&vt.addEventListener("click",()=>{let v=typeof t=="function"?t():{},y=At(v,new Date,{selectedDate:N}),w=Ze(y,{format:"pos"}),k=window.open("","_blank");k&&(k.document.open(),k.document.write(w),k.document.close(),k.focus(),k.print())}),it&&it.addEventListener("click",()=>{let v=typeof t=="function"?t():{},y=At(v,new Date,{selectedDate:N}),w=Cn(y),k=new Blob([w],{type:"text/csv;charset=utf-8;"}),q=URL.createObjectURL(k),z=document.createElement("a");z.href=q,z.download=`shahdara_daily_closing_${N}.csv`,document.body.appendChild(z),z.click(),document.body.removeChild(z),URL.revokeObjectURL(q),e&&e(`Exported daily closing CSV for ${N}`)}),W&&W.addEventListener("input",()=>{_=W.value||"",G()}),xt&&xt.addEventListener("click",()=>{_="",W&&(W.value=""),G(),W&&W.focus()}),gt&&gt.length&&gt.forEach(v=>{let y=()=>{let w=v.getAttribute("data-sort-dcr");w&&(U===w?I=!I:(U=w,I=w!=="amount"),G())};v.addEventListener("click",y),v.addEventListener("keydown",w=>{(w.key==="Enter"||w.key===" ")&&(w.preventDefault(),y())})}),H&&H.addEventListener("change",()=>{G()}),Q&&Q.addEventListener("input",()=>{let v=typeof t=="function"?t():{},y=H&&H.value||"All Physical Cash / General Till",w=te(v,N,y),k=Number(Q.value||0),q=Number(w.expectedCash||0),z=Math.round((k-q)*100)/100;$&&(z===0?($.textContent="PKR 0 (Exact Match / متوازن)",$.style.background="#dcfce7",$.style.color="#166534"):z<0?($.textContent=`-PKR ${Math.abs(z).toLocaleString()} (Shortage / کیش کم ہے)`,$.style.background="#fee2e2",$.style.color="#991b1b"):($.textContent=`+PKR ${z.toLocaleString()} (Surplus / کیش زیادہ ہے)`,$.style.background="#e0f2fe",$.style.color="#0369a1"))}),ut&&ut.addEventListener("click",()=>{let v=typeof t=="function"?t():{},y=H&&H.value||"All Physical Cash / General Till",w=te(v,N,y),k=Number(Q?.value||0),z=!!It(void 0,N).find(Ut=>Ut.collectorName===y),L=pt?pt.value.trim():"";if(z&&!L){e&&e("Please enter a correction reason before updating signed-off handover."),pt&&pt.focus();return}let Tt=vn({date:N,collectorName:y,expectedCash:w.expectedCash,countedCash:k,handedOverTo:Y?Y.value.trim():"Owner",notes:st?st.value.trim():"",correctionReason:L,isCorrection:z});if(!Tt.success)e&&e(Tt.error||"Failed to record handover.");else{pt&&(pt.value=""),e&&e(Tt.isCorrection?"Handover correction recorded and audited.":"Handover signed off successfully!"),G();try{typeof n=="function"&&n(Tt)}catch{}}}),x&&x.addEventListener("click",async()=>{let v=H?H.value:"All Physical Cash / General Till",y=It(void 0,N),w=y.find(q=>q.collectorName===v)||y[0];if(!w){e&&e("No saved handover record to copy.");return}let k=Sn(w);try{navigator?.clipboard?.writeText?(await navigator.clipboard.writeText(k),e&&e("Cash handover slip copied to clipboard!")):e&&e("Clipboard unavailable.")}catch{e&&e("Copy failed.")}}),C&&C.addEventListener("click",()=>{let v=H?H.value:"All Physical Cash / General Till",y=It(void 0,N),w=y.find(z=>z.collectorName===v)||y[0];if(!w){e&&e("No saved handover record to share.");return}let k=wn(w),q=encodeURIComponent(k);window.open(`https://wa.me/?text=${q}`,"_blank"),e&&e("Opened WhatsApp cash handover briefing draft.")}),et&&et.addEventListener("click",()=>{let v=H?H.value:"All Physical Cash / General Till",y=It(void 0,N),w=y.find(z=>z.collectorName===v)||y[0];if(!w){e&&e("No saved handover record to print.");return}let k=An(w),q=window.open("","_blank");q&&(q.document.open(),q.document.write(k),q.document.close(),q.focus(),q.print())}),{open:nt,close:lt,render:G}}var En=/^\d{4}-\d{2}$/,Dn=864e5,Nn=[31,28,31,30,31,30,31,31,30,31,30,31];function se(t){return String(t).replace(/[۰-۹٠-٩０-９]/g,a=>{let e=a.charCodeAt(0);return e>=1776&&e<=1785?String(e-1776):e>=1632&&e<=1641?String(e-1632):String(e-65296)})}function Kt(t){if(typeof t!="string")return"";let a=se(t.trim()),e=/^(\d{4})-(\d{2})-(\d{2})$/.exec(a);if(!e)return"";let n=Number(e[1]),i=Number(e[2]),o=Number(e[3]);if(n<1||i<1||i>12)return"";let d=n%4===0&&n%100!==0||n%400===0,h=i===2&&d?29:Nn[i-1];return o>=1&&o<=h?a:""}function kn(t){if(typeof t!="string")return"";let a=se(t.trim());if(!En.test(a))return"";let e=Number(a.slice(5,7));return Number(a.slice(0,4))>=1&&e>=1&&e<=12?a:""}function Et(t){if(typeof t=="number")return Number.isFinite(t)&&Math.abs(t)<=Number.MAX_SAFE_INTEGER?t:null;if(typeof t!="string")return null;let a=se(t.trim()).replace(/,/g,"");if(!/^-?\d+(\.\d+)?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)&&Math.abs(e)<=Number.MAX_SAFE_INTEGER?e:null}function Qe(t){return Mt(t).replace(/[\u00ad\u200b-\u200f\ufeff]/g,"").replace(/\s+/g," ").trim().toLowerCase()}function _n(t){return Mt(t).replace(/[\u00ad\u200b-\u200f\ufeff]/g,"").replace(/\s+/g," ").trim()}function tn(t,a){let e=Kt(t),n=Kt(a);if(!e||!n)return null;let i=Date.parse(`${e}T00:00:00Z`),o=Date.parse(`${n}T00:00:00Z`);return!Number.isFinite(i)||!Number.isFinite(o)?null:Math.round((i-o)/Dn)}function en(t){return Math.round(t*10)/10}function Tn(t){let a=Et(t);return a===null?0:a}function ot(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function nn(t,a,e,n=new Date){let i=n instanceof Date&&!Number.isNaN(n.getTime())?n:new Date,o=ye(i),d=kn(e)||o.slice(0,7),h=$e(Array.isArray(a)?a:[]),c=xe(t,h,i),f=new Map(c.map(g=>[Qe(g.shop),Tn(g.unsettled)])),b=new Map,A=g=>{let S=Qe(g);return S?(b.has(S)||b.set(S,{shop:_n(g),collected:0,sharePct:null,unsettled:f.get(S)??0,oldestUnsettledDate:null,oldestUnsettledDays:null,unsettledWarning:!1,avgSettlementLagDays:null,settlementsInMonth:0,lagSamples:0}),b.get(S)):null};for(let g of c)A(g.shop);for(let g of be(t)){let S=A(g.shop);if(!S)continue;let K=Kt(g.date),B=Et(g.amount);K&&K.slice(0,7)===d&&B!==null&&B!==0&&(S.collected+=B);let T=Et(g.remaining);T!==null&&T>0&&K&&K<=o&&(!S.oldestUnsettledDate||K<S.oldestUnsettledDate)&&(S.oldestUnsettledDate=K)}let u=new Set;for(let g of h){if(!g||typeof g.shop!="string"||!g.shop)continue;let S=Kt(g.date);if(!S||S.slice(0,7)!==d)continue;let K=typeof g.id=="string"?g.id.trim().toLowerCase():"";if(K){if(u.has(K))continue;u.add(K)}let B=A(g.shop);if(!B)continue;B.settlementsInMonth+=1;let T=B._lagSum||0,F=B.lagSamples,M=new Set;for(let O of Array.isArray(g.allocations)?g.allocations:[]){let U=O?`${String(O.paymentId??"").trim().toLowerCase()}|${Kt(O.date)}|${Et(O.amount)}`:"";if(U){if(M.has(U))continue;M.add(U)}let I=tn(S,O&&O.date);I===null||I<0||(T+=I,F+=1)}B._lagSum=T,B.lagSamples=F}let l=[...b.values()],E=l.reduce((g,S)=>g+S.collected,0);for(let g of l){if(g.sharePct=E>0?en(g.collected/E*100):null,g.oldestUnsettledDate){let S=tn(o,g.oldestUnsettledDate);g.oldestUnsettledDays=S===null?null:Math.max(0,S)}g.unsettledWarning=g.oldestUnsettledDays!==null&&g.oldestUnsettledDays>7,g.avgSettlementLagDays=g.lagSamples>0?en((g._lagSum||0)/g.lagSamples):null,delete g._lagSum}return l.sort((g,S)=>S.collected-g.collected||String(g.shop).localeCompare(String(S.shop))),{month:d,today:o,totalCollected:E,shops:l}}function an(t,a=null){let e=ot(p("shopscore_title",a)),n=t&&Array.isArray(t.shops)?t.shops:[];if(n.length===0)return`<article class="owner-khata-section shop-scorecard-section"><h3>${e}</h3><p>${ot(p("shopscore_empty",a))}</p></article>`;let i=n.map(o=>{let d=f=>{let b=Et(f);return b===null||b<0?"—":ot(p("shopscore_days",a,{count:b}))},h=Et(o.sharePct),c=h===null?"—":`${ot(String(Math.min(100,Math.max(0,h))))}%`;return`
      <article class="shop-scorecard-card${o.unsettledWarning===!0?" shop-scorecard-card-warn":""}">
        <h4>${ot(o.shop)}</h4>
        <p><span>${ot(p("shopscore_collected",a))}</span><strong>${ot(Wt(Et(o.collected)))}</strong></p>
        <p><span>${ot(p("shopscore_share",a))}</span><strong>${c}</strong></p>
        <p><span>${ot(p("shopscore_unsettled",a))}</span><strong>${ot(Wt(Et(o.unsettled)))}</strong></p>
        <p><span>${ot(p("shopscore_oldest",a))}</span><strong>${d(o.oldestUnsettledDays)}</strong></p>
        <p><span>${ot(p("shopscore_lag",a))}</span><strong>${d(o.avgSettlementLagDays)}</strong></p>
        ${o.unsettledWarning===!0?`<p class="shop-scorecard-warn">⚠️ ${ot(p("shopscore_warn",a))}</p>`:""}
      </article>`}).join("");return`<article class="owner-khata-section shop-scorecard-section"><h3>${e}</h3><div class="shop-scorecard-cards">${i}</div><p class="shop-scorecard-note">${ot(p("shopscore_note",a))}</p></article>`}var zt=/^\d{4}-\d{2}$/,In=/nayapay|bandwidth|upstream|field/i;var Pn="Direct Cash",Bn={"۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9","٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9"};function on(t){return typeof t=="string"?t.replace(/[۰-۹٠-٩]/g,a=>Bn[a]):t}function Pt(t){if(typeof t=="number")return Number.isFinite(t)?t:null;if(typeof t!="string")return null;let a=on(t).trim().replace(/,/g,"");if(!/^-?\d+(\.\d+)?$/.test(a))return null;let e=Number(a);return Number.isFinite(e)?e:null}function oe(t){return t===!0||t===1?!0:typeof t=="string"?["true","yes","1","voided","archived","deleted"].includes(t.trim().toLowerCase()):!1}function Rn(t){if(!t||typeof t!="object")return!1;if(oe(t.voided)||oe(t.archived)||oe(t.deleted))return!0;let a=typeof t.status=="string"?t.status.trim().toLowerCase():"";return["voided","void","archived","deleted","cancelled","canceled"].includes(a)}function ln(t){if(typeof t!="string")return"";let a=on(t).trim(),e=a.match(/^(\d{4})-(\d{2})-(\d{2})$/);if(!e)return"";let n=Number(e[1]),i=Number(e[2]),o=Number(e[3]),d=new Date(Date.UTC(n,i-1,o));return d.getUTCFullYear()===n&&d.getUTCMonth()===i-1&&d.getUTCDate()===o?a:""}function sn(t){return String(t??"").replace(/[\r\n\u2028\u2029]+/g," ").replace(/\s+/g," ").trim()}function rn(t){let a=ln(t);return a?a.slice(0,7):""}function Mn(t){let a=Ce(t?.method,t?.paidBy);return a?{channel:a,kind:"shop"}:Se(t?.method)?{channel:we(t?.method),kind:"wallet"}:{channel:Pn,kind:"cash"}}function Ln(t,a){let e=new Map;for(let{payment:c}of Vt(t)){if(!c||typeof c!="object"||rn(c.date)!==a)continue;let{channel:f,kind:b}=Mn(c),A=`${b}:${f}`,u=Pt(c.amount);if(u===null||u<=0)continue;let l=e.get(A)??{channel:f,kind:b,amount:0,count:0};l.amount+=u,l.count+=1,e.set(A,l)}let n=[...e.values()],i=n.filter(c=>c.kind==="cash"),o=n.filter(c=>c.kind==="shop").sort((c,f)=>f.amount-c.amount||c.channel.localeCompare(f.channel)),d=ve.map(c=>e.get(`wallet:${c}`)).filter(Boolean),h=[...i,...o,...d];for(let c of n)h.includes(c)||h.push(c);return h.map(c=>({channel:c.channel,kind:c.kind,amount:R(c.amount),count:c.count}))}function Gt(t){let a=Pt(t);return a!==null&&a>0?a:0}function On(t,a){let e=0,n=0,i=0,o=0,d=Array.isArray(t?.customers)?t.customers:[];for(let h of d){let c=Array.isArray(h?.bills)?h.bills:[];for(let f of c)!f||f.month!==a||(e+=Gt(f.concessionAmount),n+=Gt(f.referralCreditAmount),i+=Gt(f.depositOffsetAmount),o+=Gt(f.feederHostCreditAmount))}return{concessionsTotal:R(e),referralCreditsTotal:R(n),depositOffsetsTotal:R(i),feederHostCreditsTotal:R(o)}}function le(t){let a=t?.nonCashAdjustments??{};return{concessionsTotal:R(a.concessionsTotal),referralCreditsTotal:R(a.referralCreditsTotal),depositOffsetsTotal:R(a.depositOffsetsTotal),feederHostCreditsTotal:R(a.feederHostCreditsTotal)}}function re(t){return t.concessionsTotal+t.referralCreditsTotal+t.depositOffsetsTotal+t.feederHostCreditsTotal}function Hn(t,a){let e=0,n=0,i=0;for(let{payment:o}of Vt(t)){if(!o||typeof o!="object"||rn(o.date)!==a||Rt(o))continue;let d=qe(o),h=Pt(o.amount),c=h===null?0:Math.round(h*100);n+=d,e+=Math.max(0,c-d),d>0&&(i+=1)}return{billCollections:R(e/100),ticketChargesCollected:R(n/100),ticketChargeReceiptCount:i}}function qn(t,a){let e=0,n=0;for(let i of Ne(t)){if(i.billingType!=="billed"||i.status!=="Resolved"||!(i.billedAmount>0))continue;let o=String(i.resolvedAt||"").slice(0,7);if(!(!zt.test(o)||o>a)){if(i.chargePaid){let d=String(i.chargePaidAt||"").slice(0,7);if(!zt.test(d)||d<=a)continue}e+=i.billedAmount,n+=1}}return{ticketChargesPending:R(e),ticketChargesPendingCount:n}}function r(t){return t==null?"":String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function R(t){let a=Number(t||0);return Number.isFinite(a)?Math.round(a):0}function ie(t){if(!zt.test(String(t||"")))return"—";try{return new Intl.DateTimeFormat(void 0,{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(`${t}-01T00:00:00Z`))}catch{return String(t)}}function Kn(t,a,e={}){let n=zt.test(String(a||""))?String(a):"",i=Array.isArray(e.complaints)?e.complaints:[],o=Array.isArray(e.settlements)?e.settlements:[],d=Array.isArray(e.tickets)?e.tickets:[],h=Array.isArray(e.roznamchaDays)?e.roznamchaDays:[],c=e.notes&&typeof e.notes=="object"?e.notes:{},f=e.savedSnapshot&&typeof e.savedSnapshot=="object"?e.savedSnapshot:null,b=e.referenceDate instanceof Date?e.referenceDate:new Date;if(!n)return{month:"",validMonth:!1,collected:0,receiptCount:0,pendingArrears:0,arrearsBillCount:0,arrearsCutoff:"",arrearsPartial:!1,shopSettled:0,shopSettledCount:0,shopSettledByShop:[],collectionChannels:[],closingCashInHand:null,nonCashAdjustments:{concessionsTotal:0,referralCreditsTotal:0,depositOffsetsTotal:0,feederHostCreditsTotal:0},billCollections:0,ticketChargesCollected:0,ticketChargeReceiptCount:0,ticketChargesPending:0,ticketChargesPendingCount:0,expenses:0,expenseCount:0,expenseCategories:[],bandwidthFieldExpenses:0,profit:0,isLoss:!1,nasirShare:0,aqibShare:0,installationNet:0,installationSurplus:0,installationSubsidy:0,installationCount:0,installationRecordedCount:0,installationPartial:!1,installationCapexIncluded:!1,distributableProfit:0,totalComplaints:0,totalDowntime:0,areaOutageComplaints:0,areaOutageDowntime:0,topCauses:[],savedSnapshot:null,note:"",badDebtWrittenOff:0,badDebtCustomerCount:0};let u=pe(t,n,b).summary||{},l=ge(t?.customers,n),E=e.includeInstallationCapexInSplit===!0,g=R(u.profit),S=E?g-R(l.subsidy):g,K=E?S>0?Math.round(S*de):0:R(u.share),B=ue(e.charityReservePct),T=B>0?fe(S,B):null,F=T?T.shareEach:K,M=Array.isArray(u.categoryBreakdown)?u.categoryBreakdown:[],O=M.filter($=>In.test(String($.category||""))).reduce(($,Y)=>$+R(Y.amount),0),U=ce(t,n,b),I=new Set,_=o.filter($=>{if(!$||typeof $!="object"||Rn($))return!1;let Y=ln($.date);if(!Y||Y.slice(0,7)!==n)return!1;let st=Pt($.amount);if(st===null||st<=0)return!1;let dt=typeof $.id=="string"?$.id.trim():"";if(dt){if(I.has(dt))return!1;I.add(dt)}return!0}),W=new Map;for(let $ of _){let Y=Mt(String($.shop||""))||"Unknown shop",st=W.get(Y)??{shop:Y,amount:0,count:0};st.amount+=R(Pt($.amount)),st.count+=1,W.set(Y,st)}let ft=[...W.values()].sort(($,Y)=>Y.amount-$.amount),xt=Ln(t,n),gt=On(t,n),$t=Hn(t,n),Dt=qn(d,n),ct=De(t,h,n,o),vt=ct?{balance:R(ct.balance),monthEndDate:ct.monthEndDate,lastClosedDate:ct.lastClosedDate,monthEndClosed:ct.monthEndClosed===!0}:null,it=e.badDebt&&typeof e.badDebt=="object"?e.badDebt:{},H=R(Number.isFinite(Number(it.activeTotal))?Number(it.activeTotal):0),mt=Number.isSafeInteger(Number(it.activeCount))&&Number(it.activeCount)>0?Number(it.activeCount):0,Q=ze(i,n);return{month:n,validMonth:!0,collected:R(u.revenue),receiptCount:Number(u.receiptCount||0),pendingArrears:R(U.total),arrearsBillCount:Number(U.billCount||0),arrearsCutoff:String(U.cutoff||""),arrearsPartial:U.partial===!0,shopSettled:_.reduce(($,Y)=>$+R(Pt(Y.amount)),0),shopSettledCount:_.length,shopSettledByShop:ft,collectionChannels:xt,closingCashInHand:vt,nonCashAdjustments:gt,billCollections:$t.billCollections,ticketChargesCollected:$t.ticketChargesCollected,ticketChargeReceiptCount:$t.ticketChargeReceiptCount,ticketChargesPending:Dt.ticketChargesPending,ticketChargesPendingCount:Dt.ticketChargesPendingCount,expenses:R(u.expenses),expenseCount:Number(u.expenseCount||0),expenseCategories:M,bandwidthFieldExpenses:O,profit:g,isLoss:u.isLoss===!0,nasirShare:F,aqibShare:F,...T&&T.charityReserve>0?{charityReservePct:T.charityReservePct,charityReserve:T.charityReserve}:{},installationNet:R(l.net),installationSurplus:R(l.surplus),installationSubsidy:R(l.subsidy),installationCount:l.installCount,installationRecordedCount:l.recordedCount,installationPartial:l.hasPartial===!0,installationCapexIncluded:E,distributableProfit:T&&T.charityReserve>0?T.distributableProfit:S,totalComplaints:Number(Q.totalComplaints||0),totalDowntime:Number(Q.totalDowntime||0),areaOutageComplaints:Number(Q.areaOutageComplaints||0),areaOutageDowntime:Number(Q.areaOutageDowntime||0),topCauses:(Array.isArray(Q.byCause)?Q.byCause:[]).filter($=>Number($.incidents||0)>0).map($=>({category:$.category,incidents:$.incidents,totalDowntime:$.totalDowntime})),badDebtWrittenOff:H,badDebtCustomerCount:mt,savedSnapshot:f&&f.month===n?{savedAt:String(f.savedAt||""),collection:R(f.collection),pending:R(f.pending),profit:R(f.profit)}:null,note:Be(c,n)}}function zn(t){if(!t||!t.validMonth)return"Owner Khata Closing: koi mahina muntakhib nahi.";let a=[`📕 Owner Khata Closing — ${ie(t.month)}`,`Total Bills Collected: ${s(t.collected)} (${t.receiptCount} receipts)`,`Pending Arrears: ${s(t.pendingArrears)}`,`Shop Cash Settled: ${s(t.shopSettled)} (${t.shopSettledCount} handovers)`,`Expenses: ${s(t.expenses)} (${t.expenseCount} entries)`,`NayaPay Bandwidth + Field Expenses: ${s(t.bandwidthFieldExpenses)}`,`Net Profit: ${s(t.profit)}${t.isLoss?" (loss)":""}`,`Nasir share (50%): ${s(t.nasirShare)} · Aqib share (50%): ${s(t.aqibShare)}`,`Complaints: ${t.totalComplaints} · Network Offline: ${t.totalDowntime} h (zone-wide: ${t.areaOutageComplaints} faults, ${t.areaOutageDowntime} h)`];if((t.ticketChargesCollected>0||t.ticketChargesPending>0)&&a.splice(2,0,`Ticket Charges Collected: ${s(t.ticketChargesCollected)}`,`Ticket Charges Pending: ${s(t.ticketChargesPending)}`),t.charityReserve>0){let n=a.findIndex(o=>o.startsWith("Nasir share")),i=`Charity / Sadqah & Emergency Reserve (${t.charityReservePct}%): ${s(t.charityReserve)} — set aside before the 50/50 split`;n>=0?a.splice(n,0,i):a.push(i)}if(t.closingCashInHand){let n=t.closingCashInHand;a.splice(2,0,`Closing Cash-in-Hand (Roznamcha): ${s(n.balance)}${n.monthEndClosed?` · drawer band ${n.monthEndDate}`:" · expected (mahina abhi band nahi hua)"}`)}Array.isArray(t.collectionChannels)&&t.collectionChannels.length&&a.splice(2,0,`Channel Split: ${t.collectionChannels.map(n=>`${sn(n.channel)} ${s(n.amount)}`).join(" · ")}`);let e=le(t);return re(e)>0&&a.push(`Non-Cash Adjustments: Concessions ${s(e.concessionsTotal)} · Referral Credits ${s(e.referralCreditsTotal)} · Deposit Offsets ${s(e.depositOffsetsTotal)}${e.feederHostCreditsTotal>0?` · Feeder Host Credits ${s(e.feederHostCreditsTotal)}`:""}`),t.installationCount>0&&(t.installationSubsidy>0||t.installationSurplus>0)&&(a.push(t.installationNet>=0?`Installation surplus: ${s(t.installationSurplus)}`:`Installation subsidy (borne by the ISP): ${s(t.installationSubsidy)}`),t.installationCapexIncluded&&a.push(`Distributable profit (after installation subsidy): ${s(t.distributableProfit)}`)),t.badDebtWrittenOff>0&&a.push(`Bad Debt Written Off: ${s(t.badDebtWrittenOff)} (${t.badDebtCustomerCount} customer${t.badDebtCustomerCount===1?"":"s"})`),t.note&&a.push(`Owner note: ${sn(t.note)}`),a.push("Ye report sirf khulasa hai — is se koi bill, payment ya khata tabdeel nahi hota."),a.join(`
`)}function jn(t){if(!t||!t.validMonth)return"<!doctype html><html><body><p>No month selected.</p></body></html>";let a=t.expenseCategories.map(c=>`<tr><td>${r(c.category)}</td><td>${r(String(c.count))}</td><td>${r(s(c.amount))}</td></tr>`).join(""),e=t.shopSettledByShop.map(c=>`<tr><td>${r(c.shop)}</td><td>${r(String(c.count))}</td><td>${r(s(c.amount))}</td></tr>`).join(""),n=(Array.isArray(t.collectionChannels)?t.collectionChannels:[]).map(c=>`<tr><td>${r(c.channel)}</td><td>${r(String(c.count))}</td><td>${r(s(c.amount))}</td></tr>`).join(""),i=t.topCauses.map(c=>`<tr><td>${r(c.category)}</td><td>${r(String(c.incidents))}</td><td>${r(String(c.totalDowntime))} h</td></tr>`).join(""),o=le(t),d=re(o)>0?`<h2>Non-cash adjustments</h2>
  <div class="pair"><span>Concessions</span><strong>${r(s(o.concessionsTotal))}</strong></div>
  <div class="pair"><span>Referral credits</span><strong>${r(s(o.referralCreditsTotal))}</strong></div>
  <div class="pair"><span>Security deposit offsets</span><strong>${r(s(o.depositOffsetsTotal))}</strong></div>${o.feederHostCreditsTotal>0?`
  <div class="pair"><span>Feeder host bijli credits</span><strong>${r(s(o.feederHostCreditsTotal))}</strong></div>`:""}`:"",h=t.installationCount>0?`
  <div class="pair"><span>${t.installationNet>=0?"Net installation surplus":"Net installation subsidy (borne by the ISP)"} (${r(String(t.installationCount))} new installation${t.installationCount===1?"":"s"})</span><strong>${r(s(Math.abs(t.installationNet)))}</strong></div>${t.installationCapexIncluded?`
  <div class="pair"><span>Distributable profit (after installation subsidy)</span><strong>${r(s(t.distributableProfit))}</strong></div>`:""}`:"";return`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Owner Khata Closing — ${r(ie(t.month))}</title><style>
    body{font-family:system-ui,Arial,sans-serif;color:#111;max-width:720px;margin:24px auto;padding:0 16px}
    h1{font-size:20px}h2{font-size:16px;margin-top:24px;border-bottom:1px solid #ccc;padding-bottom:4px}
    table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:6px 4px;border-bottom:1px solid #eee}td:last-child,th:last-child{text-align:right}
    .pair{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #eee}.note{background:#f6f6f6;padding:12px;border-radius:8px;white-space:pre-wrap}
    .foot{color:#555;font-size:12px;margin-top:24px}
  </style></head><body>
  <h1>📕 Monthly Business &amp; Network Health Report</h1>
  <p><strong>Shahdara ISP</strong> · ${r(ie(t.month))}</p>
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
  </body></html>`}function Aa(t,{onToast:a}={}){let e=typeof document<"u"?document.getElementById("ownerKhataModal"):null;if(!e)return null;let n=l=>e.querySelector(`#${l}`),i=Ft();function o(){let l=t(),E=(l.monthlyClosings??[]).find(g=>g.month===i)??null;return Kn(l,i,{complaints:Ae(),settlements:Yt(),tickets:ke(),notes:Zt(),roznamchaDays:Ee(),charityReservePct:he().charityReservePct,savedSnapshot:E,includeInstallationCapexInSplit:me().includeInstallationCapexInSplit})}function d(){let l=o(),E=n("ownerKhataSummaryLine");E&&(E.textContent=l.validMonth?`Collected ${s(l.collected)} · Arrears ${s(l.pendingArrears)} · Expenses ${s(l.expenses)} · Net profit ${s(l.profit)} · ${l.totalComplaints} complaints · ${l.totalDowntime} h offline`:"Choose a month to see its closing report.");let g=n("ownerKhataBody");if(g){let K=l.shopSettledByShop.map(_=>`<p><span>${r(_.shop)}</span><strong>${r(s(_.amount))}</strong><small> · ${r(String(_.count))} handovers</small></p>`).join(""),B=l.expenseCategories.map(_=>`<p><span>${r(_.category)}</span><strong>${r(s(_.amount))}</strong><small> · ${r(String(_.count))} entries</small></p>`).join(""),T=l.topCauses.map(_=>`<p><span>${r(_.category)}</span><strong>${r(String(_.incidents))} faults · ${r(String(_.totalDowntime))} h</strong></p>`).join(""),F=l.collectionChannels.map(_=>`<p><span>${r(_.kind==="cash"?p("khata2_channel_direct_cash"):_.channel)}</span><strong>${r(s(_.amount))}</strong><small> · ${r(p(_.count===1?"khata2_receipt_sing":"khata2_receipt_plur",null,{count:_.count}))}</small></p>`).join(""),M=l.closingCashInHand?`<p><span>${r(p("khata2_cash_in_hand"))}</span><strong>${r(s(l.closingCashInHand.balance))}</strong><small> · ${r(l.closingCashInHand.monthEndClosed?p("khata2_cash_closed_through",null,{date:l.closingCashInHand.monthEndDate}):p("khata2_cash_expected"))}</small></p>`:"",O=le(l),U=re(O)>0?`
          <p><span>${r(p("khata2_noncash_title"))}</span></p>
          <p><span>${r(p("khata2_noncash_concessions"))}</span><strong>${r(s(O.concessionsTotal))}</strong></p>
          <p><span>${r(p("khata2_noncash_referral"))}</span><strong>${r(s(O.referralCreditsTotal))}</strong></p>
          <p><span>${r(p("khata2_noncash_deposit"))}</span><strong>${r(s(O.depositOffsetsTotal))}</strong></p>${O.feederHostCreditsTotal>0?`
          <p><span>${r(p("khata2_noncash_feeder"))}</span><strong>${r(s(O.feederHostCreditsTotal))}</strong></p>`:""}`:"",I=l.charityReserve>0?`<p><span>${r(p("charity_reserve_label"))}</span><strong>${r(s(l.charityReserve))}</strong><small> · ${r(p("charity_reserve_share_note",null,{pct:l.charityReservePct}))}</small></p>`:"";g.innerHTML=`
        <article class="owner-khata-section"><h3>Financials</h3>
          <p><span>Total Bills Collected</span><strong>${r(s(l.collected))}</strong><small> · ${r(String(l.receiptCount))} receipts</small></p>
          <p><span>${r(p("khata2_ticket_collected"))}</span><strong>${r(s(l.ticketChargesCollected))}</strong>${l.ticketChargeReceiptCount?`<small> · ${r(p(l.ticketChargeReceiptCount===1?"khata2_receipt_sing":"khata2_receipt_plur",null,{count:l.ticketChargeReceiptCount}))}</small>`:""}</p>
          <p><span>Pending Arrears</span><strong>${r(s(l.pendingArrears))}</strong><small> · ${r(String(l.arrearsBillCount))} bills · through ${r(l.arrearsCutoff||"month end")}${l.arrearsPartial?" (month still open)":""}</small></p>
          <p><span>${r(p("khata2_ticket_pending"))}</span><strong>${r(s(l.ticketChargesPending))}</strong>${l.ticketChargesPendingCount?`<small> · ${r(p(l.ticketChargesPendingCount===1?"khata2_ticket_sing":"khata2_ticket_plur",null,{count:l.ticketChargesPendingCount}))}</small>`:""}</p>
          <p><span>Shop Cash Settled</span><strong>${r(s(l.shopSettled))}</strong><small> · ${r(String(l.shopSettledCount))} handovers</small></p>
          ${K}
          ${F?`<p><span>${r(p("khata2_channels_title"))}</span></p>${F}`:""}
          ${U}
          <p><span>Expenses</span><strong>${r(s(l.expenses))}</strong><small> · ${r(String(l.expenseCount))} entries</small></p>
          <p><span>NayaPay Bandwidth + Field Expenses</span><strong>${r(s(l.bandwidthFieldExpenses))}</strong><small> · keyword-matched categories</small></p>
          ${B}
          <p><span>Net Profit${l.isLoss?" (loss)":""}</span><strong>${r(s(l.profit))}</strong></p>
          ${I}
          <p><span>Nasir share (50%)</span><strong>${r(s(l.nasirShare))}</strong></p>
          <p><span>Aqib share (50%)</span><strong>${r(s(l.aqibShare))}</strong></p>
          ${l.installationCount>0?`<p><span>${r(p(l.installationNet>=0?"capex_net_surplus":"capex_net_subsidy"))}</span><strong>${r(s(Math.abs(l.installationNet)))}</strong><small> · ${r(p("capex_install_count",null,{count:l.installationCount}))}${l.installationPartial?` · ${r(p("capex_partial_note"))}`:""}</small></p>`:""}
          ${l.installationCount>0&&l.installationCapexIncluded?`<p><span>${r(p("capex_distributable_profit"))}</span><strong>${r(s(l.distributableProfit))}</strong></p>`:""}
          ${l.installationCount>0&&!l.installationCapexIncluded?`<p><span>${r(p("capex_tracked_separately"))}</span></p>`:""}
          ${M}
        </article>
        ${an(nn(t(),Yt(),i))}
        <article class="owner-khata-section"><h3>Network reliability</h3>
          <p><span>Total Complaints</span><strong>${r(String(l.totalComplaints))}</strong></p>
          <p><span>Total Network Offline Hours</span><strong>${r(String(l.totalDowntime))} h</strong></p>
          <p><span>Zone-wide faults</span><strong>${r(String(l.areaOutageComplaints))} faults · ${r(String(l.areaOutageDowntime))} h</strong></p>
          ${T}
        </article>
        <article class="owner-khata-section"><h3>Saved monthly closing</h3>
          ${l.savedSnapshot?`<p><span>Saved at</span><strong>${r(l.savedSnapshot.savedAt)}</strong></p><p><span>Saved collection / profit</span><strong>${r(s(l.savedSnapshot.collection))} / ${r(s(l.savedSnapshot.profit))}</strong></p>`:"<p>No saved monthly closing snapshot for this month.</p>"}
        </article>
        <p class="owner-khata-footnote">This report only summarizes the ledger — it never changes bills, payments, expenses, or customers. Same month, same ledger → same numbers.</p>`}let S=n("ownerKhataNote");S&&(S.value=l.note)}let h=n("ownerKhataMonth");h&&(h.value=i,h.addEventListener("change",()=>{i=h.value||Ft(),d()}));let c=n("ownerKhataSaveNoteBtn");c&&c.addEventListener("click",()=>{let l=n("ownerKhataNote"),E=Pe(Zt(),i,l?l.value:"");Ie(E)?(a&&a("Closing note saved for this month."),d()):a&&a("Closing note could not be saved on this device.")});let f=n("ownerKhataPrintBtn");f&&f.addEventListener("click",()=>{let l=jn(o()),E=typeof window<"u"?window.open("","_blank"):null;if(!E){a&&a("Pop-up blocked — allow pop-ups, then tap Print again.");return}E.document.write(l),E.document.close(),E.focus()});let b=n("ownerKhataCopyBtn");b&&b.addEventListener("click",async()=>{let l=zn(o());try{typeof navigator<"u"&&navigator.clipboard&&navigator.clipboard.writeText?(await navigator.clipboard.writeText(l),a&&a("Closing summary copied — paste it into WhatsApp.")):a&&a("Copy is not available on this device.")}catch{a&&a("Copy failed — try again.")}});let A=n("ownerKhataCloseBtn");A&&A.addEventListener("click",()=>e.close());let u=typeof document<"u"?document.getElementById("openOwnerKhataModalBtn"):null;return u&&u.addEventListener("click",()=>{i=Ft(),h&&(h.value=i),d(),e.showModal()}),{open(l={}){zt.test(String(l.month||""))&&(i=String(l.month)),h&&(h.value=i),d(),e.showModal()},refresh(){d()}}}export{un as a,Un as b,Vn as c,Wn as d,Yn as e,Zn as f,ee as g,aa as h,m as i,wt as j,qt as k,We as l,Ye as m,At as n,sa as o,It as p,te as q,oa as r,r as s,Kn as t,Aa as u};
