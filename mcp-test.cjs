'use strict';
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const path=require('node:path');
const engine = require('./engine.js');
const kind='build';
const tool='prism_'+kind;
const sample={quote:198000,items:[{name:'全案',qty:1,low:113000,high:133000}],complete:true};
const invalid={...sample,complete:'yes'};
function test(version) {
  const rpc=(id,method,params)=>JSON.stringify({jsonrpc:'2.0',method,id,params});
  const call=(id,args,name=tool)=>rpc(id,'tools/call',{name,arguments:args});
  const input=[
    rpc(0,'tools/list'),
    rpc(1,'initialize',{protocolVersion:version,capabilities:{},clientInfo:{name:'test',version:'1.0'}}),
    rpc(undefined,'notifications/initialized'),rpc(2,'ping'),rpc(3,'tools/list'),
    call(4,sample),call(5,invalid),call(6,{...sample,extra:1}),
    call(7,sample,'unknown_tool'),'{',call(8,sample)
  ].join('\n')+'\n';
  const child=spawnSync(process.execPath,[path.join(__dirname,'server.cjs')],{input,encoding:'utf8',timeout:10000});
  assert.equal(child.status,0,child.stderr);
  const records=child.stdout.trim().split('\n').map(s=>JSON.parse(s));
  assert.equal(records.length,10);
  assert.equal(records[0].error.code,-32002);
  assert.equal(records[1].result.protocolVersion,version);
  assert.equal(records[1].result.serverInfo.name,'prism-'+kind+'-local');
  assert.deepEqual(records[2].result,{});
  assert.deepEqual(records[3].result.tools.map(t=>t.name),[tool]);
  assert.equal(records[4].result.isError,false,records[4].result.content[0].text);
  const expected=JSON.parse(JSON.stringify(engine[kind](sample)));
  assert.deepEqual(JSON.parse(records[4].result.content[0].text),expected);
  if(version>='2025-06-18') assert.deepEqual(records[4].result.structuredContent,expected);
  else assert.ok(!('structuredContent' in records[4].result));
  assert.equal(records[5].result.isError,true);
  assert.equal(records[6].result.isError,true);
  assert.equal(records[7].error.code,-32602);
  assert.equal(records[8].error.code,-32700);
  assert.deepEqual(records[9].result,records[4].result);
  console.log(tool,version,'PASS');
}
for (const v of ['2025-11-25','2025-06-18','2025-03-26','2024-11-05']) test(v);
