// Wires the engine to the page. One page: picking a level changes what the
// stage and the inspector show, and never navigates anywhere.

import { Engine } from '../engine/engine.js';
import { pack } from '../packs/neuron/pack.js';

const engine = new Engine(pack.build());
let current = engine.root.find('membrane');
let playing = true;

// The voltage trace belongs to the page, not to the simulation: it is what a
// person watching the oscilloscope has seen, nothing the maths depends on.
const TRACE = 600;
const trace = [];
function sampleTrace() {
  const m = engine.root.find('membrane');
  trace.push({ V: m.state.V, t: m.state.t });
  if (trace.length > TRACE) trace.shift();
}

const $ = (sel) => document.querySelector(sel);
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
    button.append(
      el('span', { className: 'dot ' + level.status }),
      el('span', { textContent: level.label, style: 'flex:1' }),
      el('span', { className: 'scale', textContent: metres(level.scale) }),
    );
    button.onclick = () => { current = level; draw(); };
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

  // Nested rings, one per level down to the one you are on.
  path.forEach((level, i) => {
    const r = 240 - i * Math.min(26, 170 / Math.max(1, n - 1));
    const here = level === current;
    svg.append(ns('circle', {
      cx: 450, cy: 250, r,
      fill: here ? 'var(--accent-bg)' : 'none',
      stroke: here ? 'var(--accent)' : 'var(--line)',
      'stroke-width': here ? 2.5 : 1.5,
    }));
    svg.append(ns('text', {
      x: 450, y: 250 - r + 18, 'text-anchor': 'middle', 'font-size': 13,
      fill: here ? 'var(--ink)' : 'var(--mute)',
    }, level.label));
  });

  // What is happening here, in one mark per child.
  current.children.forEach((child, i, all) => {
    void 0;
    const angle = (i / all.length) * Math.PI * 2 - Math.PI / 2;
    const spread = Math.max(60, 240 - Math.min(26, 170 / Math.max(1, path.length - 1)) * (path.length - 1) - 50);
    const x = 450 + Math.cos(angle) * spread, y = 250 + Math.sin(angle) * spread;
    svg.append(ns('circle', { cx: x, cy: y, r: 34, fill: 'var(--panel)', stroke: 'var(--line)' }));
    svg.append(ns('text', { x, y: y + 4, 'text-anchor': 'middle', 'font-size': 12, fill: 'var(--body)' }, child.label));
  });

  if (current.state.myelin !== undefined) {
    const w = 260 * current.state.myelin;
    svg.append(ns('rect', { x: 320, y: 440, width: 260, height: 10, rx: 5, fill: 'var(--hair)' }));
    svg.append(ns('rect', { x: 320, y: 440, width: w, height: 10, rx: 5, fill: '#56B4E9' }));
    svg.append(ns('text', { x: 320, y: 430, 'font-size': 12, fill: 'var(--mute)' },
      'myelin ' + Math.round(current.state.myelin * 100) + '%'));
  }
  if (current.state.rate !== undefined) {
    const points = [];
    for (let i = 0; i <= 120; i++) {
      const t = i / 120;
      const spike = Math.max(0, 1 - Math.abs(((t * 6 + current.state.phase) % 1) - 0.5) * 8);
      points.push((320 + t * 260) + ',' + (440 - spike * 40));
    }
    svg.append(ns('polyline', { points: points.join(' '), fill: 'none', stroke: '#F0E442', 'stroke-width': 2 }));
    svg.append(ns('text', { x: 320, y: 470, 'font-size': 12, fill: 'var(--mute)' },
      'firing ' + current.state.rate.toFixed(1) + ' per unit time'));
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

  const head = el('div', { className: 'card' });
  head.append(el('h2', { textContent: current.label }));
  head.append(el('p', { className: 'note', textContent: metres(current.scale) + ' · ' + statusText(current) }));
  box.append(head);

  const conditions = el('div', { className: 'card' });
  conditions.append(el('div', { className: 'label', textContent: 'Conditions here' }));
  const effective = current.effectiveConditions();
  for (const [key, quantity] of Object.entries(effective)) {
    const own = Object.prototype.hasOwnProperty.call(current.conditions, key);
    const field = el('div', { className: 'field' });
    const label = el('label', { htmlFor: 'c-' + key });
    const unit = quantity.unit ? ' ' + quantity.unit : '';
    label.append(
      el('span', { textContent: (quantity.label || key) + ' ' }),
      el('span', { className: 'note', textContent: quantity.value + unit + (own ? '' : ' (inherited)') }),
    );
    const input = el('input', {
      type: 'range', id: 'c-' + key,
      min: quantity.min ?? 0,
      max: quantity.max ?? Math.max(100, quantity.value * 2),
      value: quantity.value, step: 'any',
    });
    input.oninput = () => { engine.set(current.name, key, Number(input.value)); draw(); };
    field.append(label, input);
    conditions.append(field);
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
      row.append(tick,
                 el('span', { textContent: law.label, style: 'flex:1' }),
                 el('span', { className: 'note', textContent: level === current ? 'local' : 'from ' + level.label }));
      laws.append(row);
    }
  }
  if (current.missing.length) {
    laws.append(el('p', { className: 'note', textContent: 'Missing: ' + current.missing.join(', ') }));
  }
  box.append(laws);

  const reach = el('div', { className: 'card' });
  reach.append(el('div', { className: 'label', textContent: 'A change here reaches' }));
  reach.append(el('p', { textContent: engine.affected(current.name).map((l) => l.label).join(' → ') }));
  box.append(reach);
}

function statusText(level) {
  if (level.status === 'ok') return 'works';
  if (level.status === 'at-risk') return 'at risk';
  return 'locked';
}

// ------------------------------------------------------------------- frame
function draw() {
  $('#path').innerHTML = current.path().map((l, i, a) =>
    i === a.length - 1 ? '<b>' + l.label + '</b>' : l.label).join(' › ');
  drawRail();
  drawStage();
  drawInspector();
}

// A spike lasts about two milliseconds, so the clock runs slowly enough to
// watch. The slider says how slowly.
function speed() { return 1 / Number($('#speed').value || 1); }
$('#speed').oninput = () => { $('#speed-text').textContent = $('#speed').value + 'x'; };

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (playing) { engine.step(dt * speed()); sampleTrace(); drawStage(); $('#clock').textContent = clockText(); }
  requestAnimationFrame(frame);
}

$('#play').onclick = () => {
  playing = !playing;
  $('#play').textContent = playing ? '❚❚' : '▶';
  $('#play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
};
$('#theme').onclick = () => {
  document.documentElement.classList.toggle('light');
  $('#theme').textContent = document.documentElement.classList.contains('light') ? '☾' : '☀';
};

function clockText() {
  const ms = engine.time * 1000;
  return ms < 1000 ? ms.toFixed(1) + ' ms' : engine.time.toFixed(2) + ' s';
}

$('#rewind').onclick = () => {
  engine.rewind(30);
  trace.length = Math.max(0, trace.length - 30);
  drawStage();
  $('#clock').textContent = clockText();
};
$('#save').onclick = () => {
  const text = JSON.stringify(Object.assign(engine.save(), { pack: pack.id }), null, 2);
  navigator.clipboard?.writeText(text).then(
    () => { $('#save').textContent = 'copied'; setTimeout(() => { $('#save').textContent = 'Copy save'; }, 1400); },
    () => { $('#save').textContent = 'could not copy'; },
  );
};

$('#pack-title').textContent = pack.title;
draw();
requestAnimationFrame(frame);
