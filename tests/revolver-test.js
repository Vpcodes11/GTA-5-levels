// Gang members carry the old revolver, police the service pistol. Frames the gang member's gun hand, held low
// and aimed, from both sides. Run: node tests/revolver-test.js [outdir]
const H = require(process.env.HARNESS || './harness.js');
(async () => {
  const { b, p, errs } = await H.open({}); const out = process.argv[2] || '.'; p.setDefaultTimeout(240000);
  const ev = (f, a) => p.evaluate(f, a), L = (k, v) => console.log(k, JSON.stringify(v));
  await p.waitForFunction(() => window.__chars, null, { timeout: 120000 }).catch(() => {});
  L('guns', await ev(async () => {
    const g = __game, S = g.S, CB = await import('/js/combat.js'); window.PP = await import('/js/people.js');
    g.begin(false); S.hour = 15; S.pos.set(30, .2, 60); for (let i = 0; i < 5; i++) g.step(.033);
    window.G = CB.spawnAgent('gang', 30, 56, 'gang'); window.K = CB.spawnAgent('cop', 32, 56, 'cop');
    // take them out of the fight so they hold still: this test only looks at the guns
    for (const a of [G, K]) CB.agents.splice(CB.agents.indexOf(a), 1);
    const name = a => { let n = null; a.gun.traverse(o => { if (o.isMesh && !n) n = o.name || o.parent.name; }); return n; };
    // the camera frames G's hand
    const base = g.camera.constructor.prototype.lookAt, V = g.camera.position.constructor; window.__hand = { a: 0, d: .8 };
    g.camera.lookAt = function () { const r = G.rig, h = r ? new V().setFromMatrixPosition(r.bones.hand.matrixWorld) : new V(G.x, 1.2, G.z), F = G.g.rotation.y + __hand.a;
      this.position.set(h.x + Math.sin(F) * __hand.d, h.y + .08, h.z + Math.cos(F) * __hand.d); return base.call(this, h.x, h.y - .02, h.z); };
    window.pose = aim => { for (let i = 0; i < 25; i++) { g.step(.033); for (const a of [G, K]) { a.g.rotation.y = Math.PI; a.g.position.set(a.x, a.y, a.z); PP.animate(a, 0, false, .033, aim); } } };
    return { gang: name(G), cop: name(K), rigged: !!G.rig };
  }));
  for (const [aim, tag] of [[false, 'low'], [true, 'aim']]) for (const [a, side] of [[Math.PI / 2 + .25, 'right'], [-Math.PI / 2 - .25, 'left']]) {
    await ev(([aim, a]) => { __hand.a = a; pose(aim); }, [aim, a]);
    await p.waitForTimeout(300); await p.screenshot({ path: `${out}/revolver_${tag}_${side}.png`, clip: { x: 340, y: 110, width: 600, height: 500 } });
  }
  console.log('errors', errs); await b.close();
})();
