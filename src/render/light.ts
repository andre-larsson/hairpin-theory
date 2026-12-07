// The light of each world, from its sun and its air. Physically derived where a closed form exists, and taken from
// measurements where none does; each number says where it comes from, and an assumption says that it is one. No
// three.js here, so the tests can hold it to the closed forms.
//
// Three channels stand for three wavelengths (RGB_UM). The light is in W/m² (irradiance) and W/m²/sr (radiance),
// then scaled by one exposure for the whole picture: an eye or a camera adapts, so a white level surface in full light
// is 1.0 on every world, in luminance or in its brightest channel (Titan's noon is about a thousandth of Earth's). What stays as nature has it: the colours and
// the ratios, of the sun to the sky, of the light from above to the light from below, of the sky's zenith to its
// horizon, and the haze over a distance.

import type { Vec3 } from '../sim/util.ts';

/** The wavelengths in µm that the red, green and blue channels stand for. */
export const RGB_UM: Vec3 = [0.65, 0.55, 0.45];
/** Sunlight at 1 AU, W/m² (Kopp & Lean 2011, Geophys. Res. Lett. 38, L01706). */
export const SOLAR_CONSTANT = 1361;
/** The sun's angular radius at 1 AU, rad (its diameter, 1.392e9 m, seen from 1.496e11 m). */
export const SUN_RADIUS_1AU = 0.004652;
/** The Sun's effective temperature, K (IAU 2015 Resolution B3). */
export const SUN_TEMPERATURE = 5772;
/** Rec. 709 luminance of a linear colour. */
export const luminance = (c: Vec3): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** Air that scatters light. Each Vec3 is red, green and blue. */
export interface Air {
  /** Optical depth from the ground to space, straight up. */
  tau: Vec3;
  /** Single-scattering albedo: the share of the light met by a scattering event that is scattered, not absorbed. */
  albedo: Vec3;
  /** Asymmetry of the scattering: 0 as much back as forward (molecules), toward 1 forward (dust, haze). */
  g: Vec3;
  /** Height over which the optical depth falls by e, m: it sets the extinction at the ground and the horizon's air mass. */
  height: number;
}
export interface Place {
  /** Distance from the sun, AU. */
  au: number;
  /** A star that is not the Sun: its temperature, K, and its radius in the Sun's. Its light is a black body's at
   *  that temperature, against the Sun's taken as one at 5772 K, by channel; none: the Sun. */
  star?: { temperature: number; radius: number };
  /** Radius of the body, m: the land bends away by d²/2R. */
  radius: number;
  air: Air | null;
  /** What the land reflects, by channel: the light from below. */
  ground: Vec3;
  /** Earth's sky has clouds in it. */
  clouds: boolean;
}

