# SPDX-License-Identifier: AGPL-3.0-only
"""Run python3 -B -m unittest discover -s prices. Requires Node, no network."""
from pathlib import Path
import json
import subprocess
import unittest

import collect

SCRIPT = (Path(__file__).resolve().parents[1]/'price-service'/'extra.mjs').read_text(encoding='utf8').split('export {extraProbe};')[0]+'''
const cases = JSON.parse(require("node:fs").readFileSync(0,"utf8"));
console.log(JSON.stringify(cases.map(([page,row])=>extraProbe(page,row))));
'''


def table(*rows):
    return '<table>'+''.join('<tr>'+''.join('<td>'+s+'</td>' for s in r)+'</tr>' for r in rows)+'</table>'


class Extra(unittest.TestCase):
    def probe(self, key, page, expect, *, index=0, valid=(), invalid=()):
        row=collect.extract(key, page, 'test')[index]
        self.assertEqual(row['price'],expect)
        self.assertEqual((row['check'],row['key'],row['probeUrl']),('extra',key,collect.SOURCES[key][1]))
        cases=[(page,row)]
        expected=[expect]
        for newpage, amount in valid:
            cases.append((newpage,row))
            expected.append(amount)
        for newpage in (page+page,'<!--'+page+'-->','<script>'+page+'</script>','',*invalid):
            cases.append((newpage,row))
            expected.append(None)
        for bad in ({'check':'unknown'},{'unit':'台'},{'spec':'改款'},{'key':'fake'},{'probeUrl':'https://bad.invalid/'}):
            cases.append((page,dict(row,**bad)))
            expected.append(None)
        r=subprocess.run(['node','-e',SCRIPT],input=json.dumps(cases),text=True,capture_output=True,check=True)
        self.assertEqual(json.loads(r.stdout),expected)

    def test_waca_sale(self):
        page=('<a href="https://156booyz.waca.tw/product/detail/2681611/S816VL"><h4>INAX 全自動馬桶 SATIS S816</h4>'
              '<h6>$130,000</h6><h5 class="pt_sale js_pt_sale">$99,800</h5></a>')
        self.probe('waAuto',page,99800,valid=[(page.replace('99,800','96,000'),96000)],
                   invalid=[page.replace(a,b) for a,b in [('2681611','2781611'),('S816<','S817<'),
                            ('pt_sale ','needMember '),('99,800','99,80'),('</a>','售罄</a>'),
                            ('</a>','<h5 class="js_pt_sale">$2</h5></a>'),('js_pt_sale','list')]])

    def test_catalog_and_truncated(self):
        page=('<li class="ajax_block_product first"><a class="product-name" href="pdtdetail.php?c=100&id=23">'
              '【莊頭北】EX-4588 - 瞬熱式型電熱水器-220V - 北北基...</a>'
              '<span itemprop="price" class="product-price">$12,250</span></li>')
        self.probe('jcWater',page,12250,valid=[(page.replace('12,250','12000'),12000)],
                   invalid=[page.replace(a,b) for a,b in [('23','22'),('220V','110V'),('12,250','缺貨'),
                           ('</li>','<span itemprop="price" class="p">$2</span></li>'),('EX-4588','EX-4588A')]])

    def test_no_installation(self):
        page=('<li class="ajax_block_product first"><a class="product-name" href="pdtdetail.php?c=779&id=22">'
              '【HCG和成】蹲式馬桶-C108N-S41-無安裝服務</a><span itemprop="price" class="price">$4,840</span></li>')
        self.probe('wc17',page,4840,invalid=[page.replace('無安裝服務','含安裝服務'),page.replace('C108N','C108')])

    def test_paint_rowspan_and_range(self):
        page=table(['施工','單位','每單位價格','備註'],['水泥漆','1 坪','NT500~1,200.-','新牆'],['1 坪','NT350~850.-','舊牆'])
        self.probe('work0',page,350,index=1,invalid=[page.replace(a,b) for a,b in [
            ('350','360'),('850','860'),('350~850','350'),('舊牆','新牆'),('水泥漆','其他漆'),('1 坪','1 米')]])

    def test_paint_unit_and_scope(self):
        page=table(['施工項目','計價單位','2026 單價區間','含不含料'],['水泥漆','牆面坪','300～500','連工帶料'])
        self.probe('work7',page,300,invalid=[page.replace('牆面坪','坪'),page.replace('連工帶料','純工資')])

    def test_construction_matrix_and_embedded_notes(self):
        page=table(['房屋類型','基礎工程','含系統櫃','全案設計＋施工','工期'],['新成屋','2–3 萬／坪','4–5 萬／坪','6–8 萬／坪','7 天'],
                   ['工程項目','參考單價'],['氣密窗','每才 520 元起（不足 11 才以 11 才計）'])
        self.probe('work6',page,40000,index=1,invalid=[page.replace('4–5','3–5'),page.replace('4–5','4–6'),page.replace('含系統櫃','不含櫃')])
        self.probe('work6',page,520,index=3,invalid=[page.replace('520','510'),page.replace('11 才','9 才'),page.replace('起','')])

    def test_floor_material(self):
        page=table(['級距','代表系列','材料售價/坪'],['入門','T5 SPC','5,800–8,800 元'])
        self.probe('floor0',page,5800,invalid=[page.replace('材料售價','含工'),page.replace('T5','T7')])

    def test_floor_labor(self):
        a='材料＋基本施工 連工帶料'+table(['木地板材質','費用／坪','適合對象'],['超耐磨木地板','3,150～8,000 元','一般'])
        b='單位：元，含工帶料'+table(['地板種類','每坪','10 坪','20 坪','30 坪'],['超耐磨木地板','3,500–7,500','35,000','70,000','105,000'])
        self.probe('floor8',a,3150,invalid=[a.replace('材料＋基本施工','材料'),a.replace('費用／坪','費用／箱')])
        self.probe('floor13',b,3500,invalid=[b.replace('含工帶料','純材料'),b.replace('每坪','每箱')])

    def test_floor_dimension(self):
        page=('含工帶料的每坪價格 單片尺寸／厚度 每坪 '
              '<div><p>磨石子 SPC</p><p>610×305mm／6.5mm</p><p>$4,200</p></div>估價試算')
        self.probe('floor1',page,4200,valid=[(page.replace('4,200','4,100'),4100)],
                   invalid=[page.replace('6.5','6'),page.replace('每坪','每箱'),page.replace('4,200','4,200 ～ 4,500')])

if __name__=='__main__':
    unittest.main()
