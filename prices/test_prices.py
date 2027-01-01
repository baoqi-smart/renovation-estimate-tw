# SPDX-License-Identifier: AGPL-3.0-only
"""Run python3 -m unittest discover -s prices. No live network."""
import json
import unittest
from unittest.mock import patch
import collect as c


def product(price, availability='InStock', currency='TWD', name='CW288SGUR'):
    data={'@graph':[{'@type':'Product','name':name,'offers':[{
        '@type':'Offer','price':price,'priceCurrency':currency,'availability':availability,
        'priceSpecification':[{'price':80000,'priceType':'ListPrice'}]
    }]}]}
    return '不含便座<script type="application/ld+json">'+json.dumps(data)+'</script>'


def table(*rows):
    return '<table>'+''.join('<tr>'+''.join('<td>'+s+'</td>' for s in row)+'</tr>' for row in rows)+'</table>'


class Prices(unittest.TestCase):
    def test_jsonld(self):
        r=c.extract('wc1', product(20300), 'test')
        self.assertEqual(20300,r[0]['price'])
        self.assertEqual('jsonld',r[0]['check'])
        self.assertEqual('CW288SGUR',r[0]['key'])

    def test_not_comparable_or_stale(self):
        for html in [product(23,'OutOfStock'),product(23,currency='USD'),product('1,02'),product(25,name='CW281'),product(3).replace('不含便座','套裝'),product(4500).replace('"price": 4500','"price": 4500, "priceValidUntil":"2020-01-01"')]:
            self.assertEqual([],c.extract('wc1',html,'test'))

    def test_labor(self):
        t='工資試算 不包含材料'+table(['單體馬桶','1,200','','0'],['不確定現場狀況','0','','0'],['高雄市區','800','','0'])
        r=c.extract('floor12',t,'test')
        self.assertEqual([('labor','單體馬桶',1200)],[(v['check'],v['key'],v['price']) for v in r])
        self.assertIn('不含材料',r[0]['notes'])

    def test_quote_units(self):
        row=c.extract('work6',table(['類型','基礎工程','含系統櫃','全案設計＋施工','工期'],['老屋','3–4 萬／坪','現場估','面議','90 天']),'test')
        self.assertEqual([(30000,40000,'坪')],[(v['price'],v['max'],v['unit']) for v in row])
        self.assertIn('元起',row[0]['notes'])
        self.assertEqual((0,0),c.bounds('1,200 元／兩件 第三件半價'))

    def test_labor_and_material_guard(self):
        head=['編號','項目','備註','數量','單位','材料','工資','單價','概算','供應']
        good=['B0502.07','板材','未含搬運','1','M2','980','420','1,400','1,400','']
        broken=good[:]; broken[7]='1,200'
        fake=good[:]; fake[5:9]=['','1','1','1']
        r=c.extract('floor10',table(head,good,broken,fake),'test')
        self.assertEqual([(1400,'平方公尺','B0502.07')],[(v['price'],v['unit'],v['key']) for v in r])
        self.assertIn('工資 420',r[0]['spec'])

    def test_partial_failure(self):
        def read(url):
            if 'grand-kitchen' in url:
                return product(21000)
            raise TimeoutError
        with patch.dict(c.SOURCES, {k:c.SOURCES[k] for k in ('wc1','work0')},clear=True):
            with patch('sys.stderr'):
                report=c.collect(read)
        self.assertEqual(len(report['rows']),1)
        self.assertEqual(sum(s['ok'] for s in report['sources']),1)

    def test_html_offer_price(self):
        page='<h1>TOTO 單體式馬桶 CW288SGUR</h1><del>30,000</del><span class="discounted-price">15,900</span>可加購'
        self.assertEqual(c.extract('wc7',page,'test')[0]['price'],15900)





class Catalog(unittest.TestCase):
    def test_variant(self):
        self.assertEqual(c.product_code('TOTO 單體式馬桶 CW887CRTW'),'CW887CRTW')
        for v in ('TOTO 馬桶 CW887CRTW + 配件','TOTO 馬桶 CW887CRTW#MB','某牌 馬桶 CW887CRTW','TOTO CW887CRTW-S2','TOTO CW887CRTW 展示品','INAX 盆 LW1617CTW'):
            self.assertEqual(c.product_code(v),'')

    def test_dual_shop(self):
        a='<a href="/products_detail/tw/toto-toilet/16218/"><h4>TOTO 單體式馬桶 CW887CRTW</h4><span class="original-price">25,000</span><span class="discounted-price">17,000</span></a>'
        b='<a href="https://156booyz.waca.tw/product/detail/2564204/CW887CRTW"><h4>TOTO 單體馬桶 CW887CRTW</h4><h5 class="pt_sale js_pt_sale">$15,890</h5></a>'
        one=c.extract('fsWC',a,'date')[0]; two=c.extract('waWC',b,'date')[0]
        self.assertEqual((one['group'],one['price'],two['price']),(two['group'],17000,15890))
        self.assertEqual(c.extract('waWC',b.replace('pt_sale ','pt_sale--needMember '),'test'),[])
        self.assertEqual(c.extract('fsWC',a.replace('/products_detail','https://example.org/products_detail'),'test'),[])

if __name__=='__main__':
    unittest.main()
