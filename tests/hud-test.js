// The GTA-style HUD: the minimap with a GPS route, the pause map with a waypoint, and the weapon wheel.
// Run: node tests/hud-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({}); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  await ev(async () => {
    const g = __game; window.MN = await import('/js/menus.js'); window.GPS = await import('/js/gps.js'); window.HUD = await import('/js/hud.js');
    window.run = n => { for (let i = 0; i < n; i++) g.step(.033); };
    g.begin(false); g.S.hour = 14; g.S.pos.set(-20, .2, -6); run(10);
  });
  const shot = async name => { await p.waitForTimeout(350); await p.screenshot({ path: out + '/' + name + '.png' }); };
  // 1. the route finder on its own
  L('route', await ev(() => { const r = GPS.route(-20, -6, 150, 60); return { pts: r.length, len: Math.round(GPS.routeLength(r)), straight: Math.round(Math.hypot(170, 66)), turns: r.length - 2 }; }));
  // 2. the minimap: the next story job's marker gives a yellow route
  await ev(() => run(20)); await shot('hud_minimap');
  // 3. the pause map: open it, set a waypoint by clicking, close it
  await p.keyboard.press('KeyM'); await p.waitForTimeout(300);
  const before = await ev(() => ({ open: MN.mapOpen(), paused: __game.S.paused, t: __game.S.t }));
  await p.mouse.click(1000, 200); await p.waitForTimeout(300); await shot('hud_pausemap');
  const wp = await ev(() => __game.S.waypoint && { x: Math.round(__game.S.waypoint.x), z: Math.round(__game.S.waypoint.z) });
  await p.waitForTimeout(500); const frozen = await ev(t => __game.S.t === t, before.t);
  await p.keyboard.press('KeyM'); await p.waitForTimeout(200);
  L('pause map', { ...before, waypoint: wp, frozen, closed: await ev(() => !MN.mapOpen() && !__game.S.paused) });
  // with the story marker gone (an activity in progress hides it), the route turns purple to the waypoint
  await ev(() => { __game.S.missionIdx = 99; run(20); }); await shot('hud_waypoint');
  L('gps target', await ev(() => { const t = HUD.gpsTarget(); return t && { x: Math.round(t.x), z: Math.round(t.z), isWaypoint: t === __game.S.waypoint }; }));
  // 4. the weapon wheel: hold Tab, move the mouse up to the pistol, let go
  await ev(() => { const S = __game.S; S.owned[1] = S.owned[2] = true; S.ammo.pistol = 24; S.ammo.smg = 90; S.weapon = 0; });
  await p.keyboard.down('Tab'); await p.waitForTimeout(200); await p.mouse.move(640, 360); await p.mouse.move(640, 200, { steps: 5 }); await p.waitForTimeout(200);
  const wheel = await ev(() => ({ open: MN.wheelOpen(), slow: __game.S.slow })); await shot('hud_wheel');
  await p.keyboard.up('Tab'); await p.waitForTimeout(100);
  L('weapon wheel', { ...wheel, weapon: await ev(() => __game.S.weapon), slowAfter: await ev(() => __game.S.slow) });
  console.log('errors', errs.filter(e => !/404|ERR_FAILED/.test(e)));
  await b.close();
})();
