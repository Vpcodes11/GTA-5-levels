// Plays Act 3 start to finish with shortcuts (teleporting, finishing fights instantly) and screenshots each cutscene.
// Run: node tests/act3-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({}); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a);
  await ev(async () => {
    const g = __game; window.C = await import('/js/cars.js'); window.P = await import('/js/police.js'); window.CS = await import('/js/cutscene.js');
    window.run = n => { for (let i = 0; i < n; i++) g.step(.033); };
    window.skip = () => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    window.walkTo = (x, z) => { g.S.pos.set(x, .2, z); g.S.vel.set(0, 0, 0); };
    window.meet = (x, z, dz) => { walkTo(x, z + dz); run(10); walkTo(x, z); run(4); return CS.cineOn(); };
    window.killGang = (leave = 0) => { const gang = g.agents.filter(a => a.team === 'gang' && a.hp > 0); gang.slice(leave).forEach(a => { a.hp = 0; a.state = 'down'; }); return gang.length; };
    window.objText = () => document.getElementById('obj').textContent;
    g.begin(false); g.S.hour = 15; g.S.missionIdx = 8; g.S.owned[1] = g.S.owned[2] = true; g.S.ammo.smg = 200;
  });
  const shot = async name => { await p.waitForTimeout(350); await p.screenshot({ path: out + '/' + name + '.png' }); };
  const finishCine = () => ev(() => { let n = 0; while (CS.cineOn() && n++ < 60) { run(12); skip(); } run(3); return CS.cineOn(); });
  const log = []; const L = (k, v) => { log.push([k, v]); console.log(k, JSON.stringify(v)); };

  // --- New Management: Hale's job, the timed van, the ambush
  L('hale intro', await ev(() => meet(110, 119.5, 16))); await ev(() => run(60)); await shot('act3_hale');
  await finishCine();
  const nm = await ev(() => {
    const S = __game.S, v = C.cars.find(k => k.keep && k.style === 'suv'); if (!v) return { van: false };
    const o1 = objText(); C.enterCar(v); run(5); const o2 = objText(); v.x = 198; v.z = -128; v.v = 0; v.h = Math.PI; run(5);
    return { van: true, o1, o2, cine: CS.cineOn(), gang: __game.agents.filter(a => a.team === 'gang').length };
  });
  L('New Management', nm); await ev(() => run(40)); await shot('act3_ambush');
  await finishCine();
  L('ambush done', await ev(() => { const S = __game.S, n = killGang(); run(10); const o = objText(); P.clearWanted(); if (S.myCar) C.exitCar(true); run(3); walkTo(-103.4, 52); run(10); return { n, o, idx: S.missionIdx }; }));

  // --- The Informant: Nico runs, the player catches him on foot
  L('dee intro', await ev(() => { run(30); return meet(-103.4, 60, 15); })); await finishCine();
  const inf = await ev(() => {
    const g = __game, S = g.S; walkTo(60, 118); run(5); const o1 = objText(); run(45);
    const nico = g.S.missionIdx === 9 && document.getElementById('obj').textContent; let moved = null;
    // find Nico by the objective target: the HUD shows his position; teleport beside him
    const t = window.__nico; return { o1, nico, idx: S.missionIdx };
  });
  L('Informant chase', inf);
  const caught = await ev(async () => {
    const M = await import('/js/missions.js'); const S = __game.S;
    // let Nico run a little, then catch up with him on foot
    let k = 0; while (!CS.cineOn() && k++ < 400 && S.missionIdx === 9) { const n = M.missionState()?.nico; if (n && k > 20) { S.pos.x += (n.x - S.pos.x) * .2; S.pos.z += (n.z - S.pos.z) * .2; } run(1); }
    return { frames: k, cine: CS.cineOn(), pos: [S.pos.x, S.pos.z].map(Math.round), o: objText(), bs: document.getElementById('bs').textContent };
  });
  L('Informant caught', caught); await ev(() => { run(30); skip(); run(60); }); await shot('act3_nico');
  await finishCine(); await ev(() => run(10)); L('after Informant idx', await ev(() => __game.S.missionIdx));

  // --- Hill Money: the villa, the alarm, Dee on the pier
  L('hill intro', await ev(() => { run(30); return meet(-103.4, 60, 15); })); await finishCine();
  const hm = await ev(() => {
    const g = __game, S = g.S; walkTo(44, -148); run(8); const guards = g.agents.filter(a => a.team === 'gang').length; const looks = g.agents.filter(a => a.team === 'gang' && a.rig).length;
    killGang(); run(10); walkTo(44, -164.7); run(8); const w = S.wanted; P.clearWanted(); run(3); walkTo(210, 182); run(6);
    return { guards, looks, wanted: w, cine: CS.cineOn(), idx: S.missionIdx };
  });
  L('Hill Money', hm); await ev(() => { run(30); skip(); run(50); }); await shot('act3_pier');
  await finishCine(); await ev(() => run(10)); L('after Hill Money idx', await ev(() => __game.S.missionIdx));

  // --- Harbor Lights: the docks at night, Hale's cruiser, the ending
  L('harbor intro', await ev(() => { run(30); return meet(186, 128, 16); })); await finishCine();
  const hl = await ev(() => {
    const g = __game, S = g.S; const hour = S.hour; walkTo(230, 140); run(5); const crew = killGang(2); run(10);
    const hc = C.cars.find(k => k.keep && k.race && !k.ems); run(90); const moved = hc ? Math.round(Math.hypot(hc.x - 276, hc.z - 112.9)) : -1;
    return { hour: +hour.toFixed(1), crew, car: !!hc, moved, police: hc && hc.police, o: objText() };
  });
  L('Harbor Lights', hl); await shot('act3_chase');
  await ev(() => { const hc = C.cars.find(k => k.keep && k.race && !k.ems); if (hc) hc.hp = 40; run(5); });
  L('ending cine', await ev(() => CS.cineOn()));
  await ev(() => { run(30); skip(); run(10); skip(); run(10); skip(); run(10); skip(); run(60); }); await shot('act3_ortega');
  await ev(() => { let n = 0; while (CS.cineOn() && n++ < 12 && !/quiet again/.test(document.getElementById('bs').textContent)) { run(12); skip(); } run(150); }); await shot('act3_end');
  await finishCine(); await ev(() => run(30));
  L('end idx', await ev(() => __game.S.missionIdx));
  console.log(JSON.stringify(log)); console.log('errors', errs.filter(e => !/404|ERR_FAILED/.test(e)));
  await b.close();
})();
