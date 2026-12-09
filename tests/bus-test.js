// The Downtown bus: two buses loop round the tower and the bank, obey the lights, pull in at bus stops,
// people waiting there get on and someone gets off. Run: node tests/bus-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({}); const out = process.argv[2] || '.';
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  const shot = async n => { await p.waitForTimeout(350); await p.screenshot({ path: out + '/' + n + '.png', timeout: 120000 }); };
  await ev(async () => {
    const g = __game, S = g.S; window.BU = await import('/js/bus.js'); window.C = await import('/js/cars.js');
    window.run = (n, f) => { for (let i = 0; i < n; i++) { g.step(.033); if (f) f(i); } };
    g.begin(false); S.hour = 9; S.pos.set(0, .2, 40); run(3);
  });
  L('buses', await ev(() => BU.buses().map(c => ({ x: +c.x.toFixed(1), z: +c.z.toFixed(1), len: c.hl * 2 }))));
  // three minutes of the loop: where it went, stops made, people on and off
  const r = await ev(() => { const S = __game.S, bus = BU.buses()[0], seen = new Set(), stops = new Set(); let boarded = 0, dwells = 0, wasDwell = false, offRoute = 0, stuck = 0, lastPos = [bus.x, bus.z], held = 0;
    for (let t = 0; t < 5400; t++) {
      const before = __game.peds.filter(p => p.state === 'board').length;
      __game.step(.033); S.pos.set(bus.x + 30, .2, bus.z + 30);
      const d = bus.bus.dwell > 0; if (d && !wasDwell) { dwells++; stops.add(Math.round(bus.x) + ',' + Math.round(bus.z)); } wasDwell = d;
      boarded = Math.max(boarded, __game.peds.filter(p => p.state === 'board').length);
      if (bus.held) held++;
      seen.add(bus.ai.to.join(','));
      if (Math.hypot(bus.x, bus.z + 22) > 75) offRoute++;
      if (t % 300 === 299) { if (Math.hypot(bus.x - lastPos[0], bus.z - lastPos[1]) < 2 && !(bus.bus.dwell > 0)) stuck++; lastPos = [bus.x, bus.z]; }
    }
    return { nodes: [...seen].sort(), stops: dwells, places: stops.size, boardingAtOnce: boarded, framesHeldAtLights: held, offRoute, stuckChecks: stuck, hp: bus.hp }; });
  L('loop', r);
  // a picture of the bus standing at a stop
  const pic = await ev(() => { const S = __game.S, bus = BU.buses()[0]; for (let t = 0; t < 4000 && !(bus.bus.dwell > 0 && bus.bus.dwell < 4.5); t++) __game.step(.033);
    const fx = Math.sin(bus.h), fz = Math.cos(bus.h); S.pos.set(bus.x + fx * 9 - fz * 7, .2, bus.z + fz * 9 + fx * 7); S.yaw = Math.atan2(-fz * 7 + fx * 9, fx * 7 + fz * 9) ; S.pitch = .2; S.camDist = 6; S.lookIdle = 0; __game.pl.g.visible = false; __game.step(.033);
    return bus.bus.dwell > 0; });
  L('at a stop', pic); await shot('bus_stop');
  console.log('errors', errs);
  await b.close();
})();
