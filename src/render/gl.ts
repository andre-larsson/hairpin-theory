// The world drawn by three.js: one shader for the world (lit per vertex, two blended texture layers, instancing) and
// one for the sky, with a physical light (light.ts gives the numbers):
//  - the light is added in linear values: the textures and the vertex colours are decoded from sRGB (as a 2.2 power)
//    and the picture is encoded again at the end. lighting the encoded values darkens shade far too much;
//  - the light from above (the sky) and from below (the ground) are two terms, each by the share of the hemisphere
//    that the surface faces; the sun's beam by the cosine; the sun's glint has the beam's colour;
//  - the sun's beam and glint are shadowed: a depth map from the sun (DEPTH_FS, drawn by view.ts with the same
//    vertex shader, so that the trees sway and the land bends in it as in the picture), read with the hardware's
//    comparison and four taps; the light of the sky and the ground is not;
//  - the haze is Beer-Lambert, by channel: what is d away keeps exp(-βd) of its light and takes the rest from the
//    horizon's colour. Loose Gravel's fog was exp(-(d/D)²) at 190 m, a thick fog that hid where the land ends;
//  - the land bends away from the eye by d²/2R, the curvature of the world;
//  - the sky: zenith and horizon from the air, the sun's disc and the light its haze scatters forward (Henyey-
//    Greenstein), distant ridges seen through the haze, and clouds only where there are clouds;
//  - at night the car's two lamps (light.ts: lampLux): a Gaussian beam each, by the inverse square of the distance and
//    the cosine at the surface, through the haze on the way; they cast no shadow, and the light they scatter back from
//    the fog and the rain is not drawn;
//  - in the rain what faces up is wet: darker, and with water's gloss as far as it is wet (Fresnel's 2% square on, for
//    n = 1.33), smooth on a road and rough on the ground and on all else (brdf.ts: WET).
//    How much darker (a third) and the water's roughness (0.25) are chosen;
//  - every colour that a shader puts out is last multiplied by uAdapt, the eye's adaptation to the colour of the light
//    (adapt.ts), before it is encoded: the identity where the driver adapts to nothing;
//  - the cabin's glass (glass.ts) is drawn over the picture last, in two passes: what it lets through, multiplied,
//    and what it adds, the cabin it mirrors and the light that the dust on it scatters; and the drops on the screen.
// The clouds' mask has its smoothstep edges in rising order (falling edges are undefined in GLSL). A vertex with no
// normal is lit as level ground. The meshes come from mesh.ts as 32-byte vertices; here they are unpacked into the
// attributes that three.js wants, one type each.

import {
  AddEquation, Matrix3, BufferAttribute, BufferGeometry, CustomBlending, DataArrayTexture, DataTexture, DepthTexture, DoubleSide, DynamicDrawUsage, FrontSide, GLSL3, type Texture, InstancedBufferAttribute, InstancedBufferGeometry,
  InstancedInterleavedBuffer, InterleavedBufferAttribute, LinearFilter, LinearMipmapLinearFilter, Matrix4, NearestFilter, OneFactor, RawShaderMaterial, RedFormat, RepeatWrapping, Sphere, SrcColorFactor, Vector2,
  Vector3, Vector4, ZeroFactor, type IUniform,
} from 'three';
import { F0_GLOSS } from './brdf.ts';
import { AROUND_MOST, DUST_G, CAR_SOFT, NEAR_GONE, NEAR_WHOLE, PUFF_ROUND, SHADE_KEEPS, SUN_ON_CLOUD, type Cloud } from './dust.ts';
import { BAND, FILM, MIRRORED, PANES, SHELL } from './glass.ts';
import type { MeshData } from './mesh.ts';
import type { Chunk } from './stage-mesh.ts';
import { TEX, type Textures } from './textures.ts';
import { GUST, STREAMS } from '../sim/wind.ts';
import { DRIFT_TILES, WIND } from './gusts.ts';
import { L, layerKinds } from './theme.ts';

const VS = `
in vec3 position;
in vec3 normal;
in vec2 uv;
in vec4 color;
in vec4 misc;       // layer A, layer B, blend, sway
in vec4 inst0;      // instance position, scale
in vec4 inst1;      // instance cos, sin, tint, y scale
uniform mat4 modelMatrix, viewMatrix, projectionMatrix, uShadowM;
uniform vec3 uSun, uSunCol, uAmb, uGround, uEye;
uniform float uTime, uCurv, uShadowTexel;      // uShadowTexel: one texel of the sun's map, m
${WIND}
uniform highp vec2 uBend;      // how far the wind leans what grows, and how far it shakes it, at its mean, m
out vec2 vUV; out vec4 vColor; out vec3 vAlbedo, vN, vV; flat out vec2 vLayer; out float vBlend; out float vDist; out vec3 vShadow; out highp vec3 vPos;
#ifdef WATCH
// Spectators (models.ts: buildPerson): each turns to watch the car within WATCH_NEAR m of it, and faces the road as
// it stands (its instance's turn) past WATCH_FAR; its clothes and skin are picked by its tint, a number from 0 to 1
// whose first digit in eights picks the jacket, the next in threes the trousers and the next in fours the skin.
// Colours chosen.
uniform highp vec3 uCar;
const float WATCH_NEAR = 120.0, WATCH_FAR = 220.0;
const vec3 JACKETS[8] = vec3[8](vec3(0.72, 0.12, 0.1), vec3(0.12, 0.24, 0.55), vec3(0.85, 0.68, 0.12), vec3(0.16, 0.38, 0.2),
  vec3(0.95, 0.45, 0.08), vec3(0.08, 0.08, 0.09), vec3(0.45, 0.46, 0.48), vec3(0.85, 0.85, 0.83));
const vec3 TROUSERS[3] = vec3[3](vec3(0.18, 0.24, 0.36), vec3(0.07, 0.07, 0.08), vec3(0.42, 0.38, 0.28));
const vec3 SKINS[4] = vec3[4](vec3(0.94, 0.76, 0.62), vec3(0.8, 0.6, 0.45), vec3(0.58, 0.4, 0.28), vec3(0.36, 0.24, 0.17));
#endif
#ifdef BUILT
// Buildings (models.ts: buildBuilding): the paint of each one's walls, roof and door is picked by its tint, a number
// from 0 to 1 whose first digit in eights picks the walls, the next in fours the roof and the next in fours the door
// (sim/world.ts: paint, which says which kind gets which). Walls: red ochre (falu red), yellow ochre, white, pale
// grey, grey-blue, pale green, dark brown, cream. Roofs: grey metal, black, red, snow. Doors: green, blue, white, brown.
// Colours chosen.
const vec3 WALLS[8] = vec3[8](vec3(0.55, 0.15, 0.11), vec3(0.84, 0.64, 0.3), vec3(0.88, 0.87, 0.83), vec3(0.64, 0.64, 0.62),
  vec3(0.52, 0.6, 0.66), vec3(0.62, 0.68, 0.54), vec3(0.34, 0.24, 0.17), vec3(0.9, 0.82, 0.64));
const vec3 ROOFS[4] = vec3[4](vec3(0.3, 0.31, 0.33), vec3(0.12, 0.12, 0.13), vec3(0.5, 0.2, 0.14), vec3(0.92, 0.94, 0.97));
const vec3 DOORS[4] = vec3[4](vec3(0.16, 0.3, 0.22), vec3(0.14, 0.2, 0.34), vec3(0.88, 0.88, 0.86), vec3(0.36, 0.24, 0.16));
#endif
void main() {
  vec2 turn = inst1.xy;      // the cosine and the sine of the instance's turn
#ifdef WATCH
  highp vec2 look = uCar.xz - inst0.xz; highp float far = length(look);
  if (far > 0.5) turn = normalize(mix(vec2(look.y, look.x) / far, turn, smoothstep(WATCH_NEAR, WATCH_FAR, far)) + vec2(1e-4, 0.0));
#endif
  vec3 p = vec3(position.x, position.y * inst1.w, position.z);
  p = vec3(p.x * turn.x + p.z * turn.y, p.y, p.z * turn.x - p.x * turn.y) * inst0.w + inst0.xyz;
  vec3 n = vec3(normal.x * turn.x + normal.z * turn.y, normal.y, normal.z * turn.x - normal.x * turn.y);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  // The skirts under the edges of the road have no normal, and normalize() of nothing is anything: black, on most
  // graphics cards. They are lit as level ground.
  vec3 wn = mat3(modelMatrix) * n;
  float nl = length(wn);
  wn = nl > 0.0 ? wn / nl : vec3(0.0, 1.0, 0.0);
  float sway = misc.w / 255.0;
  if (sway > 0.0) {
    // what grows leans with the wind, as its pressure goes, and shakes about that, as its speed (wind.ts: gustAt; it is
    // felt a whole tree at a time, at its foot)
    highp vec2 foot = inst0.xz; highp float gust = 1.0 + ${GUST.toFixed(4)} * gustAt(dot(foot, foot) > 0.0 ? foot : wp.xz);
    highp vec2 shake = vec2(sin(uTime * 1.4 + wp.x * 0.35 + wp.z * 0.27), 0.75 * sin(uTime * 1.1 + wp.x * 0.21 - wp.z * 0.31));
    wp.xz += sway * (uWind.xy * min(uBend.x * gust * gust, 1.2) + shake * min(uBend.y * gust, 0.5));
  }
  vec2 across = wp.xz - uEye.xz;
  wp.y -= dot(across, across) * uCurv;      // the world bends away
#ifdef WATCH
  vec3 base = color.rgb;
  float k = inst1.z * 8.0;
  if (color.r > 0.99 && color.g < 0.01 && color.b > 0.99) base = JACKETS[int(min(k, 7.0))];
  else if (color.r < 0.01 && color.g > 0.99 && color.b > 0.99) base = TROUSERS[int(min(fract(k) * 3.0, 2.0))];
  else if (color.r > 0.99 && color.g > 0.99 && color.b < 0.01) base = SKINS[int(min(fract(fract(k) * 3.0) * 4.0, 3.0))];
  vec3 albedo = pow(base, vec3(2.2));
#elif defined(BUILT)
  vec3 base = color.rgb;
  float k = inst1.z * 8.0, k2 = fract(k) * 4.0;
  if (color.r > 0.99 && color.g < 0.01 && color.b > 0.99) base = WALLS[int(min(k, 7.0))];
  else if (color.r < 0.01 && color.g > 0.99 && color.b > 0.99) base = ROOFS[int(min(k2, 3.0))];
  else if (color.r > 0.99 && color.g > 0.99 && color.b < 0.01) base = DOORS[int(min(fract(k2) * 4.0, 3.0))];
  vec3 albedo = pow(base, vec3(2.2));
#else
  vec3 albedo = pow(color.rgb * inst1.z, vec3(2.2));
#endif
  vColor = vec4(albedo * (uAmb * (0.5 + 0.5 * wn.y) + uGround * (0.5 - 0.5 * wn.y)), color.a);
  vAlbedo = albedo; vN = wn;      // the sun and the gloss are lit for each pixel (brdf.ts)
  // where the sun's map sees this point: pushed out along the normal by a texel and a half, against acne
  vShadow = (uShadowM * vec4(wp.xyz + wn * (1.5 * uShadowTexel), 1.0)).xyz;
  vec3 toEye = uEye - wp.xyz;
  vDist = length(toEye);
  vV = toEye / vDist;      // a direction, not the way to the eye: a medium float does not hold 20 km
  vUV = uv; vLayer = misc.xy; vBlend = misc.z / 255.0; vPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FS = `
