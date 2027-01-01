const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),basket=require('./basket.cjs');
const v={other:300,deal:220,regular:500,want:1,stock:0,min:1,limit:1,forced:299,gate:0,fee:0,later:100,ship:0,free:0};
test('省 80 綁 299，實付多 219，下次券忽略',()=>{a.equal(basket(v).loss,21900);a.equal(basket(v).best.n,0)});
test('庫存充足不採購',()=>a.equal(basket({...v,stock:2}).best.total,0));
test('只取首件折扣，另兩件換店',()=>{const x=basket({...v,want:3,forced:0});a.equal(x.best.n,1);a.equal(x.best.total,82000)});
test('單件 890，兩件 1299，分辨真實需求',()=>{
 const p={...v,other:890,deal:649.5,forced:0,min:2,limit:2};
 a.equal(basket(p).loss,40900);a.equal(basket({...p,want:2}).saved,48100);
});
test('滿額後免運只算一次',()=>a.equal(basket({...v,forced:0,gate:250,free:250,ship:80}).best.total,25000));
test('網頁使用同一版本引擎',()=>a.ok(fs.readFileSync('basket.html','utf8').includes(fs.readFileSync('basket.cjs','utf8'))));
