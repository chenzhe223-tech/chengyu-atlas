from pathlib import Path
import json
d=Path(__file__).parent
scene=json.loads((d/'scene.json').read_text())
payload=json.dumps(scene,separators=(',',':')).replace('<',r'\u003c')
(d/'engineering.html').write_text((d/'facade.html').read_text().replace('<script>','<script>window.snapshot='+payload+';\n'))