precision mediump float; precision mediump sampler2DArray;
uniform sampler2DArray uTex;
precision highp sampler2DShadow;
// the haze's terms are highp: a medium float holds neither 20 km nor an extinction of 1e-5 per metre
uniform vec3 uFogCol; uniform highp vec3 uExt; uniform int uAlpha; uniform mat3 uAdapt;
uniform highp sampler2DShadow uShadow; uniform float uShadowOn;
// highp, as the vertex shader has them: a uniform that both stages declare must have one precision, or nothing links
uniform highp vec3 uSun, uSunCol, uGround; uniform vec3 uZenith, uHorizon;
uniform float uF0, uRough;      // the gloss (brdf.ts): Fresnel's reflectance at normal incidence (0: none), roughness
uniform float uWet;      // 1 in the rain
// the lamps: where each is, the beam's axis and its up, its intensity in the picture's units (0 by day) and the
// tangents of its spread across and up
uniform highp vec3 uLampA, uLampB, uLampDir, uLampUp; uniform highp float uLampI; uniform highp vec2 uLampTan;
in highp vec2 vUV; in vec4 vColor; in vec3 vAlbedo, vN, vV; flat in vec2 vLayer; in float vBlend; in highp float vDist; in highp vec3 vShadow; in highp vec3 vPos;
out vec4 o;
#ifdef VARY
// The land's textures without their repeat (since the playtest of 2026-12-11, where the same 4 m of grass and 6.4 m of
// road showed again and again into the distance). The plane of the texture is cut into its tiles, and each tile draws
// its own piece of the texture: moved by a whole number of texels (so the texels of two tiles lie on one grid),
// mirrored, and on the ground turned. The borders between tiles are bent by slow waves, so they are not a square
// net, and across the last part of a tile it fades into the next, the brighter texel first, as the two layers of the
// land blend. A road's texture has its lanes across u: its tiles are cut along v only, and u is only mirrored.
// BAND, WARP and WAVES are chosen.
const float KIND[${L.COUNT}] = float[${L.COUNT}](${layerKinds().map(k => k.toFixed(1)).join(', ')});      // theme.ts: layerKinds
const float BAND = 0.22, WARP = 0.45; const vec2 WAVES = vec2(4.3, 9.7);
highp uint hashCell(highp vec2 c) { highp uvec2 q = uvec2(ivec2(c)) * uvec2(1597334673u, 3812015801u); return (q.x ^ q.y) * 1597334673u; }
vec4 piece(float layer, bool road, highp vec2 at, highp vec2 cell, highp vec2 dx, highp vec2 dy) {
  highp uint n = hashCell(cell);
  highp vec2 q = at - cell, off = vec2(n & 127u, (n >> 7) & 127u) / 128.0, sgn = vec2((n & 16384u) != 0u ? -1.0 : 1.0, (n & 32768u) != 0u ? -1.0 : 1.0);
  if (road) { q.x = at.x; off.x = 0.0; }
  else if ((n & 65536u) != 0u) { q = q.yx; dx = dx.yx; dy = dy.yx; }
  return textureGrad(uTex, vec3(q * sgn + off, layer), dx, dy);
}
${WIND}
uniform sampler2D uNoise; uniform vec3 uDrift; uniform highp vec2 uDrifted;
// What the wind blows along the ground, snow or sand (wind.ts: Wind.lift): streaks along it, that come with the gusts
// strong enough to lift it and go with the lulls. Two noises, stretched along the wind and moving with it, one faster
// than the other, so that the streaks change as they go; each fades out where it is too fine for the eye's distance.
// How much of the ground they cover here, 0 to 1. The sizes are chosen.
float streaks(highp vec2 p, highp float far) {
  highp float force = uWind.z * (1.0 + ${GUST.toFixed(4)} * gustAt(p)) / uWind.w;
  if (force < ${STREAMS[0].toFixed(4)} || far > 260.0) return 0.0;
  highp vec2 q = vec2(dot(p, uWind.xy), p.x * uWind.y - p.y * uWind.x);
  q.y += 0.6 * sin(q.x * 0.11) + 0.25 * sin(q.x * 0.31 + q.y * 0.2);
  float n = 0.6 * texture(uNoise, vec2(q.x / ${DRIFT_TILES[0]![0].toFixed(1)} - uDrifted.x, q.y / ${DRIFT_TILES[0]![1].toFixed(1)})).r
    + 0.4 * mix(texture(uNoise, vec2(q.x / ${DRIFT_TILES[1]![0].toFixed(1)} - uDrifted.y, q.y / ${DRIFT_TILES[1]![1].toFixed(1)} + 0.37)).r, 0.5, smoothstep(40.0, 110.0, far));
  return smoothstep(0.5, 0.72, n) * smoothstep(${STREAMS[0].toFixed(4)}, ${STREAMS[1].toFixed(4)}, force) * (1.0 - smoothstep(120.0, 260.0, far));
}
vec4 over(vec4 a, vec4 b, float k) { return mix(a, b, smoothstep(0.3, 0.7, k + (b.g - a.g) * 0.8)); }
// two waves a way, of lengths that share nothing with the tile's: a noise here cost a third of the pictures where
// the processor draws them (headless Chrome, the smoke)
vec4 laid(float layer, highp vec2 at, highp vec2 dx, highp vec2 dy) {
  float kind = KIND[int(layer + 0.5)];
  if (kind < 0.5) return textureGrad(uTex, vec3(at, layer), dx, dy);
  bool road = kind < 1.5;
  highp vec2 w = at + 0.25 * WARP * (sin(at.yx * WAVES.x + vec2(0.0, 2.0)) + sin((at.xy + at.yx * 0.6) * WAVES.y + vec2(4.0, 1.0)));
  highp vec2 cell = floor(w); vec2 k = smoothstep(1.0 - BAND, 1.0, w - cell);
  if (road) { cell.x = 0.0; k.x = 0.0; }
  vec4 a = piece(layer, road, at, cell, dx, dy);
  if (k.x > 0.0) a = over(a, piece(layer, road, at, cell + vec2(1.0, 0.0), dx, dy), k.x);
  if (k.y > 0.0) {
    vec4 b = piece(layer, road, at, cell + vec2(0.0, 1.0), dx, dy);
    if (k.x > 0.0) b = over(b, piece(layer, road, at, cell + vec2(1.0, 1.0), dx, dy), k.x);
    a = over(a, b, k.y);
  }
  return a;
}
#endif
highp vec3 lamp(highp vec3 at, highp vec3 n) {
  highp vec3 d = vPos - at; highp float r2 = max(dot(d, d), 1e-4), r = sqrt(r2);
  highp float ahead = dot(d, uLampDir);
  if (ahead <= 0.0) return vec3(0.0);
  highp vec3 side = cross(uLampDir, uLampUp);
  highp float h = dot(d, side) / ahead / uLampTan.x, v = dot(d, uLampUp) / ahead / uLampTan.y;
  return vec3(uLampI * exp(-0.5 * (h * h + v * v)) * max(dot(n, -d / r), 0.0) / r2) * exp(-uExt * r);
}
void main() {
#ifdef VARY
  highp vec2 dx = dFdx(vUV), dy = dFdy(vUV);
  vec4 a = laid(vLayer.x, vUV, dx, dy);
  // a road's frayed edge (stage-mesh.ts: FRAY): its texture lies along the road and the verge's by the world, as the verge
  // past it has it, so that the two meet with no seam; the stones that stand out of the road's lie on over the verge, and
  // slow waves carry the edge in and out
  bool fray = KIND[int(vLayer.x + 0.5)] == 1.0 && KIND[int(vLayer.y + 0.5)] == 2.0;
  highp vec2 ground = vPos.xz * 0.25, gx = dFdx(ground), gy = dFdy(ground);
  if (vBlend > 0.004) {
    vec4 b = fray ? laid(vLayer.y, ground, gx, gy) : laid(vLayer.y, vUV, dx, dy);
    if (fray) {
      highp vec2 p = vPos.xz;
      float waves = sin(p.x * 2.3 + 1.7 * sin(p.y * 1.1)) * sin(p.y * 2.9 + 1.3 * sin(p.x * 1.7));
      // how far each texel stands out of its own texture, whose mean is its smallest picture: so that a pale road's edge
      // is no further out than a dark one's
      float out1 = a.g - textureLod(uTex, vec3(0.5, 0.5, vLayer.x), 7.0).g, out2 = b.g - textureLod(uTex, vec3(0.5, 0.5, vLayer.y), 7.0).g;
      a = mix(a, b, smoothstep(0.35, 0.65, vBlend + 4.0 * vBlend * (1.0 - vBlend) * (0.3 * waves - 1.1 * (out1 - out2))));
    } else
#else
  vec4 a = texture(uTex, vec3(vUV, vLayer.x));
  if (vBlend > 0.004) {
    vec4 b = texture(uTex, vec3(vUV, vLayer.y));
#endif
    a = mix(a, b, smoothstep(0.3, 0.7, vBlend + (a.g - 0.5) * 0.5));
  }
  // the share of the sun that reaches this point: 1 outside the map, fading to it near the map's edge
  float sun = 1.0;
  if (uShadowOn > 0.5) {
    vec2 e = min(vShadow.xy, 1.0 - vShadow.xy);
    float edge = smoothstep(0.0, 0.1, min(e.x, e.y));
    if (edge > 0.0 && vShadow.z < 1.0) {
      float h = 0.5 / float(textureSize(uShadow, 0).x), lit = 0.25 * (texture(uShadow, vShadow + vec3(-h, -h, 0.0)) + texture(uShadow, vShadow + vec3(h, -h, 0.0))
        + texture(uShadow, vShadow + vec3(-h, h, 0.0)) + texture(uShadow, vShadow + vec3(h, h, 0.0)));
      sun = mix(1.0, lit, edge);
    }
  }
  vec3 t = pow(a.rgb, vec3(2.2)), n = normalize(vN), v = normalize(vV);
#ifdef VARY
  // the snow or the sand that streams over it, as light as what lies there; not up a bank, whose facets would show in
  // the streaks as kinks
  float level = smoothstep(0.93, 0.99, n.y), blown = uWind.w > 0.0 && level > 0.0 ? 0.75 * level * streaks(vPos.xz, vDist) : 0.0;
  t = mix(t, uDrift / max(vAlbedo, vec3(0.02)), blown);
#endif
  float nl = max(dot(n, uSun), 0.0);
  // in the rain a surface that faces up is wet (brdf.ts: WET): darker, and with water's gloss as far as it is wet,
  // smooth where it lies as a film on a road, and rough on the ground and on what grows or stands on it, which drink
  // it or hold it in drops
  float f0 = uF0, rough = uRough, wet = uWet * smoothstep(0.3, 0.8, n.y), film = 1.0;
  if (wet > 0.0 && f0 == 0.0) {
    t *= 1.0 - wet / 3.0; f0 = 0.02; film = wet; rough = 0.6;
#ifdef VARY
    rough = mix(0.25, 0.6, mix(step(1.5, KIND[int(vLayer.x + 0.5)]), step(1.5, KIND[int(vLayer.y + 0.5)]), vBlend));
#endif
  }
  highp vec3 lit = uSunCol * (nl * sun);
  if (uLampI > 0.0) lit += lamp(uLampA, n) + lamp(uLampB, n);
  vec4 c = vec4(t * (vColor.rgb + vAlbedo * lit), a.a * vColor.a);
  if (uAlpha == 0) { if (c.a < 0.5) discard; c.a = 1.0; }
  if (f0 > 0.0) {
    // the gloss (brdf.ts): what it lets through lights the paint under it; it mirrors the sky or the ground, by the
    // share that its lobe sends back (Karis), and glints with the sun (GGX, Smith, Schlick), in highp: α⁴ is 1e-4
    highp float nv = max(dot(n, v), 1e-4), al = rough * rough, a2 = al * al, k = al * 0.5;
    vec3 r = reflect(-v, n);
    vec3 env = r.y < 0.0 ? uGround : mix(uHorizon, uZenith, pow(clamp(r.y / max(length(r.xz), 1e-4) * 1.6, 0.0, 1.0), 0.6));
    vec4 q = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
    float a004 = min(q.x * q.x, exp2(-9.28 * nv)) * q.x + q.y, share = film * (f0 * (-1.04 * a004 + q.z) + (1.04 * a004 + q.w));
    c.rgb = c.rgb * (1.0 - share) + env * share;
    if (nl > 0.0) {
      highp vec3 h = normalize(uSun + v);
      highp float nh = max(dot(n, h), 0.0), d = nh * nh * (a2 - 1.0) + 1.0;
      highp float spec = a2 / (3.14159265 * d * d) * (nl / (nl * (1.0 - k) + k)) * (nv / (nv * (1.0 - k) + k))
        * (f0 + (1.0 - f0) * pow(1.0 - max(dot(v, h), 0.0), 5.0)) / (4.0 * nl * nv);
      c.rgb += uSunCol * (3.14159265 * spec * nl * sun * film);
    }
  }
  vec3 kept = exp(-uExt * vDist);      // highp, as its terms are
  c.rgb = uAdapt * (c.rgb * kept + uFogCol * (1.0 - kept));
  o = vec4(pow(clamp(c.rgb, 0.0, 1.0), vec3(1.0 / 2.2)), c.a);
}`;
/** The sun's depth map: the depth only, with the same holes that alpha cuts in the picture. */
const DEPTH_FS = `
precision mediump float; precision mediump sampler2DArray;
uniform sampler2DArray uTex;
in vec2 vUV; flat in vec2 vLayer;
out vec4 o;
void main() {
  if (texture(uTex, vec3(vUV, vLayer.x)).a < 0.5) discard;
  o = vec4(1.0);
}`;
const SKY_VS = `
out vec2 vP;
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2.0 - 1.0; vP = p; gl_Position = vec4(p, 1.0, 1.0); }`;
const SKY_FS = `
precision highp float;      // one quad; a medium float cannot draw a sun disc 0.0005 rad across
uniform vec3 uR, uU, uF, uHorizon, uZenith, uRidgeFar, uRidgeNear, uSunDir, uDisc, uAureole, uCloud;
uniform vec2 uTan, uCloudsTo; uniform float uTime, uSunR, uG, uClouds, uSeaOn; uniform vec3 uSea; uniform sampler2D uNoise; uniform mat3 uAdapt;
in vec2 vP; out vec4 o;
void main() {
  vec3 d = normalize(uF + uR * vP.x * uTan.x + uU * vP.y * uTan.y);
  float el = d.y / max(length(d.xz), 1e-4), az = atan(d.x, d.z);
  vec3 col = mix(uHorizon, uZenith, pow(clamp(el * 1.6, 0.0, 1.0), 0.6));
  if (d.y > 0.0 && uClouds > 0.0) {
    vec2 uv = d.xz / (d.y + 0.22) * 0.16 - uCloudsTo * uTime * 0.0021;
    float c = texture(uNoise, uv).r * 0.62 + texture(uNoise, uv * 2.9 + 0.3).r * 0.38;
    col = mix(col, uCloud, smoothstep(0.48, 0.72, c) * 0.55 * smoothstep(0.03, 0.35, el));
    col = mix(col, uZenith * 0.82, (1.0 - smoothstep(0.25, 0.5, c)) * 0.4 * smoothstep(0.05, 0.4, el));
  }
  // the haze scatters the sun's light forward, and the sun's disc
  float cs = dot(d, uSunDir), gg = uG * uG;
  col += uAureole * 3.14159265 * (1.0 - gg) / (12.5663706 * pow(1.0 + gg - 2.0 * uG * cs, 1.5));
  col = mix(col, uDisc * 64.0, 1.0 - smoothstep(uSunR * 0.85, uSunR * 1.15, acos(clamp(cs, -1.0, 1.0))));
  float far = 0.05 + 0.022 * sin(az * 2.0 + 1.0) + 0.012 * sin(az * 5.0 + 2.3) + 0.006 * sin(az * 11.0) + 0.007 * abs(fract(az * 0.15915494 * 220.0) - 0.5);
  float near = 0.018 + 0.016 * sin(az * 3.0 + 4.0) + 0.008 * sin(az * 7.0 + 0.7) + 0.012 * abs(fract(az * 0.15915494 * 140.0) - 0.5);
  // on an ocean world no ridges: below the horizon is the sea, past the far land's islands, which mirrors the sky at
  // its horizon by a grazing light's share (uSea), and darker as it is seen more steeply
  if (uSeaOn > 0.5) { if (el < 0.0) col = uSea * (1.0 - smoothstep(0.0, 0.08, -el) * 0.6); }
  else { if (el < far) col = uRidgeFar; if (el < near) col = uRidgeNear; }
  o = vec4(pow(clamp(uAdapt * col, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;

/** The uniforms that every material of the world shares: the light, the fog, the eye, the time and the textures. */
export interface World {
  uSun: IUniform<Vector3>; uSunCol: IUniform<Vector3>; uAmb: IUniform<Vector3>; uGround: IUniform<Vector3>; uEye: IUniform<Vector3>;
  /** Where the car is: the spectators watch it (VS: WATCH). */
  uCar: IUniform<Vector3>;
  /** The sky's radiance at the zenith and at the horizon, as the sky draws it: what a gloss mirrors. */
  uZenith: IUniform<Vector3>; uHorizon: IUniform<Vector3>;
  uFogCol: IUniform<Vector3>; uExt: IUniform<Vector3>; uCurv: IUniform<number>; uTime: IUniform<number>; uTex: IUniform<DataArrayTexture>;
  /** The sun's depth map: from a point of the world to the map, the map, one texel of it in metres and in the map's
   *  units, and whether there is one (1) or the sun casts no shadow here (0). */
  uShadowM: IUniform<Matrix4>; uShadow: IUniform<DepthTexture | null>; uShadowTexel: IUniform<number>; uShadowOn: IUniform<number>;
  /** 1 in the rain: what faces up is wet. */
  uWet: IUniform<number>;
  /** The wind (sim/wind.ts; WIND in gusts.ts), how it bends what grows, and what it carries along the ground: the colour of
   *  that, and how far its streaks have gone, as a share of each of their two noises' tiles. */
  uWind: IUniform<Vector4>; uGusts: IUniform<Vector3>; uBend: IUniform<Vector2>; uDrift: IUniform<Vector3>; uDrifted: IUniform<Vector2>; uNoise: IUniform<DataTexture>;
  /** The car's lamps: where each is, the beam's axis and its up, the intensity of each in the picture's units (0: off),
   *  and the tangents of its spread across and up. */
  uLampA: IUniform<Vector3>; uLampB: IUniform<Vector3>; uLampDir: IUniform<Vector3>; uLampUp: IUniform<Vector3>; uLampI: IUniform<number>; uLampTan: IUniform<Vector2>;
  /** The eye's adaptation to the colour of the light (adapt.ts), which every colour put out is multiplied by. */
  uAdapt: IUniform<Matrix3>;
}
/** The layer of what the sun's depth map leaves out: the sky, the car's soft shadow, lamps. */
export const NO_SHADOW_LAYER = 1;
/** The spectators' layer: the sun's map draws them in a pass of their own, turned as they are drawn (depthMaterial). */
export const WATCH_LAYER = 2;
export interface Sky {
  uR: IUniform<Vector3>; uU: IUniform<Vector3>; uF: IUniform<Vector3>; uHorizon: IUniform<Vector3>; uZenith: IUniform<Vector3>;
  uRidgeFar: IUniform<Vector3>; uRidgeNear: IUniform<Vector3>; uSunDir: IUniform<Vector3>; uDisc: IUniform<Vector3>; uAureole: IUniform<Vector3>; uCloud: IUniform<Vector3>;
  /** Which way the clouds go, along x and z: with the wind. */
  uCloudsTo: IUniform<Vector2>;
  uTan: IUniform<Vector2>; uTime: IUniform<number>; uSunR: IUniform<number>; uG: IUniform<number>; uClouds: IUniform<number>; uNoise: IUniform<DataTexture>;
  /** 1 on an ocean world, and the sea at its horizon there. */
  uSeaOn: IUniform<number>; uSea: IUniform<Vector3>;
  /** The world's uAdapt. */
  uAdapt: IUniform<Matrix3>;
}

/** All the textures as layers of one array texture, with texels you can see. */
export function arrayTexture(t: Textures, anisotropy: number): DataArrayTexture {
  const tex = new DataArrayTexture(t.pixels, TEX, TEX, L.COUNT);
  tex.generateMipmaps = true; tex.minFilter = LinearMipmapLinearFilter; tex.magFilter = NearestFilter;
  tex.wrapS = tex.wrapT = RepeatWrapping; tex.anisotropy = anisotropy; tex.needsUpdate = true;
  return tex;
}
export function noiseTexture(t: Textures): DataTexture {
  const tex = new DataTexture(t.noise, t.noiseSize, t.noiseSize, RedFormat);
  tex.minFilter = tex.magFilter = LinearFilter; tex.wrapS = tex.wrapT = RepeatWrapping; tex.unpackAlignment = 1; tex.needsUpdate = true;
  return tex;
}

export function createWorld(tex: DataArrayTexture, noise: DataTexture): World {
  const v = (): IUniform<Vector3> => ({ value: new Vector3() });
  return {
    uSun: v(), uSunCol: v(), uAmb: v(), uGround: v(), uEye: v(), uCar: v(), uZenith: v(), uHorizon: v(), uFogCol: v(), uExt: v(), uCurv: { value: 0 }, uTime: { value: 0 }, uTex: { value: tex },
    uShadowM: { value: new Matrix4() }, uShadow: { value: null }, uShadowTexel: { value: 0 }, uShadowOn: { value: 0 },
    uWind: { value: new Vector4(1, 0, 0, 0) }, uGusts: v(), uBend: { value: new Vector2() }, uDrift: v(), uDrifted: { value: new Vector2() }, uNoise: { value: noise },
    uWet: { value: 0 }, uLampA: v(), uLampB: v(), uLampDir: v(), uLampUp: v(), uLampI: { value: 0 }, uLampTan: { value: new Vector2(1, 1) },
    uAdapt: { value: new Matrix3() },
  };
}

export interface MaterialOptions {
  /** A gloss over it (brdf.ts): Fresnel's reflectance at normal incidence, and its roughness. */
  gloss?: { f0: number; roughness: number };
  /** Blended by its alpha, laid over what is drawn already. Without it, alpha cuts holes. */
  blend?: boolean;
  /** Lit by this and not by the world's light: for lamps. `amb` lights it from every side, unless `ground` is given. */
  amb?: Vector3; ground?: Vector3; sunCol?: Vector3;
  /** For the land and the road: each tile of a texture draws its own piece of it, so that nothing repeats (FS: VARY). */
  varied?: boolean;
  /** Nothing streams over it in the wind: for the sea. */
  calm?: boolean;
  /** Never wet: for the cabin, which the rain does not reach. */
  dry?: boolean;
  /** For the spectators: each turns to watch the car, in clothes of its own (VS: WATCH). */
  watch?: boolean;
  /** For the buildings: each in a paint of its own (VS: BUILT). */
  built?: boolean;
}
/** A material that draws with the world's shader. Meshes that are not instanced get one instance that changes nothing. */
export function worldMaterial(w: World, o: MaterialOptions = {}): RawShaderMaterial {
  const m = new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader: VS, fragmentShader: FS,
    uniforms: {
      ...w, uAmb: o.amb ? { value: o.amb } : w.uAmb, uGround: o.ground ? { value: o.ground } : o.amb ? { value: o.amb } : w.uGround,
      uSunCol: o.sunCol ? { value: o.sunCol } : w.uSunCol, uF0: { value: o.gloss?.f0 ?? 0 }, uRough: { value: o.gloss?.roughness ?? 1 }, uAlpha: { value: o.blend ? 1 : 0 },
      ...(o.dry ? { uWet: { value: 0 } } : {}), ...(o.calm ? { uWind: { value: new Vector4(1, 0, 0, 0) } } : {}),
    },
    side: FrontSide, defines: { ...(o.varied ? { VARY: 1 } : {}), ...(o.watch ? { WATCH: 1 } : {}), ...(o.built ? { BUILT: 1 } : {}) },
    transparent: !!o.blend, depthWrite: !o.blend,
  });
  Object.assign(m.defaultAttributeValues, { inst0: [0, 0, 0, 1], inst1: [1, 0, 1, 1] });
  return m;
}

/** The material that draws the sun's depth map: the world's vertex shader, both faces (a card of leaves casts a shadow
 *  from either side), and an offset by the slope against acne. With `watch`, for the spectators, who are drawn into it
 *  as they are turned to watch the car (WATCH_LAYER): else each would be shaded by itself as it stood. */
export function depthMaterial(w: World, watch = false): RawShaderMaterial {
  const m = new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader: VS, fragmentShader: DEPTH_FS, defines: watch ? { WATCH: 1 } : {},
    uniforms: { ...w }, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
  });
  Object.assign(m.defaultAttributeValues, { inst0: [0, 0, 0, 1], inst1: [1, 0, 1, 1] });
  return m;
}

