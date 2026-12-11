// How each texture layer is laid on the land (src/render/theme.ts: layerKinds, for the varied shader in gl.ts): every
// road only along its length, every ground both ways, and nothing that is not the land.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DOME_THEMES, L, LAND_THEMES, layerKinds } from '../src/render/theme.ts';

test('the layers of the land are laid without their repeat, and no others', () => {
  const kinds = layerKinds();
  assert.equal(kinds.length, L.COUNT);
  for (const t of [...Object.values(LAND_THEMES), DOME_THEMES].flatMap(x => Object.values(x))) {
    assert.equal(kinds[t.road], 1, 'a road keeps its lanes: it is varied along its length only');
    for (const l of [t.shoulder, t.ground, t.rock]) assert.ok(kinds[l] === 2 || kinds[l] === 1);
  }
  for (const l of [L.GRAVEL, L.SNOWROAD, L.TARMAC, L.MOON_ROAD, L.MARS_ROAD, L.TITAN_ROAD, L.BARE_ROAD]) assert.equal(kinds[l], 1);
  for (const l of [L.FOREST, L.SHOULDER, L.ROCK, L.SNOW, L.MARS, L.TITAN, L.REGOLITH, L.ICE, L.BARE]) assert.equal(kinds[l], 2);
  for (const l of [L.BARK, L.SPRUCE, L.LEAVES, L.FERN, L.PAINT, L.GLASS, L.WHEEL, L.SIGNS, L.SHADOW, L.DUST, L.DOME]) assert.equal(kinds[l], 0);
});
