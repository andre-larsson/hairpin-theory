// Best times: the fastest result of each course, in each world, with each car and its setup, and the splits of that
// run, kept in a store that the page gives (the browser's localStorage) or in memory. Nothing here needs a browser.

import type { RaceResult } from './race.ts';

/** The part of the browser's Storage that this needs, and that the ghosts need (ghost.ts): they also take things out. */
export interface Store { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem?(key: string): void }
export interface Best { time: number; splits: number[]; /** The driver's aids it was set with, as the page writes them; not there in a time from before 2026-12-11. */ aids?: string }
export interface BestTimes {
  get(key: string): Best | null;
  /** Keeps the result if it is faster than the best, and says whether it was. */
  offer(key: string, result: RaceResult, aids?: string): boolean;
}

// v2: the brake in the implicit step (f3d7396) changed the driving everywhere, and the bare land of the other worlds
// their courses (no trees to hit, snow only on Mars): a time from before is not a time on these. v3: what spins in the
// car turns its body, the tyres build their side force over a distance, and loose ground heaps up in front of a sliding
// tyre, which the brake aid uses (2026-12-08). v4: damage by part, grip that changes along the road, the soil of
// each world off the road, and the tyres' temperature in every car but the four-wheel-drive one (2026-12-08). v5: the
// battery's pack has a temperature, so the electric car has less power in a cold world, and a night is colder than its
// day (2026-12-08). v6: a body that tumbles fast takes its spin by the implicit midpoint rule, so a crash in which the car
// tumbles goes another way from there (2026-12-08; how many races it changes is not measured yet: driving.md). v7: a
// wheel meets the ground within its reach and is pressed in no further than its top, so a car far over on its side
// over a steep slope is no longer thrown (2026-12-10; in the sweeps of driving.md, 59 of the 122 races of the keys'
// driver, which crashes, changed, and none of the autopilot's 122). v8: a wheel meets the ground where its line first
// comes into it, found by a search along the line (to a micrometre, but where the ground steps: driving.md), and not
// from two reads of the ground, which pressed it in too far on a slope it leant over (2026-12-10; in the sweeps of
// driving.md, 12 of the autopilot's 122 races changed, by -0.2 to +0.9% of the pace, and 74 of the 122 of the keys'
// driver at 0.85). v9: the engines hold back less with the throttle closed, by a line through what the EPA measured of
// a 2.0 L engine, a half to two thirds of what they did (2026-12-10; on Earth the autopilot's 32 races are 0 to 0.8% quicker).
// v10: on gravel and snow every car has softer springs, sits higher and has longer travel to its bump stops, as a
// Rally2 car's setups have them (2026-12-10; on Earth the autopilot's 32 races within 0.2%, and the driver with keys
// at three skills on the gravel and snow stages 0.7% slower, with more resets). v11: Earth's grass off the road has no
// drag that grows with the speed, only the tyres' rolling resistance (2026-12-12; on Earth the autopilot's 20 races on
// five stages within 0.4%, and the driver with keys, who leaves the road, faster or slower by as much as it crashes).
// v12: anti-lag holds the boost for 3 s at most after a lift, and only once the throttle has been over a half
// (2026-12-12; only with anti-lag on, which is off as built; not measured over whole stages, at the user's word).
// v13: under a dome the ground off the road is the world's soil (the Moon's, Mars's, Titan's), Titan's soil is a damp
// sandy loam in place of dry sand, the drag of deep ground (the verge, deep snow, mud) goes with the gravity, and on a
// soil the tyre's rolling resistance is a sealed road's (2026-12-12; on Earth nothing changes; under the domes the
// autopilot's 24 races within 1% on CRATER RING and up to 3% quicker on BASALT YARD, driving.md).
// v14: posts and poles beside the road (docs/PLAN.md, V, 2026-12-14): a post for each kilometre and chevrons on the
// outside of tight corners on Earth and under the domes, poles for wires and fences along fields on Earth, each of
// which stops a car (the reference's races are as they were; only its lists of obstacles grew).
// v15: spectators beside the road (docs/PLAN.md, W, 2026-12-14): a car about to reach them is put back on the road
// with a penalty of 15 s (the reference's races are as they were).
// v16: a group of spectators on the inside of every hairpin, not 9 in 30 (the same day): where a car is put back moved.
// v17: zones along COL DESCENT, MILL RACE, SWITCHBACKS, the stages of the day and an own stage with villages (the
// same day): fewer trees in fields, moor and villages, and houses and stone walls that stop a car.
// v18: the land's own zones on the Moon, Mars, Titan and LHS 1140 b (the same day): fields of boulders that stop a car,
// and smooth ground with few, and on the Moon and Mars fewer craters there.
// v19: a reset costs 10 s, where it cost 5 (docs/PLAN.md, AF, 2026-12-14, as the user asked): every time with a reset in
// it is 5 s longer for each, so a best time set before would be beaten by the same drive.
// v20: LHS 1140 b's courses on islands at the edge of its ocean (docs/PLAN.md, AJ, the same day): its air at 267 K,
// 1.26255 kg/m³, where it was 250 K and 1.3488, so the electric car's pack, tyres, motors and drag there changed.
// v21: the electric car backs no faster than 24 km/h on Earth, and that times the square root of the gravity elsewhere
// (2026-12-14, as the user asked), where it backed as fast as it went forward.
// v22: deep snow holds a car by its load and by the snow its leading wheels set moving, where it held each wheel by
// 260 N per m/s (2026-12-14, as the user asked): off a snow course's road, and off every road on LHS 1140 b, a car is
// no longer held under 9 km/h.
// v23: deep snow is 37 cm where it was 25, a wheel sinks 22 cm into it where it rode on its top, and the body ploughs it
// where it reaches it (2026-12-14, as the user asked): off a snow course's road a car is slower, and can stick.
// v24: the verges hold a car by their loose stuff, which a wheel sinks into, where they held it by its speed; mud on
// the road, ploughed fields and moor off it are soils that a wheel sinks into; the frost off a course on Mars is the
// soil's (2026-12-14, as the user asked): leaving the road costs more on Earth's fields and moor, and less on a verge.
// v25: off Earth no group of spectators stands by the road, under the domes either, and cameras on stands are there,
// which are no obstacle and have no ring: a car under a dome on another world is no longer put back with 15 s for
// coming at a group (2026-12-15, AU of docs/PLAN.md, as the user asked).
// v26: NORTH CUT, FROST LINE and RIDGE ROAD have fields, villages and moor, with their fences, walls and soft ground,
// where they were forest all along (2026-12-15, AX of docs/PLAN.md, as the user chose).
// v27: a car thrown over a tree, a rock, a post or a stone wall passes over it, and one coming down onto its top lands
// there (2026-12-15, AW of docs/PLAN.md, as the user chose).
// v28: a fence's post struck faster than 3 m/s breaks, and the car goes on through it (2026-12-15, Z of docs/PLAN.md, as
// the user chose).
// v29: every car is built with the aero kit, a floor and the rear wing at half, and the rivals' and the autopilot's
// speeds know its air (2026-12-15, AV of docs/PLAN.md, as the user chose on 2026-12-14): every car drives otherwise
// wherever there is air.
// The fan car (2026-12-15, AZ of docs/PLAN.md) came under v29: it is a new car with no times kept, and no other car
// drives otherwise (what makeCar does for its fans leaves every other car's numbers as they were, the reference too).
// v30: the Moon rover's centre of mass is 11 cm lower, as low as the electric car's (2026-12-15, AL of docs/PLAN.md),
// so it drives otherwise; the Mars rover, the Titan rover and the high-gravity car are new and have no times kept.
// v31: the tyres wear (2026-12-15, BA of docs/PLAN.md): every car but the four-wheel-drive car grips a little less
// as its treads wear through a stage.
// v32: on the Moon and Titan the tyres are woven springs (2026-12-15, BA of docs/PLAN.md), which grip as well cold
// and wear a tenth as fast.
// v33: the road's width varies along every stage, from 5.1 to 8 m, narrow and wide by stretches and wider in its bends
// (2026-12-15, as the user asked), and what stands beside it has moved with its edges.
// The fan car's button and its fan force in the setup (2026-12-15, as the user asked) stay under v33: with its fans at
// all of their stock force it drives as before to the last bit (tools/drive.ts, the same times on every course of
// Titan), and a run with another force is kept under a key of its own (choice.ts: carKey). What changed for it with
// the fans at full is only where its battery is empty (at most 12 kWh of its 40 on a stage, COL DESCENT on Earth; in a
// rally the charge goes on from stage to stage): there its motors stop as they did, and now the speeds it goes by fall
// with its fans as they stop. A car that cannot drive sets no time.
// v34: the air that a fan car's fans move drags it, less their jet's push, and its pace knows it (2026-12-16, as the
// user asked): the fan car is 0.1% slower on Earth and 0.5% on Titan. No other car drives otherwise.
// v35: the aero kit has its mass, 18 kg, and its moments of inertia (2026-12-17, as the user asked): every car with the
// kit is 0.02% to 0.16% slower, the fan car 0.3% to 0.4%.
// v36: the electric car's and the fan car's motors and pack are sized for each world's gravity, and the car's mass
// with them (2026-12-17, as the user asked: vehicle.ts, withDrive): on the Moon, Mars and Titan they are some 300 kg
// lighter and 0.4% to 3.1% quicker, on LHS 1140 b 360 kg heavier and 1.5% slower (the fan car 5.8%); the cars made
// for one world keep their mass, with their packs sized alike, and drive as before to 0.05%. On Earth as built, the
// same to the last bit. A run with other motors is kept under a key of its own (choice.ts: carKey).
// v37: the fan car weighs 27.8 kg more than the electric car, its fans, their motors and the skirts, with their moments
// of inertia, and is built for that weight (2026-12-17, as the user asked: vehicle.ts, FAN_PARTS): it is 0.4% to 0.6%
// slower on Earth, Titan and LHS 1140 b, 0.2% on Mars and the same to 0.04% on the Moon (the median). No other car
// drives otherwise.
// v38: the fan car's brakes' calipers, springs and anti-roll bars, made 2.5 times as strong as the electric car's for
// its load, weigh 38 kg more (2026-12-17, as the user asked: vehicle.ts, LOAD_PARTS), 1416 kg in all: it is 0.7% slower
// on Earth, 0.85% on Titan, 0.5% on LHS 1140 b, 0.3% on Mars and the same on the Moon's airless courses (the median).
// No other car drives otherwise.
// v39: CRATER RIM is laid for the Moon's gravity (2026-12-17, as the user asked: stage.ts, Laying), another road under the
// same name. No other course drives otherwise.
// v40: the Moon rover has 1.3 times the electric car's power per tonne and not 0.7, and its pace's top speed is that car's
// (2026-12-17, as the user asked: vehicle.ts, MOON_ROVER): it is 2% to 9% quicker. No other car drives otherwise; CRATER RIM
// has four splits.
// v41: DUNE CORRIDOR is laid for Titan, and over its dune (2026-12-17, as the user asked: stage.ts, TITAN_LAYING), another
// road under the same name. No other course drives otherwise.
// v42: a fan car's fans press with less where its skirts leave the ground (2026-12-18, as the user asked: physics.ts,
// skirtLeak; vehicle.ts, fanSealed), in place of the share of its wheels on the ground: it is 0.13% slower on Earth
// (the median, at most 1.2%), 0.1% on Titan and LHS 1140 b, the same on Mars and the Moon. No other car drives otherwise.
// v43: a fan car's skirts give, following the ground down to 15 mm below the line through its wheels (2026-12-18, as
// the user asked: "add flexible skirts"; vehicle.ts, Fan: reach): 0.14% faster on Earth than v42 (the median, at most
// 1.0%), 0.1% on LHS 1140 b, 0.04% on Titan, the same on Mars and the Moon. No other car drives otherwise.
// v44: the aero kit's splitter, wing, diffuser and floor, and a fan car's skirts, break with the faces of the bodywork
// that they are on (2026-12-18, as the user asked: "make body damage directional in the physics"; physics.ts: faceLoss,
// floorParts, skirtLeak). A car that hits nothing drives as before (the autopilot's 40 races on Earth the same); of
// the driver with keys' 40, the 7 whose car was hurt went otherwise, from 4.5 s quicker to 11.8 s slower, the hits
// after the first being others.
// v45: the motors' radiator has a fan that blows through it while a motor is warm and the car slow, and a hole in it no
// longer takes the still air from the motors' housings (2026-12-20, as the user asked: "change the game so a car whose
// motors are too hot to drive can cool down while it stands still"; physics.ts: RADIATOR_FAN_AIR). Of 248 races of the
// electric cars on the five worlds, both drivers, 246 went the same to the last bit, and two, each with its radiator
// holed, had a motor 1 °C cooler at its hottest, in the same time. A car whose motors get too hot drives otherwise.
// v46: the cars made for one world have their motors' heat sized by their power, and on a world whose air cannot carry
// it (the Moon, Mars) every electric car has a panel that faces the sky (2026-12-20, as the user asked: "Fix
// high-gravity car radiator slow cooling. Can we create a Moon/Mars specific radiator that would actually help?";
// vehicle.ts: madeFor, SKY_PANEL). Of 248 races of the electric cars on the five worlds, all went in the same time; in
// 100 the motors' heat differed. A car whose motors get hot drives otherwise.
// v47: the panel that faces the sky has its mass, 6 kg a square metre, and is held to what the roof carries, 2.5 m²
// (2026-12-20, as the user asked; vehicle.ts: withSkyPanel). On the Moon the autopilot's times are as they were; on
// Mars, 13 kg heavier, its median is 0.2 s slower. A car not set up for the world, its panel smaller than its power
// asks, cools more slowly when its motors are too hot.
// v48: the rear wing meets the air at an angle (2026-12-21, as the user asked after asking whether the damage from the
// driving school's jumps is realistic; vehicle.ts: Wing, wingSlope): coming up at it from below it presses less, and
// lifts the tail past its setting's angle, so in the air the car flies near level where it lifted its nose; and the
// school's third jump is 16 m to each side where 12 (proving.ts: SCHOOL_JUMPS). The autopilot's times on the five
// worlds are within 0.1%; a car that jumps lands otherwise.
// v49: the wind pushes the car (2026-12-22, as the user asked: "yes, add the wind's push on the car"; physics.ts:
// Options.wind, vehicle.ts: SIDE_AIR): its air forces go by the air's speed past it, and it has a side, which a slide
// feels too where no wind blows. The autopilot's times on the five worlds are within 0.1%; a driver who slides or jumps
// goes otherwise.
export const BEST_VERSION = 'v49';
const PREFIX = `hairpin-theory/best/${BEST_VERSION}/`;

