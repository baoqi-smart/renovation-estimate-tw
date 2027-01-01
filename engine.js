'use strict';
function requireValue(v,msg){ if(!v) throw new Error(msg); }
function numberOK(x,zero=false){return Number.isFinite(x)&&x<1e12&&(zero?x>=0:x>0)}
function goodName(s){return typeof s==='string'&&s.trim().length>0&&s.length<=200}
function estimate(total,low,high){
  requireValue(numberOK(low,true)&&numberOK(high,true)&&low<=high,'請核對成本上下限，金額須小於一兆，且上限不可低於下限。');
  return {costLow:low,costHigh:high,grossLow:total-high,grossHigh:total-low,
         rateLowPct:(total-high)/total*100,rateHighPct:(total-low)/total*100,
         note:'依輸入的成本假設試算，並非業者已確認的毛利或淨利。'};
}
function build({quote,items,complete}){
  requireValue(numberOK(quote),'請輸入大於零的報價總額。');
  requireValue(typeof complete==='boolean','請標明是否已涵蓋全部成本。');
  requireValue(Array.isArray(items)&&items.length>0&&items.length<=200,'請輸入 1 至 200 筆工料或服務成本。');
  let low=0,high=0;
  const lines=items.map((r,i)=>{
    requireValue(goodName(r?.name)&&numberOK(r.qty)&&numberOK(r.low,true)&&numberOK(r.high,true)&&r.low<=r.high,'第 '+(i+1)+' 列須有名稱、正數數量與有效的單價上下限，未知成本請勿填零。');
    low+=r.qty*r.low; high+=r.qty*r.high;
    return {...r,subtotalLow:r.qty*r.low,subtotalHigh:r.qty*r.high};
  });
  requireValue(high<1e12,'請核對金額及數量，總成本須小於一兆。');
  return {quote,lines,complete,knownCostLow:low,knownCostHigh:high,scenario:complete?estimate(quote,low,high):null,
    note:complete?'依使用者的完整合約成本假設估算，非實際查帳結果。':'成本尚有缺項，僅顯示已列成本，暫不估算毛利。'};
}
if(typeof module!=='undefined')module.exports={build};
