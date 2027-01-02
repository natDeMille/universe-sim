// The Design page: open a neuron from its network, change any part of it, and
// follow what that sets off. Everything it says is worked out by
// packs/neuron/anatomy.js; the pictures come from ui/neuron-art.js.
//
// The page is a few regions, each redrawn only when its content changed, so
// the slider you are dragging is never replaced under your finger.

import {
  TYPES, START, PARTS, PK, ALL, AK, plain, fresh, simulate, changed, route,
} from '../packs/neuron/anatomy.js';
import { GLYPH, DRAW, LIGHT, mix, oval } from './neuron-art.js';

// ------------------------------------------------------------------- words

const LEVEL = { body: 'Body', network: 'Network', neuron: 'Neuron', inside: 'Inside the cell', synapse: 'Synapse', membrane: 'Membrane' };
const WORDS = { ease: ['easier', 'harder'], hear: ['stronger', 'weaker'], wide: ['wider', 'thinner'], stay: ['longer', 'shorter'], send: ['stronger', 'weaker'], net: ['busier', 'quieter'], muscle: ['stronger', 'weaker'] };
const SAY = { Size: ['bigger', 'smaller'], Length: ['longer', 'shorter'], Width: ['wider', 'thinner'], Thickness: ['thicker', 'thinner'], Activity: ['more active', 'less active'], 'Gene activity': ['more active', 'less active'], 'K⁺ in it': ['more K⁺', 'less K⁺'], 'How open': ['more open', 'less open'] };
const KIND = { law: 'Known law.', rule: 'Simplified rule.', sim: 'From running the network.' };
// When a long route has to fit, these steps fold away first.
const FOLD = ['prot', 'haul', 'store', 'ready', 'stay', 'pass', 'work', 'surf', 'ease', 'worn', 'release', 'rest'];

const say = (ratio, [up, down] = ['more', 'less']) => {
  const p = Math.round((ratio - 1) * 100);
  if (ratio < 0.02) return 'None';
  if (!p) return 'Typical';
  if (ratio > 2) return (ratio > 9.5 ? Math.round(ratio) : ratio.toFixed(1)) + ' times ' + up;
  return Math.abs(p) + '% ' + (p > 0 ? up : down);
};
const mv = (x) => String(Math.round(x)).replace('-', '−');
const speed = (x) => (x < 10 ? x.toFixed(1) : String(Math.round(x)));
const typeName = (k) => (k === 'purkinje' ? TYPES[k].t : TYPES[k].t.toLowerCase());

// ------------------------------------------------------------------- state

const begin = () => ({ cells: fresh(), past: [], i: 9, view: 'network', part: 'soma', all: false, late: true, step: null, full: false, asked: {}, last: null });
let S = begin();
let firing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let root = null;
const regions = {};
const TYPICAL = fresh();

// The same world is only worked out once.
const seen = new Map();
function play(cells, late) {
  const key = JSON.stringify([cells, late]);
  if (!seen.has(key)) {
    if (seen.size > 24) seen.delete(seen.keys().next().value);
    seen.set(key, simulate(cells, late));
  }
  return seen.get(key);
}

const missing = (k, type) => ((k === 'myelin' || k === 'nodes') && !TYPES[type].myelin) || (k === 'spines' && !TYPES[type].spiny);
const partsIn = (view) => PK.filter((k) => PARTS[k].view === view);
function selected() {
  const here = partsIn(S.view), type = S.cells[S.i].type;
  if (here.includes(S.part) && !missing(S.part, type)) return S.part;
  return here.includes('soma') ? 'soma' : here[0] || 'soma';
}
const alike = () => S.cells.filter((c) => c.type === S.cells[S.i].type).length;
const wholeType = () => S.all && alike() > 1;

// Change the open neuron, or every neuron of its type. Dragging one slider is one undo.
function edit(change, key = null) {
  const type = S.cells[S.i].type, all = wholeType();
  if (!key || key !== S.last) S.past = [...S.past, S.cells].slice(-40);
  S.last = key;
  S.step = null;
  S.cells = S.cells.map((c, j) => (j === S.i || (all && c.type === type) ? change(c) : c));
}

