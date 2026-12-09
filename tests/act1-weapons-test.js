// Act 1 with the new opening cutscenes (shortcuts: teleporting, instant fights), plus shooting with each weapon model and a respray.
// Run: node tests/act1-weapons-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({}); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  await ev(async () => {
    const g = __game; window.C = await import('/js/cars.js'); window.P = await import('/js/police.js'); window.CS = await import('/js/cutscene.js'); window.CB = await import('/js/combat.js');
    window.run = n => { for (let i = 0; i < n; i++) g.step(.033); };
    window.skipAll = () => { let n = 0; while (CS.cineOn() && n++ < 40) { run(12); dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); } run(3); return n; };
    window.at = (x, z) => { g.S.pos.set(x, .2, z); g.S.vel.set(0, 0, 0); };
    window.start = (x, z) => { at(x, z + 12); run(8); at(x, z); run(4); const c = CS.cineOn(); skipAll(); return c; };
    window.car = (x, z) => { const S = g.S; if (S.myCar) C.exitCar(true); run(2); const c = C.makeCar(x, z, 0, 'parked'); C.enterCar(c); run(2); return c; };
    g.begin(false); g.S.hour = 14;
  });
  // The Setup: drive to the garage, then lose the cops
  L('Setup', await ev(() => { const S = __game.S, cine = start(-22, 119.5); car(-22, 110); const c = S.myCar; c.x = 112.9; c.z = -44; run(10); const w = S.wanted; P.clearWanted(); run(5); return { cine, w, idx: S.missionIdx, model: !!c.model }; }));
  // Getaway Driver: stop at the bank, wait for Dee, lose the cops, reach the hideout
  L('Getaway', await ev(() => { const S = __game.S; C.exitCar(true); run(3); const cine = start(-28.6, 8); car(-19.1, 0); run(5); S.myCar.v = 0; run(300); const w = S.wanted; P.clearWanted(); run(3); S.myCar.x = -107.1; S.myCar.z = 44; S.myCar.v = 0; run(10); return { cine, w, idx: S.missionIdx }; }));
  // Saltdogs: shoot one gang member for real with the pistol, finish the rest
  L('Saltdogs', await ev(() => { const g = __game, S = g.S; C.exitCar(true); run(3); const cine = start(-103.4, 44); const gang = g.agents.filter(a => a.team === 'gang'); const a = gang[0];
    at(a.x + 6, a.z); S.weapon = 1; run(2); const hp0 = a.hp; S.yaw = Math.atan2(S.pos.x - a.x, S.pos.z - a.z); S.pitch = .05; S.aiming = true; let shots = 0;
    for (let i = 0; i < 40 && a.hp === hp0; i++) { g.fire(); run(10); shots++; S.firing = false; }
    const hit = a.hp < hp0; for (const x of gang) { x.hp = 0; x.state = 'down'; } S.aiming = false; run(10); return { cine, hit, shots, idx: S.missionIdx }; }));
  await ev(() => { const g = __game, S = g.S; S.health = 100; S.owned[2] = true; S.ammo.smg = 90; S.weapon = 2; S.aiming = true; at(-90, 60); S.yaw = .4; S.pitch = .1; run(20); });
  await p.waitForTimeout(300); await p.screenshot({ path: out + '/weapon_smg.png' });
  await ev(() => { const S = __game.S; S.weapon = 1; run(10); }); await p.waitForTimeout(300); await p.screenshot({ path: out + '/weapon_pistol.png' });
  await ev(() => { __game.S.aiming = false; run(3); });
  // Harbor Run: start the race, then jump the player's car through the checkpoints
  L('Harbor Run', await ev(() => { const g = __game, S = g.S; const w0 = S.wanted, inCar = !!S.myCar; const cine = start(66, 119.5); const diag = { w0, inCar, pos: [S.pos.x, S.pos.z].map(Math.round), wanted: S.wanted, obj: document.getElementById("obj").textContent }; run(130); const R = []; let k = 0;
    while (S.missionIdx === 3 && k++ < 30) { const o = document.getElementById('obj').textContent; const m = /checkpoint (\d+)\/(\d+)/.exec(o); if (!m) { run(5); continue; }
      const mk = __game; const t = window.__cp || null; run(1); const c = S.myCar; const cps = [[1, 6], [1, 2], [4, 2], [4, 0], [7, 0], [7, 4], [6, 4], [6, 6]].map(n => [(n[0] - 3.5) * 44, (n[1] - 3.5) * 44]).concat([[70, 110]]);
      const i = +m[1] - 1; c.x = cps[i][0]; c.z = cps[i][1]; c.v = 0; run(2); }
    return { cine, diag, idx: S.missionIdx, sport: S.myCar && S.myCar.style, model: !!(S.myCar && S.myCar.model) }; }));
  // Respray a modelled car
  L('Respray', await ev(() => { const S = __game.S; const c = S.myCar || car(66, 10); c.hp = 50; const col = c.model ? null : 0; S.money = 1000; c.x = 66; c.z = 0; c.v = 0; run(10); return { hp: c.hp, money: S.money }; }));
  console.log('errors', errs.filter(e => !/404|ERR_FAILED/.test(e)));
  await b.close();
})();
