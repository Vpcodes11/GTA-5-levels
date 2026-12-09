// Boardwalk After Dark: the same camera by day and by night, the borrowed crowd moving between its day and night
// spots, one full Ferris wheel ride from the stairs (E) back down to a safe exit, and the beach mission routes kept clear.
const H = require(process.env.HARNESS || './harness.js'), fs = require('fs'), FAST = !!process.env.FAST;
const out = process.argv[2] || '.';
// PHASE=view|kiosk|ride|hud runs one part in its own browser (software GL crashes after two or three captures)
const PH = (process.env.PHASE || 'view,kiosk,ride,hud').split(','), has = k => PH.includes(k);
(async () => {
  const { b, p, errs } = await H.open({ wait: 5000, q: '?q=' + (process.env.Q || 'medium'), manualFrames: true, w: +process.env.W || 1280, h: +process.env.HH || 720 }); p.setDefaultTimeout(240000);
  await p.waitForFunction(() => window.__chars, null, { timeout: 180000 }); await p.evaluate(() => window.__manual && window.__manual());
  // the game canvas, read back right after a frame is drawn (the page screenshot path crashes the software renderer
  // after a shot or two; the HUD shot at the end uses it and reports a crash separately)
  const shot = async name => { const u = await p.evaluate(() => { __frame(); return W.renderer.domElement.toDataURL('image/png'); }); fs.writeFileSync(out + '/boardwalk_' + name + '.png', Buffer.from(u.split(',')[1], 'base64')); };
  const log = async (f, a) => console.log(await p.evaluate(f, a));
  // long runs go in short slices: one long evaluate stalls the page long enough for the software GPU process to die
  const steps = async n => { while (n > 0) { const k = Math.min(60, n); await p.evaluate(k => __steps(k), k); n -= k; } };
  await log(async () => {
    const g = __game, base = g.camera.constructor.prototype.lookAt;
    window.BW = await import('/js/boardwalk.js'); window.W = await import('/js/world.js');
    window.__cam = { on: false };
    g.camera.lookAt = function (x, y, z) { const C = __cam; if (!C.on) return base.call(this, x, y, z); this.position.set(...C.pos); return base.call(this, ...C.at); };
    window.__steps = n => { for (let i = 0; i < n; i++) { __game.step(.033); window.__top = Math.max(window.__top || 0, __game.S.pos.y); } };
    g.begin(false); const S = g.S; S.hour = 13; S.pos.set(70, 0, 133); S.face = 0; __steps(5);
    window.__peds0 = g.peds.length;
    for (let k = 0; k < 60 && !BW.boardwalkReady(); k++) { await new Promise(r => setTimeout(r, 500)); g.step(.033); }   // built on approach
    return 'peds in pool ' + g.peds.length + ', boardwalk built ' + BW.boardwalkReady();
  });
  // the same view by day and by night: from the beach road, looking at the kiosk, the stairs and the wheel
  const VIEW = { on: true, pos: [88, 4.2, 129], at: [66, 5, 150] };
  // PHASE=night: the night half on its own (the crowd is borrowed straight into its night spots)
  if (has('night')) { await p.evaluate(v => { Object.assign(__cam, v); __game.S.hour = 21.3; }, VIEW); await steps(240);
    await log(() => { const c = BW.boardwalkCrowd(); return 'night crowd ' + c.length + ' ' + JSON.stringify(c.map(q => [+q.x.toFixed(1), +q.z.toFixed(1), q.pose])) + ' nf ' + W.nf.toFixed(2); }); await shot('night'); }
  if (has('view')) {
  await log(v => { Object.assign(__cam, v); __game.S.hour = 13; __steps(240); const c = BW.boardwalkCrowd(); return 'day crowd ' + c.length + ' ' + JSON.stringify(c.map(q => [+q.x.toFixed(1), +q.z.toFixed(1), q.pose])) + ' nf ' + W.nf.toFixed(2); }, VIEW);
  await shot('day');
  await p.evaluate(() => { __game.S.hour = 21.3; }); await steps(1200);
  await log(v => { const S = __game.S; S.hour = 21.3; const c = BW.boardwalkCrowd(); return 'night crowd ' + c.length + ' ' + JSON.stringify(c.map(q => [+q.x.toFixed(1), +q.z.toFixed(1), q.pose])) + ' nf ' + W.nf.toFixed(2) + ' peds ' + __game.peds.length; }, VIEW);
  await shot('night');
  }
  if (has('kiosk')) {
  // a closer look at the kiosk at night
  await log(() => { __game.S.hour = 21.3; __steps(30); Object.assign(__cam, { on: true, pos: [83.5, 2.6, 133.5], at: [78, 2, 141.5] }); __steps(2); return 'kiosk'; });
  await shot('kiosk_night');
  await log(() => { __game.S.hour = 13; __steps(30); return 'kiosk day'; });
  await shot('kiosk_day');
  }
  if (has('ride')) {
  // ride: walk to the stairs, press E, go once round, step off
  // FAST=1: spin the wheel 10x so one turn takes 9 s (software GL runs out of memory over a full 90 s ride)
  await p.evaluate(async f => { window.__spin = 1; if (f) { const D = await import('/js/districts.js'); D.WHEEL.spin *= 10; window.__spin = 10; } }, FAST);
  await log(() => {
    const S = __game.S; __cam.on = false; S.hour = 19.2; S.pos.set(60, 0, 144.6); S.yaw = Math.PI; S.pitch = .25; __steps(10);
    const prompt = document.getElementById('prompt'), seen = !prompt.hidden && prompt.textContent;
    window.__money0 = S.money; window.__hp0 = S.health;
    S.useQ = true; __steps(1);
    return 'prompt "' + seen + '"  riding ' + BW.riding() + ' money ' + __money0 + '->' + S.money;
  });
  // half way round: the top of the wheel (the wheel turns at 0.07 rad/s, so a full turn takes about 90 s)
  await p.evaluate(() => { window.__t0 = __game.S.t; window.__top = 0; }); await steps(Math.round(Math.PI / (.07 * (await p.evaluate(() => __spin))) / .033));
  await log(() => { const S = __game.S; S.yaw = Math.PI * .85; S.pitch = .1; __steps(3); return 'half way: riding ' + BW.riding() + ' height ' + S.pos.y.toFixed(1) + ' m (feet)'; });
  await shot('ride_top');
  for (let n = 0; n < 60 && await p.evaluate(() => BW.riding()); n++) await steps(60);
  await log(() => {
    const S = __game.S, P = S.pos, blocked = W.solid({ x: P.x, y: .5, z: P.z }), at = '(' + P.x.toFixed(1) + ', ' + P.y.toFixed(2) + ', ' + P.z.toFixed(1) + ')';
    S.yaw = 0; S.pitch = .3; __steps(20);
    return 'ride over after ' + (S.t - __t0).toFixed(0) + ' s: riding ' + BW.riding() + ', top ' + __top.toFixed(1) + ' m, exit ' + at + ' solid ' + blocked + ', on ground ' + S.onGround + ', health ' + __hp0 + '->' + S.health.toFixed(0);
  });
  await shot('exit');
  await log(() => {
    const S = __game.S, K = new KeyboardEvent('keydown', { code: 'KeyW' }); dispatchEvent(K); const z0 = S.pos.z; __steps(45); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
    return 'walked ' + Math.abs(S.pos.z - z0).toFixed(1) + ' m after the ride';
  });
  // the beach mission routes stay clear of anything solid this adds
  await log(() => {
    const bad = [], chk = (x, z) => { if (W.solid({ x, y: .5, z })) bad.push([x, z]); };
    for (let x = 40; x >= -44; x -= 1) chk(x, 134 - (40 - x) / 84 * 18);
    for (const [x, z] of [[60, 138], [66, 119.5], [-22, 119.5], [110, 119.5], [120, 103.4], [15.4, 103.4], [186, 128], [148, 127]]) chk(x, z);
    for (let x = 138; x <= 160; x += 2) for (let z = 122; z <= 134; z += 2) chk(x, z);
    return 'mission route points blocked: ' + JSON.stringify(bad) + '; peds ' + __peds0 + ' -> ' + __game.peds.length;
  });
  // leaving: the borrowed people go back to the pool
  await log(() => { const S = __game.S; S.pos.set(-60, 0, 20); __steps(5); return 'after leaving: crowd ' + BW.boardwalkCrowd().length + ', held ' + __game.peds.filter(q => q.state === 'held').length; });
  }
  if (has('hud')) {
  // last: the full page with the HUD, at the foot of the stairs with the ride prompt up
  await log(() => { const S = __game.S; S.hour = 20.2; S.pos.set(60, 0, 144.6); S.yaw = Math.PI * .93; S.pitch = .22; __steps(40); const el = document.getElementById('prompt'); return 'prompt at the stairs: ' + (!el.hidden && el.textContent); });
  try { await p.evaluate(() => __frame()); await p.screenshot({ path: out + '/boardwalk_prompt_hud.png', timeout: 240000 }); console.log('hud screenshot ok'); }
  catch (e) { console.log('SOFTWARE RENDERER: page screenshot failed: ' + e.message.split('\n')[0]); }
  }
  console.log('errors', errs.slice(0, 8)); await b.close();
})();