// Earth: molecules (Rayleigh) and a continental aerosol.
// Rayleigh optical depth at sea level: Hansen & Travis 1974 (Space Sci. Rev. 16, 527), eq. 2.29, λ in µm.
const rayleigh = (um: number): number => 0.008569 * um ** -4 * (1 + 0.0113 * um ** -2 + 0.00013 * um ** -4);
// Aerosol: continental air at Mace Head 2002-2004, τ(500 nm) = 0.19 and Ångström exponent 1.07 (Mulcahy et al. 2009,
// "Aerosol optical depth in clean marine and continental northeast Atlantic air"). Single-scattering albedo 0.99, the
// continental default of the TUV model. Asymmetry 0.7 and a 1.5 km scale height (the boundary layer): assumptions.
const aerosol = (um: number): number => 0.19 * (um / 0.5) ** -1.07;
function earthAir(): Air {
  const tau: number[] = [], albedo: number[] = [], g: number[] = [];
  for (const um of RGB_UM) {
    const r = rayleigh(um), a = aerosol(um);
    tau.push(r + a); albedo.push((r + 0.99 * a) / (r + a)); g.push(0.7 * a / (r + a));
  }
  // the height that gives the extinction at the ground: the molecules over 8.4 km (RT/Mg), the aerosol over 1.5 km
  const at = (um: number): number => rayleigh(um) / 8400 + aerosol(um) / 1500;
  return { tau: tau as Vec3, albedo: albedo as Vec3, g: g as Vec3, height: (rayleigh(0.55) + aerosol(0.55)) / at(0.55) };
}
/** Air with molecules only, as Earth's is at sea level: the air that a dome holds, filtered. */
function cleanAir(): Air {
  return { tau: RGB_UM.map(rayleigh) as Vec3, albedo: [1, 1, 1], g: [0, 0, 0], height: 8400 };
}
// Mars: dust. Optical depth 0.56 to 0.61 from 443 to 965 nm in the midday sky of Pathfinder's sol 56 (Tomasko et al.
// 1999, J. Geophys. Res. 104, 8987), taken as 0.6. The dust absorbs blue, which makes the sky butterscotch. Its
// single-scattering albedo: 0.975 in the red (Wolff et al. 2009, J. Geophys. Res. 114, E00D04, as used by later CRISM
// work), 0.797 at 551 nm and 0.690 at 450 nm (the Monte Carlo sky of S. Albers, "The Sky on Mars", from published
// dust properties). Values of 0.84 to 0.92 from 443 to 671 nm are also reported for Pathfinder; with them the sky
// comes out a grey that no camera on Mars has seen. Asymmetry 0.673 (Wolff et al. 2009). Dust mixed through the
// atmosphere's scale height, 11.1 km.
const MARS_AIR: Air = { tau: [0.6, 0.6, 0.6], albedo: [0.975, 0.797, 0.69], g: [0.673, 0.673, 0.673], height: 11100 };
// Titan: haze. Optical depth 8 at 0.55 µm and 2.7 at 1.08 µm (Huygens DISR; Tomasko et al. 2008, Planet. Space Sci.
// 56, 669, as given by Barth 2018, Astron. J. 156, 247), by a power law between them. Single-scattering albedo 0.96 in
// the red (the value of Tomasko's model) and less toward blue, where the haze absorbs: the fall to 0.86 at 450 nm is
// an assumption, as are the asymmetry, 0.65, and the haze's height near the ground, 80 km (Tomasko's model changes at
// 80 km). With these, about 15% of the green light that reaches the top of the haze gets to the ground; Tomasko et
// al. give about 10% of all sunlight, against 57% on Earth.
const titanTau = (um: number): number => 8 * (um / 0.55) ** -(Math.log(8 / 2.7) / Math.log(1.08 / 0.55));
const TITAN_AIR: Air = { tau: RGB_UM.map(titanTau) as Vec3, albedo: [0.96, 0.93, 0.86], g: [0.65, 0.65, 0.65], height: 80000 };
// LHS 1140 b: 1 bar of nitrogen at 250 K under 18.33 m/s² (an assumption: see sim/environment.ts). Molecules scatter
// in proportion to how many stand over a square metre, p/g: 1000 hPa over 18.33 m/s² against Hansen & Travis's
// 1013.25 hPa over 9.80665 m/s², 0.53 of Earth's. Nitrogen is taken to scatter as much per kilogram as Earth's air,
// four fifths of which it is (an assumption). The height is RT/Mg, 4.05 km. No dust or haze is known: none.
const LHS_1140_B_AIR: Air = {
  tau: RGB_UM.map(um => rayleigh(um) * (1000 / 18.33) / (1013.25 / 9.80665)) as Vec3, albedo: [1, 1, 1], g: [0, 0, 0],
  height: 8.314462618 * 250 / (0.0280134 * 18.33),
};

// What the land reflects. Moon: normal albedo 6-10% in the maria and 12-18% in the highlands at 0.55 µm (the review in
// arXiv:2511.08503), and a little redder than grey. Mars: bright soil reflects red three times as well as blue (the red
// slope of its spectrum; the numbers are an approximation of it). Earth: forest and grass about 0.15, fresh snow about
// 0.8. Titan: about 0.15, a little red (an assumption, near what DISR's surface spectrum shows).
export const PLACES: Record<string, Place> = {

  earth: { au: 1, radius: 6.371e6, air: earthAir(), ground: [0.15, 0.15, 0.12], clouds: true },
  moon: { au: 1, radius: 1.7374e6, air: null, ground: [0.13, 0.12, 0.11], clouds: false },
  mars: { au: 1.524, radius: 3.3895e6, air: MARS_AIR, ground: [0.3, 0.17, 0.09], clouds: false },
  titan: { au: 9.58, radius: 2.5747e6, air: TITAN_AIR, ground: [0.17, 0.15, 0.12], clouds: false },
  // LHS 1140 b (sim/environment.ts): an M4.5 dwarf of 3096 ± 48 K and 0.2159 ± 0.0030 the Sun's radius, 0.0946 ±
  // 0.0017 AU away (Cadieux et al. 2024, ApJL 960, L3); the planet's radius 1.730 Earth radii. Snow everywhere.
  lhs1140b: { au: 0.0946, star: { temperature: 3096, radius: 0.2159 }, radius: 1.730 * 6.3781e6, air: LHS_1140_B_AIR, ground: [0.8, 0.8, 0.8], clouds: false },
};
export const SNOW_GROUND: Vec3 = [0.8, 0.8, 0.8];
/** What the frosted panels of a dome let through, all of it spread: an assumption. */
export const DOME_PANELS = 0.8;
/** The share of the sky above a level surface that lit land, trees and slopes take, as a forest road has them: an
 *  assumption (it is an edge all around at 18° up). That share of the light from above is the land's light, which is
 *  all the light in a shade on the Moon. */