export function createSky(noise: DataTexture, adapt: IUniform<Matrix3>): { sky: Sky; material: RawShaderMaterial; geometry: BufferGeometry } {
  const v = (): IUniform<Vector3> => ({ value: new Vector3() });
  const sky: Sky = {
    uR: v(), uU: v(), uF: v(), uHorizon: v(), uZenith: v(), uRidgeFar: v(), uRidgeNear: v(), uSunDir: v(), uDisc: v(), uAureole: v(), uCloud: v(),
    uCloudsTo: { value: new Vector2(1, 0) }, uTan: { value: new Vector2() }, uTime: { value: 0 }, uSunR: { value: 0.005 }, uG: { value: 0 }, uClouds: { value: 0 }, uNoise: { value: noise }, uSeaOn: { value: 0 }, uSea: v(), uAdapt: adapt,
  };
  const material = new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: SKY_VS, fragmentShader: SKY_FS, uniforms: { ...sky }, depthTest: false, depthWrite: false });
  // one triangle that covers the picture; the shader places it by the number of each vertex
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(9), 3));
  return { sky, material, geometry };
}

const RAIN_VS = `
in vec3 position;
uniform mat4 viewMatrix, projectionMatrix;
uniform highp vec3 uLampA, uLampB, uLampDir, uLampUp; uniform highp float uLampI; uniform highp vec2 uLampTan;
uniform vec3 uCol;
out vec3 vCol;
// a drop in a lamp's beam: lit square on (gl.ts's lamp() with the cosine at 1)
highp float lampOn(highp vec3 at, highp vec3 p) {
  highp vec3 d = p - at; highp float r2 = max(dot(d, d), 1e-4), ahead = dot(d, uLampDir);
  if (ahead <= 0.0) return 0.0;
  highp float h = dot(d, cross(uLampDir, uLampUp)) / ahead / uLampTan.x, v = dot(d, uLampUp) / ahead / uLampTan.y;
  return uLampI * exp(-0.5 * (h * h + v * v)) / r2;
}
void main() {
  vCol = uCol;
  if (uLampI > 0.0) vCol += vec3(0.3 * (lampOn(uLampA, position) + lampOn(uLampB, position)));
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;
const RAIN_FS = `
precision mediump float;
uniform mat3 uAdapt;
in vec3 vCol; out vec4 o;
void main() { o = vec4(pow(clamp(uAdapt * vCol, 0.0, 1.0), vec3(1.0 / 2.2)), 0.35); }`;
/** The rain's streaks (rain.ts): as bright as the sky they show, and lit by the lamps at night (a drop sends back
 *  about 0.3 of a lamp's light: chosen), at 0.35 of their colour over what is behind them. */
export function rainMaterial(w: World, col: Vector3): RawShaderMaterial {
  return new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader: RAIN_VS, fragmentShader: RAIN_FS,
    uniforms: { uLampA: w.uLampA, uLampB: w.uLampB, uLampDir: w.uLampDir, uLampUp: w.uLampUp, uLampI: w.uLampI, uLampTan: w.uLampTan, uCol: { value: col }, uAdapt: w.uAdapt },
    transparent: true, depthWrite: false,
  });
}

// The light in the dust, for its puffs and for the haze round the eye: from above by the sky, and by the sun on the
// side of a cloud that faces it (dust.ts: SUN_ON_CLOUD), as far as the sun reaches it (its map, read at the middle and four places round
// it, one answer for the whole puff); and what thin dust scatters on toward the eye (dust.ts: dustGlow, DUST_G).
const DUST_LIGHT = `
uniform mat4 viewMatrix, projectionMatrix;
uniform highp mat4 uShadowM; uniform highp sampler2DShadow uShadow; uniform float uShadowOn;
uniform highp vec3 uSun, uSunCol, uAmb, uEye;
uniform highp vec3 uLampA, uLampB, uLampDir, uLampUp; uniform highp float uLampI; uniform highp vec2 uLampTan;
highp float lampOn(highp vec3 at, highp vec3 p) {
  highp vec3 d = p - at; highp float r2 = max(dot(d, d), 1e-4), ahead = dot(d, uLampDir);
  if (ahead <= 0.0) return 0.0;
  highp float h = dot(d, cross(uLampDir, uLampUp)) / ahead / uLampTan.x, v = dot(d, uLampUp) / ahead / uLampTan.y;
  return uLampI * exp(-0.5 * (h * h + v * v)) / r2;
}
highp float sunAt(highp vec3 p) {
  highp vec3 s = (uShadowM * vec4(p, 1.0)).xyz; highp vec2 e = min(s.xy, 1.0 - s.xy);
  highp float edge = smoothstep(0.0, 0.1, min(e.x, e.y));
  return edge > 0.0 && s.z < 1.0 ? mix(1.0, texture(uShadow, s), edge) : 1.0;
}
highp float sunRound(highp vec3 p, highp vec3 right, highp vec3 up) {
  return uShadowOn > 0.5 ? mix(${SHADE_KEEPS.toFixed(4)}, 1.0, 0.2 * (sunAt(p) + sunAt(p + right) + sunAt(p - right) + sunAt(p + up) + sunAt(p - up))) : 1.0;
}
highp vec3 lightOn(highp vec3 p, highp float sun) {
  highp vec3 lit = uAmb + uSunCol * (${SUN_ON_CLOUD.toFixed(4)} * sun);
  if (uLampI > 0.0) lit += vec3(lampOn(uLampA, p) + lampOn(uLampB, p)) * 0.5;
  return lit;
}
highp vec3 glowAlong(highp vec3 look, highp float sun) {
  const highp float G = ${DUST_G.toFixed(4)};
  return uSunCol * (sun * max(0.0, 0.25 * (1.0 - G * G) / pow(1.0 + G * G - 2.0 * G * dot(look, uSun), 1.5) - 0.25));
}
`;
const DUST_VS = `
in vec3 position;      // a corner of the quad, −1..1 (z is 0)
in vec4 inst; in float depth;      // the middle and the size (3σ), and the optical depth at the middle (−1: a stone)
in vec4 more;      // the ground under it: its height, and its rise along x and z; and the turn of the noise (dust.ts: Cloud)
${DUST_LIGHT}
uniform highp vec3 uExt; uniform vec3 uAlbedo, uStone;
uniform highp float uNear;      // in the cockpit: no puff is drawn nearer than this, m (0: as it is)
uniform highp float uPixel;      // half a pixel's width at 1 m from the eye, m
out vec2 vAt; out float vTau; out vec3 vCol; out vec3 vGlow; out vec3 vKept; out float vOver; flat out vec2 vTurn; flat out vec2 vLean;
uniform highp vec3 uCar, uBoxR, uBoxU, uBoxB;      // the car's middle and its axes: right, up and back
flat out highp vec3 vFrom; out highp vec3 vRay;      // the eye, and the way from it to this point, by those axes
void main() {
  highp vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  highp vec3 toward = inst.xyz - uEye; highp float dist = max(length(toward), 1e-3), size = inst.w;
  bool stone = depth < 0.0;
  // one whose middle is behind the eye, as most of the trail's are, is let go before its light is worked out: its
  // square, which faces the eye, is behind it too
  highp vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  highp float ahead = dot(toward, fwd);
  if (ahead <= 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  // a stone smaller than a pixel is drawn as one, as thin as its share of it
  if (stone) size = max(size, dist * uPixel);
  highp vec3 p = inst.xyz + (right * position.x + up * position.y) * size;
  // over the ground under the puff's middle, as a share of the height over which it comes out of it (chosen)
  vOver = (p.y - more.x - more.y * (p.x - inst.x) - more.z * (p.z - inst.z)) / (0.2 * inst.w);
  highp mat3 box = transpose(mat3(uBoxR, uBoxU, uBoxB));
  vFrom = box * (uEye - uCar); vRay = box * (p - uEye); vLean = vec2(dot(uSun, right), dot(uSun, up));
  if (uNear > 0.0) {
    // A puff's square faces the eye at the depth of its middle, so one beside the driver's head lay over the whole
    // cabin, and the cabin brightened and darkened as the spray went by (docs/PLAN.md, 2). Nearer than uNear its
    // square is moved out along the eye's rays to that depth, as large as it looked, where the cabin hides it and the
    // glass shows it; one whose middle is behind the eye is not drawn (above).
    if (ahead < uNear) p = uEye + (p - uEye) * (uNear / ahead);
  }
  vAt = position.xy; vTurn = fract(vec2(more.w, more.w * 1.618));      // (the noise repeats at 1, and a medium float does not hold more)
  // as the eye comes into a puff its square goes, and the haze round the eye comes (dust.ts: squareShare, dustAround)
  vTau = stone ? -(inst.w * inst.w) / (size * size) : depth * smoothstep(${(NEAR_GONE / 3).toFixed(4)}, ${(NEAR_WHOLE / 3).toFixed(4)}, dist / inst.w);
  highp float sun = sunRound(inst.xyz, right * (0.2 * size), up * (0.2 * size));
  vCol = (stone ? uStone : uAlbedo) * lightOn(inst.xyz, sun);
  vGlow = stone ? vec3(0.0) : uAlbedo * glowAlong(toward / dist, sun);
  vKept = exp(-uExt * dist);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const DUST_FS = `
precision mediump float;
uniform vec3 uFogCol; uniform mat3 uAdapt; uniform sampler2D uNoise; uniform vec2 uRag;
in vec2 vAt; in float vTau; in vec3 vCol; in vec3 vGlow; in vec3 vKept; in float vOver; flat in vec2 vTurn; flat in vec2 vLean; out vec4 o;
uniform highp vec3 uBoxLo, uBoxHi; flat in highp vec3 vFrom; in highp vec3 vRay;
// how far this point is clear of the car's box along the look, over CAR_SOFT m: 1 where the look misses the box
float clearOfCar() {
  highp vec3 ray = vRay + vec3(1e-5), a = (uBoxLo - vFrom) / ray, b = (uBoxHi - vFrom) / ray, lo = min(a, b), hi = max(a, b);
  highp float from = max(lo.x, max(lo.y, lo.z)), to = min(hi.x, min(hi.y, hi.z)), l = length(vRay);
  if (to < max(from, 0.0)) return 1.0;
  return max(smoothstep(0.0, ${CAR_SOFT.toFixed(4)}, (from - 1.0) * l), smoothstep(0.0, ${CAR_SOFT.toFixed(4)}, (1.0 - to) * l));
}
void main() {
  float r2 = dot(vAt, vAt), a;
  vec3 col = vCol;
  if (vTau < 0.0) {
    // a stone: a lump with corners, its lower side darker
    if (r2 > 0.45 + 0.9 * texture(uNoise, vAt * 0.12 + vTurn).r) discard;
    a = -vTau; col *= 0.8 + 0.35 * vAt.y;
  } else {
    if (r2 > 1.0) discard;
    // a puff: a Gaussian, 3σ to its edge, that takes out 1 − e^(−τ) of the light through it, torn by the noise (which
    // is 1/2 on average, so that it takes away as much as it adds: uRag, how much and how fine)
    float n = 0.6 * texture(uNoise, vAt * uRag.y + vTurn).r + 0.4 * texture(uNoise, vAt.yx * uRag.y * 2.6 - vTurn).r;
    float t = vTau * exp(-4.5 * r2) * max(0.0, 1.0 + uRag.x * (n - 0.5)) * smoothstep(0.0, 1.0, vOver) * clearOfCar(), through = exp(-t);
    a = 1.0 - through; col = col * (1.0 + ${PUFF_ROUND.toFixed(4)} * dot(vAt, vLean)) + vGlow * through;
  }
  vec3 c = uAdapt * (col * vKept + uFogCol * (1.0 - vKept));
  o = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), a);
}`;
// The haze round an eye that is in the dust: a sheet over the whole picture at uSheet m from the eye, so that what is
// nearer (the cabin) hides it, with the dust's optical depth along the look at each of its corners (dust.ts: dustAround)
const AROUND_VS = `
in vec3 position; in float depth;      // a corner of the sheet's grid, −1..1, and the optical depth along the look through it
${DUST_LIGHT}
uniform vec3 uAlbedo; uniform highp float uSheet;
out float vTau; out vec3 vCol; out vec3 vGlow;
void main() {
  highp vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  highp vec3 way = right * (position.x / projectionMatrix[0][0]) + up * (position.y / projectionMatrix[1][1]) - back;
  highp float sun = sunRound(uEye, right, up);
  vTau = depth; vCol = uAlbedo * lightOn(uEye, sun); vGlow = uAlbedo * glowAlong(normalize(way), sun);
  gl_Position = projectionMatrix * viewMatrix * vec4(uEye + way * uSheet, 1.0);
}`;
const AROUND_FS = `
precision mediump float;
uniform mat3 uAdapt;
in float vTau; in vec3 vCol; in vec3 vGlow; out vec4 o;
void main() {
  const float MOST = ${AROUND_MOST.toFixed(4)};      // (dust.ts: aroundTakes)
  o = vec4(pow(clamp(uAdapt * (vCol + vGlow * exp(-vTau)), 0.0, 1.0), vec3(1.0 / 2.2)), MOST * (1.0 - exp(-vTau / MOST)));
}`;
const TRACK_VS = `
in vec3 position; in float shade;
uniform mat4 viewMatrix, projectionMatrix;
uniform highp vec3 uEye, uExt;
out float vShade;
void main() {
  highp float far = length(uEye - position);
  // a mark darkens the ground under it; through haze less of that is seen, and far off it is too thin to draw
  vShade = shade * exp(-(uExt.x + uExt.y + uExt.z) / 3.0 * far) * (1.0 - smoothstep(90.0, 160.0, far));
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;
const TRACK_FS = `
precision highp float;
in float vShade; out vec4 o;
void main() { o = vec4(0.0, 0.0, 0.0, vShade); }`;
/** The wheels' marks (tracks.ts): quads on the ground that take a share of its light. */
export function trackMaterial(w: World): RawShaderMaterial {
  return new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader: TRACK_VS, fragmentShader: TRACK_FS, uniforms: { uEye: w.uEye, uExt: w.uExt },
    transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}
export function trackGeometry(pos: Float32Array, shade: Float32Array): BufferGeometry {
  const g = new BufferGeometry(), n = shade.length / 4, index = new Uint32Array(n * 6);
  for (let k = 0; k < n; k++) index.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3], k * 6);
  const p = new BufferAttribute(pos, 3), s = new BufferAttribute(shade, 1);
  p.setUsage(DynamicDrawUsage); s.setUsage(DynamicDrawUsage);
  g.setAttribute('position', p); g.setAttribute('shade', s); g.setIndex(new BufferAttribute(index, 1));
  g.boundingSphere = new Sphere(new Vector3(), Infinity);
  return g;
}
const PORTAL_VS = `
in vec3 position; in vec2 uv;
uniform mat4 viewMatrix, projectionMatrix;
out vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
// The picture's middle half across and its upper part, the sky and the far land (the car is in its lower part), moved
// a little by slow waves; and toward the edges the light of the portal's rim, the game's lime, in display colours
const PORTAL_FS = `
precision highp float;
uniform sampler2D uPic; uniform float uTime; uniform vec2 uSize; uniform mat3 uAdapt;
in vec2 vUv; out vec4 o;
void main() {
  vec2 m = vUv * uSize;
  vec2 wave = vec2(sin(m.y * 2.3 + uTime * 1.7) + sin(m.y * 5.1 - uTime * 2.3) * 0.5, sin(m.x * 1.9 - uTime * 1.3)) * 0.006;
  vec2 p = clamp(vUv + wave, 0.0, 1.0);
  vec3 c = texture(uPic, vec2(0.25 + 0.5 * p.x, 0.46 + 0.54 * p.y)).rgb;
  c = pow(clamp(uAdapt * pow(c, vec3(2.2)), 0.0, 1.0), vec3(1.0 / 2.2));
  float edge = min(min(m.x, uSize.x - m.x), uSize.y - m.y), glow = exp(-edge * 2.6) * (0.85 + 0.15 * sin(uTime * 2.0 + m.y * 1.5 + m.x));
  o = vec4(mix(c, vec3(0.80, 0.95, 0.30), clamp(glow, 0.0, 1.0)), 1.0);
}`;
/** A portal's sheet (portal.ts), seen from its front alone, as bright by night as by day. */
export function portalMaterial(w: World, picture: Texture, width: number, height: number): RawShaderMaterial {
  return new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader: PORTAL_VS, fragmentShader: PORTAL_FS, side: FrontSide,
    uniforms: { uPic: { value: picture }, uTime: w.uTime, uSize: { value: new Vector2(width, height) }, uAdapt: w.uAdapt },
  });
}
export function portalGeometry(corners: Float32Array): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(corners, 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]); g.computeBoundingSphere();
  return g;
}
/** What every material of the dust reads of the world's light. */
const dustLight = (w: World): Record<string, IUniform> => ({
  uSun: w.uSun, uSunCol: w.uSunCol, uAmb: w.uAmb, uEye: w.uEye, uShadowM: w.uShadowM, uShadow: w.uShadow, uShadowOn: w.uShadowOn,
  uLampA: w.uLampA, uLampB: w.uLampB, uLampDir: w.uLampDir, uLampUp: w.uLampUp, uLampI: w.uLampI, uLampTan: w.uLampTan, uAdapt: w.uAdapt,
});
/** The box round the car that the dust fades out toward: its axes in the world (right, up, back), and its corners along
 *  them from the car's middle (World.uCar). */
