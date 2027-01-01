// SPDX-License-Identifier: AGPL-3.0-only
'use strict';
// 在本檔所在目錄執行 node --test negotiate-test.cjs，不需 npm 或網路。
// 使用最小 DOM 與剪貼簿替身執行實際 negotiate.js。只測規則與輸出，不涵蓋瀏覽器排版或權限。
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const path=require('node:path');
const fs=require('node:fs');
const src=fs.readFileSync(path.join(__dirname,'negotiate.js'),'utf8');
class FakeElement {
  constructor(tag){this.tag=tag;this.children=[];this.style={};this.attributes={};this.textContent='';}
  appendChild(child){this.children.push(child);}
  replaceChildren(...children){this.children=children;}
  setAttribute(k,v){this.attributes[k]=v;}
  select(){this.selected=true;}
  focus(){this.focused=true;}
  flatten(){return [this,...this.children.flatMap(c=>c.flatten())];}
}
function client(clipboard={}){
  const window={}, root=new FakeElement('div');
  vm.runInNewContext(src,{window,document:{createElement:tag=>new FakeElement(tag)},navigator:{clipboard}},{filename:'negotiate.js'});
  return (offers,opts={})=>{
    window.negotiation(root,{base:1600,offers,...opts});
    const nodes=root.flatten();
    const find=tag=>nodes.find(x=>x.tag===tag);
    const pairs=nodes.filter(x=>x.className==='line row').map(x=>x.children.map(child=>child.textContent));
    return {text:nodes.map(x=>x.textContent).join(' '),pairs,box:find('textarea'),button:find('button'),status:find('small')};
  };
}
const offer=(alias,price,extra=0,qty=1)=>({alias,price,extra,qty,confirmed:true});
const best=offer('甲方',1000,50);
const backup=offer('乙方',1200);

test('全案報價加上另計費用，依總額排序，以原價為分母',()=>{
  const r=client()([backup,best]);
  assert.deepEqual(r.pairs,[['最低可比總額（2 家）','NT$1,050'],['中位數（僅供統計）','NT$1,125'],['可爭取的價差','NT$550（34.38%）']]);
  assert.doesNotMatch(r.text,/中位數.*再談|可用中位數|退讓到/);
  assert.match(r.text,/先不買|先不簽/);
  assert.match(r.box.value,/NT\$1,050/);
  assert.doesNotMatch(r.box.value,/甲方|乙方|NT\$1,125|NT\$1,600/);
  assert.match(r.text,/無法據此認定業者毛利/);
});
test('確認後的另計費用能改變最低報價來源',()=>{
  const r=client()([offer('甲',900,400),backup]);
  assert.equal(r.pairs[0][1],'NT$1,200');
  assert.equal(r.pairs[1][1],'NT$1,250');
});
test('同代稱正規化去重，取同來源最低價，奇數筆取中央值',()=>{
  const rows=[offer(' Shop A ',1500),offer('Ｓｈｏｐ  ａ',900),offer('shop a',1000),backup,offer('丙',1350)];
  const r=client()(rows);
  assert.deepEqual(r.pairs.slice(0,2),[['最低可比總額（3 家）','NT$900'],['中位數（僅供統計）','NT$1,200']]);
});
test('未確認和不合規報價不列入已核最低金額',()=>{
  const cheap=offer('未驗證',1);
  const r=client()([best,{...cheap,confirmed:false},{...cheap,confirmed:'true'},{...cheap,confirmed:1},
    offer('  ',1),offer('負數',-1),offer('零',0),offer('字串','1'),offer('超出精度',0.123),offer('缺費',20,-1),
    offer('錯誤',NaN),offer('零數',2,0,0),null]);
  assert.deepEqual(r.pairs,[['最低可比總額（1 家）','NT$1,050'],['可爭取的價差','NT$550（34.38%）']]);
});
test('只納入以全案一式填寫的報價，拒絕分項數量',()=>{
  const r=client()([offer('分項',30,10,2),offer('比例',25,10,0.5),best]);
  assert.deepEqual(r.pairs[0],['最低可比總額（1 家）','NT$1,050']);
});
test('沒有可比報價時只提供中立詢問，舊的金額不能留在畫面上',()=>{
  const draw=client();
  draw([best]);
  for(const offers of [null,undefined,[],{}]){
    const r=draw(offers);
    assert.deepEqual(r.pairs,[]);
    assert.match(r.text,/尚無可比/);
    assert.match(r.box.value,/分開列價/);
    assert.doesNotMatch(r.box.value,/NT\$|比照/);
  }
});
test('疑慮優先，清空議價金額並改為補列範圍文字',()=>{
  const draw=client();draw([best]);
  const r=draw([best],{caution:'  待釐清事項  '});
  assert.equal(r.pairs.length,0);
  assert.match(r.text,/待釐清事項/);
  assert.match(r.box.value,/補列材料型號/);
  assert.doesNotMatch(r.box.value,/NT\$|比照/);
  assert.ok(draw([best],{caution:'   '}).pairs.length>0);
});
test('原價已是最低或同價時不建議要求虛構折扣',()=>{
  for(const base of [1000,1050]){
    const r=client()([best],{base});
    assert.match(r.text,base===1000?/低 NT\$50/:/最低可比價相同/);
    assert.doesNotMatch(r.text,/可爭取的價差/);
    assert.doesNotMatch(r.box.value,/NT\$/);
  }
});
test('中位數與最低價相等或高於原價時不提出虛假的第二開價',()=>{
  for(const v of [1050,2500]){
    const r=client()([best,offer('乙',v)]);
    assert.doesNotMatch(r.text,/可用中位數/);
  }
});
test('保留分幣精度，極小差額不誤顯示為零',()=>{
  const r=client()([offer('甲',1599.99),offer('乙',1600)]);
  assert.deepEqual(r.pairs[1],['中位數（僅供統計）','NT$1,600']);
  assert.deepEqual(r.pairs[2],['可爭取的價差','NT$0.01（低於 0.01%）']);
});
test('原價不明、無效或精度不符時不能報出議價金額',()=>{
  for(const base of [0,-1,NaN,Infinity,'1600',1e12,0.001,null]){
    const r=client()([best],{base});
    assert.deepEqual(r.pairs,[]);
    assert.equal(r.box,undefined);
  }
});
test('只在使用者點擊後複製修改過的草稿，不儲存或傳送',async()=>{
  const writes=[];
  const r=client({writeText:async s=>writes.push(s)})([best]);
  assert.equal(writes.length,0);
  r.box.value='已改寫的詢問';await r.button.onclick();
  assert.deepEqual(writes,['已改寫的詢問']);
  assert.match(r.status.textContent,/已複製/);
  r.box.oninput();assert.equal(r.status.textContent,'');
});
test('無剪貼簿權限時改為選取文字',async()=>{
  const r=client({writeText:async()=>{throw Error('denied');}})([best]);
  await r.button.onclick();
  assert.ok(r.box.focused&&r.box.selected);
  assert.match(r.status.textContent,/手動複製/);
});


test('待核低價可以開價，不能偽裝成已核到手金額或提高出價',()=>{
 const probe=client()([{...best,price:600,extra:0,confirmed:false}]);
 assert.match(probe.text,/待核最低線索/);assert.match(probe.box.value,/NT[$]600/);
 assert.equal(probe.pairs.length,0);
 const mixed=client()([best,{...backup,confirmed:false,price:1599}]);
 assert.match(mixed.box.value,/1,050/);assert.doesNotMatch(mixed.box.value,/1,599/);
});
