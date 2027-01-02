// Tests for the universes you can choose: does each one really change
// something, and does the engine break the levels its card asks about?
// Run with: node packs/universes.test.mjs
import { Engine } from '../engine/engine.js';
import { loadUniverse } from './load.js';
import { pack as proteins } from './proteins/index.js';
import { pack as neuron } from './neuron/index.js';
import { universes, findUniverse, applyUniverse } from './universes.js';

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}
function ok(cond, msg) { if (!cond) throw new Error(msg || 'expected true'); }
const open = (id) => applyUniverse(new Engine(loadUniverse([proteins, neuron]).root), findUniverse(id));
const locked = (e) => e.root.descendants().filter((l) => l.status === 'locked').map((l) => l.name);

console.log('\nchoosing a universe');
test('ids are unique and every level named exists', () => {
  ok(new Set(universes.map((u) => u.id)).size === universes.length, 'two share an id');
  for (const u of universes) {
    const e = open(u.id);
    for (const name of [u.level, u.changes]) ok(!name || e.root.find(name), u.id + ' names a missing level: ' + name);
  }
});
test('only our universe has lessons', () => {
  ok(universes.filter((u) => u.lessons).map((u) => u.id).join() === 'ours');
});
test('an unknown id gives nothing', () => ok(findUniverse('nowhere') === null));
test('everything works in our universe', () => ok(locked(open('ours')).length === 0, locked(open('ours')).join()));
test('without heat every level stops', () => {
  const e = open('no-heat');
  ok(locked(e).length === e.root.descendants().length, locked(e).join());
});
test('without charge everything alive stops, proteins included, and the Earth does not', () => {
  const l = locked(open('no-charge'));
  for (const name of ['body', 'brain', 'neuron', 'membrane', 'protein']) ok(l.includes(name), name + ' still works');
  ok(!l.includes('earth'), l.join());
});
test('where nothing spreads the neuron stops, but the body and protein do not', () => {
  const l = locked(open('no-diffusion'));
  ok(l.includes('neuron') && !l.includes('body') && !l.includes('protein'), l.join());
});
test('the hotter Earth warms by itself, and the body holds steady', () => {
  const e = open('hot-earth'), earth = e.root.find('earth');
  const before = earth.conditions.temperature.value;
  for (let i = 0; i < 300; i++) e.step(3 * 86400);
  ok(earth.conditions.temperature.value > before + 20, 'only ' + earth.conditions.temperature.value);
  ok(Math.abs(e.root.find('body').conditions.temperature.value - 37) < 0.5, 'the body drifted');
});
test('one universe does not leak into the next', () => {
  open('no-heat');
  ok(locked(open('ours')).length === 0);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed\n');
process.exit(failed ? 1 : 0);
