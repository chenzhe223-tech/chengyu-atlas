import json,hashlib,os,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
d=Path(__file__).parent
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 p=b.new_page();p.context.set_offline(True);p.set_default_timeout(4000)
 p.goto(Path(sys.argv[1]).resolve().as_uri())
 for i,item in enumerate(json.loads((d/'style.json').read_text())['samples']):
  p.locator('nav button').nth(i).click()
  p.wait_for_selector('#save:visible')
  assert p.eval_on_selector('#photo','x=>[x.naturalWidth,x.naturalHeight]')==[1086,1448]
  with p.expect_download() as dl:p.click('#save')
  assert hashlib.sha256(dl.value.path().read_bytes()).hexdigest()==item['sha256']
 p.click('#zoom');assert p.locator('figure.zoom').count()
 p.click('#full');p.wait_for_function('!!document.fullscreenElement')
 p.evaluate('document.exitFullscreen()')
 p.set_viewport_size({'width':390,'height':844})
 assert p.evaluate('document.documentElement.scrollWidth<=390')
 p.click('summary')
 with p.expect_popup() as other:p.click('details a')
 other.value.wait_for_selector('#shots button')
 print('8 matching downloads, zoom, fullscreen, mobile width, engineering passed')
 b.close()
