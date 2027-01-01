// SPDX-License-Identifier: AGPL-3.0-only
(function () {
  'use strict';
  const c = n=>Math.round(n*100);
  const valid = n=>Number.isFinite(n)&&n>=0&&n<1e12&&c(n)/100===n;
  const money = n=>'NT$'+(n/100).toLocaleString('zh-TW',{maximumFractionDigits:2});
  function element(parent,tag,label,classes) {
    const x=document.createElement(tag);
    if(classes)x.className=classes;
    if(label!==undefined)x.textContent=label;
    parent.appendChild(x);return x;
  }
  function pair(parent,label,value) {
    const row=element(parent,'div','','line row');
    element(row,'span',label);
    element(row,'strong',value);
  }
  function compare(input,qty,confirmed=true) {
    const sources=new Map();
    if(!Array.isArray(input))return [];
    for(const row of input){
      if(!row||row.confirmed!==confirmed||typeof row.alias!=='string'||!row.alias.trim()||
        !valid(row.price)||row.price===0||!valid(row.extra))continue;
      if(row.qty!==1)continue;
      const total=c(row.price)+c(row.extra);
      if(!Number.isSafeInteger(total)||total<=0)continue;
      const key=row.alias.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
      if(!sources.has(key)||sources.get(key)>total)sources.set(key,total);
    }
    return Array.from(sources.values()).sort((a,b)=>a-b);
  }
  function script(parent,text) {
    const lab=element(parent,'label','向廠商詢問','spaced');
    const box=element(lab,'textarea');box.rows=4;box.value=text;
    const row=element(parent,'div','','actions spaced noprint');
    const copy=element(row,'button','複製文字','compact');
    copy.type='button';
    const status=element(row,'small','');status.setAttribute('role','status');
    box.oninput=()=>{status.textContent='';};
    copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(box.value);status.textContent='已複製，請核對後自行傳送。';}
      catch{box.focus();box.select();status.textContent='已選取，請手動複製。';}
    };
  }
  window.negotiation=function negotiation(el,ctx={}) {
    if(!el)return;
    const parent=document.createElement('div');parent.setAttribute('data-ignore','');
    el.replaceChildren(parent);
    const caution=typeof ctx.caution==='string'?ctx.caution.trim():'';
    const q=1;
    if(Number.isSafeInteger(q)&&q>0&&q<1e8){
      const low=compare(ctx.offers,q,false)[0],sure=compare(ctx.offers,q)[0];
      if(low!==undefined){
        const cap=Math.min(low,sure??Infinity,valid(ctx.base)&&ctx.base>0?c(ctx.base):Infinity);
        const lead=element(parent,'div','','tile');
        element(lead,'strong','待核最低線索 '+money(low));
        element(lead,'p','可拿來開價。規格、費用或有效性未確認，不代表現貨成交價。');
        script(lead,'您好，維持原工法、用料、產地與保固，僅做必要工項，我的目標是含所有費用 '+money(cap)+' 以內。能否按這個條件報價？超過就先不下單。');
      }
    }
    if(caution){
      const warning=element(parent,'div','','error');
      element(warning,'strong','先詢價，範圍未確認先不簽');
      element(warning,'p',caution).style.overflowWrap='anywhere';
      script(parent,'您好，想先確認這份報價涵蓋的工項。請補列材料型號、數量、工法、未含項目、稅金和保固範圍，再提供包含必要費用的總額。謝謝。');
      return;
    }
    const qty=1;
    if(!valid(ctx.base)||ctx.base===0||!Number.isSafeInteger(qty)||qty<=0||qty>=1e8){
      element(parent,'p','請先填寫全案報價。金額最多兩位小數。','hint');return;
    }
    const base=c(ctx.base),totals=compare(ctx.offers,qty),n=totals.length;
    element(parent,'p','只採計已確認同範圍、含必要另計費用的全案報價。請核對報價仍有效，每家用不同代稱，同名取最低額。','hint');
    if(!n){
      element(parent,'p','尚無可比的獨立報價，先詢問分項費用及折讓條件。','spaced');
      script(parent,'您好，能否將材料、人工、運送及清運分開列價？在不改工法、材料規格和保固的前提下，還有哪些費用能調整？請提供含稅總額，謝謝。');
      return;
    }
    const best=totals[0],gap=base-best;
    const mid=Math.floor(n/2);
    const median=n%2?totals[mid]:totals[mid-1]+Math.round((totals[mid]-totals[mid-1])/2);
    pair(parent,'最低可比總額（'+n+' 家）',money(best));
    if(n>1)pair(parent,'中位數（僅供統計）',money(median));
    let ask;
    if(gap>0){
      const pct=100*gap/base;
      pair(parent,'可爭取的價差',money(gap)+'（'+(pct<0.01?'低於 0.01':pct.toLocaleString('zh-TW',{maximumFractionDigits:2}))+'%）');
      element(parent,'p','請對方比照 '+money(best)+'。這是同範圍的議價上限。若對方不接受，簽約前可以換廠商或先不簽，材料、工法與保固都要保留。','spaced');
      ask='您好，相同施工範圍下，能否將包含必要費用的總價調整為 '+money(best)+'？希望保留原有材料、工法及保固。若有差異，麻煩列明項目和金額，謝謝。';
    }else{
      element(parent,'p',gap===0?'目前與最低可比價相同。':'目前已比最低可比價低 '+money(-gap)+'。','spaced');
      element(parent,'p','目前沒有更低報價支持進一步折讓，可優先核對驗收、保固與追加計價方式。','hint');
      ask='您好，請協助確認此總價內的工料範圍、驗收條件、保固期限與追加減計價方式。謝謝。';
    }
    element(parent,'p','條件不合適，就先不簽。已簽約者請依契約辦理變更。','hint');
    element(parent,'p','價差依輸入的報價試算，無法據此認定業者毛利或保證折讓。','hint');
    script(parent,ask);
  };
})();

