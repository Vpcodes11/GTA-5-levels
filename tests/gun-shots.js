// Handheld check: aim each weapon and frame the firing hand from both sides.
const H = require('./harness.js');
const tag = process.argv[2] || 'g';
(async () => {
  const { b, p, errs } = await H.open({ wait: 4000, q: '?q=' + (process.env.Q || 'medium') }); p.setDefaultTimeout(240000);
  const hold = process.argv[3]; if (hold) await p.evaluate(async h => { const V = await import('/js/vehicleModels.js'); V.HOLD.splice(0, 3, ...h.split(',').map(Number)); }, hold);
  await p.evaluate(() => {
    const g = __game, base = g.camera.constructor.prototype.lookAt, T = g.camera.position.constructor;
    window.__hand = { on: false, a: 0, d: .8 };
    g.camera.lookAt = function (x, y, z) {
      const C = __hand, r = __game.pl.rig; if (!C.on || !r) return base.call(this, x, y, z);
      const h = new T().setFromMatrixPosition(r.bones.hand.matrixWorld), F = __game.S.face + C.a;
      this.position.set(h.x + Math.sin(F) * C.d, h.y + .08, h.z + Math.cos(F) * C.d); return base.call(this, h.x, h.y - .02, h.z);
    };
    g.begin(false); const S = g.S; S.hour = 15; S.pos.set(30, .2, 60); S.owned[1] = S.owned[2] = true; S.ammo.pistol = 50; S.ammo.smg = 120;
    for (let i = 0; i < 20; i++) g.step(.033);
  });
  for (const [w, name] of [[1, 'pistol'], [2, 'smg']]) {
    for (const [a, side] of [[Math.PI / 2 + .25, 'right'], [-Math.PI / 2 - .25, 'left']]) {
      await p.evaluate(([w, a]) => { const S = __game.S; S.weapon = w; S.aiming = true; __hand.on = true; __hand.a = a; for (let i = 0; i < 25; i++) __game.step(.033); }, [w, a]);
      await p.waitForTimeout(300); await p.screenshot({ path: `${tag}_${name}_${side}.png`, clip: { x: 340, y: 110, width: 600, height: 500 }, timeout: 240000 });
    }
  }
  console.log('errors', errs.slice(0, 8)); await b.close();
})();