// ------------------------------------------------------- following a change

const linkList = (world) => world.L.map((l) => l.join());
function linkChange(a, b) {
  const more = b.filter((l) => !a.includes(l)).length, fewer = a.filter((l) => !b.includes(l)).length;
  return [more ? more + ' new' : '', fewer ? fewer + ' gone' : ''].filter(Boolean).join(', ');
}

// What one quantity did between two worlds, in words.
function result(k, now, was) {
  const i = S.i, q = now.Q[i], p = was.Q[i];
  if (k === 'fire') return Math.round(was.rate[i]) + ' → ' + Math.round(now.rate[i]) + ' a second';
  if (k === 'net') return say(now.net / was.net, WORDS.net);
  if (k === 'muscle') return say(now.muscle / Math.max(was.muscle, 0.1), WORDS.muscle);
  if (k === 'rest') return mv(p.rest) + ' → ' + mv(q.rest) + ' mV';
  if (k === 'ease' && q.ease < 0.02) return 'Can’t fire';
  if (k === 'speed') return speed(p.speed) + ' → ' + speed(q.speed) + ' m/s';
  if (k === 'sign') return TYPES[S.cells[i].type].sign > 0 ? 'Calms → excites' : 'Excites → calms';
  if (k === 'links') return linkChange(linkList(was), linkList(now));
  return say(q[k] / Math.max(p[k], 1e-6), WORDS[k]);
}

// Compare this world with the same world without that one change.
function follow(part, now) {
  const me = S.cells[S.i], usual = plain();
  const moved = JSON.stringify(me.v[part]) !== JSON.stringify(usual[part]);
  const cause = moved ? part : me.type !== START[S.i][0] ? 'type' : null;
  if (!cause) return null;
  const without = S.cells.map((c, j) => (cause === 'type' ? { ...c, type: START[j][0] } : { ...c, v: { ...c.v, [part]: usual[part] } }));
  const was = play(without, S.late);
  return { cause, was, ...route(cause, now, was, S.i, S.cells, without, S.late) };
}

function tilesFor(f, part, now) {
  const me = S.cells[S.i], T = TYPES[me.type], p = PARTS[part];
  const slid = p.sliders.find((s) => me.v[part][s[0]] !== 1);
  const tiles = [f.cause === 'type'
    ? { name: 'Type of neuron', value: TYPES[START[S.i][0]].t + ' → ' + typeName(me.type), why: T.t + ': ' + T.s.toLowerCase() + '.', tag: '' }
    : { name: p.name, value: slid ? say(me.v[part][slid[0]], SAY[slid[1]]) : 'Typical', why: p.does, tag: '' }];
  for (const k of f.path) {
    const law = ALL[k];
    tiles.push({ k, name: law.name, value: result(k, now, f.was), why: law.words, tag: KIND[law.kind] + (law.takes === 'instant' ? '' : ' Takes ' + law.takes + '.') });
  }
  if (f.next) {
    const law = ALL[f.next], alone = ['net', 'muscle'].includes(f.next) && !wholeType() && alike() > 1;
    tiles.push({
      k: f.next, stop: true, name: law.name, value: f.late ? 'Not yet' : 'No clear change', tag: '',
      why: f.late ? 'This takes days. Choose “After days” to see it.'
        : law.enough || (alone ? 'One neuron out of 18 rarely changes the whole network. Try “' + allName() + '”.'
          : 'The difference is too small to matter, or no bigger than chance.'),
    });
  } else if (!f.path.length && f.cause !== 'type') {
    tiles.push({ stop: true, name: 'No law for this yet', value: 'Nothing to show', tag: '', why: 'The engine can’t say what this does, so it doesn’t guess.' });
  }
  return tiles;
}
const allName = () => 'All ' + alike() + ' ' + typeName(S.cells[S.i].type);

