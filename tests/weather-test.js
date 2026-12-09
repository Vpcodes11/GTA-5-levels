// Weather: rain (streaks, wet glossy roads, puddles, less grip), morning fog, headlight pools at night.
// Run: node tests/weather-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({ seed: 5 }); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  const shot = async n => { await p.waitForTimeout(300); await p.screenshot({ path: out + '/' + n + '.png', timeout: 240000 }); };
  await ev(async () => { const g = __game, S = g.S; window.WX = await import('/js/weather.js'); window.C = await import('/js/cars.js'); window.Wd = await import('/js/world.js');
    window.run = n => { for (let i = 0; i < n; i++) g.step(.033); }; g.begin(false);
    const c = C.makeCar(24.9, 60, Math.PI, 'parked', 0x2f6db3); C.enterCar(c); S.lookIdle = 5;
    window.pose = (hour, kind, secs) => { S.hour = hour; WX.W.manual = true; WX.setWeather(kind); WX.W.rain = kind === 'rain' ? 1 : 0; WX.W.fog = kind === 'fog' ? 1 : 0; S.wet = kind === 'rain' ? 1 : 0;
      c.x = 24.9; c.z = 60; c.h = Math.PI; c.v = 8; for (let i = 0; i < (secs || 20); i++) { S.keys.KeyW = i < 10; g.step(.033); S.yaw = c.h + Math.PI + .25; S.pitch = .12; } S.keys.KeyW = false; }; });
  L('rain', await ev(() => { pose(13, 'rain'); return { rain: +WX.W.rain.toFixed(2), wet: __game.S.wet, roadRough: +Wd.mats.road.roughness.toFixed(2), fogFar: Math.round(Wd.scene.fog.far) }; })); await shot('weather_rain_day');
  L('rain at night', await ev(() => { pose(22, 'rain'); return { beams: C.cars.length }; })); await shot('weather_rain_night');
  L('fog', await ev(() => { pose(6.8, 'fog'); return { fogFar: Math.round(Wd.scene.fog.far) }; })); await shot('weather_fog_morning');
  L('clear night', await ev(() => { pose(22.5, 'clear'); return { wet: +__game.S.wet.toFixed(2) }; })); await shot('weather_night_clear');
  // grip: the same handbrake turn slides further on a wet road
  L('grip', await ev(() => { const S = __game.S, c = S.myCar, slide = wet => { S.wet = wet; c.x = 24.9; c.z = 60; c.h = Math.PI; c.sa = 0; c.v = 16; let m = 0; S.keys.KeyA = true; S.keys.Space = true; for (let i = 0; i < 14; i++) { __game.step(.033); S.wet = wet; m = Math.max(m, Math.abs(c.sa)); } S.keys.KeyA = S.keys.Space = false; __game.step(.033); return +m.toFixed(2); };
    return { dry: slide(0), wet: slide(1) }; }));
  L('auto weather changes', await ev(() => { WX.W.manual = false; WX.W.next = 0; const seen = new Set(); for (let i = 0; i < 4000; i++) { __game.step(.05); seen.add(WX.W.kind); } return [...seen]; }));
  console.log('errors', errs); await b.close();
})();
