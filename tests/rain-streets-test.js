// Rain on the streets: people hurry, about four in ten put up umbrellas (down again when it stops), and traffic
// eases off on wet roads. Run: node tests/rain-streets-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({ seed: 21, q: '?q=low' }); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  await p.waitForFunction(() => __game.peds.some(p => p.rig), null, { timeout: 120000 }).catch(() => {});
  await ev(async () => { const g = __game, S = g.S; window.WX = await import('/js/weather.js'); g.begin(false); S.hour = 14; window.run = n => { for (let i = 0; i < n; i++) g.step(.033); };
    window.rain = on => { WX.W.manual = true; WX.setWeather(on ? 'rain' : 'clear'); WX.W.rain = on ? 1 : 0; S.wet = on ? 1 : 0; };
    window.stats = () => { const walk = g.peds.filter(p => p.state === 'walk'), um = g.peds.filter(p => p.umbG?.visible).length, can = g.peds.filter(p => p.umb !== undefined && ['walk', 'wait', 'cross'].includes(p.state)), withU = can.filter(p => p.umb >= 0).length, cars = g.cars.filter(c => c.kind === 'traffic' && c.v > 3);
      return { walkers: walk.length, umbrellas: um, share: +(withU / Math.max(1, can.length)).toFixed(2), trafficV: +(cars.reduce((s, c) => s + c.v, 0) / Math.max(1, cars.length)).toFixed(1) }; }; });
  L('dry', await ev(() => { rain(false); run(300); return stats(); }));
  L('rain', await ev(() => { rain(true); run(300); return stats(); }));
  // a close look at someone under an umbrella
  L('close', await ev(() => { const g = __game, S = g.S, a = g.peds.find(p => p.umbG?.visible && p.rig && Math.abs(p.x) < 80 && p.z > -100 && p.z < 80) || g.peds.find(p => p.umbG?.visible);
    if (!a) return null; document.getElementById('hud').style.display = 'none';
    for (let i = 0; i < 45; i++) { const f = a.g.rotation.y + .9, px = a.x + Math.sin(f) * 3.4, pz = a.z + Math.cos(f) * 3.4; S.pos.set(px, .2, pz); g.pl.g.visible = false; S.yaw = Math.atan2(px - a.x, pz - a.z); S.pitch = .08; S.camDist = 1.2; S.lookIdle = 0; g.step(.033); }
    return [a.state, a.umb]; }));
  await p.screenshot({ path: out + '/rain_umbrella.png', timeout: 240000 });
  L('stopped', await ev(() => { rain(false); run(400); return { ...stats(), raining: +(__game.S.raining || 0).toFixed(2) }; }));
  console.log('errors', errs); await b.close();
})();