// How each level is doing: 0 fine, 1 struggling, 2 failing.
function health(now) {
  const q = now.Q[S.i], base = play(TYPICAL, true), rate = now.rate[S.i];
  const bad = {
    body: now.muscle < 2 ? 2 : now.muscle / base.muscle < 0.5 ? 1 : 0,
    network: now.net > 32 ? 2 : now.net > 25 || now.net < 9 ? 1 : 0,
    neuron: rate < 0.5 ? 1 : 0,
    inside: q.atp < 0.35 ? 2 : q.atp < 0.7 ? 1 : 0,
    synapse: q.send < 0.15 ? 1 : 0,
    membrane: q.ready < 0.35 ? 2 : q.rest > -62 ? 1 : 0,
  };
  const worst = Math.max(...Object.values(bad));
  if (!worst) return { bad, worst, title: 'Working', line: 'Every level we can check is fine.' };
  const first = ['inside', 'membrane', 'neuron', 'synapse', 'network', 'body'].find((k) => bad[k] === worst);
  const reason = {
    inside: 'It runs low on energy.', neuron: 'It never fires.', synapse: 'Almost no signal gets out.',
    membrane: q.ready < 0.35 ? 'Its ions have run down.' : 'Its resting voltage is too high.',
    network: now.net < 9 ? 'Too quiet to pass signals on.' : 'Too busy, like a seizure.', body: 'Too little reaches the muscle.',
  }[first];
  const wide = Math.max(bad.body, bad.network) === worst;
  return { bad, worst, title: worst === 1 ? 'Struggling' : wide ? 'Breaks down' : 'Neuron fails', line: 'First to go: ' + LEVEL[first].toLowerCase() + '. ' + reason };
}

// ---------------------------------------------------------------- drawing
//
// data-do names the action a click runs (see ACT); data-arg is what it acts on.

const list = (items, draw) => items.map(draw).join('');
const button = (act, arg, text, { on, cls = '', more = '' } = {}) =>
  `<button type="button" class="${cls}" data-do="${act}" data-arg="${arg}"${on === undefined ? '' : ` aria-pressed="${on}"`} ${more}>${text}</button>`;
const glyph = (type, size = 22) => `<svg width="${size}" height="${size}" viewBox="-13 -13 26 26" aria-hidden="true"><path d="${GLYPH[type]}" fill="${TYPES[type].c}"/></svg>`;

function drawLevels(now, base, state) {
  const q = now.Q[S.i], rate = now.rate[S.i], C = changed(now, base, S.i, S.cells, TYPICAL);
  const links = linkChange(linkList(base), linkList(now));
  const steady = (k, r) => (C[k] ? say(r, WORDS[k]) : 'Typical').toLowerCase();
  const line = {
    body: 'Muscle signal: ' + steady('muscle', now.muscle / base.muscle),
    network: (C.net ? say(now.net / base.net, WORDS.net) : 'Typical activity') + (links ? ', ' + links : ''),
    neuron: rate < 0.5 ? 'Never fires' : 'Fires ' + Math.round(rate) + ' times a second',
    inside: 'Energy: ' + steady('atp', q.atp),
    synapse: 'Signal out: ' + steady('send', q.send),
    membrane: 'Rests at ' + mv(q.rest) + ' mV',
  };
  const row = (k) => {
    const hot = AK.some((x) => ALL[x].level === k && C[x]);
    return `<li><button type="button" data-do="level" data-arg="${k}" class="${hot ? 'hot' : ''}"${k === 'body' ? ' disabled' : ''}${k === S.view ? ' aria-current="true"' : ''}>
      <i class="dot is-${state.bad[k]}"></i><span><b>${LEVEL[k]}</b>${line[k]}</span></button></li>`;
  };
  return `<ol>${list(Object.keys(LEVEL), row)}<li><button type="button" disabled><i class="dot"></i><span><b>Protein</b>No laws for this yet</span></button></li></ol>`;
}

