// SPDX-License-Identifier: AGPL-3.0-only
'use strict';
// 直接執行產品程式。最小 DOM 只代替輸入、事件與畫面文字，沒有自己的計價引擎。
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {build}=require('./engine.js');
const src=name=>fs.readFileSync(path.join(__dirname,name),'utf8');

class Element {
  constructor(html=''){
    this.innerHTML=html; this.value='';this.checked=false;this.textContent='';
    this.children=[];this.refs=new Map();this.dataset={};this.classList={toggle(){}};
  }
  get value(){return this.v}
  set value(v){this.v=String(v)}
  cloneNode(){return new Element(this.innerHTML)}
  replaceChildren(...c){this.children=c}
  append(...c){this.children.push(...c)}
  add(child){this.append(child)}
  setAttribute(){}
  addEventListener(){}
  click(){this.onclick?.()}
  focus(){}
  remove(){}
  querySelector(q){
    if(!this.refs.has(q))this.refs.set(q,new Element());
    return this.refs.get(q);
  }
  querySelectorAll(q){
    assert.equal(q,'input');
    return this.inputs??=[...this.innerHTML.matchAll(/<input\b[^>]*>/g)].map(m=>
      Object.assign(new Element(),{type:m[0].includes('checkbox')?'checkbox':'text'}));
  }
}
function page(name){
  const html=src(name),isPage=name.endsWith('.html');
  const ids=Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(m=>[m[1],new Element()]));
  if(ids.tpl)ids.tpl.content={firstElementChild:new Element(html.match(/<template id="tpl">([\s\S]+?)<\/template>/)[1])};
  const win={addEventListener(){},print(){}};
  const document={getElementById:k=>ids[k],createElement:()=>new Element(),querySelectorAll:()=>[]};
  const ctx={window:win,document,confirm:()=>true,localStorage:{getItem:()=>null},
    Option:class{constructor(label,value){this.value=value}},Blob,setTimeout(){},
    URL:{createObjectURL(blob){ctx.blob=blob;return 'local'}}};
  const script=isPage?html.match(/<script>([\s\S]+?)<\/script>/)[1]:html;
  vm.runInNewContext(script,ctx,{filename:name});
  return {ids,win,ctx};
}
function edit(row,index,value){
  const target=index==='plan'?row.querySelector('select'):row.querySelectorAll('input')[index];
  if(typeof value==='boolean')target.checked=value;else target.value=value;
  row.oninput({target});
}
function input(id,value){id.value=value;id.oninput()}
function quote(alias,price,extra=0,confirmed=true){return {alias,qty:1,price,extra,confirmed}}

test('01 工班只列磁磚，未含泥作、防護與保固，不能把工料差說成淨利',()=>{
  const job={quote:110000,items:[{name:'磁磚',qty:20,low:700,high:900}],complete:false};
  const r=build(job);
  assert.equal(r.knownCostLow,14000);assert.equal(r.scenario,null);
  assert.throws(()=>build({...job,complete:'true'}));
  assert.match(r.note,/缺項/);
});

test('02 前後兩版比價範圍不同，原確認資格須失效，報價線索仍保存',()=>{
  const {offers}=page('offers.js').win;
  const rows=[quote('甲',110000,5000),quote('乙',100000,0,false)];
  offers.set(rows);offers.refresh({title:'浴室',spec:'地磚 12 平方公尺'});
  assert.equal(offers.get()[0].confirmed,true);
  offers.refresh({title:'浴室',spec:'地磚 15 平方公尺'});
  assert.equal(offers.get().length,2);
  assert.ok(offers.get().every(r=>!r.confirmed));
  assert.equal(offers.get()[1].price,100000);
  assert.equal(rows[0].confirmed,true);
});

test('03 含糊的另計費、負費用、乘數和文字確認均不能冒充同範圍全案',()=>{
  const {offers}=page('offers.js').win;
  offers.set([quote('乙',80000,8500)]);
  for(const delta of [{extra:''},{extra:-9000},{price:0},{qty:2},{confirmed:'false'}]){
    assert.throws(()=>offers.set([{...quote('甲',79000),...delta}]));
    assert.equal(offers.get()[0].price,80000);
  }
});

