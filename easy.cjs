// SPDX-License-Identifier: AGPL-3.0-only
// Run with "node easy.cjs" when standalone tool pages change. No runtime dependencies.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const exclude = new Set(['index.html', 'form.html', 'shell.html', 'live.html']);
const block = /<!--baoqi-reader:start-->[\s\S]*?<!--baoqi-reader:end-->/g;
const wrap = s => '<!--baoqi-reader:start-->' + s + '<!--baoqi-reader:end-->';
const style = wrap(`<style data-baoqi-reader>
@media screen {
  body header {flex-wrap:wrap;gap:10px;height:auto;padding-block:12px}
  header>nav {flex-wrap:wrap}
  header>a[href="./index.html"]:not(.brand),header>nav>a[href="./index.html"],header+div>a[href="index.html"]:first-child{display:none}
  #readerTools {display:flex;gap:9px;align-items:center;flex-wrap:wrap;margin-left:auto;color:var(--deep,var(--ink,var(--blue,#1d3449)))}
  #readerTools a,#readerTools button {display:inline-flex;align-items:center;justify-content:center;min-height:48px;border:1px solid #9dafa9;background:white;color:inherit;border-radius:12px;gap:6px;font:650 1.08rem/1.4 system-ui,"PingFang TC","Microsoft JhengHei",sans-serif;text-decoration:none;padding:8px 13px}
  #readerTools a:hover,#readerTools button:hover{border-color:currentColor}
  #readerTools button[aria-pressed=true]{background:var(--deep,var(--ink,var(--blue,#1d3449)));color:white}
  #readerTools button[aria-pressed=true]::before{content:"✓"}
  #readerTools svg{flex-shrink:0}
  body :is(a,summary,button,select,input,textarea):focus-visible{outline:3px solid #16455b;outline-offset:3px;box-shadow:0 0 0 3px white}
  html.big-type{font-size:125%}
  html.big-type body {font-size:1rem;line-height:1.65;overflow-wrap:anywhere}
  html.big-type body :is(p,span,a,small,label,legend,li,dt,dd,th,td,summary,footer,.badge,.hint,.pill,.error,.muted,.check,.box,.sub,.note,.warn,.intro p,.sample,.label,.msg,.tag,.help,.meta,.status,.row,.line,.caption,.unit,.info,.desc,.soft,.switchTop,.kicker,.terms,.action,.tips,.tip,.fine) {font-size:1rem!important;line-height:1.6}
  html.big-type body h1{font-size:1.65rem;line-height:1.35}
  html.big-type body :is(h2,h3){font-size:1.2rem;line-height:1.4}
  html.big-type body .brand{font-size:1.12rem!important}
  html.big-type body :is(input:not([type=checkbox]):not([type=radio]),textarea,button,select) {font-size:1rem!important;line-height:1.5;min-width:0;max-width:100%;min-height:50px}
  html.big-type body :is(button,nav a,summary){white-space:normal;overflow-wrap:anywhere;min-height:48px}
  html.big-type body :is(input[type=checkbox],input[type=radio]){width:24px;height:24px;flex-shrink:0}
  html.big-type body :is(.pair,.row,.fields,.fields label,.field,.check,.controls,.actions,.panel,.tile,article,section,fieldset,nav,.layout>*,.grid>*){min-width:0}
  html.big-type body :is(.row,.tabs,.actions,.buttons,nav){flex-wrap:wrap}
  html.big-type body :is(.check,label:has(input[type=checkbox])) {min-height:46px}
  html.big-type body :is(aside,.sticky,.result){position:static}
}
@media screen and (max-width:650px){
  body header{gap:8px}
  #readerTools{gap:7px}
  #readerTools a,#readerTools button{padding-inline:9px;font-size:1rem}
  header>nav {order:2;flex:1 1 100%;justify-content:flex-end}
  html.big-type body :is(.fields,.pair,.grid,.triple,.stats,.split,.criteria,.controls,.editOffer,.cols,.inputs,.plan,.review,.actions-grid,.two,.numbers,.twoCol,.facts,.stats-row,.form-grid,.cost-fields,.item-grid,.formGrid,.formRow,.inputGrid,#places,#otherShops .controls,#otherShops .editOffer){grid-template-columns:minmax(0,1fr)!important}
  html.big-type body :is(.fields,.pair,.grid,.triple,.stats,.split,.criteria,.controls,.editOffer,.plan)>*{grid-column:auto!important}
  html.big-type body :is(.tabs,nav) button{flex:1 1 7em}
}
@media screen and (max-width:395px){
  #readerTools svg{display:none}
  html.big-type #readerTools{margin-left:0}
}
@media print{#readerTools{display:none!important}}
</style>`);
const controls = wrap(`<div role="group" aria-label="導覽與閱讀" id="readerTools">
<a href="./index.html"><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12H4m7-7-7 7 7 7"/></svg>回首頁</a>
<button id="largeType" type="button" aria-label="大字模式" aria-pressed="false">大字</button>
</div><script data-baoqi-reader>
(() => {
  const key = 'baoqi:largeType', root = document.documentElement, button = document.getElementById('largeType');
  function set(value) {
    root.classList.toggle('big-type',value);
    button.setAttribute('aria-pressed',String(value));
  }
  function restore(){try {set(localStorage.getItem(key)==='1')} catch { /* Session-only mode */ }}
  restore();
  button.addEventListener('click',() => {
    const value=!root.classList.contains('big-type');
    set(value);
    try {localStorage.setItem(key,value?'1':'0')} catch { /* Session-only mode */ }
  });
  window.addEventListener('storage',e=>{if(e.key===key)set(e.newValue==='1')});
  window.addEventListener('pageshow',e=>{if(e.persisted)restore()});
})();
</script>`);

function inject(source,name){
  const page=source.replace(block,'');
  if(!page.includes('</header>')||!page.includes('</style>')||/\bid="(?:largeType|readerTools)"/.test(page))
    throw new Error('Inspect header and toolbar compatibility before injecting '+name);
  const csp=page.match(/<meta[^>]*http-equiv=["']Content-Security-Policy["'][^>]*>/i)?.[0];
  if(csp && (!/style-src\s+'unsafe-inline'/.test(csp)||!/script-src\s+'unsafe-inline'/.test(csp)))
    throw new Error('Keep the CSP intact and review '+name+' before adding embedded reader controls');
  return page.replace('</style>',()=>'</style>'+style).replace('</header>',()=>controls+'</header>');
}
let count=0;
for (const name of fs.readdirSync(__dirname)) {
  if (!name.endsWith('.html')||exclude.has(name)) continue;
  const file=path.join(__dirname,name);
  if (!fs.lstatSync(file).isFile()) continue;
  const source=fs.readFileSync(file,'utf8');
  const out=inject(source,name);
  if (inject(out,name)!==out) throw new Error('Reader injection did not converge for '+name);
  if (source!==out) {fs.writeFileSync(file,out);count++;}
}
console.log('Updated reader controls on '+count+' pages.');
