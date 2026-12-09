#!/bin/bash
# strip baked AO (UV2 atlas from the concept car), prune, dedupe, cap textures at 1024 and store them as WebP
set -e
in=$1; out=$2; tmp=$(mktemp -d)
python3 -I - "$in" "$tmp/a.glb" <<'PY'
import json,struct,sys
d=open(sys.argv[1],'rb').read(); l=struct.unpack('<I',d[12:16])[0]; j=json.loads(d[20:20+l]); rest=d[20+l:]
for m in j['materials']: m.pop('occlusionTexture',None)
js=json.dumps(j,separators=(',',':')).encode()
while len(js)%4: js+=b' '
open(sys.argv[2],'wb').write(struct.pack('<III',0x46546C67,2,12+8+len(js)+len(rest))+struct.pack('<II',len(js),0x4E4F534A)+js+rest)
PY
gltf-transform prune "$tmp/a.glb" "$tmp/b.glb" >/dev/null
gltf-transform dedup "$tmp/b.glb" "$tmp/c.glb" >/dev/null
gltf-transform resize --width 1024 --height 1024 "$tmp/c.glb" "$tmp/d.glb" >/dev/null
gltf-transform webp "$tmp/d.glb" "$out" >/dev/null
ls -la "$out"
