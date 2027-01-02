// Wires the engine to the page. One page: picking a level changes what the
// stage and the inspector show, and never navigates anywhere.

import { Engine } from '../engine/engine.js';
import { loadUniverse } from '../packs/load.js';
import { pack as proteins } from '../packs/proteins/index.js';
import { pack as neuronPack } from '../packs/neuron/index.js';
import { findUniverse, applyUniverse } from '../packs/universes.js';
import { drawExplore, drawClass } from './explore.js';
import { drawDesign, themeChanged } from './design.js';
import { drawDrawer, drawBrowse } from './library.js';
import { myLessons } from './my-lessons.js';
import { sample } from './sample-class.js';

// The core is always loaded. Everything else is added on top, and can be
// taken away again: that is the whole point of a pack.
// What the app offers. The leaf pack stays in the repository as proof that a
// pack can be reused somewhere else, and is tested, but it is not on the site:
// this prototype is the neuro one.
const CATALOGUE = [neuronPack];
const loadedIds = new Set(['neuron']);

let chosen = findUniverse('ours');   // which universe is open
let page = 'explore';               // explore | class | app
let universe = null;
let engine = null;
let lessons = [];
let current = null;
let playing = true;

// Lessons are data in a pack. The page runs them; the engine knows nothing
// about them.
let mode = 'design';            // design (the button says View) | lessons
let lesson = null;
let storage = null;
try { storage = localStorage; } catch { /* private window */ }
// Everyone starts with what the class is doing this week.
const mine = myLessons(sample.week, storage);
let stepIndex = 0;
let stepDone = false;

// The voltage trace belongs to the page, not to the simulation: it is what a
// person watching the oscilloscope has seen, nothing the maths depends on.
const TRACE = 600;
const trace = [];
function sampleTrace() {
  const m = engine.root.find('membrane');
  if (!m) return;                       // no pack with a membrane is loaded
  trace.push({ V: m.state.V, t: m.state.t });
  if (trace.length > TRACE) trace.shift();
}

const $ = (sel) => document.querySelector(sel);

function start(keepLevel = null) {
  const packs = CATALOGUE.filter((p) => loadedIds.has(p.id));
  universe = loadUniverse([proteins, ...packs]);
  engine = applyUniverse(new Engine(universe.root), chosen);
  // Lessons are written for the real laws, so only our universe has them.
  lessons = chosen.lessons ? universe.lessons : [];
  window.sim = { engine, universe, get current() { return current; } };
  lesson = null;
  trace.length = 0;
  reach = {}; reachOf = null; strain = {}; strainFrom = 0; strainChecked = 0;
  current = (keepLevel && engine.root.find(keepLevel))
    || engine.root.find('membrane')
    || engine.root.find('matter')
    || engine.root;
  if (!lessons.length) mode = 'design';
  $('#home-name').textContent = chosen.title;
  $('#pack-title').textContent = chosen.lessons ? universe.title : '';
  $('#mode').hidden = !lessons.length;
  showMode();
  paceChosen = false;
  $('#speed').value = String(paceFor(current)); showPace();
  draw();
}
const el = (tag, props = {}, kids = []) => {
  const node = Object.assign(document.createElement(tag), props);
  for (const k of [].concat(kids)) node.append(k);
  return node;
};

// ---------------------------------------------------------------- the rail
function levelsInOrder(level = engine.root, out = []) {
  out.push(level);
  level.children.forEach((c) => levelsInOrder(c, out));
  return out;
}

// A number a person can read: enough digits to be useful, never a screenful.
function round(v) {
  if (!Number.isFinite(v)) return '-';
  const a = Math.abs(v);
  if (a >= 1000) return Math.round(v).toLocaleString();
  if (a >= 10) return v.toFixed(1);
  if (a >= 1) return v.toFixed(2);
  return v.toFixed(3);
}

// Power, in a unit a person can hold in their head. A planet radiates in
// petawatts and a body in watts, and both should read plainly.
function watts(w) {
  if (!Number.isFinite(w)) return '-';
  const a = Math.abs(w);
  const units = [[1e15, 'PW'], [1e12, 'TW'], [1e9, 'GW'], [1e6, 'MW'], [1e3, 'kW']];
  for (const [size, name] of units) if (a >= size) return round(w / size) + ' ' + name;
  return round(w) + ' W';
}

function metres(m) {
  if (m >= 1e16) return Number((m / 9.461e15).toPrecision(2)).toLocaleString('en') + ' light years';
  const units = [[1e9, 'Gm'], [1e3, 'km'], [1, 'm'], [1e-3, 'mm'], [1e-6, 'µm'], [1e-9, 'nm'], [1e-12, 'pm']];
  for (const [size, unit] of units) {
    if (m >= size) {
      const n = m / size;
      return (n >= 100 ? Math.round(n) : Number(n.toPrecision(2))).toLocaleString('en') + ' ' + unit;
    }
  }
  return m.toExponential(1) + ' m';
}

function drawRail() {
  const list = $('#levels');
  list.replaceChildren();
  for (const level of levelsInOrder()) {
    const button = el('button', { type: 'button' });
    button.setAttribute('aria-current', String(level === current));
    const felt = reach[level.name];
    const coping = strain[level.name];
    button.append(
      el('span', { className: 'dot ' + level.status }),
      el('span', { textContent: level.label, style: 'flex:1' }),
      el('span', { className: 'scale', textContent: metres(level.scale) }),
    );
    if (felt && felt.kind !== 'none') {
      button.classList.add('felt-' + felt.kind);
      button.title = reachWords(felt.kind, level);
    }
    if (coping && coping.kind !== 'steady') {
      button.classList.add(coping.kind);
      button.title = level.label + ' is ' + coping.kind
        + (coping.why ? ': ' + coping.why : '');
    }
    button.onclick = () => goTo(level);
    list.append(el('li', {}, button));
  }
}