export const SURROUND = 0.1;
/** The same on bare land, where only the edges of craters and hills stand around a level surface: an assumption. */
export const SURROUND_BARE = 0.02;

/** A black body's spectral radiance at λ µm and T K, without its constant factors: 1 / λ⁵ (e^(hc/λkT) − 1). */
export const planck = (um: number, kelvin: number): number => 1 / (um ** 5 * Math.expm1(14387.77 / (um * kelvin)));
/** What a star of that temperature and radius (in the Sun's) gives in each channel at a distance, against the Sun at
 *  the same distance: its radiance against a black body at the Sun's temperature, times its disc's area. A real
 *  red dwarf's visible light is less than a black body's (its molecules absorb in bands): an assumption. The Sun's
 *  own light is white here: one in every channel. */
export function starLight(kelvin: number, radius: number): Vec3 {
  return RGB_UM.map(um => planck(um, kelvin) / planck(um, SUN_TEMPERATURE) * radius * radius) as Vec3;
}

/** Two-stream transmission and reflection of a layer of optical depth `tau` for light that comes from all of a
 *  hemisphere (hemispheric mean; Meador & Weaver 1980, J. Atmos. Sci. 37, 630). */
export function twoStream(tau: number, w: number, g: number): { t: number; r: number } {
  const g1 = 2 - w * (1 + g), g2 = w * (1 - g), l = Math.sqrt(Math.max(0, g1 * g1 - g2 * g2));
  if (l < 1e-9) return { t: 1 / (1 + g1 * tau), r: g1 * tau / (1 + g1 * tau) };      // no absorption: the limit
  const G = g2 / (g1 + l), e1 = Math.exp(-l * tau), e2 = e1 * e1, d = 1 - G * G * e2;
  return { t: (1 - G * G) * e1 / d, r: G * (1 - e2) / d };
}
/** Henyey-Greenstein phase function, per steradian. */
export const henyeyGreenstein = (cos: number, g: number): number => (1 - g * g) / (4 * Math.PI * (1 + g * g - 2 * g * cos) ** 1.5);

/** The light of a stage, ready for the shaders: linear, and scaled by the exposure. */
export interface Lighting {
  /** Where the sun is (unit vector, +Y up) and its beam on a surface that faces it. */
  sunDir: Vec3; sun: Vec3;
  /** Light from above on a level surface (the sky's, and the lit land's in SURROUND of it), and from the ground on a
   *  surface that faces down. */
  sky: Vec3; ground: Vec3;
  /** The share of the light on a level surface in full light that is not the sun's beam. */
  skyShare: number;
  /** The sky's radiance at the zenith and at the horizon, and what the haze adds near the sun. */
  zenith: Vec3; horizon: Vec3; aureole: Vec3; g: number;
  /** The sun's disc: its angular radius and its colour (0 where the haze hides it). */
  sunRadius: number; disc: Vec3;
  /** Extinction near the ground, per metre, by channel: the haze over a distance. */
  extinction: Vec3;
  /** 1 / 2R: how far the land falls away at a distance d is d² times this. */
  curvature: number;
  clouds: boolean;
  /** The exposure that scaled the rest, from W/m². */
  exposure: number;
}

/** The light at a place with the sun in `sunDir`. Under a dome the panels spread the outside light and no beam gets
 *  through; on Titan that is too little, and a dome is lit by lamps with sunlight's colour. */
