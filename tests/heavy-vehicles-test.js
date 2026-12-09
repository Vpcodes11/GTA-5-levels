// Trucks, motorbikes and the emergency services. VIEW=truck|bike looks at one in traffic; VIEW=fire blows up a car
// near the player and follows the fire engine to the wreck; VIEW=amb leaves two people lying in the street and
// watches the ambulance and paramedic. Prints the vehicles and calls as it goes.
// Run: node tests/heavy-vehicles-test.js <outdir> [hour, default 15]
const H = require(process.env.HARNESS || './harness.js'), fs = require('fs');
const [out = '.', HOUR = '15'] = process.argv.slice(2), VIEW = process.env.VIEW || 'truck';
(async () => {
  const { b, p, errs } = await H.open({ wait: 5000, q: '?q=low', manualFrames: true, w: +process.env.W || 640, h: +process.env.HH || 360 }); p.setDefaultTimeout(300000);
  await p.waitForFunction(() => window.__chars, null, { timeout: 180000 }); await p.evaluate(() => window.__manual && window.__manual());
  console.log(await p.evaluate(async h => {
    window.W = await import('/js/world.js'); const g = __game, base = g.camera.constructor.prototype.lookAt; window.__cam = { on: false, pos: [0, 0, 0], at: [0, 0, 0] };
    g.camera.lookAt = function (x, y, z) { const C = __cam; if (!C.on) return base.call(this, x, y, z); this.position.set(...C.pos); return base.call(this, ...C.at); };
    g.begin(false); g.S.hour = h; g.S.pos.set(24, 0, 40);
    window.HV = await import('/js/heavyVehicles.js'); window.CARS = await import('/js/cars.js'); window.PP = await import('/js/people.js'); return 'started';
  }, +HOUR));
  const steps = async n => { for (let k = 0; k < n; k++) await p.evaluate(h => { for (let i = 0; i < 30; i++) __game.step(.033); __game.S.hour = h; }, +HOUR); };
  await steps(10);
  console.log('mix', JSON.stringify(await p.evaluate(() => HV.heavyStats())));
  const shot = async name => { const u = await p.evaluate(() => { __frame(); return W.renderer.domElement.toDataURL('image/jpeg', .9); }); fs.writeFileSync(`${out}/heavy_${name}.jpg`, Buffer.from(u.split(',')[1], 'base64')); console.log('shot', name); };
  // follow a vehicle: the camera behind and beside it
  const follow = (side = 1, back = 9, up = 3.2) => p.evaluate(([side, back, up]) => { const c = window.__F; if (!c) return 'none';
    const fx = Math.sin(c.h), fz = Math.cos(c.h); __cam.on = true; __cam.pos = [c.x - fx * back + fz * side * 4, up, c.z - fz * back - fx * side * 4]; __cam.at = [c.x + fx * 2, 1.2, c.z + fz * 2]; __game.step(.033); return [c.heavy, c.x.toFixed(1), c.z.toFixed(1), c.v.toFixed(1)].join(' '); }, [side, back, up]);
  if (VIEW === 'truck' || VIEW === 'bike') {
    const ok = await p.evaluate(k => { window.__F = HV.heavyCars().find(c => c.heavy === k && !c.dead); if (!__F) return false; __game.S.pos.set(__F.x, 0, __F.z + 3); return true; }, VIEW);
    if (!ok) { console.log('no', VIEW); await b.close(); return; }
    const FS = process.env.SIDE ? [+process.env.SIDE, 1.5, 1.4] : [VIEW === 'bike' ? -.6 : 1, VIEW === 'bike' ? 5 : 10, VIEW === 'bike' ? 2 : 3.2];
    for (let i = 0; i < 25; i++) await follow(...FS);
    console.log(await follow(...FS)); await shot(VIEW + (process.env.SIDE ? '_side' : ''));
  } else {
    console.log(await p.evaluate(v => { const P = __game.S.pos;
      if (v === 'fire') { const c = CARS.cars.filter(c => c.kind === 'traffic' && !c.dead && !c.heavy).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; CARS.explode(c, false); window.__X = c; return 'wreck at ' + c.x.toFixed(1) + ',' + c.z.toFixed(1); }
      const w = PP.peds.filter(q => q.state === 'walk'), v0 = w.sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0], vs = [v0, w.filter(q => q !== v0).sort((a, b) => Math.hypot(a.x - v0.x, a.z - v0.z) - Math.hypot(b.x - v0.x, b.z - v0.z))[0]];
      for (const q of vs) { q.hp = 0; PP.knock(q, 0, 2, 0, 9); } window.__X = vs[0]; return 'down at ' + vs[0].x.toFixed(1) + ',' + vs[0].z.toFixed(1); }, VIEW));
    const unit = VIEW === 'fire' ? 'fire' : 'ambulance';
    let phase = '', shotDrive = false;
    for (let k = 0; k < 120; k++) {
      await steps(1);
      const st = await p.evaluate(u => { const c = HV.heavyCars().find(c => c.heavy === u && c.ems && (u === 'fire' || c.ems.call.victims.includes(__X))); window.__F = c; __game.S.pos.set(__X.x + 6, 0, __X.z + 6);
        return c ? c.ems.phase + ' ' + Math.hypot(c.x - __X.x, c.z - __X.z).toFixed(0) + 'm v' + c.v.toFixed(1) : JSON.stringify(HV.emergencyCalls()); }, unit);
      if (st !== phase && k % 4 === 0) console.log(k, st);
      if (!shotDrive && st.startsWith('drive') && parseInt(st.split(' ')[1]) < 80 && parseInt(st.split(' ')[1]) > 30) { for (let i = 0; i < 3; i++) await follow(1, 12, 3.5); await shot(VIEW + '_drive'); shotDrive = true; }
      if (st.startsWith('work')) {
        await steps(VIEW === 'fire' ? 6 : +(process.env.WAIT || 10));
        console.log('medic', await p.evaluate(() => { const m = __F.ems?.medic; return m ? [m.done, m.back, Math.hypot(m.p.x - __X.x, m.p.z - __X.z).toFixed(1), m.p.pk, __X.state].join(' ') : 'none'; }));
        // from up the road behind the vehicle, looking past it at the scene
        await p.evaluate(() => { const c = __F, X = __X, fx = Math.sin(c.h), fz = Math.cos(c.h), m = c.ems?.medic?.p, at = m && !c.ems.medic.done ? m : X;
          __cam.on = true; __cam.pos = [c.x - fx * 11 + fz * 2, 5.5, c.z - fz * 11 - fx * 2]; __cam.at = [(c.x + at.x) / 2, .8, (c.z + at.z) / 2];
          if (c.heavy === 'ambulance') { const dx = X.x - c.x, dz = X.z - c.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l; __cam.pos = [X.x + ux * 5 - uz * 3, 2.6, X.z + uz * 5 + ux * 3]; __cam.at = [(X.x * 2 + c.x) / 3, .9, (X.z * 2 + c.z) / 3]; } for (let i = 0; i < 3; i++) __game.step(.033); });
        await shot(VIEW + '_scene'); break;
      }
      phase = st;
    }
  }
  console.log('errors', errs.slice(0, 6)); await b.close();
})();