// --------------------------------------------------------------- the stage
function drawStage() {
  const svg = $('#stage-svg');
  const path = current.path();
  const n = path.length;
  svg.replaceChildren();
  svg.setAttribute('viewBox', '0 0 900 520');

  // The membrane gets its own view: an oscilloscope, not rings.
  if (current.name === 'membrane') { drawScope(svg); return; }
  if (current.state.dots) { drawParticles(svg); return; }

  // Nested rings, one per level down to the one you are on. Clicking a ring
  // zooms out to it; clicking something inside zooms in. There is no page to
  // go to: the stage is the navigation.
  path.forEach((level, i) => {
    const r = 240 - i * Math.min(26, 170 / Math.max(1, n - 1));
    const here = level === current;
    const ring = ns('g', { class: here ? 'ring here' : 'ring' });
    ring.append(ns('circle', {
      cx: 450, cy: 250, r,
      fill: here ? 'var(--accent-bg)' : 'none',
      stroke: here ? 'var(--accent)' : 'var(--line)',
      'stroke-width': here ? 2.5 : 1.5,
    }));
    ring.append(ns('text', {
      x: 450, y: 250 - r + 18, 'text-anchor': 'middle', 'font-size': 13,
      fill: here ? 'var(--ink)' : 'var(--mute)',
    }, level.label));
    if (!here) {
      ring.style.cursor = 'zoom-out';
      ring.onpointerdown = () => goTo(level);
      ring.append(title(ring, 'Zoom out to ' + level.label));
    }
    svg.append(ring);
  });

  // What is inside, one mark each. Clicking one zooms in.
  current.children.forEach((child, i, all) => {
    const angle = (i / all.length) * Math.PI * 2 - Math.PI / 2;
    const spread = Math.max(60, 240 - Math.min(26, 170 / Math.max(1, path.length - 1)) * (path.length - 1) - 50);
    const x = 450 + Math.cos(angle) * spread, y = 250 + Math.sin(angle) * spread;
    const mark = ns('g', { class: 'child' });
    mark.style.cursor = 'zoom-in';
    mark.onpointerdown = () => goTo(child);
    mark.append(ns('circle', {
      cx: x, cy: y, r: 34,
      fill: 'var(--panel)',
      stroke: child.status === 'locked' ? 'var(--locked)' : 'var(--line)',
      'stroke-dasharray': child.status === 'locked' ? '4 3' : '',
    }));
    mark.append(ns('text', { x, y: y + 4, 'text-anchor': 'middle', 'font-size': 12, fill: 'var(--body)' }, child.label));
    mark.append(ns('text', { x, y: y + 50, 'text-anchor': 'middle', 'font-size': 10, fill: 'var(--mute)' },
      metres(child.scale)));
    mark.append(title(mark, 'Zoom in to ' + child.label));
    svg.append(mark);
  });

  svg.append(ns('text', { x: 24, y: 500, 'font-size': 11, fill: 'var(--mute)' },
    'across ' + metres(current.scale) + ' · scroll or use + and - to move between levels'));
  if (current.paused) {
    svg.append(ns('text', { x: 24, y: 482, 'font-size': 11, fill: 'var(--risk)' },
      'waiting: the clock is too fast for this level, so it is holding its last reading'));
  }

  if (current.state.myelin !== undefined) {
    const w = 260 * current.state.myelin;
    svg.append(ns('rect', { x: 320, y: 440, width: 260, height: 10, rx: 5, fill: 'var(--hair)' }));
    svg.append(ns('rect', { x: 320, y: 440, width: w, height: 10, rx: 5, fill: '#56B4E9' }));
    svg.append(ns('text', { x: 320, y: 430, 'font-size': 12, fill: 'var(--mute)' },
      'myelin ' + Math.round(current.state.myelin * 100) + '%'));
  }
  if (current.state.rate !== undefined) {
    const rate = current.state.rate;
    const w = 260 * Math.min(1, rate / 100);
    svg.append(ns('rect', { x: 320, y: 465, width: 260, height: 10, rx: 5, fill: 'var(--hair)' }));
    svg.append(ns('rect', { x: 320, y: 465, width: w, height: 10, rx: 5, fill: '#F0E442' }));
    svg.append(ns('text', { x: 320, y: 458, 'font-size': 12, fill: 'var(--mute)' },
      'firing ' + rate + ' per second · ' + (current.state.voltage ?? 0).toFixed(1) + ' mV'));
  }
}

