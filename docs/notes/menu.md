# The menu

The menu as it was made again on 2026-12-08, over the whole page: a hub and the screens it opens, the rally's own
screens in the same frame, and the picture of the choice behind it. Since 2026-12-11 it opens on a home of tiles, and
over a run on a pause (The home, the pause and the options, below): the hub is what is driven, before it is. Where a
passage below says that the menu opens on the hub, or that a setting of the page's is on the hub, read it with that
section. The choice itself, its address and its rows are in
`game.md` (The choice and its address) and `cars-and-worlds.md` (A stage, a world and a car of the driver's own); the
chart of the worlds and a stage's route have parts of their own (`src/game/atlas.ts`, `src/game/route.ts`), and so has
the recommended setup (`src/game/recommend.ts`).

## The frame

Every screen has the same frame (`src/ui/menu.ts`, the CSS in `src/style.css` under "The menu"): a header with the
game's name and the screen's title (on the hub, the name alone and larger, with "Rally stages on five worlds."); the
list of rows on the left on a scrim, the one gradient on the page; a card on the right with what the focused row is
(a stage's route, facts with a bar for a share where there is one, a table, a note); and a line at the foot with the
whole choice ("EARTH · NORTH CUT · 6.4 km of gravel · FOUR-WHEEL DRIVE · rain, night") and the screen's keys. A row
is its label in capitals on the left and its value on the right, in the case it is written, so that its units are
right (km, kW, m/s²); the names of stages are written in capitals. The row the keys are on is lit by a lime bar cut at
a slant, the one mark of focus, which moves to the next row in 90 ms (at once for a driver who asks for less
motion); a row that steps shows ◂ ▸ round its value while it is lit; what is chosen is lime; what cannot be chosen is
struck, with its reason on the card. The setup's rows have a gauge of their steps, with the car as built marked
under its step. A "◂ Back" button in the corner does what Esc does, for a finger.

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
  (today's stage, its best time or "No time yet"), Rally (the rallies; the one chosen, once one is), Free drive (any
  world, stage and car) and School (the next lesson, and how many are passed). At the foot, small: Options and Lab.
  The counts on the tiles are the lists' lengths. There is no card: the car stays in the picture. The keys move over
  the tiles in two directions and stay at an edge. A tile chooses on Enter and not as the keys pass it, so the
  picture behind is not built again for each tile passed.
- Stage of the day and Free drive open the hub with that event chosen; Rally opens the list of the rallies alone, on
  the one chosen or the first, and Enter there goes on to the hub. The hub's title is the event's (Time trial,
  Rally, Stage of the day). Esc on the hub goes back to the home and keeps what was set, so the wide tile then
  drives it; Esc on the list of rallies puts back what was chosen.
- The hub keeps START, Event, World, Stage, Car, Setup, Assists, Weather and Time of day. The school and the lab are
  the home's; the field of view, the shake and the rumble are the Options screen's, which has a Done row.
- The pause, where the menu opens over a run or over a rally's screen: Resume, Restart stage, Assists, Options and
  Main menu, with the stage's card. Restart is what Enter does on a paused run (`again` in `src/main.ts`); in a rally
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

Not done, of what was proposed: a result screen after a time trial (retry, next, replay), a briefing before the
start, a first visit that drives before any menu, the last drive kept between visits, pictures of the stages on
cards, the build moved to the car, a rally as a path, and an overlay for the aids while driving. The Event row is
still on the hub, beside the tiles that choose the event.

## The screens

- The hub: RESUME (while a run is in progress), START, then Event, World, Stage, Car, Setup, Weather and Time of
  day, each with what is chosen. ← → step through each where that makes sense (the five worlds as they are, a time
  trial's stages, the cars, the presets of the setup, the weather and the hours); Enter opens the row's screen. The
  card is the stage: its route, its length and ground, the car, the best time with it, and the world in one line.
  Between Setup and Weather, Assists: the driver's aids, "Standard" or what is not ("TC Off"); Enter opens their
  screen, each aid on a gauge of four levels with Standard marked (game.md: The driver's aids at their levels).
  Under those, headed Gamepad, Rumble: how hard a gamepad's motors turn, Off and 25% to 100% (picture-and-sound.md:
  The controller's rumble). Seen at 1280×720: the hub's thirteen rows fit.
  Under them, headed Camera, FOV: the field of view of the cameras that follow the car, Standard and 1° to 20°
  more or fewer from top to bottom by the degree, on a slider with Standard marked (`cameras-replays-ghosts.md`,
  The field of view); and Shake: how far a hit or a landing turns the picture, Off and 25% to 150% by quarters on a
  gauge with 100% marked (The arm, the neck and the shake). Each is stepped with ← →, Enter or a click, and stops at
  its ends. The slider (since 2026-12-11, as the user asked: before it the field of view went by 5° on a gauge of
  nine) is a track as long as the gauge of nine, filled from Standard to the degree set, with a mark there; a press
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
  by loop, to read.
- Own stage: its surface, length, layout, corners, width, hills, crests, what is in the road and the trees.
- Car: the four cars with their power. The card has power, mass and power per tonne as the car runs here (in the
  driver's build, and set up for the gravity when the choice says so), each with a bar against the largest of the
  four.
- Setup: the preset (recommended for this world, as built, or your own), whether the car is set up for the world's
  gravity, the rear wing, the setup's five and the build's three. The preset's card has what the recommendation
  sets; each row's card has why.
- A rally's tyres for a loop (START LOOP first, then the tyres and the spares), its service (a row for each repair,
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
kept, so that stepping the preset goes own, recommended, as built and back. An address that names a run keeps what
it names: the address's meaning (`choiceOf`, `paramsOf`, `resolve`) is as it was.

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

## Not done

- Safari, a real gamepad and a finger on a real phone were not seen.
- The world picker has no clear button to choose and confirm (the user's playtest, `docs/PLAN.md`).
- A choose-one screen chooses on the first tap, so on a phone a card is read only after the choice.
- At 2560×1080 the hub's card has room for about three lines of note under a stage's route; the other rows' notes
  were not looked at there.
