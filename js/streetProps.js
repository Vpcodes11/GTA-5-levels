// Street props: palms, trees, lamps, traffic signals, hydrants, benches, bins and bus shelters.
// One glTF holds every part as its own mesh (one material each) so world.js can instance them.
// assets/props/street-props.glb is original to Sunreach Bay (tools/props/build_props.py). Missing file: the
// built-in shapes in world.js are used instead.
import { T } from './util.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const props = {};
try {
  const { scene } = await new GLTFLoader().loadAsync(new URL('../assets/props/street-props.glb', import.meta.url).href);
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material;
    if (/Frond|Leaves/.test(m.name)) { m.alphaTest = .5; m.transparent = false; m.depthWrite = true; m.side = T.DoubleSide; }
    if (/Glass/.test(m.name)) { m.transparent = true; m.depthWrite = false; }
    // bake the part's own placement into its geometry: world.js positions whole props, not parts
    props[o.name] = { geo: o.geometry.clone().applyMatrix4(o.matrixWorld), mat: m };
  });
} catch (error) {
  console.warn('Using built-in street props', error);
}
export const hasProps = () => !!props.palm_trunk;
// part names that make up each prop
export const PROP = {
  palm: ['palm_trunk', 'palm_fronds', 'palm_nuts'],
  tree: ['tree_trunk', 'tree_leaves'],
  lamp: ['lamp_pole', 'lamp_lens'],
  signal: ['signal_pole', 'signal_body', 'signal_red', 'signal_amber', 'signal_green'],
  hydrant: ['hydrant', 'hydrant_caps'],
  bench: ['bench_wood', 'bench_iron'],
  bin: ['bin_body', 'bin_trim'],
  shelter: ['shelter_base', 'shelter_frame', 'shelter_glass', 'shelter_ad'],
};
