// Rooms behind the windows: an "interior mapping" shader patch for the building façades. Each window looks into a
// 4 m room (a box traced in the shader: back wall, side walls, floor and ceiling), with its own wall colour, floor,
// and some furniture against the back wall, all varied per room. By day the rooms are dim behind the glass's
// reflection; at night the rooms the façade's night map marks as lit glow warm, the rest stay dark. No geometry,
// no textures, a few dozen shader instructions on window pixels only.
// Works on the procedural façade and on the plaster/glass images js/assets.js swaps in: a window is found by its
// colour (dark blue-grey glass), and rooms follow the façade's 4 x 4 bays per texture tile.
import { T } from './util.js';

export const interiorU = { uNight: { value: 0 } };   // world.js sets this from the night factor

const GLSL = /* glsl */`
varying vec3 vIwPos; varying vec3 vIwN;
uniform float uNight;
float ih(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
// trace into the room behind a window. o: the point on the façade in bay units (x across, y up), d: view direction
// in the same frame with +z into the building. Returns the colour seen; lit: is the room's light on
vec3 room(vec2 o, vec3 d, vec3 seed, float lit, float tower) {
  float D = tower > .5 ? 1.6 : 1.0;                       // offices run deeper than flats
  vec2 tw = (step(0.0, d.xy) - o) / d.xy;                  // side walls / floor and ceiling
  float tz = D / max(d.z, 1e-3), t = min(min(tw.x, tw.y), tz);
  vec3 h = vec3(o, 0.0) + d * t;
  float r1 = ih(seed), r2 = ih(seed + 7.1), r3 = ih(seed + 13.7);
  vec3 wallC = mix(vec3(.82, .78, .70), vec3(.62, .70, .74), r1) * (tower > .5 ? .95 : 1.0);
  if (r2 > .8) wallC = vec3(.70, .52, .42);
  vec3 floorC = tower > .5 ? vec3(.30, .32, .35) : mix(vec3(.45, .30, .20), vec3(.55, .50, .44), r3);
  vec3 c;
  if (t == tz) {                                           // back wall, with something against it
    c = wallC;
    float fx = h.x, fy = h.y;
    if (tower > .5) { if (fy < .26 && abs(fx - .5 + (r2 - .5) * .3) < .3) c = vec3(.22, .21, .2); if (fy > .26 && fy < .34 && abs(fx - .5 + (r2 - .5) * .3) < .18) c = vec3(.08, .1, .12); }
    else {
      if (r3 < .5 && fy < .22 && abs(fx - .35 - r1 * .3) < .26) c = mix(vec3(.35, .2, .15), vec3(.2, .27, .35), r2);   // sofa or bed
      if (r3 >= .5 && fx > .62 && fx < .9 && fy < .62) c = vec3(.30, .22, .15);                                         // shelves
      if (abs(fx - .3 - r2 * .4) < .1 && abs(fy - .62) < .08) c = mix(vec3(.85, .65, .35), vec3(.25, .45, .55), r1);   // a picture
    }
  } else if (t == tw.y) c = d.y > 0.0 ? wallC * 1.08 : floorC * (.8 + .2 * fract(h.x * 3.0));   // ceiling / floor
  else c = wallC * mix(.78, .55, uNight);                                     // side walls
  float depth = clamp(t * d.z / D, 0.0, 1.0);
  // light: by day, what comes through the window (falling off inside); at night, a warm ceiling light or nothing
  vec3 day = c * mix(.42, .16, depth) * (tower > .5 ? .55 : 1.0);
  vec3 lamp = tower > .5 ? vec3(1.0, .88, .7) : vec3(1.0, .74, .45);   // offices: warm-white panels; homes: tungsten
  float zr = h.z / D, pool = 1.0 - .6 * length(vec2(h.x - .5, zr - .45));
  lit *= step(ih(seed + 9.2), tower > .5 ? .55 : .8);   // not every window the night map marks is a lit room
  // light falls off from the ceiling down, and the fittings themselves glow: rows of panels in offices, one shade at home
  float fall = mix(.45, 1.0, clamp(h.y, 0.0, 1.0)), fit = 0.0;
  if (t == tw.y && d.y > 0.0) fit = tower > .5 ? step(.78, fract(zr * 3.0 + .1)) * step(.12, fract(h.x * 2.0)) * step(fract(h.x * 2.0), .88)
                                              : smoothstep(.12, .06, length(vec2(h.x - .5, zr - .45)));
  vec3 night = (c * mix(.035, (tower > .5 ? .34 : .5) * pool * fall, lit) + lamp * fit * lit * 1.6) * lamp;
  return mix(day, night, uNight);
}
`;

