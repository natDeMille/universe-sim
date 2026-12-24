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
  W:   { si: 'W', to: (v) => v, from: (v) => v },
  'W/m2': { si: 'W/m2', to: (v) => v, from: (v) => v },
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

  // The same quantity holding an SI value. Worked-out values are not clamped:
  // a body on its way to 42 C must be allowed to say so, even if the slider
  // beside it only goes to 45.
  withSI(si, { clamp = true } = {}) {
    const value = CONVERSIONS[this.unit].from(si);
    if (clamp) return this.withValue(value);
    return new Quantity(value, this.unit, { min: this.min, max: this.max, label: this.label });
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

// ---------------------------------------------------------------------- store
//
// A store holds an amount of something real: heat in joules, matter in moles,
// charge in coulombs. The level's driver (temperature, concentration, voltage)
// is worked out from how much it holds and how big it is, which is why a body
// and the Earth can obey one law and still be at different temperatures.
//
// Stores never move anything themselves. The engine works each flow out once,
// at the boundary between two levels, and hands it to both sides. If both
// sides worked out the same flow for themselves, energy would appear from
// nowhere whenever they ran at different speeds.

export class Store {
  // kind:        heat | matter | charge; two levels only exchange the same kind
  // drives:      the condition worked out from it, e.g. temperature
  // amount:      how much it holds, in SI (J, mol, C)
  // capacity:    how much it takes to raise the driver by one, e.g. J per K
  // source:      steady input, per second. Sunlight, food, metabolism
  // conductance: how easily it passes to the level around it, per unit
  //              difference. flow = conductance x difference
  // flow:        for a boundary that is not a straight line, such as a surface
  //              radiating to space. (here, there, ctx) => flow out, in SI
  // law:         the law this flow belongs to. Switch that law off and the
  //              flow stops, which is the whole point of switching it off
  constructor({ kind = 'heat', drives = 'temperature', amount = null, capacity = 1,
                source = 0, conductance = 0, flow = null, law = null } = {}) {
    Object.assign(this, { kind, drives, amount, capacity, source, conductance, flow, law });
    this.held = 0;        // what a thermostat had to put in, per second
    this.lastFlowOut = 0; // what crossed the boundary last step, per second
    this.lastSource = 0;  // what came in from outside, per second
  }

  // What comes in from outside the tree, per second. Sunlight depends on the
  // level's own settings, so a source may be worked out rather than fixed.
  sourceAt(ctx = {}) {
    const value = typeof this.source === 'function' ? this.source(ctx.level, ctx) : this.source;
    return Number.isFinite(value) ? value : 0;
  }

  // What leaves this level for the one around it, per second. Positive is out.
  flowOut(here, there, ctx = {}) {
    if (this.flow) return this.flow(here, there, ctx);
    return this.conductance * (here - there);
  }

  toJSON() { return { amount: this.amount, held: this.held, lastFlowOut: this.lastFlowOut }; }
}

export const store = (opts) => new Store(opts);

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
  // adjustable: this law reads ctx.strength and does that much of its work, so
  //            it can be turned down instead of only off. Switching a universal
  //            law off ends everything, which teaches one thing once; turning a
  //            process down shows what copes, what strains and what fails.
  // strength:  0 to 1, how much of its work it is doing. At 0 it provides
  //            nothing, the same as being switched off.
  constructor({ name, label, requires = [], provides = [], params = {}, step = null, enabled = true,
                origin = null, scales = null, because = null, adjustable = false, strength = 1 }) {
    Object.assign(this, { name, label, requires, provides, params, step, enabled, origin, scales,
                          because, adjustable, strength });
  }

  setEnabled(on) { this.enabled = !!on; return this; }

  setStrength(fraction) {
    this.strength = Math.min(1, Math.max(0, Number(fraction)));
    return this;
  }

  // Working at all? A law turned right down is doing nothing, so it provides
  // nothing, the same as one that is switched off.
  get working() { return this.enabled && this.strength > 0; }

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
  // names:     the pack's own words for its numbers, used when the engine has
  //            to say which one is drifting: { 'cin.Na': 'sodium inside' }.
  // counters:  names in state that only keep count, such as a clock or a
  //            tally of spikes. They always rise, so they say nothing about
  //            whether the level is coping, and are left out of that.
  // requiresBelow: names of levels inside this one that have to be working.
  //            A brain with no working neurons is not a brain, so a failure
  //            deep down climbs back up instead of stopping where it started.
  // stores: what this level holds of something real, by kind. A level with a
  //         heat store works its own temperature out instead of being told it.
  // modes:  overrides how a condition is decided here. A body has a heat store
  //         and is still 'held' at 37 C, because a thermostat holds it there,
  //         and the engine records what that costs.
  constructor({ name, label, scale, timestep = Infinity, laws = [], conditions = {},
                requires = [], requiresBelow = [], state = {}, summarise = null, draw = null,
                before = null, after = null, stores = {}, modes = {}, counters = [], names = {} }) {
    Object.assign(this, { name, label, scale, timestep, laws, requires, requiresBelow,
                          state, draw, before, after, modes, counters, names });
    this.stores = {};
    for (const [kind, value] of Object.entries(stores)) {
      this.stores[kind] = value instanceof Store ? value : new Store(Object.assign({ kind }, value));
    }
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

  // How this level gets one of its values. Three ways, and only the first is
  // new: worked out from a store, shared with the level around it because it
  // is the same stuff, or held fixed by a person or a thermostat.
  modeOf(key) {
    const set = this.modes[key];
    if (typeof set === 'function') return set(this);
    if (set) return set;
    for (const st of Object.values(this.stores)) if (st.drives === key) return 'worked';
    if (this.conditions[key]) return 'held';
    return 'shared';
  }

  // True when something in the pack decides this, not the person: a body is
  // held at 37 C by its thermostat, and the way to change that is to switch
  // the thermostat off, not to overrule the setting.
  modeIsAutomatic(key) { return typeof this.modes[key] === 'function'; }

  // The store that works out this value here, if there is one.
  storeFor(key) {
    for (const st of Object.values(this.stores)) if (st.drives === key) return st;
    return null;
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
        if (law.working && law.actsAt(this)) for (const p of law.provides) names.add(p);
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

// How much two sets of readings differ, relative to the first, split into the
// level's own values and what it is spending to hold them.
// Put a store back exactly as it was, flows and all, so rewinding or asking
// the universe a question leaves no trace.
// Every number in a level's snapshot, flattened to one list. Arrays are left
// out: particles moving about is what they do, not a sign of strain.
function flattenNumbers(kept, prefix = '', out = {}) {
  if (!kept || typeof kept !== 'object') return out;
  for (const [key, value] of Object.entries(kept)) {
    if (Array.isArray(value)) continue;
    if (typeof value === 'number') out[prefix + key] = value;
    else if (value && typeof value === 'object') {
      if ('value' in value && 'unit' in value) out[prefix + key] = value.value;
      else flattenNumbers(value, prefix + key + '.', out);
    }
  }
  return out;
}

// A raw key, said in words. state.cin.Na -> "cin Na" is still jargon, but it
// is the pack's own word for it, and better than inventing a translation here.
// The key as a pack would write it: state.cin.Na -> cin.Na
function plainKey(key) {
  return String(key).replace(/^(state|conditions|stores)\./, '');
}

function plainName(key) {
  return String(key).replace(/^state\./, '').replace(/^conditions\./, '')
    .replace(/^stores\./, '').replace(/\./g, ' ');
}

function putStoreBack(store, kept) {
  if (kept === null || kept === undefined) return;
  if (typeof kept === 'number') { store.amount = kept; return; }
  store.amount = kept.amount;
  store.held = kept.held ?? 0;
  store.lastFlowOut = kept.out ?? 0;
  store.lastSource = kept.in ?? 0;
}

function compareReadings(before = { values: {}, costs: {} }, after = { values: {}, costs: {} }) {
  const worst = (a = {}, b = {}) => {
    let most = 0;
    for (const key of Object.keys(a)) {
      const was = a[key], now = b[key] ?? was;
      const size = Math.max(Math.abs(was), Math.abs(now));
      if (!Number.isFinite(was) || !Number.isFinite(now) || size < 1e-12) continue;
      most = Math.max(most, Math.abs(now - was) / size);
    }
    return most;
  };
  return { value: worst(before.values, after.values), cost: worst(before.costs, after.costs) };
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
    // What crossed the boundaries last step, and whether the books balanced.
    this.ledger = { in: 0, out: 0, held: 0, moved: 0, stored: 0, error: 0 };
    // A trail of averages, so a level can be compared with itself a while ago.
    this.trailEvery = 1.5;             // seconds of simulated time per entry
    this.trail = [];
    this.watching = { span: 0, sums: {} };
    this.check();
    this.initStores();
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
      if (!law.working || !law.actsAt(level)) continue;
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
    const off = providers.find(({ law }) => !law.working);
    if (off) {
      const where = off.law.origin ? level.root().descendants().find((l) => l.name === off.law.origin) : off.level;
      return { name, need, where: where || off.level, law: off.law,
               reason: off.law.enabled ? off.law.label + ' is turned right down'
                                       : off.law.label + ' is switched off' };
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
    this.exchange(dt);
    // Summaries are read again after the flows, so what a level reports is
    // what it is now, not what it was before the heat moved.
    for (const level of this.root.descendants()) level.summary = level.summarise(level) || {};
    this.watchLevels(dt);
    this.remember();
    this.emit('stepped');
  }

  stepLevel(level, dt) {
    const wanted = Math.max(1, Math.ceil(dt / level.timestep));
    // Past the cap this level cannot keep up with the clock. Running it at a
    // coarser step would quietly give the wrong answer, so it waits instead,
    // keeping the last thing it reported. A body warms over hours while a
    // neuron fires in milliseconds: watching one means pausing the other.
    level.paused = wanted > 1000;
    if (level.status !== 'locked' && !level.paused) {
      const substeps = wanted;
      const sub = dt / substeps;
      level.coarse = false;
      const context = {
        conditions: level.conditionValues(),
        below: level.below(),
        random: this.random,
        time: this.time,
      };
      for (let i = 0; i < substeps; i++) {
        if (level.before) level.before(level, sub, context);
        for (const law of level.laws) {
          if (!law.working || !law.step || !law.actsAt(level)) continue;
          // A law that can be turned down is told how much of its work to do.
          // One that cannot simply never looks.
          law.step(level, sub, Object.assign({}, context, { strength: law.strength }));
        }
        if (level.after) level.after(level, sub, context);
      }
    }
    for (const child of level.children) this.stepLevel(child, dt);
    level.summary = level.summarise(level) || {};
  }

  // -------------------------------------------------------------- strain
  //
  // Is a level coping? Switching a law off and watching everything stop
  // teaches one thing once. What is worth watching is a level that keeps
  // going while something it depends on is weakened: it copes, then strains,
  // then fails.
  //
  // A firing cell swings by a hundred millivolts every few milliseconds, so
  // comparing two instants says nothing. Instead each level's numbers are
  // averaged over a stretch of time, and those averages are compared with the
  // ones from a while back. Spikes average out; drift does not.
  //
  //   failing   it cannot run, or something it was doing has stopped
  //   straining its averages are moving rather than holding
  //   steady    it is holding where it was
  watchLevels(dt) {
    const w = this.watching;
    for (const level of this.root.descendants()) {
      const numbers = flattenNumbers({ state: level.state, conditions: level.conditions,
                                       stores: Object.fromEntries(Object.entries(level.stores)
                                         .map(([k, st]) => [k, st.amount])) });
      const sums = w.sums[level.name] || (w.sums[level.name] = {});
      for (const [key, value] of Object.entries(numbers)) {
        if (Number.isFinite(value)) sums[key] = (sums[key] || 0) + value * dt;
      }
    }
    w.span += dt;
    if (w.span >= this.trailEvery) {
      const means = {};
      for (const [name, sums] of Object.entries(w.sums)) {
        means[name] = Object.fromEntries(Object.entries(sums).map(([k, v]) => [k, v / w.span]));
      }
      this.trail.push({ time: this.time, means });
      while (this.trail.length > 40) this.trail.shift();
      this.watching = { span: 0, sums: {} };
    }
  }

  strain({ seconds = 12 } = {}) {
    const out = {};
    const latest = this.trail[this.trail.length - 1];
    let earlier = null;
    for (let i = this.trail.length - 2; i >= 0; i--) {
      earlier = this.trail[i];
      if (latest && latest.time - earlier.time >= seconds) break;
    }
    for (const level of this.root.descendants()) {
      if (level.status === 'locked') {
        out[level.name] = { kind: 'failing', drift: 1, why: 'it cannot run at all' };
        continue;
      }
      if (!latest || !earlier || latest === earlier) {
        out[level.name] = { kind: 'steady', drift: 0, why: null };
        continue;
      }
      const was = earlier.means[level.name] || {};
      const now = latest.means[level.name] || {};
      const skip = new Set((level.counters || []).map((c) => 'state.' + c));
      let drift = 0, stopped = null, worst = null;
      for (const key of Object.keys(was)) {
        if (skip.has(key)) continue;
        const a = was[key], b = now[key];
        if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
        const size = Math.max(Math.abs(a), Math.abs(b));
        if (size < 1e-9) continue;
        const change = Math.abs(b - a) / size;
        if (change > drift) { drift = change; worst = key; }
        // Something that was happening and has stopped. A cell that was
        // firing and has gone quiet is not drifting; it has failed.
        if (Math.abs(a) > 1e-6 && Math.abs(b) < Math.abs(a) * 0.05) stopped = key;
      }
      let kind = 'steady';
      if (stopped) kind = 'failing';
      else if (drift >= 0.08) kind = 'straining';
      const said = (key) => level.names[plainKey(key)] || plainName(key);
      out[level.name] = { kind, drift, worst: worst ? said(worst) : null,
                          why: stopped ? said(stopped) + ' has stopped'
                             : worst ? said(worst) + ' is drifting' : null };
    }
    return out;
  }

  // --------------------------------------------------------------- reach
  //
  // How far a change actually travels. Everything in a universe is connected,
  // so the useful question is not whether a change reaches a level but how
  // much of it arrives. This answers that by trying it: run the universe as it
  // is, run it again with the change, compare what every level reports, and
  // put it all back. Nothing here is written down in advance, so it works for
  // any condition in any pack.
  //
  // Each level comes back as one of:
  //   direct     its own readings moved
  //   buffered   it held steady, but it is working harder to do so, or a
  //              level inside it moved while it did not
  //   faint      something moved, but barely
  //   none       nothing measurable arrived

  // Everything that moves, kept so it can be put back.
  snapshot() {
    const laws = {};
    for (const level of this.root.descendants()) {
      for (const law of level.laws) laws[law.name] = { enabled: law.enabled, strength: law.strength };
    }
    return { time: this.time, states: this.snapshotStates(), laws, ledger: Object.assign({}, this.ledger) };
  }

  restore(snap) {
    this.time = snap.time;
    this.ledger = Object.assign({}, snap.ledger);
    for (const level of this.root.descendants()) {
      const kept = snap.states[level.name];
      if (kept) {
        level.state = JSON.parse(JSON.stringify(kept.state));
        for (const [kind, kit] of Object.entries(kept.stores || {})) {
          if (level.stores[kind]) putStoreBack(level.stores[kind], kit);
        }
        level.conditions = {};
        for (const [key, value] of Object.entries(kept.conditions || {})) {
          level.conditions[key] = Quantity.fromJSON(value);
        }
      }
      for (const law of level.laws) {
        const kept = snap.laws[law.name];
        if (kept) { law.setEnabled(kept.enabled); law.setStrength(kept.strength); }
      }
    }
    for (const level of this.root.descendants()) level.summary = level.summarise(level) || {};
    this.check();
    return this;
  }

  // What every level is reporting, split into what it is and what it costs to
  // keep it that way. A thermostat working harder is the sign of a buffer.
  readings(skip = null) {
    const out = {};
    for (const level of this.root.descendants()) {
      const values = {};
      const costs = {};
      const holding = Object.values(level.stores).map((st) => st.held);
      for (const [key, value] of Object.entries(level.summary || {})) {
        if (typeof value !== 'number' || !Number.isFinite(value)) continue;
        // A pack may report what its thermostat is doing. That is the cost of
        // holding a value, not the value itself, so it belongs on that side.
        if (holding.includes(value)) costs[key] = value;
        else values[key] = value;
      }
      for (const [key, quantity] of Object.entries(level.conditions)) {
        // The value someone just moved is not evidence that it reached
        // anywhere: what matters is everything else that moved with it.
        if (key !== skip) values['@' + key] = quantity.si;
      }
      for (const [kind, st] of Object.entries(level.stores)) costs[kind] = st.held;
      out[level.name] = { values, costs };
    }
    return out;
  }

  // Run a while from where we are now, with the same random numbers each time
  // so two runs can be compared, and report what every level says.
  probe(steps, dt, skip = null) {
    this.random = makeRandom(this.seed);
    for (let i = 0; i < steps; i++) this.step(dt);
    return this.readings(skip);
  }

  reach(levelName, key, { delta = null, steps = 150 } = {}) {
    const owner = this.root.find(levelName);
    if (!owner) throw new Error('no level named ' + levelName);
    const quantity = owner.conditions[key] || owner.effectiveConditions()[key];
    if (!quantity) throw new Error('no condition named ' + key);
    // A nudge big enough to see and small enough to stay sensible.
    const span = (quantity.max ?? quantity.value * 2) - (quantity.min ?? 0);
    const nudge = delta ?? (span ? span / 10 : Math.max(1, Math.abs(quantity.value) / 10));

    // Two paces, because a membrane moves in milliseconds and a planet over
    // days. A level too fine for one pace waits, and shows up in the other.
    const paces = [Math.max(1e-6, this.root.finestStep() * 40), 60];
    const worst = {};
    const snap = this.snapshot();
    for (const dt of paces) {
      const before = this.probe(steps, dt, key);
      this.restore(snap);
      const was = quantity.value;
      try { this.set(owner.name, key, was + nudge); } catch { this.restore(snap); continue; }
      const after = this.probe(steps, dt, key);
      this.restore(snap);
      for (const name of Object.keys(before)) {
        const found = compareReadings(before[name], after[name]);
        const kept = worst[name];
        if (!kept || found.value > kept.value || found.cost > kept.cost) {
          worst[name] = { value: Math.max(found.value, kept ? kept.value : 0),
                          cost: Math.max(found.cost, kept ? kept.cost : 0) };
        }
      }
    }
    this.restore(snap);

    // Name what happened at each level, then let a level that held steady
    // while something inside it moved count as a buffer.
    const result = {};
    for (const level of this.root.descendants()) {
      const m = worst[level.name] || { value: 0, cost: 0 };
      let kind = 'none';
      if (m.value >= 0.01) kind = 'direct';
      else if (m.cost >= 0.01) kind = 'buffered';
      else if (m.value >= 1e-4 || m.cost >= 1e-4) kind = 'faint';
      result[level.name] = { kind, value: m.value, cost: m.cost };
    }
    return result;
  }

  // ------------------------------------------------------------- boundaries
  //
  // Move what is real across the boundaries between levels, once each, then
  // work out the values that follow from it. Heat goes from hot to cold, so a
  // warm body sends heat out to the Earth around it, not the other way.
  //
  // This runs once per engine step, not once per substep, for the same reason
  // each flow is worked out once: two levels running at different speeds must
  // still agree about how much crossed between them.
  exchange(dt) {
    const stores = [];
    for (const level of this.root.descendants()) {
      for (const [kind, st] of Object.entries(level.stores)) {
        if (st.amount === null) st.amount = this.startingAmount(level, st);
        stores.push({ level, kind, store: st });
      }
    }
    if (!stores.length || dt <= 0) return this.ledger;

    const ledger = { in: 0, out: 0, held: 0, moved: 0 };
    const before = stores.reduce((sum, e) => sum + e.store.amount, 0);
    const change = new Map(stores.map((e) => [e.store, 0]));
    const add = (st, joules) => change.set(st, (change.get(st) || 0) + joules);

    // Sources: where new energy comes in. Sunlight, food, a beating heart.
    for (const { level, store: st } of stores) {
      if (!this.flows(level, st)) continue;
      const watts = st.sourceAt({ level, dt });
      if (watts) { add(st, watts * dt); ledger.in += watts * dt; st.lastSource = watts; }
      else st.lastSource = 0;
    }

    // Boundaries: each one worked out once, taken from one side, given to the
    // other. A partner that holds no store of this kind is the outside world
    // (space, or a room held at a temperature), so what crosses leaves here.
    for (const { level, kind, store: st } of stores) {
      st.lastFlowOut = 0;
      if (!level.parent || !this.flows(level, st)) continue;
      const here = this.driverOf(level, st.drives);
      const there = this.driverOf(level.parent, st.drives);
      if (here === null || there === null) continue;
      const watts = st.flowOut(here, there, { level, partner: level.parent, dt });
      if (!Number.isFinite(watts) || watts === 0) continue;
      const moved = watts * dt;
      st.lastFlowOut = watts;
      add(st, -moved);
      const partner = level.parent.stores[kind];
      if (partner && this.flows(level.parent, partner)) add(partner, moved);
      else ledger.out += moved;
      ledger.moved += Math.abs(moved);
    }

    // Apply, then let each value follow from what its store now holds. A level
    // that is held keeps its value, and the engine records what holding it
    // took: that is the thermostat, and it is honest about its cost.
    for (const { level, store: st, kind } of stores) {
      st.amount += change.get(st) || 0;
      void kind;
      if (level.modeOf(st.drives) === 'held') {
        const target = this.driverOf(level, st.drives);
        if (target !== null) {
          const needed = target * st.capacity;
          st.held = (needed - st.amount) / dt;
          ledger.held += needed - st.amount;
          st.amount = needed;
        }
      } else {
        st.held = 0;
        this.writeDriver(level, st);
      }
    }

    const after = stores.reduce((sum, e) => sum + e.store.amount, 0);
    ledger.stored = after - before;
    // What came in, plus what a thermostat put in, less what left, must be
    // what is now stored. If this ever drifts, a flow has been counted twice.
    ledger.error = ledger.in + ledger.held - ledger.out - ledger.stored;
    this.ledger = ledger;
    return ledger;
  }

  // Does anything cross here? Not from a level that cannot run, and not when
  // the law this flow belongs to has been switched off.
  flows(level, store) {
    if (level.status === 'locked') return false;
    if (!store.law) return true;
    for (const l of this.root.descendants()) {
      for (const law of l.laws) if (law.name === store.law) return law.working && law.actsAt(level);
    }
    return true;
  }

  // The value that drives a flow here, in SI, or null if there is none.
  driverOf(level, key) {
    const cond = level.effectiveConditions()[key];
    return cond ? cond.si : null;
  }

  // Fill every store so that it matches the value its level starts at. Done
  // once, when the universe opens, so nothing is ever holding nothing.
  initStores() {
    for (const level of this.root.descendants()) {
      for (const st of Object.values(level.stores)) {
        if (st.amount === null) st.amount = this.startingAmount(level, st);
      }
    }
  }

  // How much a store must hold to match the value the level starts at.
  startingAmount(level, store) {
    const driver = this.driverOf(level, store.drives);
    return driver === null ? 0 : driver * store.capacity;
  }

  // Write a worked-out value back as the level's own condition, in whatever
  // unit that condition is kept in.
  writeDriver(level, store) {
    const si = store.amount / store.capacity;
    if (!Number.isFinite(si)) return;
    const own = level.conditions[store.drives];
    const base = own || level.effectiveConditions()[store.drives];
    if (!base) return;
    level.conditions[store.drives] = base.withSI(si, { clamp: false });
  }

  // Change a condition. Pass a plain number in the condition's own unit.
  set(levelName, key, value) {
    const level = this.root.find(levelName);
    if (!level) throw new Error('no level named ' + levelName);
    const existing = level.conditions[key] || level.effectiveConditions()[key];
    if (!existing) throw new Error('no condition named ' + key);
    // A worked-out value is the engine's answer, not a setting. Typing over it
    // would be rubbed out on the next step, so say so instead: to choose the
    // value here, hold it.
    if (level.modeOf(key) === 'worked') {
      throw new Error(level.label + ' works ' + key + ' out from what it holds. Hold it to set it.');
    }
    level.conditions[key] = existing.withValue(value);
    this.check();
    this.emit('conditions', { level, key });
    return level.conditions[key];
  }

  // Hold a value where it is, or at a value you choose. On a level with a
  // store this is a thermostat: the engine keeps the value and records what
  // holding it took.
  hold(levelName, key, value = null) {
    const level = this.root.find(levelName);
    if (!level) throw new Error('no level named ' + levelName);
    const base = level.conditions[key] || level.effectiveConditions()[key];
    if (!base) throw new Error('no condition named ' + key);
    level.conditions[key] = value === null ? base : base.withValue(value);
    level.modes[key] = 'held';
    this.check();
    this.emit('conditions', { level, key });
    return level.conditions[key];
  }

  // Turn a law down rather than off: 1 is all of it, 0 is none. Only a law
  // that says it is adjustable will take any notice.
  setStrength(lawName, fraction) {
    let found = null;
    for (const level of this.root.descendants()) {
      for (const law of level.laws) if (law.name === lawName) { law.setStrength(fraction); found = law; }
    }
    if (!found) throw new Error('no law named ' + lawName);
    this.check();
    this.emit('laws', { law: found });
    return found.strength;
  }

  // Change how a level gets one of its values: worked out from its store,
  // shared with the level around it, or held where it is.
  setMode(levelName, key, mode) {
    const level = this.root.find(levelName);
    if (!level) throw new Error('no level named ' + levelName);
    if (!['worked', 'shared', 'held'].includes(mode)) throw new Error('unknown mode: ' + mode);
    if (mode === 'worked' && !level.storeFor(key)) {
      throw new Error(level.name + ' has nothing to work ' + key + ' out from');
    }
    if (mode === 'shared') delete level.conditions[key];
    level.modes[key] = mode;
    this.check();
    this.emit('conditions', { level, key });
    return mode;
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
    for (const level of this.root.descendants()) {
      out[level.name] = {
        state: JSON.parse(JSON.stringify(level.state)),
        stores: Object.fromEntries(Object.entries(level.stores).map(
          ([k, st]) => [k, { amount: st.amount, held: st.held, out: st.lastFlowOut, in: st.lastSource }])),
        conditions: Object.fromEntries(Object.entries(level.conditions).map(([k, v]) => [k, v.toJSON()])),
      };
    }
    return out;
  }

  // Step back through what is kept. Returns false once there is nothing left.
  rewind(frames = 1) {
    if (this.history.length <= frames) return false;
    this.history.length -= frames;
    const last = this.history[this.history.length - 1];
    this.time = last.time;
    for (const level of this.root.descendants()) {
      const kept = last.states[level.name];
      if (!kept) continue;
      level.state = JSON.parse(JSON.stringify(kept.state));
      for (const [kind, kit] of Object.entries(kept.stores || {})) {
        if (level.stores[kind]) putStoreBack(level.stores[kind], kit);
      }
      for (const [key, value] of Object.entries(kept.conditions || {})) {
        level.conditions[key] = Quantity.fromJSON(value);
      }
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
      for (const law of level.laws) {
        if (!law.enabled) laws[law.name] = false;
        else if (law.strength !== 1) laws[law.name] = law.strength;
      }
    }
    const modes = {};
    const stores = {};
    for (const level of this.root.descendants()) {
      const own = Object.entries(level.modes).filter(([, m]) => typeof m === 'string');
      if (own.length) modes[level.name] = Object.fromEntries(own);
      const held = Object.entries(level.stores).map(([k, st]) => [k, st.amount]);
      if (held.length) stores[level.name] = Object.fromEntries(held);
    }
    return { format: 'universe-sim/1', pack: this.packId || null, seed: this.seed, time: this.time,
             conditions, laws, modes, stores };
  }

  load(saved) {
    if (!saved || saved.format !== 'universe-sim/1') throw new Error('not a universe-sim file');
    for (const [levelName, values] of Object.entries(saved.conditions || {})) {
      const level = this.root.find(levelName);
      if (!level) continue;
      for (const [key, value] of Object.entries(values)) level.conditions[key] = Quantity.fromJSON(value);
    }
    for (const [levelName, set] of Object.entries(saved.modes || {})) {
      const level = this.root.find(levelName);
      if (level) Object.assign(level.modes, set);
    }
    for (const [levelName, set] of Object.entries(saved.stores || {})) {
      const level = this.root.find(levelName);
      if (!level) continue;
      for (const [kind, amount] of Object.entries(set)) {
        if (level.stores[kind]) level.stores[kind].amount = amount;
      }
    }
    for (const level of this.root.descendants()) {
      for (const law of level.laws) {
        const kept = (saved.laws || {})[law.name];
        law.setEnabled(kept !== false);
        law.setStrength(typeof kept === 'number' ? kept : 1);
      }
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
