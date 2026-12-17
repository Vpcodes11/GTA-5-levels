// Weathering for the painted (plaster) facades: what years of sun, rain and traffic do to a wall. Clean pastel boxes
// read as toys; real walls are dirtier at the foot (splash-back and exhaust), streaked where rain runs off the sills,
// faded in broad patches, and less saturated than the paint chip. All in world space, so it never stretches with a
// building's size, and it differs from wall to wall. Chains any earlier onBeforeCompile (interiors.js).
const GLSL = /* glsl */`
varying vec3 vWtPos; varying vec3 vWtN;
float wtH(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float wtN(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(wtH(i), wtH(i + vec2(1, 0)), f.x), mix(wtH(i + vec2(0, 1)), wtH(i + vec2(1, 1)), f.x), f.y); }
`;
export function weathered(m, amount = 1) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev && prev(sh, r);
    sh.vertexShader = 'varying vec3 vWtPos; varying vec3 vWtN;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 wp = vec4(transformed, 1.0); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
        wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
        #endif
        vWtPos = (modelMatrix * wp).xyz; vWtN = normalize(mat3(modelMatrix) * wn); }`);
    sh.fragmentShader = GLSL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      if (abs(vWtN.y) < .5) {
        float u = abs(vWtN.x) > abs(vWtN.z) ? vWtPos.z : vWtPos.x, y = vWtPos.y, A = ${amount.toFixed(2)};
        float wall = wtH(floor(vec2(vWtPos.x, vWtPos.z) / 9.0));                       // each wall weathers its own way
        // paint is never as bright as the chip: a little less saturated and a touch warmer-grey
        float l = dot(diffuseColor.rgb, vec3(.299, .587, .114));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(l) * vec3(1.02, .99, .94), .3 * A);
        // broad sun-fading and damp patches
        float big = wtN(vec2(u, y) / 6.5 + wall * 40.0) * .6 + wtN(vec2(u, y) / 2.1) * .4;
        diffuseColor.rgb *= mix(1.0, mix(.78, 1.06, big), A);
        // rain streaks running down from the ledges: thin in u, long in y
        float st = wtN(vec2(u * 2.3, y * .09 + wall * 9.0)) * wtN(vec2(u * 7.0 + 3.0, y * .2));
        diffuseColor.rgb *= 1.0 - smoothstep(.25, .6, st) * .32 * A * (.5 + wall);
        // splash-back and exhaust at the foot of the wall
        float foot = smoothstep(2.2, .15, y) * (.7 + .3 * wtN(vec2(u * 1.3, 1.0)));
        diffuseColor.rgb *= 1.0 - foot * .32 * A;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.95, .9, .82), foot * .5 * A);
      }`);
  };
  const key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
  m.customProgramCacheKey = () => key() + 'wt' + amount;
  m.needsUpdate = true;
  return m;
}

// Large-scale mottling for big flat ground (beach sand, dry fields): a repeating photo texture reads as one flat
// colour from any height, real ground never does. Broad patches, lighter and darker, slightly shifted in hue, in
// world space. scale: metres per patch; amount: how strong; tint: the colour the darker patches lean towards.
export function mottled(m, scale = 30, amount = .18, tint = [.85, .8, .7]) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev && prev(sh, r);
    sh.vertexShader = 'varying vec3 vMtPos;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
        #endif
        vMtPos = (modelMatrix * wp).xyz; }`);
    sh.fragmentShader = 'varying vec3 vMtPos;\n' + GLSL.replace(/varying vec3 vWtPos; varying vec3 vWtN;\n/, '') + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 w = vMtPos.xz / ${scale.toFixed(1)};
        float n = wtN(w) * .55 + wtN(w * 2.7 + 5.0) * .3 + wtN(w * 8.1 + 9.0) * .15;
        float k = (n - .5) * 2.0 * ${amount.toFixed(3)};
        diffuseColor.rgb *= 1.0 + k;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(${tint.map(v => v.toFixed(3)).join(', ')}), smoothstep(.45, .2, n) * ${(amount * 2.5).toFixed(3)}); }`);
  };
  const key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
  m.customProgramCacheKey = () => key() + 'mt' + scale + amount;
  m.needsUpdate = true;
  return m;
}
