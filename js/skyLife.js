// Life in the sky: an airliner crossing high over the bay every couple of minutes (a contrail by day, blinking
// navigation lights at night), a news helicopter slowly circling downtown with its rotor turning and a strobe,
// and gulls wheeling over the beach and the pier. Purely scenery; a few meshes moved each frame.
import { T, std } from './util.js';
import { scene, nf, SHORE } from './world.js';

const g3 = (w, h, d, x = 0, y = 0, z = 0) => new T.BoxGeometry(w, h, d).translate(x, y, z);
let plane = null, trail = null, heli = null, rotor = null, tail = null, gulls = [], navR, navG, strobe, hStrobe;
let pT = 40, pDir = 1, t = 0;
function makePlane() {
  const g = new T.Group(), white = std(0xeef0f2, { metalness: .3, roughness: .4 }), grey = std(0x8d939a, { metalness: .4, roughness: .4 });
  const body = new T.Mesh(new T.CylinderGeometry(1.9, 1.9, 38, 12).rotateX(Math.PI / 2), white); g.add(body);
  const nose = new T.Mesh(new T.SphereGeometry(1.9, 12, 8, 0, 6.3, 0, Math.PI / 2).rotateX(Math.PI / 2).translate(0, 0, 19), white); g.add(nose);
  g.add(new T.Mesh(g3(34, .5, 6, 0, -.6, 1), grey), new T.Mesh(g3(12, .4, 3, 0, .3, -17), grey), new T.Mesh(g3(.4, 7, 4.5, 0, 3.8, -17), std(0x1d4e7a, { roughness: .5 })));
  for (const s of [-1, 1]) g.add(new T.Mesh(new T.CylinderGeometry(1.1, 1.1, 4, 10).rotateX(Math.PI / 2).translate(s * 7, -1.8, 3), grey));
  navR = new T.Mesh(new T.SphereGeometry(.5, 6, 4), new T.MeshBasicMaterial({ color: 0xff2020 })); navR.position.set(-17, -.4, 0);
  navG = new T.Mesh(new T.SphereGeometry(.5, 6, 4), new T.MeshBasicMaterial({ color: 0x20ff40 })); navG.position.set(17, -.4, 0);
  strobe = new T.Mesh(new T.SphereGeometry(.6, 6, 4), new T.MeshBasicMaterial({ color: 0xffffff })); strobe.position.set(0, -2, 0);
  g.add(navR, navG, strobe);
  g.traverse(o => { o.frustumCulled = false; }); return g;
}
function makeHeli() {
  const g = new T.Group(), paint = std(0x1f2a44, { metalness: .4, roughness: .35 }), glass = std(0x0d141a, { metalness: .5, roughness: .08 });
  g.add(new T.Mesh(new T.SphereGeometry(1.4, 12, 10).scale(1, .9, 1.6), paint));
  const win = new T.Mesh(new T.SphereGeometry(1.2, 12, 8, 0, 6.3, 0, 1.3).scale(1, .9, 1.4).rotateX(-1.2).translate(0, .2, .9), glass); g.add(win);
  g.add(new T.Mesh(new T.CylinderGeometry(.25, .45, 5.5, 8).rotateX(Math.PI / 2).translate(0, .3, -3.8), paint));
  g.add(new T.Mesh(g3(.12, 1.4, .8, 0, .9, -6.4), paint));
  for (const s of [-1, 1]) g.add(new T.Mesh(g3(.1, .1, 3.2, s * .9, -1.45, 0), std(0x777777)));
  rotor = new T.Group(); for (let k = 0; k < 4; k++) { const b = new T.Mesh(g3(10, .06, .35, 5, 0, 0), std(0x222222)); b.rotation.y = k * Math.PI / 2; rotor.add(b); }
  rotor.position.y = 1.55; g.add(rotor);
  tail = new T.Group(); tail.add(new T.Mesh(g3(.05, 2.2, .18, 0, 0, 0), std(0x222222)), new T.Mesh(g3(.05, .18, 2.2, 0, 0, 0), std(0x222222))); tail.position.set(.15, .9, -6.4); g.add(tail);
  hStrobe = new T.Mesh(new T.SphereGeometry(.18, 6, 4), new T.MeshBasicMaterial({ color: 0xff2020 })); hStrobe.position.set(0, -1.2, 0); g.add(hStrobe);
  g.traverse(o => { o.frustumCulled = false; }); return g;
}
function makeGull() {
  const g = new T.Group(), white = std(0xf2f2ee, { roughness: .6 }), grey = std(0x9aa0a8, { roughness: .6 });
  g.add(new T.Mesh(new T.SphereGeometry(.13, 6, 4).scale(1, .9, 2.6), white));
  const wings = []; for (const s of [-1, 1]) { const w = new T.Group(), m = new T.Mesh(g3(.62, .02, .2, s * .31, 0, 0), grey); w.add(m); g.add(w); wings.push([w, s]); }
  g.userData.wings = wings; g.traverse(o => { o.frustumCulled = false; }); return g;
}
export function buildSkyLife() {
  plane = makePlane(); plane.visible = false; scene.add(plane);
  const tm = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .35, depthWrite: false, side: T.DoubleSide });
  trail = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), tm); trail.visible = false; scene.add(trail);
  heli = makeHeli(); scene.add(heli);
  for (let i = 0; i < 14; i++) { const gl = makeGull(); gl.userData.a = Math.random() * 6.3; gl.userData.r = 14 + Math.random() * 26; gl.userData.h = 9 + Math.random() * 14; gl.userData.s = (.25 + Math.random() * .2) * (i % 3 ? 1 : -1); gl.userData.c = [20 + (i % 2) * 70 - 35, SHORE + 10 + (i % 3) * 8]; gl.userData.ph = Math.random() * 6; scene.add(gl); gulls.push(gl); }
  return { gulls: gulls.length };
}
export function skyLifeTick(dt) {
  if (!heli) return;
  t += dt;
  // airliner: crosses in about 75 s at ~420 m, then waits
  if ((pT -= dt) < 0 && !plane.visible) { plane.visible = trail.visible = true; pDir = Math.random() < .5 ? 1 : -1; plane.userData = { x: -2400 * pDir, z: -300 + Math.random() * 500, y: 380 + Math.random() * 80, x0: -2400 * pDir }; }
  if (plane.visible) {
    const u = plane.userData; u.x += pDir * 64 * dt; plane.position.set(u.x, u.y, u.z); plane.rotation.y = pDir * Math.PI / 2;
    const len = Math.min(Math.abs(u.x - u.x0), 900); trail.position.set(u.x - pDir * (len / 2 + 22), u.y - .5, u.z); trail.scale.set(len, 1, 2.6); trail.material.opacity = .32 * (1 - nf);
    const night = nf > .1; navR.visible = navG.visible = true; navR.material.color.setScalar(0).setRGB(1 + nf * 2, .1, .1); navG.material.color.setRGB(.1, 1 + nf * 2, .2); strobe.visible = night && (t % 1.2) < .08;
    if (Math.abs(u.x) > 2500) { plane.visible = trail.visible = false; pT = 90 + Math.random() * 90; }
  }
  // helicopter: a slow orbit over downtown, swinging the radius, banking into the turn
  const a = t * .055, r = 160 + 50 * Math.sin(t * .021), hx = 60 + Math.cos(a) * r, hz = -40 + Math.sin(a) * r;
  heli.position.set(hx, 115 + 10 * Math.sin(t * .13), hz); heli.rotation.set(0, -a, 0); heli.rotateZ(-.12);
  rotor.rotation.y += dt * 38; tail.rotation.x += dt * 60; hStrobe.visible = (t % 1) < .1; hStrobe.material.color.setRGB(1 + nf * 3, .1, .1);
  // gulls: wheel round, flap now and then, glide the rest
  for (const gl of gulls) {
    const u = gl.userData; u.a += u.s * dt;
    gl.position.set(u.c[0] + Math.cos(u.a) * u.r, u.h + Math.sin(u.a * 2.3) * 1.5, u.c[1] + Math.sin(u.a) * u.r * .6);
    gl.rotation.set(0, -u.a + (u.s > 0 ? 0 : Math.PI), u.s > 0 ? -.35 : .35);
    const flap = Math.sin(t * 1.3 + u.ph) > .3 ? Math.sin(t * 14 + u.ph) * .7 : .12;
    for (const [w, s] of u.wings) w.rotation.z = s * flap;
  }
}
