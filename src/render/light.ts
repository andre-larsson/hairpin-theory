// The light of each world, from its sun and its air. Physically derived where a closed form exists, and taken from
// measurements where none does; each number says where it comes from, and an assumption says that it is one. No
// three.js here, so the tests can hold it to the closed forms.
//
// Three channels stand for three wavelengths (RGB_UM). The light is in W/m² (irradiance) and W/m²/sr (radiance),
// then scaled by one exposure for the whole picture: an eye or a camera adapts, so a white level surface in full light
// is 1.0 on every world, in luminance or in its brightest channel (Titan's noon is about a thousandth of Earth's). What stays as nature has it: the colours and
// the ratios, of the sun to the sky, of the light from above to the light from below, of the sky's zenith to its
// horizon, and the haze over a distance.

import { WORLDS, type Conditions, type Environment } from '../sim/environment.ts';
import { DEG, vnorm, type Vec3 } from '../sim/util.ts';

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
  /** How high its star stands by day, rad, where that is not SUN's 51°: on LHS 1140 b, where it stands still. */
  sunUp?: number;
  /** What a storm of dust adds to its air (the weather 'dust': sim/environment.ts); none: it has no such storm. */
  storm?: Air;
  /** Its night: the light of the brightest thing in its night sky on level ground, lux, and how large that thing's
   *  disc is, as a multiple of the sun's from there (0: no disc, the stars' light). None: Earth's full moon. */
  night?: { lux: number; disc: number };
}

/** Koschmieder's constant: a black object is seen against the horizon while its contrast is above 0.02, the eye's
 *  threshold, which it falls to at the visibility V = ln(1/0.02) / β = 3.912 / β. */
