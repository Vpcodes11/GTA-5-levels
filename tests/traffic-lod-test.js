// Far traffic as low-poly stand-ins: cost of a frame with and without them at the same moment, near cars still
// detailed, colours kept, and a look down a long avenue. Run: node tests/traffic-lod-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({ seed: 7 }); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  const shot = async n => { await p.waitForTimeout(350); await p.screenshot({ path: out + '/' + n + '.png', timeout: 180000 }); };
  await ev(async () => { const g = __game, S = g.S; window.C = await import('/js/cars.js'); window.W = await import('/js/world.js'); window.PO = await import('/js/post.js');
    window.run = n => { for (let i = 0; i < n; i++) g.step(.033); }; g.begin(false); S.hour = 12; run(3);
    const c = C.makeCar(24.9, 100, Math.PI, 'parked', 0x2f6db3); C.enterCar(c); S.lookIdle = 5; run(30);
    window.cost = () => { const R = W.renderer; R.info.autoReset = false; R.info.reset(); PO.render(); const r = { calls: R.info.render.calls, tris: +(R.info.render.triangles / 1e6).toFixed(2) }; R.info.autoReset = true; return r; }; });
  await p.waitForTimeout(3000);
  L('stand-ins', await ev(() => { const S = __game.S; run(2); const cam = __game.camera.position;
    const far = C.cars.filter(c => c.far), near = C.cars.filter(c => !c.far && c.g.visible && c.style !== 'bus');
    const withLod = cost(); const lod = C.DRAW.lod; C.DRAW.lod = 1e5; run(1); const without = cost(); C.DRAW.lod = lod; run(1);
    const colourOk = far.filter(c => c.style !== 'taxi').every(c => c.lod.userData.paint.material.color.getHex() === c.color || c.dead);
    return { farCars: far.length, nearDetailed: near.length, withStandIns: withLod, allDetailed: without, coloursKept: colourOk, kinds: [...new Set(far.map(c => c.style))] }; }));
  await ev(() => { const S = __game.S; S.yaw = S.myCar.h + Math.PI; S.pitch = .08; S.camDist = 7; run(2); }); await shot('lod_avenue');
  console.log('errors', errs); await b.close();
})();