test('04 待簽追加不抬高應付金額，超付正確列示，無效交易不洗掉舊帳',()=>{
  const {ledger}=page('ledger.js').win,host=new Element();
  ledger.mount(host,()=>{});
  const entries=[['increase',8000],['decrease',3000],['paid',210000],['pending',12000]]
    .map(([type,amount])=>({type,amount,date:'2026-12-18',description:'浴室工程'}));
  ledger.set(entries);ledger.refresh(200000);
  const value=k=>host.children[0].querySelector('[data-total='+k+']').textContent;
  assert.equal(value('updated'),'205,000');assert.equal(value('pending'),'12,000');
  assert.equal(value('label'),'已超付');assert.equal(value('balance'),'5,000');
  for(const x of [{date:'2026-02-29'},{amount:-1},{amount:0.001},{type:'未知'}]){
    assert.throws(()=>ledger.set([{...entries[0],...x}]));
    assert.equal(ledger.get().length,4);
  }
});

test('05 成品製造地不代表原料來源，排除地區低價只能作議價參考',()=>{
  const {ids:d}=page('origin.html');
  assert.equal(d.status.textContent,'含排除來源');
  assert.equal(d.evidence.textContent,'2 / 3 筆');
  assert.equal(d.refSum.textContent,'NT$14,000');
  assert.equal(d.gap.textContent,'NT$4,000');
  assert.match(d.benchmark.textContent,/排除.*僅供議價/);
  assert.match(d.ask.value,/尚未證實同規格或可供貨/);
  const region=d.places.children[0].children[0];region.value='allow';region.onchange();
  assert.equal(d.status.textContent,'資料尚待確認');
  const glaze=d.parts.children[2];
  glaze.querySelector('select').value='2';
  const [,lot,doc]=glaze.querySelectorAll('input');lot.value='GL-1';doc.value='證明 3';
  d.parts.oninput();
  for(const k of ['inspection','full','disclosure']){d[k].checked=true;d[k].onchange()}
  assert.equal(d.status.textContent,'已填妥核對項目');
  assert.match(d.detail.textContent,/未驗證/);
  lot.value='';d.parts.oninput();
  assert.equal(d.inspection.checked,false);assert.equal(d.status.textContent,'資料尚待確認');
});

test('06 換料折讓只算一次，低價參考變動不改淨變更，缺款與超扣回不能結算',()=>{
  const {ids:d}=page('origin.html');
  assert.equal(d.net.textContent,'擬減少 NT$4,500');
  input(d.ref,1);assert.equal(d.net.textContent,'擬減少 NT$4,500');
  input(d.credit,20000);assert.equal(d.net.textContent,'擬減少 NT$500');
  assert.match(d.creditNote.textContent,/4,000/);
  input(d.credit,25000);assert.equal(d.net.textContent,'待補金額');
  input(d.credit,24000);input(d.rebate,'');assert.equal(d.net.textContent,'待補金額');
  input(d.rebate,21000);assert.equal(d.net.textContent,'待補金額');
  input(d.rebate,0);assert.equal(d.net.textContent,'擬減少 NT$4,000');
});

test('07 少做 5 平方公尺與追加單價超約各自列示，取消不能重複減掉鎖價差',()=>{
  const {ids:d}=page('quantities.html');
  assert.equal(d.over.textContent,'NT$5,500');assert.equal(d.gap.textContent,'NT$2,000');
  assert.equal(d.pending.textContent,'NT$6,800');assert.equal(d.signed.textContent,'NT$3,000');
  assert.match(d.plan.textContent,/擬取消 NT\$6,800.*延後支出 NT\$0/);
  assert.match(d.plan.textContent,/NT\$6,800 → NT\$0/);
  edit(d.rows.children[0],3,'38');
  assert.equal(d.over.textContent,'NT$0');assert.match(d.summary.textContent,/3,300/);
  assert.equal(d.pending.textContent,'NT$6,800');
});

