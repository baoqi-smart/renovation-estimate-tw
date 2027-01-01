// SPDX-License-Identifier: AGPL-3.0-only
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const name='木地板｜入門',spec='實木',unit='坪',key='floor0',url='https://www.scfloors.com.tw/blog/wood-floor-cost/';
const row={check:'extra',price:920,key,unit,url,probeUrl:url,group:[key,name,unit,spec].join('|'),name,spec,notes:'僅材料'};
const page='<table><tr><th>級距</th><th>代表系列</th><th>材料售價/坪</th></tr><tr><td>入門</td><td>實木</td><td>980</td></tr></table>';
async function run({status=200,item=row,source=url,version='ok',kind='build',body=page}={}){
 const {extraProbe}=await import('./price-service/extra.mjs');
 let requested=0;const stash=new Map();
 const context={extraProbe,TextDecoder,URL,Response,AbortSignal,Request,fetch:async u=>{requested++;return new Response(body,{status,headers:{'Content-Type':'text/html'}})},caches:{default:{match:async x=>stash.get(x.url)?.clone(),put:async (x,y)=>{stash.set(x.url,y)}}}};
 const js=fs.readFileSync('price-service/worker.js','utf8').replace(/^import .*$/m,'').replace('export default {','globalThis.worker={');
 vm.runInNewContext(js,context);
 const env={LOOKUP:{limit:async()=>({success:true})},PRICES:{get:async()=>({updated:'ok',rows:[item],sources:[{url:source,ok:true}]})}};
 const call=async()=>await (await context.worker.fetch(new Request('https://test.invalid/'+kind+'/check/0?rev='+version),env,{waitUntil(){}})).json();
 const answer=await call();await call();
 return {answer,requested};
}
test('Check a known catalog row once and use short cache',async()=>{
 const {answer,requested}=await run();assert.equal(answer.price,980);assert.equal(answer.url,url);assert.equal(requested,1);
});
test('No upstream lookup on unregistered, cross-site, outdated or misrouted checks',async()=>{
 for (const option of [{item:{...row,probeUrl:'https://other.invalid'}},{source:'https://unlisted.invalid'}, {version:'old'}, {kind:'retail'}, {item:{...row,url:'https://other.invalid',probeUrl:'https://other.invalid'},source:'https://other.invalid'}]){
  const {answer,requested}=await run(option);assert.equal(answer.ok,false);assert.equal(requested,0)
 }
});
test('Source denial stops further requests and never returns an invented price',async()=>{
 for(const status of [403,429]){const {answer,requested}=await run({status});assert.equal(answer.reason,'source-'+status);assert.equal(answer.ok,false);assert.equal(requested,1)}
});
test('Inconsistent or changed scope and duplicate quotes are rejected',async()=>{
 for(const body of [page.replace('實木','塑膠'),page+page,page.replace('980','1,200～1,900'),page.replace('級距','折扣')]){
  const {answer}=await run({body});assert.equal(answer.ok,false);
 }
});