export interface CarBox { [name: string]: IUniform<Vector3>; uBoxR: IUniform<Vector3>; uBoxU: IUniform<Vector3>; uBoxB: IUniform<Vector3>; uBoxLo: IUniform<Vector3>; uBoxHi: IUniform<Vector3> }
export const createCarBox = (): CarBox => ({ uBoxR: { value: new Vector3(1, 0, 0) }, uBoxU: { value: new Vector3(0, 1, 0) }, uBoxB: { value: new Vector3(0, 0, 1) }, uBoxLo: { value: new Vector3() }, uBoxHi: { value: new Vector3() } });
/** The dust's puffs and the stones (dust.ts), and the sand (sand.ts), as quads that face the eye, lit by the world's
 *  light and seen through its haze. `rag`: how much the noise tears a puff, and how many tiles of it lie across half of
 *  one (chosen). Its geometry: a quad, with what a Cloud says of each puff and stone. */
export function dustMaterial(w: World, box: CarBox, noise: Texture, albedo: Vector3, stone: Vector3, rag: readonly [number, number] = [3, 0.3]): RawShaderMaterial {
  return new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader: DUST_VS, fragmentShader: DUST_FS,
    uniforms: {
      ...dustLight(w), ...box, uCar: w.uCar, uExt: w.uExt, uFogCol: w.uFogCol, uNoise: { value: noise }, uRag: { value: new Vector2(rag[0], rag[1]) },
      uAlbedo: { value: albedo }, uStone: { value: stone }, uNear: { value: 0 }, uPixel: { value: 0 },
    },
    transparent: true, depthWrite: false,
  });
}
export function dustGeometry(c: Cloud): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.boundingSphere = new Sphere(new Vector3(), Infinity);      // drawn wherever the dust is: three.js need not measure it
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, of, size] of [['inst', c.draw, 4], ['depth', c.tau, 1], ['more', c.more, 4]] as const) {
    const at = new InstancedBufferAttribute(of, size);
    at.setUsage(DynamicDrawUsage); g.setAttribute(name, at);
  }
  g.instanceCount = 0;
  return g;
}
/** Shows a cloud as it is now: only the puffs that there are go to the graphics card. */
export function showCloud(g: InstancedBufferGeometry, c: Cloud): void {
  g.instanceCount = c.drawn;
  for (const [name, size] of [['inst', 4], ['depth', 1], ['more', 4]] as const) {
    const at = g.getAttribute(name) as InstancedBufferAttribute;
    at.clearUpdateRanges();
    if (c.drawn) { at.addUpdateRange(0, c.drawn * size); at.needsUpdate = true; }
  }
}
/** The haze round an eye in the dust (AROUND_VS): `uSheet`, how far off its sheet lies, m, and its colour. */
export function aroundMaterial(w: World, albedo: Vector3): RawShaderMaterial {
  return new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader: AROUND_VS, fragmentShader: AROUND_FS, uniforms: { ...dustLight(w), uAlbedo: { value: albedo }, uSheet: { value: 1 } },
    transparent: true, depthWrite: false,
  });
}
/** Its sheet: `corners` (x, y, 0 each, −1..1 over the picture) in rows of `wide`, with the optical depth at each. */
export function aroundGeometry(corners: Float32Array, wide: number, tau: Float32Array): BufferGeometry {
  const g = new BufferGeometry(), index: number[] = [], tall = tau.length / wide, depth = new BufferAttribute(tau, 1);
  for (let y = 0; y + 1 < tall; y++) for (let x = 0; x + 1 < wide; x++) { const i = y * wide + x; index.push(i, i + 1, i + wide + 1, i, i + wide + 1, i + wide); }
  depth.setUsage(DynamicDrawUsage);
  g.setAttribute('position', new BufferAttribute(corners, 3)); g.setAttribute('depth', depth); g.setIndex(index);
  g.boundingSphere = new Sphere(new Vector3(), Infinity);
  return g;
}

