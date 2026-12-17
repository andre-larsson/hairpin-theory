// The setup's preview (src/game/preview.ts, shown by the setup's screen): its figures held to the car's numbers and the
// setup's steps written out again here, its table to what it shows, and on the screen, for every car on every world in
// the open and under a dome, that it is the same whatever row the keys are on and that every row that steps moves it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CHOICE, resolve, type Choice } from '../src/game/choice.ts';
import { openMenu, pressMenu, screenOf, type MenuContext, type MenuState } from '../src/game/menu.ts';
import { airSpeed, carFigures, previewTable, type Figure } from '../src/game/preview.ts';
import { WORLDS } from '../src/sim/environment.ts';

/** What the setup's screen sets on the choice. */
const SETUP_KEYS = ['setUp', 'wing', 'ride', 'springs', 'brakes', 'diff', 'gearing', 'antilag', 'fans', 'drive'] as const;
const idle: MenuContext = { today: '2026-12-08', running: false, best: () => '', route: () => null };
const value = (fs: readonly Figure[], label: string): number => {
  const f = fs.find(x => x.label === label);
  assert.ok(f && typeof f.value === 'number', `${label} is a number`);
  return f.value as number;
};
const figuresOf = (c: Choice): Figure[] => { const r = resolve(c); return carFigures(r.vehicle, r.env, r.onLand.surface); };
/** Every world, in the open and under its first dome (stage 3), with every car that runs there. */
const everywhere = (): Choice[] => WORLDS.flatMap(w => [0, 3].flatMap(stage => {
  const c: Choice = { ...FIRST_CHOICE, world: w.id, stage };
  return resolve(c).cars.filter(v => !resolve(c).refused.has(v.id)).map(v => ({ ...c, car: v.id }));
}));

test('the preview\'s figures, against the setup\'s steps written out again: ride 2 cm, springs 15%, the front\'s share of the braking 3 points, the differentials 60%, the gearing 6%, the kit 18 kg', () => {
  for (const c of everywhere()) {
    const at = figuresOf(c), where = `${c.car} on ${c.world}, stage ${c.stage}`;
    const step = (k: 'ride' | 'springs' | 'brakes' | 'diff' | 'gearing'): Figure[] => figuresOf({ ...c, [k]: 1 });
    const near = (got: number, want: number, what: string): void => assert.ok(Math.abs(got - want) <= 1e-9 * Math.max(1, Math.abs(want)), `${where}, ${what}: ${got}, not ${want}`);
    near(value(step('ride'), 'Centre of mass') - value(at, 'Centre of mass'), 2, 'ride height');
    near(value(step('springs'), 'Springs, front') / value(at, 'Springs, front'), 1.15, 'springs, front');
    near(value(step('springs'), 'Springs, rear') / value(at, 'Springs, rear'), 1.15, 'springs, rear');
    near(value(step('springs'), 'Dampers, front') / value(at, 'Dampers, front'), Math.sqrt(1.15), 'dampers');
    near(value(step('brakes'), 'Front brakes') - value(at, 'Front brakes'), 3, 'front brakes');
    near(value(step('brakes'), 'Brake torque'), value(at, 'Brake torque'), 'the braking as a whole');
    near(value(step('diff'), 'Differentials') / value(at, 'Differentials'), 1.6, 'differentials');
    near(value(at, 'Geared for') / value(step('gearing'), 'Geared for'), 1.06, 'gearing');
    const r = resolve(c), v = r.vehicle;
    // set up for the gravity it runs in, the car rests where it is built to (vehicle.ts: setUpFor)
    if (v.setupGravity === r.env.gravity) near(value(at, 'Centre of mass'), v.setups[r.onLand.surface].cgH * 100, 'the centre of mass');
    if (r.base.bare) continue;
    near(value(at, 'Mass') - value(figuresOf({ ...c, wing: -1 }), 'Mass'), 18, 'the kit\'s mass');
  }
});

test('the air\'s figures: at 100 km/h on Earth and at that times the root of the gravity\'s share elsewhere, the downforce and the drag of the body, the wing and the floor as shares of the weight, and none with no air', () => {
  for (const w of WORLDS) assert.equal(Math.round(airSpeed(w.gravity) * 3.6), Math.round(100 * Math.sqrt(w.gravity / 9.81)), w.id);
  assert.equal(airSpeed(9.81) * 3.6, 100);
  // the four-wheel-drive car on Earth with its kit at half: its body's lift area 0.3 m² at its centre of mass, the
  // wing's 0.5 m² at half of 1.3, the floor's 1.15 m² (vehicle.ts: RALLY_CAR, WING_KIT, KIT_FLOOR)
  const r = resolve(FIRST_CHOICE), v = r.vehicle, q = 0.5 * 1.2 * (100 / 3.6) ** 2, weight = v.mass * 9.81;
  const at = carFigures(v, r.env, r.onLand.surface);
  assert.ok(Math.abs(value(at, 'Downforce, 100 km/h') - q * (0.3 + 0.5 * 0.65 + 1.15) / weight * 100) < 1e-9);
  // its drag: the body's 0.72 m², the wing's profile and the drag that its lift brings, the floor's 0.19 m²
  const wing = 0.5 * (0.04 + 0.65 ** 2 / (Math.PI * 0.85 * 4.5));
  assert.ok(Math.abs(value(at, 'Drag, 100 km/h') - q * (0.72 + wing + 0.19) / weight * 100) < 1e-9);
  // as built, the kit shares the downforce between the axles as the weight is (vehicle.ts: withKit)
  assert.ok(Math.abs(value(at, 'Downforce on front') - v.b / (v.a + v.b) * 100) < 1e-9);
  // with no air, none, and nothing to share
  const moon = resolve({ ...FIRST_CHOICE, world: 'moon' }), none = carFigures(moon.vehicle, moon.env, moon.onLand.surface);
  assert.equal(none.find(f => f.label.startsWith('Downforce,'))?.value, 'None'); assert.equal(none.find(f => f.label.startsWith('Drag,'))?.value, 'None');
  assert.ok(!none.some(f => f.label === 'Downforce on front'));
});

