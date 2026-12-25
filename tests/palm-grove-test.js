// Palm Grove's houses (js/palmGrove.js): every front door can be reached on foot, drives run down to the road through a
// real gap in the kerb, nothing stands in a drive or on the pavement, and the cars at home fit where they are parked.
// Run: node tests/palm-grove-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const t0 = Date.now(), { b, p, errs } = await H.open({ manualFrames: true, seed: 777, wait: 500 }), L = (k, v) => console.log(k, JSON.stringify(v)); let bad = 0; const check = (k, ok, v) => { if (!ok) bad++; L((ok ? 'ok   ' : 'FAIL ') + k, v); };
  await p.waitForFunction(() => window.__assets, null, { timeout: 170000 });
  const r = await p.evaluate(async () => {
    __manual(); const g = __game, S = g.S, W = await import('/js/world.js'), G = await import('/js/palmGrove.js'), C = await import('/js/cars.js'), out = {};
    g.begin(false); S.hour = 11; for (let i = 0; i < 5; i++) g.step(.033);
    out.stats = { ...G.groveStats, ms: Math.round(G.groveStats.ms) }; out.homes = G.homes.length; out.ramps = W.ramps.length; out.drops = G.homeDrops.length;
    // walk from the pavement straight up every front path; the walls must stop you at the door, on the porch's floor
    out.walks = G.homes.map(h => { S.pos.set(h.x + h.f * .7, .2, h.z); S.vel.set(0, 0, 0); S.yaw = h.f > 0 ? Math.PI / 2 : -Math.PI / 2; S.keys.KeyW = true; let top = 0; for (let i = 0; i < 90; i++) { g.step(.033); top = Math.max(top, S.pos.y); S.stars = 0; } S.keys.KeyW = false; return { no: h.no, kind: h.kind, went: +((h.x - S.pos.x) * h.f).toFixed(2), path: +h.path.toFixed(2), up: +top.toFixed(2), floor: +h.floor.toFixed(2) }; });
    // the pavement: a clear band for people round every block
    const blocks = W.blocks.filter(b => b.kind === 'houses'), hit = (x, z, r, top) => W.near(x, z).find(q => q.top > top && x > q.x0 - r && x < q.x1 + r && z > q.z0 - r && z < q.z1 + r); out.blocked = [];
    for (const b of blocks) for (let s = 0; s < 4; s++) for (let u = -14; u <= 14; u += .25) { const [x, z] = s < 2 ? [b.cx + u, b.cz + (s ? 14.3 : -14.3)] : [b.cx + (s === 3 ? 14.3 : -14.3), b.cz + u]; if (hit(x, z, .25, .45)) out.blocked.push([b.cz, s, u]); }
    // the drives: open from the road to 5 m in; on the ramp the ground slopes from the road to the pavement
    out.shut = []; for (const r of W.ramps) for (let z = r.z0 + .5; z < r.z1 - .5; z += .4) for (let d = 0; d < 2.7; d += .3) { const q = hit(r.x - r.d * d, z, .1, .45); if (q) out.shut.push([r.cz, r.d, +z.toFixed(1), +d.toFixed(1), q.top]); }
    { const r = W.ramps[0], z = (r.z0 + r.z1) / 2; out.slope = [0, .3, .6, .9, 1.2, 1.5].map(d => +W.ground(r.x - r.d * (d + .01), z, .3).toFixed(3)); out.kerb = +W.ground(r.x - r.d * .3, r.z1 + 1.2, .3).toFixed(3); }
    // cars at home: nothing solid inside the car's outline
    const mine = g.cars.filter(c => c.home); out.cars = mine.length; out.jammed = mine.flatMap(c => { const o = []; for (let a = -2.3; a <= 2.31; a += .46) for (let b = -.95; b <= .96; b += .38) { const x = c.x + Math.sin(c.h) * a + Math.cos(c.h) * b, z = c.z + Math.cos(c.h) * a - Math.sin(c.h) * b, q = hit(x, z, 0, .45); if (q) { o.push([c.style, +c.x.toFixed(1), +c.z.toFixed(1), +a.toFixed(1), +b.toFixed(1), +q.top.toFixed(2)]); break; } } return o.slice(0, 1); });
    out.across = g.cars.filter(c => c.kind === 'parked' && !c.home && W.ramps.some(r => Math.abs(c.x - r.x) < 3 && c.z > r.z0 - 2 && c.z < r.z1 + 2)).map(c => [+c.x.toFixed(1), +c.z.toFixed(1)]);
    // drive in from the road: the body follows the ramp, no jolt; the same over the kerb beside it gives one
    const drive = z => { for (const c of [...g.cars]) if (c !== S.myCar && Math.hypot(c.x - out.at.x, c.z - z) < 14) C.removeCar(c); let c = S.myCar; if (!c) { c = C.makeCar(out.at.x + out.at.d * 6, z, 0, 'parked'); C.enterCar(c); } c.x = out.at.x + out.at.d * 5; c.z = z; c.h = -out.at.d * Math.PI / 2; c.v = 5; c.yv = c.sa = c.by = c.byv = 0; c.onS = false; S.keys.KeyW = true; let jolt = 0, last = 0, jump = 0; for (let i = 0; i < 26; i++) { g.step(.033); jolt = Math.max(jolt, c.by); const y = c.g.position.y - c.by - Math.abs(c.roll) * .35; jump = Math.max(jump, Math.abs(y - last)); last = y; } S.keys.KeyW = false; return { jolt: +jolt.toFixed(3), biggestStep: +jump.toFixed(3), endY: +last.toFixed(2), in: +((out.at.x - c.x) * out.at.d).toFixed(1) }; };
    out.at = W.ramps.find(r => r.cz === 88 && r.d === -1); out.driveIn = drive((out.at.z0 + out.at.z1) / 2); { const b = { cx: -176, cz: 88 }, run = W.kerbRuns(b, -1, -9, 9).sort((p, q) => q[1] - q[0] - p[1] + p[0])[0]; out.overKerb = drive(88 + (run[0] + run[1]) / 2); }
    // the outside stair of the flats leads up to the landing
    { const h = G.homes.find(h => h.kind === 'dingbat'), st = W.near(h.x - h.f * 6.3, h.z - 6.16).concat(W.near(h.x - h.f * 6.3, h.z + 6.16)).filter(q => q.top > 2.9 && q.top < 3.2 && q.x1 - q.x0 > 1 && q.z1 - q.z0 < 1.1)[0]; out.stair = st ? (() => { const z = (st.z0 + st.z1) / 2; S.pos.set(h.x - h.f * 5.2, .2, z); S.vel.set(0, 0, 0); S.yaw = h.f > 0 ? Math.PI / 2 : -Math.PI / 2; if (S.myCar) C.exitCar(S.myCar); S.pos.set(h.x - h.f * 5.2, .2, z); S.keys.KeyW = true; let top = 0; for (let i = 0; i < 80; i++) { g.step(.033); top = Math.max(top, S.pos.y); } S.keys.KeyW = false; return { up: +top.toFixed(2), landing: +st.top.toFixed(2), x: +S.pos.x.toFixed(1) }; })() : null; }
    return out;
  });
  L('stats', r.stats); check('24 homes on 6 blocks', r.homes === 24, [r.homes, r.ramps + ' ramps', r.drops + ' power drops']);
  // (the modern houses have no porch: their floor starts at the door)
  const short = r.walks.filter(w => w.kind !== 'dingbat' && (w.went < w.path - .6 || w.kind !== 'modern' && w.up < w.floor - .12)); check('every front door can be walked to', !short.length, short.length ? short : r.walks.slice(0, 4));
  check('pavement clear for people', !r.blocked.length, r.blocked.slice(0, 6)); check('drives open to the road', !r.shut.length, r.shut.slice(0, 6)); check('ramp slopes, kerb does not', r.slope[0] < .06 && r.slope[4] > .16 && r.kerb === .18, [r.slope, r.kerb]);
  check('cars at home fit', r.cars > 5 && !r.jammed.length, [r.cars, r.jammed]); check('no car parked across a drive', !r.across.length, r.across); check('smooth up the drive, a jolt over the kerb', r.driveIn.jolt < .01 && r.driveIn.biggestStep < .08 && r.overKerb.jolt > .01, [r.driveIn, r.overKerb]);
  check('the stair up the flats can be climbed', r.stair && r.stair.up > r.stair.landing - .1, r.stair);
  const e = errs.filter(x => !/404|ERR_FAILED/.test(x)); check('no errors', !e.length, e.slice(0, 4)); console.log(bad ? bad + ' FAILED' : 'all passed', ((Date.now() - t0) / 1000).toFixed(0) + 's'); await b.close(); process.exit(bad ? 1 : 0);
})();
