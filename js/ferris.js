// The Ferris wheel on the Coral Strand: a steel truss wheel on braced A-frames, open gondolas and a light show.
// - The turning part is one merged mesh: two ring trusses, sixteen spokes and a fan of thin cables a side.
// - The gondolas hang level: three instanced meshes (tubs, posts and roofs, bench cushions), moved every frame.
// - The bulbs are one instanced mesh; colour and chase are worked out in the shader, so the show costs nothing.
// Uses no random numbers: the seeded city plan is untouched. districts.js places it and calls the tick;
// boardwalk.js runs the ride, whose floor is .85 m under a gondola's centre.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { T, std, srgb } from './util.js';

const TAU = Math.PI * 2, UP = new T.Vector3(0, 1, 0);
// a round bar between two points
function bar(list, a, b, r, r2 = r, sides = 6) {
  const d = b.clone().sub(a), g = new T.CylinderGeometry(r2, r, d.length(), sides, 1);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(UP, d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); list.push(g);
}
const V = (x, y, z) => new T.Vector3(x, y, z), polar = (r, a, z) => V(Math.cos(a) * r, Math.sin(a) * r, z);
const merged = (list, mat) => { const m = new T.Mesh(mergeGeometries(list), mat); m.castShadow = m.receiveShadow = true; return m; };

// the round sign on the hub: a sun coming up over the sea
function medallion() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#17324a'; g.fillRect(0, 0, 256, 256); g.save(); g.beginPath(); g.arc(128, 128, 112, 0, TAU); g.clip();
  g.fillStyle = '#d9653a'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#eda24a';
  for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; g.beginPath(); g.moveTo(128, 150); g.lineTo(128 + 260 * Math.cos(a), 150 + 260 * Math.sin(a)); g.lineTo(128 + 260 * Math.cos(a + .17), 150 + 260 * Math.sin(a + .17)); g.fill(); }
  g.fillStyle = '#f7dc96'; g.beginPath(); g.arc(128, 150, 52, 0, TAU); g.fill();
  g.fillStyle = '#1d6a80'; g.fillRect(0, 152, 256, 110); g.fillStyle = '#7fc3c4'; for (const [x, y, w] of [[84, 164, 88], [98, 180, 60], [70, 196, 50], [140, 196, 44], [110, 212, 40]]) g.fillRect(x, y, w, 5);
  g.restore(); g.lineWidth = 9; g.strokeStyle = '#e8dcc0'; g.beginPath(); g.arc(128, 128, 114, 0, TAU); g.stroke();
  const t = new T.CanvasTexture(c); srgb(t); t.anisotropy = 8; return t;
}