const GLASS_FS = `
precision highp float; precision highp sampler2DShadow;      // highp, as the vertex shader has the uniforms both use
uniform highp sampler2DShadow uShadow; uniform float uShadowOn;
uniform vec3 uSun, uSunCol, uAmb, uGround, uZenith, uHorizon, uEye;
uniform float uF0, uFilm, uFilmG; uniform vec3 uBand, uMirrored; uniform vec2 uBandAt; uniform int uPass; uniform mat3 uAdapt;
// the car's frame (from the world to the models', from the ground), the cabin's shell as half-spaces (glass.ts: SHELL),
// and its panes, four corners and the way out of each
uniform mat4 uToCar; uniform vec4 uShell[10]; uniform vec3 uPane[24], uPaneOut[6];
in vec2 vUV; in vec3 vN; in vec3 vShadow; in vec3 vPos;
out vec4 o;
// the sky as the sky's shader draws it, without the sun, in a direction of the world; below the horizon the land
vec3 world(vec3 d) { return d.y > 0.0 ? mix(uHorizon, uZenith, pow(clamp(d.y / max(length(d.xz), 1e-4) * 1.6, 0.0, 1.0), 0.6)) : uGround; }
// whether a point of the shell, in the car, is in a pane
bool glassAt(vec3 q) {
  for (int i = 0; i < 6; i++) {
    vec3 side = uPaneOut[i];
    if (abs(dot(q - uPane[i * 4], side)) > 0.05) continue;
    float lo = 1.0, hi = -1.0;
    for (int k = 0; k < 4; k++) { vec3 a = uPane[i * 4 + k], b = uPane[i * 4 + (k + 1) % 4]; float s = dot(cross(b - a, q - a), side); lo = min(lo, s); hi = max(hi, s); }
    if (lo >= 0.0 || hi <= 0.0) return true;
  }
  return false;
}
void main() {
  vec3 n = normalize(vN), v = normalize(vPos - uEye);      // the way out of the car, and the way the eye looks
  float c = max(dot(v, n), 0.02);
  // one face's reflectance (Schlick), the pane's two (glass.ts: pane), the band, and the dust along the look
  float r1 = uF0 + (1.0 - uF0) * pow(1.0 - c, 5.0), film = uFilm / c;
  vec3 glass = (1.0 - r1) / (1.0 + r1) * mix(vec3(1.0), uBand, smoothstep(uBandAt.x, uBandAt.y, vUV.y) * vUV.x);
  vec3 through = glass * exp(-film), kept = pow(through, vec3(1.0 / 2.2));
  // the picture behind is kept encoded (a 2.2 power), and a share of it is the same share of its power there
  if (uPass == 0) { o = vec4(kept, 1.0); return; }
  // the mirrored look goes back across the cabin to the shell: where it leaves through a pane, the world that way
  // through that pane, else the cabin, lit as its own surfaces are
  vec3 r = reflect(v, n), rc = mat3(uToCar) * r, p = (uToCar * vec4(vPos, 1.0)).xyz - mat3(uToCar) * n * 0.01, wall = vec3(0.0, 1.0, 0.0);
  float far = 1e6;
  for (int i = 0; i < 10; i++) {
    float along = dot(uShell[i].xyz, rc);
    if (along > 1e-5) { float t = (uShell[i].w - dot(uShell[i].xyz, p)) / along; if (t < far) { far = t; wall = uShell[i].xyz; } }
  }
  vec3 cabin;
  if (glassAt(p + rc * far)) { float c2 = max(dot(rc, wall), 0.02), q = uF0 + (1.0 - uF0) * pow(1.0 - c2, 5.0); cabin = (1.0 - q) / (1.0 + q) * world(r); }
  else cabin = uMirrored * (uAmb * (0.5 - 0.5 * wall.y) + uGround * (0.5 + 0.5 * wall.y));
  // the sun's beam where it falls on the outside, unless the car's own shadow lies there, and the sky's light on it,
  // scattered by the dust: the sun's by Henyey-Greenstein, forward; of the sky's, as much as it takes out (at most)
  float sun = 0.0;
  if (dot(n, uSun) > 0.0) {
    sun = 1.0;
    if (uShadowOn > 0.5) {
      vec2 e = min(vShadow.xy, 1.0 - vShadow.xy);
      float edge = smoothstep(0.0, 0.1, min(e.x, e.y));
      if (edge > 0.0 && vShadow.z < 1.0) {
        float h = 0.5 / float(textureSize(uShadow, 0).x), lit = 0.25 * (texture(uShadow, vShadow + vec3(-h, -h, 0.0)) + texture(uShadow, vShadow + vec3(h, -h, 0.0))
          + texture(uShadow, vShadow + vec3(-h, h, 0.0)) + texture(uShadow, vShadow + vec3(h, h, 0.0)));
        sun = mix(1.0, lit, edge);
      }
    }
  }
  float gg = uFilmG * uFilmG, hg = (1.0 - gg) / (12.5663706 * pow(1.0 + gg - 2.0 * uFilmG * dot(v, uSun), 1.5));
  vec3 dust = film * (3.14159265 * hg * sun * uSunCol + uAmb * (0.5 + 0.5 * n.y) + uGround * (0.5 - 0.5 * n.y));
  // what is behind was adapted where it was drawn, and what the glass adds is here (the through pass is a share of
  // each channel, as near the same either way as the rest of this sum is)
  vec3 added = uAdapt * (2.0 * r1 / (1.0 + r1) * cabin + glass * dust);
  // a sum is not a sum of the encoded values: this adds what makes it right over what is likely behind the pane, the
  // sky as the sky draws it or the land's light (glass.ts says how far off that is over the rest)
  vec3 behind = uAdapt * world(v);
  o = vec4(max(pow(through * behind + added, vec3(1.0 / 2.2)) - kept * pow(behind, vec3(1.0 / 2.2)), 0.0), 1.0);
}`;
/** The cabin's glass (glass.ts), drawn over the picture in two passes with the world's vertex shader: 'through'
 *  multiplies the picture behind by what the pane lets through, and 'added' then adds what it mirrors and the light
 *  that its dust scatters. The mesh's normal is the way out of the car; `toCar` takes a point of the world into the
 *  car's models, from the ground (car-view.ts sets it each frame). */
