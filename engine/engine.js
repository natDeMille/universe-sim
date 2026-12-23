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
  constructor({ name, label, requires = [], provides = [], params = {}, step = null, enabled = true }) {
    Object.assign(this, { name, label, requires, provides, params, step, enabled });
  }

  setEnabled(on) { this.enabled = !!on; return this; }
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
  constructor({ name, label, scale, timestep = Infinity, laws = [], conditions = {},
                requires = [], state = {}, summarise = null, draw = null,
                before = null, after = null }) {
    Object.assign(this, { name, label, scale, timestep, laws, requires, state, draw, before, after });
    this.conditions = {};
    for (const [key, value] of Object.entries(conditions)) this.conditions[key] = asQuantity(value);
    this.summarise = summarise || (() => ({}));
    this.children = [];
    this.parent = null;
    this.status = 'ok';     // ok | at-risk | locked
    this.missing = [];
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
  available() {
    const names = new Set(Object.keys(this.effectiveConditions()));
    for (let l = this; l; l = l.parent) {
      for (const law of l.laws) if (law.enabled) for (const p of law.provides) names.add(p);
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
    const have = level.available();
    const missing = level.requires.filter((r) => !have.has(r));
    const lawsShort = level.laws
      .filter((law) => law.enabled)
      .flatMap((law) => law.requires.filter((r) => !have.has(r)));

    level.missing = [...new Set(missing.concat(lawsShort))];
    level.status = (parentLocked || missing.length) ? 'locked' : (lawsShort.length ? 'at-risk' : 'ok');

    for (const child of level.children) this.check(child, level.status === 'locked');
    if (level === this.root) this.emit('checked');
    return level.status;
  }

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
      const substeps = Math.min(1000, Math.max(1, Math.ceil(dt / level.timestep)));
      const sub = dt / substeps;
      const context = {
        conditions: level.conditionValues(),
        below: level.below(),
        random: this.random,
        time: this.time,
      };
      for (let i = 0; i < substeps; i++) {
        if (level.before) level.before(level, sub, context);
        for (const law of level.laws) if (law.enabled && law.step) law.step(level, sub, context);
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
