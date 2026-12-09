// Driving feel: body lean, handbrake drifts, slip, skid marks, tyre smoke and the speed-sensitive chase camera.
// Run: node tests/driving-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({}); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  const shot = async n => { await p.waitForTimeout(350); await p.screenshot({ path: out + '/' + n + '.png' }); };
  await ev(async () => {
    const g = __game, S = g.S; window.C = await import('/js/cars.js'); window.SK = await import('/js/skids.js');
    window.run = (n, f) => { for (let i = 0; i < n; i++) { if (f) f(i); g.step(.033); } };
    g.begin(false); S.hour = 13;
    for (const c of [...g.cars]) if (Math.abs(c.x - 22) < 10 && c.z < 80 && c.z > -120) C.removeCar(c);
    const c = C.makeCar(22, 60, Math.PI, 'parked'); C.enterCar(c); S.lookIdle = 5; run(3);
  });
  // straight-line acceleration: the nose lifts, the camera pulls back and widens
  L('accelerate', await ev(() => { const S = __game.S, K = S.keys, c = S.myCar, f0 = __game.camera.fov, d0 = S.camDist; let pitchMin = 0;
    K.KeyW = true; run(60, () => { S.lookIdle = 5; pitchMin = Math.min(pitchMin, c.pitch); });
    return { v: +c.v.toFixed(1), pitchUp: +pitchMin.toFixed(3), fov: [+f0.toFixed(1), +__game.camera.fov.toFixed(1)], camDist: [+d0.toFixed(1), +S.camDist.toFixed(1)], slip: +c.slip.toFixed(2) }; }));
  // braking dips the nose
  L('brake', await ev(() => { const S = __game.S, K = S.keys, c = S.myCar; let pitchMax = 0; K.KeyW = false; K.KeyS = true;
    run(12, () => { pitchMax = Math.max(pitchMax, c.pitch); }); K.KeyS = false; return { v: +c.v.toFixed(1), pitchDown: +pitchMax.toFixed(3) }; }));
  // speed back up, then a handbrake turn: slip, roll, skid marks and smoke
  const drift = await ev(() => { const S = __game.S, K = S.keys, c = S.myCar; K.KeyW = true; run(30, () => { S.lookIdle = 5; });
    let slipMax = 0, rollMax = 0, saMax = 0; const n0 = SK.skidCount();
    K.KeyA = true; K.Space = true; run(16, () => { slipMax = Math.max(slipMax, c.slip); rollMax = Math.max(rollMax, Math.abs(c.roll)); saMax = Math.max(saMax, Math.abs(c.sa)); });
    return { slipMax: +slipMax.toFixed(2), rollMax: +rollMax.toFixed(3), slipAngle: +saMax.toFixed(2), marks: SK.skidCount() - n0, v: +c.v.toFixed(1) }; });
  L('drift', drift);
  await ev(() => { const S = __game.S; S.yaw = S.myCar.h + Math.PI + .9; S.pitch = .35; S.lookIdle = 0; run(1); }); await shot('drive_drift');
  // let go: grip returns, slip fades
  L('recover', await ev(() => { const S = __game.S, K = S.keys, c = S.myCar; K.KeyA = false; K.Space = false; K.KeyW = false; run(60); return { slip: +c.slip.toFixed(2), sa: +c.sa.toFixed(3), roll: +c.roll.toFixed(3) }; }));
  // a normal turn at speed leans the body but barely slides
  L('turn', await ev(() => { const S = __game.S, K = S.keys, c = S.myCar; c.h = Math.PI; c.sa = 0; c.x = 22; c.z = 60; c.v = 0; K.KeyW = true; run(40);
    let rollMax = 0, slipMax = 0; K.KeyD = true; run(15, () => { rollMax = Math.max(rollMax, Math.abs(c.roll)); slipMax = Math.max(slipMax, c.slip); }); K.KeyD = false; K.KeyW = false;
    return { rollMax: +rollMax.toFixed(3), slipMax: +slipMax.toFixed(2) }; }));
  await ev(() => { const S = __game.S; S.yaw = S.myCar.h + Math.PI; S.pitch = .2; run(1); }); await shot('drive_lean');
  L('every car has slip', await ev(() => __game.cars.every(c => typeof c.slip === 'number' && c.slip >= 0 && c.slip <= 1)));
  console.log('errors', errs);
  await b.close();
})();
