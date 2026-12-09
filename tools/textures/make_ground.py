"""Ground textures for Sunreach Bay, generated (original, no source images): asphalt for the roads, dry grass for the
open ground round the city and lawn for the parks. Every layer is periodic, so each texture tiles seamlessly.
Run: python3 tools/textures/make_ground.py [outdir=assets]   (needs numpy and Pillow)"""
import sys, numpy as np
from PIL import Image

OUT = sys.argv[1] if len(sys.argv) > 1 else 'assets'
rng = np.random.default_rng(20261210)

def noise(n, scale, power=2.0):
    """periodic noise: white noise shaped in the frequency domain, normalised to -1..1; scale = feature size in px"""
    f = np.fft.fftfreq(n)[:, None] ** 2 + np.fft.fftfreq(n)[None, :] ** 2
    amp = np.exp(-f * (scale ** 2) * 9.0) * (1 + f * scale * scale) ** (-power / 4)
    w = np.fft.fft2(rng.standard_normal((n, n))) * amp
    r = np.real(np.fft.ifft2(w)); r -= r.mean(); return r / (np.abs(r).max() + 1e-9)

def specks(n, count, rmin, rmax):
    """a periodic field of small round stones/flecks, 0..1"""
    R = int(np.ceil(rmax)); m = np.zeros((n, n)); yy, xx = np.mgrid[-R:R + 1, -R:R + 1]
    for _ in range(count):
        r = rng.uniform(rmin, rmax); y, x = rng.integers(0, n, 2); k = np.clip(1 - np.hypot(xx, yy) / r, 0, 1) ** .6
        ix = np.ix_(np.arange(y - R, y + R + 1) % n, np.arange(x - R, x + R + 1) % n); m[ix] = np.maximum(m[ix], k)
    return m

def save(rgb, name):
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(f'{OUT}/{name}', quality=88, optimize=True); print('wrote', name)

def asphalt(n=1024):
    base = np.array([60, 61, 64], float)
    tone = 1 + .11 * noise(n, 180) + .07 * noise(n, 40) + .05 * noise(n, 6)
    light, dark = specks(n, 6000, .8, 2.0), specks(n, 6000, .8, 1.8)
    img = base[None, None, :] * tone[..., None]
    img += (light * rng.uniform(.15, 1, (n, n)))[..., None] * np.array([28, 27, 25])
    img -= (dark * rng.uniform(.4, 1, (n, n)))[..., None] * np.array([26, 26, 26])
    # oil and tar stains, soft and rare
    st = np.clip(noise(n, 90) - .45, 0, 1) * 2; img *= (1 - .18 * st)[..., None]
    grain = noise(n, 1.2, 1); img += grain[..., None] * 7
    save(img, 'asphalt.jpg')

def grassy(n, col, alt, dirt, name, streak=True, patch=.35):
    tone = noise(n, 120) * .6 + noise(n, 30) * .4
    mix = np.clip((noise(n, 60) + .2) * 1.5, 0, 1)[..., None]
    img = np.array(col, float) * (1 - mix) + np.array(alt, float) * mix
    img *= (1 + .12 * tone)[..., None]
    if streak:   # blades: stretched fine noise
        b = noise(n, 1.4, 1); b = (b + np.roll(b, 1, 0) + np.roll(b, 2, 0) + np.roll(b, 3, 0)) / 4; img *= (1 + .22 * b)[..., None]
    d = np.clip((noise(n, 80) - (1 - patch)) * 3, 0, 1)[..., None]; img = img * (1 - d) + np.array(dirt, float) * (1 + .1 * noise(n, 3)[..., None]) * d
    img += noise(n, 1, 1)[..., None] * 6
    save(img, name)

if __name__ == '__main__':
    asphalt()
    grassy(1024, [190, 168, 110], [160, 140, 86], [150, 128, 96], 'dry-grass.jpg', patch=.3)
    grassy(512, [92, 118, 58], [112, 128, 64], [110, 96, 70], 'lawn.jpg', patch=.12)