// One link, bent a little so both directions show: a dot excites, a bar calms.
function wirePath(l, was) {
  const a = S.cells[l[0]], b = S.cells[l[1]], D = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / D, uy = (b.y - a.y) / D;
  const cx = (a.x + b.x) / 2 - uy * D * 0.12, cy = (a.y + b.y) / 2 + ux * D * 0.12;
  const q = Math.hypot(b.x - cx, b.y - cy) || 1, wx = (b.x - cx) / q, wy = (b.y - cy) / q;
  const ex = b.x - wx * 22, ey = b.y - wy * 22, n = (x) => x.toFixed(1);
  const excites = TYPES[a.type].sign > 0, mine = l[0] === S.i || l[1] === S.i;
  const tip = excites ? oval(ex, ey, 3.2, 3.2) : `M${n(ex - wy * 6)} ${n(ey + wx * 6)}L${n(ex + wy * 6)} ${n(ey - wx * 6)}`;
  return { mine, html: `<g class="${excites ? 'excites' : 'calms'}${mine ? ' mine' : was.has(l.join()) ? '' : ' new'}"><path d="M${a.x} ${a.y}Q${n(cx)} ${n(cy)} ${n(ex)} ${n(ey)}"/><path class="tip" d="${tip}"/></g>` };
}

// Two seconds of real firing, slowed nine times.
function flashes(times) {
  const vals = ['0'], keys = ['0'];
  let end = 0;
  for (const t of times) {
    const a = Math.max(t / 1800, end + 0.0002), b = a + 0.008;
    if (b >= 1) break;
    vals.push('0.55', '0'); keys.push(a.toFixed(4), b.toFixed(4)); end = b;
  }
  return vals.length < 2 ? '' : `<animate attributeName="opacity" values="${vals.join(';')}" keyTimes="${keys.join(';')}" dur="18s" calcMode="discrete" repeatCount="indefinite"/>`;
}

function drawNetwork(now, base, small) {
  const was = new Set(linkList(base));
  const wires = now.L.map((l) => wirePath(l, was)).sort((a, b) => a.mine - b.mine).map((w) => w.html).join('');
  const nodes = list(S.cells, (c, j) => {
    const at = `transform="translate(${c.x} ${c.y})"`, shape = `<path d="${GLYPH[c.type]}" transform="scale(${small ? 1.7 : 1.35})" fill="${TYPES[c.type].c}"/>`;
    const ring = `<circle class="ring${j === S.i ? ' on' : ''}" r="${small ? 34 : 24}"/>`;
    if (small) return `<g ${at}>${ring}${shape}</g>`;
    const label = TYPES[c.type].t + ' neuron';
    return `<g class="node" role="button" tabindex="0" aria-label="${label}" data-do="cell" data-arg="${j}" ${at}><title>${label}</title><circle r="27" fill="transparent"/>${ring}
      <circle r="25" fill="${TYPES[c.type].c}" opacity="0">${firing ? flashes(now.spikes[j]) : ''}</circle>${shape}</g>`;
  });
  return small
    ? `<svg class="net small" viewBox="-320 -190 640 380" aria-hidden="true">${wires}${nodes}</svg>`
    : `<svg class="net" viewBox="-350 -215 700 430" role="group" aria-label="Network of neurons">${wires}${nodes}</svg>`;
}

function drawCellArt(now, part) {
  const me = S.cells[S.i], light = document.documentElement.classList.contains('light');
  const path = (d, fill, stroke, width) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
  const art = list(DRAW[S.view](me, light, me.type === 'motor'), ([k, surface, colour, shapes]) => {
    const on = k === part, name = k === '@next' ? nextName(now) : k ? PARTS[k].name : '';
    const halo = on ? list(shapes.filter((h) => h[1] !== 'transparent'), (h) => path(h[0], 'none', 'var(--ink)', (h[2] || 0) + 7)) : '';
    const body = list(shapes, ([d, tone, width]) => {
      const c = typeof tone === 'string' ? tone : mix(colour, tone);
      return width ? path(d, 'none', c, width) : path(d, c, 'none', 0);
    });
    const press = k ? `class="part" role="button" tabindex="0" aria-label="${name}" aria-pressed="${on}" data-do="${k === '@next' ? 'next' : 'part'}" data-arg="${k}"` : 'aria-hidden="true"';
    return `<g ${press}>${name ? `<title>${name}</title>` : ''}${halo}<g filter="url(#lk-${surface})">${body}</g></g>`;
  });
  const words = {
    membrane: [['Outside', -365, -212], ['Inside the neuron', -325, 226]],
    synapse: [[nextName(now), -50, 212]], inside: [['Axon', 372, 124]],
  }[S.view] || [];
  return `<svg class="cell" viewBox="-400 -235 800 470" role="group" aria-label="${TYPES[me.type].t}, ${LEVEL[S.view].toLowerCase()}">${LIGHT}${art}${list(words, ([t, x, y]) => `<text x="${x}" y="${y}">${t}</text>`)}</svg>`;
}
const nextCell = (now) => now.L.find((l) => l[0] === S.i);
const nextName = (now) => (nextCell(now) ? 'Next neuron' : 'Muscle');