export function glassMaterial(w: World, pass: 'through' | 'added', toCar: Matrix4): RawShaderMaterial {
  const v = (p: readonly number[]): Vector3 => new Vector3().fromArray(p);
  const m = new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader: VS, fragmentShader: GLASS_FS,
    uniforms: {
      ...w, uF0: { value: F0_GLOSS }, uFilm: { value: FILM.depth }, uFilmG: { value: FILM.g }, uBand: { value: v(BAND.through) },
      uBandAt: { value: new Vector2(BAND.from, BAND.whole) }, uMirrored: { value: v(MIRRORED.map(c => c ** 2.2)) }, uPass: { value: pass === 'through' ? 0 : 1 },
      uToCar: { value: toCar }, uShell: { value: SHELL.map(([n, d]) => new Vector4(n[0], n[1], n[2], d)) },
      uPane: { value: PANES.flatMap(p => p.corners.map(v)) }, uPaneOut: { value: PANES.map(p => v(p.out)) },
    },
    side: FrontSide, transparent: true, depthWrite: false,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: pass === 'through' ? ZeroFactor : OneFactor, blendDst: pass === 'through' ? SrcColorFactor : OneFactor,
  });
  Object.assign(m.defaultAttributeValues, { inst0: [0, 0, 0, 1], inst1: [1, 0, 1, 1] });
  return m;
}

