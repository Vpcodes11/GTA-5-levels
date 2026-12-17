// The glass towers' curtain wall, drawn once at start: one tile is 4 x 4 bays (16 m square on the building), each bay
// a floor high. A bay has an opaque spandrel panel at the slab, two tall panes of tinted, mirror-like glass, and thin
// aluminium mullions and transoms between them. Neighbouring panes differ a little in tint and brightness, the way
// real coated glass never lines up perfectly, which is what makes a tower read as glass rather than a blue grid.
// Returns the colour, night-light, finish (green = roughness, blue = metalness, as the other facades) and normal maps.
// The rooms behind the panes (interiors.js) find the glass by its smooth finish.
import { T, srgb } from './util.js';

export function curtainWall(renderer, size = 1024) {
  let seed = 90217;
  const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = size; return c; };
  const C = mk(), E = mk(), F = mk(), Hc = mk();
  const g = C.getContext('2d'), e = E.getContext('2d'), f = F.getContext('2d'), h = Hc.getContext('2d');
  const B = size / 4, px = v => Math.max(1, Math.round(v * B / 256)); // sizes are given for a 256 px bay
  e.fillStyle = '#000'; e.fillRect(0, 0, size, size);
  h.fillStyle = '#808080'; h.fillRect(0, 0, size, size);
  const SP = px(46), MU = px(5), TR = px(4);   // spandrel height, mullion and transom widths
  // how busy each of the tile's four floors is at night, a fixed spread in shuffled order: with only four floors to a
  // tile, independent rolls could leave a whole tower lit (or dark); this way about a third of the panes are lit
  const busy = [.03, .18, .42, .72]; for (let i = 3; i > 0; i--) { const j = rnd() * (i + 1) | 0; [busy[i], busy[j]] = [busy[j], busy[i]]; }
  for (let by = 0; by < 4; by++) {
    // whole floors light up together at night: offices, a few dark floors, the odd lone light
    const floorLit = busy[by], warm = rnd() < .35;
    for (let bx = 0; bx < 4; bx++) {
      const X = bx * B, Y = by * B;
      // spandrel: the opaque panel in front of the floor slab, at the bottom of each floor
      g.fillStyle = '#3a4048'; g.fillRect(X, Y + B - SP, B, SP);
      g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(X, Y + B - SP, B, px(3));
      f.fillStyle = 'rgb(0,120,170)'; f.fillRect(X, Y + B - SP, B, SP);
      h.fillStyle = '#8a8a8a'; h.fillRect(X, Y + B - SP, B, SP);
      // two panes of glass
      for (let k = 0; k < 2; k++) {
        const x0 = X + k * B / 2, w = B / 2, y0 = Y, hh = B - SP;
        const v = 146 + rnd() * 40, tint = rnd() * 10 - 5;
        const gr = g.createLinearGradient(0, y0, 0, y0 + hh);
        gr.addColorStop(0, `rgb(${v + 10 + tint | 0},${v + 16 | 0},${v + 24 - tint | 0})`); gr.addColorStop(1, `rgb(${v - 10 + tint | 0},${v - 4 | 0},${v + 4 - tint | 0})`);
        g.fillStyle = gr; g.fillRect(x0, y0, w, hh);
        // a faint diagonal sheen, different on every pane
        g.save(); g.beginPath(); g.rect(x0, y0, w, hh); g.clip(); g.globalAlpha = .05 + rnd() * .06; g.fillStyle = '#fff';
        const s = rnd() * w; g.beginPath(); g.moveTo(x0 + s, y0); g.lineTo(x0 + s + w * .35, y0); g.lineTo(x0 + s - w * .25, y0 + hh); g.lineTo(x0 + s - w * .6, y0 + hh); g.fill(); g.restore();
        f.fillStyle = `rgb(0,${10 + rnd() * 12 | 0},150)`; f.fillRect(x0, y0, w, hh);   // glass: very smooth, mirror-like
        // night: lit offices (cool white or warm), lights off, a few with the blinds down
        if (rnd() < floorLit) { e.fillStyle = warm ? ['#ffd59a', '#ffe2b8'][k] : ['#dfeaff', '#f2f6ff'][k]; e.fillRect(x0 + 2, y0 + 2, w - 4, hh - 4); }
      }
      // mullions (vertical) and transoms (horizontal): light aluminium, a little raised
      g.fillStyle = '#8a9298'; f.fillStyle = 'rgb(0,110,200)'; h.fillStyle = '#e0e0e0';
      for (const mx of [X, X + B / 2 - MU / 2, X + B - MU]) { g.fillRect(mx, Y, MU, B); f.fillRect(mx, Y, MU, B); h.fillRect(mx, Y, MU, B); }
      for (const ty of [Y, Y + B - SP - TR, Y + B - TR]) { g.fillRect(X, ty, B, TR); f.fillRect(X, ty, B, TR); h.fillRect(X, ty, B, TR); }
    }
  }
  // normal map from the height map: the mullions and transoms stand proud of the glass
  const hd = h.getImageData(0, 0, size, size).data, nc = mk(), n = nc.getContext('2d'), out = n.createImageData(size, size), od = out.data;
  const H = (x, y) => hd[((Math.min(size - 1, Math.max(0, y)) * size + Math.min(size - 1, Math.max(0, x))) << 2)] / 255;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * 2.2, dy = (H(x, y + 1) - H(x, y - 1)) * 2.2, l = Math.hypot(dx, dy, 1), i = (y * size + x) << 2;
    od[i] = (-dx / l * .5 + .5) * 255; od[i + 1] = (dy / l * .5 + .5) * 255; od[i + 2] = (1 / l * .5 + .5) * 255; od[i + 3] = 255;
  }
  n.putImageData(out, 0, 0);
  const tex = (cv, col) => { const t = new T.CanvasTexture(cv); if (col) srgb(t); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; };
  return [tex(C, true), tex(E, true), tex(F, false), tex(nc, false)];
}
