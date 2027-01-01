'use strict';
const assert=require('node:assert/strict');
const {parseQuote}=require('./importer.js');
const tests=[
  ['磁磚 20 平方公尺 800~1000\n運送 1式 3000',[{name:'磁磚（平方公尺）',qty:20,low:800,high:1000},{name:'運送（式）',qty:1,low:3000,high:3000}]],
  ['項目\t數量\t最低\t最高\r\n門板\t2.5\t2,000\tNT$2,500',[{name:'門板',qty:2.5,low:2000,high:2500}]],
  ['防水\t2.5坪\t100\t140',[{name:'防水（坪）',qty:2.5,low:100,high:140}]],
  ['泥作 ３ 工 ６，０００～８，０００元',[{name:'泥作（工）',qty:3,low:6000,high:8000}]],
  ['運費 1式 $3,000',[{name:'運費（式）',qty:1,low:3000,high:3000}]],
  ['工程 1式 3,200-3,000',[]],['運費\t1\t1000\t',[]],['總計 1式 3000',[]],
  ['不確定 3.1坪 2,35',[]],['<img> 2工 500',[]],['=SUM(A1:A3)\t3\t100\t200',[]],
  ['工程\t1\t-2\t3',[]],['磁磚 10平方公尺 800 8000',[]],['工程 0批 23',[]],
  ['a'.repeat(210)+' 1式 30',[]],['a 1式 30\n'.repeat(201),[]],[null,[]],['',[]]
];
for(const [s,expected] of tests) assert.deepEqual(parseQuote(s),expected,String(s).slice(0,100));
console.log('parseQuote PASS',tests.length);
