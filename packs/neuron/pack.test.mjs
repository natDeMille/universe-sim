// Tests for the neuron pack: does it behave like a neuron?
// Run with: node packs/neuron/pack.test.mjs
import { Engine } from '../../engine/engine.js';
import { loadUniverse } from '../load.js';
import { pack as proteins } from '../proteins/index.js';
import { pack as neuron } from './index.js';
import * as mem from './membrane.js';

// The neuron pack is something added on top of the core, so every test
// builds it the way the app does.
const build = () => loadUniverse([proteins, neuron]).root;

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}
function ok(cond, msg) { if (!cond) throw new Error(msg || 'expected true'); }
function near(a, b, tol, msg) {
  if (Math.abs(a - b) > tol) throw new Error((msg || 'value') + ': ' + a + ' is not within ' + tol + ' of ' + b);
}

// Run the simulation for a number of milliseconds, in 1 ms engine steps.
function run(engine, ms) { for (let i = 0; i < ms; i++) engine.step(0.001); }
function fresh() {
  const engine = new Engine(build());
  return { engine, membrane: engine.root.find('membrane') };
}

console.log('\nthe textbook numbers');
test('RT/F is about 26.7 mV at body temperature', () => near(mem.rtOverF(310.15), 26.7, 0.1));
test('E_Na is about +67 mV', () => near(mem.nernst('Na', 145, 12, 310.15), 66.6, 1));
test('E_K is about -95 mV', () => near(mem.nernst('K', 4, 140, 310.15), -95, 1));
test('E_Cl is about -76 mV', () => near(mem.nernst('Cl', 120, 7, 310.15), -75.9, 1));
test('gates start where Hodgkin and Huxley put them', () => {
  const s = mem.restingMembrane();
  near(s.m, 0.029, 0.002, 'm'); near(s.h, 0.754, 0.002, 'h'); near(s.n, 0.245, 0.002, 'n');
});
test('warmer gates run faster, 37 C is the reference', () => {
  near(mem.q10(37), 1, 1e-9);
  ok(mem.q10(47) > mem.q10(37) && mem.q10(27) < mem.q10(37));
});

console.log('\nat rest');
test('the membrane settles near -70 mV', () => {
  const { membrane, engine } = fresh();
  run(engine, 200);
  near(membrane.state.V, -70, 4, 'resting potential');
});
test('nothing fires on its own', () => {
  const { membrane, engine } = fresh();
  run(engine, 500);
  ok(membrane.state.spikes === 0, 'it fired ' + membrane.state.spikes + ' times with no input');
});
test('the pump holds sodium down', () => {
  const { membrane, engine } = fresh();
  run(engine, 300);
  ok(membrane.state.cin.Na < 20, 'sodium inside rose to ' + membrane.state.cin.Na);
});

console.log('\nthe action potential');
test('a big enough current fires it', () => {
  const { membrane, engine } = fresh();
  run(engine, 100);
  engine.set('membrane', 'stim', 12);
  run(engine, 100);
  ok(membrane.state.spikes > 0, 'no spike at 12 uA/cm2');
});
test('the spike overshoots zero', () => {
  const { membrane, engine } = fresh();
  engine.set('membrane', 'stim', 12);
  let peak = -100;
  for (let i = 0; i < 100; i++) { engine.step(0.001); peak = Math.max(peak, membrane.state.V); }
  ok(peak > 20, 'the peak only reached ' + peak.toFixed(1) + ' mV');
});
test('a small current does not', () => {
  const { membrane, engine } = fresh();
  run(engine, 100);
  engine.set('membrane', 'stim', 1);
  run(engine, 200);
  ok(membrane.state.spikes === 0, 'it fired ' + membrane.state.spikes + ' times at 1 uA/cm2');
});
test('more current, more spikes', () => {
  const counts = [4, 8, 20].map((stim) => {
    const { membrane, engine } = fresh();
    engine.set('membrane', 'stim', stim);
    run(engine, 200);
    return membrane.state.spikes;
  });
  ok(counts[0] <= counts[1] && counts[1] <= counts[2], 'spike counts went ' + counts.join(', '));
});
test('two spikes are never closer than the refractory period', () => {
  const { membrane, engine } = fresh();
  engine.set('membrane', 'stim', 30);
  run(engine, 300);
  const times = membrane.state.spikeTimes;
  ok(times.length > 2, 'only ' + times.length + ' spikes to compare');
  for (let i = 1; i < times.length; i++) {
    ok(times[i] - times[i - 1] > 2, 'two spikes ' + (times[i] - times[i - 1]).toFixed(2) + ' ms apart');
  }
});

