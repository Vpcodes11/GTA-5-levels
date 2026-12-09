// Post-processing: ambient occlusion, glow around bright lights, a colour grade and edge smoothing.
// Low quality skips all of it and draws straight to the screen.
import { T } from './util.js';
import { renderer, scene, camera, nf } from './world.js';
import { QS, onQuality } from './quality.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { cineOn, cineFocus } from './cutscene.js';

// colour grade in linear light, before the tone curve: more saturation, a little contrast around mid-grey, cool
// shadows, warm highlights,
// a soft vignette, and a desaturated, darker picture when the player is hurt or dying
const Grade = {
  uniforms: { tDiffuse: { value: null }, sat: { value: 1.16 }, vig: { value: .36 }, grey: { value: 0 }, con: { value: 1.12 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float sat,vig,grey,con;varying vec2 vUv;
    void main(){vec4 t=texture2D(tDiffuse,vUv);vec3 c=t.rgb;float l=dot(c,vec3(.2126,.7152,.0722));
    c=mix(vec3(l),c,sat*(1.-grey));
    c=max(c,0.);c=.18*pow(c/.18+1e-5,vec3(con));
    float s=smoothstep(.0,.25,l),h=smoothstep(.35,1.4,l);
    c*=mix(vec3(.94,.98,1.06),vec3(1.),s);c*=mix(vec3(1.),vec3(1.05,1.,.93),h);
    vec2 d=vUv-.5;c*=1.-vig*dot(d,d)*2.2;c*=1.-grey*.25;
    gl_FragColor=vec4(c,t.a);}`,
};

let composer = null, ao, bloom, grade, aa, dof;
function build(q) {
  if (composer) { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); for (const p of composer.passes) p.dispose && p.dispose(); composer = null; }
  if (!q.bloom && !q.ao && q.aa === 'none') return;
  const w = innerWidth, h = innerHeight;
  composer = new EffectComposer(renderer); composer.setPixelRatio(Math.min(devicePixelRatio, q.pr)); composer.setSize(w, h);
  composer.addPass(new RenderPass(scene, camera));
  ao = null;
  if (q.ao) {
    ao = new GTAOPass(scene, camera, w, h);
    ao.updateGtaoMaterial({ radius: .6, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 12, distanceFallOff: 1 });
    ao.updatePdMaterial({ samples: 12, radius: 6 });
    ao.blendIntensity = .85; composer.addPass(ao);
  }
  bloom = null;
  if (q.bloom) { bloom = new UnrealBloomPass(new T.Vector2(w, h), .3, .55, .92); composer.addPass(bloom); }
  // depth of field for cutscenes on High: the speaker sharp, the street behind them soft
  dof = null;
  if (q.ao) { dof = new BokehPass(scene, camera, { focus: 10, aperture: .00035, maxblur: .0055 }); dof.enabled = false; composer.addPass(dof); }
  grade = new ShaderPass(Grade); composer.addPass(grade);
  composer.addPass(new OutputPass());
  aa = q.aa === 'smaa' ? new SMAAPass() : q.aa === 'fxaa' ? new FXAAPass() : null;
  if (aa) composer.addPass(aa);
}
export function initPost() { build(QS()); onQuality(build); addEventListener('resize', () => composer && composer.setSize(innerWidth, innerHeight)); }
export function render(grey = 0) {
  if (!composer) { renderer.render(scene, camera); return; }
  if (bloom) { bloom.strength = .22 + nf * .55; bloom.threshold = .95 - nf * .25; }
  grade.uniforms.grey.value = grey;
  if (dof) { dof.enabled = cineOn(); if (dof.enabled) dof.uniforms.focus.value = cineFocus(); }
  composer.render();
}
