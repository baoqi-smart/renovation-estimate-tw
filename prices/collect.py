#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Read publicly displayed prices only. Never submit an estimate or contact a vendor."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit, urljoin
from urllib.request import build_opener, HTTPRedirectHandler, Request
import html, json, re, sys, time

OUT = Path(__file__).with_name('feed.json')
SOURCES = {
 "fsWC": ["風尚精品衛浴","https://www.fs-bathroom.com/products_list/tw/toto-toilet/","台灣"],
 "fsTap": ["風尚精品衛浴","https://www.fs-bathroom.com/products_list/tw/toto-basin-faucet/","台灣"],
 "fsBasin": ["風尚精品衛浴","https://www.fs-bathroom.com/products_list/tw/toto-wash-basin/","台灣"],
 "fsShower": ["風尚精品衛浴","https://www.fs-bathroom.com/products_list/tw/toto-hower-faucet/","台灣"],
 "fsFan": ["風尚精品衛浴","https://www.fs-bathroom.com/products_list/tw/toto-heaterventilator-fan/","台灣"],
 "fsInax": ["風尚精品衛浴","https://www.fs-bathroom.com/products_list/tw/inax-toilet/","台灣"],
 "fsInaxBasin": ["風尚精品衛浴","https://www.fs-bathroom.com/products_list/tw/inax-wash-basin/","台灣"],
 "fsInaxShower": ["風尚精品衛浴","https://www.fs-bathroom.com/products_list/tw/inax-hower-faucet/","台灣"],
 "waAuto": ["冠衛衛浴","https://156booyz.waca.tw/category/161648","台灣"],
 "waSeat": ["冠衛衛浴","https://156booyz.waca.tw/category/161469","台灣"],
 "waWC": ["冠衛衛浴","https://156booyz.waca.tw/category/184855","台灣"],
 "waSeparate": ["冠衛衛浴","https://156booyz.waca.tw/category/194813","台灣"],
 "waTap": ["冠衛衛浴","https://156booyz.waca.tw/category/161665","台灣"],
 "waShower": ["冠衛衛浴","https://156booyz.waca.tw/category/161666","台灣"],
 "waBasin": ["冠衛衛浴","https://156booyz.waca.tw/category/161653","台灣"],
 "waKitchen": ["冠衛衛浴","https://156booyz.waca.tw/category/163270","台灣"],
 "waTemp": ["冠衛衛浴","https://156booyz.waca.tw/category/161668","台灣"],
 "waFan": ["冠衛衛浴","https://156booyz.waca.tw/category/161515","台灣"],
 "waFan2": ["冠衛衛浴","https://156booyz.waca.tw/category/161516","台灣"],
 "waWash": ["冠衛衛浴","https://156booyz.waca.tw/category/183835","台灣"],
 "jcWater": ["晶廚廚具","https://www.29754356.tw/category.php?c=100&dep=1","台灣"],
 "jcHood": ["晶廚廚具","https://www.29754356.tw/category.php?c=102&dep=1","台灣"],
 "jcOven": ["晶廚廚具","https://www.29754356.tw/category.php?c=101&dep=1","台灣"],
 "jcWash": ["晶廚廚具","https://www.29754356.tw/category.php?c=104&dep=1","台灣"],
 "jcBowl": ["晶廚廚具","https://www.29754356.tw/category.php?c=103&dep=1","台灣"],
 "jcSink": ["晶廚廚具","https://www.29754356.tw/category.php?c=752&dep=1","台灣"],
 "jcCabinet": ["晶廚廚具","https://www.29754356.tw/category.php?c=783&dep=1","台灣"],
 "jcPurifier": ["晶廚廚具","https://www.29754356.tw/category.php?c=459&dep=1","台灣"],
 "jcTap": ["晶廚廚具","https://www.29754356.tw/category.php?c=382&dep=1","台灣"],
 "inax1": ["格蘭登廚具衛浴","https://grand-kitchen.com.tw/product/inax-ac-902vn-tw-bw1/","北部"],
 "work0": ["鄔師傅油漆工程", "https://derhon.young-shun.com/paint12/001.html", "台北"],
 "work7": ["木工裝潢大聯盟", "https://shareworkshop.tw/paint-price-list/", "台灣"],
 "work6": ["漢一室內裝修", "https://han1design.com/cost-calculator.html", "雙北"],
 "floor0": ["昇詮木地板", "https://www.scfloors.com.tw/blog/wood-floor-cost/", "台灣"],
 "floor8": ["佳翔木地板", "https://www.jiasiangfloor.com.tw/blog/woodenfloor", "台中"],
 "floor13": ["木木日和", "https://mokubiyori.com/pages/floor-price.html", "桃園"],
 "floor1": ["澄白家居", "https://chengbai-living.com/flooring/", "台北"],
 "floor12": ["新洺昌水電材料行", "https://xinminchang.tw/calculator", "高雄地區"],
 "wc1": ["格蘭登廚具衛浴", "https://grand-kitchen.com.tw/product/toto-cw288sgur/", "北部"],
 "wc5": ["SOTO 新陶實業", "https://www.soto.com.tw/tw/product-detail/CW288SGUR", "台灣"],
 "wc7": ["風尚精品衛浴", "https://www.fs-bathroom.com/products_detail/tw/single-toilet/14242/", "台灣"],
 "wc11": ["冠衛衛浴", "https://156booyz.waca.tw/product/detail/2471218/CW288SGUR", "台灣"],
 "wc17": ["晶廚廚具", "https://www.29754356.tw/category.php?c=779&dep=2&pid=317", "台灣"],
 "socket0": ["桃園五金水電材料", "https://www.wmg2.com.tw/products/wnf1512k", "台灣"],
 "paint7": ["PChome 24h購物", "https://24h.pchome.com.tw/prod/DQBD2Q-A900J8HW2", "台灣"],
 "tab2045": ["TWSDI 拆除", "https://www.twsdi.com.tw/pricedetail-2045.html", "台灣"],
 "tab2054": ["TWSDI 泥作材料", "https://www.twsdi.com.tw/pricedetail-2054.html", "台灣"],
 "tab2064": ["TWSDI 水電安裝", "https://www.twsdi.com.tw/pricedetail-2064.html", "台灣"],
 "tab2071": ["TWSDI 水電開關插座", "https://www.twsdi.com.tw/pricedetail-2071.html", "台灣"],
 "tab2083": ["TWSDI 木作天花板", "https://www.twsdi.com.tw/pricedetail-2083.html", "台灣"],
 "floor10": ["TWSDI 木地板", "https://www.twsdi.com.tw/pricedetail-2084.html", "台灣"],
 "tab2101": ["TWSDI 輕鋼隔間", "https://www.twsdi.com.tw/pricedetail-2101.html", "台灣"],
 "tab2134": ["TWSDI 油漆", "https://www.twsdi.com.tw/pricedetail-2134.html", "台灣"],
 "tab2151": ["TWSDI 防水", "https://www.twsdi.com.tw/pricedetail-2151.html", "台灣"]
}