function drawStage(now, base, part) {
  const type = S.cells[S.i].type;
  if (S.view === 'network') {
    return `<div class="key"><span class="excites"><svg width="34" height="12" aria-hidden="true"><path d="M1 6H26"/><circle class="tip" cx="28" cy="6" r="4"/></svg>Excites</span>
      <span class="calms"><svg width="34" height="14" aria-hidden="true"><path d="M1 7H29M29 1V13"/></svg>Calms</span>${button('fire', '', firing ? 'Pause firing' : 'Play firing', { cls: 'btn' })}</div>
      <div class="picture">${drawNetwork(now, base)}</div>`;
  }
  const links = linkChange(linkList(base), linkList(now));
  return `<div class="chips" role="group" aria-label="Type of neuron">${list(Object.keys(TYPES), (k) => button('type', k, glyph(k) + TYPES[k].t, { on: k === type, cls: 'chip', more: `title="${TYPES[k].s}"` }))}</div>
    <div class="picture">${drawCellArt(now, part)}</div>
    <button type="button" class="mini" data-do="level" data-arg="network" aria-label="Back to the network">${drawNetwork(now, base, true)}${links ? links + ' links' : 'Back to network'}</button>
    <div class="chips" role="group" aria-label="Parts">${list(partsIn(S.view).filter((k) => !(k === 'nodes' && missing(k, type))), (k) => {
    const none = missing(k, type);
    return button('part', k, none ? 'No ' + PARTS[k].name.toLowerCase() : PARTS[k].name, { on: k === part, cls: 'chip', more: none ? 'disabled' : '' });
  })}</div>`;
}

function drawNetworkPanel(now, base) {
  const links = linkChange(linkList(base), linkList(now));
  const kinds = Object.keys(TYPES).map((k) => [k, S.cells.filter((c) => c.type === k).length]).filter(([, n]) => n);
  return `<h2>Pick a neuron</h2><p>Click one to open it and change it.</p><h3>In this network</h3>
    <ul>${list(kinds, ([k, n]) => `<li>${glyph(k, 24)}<span class="grow"><b>${TYPES[k].t}</b><small>${TYPES[k].s}</small></span>${n}</li>`)}</ul>
    <p class="strong">${now.L.length} links${links ? ': ' + links : ''}</p>`;
}

function drawSliders(part) {
  const p = PARTS[part], all = wholeType(), many = alike() > 1;
  return `<h2>${p.name}</h2><p>${p.does}</p>${many ? `<div class="pair" role="group" aria-label="How many to change">${button('scope', 'one', 'Just this one', { on: !all })}${button('scope', 'all', allName(), { on: all })}</div>` : ''}
    ${list(p.sliders, ([key, label, lo]) => `<label class="slide"><span><b>${label}</b><output></output></span>
      <input type="range" min="${lo}" max="150" data-key="${key}" aria-label="${label}"><small style="left:calc(8px + (100% - 16px) * ${(100 - lo) / (150 - lo)})">typical</small></label>`)}`;
}
// Only the words and the thumb move while you drag.
function syncSliders(part) {
  for (const input of regions.sliders.node.querySelectorAll('input')) {
    const x = S.cells[S.i].v[part][input.dataset.key], label = input.getAttribute('aria-label'), words = say(x, SAY[label]);
    const at = String(Math.round(x * 100));
    if (input.value !== at) input.value = at;
    input.setAttribute('aria-valuetext', words);
    input.parentNode.querySelector('output').textContent = words;
  }
}

const wave = (t) => 'M' + Array.from({ length: 300 }, (_, i) => {
  const k = 200 + i * 2;
  return (i * 400 / 299).toFixed(1) + ' ' + (62 - (Math.max(t[k], t[k + 1]) + 80) / 110 * 58).toFixed(1);
}).join('L');

