"""Weekly public term scan. External pages are text only. Never follow their links."""
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
import json, re, subprocess, os

pharm = Path('habit.js').exists()
urls = ['https://www.ftc.gov.tw/internet/main/rss/rss_1.xml'] + ([
    'https://www.greattree.com.tw/qa-member',
    'https://www.wetrustwell.com.tw/membership',
    'https://www.richpharmacy.com.tw/index.php?f=content&id=34547&mn=1&module=news',
] if pharm else [
    'https://www.muguo.com.tw/service/',
    'https://www.anjingdesign.com/paper/other_page.php?id=132',
    'https://www.hhid.com.tw/faq.php',
])
patterns = {
    '限量或首購': r'首購|限量|限購|第一件|首期|首件|限定數量',
    '加購或套餐': r'加購|配套|搭配購買|套餐|升級|指定商品|專案價',
    '消費門檻': r'滿額|滿\s*\d|免運|低消|最低.{0,10}金額|承作金額',
    '折抵或贈點': r'折抵|抵扣|點數|紅利|回饋|下次|折價券|優惠券',
    '最低數量': r'最低.{0,8}坪|不足.{0,7}坪|起訂|多件|買一送一|第[二2]件',
    '另收費用':r'進場|另計|另收|車馬費|不含|酌收|運費|手續費|年費',
    '長期支出':r'續約|每月|保固|維護|定期購|綁約|自動續',
}
class Collect(HTMLParser):
    def __init__(self):
        super().__init__()
        self.content=[]
        self.hidden=False
    def handle_starttag(self,tag,attrs):
        if tag in ('script','style','noscript'):self.hidden=True
    def handle_endtag(self,tag):
        if tag in ('script','style','noscript'):self.hidden=False
    def handle_data(self,data):
        if not self.hidden:self.content.append(data[:30000])

def probe(url):
    try:
        body=subprocess.run(['curl','--proto','=https','--max-time','12','--max-filesize','2200000','-fsS','--retry','1',url],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,check=True,timeout=27).stdout.decode('utf-8','replace')
        if 'rss_1.xml' in url and '<item>' not in body:return None
        c=Collect()
        c.feed(body.replace('<![CDATA[',' ').replace(']]>',' '))
        s=' '.join(c.content)
        if len(s.strip())<180 or not re.search('活動|會員|設計|報價|新聞稿',s):return None
        return [k for k,v in patterns.items() if re.search(v,s)]
    except Exception:return None

with ThreadPoolExecutor(4) as executor:signals=list(executor.map(probe,urls))
hints=sorted(set(tag for row in signals if row for tag in row))
lines=['## 公開條件掃描','只辨識關鍵字供假設推演，未判斷適用期間或個別業者行為。缺資料仍執行固定案例。','']
for i,row in enumerate(signals):
    label='公平會新聞稿' if i==0 else '公開條件 '+str(i)
    lines.append('- ['+label+']('+urls[i]+')　'+('未取得內容' if row is None else '、'.join(row) or '無符合詞'))
summary='\n'.join(lines)+'\n'
print(summary)
if os.getenv('GITHUB_STEP_SUMMARY'):
    with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as f:f.write(summary)
if not any(x is not None for x in signals[1:]): print('::warning::本輪未讀到產業條款，推演僅依可用資料')
Path('signals.json').write_text(json.dumps(hints,ensure_ascii=False))
