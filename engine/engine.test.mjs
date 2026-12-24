// Tests for the engine. Run them with:  node engine/engine.test.mjs
// They use no libraries, so there is nothing to install.

import { Engine, Level, Law, Quantity, Store, q, makeRandom } from './engine.js';

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}
function eq(a, b, msg = '') {
  const same = JSON.stringify(a) === JSON.stringify(b);
  if (!same) throw new Error((msg ? msg + ': ' : '') + 'expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a));
}
function close(a, b, tol = 1e-6, msg = '') {
  if (Math.abs(a - b) > tol) throw new Error((msg ? msg + ': ' : '') + a + ' is not within ' + tol + ' of ' + b);
}
function ok(cond, msg = '') { if (!cond) throw new Error(msg || 'expected true'); }
function throws(fn, msg = '') {
  try { fn(); } catch { return; }
  throw new Error((msg ? msg + ': ' : '') + 'expected it to throw');
}

// A small universe used by most of the tests.
function build() {
  const thermo = new Law({ name: 'thermo', label: 'Thermodynamics', provides: ['temperature'] });
  const em = new Law({ name: 'em', label: 'Electromagnetism', provides: ['voltage'] });

  const grow = new Law({
    name: 'grow', label: 'Growth', requires: ['iron'],
    step: (level, dt, c) => { level.state.size += c.conditions.iron * dt; },
  });

  // Needs a fine step: it would overshoot badly at one step per second.
  const fast = new Law({
    name: 'fast', label: 'Fast relaxation', requires: ['voltage'],
    step: (level, dt) => { level.state.v += (1 - level.state.v) * 20 * dt; },
  });

  const universe = new Level({
    name: 'universe', label: 'Universe', scale: 1e26,
    laws: [thermo, em],
    conditions: { temperature: q(2.7, 'K'), iron: q(0, '') },
  });
  const body = universe.add(new Level({
    name: 'body', label: 'Body', scale: 1.7, requires: ['temperature'],
    conditions: { temperature: q(37, 'C'), iron: q(10, '') },
    state: { size: 0 }, laws: [grow],
    summarise: (l) => ({ size: l.state.size }),
  }));
  const cell = body.add(new Level({
    name: 'cell', label: 'Cell', scale: 2e-5, requires: ['voltage'],
    timestep: 0.001, state: { v: 0 }, laws: [fast],
    summarise: (l) => ({ v: l.state.v }),
  }));
  return { universe, body, cell, thermo, em, grow, fast };
}

console.log('\nunits');
test('a plain number is a unitless quantity', () => {
  const level = new Level({ name: 'x', label: 'X', scale: 1, conditions: { n: 5 } });
  eq(level.conditions.n.unit, '');
  eq(level.conditions.n.si, 5);
});
test('Celsius becomes kelvin in SI', () => close(q(37, 'C').si, 310.15));
test('a quantity reads in another unit of the same kind', () => {
  close(q(37, 'C').in('K'), 310.15);
  close(q(500, 'ms').in('s'), 0.5);
});
test('reading across kinds is refused', () => throws(() => q(37, 'C').in('m')));
test('an unknown unit is refused', () => throws(() => q(1, 'furlong')));
test('a condition clamps to its range', () => {
  const t = q(37, 'C', { min: 0, max: 45 });
  eq(t.withValue(99).value, 45);
  eq(t.withValue(-10).value, 0);
});

console.log('\nconditions');
test('conditions fall to levels below', () => {
  const { cell } = build();
  eq(cell.effectiveConditions().iron.value, 10, 'cell inherits iron from body');
});
test('a level overrides what reaches it', () => {
  const { universe, body } = build();
  close(universe.conditionValues().temperature, 2.7);
  close(body.conditionValues().temperature, 310.15, 1e-6, 'body is 37 C in kelvin');
});
test('setting a condition reaches the levels below', () => {
  const { universe, cell } = build();
  const e = new Engine(universe);
  e.set('body', 'iron', 42);
  eq(cell.conditionValues().iron, 42);
});
test('setting an unknown condition is refused', () => {
  const { universe } = build();
  const e = new Engine(universe);
  throws(() => e.set('body', 'nonsense', 1));
});

console.log('\nthe dependency check');
test('a level with what it needs works', () => {
  const { universe } = build();
  const e = new Engine(universe);
  eq([universe.status, universe.children[0].status], ['ok', 'ok']);
});
test('switching a law off locks the levels that required it', () => {
  const { universe, cell } = build();
  const e = new Engine(universe);
  e.setLaw('em', false);
  eq(cell.status, 'locked');
  eq(cell.missing, ['voltage']);
});
test('a law short of something leaves its level at risk, not locked', () => {
  const sun = new Law({ name: 'sun', label: 'Sun', provides: ['light'] });
  const photo = new Law({ name: 'photo', label: 'Photosynthesis', requires: ['light'], step: () => {} });
  const root = new Level({ name: 'root', label: 'Root', scale: 1, laws: [sun] });
  const plant = root.add(new Level({ name: 'plant', label: 'Plant', scale: 1, laws: [photo] }));
  const e = new Engine(root);
  eq(plant.status, 'ok');
  e.setLaw('sun', false);
  eq(plant.status, 'at-risk', 'the level still exists, it just cannot do that one thing');
});
test('a level inside a broken one breaks only if it needed the same thing', () => {
  // Electromagnetism is what the cell needs, and the level inside it needs
  // it too, so both stop.
  const { universe, cell } = build();
  const deeper = cell.add(new Level({ name: 'deeper', label: 'Deeper', scale: 1e-9, requires: ['voltage'] }));
  const e = new Engine(universe);
  e.setLaw('em', false);
  eq(deeper.status, 'locked', 'the level inside needed voltage too');
});
test('a level that needs nothing from above keeps going when its container stops', () => {
  // This is how an effect is isolated: a society can stop working while the
  // people in it carry on.
  const { universe, cell } = build();
  const alone = cell.add(new Level({ name: 'alone', label: 'Alone', scale: 1e-9 }));
  const e = new Engine(universe);
  e.setLaw('em', false);
  eq(cell.status, 'locked', 'the cell');
  eq(alone.status, 'ok', 'the level inside it that needed nothing');
});
test('a locked level does not run', () => {
  const { universe, cell } = build();
  const e = new Engine(universe);
  e.setLaw('em', false);
  e.step(1);
  eq(cell.state.v, 0, 'nothing happened at the locked level');
});
test('switching a law back on unlocks', () => {
  const { universe, cell } = build();
  const e = new Engine(universe);
  e.setLaw('em', false);
  e.setLaw('em', true);
  eq(cell.status, 'ok');
});

console.log('\nstepping');
test('a law changes its level', () => {
  const { universe, body } = build();
  const e = new Engine(universe);
  e.step(1);
  close(body.state.size, 10);
});
test('a fine level takes many small steps in one frame', () => {
  const { universe, cell } = build();
  const e = new Engine(universe);
  e.step(0.1);                       // 100 substeps at 0.001 s
  const exact = 1 - Math.exp(-20 * 0.1);
  if (Math.abs(cell.state.v - exact) > 0.02) {
    throw new Error('substepping is off: got ' + cell.state.v.toFixed(4) + ', exact ' + exact.toFixed(4));
  }
});
test('one coarse step would have been wrong', () => {
  const { universe, cell } = build();
  cell.timestep = Infinity;
  const e = new Engine(universe);
  e.step(0.1);
  const exact = 1 - Math.exp(-20 * 0.1);
  if (Math.abs(cell.state.v - exact) < 0.02) throw new Error('expected the coarse step to be visibly wrong');
});
test('the finest step in a branch is reported', () => {
  const { universe } = build();
  close(universe.finestStep(), 0.001);
});

console.log('\nsummaries rising');
test('a summary is filled after a step', () => {
  const { universe, body } = build();
  const e = new Engine(universe);
  e.step(1);
  close(body.summary.size, 10);
});
test('a level above can read what happened below', () => {
  const seen = [];
  const watch = new Law({
    name: 'watch', label: 'Watch', step: (level, dt, c) => { seen.push(c.below.cell?.v ?? null); },
  });
  const { universe, body } = build();
  body.laws.push(watch);
  const e = new Engine(universe);
  e.step(0.1); e.step(0.1);
  if (!(seen[1] > 0)) throw new Error('the level above never saw the cell: ' + JSON.stringify(seen));
});

console.log('\nreach');
test('affected lists the level and everything under it', () => {
  const { universe } = build();
  const e = new Engine(universe);
  eq(e.affected('body').map((l) => l.name), ['body', 'cell']);
});

console.log('\nseeded randomness');
test('the same seed gives the same run', () => {
  const a = makeRandom(7), b = makeRandom(7);
  eq([a(), a(), a()], [b(), b(), b()]);
});
test('a different seed gives a different run', () => {
  const a = makeRandom(7), b = makeRandom(8);
  if (a() === b()) throw new Error('two seeds gave the same first number');
});
test('a law draws from the engine seed', () => {
  const noisy = new Law({ name: 'noisy', label: 'Noisy', step: (l, dt, c) => { l.state.n = c.random(); } });
  const run = (seed) => {
    const root = new Level({ name: 'r', label: 'R', scale: 1, laws: [noisy], state: {} });
    const e = new Engine(root, { seed });
    e.step(1); e.step(1);
    return root.state.n;
  };
  eq(run(3), run(3));
});

console.log('\nsaving and loading');
test('a save holds what the person changed', () => {
  const { universe } = build();
  const e = new Engine(universe, { seed: 5 });
  e.set('body', 'iron', 42);
  e.setLaw('em', false);
  const saved = e.save();
  eq(saved.format, 'universe-sim/1');
  eq(saved.conditions.body.iron.value, 42);
  eq(saved.laws.em, false);
  eq(saved.seed, 5);
});
test('loading puts a universe back as it was', () => {
  const first = build();
  const a = new Engine(first.universe, { seed: 5 });
  a.set('body', 'iron', 42);
  a.setLaw('em', false);
  a.step(1);
  const saved = JSON.parse(JSON.stringify(a.save()));

  const second = build();
  const b = new Engine(second.universe);
  b.load(saved);
  eq(second.body.conditions.iron.value, 42);
  eq(second.cell.status, 'locked');
  close(b.time, saved.time);
});
test('a save survives a round trip through JSON', () => {
  const { universe } = build();
  const e = new Engine(universe);
  e.set('body', 'temperature', 40);
  const text = JSON.stringify(e.save());
  const other = build();
  new Engine(other.universe).load(JSON.parse(text));
  eq(other.body.conditions.temperature.unit, 'C', 'the unit came back with the value');
  close(other.body.conditionValues().temperature, 313.15);
});
test('a file in another format is refused', () => {
  const { universe } = build();
  const e = new Engine(universe);
  throws(() => e.load({ format: 'something-else' }));
});

console.log('\nrewind');
test('rewinding puts the state back', () => {
  const { universe, body } = build();
  const e = new Engine(universe);
  e.step(1); e.step(1); e.step(1);
  close(body.state.size, 30);
  e.rewind(2);
  close(body.state.size, 10);
  close(e.time, 1);
});
test('rewinding past the start stops rather than breaking', () => {
  const { universe } = build();
  const e = new Engine(universe);
  e.step(1);
  eq(e.rewind(50), false);
});
test('history does not grow without limit', () => {
  const { universe } = build();
  const e = new Engine(universe, { history: 10 });
  for (let i = 0; i < 50; i++) e.step(0.1);
  eq(e.history.length, 10);
});

console.log('\nevents');
test('listeners hear about changes', () => {
  const { universe } = build();
  const e = new Engine(universe);
  const heard = [];
  e.on((event) => heard.push(event));
  e.set('body', 'iron', 1);
  e.step(0.1);
  e.setLaw('em', false);
  if (!heard.includes('conditions') || !heard.includes('stepped') || !heard.includes('laws')) {
    throw new Error('missed an event: ' + heard.join(', '));
  }
});

test('a level waits rather than run at a step it cannot manage', () => {
  const { universe, cell } = build();
  const engine = new Engine(universe);
  engine.step(0.01);
  eq(cell.paused, false, 'a step it can manage');
  const was = cell.state.v;
  engine.step(60);                     // far more than 1000 of its steps
  eq(cell.paused, true, 'a step it cannot');
  eq(cell.state.v, was, 'a paused level should not have moved');
});

console.log('\ncollapse');
test('a condition cannot stand in for the law of the same name', () => {
  // The universe sets a temperature AND a law provides temperature. Switching
  // the law off must break things, whatever number is typed in the box.
  const { universe, thermo } = build();
  const engine = new Engine(universe);
  thermo.setEnabled(false);
  engine.check();
  eq(engine.root.find('body').status, 'locked', 'the body with no thermodynamics');
});
test('an error says what is switched off and where it acts', () => {
  const { universe, thermo } = build();
  thermo.origin = 'cell';
  const engine = new Engine(universe);
  thermo.setEnabled(false);
  engine.check();
  const problem = engine.root.find('body').problems[0];
  eq(problem.reason, 'Thermodynamics is switched off', 'the reason');
  eq(problem.where.name, 'cell', 'where it starts');
});
test('a law can be given a range of scales and stop short of the big ones', () => {
  const { universe, em } = build();
  em.scales = { from: 0, to: 1 };          // up to a metre, no further
  const engine = new Engine(universe);
  engine.check();
  eq(engine.root.find('cell').status, 'ok', 'a cell is small enough');
  const bigger = new Level({ name: 'society', label: 'Society', scale: 1e6, requires: ['voltage'] });
  universe.add(bigger);
  engine.check();
  eq(bigger.status, 'locked', 'a society is out of its reach');
  eq(bigger.problems[0].reason, 'Electromagnetism does not reach this scale', 'the reason');
});
test('a law out of reach does not run either', () => {
  const { universe, fast } = build();
  fast.scales = { from: 1, to: Infinity };   // far bigger than the cell
  const engine = new Engine(universe);
  engine.step(1);
  eq(engine.root.find('cell').state.v, 0, 'the cell ran a law that does not reach it');
});
test('a failure inside climbs to what is made of it', () => {
  const { universe, body, cell, em } = build();
  body.requiresBelow = ['cell'];
  const engine = new Engine(universe);
  em.setEnabled(false);
  engine.check();
  eq(cell.status, 'locked', 'the cell');
  eq(body.status, 'locked', 'the body it is part of');
  eq(body.problems.some((p) => p.need === 'it is made of'), true, 'the body says why');
});
test('problems() lists everything broken, with where each starts', () => {
  const { universe, thermo } = build();
  const engine = new Engine(universe);
  thermo.setEnabled(false);
  engine.check();
  const broken = engine.problems();
  eq(broken.length > 0, true, 'nothing reported');
  eq(broken.every((b) => b.problems.length > 0), true, 'a broken level with no reason');
});

console.log('\nstores, boundaries and balance');
{
  // Two boxes, one inside the other, with heat able to cross between them.
  const warm = () => {
    const outside = new Level({
      name: 'outside', label: 'Outside', scale: 100,
      conditions: { temperature: q(10, 'C') },
      laws: [new Law({ name: 'thermodynamics', label: 'Thermodynamics', provides: ['temperature'] })],
    });
    const box = outside.add(new Level({
      name: 'box', label: 'Box', scale: 1,
      conditions: { temperature: q(40, 'C') },
      stores: { heat: new Store({ drives: 'temperature', capacity: 1000, conductance: 2, law: 'thermodynamics' }) },
    }));
    return { outside, box, engine: new Engine(outside) };
  };

  test('a store starts holding what its value says', () => {
    const { box } = warm();
    close(box.stores.heat.amount, 313.15 * 1000, 1, 'the store does not match 40 C');
  });

  test('a value is worked out from its store, not typed in', () => {
    const { box, engine } = warm();
    ok(box.modeOf('temperature') === 'worked', 'the box should work its temperature out');
    engine.step(10);
    ok(box.conditionValues().temperature < 313.15, 'a warm box next to cold air did not cool');
  });

  test('heat goes from hot to cold, so a warm box cools toward the air', () => {
    const { box, engine } = warm();
    for (let i = 0; i < 6000; i++) engine.step(1);
    close(box.conditionValues().temperature - 273.15, 10, 0.5, 'the box did not settle at the air temperature');
  });

  test('each flow is worked out once and both sides get the same number', () => {
    const { box, engine } = warm();
    engine.step(1);
    close(box.stores.heat.lastFlowOut, 2 * 30, 0.5, 'flow out is not conductance times the difference');
  });

  test('the books balance even when levels run at different speeds', () => {
    const { outside, box, engine } = warm();
    box.timestep = 1e-3;              // the box runs a thousand times per step
    outside.timestep = Infinity;
    for (let i = 0; i < 50; i++) engine.step(1);
    const l = engine.ledger;
    ok(Math.abs(l.in + l.held - l.out - l.stored) < Math.abs(l.moved) * 1e-9,
       'heat in, heat out and heat stored do not match');
  });

  test('a held level keeps its value and says what holding it cost', () => {
    const { box, engine } = warm();
    engine.setMode('box', 'temperature', 'held');
    engine.step(1);
    close(box.conditionValues().temperature - 273.15, 40, 1e-9, 'a held box drifted');
    close(box.stores.heat.held, 2 * 30, 0.5, 'holding it should cost what is leaking out');
  });

  test('a shared value comes from the level around it', () => {
    const { outside, box, engine } = warm();
    engine.setMode('box', 'temperature', 'shared');
    ok(box.modeOf('temperature') === 'shared', 'the box is not sharing');
    engine.set('outside', 'temperature', 30);
    close(box.conditionValues().temperature, outside.conditionValues().temperature, 1e-9,
         'the box did not take the temperature around it');
  });

  test('switching the law off stops the flow', () => {
    const { box, engine } = warm();
    engine.setLaw('thermodynamics', false);
    const before = box.stores.heat.amount;
    engine.step(100);
    close(box.stores.heat.amount, before, 1e-6, 'heat moved with thermodynamics switched off');
  });

  test('a source adds energy and the ledger counts it', () => {
    const { box, engine } = warm();
    box.stores.heat.source = 500;
    engine.step(1);
    close(engine.ledger.in, 500, 1e-6, 'the source was not counted');
  });

  test('rewind puts a store back where it was', () => {
    const { box, engine } = warm();
    engine.step(1);
    const was = box.stores.heat.amount;
    engine.step(1); engine.step(1);
    engine.rewind(2);
    close(box.stores.heat.amount, was, 1e-6, 'the store did not go back');
  });

  test('a universe saves and loads what its stores hold', () => {
    const a = warm();
    for (let i = 0; i < 20; i++) a.engine.step(1);
    const saved = JSON.parse(JSON.stringify(a.engine.save()));
    const b = warm();
    b.engine.load(saved);
    close(b.box.stores.heat.amount, a.box.stores.heat.amount, 1e-6, 'the store did not come back');
  });
}

console.log('\nturning a law down');
{
  // A tank that leaks, and a pump that puts water back. The pump can be
  // turned down instead of off.
  const tanks = (strength = 1) => {
    const world = new Level({
      name: 'world', label: 'World', scale: 10,
      conditions: { supply: q(1, '') },
      laws: [new Law({ name: 'plumbing', label: 'Plumbing', provides: ['water'] })],
    });
    const pump = new Law({
      name: 'pump', label: 'Pump', requires: ['water'], provides: ['pressure'],
      adjustable: true, strength,
      step(level, dt, { strength: how = 1 }) { level.state.level += how * 2 * dt; },
    });
    const leak = new Law({
      name: 'leak', label: 'Leak',
      step(level, dt) { level.state.level -= 2 * dt; },
    });
    const tank = world.add(new Level({
      name: 'tank', label: 'Tank', scale: 1, timestep: 0.01,
      requires: ['pressure'], state: { level: 100 },
      laws: [pump, leak],
      summarise: (l) => ({ level: l.state.level }),
    }));
    return { world, tank, pump, engine: new Engine(world) };
  };

  test('a law at full strength does all of its work', () => {
    const { tank, engine } = tanks();
    for (let i = 0; i < 100; i++) engine.step(0.05);
    close(tank.state.level, 100, 0.01, 'the tank should hold level');
  });

  test('turning a law down does less of its work, it does not stop it', () => {
    const { tank, engine } = tanks();
    engine.setStrength('pump', 0.5);
    for (let i = 0; i < 100; i++) engine.step(0.05);
    ok(tank.state.level < 100 && tank.state.level > 90,
       'expected a slow fall, got ' + tank.state.level.toFixed(1));
    eq(tank.status, 'ok', 'a weakened law should not lock the level');
  });

  test('turned right down, a law provides nothing, the same as switched off', () => {
    const { tank, engine } = tanks();
    engine.setStrength('pump', 0);
    eq(tank.status, 'locked', 'nothing is providing pressure any more');
  });

  test('each law is told its own strength, not another law\u2019s', () => {
    const { engine } = tanks();
    const told = {};
    for (const law of engine.root.find('tank').laws) {
      const inner = law.step;
      law.step = (level, dt, ctx) => { told[law.name] = ctx.strength; inner(level, dt, ctx); };
    }
    engine.setStrength('pump', 0.5);
    engine.step(0.05);
    eq(told.pump, 0.5, 'the pump was turned down');
    eq(told.leak, 1, 'the leak was not');
  });

  test('a strength is kept when a universe is saved', () => {
    const a = tanks(); a.engine.setStrength('pump', 0.3);
    const saved = JSON.parse(JSON.stringify(a.engine.save()));
    const b = tanks();
    b.engine.load(saved);
    close(b.pump.strength, 0.3, 1e-9, 'the strength did not come back');
  });

  console.log('\ncoping, straining, failing');

  test('a level that holds where it was reads as steady', () => {
    const { engine } = tanks();
    for (let i = 0; i < 1200; i++) engine.step(0.05);
    eq(engine.strain().tank.kind, 'steady', 'a tank holding level is steady');
  });

  test('a level whose numbers are drifting reads as straining', () => {
    const { engine } = tanks();
    engine.setStrength('pump', 0.5);
    for (let i = 0; i < 1200; i++) engine.step(0.05);
    eq(engine.strain().tank.kind, 'straining', 'a tank slowly emptying is straining');
  });

  test('a level that cannot run reads as failing', () => {
    const { engine } = tanks();
    engine.setStrength('pump', 0);
    for (let i = 0; i < 400; i++) engine.step(0.05);
    eq(engine.strain().tank.kind, 'failing', 'a locked level is failing');
  });

  test('what only keeps count is left out of the judgement', () => {
    const { tank, engine } = tanks();
    tank.state.ticks = 0;
    tank.counters = ['ticks'];
    tank.after = (level, dt) => { level.state.ticks += dt; };
    for (let i = 0; i < 1200; i++) engine.step(0.05);
    eq(engine.strain().tank.kind, 'steady', 'a counter rising is not strain');
  });
}

console.log('\nhow far a change reaches');
{
  // A room, a box inside it with a heater, and a thermostat holding the box.
  const rooms = () => {
    const room = new Level({
      name: 'room', label: 'Room', scale: 10,
      conditions: { temperature: q(15, 'C', { min: -10, max: 40 }) },
      laws: [new Law({ name: 'thermodynamics', label: 'Thermodynamics', provides: ['temperature'] })],
      summarise: (l) => ({ 'temperature C': l.conditionValues().temperature - 273.15 }),
    });
    const box = room.add(new Level({
      name: 'box', label: 'Box', scale: 1,
      conditions: { temperature: q(37, 'C', { min: 0, max: 50 }) },
      modes: { temperature: 'held' },
      stores: { heat: new Store({ drives: 'temperature', capacity: 2000, conductance: 5,
                                  source: 110, law: 'thermodynamics' }) },
      summarise: (l) => ({ 'temperature C': l.conditionValues().temperature - 273.15,
                           'thermostat W': l.stores.heat.held }),
    }));
    return { room, box, engine: new Engine(room) };
  };

  test('a change reaches the level it is made at', () => {
    const { engine } = rooms();
    const found = engine.reach('room', 'temperature');
    eq(found.room.kind, 'direct', 'the room should feel its own change');
  });

  test('a held level reads as buffered: steady, but working harder', () => {
    const { engine } = rooms();
    const found = engine.reach('room', 'temperature');
    eq(found.box.kind, 'buffered', 'a thermostat absorbing a change is a buffer');
  });

  test('with nothing holding it, the change arrives instead of being absorbed', () => {
    const { engine } = rooms();
    engine.setMode('box', 'temperature', 'worked');
    const found = engine.reach('room', 'temperature');
    ok(['direct', 'faint'].includes(found.box.kind),
       'expected the change to arrive, got ' + found.box.kind);
  });

  test('measuring how far a change reaches leaves the universe as it was', () => {
    const { box, engine } = rooms();
    for (let i = 0; i < 20; i++) engine.step(1);
    const before = JSON.stringify(engine.readings());
    const time = engine.time;
    const heat = box.stores.heat.amount;
    engine.reach('room', 'temperature');
    eq(JSON.stringify(engine.readings()), before, 'the readings changed');
    close(engine.time, time, 1e-9, 'the clock moved');
    close(box.stores.heat.amount, heat, 1e-6, 'the store changed');
  });

  test('a change nothing carries reaches nothing', () => {
    const { room, engine } = rooms();
    room.conditions.mood = q(1, '', { min: 0, max: 10 });   // a number no law reads
    const found = engine.reach('room', 'mood');
    ok(Object.values(found).every((m) => m.kind === 'none' || m.kind === 'faint'),
       'a number nothing uses should reach nothing');
  });
}

console.log('\nthe chain');
test('the chain runs from the top down through the level you are on', () => {
  const engine = new Engine(build().universe);
  const names = engine.chain('cell').map((l) => l.level.name);
  eq(names.join(','), 'universe,body,cell', 'chain order');
});
test('the chain says which way each link carries a change', () => {
  const engine = new Engine(build().universe);
  const chain = engine.chain('cell');
  eq(chain[0].direction, 'up', 'a level above');
  eq(chain[2].direction, 'here', 'the level you are on');
  eq(engine.chain('body')[2].direction, 'down', 'a level below');
});
test('the chain carries what each level is reporting', () => {
  const engine = new Engine(build().universe);
  engine.step(1);
  const here = engine.chain('cell').find((l) => l.level.name === 'cell');
  eq(typeof here.readings, 'object', 'readings');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed\n');
process.exit(failed ? 1 : 0);