// The membrane, drawn the way a lesson draws it: voltage against time, with
// the thresholds marked, and what each part of the membrane is doing.
function drawScope(svg) {
  const s = current.state;
  const left = 112, right = 862, top = 40, bottom = 300;
  const vToY = (v) => bottom - ((v + 90) / 150) * (bottom - top);   // -90..60 mV

  for (const [v, label] of [[60, '+60'], [0, '0'], [-55, '-55 threshold'], [-70, '-70 rest'], [-90, '-90']]) {
    const y = vToY(v);
    svg.append(ns({ tag: 'line', x1: left, y1: y, x2: right, y2: y,
      stroke: v === 0 ? 'var(--line)' : 'var(--hair)', 'stroke-dasharray': v === 0 ? '' : '3 4' }));
    svg.append(ns({ tag: 'text', x: left - 8, y: y + 4, 'text-anchor': 'end',
      'font-size': 11, fill: 'var(--mute)' }, label));
  }

  if (trace.length > 1) {
    const step = (right - left) / (TRACE - 1);
    const points = trace.map((p, i) => (left + i * step).toFixed(1) + ',' + vToY(p.V).toFixed(1));
    svg.append(ns({ tag: 'polyline', points: points.join(' '), fill: 'none',
      stroke: '#F0E442', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  }

  svg.append(ns({ tag: 'text', x: left, y: 24, 'font-size': 12, fill: 'var(--mute)' },
    'membrane potential · ' + s.V.toFixed(1) + ' mV · ' + s.rate + ' spikes/s · ' + s.spikes + ' in all'));

  // What each part of the membrane is carrying right now, outward to the right.
  const parts = Object.entries(s.currents);
  const span = Math.max(20, ...parts.map(([, I]) => Math.abs(I)));
  const mid = 450;
  parts.forEach(([part, I], i) => {
    const y = 352 + i * 20;
    const w = (Math.abs(I) / span) * 170;
    svg.append(ns({ tag: 'text', x: mid - 185, y: y + 4, 'text-anchor': 'end',
      'font-size': 12, fill: 'var(--body)' }, part));
    svg.append(ns({ tag: 'rect', x: I > 0 ? mid : mid - w, y: y - 7, width: w, height: 14, rx: 3,
      fill: I > 0 ? '#56B4E9' : '#E69F00' }));
    svg.append(ns({ tag: 'text', x: mid + 190, y: y + 4, 'font-size': 11, fill: 'var(--mute)' },
      I.toFixed(1)));
  });
  if (parts.length) {
    svg.append(ns({ tag: 'line', x1: mid, y1: 340, x2: mid, y2: 352 + parts.length * 20 - 12,
      stroke: 'var(--line)' }));
    svg.append(ns({ tag: 'text', x: mid - 185, y: 336, 'text-anchor': 'end',
      'font-size': 11, fill: 'var(--mute)' }, 'in (depolarising)'));
    svg.append(ns({ tag: 'text', x: mid + 10, y: 336, 'font-size': 11, fill: 'var(--mute)' },
      'out (repolarising)'));
  }

  // Where the gates are.
  const gates = [['m, Na+ activation', s.m], ['h, Na+ inactivation', s.h], ['n, K+ activation', s.n]];
  gates.forEach(([label, value], i) => {
    const x = 112 + i * 250;
    svg.append(ns({ tag: 'text', x, y: 488, 'font-size': 11, fill: 'var(--mute)' },
      label + ' ' + value.toFixed(2)));
    svg.append(ns({ tag: 'rect', x, y: 494, width: 200, height: 8, rx: 4, fill: 'var(--hair)' }));
    svg.append(ns({ tag: 'rect', x, y: 494, width: 200 * value, height: 8, rx: 4, fill: '#009E73' }));
  });
}

// Particles, where the universal laws actually act. When the law that moves
// them is gone they stop dead, and you can see it rather than read it.
function drawParticles(svg) {
  const s = current.state;
  const box = { x: 230, y: 40, w: 440, h: 360 };
  const dead = current.status === 'locked';

  svg.append(ns('rect', { ...{ x: box.x, y: box.y, width: box.w, height: box.h },
    rx: 10, fill: 'var(--stage)', stroke: dead ? 'var(--locked)' : 'var(--line)',
    'stroke-dasharray': dead ? '6 4' : '' }));

  for (const d of s.dots) {
    svg.append(ns('circle', {
      cx: box.x + (d.x / 100) * box.w,
      cy: box.y + (d.y / 100) * box.h,
      r: 6,
      fill: dead ? 'var(--hair)' : '#56B4E9',
      stroke: dead ? 'var(--locked)' : 'none',
    }));
  }

  svg.append(ns('text', { x: box.x, y: 28, 'font-size': 12, fill: dead ? 'var(--locked)' : 'var(--mute)' },
    dead ? 'nothing is moving: these particles have no law telling them how'
         : 'thermal motion · speed ' + (s.speed || 0).toFixed(1) + ' at this temperature'));

  if (dead && current.problems.length) {
    svg.append(ns('text', { x: box.x, y: box.y + box.h + 26, 'font-size': 12, fill: 'var(--locked)' },
      current.problems[0].reason));
    svg.append(ns('text', { x: box.x, y: box.y + box.h + 46, 'font-size': 12, fill: 'var(--mute)' },
      'Everything made of these stops working too.'));
  } else {
    svg.append(ns('text', { x: box.x, y: box.y + box.h + 26, 'font-size': 12, fill: 'var(--mute)' },
      'Warmer means faster. This is what temperature is.'));
  }
}

// An accessible tooltip for an SVG group.
function title(parent, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'title');
  node.textContent = text;
  parent.setAttribute('role', 'button');
  parent.setAttribute('tabindex', '0');
  parent.setAttribute('aria-label', text);
  parent.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); parent.onpointerdown(); } };
  return node;
}

function ns(tag, attrs, text) {
  if (typeof tag === 'object') { text = attrs; ({ tag, ...attrs } = tag); }
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== '') node.setAttribute(k, v);
  if (text) node.textContent = text;
  return node;
}

