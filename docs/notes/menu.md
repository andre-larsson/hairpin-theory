# The menu

The menu as it was made again on 2026-12-08, over the whole page: a hub and the screens it opens, the rally's own
screens in the same frame, and the picture of the choice behind it. Since 2026-12-11 it opens on a home of tiles, and
over a run on a pause (The home, the pause and the options, below): the hub is what is driven, before it is. Where a
passage below says that the menu opens on the hub, or that a setting of the page's is on the hub, read it with that
section. Since 2026-12-14 a row is there only where there is something to choose, a rally's screen is its briefing,
the pointer shows a card before a click, and the words were written again (A row for each thing to choose, the
pointer and the words, the last section): where an earlier passage tells of a struck row, a Rally, Mode or Event row,
the lab on the home, or the whole choice at every screen's foot, read it with that. The choice itself, its address and its rows are in
`game.md` (The choice and its address) and `cars-and-worlds.md` (A stage, a world and a car of the driver's own); the
chart of the worlds and a stage's route have parts of their own (`src/game/atlas.ts`, `src/game/route.ts`), and so have
the recommended setup (`src/game/recommend.ts`) and the setup's preview (`src/game/preview.ts`).

## The frame

Every screen has the same frame (`src/ui/menu.ts`, the CSS in `src/style.css` under "The menu"): a header with the
game's name and the screen's title (on the hub, the name alone and larger, with "Rally stages on five worlds."); the
list of rows on the left on a scrim, the one gradient on the page; a card on the right with what the focused row is
(a stage's route, facts with a bar for a share where there is one, a table, a note); and a line at the foot with the
whole choice ("EARTH · NORTH CUT · 6.4 km of gravel · FOUR-WHEEL DRIVE · rain, night") and the screen's keys. A row
is its label in capitals on the left and its value on the right, in the case it is written, so that its units are
right (km, kW, m/s²); the names of stages are written in capitals. The row the keys are on is lit by a lime bar cut at
a slant, the one mark of focus, which moves to the next row in 90 ms (at once for a driver who asks for less
motion); a row that steps shows ◂ ▸ at the ends of its value's room while it is lit, and keeps their room when it
is not, so that nothing that can be pressed moves (see A simpler menu); what is chosen is lime; what cannot be
chosen is struck, with its reason on the card. The setup's rows have a gauge of their steps, with the car as built
marked under its step. A "◂ Back" button at the upper left does what Esc does, for a finger.

The type keeps five sizes (2.6, 2, 1.35, 1, 0.85 and 0.75 rem) and the space five steps (0.25, 0.5, 1, 1.5 and
2.5 rem); the root's size follows the window (`clamp(12px, 1.45vh + 0.22vw, 24px)`), so the frame is the same at
1280×720 and at 2560×1440. Below 700 px wide it is one column: the card under the list and scrolling with it, the
picture dimmed whole, and the keys left out of the foot. While driving there is no panel but the brief before GO
and while paused: the HUD (`hud.md`).

## The home, the pause and the options (2026-12-11)

The user asked on 2026-12-11 for a menu around the racing in place of a list of settings, after a survey of the menus
of racing games (the user's document "Racing game menu design map": drive within a minute, short paths for what is
done often, the car in the picture, one look, Restart never buried in a pause, no mode hidden). Mockups of six
screens were made with codex (`out/mockups/v2`, not in git); the user said they need not be followed exactly. This is
the first part: where the menu opens. The fourteen rows of the hub were three kinds of thing in one list: what to
drive, how the car is, and the page's settings.

- The home, where the menu opens with nothing behind it: tiles. A wide one, lit, is the choice as it is ("Drive", or
  "Drive again" with its best time once there is one): Enter drives it. Under it, two by two: Stage of the day
  (today's stage, its best time or "No time yet"), Rally (the rallies; the one chosen, once one is), Time trial (Free drive until 2026-12-14; any
  world, stage and car) and School (the next lesson, and how many are passed). At the foot, small: Options and Lab.
  The counts on the tiles are the lists' lengths. There is no card: the car stays in the picture. The keys move over
  the tiles in two directions and stay at an edge. A tile chooses on Enter and not as the keys pass it, so the
  picture behind is not built again for each tile passed.
- Stage of the day and Time trial open the hub with that event chosen; Rally opens the list of the rallies alone, on
  the one chosen or the first, and Enter there goes on to the hub. The hub's title is the event's (Time trial,
  Rally, Stage of the day). Esc on the hub goes back to the home and keeps what was set, so the wide tile then
  drives it; Esc on the list of rallies puts back what was chosen.
- The hub keeps START, Event, World, Stage, Car, Setup, Assists, Weather and Time of day. The school and the lab are
  the home's; the field of view, the shake and the rumble are the Options screen's, which has a Done row.
- The pause, where the menu opens over a run or over a rally's screen: Resume, Restart stage, Assists, Options and
  Main menu (since 2026-12-18 also Run setup: see Run setup on the pause), with the stage's card. Restart is what Enter does on a paused run (`again` in `src/main.ts`); in a rally
  it is struck, with "A stage of a rally is driven once." Main menu opens the home over the run, which stays paused
  behind it until another starts (the wide tile then says "The paused run ends"); Esc there is the pause again, and
  on the pause the choice is the run's again, whatever was set on the way.
- Each screen goes back to the screen and the row it was opened from: the state's `opened` is a stack of those
  (before, each screen had one parent). The first screen is the home or the pause; Esc on it goes back to the run if
  there is one.

Made in `src/game/menu.ts` (`homeLines`, `gridOf`, `tileStep`, `pauseLines`, `optionLines`; a row has `detail`, `tag`
and `size`, a screen `tiles`; the context says why a run cannot start again), drawn by `src/ui/menu.ts` (a tile is a
button of its own shape, lit itself; a card with no title is not drawn) and the CSS under "the home's tiles".

Tests (`test/menu.test.ts`): the home's tiles and their sizes, the wide tile's words with and without a best time, the
counts, the keys over the tiles and at the edges, that moving chooses nothing, each tile's screen and Esc back to the
tile, the rally list from the home and Enter on to the hub; the hub's nine rows; the pause's rows, Restart asked for
and struck, the assists and the options from the pause and from the hub and back to their rows, the home from the
pause; and the random walk, now 6000 keys, after each of which the way to the screen starts at the home or the pause
and passes no screen twice; and a walk of 3000 from the pause, where the choice is the run's each time the walk is
back on it, and which asks for resume, restart, back and drive. With an error put in on purpose each failed: a key up or down that loses its column,
Restart not struck in a rally, a tile that does not choose its event, Esc that comes back on another row.

Seen in headless Chrome on 2026-12-11 (`tools/shot.mjs`): the home at 1280×720, at 2560×1080 (with the Rally tile lit)
and at 390×844 (the tiles two by two, a tile's figure under its lines), the pause and the options over `?stage=0`
at 1280×720, the pause at 390×844 (its card under its rows), and the list of rallies. `npm run smoke` passed: it opens on the home, goes to free drive by its tile,
finds the pause over a run and over a rally's service, starts the stage again with Restart (another car, counting
down, then the clock from nothing: headless Chrome takes some 20 s over the countdown), sets the field of view, the shake and the assists from the
pause, and reaches the stage of the day's hub through the pause and the home. Not seen: the home with a best time or a rally chosen (tested as data only), a real gamepad, Safari.

What was not done then is listed under the next part.

Since 2026-12-12 the home has a sixth tile, Practice ("Any stage · No rivals · any setup"), after Time trial (then Free drive): it opens what is driven
as practice (`game.md`, Practice), titled Practice; Time trial opens it against the clock. What is driven has a last
row, Mode (Against the clock or Practice), but in a rally and on the stage of the day; and the pause has a Setup row
in practice, after Restart stage. The tiles stand two by two, so School is alone on its line, and the small ones
(Options, Lab) start a line of their own, as the keys go (before, the grid put Options beside School while the keys
had it under). Seen at 1280×720 and 390×844: the home with Practice focused, and what is driven as practice with its
Mode row; before, at 390 the tile's value ("No clock to beat") was cut, so it is now "Any stage".

## The result of a time trial, and the hub as the briefing (2026-12-11)

The second part of the menu around the racing (see The home, the pause and the options).

- The result: when a time trial's run is over (3 s after the line, where the line under the picture used to be all
  there was), a screen opens over the car where it stopped. Its title is the time; under it, "A new best · −1.2 s",
  "A first best time", or how far it was from the best and what the best is. The rows are Retry (lit: Enter drives the
  stage again, as Enter did before), Next stage (the stage after this one in the list of stages, with the same car
  on the same world: the open stages, this world's landforms and the domes in a round, or the test tracks in theirs;
  struck for the stage of the day and a stage of the driver's own, with why), Watch replay and Main menu. The card
  has the stage, the car and the world, the time, its penalties, the best as it was before the run, each split and
  the finish with its difference from the best run's time there (a best from before splits were kept has none, and
  then the column is not drawn), and the rivals' places with the driver's row marked. Its note says where a run keeps
  no best time (the autopilot drove; a run for testing or from along the stage) or that the best was set with other
  assists.
- Esc puts the result away: the car and the line with its keys, as before; Esc there brings it back (it opened the
  menu). V on the result is Watch replay. A replay that is left goes back to the result, on its Watch replay row;
  Enter in a replay drives again, as before. Main menu is one way: with no run in progress the picture follows the
  home's choice, so the run could not be kept behind it.
- Not for a rally: its stages go on to the next, the service and its own result.
- A lesson of the school has the same screen, 3 s after its verdict is said (`VERDICT_HOLD` in `src/main.ts`,
  chosen): the title is "Passed" or "Not yet", with the verdict's figures under it; the rows are Retry, Next lesson
  (struck after the last), Driving school (the list, on this lesson, over the home) and Main menu. Passed, Next
  lesson is the lit action and the keys open on it; not yet, Retry. The card is the lesson's, as in the list (since
  2026-12-31 with the answer to its question first, and Next lesson starts the lesson: `game.md`, The steps as a
  submenu). A
  lesson judged by a figure on a test track is judged while the car still moves: the screen opens over it, paused.