export const KOSCHMIEDER = Math.log(1 / 0.02);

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
// 80 km). With these, 11% of the green light that reaches the top of the haze gets to the ground with the sun 51° up
// (25% of the red, 1% of the blue); Tomasko et al. give about 10% of all sunlight, against 57% on Earth.
const titanTau = (um: number): number => 8 * (um / 0.55) ** -(Math.log(8 / 2.7) / Math.log(1.08 / 0.55));
const TITAN_AIR: Air = { tau: RGB_UM.map(titanTau) as Vec3, albedo: [0.96, 0.93, 0.86], g: [0.65, 0.65, 0.65], height: 80000 };
// A storm of dust on Mars: the global storm of 2018 as Curiosity had it in Gale crater (Guzewich et al. 2019, Geophys.
// Res. Lett. 46, 71, read in NASA's copy). The optical depth, from Mastcam's pictures of the sun at 880 nm, was 0.6 to
// 0.7 before the storm and 8.5 at its peak, on sol 2085; the horizontal visibility, "the distance to the farthest
// discernable object", fell to about 2.7 km on sol 2094, as the dust settled lower (its Figure 1 has an optical depth
// near 7 by then). The storm here is at its worst in both: it adds what brings the clear day's 0.6 to 8.5, in every
// channel as the clear day's is, and the visibility is taken as Koschmieder's, which puts the storm's dust lower than
// the clear day's: over 5.6 km (mixed through the scale height, 8.5 would leave 5.1 km of visibility).
// What the storm's dust absorbs is fitted to the paper's Figure 2, Mastcam's pictures toward the crater's rim: the sky
// near the horizon was 1.48 parts red to one of green and 1.84 to one of blue on sol 2075 (optical depth 0.78), and
// 3.26 and 7.23 on sol 2085 (the figure's pixels in the PDF, taken as sRGB: an assumption; with it and the clear day's
// albedos this model gives 1.47 and 1.88 for sol 2075). The red keeps the clear day's albedo, and the green and the blue
// have what makes the horizon redden by as much between those sols, 2.2 and 3.9 times, with the sun where it stood
// (34° and 60° up): 0.92 and 0.87. With the clear day's 0.797 and 0.69 it reddens 9 and 23 times, to a red that the
// figure does not show. These are albedos for this model, not a measurement of the grains (which were larger in the
// storm, 4 µm against 1.5: the same paper). The figure's other sols were not fitted, and say how far to trust it:
// at optical depths of 1.4 to 2.1 the clear day's albedos are nearer to them (1.2 to 1.6 times, against the figure's
// 1.1 to 1.3: too red with a low sun) and the storm's dust reddens too little (1.02 to 1.2 times); on sol 2108, at
// 5.4, the storm's dust gives 1.5 and 1.9 times where the figure has 1.7 and 2.5. One albedo does not fit every panel
// in this model: either the dust absorbed less for its optical depth the thicker the storm was, or the panels were
// not all processed alike (the red is 238 to 246 of 255 in every one), or they are not sRGB. The storm here is the
// peak's. A check: under the storm the
// light on level ground falls by 74% in the red, 91% in the green and 95.5% in the blue against a clear day's; the
// paper has the ultraviolet fall by about 97% (the REMS photodiodes: 1,400 to 1,500 nA before, 40 nA in the storm),
// and says that the dust absorbs more there than in the visible, so the blue should fall by less than that, as it does.
export const MARS_STORM_TAU = 8.5, MARS_STORM_VISIBILITY = 2700;
const MARS_STORM: Air = {
  tau: MARS_AIR.tau.map(t => MARS_STORM_TAU - t) as Vec3, albedo: [MARS_AIR.albedo[0], 0.92, 0.87], g: MARS_AIR.g,
  height: (MARS_STORM_TAU - MARS_AIR.tau[1]) / (KOSCHMIEDER / MARS_STORM_VISIBILITY - MARS_AIR.tau[1] / MARS_AIR.height),
};
// Titan has storms of dust too, and they are thin: Cassini saw three short brightenings over the dune fields of its
// equator near the equinox of 2009, best fitted by clouds of solid organic grains about 5 µm across, "optically thin,
// with opacity ~0.5", with their tops no higher than 10 to 14 km (Rodriguez et al. 2018, Nature Geosci. 11, 727, read
// in the authors' copy). Under a haze of 8 that is half a hundredth more of extinction over 10 km: from the road it
// would not show, so Titan has no storm here (sim/environment.ts: NO_DUST).
// LHS 1140 b: 1 bar of nitrogen at 267 K under 18.33 m/s² (an assumption: see sim/environment.ts). Molecules scatter
// in proportion to how many stand over a square metre, p/g: 1000 hPa over 18.33 m/s² against Hansen & Travis's
// 1013.25 hPa over 9.80665 m/s², 0.53 of Earth's. Nitrogen is taken to scatter as much per kilogram as Earth's air,
// four fifths of which it is (an assumption). The height is RT/Mg, 4.32 km (4.05 km at 250 K, until 2026-12-14). No
// dust or haze is known: none.
const LHS_1140_B_AIR: Air = {
  tau: RGB_UM.map(um => rayleigh(um) * (1000 / 18.33) / (1013.25 / 9.80665)) as Vec3, albedo: [1, 1, 1], g: [0, 0, 0],
  height: 8.314462618 * 267 / (0.0280134 * 18.33),
};

// What the land reflects. Moon: normal albedo 6-10% in the maria and 12-18% in the highlands at 0.55 µm (the review in
// arXiv:2511.08503), and a little redder than grey. Mars: bright soil reflects red three times as well as blue (the red
// slope of its spectrum; the numbers are an approximation of it). Earth: forest and grass about 0.15, fresh snow about
// 0.8. Titan: about 0.15, a little red (an assumption, near what DISR's surface spectrum shows).
export const PLACES: Record<string, Place> = {

  earth: { au: 1, radius: 6.371e6, air: earthAir(), ground: [0.15, 0.15, 0.12], clouds: true },
  // The nights. The Moon's, on the side that faces Earth: the full Earth, which lights it about 45 times as well as
  // a full moon lights Earth (43 to 55 times: "Earthshine as an illumination source at the Moon", arXiv:1904.00236,
  // Icarus 2019, as a search's summary gives it, not read in full; of its power, not weighed by the eye), with a disc 3.67 times the
  // Moon's from Earth, which is the sun's. Mars's: the stars, 0.0002 lux, as on Earth on a clear moonless night
  // without the airglow (Wikipedia's "Orders of magnitude (illuminance)"); Phobos is left out. Titan's: what of that
  // its haze lets through, taken as a tenth (chosen); Saturn is left out.
  moon: { au: 1, radius: 1.7374e6, air: null, ground: [0.13, 0.12, 0.11], clouds: false, night: { lux: 45 * 0.1, disc: 3.67 } },
  mars: { au: 1.524, radius: 3.3895e6, air: MARS_AIR, storm: MARS_STORM, ground: [0.3, 0.17, 0.09], clouds: false, night: { lux: 0.0002, disc: 0 } },
  titan: { au: 9.58, radius: 2.5747e6, air: TITAN_AIR, ground: [0.17, 0.15, 0.12], clouds: false, night: { lux: 0.00002, disc: 0 } },
  // LHS 1140 b (sim/environment.ts): an M4.5 dwarf of 3096 ± 48 K and 0.2159 ± 0.0030 the Sun's radius, 0.0946 ±
  // 0.0017 AU away (Cadieux et al. 2024, ApJL 960, L3); the planet's radius 1.730 Earth radii. Snow everywhere.
  lhs1140b: { au: 0.0946, star: { temperature: 3096, radius: 0.2159 }, radius: 1.730 * 6.3781e6, air: LHS_1140_B_AIR, ground: [0.8, 0.8, 0.8], clouds: false, sunUp: 79.6 * DEG },
};
/** The place of a world: its own; for a world of the driver's own (sim/environment.ts: ownWorld), the place of the
 *  world it is made from, with the air that it has. What scatters is taken to be mixed through the air as it is in the
 *  world's own, so the optical depth goes with the mass of air over a square metre, the density at the ground times
 *  the height RT/Mg: with the density, and against the gravity, as the height goes against the gravity (so the
 *  extinction at the ground, τ/H, goes with the density alone). With no air, none, and no clouds. The body's radius,
 *  which only bends the far land away, stays (a world of another gravity would have another: left out). */
