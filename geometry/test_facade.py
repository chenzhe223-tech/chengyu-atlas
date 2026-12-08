from playwright.sync_api import sync_playwright
import unittest,threading,http.server,functools
from pathlib import Path
class Viewer(unittest.TestCase):
 def test_cameras(self):
  server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(Path(__file__).parent)))
  threading.Thread(target=server.serve_forever,daemon=True).start()
  self.addCleanup(server.server_close)
  self.addCleanup(server.shutdown)
  with sync_playwright() as p:
   import os
   b=p.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=['--no-sandbox'])
   page=b.new_page()
   page.goto('http://127.0.0.1:%s/facade.html'%server.server_port)
   page.wait_for_selector('#shots button',timeout=4000)
   initial=page.evaluate('JSON.stringify(walls)')
   hashes=[]
   for i in range(5):
    page.locator('#shots button').nth(i).click()
    hashes.append(page.evaluate('art.toDataURL()'))
    self.assertEqual(initial,page.evaluate('JSON.stringify(walls)'))
    page.locator('canvas').screenshot(path='/tmp/shot%d.png'%i)
   self.assertEqual(len(set(hashes)),5)
   page.evaluate('select(0)')
   self.assertEqual(hashes[0],page.evaluate('art.toDataURL()'))
   with page.expect_download() as f: page.click('#save')
   self.assertGreater(f.value.path().stat().st_size,10000)
   page.goto((Path(__file__).parent/"Wukang.html").resolve().as_uri())
   page.wait_for_selector("#shots button")
   self.assertEqual(hashes[0],page.evaluate("art.toDataURL()"))
   b.close()
