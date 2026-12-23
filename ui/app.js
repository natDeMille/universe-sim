// Wires the engine to the page. One page: picking a level changes what the
// stage and the inspector show, and never navigates anywhere.

import { Engine } from '../engine/engine.js';
import { pack } from '../packs/neuron/pack.js';

const engine = new Engine(pack.build());
let current = engine.root.find('brain');
let playing = true;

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

function ns(tag, attrs, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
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

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (playing) { engine.step(dt); drawStage(); $('#clock').textContent = engine.time.toFixed(1) + ' s'; }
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

$('#rewind').onclick = () => { engine.rewind(30); drawStage(); $('#clock').textContent = engine.time.toFixed(1) + ' s'; };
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
