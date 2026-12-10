// Install the benchmark pack first: python3 tools/graphics/fetch_daylight.py
const H = require(process.env.HARNESS || './harness.js');
const assert = require('node:assert/strict');
(async () => {
  const { b, p, errs } = await H.open({ q: '?q=low&fidelity=1', seed: 4242, manualFrames: true, w: 640, h: 360, wait: 1 });
  try {
    await p.evaluate(async () => {
      window.__manual();
      const [world, weather, { daylightStats }] = await Promise.all([
        import('/js/world.js'), import('/js/weather.js'), import('/js/daylightFidelity.js'),
      ]);
      window.__day = { world, weather, daylightStats };
      __game.begin(false); __game.S.pos.set(-111, .18, 95);
    });
    await p.waitForFunction(() => !!window.__assets, null, { polling: 200, timeout: 75000 });
    await p.evaluate(() => __day.world.worldTick(0));
    await p.waitForFunction(() => __day.daylightStats.ready || __day.daylightStats.failed, null, { polling: 200, timeout: 60000 });
    const info = await p.evaluate(() => {
      const { world, weather, daylightStats } = __day;
      const S = __game.S;
      const at = (hour, kind) => {
        S.hour = hour; weather.setWeather(kind); world.applyTime(); world.worldTick(.03);
        return { photo: !!world.scene.background, procedural: world.sky.visible };
      };
      return { ...daylightStats, noon: at(13, 'clear'), night: at(20, 'clear'), rain: at(13, 'rain'),
        roadNormals: !!world.mats.road.normalMap, sandRoughness: !!world.mats.sand.roughnessMap };
    });
    assert.equal(info.maps, 9);
    assert.deepEqual(info.noon, { photo: true, procedural: false });
    assert.deepEqual(info.night, { photo: false, procedural: true });
    assert.deepEqual(info.rain, { photo: false, procedural: true });
    assert.ok(info.roadNormals && info.sandRoughness);
    assert.deepEqual(errs.filter(e => e.startsWith('PAGE ')), []);
    console.log('Daylight benchmark:', JSON.stringify(info));
  } finally { await b.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
