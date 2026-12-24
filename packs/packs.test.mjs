// Tests for the packs as packs: does the core stand on its own, do packs
// plug in and come back out, and do two unrelated packs share the same parts
// without touching the engine?
// Run with: node packs/packs.test.mjs
import { Engine } from '../engine/engine.js';
import { loadUniverse } from './load.js';
import { pack as core } from './core/index.js';
import { pack as proteins } from './proteins/index.js';
import { pack as neuron } from './neuron/index.js';
import { pack as leaf } from './leaf/index.js';

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}
function ok(cond, msg) { if (!cond) throw new Error(msg || 'expected true'); }
const names = (u) => u.root.descendants().map((l) => l.name);

console.log('\nthe core on its own');
test('a universe loads with no other pack', () => {
  const u = loadUniverse([]);
  const engine = new Engine(u.root);
  ok(engine.root.find('universe'), 'no universe');
  ok(engine.root.find('earth'), 'no Earth');
  ok(engine.root.descendants().every((l) => l.status === 'ok'), 'something is already broken');
});
test('the core alone still runs and something moves in it', () => {
  const u = loadUniverse([]);
  const engine = new Engine(u.root);
  const matter = engine.root.find('matter');
  const before = matter.state.dots[0].x;
  for (let i = 0; i < 50; i++) engine.step(0.02);
  ok(matter.state.dots[0].x !== before, 'nothing moved');
});
test('the core knows nothing about neurons', () => {
  ok(!names(loadUniverse([])).includes('membrane'), 'a membrane turned up in the core');
});

console.log('\nadding a pack');
test('the neuron pack adds itself to a core universe', () => {
  const u = loadUniverse([proteins, neuron]);
  for (const name of ['body', 'brain', 'neuron', 'membrane', 'protein']) {
    ok(names(u).includes(name), 'no ' + name);
  }
});
test('taking the pack away leaves the core as it was', () => {
  const before = names(loadUniverse([]));
  loadUniverse([proteins, neuron]);
  const after = names(loadUniverse([]));
  ok(JSON.stringify(before) === JSON.stringify(after), 'the core was changed by loading a pack');
});
test('a pack says what it needs', () => {
  let threw = false;
  try { loadUniverse([neuron]); } catch { threw = true; }
  ok(threw, 'the neuron pack loaded without the proteins pack');
});
test('lessons come with the pack that owns them', () => {
  ok(loadUniverse([]).lessons.length === 0, 'the core brought lessons');
  ok(loadUniverse([proteins, neuron]).lessons.length > 0, 'the neuron pack brought none');
});

console.log('\nthe same parts in another place');
test('the leaf pack uses the same proteins pack', () => {
  const u = loadUniverse([proteins, leaf]);
  ok(names(u).includes('chlorophyll'), 'no protein in the chloroplast');
  ok(names(u).includes('chlorophyll-particles'), 'the protein is not made of anything');
});
test('a neuron and a leaf live in one universe', () => {
  const u = loadUniverse([proteins, neuron, leaf]);
  const engine = new Engine(u.root);
  engine.set('membrane', 'stim', 15);
  for (let i = 0; i < 200; i++) engine.step(0.01);
  ok(engine.root.find('membrane').state.rate > 10, 'the neuron is not firing');
  ok(engine.root.find('leaf').state.sugar > 0, 'the leaf made no sugar');
});
test('one law off stops both of them', () => {
  const u = loadUniverse([proteins, neuron, leaf]);
  const engine = new Engine(u.root);
  engine.setLaw('thermodynamics', false);
  ok(engine.root.descendants().every((l) => l.status === 'locked'), 'something survived with no thermodynamics');
});
test('two universes do not share switches', () => {
  const a = new Engine(loadUniverse([proteins, neuron]).root);
  const b = new Engine(loadUniverse([proteins, neuron]).root);
  a.setLaw('sodium-channel', false);
  ok(a.root.find('membrane').laws.find((l) => l.name === 'sodium-channel').enabled === false, 'the first did not change');
  ok(b.root.find('membrane').laws.find((l) => l.name === 'sodium-channel').enabled === true, 'the second changed too');
});

console.log('\nevery pack is described');
for (const p of [core, proteins, neuron, leaf]) {
  test(p.id + ' says what it is', () => {
    ok(p.title && p.blurb, 'no title or blurb');
    ok(p.build || p.attach, 'it cannot be loaded');
  });
}

console.log('\n' + passed + ' passed, ' + failed + ' failed\n');
process.exit(failed ? 1 : 0);