// ----------------------------------------------------------- the inspector
function drawInspector() {
  const box = $('#inspector');
  box.replaceChildren();

  const broken = engine.problems();
  if (broken.length) box.append(problemsCard(broken));

  if (mode === 'lessons') box.append(lessonCard());

  const head = el('div', { className: 'card' });
  head.append(el('h2', { textContent: current.label }));
  head.append(el('p', { className: 'note', textContent: metres(current.scale) + ' · ' + statusText(current) }));
  box.append(head);

  const conditions = el('div', { className: 'card' });
  conditions.append(el('div', { className: 'label', textContent: 'Conditions here' }));
  const effective = current.effectiveConditions();
  const elsewhere = [];
  liveFields.length = 0;
  for (const [key, quantity] of Object.entries(effective)) {
    const owner = ownerOf(current, key);
    const own = owner === current;
    // A level shows what acts on it: what it sets itself, and what its own
    // laws and requirements ask for. The rest is named below, so nothing is
    // hidden, without filling the panel with sliders that do nothing here.
    if (!own && !usesCondition(current, key)) { elsewhere.push(quantity.label || key); continue; }
    const how = owner.modeOf(key);
    const field = el('div', { className: 'field' });
    const label = el('label', { htmlFor: 'c-' + key });
    const reading = el('span', { className: 'note', textContent: conditionText(owner, key) });
    label.append(el('span', { textContent: (quantity.label || key) + ' ' }), reading);
    field.append(label);
    liveFields.push({ owner, key, node: reading });

    if (how === 'worked') {
      // The engine is working this one out from what the level holds, so
      // there is nothing to drag. To choose it, hold it.
      const why = el('p', { className: 'note', textContent: workedText(owner, key) });
      field.append(why);
      liveFields.push({ owner, key, node: why, text: workedText });
      const hold = el('button', { className: 'ghost', textContent: 'Hold it where it is' });
      hold.onclick = () => { engine.hold(owner.name, key, quantity.value); draw(); };
      field.append(hold);
    } else {
      const low = quantity.min ?? 0;
      const high = quantity.max ?? Math.max(100, quantity.value * 2);
      const input = el('input', { type: 'range', id: 'c-' + key, step: 'any' });
      input.min = low; input.max = high;
      input.value = Math.min(high, Math.max(low, quantity.value));
      // Changing a condition must not rebuild this panel: that would take the
      // slider out from under the mouse mid-drag. Only the reading changes.
      input.oninput = () => {
        try { engine.set(owner.name, key, Number(input.value)); } catch { /* now worked out */ }
        refreshFields();
      };
      // Measured when the slider is let go, not while it is moving: it runs
      // the universe twice, which is too much to do on every pixel.
      input.onchange = () => showReach(owner, key);
      field.append(input);
      const st = owner.storeFor(key);
      if (st) {
        const note = el('p', { className: 'note', textContent: heldText(owner, key) });
        field.append(note);
        liveFields.push({ owner, key, node: note, text: heldText });
        if (!owner.modeIsAutomatic(key)) {
          const free = el('button', { className: 'ghost',
            textContent: 'Let ' + owner.label + ' work it out instead' });
          free.onclick = () => { engine.setMode(owner.name, key, 'worked'); draw(); };
          field.append(free);
        }
      }
    }
    conditions.append(field);
  }
  if (elsewhere.length) {
    conditions.append(el('p', { className: 'note',
      textContent: 'Also set further out, and not used here: ' + elsewhere.join(', ') + '.' }));
  }
  box.append(conditions);

  const laws = el('div', { className: 'card' });
  laws.append(el('div', { className: 'label', textContent: 'Laws acting here' }));
  for (const level of current.path()) {
    for (const law of level.laws) {
      const row = el('label', { className: 'row law' });
      const tick = el('input', { type: 'checkbox', checked: law.enabled });
      tick.setAttribute('role', 'switch');
      tick.onchange = () => { engine.setLaw(law.name, tick.checked); draw(); };
      const name = el('span', { textContent: law.label, style: 'flex:1' });
      if (law.because) name.title = law.because;
      // The engine can limit a law to a range of scales, but the app does not
      // offer it yet: a universal law is universal until the core is settled.
      row.append(tick, name,
                 el('span', { className: 'note',
                   textContent: level === current ? 'local' : 'from ' + level.label }));
      laws.append(row);
      // A law that can be turned down gets a dial. Switching a law off ends
      // everything that needed it, which teaches one thing once; turning it
      // down shows what copes, what strains and what finally fails.
      if (law.adjustable) {
        const field = el('div', { className: 'field dial' });
        const reading = el('span', { className: 'note',
          textContent: Math.round(law.strength * 100) + '% strength' });
        field.append(reading);
        const dial = el('input', { type: 'range', step: 'any' });
        dial.min = 0; dial.max = 1; dial.value = law.strength;
        dial.disabled = !law.enabled;
        dial.oninput = () => {
          engine.setStrength(law.name, Number(dial.value));
          reading.textContent = Math.round(law.strength * 100) + '% strength';
        };
        dial.onchange = () => { strainFrom = engine.time; draw(); };
        field.append(dial);
        laws.append(field);
      }
    }
  }
  if (current.missing.length) {
    laws.append(el('p', { className: 'note', textContent: 'Missing: ' + current.missing.join(', ') }));
  }
  box.append(laws);

  // The chain. Conditions fall to everything below, summaries rise to
  // everything above, and this is what each level is reporting right now.
  const chain = el('div', { className: 'card' });
  chain.append(el('div', { className: 'label', textContent: 'The chain, live' }));
  live.length = 0;
  for (const link of engine.chain(current.name)) {
    const row = el('div', { className: 'link ' + link.direction });
    const arrow = link.direction === 'up' ? '↑' : link.direction === 'down' ? '↓' : '●';
    const value = el('span', { className: 'note', textContent: readings(link.level) });
    row.append(el('span', { className: 'arrow', textContent: arrow }));
    row.append(el('span', { className: 'who', textContent: link.level.label }));
    row.append(value);
    row.onclick = () => goTo(link.level);
    chain.append(row);
    live.push({ level: link.level, node: value });
  }
  chain.append(el('p', { className: 'note',
    textContent: 'Conditions fall to the levels below. What each level reports rises to the ones above.' }));
  box.append(chain);

}

