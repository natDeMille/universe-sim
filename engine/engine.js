// The engine. It knows nothing about neurons, or about any subject.
//
// A Universe is one level of scale. Levels nest: a universe holds children,
// each of which is a universe in its own right. Conditions set high up flow
// down unless a level overrides them. Each level declares what it requires,
// so a level whose requirements are not met is marked at risk or locked.
// After a level runs, its summarise() is read, and the level above can see it.
//
// Everything a subject adds (what a level is, how it behaves, what it draws)
// arrives as a pack. See packs/neuron for the first one.

// ---------------------------------------------------------------- quantities
//
// A condition is a number with a unit. Mixing kelvin and Celsius silently is
// the kind of bug that makes a lesson wrong, so the unit travels with the value
// and conversion is explicit.

const CONVERSIONS = {
  K:   { si: 'K', to: (v) => v, from: (v) => v },
  'C': { si: 'K', to: (v) => v + 273.15, from: (v) => v - 273.15 },
  s:   { si: 's', to: (v) => v, from: (v) => v },
  ms:  { si: 's', to: (v) => v / 1e3, from: (v) => v * 1e3 },
  m:   { si: 'm', to: (v) => v, from: (v) => v },
  mm:  { si: 'm', to: (v) => v / 1e3, from: (v) => v * 1e3 },
  nm:  { si: 'm', to: (v) => v / 1e9, from: (v) => v * 1e9 },
  mV:  { si: 'V', to: (v) => v / 1e3, from: (v) => v * 1e3 },
  V:   { si: 'V', to: (v) => v, from: (v) => v },
  mM:  { si: 'mM', to: (v) => v, from: (v) => v },
  Hz:  { si: 'Hz', to: (v) => v, from: (v) => v },
  'm/s': { si: 'm/s', to: (v) => v, from: (v) => v },
  // Current per unit area, as a membrane is always measured.
  'uA/cm2': { si: 'uA/cm2', to: (v) => v, from: (v) => v },
  '':  { si: '', to: (v) => v, from: (v) => v },   // a plain number
};

export class Quantity {
  constructor(value, unit = '', { min = null, max = null, label = null } = {}) {
    if (!(unit in CONVERSIONS)) throw new Error('unknown unit: ' + unit);
    Object.assign(this, { value, unit, min, max, label });
  }

  get si() { return CONVERSIONS[this.unit].to(this.value); }

  // The same quantity read in another unit of the same dimension.
  in(unit) {
    const from = CONVERSIONS[this.unit], to = CONVERSIONS[unit];
    if (!to) throw new Error('unknown unit: ' + unit);
    if (from.si !== to.si) throw new Error('cannot read ' + this.unit + ' as ' + unit);
    return to.from(from.to(this.value));
  }

  withValue(value) {
    const clamped = Math.min(this.max ?? Infinity, Math.max(this.min ?? -Infinity, value));
    return new Quantity(clamped, this.unit, { min: this.min, max: this.max, label: this.label });
  }

  toJSON() { return { value: this.value, unit: this.unit, min: this.min, max: this.max, label: this.label }; }
  static fromJSON(o) { return new Quantity(o.value, o.unit, o); }
}

export const q = (value, unit, opts) => new Quantity(value, unit, opts);

// --------------------------------------------------------------------- random
//
// One seeded generator for the whole run, so the same universe replays exactly.
// Anything random in a pack must come from here, never from Math.random.

export function makeRandom(seed = 1) {
  let s = seed >>> 0 || 1;
  const next = () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;  s >>>= 0;
    return s / 4294967296;
  };
  next.seed = seed;
  return next;
}

// ------------------------------------------------------------------------ law

export class Law {
  // name:      short id, unique within the engine
  // label:     what a person reads
  // requires:  condition or provided names this law needs to run
  // provides:  names this law makes true for levels below
  // step:      (level, dt, context) => void   changes the level's state
  //            context is { conditions, below, random, time }
  // origin:    the level where this law physically acts, by name. An error
  //            points there: thermodynamics is something particles do.
  // scales:    { from, to } in metres, the sizes this law reaches. A law can
  //            hold all the way up to a body and stop short of a society.
  // because:   one line on what stops being possible without it.
  constructor({ name, label, requires = [], provides = [], params = {}, step = null, enabled = true,
                origin = null, scales = null, because = null }) {
    Object.assign(this, { name, label, requires, provides, params, step, enabled, origin, scales, because });
  }

  setEnabled(on) { this.enabled = !!on; return this; }

  // Does this law reach the size this level is?
  actsAt(level) {
    if (!this.scales) return true;
    const { from = 0, to = Infinity } = this.scales;
    return level.scale >= from && level.scale <= to;
  }
}

