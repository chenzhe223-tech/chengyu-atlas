"""Local centerline clearance diagnostics. Does not certify real street widths."""
import json, math
from pathlib import Path
def distance(p,a,b):
    x,y=p[0]-a[0],p[1]-a[1]
    u,v=b[0]-a[0],b[1]-a[1]
    t=max(0,min(1,(x*u+y*v)/(u*u+v*v or 1)))
    return math.hypot(x-t*u,y-t*v)
def gap(a,b,c,d):
    def side(a,b,p):
        return (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])
    if side(a,b,c)*side(a,b,d)<0 and side(c,d,a)*side(c,d,b)<0:
        return 0
    return min(distance(a,c,d),distance(b,c,d),distance(c,a,b),distance(d,a,b))
def measure():
    ways=json.loads(Path(__file__).with_name('scene.json').read_text())['ways']
    def segments(w):
        p=[((x-121.4337)*95300,(y-31.20622)*110870) for x,y in w['points']]
        return list(zip(p,p[1:]))
    walls=segments(next(w for w in ways if w['id']==293434151))
    roads={}
    for w in ways:
        if w['road'] and w['name']:
            r=roads.setdefault(w['name'],[])
            r.extend(segments(w))
    return {name:min(gap(*e,*f) for e in walls for f in road) for name,road in roads.items()}
if __name__=='__main__':
    print(measure())
