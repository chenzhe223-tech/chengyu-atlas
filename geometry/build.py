"""python geometry/build.py area.osm master.png [V01.png ...]"""
from pathlib import Path
from PIL import Image
import numpy as np,sys,json,hashlib,xml.etree.ElementTree as ET
D=Path(__file__).parent
def dump(name,x): (D/name).write_text(json.dumps(x,ensure_ascii=False,indent=1)+'\n')
def style(p):
 im=Image.open(p).convert('RGB')
 if im.width*4!=im.height*3: raise ValueError('3:4 required')
 im=im.resize((540,720),Image.Resampling.LANCZOS)
 y=np.array(im.convert('L'),float)
 pal=im.quantize(12)
 return dict(sha256=hashlib.sha256(Path(p).read_bytes()).hexdigest(),luma=np.percentile(y,[10,50,90]).tolist(),edge=round(float((abs(np.diff(y))>24).mean()),5),palette=[['#%02x%02x%02x'%tuple(pal.getpalette()[3*i:3*i+3]),round(c/y.size,4)] for c,i in sorted(pal.getcolors(),reverse=True)])
if __name__=='__main__':
 r=ET.parse(sys.argv[1])
 nodes={v.get('id'):[float(v.get('lon')),float(v.get('lat'))] for v in r.iter('node')}
 ways=[]
 for w in r.iter('way'):
  t={a.get('k'):a.get('v') for a in w.findall('tag')}
  if 'building' not in t and 'highway' not in t:continue
  ways.append(dict(id=int(w.get('id')),version=int(w.get('version')),name=t.get('name',''),road=t.get('highway'),levels=t.get('building:levels'),points=[nodes[a.get('ref')] for a in w.findall('nd')]))
 dump('scene.json',dict(source='© OpenStreetMap contributors https://www.openstreetmap.org/copyright ODbL 1.0',crs='EPSG:4326',axis='lon,lat',ways=ways))
 dump('style.json',dict(master=style(sys.argv[2]),samples=[style(p) for p in sys.argv[3:]]))
