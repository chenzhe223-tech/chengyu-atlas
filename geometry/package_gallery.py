"""python package_gallery.py SOURCE_FOLDER OUTPUT.zip"""
import base64,sys,json,hashlib,zipfile
from pathlib import Path
d=Path(__file__).parent
def package(src,out):
    hashes=[r['sha256'] for r in json.loads((d/'style.json').read_text())['samples']]
    if len(set(hashes))!=8 or len(hashes)!=8: raise ValueError('Expected 8 distinct approved file identities')
    files={}
    for p in src.glob('*.png'):
        raw=p.read_bytes()
        h=hashlib.sha256(raw).hexdigest()
        if h in hashes: files[h]=raw
    if set(hashes)!=files.keys(): raise ValueError('Missing originals: '+str(set(hashes)-files.keys()))
    with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
        images=['data:image/png;base64,'+base64.b64encode(files[h]).decode() for h in hashes]
        z.writestr('index.html',(d/'Wukang.html').read_text().replace('<script>', '<script>window.originals='+json.dumps(images)+';\n'))
        z.write(d/'engineering.html','engineering.html')
        for i,h in enumerate(hashes,1):z.writestr(f'originals/V{i:02}.png',files[h])
if __name__=='__main__':package(Path(sys.argv[1]),sys.argv[2])
