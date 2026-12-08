# The picture and the sound

The light of each world, the weather and the hours, the dust, the land of each world as it is drawn and built, and
the sound.

These are the notes that were in AGENTS.md until 2026-12-08, as they were written when each part was made: what it
does, where its numbers come from, what was measured and what is not done. Add to the part you change; AGENTS.md
has only the rules and where things are.

Where a note says "the plan's step" or "see", it means a section of these notes. The plan of 2026-12-08 had twelve
steps: 1 tyre lag and the heap, 2 reaction torque, 3 the centre of pressure and the wing, 4 damage by part, 5 grip
along the road, 6 the soils, 7 tyres and energy (all in `driving.md`, with Heat and Cold and the hours); 8
conditions (`picture-and-sound.md`, with Light, Land and Sound); 9 more in the road, and of 12 the stages the other
way, the stage of the day and the courses on a world's land (`stages.md`, with the domes and the mountain stage);
the menu, 10 a rally, 11 the rivals, and of 12 the driver's setup (`game.md`). Environment and vehicle, Vehicles,
Other worlds and cars, Super-Earth and Own are in `cars-and-worlds.md`; the Reference, Determinism and Accuracy in
`reference.md`.

## Light

Light, as the user asked on 2026-12-07 ("make sure lighting is physically realistic"). `src/render/light.ts` makes
it for each world (`PLACES`: the distance from the sun, the radius, the air, what the ground reflects) and
`lightAt(place, sunDir, { snow, dome })` gives the shaders their numbers, in three channels that stand for 650, 550
and 450 nm. The sunlight is 1361 W/m² over the square of the distance in AU; its beam loses exp(−τ/μ) in the air
(Beer-Lambert); the light of the sky is what the air lets down besides the beam (`beamThrough`: Meador & Weaver's
two-stream for a beam, with Eddington's coefficients and the delta scaling of Joseph, Wiscombe & Weinman, written
from memory and held by `test/light.test.ts` to a Monte Carlo count of photons through such a layer: counted with
400,000 photons a case, with the sun 51° up it is within 3% where a twentieth or more gets through and within 5%
where less does, with the sun 30° up within 8%, and with the sun 7° up it lets 2 to 21% too much through; the test
counts 40,000 and allows 7%, 20% and 30%), with the light that goes between the ground and the sky again and again
(the two-stream for light from a hemisphere, Meador & Weaver's hemispheric mean). Until 2026-12-08 what got down was
that hemispheric two-stream at a slant depth, τ / 2μ, which follows the slant all the way to the ground: against the
photons it let through 1.7 times too much of the storm's green with the sun 51° up, and a fifty-thousandth of what
gets through with the sun 7° up (a hundredth in the red). What changed with it: with the sun 51° up, Earth's, Mars's
and LHS 1140 b's clear days by 1% or less; Titan's day is redder and darker (the green on level ground 0.40 of the
red where it was 0.50, the blue 0.04 where it was 0.09, and 11% of the green light gets down where it was 15%,
against Tomasko's 10% of all sunlight); every low sun through thick air is less red (Mars's clear low sun 0.61 of
the red in the green where it was 0.42, Earth's 0.88 where it was 0.85, Titan's low sun the colour of its day where
it was red alone), and rain and fog with a low sun have their day's colour; the sky's radiance is brighter at the
horizon by the air mass of a grazing path (Chapman); the haze near the sun is Henyey-Greenstein's forward peak; what
is far keeps exp(−βd) of its light and takes the horizon's colour for the rest, with β = τ/H at the ground; the land
falls away by d²/2R. The air: Earth's molecules (Hansen & Travis's Rayleigh optical depth) and a continental aerosol
(τ 0.19 at 500 nm, Ångström 1.07); Mars's dust, τ 0.6, the single-scattering albedo 0.975 in red, 0.797 in green and
0.69 in blue (the dust absorbs blue, so the sky is butterscotch) and asymmetry 0.673; Titan's haze, τ 8 at 550 nm,
about 6 in red and 11 in blue, so the sun is a faint red disc and all the light comes from an orange sky; the Moon
has none, so its sky is black and its shade is lit only by the ground. The sources and the assumptions are in
comments in `light.ts`; the asymmetry of Earth's aerosol, Titan's albedo in blue and green and its asymmetry, and
the albedo of each ground are assumptions. The exposure puts a white level surface in full light at 1.0 (Titan's
noon is about a thousandth of Earth's), or its brightest channel where that is more. A dome's panels spread the
outside light: no beam, an even sky, clean air; on Titan lamps light it. The shaders (`gl.ts`) add light in linear
values (sRGB decoded as a 2.2 power, encoded at the end), light a surface from the sky above and the ground below by
the share of each it faces (for each vertex: it is linear in the normal), and by the sun for each pixel. The car's
paint and windows have a gloss (`brdf.ts`, which the shader computes again for each pixel and the tests hold): a
dielectric of n = 1.5 (Fresnel's 4% square on, Schlick's approximation, within 0.02 of Fresnel's equations up to
70°), smooth (roughness 0.15, an assumption), with GGX's microfacets and Smith's shadowing; it glints with the sun's
beam (as bright as the beam is: far brighter than white on Earth, the Moon and Mars, faint and red on Titan, none
under a dome) and mirrors the sky as the sky's shader draws it, or the ground below the horizon, by Karis's fit of
the share that the lobe sends back (within 0.07 of the integral down to a glance of n·v = 0.2; at n·v = 0.1 it
overstates the mirror by up to 0.17); the paint under it gets what it lets through. So the paint mirrors a black sky
on the Moon and a butterscotch one on Mars. Every other surface is Lambertian. A level surface sees lit land, trees
and slopes in a share of its sky (`SURROUND`, 0.1, an assumption: an edge all around at 18° up), and that is all the
light in a shade on the Moon. The sun casts shadows: `view.ts` draws a depth map from the sun each frame (2048
texels over 220 m, 70 m ahead of the eye, its middle snapped to the texels by `shadow-box.ts`; past its edge the
shadows fade out) with the world's own vertex shader, so that the trees sway and the land bends in it as in the
picture, and the alpha cuts the same holes; the picture reads it with the hardware's comparison in four taps, and
shadows the sun's beam and glint only. Where the sun is too faint to cast a shadow (Titan, under a dome) the pass is
not drawn; the map is cleared once when the view starts, because a shadow sampler bound to a texture that was never
made fails every draw (`npm run smoke` now fails on the graphics card's errors, and caught this). The car's soft
shadow is the sky that it hides, as dark as the sky's share of the light (none on the Moon). The sky, the soft
shadow and the lamps are on `NO_SHADOW_LAYER`. Clouds are drawn only on Earth. Clear air shows kilometres of land,
so the land far from the road is drawn for the picture only (`far-land.ts`: cells of 50 m to 6 km past the stage,
under the stage's land where they meet), the camera sees 20 km and the scenery is drawn to 2.5 km; neither the
reference nor the simulation knows of it. `test/light.test.ts` holds the closed forms, the colours of each sky, the
exposure, the dome, the light from the lit land, the shadow map's box and the far land. The stage's land and road
are drawn at every distance (three.js leaves out what is not in the picture), the scenery to 2.5 km. The fog's terms
and the sky are in high precision: a medium float holds neither 20 km nor an extinction of 1e-5 per metre nor a sun
0.0005 rad across. Checked in headless Chrome by eye on every world and under a dome on the Moon, Mars and Titan,
with both cameras (`?camera=bonnet`); not checked: the frame rate on a real graphics card with the far land, 2.5 km
of scenery and the shadow pass. Not physical yet: shadows past about 180 m ahead, and of the far land and the sky's
ridges; the sun stands at 51° on every world by day (on Earth there are a low sun and night as well: see the plan's
step 8); the far land (`far-land.ts`) has no craters; the textures' colours are taken as reflectances as they are;
the sky's light is not occluded (under the car, in the wheel arches, among the trees: no ambient occlusion); the
Moon's regolith is drawn as Lambertian, where it scatters light back toward the sun (brighter around the shadow of
one's own head, and no darker at a grazing view); the lamps (the brake lights, the dome's lamps on Titan) are as
bright under every world's exposure, where a lamp of a fixed luminance would stand out more in a dim light; the
gloss mirrors the sky without the haze near the sun, and does not know what hides the sky from it.

## Conditions: rain, fog, night, a low sun, dust

(8) Conditions: done, on 2026-12-08, additive. Rain, fog, night with lamps and a low sun on Earth; dust that falls
as a thrown stone where there is no air and hangs where there is. The Moon's black shade and Titan's haze were in
the light already (see Light). the weather and the hour are `Environment.conditions` (`inConditions` in
`environment.ts`, which gives the world a new id, `earth-rain-night`, so that a best time in the rain is its own; a
clear day is the world itself), offered on Earth's open courses only and no rain on snow (`notOffered`; since the
bullet "Cold and the hours" below, the hours are every world's that turns, and only the weather is Earth's). Rain
wets the road: each zone grips its wet share (`WET` in `stage.ts`: tarmac 0.65, gravel and grass 0.81, from the
table of average adhesion in Wong's Theory of Ground Vehicles as a reproduction gives it, asphalt 0.5 to 0.6 wet
against 0.8 to 0.9 dry and an earth road 0.55 against 0.68; gravel has no wet value there, so it takes the earth
road's, chosen), fixed at `makeCar` (`car.wet`, and the tyre's grip); ice and mud keep their own grip, a damp shade
takes no more than the rain has (the lower of the two), and the pace counts on the wet grip. Not in: water that
cools the tyres, puddles and aquaplaning, a wet road's rolling resistance, rain's air. `tools/drive.ts --weather
rain --hour night`. Measured on Earth: dry, every race is as at step 7 (and on the other worlds); in the rain, the
autopilot at 0.9 finishes every course with no reset and no damage at the same share of a slower pace, and the
driver with keys has fewer resets on north-cut (the four-wheel-drive car 0 where it had 6, the rear-wheel-drive car
0 where it had 5); in fog at night every race is as on a clear day (they change only the picture).
`test/conditions.test.ts` holds it. The light (`lightIn` in `light.ts`; a clear day is `lightAt` with the sun at
51°, to the last bit): rain is an overcast, a layer of droplets of optical depth 30 in the same two-stream column as
the air (thick stratiform clouds are 10 to 100: chosen; droplets taken as grey, absorbing nothing, with an asymmetry
of 0.85, quoted from memory), which takes the beam and leaves an even sky with about a quarter of a clear day's
light, and a haze of 3 km of visibility (moderate rain: chosen); fog a layer of 100 m with a visibility of 150 m
(chosen), whose extinction is Koschmieder's, ln(1/0.02) / V, and whose optical depth is that times its depth; a low
sun stands at 7° where the day's sun stands (chosen: a winter morning), redder by Beer-Lambert, and its shadow map
is as deep as it takes to reach 800 m above the car toward the sun, its texels stretched on level ground by 1 / sin
of its height; night is the full moon at 40° (chosen), 0.1 lux on a level surface (a full moon gives about 0.05 to
0.3: quoted from memory), at an exposure where 20 lux is white (`NIGHT_WHITE_LUX`, chosen: an eye adapted to the
road in the lamps' light), so moonlit land is 0.005 of white. The car's lamps at night: two beams of 215,000 cd
each, 430,000 cd together, the most that UN ECE Regulation 48 lets a car's main-beam headlamps give at once
(Revision 7, 2013, paragraph 6.1.9.1, read in the text: 430,000 cd, a reference value of 100), each a Gaussian of 7°
across and 1.7° up and down, aimed 0.5° down, 0.65 m up and 0.6 m to each side (all chosen; with 2.5° and 1° down
the road 10 m ahead took four times white), lit per pixel by the inverse square and the cosine through the haze
(`lampLux`, which the shader does again); no lamp casts a shadow, and the light that fog and rain scatter back from
the lamps is not drawn. In the rain what faces up is wet: a third darker and under water's gloss (2% square on,
roughness 0.25: chosen), and the rain falls as streaks around the eye (`src/render/rain.ts`: 2500 drops of 2 mm at
6.5 m/s, Gunn & Kinzer 1949 as quoted from memory (their table was not found), each the streak of its speed against
the eye in 1/40 s, chosen), as bright as the sky and lit in the lamps' beams. The panel has a weather row and an
hour row (`?weather=rain&hour=night`), each choice that is not offered shown with its reason; `npm run smoke` checks
that the Moon offers neither (in the menu since the plan's menu). `test/conditions-light.test.ts` holds
Koschmieder's 2%, the even sky, an overcast's share of the light (0.1 to 0.35), the low sun's colour by Beer-Lambert
(to 1e-9), the moonlight and the lamps' lux, the lamp's beam, and the rain's fall and streaks. A storm of dust, as
the user asked on 2026-12-08 ("world-appropriate dust", as simple as a filter; then, the same day, less red, as the
storm's own pictures have it): a weather, `dust`, of Mars, at every hour and on every surface; not on the Moon (no
air), Earth (its storms rise from deserts and dry fields), Titan (see below) or LHS 1140 b (snow and ice), nor on a
world of the driver's own or under a dome (`notOffered`). It is the light only, as fog is: `Place.storm` in
`light.ts` is the dust that the storm adds to the air, mixed into the air's column by channel (`LightOptions.dust`)
with its own haze at the ground. The numbers are the global storm of 2018 as Curiosity had it (Guzewich et al. 2019,
read in NASA's copy): an optical depth of 8.5 at its peak, on sol 2085, and a visibility of 2.7 km on sol 2094 (the
paper's least: "the distance to the farthest discernable object"), taken together as the storm at its worst, which
puts the storm's dust over 5.6 km. What the storm's dust absorbs in the green and the blue is fitted to the paper's
Figure 2 (albedos 0.92 and 0.87, against the clear day's 0.797 and 0.69; the red keeps 0.975; fitted again after the
light that gets down was mended, see below: the first fit, through the old formula, was 0.89 and 0.81): the figure's
pixels, taken as sRGB, have the sky near the horizon 1.48 parts red to one of green on sol 2075 and 3.26 on sol
2085, and the model with the clear day's albedos gives 1.47 for the first (which speaks for the sRGB and for the
clear day's numbers) but 13.7 for the second, a red that the figure does not show; fitted, 3.1. The light on level
ground is then 3.3 parts red to one of green, an orange brown, and the blue falls by 95.5%, less than the 97% that
the paper has for the ultraviolet, as it should. The fit is to the peak alone, and the figure's other sols say how
far it goes: at optical depths of 1.4 to 2.1 the clear day's albedos are nearer to them than the storm's (though too
red with a low sun: 1.62 times on sol 2151 where the figure has 1.31) and the storm's dust reddens too little, and
at 5.4 (sol 2108) the storm's dust reddens the horizon 1.5 times where the figure has 1.7. One albedo does not fit
every panel in this model: either the dust absorbed less for its optical depth the thicker the storm was, or the
panels were not all processed alike (the red is 238 to 246 of 255 in every one, so each was scaled to its own
brightest), or they are not sRGB. NASA's pair of pictures of the Duluth rock (PIA22330, sol 2084) is redder than the
figure, by 4.4 times against the green where the figure has 2.2; its exposure was nine times longer, and Mastcam's
M. Malin is quoted that this distorted its colour (as a search's summary gives it), so the figure was taken. The
sun's disc and its shadows go, the sky is even, the land fades into it, and the exposure adapts, so the picture is
not darker. With a low sun the storm's light is the day's, a little redder (4.0 parts red to one of green): until
the light that gets down was mended, the same day, as the user asked, it was red alone (green a millionth of the
red; see Light, `beamThrough`). Titan has storms of dust too (Rodriguez et al. 2018, read in the authors' copy), but
thin ones: an optical depth of about 0.5 with tops at 10 to 14 km, under a haze of 8, which would not show from the
road, so it is struck there with that reason (a first version had chosen a visibility of 3 km for it, an optical
depth of 13: wrong by a factor of 26). Not in: the wind (the air stands still, so nothing blows across the road and
the car is not pushed), the dust that the storm would lay on the car and the road, the colder day and warmer night
under a storm (the paper: the day's range of the air's temperature fell from about 70 K to about 30 K), motes around
the eye (grains of some µm cannot be seen one by one), the lamps' light scattered back from the dust. The driving is
a clear day's (`test/conditions.test.ts`), and a best time in a storm is its own (`mars-dust`).
`test/conditions-light.test.ts` holds the optical depth, the 2% at the visibility, the beam by Beer-Lambert, the
even sky, the figure's reddening of the horizon (to 5%), that the blue falls by less than the ultraviolet did, and
that a low sun's light under the storm is not red alone. Checked in headless Chrome by eye: north-cut on Mars in a
storm by day, at the start and 2.5 km along (an orange-brown sky and land, the far hills fading into it), with a low
sun (the same orange brown, darker toward the ground), and at night (the lamps' pool in a black land, as on a clear
night there). Checked in headless Chrome by eye: rain on north-cut, fog on ridge-road, a low sun on north-cut and
col-descent, night on north-cut, rain at night on ridge-road. The dust and the stones that the wheels throw
(`src/render/dust.ts`, for the picture only: nothing goes back into the simulation, it has a random stream of its
own, and it stands still while the race is paused): how much, by AP-42's equation for publicly accessible unpaved
roads (US EPA, AP-42 section 13.2.2, November 2006, equation 1b; PM-30's constants from its table 13.2.2-2, k 6.0 lb
per vehicle mile, a 1, c 0.3, d 0.3, at its default moisture of 0.5%, read from the PDF; the equation itself is an
image there, and its form is the one that its text names the variables of), with a silt of 20% (chosen within the
1.8 to 35% the equation was made on: at 10% a puff by the wheel took out an eighth of the light and could hardly be
seen against the road); its 16 to 88 km/h are carried on above; a tread that slides throws more, by the distance it
moves over the ground (chosen); the same mass on every world, of the ground's own grains (an assumption); none on
tarmac, on grass or in the rain. Each grain falls under the world's gravity less the air's buoyancy, and the air
drags it by Stokes's law with Cunningham's correction for a thin gas (Davies's constants, quoted from memory; the
mean free path from the gas's viscosity, molar mass and temperature) and Schiller and Naumann's for its Reynolds
number, in a step that is exact for that drag: with no air a thrown stone's parabola, in air a fine grain stops
within milliseconds and falls at its settling speed (on Earth 8 mm/s for 10 µm), so dust hangs. The air behind the
car moves: its wake carries the dust after the car and lifts it, and its eddies spread a cloud (0.3 of the car's
speed over 0.6 s, 0.8 m/s up over 1.5 s, 0.3 m²/s: all chosen). A cloud is drawn as puffs, one for each 2 m that a
wheel's tread moves, each a Gaussian of grains of one size, 0.6 m at first, whose optical depth through its middle
is 3 m / (ρ d 2π σ²); in vacuum a puff spreads by its grains' own speeds and lands as stones do. The grains (chosen
within what is known): a road's silt of 10 µm of quartz, pale; snow's crystals of 100 µm of ice; the Moon's regolith
at 3100 kg/m³; Mars's dust of 3 µm (about its airborne dust) and its frost of carbon dioxide; Titan's organic sand
at 1200 kg/m³; a dome's basalt dust; stones of 4 mm from a tread that slides. The gases' viscosities are those of
`src/audio/air.ts` (the layers keep them apart). What it does, in Node (`node` with `raiseDust` and `stepDust`
behind the autopilot on north-cut): on Earth a cloud that rises up to 7 m and that a puff by the wheel takes 0.2 to
0.45 of the light through, hanging for up to 40 s (`PUFF_LIFE`) as it spreads; on the Moon puffs that fly up and
land; on Mars, where Cunningham's correction makes its 3 µm dust fall four and a half times as fast as Stokes alone
would, and on Titan, dust that hangs. What is seen: from the chase camera on Earth hardly any of it. The camera
rides in the trail, 5 m behind the car, and sees only the last few metres of it; a puff around the eye is not drawn
(its quad is behind the eye), and the haze that the eye sits in is not in the picture. A whole trail, seen from the
side, has not been seen. 3000 puffs and 400 stones take 0.7 ms a frame in Node (`groundAt` with no hint looks in the
stage's hash, not along the road). `test/dust.test.ts` holds the parabola (to 1e-5), the settling speed against the
drag's balance (to 1e-4) on Earth, Mars and Titan, Earth's mean free path (0.066 µm, Hinds, quoted from memory; to
5%) and Mars's correction, AP-42's rate and the puffs' spread, and that the wheels raise dust on dry loose ground
and none on tarmac or in the rain. Looked at in headless Chrome on Earth, the Moon, Mars and Titan, in the first 30
s of a stage (headless Chrome drives slowly): faint puffs behind the wheels on Earth and Titan, a few stones on the
Moon.

## Land

Land, as the user asked on 2026-12-07 ("we don't have Earth's nature on other planets, unless it is in a dome or
pressure vessel"). `src/sim/land.ts`: each `Environment` has a `land` (`EARTH_LAND`, `MOON_LAND`, `MARS_LAND`,
`TITAN_LAND`; `underDome` keeps the land outside) that says whether plants grow on it, whether snow can lie on it,
what a course on it is on, and its boulders, stones and craters. `generateStage(def, land)` builds the course on it
(Earth's land is the default, and with it the stage is the reference's to the last bit; under a dome the floor is
`DOME_FLOOR`, planted, whatever the world). Where nothing grows (`bareLand` in `world.ts`): no trees, brush, ferns
or grass; boulders strewn over the land (a boulder of half a metre or more within 45 m of the road stops a car, as
on Earth), stones and cobbles near the road and along its verges, drawn with a 20-face model in place of the ferns
and the grass (the instance kinds `fern` and `tuft` are what lies on the ground near the road, whatever it is), the
rock banks inside corners as on Earth, and rock with no moss. The Moon has small craters at equilibrium (about
10^-1.1 D^-2 a square metre at least D across: Gault's D^-2, the coefficient as later work quotes it, not checked
against the paper), from 12 to 60 m across, most of them worn shallow, none within 10 to 28 m of the road (it was
built on levelled land), fading out from 125 to 165 m, before the land meets the far land; Mars has 8% of them (worn
down by the wind) and 2.5 times the boulders (both guesses); Titan none, few boulders and many rounded cobbles of
water ice, 2 to 20 cm across, on dark sand, as Huygens saw. Snow lies only where it can: Mars keeps frost-line as
frost (its seasonal caps are carbon dioxide frost up to a metre deep); on the Moon (ice sublimates in sunlight) and
Titan (water ice is its rock) frost-line is laid on the loose ground, with the same road, and drives on gravel's
tyres and setup. A course on gravel is called by the world's loose ground (regolith, dust, sand); tarmac stays
tarmac. Off the road the ground is the loose ground, not grass (`groundOf` in `stage.ts`); on the Moon, Mars and
Titan it is the world's soil, which sets the grip, the sinkage and the resistance to rolling (see the plan's step
6), with grass's roughness (an assumption). Drawn with the world's textures (`LAND_THEMES` in `theme.ts`: a road
graded from the ground, its verge, its ground and its rock: grey regolith and basalt on the Moon, ochre dust and
dark basalt on Mars, dark sand and pale ice on Titan), which are about what the light model takes the ground to
reflect (`PLACES` in `light.ts`). The best times' keys went to v2, as the courses on the other worlds and the brakes
(`f3d7396`) changed. On bare land a level surface sees lit land in 2% of its sky (`SURROUND_BARE` in `light.ts`,
against 10% among trees: an assumption), so a shade on the Moon is nearly black. `test/land.test.ts` holds it; on
the bare land of the Moon, Mars, Titan and LHS 1140 b (`test/land-drive-*.test.ts`, a file for each world, so that
the races run at once) the autopilot at 0.9 drives every stage in the electric car with no reset and no damage, in
1.08 to 1.2 times the pace. Checked in headless Chrome by eye on the Moon, Mars (dust and frost) and Titan, with
both cameras. Not done: the far land's craters; dunes only beside the dune corridor (see the plan's step 12). The
dust that a car raises: see the plan's step 8.

## Sound

Sound (`src/audio/`), as the user asked on 2026-12-07: made with WebAudio alone, with no files. The listener is the
driver in the seat, with air at Earth's pressure around the head (a cabin or a helmet). A source reaches the driver
two ways, each with its own gain. Through the car (structure-borne, low-passed at 700 Hz) whatever the air outside:
the engine and the motors on their mounts, the tyres' scrub and grit, the road's rumble, the blows. Through the air
outside over `AIR_PATH` (2 m): the engine, the motors, the turbo, the squeal, the tyres' roar, the wind. That way is
as loud as √(ρc) against Earth's open air, and shaped by how the gas absorbs over the 2 m (a high shelf for its
relaxations below 5 kHz, a low-pass where the loss is 3 dB). In vacuum nothing comes through the air. The co-driver
is on the intercom and heard on every world. `airOf` knows the gas by its share of oxygen (Earth's air, under a dome
too), then by the world. Earth's air is by ISO 9613-1 at 20 °C and 50% humidity. The CO₂ of Mars has one relaxation
at 240 Hz with a plateau of 0.2 Np/m; with the classical absorption, it falls within the three bands that
Perseverance measured (Maurice et al. 2022). The nitrogen of Titan has none, nor that of LHS 1140 b (NIST's
properties at 1 bar and 250 K). The speed of sound is each gas's measured one (343 m/s at 293.15 K, 240 at 235 K,
194 at 94 K), scaled by √(T/T₀) to `env.temperature`. Against Earth's open air: Mars −19.2 dB, losing above 10.7
kHz; Titan +4.1 dB; LHS 1140 b +0.28 dB; a dome +0.04 dB. The engine fires at rpm/60 × cylinders/2 (`CYLINDERS` in
`voices.ts`), and is silent where `engineRuns` is false. The electric car's motors whine at the motor's rpm/60 ×
pole pairs (4, chosen), with an 8 kHz inverter (chosen). Their current mirrors `motorTorque` (drive, regeneration, a
hot motor held back): when that changes, `motorVoice` in `mix.ts` changes with it. The ground is the car's
(`car.ground`), so a course on another world sounds of its own ground. The wind goes with ρU³/c. The page hands
`sound.update` the race's events of each frame; the sound never reads or empties `race.events`. A frame's hits are
one blow of the body and one of the ground. Its calls are said as one. A call that waits behind another when a new
one comes is dropped, with the one being said (`speechSynthesis.pending`). The sound starts on the first key, click
or gamepad button (a browser may not count a gamepad's button as the player's action: then it starts on the next key
or click). `test/audio.test.ts` holds this. Checked in headless Chrome by offline renders and by `npm run smoke`
with the sound wired in; nobody has listened to it. Not made: overrun crackle, a countdown sound, Doppler.