export function lightAt(place: Place, sunDir: Vec3, opt: { snow?: boolean; dome?: boolean; bare?: boolean } = {}): Lighting {
  const mu = Math.max(0.02, sunDir[1]), sunlight = SOLAR_CONSTANT / (place.au * place.au), air = place.air;
  const tint = place.star ? starLight(place.star.temperature, place.star.radius) : null;
  const ground = opt.snow ? SNOW_GROUND : place.ground;
  const beam: number[] = [], diffuse: number[] = [], zenith: number[] = [], horizon: number[] = [], aureole: number[] = [], ext: number[] = [];
  let g = 0;
  for (let c = 0; c < 3; c++) {
    const e0 = tint ? sunlight * tint[c]! : sunlight;
    if (!air) { beam.push(e0); diffuse.push(0); zenith.push(0); horizon.push(0); aureole.push(0); ext.push(0); continue; }
    const tau = air.tau[c]!, w = air.albedo[c]!, gc = air.g[c]!;
    const direct = Math.exp(-tau / mu);                                    // Beer-Lambert along the slant path
    // all that gets down, from the two-stream with the slant depth for a hemisphere's mean path (μ̄ = 1/2)
    const down = Math.max(direct, twoStream(tau / (2 * mu), w, gc).t);
    // light that the ground sends back up, and the sky sends down again, and so on: 1 / (1 - R A)
    const back = 1 / (1 - twoStream(tau, w, gc).r * ground[c]!);
    beam.push(e0 * direct);
    const d = e0 * mu * (down * back - direct);
    diffuse.push(d);
    // the sky's radiance: on average what gives that light (π L = E), brighter toward the horizon, where the path is
    // long, by the air mass of a grazing path through a curved atmosphere (Chapman: √(πR/2H))
    const mass = Math.sqrt(Math.PI * place.radius / (2 * air.height)), a = 1 - Math.exp(-tau), b = 1 - Math.exp(-tau * mass);
    zenith.push(d / Math.PI * 2 * a / (a + b)); horizon.push(d / Math.PI * 2 * b / (a + b));
    // light scattered once out of the beam, to the eye near the sun (Henyey-Greenstein's peak in the shader)
    aureole.push(e0 * w * (1 - Math.exp(-tau)) * direct);
    ext.push(tau / air.height);
    g = Math.max(g, gc);
  }
  let sun = beam as Vec3, sky = diffuse as Vec3, glowZenith = zenith as Vec3, glowHorizon = horizon as Vec3;
  let level: Vec3 = [sun[0] * mu + sky[0], sun[1] * mu + sky[1], sun[2] * mu + sky[2]];
  let extinction = ext as Vec3, glow = aureole as Vec3;
  if (opt.dome) {
    // under the panels: no beam, the outside light spread evenly from the whole shell, in clean air
    const lit: Vec3 = place.au > 5 ? [1, 1, 1] : level, inside = lit.map(x => x * DOME_PANELS) as Vec3;
    sun = [0, 0, 0]; sky = inside; level = inside; glow = [0, 0, 0]; g = 0;
    glowZenith = inside.map(x => x / Math.PI) as Vec3; glowHorizon = glowZenith;
    extinction = cleanAir().tau.map(t => t / 8400) as Vec3;
  }
  // Light from above: the sky's, but in SURROUND of it lit land at the ground's albedo, so the light on a level
  // surface in full light is lit = sun μ + sky (1 − S) + S ground lit, which gives lit.
  const S = opt.bare && !opt.dome ? SURROUND_BARE : SURROUND;
  const lit = [0, 1, 2].map(c => (level[c]! - sky[c]! * S) / (1 - S * ground[c]!)) as Vec3;
  // a surface that faces down sees the ground, which reflects the light that falls on it
  const below: Vec3 = [ground[0] * lit[0], ground[1] * lit[1], ground[2] * lit[2]];
  const above: Vec3 = [0, 1, 2].map(c => sky[c]! * (1 - S) + below[c]! * S) as Vec3;
  // the exposure: a white level surface in full light at 1.0, or its brightest channel at 1.0 where that is more, as a
  // camera exposes so as not to burn a colour out (Titan's light is three parts red to one of green)
  const k = 1 / Math.max(luminance(lit), lit[0], lit[1], lit[2]), s = (v: Vec3, f = 1): Vec3 => [v[0] * k * f, v[1] * k * f, v[2] * k * f];
  const discCol = s(sun), most = Math.max(discCol[0], discCol[1], discCol[2], 1e-9);
  return {
    sunDir, sun: s(sun), sky: s(above), ground: s(below), skyShare: luminance(above) / luminance(lit),
    // a radiance L is drawn as the level surface that would shine with it: π L, in the same exposure
    zenith: s(glowZenith, Math.PI), horizon: s(glowHorizon, Math.PI), aureole: s(glow), g,
    sunRadius: SUN_RADIUS_1AU * (place.star?.radius ?? 1) / place.au, disc: most > 1e-3 ? discCol.map(x => x / most) as Vec3 : [0, 0, 0],
    extinction, curvature: 1 / (2 * place.radius), clouds: place.clouds && !opt.dome, exposure: k,
  };
}