// The chain's numbers change every frame, and rebuilding the panel that
// often would fight with whatever slider is being dragged. So the rows stay
// put and only their numbers are rewritten.
const live = [];
function refreshLive() {
  for (const { level, node } of live) node.textContent = readings(level);
  refreshFields();
}

// The condition readings, kept current without rebuilding the panel, so a
// slider stays under the mouse while it is being dragged.
const liveFields = [];
function refreshFields() {
  for (const f of liveFields) {
    f.node.textContent = f.text ? f.text(f.owner, f.key) : conditionText(f.owner, f.key);
  }
}

// ------------------------------------------------------- how far it reached
//
// Everything in a universe is connected, so the useful question is how much of
// a change arrives. Let go of a slider and the engine tries the change twice,
// measures what every level does, and puts everything back. The levels then
// show what they felt: it is measured, not written down anywhere.

let reach = {};
let reachOf = null;        // what was changed, for the line under the rail
let strain = {};           // how each level is coping, measured as it runs
let strainFrom = 0;        // the clock reading when a dial was last moved
let strainChecked = 0;     // when it was last worked out

function showReach(owner, key) {
  try {
    reach = engine.reach(owner.name, key);
    reachOf = (owner.effectiveConditions()[key]?.label) || key;
  } catch { reach = {}; reachOf = null; }
  drawRail();
  drawReachNote();
  for (const li of document.querySelectorAll('#levels button')) {
    li.classList.remove('pulse');
    void li.offsetWidth;                 // restart the animation
    li.classList.add('pulse');
  }
}

// One line on what is coping and what is not, so the colours have words.
function drawStrainNote() {
  const node = $('#strain-note');
  if (!node) return;
  const named = (kind) => engine.root.descendants()
    .filter((l) => (strain[l.name] || {}).kind === kind);
  const failing = named('failing'), straining = named('straining');
  if (!failing.length && !straining.length) { node.textContent = ''; return; }
  // Each level with its own reason: one level's trouble is not another's.
  const say = (level, word) => {
    const m = strain[level.name];
    return level.label + ' ' + word + (m.why ? ' (' + m.why + ')' : '');
  };
  const parts = failing.map((l) => say(l, 'failing')).concat(straining.map((l) => say(l, 'straining')));
  node.textContent = parts.join(' · ');
}

function reachWords(kind, level) {
  if (kind === 'direct') return level.label + ' feels this directly';
  if (kind === 'buffered') return level.label + ' holds steady, but works harder to';
  if (kind === 'faint') return 'barely reaches ' + level.label;
  return 'nothing reaches ' + level.label;
}

function drawReachNote() {
  const node = $('#reach-note');
  if (!node) return;
  if (!reachOf) { node.textContent = ''; return; }
  const named = (kind) => engine.root.descendants()
    .filter((l) => (reach[l.name] || {}).kind === kind).map((l) => l.label);
  const parts = [];
  const direct = named('direct'), buffered = named('buffered'), faint = named('faint');
  if (direct.length) parts.push('felt at ' + direct.join(', '));
  if (buffered.length) parts.push('absorbed by ' + buffered.join(', '));
  if (faint.length) parts.push('barely at ' + faint.join(', '));
  node.textContent = reachOf + ' · ' + (parts.length ? parts.join(' · ')
    : 'nothing else depends on more of it right now');
}

// What a value reads here, and where it is set if that is not here.
function conditionText(owner, key) {
  const quantity = owner.effectiveConditions()[key];
  if (!quantity) return '';
  const unit = quantity.unit ? ' ' + quantity.unit : '';
  const here = owner === current;
  return round(quantity.value) + unit + (here ? '' : ' (set at ' + owner.label + ')');
}

// Why a worked-out value is what it is: what is coming in and what is leaving.
function workedText(owner, key) {
  const st = owner.storeFor(key);
  const parts = [];
  if (st && st.lastSource) parts.push(watts(st.lastSource) + ' coming in');
  if (st && st.lastFlowOut) parts.push(watts(st.lastFlowOut) + ' leaving');
  const sum = parts.length ? ': ' + parts.join(', ') : '';
  return 'Worked out from the heat ' + owner.label + ' holds' + sum + '.'
    + (st && Math.abs(st.lastSource - st.lastFlowOut) < Math.abs(st.lastSource) * 0.01
        ? ' In and out are level, so it is settled.' : ' It is still moving.');
}

// What holding a value is costing, which is what a thermostat does.
function heldText(owner, key) {
  const st = owner.storeFor(key);
  if (!st) return '';
  const amount = watts(Math.abs(st.held));
  const work = st.held >= 0 ? amount + ' put in' : amount + ' taken out';
  if (owner.modeIsAutomatic(key)) {
    return 'Held by ' + owner.label + '\u2019s own thermostat, which is '
      + (st.held >= 0 ? 'putting in ' : 'taking out ') + amount
      + '. Switch the thermostat off to let it drift.';
  }
  return 'Held here. Keeping it there needs ' + work
    + '. Let it work itself out and it will go where the heat takes it.';
}

// Does this level actually use a value, or is it simply in the air around it?
function usesCondition(level, key) {
  if (level.conditions[key]) return true;
  if ((level.requires || []).includes(key)) return true;
  // Only the laws attached here. A law on the brain runs at the brain, so
  // what it needs belongs on the brain's panel, not on the membrane's.
  for (const law of level.laws) {
    if (law.actsAt(level) && (law.requires || []).includes(key)) return true;
  }
  return false;
}

