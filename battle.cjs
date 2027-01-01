// SPDX-License-Identifier: AGPL-3.0-only
// Red publishes offer terms. Blue sees only terms. Referee independently reconciles the invoice.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const run=require('./basket.cjs');
const retail=fs.existsSync('habit.js');
const date=process.env.RUN_DAY||new Date().toISOString().slice(0,10);
let seed=Number(date.replaceAll('-',''))>>>0;
const rnd=n=>{seed=(1664525*seed+1013904223)>>>0;return seed%n};
const cases=retail?['限首件、後續原價','強制搭購','湊單換免運','點數未到帳','庫存已足','最低件數','真正折扣']:['限量特價與超量費','低報主項、綁定加項','最低承作額與進場費','日後才折抵','既有材料可沿用','最低計價量','真正折扣'];
function red(type){
 const other=(30+rnd(370))*(retail?1:35),want=1+rnd(9),deal=Math.max(1,other-1-rnd(Math.ceil(other/2)));
 const p={other,want,deal,regular:other+1+rnd(other),limit:want,stock:0,min:1,gate:0,fee:0,forced:0,ship:0,free:0,later:0};
 switch(type){
 case 0:p.limit=1;p.ship=rnd(other);break;
 case 1:p.forced=1+rnd(other*2);p.fee=rnd(other);break;
 case 2:p.ship=1+rnd(other);p.free=other*want;p.gate=rnd(2*other*want);break;
 case 3:p.later=other*want;p.fee=1+rnd(other*want);break;
 case 4:p.stock=want+rnd(3);break;
 case 5:p.min=want+1+rnd(3);p.limit=p.min;break;
 }
 return p;
}
function judge(p,b){
 const need=Math.max(p.want-p.stock,0);
 let min=need*p.other,invoice=null;
 for(let n=0;n<=(need?Math.max(need,p.min):0);n++){
  if(n>0&&n<p.min)continue;
  let due=p.other*Math.max(0,need-n);
  if(n){
   let goods=p.forced;for(let i=0;i<n;i++)goods+=i<p.limit?p.deal:p.regular;
   const billed=Math.max(goods,p.gate);due+=billed+p.fee+(p.free&&billed>=p.free?0:p.ship);
  }
  min=Math.min(min,due);if(n===b.n)invoice=due;
 }
 assert.equal(b.total,min*100,JSON.stringify(p));assert.equal(invoice,min);
 assert.equal(b.other,Math.max(0,need-b.n));
 if(!need)assert.equal(b.bought,0);
}
const rows=cases.map((name,t)=>{
 let count=0,max=0,example;
 for(let j=0;j<100;j++){
  const terms=red(t),v=run(terms);judge(terms,v.best);
  assert.equal(run({...terms,later:0}).best.total,v.best.total);
  if(t===6)assert.equal(v.best.n,terms.want);
  const delta=(v.offer?.total??0)-v.best.total;
  if(delta>0)count++;
  if(delta>max){max=delta;example=terms}
 }
 return {name,count,max:max/100,example};
});
let report=['## '+(retail?'藥價透視':'工程透視')+' · '+date,'虛構壓力測試，每類 100 組。只測規則組合，比例不代表市場盛行率。','|推演|優惠實付高於最省方案的組數|最大模擬差額 (NT$)|','|---|---:|---:|',...rows.map(r=>'|'+r.name+'|'+r.count+'|'+r.max+'|')].join('\n');
console.log(report);console.log(JSON.stringify(rows));
if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report+'\n');
// Only allow-listed categories affect the additional simulation. Use synthetic amounts only.
if(fs.existsSync('signals.json')){
 const observed=new Set(JSON.parse(fs.readFileSync('signals.json','utf8')));
 const modifiers=[
  ['限量或首購',p=>{p.limit=1;p.regular+=p.other}],
  ['加購或套餐',p=>p.forced+=1+rnd(p.other)],
  ['消費門檻',p=>p.gate=p.other*p.want+rnd(p.other)],
  ['折抵或贈點',p=>{p.later+=p.other;p.fee+=rnd(p.other)}],
  ['最低數量',p=>p.min=p.want+1],
  ['另收費用',p=>p.ship+=1+rnd(p.other)],
  ['長期支出',p=>p.fee+=rnd(12)*Math.ceil(p.other/6)]
 ];
 const grouped=[];
 for(const [tag,change] of modifiers.filter(([k])=>observed.has(k))){
  let worst=0,blind=null;
  for(let i=0;i<40;i++){
   let t=rnd(6);if(t===4)t=0;
   const p=red(t);change(p);const result=run(p);judge(p,result.best);
   const more=(result.offer?.total??0)-result.best.total;
   if(more>worst){worst=more;blind={pair:cases[t],inputs:p}}
  }
  grouped.push({tag,more:worst/100,blind});
 }
 console.log('Signal variants:',JSON.stringify(grouped));
 const top=grouped.filter(r=>r.blind).sort((a,b)=>b.more-a.more).slice(0,3);
 const note=['## 條件交叉推演（'+grouped.length*40+' 組）','從公開用詞衍生假設，金額全為虛構，以最高模擬多付金額排序。',...top.map(({tag,more,blind})=>'- '+tag+' × '+blind.pair+'　NT$'+more)].join('\n');
 console.log(note);
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,note+'\n');
}
