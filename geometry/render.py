from pathlib import Path
import json,math,hashlib
D=Path(__file__).parent
def check(s,lon,lat):
 if (s['crs'],s['axis'])!=('EPSG:4326','lon,lat'): raise ValueError('CRS')
 names=set('武康路 淮海中路 天平路 兴国路 余庆路'.split())
 if names-{w['name'] for w in s['ways'] if w['road']}: raise ValueError('roads')
 w=next(w for w in s['ways'] if w['id']==293434151)
 p=w['points']
 if w['levels']!='8' or p[0]!=p[-1] or len(p)<4:raise ValueError('building')
 if not sum((b>lat)!=(d>lat) and lon<a+(lat-b)*(c-a)/(d-b) for (a,b),(c,d) in zip(p,p[1:]))%2:raise ValueError('outside footprint')
def draw(s,angle,span):
 k=1080/span
 def proj(pt,z=0):
  x,y=(pt[0]-121.43370)*95300,(pt[1]-31.20622)*110870
  a=math.radians(angle)
  return '%.2f,%.2f'%(540+k*x,800-k*(y*math.sin(a)+z*math.cos(a)))
 out=['<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440"><rect width="100%" height="100%" fill="#edf1f5"/>']
 def shape(ps,color,stroke='#627b8b',width=1):
  out.append(f'<polyline points="{" ".join(ps)}" fill="{color}" stroke="{stroke}" stroke-width="{width}"/>')
 for w in s['ways']:
  if w['id']==293434151: p=w['points'];continue
  if w['road']:shape(list(map(proj,w['points'])),'none','#435a6b',3 if w['name'] else 1)
  elif w['points'][0]==w['points'][-1]:shape(list(map(proj,w['points'])),'#ccd6df')
 h=30 if angle!=90 else 0
 for a,b in sorted(zip(p,p[1:]),key=lambda ab:-sum(v[1] for v in ab)):
  if h:shape([proj(a),proj(b),proj(b,h),proj(a,h),proj(a)],'#af5845' if a[0]<b[0] else '#853d36')
 shape([proj(a,h) for a in p],'#ebaf76','#72382e',2)
 out.append('<rect width="1080" height="75" fill="#172f3d"/><text x="30" y="48" font-family="sans-serif" font-size="26" fill="white">WUKANG   /   '+str(angle)+'°   •   STUDY ONLY   /   '+str(h)+' m extrusion   /   By DAVYLAB</text><rect y="1385" width="1080" height="55" fill="#172f3d"/><text x="25" y="1420" font-family="sans-serif" font-size="20" fill="white">© OpenStreetMap contributors   ·   openstreetmap.org/copyright   ·   ODbL   /   roads as centerlines</text></svg>')
 return ''.join(out)
if __name__=='__main__':
 s=json.loads((D/'scene.json').read_text())
 city=json.loads((D.parent/'data/cities.json').read_text('utf-8-sig'))
 def walk(x):
  if isinstance(x,dict):
   if x.get('id')=='sh5': yield x
   for v in x.values():yield from walk(v)
  elif isinstance(x,list):
   for v in x:yield from walk(v)
 lm=next(walk(city))
 check(s,lm['lng'],lm['lat'])
 for name,a,width in [('plan',90,200),('near',35,104),('district',40,175)]:
  svg=draw(s,a,width)
  (D/(name+'.svg')).write_text(svg)
  print(name,hashlib.sha256(svg.encode()).hexdigest()[:12])
