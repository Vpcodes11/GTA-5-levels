// Post-processing: ambient occlusion, glow around bright lights, sun shafts, a colour grade and edge smoothing.
// Low quality skips all of it and draws straight to the screen.
import { T } from './util.js';
import { renderer, scene, camera, nf, sunDir } from './world.js';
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
  uniforms: { tDiffuse: { value: null }, sat: { value: 1.03 }, vig: { value: .36 }, grey: { value: 0 }, con: { value: 1.12 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float sat,vig,grey,con;varying vec2 vUv;
    void main(){vec4 t=texture2D(tDiffuse,vUv);vec3 c=t.rgb;float l=dot(c,vec3(.2126,.7152,.0722));
    c=mix(vec3(l),c,sat*(1.-grey));
    c=max(c,0.);c=.18*pow(c/.18+1e-5,vec3(con));
    float s=smoothstep(.0,.25,l),h=smoothstep(.35,1.4,l);
    c*=mix(vec3(.98,.99,1.02),vec3(1.),s);c*=mix(vec3(1.),vec3(1.05,1.,.93),h);
    vec2 d=vUv-.5;c*=1.-vig*dot(d,d)*2.2;c*=1.-grey*.25;
    gl_FragColor=vec4(c,t.a);}`,
};

// sun shafts (Medium and up): light streaming from the sun through gaps between buildings, trees and clouds. A
// radial blur of the brightest pixels toward the sun's place on screen; dark silhouettes block it naturally.
const Shafts = {
  uniforms: { tDiffuse: { value: null }, sun: { value: new T.Vector2(.5, .5) }, str: { value: 0 }, thr: { value: 1.05 }, asp: { value: 1.7 }, tint: { value: new T.Color(1, .9, .75) } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform vec2 sun;uniform float str,thr,asp;uniform vec3 tint;varying vec2 vUv;
    void main(){vec4 t=texture2D(tDiffuse,vUv);vec3 c=t.rgb;
      if(str>0.001){vec2 d=sun-vUv;float dist=length(d*vec2(asp,1.));vec2 st=d/24.;vec2 p=vUv+st*fract(sin(dot(vUv,vec2(12.9,78.2)))*43758.5);float w=1.;vec3 acc=vec3(0.);
        for(int i=0;i<24;i++){p+=st;vec3 s=texture2D(tDiffuse,clamp(p,0.,1.)).rgb;float l=dot(s,vec3(.2126,.7152,.0722));float e=smoothstep(.5,.06,length((p-sun)*vec2(asp,1.)));acc+=min(s,vec3(6.))*max(l-thr,0.)/max(l,1e-3)*w*e;w*=.93;}
        c+=acc/24.*str*tint*smoothstep(1.3,.0,dist);}
      gl_FragColor=vec4(c,t.a);}`,
};
const sunV = new T.Vector3(), camF = new T.Vector3();

let composer = null, ao, bloom, grade, aa, dof, shafts;
function build(q) {
  if (composer) { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); for (const p of composer.passes) p.dispose && p.dispose(); composer = null; }
  if (!q.bloom && !q.ao && !q.shafts && q.aa === 'none') return;
  const w = innerWidth, h = innerHeight;
  composer = new EffectComposer(renderer); composer.setPixelRatio(Math.min(devicePixelRatio, q.pr)); composer.setSize(w, h);
  composer.addPass(new RenderPass(scene, camera));
  ao = null;
  if (q.ao) {
    ao = new GTAOPass(scene, camera, w, h);
    ao.normalMaterial.side = T.DoubleSide;   // several models wind their faces inward: seen from the front only, the pass looked through the bodywork and shaded the paint with what is inside
    ao.updateGtaoMaterial({ radius: .6, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 12, distanceFallOff: 1 });
    ao.updatePdMaterial({ samples: 12, radius: 6 });
    // the pass draws the scene's normals and depth with one solid material, which turns every smoke puff and other
    // sprite into an opaque square and every see-through decal into a surface: they cast dark, square shadows of
    // occlusion. Leaf and grass cards would count as solid squares too. Leave them out, and sprites and anything transparent that does not write depth, as it does lines and points.
    { const hide = ao._overrideVisibility.bind(ao);
      ao._overrideVisibility = function () { hide(); const cache = this._visibilityCache;
        this.scene.traverseVisible(o => { const m = o.material; if (o.isSprite || (m && !Array.isArray(m) && (m.userData?.leaf || m.transparent && !m.depthWrite))) cache.push(o); });
        for (let i = 0; i < cache.length; i++) cache[i].visible = false; }; }
    ao.blendIntensity = .85; composer.addPass(ao);
  }
  bloom = null;
  if (q.bloom) { bloom = new UnrealBloomPass(new T.Vector2(w, h), .3, .55, .92); composer.addPass(bloom); }
  shafts = null;
  if (q.shafts) { shafts = new ShaderPass(Shafts); composer.addPass(shafts); }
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
  if (shafts) {
    // the sun's place on screen, and how much it should stream: daytime, in front of the camera, weaker overhead
    sunV.copy(camera.position).addScaledVector(sunDir, 800).project(camera); camera.getWorldDirection(camF);
    const facing = camF.dot(sunDir), day = Math.max(0, Math.min(1, sunDir.y * 4)) * (1 - nf), low = 1 - Math.max(0, sunDir.y - .35) * 1.2;
    shafts.uniforms.sun.value.set(sunV.x * .5 + .5, sunV.y * .5 + .5); shafts.uniforms.asp.value = innerWidth / innerHeight;
    // only light near the sun streams, and the shafts fade as the sun leaves the screen (else they wash the frame out)
    const off = Math.max(Math.abs(sunV.x), Math.abs(sunV.y)) - 1, onScr = Math.max(0, Math.min(1, 1 - off / .5));
    shafts.uniforms.str.value = facing > 0 ? Math.min(1, facing * 1.6) * day * Math.max(.35, low) * 1.6 * onScr : 0;
  }
  if (dof) { dof.enabled = cineOn(); if (dof.enabled) dof.uniforms.focus.value = cineFocus(); }
  composer.render();
}
