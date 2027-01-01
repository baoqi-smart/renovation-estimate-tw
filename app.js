// SPDX-License-Identifier: AGPL-3.0-only
'use strict';
const appKey='renovation-estimate-tw-v1-';
const emptyItem=()=>({name:'',qty:'',low:'',high:''});
function blank(){return {title:'',quote:'',items:[],complete:false,ledger:[],offers:[]}}
function sample(){
  return {title:'浴室翻修',quote:200000,items:[
    {name:'磁磚材料（平方公尺）',qty:20,low:800,high:1000},
    {name:'拆除及清運（式）',qty:1,low:12000,high:16000},
    {name:'防水施工（平方公尺）',qty:12.5,low:800,high:1200}
  ],complete:false,ledger:[
    {date:'2026-12-16',description:'開工訂金',type:'paid',amount:60000},
    {date:'2026-12-18',description:'更換排水管',type:'increase',amount:8000},
    {date:'2026-12-20',description:'加裝暖風機',type:'pending',amount:12000}
  ],offers:[
    {alias:'工班 A',qty:1,price:189000,extra:5000,confirmed:true},
    {alias:'工班 B',qty:1,price:198000,extra:0,confirmed:true},
    {alias:'工班 C',qty:1,price:203000,extra:2000,confirmed:true}
  ]}
}
function entries(){
  return Array.from($('items').children,el=>{
    const [name,qty,low,high]=el.querySelectorAll('input');
    const read=field=>field.value===''?'':Number(field.value);
    return {name:name.value,qty:read(qty),low:read(low),high:read(high)}
  })
}
function capture(){
  return {title:$('title').value,quote:$('quote').value===''?'':num('quote'),items:entries(),complete:$('complete').checked,ledger:window.ledger.get(),offers:window.offers?.get()??[]}
}
function account(data){
  const sums={increase:0,decrease:0,paid:0,pending:0};
  for(const r of data.ledger??[]) sums[r.type]+=Math.round(r.amount*100);
  const {increase,decrease,pending,paid}=sums;
  const valid=numberOK(data.quote)&&Math.round(data.quote*100)/100===data.quote;
  const basis=valid?Math.round(data.quote*100)+increase-decrease:null;
  return {total:valid?basis/100:null,net:(increase-decrease)/100,paid:paid/100,pending:pending/100,balance:valid&&basis>=0?(basis-paid)/100:null}
}
function validateDraft(d){
  const ok=(val,msg)=>{if(!val)throw Error(msg)};
  ok(d&&typeof d.title==='string'&&d.title.length<=100&&typeof d.complete==='boolean','請核對案件名稱與成本狀態。');
  const scalar=x=>x===''||Number.isFinite(x);
  ok(scalar(d.quote)&&Array.isArray(d.items)&&d.items.length<=200,'原約或工項格式錯誤。');
  d.items.forEach((r,i)=>ok(r&&typeof r.name==='string'&&r.name.length<=200&&[r.qty,r.low,r.high].every(scalar),'第 '+(i+1)+' 筆工項格式錯誤。'));
  const ledgerRows=d.ledger??[];
  ok(Array.isArray(ledgerRows)&&ledgerRows.length<=500,'帳本格式錯誤。');
  let cents=0;
  for(const r of ledgerRows){
    ok(r&&['increase','decrease','pending','paid'].includes(r.type)&&typeof r.date==='string'&&/^[1-9]\d{3}-\d\d-\d\d$/.test(r.date)&&Number.isFinite(Date.parse(r.date))&&new Date(r.date).toISOString().slice(0,10)===r.date&&typeof r.description==='string'&&r.description.trim()&&r.description.length<=160&&numberOK(r.amount)&&Math.round(r.amount*100)/100===r.amount,'請核對帳本日期、類型、摘要與金額。');
    cents+=Math.round(r.amount*100);
    ok(Number.isSafeInteger(cents+1e14),'帳本金額過大。');
  }
  if(window.offers)window.offers.validate(d.offers??[]);
  else ok(Array.isArray(d.offers??[])&&!(d.offers??[]).length,'無法載入比價資料。');
  return d
}
function validateSave(d){
  validateDraft(d);
  if(!d.title.trim()&&d.quote===''&&!d.items.length&&!d.ledger?.length&&!d.offers?.length)throw Error('請先填寫案件名稱或內容。');
  if(d.quote!==''&&account(d).total===null)throw Error('原約金額請填正數，最多兩位小數。');
  if(d.complete)build({quote:account(d).total,items:d.items,complete:true});
}
function fromJSON(raw){
  const d=raw?.data??raw;
  if(!d||!Array.isArray(d.items))throw Error('找不到工料清單。');
  return {title:d.title??'匯入案件',quote:d.quote??'',items:d.items,complete:d.complete??false,ledger:d.ledger??[],offers:d.offers??[]}
}
function describe(d){
  const a=account(d);
  return [d.title.trim()||'未命名案件',(a.total===null?'原約待填':'原約 '+cash(d.quote)+' · 核定 '+cash(a.total))+' · '+(d.ledger??[]).length+' 筆帳務']
}
function addItem(item){
  const el=document.createElement('div');el.className='cost-item';
  el.innerHTML='<label>工項與單位<input maxlength="200" placeholder="例：泥作（工日）"></label><label>數量<input type="number" min="0" step="any" inputmode="decimal"></label><label>單價下限<input type="number" min="0" step="any" inputmode="decimal"></label><label>單價上限<input type="number" min="0" step="any" inputmode="decimal"></label><button type="button">移除</button><small></small>';
  el.querySelectorAll('input').forEach((field,i)=>field.value=[item.name,item.qty,item.low,item.high][i]);
  el.querySelector('button').onclick=()=>{el.remove();invalidate();change()};
  $('items').append(el);
  return el
}
function selectPage(id){
  document.querySelectorAll('.page').forEach(el=>el.hidden=el.id!==id);
  document.querySelectorAll('[data-show]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.show===id)))
}
let lastChanges='';
const approvals=rows=>JSON.stringify(rows.filter(r=>r.type==='increase'||r.type==='decrease'));
function invalidate(){$('complete').checked=false}
function loadForm(data){
  validateDraft(data);
  set('title',data.title);set('quote',data.quote);$('complete').checked=data.complete;
  $('items').replaceChildren();data.items.forEach(addItem);
  window.ledger.set(data.ledger??[]);lastChanges=approvals(data.ledger??[]);
  window.offers?.set(data.offers??[]);
  $('pasteBox').hidden=true;set('paste','');selectPage('book')
}
function beforeEdit(e){if(e.target.id==='quote'||$('items').contains(e.target))invalidate()}
function summary(data){
  const a=account(data);
  const total=a.total;
  $('adjusted').textContent=total===null?'—':cash(total);
  $('paid').textContent=cash(a.paid);$('pending').textContent=cash(a.pending);
  $('balanceLabel').textContent=a.balance<0?'已超付':'尚未支付';
  $('due').textContent=a.balance===null?'—':cash(Math.abs(a.balance));
  $('changes').textContent='核准變更淨額 '+cash(a.net);
  const fraction=total>0?a.paid/total:0;
  $('paymentBar').style.width=Math.min(100,100*fraction)+'%';
  $('statusPayment').textContent=total===null?'請填寫原約金額':total<0?'請核對追減金額':total===0?'核定總價為零':'已付 '+pct(100*fraction);
  const valid=[];
  data.items.forEach((r,i)=>{
    const status=$('items').children[i].querySelector('small');
    try{
      const x=build({quote:1,items:[r],complete:false});
      valid.push(r);status.textContent='小計 '+range(x.knownCostLow,x.knownCostHigh)
    }catch{status.textContent='請核對工項、正數數量及單價上下限'}
  });
  let html='';
  try{
    if(valid.length){
      const x=build({quote:1,items:valid,complete:false});
      html+=line('已列成本（'+valid.length+' / '+data.items.length+' 項）',range(x.knownCostLow,x.knownCostHigh))
    }
    if(data.complete){
      html+=gross(build({quote:total,items:data.items,complete:true}).scenario)
    }else html+='<p class="hint">尚未確認全部成本，暫不估算毛利。請核對運費、保護、清運、分包、管理與保固是否都已計入。</p>';
  }catch(e){html+='<p class="warn">'+safe(e.message)+'</p>'}
  $('costSummary').innerHTML=html;
}
function render(){
  const d=capture();summary(d);window.ledger.refresh(d.quote);
  const questions=[];
  const combined=d.items.map(r=>r.name).join(' ');
  const unsplit=d.items.filter(r=>/一式|套裝|整包|（式）|\(式\)/.test(r.name));
  if(unsplit.length)questions.push('請拆開 '+unsplit.map(r=>r.name).join('、')+' 的材料、數量、工資和單價。');
  if(d.items.length){
    if(!/保護|防護/.test(combined))questions.push('施工前的公共區域和既有設備保護費含在哪一項？');
    if(!/清運|運棄/.test(combined))questions.push('拆除廢料的搬運與清運是否含在總價？');
    if(/浴|衛|水廁/.test(d.title+' '+combined)&&!/試水|蓄水|閉水/.test(combined))questions.push('防水材料型號、施工層數、試水時間和漏水複驗由誰負責？');
    if(!/保固/.test(combined))questions.push('完工驗收標準、保固範圍和維修時限能否寫進報價？');
  }
  $('scopeHints').innerHTML=questions.length?'<div class="dash"><h3>簽約前可以這樣問</h3><p class="hint">依項目名稱提示，請對照原報價核實，費用可能已包含在其他項目。</p>'+questions.map(q=>'<p>・'+safe(q)+'</p>').join('')+'</div>':'';

  // The offers module invalidates confirmations when this scope changes.
  // No amounts, payments or completeness flags belong in an independent enquiry.
  const scope=d.items.filter(r=>r.name.trim()||r.qty!=='').map(r=>r.name.trim()+' × '+r.qty);
  for(const row of d.ledger)if(row.type==='increase'||row.type==='decrease')scope.push((row.type==='increase'?'追加':'追減')+row.description);
  const spec=scope.join('；');
  window.offers?.refresh({title:d.title,spec});
  // Read only after refresh: changing the scope may have cleared confirmations.
  const offers=window.offers?.get()??[];
  const a=account(d);
  const excluded=offers.filter(r=>!r.confirmed).length;
  $('negotiationBasis').textContent='比較基準為核定總價'+(a.total===null?'（待填）':' '+cash(a.total))+
    '，含核准追加與追減。待確認追加 '+cash(a.pending)+' 另列，已付款不扣除。'+
    (excluded?'尚有 '+excluded+' 份報價未確認範圍或條件，未納入計算。':'');
  const caution=offers.length&&excluded===offers.length
    ?'目前尚無已確認同範圍的報價。請核對工法、料號、數量、另計費、工期、稅金及保固，再勾選可比的報價。'
    :a.total!==null&&a.total<=0?'請先核對原約及追減金額，核定總價必須大於零。':'';
  window.negotiation?.($('negotiationRoot'),{base:a.total,offers,caution});
  $('add').disabled=d.items.length>=200
}
window.ledger.mount($('ledgerRoot'),()=>{
  const current=approvals(window.ledger.get());
  if(current!==lastChanges){invalidate();lastChanges=current}
  change()
});
if(window.offers)window.offers.mount($('offersRoot'),change);
else document.querySelector('[data-show=compare]').hidden=true;
document.querySelectorAll('[data-show]').forEach(button=>button.onclick=()=>selectPage(button.dataset.show));
$('add').onclick=()=>{if($('items').children.length>=200)return;const row=addItem(emptyItem());invalidate();change();row.querySelector('input').focus()};
$('pasteToggle').onclick=()=>{$('pasteBox').hidden=!$('pasteBox').hidden;if(!$('pasteBox').hidden)$('paste').focus()};
$('applyPaste').onclick=()=>{
  const text=str('paste'), rows=parseQuote(text);
  if(!rows.length)return notify('沒有可辨識的明細，請核對欄位及格式。');
  if(rows.length+$('items').children.length>200)return notify('工料明細最多 200 筆。');
  const ignored=text.split(/\r\n?|\n/).filter(r=>r.trim()).length-rows.length;
  rows.forEach(addItem);invalidate();change();
  if(!ignored){set('paste','');$('pasteBox').hidden=true}
  notify('已新增 '+rows.length+' 筆'+(ignored?'，略過 '+ignored+' 行。請核對，勿重貼已加入的項目。':'。'))
};
$('rfq').onclick=$('rfqAlt').onclick=()=>{
  const rows=entries();
  if(!rows.length||rows.some(r=>!goodName(r.name)||!numberOK(r.qty)))return notify('請先在工料成本填好每項工項名稱和數量。');
  if(rows.some(r=>/(?:[$＄¥￥]|新[臺台]幣|NTD|TWD|成本|價[格錢]?|預算|\d[\d,.]*\s*(?:元|萬)|\d,\d{3}|(?:^|\s)\d{4,}(?:$|\s))/i.test(r.name.normalize('NFKC'))))return notify('工項描述可能含舊價，請先移除金額再匯出。');
  if(!confirm('空白詢價單只會帶入工項描述和數量，請確認描述中沒有舊價、個資或地址。要匯出嗎？'))return;
  csv('空白詢價單.csv',[['工項與單位','數量','單價（請填）','包含範圍與排除項目','稅費與保固'],...rows.map(r=>[r.name,r.qty,'','',''])])
};
$('export').onclick=()=>{
  const data=capture();validateDraft(data);
  saveFile('工程透視-案件.json',JSON.stringify(data,null,2),'application/json')
};
boot();