// Whatever a level reports, written out for a person. The engine does not
// care what the names mean, so neither does this.
function readings(level) {
  const summary = Object.keys(level.summary || {}).length
    ? level.summary
    : Object.fromEntries(Object.entries(level.conditions).map(([k, q]) => [q.label || k, q.value]));
  const parts = [];
  for (const [key, value] of Object.entries(summary || {})) {
    if (typeof value !== 'number') continue;
    const shown = Number.isInteger(value) || Math.abs(value) >= 100 ? Math.round(value)
      : Math.abs(value) >= 1 ? value.toFixed(1)
      : value.toFixed(2);
    parts.push(key + ' ' + shown);
  }
  return parts.join(' · ');
}

// ---------------------------------------------------------------- problems
// What has stopped working, and where each failure starts. Clicking a row
// takes you to the level the failure came from, not the one reporting it.
function problemsCard(broken) {
  const card = el('div', { className: 'card problems' });
  const locked = broken.filter((b) => b.status === 'locked');
  card.append(el('div', { className: 'label warn',
    textContent: locked.length
      ? locked.length + (locked.length === 1 ? ' level has stopped' : ' levels have stopped')
      : 'Something is at risk' }));

  // Say it once per cause, naming the levels it took down.
  const byReason = new Map();
  for (const entry of broken) {
    for (const problem of entry.problems) {
      if (problem.need === 'it is inside' || problem.need === 'it is made of') continue;
      const key = problem.reason + '|' + (problem.where ? problem.where.name : '');
      if (!byReason.has(key)) byReason.set(key, { problem, levels: new Set() });
      byReason.get(key).levels.add(entry.level);
    }
  }

  for (const { problem, levels } of byReason.values()) {
    const row = el('div', { className: 'problem' });
    row.append(el('div', { className: 'why', textContent: problem.reason }));
    if (problem.law && problem.law.because) {
      row.append(el('div', { className: 'note', textContent: problem.law.because }));
    }
    row.append(el('div', { className: 'note',
      textContent: 'stops: ' + [...levels].map((l) => l.label).join(', ') }));
    if (problem.where) {
      const go = el('button', { type: 'button', className: 'btn',
        textContent: 'Go to ' + problem.where.label });
      go.onclick = () => goTo(problem.where);
      row.append(go);
    }
    card.append(row);
  }

  if (!byReason.size) {
    for (const entry of broken.slice(0, 3)) {
      card.append(el('div', { className: 'problem' },
        el('div', { className: 'why', textContent: entry.level.label + ': ' + (entry.problems[0]?.reason || '') })));
    }
  }
  return card;
}

// ----------------------------------------------------------------- lessons
function lessonCard() {
  const card = el('div', { className: 'card lesson' });

  if (!lesson) {
    card.append(el('div', { className: 'label', textContent: 'Lessons' }));
    if (!lessons.length) {
      card.append(el('p', { className: 'note', textContent: 'No pack with lessons is loaded.' }));
    }
    for (const l of mine.from(lessons)) {
      const item = el('button', { type: 'button', className: 'lesson-pick' });
      item.append(el('span', { className: 'who', textContent: (mine.isDone(l.id) ? '✓ ' : '') + l.title }),
                  el('span', { className: 'note', textContent: l.blurb }));
      item.onclick = () => { visit('#lessons/' + l.id); };
      card.append(item);
    }
    if (lessons.length) card.append(el('a', { className: 'pill learn', href: '#browse', textContent: '+ Add lessons' }));
    card.append(el('p', { className: 'note', textContent: 'Each one sets the simulation up for you. You can change anything at any time.' }));
    return card;
  }

  const step = lesson.steps[stepIndex];
  const top = el('div', { className: 'lesson-top' });
  const back = el('button', { type: 'button', className: 'crumb', textContent: '← my lessons' });
  back.onclick = () => { visit('#lessons'); };
  top.append(back, el('span', { className: 'note', textContent: 'step ' + (stepIndex + 1) + ' of ' + lesson.steps.length }));
  card.append(top);

  card.append(el('h2', { textContent: step.title }));
  card.append(el('p', { textContent: step.text }));
  if (step.hint) card.append(el('p', { className: 'note', textContent: 'Try: ' + step.hint }));

  const mark = el('p', { className: 'check', id: 'lesson-check' });
  card.append(mark);

  const row = el('div', { className: 'lesson-row' });
  const again = el('button', { type: 'button', className: 'btn', textContent: 'Set it up again' });
  again.onclick = () => { applyStep(); draw(); };
  if (step.solution) {
    const show = el('button', { type: 'button', className: 'btn', textContent: 'Show me' });
    show.onclick = () => { applySet(step.solution); draw(); };
    row.append(show);
  }
  const next = el('button', { type: 'button', className: 'btn primary', id: 'lesson-next' });
  next.textContent = stepIndex + 1 < lesson.steps.length ? 'Next step' : 'Finish';
  next.onclick = () => {
    if (stepIndex + 1 < lesson.steps.length) { stepIndex += 1; stepDone = false; applyStep(); }
    else { mine.finish(lesson.id); visit('#lessons'); return; }
    draw();
  };
  row.append(again, next);
  card.append(row);
  return card;
}

