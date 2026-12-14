# The chart of the worlds

The menu's map: where the five worlds are, drawn flat, and a world of the driver's own off it. `src/game/atlas.ts`
says what is on the chart, where each body and each name is drawn, where the keys go and what a world's card says;
`src/ui/atlas.ts` draws it as SVG; `src/atlas.css` has its look; `test/atlas.test.ts` holds it. Made on 2026-12-08,
as the user asked: "can world selection menu show a solar system/galaxy map maybe? that includes custom settings as an
outlier".

## What it shows

The chart is 1600 by 900 units. The Sun's edge shows at the left (its middle is off the chart, chosen), and its eight
planets are drawn round it on arcs of their orbits, each at an angle of its own from the line through the Sun's
middle (chosen, so that no two names meet). The distance from the Sun is on a log scale: a body d metres out is drawn
640 + 470 log10(d / 1 au) units from the Sun's middle, so each tenfold step is 470 units wide (`reach`, `AT_AU`,
`DECADE`, chosen). The chart says "Not to scale", and on a large chart ": distances on a log scale" after it.

- The worlds to drive on are large discs, named in the page's lettering: Earth, the Moon beside it on a small orbit
  of its own, Mars, Titan beside Saturn on its own small orbit. The moons' orbits are drawn 98 and 104 units out from
  their planets (chosen; Titan's wider, as it is, 1.22 against 0.38 million km).
- Mercury, Venus, Jupiter, Saturn, Uranus and Neptune are dots named small, in the menu's quiet grey; Saturn has its
  rings. None can be chosen.
- Past a break mark, which says "48.8 light-years", the red dwarf LHS 1140 and its planet b. b is drawn round its
  star on the same log scale as the Sun's planets: 159 units out, where Mercury is 446 out from the Sun, as b's orbit
  (0.0946 au) is a quarter of Mercury's (0.387 au).
- In the top right corner, off the chart, the custom world: a dashed outline, no orbit, named "Custom world", with
  under it what it is now ("Mars with 5 m/s², air ×2", `customOf`) or "A gravity, an air and a temperature of your own".

A world's disc is drawn as its radius to the power 0.4, Earth's 34 units (chosen: the Moon is not lost, LHS 1140 b is
not too large): Earth 34, LHS 1140 b 42, Mars 26, Titan 24, the Moon 20. The stars are not to scale with anything.

## The numbers and where they are from

Each was looked up on 2026-12-08 and is cited where it is in `atlas.ts`.

- The planets' mean distances from the Sun: NASA's Planetary Fact Sheet, metric
  (https://nssdc.gsfc.nasa.gov/planetary/factsheet/, "Last Updated: 13 November 2026"), the row "Distance from Sun
  (10^6 km)": Mercury 57.9, Venus 108.2, Earth 149.6, Mars 228.0, Jupiter 778.5, Saturn 1432.0, Uranus 2867.0,
  Neptune 4515.0. Its notes (planetfact_notes.html) say this is the average distance, the semi-major axis. Read in
  the page itself, fetched with curl and its table read as text.
- The Moon's distance from Earth: NASA's Moon Fact Sheet (moonfact.html, last updated 11 January 2024), "Semimajor
  axis (10^6 km) 0.3844", for its orbit about Earth: 384,400 km. Read in the page.
- Titan's distance from Saturn: NASA's Saturnian Satellite Fact Sheet (saturniansatfact.html, last updated 22 July
  2025), "Semi-major axis (10^3 km)" for Titan (SVI): 1,221.87. Read in the page.
- The radii, for the size of the discs: the volumetric mean radii of the fact sheets, Earth 6371.0 km (Earth Fact
  Sheet), the Moon 1737.4 km (Moon Fact Sheet), Mars 3389.5 km (Mars Fact Sheet), and Titan's radius in the
  Saturnian Satellite Fact Sheet, 2575 km. LHS 1140 b's, 1.730 Earth radii, is environment.ts's (R_EARTH, the IAU's
  nominal 6378.1 km), used as it is.
- LHS 1140's distance: Gaia DR3's parallax. The Gaia archive (https://gea.esac.esa.int/tap-server/tap/sync) gave, to
  an ADQL query of `gaiadr3.gaia_source` within 0.2° of RA 11.25°, Dec −15.27° with a parallax over 20 mas, one
  source: 2371032916186181760, parallax 66.8287 ± 0.0479 mas, G 12.65, proper motion 318.15 and −596.62 mas a year.
  The same parallax and proper motion are in Cadieux et al. 2024 (ApJL 960, L3, arXiv 2310.15490), table C1, as LHS
  1140's from Gaia DR3, with d = 14.9636 ± 0.0107 pc; the paper was read in its PDF with pdftotext. 1 / 0.0668287" is
  14.9636 pc, 4.617e17 m, 48.80 light-years. (SIMBAD did not answer a plain request.)
- LHS 1140 b's orbit: 0.0946 ± 0.0017 au, Cadieux et al. 2024, table D1 (read in the same PDF), as render/light.ts and
  cars-and-worlds.md have it. Its period there is 24.73723 ± 0.00002 days; the chart does not use it.
- The units are definitions, written from memory: the au, 149,597,870,700 m (IAU 2012, Resolution B2); the
  light-year, 299,792,458 m/s for a Julian year of 365.25 days; the parsec, 648,000 / π au (IAU 2015, Resolution B2),
  3.26156 light-years.
- Gravity, air, temperature, ground and which cars run are the game's own (sim/environment.ts, sim/land.ts,
  sim/physics.ts: engineRuns), used as they are.

## The colours

Each world's disc is its ground as the game draws it, and the ring round it is its sky at the horizon, so that the
disc is the place. Worked out once on 2026-12-08 with the game's own functions, and held by a test that works them out
again: the middle of the two colours of the world's ground texture (render/textures.ts: `L.FOREST` on Earth,
`L.REGOLITH` on the Moon, `L.MARS`, `L.TITAN`; `L.SNOW` on LHS 1140 b, whose noise leaves it a quarter of the way to
its second colour), decoded as a 2.2 power, times the light on a level surface at noon (render/light.ts: `lightAt` at
`SUN`, 51° up: the sun's beam on it and the light from above, at the picture's exposure), encoded again, as gl.ts does
it. The sky is `Lighting.horizon`, encoded the same way.

| World | Disc | Sky | What it is |
| --- | --- | --- | --- |
| Earth | #515c3a | #97a5b4 | its forest under a pale sky |
| Moon | #656464 | none | grey regolith, no air |
| Mars | #98603f | #d7b9a7 | rust dust under a butterscotch sky |
| Titan | #673c11 | #ffaa3c | dark sand under an orange haze |
| LHS 1140 b | #deb07c | #4c4e49 | snow, tan under a red star, and a thin dark sky (its 1 bar of nitrogen scatters little of a red dwarf's light) |

The Sun is white, as the game takes its light to be (`starLight` makes it one in every channel); LHS 1140 is #ffc384,
what `starLight` gives a black body of 3096 K against it. The bodies that the game does not draw are the menu's quiet
grey (#9db0bc). If the light changes (the To do of AGENTS.md: adaptation to the light's colour), these change with it,
and the test says so.

## The names and the sizes

The chart's lettering keeps the page's size on the screen however large the chart is drawn: the page measures the
chart and sets `--rem`, the page's rem in chart units (at 1280 by 720 about 20; at 390 by 844, the chart full width,
about 64). The names are placed again for it (`labelOf`): beside the disc on the side each body has (`label`), past
the ring. Drawn small (`SMALL_CHART`: a rem of more than 36 units), the chart names only the worlds, the custom world
and what a world goes round (the Sun, Saturn, LHS 1140); the other planets stay as dots, and the custom world's lines
and the note's second part are left out. How wide the lettering is was measured in Chrome (getComputedTextLength): the
capitals of Chakra Petch, bold and spaced as atlas.css has them, 0.57 to 0.79 em a character ("MOON" the widest), the
small letters 0.48 to 0.49: `EM_PER_CHAR` 0.8 and `SMALL_PER_CHAR` 0.52. The ring of the world the keys are on is
0.35 rem out, but no more than 18 units, so that on a phone the Moon's and Earth's rings do not meet.

## The keys and the card

← → go along the chart in the order of the distances from the Sun, a moon after its planet (Earth, Moon, Mars, Titan,
LHS 1140 b), and stop at the ends; ↑ goes to the custom world from any world, and ↓ or ← from it to LHS 1140 b, the
world nearest it; ↓ on a world stays. A click on a world or its name picks it; the Sun, the other planets and LHS 1140
cannot be picked.

`worldFacts(world)` gives the card: Body ("Moon of Saturn, its largest"), Distance ("150 million km from the Sun",
"384,400 km from Earth", Titan as Saturn, "1.43 billion km from the Sun", "48.8 light-years away"), Gravity and Air
with a bar against the most of the five (LHS 1140 b's gravity, Titan's air), By day, Ground (what the courses there
are on, from the land's names, and what lies round them: "Dust, frost or tarmac, among rocks"; on the card of a
custom world only, since 2026-12-14), Cars (those whose engine runs in that air, `engineRuns`; "Every car" or
"Electric only") and Driving, one line: how fast a corner is taken against Earth, the square root of the gravity's
share (a tyre holds in proportion to its load, and the pace goes so: cars-and-worlds.md), and then, since 2026-12-14,
what the driver sees and feels there (`DRIVING`; until then it said what the code does with the air, "no air for a
wing or to cool the brakes", which the user found to be the game's workings and not the world's):

- Earth: the grip and the jumps the cars were built for, and the only rain and fog (environment.ts: notOffered).
- The Moon: crests throw the car far and it comes down slowly (stages.md: a crest is a jump by the speed and the
  gravity); with no air a wing does nothing.
- Mars: the air is too thin for a wing, and dust storms hide the road (MARS_STORM).
- Titan: thick air drags on every straight and presses on a wing; the light is dim and orange (light.ts).
- LHS 1140 b: short, hard jumps on snow, under a star that never moves.

### What a world's card tells (2026-12-14)

`worldAbout(world)` (`ABOUT`) is what the world is, in two or three short paragraphs under its facts: the user asked
for "interesting facts about the planet or world" with some flavour, at more length than the rest of the menu. Each
fact and how it was read (WebSearch on 2026-12-14, its summaries of the pages named, unless it says from memory):

- Earth: nothing looked up; that only its air lets an engine run, and that rain and fog are Earth's alone, are the
  game's (environment.ts).
- The Moon: a day and a night of about two Earth weeks each (NASA, science.nasa.gov/moon: the Moon turns once a
  month); no air to scatter the light (NASA's Ask an Astrophysicist, 1998), from which the black sky at noon and the
  hard shadows follow, as the game draws them; regolith as rock broken by meteoroids (a summary of phys.org's
  "mysterious moondust", 2006: almost half of it is glass made by meteoroids); the smell of spent gunpowder (Gene
  Cernan and Charlie Duke, as space.com and others quote them); "three days" to reach it is Apollo's, from memory.
- Mars: "the colour of rust" is its iron oxide, from memory; carbon dioxide, a sixtieth as dense as Earth's air
  (environment.ts, which has where that is from); a butterscotch sky by day and blue round the Sun at sunset
  (Viking and Pathfinder, as JPL's PIA00917 and NASA's "what does a sunset look like on Mars" give them; Curiosity's
  blue sunset of 2015); the dust storm that covered the planet in 2018 (JPL: it had covered Mars by 20 June 2018,
  and Opportunity was lost in it).
- Titan: the only moon with a dense atmosphere, and its orange haze (ESA, sci.esa.int: "Science highlights from
  Huygens: hazy Titan"); "half again Earth's pressure" is 1.45 to 1.6 bar (Wikipedia and OpenStax differ);
  a thousandth of Earth's sunlight (the summaries of the Huygens accounts; light.ts has the same); lakes and seas of
  liquid methane and ethane near the poles, dunes of dark organic grains about 100 m high and hundreds of
  kilometres long round the equator, and icy bedrock (NASA's Titan facts and Cassini pages, Scientific American's
  "The moon that would be a planet"); Huygens landed on 14 January 2005 (ESA).
- LHS 1140 b: in Cetus, found in 2017 by MEarth (Dittmann et al., Nature; ESO's eso1712); 1.730 Earth radii and
  5.60 Earth masses, a year of 24.737 days (Cadieux et al. 2024, as cars-and-worlds.md has them); 48.8 light-years
  is Gaia's (above; the reports of 2017 said 40). That it keeps one face to its star is assumed (cars-and-worlds.md),
  and the card says "is thought to". Its surface has not been seen: the card says so, then what its density points
  to and what the climate models give (a world rich in water, ice with one open ocean under the star: Cadieux et
  al. 2024, the press release), as likely and not as known.

  Then the card says what the game has there, as it is, without the reasoning: "Where that ice meets the ocean it
  breaks into islands of old ice under fresh snow. Low dark growths spread over them and live on the red light."
  The user asked on 2026-12-14 whether the islands are natural or made, and left the choice open, allowing some
  science fiction where the game needs it. Chosen: natural, and of ice. A world with a tenth or more of its mass in
  water has no rock above its sea, so an island there can only be ice: the edge of the shell, broken up and
  grounded. That fits the ground the game already has there (snow on ice, cars-and-worlds.md) and needs no
  terraforming. The roads, the camps and the domes on every world are people's, which the game does not explain.

A world of the driver's own (an id with -g, -a or -t in it, environment.ts: ownWorld) has no distance; its Body is
what it is ("Earth with 25 m/s², air ×4"), and its Driving line is the corner and its air: none, under 0.1 kg/m³, more
than twice Earth's, or between.

## Tests and what was looked at

`test/atlas.test.ts`: every world is on the chart once and the custom world once; from each world and the custom
world the keys reach all the others and never a body that cannot be chosen; left and right walk the worlds left to
right in the order of the distances written again in the test from the fact sheets and the parallax; the planets'
drawn distances from the Sun are one straight line in the log of the table's distances, and b's from its star is on
it; the break says the parallax in light-years; at a rem from 12 to 66 chart units no two discs, rings, names, the
break's distance or the note meet, none leaves the chart, and no two worlds are so near that a click could find both;
each orbit goes through its body; the discs and skies are the game's ground and light to one in 255; the card's
distances, bars, cars (against `resolve(...).refused`), corners and ground; and the custom world's line. With Mars at
128 rather than 228 million km four tests fail; with Titan's disc one step redder in red, the colour test fails.

Looked at in headless Chrome (a page of its own, not the menu) at 1280 by 720 and 390 by 844, with each world focused
and with the custom world focused (with a world of the driver's own and without), and at 2× on the phone's size with
the Moon focused and Earth chosen. In Chrome's own boxes (getBBox) no two names meet and none leaves the chart at 1280
by 720, 1920 by 1080, 768 by 1024, 390 by 844 and 320 by 568; a click at each world's middle and just past its edge
picks it, and a click on a body that cannot be chosen picks nothing. Not looked at: the chart inside the menu (the menu
puts it on its map screen), hover, Firefox and Safari (the chart uses ResizeObserver, `paint-order` and
`vector-effect`), a touch screen.

## Not done

- The chart is drawn the same way at every width: on a phone it is about 330 by 190 pixels, readable, with the other
  planets unnamed. A taller layout for a narrow screen was not made.
- The ring marks the world the keys are on and the world chosen (thin, frost) at once; nothing moves between them.
- The custom world's disc is slate, whatever it is made from.
