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

console.log('\nheat really moving');
const hot = () => {
  const u = loadUniverse([proteins, neuron]);
  return { u, engine: new Engine(u.root) };
};
const celsius = (level) => level.conditionValues().temperature - 273.15;

test('the Earth works out about 15 C from sunlight in and infrared out', () => {
  const u = loadUniverse([]);
  const engine = new Engine(u.root);
  engine.setMode('earth', 'temperature', 'worked');
  for (let i = 0; i < 1500; i++) engine.step(86400);     // four years a day at a time
  const t = celsius(engine.root.find('earth'));
  ok(Math.abs(t - 15) < 1, 'the Earth settled at ' + t.toFixed(1) + ' C, not about 15');
});

test('with no greenhouse the Earth is about -18 C, as it would really be', () => {
  const u = loadUniverse([]);
  const engine = new Engine(u.root);
  engine.setMode('earth', 'temperature', 'worked');
  engine.set('earth', 'greenhouse', 0);
  for (let i = 0; i < 5000; i++) engine.step(86400);
  const t = celsius(engine.root.find('earth'));
  ok(Math.abs(t + 18) < 2, 'the Earth settled at ' + t.toFixed(1) + ' C, not about -18');
});

test('a warm body on a 15 C Earth needs no help from its thermostat', () => {
  const { engine, u } = hot();
  for (let i = 0; i < 600; i++) engine.step(1);
  const body = u.root.find('body');
  ok(Math.abs(body.stores.heat.held) < 2,
     'the thermostat is doing ' + body.stores.heat.held.toFixed(1) + ' W for nothing');
});

test('a colder Earth makes the thermostat work harder', () => {
  const { engine, u } = hot();
  engine.set('earth', 'temperature', 5);
  for (let i = 0; i < 600; i++) engine.step(1);
  const held = u.root.find('body').stores.heat.held;
  ok(held > 40 && held < 55, 'the thermostat is doing ' + held.toFixed(1) + ' W, expected about 45');
});

test('with its thermostat off a body drifts toward the air around it', () => {
  const { engine, u } = hot();
  engine.set('earth', 'temperature', 5);
  engine.setLaw('thermostat', false);
  const body = u.root.find('body');
  const before = celsius(body);
  for (let i = 0; i < 3600; i++) engine.step(10);        // ten hours
  ok(celsius(body) < before - 3, 'the body held its temperature with no thermostat');
  ok(celsius(body) > 20, 'the body went colder than the heat it makes allows');
});

test('the brain runs about half a degree warmer than the body', () => {
  const { engine, u } = hot();
  for (let i = 0; i < 600; i++) engine.step(1);
  const gap = celsius(u.root.find('brain')) - celsius(u.root.find('body'));
  ok(gap > 0.2 && gap < 1, 'the brain is ' + gap.toFixed(2) + ' C above the body');
});

test('the neuron shares the brain temperature instead of keeping its own', () => {
  const { engine, u } = hot();
  const neuronLevel = u.root.find('neuron'), brain = u.root.find('brain');
  ok(neuronLevel.modeOf('temperature') === 'shared', 'the neuron should share');
  engine.hold('brain', 'temperature', 30);
  engine.step(0.01);
  ok(Math.abs(celsius(neuronLevel) - celsius(brain)) < 1e-6, 'the neuron did not follow the brain');
});

test('the books balance with the body, brain and Earth all running', () => {
  const { engine } = hot();
  for (let i = 0; i < 2000; i++) engine.step(0.05);
  const l = engine.ledger;
  ok(Math.abs(l.error) < Math.abs(l.moved || 1) * 1e-6,
     'heat in, out and stored are out by ' + l.error);
});

test('heat stops crossing when thermodynamics is switched off', () => {
  const { engine, u } = hot();
  engine.setLaw('thermodynamics', false);
  const body = u.root.find('body');
  const before = body.stores.heat.amount;
  engine.step(10);
  ok(Math.abs(body.stores.heat.amount - before) < 1e-6, 'heat moved with the law off');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed\n');
process.exit(failed ? 1 : 0);