// patch a façade material; tower: curtain-wall glass (two full-height panes a bay) rather than punched windows
export function addInteriors(m, tower = false) {
  m.onBeforeCompile = sh => {
    sh.uniforms.uNight = interiorU.uNight;
    sh.vertexShader = 'varying vec3 vIwPos; varying vec3 vIwN;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n  vIwPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vIwN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = GLSL + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  {
    vec3 N = normalize(vIwN);
    #ifdef USE_MAP
    if (abs(N.y) < .5) {
      vec3 tx = texture2D(map, vMapUv).rgb;
      float lum = dot(tx, vec3(.299, .587, .114));
      float glass = ${tower ? 'step(texture2D(roughnessMap, vRoughnessMapUv).g, .15)' : 'step(lum, .62) * step(tx.r + .02, tx.b)'}; // towers: the glass is what is smooth
      if (glass > .5) {
        vec2 c4 = vMapUv * 4.0, cell = floor(c4), o = fract(c4);
        vec3 Tg = normalize(vec3(N.z, 0.0, -N.x)), V = normalize(vIwPos - cameraPosition);
        vec3 d = normalize(vec3(dot(V, Tg), V.y, -dot(V, N)));
        ${tower ? 'o.x = fract(o.x * 2.0); d.x *= 2.0; d = normalize(d);' : ''}
        float lit = 0.0;
        #ifdef USE_EMISSIVEMAP
        lit = step(.1, emissiveColor.r);
        #endif
        vec3 seed = vec3(cell, floor(dot(vIwPos, N) * .37))${tower ? ' + vec3(floor(fract(c4.x) * 2.0) * 17.0)' : ''};
        vec3 inside = room(o, d, seed, lit, ${tower ? '1.0' : '0.0'});
        #ifdef USE_EMISSIVEMAP
        // lit rooms at night take the colour of their light (warm lamps, cool office tubes) and differ in brightness
        { float on = lit * uNight; vec3 hue = mix(emissiveColor.rgb / max(max(emissiveColor.r, emissiveColor.g), max(emissiveColor.b, .01)), vec3(1.0, .82, .6), .45);
          inside *= mix(vec3(1.0), pow(hue, vec3(1.5)) * mix(.7, 1.5, ih(seed + 11.3)), on); }
        #endif
        // some rooms have their blinds down: slats on the glass, catching the light from inside at night (dark when the office is)
        if (ih(seed + 3.3) > .72) { float sl = step(.5, fract(o.y * 26.0)); vec3 bl = mix(mix(vec3(.78, .76, .7) * .5, vec3(.9, .72, .5) * mix(.03, .55, lit), uNight), inside, .35); inside = mix(inside, bl, (.75 + .25 * sl) * step(1.0 - ih(seed + 5.1) * .7, 1.0 - o.y)); }
        // glass: reflection at grazing angles, the room straight on
        float fres = pow(1.0 - clamp(dot(-V, N), 0.0, 1.0), 3.0);
        float see = (1.0 - fres) * ${tower ? 'mix(.3 * mix(1.0, .35, smoothstep(60.0, 220.0, length(vIwPos - cameraPosition))), .9, uNight)' : '.9'};   // tinted office glass: by day mostly reflection, more so from afar
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .35, see);
        totalEmissiveRadiance = mix(totalEmissiveRadiance * mix(1.0, .25, uNight), inside, see);   // at a slant the glass mostly reflects: only a little of the flat night glow comes through
      }${tower ? ' else totalEmissiveRadiance *= mix(1.0, .15, uNight);' : ''}
    }
    #endif
  }`);
  };
  m.customProgramCacheKey = () => 'interiors' + (tower ? 1 : 0);
  m.needsUpdate = true;
}