// ---------------------------------------------------------------------- level

export class Level {
  // name:       short id, unique in the tree
  // label:      what a person reads
  // scale:      metres, roughly, for the zoom rail
  // timestep:   the largest step this level's maths stays honest at, in seconds.
  //             The engine runs the level as many times as it needs to.
  // conditions: Quantity values set here; they override inherited ones
  // requires:   names this level needs from above to work at all
  // summarise:  (level) => object, what the level above sees
  // before/after: run around the laws on every substep. A law can be switched
  //             off, so anything that must always happen (adding up what the
  //             laws did, moving the state forward) belongs here, not in a law.
  // requiresBelow: names of levels inside this one that have to be working.
  //            A brain with no working neurons is not a brain, so a failure
  //            deep down climbs back up instead of stopping where it started.
  constructor({ name, label, scale, timestep = Infinity, laws = [], conditions = {},
                requires = [], requiresBelow = [], state = {}, summarise = null, draw = null,
                before = null, after = null }) {
    Object.assign(this, { name, label, scale, timestep, laws, requires, requiresBelow,
                          state, draw, before, after });
    this.conditions = {};
    for (const [key, value] of Object.entries(conditions)) this.conditions[key] = asQuantity(value);
    this.summarise = summarise || (() => ({}));
    this.children = [];
    this.parent = null;
    this.status = 'ok';     // ok | at-risk | locked
    this.missing = [];
    this.problems = [];     // why, in words a person can follow
    this.coarse = false;    // true when the last step was cruder than timestep
    this.summary = {};      // filled after each step, read by the level above
  }

  add(child) {
    child.parent = this;
    this.children.push(child);
    return child;
  }

  // Conditions in force here: this level's own over everything inherited.
  effectiveConditions() {
    const inherited = this.parent ? this.parent.effectiveConditions() : {};
    return Object.assign({}, inherited, this.conditions);
  }

  // The same, as plain SI numbers, which is what a law's maths wants.
  conditionValues() {
    const out = {};
    for (const [key, value] of Object.entries(this.effectiveConditions())) out[key] = value.si;
    return out;
  }

  // Everything available here: condition names plus what enabled laws provide.
  // The top of the tree this level is in.
  root() { let l = this; while (l.parent) l = l.parent; return l; }

  // Every name some law in this universe provides. These are capabilities,
  // not values: a condition called "temperature" is a number someone typed,
  // and it cannot stand in for the law that makes temperature mean anything.
  capabilities() {
    const names = new Set();
    for (const level of this.root().descendants()) {
      for (const law of level.laws) for (const p of law.provides) names.add(p);
    }
    return names;
  }

  // Laws anywhere in this universe that offer a name, with the level each
  // one is attached to. Used to say why something is missing.
  providersOf(name) {
    const out = [];
    for (const level of this.root().descendants()) {
      for (const law of level.laws) if (law.provides.includes(name)) out.push({ law, level });
    }
    return out;
  }

  available() {
    const caps = this.capabilities();
    const names = new Set(Object.keys(this.effectiveConditions()).filter((k) => !caps.has(k)));
    for (let l = this; l; l = l.parent) {
      for (const law of l.laws) {
        if (law.enabled && law.actsAt(this)) for (const p of law.provides) names.add(p);
      }
    }
    return names;
  }

  // What the children reported last time they ran, by child name.
  below() {
    const out = {};
    for (const child of this.children) out[child.name] = child.summary;
    return out;
  }

  path() { return this.parent ? this.parent.path().concat(this) : [this]; }

  find(name) {
    if (this.name === name) return this;
    for (const child of this.children) {
      const hit = child.find(name);
      if (hit) return hit;
    }
    return null;
  }

  descendants(out = []) {
    out.push(this);
    for (const child of this.children) child.descendants(out);
    return out;
  }

  // The smallest timestep this level or anything under it needs.
  finestStep() {
    return this.descendants().reduce((min, l) => Math.min(min, l.timestep), Infinity);
  }
}

function asQuantity(v) {
  if (v instanceof Quantity) return v;
  if (typeof v === 'number') return new Quantity(v, '');
  if (v && typeof v === 'object' && 'value' in v) return Quantity.fromJSON(v);
  throw new Error('a condition must be a number or a Quantity');
}

// --------------------------------------------------------------------- engine

export class Engine {
  constructor(root, { seed = 1, history = 240 } = {}) {
    this.root = root;
    this.time = 0;
    this.seed = seed;
    this.random = makeRandom(seed);
    this.listeners = [];
    this.historyLimit = history;  // frames kept for rewind
    this.history = [];
    this.check();
  }

