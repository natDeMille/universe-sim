// Every lesson must actually work: run each step the way the page does and
// check that what it promises happens. A lesson that cannot be passed is a
// lesson that will embarrass someone in front of a class.
// Run with: node packs/neuron/lessons.test.mjs
import { Engine } from '../../engine/engine.js';
import { loadUniverse } from '../load.js';
import { pack as proteins } from '../proteins/index.js';
import { pack as neuron } from './index.js';
import { lessons } from './lessons.js';

const build = () => loadUniverse([proteins, neuron]).root;

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}

// The level a condition is set on: the one you are looking at, or the
// nearest above it. The page works it out the same way, so a name like
// "temperature" means the body's, not the universe's.
function ownerOf(level, key) {
  for (let l = level; l; l = l.parent) {
    if (Object.prototype.hasOwnProperty.call(l.conditions, key)) return l;
  }
  return null;
}

// Run a lesson from the start, giving each step up to `seconds` to come true.
function play(lesson, seconds = 6) {
  const engine = new Engine(build());
  const reached = [];
  let here = engine.root.find('membrane');
  for (const step of lesson.steps) {
    if (step.level) here = engine.root.find(step.level) || here;
    for (const [name, on] of Object.entries(step.laws || {})) engine.setLaw(name, on);
    for (const [key, value] of Object.entries(step.hold || {})) {
      const owner = ownerOf(here, key);
      if (!owner) throw new Error('no level has a condition called ' + key);
      engine.hold(owner.name, key, value);
    }
    // A step the student is meant to do themselves is checked by doing it.
    for (const [key, value] of Object.entries({ ...step.set, ...step.solution })) {
      const owner = ownerOf(here, key);
      if (!owner) throw new Error('no level has a condition called ' + key);
      engine.set(owner.name, key, value);
    }
    let done = !step.check;
    for (let i = 0; i < seconds * 100 && !done; i++) {
      engine.step(0.01);
      done = step.check(engine);
    }
    reached.push(done);
  }
  return reached;
}

console.log('\nthe lessons');
for (const lesson of lessons) {
  test(lesson.title + ' is written properly', () => {
    if (!lesson.id || !lesson.title || !lesson.blurb) throw new Error('missing id, title or blurb');
    if (!lesson.steps.length) throw new Error('no steps');
    for (const step of lesson.steps) {
      if (!step.title || !step.text) throw new Error('a step has no title or text');
      if (step.check && typeof step.check !== 'function') throw new Error('check must be a function');
    }
  });

  test(lesson.title + ' can be finished', () => {
    const reached = play(lesson);
    const stuck = reached.findIndex((r) => !r);
    if (stuck !== -1) throw new Error('step ' + (stuck + 1) + ', "' + lesson.steps[stuck].title + '", never comes true');
  });
}

test('every lesson has a different id', () => {
  const ids = lessons.map((l) => l.id);
  if (new Set(ids).size !== ids.length) throw new Error('two lessons share an id');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed\n');
process.exit(failed ? 1 : 0);