const uT = { value: 0 }, uN = { value: 0 };
// bulbs: k.x = place round the wheel (0..1), k.y = place along a spoke (0 hub .. 1 rim), k.z = 1 on the rim
const bulbMat = gain => new T.ShaderMaterial({ uniforms: { uT, uN },
  vertexShader: `attribute vec3 k; varying vec3 vK; varying float vUp;
    void main() { vK = k; vUp = normal.y; vec4 q = vec4(position, 1.);
      #ifdef USE_INSTANCING
      q = instanceMatrix * q;
      #endif
      gl_Position = projectionMatrix * modelViewMatrix * q; }`,
  fragmentShader: `#include <common>
    uniform float uT, uN; varying vec3 vK; varying float vUp;
    vec3 pal(float t) { t = fract(t) * 4.; vec3 a = vec3(1., .5, .12), b = vec3(1., .13, .3), c = vec3(.16, .35, 1.), d = vec3(.1, .85, .7);
      return t < 1. ? mix(a, b, t) : t < 2. ? mix(b, c, t - 1.) : t < 3. ? mix(c, d, t - 2.) : mix(d, a, t - 3.); }
    void main() {
      vec3 col = mix(pal(uT * .05 - vK.y * .45), pal(uT * .05 - .45 + vK.x), vK.z);
      float ch = mix(.3 + .7 * pow(.5 + .5 * sin((vK.y * 1.5 - uT * .5) * 6.2832), 2.),    // spokes: waves running outward
                     .45 + .55 * step(.5, fract(vK.x * 16. - uT * .6)), vK.z);             // rim: a slow chase
      vec3 off = vec3(.42, .40, .36) * (.7 + .3 * vUp);                                    // by day: frosted glass
      gl_FragColor = vec4(mix(off, col * ch * ${gain.toFixed(1)}, uN), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });

export function buildFerris(scene, { x, z, hub, R, cabs, colors }) {
  const steel = std(0xb4b8b8, { roughness: .48, metalness: .25 }), dark = std(0x2f4654, { roughness: .5, metalness: .4 });
  // ---- the turning wheel
  const wheel = new T.Group(); wheel.position.set(x, hub, z);
  const S = [], D = [], r1 = R - 1.5, zz = 1.35, N = cabs * 4;
  for (const s of [-1, 1]) {
    const sz = s * zz;
    for (const [r, t] of [[R, .15], [r1, .11]]) S.push(new T.TorusGeometry(r, t, 6, 96).translate(0, 0, sz).toNonIndexed());
    for (let i = 0; i < N; i++) { const a = i / N * TAU, b = (i + 1) / N * TAU; bar(S, polar(i % 2 ? r1 : R, a, sz), polar(i % 2 ? R : r1, b, sz), .05, .05, 4); }   // the ring truss's zigzag
    for (let i = 0; i < cabs; i++) {
      const a = i / cabs * TAU; bar(S, polar(1.6, a, s * 1.9), polar(r1, a, sz), .1, .08);
      bar(D, polar(1.7, a + .5, s * 1.9), polar(r1, a + TAU / cabs / 2, sz), .028, .028, 3); bar(D, polar(1.7, a - .1, s * 1.9), polar(r1, a + TAU / cabs / 2, sz), .028, .028, 3);   // crossed cables
    }
    D.push(new T.CylinderGeometry(1.95, 1.95, .16, 28).rotateX(Math.PI / 2).translate(0, 0, s * 1.9));
  }
  for (let i = 0; i < cabs; i++) {
    const a = i / cabs * TAU, h = a + TAU / cabs / 2;
    bar(S, polar(R, a, -zz), polar(R, a, zz), .08);                                                            // the gondola's axle
    for (const r of [R, r1]) bar(S, polar(r, h, -zz), polar(r, h, zz), .07);                                     // ties between the two rings, clear of the gondolas
    bar(S, polar(r1, h, -zz), polar(R, h, zz), .045, .045, 4);
  }
  D.push(new T.CylinderGeometry(.85, .85, 5.4, 20).rotateX(Math.PI / 2));
  const idx = l => l.map(g => g.index ? g.toNonIndexed() : g);
  wheel.add(merged(idx(S), steel), merged(idx(D), dark)); scene.add(wheel);

  // ---- bulbs on the rims and spokes
  const spots = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 128; i++) spots.push([polar(R + .17, i / 128 * TAU, s * (zz + .06)), i / 128, 1, 1]);
    for (let i = 0; i < cabs; i++) for (let j = 0; j < 14; j++) { const f = (j + 1) / 15; spots.push([polar(1.6 + (r1 - 1.6) * f, i / cabs * TAU, s * (1.9 + (zz - 1.9) * f + .12)), i / cabs, f, 0]); }
  }
  const bg = new T.IcosahedronGeometry(.13, 0); bg.setAttribute('k', new T.InstancedBufferAttribute(new Float32Array(spots.flatMap(q => q.slice(1))), 3));
  const bulbs = new T.InstancedMesh(bg, bulbMat(6.5), spots.length), m4 = new T.Matrix4();
  spots.forEach(([p], i) => bulbs.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z))); wheel.add(bulbs);

  // light strips behind the bulbs: a continuous line of colour from afar, where a bulb is smaller than a pixel
  const strip = [];
  for (const s of [-1, 1]) {
    strip.push(new T.TorusGeometry(R + .1, .07, 4, 128).translate(0, 0, s * (zz + .1)).toNonIndexed());
    for (let i = 0; i < cabs; i++) { const a = i / cabs * TAU; bar(strip, polar(1.9, a, s * 2.03), polar(r1, a, s * (zz + .13)), .045, .045, 4); }
  }
  const sg = mergeGeometries(idx(strip)), sp = sg.attributes.position, sk = new Float32Array(sp.count * 3);
  for (let i = 0; i < sp.count; i++) { const px = sp.getX(i), py = sp.getY(i), r = Math.hypot(px, py), rim = r > R - .1; sk.set([rim ? (Math.atan2(py, px) / TAU + 1) % 1 : 0, rim ? 1 : r / r1, rim ? 1 : 0], i * 3); }
  // a triangle must not run from the end of the circle back to its start
  for (let i = 0; i < sp.count; i += 3) { const u = [0, 1, 2].map(j => sk[(i + j) * 3]); if (Math.max(...u) - Math.min(...u) > .5) for (let j = 0; j < 3; j++) if (u[j] < .5) sk[(i + j) * 3] += 1; }
  sg.setAttribute('k', new T.BufferAttribute(sk, 3)); wheel.add(new T.Mesh(sg, bulbMat(1.9)));

  // ---- the A-frames: tapered legs on concrete feet, cross-braced above head height
  const L = [], F = [], half = y => 8 + (.9 - 8) * y / hub;
  for (const s of [-1, 1]) {
    const lz = s * 2.75; for (const k of [-1, 1]) { bar(L, V(k * 8, 0, lz + s * .5), V(k * .9, hub, lz), .42, .26, 12); F.push(new T.BoxGeometry(2, .7, 1.8).translate(k * 8, .3, lz + s * .5)); }
    const at = (k, y) => V(k * half(y), y, lz + s * .5 * (1 - y / hub)), H = [8, 12.5, 16.5];
    for (const y of H) bar(L, at(-1, y), at(1, y), .13, .13, 8);
    for (let i = 0; i < 2; i++) for (const k of [-1, 1]) bar(L, at(k, H[i]), at(-k, H[i + 1]), .07);
    L.push(new T.CylinderGeometry(1.25, 1.25, .5, 24).rotateX(Math.PI / 2).translate(0, hub, lz));
  }
  const frame = merged(idx(L), steel), feet = merged(F, std(0x9b978e, { roughness: .95 }));
  for (const m of [frame, feet]) { m.position.set(x, 0, z); scene.add(m); }
  const map = medallion(), signMat = std(0xd8d8d8, { map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0, roughness: .5 });
  for (const s of [-1, 1]) { const m = new T.Mesh(new T.CircleGeometry(2.3, 40), signMat); m.position.set(x, hub, z + s * 3.06); m.rotation.y = s < 0 ? Math.PI : 0; m.castShadow = true; scene.add(m); }

  // ---- gondolas: an open tub to stand in, four posts, a shallow roof, hangers up to the axle
  const lathe = pts => new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 20);
  const tub = lathe([[0, -1.02], [.68, -1.02], [.95, -.86], [1.07, -.45], [1.1, -.02], [1.03, -.02], [.99, -.45], [.88, -.85], [0, -.86]]);
  const P = [lathe([[0, 1.02], [1.2, 1.0], [1.22, 1.06], [.62, 1.2], [0, 1.24]]), new T.TorusGeometry(1.07, .045, 6, 24).rotateX(Math.PI / 2)];
  for (let i = 0; i < 4; i++) { const a = (i + .5) / 4 * TAU; bar(P, V(Math.cos(a) * 1.03, -.05, Math.sin(a) * 1.03), V(Math.cos(a) * 1.03, 1.04, Math.sin(a) * 1.03), .03); }
  for (const s of [-1, 1]) bar(P, V(0, 1.1, s * .75), V(0, 1.4, s * .3), .05);
  const seat = new T.TorusGeometry(.72, .16, 6, 16, Math.PI * .8).rotateX(Math.PI / 2).scale(1, .6, 1);
  const cream = std(0xc9c2b2, { roughness: .55, side: T.DoubleSide });
  const inst = [[tub, std(0xffffff, { roughness: .38, side: T.DoubleSide })], [mergeGeometries(idx(P)), cream], [mergeGeometries([seat.clone().translate(0, -.45, 0), seat.clone().rotateY(Math.PI).translate(0, -.45, 0)]), std(0x4a3a30, { roughness: .8 })]].map(([g, m], n) => {
    const im = new T.InstancedMesh(g, m, cabs); im.castShadow = n < 2; im.receiveShadow = true; im.instanceMatrix.setUsage(T.DynamicDrawUsage);
    im.boundingSphere = new T.Sphere(V(x, hub, z), R + 4); scene.add(im); return im;
  });
  for (let i = 0; i < cabs; i++) inst[0].setColorAt(i, colors[i % colors.length]);

  return (t, nf, spin) => {
    const a = t * spin; wheel.rotation.z = a; uT.value = t; uN.value = nf; signMat.emissiveIntensity = nf * .9;
    for (let i = 0; i < cabs; i++) { const b = a + i / cabs * TAU; m4.makeTranslation(x + Math.cos(b) * R, hub + Math.sin(b) * R - 1.4, z); for (const im of inst) im.setMatrixAt(i, m4); }
    for (const im of inst) im.instanceMatrix.needsUpdate = true;
  };
}
