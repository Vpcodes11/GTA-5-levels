# Shoreline sand for js/assets.js: Poly Haven aerial_beach_01 (dry) and damp_sand (CC0) colour maps, downsized to
# 512 px and shifted to the beach's existing tone (dry #d9c08e; damp darker and browner), so the look stays in place.
# Usage: python3 build_sand.py <aerial_beach_01 diff> <damp_sand diff> <out dir>
import sys
from PIL import Image, ImageStat
dry, damp, out = sys.argv[1:4]
def make(src, target, dst):
    im = Image.open(src).convert('RGB').resize((512, 512), Image.LANCZOS)
    m = ImageStat.Stat(im).mean
    bands = [b.point(lambda v, k=t / mm: min(255, int(v * k))) for b, t, mm in zip(im.split(), target, m)]
    Image.merge('RGB', bands).save(dst, quality=80, optimize=True, progressive=True)
# the dry sand is assets/sand.jpg, made separately (see assets/README.md)
make(damp, (150, 121, 84), out + '/sand-damp.jpg')
print('ok')
