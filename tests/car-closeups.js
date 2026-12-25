// Close-ups of every car type, parked in a row on the beach. DRV=1: with drivers in and the brakes on.
// Run: [DRV=1] node tests/car-closeups.js <outdir> <hour> [shot,...]
const H = require(process.env.HARNESS || './harness.js');
(async () => { const out = process.argv[2], hour = +process.argv[3], only = process.argv[4] && process.argv[4].split(',');
  const { b, p, errs } = await H.open({ seed: 777, manualFrames: true }); p.setDefaultTimeout(200000);
  await p.waitForFunction(() => window.__chars && window.__assets, null, { timeout: 150000 });
  console.log(await p.evaluate(async ([hour, DRV]) => { const g = __game, S = g.S, C = await import('/js/cars.js'), V = await import('/js/vehicleModels.js'); g.begin(false); g.pl.g.visible = false;
    window.__manual(); const base = g.camera.constructor.prototype.lookAt; window.__v = [[-22, 2, 60], [-22, 1, 40]]; g.camera.lookAt = function () { this.position.set(...__v[0]); return base.call(this, ...__v[1]); };
    for (const id of ['hud', 'say', 'toast', 'obj', 'prompt']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; }
    S.pos.set(-32, .2, 124); S.hour = hour; for (const c of [...g.cars]) if (Math.hypot(c.x + 22, c.z - 119) < 60) C.removeCar(c);
    const want = [['sedan', 0x2f6db3], ['suv', 0xf2f2ee], ['pickup', 0xc8312b], ['van', 0xf2f2ee], ['hatch', 0xe6b422], ['taxi', 0], ['sport', 0xc8312b], ['police', 0]]; window.__made = [];
    want.forEach(([st, col], i) => { let c, n = 0; const x = -52 + i * 7, z = 141; do { if (c) C.removeCar(c); c = C.makeCar(x, z, .6, st === 'police' ? 'police' : st === 'sport' ? 'parked' : 'traffic', col, st === 'sport'); } while (st !== 'police' && st !== 'sport' && c.style !== st && n++ < 200); c.driver = !!DRV; c.ai = null; __made.push(c); });
    for (let i = 0; i < 10; i++) { S.hour = hour; g.step(.033); } return JSON.stringify(__made.map(c => [c.style, c.hp, c.hl, c.hw])) + __made.map(c => c.style + ':' + c.x.toFixed(1)).join(' '); }, [hour, process.env.DRV]));
  const near = (x, a, d, h = 1.3) => [[x + Math.sin(a) * d, h, 141 + Math.cos(a) * d], [x, .75, 141]], h = .6;
  const shots = { hatchF: near(-24, h + .5, 4.6), hatchR: near(-24, h + 3.6, 4.6), suvF: near(-45, h + .5, 5), suvR: near(-45, h + 3.6, 5), vanF: near(-31, h + .5, 5.6), pickF: near(-38, h + .5, 5.2), sedF: near(-52, h + .5, 4.8), sedR: near(-52, h + 3.6, 4.8), spoF: near(-10, h + .5, 4.6), spoR: near(-10, h + 3.6, 4.6), polF: near(-3, h + .6, 5), polR: near(-3, h + 3.7, 5), taxS: near(-17, h + 1.6, 5), taxF: near(-17, h + .45, 4.6), sedC: [[-50.2, 1.5, 143.6], [-52, 1.1, 141.2]], hatC: [[-22.0, 1.5, 143.6], [-24, 1.1, 141]], rowN: [[-20, 2.2, 153], [-28, .6, 141]] };
  const bad = () => errs.filter(e => !/404|ERR_FAILED/.test(e)); if (bad().length) { console.log(bad().slice(0, 3)); process.exit(1); }
  for (const [n, v] of Object.entries(shots)) { if (only && !only.includes(n)) continue; await p.evaluate(([v, hour]) => { window.__v = v; for (let i = 0; i < 3; i++) { __game.S.hour = hour; for (const c of __made) c.ax = __v[2] || 0; __game.step(.001); } }, [v, hour]); await p.evaluate(() => { __frame(); __frame(); }); await p.screenshot({ path: `${out}/${n}.png` }); }
  console.log(errs.filter(e => !/404|ERR_FAILED/.test(e)).slice(0, 4)); await b.close(); })();