export function placeOf(world: Environment): Place {
  const base = WORLDS.find(w => w.id === world.id.split('-')[0]), place = PLACES[base?.id ?? ''] ?? PLACES.earth!;
  if (!base || !place.air || (world.gravity === base.gravity && world.airDensity === base.airDensity)) return place;
  if (!(world.airDensity > 0)) return { ...place, air: null, clouds: false };
  const high = base.gravity / world.gravity, more = world.airDensity / base.airDensity * high;
  return { ...place, air: { ...place.air, tau: place.air.tau.map(t => t * more) as Vec3, height: place.air.height * high } };
}
export const SNOW_GROUND: Vec3 = [0.8, 0.8, 0.8];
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

/** Where the sun stands by day on every world: 51° over the horizon, in the south-east of a road that runs north (-z). */
export const SUN: Vec3 = vnorm([0.42, 0.78, 0.46]);
const over = (elevation: number, from: Vec3): Vec3 => { const h = Math.hypot(from[0], from[2]); return [Math.cos(elevation) * from[0] / h, Math.sin(elevation), Math.cos(elevation) * from[2] / h]; };
/** A low sun, 7° up where the sun stands by day (a winter morning: chosen), and the full moon at night, 40° up in the
 *  south-west (chosen). */
export const LOW_SUN: Vec3 = over(7 * DEG, SUN), MOON_DIR: Vec3 = over(40 * DEG, [-0.42, 0, 0.46]);
/** Where a place's sun stands by day: SUN, or as high as the place's own (Place.sunUp) from the same way. */
export const dayOf = (place: Place): Vec3 => place.sunUp === undefined ? SUN : over(place.sunUp, SUN);
/** A layer of water droplets over the place, a cloud or a fog: its optical depth, single-scattering albedo and
 *  asymmetry, the same in every channel, as droplets far larger than the light's wavelength are grey. */
export interface Layer { tau: number; w: number; g: number }
/** Water droplets scatter forward, with an asymmetry of about 0.85 (Mie, for cloud droplets: quoted from memory, not
 *  looked up), and absorb almost nothing in the visible (taken as nothing). */
export const DROPLET_G = 0.85;
/** Rain's overcast: a raincloud of optical depth 30 (thick stratiform clouds are 10 to 100: chosen), and a visibility
 *  of 3 km in the rain under it (moderate rain: chosen). */
export const RAIN_CLOUD: Layer = { tau: 30, w: 1, g: DROPLET_G };
export const RAIN_VISIBILITY = 3000;
/** Fog: a visibility of 150 m (fog is under 1 km: this one is thick, chosen), in a layer 100 m deep (chosen). */
export const FOG_VISIBILITY = 150, FOG_DEPTH = 100;
/** Night: a full moon high in a clear sky gives about 0.05 to 0.3 lux (as Wikipedia's "Moonlight" and Kyba et al. 2017,
 *  Astronomy & Geophysics 58, 1.31, are remembered: neither was read for this): 0.1 here. An eye adapted to the road in the lamps' light takes a surface that
 *  20 lux light as white (chosen): that is the picture's exposure at night. */
