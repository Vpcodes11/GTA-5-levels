// Pedestrians, police on foot and gang members with real characters: walking, aiming, knocked down.
const H = require('./harness.js');
const tag = process.argv[2] || 'p';
(async () => {
  const { b, p, errs } = await H.open({ wait: 6000, q: '?q=' + (process.env.Q || 'medium'), manualFrames: true }); p.setDefaultTimeout(240000);
  await p.waitForFunction(() => window.__chars, null, { timeout: 180000 });
  await p.evaluate(() => window.__manual());
  const log = async (fn, a) => console.log(await p.evaluate(fn, a));
  const shot = async (name, clip) => { await p.evaluate(() => window.__frame && window.__frame()); await p.screenshot({ path: tag + '_' + name + '.png', clip, timeout: 240000 }); };
  await p.evaluate(() => {
    const g = __game, base = g.camera.constructor.prototype.lookAt;
    window.__cam = { on: false };
    g.camera.lookAt = function (x, y, z) { const C = __cam; if (!C.on) return base.call(this, x, y, z); const t = C.t; const F = (t.g ? t.g.rotation.y : 0) + C.a;
      this.position.set(t.x + Math.sin(F) * C.d, (t.y || 0) + C.h, t.z + Math.cos(F) * C.d); return base.call(this, t.x, (t.y || 0) + C.ly, t.z); };
    window.__steps = n => { for (let i = 0; i < n; i++) __game.step(.033); };
    g.begin(false); g.S.hour = 15.6; __steps(20);
  });
  await log(() => 'characters loaded: ' + JSON.stringify(window.__chars) + '; peds with rigs ' + __game.peds.filter(q => q.rig).length + '/' + __game.peds.length);
  const parts = (process.argv[3] || 'peds,cops,gang').split(',');
  if (parts.includes('peds')) {
  // a walking pedestrian, then a group on the sidewalk
  await p.evaluate(() => { const S = __game.S, q = __game.peds.filter(q => q.rig && q.state === 'walk').sort((a, b) => Math.hypot(a.x - S.pos.x, a.z - S.pos.z) - Math.hypot(b.x - S.pos.x, b.z - S.pos.z))[0];
    window.__q = q; Object.assign(__cam, { on: true, t: q, a: .6, d: 2.6, h: 1.5, ly: 1.05 }); __steps(8); });
  await shot('ped_walk_close');
  await p.evaluate(() => { Object.assign(__cam, { a: 2.6, d: 2.4, h: 1.6 }); __steps(10); });
  await shot('ped_walk_back');
  // three more pedestrians of different kinds, wherever they are walking
  for (let k = 1; k <= 3; k++) {
    await p.evaluate(k => { const S = __game.S, used = window.__used || (window.__used = new Set([__q.rig.obj.children[0].uuid]));
      const q = __game.peds.filter(q => q.rig && q.state === 'walk' && q !== __q).find(q => { const id = q.slotName || q.rig.src || q.rig.obj.userData.slot; return true; });
      const pool = __game.peds.filter(q => q.rig && q.state === 'walk'); const pick = pool[(k * 7) % pool.length];
      Object.assign(__cam, { on: true, t: pick, a: .5 + k * .4, d: 2.8, h: 1.45, ly: 1.0 }); __steps(6); }, k);
    await shot('ped_walk_' + k);
  }
  }
  if (parts.includes('cops')) {
  // police on foot: a wanted level brings cruisers whose officers get out
  await p.evaluate(async () => { const S = __game.S, P = await import('/js/police.js'); __cam.on = false; P.crime(2); __steps(160); });
  await log(() => 'cops on foot ' + __game.agents.filter(a => a.team === 'cop').length + ', with rigs ' + __game.agents.filter(a => a.team === 'cop' && a.rig).length);
  await p.evaluate(async () => { const S = __game.S, C = await import('/js/combat.js'); let c = __game.agents.find(a => a.team === 'cop' && a.rig);
    if (!c) c = C.spawnAgent('cop', S.pos.x + 4, S.pos.z + 2);
    window.__cop = c; S.freeze = true; Object.assign(__cam, { on: true, t: c, a: .5, d: 2.7, h: 1.55, ly: 1.1 }); __steps(15); });
  await shot('cop_close');
  }
  if (parts.includes('gang')) {
  // gang members through the same spawn the missions use
  await p.evaluate(async () => { const S = __game.S, C = await import('/js/combat.js'), P = await import('/js/police.js'); P.clearWanted(); C.clearAgents('cop'); S.freeze = false;
    const g = [C.spawnAgent('gang', S.pos.x + 3, S.pos.z + 3), C.spawnAgent('gang', S.pos.x + 4.5, S.pos.z + 2)]; window.__g = g;
    __steps(40); Object.assign(__cam, { on: true, t: g[0], a: .7, d: 3.2, h: 1.6, ly: 1.05 }); __steps(3); });
  await shot('gang_close');
  await p.evaluate(async () => { const P = await import('/js/people.js'); const q = __g[0]; P.knock(q, 3, 3, 0, 9); q.hp = 0; Object.assign(__cam, { a: 1.6, d: 4, h: 2 }); __steps(40); });
  await shot('gang_down');
  }
  console.log('errors', errs.slice(0, 8)); await b.close();
})();
