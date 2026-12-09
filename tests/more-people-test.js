// More people: the extra pedestrian looks in the crowd, the female officer, the second gang look and SWAT at 4 stars.
const H = require('./harness.js');
const out = process.argv[2] || '.';
(async () => {
  const { b, p, errs } = await H.open({ wait: 5000, q: '?q=' + (process.env.Q || 'medium'), manualFrames: true }); p.setDefaultTimeout(240000);
  await p.waitForFunction(() => window.__chars, null, { timeout: 180000 }); await p.evaluate(() => window.__manual());
  const shot = async name => { await p.evaluate(() => window.__frame()); await p.screenshot({ path: out + '/people_' + name + '.png', timeout: 240000 }); };
  await p.evaluate(() => {
    const g = __game, base = g.camera.constructor.prototype.lookAt;
    window.__cam = { on: false };
    g.camera.lookAt = function (x, y, z) { const C = __cam; if (!C.on) return base.call(this, x, y, z); this.position.set(...C.pos); return base.call(this, ...C.at); };
    window.__steps = n => { for (let i = 0; i < n; i++) __game.step(.033); };
    g.begin(false); g.S.hour = 15.4; __steps(10);
  });
  console.log(await p.evaluate(() => { const n = {}; for (const q of __game.peds) if (q.rig) n[q.rig.slot] = (n[q.rig.slot] || 0) + 1; return 'loaded ' + JSON.stringify(window.__chars) + '\ncrowd by look ' + JSON.stringify(n); }));
  // natural spawns: cops and gang members pick their look at random; cops at 4 stars are SWAT
  console.log(await p.evaluate(async () => { const C = await import('/js/combat.js'), S = __game.S, n = {};
    for (let i = 0; i < 24; i++) { const a = C.spawnAgent(i % 2 ? 'cop' : 'gang', S.pos.x + 60, S.pos.z + 60); n[a.rig.slot] = (n[a.rig.slot] || 0) + 1; }
    C.clearAgents(); S.wanted = 4; const sw = C.spawnAgent('cop', S.pos.x + 60, S.pos.z + 60).rig.slot; C.clearAgents(); S.wanted = 0;
    return 'spawn looks ' + JSON.stringify(n) + ', cop at 4 stars: ' + sw; }));
  // the new looks side by side, on the sidewalk: new pedestrians, then officer, SWAT and gang
  for (const [name, looks] of [['new_pedestrians', ['ped-7', 'ped-8', 'ped-9', 'ped-10', 'ped-11', 'ped-12']], ['police_and_gang', ['cop', 'cop-2', 'swat', 'gang', 'gang-2']]]) {
    await p.evaluate(async ([looks, armed]) => { const C = await import('/js/combat.js'), S = __game.S; C.clearAgents(); S.freeze = true;
      const x0 = 32, z0 = 58.5; S.pos.set(x0, .2, z0 + 9);
      looks.forEach((l, i) => { const a = C.spawnAgent('gang', x0 + (i - (looks.length - 1) / 2) * 1.3, z0, l); a.alert = false; a.gun.visible = armed; a.g.rotation.y = 0; });
      Object.assign(__cam, { on: true, pos: [x0, 1.6, z0 + 6.2], at: [x0, 1.0, z0] }); __steps(20); }, [looks, name !== 'new_pedestrians']);
    await shot(name);
  }
  await p.evaluate(async () => { const C = await import('/js/combat.js'); C.clearAgents(); __game.S.freeze = false; __cam.on = false; const S = __game.S; S.pos.set(24, .2, 40); __steps(30);
    const q = __game.peds.filter(q => q.rig && /ped-(7|8|9|1[0-2])/.test(q.rig.slot) && q.state === 'walk')[0];
    if (q) Object.assign(__cam, { on: true, pos: [q.x + 2.4, 1.5, q.z + 1.2], at: [q.x, 1.0, q.z] }); __steps(2); });
  await shot('crowd_walker');
  console.log('errors', errs.slice(0, 8)); await b.close();
})();
