# Remove Khronos / 3D Commerce marks from the CarConcept GLB and rebuild it.
import json, struct, io, sys
from PIL import Image, ImageDraw, ImageFont
src, dst = sys.argv[1], sys.argv[2]
d = open(src, 'rb').read()
jl = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + jl]); binoff = 20 + jl + 8
views = [d[binoff + v.get('byteOffset', 0): binoff + v.get('byteOffset', 0) + v['byteLength']] for v in j['bufferViews']]
def img(i): return Image.open(io.BytesIO(views[j['images'][i]['bufferView']]))
def put(i, im):
    b = io.BytesIO(); im.save(b, 'PNG', optimize=True); views[j['images'][i]['bufferView']] = b.getvalue()
# tyre sidewall colour: flat rubber, no logos
t = img(10).convert('RGB'); put(10, Image.new('RGB', t.size, t.getpixel((512, 900))))
# tyre sidewall normal: flatten the two logo patches, keep the moulded ring and size text
n = img(11).convert('RGB'); dr = ImageDraw.Draw(n)
dr.rectangle([18, 352, 112, 648], fill=(128, 128, 255)); dr.rectangle([962, 430, 1016, 606], fill=(128, 128, 255)); put(11, n)
# original licence plate
p = Image.new('RGB', (512, 128), (236, 236, 228)); dr = ImageDraw.Draw(p)
dr.rounded_rectangle([4, 4, 507, 123], 10, outline=(30, 52, 96), width=5)
try: big = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 70); sm = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 18)
except Exception: big = sm = ImageFont.load_default()
dr.text((256, 22), 'SUNREACH BAY', font=sm, fill=(190, 70, 40), anchor='mt'); dr.text((256, 78), '7RUN 418', font=big, fill=(30, 52, 96), anchor='mm')
put(3, p)
# the old plate image doubled as an emissive mask for rims, brakes and hardware: only the plate keeps it now
for m in j['materials']:
    if m.get('name') != 'License' and m.get('emissiveTexture', {}).get('index') is not None and j['textures'][m['emissiveTexture']['index']]['source'] == 3:
        m.pop('emissiveTexture'); m['emissiveFactor'] = [0, 0, 0]
# drop the steering-wheel emblem (a logo badge)
for node in j['nodes']:
    if 'children' in node: node['children'] = [c for c in node['children'] if j['nodes'][c].get('name') != 'InteriorSteeringEmblem']
j['asset']['copyright'] = 'CarConcept (c) 2024 Darmstadt Graphics Group GmbH, CC BY 4.0, model and textures by Eric Chadwick; based on a CC0 model by Unity Fan. Logos removed and plate replaced for Sunreach Bay.'
# rebuild BIN
out = bytearray()
for v, data in zip(j['bufferViews'], views):
    while len(out) % 4: out.append(0)
    v['byteOffset'] = len(out); v['byteLength'] = len(data); out += data
while len(out) % 4: out.append(0)
j['buffers'] = [{'byteLength': len(out)}]
js = json.dumps(j, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + out
open(dst, 'wb').write(glb); print('wrote', dst, len(glb))
