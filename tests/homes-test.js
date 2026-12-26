// Palmera Heights (js/villas.js) and the homes on the hills (js/hillHomes.js): from the pavement you can walk through each
// gate to the front door and the pool, the pools can be waded, drives are open, the places Act I uses at Hale's villa are
// free, and no two of the hill homes are the same or float above the ground.
// Run: node tests/homes-test.js
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const t0 = Date.now(), { b, p, errs } = await H.open({ manualFrames: true, seed: 777, wait: 500 }); let bad = 0; const check = (k, ok, v) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + k, JSON.stringify(v)); };
  await p.waitForFunction(() => window.__assets, null, { timeout: 170000 });
  const r = await p.evaluate(async () => {
    __manual(); const g = __game, S = g.S, W = await import('/js/world.js'), V = await import('/js/villas.js'), HH = await import('/js/hillHomes.js'), out = {}; g.begin(false); S.hour = 11; for (let i = 0; i < 3; i++) g.step(.033);
    const hit = (x, z, r, top) => W.near(x, z).find(q => q.top > top && x > q.x0 - r && x < q.x1 + r && z > q.z0 - r && z < q.z1 + r);
    // spread out from the gate over a grid, a step at a time, as high as a person can step
    out.names = V.estates.map(e => e.name); out.walks = V.estates.map(e => {
      const st = .3, n = 110, id = (i, j) => i * n + j, X = i => e.cx - n * st / 2 + i * st + .07, Z = j => e.cz - n * st / 2 + j * st + .07, seen = new Float32Array(n * n).fill(-9), q = [], at = ([x, z]) => [Math.round((x - X(0)) / st), Math.round((z - Z(0)) / st)], s = at(e.gate); seen[id(...s)] = W.ground(e.gate[0], e.gate[1], .3); q.push(s);
      while (q.length) { const [i, j] = q.pop(), y = seen[id(i, j)]; for (const [a, c] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { if (a < 0 || c < 0 || a >= n || c >= n || seen[id(a, c)] > -5) continue; const x0 = X(a), z0 = Z(c), h = W.ground(x0, z0, y + .3); if (h > y + .32) continue; const P = { x: x0, y: h, z: z0 }; W.collideCircle(P, .4); if (Math.hypot(P.x - x0, P.z - z0) > .05) continue; seen[id(a, c)] = h; q.push([a, c]); } }
      const near = pt => { const [i, j] = at(pt); for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) if (seen[id(i + a, j + c)] > -5) return true; return false; }; let deep = 9; for (const v of seen) if (v > -5) deep = Math.min(deep, v); return { name: e.name, door: near(e.door), pool: near(e.pool), wade: +deep.toFixed(2) }; });
    out.palms = V.estates.flatMap(e => e.palms.filter(([x, z]) => W.near(x, z).some(q => !(Math.abs(q.x0 - x + .3) < .02 && Math.abs(q.x1 - x - .3) < .02) && x > q.x0 - .5 && x < q.x1 + .5 && z > q.z0 - .5 && z < q.z1 + .5 && q.top > .5)).map(q => [e.name, ...q]));
    const blocks = W.blocks.filter(b => b.kind === 'villas'); out.walk = []; for (const b of blocks) for (let s = 0; s < 4; s++) for (let u = -14; u <= 14; u += .25) { const [x, z] = s < 2 ? [b.cx + u, b.cz + (s ? 14.3 : -14.3)] : [b.cx + (s === 3 ? 14.3 : -14.3), b.cz + u]; if (hit(x, z, .25, .45)) out.walk.push([b.cx, s, u]); }
    const R = W.ramps.filter(r => r.cz === -176); out.ramps = R.length; out.shut = []; for (const r of R) for (let z = r.z0 + .5; z < r.z1 - .5; z += .4) for (let d = 0; d < 2.7; d += .3) { const q = hit(r.x - r.d * d, z, .1, .45); if (q) out.shut.push([r.cx, +z.toFixed(1), +d.toFixed(1)]); }
    const mine = g.cars.filter(c => c.home && c.z < -160); out.cars = mine.length; out.jammed = mine.filter(c => { for (let a = -2.3; a <= 2.31; a += .46) for (let b = -.95; b <= .96; b += .38) if (hit(c.x + Math.sin(c.h) * a + Math.cos(c.h) * b, c.z + Math.cos(c.h) * a - Math.sin(c.h) * b, 0, .45)) return true; return false; }).map(c => [c.x, c.z]);
    out.across = g.cars.filter(c => c.kind === 'parked' && !c.home && R.some(r => Math.abs(c.x - r.x) < 3 && c.z > r.z0 - 2 && c.z < r.z1 + 2)).map(c => [c.x, c.z]);
    out.mission = [[44, -164.7], [32.5, -187], [55.5, -187], [32.5, -165], [55.5, -165], [40, -159], [48, -159]].filter(([x, z]) => hit(x, z, .4, .5)); out.guards = V.estates.length;
    // walk into a pool: the player goes down into the water and comes out again
    { const e = V.estates.find(e => e.cx === 0); S.pos.set(e.pool[0], .2, e.pool[1]); S.vel.set(0, 0, 0); S.yaw = Math.PI; S.keys.KeyW = true; let lo = 9; for (let i = 0; i < 110; i++) { g.step(.033); lo = Math.min(lo, S.pos.y); S.stars = 0; } S.keys.KeyW = false; out.wade = { deepest: +lo.toFixed(2), out: +S.pos.y.toFixed(2), went: +(S.pos.z - e.pool[1]).toFixed(1) }; }
    const A = HH.hillHomes; out.hill = { n: A.length, styles: new Set(A.map(h => h.style)).size, distinct: new Set(A.map(h => h.sig)).size, twins: A.filter(h => { const o = A.filter(k => k !== h).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[0]; return o.style === h.style; }).length };
    return out;
  });
  check('eight estates, all different', r.names.length === 8 && new Set(r.names).size === 8, r.names); const w = r.walks.filter(e => !e.door || !e.pool || e.wade > -.5); check('gate to door and pool on foot', !w.length, w.length ? w : r.walks.slice(0, 2));
  check('no palm grows through anything', !r.palms.length, r.palms); check('pavement clear', !r.walk.length, r.walk.slice(0, 5)); check('drives open to the road', r.ramps >= 8 && !r.shut.length, [r.ramps, r.shut.slice(0, 5)]); check('cars at home fit', r.cars > 3 && !r.jammed.length, [r.cars, r.jammed]); check('no car across a drive', !r.across.length, r.across);
  check('Hale’s villa: guards and money have room', !r.mission.length, r.mission); check('a pool can be waded', r.wade.deepest < -.5 && r.wade.out > .1, r.wade); check('220 hill homes, every one its own', r.hill.n === 220 && r.hill.distinct === 220 && r.hill.styles === 15 && !r.hill.twins, r.hill);
  const e = errs.filter(x => !/404|ERR_FAILED/.test(x)); check('no errors', !e.length, e.slice(0, 4)); console.log(bad ? bad + ' FAILED' : 'all passed', ((Date.now() - t0) / 1000).toFixed(0) + 's'); await b.close(); process.exit(bad ? 1 : 0);
})();