// Put the simulation where the step needs it. Conditions are set on the
// level that owns them, the same as a person dragging the slider.
function applyStep() {
  const step = lesson.steps[stepIndex];
  if (step.level) current = engine.root.find(step.level) || current;
  for (const [name, on] of Object.entries(step.laws || {})) engine.setLaw(name, on);
  for (const [key, value] of Object.entries(step.hold || {})) {
    const owner = ownerOf(current, key);
    try { engine.hold(owner.name, key, value); } catch { /* the pack moved on */ }
  }
  applySet(step.set);
  stepDone = false;
}

// Set conditions on the level that owns them, the same as dragging a slider.
function applySet(values) {
  for (const [key, value] of Object.entries(values || {})) {
    const owner = ownerOf(current, key);
    try { engine.set(owner.name, key, value); } catch { /* the pack moved on */ }
  }
}

// Called every frame: has the student seen what the step is about yet?
function checkStep() {
  const node = $('#lesson-check');
  if (!lesson || !node) return;
  const step = lesson.steps[stepIndex];
  if (!stepDone && step.check && step.check(engine)) stepDone = true;
  node.textContent = stepDone ? '✓ there it is' : 'watching…';
  node.className = 'check' + (stepDone ? ' done' : '');
}

// The level a condition is set on: this one, or the nearest above it.
function ownerOf(level, key) {
  for (let l = level; l; l = l.parent) {
    if (Object.prototype.hasOwnProperty.call(l.conditions, key)) return l;
  }
  return level;
}

function statusText(level) {
  if (level.status === 'ok') return 'works';
  if (level.status === 'at-risk') return 'at risk';
  return 'locked';
}

// -------------------------------------------------------------------- zoom
function goTo(level) {
  if (!level || level === current) return;
  current = level;
  // Moving to a level sets the clock to one that suits it, unless the person
  // has already chosen a speed for themselves.
  if (!paceChosen) { $('#speed').value = String(paceFor(level)); showPace(); }
  draw();
}

// True once the person has moved the clock themselves, after which it is
// theirs and nothing moves it for them.
let paceChosen = false;

function zoomIn() {
  // Into whatever is inside, preferring something that still works.
  const kids = current.children;
  if (!kids.length) return;
  goTo(kids.find((k) => k.status !== 'locked') || kids[0]);
}

function zoomOut() { goTo(current.parent); }

$('#zoom-in').onclick = zoomIn;
$('#zoom-out').onclick = zoomOut;

let wheelReady = true;
$('.stage').addEventListener('wheel', (e) => {
  e.preventDefault();
  if (!wheelReady) return;
  wheelReady = false;
  setTimeout(() => { wheelReady = true; }, 260);
  if (e.deltaY < 0) zoomIn(); else zoomOut();
}, { passive: false });

addEventListener('keydown', (e) => {
  if (page !== 'app' || e.target.matches('input, textarea, select')) return;
  if (e.key === '+' || e.key === '=' || e.key === 'ArrowDown') { e.preventDefault(); zoomIn(); }
  if (e.key === '-' || e.key === '_' || e.key === 'ArrowUp') { e.preventDefault(); zoomOut(); }
});

// ------------------------------------------------------------------- frame
function draw() {
  const crumbs = $('#path');
  crumbs.replaceChildren();
  current.path().forEach((level, i, all) => {
    if (i) crumbs.append(document.createTextNode(' › '));
    if (level === current) { crumbs.append(el('b', { textContent: level.label })); return; }
    const link = el('button', { type: 'button', className: 'crumb', textContent: level.label });
    link.onclick = () => goTo(level);
    crumbs.append(link);
  });
  drawPick();
  $('#zoom-in').disabled = current.children.length === 0;
  $('#zoom-out').disabled = !current.parent;
  drawRail();
  drawStage();
  drawInspector();
}

// ------------------------------------------------------------------ clock
//
// A spike lasts two milliseconds and the Earth warms over weeks, so one clock
// speed cannot suit both. The clock is set in named steps, and moving to a
// level picks the one that suits it. A level too fine for the clock waits and
// keeps its last reading rather than run at a step that would be wrong.

const PACE = [
  { rate: 0.001,   label: '1 ms per second' },
  { rate: 0.02,    label: '20 ms per second' },
  { rate: 1,       label: 'real time' },
  { rate: 60,      label: '1 minute per second' },
  { rate: 3600,    label: '1 hour per second' },
  { rate: 86400,   label: '1 day per second' },
  { rate: 2592000, label: '1 month per second' },
];

// What suits a level, by how big it is. Anything cell-sized or smaller is
// watched in milliseconds; a planet is watched in days.
function paceFor(level) {
  if (level.scale <= 1e-4) return 1;        // 20 ms per second
  if (level.scale <= 0.5) return 2;         // real time
  if (level.scale <= 10) return 3;          // a body, a minute at a time
  return 5;                                 // a planet, a day at a time
}

function speed() { return PACE[Number($('#speed').value)].rate; }
function showPace() { $('#speed-text').textContent = PACE[Number($('#speed').value)].label; }
$('#speed').oninput = () => { paceChosen = true; showPace(); };

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (page === 'app' && playing && engine) {
    engine.step(dt * speed());
    sampleTrace(); drawStage(); refreshLive(); checkStep();
    $('#clock').textContent = clockText();
    // How each level is coping, worked out a few times a second at most.
    if (now - strainChecked > 700) {
      strainChecked = now;
      const found = engine.strain();
      const changed = Object.keys(found).some((k) => (strain[k] || {}).kind !== found[k].kind);
      strain = found;
      if (changed) { drawRail(); drawStrainNote(); }
    }
  }
  requestAnimationFrame(frame);
}