const DROP_VS = `
in vec3 position; in vec2 corner;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
out vec2 vAt;
void main() { vAt = corner; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`;
const DROP_FS = `
precision mediump float;
uniform vec3 uHorizon, uGround; uniform mat3 uAdapt;
in vec2 vAt; out vec4 o;
void main() {
  float r = length(vAt), edge = clamp((1.0 - r) / max(fwidth(r), 1e-3), 0.0, 1.0);
  if (edge <= 0.0) discard;
  vec3 c = uAdapt * mix(uHorizon, uGround, smoothstep(-0.4, 0.4, vAt.y)) * (1.0 - 0.8 * smoothstep(0.6, 1.0, r));
  o = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), 0.9 * edge);
}`;
/** A drop of rain on the screen is a small lens: it shows what is behind it upside down, the sky in its lower half and
 *  the land in its upper half, and its edge, where it bends the light furthest, dark. How dark the edge is and that a
 *  drop hides 0.9 of what is behind it are chosen. Its geometry: dropGeometry. */
export function dropMaterial(w: World): RawShaderMaterial {
  return new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader: DROP_VS, fragmentShader: DROP_FS, uniforms: { uHorizon: w.uHorizon, uGround: w.uGround, uAdapt: w.uAdapt },
    side: DoubleSide, transparent: true, depthWrite: false,
  });
}
/** Quads for drops: `at` holds the four corners of each, twelve numbers, written each frame; the draw range says how
 *  many are drawn. */
