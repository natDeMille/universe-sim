// Tests for the neuron you can design: does each change go the textbook way,
// and does the page stay quiet when nothing really changed?
// Run with: node packs/neuron/anatomy.test.mjs
import { PARTS, PK, LAWS, ALL, RUNS, fresh, body, wire, once, simulate, clear, route } from './anatomy.js';

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}
function ok(cond, msg) { if (!cond) throw new Error(msg || 'expected true'); }

const typical = fresh(), base = { true: simulate(typical, true), false: simulate(typical, false) };
// Set one slider on every neuron of a type, and compare with a typical network.
function change(part, key, to, { i = 9, late = true, one = false } = {}) {
  const cells = fresh(), type = cells[i].type;
  cells.forEach((c, j) => { if (j === i || (!one && c.type === type)) c.v[part][key] = to; });
  const now = simulate(cells, late), was = base[late];
  return { q: now.Q[i], fires: now.rate[i] / was.rate[i], net: now.net / was.net, muscle: now.muscle / was.muscle, ...route(part, now, was, i, cells, typical, late) };
}
const BASKET = 5, MOTOR = 16;

console.log('\nthe anatomy');
test('every part has a name, a job, a view and a slider', () => {
  for (const k of PK) { const p = PARTS[k]; ok(p.name && p.does && p.idea && p.sliders.length, k); ok(['neuron', 'inside', 'synapse', 'membrane'].includes(p.view), k); }
});
test('every law depends on things that exist', () => {
  for (const [k, l] of Object.entries(ALL)) for (const d of l.from) ok(d === '.type' || (d[0] === '.' ? PARTS[d.slice(1)] : ALL[d]), k + ' needs ' + d);
  for (const [k, l] of Object.entries(LAWS)) ok(typeof l.how === 'function', k);
});
test('the neurons used here are the types the tests say', () => ok(typical[9].type === 'pyramidal' && typical[BASKET].type === 'basket' && typical[MOTOR].type === 'motor'));

console.log('\nenergy and ions');
test('more active mitochondria stop at the pumps, which had enough', () => { const r = change('mito', 'n', 1.5); ok(r.q.work < 1.1 && r.path.join() === 'atp', r.path.join()); });
test('without energy the neuron depolarises and goes silent', () => { const r = change('mito', 'n', 0.1); ok(r.q.rest > -60 && r.fires < 0.05); });
test('without pumps the neuron depolarises and goes silent', () => { const r = change('pump', 'n', 0.1); ok(r.q.rest > -55 && r.fires < 0.05); });
test('fewer K+ leak channels depolarise it', () => { const r = change('leak', 'n', 0.6); ok(r.q.rest > -71 && r.fires > 1); });
test('more K+ outside depolarises it', () => { const r = change('fluid', 'k', 1.5); ok(r.q.rest > -71 && r.fires > 1); });

console.log('\nshape and speed');
test('losing myelin slows and loses signals', () => { const r = change('myelin', 'wrap', 0); ok(r.q.speed < 2 && r.q.pass < 0.5 && r.muscle < 1); });
test('a wider axon is faster', () => ok(change('axon', 'wide', 1.5).q.speed > base.true.Q[9].speed));
test('fewer neurofilaments make it slower', () => ok(change('fils', 'n', 0.3).q.speed < base.true.Q[9].speed));
test('without nodes the signal is blocked', () => ok(change('nodes', 'n', 0).q.pass < 0.2));
test('a smaller cell body fires more easily', () => ok(change('soma', 'size', 0.6).fires > 1));

console.log('\nchannels and synapses');
test('fewer Na+ channels, less firing', () => ok(change('na', 'n', 0.4).fires < 1));
test('fewer K+ channels, more firing; more, less', () => ok(change('k', 'n', 0.4).fires > 1 && change('k', 'n', 1.5).fires < 1));
test('halving Ca2+ channels cuts release by more than half', () => ok(change('ca', 'n', 0.5).q.release < 0.4));
test('an empty smooth ER weakens release', () => ok(change('ser', 'n', 0.1).q.release < 0.6));
test('slower re-uptake keeps the signal there longer', () => { const r = change('reup', 'n', 0.5); ok(r.q.stay > 1.2 && r.net > 1); });
test('no receptors or no spines, it hears less', () => ok(change('rec', 'n', 0).fires < 1 && change('spines', 'n', 0).fires < 1));
test('a calming neuron works the other way round', () => ok(change('ca', 'n', 0.3, { i: BASKET }).net > 1 && change('reup', 'n', 0.5, { i: BASKET }).net < 1.03));
test('motor neurons without vesicles weaken the muscle', () => ok(change('ves', 'n', 0.1, { i: MOTOR }).muscle < 0.5));

console.log('\ngenes and proteins');
test('blocked pores starve it of proteins, leaky ones do not help', () => ok(change('pores', 'n', 0).q.prot < 0.2 && change('pores', 'n', 1.5).q.prot < 1));
test('changes to making proteins do nothing right away', () => {
  for (const k of ['nucleus', 'nucleolus', 'rer', 'golgi', 'tubes']) ok(!change(k, 'n', 0.1, { late: false }).path.length, k);
});

console.log('\nkeeping out noise');
test('a part with no law changes nothing and says so', () => { const r = change('perox', 'n', 0); ok(!r.path.length && !r.next); });
test('the same network with other random nudges never counts as a change', () => {
  const Q = typical.map((c) => body(c, true)), L = wire(typical);
  const worlds = Array.from({ length: 12 }, (_, g) => ({ runs: Array.from({ length: RUNS }, (_, r) => once(typical, Q, L, 100 + g * RUNS + r)) }));
  let alarms = 0;
  for (let g = 1; g < worlds.length; g++) {
    const now = worlds[g], was = worlds[g - 1];
    typical.forEach((_, i) => { alarms += clear(now, was, (r) => r.rate[i], 0.1); });
    alarms += clear(now, was, (r) => r.net, 0.05) + clear(now, was, (r) => r.muscle, 0.1);
  }
  ok(!alarms, alarms + ' false alarms');
});
test('the same change always gives the same answer', () => ok(change('myelin', 'wrap', 0).net === change('myelin', 'wrap', 0).net));
test('changing the type rewires the network', () => {
  const cells = fresh().map((c) => (c.type === 'pyramidal' ? { ...c, type: 'purkinje' } : c)), now = simulate(cells, true);
  ok(now.L.map(String).join(';') !== base.true.L.map(String).join(';') && now.muscle < base.true.muscle);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