$('#play').onclick = () => {
  playing = !playing;
  $('#play').textContent = playing ? '❚❚' : '▶';
  $('#play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
};
for (const button of document.querySelectorAll('#mode button')) {
  button.onclick = () => { mode = button.dataset.mode; showMode(); draw(); };
}
function showMode() {
  for (const b of document.querySelectorAll('#mode button')) {
    b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  }
}

function showTheme(light) {
  document.documentElement.classList.toggle('light', light);
  $('#theme').textContent = light ? '☾' : '☀';
}
$('#theme').onclick = () => {
  const light = !document.documentElement.classList.contains('light');
  showTheme(light);
  themeChanged();
  try { localStorage.setItem('theme', light ? 'light' : 'dark'); } catch { /* private window */ }
};
try { showTheme(localStorage.getItem('theme') === 'light'); } catch { /* private window */ }

function clockText() {
  const t = engine.time;
  if (t < 1) return (t * 1000).toFixed(1) + ' ms';
  if (t < 180) return t.toFixed(2) + ' s';
  if (t < 7200) return (t / 60).toFixed(1) + ' min';
  if (t < 172800) return (t / 3600).toFixed(1) + ' hours';
  if (t < 7776000) return (t / 86400).toFixed(1) + ' days';
  return (t / 2592000).toFixed(1) + ' months';
}

$('#rewind').onclick = () => {
  engine.rewind(30);
  trace.length = Math.max(0, trace.length - 30);
  drawStage();
  $('#clock').textContent = clockText();
};
$('#save').onclick = () => {
  const text = JSON.stringify(Object.assign(engine.save(), { packs: universe.packs.map((p) => p.id) }), null, 2);
  navigator.clipboard?.writeText(text).then(
    () => { $('#save').textContent = 'copied'; setTimeout(() => { $('#save').textContent = 'Copy save'; }, 1400); },
    () => { $('#save').textContent = 'could not copy'; },
  );
};

// Lessons and packages are chosen in a drawer, so the header holds one button
// however many there are.
function drawPick() {
  $('#pick').classList.toggle('learn', lessons.length > 0);
  $('#pick-text').textContent = !chosen.lessons || !lessons.length ? 'Packages'
    : lesson ? lesson.title : 'Choose a lesson';
}

const courses = () => universe.packs.filter((p) => p.lessons?.length).map((p) => ({ title: p.title, lessons: p.lessons }));

function drawPanel() {
  drawDrawer($('#drawer'), {
    courses: lessons.length ? courses() : null,
    mine,
    current: mode === 'lessons' && lesson ? lesson.id : null,
    packs: CATALOGUE.map((p) => ({ id: p.id, title: p.title, on: loadedIds.has(p.id) })),
    onOpen: (id) => visit('#lessons/' + id),
    onRemove: (id) => { mine.remove(id); if (lesson && lesson.id === id) lesson = null; drawPanel(); draw(); },
    onPack: (id, on) => {
      if (on) loadedIds.add(id); else loadedIds.delete(id);
      start(current && current.name);
      drawPanel();
    },
  });
}
$('#pick').onclick = () => { drawPanel(); $('#drawer').showModal(); };
// A click on the dimmed page around the drawer closes it.
$('#drawer').onclick = (e) => { if (e.target === $('#drawer')) $('#drawer').close(); };

// ------------------------------------------------------------------- pages
//
// The address says where you are, so back, forward and links all work:
//   #explore              choose a universe
//   #class                the sample class
//   #browse               find lessons, classes and packages
//   #design               design a neuron; #design/LEVEL/PART opens one part
//   #u/ID  #u/ID/LEVEL    inside a universe, at a level
//   #lessons  #lessons/ID the lessons, in our universe
// Opening the universe you were already in leaves it exactly as it was.

function open(id, level) {
  const next = findUniverse(id);
  if (next !== chosen || !engine) { chosen = next; start(level || next.level); return; }
  const there = level && engine.root.find(level);
  if (there) goTo(there);
}

// Go to an address, even the one already showing: you may have wandered off it.
function visit(hash) { if (location.hash === hash) route(); else location.hash = hash; }

function route() {
  const [where, a, b] = location.hash.slice(1).split('/');
  const known = where === 'u' && findUniverse(a);
  page = known || where === 'lessons' ? 'app' : ['class', 'browse', 'design'].includes(where) ? where : 'explore';
  document.body.dataset.page = page;
  if (page === 'explore') drawExplore($('#page-explore'));
  if (page === 'class') drawClass($('#page-class'), neuronPack.lessons);
  if (page === 'design') drawDesign($('#page-design'), a, b);
  if (page === 'browse') {
    drawBrowse($('#page-browse'), {
      courses: CATALOGUE.filter((p) => p.lessons?.length).map((p) => ({ title: p.title, lessons: p.lessons })),
      mine, onAdd: mine.add, onRemove: mine.remove,
    });
  }
  if ($('#drawer').open) $('#drawer').close();
  if (page !== 'app') { $('#home-name').textContent = 'Universe sim'; scrollTo(0, 0); return; }

  if (known) { mode = 'design'; open(a, b); }
  else {
    open('ours');
    // Unticking the pack takes its lessons away; asking for one brings it back.
    if (!lessons.length) { loadedIds.add('neuron'); start(); }
    mode = 'lessons';
    const picked = lessons.find((l) => l.id === a);
    // Opening a lesson adds it, so it is there to come back to.
    if (picked) mine.add(picked.id);
    if (picked && picked !== lesson) { lesson = picked; stepIndex = 0; applyStep(); }
    if (!picked) lesson = null;
  }
  $('#home-name').textContent = chosen.title;
  showMode();
  draw();
}
addEventListener('hashchange', route);
route();
requestAnimationFrame(frame);
