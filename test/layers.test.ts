// The layers of src/ and what each may import. sim and game run in Node with no browser, so they import
// nothing from outside themselves. A new folder under src/ needs a line here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../src', import.meta.url));

const LAYERS: Record<string, { layers: string[]; packages: string[] }> = {
  sim: { layers: ['sim'], packages: [] },
  game: { layers: ['sim', 'game'], packages: [] },
  render: { layers: ['sim', 'game', 'render'], packages: ['three'] },
  audio: { layers: ['sim', 'game', 'audio'], packages: [] },
  input: { layers: ['sim', 'game', 'input'], packages: [] },
  ui: { layers: ['sim', 'game', 'ui'], packages: [] },
};

const IMPORT = /(?:^|[^.\w])(?:import|export)\s+(?:[^'"]*?\sfrom\s*)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? sources(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : []);
}

/** What is wrong with the imports of the files under `root`, as sentences. */
function problems(root: string): string[] {
  const out: string[] = [];
  for (const file of sources(root)) {
    const name = relative(root, file).split(sep).join('/'), layer = name.includes('/') ? name.split('/')[0]! : '';
    if (!layer) continue;      // files at the top of src/ put the layers together
    const rule = LAYERS[layer];
    if (!rule) { out.push(`${name}: src/${layer}/ has no rule in test/layers.test.ts`); continue; }
    for (const m of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      const spec = (m[1] ?? m[2])!;
      if (spec.startsWith('.')) {
        const target = relative(root, resolve(dirname(file), spec)).split(sep).join('/'), to = target.split('/')[0]!;
        if (target.startsWith('..')) out.push(`${name}: imports ${spec}, which is outside src/`);
        else if (!target.includes('/')) out.push(`${name}: imports ${spec}, a file at the top of src/`);
        else if (!rule.layers.includes(to)) out.push(`${name}: ${layer} must not import from ${to}`);
        if (!spec.endsWith('.ts')) out.push(`${name}: write ${spec} with its .ts ending, as Node needs it`);
      } else if (!rule.packages.includes(spec.split('/')[0]!)) out.push(`${name}: ${layer} must not import the package ${spec}`);
    }
  }
  return out;
}

test('every file in src/ imports only what its layer may', () => {
  assert.deepEqual(problems(SRC), []);
});

test('the check sees a wrong import', () => {
  const found = problems(fileURLToPath(new URL('./fixtures/layers', import.meta.url)));
  assert.deepEqual(found, [
    'game/rules.ts: game must not import from render',
    'sim/car.ts: sim must not import the package three',
    'sim/car.ts: sim must not import from game',
    'sim/car.ts: write ./tyre with its .ts ending, as Node needs it',
    'sim/car.ts: sim must not import the package node:fs',
    'world/sky.ts: src/world/ has no rule in test/layers.test.ts',
  ]);
});