def stamp():
    return datetime.now(timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z')


def clean(s):
    return ' '.join(html.unescape(re.sub('<[^>]+>', ' ', s)).split())


def cells(page):
    for row in re.findall(r'<tr\b[^>]*>(.*?)</tr>', page, re.S | re.I):
        yield [clean(v) for v in re.findall(r'<t[dh]\b[^>]*>(.*?)</t[dh]>', row, re.S | re.I)]


def cash(s):
    s = str(s).strip()
    if not re.fullmatch(r'(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.0+)?', s):
        return 0
    return int(s.replace(',', '').split('.')[0])


def bounds(s):
    m = re.fullmatch(r'(?:NT\$?|約)?\s*([\d,]+)\s*(?:[～~–-]\s*([\d,]+))?\s*(萬)?\s*(?:元|元起|起|\.-)?', s)
    if not m:
        return 0, 0
    scale = 10000 if m[3] else 1
    return cash(m[1])*scale, cash(m[2] or m[1])*scale


def products(data):
    if isinstance(data, list):
        for obj in data:
            yield from products(obj)
    elif isinstance(data, dict):
        if data.get('@type') == 'Product':
            yield data
        yield from products(data.get('@graph'))


def offer(page, key):
    for body in re.findall(r'<script\b[^>]*application/ld\+json[^>]*>(.*?)</script>', page, re.I | re.S):
        try:
            data = json.loads(body)
        except ValueError:
            continue
        for obj in products(data):
            if key not in str(obj.get('name', '')).upper():
                continue
            offers = obj.get('offers')
            if isinstance(offers, list) and len(offers)==1:
                offers = offers[0]
            if not isinstance(offers,dict) or offers.get('@type')!='Offer' or offers.get('priceCurrency')!='TWD':
                continue
            if str(offers.get('availability','')).rsplit('/',1)[-1] != 'InStock':
                continue
            if offers.get('priceValidUntil') and offers['priceValidUntil'][:10]<stamp()[:10]:
                continue
            return cash(offers.get('price'))
    return 0


# Reviewed base models only. Do not merge suffixes, finishes or bundles.
MODELS=set("""LW1617CTW TYB3131ADR TYB3151AAR TYB3131AAR TYB3151ADR AC-902VN-TW/BW1
AC-989VN-TW/BW1 CW-RT31-TW/BW1 TBV10400P-S TBG10302PA-S1 TCF34461GTW TCF8342TW
TCF47360GTW CW769CTW CW767CTW CW887CRTW CW889CDRTW CES9788WT CES9768WT CES83410GTW""".split())


def product_code(name):
    if re.search(r'[+#＋]|加購|組合|搭配|套組|展示|福利品|含安裝|瑕疵|組套',name):
        return ''
    ids=re.findall(r'(?<![A-Za-z0-9/-])(?=[A-Z0-9/-]*[0-9])[A-Z]{1,5}[A-Z0-9/-]{4,}(?![A-Za-z0-9/-])',name)
    if len(ids)!=1 or ids[0] not in MODELS:
        return ''
    brand='INAX' if ids[0].startswith(('AC-','CW-')) else 'TOTO'
    return ids[0] if name.startswith(brand+' ') or (brand=='TOTO' and name.startswith(ids[0]+' ')) else ''


def extract(k, page, at):
    store,url,area = SOURCES[k]
    page = re.sub(r'<!--.*?-->', '', page, flags=re.S)
    rows = []
    def add(name, spec, unit, amount, notes, *, group=None, check=None, key=None, link=None):
        price, top = (amount,amount) if isinstance(amount,int) else bounds(amount)
        if not name or not unit or not 1 < price <= top < 1_000_000_000 or len(name)>125:
            return
        if top>price:
            notes = f'每{unit} {price:,} 元起，至 {top:,} 元。'+notes
        row = dict(name=name, group=group or '|'.join((k,name,unit,spec)), spec=spec, unit=unit, price=price,
                   store=store, url=link or url, area=area, notes=notes, at=at)
        if top>price:
            row.update(max=top)
        if check:
            row.update(check=check,key=key)
        else:
            # Match the original price table/listing; keep the product link for readers.
            row.update(check='extra',key=k,probeUrl=url)
        rows.append(row)

    table=list(cells(page))
    if store.startswith('TWSDI '):
        if not table or table[0][4:8]!=['單位','材料','工資','單價']:
            return []
        conditions='協會參考，日期未載。另核工程量、稅費及現場加成。'
        if k=='tab2151':
            conditions='協會參考，100 坪以下另有加成。'
        if k=='tab2101':
            conditions='協會參考，面積另有加成。'
        for r in table[1:]:
            if len(r)<9 or r[3]!='1' or not r[4] or not re.fullmatch('[BC][0-9]{4}\\.[0-9]{2}',r[0]):
                continue
            material,work,price=map(cash,r[5:8])
            if price<=1 or material+work!=price or cash(r[8])!=price or '倍' in r[1]:
                continue
            facts='、'.join(v for v in (f'材料 {material:,}' if material else '',f'工資 {work:,}' if work else '',r[2]) if v)
            add(store.split(' ',1)[1]+'｜'+r[1], facts, {'M2':'平方公尺','M3':'立方公尺'}.get(r[4].upper(),r[4]),price, conditions,
                group='TWSDI|'+k+'|'+r[0],check='twsdi',key=r[0])
    elif k=='floor12' and '工資試算' in page and '不包含材料' in page:
        for r in table:
            if len(r)!=4 or not r[0] or r[2] or not cash(r[1]):
                continue
            if re.search('市|區|台南|屏東|搬運費|[.]{2}',r[0]):
                continue
            add('水電｜'+r[0], '安裝或維修工資','項',cash(r[1]),'不含材料。車馬、搬運及大型廢棄物清運另核。',check='labor',key=r[0])
    elif k=='work0':
        last=''
        for r in table:
            idx=next((i for i,v in enumerate(r) if re.fullmatch(r'1\s*[坪米片個組]',v)),None)
            if idx is None or idx+1>=len(r):
                continue
            name=' '.join(r[:idx]) or last
            last=name
            scope='，'.join(r[idx+2:]) or '施工項目'
            add('油漆｜'+name,scope,r[idx][-1],r[idx+1],'承作參考，含料範圍與現場另核。')
    elif k=='work7':
        if not table or table[0][:2]!=['施工項目','計價單位']:
            return []
        for r in table[1:]:
            if len(r)!=4 or r[1] not in ('牆面坪','尺','件','式','次'):
                break
            add('油漆｜'+r[0], r[3] if r[3]!='—' else '含料範圍待核',r[1],r[2],'行情參考，非店家承諾。')
    elif k=='work6':
        if not table or table[0][1:4]!=['基礎工程','含系統櫃','全案設計＋施工']:
            return []
        for r in table[1:]:
            if len(r)==5:
                for item,raw in zip(table[0][1:4],r[1:4]):
                    if raw.endswith('／坪'):
                        add(r[0]+'｜'+item,'裝潢概算','坪',raw[:-2],'雙北估價，依範圍另核。')
            if len(r)==2:
                m=re.fullmatch(r'每([間坪尺才樘])(?:室內面積)?約?\s*([\d,.–~～]+\s*(?:萬|元)起?)(.*)',r[1])
                if m:
                    add(r[0],'室內面積' if '室內面積' in r[1] else '工項參考',m[1],m[2],'雙北參考。'+m[2]+m[3])
    elif k=='floor0':
        for r in table:
            if len(r)==3 and r[0] in ('入門','中階','頂級'):
                add('木地板｜'+r[0],r[1],'坪',r[2],'僅材料，不含施工與損料。')
    elif k=='floor1':
        txt=clean(re.sub(r'<(script|style)\b[^>]*>.*?</\1>','',page,flags=re.S|re.I))
        block=txt.partition('單片尺寸／厚度 每坪 ')[2].partition('估價試算')[0]
        for name,size,price in re.findall(r'([^$]{1,25}?) (\d+×\d+mm／[\d.]+mm) \$([\d,]+)',block):
            add('地板｜'+name.strip(),size+' 含工帶料','坪',cash(price),'直鋪參考，損料、平鋪、架高等另計。')
    elif k in ('floor8','floor13'):
        if not table or table[0][1] not in ('費用／坪','每坪') or '含工帶料' not in page and '連工帶料' not in page:
            return []
        for r in table[1:]:
            if len(r)!=len(table[0]) or '地板' not in r[0]:
                break
            add(r[0],'含工帶料參考','坪',r[1],'規格、損料與整平清運另核。')
    elif k.startswith(('wa','fs')):
        wa=k.startswith('wa')
        for link,block in re.findall(r'<a [^>]*href="([^"]+)"[^>]*>(.*?)</a>',page,re.S):
            if wa and not re.fullmatch(r'https://156booyz\.waca\.tw/product/detail/[0-9]+(?:/[A-Za-z0-9.%_/-]+)?',link):
                continue
            if not wa and not re.fullmatch(r'/products_detail/tw/[a-z0-9-]+/[a-z0-9-]+/',link):
                continue
            title=re.search(r'<h4\b[^>]*>(.*?)</h4>',block,re.S)
            selector=(r'<h5[^>]*class="[^"]*js_pt_sale[^"]*"[^>]*>\s*\$([\d,]+)\s*</h5>'
                      if wa else r'<span class="discounted-price">([0-9,]+)</span>')
            p=re.findall(selector,block)
            if not title or len(p)!=1 or re.search('needMember|缺貨|完售|已售完|售罄|無庫存',block):
                continue
            name=clean(title[1])
            if not name or 'CW288SGUR' in name or 'CW330GUM' in name:
                continue
            model=product_code(name)
            if model and (model.startswith('CES') or model.startswith('CW')) and name.startswith(model):
                name='TOTO '+name
            notes='型號標價，另核附件、稅費、現貨、運送及安裝。'
            kwargs={}
            if model:
                kwargs=dict(group='model|'+model)
            if not wa or model:
                kwargs.update(check='jsonld' if wa else 'discounted',key=model or name)
            add(name, '衛浴廚具｜型號 '+model if model else '衛浴廚具型錄','件',cash(p[0]),notes,link=urljoin(url,link),**kwargs)
    elif k.startswith('jc'):
        for block in re.findall(r'<li class="ajax_block_product[^>]+>(.*?)</li>',page,re.S):
            n=re.search(r'<a class="product-name"[^>]+href="(pdtdetail\.php\?c=\d+&id=\d+)"[^>]*>([^<]+)</a>',block)
            p=re.search(r'<span itemprop="price"[^>]*>\s*\$([\d,]+)\s*</span>',block)
            if not n or not p or re.search('缺貨|完售|已售完|售罄|無庫存',block):
                continue
            name=clean(n[2])
            if '...' in name:
                full=re.search(r' class="product_img_link"[^>]+title="([^"]+)"',block)
                if full and full[1].startswith(name[:-3]):
                    name=clean(full[1])
            partial='...' in name or '…' in name
            if partial and not re.search(r'(?<![a-zA-Z0-9])[A-Za-z]{1,8}[-]?[0-9]{2,}[A-Za-z0-9-]*(?= |$)',name):
                continue
            add(name,'目錄節錄，請核對完整規格' if partial else '廚具衛浴型錄','件',cash(p[1]),
                '稅費、其他配件、運送與現場施作另核。',link=urljoin(url,n[1]))
    elif k=='inax1':
        add('INAX 單體馬桶 AC-902VN-TW/BW1','衛浴廚具｜型號 AC-902VN-TW/BW1','件',offer(page,'AC-902VN-TW/BW1'),
            '型號標價，另核附件、稅費、現貨、運送及安裝。',group='model|AC-902VN-TW/BW1',check='jsonld',key='AC-902VN-TW/BW1')
    elif k=='wc17':
        for block in re.findall(r'<li class="ajax_block_product[^>]+>(.*?)</li>',page,re.S):
            n=re.search(r'<a class="product-name"[^>]+href="(pdtdetail\.php\?c=\d+&id=\d+)"[^>]*>([^<]+)</a>',block)
            p=re.search(r'<span itemprop="price"[^>]*>\s*\$([\d,]+)\s*</span>',block)
            if n and p and '無安裝服務' in n[2] and '和成' in n[2]:
                add(clean(n[2]).replace('-無安裝服務',''),'衛浴材料','件',cash(p[1]),'不含安裝，另核稅費與運送。',link=urljoin(url,n[1]))
    elif k.startswith('wc') and 'CW288SGUR' in page:
        price=offer(page,'CW288SGUR')
        if k=='wc7':
            m=re.search('<span class="discounted-price">([0-9,]+)</span>',page)
            price=cash(m[1]) if m and '<h1>TOTO 單體式馬桶 CW288SGUR</h1>' in page else 0
        anchor={'wc1':'不含便座','wc5':'馬桶蓋','wc11':'便座另購','wc7':'可加購'}[k]
        if anchor in page:
            add('TOTO CW288SGUR 單體式馬桶','衛浴材料，便座另購','座',price,
                ('稅外加，未含運。' if k=='wc5' else '稅運待核。')+'另核安裝、拆舊與庫存。',
                group='TOTO-CW288SGUR-body',check='discounted' if k=='wc7' else 'jsonld',key='CW288SGUR')
    elif k=='paint7':
        add('油漆｜虹牌 458 全效乳膠漆','1 加侖，顏色另核','桶',offer(page,'458'),'材料零售，不含工，運費及庫存另核。',check='jsonld',key='458')
    elif k=='socket0':
        add('水電｜Panasonic WNF1512K 雙插座','附接地極，埋入式','個',offer(page,'WNF1512K'),'材料零售，不含工，運費及庫存另核。',check='jsonld',key='WNF1512K')
    return rows


def fetch(url):
    # No cookies, login, redirects or submitted forms.
    opener=build_opener(HTTPRedirectHandler())
    req=Request(url, headers={'User-Agent':'Baoqi-Engineering-Price/1.0 (+https://github.com/baoqi-smart/renovation-estimate-tw)'})
    with opener.open(req,timeout=8) as response:
        if response.geturl()!=url or response.status!=200:
            raise ValueError('unexpected resource')
        b=response.read(2500001)
        if len(b)>2500000:
            raise ValueError('page too large')
        return b.decode('utf8')


def collect(get=fetch):
    domains={}
    for k,(_,url,_) in SOURCES.items():
        domains.setdefault(urlsplit(url).netloc,[]).append(k)
    def batch(keys):
        batches=[]
        for i,k in enumerate(keys):
            name,url,_=SOURCES[k]
            if i and get is fetch:
                time.sleep(0.7)
            try:
                page=get(url)
                data=extract(k,page,stamp())
            except Exception as exc:
                print(k, type(exc).__name__, file=sys.stderr)
                data=[]
            batches.append((dict(name=name,url=url,ok=bool(data),count=len(data)),data))
        return batches
    with ThreadPoolExecutor(6) as pool:
        results=[pair for batches in pool.map(batch,domains.values()) for pair in batches]
    rows=[row for _,items in results for row in items]
    # Make a real multi-vendor item reachable even without typing.
    rows.sort(key=lambda row: 0 if row['group']=='TOTO-CW288SGUR-body' else
              1 if row['group'].startswith('model|') else 2)
    return dict(updated=stamp(),sources=[s for s,_ in results],rows=rows)


if __name__=='__main__':
    report=collect()
    if not report['rows']:
        raise SystemExit('No public price returned. Previous file unchanged.')
    tmp=OUT.with_suffix('.tmp')
    tmp.write_text(json.dumps(report,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
    tmp.replace(OUT)
    print(len(report['rows']), 'prices from',sum(s['ok'] for s in report['sources']),'sources')