/** What a best time belongs to: the course, the world (a dome's world is its own), the car and whether it was set up for
 *  the world's gravity or is as it is on Earth. A time in one is not a time in another. */
export const bestKey = (course: string, world: string, car: string, setUp: boolean): string => [course, world, car, setUp ? 'own' : 'earth'].join('/');

const valid = (b: unknown): b is Best => !!b && typeof b === 'object' && Number.isFinite((b as Best).time) && (b as Best).time > 0
  && Array.isArray((b as Best).splits) && (b as Best).splits.every(Number.isFinite);

/** Best times in `store`, or in memory where there is no store or it refuses (a private window, a full disk). */
export function createBestTimes(store: Store | null): BestTimes {
  const memory = new Map<string, Best>();
  const read = (key: string): Best | null => {
    const kept = memory.get(key);
    if (kept) return kept;
    try {
      const b: unknown = JSON.parse(store?.getItem(PREFIX + key) ?? 'null');
      return valid(b) ? b : null;
    } catch { return null; }
  };
  return {
    get: read,
    offer(key, result, aids) {
      const best = read(key);
      if (best && best.time <= result.time) return false;
      const b: Best = { time: result.time, splits: result.splits.slice(), ...(aids ? { aids } : {}) };
      memory.set(key, b);
      try { store?.setItem(PREFIX + key, JSON.stringify(b)); } catch { /* kept in memory */ }
      return true;
    },
  };
}