  on(fn) { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter((f) => f !== fn); }; }
  emit(event, detail) { for (const fn of this.listeners) fn(event, this, detail); }

  // Walk the tree and mark what cannot run. A level whose own requirements are
  // missing is locked; a level under a locked one is locked too; a level whose
  // laws are short of something is at risk.
  check(level = this.root, parentLocked = false) {
    const top = level === this.root;
    void parentLocked;
    const have = level.available();
    const problems = [];

    const missing = level.requires.filter((r) => !have.has(r));
    for (const name of missing) problems.push(this.whyMissing(level, name, 'this level needs'));

    const lawsShort = [];
    for (const law of level.laws) {
      if (!law.enabled || !law.actsAt(level)) continue;
      for (const name of law.requires) {
        if (have.has(name)) continue;
        lawsShort.push(name);
        problems.push(this.whyMissing(level, name, law.label + ' needs'));
      }
    }

    // A level stands on its own requirements. If a law stops reaching the
    // scale a society lives at, the society stops while the people in it
    // carry on: that is what isolating an effect means. Whatever a level
    // genuinely got from above is already missing from available().
    level.missing = [...new Set(missing.concat(lawsShort))];
    level.problems = problems;
    level.status = missing.length ? 'locked' : (lawsShort.length ? 'at-risk' : 'ok');

    for (const child of level.children) this.check(child, level.status === 'locked');

    // Now back up the way we came: a level that needs something inside it to
    // work cannot keep working when that thing stops.
    if (top) this.checkUpward(this.root);
    if (top) this.emit('checked');
    return level.status;
  }

  // A failure deep down climbs: the membrane needs its channel proteins, the
  // neuron needs its membrane, the brain needs its neurons.
  checkUpward(level) {
    for (const child of level.children) this.checkUpward(child);
    for (const name of level.requiresBelow) {
      const inside = level.descendants().find((l) => l.name === name);
      if (!inside || inside.status !== 'locked') continue;
      level.status = 'locked';
      if (!level.problems.some((p) => p.where === inside && p.need === 'it is made of')) {
        level.problems.push({ name, need: 'it is made of', where: inside, law: null,
                              reason: inside.label + ' has stopped working, and this is made of it' });
      }
    }
  }

  // Why a name is not available here, said plainly, and where to go to see it.
  whyMissing(level, name, need) {
    const providers = level.providersOf(name);
    if (!providers.length) {
      return { name, need, where: null, law: null, reason: 'nothing in this universe provides ' + name };
    }
    const off = providers.find(({ law }) => !law.enabled);
    if (off) {
      const where = off.law.origin ? level.root().descendants().find((l) => l.name === off.law.origin) : off.level;
      return { name, need, where: where || off.level, law: off.law,
               reason: off.law.label + ' is switched off' };
    }
    const outOfReach = providers.find(({ law }) => !law.actsAt(level));
    if (outOfReach) {
      const where = outOfReach.law.origin
        ? level.root().descendants().find((l) => l.name === outOfReach.law.origin)
        : outOfReach.level;
      return { name, need, where: where || outOfReach.level, law: outOfReach.law,
               reason: outOfReach.law.label + ' does not reach this scale' };
    }
    return { name, need, where: providers[0].level, law: providers[0].law, reason: name + ' is not available here' };
  }

  // Everything that is broken, and where each failure starts. The level the
  // problem points at is the one to go and look at.
  problems() {
    const out = [];
    for (const level of this.root.descendants()) {
      if (level.status === 'ok') continue;
      out.push({ level, status: level.status, problems: level.problems });
    }
    return out;
  }

  // ---------------------------------------------------------------- running
  // Advance everything by dt seconds. A level with a finer timestep is run
  // several times, so slow maths and fast maths can share one simulation.
  // Children step after their parent, so a level always sees the conditions
  // its parent has just set, and a parent reads the summary its children left.
  step(dt) {
    this.time += dt;
    this.stepLevel(this.root, dt);
    this.remember();
    this.emit('stepped');
  }

  stepLevel(level, dt) {
    if (level.status !== 'locked') {
      const wanted = Math.max(1, Math.ceil(dt / level.timestep));
      const substeps = Math.min(1000, wanted);
      const sub = dt / substeps;
      // Past the cap the level is running at a coarser step than it asked
      // for, so its maths is no longer the maths it promised. Say so rather
      // than let it be wrong quietly.
      level.coarse = wanted > substeps;
      const context = {
        conditions: level.conditionValues(),
        below: level.below(),
        random: this.random,
        time: this.time,
      };
      for (let i = 0; i < substeps; i++) {
        if (level.before) level.before(level, sub, context);
        for (const law of level.laws) {
          if (law.enabled && law.step && law.actsAt(level)) law.step(level, sub, context);
        }
        if (level.after) level.after(level, sub, context);
      }
    }
    for (const child of level.children) this.stepLevel(child, dt);
    level.summary = level.summarise(level) || {};
  }

  // Change a condition. Pass a plain number in the condition's own unit.
  set(levelName, key, value) {
    const level = this.root.find(levelName);
    if (!level) throw new Error('no level named ' + levelName);
    const existing = level.conditions[key] || level.effectiveConditions()[key];
    if (!existing) throw new Error('no condition named ' + key);
    level.conditions[key] = existing.withValue(value);
    this.check();
    this.emit('conditions', { level, key });
    return level.conditions[key];
  }

  // How far a law reaches. Pass null for everywhere, or { from, to } in
  // metres: a law can hold at every scale up to a body and be absent above it.
  setLawReach(lawName, scales) {
    let found = null;
    for (const level of this.root.descendants()) {
      for (const law of level.laws) if (law.name === lawName) { law.scales = scales; found = law; }
    }
    if (!found) throw new Error('no law named ' + lawName);
    this.check();
    this.emit('laws', { law: found });
    return found;
  }

  // Switch a law on or off, wherever it sits. This is "see what survives".
  setLaw(lawName, on) {
    let found = null;
    for (const level of this.root.descendants()) {
      for (const law of level.laws) if (law.name === lawName) { law.setEnabled(on); found = law; }
    }
    if (!found) throw new Error('no law named ' + lawName);
    this.check();
    this.emit('laws', { law: found });
    return found;
  }

  // Every level a change here can reach, in the order it reaches them.
  affected(levelName) {
    const level = this.root.find(levelName);
    if (!level) throw new Error('no level named ' + levelName);
    return level.descendants();
  }

  // The whole chain a change travels along, in both directions: conditions
  // fall to everything below, and summaries rise to everything above. Each
  // entry carries what that level is reporting right now, so a person can
  // watch a change move instead of being told that it does.
  chain(levelName) {
    const level = this.root.find(levelName);
    if (!level) throw new Error('no level named ' + levelName);
    const up = level.path().slice(0, -1);
    const down = level.descendants().slice(1);
    return [
      ...up.map((l) => ({ level: l, direction: 'up', readings: l.summary })),
      { level, direction: 'here', readings: level.summary },
      ...down.map((l) => ({ level: l, direction: 'down', readings: l.summary })),
    ];
  }

  // ------------------------------------------------------------- rewind
  remember() {
    this.history.push({ time: this.time, states: this.snapshotStates() });
    if (this.history.length > this.historyLimit) this.history.shift();
  }

  snapshotStates() {
    const out = {};
    for (const level of this.root.descendants()) out[level.name] = JSON.parse(JSON.stringify(level.state));
    return out;
  }

  // Step back through what is kept. Returns false once there is nothing left.
  rewind(frames = 1) {
    if (this.history.length <= frames) return false;
    this.history.length -= frames;
    const last = this.history[this.history.length - 1];
    this.time = last.time;
    for (const level of this.root.descendants()) {
      if (last.states[level.name]) level.state = JSON.parse(JSON.stringify(last.states[level.name]));
    }
    this.emit('stepped');
    return true;
  }

  // ------------------------------------------------- saving and loading
  //
  // Only what a person changed is saved: which laws are off, the conditions
  // they set, the seed and the clock. The pack supplies the rest, so a saved
  // file stays small and still works when the pack gains a level.
  save() {
    const conditions = {};
    const laws = {};
    for (const level of this.root.descendants()) {
      const own = Object.entries(level.conditions);
      if (own.length) conditions[level.name] = Object.fromEntries(own.map(([k, v]) => [k, v.toJSON()]));
      for (const law of level.laws) if (!law.enabled) laws[law.name] = false;
    }
    return { format: 'universe-sim/1', pack: this.packId || null, seed: this.seed, time: this.time, conditions, laws };
  }

  load(saved) {
    if (!saved || saved.format !== 'universe-sim/1') throw new Error('not a universe-sim file');
    for (const [levelName, values] of Object.entries(saved.conditions || {})) {
      const level = this.root.find(levelName);
      if (!level) continue;
      for (const [key, value] of Object.entries(values)) level.conditions[key] = Quantity.fromJSON(value);
    }
    for (const level of this.root.descendants()) {
      for (const law of level.laws) law.setEnabled(!(law.name in (saved.laws || {})));
    }
    this.seed = saved.seed ?? 1;
    this.random = makeRandom(this.seed);
    this.time = saved.time ?? 0;
    this.history = [];
    this.check();
    this.emit('loaded');
    return this;
  }
}