function drawEffects(now, base, part, f) {
  const can = AK.filter((k) => ALL[k].from.includes('.' + part));
  const rows = f ? f.also.slice(0, 3).map((k) => [ALL[k].name, result(k, now, f.was), 'strong'])
    : can.map((k) => [ALL[k].name, ALL[k].kind === 'law' ? 'Law' : 'Simplified rule', '']);
  if (S.asked[part]) rows.push([PARTS[part].idea, 'Example idea, no law yet', 'risk']);
  const note = f ? (rows.length ? '' : 'Nothing else. ') + (f.also.length > 3 ? f.also.length - 3 + ' more in this cell. ' : '') + f.still + ' other things checked, no clear change.'
    : can.length ? '' : 'No law for this yet, so nothing will change.';
  return `<h3>${f ? 'Also changed' : 'What it can affect'}</h3><ul>${list(rows, ([t, tag, cls]) => `<li><span class="grow strong">${t}</span><small class="${cls}">${tag}</small></li>`)}</ul>
    ${note ? `<p class="note">${note}</p>` : ''}${S.asked[part] ? '' : button('ask', part, 'Ask AI what else', { cls: 'chip' })}
    <div class="voltage"><b>This neuron’s voltage</b><svg viewBox="0 0 400 66" preserveAspectRatio="none" role="img" aria-label="Voltage of this neuron">${S.past.length ? `<path class="before" d="${wave(base.trace[S.i])}"/>` : ''}<path d="${wave(now.trace[S.i])}"/></svg></div>`;
}

function drawFlow(now, part, f, state) {
  const status = `<div class="fate"><div role="status"><strong><i class="dot is-${state.worst}"></i>${state.title}</strong><p>${state.line}</p></div>
    <div class="pair" role="group" aria-label="When to look">${button('late', '', 'Right away', { on: !S.late })}${button('late', 'yes', 'After days', { on: S.late })}</div></div>`;
  if (!f) return status + `<div class="flow"><h2>${S.view === 'network' ? 'Open a neuron and change a part to see what it sets off' : 'Move a slider to see what it sets off'}</h2></div>`;
  const tiles = tilesFor(f, part, now);
  let show = tiles.map((_, j) => j);
  if (!S.full) for (const k of FOLD) {
    const j = tiles.findIndex((t) => t.k === k && !t.stop);
    if (show.length > (innerWidth < 1400 ? 6 : 7) && j > 0) show = show.filter((x) => x !== j);
  }
  const on = S.step === null || S.step >= tiles.length ? tiles.length - 1 : S.step;
  const arrow = '<svg width="20" height="14" viewBox="0 0 20 14" aria-hidden="true"><path d="M2 7H16M11 2L16 7L11 12"/></svg>';
  return status + `<div class="flow"><h2>What this change sets off</h2><ol>${list(show, (j, m) => {
    const t = tiles[j], hidden = m ? j - show[m - 1] - 1 : 0;
    return `<li>${hidden ? button('unfold', '', '+' + hidden, { cls: 'more', more: 'aria-label="Show the steps in between"' }) : ''}${m ? arrow : ''}${button('step', j, `<b>${t.name}</b><span>${t.value}</span>`, { on: j === on, cls: t.stop ? 'tile stop' : 'tile' })}</li>`;
  })}</ol><p>${tiles[on].why} <small>${tiles[on].tag}</small></p></div>`;
}

// Redraw one region, keeping the keyboard where it was.
function put(name, html, key = html) {
  const box = regions[name];
  if (box.key === key) return false;
  const held = box.node.contains(document.activeElement) ? document.activeElement : null;
  const spot = held && held.dataset.do ? `[data-do="${held.dataset.do}"][data-arg="${held.dataset.arg}"]` : null;
  const scroll = name === 'flow' ? box.node.querySelector('ol')?.scrollLeft : 0;
  box.key = key;
  box.node.innerHTML = html;
  if (spot) box.node.querySelector(spot)?.focus({ preventScroll: true });
  if (scroll && box.node.querySelector('ol')) box.node.querySelector('ol').scrollLeft = scroll;
  return true;
}

