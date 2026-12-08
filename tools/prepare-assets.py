"""Prepare images from ChatGPT for the game: resize to the expected size and make textures tile seamlessly.
Usage: python3 tools/prepare-assets.py <folder with images>   (writes into ./assets)"""
import sys, os
from PIL import Image, ImageChops
SIZES = {'facade-wall.png': (1024, 1024, True), 'facade-glass.png': (1024, 1024, True), 'asphalt.png': (1024, 1024, True),
         'sidewalk.png': (1024, 1024, True), 'sand.png': (1024, 1024, True), 'dry-grass.png': (1024, 1024, True), 'lawn.png': (1024, 1024, True),
         'billboard-1.png': (1536, 768, False), 'billboard-2.png': (1536, 768, False), 'billboard-3.png': (1536, 768, False), 'billboard-4.png': (1536, 768, False),
         'portrait-rico.png': (512, 512, False), 'portrait-dee.png': (512, 512, False)}
def tileable(im):
    w, h = im.size; shifted = ImageChops.offset(im, w // 2, h // 2)
    mask = Image.new('L', (w, h))
    px = mask.load()
    for y in range(h):
        for x in range(w):
            dx = min(x, w - 1 - x) / (w / 2); dy = min(y, h - 1 - y) / (h / 2)
            px[x, y] = int(255 * min(1, min(dx, dy) * 3))
    return Image.composite(im, shifted, mask)
def fit(im, w, h):  # crop to aspect ratio, then resize
    r = w / h; iw, ih = im.size
    if iw / ih > r: nw = int(ih * r); im = im.crop(((iw - nw) // 2, 0, (iw + nw) // 2, ih))
    else: nh = int(iw / r); im = im.crop((0, (ih - nh) // 2, iw, (ih + nh) // 2))
    return im.resize((w, h), Image.LANCZOS)
src = sys.argv[1]; os.makedirs('assets', exist_ok=True)
for f in os.listdir(src):
    name = f.rsplit('.', 1)[0].lower() + '.png'
    if name not in SIZES: print('skip', f); continue
    w, h, tile = SIZES[name]; im = fit(Image.open(os.path.join(src, f)).convert('RGB'), w, h)
    if tile and not name.startswith('facade'): im = tileable(im)
    im.save(os.path.join('assets', name)); print('ok', name)
