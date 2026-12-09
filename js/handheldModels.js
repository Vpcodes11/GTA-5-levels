// Original, nonfunctional exterior meshes for the two equipped-item silhouettes.
import { T, std } from './util.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const steel = std(0x363b41, { metalness: .65, roughness: .34 });
const polymer = std(0x191c20, { roughness: .72 });
const rubber = std(0x101216, { roughness: .9 });
const inset = std(0x080a0d, { roughness: .85 });

function profile(points, width, material, bevel = .003) {
  // Profile coordinates run along the silhouette in the YZ plane.
  const outline = new T.Shape(points.map(([z, y]) => new T.Vector2(z, y)));
  const geometry = new T.ExtrudeGeometry(outline, {
    depth: width - 2 * bevel, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1,
  });
  geometry.translate(0, 0, -(width - 2 * bevel) / 2);
  geometry.rotateY(-Math.PI / 2);
  return new T.Mesh(geometry, material);
}

function block(item, width, height, length, x, y, z, material) {
  const mesh = new T.Mesh(new T.BoxGeometry(width, height, length), material);
  mesh.position.set(x, y, z);
  item.add(mesh);
}
function muzzle(item, z, y, radius) {
  const mesh = new T.Mesh(new T.CircleGeometry(radius, 14), inset);
  mesh.position.set(0, y, z);
  item.add(mesh);
}

const pistol = new T.Group();
pistol.name = 'Pistol exterior';
pistol.add(profile([[-.053,.045],[.152,.045],[.163,.057],[.163,.077],[.151,.085],[-.057,.085]], .033, steel));
pistol.add(profile([[-.051,.045],[.142,.045],[.135,.024],[.05,.024],[.037,.006],[-.023,.004],[-.043,-.064],[-.085,-.065]], .031, polymer));
pistol.add(profile([[-.027,.006],[-.044,-.071],[-.082,-.071],[-.065,.011]], .034, rubber));
pistol.add(profile([[.016,.027],[.066,.028],[.064,.004],[.053,-.008],[.018,-.009],[.009,.001]], .019, polymer));
block(pistol,.013,.009,.012,0,.089,.138,steel);
block(pistol,.022,.009,.012,0,.089,-.043,steel);
for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
  block(pistol,.002,.023,.002,side*.018,.065,-.041+i*.007,inset);
}
muzzle(pistol,.167,.062,.006);

const smg = new T.Group();
smg.name = 'Compact SMG exterior';
smg.add(profile([[-.11,.035],[.235,.035],[.247,.057],[.228,.103],[-.096,.103],[-.118,.09]], .056, steel));
smg.add(profile([[-.075,.034],[.208,.034],[.195,.011],[.111,.003],[.044,.007],[.012,.02],[-.046,.019],[-.062,-.074],[-.098,-.076]], .047, polymer));
smg.add(profile([[.079,.011],[.126,.011],[.117,-.053],[.103,-.13],[.054,-.127],[.07,-.055]], .035, steel));
smg.add(profile([[-.111,.045],[-.202,.042],[-.257,-.014],[-.257,.069],[-.229,.087],[-.108,.082]], .026, polymer));
smg.add(profile([[.235,.048],[.27,.048],[.27,.078],[.235,.078]], .03, steel));
muzzle(smg,.274,.063,.007);
for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
  block(smg,.002,.011,.012,side*.03,.064,.151+i*.016,inset);
}
block(smg,.03,.015,.026,0,.109,.205,polymer);
block(smg,.031,.012,.027,0,.107,-.058,polymer);

// Detailed real-size models (assets/weapons; credits in assets/weapons/CREDITS.md). The meshes above are the fallback.
// The old revolver (CC0) is what gang members carry; without it they carry the pistol.
const detailed = {};
await Promise.all([['pistol', 'sunreach-pistol'], ['smg', 'sunreach-smg'], ['revolver', 'old-revolver']].map(async ([key, file]) => {
  try {
    const { scene } = await new GLTFLoader().loadAsync(new URL('../assets/weapons/' + file + '.glb', import.meta.url).href);
    scene.name = file;
    scene.traverse(part => { if (part.isMesh) part.castShadow = true; });
    detailed[key] = scene;
  } catch (error) {
    console.warn('Using the built-in ' + key + ' mesh', error);
  }
}));

export function makeHandheld(compact = false, kind) {
  if (kind === 'revolver' && detailed.revolver) return detailed.revolver.clone();
  return (detailed[compact ? 'smg' : 'pistol'] || (compact ? smg : pistol)).clone();
}