console.log('\nswitching a law off');
test('no Nav, no spike (what TTX does)', () => {
  const { membrane, engine } = fresh();
  engine.setLaw('sodium-channel', false);
  engine.set('membrane', 'stim', 20);
  run(engine, 300);
  ok(membrane.state.spikes === 0, 'it fired ' + membrane.state.spikes + ' times without sodium channels');
});
test('no Kv, the spike cannot repolarise', () => {
  const a = fresh(); const b = fresh();
  b.engine.setLaw('potassium-channel', false);
  a.engine.set('membrane', 'stim', 12); b.engine.set('membrane', 'stim', 12);
  run(a.engine, 150); run(b.engine, 150);
  ok(b.membrane.state.V > a.membrane.state.V + 20,
     'without Kv it sat at ' + b.membrane.state.V.toFixed(1) + ' mV, with Kv at ' + a.membrane.state.V.toFixed(1));
});
test('no pump, sodium builds up inside', () => {
  const { membrane, engine } = fresh();
  engine.setLaw('sodium-pump', false);
  engine.set('membrane', 'stim', 20);
  run(engine, 400);
  ok(membrane.state.cin.Na > 12, 'sodium inside is still ' + membrane.state.cin.Na.toFixed(2) + ' mM');
});
test('switching off diffusion locks the membrane, not the body', () => {
  const { engine } = fresh();
  engine.setLaw('diffusion', false);
  ok(engine.root.find('membrane').status === 'locked', 'the membrane kept running');
  ok(engine.root.find('body').status === 'ok', 'the body stopped too');
});

console.log('\nthe chain across levels');
test('the neuron reports the rate the channels produced', () => {
  const { membrane, engine } = fresh();
  engine.set('membrane', 'stim', 15);
  run(engine, 300);
  ok(engine.root.find('neuron').state.rate === membrane.state.rate, 'the neuron and the membrane disagree');
});
test('more iron means more myelin', () => {
  const low = fresh(); const high = fresh();
  low.engine.set('body', 'iron', 5); high.engine.set('body', 'iron', 90);
  low.engine.set('membrane', 'stim', 15); high.engine.set('membrane', 'stim', 15);
  for (let i = 0; i < 2000; i++) { low.engine.step(0.01); high.engine.step(0.01); }
  ok(high.engine.root.find('brain').state.myelin > low.engine.root.find('brain').state.myelin + 0.1,
     'myelin: ' + low.engine.root.find('brain').state.myelin.toFixed(2) + ' vs ' + high.engine.root.find('brain').state.myelin.toFixed(2));
});
test('a quiet neuron myelinates less than a busy one', () => {
  const quiet = fresh(); const busy = fresh();
  quiet.engine.set('body', 'iron', 90); busy.engine.set('body', 'iron', 90);
  busy.engine.set('membrane', 'stim', 20);
  // 10 ms steps: fast enough for myelin to build, fine enough that the
  // membrane keeps up instead of waiting.
  for (let i = 0; i < 3000; i++) { quiet.engine.step(0.01); busy.engine.step(0.01); }
  ok(busy.engine.root.find('brain').state.myelin > quiet.engine.root.find('brain').state.myelin,
     'the busy neuron did not myelinate more');
});
test('more myelin, faster conduction', () => {
  const { engine } = fresh();
  const brain = engine.root.find('brain');
  engine.set('body', 'iron', 100);
  engine.set('membrane', 'stim', 20);
  for (let i = 0; i < 2000; i++) engine.step(0.01);
  ok(brain.state.speed > 1 && brain.state.speed <= 100, 'speed is ' + brain.state.speed);
});
test('a cold brain myelinates almost not at all', () => {
  const cold = fresh(); const warm = fresh();
  for (const t of [cold, warm]) { t.engine.set('body', 'iron', 90); t.engine.set('membrane', 'stim', 15); }
  // The brain works its own temperature out, so to make it cold you hold it
  // cold. Dropping the body alone would take minutes to reach the brain.
  cold.engine.hold('brain', 'temperature', 22);
  for (let i = 0; i < 2000; i++) { cold.engine.step(0.01); warm.engine.step(0.01); }
  ok(warm.engine.root.find('brain').state.myelin > cold.engine.root.find('brain').state.myelin,
     'the cold body myelinated as fast as the warm one');
});

console.log('\nsaving');
test('a saved run comes back the same', () => {
  const { membrane, engine } = fresh();
  engine.set('membrane', 'stim', 12);
  run(engine, 120);
  const saved = JSON.parse(JSON.stringify(engine.save()));
  const again = new Engine(build());
  again.load(saved);
  run(again, 120);
  near(again.root.find('membrane').state.V, membrane.state.V, 1e-6, 'voltage after reloading');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed\n');
process.exit(failed ? 1 : 0);