export const MOON_LUX = 0.1, NIGHT_WHITE_LUX = 20;
/** The car's lamps at night: two driving beams of 215,000 cd each, 430,000 cd together, the most that UN ECE
 *  Regulation 48 lets a car's main-beam headlamps give at once (Revision 7, 17 January 2013, paragraph 6.1.9.1: "The
 *  aggregate maximum intensity of the main-beam headlamps which can be switched on simultaneously shall not exceed
 *  430,000 cd, which corresponds to a reference value of 100", read in the text), as a rally car's lamps on a road event; each beam's intensity falls as a
 *  Gaussian, with 7° across and 1.7° up and down as its standard deviations, aimed 0.5° down, 0.65 m over the road and
 *  0.6 m to each side of the middle, at the front of the car: chosen. White. (With 2.5° and 1° down, the road 10 m
 *  ahead took four times the light of a white surface.) */
export const LAMP_CD = 215000, LAMP_SPREAD: [across: number, up: number] = [7 * DEG, 1.7 * DEG], LAMP_AIM = 0.5 * DEG;
export const LAMP_HEIGHT = 0.65, LAMP_APART = 0.6;
/** The light of one lamp at a point, lux, on a surface square to it, by its beam's shape: `ahead`, `across` and `up`
 *  are the point's place from the lamp along its axis, across it and up from it, m. The shader (gl.ts) does the same. */
export function lampLux(ahead: number, across: number, up: number): number {
  if (ahead <= 0) return 0;
  const h = across / ahead / Math.tan(LAMP_SPREAD[0]), v = up / ahead / Math.tan(LAMP_SPREAD[1]);
  return LAMP_CD * Math.exp(-0.5 * (h * h + v * v)) / (ahead * ahead + across * across + up * up);
}

/** Two-stream transmission and reflection of a layer of optical depth `tau` for light that comes from all of a
 *  hemisphere (hemispheric mean; Meador & Weaver 1980, J. Atmos. Sci. 37, 630). */
export function twoStream(tau: number, w: number, g: number): { t: number; r: number } {
  const g1 = 2 - w * (1 + g), g2 = w * (1 - g), l = Math.sqrt(Math.max(0, g1 * g1 - g2 * g2));
  if (l < 1e-9) return { t: 1 / (1 + g1 * tau), r: g1 * tau / (1 + g1 * tau) };      // no absorption: the limit
  const G = g2 / (g1 + l), e1 = Math.exp(-l * tau), e2 = e1 * e1, d = 1 - G * G * e2;
  return { t: (1 - G * G) * e1 / d, r: G * (1 - e2) / d };
}
/** The share of a beam's light that gets through a layer of optical depth `tau`, as the beam itself and as light
 *  that the layer has scattered, for a beam that comes in at the cosine `mu` from straight down: the two-stream of
 *  Meador & Weaver 1980 for a beam (their equation for the transmission, with the beam's own share added), with
 *  Eddington's coefficients, γ1 = (7 − w(4 + 3g)) / 4, γ2 = −(1 − w(4 − 3g)) / 4, γ3 = (2 − 3gμ) / 4, after the delta
 *  scaling of Joseph, Wiscombe & Weinman 1976 (J. Atmos. Sci. 33, 2452), which counts the forward peak of the
 *  scattering, g² of it, as not scattered: τ(1 − wg²), w(1 − g²) / (1 − wg²), g / (1 + g). Both are written from
 *  memory, not read; test/light.test.ts holds the result to a Monte Carlo count of photons through such a layer
 *  (Henyey-Greenstein). Counted with 400,000 photons a case: with the sun 51° up it is within 3% where a twentieth
 *  or more of the light gets through and within 5% where less does, with the sun 30° up within 8%, and with the sun
 *  7° up it lets 2 to 21% too much through. Written with
 *  falling exponentials only, so that a thick layer under a low sun does not overflow. With no absorption it is the
 *  closed form ((2/3 + μ) + (2/3 − μ) e^(−τ/μ)) / (4/3 + (1 − g) τ), in the scaled τ and g. */