function draw() {
  const now = play(S.cells, S.late), base = play(TYPICAL, true), inCell = S.view !== 'network';
  const part = selected(), type = S.cells[S.i].type, state = health(now), f = inCell ? follow(part, now) : null;
  put('top', `<h1>${inCell ? TYPES[type].t + (['basket', 'purkinje'].includes(type) ? ' cell' : ' neuron') : 'Neuron network'}</h1>${S.past.length ? button('undo', '', 'Undo', { cls: 'btn' }) + button('over', '', 'Start over', { cls: 'btn' }) : ''}`);
  put('levels', drawLevels(now, base, state));
  put('stage', drawStage(now, base, part));
  put('sliders', inCell ? drawSliders(part) : drawNetworkPanel(now, base));
  if (inCell) syncSliders(part);
  put('effects', inCell ? drawEffects(now, base, part, f) : '');
  put('flow', drawFlow(now, part, f, state));
}

// ----------------------------------------------------------------- actions

// The address follows you. Opening a neuron is a step the back button undoes.
function goTo(view, part, i = S.i) {
  const leaving = (S.view === 'network') !== (view === 'network') || i !== S.i;
  Object.assign(S, { view, part, step: null });
  if (i !== S.i) Object.assign(S, { i, all: false });
  const hash = '#design' + (view === 'network' ? '' : '/' + view + '/' + selected());
  if (location.hash !== hash) history[leaving ? 'pushState' : 'replaceState'](null, '', hash);
}
const ACT = {
  level: (k) => goTo(k, S.part),
  cell: (j) => goTo('neuron', 'soma', +j),
  part: (k) => goTo(PARTS[k].view, k),
  next() { const l = nextCell(play(S.cells, S.late)); if (l) goTo('membrane', 'rec', l[1]); },
  type(k) { if (k !== S.cells[S.i].type) edit((c) => ({ ...c, type: k, v: plain() })); },
  scope(k) { S.all = k === 'all'; },
  late(k) { S.late = !!k; S.step = null; },
  step(j) { S.step = +j; },
  unfold() { S.full = true; },
  ask(k) { S.asked[k] = true; },
  fire() { firing = !firing; },
  undo() { S.cells = S.past.pop(); S.last = S.step = null; },
  over() { Object.assign(S, { cells: fresh(), past: [], asked: {}, last: null, step: null }); },
};
function act(target) {
  const hit = target.closest('[data-do]');
  if (!hit || hit.disabled) return false;
  ACT[hit.dataset.do](hit.dataset.arg);
  draw();
  return true;
}

function build(node) {
  root = node;
  root.innerHTML = `<div class="design-top" data-region="top"></div><div class="design-body">
    <nav aria-label="Levels" data-region="levels"></nav><section class="design-stage" aria-label="Drawing" data-region="stage"></section>
    <aside aria-label="Change it"><div data-region="sliders"></div><div data-region="effects"></div></aside></div>
    <section class="design-flow" aria-label="What happens" data-region="flow"></section>`;
  for (const box of root.querySelectorAll('[data-region]')) regions[box.dataset.region] = { node: box, key: null };
  root.addEventListener('click', (e) => act(e.target));
  // Shapes in a drawing are not real buttons, so they need the keys spelled out.
  root.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('g[data-do]')) { e.preventDefault(); act(e.target); }
  });
  root.addEventListener('input', (e) => {
    const key = e.target.dataset.key, part = selected(), to = +e.target.value / 100;
    if (!key) return;
    edit((c) => ({ ...c, v: { ...c.v, [part]: { ...c.v[part], [key]: to } } }), [S.i, part, key, wholeType()].join());
    draw();
  });
}

// Show the page. The address can name a level and a part: #design/inside/mito
export function drawDesign(node, view, part) {
  if (root !== node) build(node);
  if (PARTS[part]) { S.view = PARTS[part].view; S.part = part; }
  else S.view = LEVEL[view] && view !== 'body' ? view : 'network';
  S.step = null;
  draw();
}
// The drawings mix their own colours, so they follow a change of theme.
export function themeChanged() { if (root) { for (const r of Object.values(regions)) r.key = null; draw(); } }
