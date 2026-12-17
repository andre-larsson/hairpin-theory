# The trailer

As the user asked on 2026-12-08: a trailer of the game, made with its own engine; then shorter, with flashier cuts
and more like a trailer, each world once and on a clear day. `node tools/film.mjs`, after a build, writes
`out/film.mp4` (1920x1080 at 60 fps, 15 s). It loads the page with `?film` (`src/film.ts`) in headless Chrome on the
graphics card, asks for each frame in order, and ffmpeg makes the film. The page draws no sound in a film.

## What it shows

One drive by the autopilot on Earth in the electric car, on North Cut from 1750 m (where it goes at 20 to 31 m/s and
first brakes 4.8 s in), is drawn in turn on Earth, Mars, the Moon, Titan and LHS 1140 b, for 2.2 s each after 0.3 s
of black. Each scene is a view of its own, on its world's land, in its light, with its dust, and all are given the
same camera (`Frame.eye` in `view.ts`, which takes the place of the camera that follows the car). The car moves as it
does on Earth in every scene: the film shows each world's look, not its physics.

## The cameras

Each scene but the last has a camera of its own, set from where the car will be: the same drive is stepped ahead
first, and `frame()` throws if the car is not where that drive had it, to the last bit. The rigs take the car's way
from its path 0.2 s either side, not from its body, which slides and shakes. Every camera is kept above the scene's
own land (`SHOTS` in `src/film.ts`).

- Earth: on the road ahead of the car, looking back as it gains.
- Mars: beside the road where the car passes 0.45 s before the cut (passing earlier, the car went off into the dust
  it hung in the air).
- The Moon: alongside, low.
- Titan: low behind the car and to one side (a camera high behind it showed Titan's sand and none of its sky).
- The last scene: the game's chase camera, which lets the car go after 1.3 s and rises.

## The cuts, the captions and the title

Each cut flashes (white over 0.05 s before it, back from 0.85 over 0.25 s after) and punches (the shot starts 12%
narrower and widens over 0.4 s). The scene's name (and its weather or hour in the menu's words, where `--scenes`
asks for one) comes in from the left 0.12 s after the cut, in the lower left, inside the title-safe area and above
where a player puts its controls, and goes at the next cut. The title slams in 0.4 s after the chase camera lets go
(larger, settling over 0.35 s, with a lesser flash), and 1.5 s before the end the film cuts to black under it with a
flash, the title staying.

Lime is the bars' only (the captions' and the title's): over a wet road or snow, lime words do not read. The title
has a full-width shade from the top of the frame, as a graduated filter, and a low one behind its line: shaped shades
showed as blobs on a smooth sky.

The brake lamps stay lit through a gap in the braking shorter than 0.25 s (`LAMP`). The autopilot works the pedal in
pulses as it slows (it brakes from 0.5 m/s over its target and lets go under it; on north-cut from 1500 m pulses of
0.03 to 0.45 s, most under 0.15 s, with gaps under 0.2 s; from 1750 m, in the film, 0.02 to 0.22 s with gaps of 0.02
to 0.05 s, and the car's pitch stays within 0.19° of its mean over 0.2 s), and the lamps flashed some ten times a
second, as they still do in the game with `?auto`.

## Options

`--out`, `--scenes earth,mars+dust,moon+night` (the cameras go in turn), `--seconds`, `--title`, `--course`,
`--from`, `--skill` (the autopilot's share of the pace, 0.9), `--size`, `--fps`, `--crf` (16 by default),
`--supersample 2` and `--preview 15` (every 15th frame as pictures, no film; quick, but drawn with steps 15 frames
long, and it misses the flashes). It needs `google-chrome` and `ffmpeg`;
with `--cpu` (or `--swiftshader`, its first name) it draws without a graphics card (`tools/chrome.mjs`, `testing.md`). `npm run smoke` makes three frames of a short one.

## Limits and what was measured

Each frame comes in pieces of a megabyte (`film.piece`): asked for whole, a frame of 1080p whose base64 was a little
over 4.18 million characters never came back, with every process of Chrome idle (the one before it, 4.18 million,
did). Whether Chrome or Node's WebSocket dropped it was not traced.

The whole film, 15 s of 1080p at 60 fps, took 1.4 minutes on an RTX 4090, and is 28 MB at the default `--crf 16`
(measured at `d4d2a7e`, before the film was joined to the cameras, replays and ghosts of `main`; the drive's speeds,
braking and pulses above were measured then too).