export function beamThrough(tau: number, w: number, g: number, mu: number): number {
  const f = g * g, t = (1 - w * f) * tau, ws = (1 - f) * w / (1 - w * f), gs = g / (1 + g);
  if (!(t > 0)) return 1;
  const em = Math.exp(-t / mu);
  if (1 - ws < 1e-7) return ((2 / 3 + mu) + (2 / 3 - mu) * em) / (4 / 3 + (1 - gs) * t);
  const g1 = (7 - ws * (4 + 3 * gs)) / 4, g2 = -(1 - ws * (4 - 3 * gs)) / 4, g3 = (2 - 3 * gs * mu) / 4, g4 = 1 - g3;
  const a1 = g1 * g4 + g2 * g3, k = Math.sqrt(g1 * g1 - g2 * g2);
  // where kμ is 1 the form is 0 / 0, with a limit: a step aside
  const m = Math.abs(1 - k * mu) < 1e-6 ? mu * (1 + 2e-6) : mu, ek = Math.exp(-k * t), e2 = ek * ek;
  const D = (1 - k * k * m * m) * ((k + g1) + (k - g1) * e2);
  return em - ws / D * ((1 + k * m) * (a1 + k * g4) * em - (1 - k * m) * (a1 - k * g4) * e2 * em - 2 * k * (g4 + a1 * m) * ek);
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
  /** At night, what a lux of the car's lamps is in the picture (1 / NIGHT_WHITE_LUX); by day 0, where the lamps are
   *  nothing against the sun. */
  lamps: number;
  /** What the eye takes as white, for its adaptation to the colour of the light (adapt.ts): by day a white level
   *  surface in full light, in the exposure; at night the lamps' light, which is white, so none. */
  white: Vec3;
}

/** The light at a place with the sun in `sunDir`. Under a dome, the outside light through clear glass, in the clean
 *  air inside. */