test('the preview\'s table: the car and how far it is from stock to the stock figure\'s decimals, the difference that of what is shown, and a row marked where they differ', () => {
  const stock: Figure[] = [
    { label: 'Mass', value: 1198.4, unit: 'kg', whole: true }, { label: 'Springs, front', value: 20.84, unit: 'N/mm' },
    { label: 'Downforce', value: 6.96, unit: '% of weight', sig: 2 }, { label: 'Tyres', value: 0.9012, unit: 'kN' }, { label: 'Anti-lag', value: 'On', unit: '' },
    { label: 'Fans', value: 139.4, unit: '% of weight', sig: 2 }, { label: 'Differentials', value: 1265, unit: 'N·m' },
  ];
  const now: Figure[] = [
    { label: 'Mass', value: 1216.4, unit: 'kg', whole: true }, { label: 'Springs, front', value: 20.84 * 1.15 ** 2, unit: 'N/mm' },
    { label: 'Downforce', value: 6.94, unit: '% of weight', sig: 2 }, { label: 'Tyres', value: 0.9012, unit: 'kN' }, { label: 'Anti-lag', value: 'Off', unit: '' },
    { label: 'Fans', value: 278.8, unit: '% of weight', sig: 2 }, { label: 'Differentials', value: 1265 * 1.6, unit: 'N·m' },
  ];
  assert.deepEqual(previewTable(stock, now), [
    { cells: ['', 'Now', 'vs Stock'], mark: false, head: true },
    { cells: ['Mass', '1216 kg', '+18'], mark: true },
    { cells: ['Springs, front', '27.6 N/mm', '+6.8'], mark: true },
    // to the one decimal that stock's 6.96 needs for two digits: 6.9 against 7.0, shown as 7
    { cells: ['Downforce', '6.9% of weight', '−0.1'], mark: true },
    { cells: ['Tyres', '0.901 kN', ''], mark: false },
    { cells: ['Anti-lag', 'Off', ''], mark: true },
    // to two digits, as the recommendation says the fans' share: 140, and 280 to the same place
    { cells: ['Fans', '280% of weight', '+140'], mark: true },
    { cells: ['Differentials', '2020 N·m', '+750'], mark: true },
  ]);
  // the same figures: nothing marked, no difference
  assert.ok(previewTable(stock, stock).slice(1).every(r => !r.mark && r.cells[2] === ''));
});

test('the setup\'s screen: the preview is the same on every row, nothing marked on Stock, no cell that is not a number or a word, and every row that steps moves it, every car on every world in the open and under a dome', () => {
  const setupOf = (c: Choice): MenuState => {
    let s = openMenu(c, false);
    s = { ...s, screen: 'setup', focus: 'preset', opened: [{ choice: s.choice, preset: s.preset, own: s.own, custom: s.custom, trial: s.trial, screen: 'hub', focus: 'setup' }] };
    return s;
  };
  for (const c of everywhere()) {
    const where = `${c.car} on ${c.world}, stage ${c.stage}`;
    let s = setupOf(c);
    // to Stock: the preset steps through what is offered
    for (let i = 0; i < 3 && s.preset !== 'built'; i++) s = pressMenu(s, 'right', idle).state;
    assert.equal(s.preset, 'built', where);
    const v = screenOf(s, idle), p = v.preview;
    assert.ok(p, where);
    assert.ok(p.table.slice(1).every(r => !r.mark && r.cells[2] === ''), `${where}: stock is stock`);
    for (const r of p.table) for (const cell of r.cells) assert.ok(!/NaN|Infinity|undefined/.test(cell), `${where}: ${cell}`);
    for (let i = 0; i < v.rows.length; i++) {
      const row = v.rows[i]!, on = { ...s, focus: row.id };
      assert.deepEqual(screenOf(on, idle).preview, p, `${where}: the preview on ${row.id}`);
      if (!row.steps) continue;
      const right = pressMenu(on, 'right', idle).state, moved = right !== on && right.choice !== on.choice ? right : pressMenu(on, 'left', idle).state;
      const after = screenOf(moved, idle).preview!, changed = after.table.some((t, j) => t.cells.join('|') !== p.table[j]?.cells.join('|'));
      // (the preset moves it where the preset it steps to sets the car otherwise: the recommendation is Stock in many places)
      const set = (x: Choice): string => SETUP_KEYS.map(k => String(x[k])).join('|');
      if (row.id === 'preset') assert.equal(changed, set(moved.choice) !== set(on.choice), `${where}: the preset moves the preview as it changes the car`);
      // (with no air the wing's setting changes nothing but whether the kit is there, and its mass: the preview says
      // that the air presses with none)
      else if (row.id === 'wing' && !(resolve(on.choice).env.airDensity > 0) && moved.choice.wing >= 0 && on.choice.wing >= 0) assert.ok(!changed, `${where}: the wing in no air`);
      else assert.ok(changed, `${where}: ${row.id} moves the preview`);
    }
  }
});