- The hub is the briefing. No screen was put between START and the countdown: it would cost a press before every
  run, and the hub is already the screen before a drive. Its card has the stage's route, the car, the best time, the
  world in figures and now, always, the line of what the world does to the driving (it was the World row's note; a
  custom world and a dome's air have none written). The Event row is gone from a single stage's hub, since the home's
  tiles choose the event and the hub's title says it; a rally's hub has a Rally row in its place (← → through the
  rallies, Enter to their list). The Event screen is the list of the rallies only.

Made in `src/game/menu.ts` (`Finish`, which the page fills at the line with the best as it was before the run, since
the store holds the new time by then; `resultLines`, `nextStage`, `resultCard`; `openMenu`'s fifth argument opens on
the result, a third first screen beside the home and the pause; the act `replay`) and joined in `src/main.ts`
(`showResult`, opened from the frame after the tick that ended the run).

Tests (`test/menu.test.ts`): the title, the words under it for a new best, a slower run, a first time and a run that
keeps none; the splits' differences as sums done by hand (80 − 81.5, 170.25 − 169, 250.5 − 252); a best without
splits; the acts of Retry, Watch replay and Esc; Next stage through the whole round of stages on Earth and back to
the first, onto Titan's landform, from one test track to the next, and struck for the stage of the day and a stage
of the driver's own; Main menu with nothing under it; a walk of 1500 keys from the result; the hub's rows with and
without a rally, the Rally row's steps and its list; and the card's lines on Earth, on the Moon, on a custom world
and under a dome. With an error put in on purpose each failed: a split set against the next split's best, Next stage
offered for the stage of the day, the round stopping at its last stage, Main menu stacked over the result, the
difference of a new best with its sign turned; the dome's card with the world's line, the Rally row stepping through
every event, and that row on a time trial's hub.

Seen in headless Chrome on 2026-12-11: the result at 1280×720 of a run by the autopilot from just before the finish
of NORTH CUT and of CRATER RING (the time as the title, the rows, the card with its note that no time is kept; a run
from along the stage has no splits and no rivals' places, which would mean nothing). `npm run smoke` reads the
result as data, puts it away with Esc and brings it back, watches the replay from it and comes back to it on its
Watch replay row. With `--ghost-shot` the smoke drives a stage of the driver's own three times with a made-up gamepad
and reads each result; their pictures were looked at: the first, the time over "A first best time", with the splits,
the driver eighth of eight in the standings and Next stage struck (a stage of the driver's own has none); a faster
one, "01:41.3" over "A new best · −24.0", with a row "The best before 02:05.2" and each split against it (−7.9,
−16.0, −24.0); and a slower one, "02:43.6" over "+62.4 on the best, 01:41.3", with a Best row and each split against
the best's (+20.7, +41.5, +62.4).

## The rest of the menu around the racing (2026-12-11)

The third part, which ends what was proposed (see the two parts above), with step 4 of `docs/PLAN.md`.

- A first visit drives: with no last drive kept, the bare address opens on one wide tile, DRIVE, a sprint of the first
  stage on Earth (2.2 km, "A sprint to begin with"), and under it a small one, Menu, which opens the home with the
  stage whole. Enter drives at once. One way: the home has nothing under it.
- The last drive is kept between visits (`src/game/last.ts`: the choice as its address would name it, under
  `hairpin-theory/last` in the browser's storage), each time the menu drives a choice. A later visit opens on the
  home with it, so the wide tile drives it again with its best time. A run named by an address is not kept, nor a
  lesson.
- Until 2026-12-14 (see A simpler menu), the build was a car of the driver's own (step 4 of the plan): under the four cars, a fifth, "Your car", which is
  one of the four with its mass, its power and its tyres' grip built otherwise. Enter on it opens its screen: Based
  on (← → through the cars that run here), Mass, Power, Tyres' grip, Reset and Done, with the car's card (its
  power, mass and power per tonne move as they are set). The four are as built: choosing one leaves the driver's own
  in the garage (the state's `garage`), and going back to the fifth row puts it on again. Not built yet, the row
  says so, chooses nothing and is the way to the build of the car that is chosen. On a world whose air refuses the
  car it is based on, it is struck with the reason. The hub's Car row says "Your car · Rear-wheel drive", and its
  ← → go through the four as built and, once it is built, the driver's own. The setup's screen has none of it.
  Enter and Done on the build go back to what is driven, Esc to the cars, where Esc puts back what was when the cars
  were opened, as on the map and the custom world. An address still names a build as `?mass`, `?power` and `?grip`
  on any car; the garage is the menu's, and is not kept between visits apart from the last drive.
- A clear button to choose a world (step 4): the world's card has a lime button, "Choose Mars" (or "Set the custom
  world"), which does what Enter does; a screen's `confirm` says it, and only the map has one.
- The stages as picture cards (step 4): a time trial's stages are tiles, two by two, each with a picture of its
  course on the world that is chosen behind its name, and over the name what it is: Stage, On the Moon (a landform),
  Under a dome, Your own, Test track. So the two under a dome say so on a picture of the dome. Over the tiles,
  small: Direction, Length and Test ground, which Enter changes. The keys move in two directions and choose as they
  go, as the list did; the card keeps the route and the best time. A rally's stages are rows to read, with the
  stage's picture on the card (until 2026-12-17: The choice drawn live in place of pictures). The pictures (`src/pictures/`, named `north-cut.moon.jpg`: every course on every
  world and a landform on its own, 42 JPEGs of 480×270) are taken by the game itself with `tools/pictures.mjs`
  (the chase camera some way along the stage, nothing over the picture, in the electric car off Earth). They follow
  the world, not the weather, the hour or a custom world's air; a test track and a stage of the driver's own have
  none.
- A rally as a path: over the rows of a rally's hub, its list, its tyres, its service, its result and the pause over
  it, a strip of its stages in order with a service between the loops and the finish (`rallyPath` in
  `src/game/rally.ts`); what is driven has its time and a frost line, where the rally is now is lime, and the rest
  is ahead.
- The aids while driving: the gamepad's d-pad goes through the anti-lock, the traction control and the steering
  help (▴ ▾), and sets the one it is on a level down or up (◂ ▸); on the keys 1, 2 and 3 step each a level up and
  from High round to Off (`stepAssist` in `src/game/assists.ts`, `quickAid` in `src/main.ts`). Until 2026-12-14 the
  anti-lag came after them where the engine has a turbo, and 4 turned it on and off; it is the setup's now (The
  anti-lag in the setup, below), and 4 says "The anti-lag is set in the setup." What is set is said
  for 2.5 s under the picture ("Traction · Low"), is kept as the menu's is, and a run in which it changes keeps no
  best time, as from the pause. Not an overlay of rows: one line, so that nothing covers the road.

Tests: `test/last.test.ts` (six choices kept and read back the same, the last kept is the one read, a first visit
and a store with something else give none, a store that refuses is no error); `test/menu.test.ts` (the first
visit's two tiles, its keys, Enter driving the sprint and the home with the stage whole; a lesson's result with its
titles, its action by the verdict, the next lesson asked for, the last lesson's struck row and the school's list
over the home; the build's rows, its card's power by the step, Esc and Done, Reset; the map's button and no other
screen's; a picture named for each course whichever way and however far, a file for each and none besides);
`test/rally.test.ts` (the path's count of steps for every rally, the services' places, and a walk through the
phases by hand with one step now, those before done and those after ahead); `test/assists.test.ts` (a step stops at
Off and High, round it goes Standard, High, Off, Low, Standard).

Seen in headless Chrome on 2026-12-11 (`tools/shot.mjs`, and the smoke's `--menu-shots` and `--service-shot`): at
1280×720 the first visit, the map with its button on Mars, a rally's hub with its path and its service after two
stages (the two behind with their times, Service lime, the rest ahead), the build, the stages' tiles on the Moon (two
by two under the three small ones, the two domes with the dome in their pictures, the lit tile framed in lime), the
home after the tiles' columns changed, and a lesson's result ("Passed", by the autopilot); at 390×844 the first
visit and a rally's hub (the path runs off the right edge and scrolls). The 42 pictures were looked at on sheets.
`npm run smoke` passed: it finds the first visit and goes on to the home, sets the traction control with the key 2
and the anti-lag with 4 while the stage counts down, sets the traction control from a made-up gamepad's d-pad (held
over 0.7 s: headless Chrome's frames are slow), finds a tile in the grid of stages, builds the driver's own car from
the cars, opens a later visit on the last drive, and reads a lesson's result. The stages' tiles at 390×844: two by
two with their pictures, and the three small ones a third of the width each, the value under its label (on one line
the third was cut at the edge). Not seen: Safari, a real phone, a real gamepad.

The cards' pictures and the aids' panel (2026-12-11, after the rest). A car's card has the car's picture
(`car.classic`: the four from their front quarter at one place of NORTH CUT, taken by `tools/pictures.mjs`; the
driver's own car has the picture of the car it is built from), and a world's card on the chart the picture of NORTH
CUT on that world (a world of the driver's own: the one it is based on). While the aids are set in a drive, with the
keys 1 to 3 or a gamepad's d-pad, a panel is up at the foot on the left for 4 s after the last press (`aidPanel` in
`assists.ts`, the HUD's `aids`): the three aids (and, until 2026-12-14, with a turbo, the anti-lag), each with its level, the one the keys
are on lime with a lime rule before it, and under them how they are set with the device that drives. It takes the
place of the line that was said at the message's place, over the car. Tests: `test/menu.test.ts` (each car's and each
world's card names a picture that is a file, 46 files and none besides), `test/assists.test.ts` (the panel's rows
written out). Three errors put in on purpose each failed a test. Seen at 1280×720: the cars with the rear-wheel
drive's picture on its card, the chart with the Moon's picture over its facts and the button under them in view, and
the panel during the countdown with Traction High in lime; at 390×844 the panel is at the top on the left, over the
sky and clear of the car (at the foot it lay over the car's tail).

Pictures in the weather and at the hour, and a garage (2026-12-11, last). A stage's picture follows the weather and
the hour chosen, as that stage has them: `pictureOf(def, world, conditions)` names "north-cut.earth.rain.night", and
a clear day is the picture as it was. There is one for each combination the game offers (written out in the test:
rain and fog on Earth's open courses, with no rain on snow; dust on Mars's; a low sun and night on the open courses
and landforms of the four worlds that turn; none under a dome, whose picture stays), 103 of them, taken by
`node tools/pictures.mjs --conditions`. They are files of their own that the page fetches when a tile shows them.
Until 2026-12-14 (see A simpler menu), the driver's own cars were up to three (`GARAGE_MOST`, chosen): `MenuState.cars`, each one of the four built
otherwise, and `slot`, the one the build screen builds. Under the four cars as built there is a row for each, "Your
car", "Your car 2", "Your car 3", and, once every one is built, a place not built yet for the next. Choosing one
drives its build; Enter builds it; a car as built leaves them as they were; the hub's Car row goes through the four
and all of them. They are kept between visits (`last.ts`: `loadGarage`, `saveGarage`, under `hairpin-theory/garage`,
each read back by the rules of an address), and a choice whose build is not among them (an address, the last drive)
takes a place not built yet, else the first's. Tests: `test/menu.test.ts` (three cars built one after the other, each
its own build and best-time key, the hub's row through seven, a later visit with the cars kept; the pictures' files
against the list written out, and every tile's picture in every weather and at every hour on every world a file),
`test/last.test.ts` (the garage read back, junk, no more than three). Three errors put in on purpose each failed a
test. Seen at 1280×720: twelve of the pictures on a sheet (a low sun, night with the car's lamps on the road, rain,
fog, the dust of Mars, the Moon's low sun and night; a night's picture is nearly black but for the lamps, as the night
is), the stages' tiles in fog, each with its fog and the two domes clear, and the cars with two of the driver's own
built and a place for a third ("Your car · Four-wheel drive", "Your car 2 · Front-wheel drive", "Your car 3 · Not
built yet"), which the page kept in its store.

In WebKit, and more in the smoke (2026-12-12). `node tools/webkit.mjs`, after a build, walks the menu in WebKitGTK's
MiniBrowser on a virtual display, with keys sent from a page of its own (`tools/webkit-walk.html`), and takes a
picture of each of ten steps into `out/webkit/`: a first visit, the home, free drive's hub, the stages' tiles, the
cars, a drive with the traction control set by the key 2, and the pause. Seen: every step on the screen it names, no
script error, and the screens drawn as in Chrome (the tiles, the cards with their pictures and routes, the HUD). It
is WebKit on Linux, the engine of Safari, not Safari on a Mac or a phone. `npm run smoke` now also opens a later
visit's cars (the driver's own car built earlier in the run is there, kept in the store, with a place for a second
under it) and the stages in fog (six tiles name the fog's picture and the page has drawn six, the two domes are
clear).

Not done:
- A drivable hub, unlocks and a voice in the menu were left out on purpose (the first proposal says why).
- Safari, a real phone and a real gamepad cannot be tried from here: the user's to see.

## The screens

- The hub: RESUME (while a run is in progress), START, then Event, World, Stage, Car, Setup, Weather and Time of
  day, each with what is chosen. ← → step through each where that makes sense (the five worlds as they are, a time
  trial's stages, the cars, the presets of the setup, the weather and the hours); Enter opens the row's screen. The
  card is the stage: its route, its length and ground, the car, the best time with it, and the world in one line.
  Between Setup and Weather, Assists: the driver's aids, "Standard" or what is not ("TC Off"); Enter opens their
  screen, each aid on a gauge of four levels with Standard marked (game.md: The driver's aids at their levels).
  Under those, headed Gamepad, Rumble: how hard a gamepad's motors turn, Off and 25% to 100% (picture-and-sound.md:
  The controller's rumble). Seen at 1280×720: the hub's thirteen rows fit. Under it, headed Sound (since
  2026-12-14): Co-driver, Other sounds, Under calls and Calls (picture-and-sound.md: The co-driver's level, the
  rest's, and when the calls come).
  Under them, headed Camera, FOV: the field of view of the cameras that follow the car, 40° to 80° from top to
  bottom by the degree, the chase camera's at rest (until 2026-12-14 said as Standard and 1° to 20° more or fewer;
  see A simpler menu), on a slider with 60° marked (`cameras-replays-ghosts.md`,
  The field of view); and Shake: how far a hit or a landing turns the picture, Off and 25% to 150% by quarters on a
  gauge with 100% marked (The arm, the neck and the shake). Each is stepped with ← →, Enter or a click, and stops at
  its ends. The slider (since 2026-12-11, as the user asked: before it the field of view went by 5° on a gauge of
  nine) is a track as long as the gauge of nine, filled from its left end to the degree set, with a mark there; a press
  on it, or a drag along it, sets the degree nearest the pointer (`slideMenu`), and an arrow key held down goes on
  by the keyboard's repeat, there only (`pressMenu`'s `repeat`: elsewhere a held key would run through the worlds,
  building the picture for each). The gamepad's d-pad steps it a degree a press; it does not repeat. They are the page's and not the choice's (`src/game/prefs.ts`): the state holds them apart from what Esc
  puts back, the page keeps them in the browser's storage when they change, and the foot and the address do not
  change with them. The picture behind the menu takes the field of view as it steps, so the driver sees what it
  does (over a paused run, through the camera that was driving); the shake shows only in a hit. They are on the
  hub so that they can be set over a paused run and RESUME goes on with them. "Camera shake" in one label was cut
  short where the row is lit at 1280×720 (its ◂ ▸ and gauge take the room), so the heading says what it shakes;
  "Field of view" would be cut beside its gauge of nine whether lit or not, so the label is FOV and the card's note
  says it in words.
- Event: the time trial, the rallies, the stage of the day. The card says what each is.
- World: the chart of the worlds fills the screen, with the card over its right side. ← → go through the worlds by
  their distance, ↑ ↓ to the custom world and back; a click on a body focuses it and a second click is Enter. On a
  narrow screen the chart is small, so its rows are drawn under it as well, to read and to tap.
- Custom world: the world it is based on, gravity, air, temperature, Reset and Done.
- Stage: the direction, the stages, those under a dome, and the stage of your own (which opens its screen). The
  card has the route, the length, the ground, the climb and the descent, and the best time. In a rally its stages,
  by section, to read. Since 2026-12-18 the stages are on shelves (The stages on shelves, below).
- Own stage: its surface, length, layout, corners, width, hills, crests, what is in the road and the trees.
- Car: the four cars with their power. The card has power, mass and power per tonne as the car runs here (in the
  driver's build, and set up for the gravity when the choice says so), each with a bar against the largest of the
  four.
- Setup: the preset (recommended for this world, Stock, or your own), whether the car is set up for the world's
  gravity, the rear wing, the setup's five and the build's three. The preset's card has what the recommendation
  sets; each row's card has why.
- A rally's tyres for a section (START SECTION first, then the tyres and the spares), its service (a row for each repair,
  Leave or Repair, then DONE, with the minutes as a bar against the budget), and its result (the stage times and
  the standings as a table, the driver's row marked). They are built in `src/main.ts` as the same `Screen` and drawn
  in the same frame.

## How the menu is made

The menu is a pure state machine in `src/game/menu.ts`, so the tests run it in Node: `openMenu(choice, running,
fresh)` gives a state, `pressMenu(state, key, context)`, `clickMenu` and `pickBody` give the next state and what the
page is to do (nothing, drive, resume, back), and `screenOf(state, context)` says what to draw: the title, the rows
(an id, a label, a value, whether it steps, a gauge, a group, a reason it is struck, whether it is chosen, whether it
is an action), the focused row, the card, the chart's state, the foot and the keys. The context is what the page
knows and the menu does not: today, whether something is behind the menu, the best times, and the route of a stage.
`src/ui/menu.ts` draws a `Screen` and says what was clicked; it knows nothing of choices.

The state keeps the choice, the preset, the driver's own setup, the custom world and the time trial's stage, and a
stack of these as they were when each screen was opened; and apart from them the driver's settings for the page
(the cameras' field of view and shake), which `openMenu` is given and the page keeps when a key changes them. On a screen where the driver chooses one thing (event,
world, stage, car) Enter keeps it and Esc leaves it as it was. On a screen where the driver sets things (custom
world, own stage, setup) every change is kept; Enter there (and DONE) goes back to the hub, and Esc goes back one
screen. A click on a row that steps steps it; a click elsewhere is Enter.

The page joins it (`src/main.ts`): the keys (arrows or WASD, Enter, Esc) and the gamepad's d-pad, A and B go to the
open screen; START drives the choice and writes it into the address as before. A run is in progress when the driver
started it (START, or an address that names a run) and it has not reached its result, or while a rally is under way.
With one in progress, or with a rally's screen behind the menu, the hub has RESUME and Esc: RESUME goes on, Esc goes
back to the run as it was, paused, or to that rally screen. `window.hairpin.menu()` gives the open screen as data
(its id, title, focused row, rows, card, foot and keys; null with none open) for `tools/smoke.mjs`.

## Choosing, and the picture behind

With nothing in progress behind the menu, the picture follows the choice: 350 ms after the choice last changed, the
stage, the world, the weather, the hour and the car of it are built (`begin`), and nothing starts. With a run in
progress the picture is that run, paused, and it is not touched until START. Behind the menu with nothing in
progress, the camera swings slowly from one side of the car to the other behind it (the chase camera with a look of
±1.1 rad, about 40 s a swing, a little above the car and a little nearer), and stands still for a driver who asks for
less motion. It does not go all the way round: in front of the car the banner at the start fills the picture. All
these numbers were chosen, as they looked.

A route on a card is made from the road alone (`buildStage` on the course on the world's land, or on a dome's
floor), which is far quicker than the whole stage, and kept for each course and ground.

## The recommended setup, as the menu holds it

`recommendedChoice(choice)` in `src/game/choice.ts` is the choice with the wing and the setup that
`recommendedFor` gives for its car, world and ground (for a rally, its first stage's), and `presetOf(choice)` says
whether a choice's wing and setup are that recommendation, the car as built, or the driver's own. A bare address
opens on the recommendation for its choice, and a fresh menu holds it: while the preset is "recommended", it follows
the world, the stage and the car as they change. A change to the wing or the setup makes the preset "own" and is
kept, so that stepping the preset goes own, recommended, Stock and back. An address that names a run keeps what
it names: the address's meaning (`choiceOf`, `paramsOf`, `resolve`) is as it was.

Since 2026-12-15 the fan car's setup has a row more, under Fans: "Fan force", from 50% to 400% of the stock force, its
steps past what the fans can press with in the run's air left out (on Earth only 50%, 75% and Stock). Its card says what
the fans press with, in kN and as the car's weight, and the most they could in this air (`driving.md`, The fans' button).
It is part of the preset (Stock and the recommendation are Stock) and of the lab's panel. Seen in headless Chrome: the
row at 200% under Titan's dome, "5.4 kN, 3 × its weight", "19.6 kN, 11 × its weight" the most.

Since 2026-12-17 the setup's screen says under its title the car and what it weighs as set up, with its kit, its
motors and battery and its build ("Electric · 1062 kg" on Titan), and an electric car's setup has a row more, under
Power: "Motors", with the battery (as "Motors, battery" the label was cut short beside its value), five steps named
by what they are there ("11.2 kW · 5.5 kWh" as built on Titan), Stock in the middle (`cars-and-worlds.md`, The
motors and the battery as a setting). Its card says the motors' power, the pack
and how long it feeds them flat out, and the car's mass and power per kilogram, and its note what a step does. The row
of the gravity's setup has two rows more in its table, Battery and Mass (with the kit), as on Earth and for the world.
The recommendation's card has a line for it ("Stock motors and battery, 14.8 kW and 6.61 kWh: sized for the gravity
here, and flat out for 25 minutes." on the Moon). It is part of the preset and of the lab's panel.

## Tests and what was seen

`test/menu.test.ts`: the hub's rows and what Enter and Esc do with and without a run behind; stepping the worlds,
the cars and the weather from the hub; the lists to choose one from (stages, domes, the cars on the Moon, the car
card's bars); the event screen, the time trial's stage kept through a rally, the stage of the day struck where it
cannot be driven, and a rally's stages to read only; the map's order and the custom world; the setup's presets, the
recommendation that follows the world, an address that keeps a steep wing as the driver's own on the Moon, and the
wing's gauge; a stage of your own; the camera's shake and the field of view (their steps and gauges, stopping at
their ends, the choice, the foot and the other setting the same as one steps, kept through Esc on a screen that
puts the choice back, opened on what the page kept, and from a number between the steps to the next); the field of
view's slider (a press at a share of it sets the degree nearest there, from any row, past its ends at its ends, and
on a row that does not slide only moves the keys; a held key goes on there only, not on the worlds or the shake);
and 1500
random keys and clicks, after each of which the screen has its focus on one of its rows, the stack is as deep as the
screen, the choice resolves, a recommended preset is the recommendation, and the shake and the field of view are
each one of their steps. `test/prefs.test.ts`: the two kept and read back at each pair of steps under one key; a
first visit's where there is no store, nothing in it or not a step; and each read on its own, so a store from before
the field of view (only the shake) keeps its shake, and one setting that is not a step leaves the other as it was
kept, the steps of 5° kept before the slider read back as they were. With an error put in on purpose each failed:
a press on the slider cut down to a degree rather than to the nearest, a held key going on on every row; and before
it, the shake's step made through the choice, the row going round
past its ends, any number read back from the store; for the field of view, the step going round past its ends, a
step that puts the shake back as it was on a first visit, any number read back, and one setting that is not a step
dropping both.

Seen in headless Chrome (`tools/shot.mjs`), at 1280×720 and 390×844: the hub, the event, the map, the custom world,
the stage, the stage of your own, the car, the setup, a rally's tyres (`?rally=forest-hills`) and a paused run's hub
(`?stage=0` and Esc); a rally's service and its result, driven there with `?rally=forest-hills&at=9000&auto=1`
(each stage starts 10 m before its finish; headless Chrome runs the race many times slower than the clock, so each
stage was given 60 s); and the swing of the camera at its two ends. Going back was checked with the page's hook: Esc
then RESUME on a rally's tyres comes back to them with the focus kept, RESUME on a paused run's hub goes on and Esc
leaves it paused, and START writes the choice into the address. The user saw it on an RTX
4090 in Chrome and Firefox on 2026-12-09 (`docs/PLAN.md`). Not seen: Safari, a real gamepad and a finger on a real
phone.

## Joined (2026-12-08)

The chart of the worlds (`menu-atlas.md`), a stage's route (`menu-route.md`) and the recommendation
(`menu-recommend.md`) are their own parts; the menu was first seen with stubs of them. Joined, and seen in headless
Chrome: at 1280×720 the hub, the chart on Earth and on LHS 1140 b (the chart takes the space beside the card, which
covers no world), the stage with its route, the setup on Earth (the set up row struck) and on the Moon (the table of
the car as on Earth and as set up), the custom world and the event; at 390×844 the hub, the chart with its rows under
it, the stage and the setup. A world's card has each fact once and how it drives as its note; a stage's card leaves
the climb and the descent to its route.

`npm run smoke` drives it from `window.hairpin.menu()`: the hub on the bare address; the picture following the choice
to the Moon with nothing started and no address written; the chart, where ← → choose and Esc puts the world back;
RESUME going on with the race behind the menu; the Moon's cars with the three struck and why; a stage chosen from the
list; ten changes of stage with the graphics card holding what it held; the setup's preset going from the
recommendation to the driver's own with stiffer springs; a rally's tyres, its service with a damper to repair, Esc
from the service to the menu and back, and its result; and from the address a stage the other way, the stage of the
day, a landform, and a stage, a world and a build of the driver's own.

The camera's shake, seen in headless Chrome on 2026-12-10 (`tools/shot.mjs`): the hub at 1280×720 with the row
lit at 75% and its note on the card, over a paused run (`?stage=0` and Esc: RESUME first, ten rows), at 390×844,
and at 2560×1080, a window of an ultrawide's shape, where the type is larger and the card holds the note's three
lines just above the foot (the first note, of five lines, ran under it, so it was cut to that). `npm run smoke`
sets it to 75% over a run, sees it kept in the browser's storage with the foot and the address as they were, and
the page loaded again opening with 75%.

The field of view, seen in headless Chrome on 2026-12-11 (`tools/shot.mjs`): the hub at 1280×720 with the row lit
at +10° and at −20° (the picture behind the menu, the camera going round the car, wider and narrower with it), at
2560×1080, where the card holds the note's three lines just above the foot (a first note of four lines at 1280×720
was cut to that), and at 390×844, where the row and its gauge fit (the card is under the list; its note there was not looked at). `npm run smoke`
sets it to +10° over a run and sees the picture behind the menu 10° higher at once
(`window.hairpin.fov()`), the two settings kept in the browser's storage as `{"fov":10,"shake":0.75}` with the foot
and the address as they were, and the page loaded again opening with both. Since the slider, the smoke sets +2° with
→ →, then presses the mouse on the slider a quarter of the way along (−10°) and drags it to three quarters (+10°),
and on the page loaded again puts it back to Standard with a press at its middle. The slider seen at 1280×720
focused (+3°) and not (−7°, with its fill from Standard) and at 390×844 (+7°, the row as wide as the list): its
track stood at the same place focused or not, at Standard and at +3° (134.9 px from the left at 1280×720), as it
did not before its ◂ ▸ kept their room and its degrees a width as wide as "Standard". The smoke set it with the
mouse and dragged it, and then timed out further on, on a machine loaded by another job; its last whole pass was
before the slider.

Fixed after a review: a struck row does not step (on Earth the set up row changed the best time's key); a number
between the steps (`?mass=1.1`, `?gravity=4.2`) is shown and steps to the step past it; more air on a world with none
is not a custom world.

## A simpler menu (2026-12-14)

As the user asked on 2026-12-14:

- **No car of the driver's own.** "Remove the 'Your car' section entirely, only keep the premade cars for now to
  simplify." The cars' screen has the four as built and nothing under them. The build screen, the garage and its
  store are gone (`MenuState` has no `cars`, `slot` or `garage`; `last.ts` no `loadGarage` or `saveGarage`). The
  hub's Car row goes through the four, and a car chosen there or on the cars' screen is as built. An address still
  builds a car (`?mass`, `?power`, `?grip`, for testing), and the hub's row then says "Four-wheel drive · built
  otherwise". The last drive is kept without a build: one kept before is read as the car as built. A garage kept
  under `hairpin-theory/garage` by an earlier visit is left in the store and not read.
- **Time trial.** The home's tile Free drive is called Time trial; its id stays `free`.
- **The back button at the upper left**, first in the head (before the game's name and the title), a little larger
  (padding 0.5 by 0.75 rem, type 0.85 rem). The head's gaps are its parts' own margins, so a screen with no back button
  (the home) has no gap where it would be.
- **Nothing that can be pressed moves.** The ◂ moved when the rumble went from 100% to 75%, as the value's room
  shrank. Now a row that steps (the `steps` class) keeps its ◂ ▸ room focused or not (unfocused they are hidden). Its
  value takes the room after the label, with the ◂ at its start and the ▸ at the row's end. A gauge's text is at least
  4.5 rem wide ("Standard" is 4.47 rem in this type). In a list with rows that step, the values of the other rows end
  where theirs do. The arrows are larger: 1.35 rem, 1.6 rem wide at least and as tall as the row (2.6 rem), where they
  were 1 rem and as wide as the glyph. The list is 29 rem wide, where it was 26, and the scrim 3 rem wider, so that the
  labels fit beside them.
- **The field of view as a number**, from 40° to 80°: the chase camera's at rest, from top to bottom
  (`FOV_BASE` 60 in `prefs.ts`; `test/camera.test.ts` holds it to the camera's own). The cockpit sees 8° more and the
  bonnet 4° more, as the note on the card says. It is kept as before, as degrees more or fewer (`fov` −20 to 20), so a
  setting kept by an earlier visit reads as it was. The slider is filled from its left end, with 60° marked under it.

Tests: `test/menu.test.ts` (the cars' screen has the four alone and Esc puts an address's build back, the hub's row
goes round the four, the tile's title, the field of view's values 40° to 80°); `test/last.test.ts` (a last drive kept
with a build is read as the car as built, with a garage in the store); `test/prefs.test.ts` (the names);
`test/camera.test.ts` (the name is the chase camera's at rest). Errors put in on purpose: the base at 61° failed two
tests, and the hub's row stepping from the choice and not the car failed one.

Seen in headless Chrome at 1280×720 (`tools/shot.mjs`): the options with the rumble at 100% and at 75%, where the ◂
and the gauge stay put (the ◂ had moved left by the width of a figure). The places of the ◂ and ▸ were measured on the
options, the hub, the setup, the assists and the lab: each ▸ stands 28.9 rem from the left on every row, and no label
is cut. With the list 26 rem wide, "FOV" and "Co-driver" had been cut. `npm run smoke` passed but for its count of
the cars under the dome, which was five (the four and Your car) and is four now. Looked at after the commit: the hub
at 1280×720, whose values (Earth, NORTH CUT, Standard, Against the clock) end in one line before the ▸'s room; the
home, where the head has no gap where the back button would be; and the options and the hub at 390×844, where they
fit with no label cut. WebKit was not looked at after the change.

## A row for each thing to choose, the pointer and the words (2026-12-14)

The user reviewed the menu on 2026-12-14 and said it "feels very confusing, sometimes showing irrelevant options,
e.g. disabled options due to incompatibility with other settings", with a rally's own Rally, World and Stage rows as
the example; "if no option or only one option it should not be a menu item"; with a mouse, a click on a rally
"enters that item, when I just want to read the description for it"; and that the words told of how the game was made
(a world's line on what cools the brakes). After the review the user agreed to what follows, chose that every rally
fixes its world, its weather and its hours, and asked for the length of a text to follow its purpose: a world's
description longer, with facts and flavour; an item that only informs short ("Electric"), with the reason on pressing
it.

**Rows.** A row is there only where there is something to choose here; what is fixed is told on the card.

- A rally (`rally.ts`: `legOf`, `FixedLeg`, `worldsOf`): every stage has its world, its weather and its hour; what a
  definition leaves out is Earth, a clear sky and the day. Until now those were the choice's, so the menu had rows
  for them, and FOREST AND HILLS could be driven on Mars. An address's `?world`, `?weather` and `?hour` no longer
  reach a rally. A result kept for a rally on another world or in another weather stays in the store under its old
  key and is not shown; `BEST_VERSION` is as it was, since nothing drives otherwise.
- What is driven of a rally: START RALLY, Stages ("5 · 23.1 km"; Enter lists them with their routes and, until 2026-12-17, pictures,
  to read), Car, Setup ("Recommended", with no world named) and Assists. Its card (`rallyCard`), the same as on the
  rallies' list: what it is, Stages, Where ("Earth", "5 worlds"), Rivals, Best, and a table of its stages in order,
  "1 · NORTH CUT" and "6.4 km · gravel · Earth · rain" (`legMore` in `choice.ts`: the world where the rally has more
  than one, "under a dome", a weather and an hour that are not a clear day), with "Service · 30 min" between the
  sections. The path over the rows is the pause's and the rally's own screens' only: before the rally it said what
  the card says.
- The rallies' list: Enter goes on to the rally (`open`, so the list is under it), Esc there comes back to the list
  on that rally, and Esc on the list goes to the home with the rally that Enter last kept and what was set for it
  (`commit`); a rally only looked at is put back.
- Gone besides: the Rally row under START, the Stage row of the stage of the day, the Mode row (the home's tile
  chose; `practice` is set by the tile alone), a Weather or Time of day row where the stage has one (the Moon's
  weather, LHS 1140 b's hour, both under a dome), the setup's gravity row on Earth, the custom world's Air row on a
  world with none, Restart stage over a rally, Next stage and Next lesson where there is none, and Anti-lag for a
  car with no turbo. No row of the menu is struck now (the frame still draws one, for the rally's own screens).
- The cars: those that run here. Where a car is left out, each card says once why ("The other cars burn fuel, and
  the air here has too little oxygen for that. Under a dome they all run."; in a rally, that it has stages with no
  air for that). The Car row of what is driven stays where one car runs, with no ◂ ▸, and Enter shows that.
- The lab is a row of Practice (`hubLines`), no tile of the home's: a time trial, a rally and the stage of the day
  take `lab` out of the choice. An address's `?lab` still means what it names. Since 2026-12-15 (AM) the lab is a tile
  of its own again, as below.
- The stages' tiles: Direction and Length over them; the test tracks last, under "Test tracks on" (their ground),
  which was over the stages, far from what it sets. A stage's tile has no label over its name; the others say what
  they are (Only on the Moon, Under a dome, Your own, Test track). Since 2026-12-18 on shelves (The stages on shelves).

**The pointer** (`hoverMenu`, `hoverBody`, `clickMenu`'s `touch`; `ui/menu.ts`, `ui/atlas.ts`).

- A mouse's pointer over a row, a tile or a world on the chart moves the keys there, as ↑ ↓ would: its card shows,
  and in a list to choose one from the choice and the picture follow, which Esc or Back puts back. A click is then
  Enter. Only as the pointer itself moves (`pointermove` at new coordinates): rows drawn again under a pointer at
  rest do not take the keys back from where ↑ ↓ put them. A row that the pointer came to is not scrolled into view.
- A finger has no pointer to come with. In a list to choose one from, its first tap on a row moves the keys there,
  and a second tap, or the card's button ("Choose MILL RACE", "Set up your stage"), is Enter. The button is drawn
  for a finger in those lists (`Screen.pointed` false, the menu's `touch` class from the last `pointerdown`) and for
  every pointer on the chart. A tile of the home's, a row of what is driven and a row that steps do at once what
  they did.

**The words.**

- What a world is (`atlas.ts`: `ABOUT`, `worldAbout`; `menu-atlas.md`, What a world's card tells): a few sentences
  on its card on the chart, the longest text in the menu. Its line of how it drives says what the driver sees and
  feels. The card has no Ground row (the text says it), and Cars says "Electric only".
- The line of a world on a time trial's card (`WORLD_LINES`) likewise; the recommendations (`recommend.ts`) say what
  is recommended and in a clause why, not the runs it was found by (`menu-recommend.md`); the custom world's and an
  own stage's notes no longer name the address's parameters; the weather's reasons do not say what is "modelled".
- Wrong before: the assists' note on what is driven said that a best time with other levels than Standard "is kept
  apart" (one is kept, which says what it was set with: `best.ts`); Titan's recommendation said "on gravel" where
  the ground is sand (the surface's id, not the land's name; it says "on loose ground").
- The options: Field of view, Camera shake, Rumble, Co-driver, Engine and effects, During calls, Call timing; their
  list is 33 rem wide, so that no name is cut beside its gauge. The keys at the foot: select, cancel, open, start,
  hide, back. Target for a lesson's bar. The home's tiles Time trial and Practice say "One stage" and "No clock".
- The foot: on the home, what the tile the keys are on is (the home has no card); the whole choice only on the
  screens that set a part of it away from the rows that say the rest (`FOOTED`: the rallies, the chart, the custom
  world, the stages, an own stage, the cars, the setup, the lab). The game's name is the home's title and is not
  said beside every other screen's.
- A card with much to read (`Screen.wide`: a rally, the chart, a rally's result) is 28 rem wide; its table's last
  column wraps, and its button stays at its foot while the rest scrolls.

Tests (`test/menu.test.ts`): the rows of what is driven on Earth, the Moon and LHS 1140 b, and that none is struck;
a rally's rows and its card's table written out (FOREST AND HILLS, FIVE WORLDS), a rally from a time trial on Mars in
dust at night driven on Earth, clear, by day; Esc from a rally to the list and from the list to the home, kept and
not kept; the cars on the Moon and on Earth; the lab from practice and gone from the other three; the pause with no
Restart, the results with no Next; the setup's gravity row on the Moon only; the home's foot; and the pointer: over
the home, the rallies, the cars, the stages and the chart, with a finger's two taps. `test/choice.test.ts`: a rally's
key is one whatever world, weather, hour, gravity and air the choice names. `test/recommend.test.ts`: each reason
names its setting and tells nothing of the testing. With an error put in on purpose each failed: a finger's first
tap being Enter (the pointer's test), and a rally's stage left as the choice has it (the event's test and the key's).

Seen in headless Chrome at 1280×720 (`tools/shot.mjs`): the rallies' list and FIVE WORLDS as driven, with its card;
LHS 1140 b on the chart (the card's text fits over its button); the Moon's time trial with the Car row's reason; the
options with every name whole; at 390×844 FIVE WORLDS as driven (the card under the rows, its table whole) and the
options, where a setting's name is over its gauge (beside it, three names were cut). `npm run smoke` passed. Not
seen: a real mouse over the rows (the handler was driven with made-up pointer
events), a finger on a phone, Safari.

## Stock (2026-12-14)

The car as built is "Stock" in the setup, as the user asked on 2026-12-14 (`docs/PLAN.md`, AT): the preset's name
(`presetName` in `menu.ts`), the middle step of each of the setup's rows and the time trial's setup row (`choice.ts`),
the brakes' line ("64% stock" for the four-wheel-drive car), and the recommendation's reasons (`recommend.ts`: "Stock ride height: change it for a
stage with many crests, or none."). The code's names (`AS_BUILT`, `asBuilt`, the preset `'built'`) and the keys of
the best times stay. `test/recommend.test.ts` holds each reason to begin with its setting or with "Stock" and its
setting; `test/tune.test.ts` the rows' names; the smoke the middle step of each row.

## Back goes one level up (2026-12-14)

The user on 2026-12-14: "'back' should work like going 'up' in the menu hierachy" (`docs/PLAN.md`, AS). Each screen
goes back to the one it was opened from, as before; what changed is the top. The top is the pause while a run is in
progress and the home otherwise. On the pause, Back (Esc, the gamepad's B, the back button at the upper left) is
Resume, where it left the menu for the run and kept the run paused; on the home with nothing under it, Back does
nothing, and neither Esc nor the back button is offered. A home that a row went to one way (the result's Main menu,
the school's list after a lesson, the first visit's Menu) has nothing under it: with a run in progress behind the menu
(a lesson whose stage is not finished), Back there goes up to the pause, on its Main menu row and with the run's
choice (`MenuContext.runChoice`, which `main.ts` gives), and Back there is Resume. The result is not part of it: Back
there hides it, to show the car where it stopped, as before, since the run behind it is over (chosen without the
user). So no key leaves the menu for a run that is still paused.

`test/menu.test.ts`: Back on the home does nothing, on the pause is Resume, from a deep screen goes up one screen at a
time, from the pause's Main menu back to the pause on that row, and from a home reached one way to the pause on the
run's choice; the long walk from the pause never leaves the menu for a paused run. With the pause's Back put back as it
was, three tests failed. The smoke's Esc from the hub goes through the home and the pause and resumes the run.

## The lab's tile (2026-12-15, AM)

The home has a seventh tile, Lab ("Test tracks · Change the car or the world at speed"), after Practice, so School
shares its line with it and Options stands alone below. It opens what is driven titled Lab, on a test track as
practice; its stage row steps through the three test tracks, and its last row is Physics (the switches, the lab's
screen now titled Physics). Its pause has Car and World, which step in place, and Physics, and its card the figures of
each way the car was (`testing.md`, The lab as a game mode). Seen in headless Chrome at 1280×720 (`tools/shot.mjs`
with the autopilot on the straight): the pause with Car Rear-wheel drive, World Earth, Setup, Physics; its card with
the figures' heads and "REAR-WHEEL DRIVE · EARTH" over "6.7 s, 14.9 s, —, —" once the car had passed 100 km/h and
400 m; at 86 km/h, → on Car and → on World: "Electric" (the front-wheel-drive car does not run on the Moon) and "Moon",
Setup "Recommended for the Moon"; Esc: the electric car on the Moon's straight at 88 km/h, the clock going on from
00:06.0, and the message "Front-wheel drive does not run here. Its engine needs more oxygen than the air here has.
The electric drives on." (The status line's "the air of Moon" is "the air of the Moon" since.) Not seen: at 390×844,
with a gamepad, by a driver's hand.

## The portal track's tile (2026-12-15)

An eighth tile, Portals, after School and alone on its line, with Options below it. It opens what is driven titled
Portals: Start, Stages, Car, Setup, Assists. Its pause has Restart run, and its result no Next stage and no Watch replay
(`portals.md`).

Since 2026-12-20, with a second portal track (WORLD HOPS, `portals.md`), the tile opens the list of the portal tracks,
titled Portals, as the Rally tile opens the rallies': each with its worlds and its length, the one chosen marked; Enter
goes on to what is driven, Esc from there back to the list on it, and Esc again to the home with the track Enter kept.
The tile names the track chosen, or "2 tracks". The event rows are `portals:` and the track's id.

## The choice drawn live in place of pictures (2026-12-17)

As the user asked ("instead of having/maintaining screenshots of each track, could we just have a live preview of the
combination of track/planet/vehicle chosen?"), and then chose the recommendation: the menu has no stored pictures. The
picture behind the menu already followed the choice (Choosing, and the picture behind): the stage, the world, the
weather, the hour and the car, 350 ms after the choice last changed. What the 154 JPEGs of `src/pictures/` (2 MB,
taken by `tools/pictures.mjs` in some half an hour, a file for each course on each world in each weather and hour, and
one for each car) still did, and what does it now:

- A car's card had the car's picture, and a world's card on the chart NORTH CUT on that world. Neither has a picture
  now: the car chosen is behind the list, larger, and the chart is its own picture.
- A time trial's stages were tiles, each with its picture behind its words. Each has its route from above now, at its
  right (`routeMap` in `src/ui/route.ts`, the card's map alone, made once for each route and copied; `MenuRow.route`),
  as the tile drives it on the world chosen: the other way, a sprint, on the world's land or a dome's floor; the own
  stage and the test tracks too, which had no picture. Lit, its road is ink on the lime. On a narrow screen the route
  is over the words, 3rem high. The stage itself is drawn behind the menu as the keys come to its tile. The routes are
  the cards' (`routeFor` in `src/main.ts`, from the road alone): the eight courses on a world take 60 to 105 ms in
  Node the first time, and are kept.
- A rally's stages, rows to read, had the stage's picture over its route on the card; the route is left.
- A portal showed the picture of the stage past it. The view draws it now (`portalPicture` in `src/render/view.ts`,
  `portals.md`).
- Over a paused run nothing follows the choice until START, as before; the cards' pictures were the only look at what
  was chosen there, and there is none now.

What is lost: the stages compared by their look at a glance, and each tile in the weather and at the hour chosen.
Gained: no pictures to take again when a course, a world, a weather or a car changes or is added, a custom world and a
stage of the driver's own drawn as they are, and 2 MB less. A tile's map is hidden from a screen reader, which reads
the tile's words; the card's map has the climb and the descent in its label. Building a whole stage takes 40 to 415 ms of the page's
thread (`generateStage`, in Node: CRATER RING on Mars to COL DESCENT on Earth), so the pictures of all the tiles drawn
by the page itself would hold the menu up for some seconds at each change of world or weather: not done.

Tests: `test/menu.test.ts` (on every world, in each direction and length, every tile's route is the one its card has
once the keys come to it, and that of the stage the choice then drives; the small tiles have none; on the Moon the
routes are on the Moon's land and the landform has its own; a rally's card has its route; with an error put in on
purpose, the tiles' routes of the stages as they come and not as driven, it failed). The smoke checks that every
stage's tile has its route drawn (it checked the fog's pictures before). Seen in headless Chrome at 1280×720: the
stages' tiles with their routes (COL DESCENT lit and its valley behind the menu), the cars' card with no picture, the
chart with no picture on the Moon's card; at 390×844 the tiles with their routes over their words. At 1280×720 a route
column of 5.5rem cut "tarmac and gravel" under SWITCHBACKS; at 4.5rem it is whole. `npm run smoke` passed, drawn on the graphics card
(as the tools draw since the next change, `testing.md`); its first run counted each tile's road lines and not the
tiles, and SWITCHBACKS has two.

## The setup's preview (2026-12-17)

As the user asked ("when changing car setup, can you add a live preview that shows how car parameters are updated as a
result of changing the setup, showing how the parameters change in a constant view"): the setup's screen has a panel of
its own beside the rows, THE CAR, "On Titan", the same whatever row the keys are on (`Screen.preview`, `previewOf` in
`menu.ts`; the figures in `src/game/preview.ts`; drawn by `src/ui/menu.ts`). For each figure, what it is now and how
far it is from the car as built: the Stock preset, for the gravity the car is built for as the Built for row has it.
The difference is that of what is shown, in the unit of the cell beside it (with its unit the table did not fit beside
the rows at 1280×720). A row that is not stock's is lime, and a row that a step changed flashes lime and fades in
1.2 s, also as the keys go on to another row (its cells are written again in place); with less motion asked for, no
flash. The rows are those of the car and the world, never of a setting, so none comes or goes as the setup changes.
The pause's setup, in practice and in the lab, is the same screen and has it too.

Since 2026-12-17, as the user asked next ("add it to the labs panel and setup lessons as well"), it is in two places
more, drawn by the same table (`src/ui/preview.ts`), which flashes a row that changed in both:

- The lab's panel while driving (`testing.md`, The lab's panel while driving): beside it, on the right under the
  clock, on a plate of ink as the panel's, THE CAR as it drives against the Stock preset (`previewOf` in `menu.ts`,
  `Hud.live.preview`), made again only as the run's choice changes. A step on the panel moves it at once, and the
  lab's switches too: with Aerodynamics off the downforce and the drag are None, as the run has none. Its labels are in
  the HUD's capitals and its figures keep their case, so that "kN·s/m" is right. Tab puts it away with the panel. On
  a phone (under 700 px) there is no room beside the panel, and none is drawn, nor on a window under 520 px high, where
  the fan car's twenty rows were cut under the clock (at 844×390) and a row that changed would flash unseen; in the
  testing mode (T) its panel stands in the same place and the preview gives way to it.
- A lesson of the setup's screen, THE GEARING and THE WING (`lessonPreview`): the lesson's car on its world and track
  with its one setting as set there, against the same car with that setting as built (Stock gearing; the aero kit at
  Medium). As the lesson opens, its start (the shortest gearing; no kit on Titan) is lit against stock. The rest of a
  lesson's car is as built, and its anti-lag is the lesson's, so it has no row. The other lessons have none. Where the
  preview stands over the card (4:3) and on a phone, a lesson's card, its task, comes first and the figures under it:
  over it, they pushed the task out of sight.

Tests: `test/preview.test.ts` holds, for each lesson, that a lesson of the setup has the preview and another none, that
it is lit at the lesson's start and unlit at stock, that its setting's row moves it and no other row does, and the
gearing's figure to the lesson's own car; with an error put in (stock taken at the lesson's start) it failed. And for
the lab's panel, that stepping its springs marks the springs and the front dampers, 15% stiffer, and that with the air
switched off the downforce is None. The smoke steps the gearing on the lab's panel as the car drives and checks that
Geared for is marked with its difference. Seen in headless Chrome at 1280×720: the lab on the strip in the
rear-wheel-drive car, the ride height a step up and its row flashing (48 cm up, +2); THE GEARING at Shorter (Geared for
206 km/h, −13) and THE WING on Titan stepped to Medium, stock, its air's rows flashing and none lit; THE WING at
1024×768 and 390×844, its card over the figures; the lab in the fan car on Titan at 720×540, the two plates side by side
and whole, and at 390×844 the panel alone; with the testing mode at 1280×720, its panel in the preview's place.

The figures, each read from the car as the run makes it (`resolve`, so with the fans' force held to the air and the
lab's parts off):

- Mass; power (the engine's most, or the motors' together, as the cars' card has it); power to weight; Geared for, the
  speed at which the last gear or the motors reach their limit (`limitSpeed`).
- Downforce and drag, as shares of the car's weight, from the lift and drag areas of the body, the wing (with the drag
  its lift brings) and the floor with all four wheels on the ground, as `physics.ts` has them; given at 100 km/h on
  Earth and elsewhere at that times the root of the gravity's share (41 km/h on the Moon, 61 on Mars, 37 on Titan, 140
  on LHS 1140 b), the same corner as `setUpFor` makes the car for each gravity. The speed is chosen. With no air, None.
  Where there is air, the share of the downforce on the front axle, which the wing moves.
- A fan car's fans, what they press with as a share of the weight.
- The centre of mass where it rests (`restsAt`, as the gravity's table had it), the springs front and rear, the front
  dampers, the front brakes' share and the brake torque, the differentials' couplings, the load the tyres are made for.
- An electric car's pack, kWh, and how long it feeds the motors flat out (as the Motors card says it).
- The anti-lag, for a car with a turbo: the race's setting, not the car's, so it is read from the choice.

No top speed: the one the recommendation says ("the 169 km/h the car reaches here") is the pace's (`paceTop`, chosen),
below where the drag would hold the four-wheel-drive car on Earth, so neither the kit nor the gearing would move it;
the drag's share and Geared for say what they do. Each figure is given to the place of the stock car's third
significant digit (its second for the shares of the weight, so that the fans' 140% is the recommendation's 140%, where
whole units said 139%), whole for the mass, the speeds, the centre of mass and the shares in %, with no zeros at the
end.

The gravity's card (the Built for row) takes its figures from the same place since: its springs, dampers,
differentials and tyres to three digits where they had two (the fan car's differentials "1270 N·m" where they were
"1300"), its power to three ("14.8 kW"
where it said "15 kW"), and its front brakes' torque is the brake torque of both axles, which moves by the same share.
On a portal track (since 2026-12-21) the row names the world the car is built for, of those whose build carries it on
every world there (Earth and LHS 1140 b), ← → step between them, and its card has a column for the car built for each;
a car made for one world has no row. The preset's card is titled for the track and gives first why the car is built as
it is. The cars' list says "recommended" beside the fan car there, and its card why (`portals.md`, One car through every
portal).

The layout: a column of 23rem between the rows and the card, the picture between it and the card (at 1280×720 the
panel covers the middle of the car behind the menu). Where the four do not fit side by side, about 79rem (narrower than
7:5, or under 940 px wide, where the type is at its least), the preview stands over the card beside the rows, in a
column of 23rem (in 22rem the table did not fit at 720×540), and the card scrolls under it; on a window too short for
the whole preview (844×390), the preview scrolls and the card is out of sight. On a phone it is under the rows, before
the card: not in view as a row at the top changes.

What each row moves (every car on every world in the open and under a dome, `test/preview.test.ts`): every row moves
at least one figure, with two exceptions that the panel shows as they are. The preset moves nothing where the preset it
steps to sets the car alike (the recommendation is Stock in many places). On a world with no air the aero kit's
setting moves nothing but between Off and the others, its mass; the panel says that the air presses with None.

Tests: `test/preview.test.ts` holds the figures to the setup's steps written out again (ride 2 cm, springs and anti-roll
bars 15% and the dampers its root, the front's share of the braking 3 points and the total as it was, the
differentials 60%, the gearing 6%, the kit 18 kg) for every car everywhere, and the centre of mass, set up for the
gravity it runs in, where the car is built to rest; the downforce and the drag of the
four-wheel-drive car on Earth to the body's, the wing's and the floor's areas written out, the downforce shared as the
weight is as built, None on the Moon; the table's decimals, differences and marks to a table written out; and on the
setup's screen that the preview is the same on every row, nothing is marked on Stock, no cell holds NaN, and every row
that steps moves it. With an error put in on purpose (the floor's lift area 10% less; the centre of mass 1 mm higher),
a test failed (the second, at first, only the gravity's card in `test/menu.test.ts`: the preview's tests held the ride
height's step alone, and now hold where the car rests). The smoke checks the preview under the Moon's dome: nothing marked on the recommendation, and a step of
the springs 15% stiffer, with the springs and the front dampers marked and their differences signed. Seen in headless
Chrome at 1280×720: the four-wheel-drive car on Earth with the springs at Stiffest and the gearing shorter (Geared for
206 km/h, −13; the springs 27.5 and 24.1 N/mm, +6.7 and +5.9), and the fan car under Titan's dome on the preset, on the Built for row
set to Earth (every figure flashing, 1000% of weight for the fans), and with the kit at High (the downforce +1.3, the
drag +0.2, the front's share −9); at 1366×768 and 1920×1080 the same, the table fitting its column (and measured so at
1440×1000); at 1024×768, 900×600 and 720×540 the preview over the card; at 844×390 the preview scrolling, the list
down to DONE in sight; at 390×844 under the rows.

## The stages on shelves (2026-12-18)

The user asked for it on 2026-12-18: "Shown clearly in-game which world each track is designed for", world-specific
tracks "only playable on that world, or could be playable in other worlds as well, but then not certain they are
'fun'", and "submenus for test tracks, world-specific track, dome tracks, custom etc instead of showing all tracks at
once. maybe have mismatched tracks in separate category". Before it the Stage screen was one grid of fifteen tiles
(the six of Earth's, the world's own, the two domes, your own, the test tracks' ground and three test tracks), which
at 1280×720 scrolled and cut the last one off.

**Two levels** (`stageLines`, `shelfLines`, `stageItems` in `menu.ts`). The Stage screen has the shelves as tiles:
"Earth" (or Moon, and so on: the stages laid for the world chosen, `ownCourses` in `choice.ts`), wide and
first; then "Dome", "Other worlds" (the stages laid for the other worlds, which run here), "Own stage" (made by
you) and "Test tracks". Each says how many it holds, its names where the tile is wide and a short line where it is not
(a half tile holds about 22 letters beside its route at 1280×720), the stage chosen in its corner, and the route of
that stage or of its first; the shelf of what is chosen is lime. Its card lists the shelf's stages with the one chosen
marked, and on Other worlds the world each is made for. The keys move over the shelves and choose nothing, as on the
home; Enter opens one (`openShelf`) on the stage chosen, or on its first, which is then chosen; Enter on Own stage
chooses it and opens its screen, as before. A shelf (`'shelf'`, the state's `shelf`) is a list to choose one from as
the Stage screen was: Direction and Length over its stages (on the test tracks Direction and "Made of", two on a
line as the keys go over them; your own stage has its Direction on its own screen), moving chooses, Enter
keeps the stage and goes back to what is driven, Esc puts back what was chosen and goes back to the shelves. Its
title is the shelf's name and the line under it says what it holds. Each stage's tile has its best time with this car
in its corner; on Other worlds each says the world it is made for ("Mars" over NANEDI CANYON). The shelves were
first named "Made for Earth" and "Under a dome"; since 2026-12-18 the world's name alone and "Dome", as the user asked
("rename Made for [World] to just [World] or Native Track/s. [Under a Dome] -> [Dome]"): the world's name as the World
row says it, beside "Other worlds", and the line under the title says what the shelf holds. Tabs on one screen were weighed against two levels
and not taken: ← → move between tiles there, and a tab row would take them over. The advisor (gpt-6.3-astra) agreed.

**Made for.** `StageDef.world` names the world a course is laid for: Earth's six have `'earth'` since 2026-12-18 (the
simulation does not read it, and the reference is unchanged); the courses on a landform their world's; the domes,
the test tracks, the stage of the day and your own none. A stage's card says "Made for" first (Earth, The Moon, "A
dome, on any world"), on its shelf, on what is driven and in a rally's stages; the chart's card of each world says what
is made for it ("Made for Mars: NANEDI CANYON."). A stage made for another world has a note on its card, from the
corner tables the two roads are laid from (`cornerScale` in `stage.ts`: the geometric mean over the seven grades of a
table's radius over Earth's; Moon 3.2, Titan 2.8, Mars 2.3, LHS 1140 b 0.9): "Laid for Earth. Those laid for the Moon
have corners 3.2 times as wide: this one is tight here", or "Laid for the Moon, with corners 3.2 times as wide as those
laid for Earth: open here"; between 0.8 and 1.25 of each other "about as wide" (the bounds chosen). It is a figure of
the tables, not of a road as built, whose corners are fitted to its land.

**Every stage on every world.** A course on a landform runs on any world since 2026-12-18 (`landOf` in `choice.ts`),
built on that world's land: the landform's shape does not depend on the world. Seen in pictures at 1.5 km: CRATER RIM
and DUNE CORRIDOR on Earth (grass), ICE COAST on the Moon (a hill of regolith) and on Mars (frost), NANEDI CANYON and
CRATER RIM on LHS 1140 b (snow, the sea beside). The recommendation for a road laid for its world (the electric car's
motors doubled, `driveOf`) is made on that world only. Driven with `tools/drive.ts`, the electric car, each of the four
on each world, the autopilot at 0.9 and the keys at 0.85, all 40 runs to the finish with at most 2 resets:

| Stage | Earth | Moon | Mars | Titan | LHS 1140 b |
|---|---|---|---|---|---|
| CRATER RIM (Moon) | 164 s | 409 s | 274 s | 435 s | 140 s |
| DUNE CORRIDOR (Titan) | 161 s | 400 s | 268 s | 425 s | 138 s |
| NANEDI CANYON (Mars) | 203 s | 504 s | 335 s | 534 s | 172 s |
| ICE COAST (LHS 1140 b) | 309 s | 663 s | 503 s | 687 s | 227 s |

(the autopilot's times). ICE COAST, the tightest, takes 11 minutes on the Moon for 5 km.

**The world follows** (`onWorld` in `choice.ts`). A world chosen in the menu takes a stage made for the world it leaves
to the new world's own: from Earth's NORTH CUT, the Moon gives CRATER RIM, and back on Earth the Earth stage the choice
held (`stage`; its first where that is a dome). A stage from another world, one under a dome, your own, a test track, a
rally and the stage of the day stay. Until 2026-12-18 Earth's stages stayed on every world, and a course on a landform
was dropped for the Earth stage. On the chart, where the keys passing a world choose it, where a stage goes is worked
out from the choice as the chart opened, so that passing a stage's own world on the way changes nothing (the advisor
found that otherwise DUNE CORRIDOR chosen on the Moon would turn into ICE COAST past Titan). The World row of what is
driven steps a world at a time, each step a choice; the custom world's "Based on" likewise. The lab's world, changed
at speed, keeps the track. What is driven steps ← → through the shelf of the stage chosen (until 2026-12-18 through
every stage and the test tracks), and not where the shelf has one; Next stage after a result is the next on its shelf.

**Tests**: `menu.test.ts` (the shelves, their keys, cards and counts; every tile's route on every shelf, world and way,
5 × 4 × 15; the chart's paths; the World row), `choice.test.ts` (`onWorld`, `ownCourses`, a course on a landform on
another world, the recommendation). Planted errors: the chart following the keys and not its first choice, no following,
the domes on the shelf of this world's, and the recommendation for a laid road on any world each fail a test. **Seen** in headless Chrome at 1280×720 (`tools/shot.mjs`): the shelves on
Earth and on the Moon, Earth's shelf, Other worlds on Earth and on the Moon, the hub on the Moon after → from Earth
(CRATER RIM, "Made for: The Moon"), the test tracks' shelf; at 390×844 the shelves and the test tracks' shelf, a
tile's corner (the stage chosen, a best time) under its lines as on the home. The advisor found, before it was seen,
that the test tracks' one small row stood beside a tile the keys did not go to, that Direction was gone for the test
tracks and your own stage, and that the narrow screen's tile had no place for its corner: all three fixed. Not seen:
a real phone, and a person choosing.

**Not done.** Which of Earth's six to keep is the user's ("not sure if we need all of them? but maybe"): all six stay.

## Run setup on the pause (2026-12-18)

The user asked: "when in a race, I want an option to be able to go back to run setup and e.g. change car, when
sensible. even if it would restart the track." Until then the way was the pause's Main menu, a tile of the home, and
what is driven from there.

- The pause has a row Run setup, under Restart stage. It opens what is driven (the hub) over the run, with the run's
  choice, on its Car row rather than on START, so that a second Enter steps into the cars and does not end the run
  (Astra's advice). Everything on the hub is there: the world, the stage, the car, the setup, the assists, the
  weather and the hour, each where the run's event has it (the stage of the day keeps its stage, a portal track its
  worlds).
- START drives the choice from the start line, as the home's tiles do over a paused run (`drive` in `src/main.ts`):
  the paused run ends then, and START's note says so. The same choice unchanged is Restart.
- Esc comes back to the pause, on Run setup, and the choice is the run's again (`leave`): what was set on the hub is
  dropped. What the pause itself had set and not yet driven (practice's setup, the lab's physics) stays, and the
  assists, which are the page's, stay as set.
- Not in a rally (a rally's car is the rally's, and a stage is driven once: the row is left out where Restart is) nor
  in a lesson (it fixes its car and its aids). The result screen after a finish does not have it: Main menu and a
  tile are the way there.
- The label is the user's words. In practice the pause also has Setup, which changes the setup and drives on from
  where the car is; Run setup's note says that it starts again.

Tested in `test/menu.test.ts` (its rows on the pause in a time trial, practice and the lab, and none in a rally or a
lesson; the hub on Car with the run's choice; another car and START is `drive` with it; the car's list and another
world, then Esc, is the pause with the run's choice on Run setup; the lab's physics set on the pause kept through
it; a portal track's hub). Leaving out the lesson's exclusion, or opening on START, each fails a test. The smoke now
reaches the Moon this way (pause, Run setup, World, Car, START) and checks that the hub opened over the run on Car
and that START began another car, counting down.
Seen (`tools/shot.mjs`, RTX 3060 Ti, 1280×720): the pause over the first visit's sprint with Run setup under Restart
stage and its note on the card, and the hub over the run on Car, ← → stepping it to the rear-wheel drive car. The
picture behind stays the paused run's car until START, as it does when the home is reached through Main menu. Not
seen: a phone's size, a gamepad's buttons on these screens.

## Not done

- Safari, a real gamepad and a finger on a real phone were not seen.
- The home's tiles on a phone have no card and no foot with keys: what a tile is shows at the foot only as the keys
  or a mouse come to it.
- A rally of another world than its own (FOREST AND HILLS on Mars) can no longer be driven; the user chose so.
- At 2560×1080 the hub's card has room for about three lines of note under a stage's route; the other rows' notes
  were not looked at there.
- The setup's preview on a phone: on the setup's screen it is under the rows, out of view as a row at the top changes,
  and beside the lab's panel it is not drawn; at 4:3 the card under it has little room, and on a short window
  (844×390) none. A figure's flash was seen in pictures, not by eye as the keys step.
