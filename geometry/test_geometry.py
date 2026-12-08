import unittest,json,subprocess,sys
from render import D,check
class Geometry(unittest.TestCase):
 def setUp(self):
  self.s=json.loads((D/'scene.json').read_text())
 def test_old_point(self):
  with self.assertRaisesRegex(ValueError,'outside'):check(self.s,121.4383,31.2045)
 def test_crs(self):
  self.s['crs']='GCJ02'
  with self.assertRaisesRegex(ValueError,'CRS'):check(self.s,121.4337,31.20622)
 def test_missing(self):
  self.s['ways']=[w for w in self.s['ways'] if w['name']!='天平路']
  with self.assertRaisesRegex(ValueError,'roads'):check(self.s,121.4337,31.20622)
 def test_replay(self):
  baseline={p:p.read_bytes() for p in D.glob('*.svg')}
  self.assertEqual(len(baseline),3)
  for _ in range(5):
   subprocess.check_call([sys.executable,D/'render.py'])
   for p,v in baseline.items():self.assertEqual(p.read_bytes(),v)