export function lightAt(place: Place, sunDir: Vec3, opt: LightOptions = {}): Lighting {
  const mu = Math.max(0.02, sunDir[1]), sunlight = SOLAR_CONSTANT / (place.au * place.au), air = place.air;
  const tint = place.star ? starLight(place.star.temperature, place.star.radius) : null;
  const ground = opt.snow ? SNOW_GROUND : place.ground;
  const beam: number[] = [], diffuse: number[] = [], zenith: number[] = [], horizon: number[] = [], aureole: number[] = [], ext: number[] = [];
  let g = 0;
  for (let c = 0; c < 3; c++) {
    const e0 = tint ? sunlight * tint[c]! : sunlight;
    if (!air) { beam.push(e0); diffuse.push(0); zenith.push(0); horizon.push(0); aureole.push(0); ext.push(0); continue; }
    let tau = air.tau[c]!, w = air.albedo[c]!, gc = air.g[c]!;
    if (opt.layer) {
      // a layer of droplets in the same column: the optical depths add, and the albedo and the asymmetry are the
      // means weighted by what each scatters
      const L = opt.layer, t = tau + L.tau, wt = (w * tau + L.w * L.tau) / t;
      gc = (gc * w * tau + L.g * L.w * L.tau) / (wt * t); tau = t; w = wt;
    }
    if (opt.dust) {
      // dust in the same column, by channel: mixed in as a layer is
      const D = opt.dust, dt = D.tau[c]!, dw = D.albedo[c]!, t = tau + dt, wt = (w * tau + dw * dt) / t;
      gc = (gc * w * tau + D.g[c]! * dw * dt) / (wt * t); tau = t; w = wt;
    }
    const direct = Math.exp(-tau / mu);                                    // Beer-Lambert along the slant path
    // all that gets down: the beam, and what the air scatters out of it and on to the ground. (Until 2026-12-08 this was
    // the two-stream for light from a hemisphere at the slant depth, τ / 2μ, which follows the slant all the way down:
    // through a thick layer it took far too much under a low sun, and too little under a high one.)
    const down = Math.min(1, Math.max(direct, beamThrough(tau, w, gc, mu)));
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
    ext.push(air.tau[c]! / air.height + (opt.haze ?? 0) + (opt.dust ? opt.dust.tau[c]! / opt.dust.height : 0));
    g = Math.max(g, gc);
  }
  let sun = beam as Vec3, sky = diffuse as Vec3, glowZenith = zenith as Vec3, glowHorizon = horizon as Vec3;
  let level: Vec3 = [sun[0] * mu + sky[0], sun[1] * mu + sky[1], sun[2] * mu + sky[2]];
  let extinction = ext as Vec3, glow = aureole as Vec3;
  if (opt.dome) {
    // Under clear glass the sun's beam, the sky and the sky's colour are the world's: on the Moon a black sky and the
    // sun's beam, on Titan its orange haze and its dim light. The glass takes a share of all of it alike (about a
    // tenth, from memory, for clear panes), which the exposure gives back, so it is left out. The air inside is clean
    // and thin beside the column outside, so the haze over a distance is the clean air's; the sky's own light from it
    // is left out too. Until 2026-12-14 the panels were frosted and spread the outside light evenly, with no beam (an
    // assumption), and on Titan lamps of sunlight's colour lit the dome: so its sky was white. The user asked then
    // whether that was real; clear glass shows the world's own sky.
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
  const k = opt.exposure ?? 1 / Math.max(luminance(lit), lit[0], lit[1], lit[2]), s = (v: Vec3, f = 1): Vec3 => [v[0] * k * f, v[1] * k * f, v[2] * k * f];
  const discCol = s(sun), most = Math.max(discCol[0], discCol[1], discCol[2], 1e-9);
  return {
    sunDir, sun: s(sun), sky: s(above), ground: s(below), skyShare: luminance(above) / luminance(lit),
    // a radiance L is drawn as the level surface that would shine with it: π L, in the same exposure
    zenith: s(glowZenith, Math.PI), horizon: s(glowHorizon, Math.PI), aureole: s(glow), g,
    sunRadius: SUN_RADIUS_1AU * (place.star?.radius ?? 1) / place.au, disc: most > 1e-3 ? discCol.map(x => x / most) as Vec3 : [0, 0, 0],
    extinction, curvature: 1 / (2 * place.radius), clouds: place.clouds && !opt.layer, exposure: k, lamps: 0,
    white: s(lit),
  };
}

export interface LightOptions {
  snow?: boolean; dome?: boolean; bare?: boolean;
  /** A layer of droplets in the air (RAIN_CLOUD, a fog), and what it adds to the extinction near the ground, per metre. */
  layer?: Layer; haze?: number;
  /** Dust that a storm adds to the air (Place.storm): its optical depth, and its haze near the ground from its height. */
  dust?: Air;
  /** The exposure, from W/m²; none: a white level surface in full light at 1.0. */
  exposure?: number;
}

/** The light at a place in some weather and at some hour (sim/environment.ts: Conditions); with none, a clear day
 *  with the sun at 51°, which is lightAt's. Rain is an overcast with its rain's haze; fog a layer of droplets with a
 *  haze of its visibility (Koschmieder); a low sun is 7° up; night is the full moon's light, at the exposure of the
 *  road in the lamps' light. The sky has no clouds of its own under an overcast or in fog. Dust is the place's storm
 *  (Place.storm) in its air: where the place has none, a clear sky. */
export function lightIn(place: Place, c: Conditions | undefined, opt: LightOptions = {}): Lighting {
  const dir = c?.hour === 'low' ? LOW_SUN : c?.hour === 'night' ? MOON_DIR : dayOf(place);
  const o: LightOptions = c?.weather === 'rain' ? { ...opt, layer: RAIN_CLOUD, haze: KOSCHMIEDER / RAIN_VISIBILITY }
    : c?.weather === 'fog' ? { ...opt, layer: { tau: KOSCHMIEDER / FOG_VISIBILITY * FOG_DEPTH, w: 1, g: DROPLET_G }, haze: KOSCHMIEDER / FOG_VISIBILITY }
    : c?.weather === 'dust' && place.storm ? { ...opt, dust: place.storm } : opt;
  if (c?.hour !== 'night') return lightAt(place, dir, o);
  // the moon's light is the sun's, as much less as a full moon gives: its level light in a clear sky is MOON_LUX.
  // On another world, the light of what is in its night sky (Place.night), from where Earth's moon stands
  const clear = lightAt(place, dir, opt), night = place.night ?? { lux: MOON_LUX, disc: 1 };
  const lit = lightAt(place, dir, { ...o, exposure: clear.exposure * night.lux / NIGHT_WHITE_LUX });
  return { ...lit, sunRadius: SUN_RADIUS_1AU * night.disc, disc: night.disc ? lit.disc : [0, 0, 0], lamps: 1 / NIGHT_WHITE_LUX, white: [1, 1, 1] };
}