export function dropGeometry(at: Float32Array): BufferGeometry {
  const n = at.length / 12, g = new BufferGeometry(), corner = new Float32Array(n * 8), idx = new Uint32Array(n * 6);
  for (let i = 0; i < n; i++) { corner.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8); idx.set([0, 1, 2, 0, 2, 3].map(k => i * 4 + k), i * 6); }
  const position = new BufferAttribute(at, 3);
  position.setUsage(DynamicDrawUsage);
  g.setAttribute('position', position); g.setAttribute('corner', new BufferAttribute(corner, 2)); g.setIndex(new BufferAttribute(idx, 1));
  g.setDrawRange(0, 0);
  return g;
}

/** A mesh from mesh.ts as a three.js geometry. */
export function meshGeometry(d: MeshData): BufferGeometry {
  const n = d.nv, f = new Float32Array(d.verts.buffer, d.verts.byteOffset, n * 8), s = new Int8Array(d.verts.buffer, d.verts.byteOffset, n * 32), u = d.verts;
  const position = new Float32Array(n * 3), uv = new Float32Array(n * 2), normal = new Int8Array(n * 3), color = new Uint8Array(n * 4), misc = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const o = i * 8, p = i * 32;
    position[i * 3] = f[o]!; position[i * 3 + 1] = f[o + 1]!; position[i * 3 + 2] = f[o + 2]!;
    uv[i * 2] = f[o + 3]!; uv[i * 2 + 1] = f[o + 4]!;
    normal[i * 3] = s[p + 20]!; normal[i * 3 + 1] = s[p + 21]!; normal[i * 3 + 2] = s[p + 22]!;
    color.set(u.subarray(p + 24, p + 28), i * 4); misc.set(u.subarray(p + 28, p + 32), i * 4);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setAttribute('normal', new BufferAttribute(normal, 3, true));
  g.setAttribute('color', new BufferAttribute(color, 4, true));
  g.setAttribute('misc', new BufferAttribute(misc, 4, false));
  g.setIndex(new BufferAttribute(d.idx.slice(), 1));
  return g;
}

const sphere = (c: Chunk): Sphere => new Sphere(new Vector3(c.x, c.y, c.z), c.r);

/** One chunk of a mesh: the same vertices, its own part of the indices, and the sphere that the mesh builder gave it. */
export function chunkGeometry(whole: BufferGeometry, c: Chunk): BufferGeometry {
  const g = new BufferGeometry();
  for (const name in whole.attributes) g.setAttribute(name, whole.attributes[name]!);
  g.setIndex(whole.index); g.setDrawRange(c.off, c.count);
  g.boundingSphere = sphere(c);
  return g;
}

/** A model drawn `count` times, from the first-th instance of `data` on: 8 numbers each, as sim/world.ts makes them. */
export function instancedGeometry(model: BufferGeometry, data: Float32Array, first: number, count: number, c: Chunk): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  for (const name in model.attributes) g.setAttribute(name, model.attributes[name]!);
  g.setIndex(model.index);
  const buf = new InstancedInterleavedBuffer(data.subarray(first * 8, (first + count) * 8), 8, 1);
  g.setAttribute('inst0', new InterleavedBufferAttribute(buf, 4, 0));
  g.setAttribute('inst1', new InterleavedBufferAttribute(buf, 4, 4));
  g.instanceCount = count;
  g.boundingSphere = sphere(c);
  return g;
}
