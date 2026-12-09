# Builds assets/facade-wall*.jpg (+ -normal.jpg) from ambientCG plaster (CC0): the plaster tiled 2x2 over a
# 16 m x 16 m facade tile, with the same window layout as the procedural facade in js/world.js (4x4 bays of 4 m,
# two windows each), so night lights and the glass finish still line up.
# Usage: python3 build_facade.py <plaster Color> <plaster NormalGL> <out prefix>
import sys
from PIL import Image, ImageDraw, ImageFilter
col, nor, out = sys.argv[1:4]
S = 1024
def tiled(path, mode):
    im = Image.open(path).convert(mode)
    w, h = im.size; tw = S // 2; th = tw * h // w            # 2 tiles across: one plaster tile covers 8 m
    im = im.resize((tw, th), Image.LANCZOS); c = Image.new(mode, (S, S))
    for y in range(0, S, th):
        for x in range(0, S, tw): c.paste(im, (x, y))
    return c
C, N = tiled(col, 'RGB'), tiled(nor, 'RGB')
# lighten the plaster to about 92% white so the per-building paint tints in js/world.js still read
from PIL import ImageStat
m = sum(ImageStat.Stat(C).mean) / 3; C = C.point(lambda v: min(255, int(v * 235 / m)))
g, n = ImageDraw.Draw(C), ImageDraw.Draw(N)
FLAT = (128, 128, 255)
for cy in range(4):
    for cx in range(4):
        X, Y = cx * 256, cy * 256
        for wx in (7, 37):
            x0, y0 = X + wx * 4, Y + 14 * 4
            # stone surround, a little proud of the wall: lit edges in the normal map
            g.rectangle([x0 - 8, y0 - 8, x0 + 87, y0 + 151], fill=(216, 210, 200))
            n.rectangle([x0 - 8, y0 - 8, x0 + 87, y0 + 151], fill=FLAT)
            n.rectangle([x0 - 8, y0 - 8, x0 - 5, y0 + 151], fill=(60, 128, 230)); n.rectangle([x0 + 84, y0 - 8, x0 + 87, y0 + 151], fill=(196, 128, 230))
            n.rectangle([x0 - 8, y0 + 148, x0 + 87, y0 + 151], fill=(128, 60, 230)); n.rectangle([x0 - 8, y0 - 8, x0 + 87, y0 - 5], fill=(128, 196, 230))
            # sill
            g.rectangle([x0 - 12, y0 + 144, x0 + 91, y0 + 155], fill=(200, 194, 184))
            # glass: dark blue-grey gradient (js/assets.js reads dark bluish pixels as glass that lights up at night)
            for k in range(144):
                t = k / 143; c = tuple(int(a + (b - a) * t) for a, b in zip((80, 104, 126), (44, 60, 76)))
                g.line([x0, y0 + k, x0 + 79, y0 + k], fill=c)
            g.rectangle([x0, y0, x0 + 79, y0 + 10], fill=(118, 140, 160))
            g.rectangle([x0 + 38, y0, x0 + 41, y0 + 143], fill=(70, 72, 74))      # mullion
            n.rectangle([x0, y0, x0 + 79, y0 + 143], fill=FLAT)
C.save(out + '.jpg', quality=82, optimize=True, progressive=True)
N.filter(ImageFilter.SMOOTH).save(out + '-normal.jpg', quality=85, optimize=True)
print('ok', out)
