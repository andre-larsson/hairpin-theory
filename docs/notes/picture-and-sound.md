# The picture and the sound

The light of each world, the weather and the hours, the dust, the land of each world as it is drawn and built, and
the sound.

## Light

Light, as the user asked on 2026-12-07 ("make sure lighting is physically realistic"). `src/render/light.ts` makes it
for each world (`PLACES`: the distance from the sun, the radius, the air, what the ground reflects) and
`lightAt(place, sunDir, { snow, dome })` gives the shaders their numbers, in three channels that stand for 650, 550
and 450 nm. The sunlight is 1361 W/m² over the square of the distance in AU; its beam loses exp(−τ/μ) in the air
(Beer-Lambert); the light of the sky is what the air lets down besides the beam (`beamThrough`: Meador & Weaver's
two-stream for a beam, with Eddington's coefficients and the delta scaling of Joseph, Wiscombe & Weinman, written from
memory and held by `test/light.test.ts` to a Monte Carlo count of photons through such a layer: counted with 400,000
photons a case, with the sun 51° up it is within 3% where a twentieth or more gets through and within 5% where less
does, with the sun 30° up within 8%, and with the sun 7° up it lets 2 to 21% too much through; the test counts 40,000
and allows 7%, 20% and 30%), with the light that goes between the ground and the sky again and again (the two-stream
for light from a hemisphere, Meador & Weaver's hemispheric mean). Until 2026-12-08 what got down was that hemispheric
two-stream at a slant depth, τ / 2μ, which follows the slant all the way to the ground: against the photons it let
through 1.7 times too much of the storm's green with the sun 51° up, and a fifty-thousandth of what gets through with
the sun 7° up (a hundredth in the red). On Titan by day the green on level ground is 0.40 of the red and the blue
0.04, and 11% of the green light gets down, against Tomasko's 10% of all sunlight. The sky's radiance is brighter at
the horizon by the air mass of a grazing path (Chapman); the haze near the sun is Henyey-Greenstein's forward peak;
what is far keeps exp(−βd) of its light and takes the horizon's colour for the rest, with β = τ/H at the ground; the
land falls away by d²/2R. The air: Earth's molecules (Hansen & Travis's Rayleigh optical depth) and a continental
aerosol (τ 0.19 at 500 nm, Ångström 1.07); Mars's dust, τ 0.6, the single-scattering albedo 0.975 in red, 0.797 in
green and 0.69 in blue (the dust absorbs blue, so the sky is butterscotch) and asymmetry 0.673; Titan's haze, τ 8 at
550 nm, about 6 in red and 11 in blue, so the sun is a faint red disc and all the light comes from an orange sky; the
Moon has none, so its sky is black and its shade is lit only by the ground. The sources and the assumptions are in
comments in `light.ts`; the asymmetry of Earth's aerosol, Titan's albedo in blue and green and its asymmetry, and the
albedo of each ground are assumptions. The exposure puts a white level surface in full light at 1.0 (Titan's noon is
about a thousandth of Earth's), or its brightest channel where that is more. Under a dome the light is the world's,
through clear glass, in clean air (until 2026-12-14 frosted panels spread it, and lamps lit Titan's: `stages.md`,
Courses under a dome). The shaders (`gl.ts`) add light in linear values (sRGB
decoded as a 2.2 power, encoded at the end), light a surface from the sky above and the ground below by the share of
each it faces (for each vertex: it is linear in the normal), and by the sun for each pixel. The car's paint and
windows have a gloss (`brdf.ts`, which the shader computes again for each pixel and the tests hold): a dielectric of n
= 1.5 (Fresnel's 4% square on, Schlick's approximation, within 0.02 of Fresnel's equations up to 70°), smooth
(roughness 0.15, an assumption), with GGX's microfacets and Smith's shadowing; it glints with the sun's beam (as
bright as the beam is: far brighter than white on Earth, the Moon and Mars, faint and red on Titan, none under a dome)
and mirrors the sky as the sky's shader draws it, or the ground below the horizon, by Karis's fit of the share that
the lobe sends back (within 0.07 of the integral down to a glance of n·v = 0.2; at n·v = 0.1 it overstates the mirror
by up to 0.17); the paint under it gets what it lets through. So the paint mirrors a black sky on the Moon and a
butterscotch one on Mars. Every other surface is Lambertian. A level surface sees lit land, trees and slopes in a
share of its sky (`SURROUND`, 0.1, an assumption: an edge all around at 18° up), and that is all the light in a shade
on the Moon. The sun casts shadows: `view.ts` draws a depth map from the sun each frame (2048 texels over 220 m, 70 m
ahead of the eye, its middle snapped to the texels by `shadow-box.ts`; past its edge the shadows fade out) with the
world's own vertex shader, so that the trees sway and the land bends in it as in the picture, and the alpha cuts the
same holes; the picture reads it with the hardware's comparison in four taps, and shadows the sun's beam and glint
only. Where the sun is too faint to cast a shadow (Titan, under a dome) the pass is not drawn; the map is cleared once
when the view starts, because a shadow sampler bound to a texture that was never made fails every draw (`npm run
smoke` now fails on the graphics card's errors, and caught this). The car's soft shadow is the sky that it hides, as
dark as the sky's share of the light (none on the Moon). The sky, the soft shadow and the lamps are on
`NO_SHADOW_LAYER`. Clouds are drawn only on Earth. Clear air shows kilometres of land, so the land far from the road
is drawn for the picture only (`far-land.ts`: cells of 50 m to 6 km past the stage, under the stage's land where they
meet), the camera sees 20 km and the scenery is drawn to 2.5 km; neither the reference nor the simulation knows of it.
`test/light.test.ts` holds the closed forms, the colours of each sky, the exposure, the dome, the light from the lit
land, the shadow map's box and the far land. The stage's land and road are drawn at every distance (three.js leaves
out what is not in the picture), the scenery to 2.5 km. The fog's terms and the sky are in high precision: a medium
float holds neither 20 km nor an extinction of 1e-5 per metre nor a sun 0.0005 rad across. Checked in headless Chrome
by eye on every world and under a dome on the Moon, Mars and Titan, with both cameras (`?camera=bonnet`). The user
found the frame rate smooth on an RTX 4090 (2026-12-09, `docs/PLAN.md`); not checked: a weak graphics card. Not
physical yet:
shadows past about 180 m ahead, and of the far land and the sky's ridges; the sun stands at 51° on every world by day
(a low sun and night as well on every world that turns: see the plan's step 8 and Cold and the hours in `driving.md`);
the far land (`far-land.ts`) has no craters; the textures' colours are taken as reflectances as they are; the sky's
light is not occluded (under the car, in the wheel arches, among the trees: no ambient occlusion); the Moon's regolith
is drawn as Lambertian, where it scatters light back toward the sun (brighter around the shadow of one's own head, and
no darker at a grazing view); the lamps (the brake lights, the dome's lamps on Titan) are as bright under every
world's exposure, where a lamp of a fixed luminance would stand out more in a dim light; the gloss mirrors the sky
without the haze near the sun, and does not know what hides the sky from it.

### The colour of the light, as an eye adapts to it (2026-12-15)

The user asked on 2026-12-07 and chose on 2026-12-14 (`docs/PLAN.md`, BD): the exposure adapts to the light's
brightness and not to its colour, so Titan's noon is orange and snow under LHS 1140 b's star tan; an eye adapts to
the colour too. So the page has a setting, Eye adaptation, on the Options screen under Picture: None (as the
picture was), Partial, Full and Over time. The light's numbers stay as they are (`light.ts`, which gives `white`: a
white level surface in full light, in the exposure; at night the lamps', which is white). The adaptation is the last
step, where the picture is made (`adapt.ts`): von Kries's law, a gain on each of CAT02's cone responses (CIE
159:2004, the CIECAM02 model; Rec. 709 to XYZ and XYZ to CAT02 written from memory), which sends the light's white
to a grey of its luminance, by a degree D as CIECAM02 mixes its degree of adaptation, and then exposed again as
`light.ts` exposes, so that fully adapted the white is 1.0 in every channel. Every shader that puts out a colour
multiplies it by that matrix before it encodes it (`gl.ts`: `uAdapt`; the world, the sky, the rain, the dust, the
glass's added light and the drops); at None it is the identity, so the picture is as before.

- The setting was first named Colour of the light and started as None. The user renamed it on 2026-12-15, as Full of
  that name took the colour out, and made Over time the default. Every setting is kept when one changes, so a None
  kept before that is not read (`prefs.ts`: `VERSION` 3); one chosen since is. The film gives no setting and stays at
  None. `tools/pictures.mjs` took its pictures with the page's default, so ones taken again came out partly adapted;
  those in `src/pictures/` were from before. Since 2026-12-17 the menu has no pictures, and a portal's (`view.ts`:
  `portalPicture`) is drawn at None and adapted where it is seen.
- Partial is half the way (D = 0.5, chosen). Titan's noon white is [1.00, 0.40, 0.04] at None, [1.00, 0.60, 0.36]
  at Partial and white at Full; LHS 1140 b's [1.00, 0.56, 0.24] goes to [1.00, 0.73, 0.53]; Mars at noon [1.00,
  0.85, 0.78] to [1.00, 0.92, 0.88]; in Mars's dust storm [1.00, 0.30, 0.14]. Earth's noon, [1.00, 0.97, 0.89] at
  None, is white at Full too: the eye takes Earth's daylight as white as well.
- Over time: from the stage's first frame, the degree is 1 − 0.8 × 2^(−t / 20 s): a fifth at once, then the slow part
  with a half-life of about 20 s (Rinner and Gegenfurtner 2000, Vision Research 40, read in a search's summary), so
  90% after a minute (Fairchild and Reniff 1995, J. Opt. Soc. Am. A 12, 824, the same). The split of 0.2 and 0.8 is
  chosen to fit the two. It goes by the frames' seconds, so it stops while the picture does.
- At Full the blue of Titan's light is multiplied by about ten, so its sky is grey and near white, and a colour that
  was dark in blue may show its noise; a colour past 1.0 is cut there, as all are.
- `test/adapt.test.ts`: at D = 0 the identity to the last bit, a grey light left as it is, the white white at Full on
  every world and in every weather, each cone's gain alone (von Kries) and the mean of none and all at Partial, with
  the white exposed again; the time course; and every fragment shader in `gl.ts` that encodes a colour multiplies by
  `uAdapt`. With the shader of the world leaving it out, or the exposure again left out, a test failed.
- Seen in headless Chrome on 2026-12-15 (1280x720, the chase camera at the start, the setting changed from the pause's
  Options): Titan's RIDGE ROAD at None orange, at Partial peach with the car's teal paint showing, at Full a white sky,
  grey-brown land and a grey road; LHS 1140 b's first course at None tan snow under a grey sky, at Full white snow
  under a blue one. The brake lamps' red, which has some blue in it, turns pink at Full on Titan, where the blue is
  multiplied by ten. Not seen: Over time in play, a replay, the cockpit's glass, rain and drops, night.
- Not done: an eye that adapts back when the light changes within a stage (it does not: the light is set as the stage
  is shown), and adaptation to the lamps' colour (they are white).

## No picture when nothing moves

Since 2026-12-11 (`docs/PLAN.md`, A: paused or in the background, the page kept a processor busy). The frame drew the
whole scene at the display's rate while nothing moved. Now a picture that would come out as the last did is not drawn
again (`draw` in `src/main.ts`: paused, behind a screen over a run, a replay that is stopped), and behind the menu the
camera stops going round the car while the window is not the one in use. The parked car after the result stands
still, and a replay that plays stops, while the window is not the one in use (`leave`, `away`). The audio is
suspended while paused (`state` in `src/audio/sound.ts`). The smoke counts the pictures drawn while paused
(`window.hairpin.draws()`): none in 0.6 s. Measured in headless Chrome, which draws in software on every core, over
20 s (`tools/shot.mjs --busy`): driving, 979% of a processor; paused before the change, 989%; paused after, 15%; the
menu with the window in use, 989%, and not in use, 15%. Not measured: the user's Chrome with a graphics card, and the
page hidden after the result (not reached in headless Chrome in the time given).

## Conditions: rain, fog, night, a low sun, dust

Rain, fog, night with lamps and a low sun on Earth; dust that falls as a thrown stone where there is no air and hangs
where there is. The weather and the hour are `Environment.conditions` (`inConditions` in `environment.ts`, which gives
the world a new id, `earth-rain-night`, so that a best time in the rain is its own; a clear day is the world itself),
offered on Earth's open courses only and no rain on snow (`notOffered`; since "Cold and the hours" (`driving.md`), the
hours are every world's that turns, and only the weather is Earth's). Rain wets the road: each zone grips its wet
share (`WET` in `stage.ts`: tarmac 0.65, gravel and grass 0.81, from the table of average adhesion in Wong's Theory of
Ground Vehicles as a reproduction gives it, asphalt 0.5 to 0.6 wet against 0.8 to 0.9 dry and an earth road 0.55
against 0.68; gravel has no wet value there, so it takes the earth road's, chosen), fixed at `makeCar` (`car.wet`, and
the tyre's grip); ice and mud keep their own grip, a damp shade takes no more than the rain has (the lower of the
two), and the pace counts on the wet grip. Not in: water that cools the tyres, puddles and aquaplaning, a wet road's
rolling resistance, rain's air. `tools/drive.ts --weather rain --hour night`. Measured on Earth: in the rain, the
autopilot at 0.9 finishes every course with no reset and no damage at the same share of a slower pace, and the driver
with keys has fewer resets on north-cut (the four-wheel-drive car 0 where it had 6, the rear-wheel-drive car 0 where
it had 5); in fog at night every race is as on a clear day (they change only the picture). `test/conditions.test.ts`
holds it. The light (`lightIn` in `light.ts`; a clear day is `lightAt` with the sun at 51°, to the last bit): rain is
an overcast, a layer of droplets of optical depth 30 in the same two-stream column as the air (thick stratiform clouds
are 10 to 100: chosen; droplets taken as grey, absorbing nothing, with an asymmetry of 0.85, quoted from memory),
which takes the beam and leaves an even sky with about a quarter of a clear day's light, and a haze of 3 km of
visibility (moderate rain: chosen); fog a layer of 100 m with a visibility of 150 m (chosen), whose extinction is
Koschmieder's, ln(1/0.02) / V, and whose optical depth is that times its depth; a low sun stands at 7° where the day's
sun stands (chosen: a winter morning), redder by Beer-Lambert, and its shadow map is as deep as it takes to reach 800
m above the car toward the sun, its texels stretched on level ground by 1 / sin of its height; night is the full moon
at 40° (chosen), 0.1 lux on a level surface (a full moon gives about 0.05 to 0.3: quoted from memory), at an exposure
where 20 lux is white (`NIGHT_WHITE_LUX`, chosen: an eye adapted to the road in the lamps' light), so moonlit land is
0.005 of white. The car's lamps at night: two beams of 215,000 cd each, 430,000 cd together, the most that UN ECE
Regulation 48 lets a car's main-beam headlamps give at once (Revision 7, 2013, paragraph 6.1.9.1, read in the text:
430,000 cd, a reference value of 100), each a Gaussian of 7° across and 1.7° up and down, aimed 0.5° down, 0.65 m up
and 0.6 m to each side (all chosen; with 2.5° and 1° down the road 10 m ahead took four times white), lit per pixel by
the inverse square and the cosine through the haze (`lampLux`, which the shader does again); no lamp casts a shadow,
and the light that fog and rain scatter back from the lamps is not drawn. In the rain what faces up is wet: a third
darker and with water's gloss (2% square on), smooth as a film on a road (roughness 0.25) and rough on the ground and
all else (0.6), each as far as the surface is wet (`WET` in `brdf.ts`, all chosen but the 2%; see Wet ground, below),
and the rain falls as streaks around the eye
(`src/render/rain.ts`: 2500 drops of 2 mm at 6.5 m/s, Gunn & Kinzer 1949 as quoted from memory (their table was not
found), each the streak of its speed against the eye in 1/40 s, chosen), as bright as the sky and lit in the lamps'
beams. The menu has a weather row and an hour row (`?weather=rain&hour=night`), each choice that is not offered shown
with its reason. `test/conditions-light.test.ts` holds Koschmieder's 2%, the even sky, an overcast's share of the
light (0.1 to 0.35), the low sun's colour by Beer-Lambert (to 1e-9), the moonlight and the lamps' lux, the lamp's
beam, and the rain's fall and streaks. A storm of dust, as the user asked on 2026-12-08 ("world-appropriate dust", as
simple as a filter; then, the same day, less red, as the storm's own pictures have it): a weather, `dust`, of Mars, at
every hour and on every surface; not on the Moon (no air), Earth (its storms rise from deserts and dry fields), Titan
(see below) or LHS 1140 b (snow and ice), nor on a world of the driver's own or under a dome (`notOffered`). It is the
light only, as fog is: `Place.storm` in `light.ts` is the dust that the storm adds to the air, mixed into the air's
column by channel (`LightOptions.dust`) with its own haze at the ground. The numbers are the global storm of 2018 as
Curiosity had it (Guzewich et al. 2019, read in NASA's copy): an optical depth of 8.5 at its peak, on sol 2085, and a
visibility of 2.7 km on sol 2094 (the paper's least: "the distance to the farthest discernable object"), taken
together as the storm at its worst, which puts the storm's dust over 5.6 km. What the storm's dust absorbs in the
green and the blue is fitted to the paper's Figure 2 (albedos 0.92 and 0.87, against the clear day's 0.797 and 0.69;
the red keeps 0.975): the figure's pixels, taken as sRGB, have the sky near the horizon 1.48 parts red to one of green
on sol 2075 and 3.26 on sol 2085, and the model with the clear day's albedos gives 1.47 for the first (which speaks
for the sRGB and for the clear day's numbers) but 13.7 for the second, a red that the figure does not show; fitted,
3.1. The light on level ground is then 3.3 parts red to one of green, an orange brown, and the blue falls by 95.5%,
less than the 97% that the paper has for the ultraviolet, as it should. The fit is to the peak alone, and the figure's
other sols say how far it goes: at optical depths of 1.4 to 2.1 the clear day's albedos are nearer to them than the
storm's (though too red with a low sun: 1.62 times on sol 2151 where the figure has 1.31) and the storm's dust reddens
too little, and at 5.4 (sol 2108) the storm's dust reddens the horizon 1.5 times where the figure has 1.7. One albedo
does not fit every panel in this model: either the dust absorbed less for its optical depth the thicker the storm was,
or the panels were not all processed alike (the red is 238 to 246 of 255 in every one, so each was scaled to its own
brightest), or they are not sRGB. NASA's pair of pictures of the Duluth rock (PIA22330, sol 2084) is redder than the
figure, by 4.4 times against the green where the figure has 2.2; its exposure was nine times longer, and Mastcam's M.
Malin is quoted that this distorted its colour (as a search's summary gives it), so the figure was taken. The sun's
disc and its shadows go, the sky is even, the land fades into it, and the exposure adapts, so the picture is not
darker. With a low sun the storm's light is the day's, a little redder (4.0 parts red to one of green). Titan has
storms of dust too (Rodriguez et al. 2018, read in the authors' copy), but thin ones: an optical depth of about 0.5
with tops at 10 to 14 km, under a haze of 8, which would not show from the road, so it is struck there with that
reason (a first version had chosen a visibility of 3 km for it, an optical depth of 13: wrong by a factor of 26). Not
in: the wind's push on the car (since 2026-12-22 the wind is in the picture: The wind in the picture, below), the dust that the
storm would lay on the car and the road, the colder day and warmer night under a storm (the paper: the day's range of
the air's temperature fell from about 70 K to about 30 K), motes around the eye (grains of some µm cannot be seen one
by one), the lamps' light scattered back from the dust. The driving is a clear day's (`test/conditions.test.ts`), and
a best time in a storm is its own (`mars-dust`). `test/conditions-light.test.ts` holds the optical depth, the 2% at
the visibility, the beam by Beer-Lambert, the even sky, the figure's reddening of the horizon (to 5%), that the blue
falls by less than the ultraviolet did, and that a low sun's light under the storm is not red alone. Checked in
headless Chrome by eye: north-cut on Mars in a storm by day, at the start and 2.5 km along (an orange-brown sky and
land, the far hills fading into it), with a low sun (the same orange brown, darker toward the ground), and at night
(the lamps' pool in a black land, as on a clear night there). Checked in headless Chrome by eye: rain on north-cut,
fog on ridge-road, a low sun on north-cut and col-descent, night on north-cut, rain at night on ridge-road. The dust
and the stones that the wheels throw (`src/render/dust.ts`, for the picture only: nothing goes back into the
simulation, it has a random stream of its own, and it stands still while the race is paused): how much, by AP-42's
equation for publicly accessible unpaved roads (US EPA, AP-42 section 13.2.2, November 2006, equation 1b; PM-30's
constants from its table 13.2.2-2, k 6.0 lb per vehicle mile, a 1, c 0.3, d 0.3, at its default moisture of 0.5%, read
from the PDF; the equation itself is an image there, and its form is the one that its text names the variables of),
with a silt of 20% (chosen within the 1.8 to 35% the equation was made on: at 10% a puff by the wheel took out an
eighth of the light and could hardly be seen against the road); its 16 to 88 km/h are carried on above; a tread that
slides throws more, by the distance it moves over the ground (chosen); the same mass on every world, of the ground's
own grains (an assumption); none on tarmac, on grass or in the rain. Each grain falls under the world's gravity less
the air's buoyancy, and the air drags it by Stokes's law with Cunningham's correction for a thin gas (Davies's
constants, quoted from memory; the mean free path from the gas's viscosity, molar mass and temperature) and Schiller
and Naumann's for its Reynolds number, in a step that is exact for that drag: with no air a thrown stone's parabola,
in air a fine grain stops within milliseconds and falls at its settling speed (on Earth 8 mm/s for 10 µm), so dust
hangs. The air behind the car moves: its wake carries the dust after the car and lifts it, and its eddies spread a
cloud (0.3 of the car's speed over 0.6 s, 0.8 m/s up over 1.5 s, 0.3 m²/s: all chosen). A cloud is drawn as puffs, one
for each 2 m that a wheel's tread moves, each a Gaussian of grains of one size, 0.6 m at first, whose optical depth
through its middle is 3 m / (ρ d 2π σ²); in vacuum a puff spreads by its grains' own speeds and lands as stones do.
The grains (chosen within what is known): a road's silt of 10 µm of quartz, pale; snow's crystals of 100 µm of ice;
the Moon's regolith at 3100 kg/m³; Mars's dust of 3 µm (about its airborne dust; 10 µm since 2026-12-22) and its frost of carbon dioxide;
Titan's organic sand at 1200 kg/m³; a dome's basalt dust; stones of 4 mm from a tread that slides. The gases'
viscosities are those of `src/audio/air.ts` (the layers keep them apart). What it does, in Node (`node` with
`raiseDust` and `stepDust` behind the autopilot on north-cut): on Earth a cloud that rises up to 7 m and that a puff
by the wheel takes 0.2 to 0.45 of the light through, hanging for up to 40 s (`PUFF_LIFE`) as it spreads; on the Moon
puffs that fly up and land; on Mars, where Cunningham's correction makes its 3 µm dust fall four and a half times as
fast as Stokes alone would, and on Titan, dust that hangs. What was seen until 2026-12-22 (since then see Dust that is seen, below): from the chase camera on Earth hardly any of
it. The camera rides in the trail, 5 m behind the car, and sees only the last few metres of it; a puff around the eye
is not drawn (its quad is behind the eye), and the haze that the eye sits in is not in the picture. A whole trail,
seen from the side, has not been seen. 3000 puffs and 400 stones take 0.7 ms a frame in Node (`groundAt` with no hint
looks in the stage's hash, not along the road). `test/dust.test.ts` holds the parabola (to 1e-5), the settling speed
against the drag's balance (to 1e-4) on Earth, Mars and Titan, Earth's mean free path (0.066 µm, Hinds, quoted from
memory; to 5%) and Mars's correction, AP-42's rate and the puffs' spread, and that the wheels raise dust on dry loose
ground and none on tarmac or in the rain. Looked at in headless Chrome on Earth, the Moon, Mars and Titan, in the
first 30 s of a stage (headless Chrome drives slowly): faint puffs behind the wheels on Earth and Titan, a few stones
on the Moon.

Spray in the rain, since 2026-12-12 (the playtest's P, "water splashes?"): in the rain the wheels throw water, not
dust, from any ground, tarmac too, and no stones (`SPRAY`, `sprayPerMetre` and `sprayOf` in `dust.ts`). A tyre meets a
film of water 1 mm deep over 0.2 m of its tread; of what it meets, a tenth at 90 km/h and over is thrown as a fine
spray, as the square of the speed under it; the larger drops fall at once and are not drawn. Its drops are of 100 µm
of water and fall at about 0.3 m/s, so the spray falls out of the air in seconds where dust hangs; pale, and a little
muddy on gravel. All chosen, for a heavy rain: at first 0.3 mm and a twentieth, as faint as a dry gravel road's dust,
and nothing was seen at 80 km/h; now a wheel's puff at 90 km/h takes out about seven times the light of a puff of that
dust. Seen in headless Chrome on 2026-12-12, behind the autopilot in the rain: on north-cut from behind on the right
at 74 km/h, a pale plume behind and around the rear wheels; on ridge-road from the chase camera at 62 km/h, a light
haze over the car's back, as the camera rides in the trail. Not seen: a whole trail from the side, night. Not done:
puddles and fords, which would slow the car (a change to the driving).

Dust out of a fan car's ducts, since 2026-12-16 (as the user asked, with the air its fans move: `driving.md`, the fan
car): the air that the fans draw in under the skirts, through the gap at some 100 m/s on Earth, takes the fine dust of
loose ground with it, and they blow it out of their ducts behind (`raiseFanDust`, `FAN_DUST`, `FAN_SWEEP`,
`FAN_PUFF`, `FAN_PUFF_SIZE` in `dust.ts`). 10 g of dust in each kg of air (chosen, as a guess: the gap's jet could
carry far more, and nothing was found to measure it by; at full speed the ducts then raise as much as the wheels do
rolling at 35 km/h), by the share of the wheels on loose ground; in the rain spray from any ground at the same share
(chosen). Only while new ground comes under the skirts: standing, they would soon sweep it clean, so it goes as the
car's speed up to 2 m/s (chosen). A puff every 0.1 s, out of each duct in turn, which starts as wide as the duct (σ 0.2
m, where a wheel's starts at 0.6) and goes out behind the car at the jet's speed (`fanJet`), into its wake, and from
there moves as every puff. At first a puff came out of each duct every 0.1 s: behind the autopilot on north-cut, with
`stepDust`, the puffs came to all 3000 (`MAX_PUFFS`) in 25 ticks of 90 s, and the ducts' dust was lost there; in turn,
the most at once is 2657 (2257 with no ducts), and with no puff free what the fans drew waits for the next. No grit: the air leaves the ducts at
5 m/s on Earth, and a stone of 4 mm falls through still air at 22 m/s by `dragTime` (on Titan the jet is 0.9 m/s and
the stone falls at 4.4), so it falls out of the air under the floor. Rival teams said the Brabham BT46B threw stones
and dust at the cars behind it, which Gordon Murray denied (Top Gear and others, as a search summarised them on
2026-12-16). It needs no new field in `Seen`: it reads the fans' speed (`fanSpin`, which the replay records), the
wheels' ground and the air of the view. On Mars the fans move 0.044 kg/s and the dust is nothing to see; on the Moon
there is none. What it does, in Node behind the autopilot on north-cut, 30 s on Earth: 663 g out of the ducts beside
2475 g from the wheels, a quarter as much again; slower than about 35 km/h the ducts raise more than the wheels
(26 g/s against AP-42's rate times the speed).
`test/dust.test.ts` holds the mass to FAN_DUST of the air the fans move, at speed, at half FAN_SWEEP, standing, at half
their speed and stopped, and kept while no puff is free; the puffs, one each 0.1 s from each duct in turn, starting in
it and going out behind at the jet's speed; none
from dry tarmac but spray in the rain, none with no air, in the air or from a car with no fans; no stones; and the grit
falling faster than the jet blows on Earth and Titan. With the ducts put in front of the car, or the ground left out, a
test failed. Seen in headless Chrome on north-cut on Earth behind the autopilot at 82 to 103 km/h: from the chase camera
nothing of it, as of the wheels' dust (the camera looks down at the road, which the dust is the colour of); looking
back at the car from in front, the trail down the road behind it a little thicker than the electric car's, beside it
in the same place. Not seen: slower driving, where the ducts would show more, the rain, Titan.

### Dust that is seen (2026-12-22)

The user asked how the dust and the wind could be better, and to start with the visible dust. Looked at first, in
headless Chrome behind the autopilot: on Earth at 80 km/h no dust from the chase camera and a faint haze far down the
road looking back; on Mars one stone, a flat grey disc of 6 cm; on the Moon some specks. Two causes, measured in Node:
a puff took out 1 to 7% of the light, and the sun lit a cloud with half its light times the sine of its height, so the
dust was as bright as the road behind it. The picture only: nothing in sim or game changed.

- How much: `RALLY` 6 times AP-42's mass (chosen: the equation was made behind everyday traffic, whose tyres roll over
  a road that a rally tyre's blocks tear up; no measurement of a rally car's dust was looked for). The fans' dust and
  the spray are as they were. Mars's dust is of 10 µm where it was of 3, the size of what hangs in its sky: with 3 and
  `RALLY` the car could hardly be seen from the camera behind it. Earth's dust is paler.
- Sand (`src/render/sand.ts`), which lies between the dust and the stones: a tread that slides a metre takes along a
  layer 0.6 mm deep and 0.2 m wide of loose sand, one that rolls a tenth of that, and throws it the way the tread moves
  over the ground (`treadSlide`: back under a wheel that spins, ahead under one that locks, aside in a slide), and up.
  A parcel every 0.4 m of the tread's way, of grains of one size between the least and the most of the ground's
  (`sandOf`), moved as every grain: on Earth the fine ones stop within a metre and the coarse ones fly on, on the Moon
  all fly one parabola. None in the rain. At most 1200 parcels, apart from the dust's 3000. All chosen.
- A puff (`DUST_VS` and `DUST_FS` in `gl.ts`): torn by the clouds' noise, which drifts as it ages; faded out toward the
  ground under it (`Dust.ground`: its height, looked up again every 16 steps, and the slope the car stood on) and
  toward the car's box (`CAR_SOFT`; its square cut the car's side along a line); lit by 0.6 of the sun whatever its
  height (`SUN_ON_CLOUD`), by half of that in the shade (`SHADE_KEEPS`; the sun's map at five places in it: with none,
  sand in the shade of a tree was black smoke), brighter on its side toward the sun; and it scatters on ahead (Henyey
  and Greenstein with g 0.6, `dustGlow`), so that it glows against a low sun. The numbers are chosen.
- Dust round the eye: a puff's square fades out as the eye comes into it, and what it no longer shows is a haze over the
  picture, the puff's dust ahead of the eye along 20 looks (`dustAround`, `columnFrom`), on one sheet that lies past
  the cabin from the seat. It takes 0.4 of the light at most (`AROUND_MOST`, chosen), so that the road is always seen.
- Stones: 0.8 to 2.6 cm across, with corners, in their world's colour (`stoneColour`), and thinner where they are
  smaller than a pixel. They fly as before.
- `test/dust.test.ts` and `test/sand.test.ts` hold the mass to AP-42 written out again, the tread's way to the rim's
  speed less the car's, the sand's mass to its layer at 24, 60 and 144 frames a second, the parabola and its time, the
  phase function's whole and its mean cosine, the haze to the Gaussian summed along the look, and that the haze and the
  square together are one puff. With each of eight errors put in (the slide's signs, the roll as a slide, the mass lost,
  the haze doubled, the scattering turned back, `RALLY` left out, the ground looked up once), a test failed.
- What it costs, with `?bench=15` in headless Chrome at 1280×720 on an Intel UHD 620: 27.3 ms a frame, against 26.6 and
  26.2 in two runs before the change. A puff whose middle is behind the eye is let go before its light is worked out;
  without that it was 28.7. In Node at 60 frames a second, 94 s of NORTH CUT: 0.6 ms a frame for the four-wheel-drive
  car and 1.0 for the fan car, dust and sand together; at most 1694 and 2671 puffs, so the 3000 are never all taken.
- Seen in headless Chrome at 960×540, behind the autopilot from 1.2 km into NORTH CUT: Earth from the chase camera, from
  the side, from the seat, looking back into a low sun, at night and in the rain, and with the fan car; FROST LINE; Mars
  and Titan from the chase camera and the side; the Moon by day and against a low sun, where the arcs stand lit over the
  horizon; LHS 1140 b; and a stop in the car's own cloud on Earth. Not seen: a replay from beside the road, the domes,
  the portals, a phone, a slide driven by hand.
- Not done: the puffs are not sorted from back to front; no lamp's beam is seen in the dust as a cone; the ghost raises none.

### The wind in the picture (2026-12-22)

The second step of the same request ("yes, start on the wind in the picture"). The picture only: the car drives in still
air, as before, and nothing in the step, the reference or the best times changed. The wind that pushes the car waits for
the user's word.

- The wind (`src/sim/wind.ts`) is a function of the place and the time, so a replay has the wind its run had with nothing
  recorded (the picture's clock is the seconds driven, and a replay shows the run's). Each stage has its own way that it
  blows, from its seed. A mean at 10 m, which rises from the ground by the logarithm of the height over the ground's
  roughness (0.003 m on snow, 0.03 elsewhere), and gusts that go up to 45% over it and under it: three waves, 170, 67 and
  23 m long, that travel with the mean wind unchanged (Taylor's frozen turbulence). The waves and the 45% are chosen.
- How strong, m/s: Earth 4 on a clear day, 8 in rain, 7 on the snow stages, 1 in fog (chosen); Mars 5 (chosen, within what
  InSight and Perseverance measured, up to 7.5 and 12.1) and 15 in a storm, whose strongest gust is then the 22 that
  Perseverance measured in one; Titan 0.6 (ESA has 0.3 to 1 at the ground from Huygens); LHS 1140 b 9 (chosen, nothing is
  known); 1 under a dome (its fans, chosen); none on the Moon. The measured figures are from search summaries of
  2026-12-22, not from the papers.
- What it carries: the wheels' dust and sand, a fan car's, and an engine's steam and smoke, at the wind of their height
  (`stepDust`, `stepSand`); the rain, which slants (`stepRain`: each drop has the wind 4 m up); the clouds, which go its way.
- Trees, bushes and grass lean with it, as its pressure goes (ρU²), and shake, as its speed does, a whole tree at a time as
  a gust comes to it (`VS` in `gl.ts`: `LEAN`, `SHAKE` in `view.ts`, chosen). Until now everything swayed the same on every
  stage.
- Snow and sand stream over the ground in the gusts that can lift them (`Wind.lift`, `streaks` in `gl.ts`): dry snow on
  Earth from 7.7 m/s (Li and Pomeroy 1997, as a later preprint quotes it), sand from 6 (from memory), and elsewhere by the
  balance of the air's push and the weight, √(g/ρ) (Bagnold). By that law Mars's sand would need 28 m/s; there it is held
  to 0.4 of it (`MARS_KEEPS`, chosen: sand is seen to move there in weaker winds than the law's). So it streams on the snow
  stages' gusts, in a storm on Mars and on LHS 1140 b, and not on Earth's gravel, on a clear day on Mars, or on Titan.
- Dust devils on Mars on a clear day (`src/render/devils.ts`): two places, each with one for 168 s of
  every 240, 120 to 700 m from the road where it forms, going with the wind, so that some cross the road. 8 to 80 m across
  with the median at 25 and the mean at 29, as those at Jezero (a search's summary of the study), and some 230 m tall. A
  column of 56 puffs that turn and rise, an optical depth of about 1.6 through its middle (chosen).

Found on the way: the devils stood on nothing at first. `groundAt` has no ground past the stage's own land, about 170 m
from the road, and gave NaN, which the graphics card drew as nothing; they now stand on the land that the picture has
(`StageView.landAt`, `FarLand.heightAt`). And the streaks had sharp kinks where they went up a snowbank, whose facets
showed in them; they now fade out on a slope.

What it costs, in headless Chrome on an Intel UHD 620: `?bench=10` at 1280×720, on Earth's gravel, 25.6 ms a frame against
26.4 without the wind (one run each: no difference to be seen). At 960×540 behind the autopilot, FROST LINE 20.8 ms against
19.7, and Mars in a storm and with its devils at the screen's 60 frames a second in both.

`test/wind.test.ts` holds the rise to the logarithm written out again, the gusts to a pattern that travels unchanged and
to the shaders' own text (`WIND` in `gusts.ts`), what is lifted to the balance of ρU² and g, the dust, the sand and the rain
to the wind at their place, the devils' widths to Jezero's median and mean, their way to the wind's, and their feet to the
land. With each of eleven errors put in, a test failed.

- Seen in headless Chrome at 960×540: NORTH CUT on Earth on a clear day and in rain, from behind and from the side; the
  trees' crowns moving with the car held still at the start; FROST LINE from behind, the side and the seat; Mars in a
  storm, and with devils near, far and passing over the car, on NORTH CUT and FROST LINE; Titan, and LHS 1140 b, whose
  streaks are faint, as the sand is of the ground's colour. Not seen: a replay, the domes, the portals, the fan car, night
  and fog, a phone.
- Heard since the same day: The gusts, heard, under Sound. Not done: the wind on the car, and on the drops on the glass; no shelter behind trees and houses; what
  streams over the ground is on its surface alone, with no haze over it, not up the verge's banks, and under the wheels' marks.

### Wet ground

The user saw some ground on Earth in rain much brighter and whiter than the rest (COL DESCENT; the playtest of
2026-12-09, `docs/PLAN.md`, 5). Looked at on 2026-12-14 in headless Chrome from the chase camera, 1.2, 3.4 and 6 km
into COL DESCENT in rain: the grass beside the road was white-grey, as if under snow, and the spruces' upper faces
whitish. Two causes, both in the shader's wet (`gl.ts`, FS). Every wet surface had the gloss of a smooth film of water
(roughness 0.25), and at a glance such a film mirrors about 45% of what it faces: the overcast's bright horizon (Karis's
fit, `envShare`). On a road that is the shine of wet tarmac; on grass and needles water lies in drops or soaks in,
and it is not seen. And the gloss did not go with how wet a surface was: from where a normal rose 0.3 the whole film's
gloss was there, so slopes just wet enough mirrored the horizon as much as level ground, with an edge where the wet
began. Now the gloss goes with how wet a surface is, and is rough (0.6, which mirrors about 7% at a glance) on all but
a road's layers (`KIND` in VARY; `wetShare` in `brdf.ts`, which `test/brdf.test.ts` holds: no step where the wet
begins, more than 0.4 at a glance on a road and under 0.1 on the ground). In the same three pictures the ground 15
to 40 m from the car went from 129 to 140 of 255 to 104 to 110, a dark wet green, and the road by the car stayed at 98
to 104. Not looked at: a night or a low sun in rain, and the user's graphics card.

## Land

Land, as the user asked on 2026-12-07 ("we don't have Earth's nature on other planets, unless it is in a dome or
pressure vessel"). `src/sim/land.ts`: each `Environment` has a `land` (`EARTH_LAND`, `MOON_LAND`, `MARS_LAND`,
`TITAN_LAND`; `underDome` keeps the land outside) that says whether plants grow on it, whether snow can lie on it,
what a course on it is on, and its boulders, stones and craters. `generateStage(def, land)` builds the course on it
(Earth's land is the default, and with it the stage is the reference's to the last bit; under a dome the floor is
`DOME_FLOOR`, planted, whatever the world; since 2026-12-12 on the world's soil where it has one, `domeFloor`). Where nothing grows (`bareLand` in `world.ts`): no trees, brush, ferns or
grass; boulders strewn over the land (a boulder of half a metre or more within 45 m of the road stops a car, as on
Earth), stones and cobbles near the road and along its verges, drawn with a 20-face model in place of the ferns and
the grass (the instance kinds `fern` and `tuft` are what lies on the ground near the road, whatever it is), the rock
banks inside corners as on Earth, and rock with no moss. The Moon has small craters at equilibrium (about 10^-1.1 D^-2
a square metre at least D across: Gault's D^-2, the coefficient as later work quotes it, not checked against the
paper), from 12 to 60 m across, most of them worn shallow, none within 10 to 28 m of the road (it was built on
levelled land), fading out from 125 to 165 m, before the land meets the far land; Mars has 8% of them (worn down by
the wind) and 2.5 times the boulders (both guesses); Titan none, few boulders and many rounded cobbles of water ice, 2
to 20 cm across, on dark sand, as Huygens saw. Snow lies only where it can: Mars keeps frost-line as frost (its
seasonal caps are carbon dioxide frost up to a metre deep); on the Moon (ice sublimates in sunlight) and Titan (water
ice is its rock) frost-line is laid on the loose ground, with the same road, and drives on gravel's tyres and setup. A
course on gravel is called by the world's loose ground (regolith, dust, sand); tarmac stays tarmac. Off the road the
ground is the loose ground, not grass (`groundOf` in `stage.ts`); on the Moon, Mars and Titan it is the world's soil,
which sets the grip, the sinkage and the resistance to rolling (see the plan's step 6), with grass's roughness (an
assumption). Drawn with the world's textures (`LAND_THEMES` in `theme.ts`: a road graded from the ground, its verge,
its ground and its rock: grey regolith and basalt on the Moon, ochre dust and dark basalt on Mars, dark sand and pale
ice on Titan), which are about what the light model takes the ground to reflect (`PLACES` in `light.ts`). On bare land
a level surface sees lit land in 2% of its sky (`SURROUND_BARE` in `light.ts`, against 10% among trees: an
assumption), so a shade on the Moon is nearly black. `test/land.test.ts` holds it; on the bare land of the Moon, Mars,
Titan and LHS 1140 b (`test/land-drive-*.test.ts`, a file for each world, so that the races run at once) the autopilot
at 0.9 drives every stage in the electric car with no reset and no damage, in 1.08 to 1.2 times the pace. Checked in
headless Chrome by eye on the Moon, Mars (dust and frost) and Titan, with both cameras. Since 2026-12-14 the land
comes in zones along a stage, fields of boulders and smooth ground (`stages.md`, The land's zones on other worlds).
Not done: the far land's craters; dunes only beside the dune corridor (see the plan's step 12). The dust that a car raises: see the plan's step
8.

## The road's edge

The playtest of 2026-12-09 (step 5 of `docs/PLAN.md`) and the user's screenshot of 2026-12-12: a step about a metre
high, some metres from the road and along it, its face's texture stretched down it. It was in the picture only. The
road ribbon reaches `RIB` (9 m) to each side of the middle of the road, comes to the land's height at its edge, and has
a skirt that goes 1.6 m down over 0.3 m past it. So that the land stays under the ribbon, every vertex of the land
within RIB + 1 m was drawn 1 m lower (`stage-mesh.ts`); the land's cells are 5 m (`GRID`), so past the ribbon's edge
the land sagged by up to that metre, and the skirt stood over it as a wall, its texture laid from above. Measured on
five courses (north-cut, ridge-road, switchbacks, col-descent, mill-race), as the land's lowest under the ground the
car drives on in the 6 m past the edge: a median of 0.6 m, 0.99 m at the 95th percentile.

Now a vertex is sunk by `sunk(dm)`: 1 m at 6 m in from the ribbon's edge and less towards it, none from the edge out.
Of the rules tried (a taper over 3, 5, 6 m; the same squared over 5, 6, 7 m; only far inside), this one keeps the land
under the ribbon at all but fewer than 1 in 200 of its points (more than 1 cm over it) with the step down to a median of
0.06 m and 0.17 m at the 95th percentile (the squared tapers made the step smaller still, and showed the land through the
ribbon at 1 to 12% of its points). The skirt's texture is laid as if it went on outward, so that what is left of a
face is not stretched. `test/road-edge.test.ts` holds both on north-cut and ridge-road against the ground the car
drives on: the step's median under 0.1 m and its 95th percentile under 0.25 m (the old rule failed it), and the land
over the ribbon at fewer than 1% of its points (lowered by half as much, from further in, it was 32%). The reference
changed in its meshes' digests only. Seen in headless Chrome on north-cut at 700 m, from 13 m off the road looking back
at it, before and after (1280x720): the wall is gone. Not done: a thin dark line along the road's far edge, in that
picture before and after, was not looked into.

### The road as part of the land (2026-12-15)

As the user asked ("make the road look more integrated with rest of map"). What set it apart, seen in pictures of seven
places: its edge was a straight cut between two textures, with a paler band painted along it; its surface was as bright
everywhere while the land beside it lies in light and dark patches; its lanes spread and closed with its width; and the
ribbon beside it was grass to its edge (9 m) whatever the land past it was. The picture only; all numbers are chosen.

- The edge frays (`FRAY` in `stage-mesh.ts`): the road's texture and the verge's mix from 0.9 m inside the edge to 0.9 m
  outside it on gravel, 0.7 and 0.8 on snow, 0.3 and 0.5 on tarmac. For the wheels the road ends where it did. In the
  shader (`fray` in `gl.ts`) a texel that stands out of its own texture, a stone, lies on over the verge, measured from
  each texture's mean (from their plain difference, the pale gravel grew half a metre wider), and waves carry the edge in
  and out; the verge's texture is laid by the world there, as past the edge, so there is no seam. The painted bands are
  gone from the roads' textures.
- The road takes 0.6 of the land's light and dark patches (`ROAD_TINT`), and Earth's gravel is a little darker and
  browner. The verge gives way to the grass nearer the road here and further out there.
- Across the road its texture is laid by the metre (`ROAD_TILE` 6.2 m), so the lanes stay as far apart as wheels are.
- From 3 m out the ribbon shows what the land past it has: moor where the zone is moor, rock where it is steep.
- The ribbon is seven strips with vertices of their own (a layer is flat over a triangle). `test/road-edge.test.ts` holds
  that where two strips meet both show the same textures by the same shares, on five courses, and the lanes to the metre.
  The reference changed in its road meshes' digests only.

Seen in headless Chrome at 960x540, before and after from one place each: gravel (two), snow, tarmac (two), moor, Mars
and the Moon's dome; after only: near a junction, a change of surface, a bridge, the open test ground, night and rain.
Titan and LHS 1140 b after only, once the width varied. Not seen: on a real graphics card, in motion. Not measured: what the two extra reads at the edge
cost.

## Anti-lag's flame

Since 2026-12-12 (the playtest's O): each bang of anti-lag (`bangs.ts`; `driving.md`, Anti-lag) shows as a flame out
of the exhaust's pipe at the back on the right (`exhaustOf` in `car-body.ts`; `buildFlame`, `FLAME` and `flameSize` in `models.ts`;
`car-view.ts`): two blades crossed, an orange sheath round a yellow core, and across them at the pipe a glow that faces
back (from behind the blades are seen edge on), lit by itself and laid over what is behind it, out along the car's back, at full strength 0.75 m long and gone 0.08 s after the bang, as big as the bang (all
chosen; a flash, as such flames are seen on film, from memory). The page hands the view the strongest bang of each
frame's events (`bangOf`), from the run or from a replay's record. Seen in headless Chrome on 2026-12-12 with the
boost and the throttle held as anti-lag holds them: from behind on the right, the flame out of the pipe in two
frames of three; from the chase camera, before the glow, hardly anything, and with it a yellow flash at the pipe, low
in the picture by the rev counter's right end. Anti-lag is on as the page starts since 2026-12-14, and was off before
(4, or the assists' Turbo row, turns it off and on). Not
seen: at night, in a replay, in a race with anti-lag set from the menu.

## Damage in the picture (2026-12-18)

The user, on 2026-12-18: the damage is "pretty harsh (but likely realistic)", but "there is not much damage visually,
and wrecking the car does not feel very bad, although the stats show it being very compromised"; and "the important
thing is that damage looks nice and gives correct feedback back to player about how they could expect about the car
handling to be affected". Until then the picture showed a flat tyre (the wheel drawn smaller) and a bent rear arm's
toe, and nothing of the bodywork or the radiator. The simulation is as it was (the reference to the last bit,
`BEST_VERSION` kept): what changed is what it keeps for the picture and what the picture makes of it.

- **The blows.** Each hit that hurts the bodywork is kept (`Parts.dents`, `Dent` in `physics.ts`, written by the step
  and read by nothing in it): where it landed on the car's outline (the circles that meet things, at the bumper's
  height, or a point of the hull for a landing), the way it pushed, the world's up then, how wide the thing was (a
  tree's or a post's radius; a wall and the ground flat), and the share of the bodywork it took, before the bodywork
  is held to 1. At most 64 (`MOST_DENTS`); past that a new one takes the place of the least, if it is more. The list
  is replaced and never changed, and the record of a run keeps it each time it changes (`Recording.dents`), so a
  replay shows the blows the car had at each tick; a rally's service of the bodywork takes them out; a reset keeps
  them; and a replay that jumps, or a car put back on the road, clears the steam and the smoke.
- **The crush** (`src/render/dents.ts`). A blow's depth is Campbell's line, v = b0 + b1 C: b1 = 21.6 s⁻¹ from M.
  Batista, "A Note on Linear Force Model in Car Accident Reconstruction" (arXiv physics/0511127, 2005), the average
  stiffness of NHTSA's test 4248 (a BMW 325i into a barrier), read in its text, and b0 the step's own 2.5 m/s (the
  paper's table: 2.2 to 4.3 m/s by CRASH3's classes). As the bodywork takes 3.5% (`BODY_HIT`) for each m/s over 2.5,
  a blow's crush is its share over (0.035 × 21.6): 0.3 m at 9 m/s, 0.66 m for the most one blow takes (half the
  bodywork, at 16.8 m/s or more); a landing's share is at most 3%, 4 cm. At Gentle a blow hurts and is drawn as one at
  half its speed. Each blow presses the thing it met into the car by its crush from where it first met the body: a
  tree or a post across its core (half its width, 8 cm at least), less across a reach round it (0.2 m more 0.8 of the
  crush) by a smooth step, as panels pull on what they are joined to; a wall and the ground flat. What the press
  passes is pushed ahead of it to where it stops; the blows go in turn, each on the body as the ones before left it.
  The pushed points are then folded, by up to 0.3 of how far they moved, by a smooth noise of 0.14 m, and their paint
  scraped toward a grey of bare steel and primer (all chosen). The body's mesh is cut first (`subdivide`), as its
  triangles are up to 3 m long: each cut in two through the middle of its longest edge until no edge is over 0.12 m,
  which cuts an edge only by its own length and always at its middle, so two triangles that share an edge still share
  it bent (51,000 points for the four-wheel-drive car's body, from 1,600; at 0.1 m it was 78,000, and with a grid laid
  on each triangle 200,000). A whole car keeps its own mesh: the cut one is made at the first blow, and a new blow is
  pressed on the body as it was (a few ms; the whole list again after a jump in a replay or a service). The brake
  lamps' glow is pressed with the body.
- **A flat tyre** is drawn at its full size, its tread flat where it meets the ground, 5 cm (`FLAT_DROP`, as the step
  has the corner sit) less than its radius below its hub, and its sidewalls bulging there by up to 3.5 cm (chosen), on
  a wheel of 40 faces round so that the flat stays smooth as it turns.
- **Steam and smoke** (`dust.ts`: `raiseFumes`). While a combustion engine's radiator is holed and it has coolant, a
  share of what leaks (all of 7 kg in 40 s at 1, the step's `COOLANT_TIME`; `FLASH` 10% of it) goes up over the bonnet
  as a white plume of 10 µm droplets that evaporate by e every 1.2 s; once the engine is held back for want of
  coolant (under half of it, `coolantShare`), blue-grey smoke, up to 3 g/s with none. Drawn as the dust is, each in
  its own colour. All chosen; water from 110 °C to 100 °C boils off 1.9% of itself, worked out from textbook figures as
  remembered. An electric car's coolant is not followed out of it, so it lets none out.
- **The screen's cracks**, from the seat (`cracks`): a laminated screen cracks in stars and stays. A blow ahead of the
  centre of mass that crushed 0.3 m or more (a tree at 9 m/s, 32 km/h) cracks it low down on its side, where the frame
  twists; one that pushed the car down from above (a roll onto the roof) at its top. Rays that wander out from the
  star, 5 to 11 as it grows, up to 0.55 m long, and rings across them; four stars at most. Thin lines lit by the light
  they scatter, over the glass and the drops. Chosen.

Seen in headless Chrome on the graphics card (`tools/shot.mjs` with `hairpin.car()` set, and the car thrown into the
forest of north-cut at 18 m/s): a hit at 7.7 m/s (body +18%, radiator +31%) crushed the nose where the tree was, some
0.24 m, folded and scraped, with a white haze rising off it; a nose crushed 0.58 m by a tree and the front-right arch
pushed in round its wheel, from in front, behind and both sides; steam and smoke over the road ahead of the car from
the chase camera, and over the bonnet from the seat; two flat tyres on the right, flat at the ground; from the seat, a
star of cracks low on the right of the screen. Not seen: a roof crushed by a roll, the cracks from a roll, at night,
in the rain, the other cars and the rovers dented, in a replay in the browser (the tests hold the replay's blows), a
weak graphics card (the cut body is drawn again into the sun's depth map), and by the user.

Not done: the sounds of a wrecked car (panels that rattle, a rim on the road, steam's hiss), parts that come off
(a bumper, a mirror, the wing), broken lamps at night, glass that breaks out of a side window, debris thrown at a hit,
the dents on the ghost, and the bodywork's look on the HUD's car from above.

## Sound

Sound (`src/audio/`), as the user asked on 2026-12-07: made with WebAudio alone, with no files. The listener is the
driver in the seat, with air at Earth's pressure around the head (a cabin or a helmet), with the cameras in the car;
with one outside it, a microphone there (What a camera outside the car hears, below). A source reaches the driver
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
kHz; Titan +4.1 dB; LHS 1140 b +0.28 dB; a dome +0.04 dB. The engine is the engine model (below) where the browser can run it, and otherwise a synth. The
synth's engine fires at rpm/60 × cylinders/2 (`CYLINDERS` in `voices.ts`), and is silent where `engineRuns` is
false. Its note is the firing and its orders through a low-pass at
2.5 orders of the firing with the throttle closed and 7 at full load. Its combustion noise is a band at the firing's
third order, 0.12 of the note at full load and none with the throttle closed, and it comes as a burst at each firing
(`firingPulses` in `mix.ts`): between the firings there is none, so the noise carries the engine's rhythm. The
turbo's whistle is its compressor's blade-pass tone: 150,000 rpm at full boost and 12 blades, so 30 kHz, above
hearing (100,000 to 150,000 rpm and at most about 30 kHz: a web search's summary of patents, from among US 6623239,
US 8205503 and US 9121862, which were not read). The shaft goes as √boost from 0.15 of its speed. The tone fades
out between 11 and 15 kHz, so it is within hearing only as the turbo spins up, while it is weak: in effect the
turbo is silent. The electric car's motors whine at the motor's rpm/60 ×
pole pairs (4, chosen), with an 8 kHz inverter (chosen). Their current mirrors `motorTorque` (drive, regeneration, a
hot motor held back): when that changes, `motorVoice` in `mix.ts` changes with it. The ground is the car's
(`car.ground`), so a course on another world sounds of its own ground. The wind goes with ρU³/c. The page hands
`sound.update` the race's events of each frame; the sound never reads or empties `race.events`. A frame's hits are
one blow of the body and one of the ground. Its calls are said as one. A call that waits behind another when a new
one comes is dropped, with the one being said (`speechSynthesis.pending`). The sound starts on the first key, click
or gamepad button (a browser may not count a gamepad's button as the player's action: then it starts on the next key
or click). `test/audio.test.ts` holds this. Checked in headless Chrome by offline renders and by `npm run smoke`
with the sound wired in. The user listened on 2026-12-09: the electric car is fine; for the engine see below. Not
made: overrun crackle, a countdown sound, Doppler.

In dense air the motors are made softer than they would be (`motorTop` in `mix.ts`), since 2026-12-17, when the user heard
"a piercing highfrequency sound from electric car" on Titan and asked for less of it, real or not. It was the motors'
whine and not the inverter, which is 16 dB(A) under it. On Titan the air carries a source 1.6 times as loud as
on Earth (4 dB); the gearing made for its low speeds has the motors turn faster, 568 Hz electrical on average against 415 on
NORTH CUT on Earth, so the whine's orders 6 to 24 are at 3 to 14 kHz; and the road and the wind, which hide it, are 5 dB
quieter. Now in air that carries more than Earth's the motors and the inverter are no louder through the air than
on Earth, and go through a low-pass, 1200 Hz on Titan (chosen). The way through the car is as it was, and so is
every other world: on Earth the filter stands at half the sample rate, where it passes all. Rendered offline in
headless Chrome, all of the sound of the electric car on DUNE CORRIDOR at 50 km/h, and at 62 with twice the power: above 2.5 kHz
23 and 26 dB(A) less, from 1 to 2.5 kHz 2 and 6 less; on Earth at 90 km/h the same to 0.1 dB. Not heard by the user yet.

The engine's sound was measured by offline renders in headless Chrome: the rally car with the keys driver on NORTH
CUT and RIDGE ROAD, each source alone, A-weighted. In first gear the combustion noise is 6.2 to 6.5 dB(A) under the
note and pulses at the firing; the note's A-weighted centroid is about 500 Hz. As the turbo spins up, its whistle is
56 dB(A) under the note. The user listened to renders of it on 2026-12-09: the hiss and the whine were gone, and what
still sounded like wind was likely the tyres' roar, which is fine for now. At the start the revs stay at 4000 to 4700
rpm for about a second while
the speed goes from 1.5 to 10 m/s, so the sound there is steady. Louder than the engine's noise and not changed: on
tarmac the squeal of the wheels spinning at the start (a band at 0.8 to 1.2 kHz with Q 12), 5 dB(A) under the note;
on gravel the tyres at speed, 3 dB(A) under the note in second gear and 10 dB(A) over it with the throttle closed at
25 to 30 m/s, a roar that fills 2 to 12 kHz (since fitted to a cabin: see The tyres and the wind, below).

### The fan car's fans (2026-12-15)

As the user asked: the fans are heard (`fanSound` in `mix.ts`). Their blades pass at n · 9 / 60 Hz, a tone with its
orders weaker (`fanWave`: 1, 0.45, 0.2, 0.1, chosen), and the air through them rushes in a broad band at 2.5 times that
(chosen). Full speed is 5000 rpm (`FAN_RPM`: the tip speed that 6.5 kPa asks of a rotor of 0.275 m at a pressure
coefficient of 0.5, chosen), so 750 Hz. Both are the air on the blades, as the wind is on the body: a dipole's, whose
pressure goes as ρ U³ / c (Curle, as `windLevel`), so as the cube of the fans' speed and as the air's density over its
speed of sound; half their force (√½ of their speed) is 0.35 as loud, Mars's air faint, and in vacuum they stand still.
Their motors hum through the car as the square of the speed. The levels (0.05 and 0.08 through the air at full speed on
Earth, 0.03 through the car) are chosen by ear against the rest here, from no recording of a fan car: nobody has listened
to them yet. A camera outside hears them as it hears the rest (`heardOutside`). The replay keeps the fans' speed
(`cameras-replays-ghosts.md`), so it sounds and turns them as they were.

### What a camera outside the car hears (2026-12-15)

The user chose on 2026-12-14 (`docs/PLAN.md`, BB): the chase camera hears the sound at the camera on that world, as a
microphone there would, so nothing in vacuum; until then every camera heard the driver. `heardOutside` in `mix.ts`:
nothing through the car, which the camera does not touch, and the way through the air by spherical spreading, a
pressure that falls as 1 / r with the camera's distance from the car, as loud as the driver hears it at 6 m
(`OUTSIDE_AT`, about the chase camera's arm, 5.3 m and more with the speed: chosen) and no louder nearer. The calls
are on the intercom and stay. So on the Moon the chase camera hears the co-driver alone, and on Earth the engine's
firing through the mounts, the scrub, the grit's knocks on the floor and the blows' thump are gone from it. The
cockpit and the bonnet hear the driver (the bonnet's camera is fixed to the car). In a replay the cameras beside the
road hear the same, from where they stand (chosen, as the plan left it to decide), so a car going by 40 m off is
heard at 0.15 of the chase camera's level. The page reads the camera's place at the last picture (`View.eye`).
`test/audio.test.ts`: every pair of ways in a mix, the engine's model too, has nothing through the car outside, and
the air's way times 1 at 2 and 6 m, 0.25 at 24 m and 0.1 at 60 m; on the Moon nothing at all, where the driver hears
the car through it; with the inverter left as the driver hears it, it failed. Not done: the way into the cabin
(`CABIN_TOP`) still takes the top off the tyres and the wind outside, the air over the distance absorbs no more than
over the 2 m of `AIR_PATH`, and there is no Doppler shift as the car goes by. Not heard: by ear, in a browser.

### The gusts, heard (2026-12-22)

As the user asked ("yes, add the gusts to the sound"). The same wind as the picture's (`src/sim/wind.ts`), at the same clock,
so a gust that leans the trees is the one that is heard, and a replay sounds with its run's. The sound only: the car drives
in still air, and nothing in the step, the reference or the best times changed. The page hands the sound what blows and where
the ear is (`Outdoors` in `mix.ts`: the car, or the camera outside it); with nothing handed in the air is still, as before.

- The wind on the car goes by the air's speed past it, where it went by the car's own: the same cube, `windLevel`. At 90 km/h
  in rain the strongest gust from ahead is 6 dB more of it, one from behind less. It is a small part of what is heard in a cabin
  on gravel, and so is the change.
- The trees (`src/audio/trees.ts`): each tree within some 45 m sounds with the gust that is at that tree, by the sixth power of
  its wind in power (the cube in pressure, a dipole's, as on the car), falling as 1/r². The pitch is Strouhal's for a needle of
  1 mm, 200 Hz for each m/s of the wind, so it rises with the gust. That conifers sound by the air leaving their needles in
  eddies is from a poster of KTH's Marcus Wallenberg Laboratory (Holmberg and Bolin, "Acoustic Projects"), whose figure has
  the hump at 1 kHz. Birches are taken as spruces.
- Between a calm day and a windy one it is 1.5 dB for each m/s and not the cube, which would leave a clear day's gusts 18 dB
  under the rain's: 1.5 is what was measured on oaks, birches and hawthorns from 1 to 6 m/s (the Institute of Acoustics; read
  in a search's summary, the paper could not be fetched). Under 1.2 m/s the leaves hang still: none in fog.
- What streams over the ground hisses as much as the picture shows of it (`streaming` in `wind.ts`, whose limits the shader
  now takes too): on the snow stages, on LHS 1140 b, and in a storm on Mars, there 19 dB weaker, as all sound in that air is.
- A camera outside hears both where it is, however far the car; the driver hears them 6 dB lower (`INDOORS`, chosen).

The first version was a hiss and not gusts: a forest summed over 80 m evens out its own gusts, and a limit on the level held
it at its most all the time in rain. The user has twice taken a steady noise for a fault, so now only the trees within 45 m
count, and at one place on NORTH CUT the level goes 8 to 10 dB up and down as the gusts pass.

Measured, one drive by the autopilot from 600 m into NORTH CUT for 20 s, rendered twice in headless Chrome from the same random
numbers, with the wind and without; the share of the half seconds in which some octave from 250 Hz to 4 kHz rises by 3 dB or
more: from the chase camera 20% on a clear day and 70% in rain, by up to 5 and 10 dB; in the cabin none on a clear day (2 dB
at most) and 33% in rain, by up to 6. The total hardly moves while the engine pulls: the gusts are heard off the throttle.
It costs 17 µs a frame, and 7 ms once for each stage, to count its trees.

`test/gusts-heard.test.ts` holds the wind on the car to the cube written out again, from ahead, behind and the side; the trees
to a grove set out by hand and to a sum over every tree of NORTH CUT; the days to 1.5 dB; the hiss to what the picture shows;
and what is heard outside and in vacuum. With each of fourteen errors put in, a test failed. In the built page the trees' band
was read as the page set it: live from the chase camera and the seat, none on the Moon, and in a replay in RIDGE ROAD's forest.

- Nobody has listened to it: whether it sounds as trees do, and how loud it should be, is the user's to judge (`LEAVES_AIR`,
  `HISS_AIR` and `INDOORS` in `mix.ts`).
- Not done: the rain has no sound of its own; leaves do not rustle otherwise than needles; no whistle at the car's edges, no
  buffeting; no sand on the panels; the dust devils are silent; nothing comes from its side, as the sound is in one channel.

### The ground and the grip, heard (2026-12-15)

The user chose on 2026-12-14 (`docs/PLAN.md`, BC; H had left the sound as it was): tyres and ground heard by the
surface and the slip, a tyre's squeal on tarmac, gravel's spray, snow's crunch. Most of that was there already: the
squeal on tarmac by the slip and the load, the tread's bands, the scrub, gravel's grit by the speed and the slip in
sprays, snow's crunch, the roar and rumble by the ground (`tyreSound` in `mix.ts`, `GROUND_SOUNDS` in `voices.ts`;
The tyres and the wind, below). What was wrong or missing, now `groundSound`:

- Soft ground was heard by the kind it is drawn as: a field (`FIELD_GROUND`, drawn as gravel) threw gravel's stones at
  2.6 kHz, the moor grass's. Now a zone with a soil is heard by its soil (`SOIL_KINDS`): tilled soil and Titan's damp
  soil throw clods, a low thud (grit 0.25 at 450 Hz); mud and peat slap, lower and softer (0.12 at 300 Hz); dry sand,
  Mars's soil and the Moon's regolith hiss, as fine grains do on the floor (0.4 at 4.5 kHz). Chosen, as the table is.
- Snow squeaks when it is colder than about −10 °C, where a load no longer melts its grains and they are crushed
  (outreach pages on the squeak of snow, read in a search's summary; a Laurentian University manuscript put the
  squeal of a bat rubbed on snow at −20 °C at 850 Hz and its multiples, the same; no measured spectrum across the
  threshold was found). From −10 °C to −20 °C the crunch goes over to `SQUEAK` (0.6 at 1.7 kHz, chosen) by a
  smoothstep. Snow is at most 0 °C whatever the air, so Earth's snow (15 °C of air) and LHS 1140 b's (−6 °C) crunch
  as before; snow on Mars, and at the Moon's night, squeaks.
- `test/audio.test.ts`: every soil of `land.ts` has a sound; a field is clods and the moor mud; ground with no soil as
  before; on a field the mix's grit is at the clods' frequency and by their share; snow as before at −10 °C and warmer,
  the squeak's at −20 °C and colder, half way at −15 °C; with the soils heard only under grass, it failed.
- Not heard: none of it, by ear; to the user's ear is left whether the shares and the bands are right.

### The tyres and the wind

Asked by the user on 2026-12-11: the tyres did not sound right, and sounded of wind. The sound only: nothing in
sim or game changed, and the reference is as it was. What is here was chosen by the user's ear from renders of one
drive (the rally car, the keys' driver at 0.95, the first 30 s of NORTH CUT, the engine on), one change to a file,
and then fitted to a recording; the files and the tools are in `out/tyres2/` (not in the repo).

- The cause, measured with each source alone: the roar and the wind were the same sound, steady white noise
  through one wide band (A-weighted centres 2.66 and 2.74 kHz, levels 1 to 2 dB apart), flat from 1 to 4 kHz and
  5 dB down at 8 kHz. With the grit they were about 15 dB(A) over the engine at 24 m/s with the throttle closed.
- The reference: the sound of a video from inside a rally car on a whole gravel stage (Oliver Solberg, Roger
  Albert Clark Rally 2023, Sweet Lamb Hafren; YouTube vHlwSVRM_04; a link, as its sound cannot go in the repo),
  measured with `out/tyres2/harness/refs/`: third octaves as the median over time, so that speech and single
  events do not count, each against the file's own level from 100 Hz to 1 kHz. Its highs do not follow its
  engine (r = -0.04 between the 80 to 700 Hz and the 2.5 to 5 kHz levels). Not known: the camera's microphone and
  what it does to the level, and what YouTube's coding does to the fine grain.
- Level and top: `GRIT_BODY`, `GRIT_AIR` and `ROAR_AIR` are 0.52 of what they were and `WIND_AIR` 0.47, and the
  squeal, the grit, the roar and the wind go through one pole at 6 kHz (`CABIN_TOP`, `onePole`). Through the real
  code the steady level is within 2.5 dB of the recording's in every third octave from 2 to 10 kHz (it was 4 to
  9 dB over it from 2 to 8 kHz); at 12.8 kHz it is still 6 dB over, and at 1.6 kHz 5 dB under. The engine is not
  behind the pole: it was set by ear as it is.
- The wind low: its band is centred at 12 times the speed (300 Hz at 25 m/s), where it was 40 times. In a
  cabin the wind's noise is level from 160 to 315 Hz and falls above, and leads the road's noise only above
  2 kHz at 130 km/h (Oettle 2013, a Durham doctoral thesis, a saloon on the road and in a wind tunnel; read by a
  subagent from the full text and its figures, not opened again). Its level law is unchanged.
- Sprays: with the level and the spectrum right, the user still heard wind, "a seashell", and more small stones
  in the recording. Measured: the recording's level above 2 kHz moves more than a steady noise's, by 11, 13, 10,
  9, 8, 4.5 and 3 dB in the octaves of modulation from 2 to 128 Hz (4 to 8 kHz band), and by 2 dB or less above
  250 Hz; a second recording, inside an electric rally car, shows the same. Speech also moves at about 4 Hz, and
  the co-driver is in the recording: the 8 to 12 kHz band shows it too, so it is not all speech. So the roar's and
  the grit's gain wanders (`SPRAY`, `sprayGains`): exp(sigma n - sigma^2) with sigma 0.37 and n a noise through
  one pole at 27 Hz, both fitted, which leaves the power as it was on average. Through the real code: 8, 12, 8,
  8, 7, 4 and 2.5 dB in the same octaves; in the 4 to 8 kHz band the kurtosis in 100 ms is 3.6 (the recording
  3.4, before 3.0) and the peak over the median level in 4 ms steps 4.5 dB (4.3, before 2.3). Each ground has a
  share (`GROUND_SOUNDS.spray`): gravel all, tarmac none, and snow, deep snow and grass a half, chosen and not
  heard. The sprays are random; nothing in the race moves them.
- What the literature gave (a subagent read the full texts and read the figures by eye, to 1 or 2 dB; the lines
  quoted from the first were checked in its text): on gravel the stones lift the cabin's 2 to 8 kHz bands by
  about 20 dB over a smooth road in the same car, their noise is "clearly visible from approximately 1.3 to
  20 kHz", sparse below 30 km/h and within 1 dB from 50 to 90 km/h, and the octave levels fall about 5 dB an
  octave from 2 to 8 kHz (Kebig 2013, "Developing measures against gravel noise in cars", a Chalmers master's
  thesis done at Porsche); the recording falls 4.5. On sealed roads a cabin's band levels fall 6 to 8 dB an
  octave above some hundreds of hertz (Wyerman and Cerrato Jay, SAE 2007-01-2247; Kovachev et al. 2023, J.
  Phys.: Conf. Ser. 2675, 012014). Not found: a spectrum from inside a rally car, the loss through a stripped
  body, how many stones strike in a second.
- Measured before and after through the real code, the whole 30 s, dB(A): gravel -24.1 to -25.1 (at 6 to 9 s,
  throttle closed at 24 to 30 m/s, -23.3 to -25.7), tarmac -24.4 to -25.4, snow -25.9 to -26.5, the electric
  car on gravel -23.3 to -24.2 (`out/tyres2/final/`). The render of the real code is the file the user chose
  (`gravel-13`) within 0.6 dB in every third octave from 1.6 to 12.8 kHz.
- Tried and not kept: two game recordings (DiRT Rally and DiRT Rally 2.0) have short bursts above 3 kHz, 3 to 4
  a second; they are in the centre of the stereo picture to -42 dB and the two looked at are consonants: the
  co-driver, as the user heard, and not stones. Single stone strikes on panels, a pitched squeal, and the noise
  as many small strikes were rendered and not chosen.
- `test/audio.test.ts` holds the wind's centre, the sprays' shares, the wandering gain to its laws (mean power
  1, a spread of 20 sigma / ln 10 dB, like itself by 1/e after 1/(2 pi f)) and the pole to its response; five
  errors put in on purpose each failed it. Checked: `npm run check`, the tests, the reference, the build and
  `npm run smoke`. Not checked: by ear in play; tarmac, snow and the electric car by ear at all.
- Not done: the stones' noise does not level off with speed as measured (it grows with the speed to 37 m/s);
  the sprays follow nothing real (the wheels' loads in the simulator move 0.11 rms at 2 to 30 Hz, too little
  alone; loose patches of the road could move them); a chirp of the turbo when the throttle lifts for a gear, as
  the user heard in a game; a reference for tarmac and for snow.

### Cabin B, 2026-12-11

The driver preferred B in offline comparisons. Keep the engine, squeal, scrub and the laws of the wind. Give
the tyre roar and wind another pole at 2.7 kHz before the cabin pole at 6 kHz. Leave the grit on its own path
and bring its airborne gain from 0.052 to 0.062. Effective wavelengths of 0.30 m on gravel and 0.28 m on tarmac
put the rumble at 70 and 75 Hz at 21 m/s. These are sound choices. The cameras' microphones and processing
are unknown and the recordings cannot tell us a driver's actual levels.

Measured over seconds 3 to 60 in offline Chrome with the keys driver at 0.95 and the rally car on Earth.
Median powers in third octaves, 48 kHz mono with 16,384-sample Hann windows every 4,096 samples. On RIDGE ROAD
the slope from 2 to 8 kHz went from −5.2 to −8.6 dB per octave. A tarmac onboard by Julius Tannert (i8iyUMRH6c0,
6 to 143 s) gave −8.7. On NORTH CUT the bands centred on 50 to 126 Hz against 317 to 635 Hz went from −12.9
to −0.1 dB. Gravel videos of Solberg, Neuville and Pajari ranged from −5.6 to +4.7 dB. The 4 to 6.4 kHz bands
against 100 to 1008 Hz changed by 0.2 dB there. No matched-speed recordings or sound-level calibration.
The wind and roar filter applies on every surface. No new reference for snow or other worlds.

### Tyre sound 6 on tarmac

The driver chose 6 in the local Ridge Road comparisons. The puff heard around 15 s was mostly the squeal
and scrub under braking. In cabin B at 15.4 to 15.7 s, muting wind lowered the full mix by 0.04 dB RMS.
Muting squeal took off 4.7 dB and muting both squeal and scrub took off 9.2 dB.

Keep B and scale tarmac squeal by 0.5 and scrub by 0.64 as in version 2. Between 1.05 and 1.75 times peak
slip, smoothly move up to 52% of each tarmac wheel's squeal power into its own noise band with Q 24.
There is no pitched oscillator. The pitch changes with speed, slip direction, load and sliding speed.
A rising pitch under braking and a lower one for cornering follow the trend in Li, Tire Braking/Cornering
Noise Analysis, NOISE-CON 2019, figures 5 and 6 (read online). The numbers are listening choices.
Ridge Road on Earth was the listening test. No matched recordings or ear checks on other worlds.

### Rolling noise 8

The driver slightly preferred 8 in a local comparison with 6 and a quieter 7. During acceleration on
Ridge Road (2 to 6 s in the same drive as above), muting the rolling roar in 6 lowered 2 to 8 kHz by
8.6 dB, muting wind by 0.5 dB and muting the slide made no difference. Version 7 reduced just the roar
by 8 dB. The full mix lost 5.7 dB in that band with 7 and 5.9 dB with 8. On North Cut from 6 to 10 s,
8 took off 1.1 dB. The grit accounted for more of that band there. Measured from the renders with
100 ms Hann windows. Neither choice changes the wind, grit, low rumble or slide from 6.

Version 8 replaces the steady two-second rolling noise on tarmac. Each axle plays its own strip
of synthetic noise at road speed, with the playback ratio limited to 0.32 to 1.9. At 25 m/s the strip
lasts 13 s. On tarmac at that speed the two broad bands centre on 770 and 465 Hz. Each follows the
average load on its axle up to 1.65 times nominal. Loose surfaces retain 26% of the earlier roar
amplitude times the ground's spray share, alongside the two strips. These are listening choices.
The strips repeat and are independent of the actual bumps on the road. No recording samples are used.

### Rolling level C (version 10)

The driver leaned toward C in the local level comparison. Keep cabin B, the slide from 6 and the texture
from 8. Reduce both axles and the remaining loose-ground roar by 6 dB before compression. The wind, grit,
suspension rumble and screech keep their previous gains. In the full mix, power from 2 to 8 kHz fell by
1.9 dB during Ridge Road acceleration (2 to 6 s) and 0.3 dB on North Cut (6 to 10 s) relative to 8, using
the same windows as above. The level is a listening choice.

### The engine model

Asked by the user on 2026-12-10, as a model of the engine for the sound only, after weighing a gas-dynamics engine in
the physics and keeping the physics as it is. `src/audio/engine-model.ts` works out the engine sample by sample at the
audio's rate; `engine-worklet.ts` runs it in an AudioWorklet, which Vite bundles (`?worker&url` in `main.ts`, which
hands its address to `createSound`). It reads the revs, the charge and the burn that `mix.ts` works out from `Seen`
(the throttle, the boost, the redline, the oxygen, the coolant), so a replay sounds as the run did. `src/sim/` is not
touched and the reference is unchanged. Where the module cannot load or the worklet fails (`processorerror`), the
synth above plays, as it does in the tests' fake contexts; `sound.ready()` says which.

What it does. Each cylinder (geometry and firing order in `voices.ts`, a slider-crank with a rod 3.3 cranks long)
closes on the charge, burns it from 10° before the top to 40° after, and opens its exhaust valve 50° before the bottom
at a pressure of charge × (1 + 4 × burn) in units of the pipe's. The gas that expands isentropically from there to the
pipe's pressure blows down, as choked flow empties a volume through the valves' curtain (at the rate A c Φ/V, with A
growing as the valves lift over 60°); the piston then pushes out its swept volume. With the fuel cut and the throttle closed the cylinder opens below the pipe's
pressure and the pipe's gas flows in. Each cylinder's flow goes down its primary and its collector's pipe at the speed
of sound in the hot gas (600 K with the fuel cut to 1150 K at full load), the flows meet, pass a turbine (the rally car:
a low-pass at 400 Hz) and a silencer (a second-order low-pass at 1.2 to 1.8 kHz), and ring in the tail pipe between
the silencer's box (which sends a wave back at −0.6) and the open end (−1 for long waves, less as ka grows). The flow
out of the open end radiates as its rate of change. Through the car goes the gas's torque on the crank, from each
cylinder's pressure through the compression, the burn and the blowdown. The cycles differ at random (2% of the burn at
full load, 8% at idle) and the cylinders by up to 3%. Each engine is scaled to the same level at 6000 rpm with the
throttle open and no boost (the silencers are taken to meet one noise limit); its level otherwise is the model's own.
In `mix.ts` the charge is 0.3 with the throttle closed and 1 open, times 1/(1 − 0.4) at the rally car's full boost;
the fuel is cut above the redline and, with the throttle closed, above 1.6 times the idle, coming back as the revs
fall to 1.3 times it.
Chosen, as said where each is: the engines (2.0 L each, as the engine braking takes them) and their pipes, the valve
timing, the heat's factor 4 (an estimate from the fuel's heat; spark-ignition engines open at 4 to 6 times, from
memory of Heywood), the temperatures, the filters, the spread and the COV (from memory), the charge closed.

What each car has of its own. The front car's 4-2-1 of equal lengths gives only the firing orders (the test finds
nothing between them but rounding, < 1e-9 of the power); the rally car's unequal primaries, and cylinders that differ,
give the orders between. The V6's banks fire in turn and their pipes differ by 0.4 m, so each bank's own orders, 1.5,
4.5, 7.5… times the crank, are heard, which equal pipes would cancel.

Measured. `test/engine-model.test.ts` holds it to the slider-crank, to the gas out in a cycle (the isentropic
blowdown plus the swept volume, within 1%, also when it flows back), to choked flow's rate as the valves lift, to the delay down a pipe
(√(γRT), within a sample), to the tail's resonances at k c/2L, to the spectra above, and to its level: NORMAL_RMS at
the reference, louder with the charge from 0.6 up and against a closed throttle, louder with the revs to 6000, silent
at rest, and at most 16 times NORMAL_RMS over what the mix can ask (9.7 at the most, measured). Four errors put in on
purpose (1/1.4 for 1/γ, 343 m/s in the pipes, the box's reflection with the wrong sign, the valve's lift integrated
wrong) each failed a test. In Node the model takes 10 to 17 ms of a core for each second of sound. The gains in `mix.ts` (0.19 through the car, 0.32 through
the air) were set by offline renders in headless Chrome of the engine alone, against the synth, with the keys driver on
NORTH CUT: with the throttle open the model is on average +1.2 dB(A) (rally car), +0.4 (classic) and +0.5 (front) of
the synth at the same revs, from −2.4 to +4.4; with it closed and the fuel cut it is quieter than the synth, −4.2, −8.5
and −1.9, as an engine is that burns nothing. The renders are in
`out/engine-model/` (each car before and after, the whole sound and the engine alone). From idle to full charge at the
redline its exhaust spans 35 to 41 dB (unweighted). Seen in headless Chrome 158 and Firefox 161 on the built site:
the page's first key loads the module and makes the engine's node, with no error; the built module, rendered with
the revs and the burn moved, follows them (a four at 7000 rpm fires at 233 Hz) to the same level in both, and a node
that is retired falls silent. Not seen: Safari, a phone, a slow machine. The user listened to the renders on 2026-12-10 and found it slightly
better than the synth.

Not done: the intake's noise, the valvetrain's and the gears' noise, the turbo's whoosh and its blow-off, overrun
crackle (fuel that burns in the pipe), waves that go back up the primaries (the pipes are delays, and only the tail
rings), the silencer as a chamber of its own (it is a low-pass), the pipes' cooling along their length, the pressure of
the air outside (the model works in units of it, and air.ts takes the air's own part).

### The co-driver's level, the rest's, and when the calls come

As the user asked after the playtest of 2026-12-09 (`docs/PLAN.md`, 3), on 2026-12-14. The options have, headed
Sound: Co-driver, the co-driver's level; Other sounds, the level of everything else; Under calls, how far everything
else goes down while the co-driver speaks; and Calls, when the calls come (`game/prefs.ts`: `voice`, `sounds`,
`duck`, `calls`). The levels are Off and 25% to 100% by quarters, 100% as the page starts; Under calls is Off and
25% to 75% by quarters, 50% as the page starts (chosen: the user asked for it, so it is on). The browser's speech
does not go through the WebAudio graph, so a compressor cannot hear it: the co-driver's level is the utterance's own
`volume`, and the rest is lowered at the master gain (`VOLUME` times the rest's level, times one less the share
while a call is said), from the utterance's `start` to its `end` or `error`. Only the newest call's end counts, since
a call cancelled for a newer one may end after that one has started, and a call whose end never comes is over after
`LONGEST_CALL` (8 s, chosen), so that a browser that drops the event does not leave the rest down. With the
co-driver off, nothing is said and the rest stays up; the HUD still shows the call. The calls come at the race's
lead (`run` in `race.ts`: 3.3 s of the car's speed and 28 m, from 45 to 175 m) times `CALL_TIMING`: late 0.7,
normal 1, early 1.4 (chosen). Normal is the lead as it was, exactly (a product with 1), so the reference holds; the
setting is the page's and not the choice's, so it is in no best time's key. `test/audio.test.ts` holds the levels,
the rest lowered by the share while a call is said and not raised by an older call's end, back at its end or after
the longest call, and nothing said with the co-driver off; `test/race.test.ts` that each call comes within the lead
times its factor and not a tick before it came there, early and late (with the factor left out, it failed);
`test/prefs.test.ts` that each is kept at its steps. Not heard: the user has not listened to the lowering, and
whether the speech's events come in Firefox and Safari as in Chrome was not looked at.

## The controller's rumble

Since 2026-12-11, at the user's request (`docs/PLAN.md`, B). `src/input/rumble.ts` is the numbers and
`src/input/haptics.ts` the browser's part.

- The strong motor is for blows: a hit by its speed over 8 m/s (into an obstacle or down onto the ground), a landing
  by the speed of the fall over 6 m/s after at least 0.25 s in the air. A kick dies down in a fifth of a second.
- The weak motor is for the tyres: the texture of the ground under each wheel that touches the verge or the ground
  off the road (its `rough` over the verge's 0.022 m, by the speed up to 25 m/s, at most 0.3; below), and each tyre's
  slip past its peak (from 0.9 of the peak's slip, fully at 1.8; at most 0.7 with all four). A
  gear going in is a small tick; half of a kick goes to the weak motor too.
- The road gives no texture, of any surface, since 2026-12-12: the user felt the controller buzz all through
  CRATER RING under the Moon's dome, coasting on tarmac. Before, every road buzzed by its roughness: tarmac at 0.04
  with all four wheels on it, the gravel road at 0.14, from the speed of 25 m/s times `speedScale` (on the Moon 10 m/s,
  so nearly all the time there). Measured then in Node, the autopilot at 0.85 on CRATER RING: the weak motor over 0.05
  in 55 to 65% of the ticks off the throttle and the brake, on Earth as on the Moon (so not the Moon's), with a mean of
  0.07 to 0.08; the strong motor nothing. Now on the road only a slide, a spin, a shift and a blow are felt, and a wheel
  on the verge buzzes (one wheel 0.07); the autopilot, which runs along the road's edges, still has a wheel on the verge
  more than half the time.
- The texture goes by the car's own speed on every world since 2026-12-20: full from 25 m/s, as the bumps go by
  under the tyres as fast whatever the gravity. Until then it went by 25 m/s times `speedScale`, so on the Moon it was
  full from 10 m/s (36 km/h), on Titan from 33 km/h, and the user found that on the Moon "the controller rumbles
  constantly when offroad, which is too much". Measured in Node with a driver that keeps 4 m beyond the road's edge at
  0.7 of the pace, the electric car, over the ticks with all four wheels off the road and the verge and the car moving
  (a script that was not kept): the weak motor's mean and the share of those ticks over 0.3, before and after.
  | where | speed there | before | after |
  | --- | --- | --- | --- |
  | the Moon, CRATER RIM | 32 km/h | 0.43, 92% (texture 0.35, slide 0.08) | 0.23, 14% |
  | the Moon, NORTH CUT | 24 km/h | 0.33, 55% | 0.16, 7% |
  | Titan, DUNE CORRIDOR | 31 km/h | 0.41, 89% | 0.17, 3% |
  | Mars, NANEDI CANYON | 40 km/h | 0.38, 74% | 0.26, 21% |
  | Earth, NORTH CUT and COL DESCENT | 38 to 40 km/h | 0.48 and 0.27 (unchanged) | |
  | LHS 1140 b, ICE COAST | 52 km/h | 0.37, 56% | 0.44, 85% |
  The strong motor was near nothing off the road on every world (a mean of 0.02 at most). On LHS 1140 b, whose
  `speedScale` is 1.37, the texture is now stronger at a speed than it was, as on Earth at that speed. A wheel on the
  verge buzzes less on the Moon than it did: one wheel at the Moon's pace on CRATER RIM (48 km/h) 0.04, where it was
  0.075 above 36 km/h. Not felt in the hand yet.
- Only while a gamepad drives: not for the autopilot, in a replay, paused or behind a screen. The setting is on the
  Options screen under Gamepad (the hub until 2026-12-11), Off and 25% to 100% (`prefs.ts`), kept with the field of view and the shake.
- The browser: a gamepad with `vibrationActuator.playEffect` gets `dual-rumble` effects of 120 ms, replaced every
  50 ms, so the motors stop by themselves if the page stops asking; one with only the older `hapticActuators[0].pulse`
  gets the stronger of the two on its one motor. Read from MDN on 2026-12-11; which browsers have which was not on the
  pages as read, so the code asks the gamepad.
- Every number is chosen. Checked: the arithmetic (`test/rumble.test.ts`), and in headless Chrome that a made-up
  gamepad that drives is asked for a buzz and none while paused (`window.hairpin.rumble()`). Not checked: a real
  gamepad in the hand, in any browser. To judge in play: the strengths.
- Not done: the triggers' own motors (`trigger-rumble`: the brake's trigger for a locking wheel, the throttle's for
  wheelspin), and anything for the anti-lock's pulsing.

## The look of loose ground, and the wheels' marks

Since 2026-12-11, from the user's playtest: Earth's gravel looked like a packed, flat road with good grip, while it
drives as loose gravel (the driving was right), and tyre tracks were asked for (`docs/PLAN.md`, H). The picture only:
nothing in sim or game changed, and the reference is as it was.

- The gravel road's texture (`L.GRAVEL` in `textures.ts`) was pale lanes on a grey bed with fine grain. It is now
  two lanes swept by the wheels down to a darker, browner bed, with few stones in them, and between and beside them
  the stones thrown out: pale, many, each a block with a dark gap by it. Earth's gravel with no air (`L.BARE_ROAD`)
  has its lanes darker than its bed too, as the roads of the other worlds had. The colours are chosen.
- The wheels' marks (`src/render/tracks.ts`, drawn by `trackMaterial` in `gl.ts`): a ring of 8192 quads, one from
  each wheel each 0.3 m, 0.2 m wide, on the ground under the wheel's contact point, drawn as a darkening of the
  ground (black with the mark's strength as its share), thinner through haze and gone past 160 m. On loose ground
  (gravel, snow, grass, a soil) a wheel that rolls leaves 0.25 of the darkest mark and one whose tread slides at 4 m/s
  or more all of it (gravel 0.24 of the ground's light, snow 0.17, grass 0.18); on a hard road only a tread that
  slides leaves anything, rubber, from 1.5 m/s to 0.3 at 6 m/s under the tyre's full load, and nothing in the wet.
  Every number there is chosen. The user found the first marks of a rolling wheel on gravel, 0.27, too dark, and they
  became 0.1 of the light (ground that is disturbed; the dark marks are a slide's). On 2026-12-14 they asked to "make
  tire tracks less dark", and every strength became 0.6 of what it was: gravel 0.4, snow 0.28, grass 0.3, rubber and
  a rut 0.5 before. The quads are blended over each other, so a rear wheel in a front wheel's mark darkens it again:
  a slide's mark on gravel takes 1 − (1 − 0.24)² = 0.42 of the light, where it took 0.64, and a rolling wheel's 0.12.
  Seen in headless Chrome before and after, the autopilot from 600 m looking back: on NORTH CUT's gravel two faint
  lines where they were dark, on FROST LINE's snow two lines still, fainter, and on the Moon's regolith lighter
  grooves. Not seen: rubber on tarmac (the autopilot lays none).
- Ruts in a soil, since 2026-12-12: the user found the wheels rolling over the regolith under the Moon's dome as over a
  road. They were drawn sunk as far as the physics sinks them (the wheel hangs from the body, which sits lower by it),
  but 3 cm on the Moon is little against a dark tyre on dark ground, and the ground's bumps (5 cm, `rough`) are in the
  physics but not in the land as drawn (a 5 m grid). Measured in Node, a car at rest 16 m beside CRATER RING: the land
  as drawn stands over the contact point by −0.3 to 7.7 cm on the Moon (mean 3.1, as the sinkage) and 5.1 to 13 cm on
  Mars (mean 8.3). So the marks, laid 2.5 cm over the contact point, lay under the land on Mars and half the time on
  the Moon. Now on a soil a mark is laid over the rut, at the ground's top (the contact point and the wheel's `sink`,
  which `SeenWheel` now carries and the replay records), and it is at least `MARK.rut` 0.5 of the ground's light times
  the rut's depth over `RUT_DEEP` 6 cm (chosen): 0.25 on the Moon, all of it on Mars (`MARK.rut` 0.3 since
  2026-12-14: 0.15 on the Moon). Seen in headless Chrome at
  1280×720, the four-wheel-drive car driven 14 m beside CRATER RING under the domes: two dark lines behind it on the
  Moon (3 cm), two black grooves on Mars (8 to 9 cm). The wheel itself is drawn as before: its sinking is what the
  physics gives and no more. Since 2026-12-14 the same in deep snow, where a wheel sinks 22 cm (driving.md, Deep
  snow): seen in headless Chrome at 1280×720 on FROST LINE, the four-wheel-drive car set down 8 to 9 m beside the road
  stands with the lower third of each wheel under the snow, and set rolling at 9 m/s it leaves two grey lines and dips
  a corner of its bumper into the snow. Later that day the same in the verges, mud, fields and moor (driving.md, Loose
  stuff, mud, fields and moor), and the land is drawn as what it is there: a field past its fence as ploughed earth,
  ten furrows to a tile of 4 m with clods and straw (`L.FIELD`), and moor as tawny grass and purple-brown heather with
  peat between (`L.MOOR`), each the land's second layer, coming in over 2 m from the fence and from the road's edge, in
  the share of fields or moor in the zones within 40 m either way (`softShares` in `stage-mesh.ts`). Seen in headless
  Chrome at 1280×720: on MILL RACE at 1.9 km a car set down 12 m beside the road stands in brown furrows past the
  fence, its wheels sunk 9 to 11 cm; on COL DESCENT at 4.5 km one set down 9 m beside the road stands on moor, its
  wheels about a fifth under it (they sank 20 cm); on FROST LINE at 1.5 km one with its right wheels on the verge leans
  into it, those wheels sunk 9 cm. Not seen: a car rolling through them (the pictures were taken in the countdown,
  which holds it), the gravel verge's centimetre, mud on BASALT YARD, and the furrows from far off or at night.
- The marks are the car's that is shown: the driver's, or the replay's. The ghost leaves none. They go when the
  stage is shown again and when the car is put more than 3 m away between two frames (a start, a reset, a replay
  sought); at a snap of the camera (a reset however near, a change of camera) the marks stay and new ones do not
  join them. The last 600 m or so are kept. One geometry is made once, so the count of
  what the graphics card holds does not grow (the smoke's memory check).
- `test/tracks.test.ts`: the count of quads against the distance driven, each a tyre wide and ending under a wheel;
  none from a wheel that rolls on dry tarmac, rubber from locked wheels, none in the wet; the ring across its end.
- Seen in headless Chrome at 1280×720 and 640×360: the gravel road before and after from the chase camera at
  `?at=1200` (it reads as loose stones with two swept lanes); two pressed lines behind the car on FROST LINE's snow;
  no mark behind a car at 166 km/h on the tarmac test ground. On gravel the marks were first too faint against the stones (0.42, and 0.4 of it rolling) and were made
  darker: two lines behind the car on the gravel test ground at 140 km/h. The open ground shows the road's lanes as
  stripes, one pair each tile. Not
  seen: rubber from a slide on tarmac, the marks at night, from the seat, or in a replay.
- The land's textures without their repeat (the same playtest: the grass showed the same 4 m and the road the same
  6.4 m again and again into the distance). In the shader only (`VARY` in `gl.ts`, the material `varied` that
  `stage-view.ts` gives the land, the road and the far land): the meshes and their texture coordinates are as they
  were, as the reference holds them. The plane of a texture is cut into its tiles, and each tile draws its own piece:
  moved by a whole number of texels, mirrored, and on the ground turned a quarter. The borders are bent by slow
  waves (0.45 of a tile, two each way) and over the last 0.22 of a tile it gives way to the next, the brighter
  texel first, so there is no square net and no soft band. A road's layer (`layerKinds` in `theme.ts`: any theme's
  road) keeps u, which runs across it with its lanes: its tiles are cut along its length only and u is only
  mirrored. One sample inside a tile, up to four in a corner, with the gradients of the coordinates as they were
  (`textureGrad`), or every border would draw its smallest picture. The numbers are chosen. Seen from fixed places
  (`?at=`) before and after: gravel, tarmac and snow roads, the grass beside them, Mars's ground (its rows of dark
  specks are gone). Not seen: on a real graphics card, in motion, at night, the far land by itself.
  Where the processor draws the picture (headless Chrome) it costs about a third of the pictures (32 against 46 in
  16 s at 1280×720), nearly all of it `textureGrad`; the smoke's wait for the car to move, which was near its end
  already, is twice as long. What it costs a graphics card was not measured.
- Not done: the sound was left as it is (the grit, the roar and the rumble already differ by ground and rise with
  the slide; a change to them needs an ear); a mark's edge is hard; marks do not fill with snow or fade with age; the
  snow texture is as it was.
- Tarmac (the playtest of 2026-12-12: dark round patches down the middle of the road, again and again, and drawn
  loops on it). The patches were a "repair", where a noise of two cells to the tile passed 0.78, so one showed in
  every 6.4 m tile; the loops were the cracks, drawn where a noise of eight cells crossed 0.5, a level line that closes
  on itself. Seen by drawing the texture alone, tile after tile as the road lays it. Now (`L.TARMAC` in
  `src/render/textures.ts`): the binder with slow streaks along the road, the aggregate as single texels, the wheel
  paths a little darker, and cracks as roads have them, each a line that waves and is open only in stretches: a seam a
  little off the middle, where two passes of the paver met, one along each edge, and a short one across that the
  tiles mirror to either side. Since whatever stands out shows in every tile, nothing does much. Seen in headless
  Chrome on ridge-road at 900 m (1280x720). Not done: patches, potholes and a road's wear that changes along a stage.