test('08 延後與取消分欄，已簽項目和已簽金額不因選擇延期而消失',()=>{
  const {ids:d}=page('quantities.html');
  const [first,second]=d.rows.children;
  edit(first,'plan','later');edit(second,'plan','skip');
  assert.match(d.plan.textContent,/擬取消 NT\$0.*延後支出 NT\$6,800/);
  assert.equal(d.signed.textContent,'NT$3,000');
  assert.match(d.terms.value,/擬延後/);
  edit(first,11,true);assert.equal(d.signed.textContent,'NT$9,800');
  assert.match(d.plan.textContent,/擬取消 NT\$0.*延後支出 NT\$0/);
  edit(first,8,'2200');
  assert.equal(d.signed.textContent,'NT$3,000');assert.equal(d.pending.textContent,'NT$8,800');
  assert.equal(d.gap.textContent,'NT$4,000');
});

test('09 未簽鎖價不能套用，缺少請求價不等於免費，金額依分計算',()=>{
  const {ids:d}=page('quantities.html'),first=d.rows.children[0];
  edit(first,5,'1000');assert.match(first.querySelector('.result').textContent,/單價差待核/);
  edit(first,8,'');assert.equal(d.pending.textContent,'待補');
  assert.match(d.plan.textContent,/待補 → 待補/);
  edit(first,7,'0.5');edit(first,8,'0.03');edit(first,5,'0.01');edit(first,10,true);
  assert.equal(d.pending.textContent,'NT$0.02');assert.equal(d.gap.textContent,'NT$0.01');
  for(const invalid of ['-1','3.0123','100000','1e4']){
    edit(first,7,invalid);assert.equal(d.pending.textContent,'待補');
  }
});

test('10 手改附件不應被新金額覆蓋，JSON 進度可還原且拒絕未知取捨值',async()=>{
  const {ids:d,ctx}=page('quantities.html');
  input(d.terms,'雙方另議附件');edit(d.rows.children[0],8,'2200');
  assert.equal(d.terms.value,'雙方另議附件');assert.ok(d.note.textContent);
  d.save.click();const saved=ctx.blob;d.blank.click();
  const restore=async f=>{d.file.files=[f];await d.file.onchange()};
  await restore(saved);assert.equal(d.pending.textContent,'NT$8,800');
  d.print.click();assert.equal(d.paper.textContent,'雙方另議附件');
  const bad=JSON.parse(await saved.text());bad.rows[0][12]='unknown';
  await restore(new Blob([JSON.stringify(bad)]));assert.match(d.msg.textContent,/有誤/);
  assert.equal(d.pending.textContent,'NT$8,800');
  bad.rows.forEach(r=>r.pop());
  await restore(new Blob([JSON.stringify(bad)]));assert.match(d.plan.textContent,/8,800 → NT\$8,800/);
});

test('11 一張舊成交卡不是現價，多次匯入不增樣本，地區與單位須相同',()=>{
  const {ids:d}=page('market.html');
  const card={v:1,app:'build',item:'浴室磁磚',terms:'工料及清運含稅',region:'北部',unit:'平方公尺',qty:15,date:'2020-07-20',paid:45000,source:'self'};
  const load=r=>{d.json.value=JSON.stringify(r);d.load.click()};
  load(card);assert.equal(d.low.textContent,'NT$45,000');
  assert.equal(d.recent.textContent,'—');
  input(d.now,90000);assert.match(d.message.value,/過去實付.*不一定還有/);
  load({...card,source:'noted'});assert.match(d.status.textContent,/未重複/);
  assert.match(d.count.textContent,/1 筆/);
  input(d.region,'南部');assert.equal(d.low.textContent,'—');
  input(d.region,'北部');input(d.unit,'坪');assert.equal(d.low.textContent,'—');
  load({...card,date:'2020-02-31'});assert.match(d.status.textContent,/請核對/);
  load({...card,phone:'不收額外欄位'});assert.match(d.status.textContent,/欄位不符/);
});
