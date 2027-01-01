#!/usr/bin/env node
'use strict';
// Local stdio only. The host launches this program, one UTF-8 message per line.
const {createInterface} = require('node:readline');
const {build} = require('./engine.js');
const product='build';
const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const object = (properties, required = Object.keys(properties)) =>
  ({type:'object', properties, required, additionalProperties:false});
const positive = description => ({type:'number', exclusiveMinimum:0, description});
const cost = description => ({type:'number', minimum:0, description});
const name = {type:'string', minLength:1, maxLength:200, pattern:'\\S', description:'使用可辨識的短名稱，省略姓名及聯絡資料。'};
const line = object({name,qty:positive('工項數量，單位請列在名稱內。'),
  low:cost('單位成本下限，新台幣。'), high:cost('單位成本上限，新台幣。')});
const annotations = {readOnlyHint:true, destructiveHint:false, idempotentHint:true, openWorldHint:false};
const tools = [
  {name:'prism_build',description:'按同一工程範圍及稅基加總分項直接成本區間。資料不足時只比較已列成本。不可將價差當作業者實際淨利。',
   inputSchema:object({quote:positive('單一合約總報價，新台幣。'),
     items:{type:'array',minItems:1,maxItems:200,items:line},
     complete:{type:'boolean',description:'全部直接成本均含且口徑一致才可填 true。有未列或待確認項目填 false。'}
   }),annotations}
];
const isObject = v => !!v && typeof v==='object' && !Array.isArray(v);
function check(v, s, path='arguments') {
  function fail(message) { throw Error(path + ' ' + message); }
  if (s.type==='object') {
    if (!isObject(v)) fail('應為物件。');
    for (const k of s.required) if (!Object.hasOwn(v,k)) fail('缺少 '+k+'。');
    for (const k of Object.keys(v)) {
      if (!Object.hasOwn(s.properties,k)) fail('有未定義的欄位。');
      check(v[k],s.properties[k],path+'.'+k);
    }
  } else if (s.type==='array') {
    if (!Array.isArray(v) || v.length<s.minItems) fail('至少需要一筆。');
    v.forEach((x,i) => check(x,s.items,path+'['+i+']'));
  } else if (s.type==='number' || s.type==='integer') {
    if (!Number.isFinite(v) || (s.type==='integer' && !Number.isSafeInteger(v))) fail(s.type==='integer'?'請輸入整數。':'請輸入數值。');
    if (v<s.minimum || v<=s.exclusiveMinimum) fail(s.minimum===0?'不可小於零。':'必須大於零。');
  } else {
    if (typeof v!==s.type || (s.pattern && !new RegExp(s.pattern).test(v))) fail('型別或內容不符。');
    if (s.enum && !s.enum.includes(v)) fail('請使用 '+s.enum.join('、')+'。');
  }
}
function calculate(tool, args) {
  check(args,tool.inputSchema);
  if (args.items.some(row=>row.low>row.high)) throw Error('工項成本下限不可高於上限。');
  return build(args);
}
let phase='new', negotiated;
function respond(id,part) { process.stdout.write(JSON.stringify({jsonrpc:'2.0',id,...part})+'\n'); }
function error(id,code,message) { respond(id,{error:{code,message}}); }
function handle(line) {
  let packet;
  try { packet=JSON.parse(line); } catch { return error(null,-32700,'無法解析 JSON。'); }
  if (!isObject(packet) || packet.jsonrpc!=='2.0' || typeof packet.method!=='string') return error(null,-32600,'請求格式不符。');
  const {id,method,params={}}=packet;
  if (id===undefined) {
    if (phase==='initializing' && method==='notifications/initialized') phase='ready';
    return;
  }
  if (typeof id!=='string' && !Number.isSafeInteger(id)) return error(null,-32600,'請求 ID 格式不符。');
  const ok=result=>respond(id,{result});
  if (!isObject(params)) return error(id,-32602,'參數應為物件。');
  if (method==='ping') return ok({});
  if (method==='initialize') {
    if (phase!=='new') return error(id,-32600,'此連線已初始化。');
    if (typeof params.protocolVersion!=='string' || !isObject(params.capabilities) || !isObject(params.clientInfo))
      return error(id,-32602,'請提供 protocolVersion、capabilities 與 clientInfo。');
    negotiated=versions.includes(params.protocolVersion)?params.protocolVersion:versions[0];
    phase='initializing';
    return ok({protocolVersion:negotiated,capabilities:{tools:{listChanged:false}},serverInfo:{name:'prism-'+product+'-local',version:'0.1.0'}});
  }
  if (phase!=='ready') return error(id,-32002,'請先完成 MCP 初始化。');
  if (method==='tools/list') return ok({tools});
  if (method!=='tools/call') return error(id,-32601,'無此方法。');
  const tool=tools.find(t=>t.name===params.name);
  if (!tool) return error(id,-32602,'無此工具。');
  try {
    const data=calculate(tool, params.arguments);
    const text=JSON.stringify(data,(_,v)=>{
      if (typeof v==='number' && !Number.isFinite(v)) throw Error('計算超出數值範圍。');
      return v;
    });
    const result={content:[{type:'text',text}],isError:false};
    if (negotiated>='2025-06-18' && isObject(data)) result.structuredContent=data;
    ok(result);
  } catch (e) { ok({isError:true,content:[{type:'text',text:e.message}]}); }
}
createInterface({input:process.stdin,crlfDelay:Infinity}).on('line',handle);
