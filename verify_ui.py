"""Smoke-test actual desktop browser, touch layout, public data, calculator and offline PWA."""
import sys, pathlib, os, json, threading, platform
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
from pathlib import Path
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
base='http://127.0.0.1:%s/'%server.server_port
ph=Path('habit.js').exists()
browser='msedge' if sys.platform=='win32' else 'chromium'
report={'platform':platform.platform(),'channel':browser,'widths':[]}
out=Path(os.getenv('EVIDENCE','acceptance'))
out.mkdir(exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(**({'channel':'msedge'} if sys.platform=='win32' else {}))
 report['browser']=b.version
 for w in [320,360,390,1280]:
  ctx=b.new_context(viewport={'width':w,'height':880},locale='zh-TW',timezone_id='Asia/Taipei')
  # Verify voice controls deterministically without requiring an installed voice.
  ctx.add_init_script('''if (typeof SpeechSynthesisUtterance!=="undefined") {
    speechSynthesis.speak = u => {window.testingText = u.text};
    speechSynthesis.cancel = () => {window.testingText = null};
  }''')
  pg=ctx.new_page()
  pg.set_default_timeout(10000)
  errors=[]
  pg.on('pageerror',lambda e:errors.append(str(e)))
  def fit():
   assert pg.evaluate("document.documentElement.scrollWidth <= innerWidth+1"),(pg.url,w)
  pg.goto(base)
  pg.wait_for_selector('#home')
  pg.wait_for_function('Boolean(navigator.serviceWorker.controller)')
  pg.wait_for_function("document.querySelector('#lookup').offsetHeight>=44")
  if w in (320,360):pg.click('#largeType')
  assert pg.locator('.brand').first.bounding_box()['height']>=44
  fit()
  pg.screenshot(path=str(out/f'home-{w}.jpg'),quality=82)
  pg.click('#setupApp');pg.click('#keepBrowsing')
  pg.click('#advanced');pg.wait_for_selector('#workspace')
  assert '432' in pg.inner_text('#details') if ph else '208,000' in pg.inner_text('#adjusted')
  pg.click('#homeTab');pg.click('#savedTab');pg.wait_for_selector('#previous');pg.click('#homeTab')
  if w==390:pg.click('#quickPrices')
  else:
   pg.fill('#priceSearch','適樂膚' if ph else 'CW288SGUR')
   pg.click('#lookup')
  pg.wait_for_selector('#results article .price')
  pg.wait_for_function("!document.getElementById('refresh').disabled")
  fit()
  if w==360:assert pg.locator('html.big-type').count()==1
  assert pg.locator('article .source').count()>1
  pg.screenshot(path=str(out/f'results-{w}.jpg'),quality=80)
  if pg.evaluate('typeof SpeechSynthesisUtterance!=="undefined"'):
   voice=pg.locator('article .voice').first
   assert voice.bounding_box()['height']>=44
   voice.click()
   assert '元' in pg.evaluate('window.testingText')
   assert voice.inner_text().strip()=='停止朗讀'
   voice.click()
   assert pg.evaluate('window.testingText') is None
   assert voice.inner_text().strip()=='念給我聽'
  pg.fill('#kw','zz_nosuchoffer_baoqi');pg.click('#search button')
  pg.wait_for_selector('#results .panel');fit()
  ctx.set_offline(True)
  pg.goto(base+'live.html#q='+('適樂膚' if ph else '水電'))
  pg.wait_for_selector('#results article .price')
  pg.goto(base+'basket.html')
  assert '219' in pg.inner_text('#target') if ph else '5,000' in pg.inner_text('#target')
  pg.fill('#stock','50');assert '0' in pg.inner_text('#target')
  assert pg.locator('#readerTools').is_visible()
  pg.goto(base)
  pg.wait_for_selector('#home')
  assert not errors,errors
  report['widths'].append(w)
  ctx.close()
 b.close()
report['ok']=True
print(json.dumps(report))
(out/'report.json').write_text(json.dumps(report,indent=2))
