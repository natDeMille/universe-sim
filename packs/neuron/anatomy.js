// The anatomy of a neuron: its types, every part you can change, and the laws
// that carry a change from a part to the whole network. No page code here.
//
// This is a fast summary model for the designer. It is NOT yet joined to
// engine/engine.js: the live simulation still uses packs/neuron/membrane.js.
// Directions follow the textbook; the exact amounts are simplifications.

export const TYPES = {
  pyramidal: {
    t: 'Pyramidal',
    s: 'Excites far away',
    sign: 1,
    out: 5,
    reach: 170,
    cap: 6,
    d: 1,
    myelin: true,
    spiny: true,
    p: [0.02, 0.2, -65, 8],
    drive: 3,
    c: '#4f9bd6',
  },
  basket: {
    t: 'Basket',
    s: 'Calms its neighbours',
    sign: -1,
    out: 6,
    reach: 70,
    cap: 7,
    d: 0.5,
    myelin: false,
    p: [0.1, 0.2, -65, 2],
    drive: 2,
    c: '#e98a4b',
  },
  purkinje: {
    t: 'Purkinje',
    s: 'Gathers a lot, calms one',
    sign: -1,
    out: 1,
    reach: 190,
    cap: 14,
    d: 2,
    myelin: true,
    spiny: true,
    p: [0.1, 0.2, -65, 2],
    drive: 5,
    c: '#a487d8',
  },
  motor: {
    t: 'Motor',
    s: 'Drives a muscle',
    sign: 1,
    out: 0,
    reach: 0,
    cap: 7,
    d: 12,
    myelin: true,
    p: [0.02, 0.2, -65, 8],
    drive: 1.5,
    c: '#5cc9a0',
  },
  sensory: {
    t: 'Sensory',
    s: 'Brings news from the body',
    sign: 1,
    out: 5,
    reach: 150,
    cap: 0,
    d: 8,
    myelin: true,
    p: [0.02, 0.2, -65, 8],
    drive: 11,
    c: '#e3c04a',
  },
};
/* the starting network: type and place of each neuron */
export const START = [
  ['sensory', -285, -70],
  ['sensory', -285, 80],
  ['pyramidal', -185, -130],
  ['pyramidal', -175, 5],
  ['pyramidal', -190, 140],
  ['basket', -105, -60],
  ['pyramidal', -85, 75],
  ['pyramidal', -50, -150],
  ['basket', -20, 155],
  ['pyramidal', 0, -35],
  ['pyramidal', 35, 65],
  ['basket', 65, -115],
  ['pyramidal', 110, 150],
  ['pyramidal', 115, -15],
  ['pyramidal', 165, -140],
  ['basket', 185, 65],
  ['motor', 285, -75],
  ['motor', 285, 85],
];
/* Every part you can select: its name, the view it is drawn in, what it does, an idea no law covers yet,
   and its sliders as [key, label, lowest percent]. */
export const PARTS = {
  dend: {
    name: 'Dendrites',
    view: 'neuron',
    does: 'Branches that gather signals from other neurons.',
    idea: 'How well it learns',
    sliders: [['n', 'Branches', 60]],
  },
  spines: {
    name: 'Spines',
    view: 'neuron',
    does: 'Tiny bumps where most exciting signals arrive.',
    idea: 'How memories are stored',
    sliders: [['n', 'How many', 0]],
  },
  soma: {
    name: 'Cell body',
    view: 'neuron',
    does: 'Holds the nucleus and adds up every signal.',
    idea: 'How much energy it needs',
    sliders: [['size', 'Size', 60]],
  },
  ais: {
    name: 'Initial segment',
    view: 'neuron',
    does: 'The start of the axon, where firing begins.',
    idea: 'How it adapts to a noisy network',
    sliders: [['n', 'Channels packed in', 20]],
  },
  axon: {
    name: 'Axon',
    view: 'neuron',
    does: 'The cable that carries the signal away.',
    idea: 'How it finds its way as it grows',
    sliders: [
      ['len', 'Length', 60],
      ['wide', 'Width', 60],
    ],
  },
  myelin: {
    name: 'Myelin',
    view: 'neuron',
    does: 'Fatty wrapping that speeds the signal up.',
    idea: 'How the glia around it cope',
    sliders: [['wrap', 'Thickness', 0]],
  },
  nodes: {
    name: 'Nodes of Ranvier',
    view: 'neuron',
    does: 'Gaps in the myelin that renew the signal.',
    idea: 'How it recovers after an injury',
    sliders: [['n', 'Channels packed in', 0]],
  },
  ends: {
    name: 'Terminals',
    view: 'neuron',
    does: 'Tips that pass the signal on.',
    idea: 'How new links form',
    sliders: [['n', 'How many', 60]],
  },
  nucleus: {
    name: 'Nucleus',
    view: 'inside',
    does: 'Keeps the genes and copies the ones in use.',
    idea: 'Which genes switch on with activity',
    sliders: [['n', 'Gene activity', 0]],
  },
  pores: {
    name: 'Nuclear pores',
    view: 'inside',
    does: 'Gates that decide what enters and leaves the nucleus.',
    idea: 'What leaks into the nucleus',
    sliders: [['n', 'How open', 0]],
  },
  nucleolus: {
    name: 'Nucleolus',
    view: 'inside',
    does: 'Makes the parts of ribosomes.',
    idea: 'How it reacts to stress',
    sliders: [['n', 'Activity', 0]],
  },
  rer: {
    name: 'Rough ER',
    view: 'inside',
    does: 'Folded sheets, covered in ribosomes, that build proteins.',
    idea: 'What badly folded proteins do',
    sliders: [['n', 'How much', 0]],
  },
  ser: {
    name: 'Smooth ER',
    view: 'inside',
    does: 'Smooth tubes that store calcium and make fats.',
    idea: 'How calcium waves spread',
    sliders: [['n', 'Calcium stored', 0]],
  },
  golgi: {
    name: 'Golgi',
    view: 'inside',
    does: 'Finishes, sorts and ships proteins.',
    idea: 'How dendrites get their own supplies',
    sliders: [['n', 'Activity', 0]],
  },
  mito: {
    name: 'Mitochondria',
    view: 'inside',
    does: 'Turn sugar and oxygen into ATP, the cell’s fuel.',
    idea: 'How much harmful oxygen they make',
    sliders: [['n', 'Activity', 0]],
  },
  lyso: {
    name: 'Lysosomes',
    view: 'inside',
    does: 'Break down worn-out parts.',
    idea: 'How protein clumps build up',
    sliders: [['n', 'Activity', 0]],
  },
  perox: {
    name: 'Peroxisomes',
    view: 'inside',
    does: 'Break down certain fats and harmful peroxide.',
    idea: 'How the myelin gets its fats',
    sliders: [['n', 'Activity', 0]],
  },
  tubes: {
    name: 'Microtubules',
    view: 'inside',
    does: 'Tracks that carry cargo along the axon.',
    idea: 'What tangled tau does',
    sliders: [['n', 'How many', 0]],
  },
  fils: {
    name: 'Neurofilaments',
    view: 'inside',
    does: 'Fibres that hold the axon open and set its width.',
    idea: 'What a pile-up does to the axon',
    sliders: [['n', 'How many', 20]],
  },
  ves: {
    name: 'Vesicles',
    view: 'synapse',
    does: 'Bubbles filled with transmitter.',
    idea: 'How fast it runs out of transmitter',
    sliders: [['n', 'How many', 0]],
  },
  ca: {
    name: 'Ca²⁺ channels',
    view: 'synapse',
    does: 'Let Ca²⁺ in when a signal arrives.',
    idea: 'How toxins block them',
    sliders: [['n', 'How many', 0]],
  },
  snare: {
    name: 'SNARE proteins',
    view: 'synapse',
    does: 'Pull vesicles onto the membrane so they open.',
    idea: 'How Botox cuts them',
    sliders: [['n', 'How many', 0]],
  },
  reup: {
    name: 'Reuptake transporters',
    view: 'synapse',
    does: 'Take used transmitter back in.',
    idea: 'How antidepressants act on them',
    sliders: [['n', 'How many', 20]],
  },
  fluid: {
    name: 'Fluid outside',
    view: 'membrane',
    does: 'The salty water around every neuron.',
    idea: 'How astrocytes soak up the extra K⁺',
    sliders: [['k', 'K⁺ in it', 60]],
  },
  fat: {
    name: 'Lipid bilayer',
    view: 'membrane',
    does: 'The oily wall that keeps ions apart.',
    idea: 'How cholesterol changes it',
    sliders: [['n', 'Thickness', 60]],
  },
  na: {
    name: 'Na⁺ channels',
    view: 'membrane',
    does: 'Let Na⁺ rush in to start a spike.',
    idea: 'How numbing drugs block them',
    sliders: [['n', 'How many', 20]],
  },
  k: {
    name: 'K⁺ channels',
    view: 'membrane',
    does: 'Let K⁺ out to end a spike.',
    idea: 'How a longer spike changes release',
    sliders: [['n', 'How many', 20]],
  },
  leak: {
    name: 'Leak channels',
    view: 'membrane',
    does: 'Always let a little K⁺ out.',
    idea: 'How anaesthetics act on them',
    sliders: [['n', 'How many', 40]],
  },
  pump: {
    name: 'Na⁺/K⁺ pump',
    view: 'membrane',
    does: 'Pushes 3 Na⁺ out and 2 K⁺ in, using ATP.',
    idea: 'How firing tires it out',
    sliders: [['n', 'How many', 10]],
  },
  rec: {
    name: 'Receptors',
    view: 'membrane',
    does: 'Open when transmitter lands on them.',
    idea: 'How they get used to a drug',
    sliders: [['n', 'How many', 0]],
  },
  anchor: {
    name: 'Receptor anchors',
    view: 'membrane',
    does: 'Scaffolding that holds receptors in place.',
    idea: 'How learning adds more of them',
    sliders: [['n', 'How many', 0]],
  },
};
export const PK = Object.keys(PARTS);
export const plain = () => {
  const o = {};
  PK.forEach((k) => {
    o[k] = {};
    PARTS[k].sliders.forEach((s) => {
      o[k][s[0]] = 1;
    });
  });
  return o;
};
/* plenty: 1 when typical; having less hurts more and more, having more helps less and less (small k = there is usually enough) */
export const plenty = (x, k) => (x * (1 + k)) / (x + k);
/* THE LAWS. One entry per quantity inside a neuron, worked out in this order. Nothing in ui/ computes biology.
   from    what it depends on; a name starting with a dot is a part's slider, the rest are quantities above it
   kind    'law' (textbook), 'rule' (a simplification of ours) or 'sim' (read off the running network)
   notice  the smallest change worth showing
   enough  what to say when a change stops here
   how     (quantities so far, the neuron's parts, its type) => the new value */
export const LAWS = {
  mrna: {
    name: 'Gene copies sent out',
    level: 'inside',
    part: 'nucleus',
    from: ['.nucleus', '.pores'],
    kind: 'rule',
    takes: 'days',
    words:
      'Genes are copied in the nucleus and leave through its pores. Blocked pores trap them; leaky pores mix up what should stay apart.',
    notice: 0.05,
    how: (q, v) => v.nucleus.n * (v.pores.n < 1 ? plenty(v.pores.n, 0.3) : 1 - 0.35 * (v.pores.n - 1)),
  },
  worn: {
    name: 'Clean-up of worn parts',
    level: 'inside',
    part: 'lyso',
    from: ['.lyso'],
    kind: 'rule',
    takes: 'days',
    words: 'Lysosomes break down worn-out parts, including old mitochondria.',
    notice: 0.05,
    how: (q, v) => plenty(v.lyso.n, 0.35),
  },
  atp: {
    name: 'Energy supply',
    level: 'inside',
    part: 'mito',
    from: ['.mito', 'worn', '.pump'],
    kind: 'rule',
    takes: 'seconds',
    words: 'Mitochondria make ATP. The pumps are among the biggest users.',
    notice: 0.05,
    how: (q, v) => (v.mito.n * (0.4 + 0.6 * q.worn)) / (0.6 + 0.4 * v.pump.n),
  },
  prot: {
    name: 'New proteins',
    level: 'inside',
    part: 'rer',
    from: ['mrna', '.nucleolus', '.rer', 'atp'],
    kind: 'rule',
    takes: 'days',
    words: 'Ribosomes, made in the nucleolus, build membrane proteins on the rough ER from gene copies.',
    notice: 0.05,
    how: (q, v) =>
      plenty(q.mrna, 0.8) * plenty(v.nucleolus.n, 0.5) * plenty(v.rer.n, 0.6) * plenty(q.atp, 0.08),
  },
  surf: {
    name: 'New channels and receptors',
    level: 'membrane',
    part: 'na',
    from: ['prot', '.golgi'],
    kind: 'rule',
    takes: 'days',
    words: 'The Golgi finishes new proteins and ships them to the surface, where they replace old ones.',
    notice: 0.05,
    how: (q, v) => q.prot * plenty(v.golgi.n, 0.4),
  },
  haul: {
    name: 'Deliveries to the terminals',
    level: 'inside',
    part: 'tubes',
    from: ['surf', '.tubes', 'atp'],
    kind: 'rule',
    takes: 'days',
    words: 'Motor proteins carry supplies along the microtubules, using ATP.',
    notice: 0.08,
    how: (q, v) => q.surf * plenty(v.tubes.n, 0.4) * plenty(q.atp, 0.08),
  },
  work: {
    name: 'Pumping',
    level: 'membrane',
    part: 'pump',
    from: ['.pump', 'atp', 'surf'],
    kind: 'law',
    takes: 'seconds',
    words:
      'The pump burns ATP to push Na⁺ out and K⁺ in, so it can never do more work than the energy allows.',
    notice: 0.1,
    enough: 'The pumps already have all the energy they can use.',
    how: (q, v) => v.pump.n * q.surf * Math.min(plenty(q.atp, 0.2), 1.25 * q.atp),
  },
  rest: {
    name: 'Resting voltage',
    level: 'membrane',
    part: 'leak',
    from: ['work', '.leak', '.fluid'],
    kind: 'law',
    takes: 'minutes',
    words: 'The Goldman equation: voltage follows from the ions on each side and how easily they leak.',
    notice: 2,
    how: (q, v) => {
      const P = Math.max(0.03, q.work),
        ki = Math.min(150, 140 * Math.sqrt(P)),
        nai = Math.min(120, 12 / P),
        p = 0.04 / v.leak.n;
      return 61.5 * Math.log10((4 * v.fluid.k + p * 145) / (ki + p * nai));
    },
  },
  ready: {
    name: 'Na⁺ channels ready to open',
    level: 'membrane',
    part: 'na',
    from: ['rest'],
    kind: 'law',
    takes: 'seconds',
    words: 'Na⁺ channels jam shut when the resting voltage stays too high.',
    notice: 0.08,
    how: (q) => 1 / (1 + Math.exp((q.rest + 54) / 4)) / 0.9864,
  },
  ease: {
    name: 'How easily it fires',
    level: 'neuron',
    part: 'ais',
    from: ['rest', 'ready', '.na', '.k', '.ais', '.fat', '.soma', 'surf'],
    kind: 'rule',
    takes: 'instant',
    words:
      'Firing starts where the axon begins. More Na⁺ channels and a voltage near the threshold make it easier; a bigger cell or more K⁺ channels make it harder.',
    notice: 0.05,
    how: (q, v) =>
      Math.max(
        0,
        1 +
          (7 * (v.na.n * q.surf * q.ready - 1) -
            4 * (v.k.n * q.surf - 1) +
            5 * (v.ais.n * q.ready - 1) +
            0.45 * (q.rest - REST) -
            3 * (v.soma.size ** 1.3 / v.fat.n - 1)) /
            12,
      ) * Math.min(1, q.ready / 0.5),
  },
  hear: {
    name: 'How strongly it hears others',
    level: 'membrane',
    part: 'rec',
    from: ['.rec', '.anchor', '.spines', 'surf', '.soma'],
    kind: 'law',
    takes: 'instant',
    words: 'Each receptor that opens lets in a little current, and a bigger cell needs more of it.',
    notice: 0.05,
    how: (q, v, T) =>
      (v.rec.n * q.surf * plenty(v.anchor.n, 0.5) * (T.spiny ? 0.3 + 0.7 * v.spines.n : 1)) /
      (v.soma.size ** 1.3 / v.fat.n),
  },
  wide: {
    name: 'Axon width',
    level: 'neuron',
    part: 'axon',
    from: ['.axon', '.fils'],
    kind: 'law',
    takes: 'days',
    words: 'Neurofilaments fill the axon and set how wide it grows.',
    notice: 0.05,
    how: (q, v) => v.axon.wide * Math.sqrt(v.fils.n),
  },
  speed: {
    name: 'Signal speed',
    level: 'neuron',
    part: 'axon',
    from: ['wide', '.myelin', '.nodes'],
    kind: 'law',
    takes: 'instant',
    words: 'Wide axons are faster, and myelin lets the signal jump from node to node.',
    notice: 0.05,
    how: (q, v, T) => {
      const d = T.d * q.wide,
        bare = Math.sqrt(d);
      return T.myelin
        ? bare + Math.max(0, 6 * d - bare) * Math.min(1.15, Math.sqrt(v.myelin.wrap)) * plenty(v.nodes.n, 0.3)
        : bare;
    },
  },
  pass: {
    name: 'Signals that get through',
    level: 'neuron',
    part: 'nodes',
    from: ['.myelin', '.nodes', 'ready'],
    kind: 'rule',
    takes: 'instant',
    words: 'Without myelin, or without channels at its nodes, some signals die on the way.',
    notice: 0.05,
    enough: 'Enough channels are left for every signal to get through.',
    how: (q, v, T) =>
      T.myelin
        ? (0.35 + 0.65 * Math.min(1, v.myelin.wrap / 0.5)) *
          (0.1 + 0.9 * Math.min(1, (v.nodes.n * q.ready) / 0.5))
        : 1,
  },
  store: {
    name: 'Calcium near the vesicles',
    level: 'synapse',
    part: 'ca',
    from: ['.ca', '.ser', 'haul'],
    kind: 'rule',
    takes: 'instant',
    words: 'Ca²⁺ rushes in when a signal arrives. When the smooth ER runs low on calcium, less gets in.',
    notice: 0.08,
    how: (q, v) => v.ca.n * plenty(q.haul, 0.5) * (0.45 + 0.55 * plenty(v.ser.n, 0.4)),
  },
  release: {
    name: 'Transmitter released',
    level: 'synapse',
    part: 'ves',
    from: ['store', '.ves', '.snare', 'haul'],
    kind: 'law',
    takes: 'instant',
    words: 'Release climbs steeply with calcium, because several Ca²⁺ ions must bind at once.',
    notice: 0.08,
    how: (q, v) => plenty(q.store ** 3, 2) * plenty(v.ves.n * q.haul, 0.6) * plenty(v.snare.n, 0.4),
  },
  stay: {
    name: 'How long transmitter stays',
    level: 'synapse',
    part: 'reup',
    from: ['.reup', 'haul'],
    kind: 'law',
    takes: 'instant',
    words: 'Reuptake transporters clear transmitter away. Fewer of them, longer signal.',
    notice: 0.05,
    how: (q, v) => 1 / Math.max(0.1, plenty(v.reup.n * plenty(q.haul, 0.5), 1)),
  },
  send: {
    name: 'Signal to the next neuron',
    level: 'synapse',
    part: 'ves',
    from: ['release', 'stay', 'pass'],
    kind: 'law',
    takes: 'instant',
    words: 'How much is released, how long it stays, and how many signals arrive.',
    notice: 0.08,
    how: (q) => q.release * q.stay * q.pass,
  },
};
export const LK = Object.keys(LAWS);
let REST = -71;
const slowOff = (k, late) => !late && LAWS[k].takes === 'days';
export const body = (c, late) => {
  const q = {},
    T = TYPES[c.type],
    n = plain();
  LK.forEach((k) => {
    const v = k === 'wide' && !late ? Object.assign({}, c.v, { fils: n.fils }) : c.v;
    q[k] = k !== 'wide' && slowOff(k, late) ? 1 : LAWS[k].how(q, v, T);
  });
  return q;
};
REST = LAWS.rest.how({ work: 1 }, plain());
/* who connects to whom follows from each neuron's type and shape */
export const wire = (cells) => {
  const L = [],
    got = cells.map(() => 0),
    cap = cells.map((c) => Math.round(TYPES[c.type].cap * Math.max(1, c.v.dend.n))),
    far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const join = (i, j) => {
    if (i !== j && got[j] < cap[j] && !L.some((l) => l[0] === i && l[1] === j)) {
      L.push([i, j]);
      got[j]++;
      return true;
    }
    return false;
  };
  cells.forEach((c, i) => {
    const T = TYPES[c.type];
    let left = Math.round(T.out * c.v.ends.n);
    const want = T.reach * c.v.axon.len;
    cells
      .map((b, j) => [Math.abs(far(c, b) - want), j])
      .sort((a, b) => a[0] - b[0])
      .forEach((q) => {
        if (left > 0 && join(i, q[1])) left--;
      });
  });
  cells.forEach((c, j) => {
    let more = c.type === 'purkinje' ? cap[j] : Math.round(TYPES[c.type].cap * (c.v.dend.n - 1));
    cells
      .map((b, i) => [far(c, b), i])
      .sort((a, b) => a[0] - b[0])
      .forEach((q) => {
        const T = TYPES[cells[q[1]].type];
        if (more > 0 && T.sign > 0 && T.out && join(q[1], j)) more--;
      });
  });
  cells.forEach((c, j) => {
    if (c.v.dend.n >= 1) return;
    const inn = L.filter((l) => l[1] === j).sort((a, b) => far(cells[a[0]], c) - far(cells[b[0]], c));
    inn.slice(Math.round(inn.length * c.v.dend.n)).forEach((l) => L.splice(L.indexOf(l), 1));
  });
  return L;
};

/* the group: each neuron follows Izhikevich's simple spiking model. RUNS repeats it with different random nudges, so chance can be told from effect */
const MS = 2000;
export const RUNS = 8;
export const once = (cells, Q, L, run) => {
  const n = cells.length,
    V = new Float64Array(n).fill(-65),
    U = new Float64Array(n).fill(-13),
    syn = new Float64Array(n),
    cnt = new Array(n).fill(0),
    slots = 64,
    due = new Float64Array(slots * n),
    spikes = cells.map(() => []),
    trace = cells.map(() => []);
  const T = cells.map((c) => TYPES[c.type]),
    outs = cells.map(() => []);
  L.forEach((l) => outs[l[0]].push(l[1]));
  const wait = cells.map((c, i) =>
    Math.max(1, Math.min(60, Math.round(1 + (12 * c.v.axon.len) / Q[i].speed))),
  );
  const base = cells.map((c, i) => T[i].drive / (c.v.soma.size ** 1.3 / c.v.fat.n) + 12 * (Q[i].ease - 1)),
    stuck = Q.map((q) => q.ready < 0.35 || q.ease <= 0),
    w = cells.map((c, i) => T[i].sign * 7 * Q[i].send * (T[i].sign < 0 ? 1.8 : 1));
  let seed = 7 + run * 7919;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let t = 0; t < MS; t++) {
    const s = (t % slots) * n;
    for (let i = 0; i < n; i++) {
      syn[i] += due[s + i];
      due[s + i] = 0;
      const P = T[i].p,
        I = base[i] + (rnd() + rnd() - 1) * 6 + syn[i] * Q[i].hear;
      syn[i] *= 0.82;
      let v = V[i],
        u = U[i];
      if (stuck[i]) {
        if (!run) trace[i].push(Q[i].rest);
        continue;
      }
      v += 0.5 * (0.04 * v * v + 5 * v + 140 - u + I);
      v += 0.5 * (0.04 * v * v + 5 * v + 140 - u + I);
      if (v < -90) v = -90;
      u += P[0] * (P[1] * v - u);
      if (v >= 30) {
        if (!run) {
          trace[i].push(30);
          spikes[i].push(t);
        }
        cnt[i]++;
        v = P[2];
        u += P[3];
        const at = ((t + wait[i]) % slots) * n;
        for (const j of outs[i]) due[at + j] += w[i];
      } else if (!run) trace[i].push(v);
      V[i] = v;
      U[i] = u;
    }
  }
  const rate = cnt.map((c) => (c / MS) * 1000),
    m = cells.map((c, i) => (c.type === 'motor' ? rate[i] * Q[i].send : -1)).filter((x) => x >= 0);
  return {
    rate,
    spikes,
    trace,
    net: rate.reduce((a, b) => a + b, 0) / n,
    muscle: m.length ? m.reduce((a, b) => a + b, 0) / m.length : 0,
    motors: m.length,
  };
};
const avg = (l) => l.reduce((a, b) => a + b, 0) / l.length;
export const simulate = (cells, late) => {
  const Q = cells.map((c) => body(c, late)),
    L = wire(cells),
    runs = Array.from({ length: RUNS }, (_, r) => once(cells, Q, L, r));
  return {
    Q,
    L,
    runs,
    spikes: runs[0].spikes,
    trace: runs[0].trace,
    motors: runs[0].motors,
    rate: cells.map((_, i) => avg(runs.map((r) => r.rate[i]))),
    net: avg(runs.map((r) => r.net)),
    muscle: avg(runs.map((r) => r.muscle)),
  };
};
/* a change in firing only counts when it is bigger than the spread between repeat runs, and big enough to matter */
export const clear = (now, was, pick, tol) => {
  const a = now.runs.map(pick),
    b = was.runs.map(pick),
    d = a.map((x, i) => x - b[i]),
    m = avg(d),
    se = Math.sqrt(avg(d.map((x) => (x - m) ** 2)) / (RUNS - 1)),
    from = avg(b);
  return Math.abs(m) > 3.5 * se + 1e-9 && Math.abs(m) > tol * Math.max(from, 0.5);
};

/* The same idea above the single neuron. */
export const GROUP = {
  sign: {
    name: 'What it tells others',
    level: 'synapse',
    part: 'ves',
    from: ['.type'],
    kind: 'law',
    takes: 'instant',
    words: 'Some neurons excite the next one, others calm it. It depends on the transmitter they make.',
    notice: 0,
  },
  links: {
    name: 'Who it connects to',
    level: 'network',
    part: null,
    from: ['.dend', '.ends', '.axon', '.type'],
    kind: 'rule',
    takes: 'instant',
    words: 'Its shape and type decide which neurons it can reach and hear.',
    notice: 0,
  },
  fire: {
    name: 'Its firing',
    level: 'neuron',
    part: 'soma',
    from: ['ease', 'hear', 'links', '.type'],
    kind: 'sim',
    takes: 'instant',
    words: 'Izhikevich’s model: a neuron fires when enough signals push it past its threshold.',
    notice: 0.1,
  },
  net: {
    name: 'Network activity',
    level: 'network',
    part: null,
    from: ['fire', 'send', 'links', 'sign', 'ease', 'hear', 'speed'],
    kind: 'sim',
    takes: 'instant',
    words: 'All 18 neurons run together, so a change can spread and come back.',
    notice: 0.05,
  },
  muscle: {
    name: 'Muscle signal',
    level: 'body',
    part: null,
    from: ['net', 'fire', 'send', 'links', 'sign'],
    kind: 'sim',
    takes: 'instant',
    words: 'How often the motor neurons fire, and how much transmitter they release.',
    notice: 0.1,
  },
};
export const ALL = Object.assign({}, LAWS, GROUP);
export const AK = Object.keys(ALL);
/* what really changed for neuron i between two worlds */
export const changed = (now, was, i, a, b) => {
  const q = now.Q[i],
    p = was.Q[i],
    out = {};
  LK.forEach((k) => {
    const d = k === 'rest' ? Math.abs(q[k] - p[k]) : Math.abs(q[k] / Math.max(p[k], 1e-6) - 1);
    if (d > LAWS[k].notice) out[k] = true;
  });
  const mine = (w) =>
    w.L.filter((l) => l[0] === i || l[1] === i)
      .map((l) => l.join())
      .sort()
      .join(';');
  if (mine(now) !== mine(was)) out.links = true;
  if (TYPES[a[i].type].sign !== TYPES[b[i].type].sign) out.sign = true;
  if (clear(now, was, (r) => r.rate[i], 0.1)) out.fire = true;
  if (clear(now, was, (r) => r.net, 0.05)) out.net = true;
  if (clear(now, was, (r) => r.muscle, 0.1)) out.muscle = true;
  return out;
};
/* follow one cause: walk from the part through the laws, keep only real changes, and return the strongest route to the furthest one */
export const route = (part, now, was, i, a, b, late) => {
  const C = changed(now, was, i, a, b),
    q = now.Q[i],
    p = was.Q[i],
    T = TYPES[a[i].type],
    v = a[i].v,
    old = b[i].v,
    best = {},
    from = '.' + part,
    here = { [from]: true };
  const pull = (k, d) => {
    if (LAWS[k]) {
      const f = LAWS[k].how;
      return d[0] === '.'
        ? Math.abs(f(q, Object.assign({}, v, { [d.slice(1)]: old[d.slice(1)] }), T) - f(q, v, T))
        : Math.abs(f(Object.assign({}, q, { [d]: p[d] }), v, T) - f(q, v, T));
    }
    if (d === '.type') return 0.01;
    if (d[0] === '.') return 9;
    if (d === 'sign') return 6 * fits(k, d);
    if (d === 'net') return 7 * fits(k, d);
    if (d === 'links') return 0.3;
    return (
      Math.abs(
        Math.log(
          d === 'fire' ? (now.rate[i] + 1) / (was.rate[i] + 1) : Math.max(q[d], 0.01) / Math.max(p[d], 0.01),
        ),
      ) *
      (d === 'speed' ? 0.1 : d === 'ease' ? 1.1 : d === 'fire' ? 2 : 1) *
      (k === 'net' && (d === 'ease' || d === 'hear') ? 0.5 : 1) *
      fits(k, d)
    );
  };
  /* a cause has to push the same way as its effect, otherwise it is not the reason */
  const dir = (x, y) => Math.sign(x - y),
    says = T.sign,
    fits = (k, d) => {
      const gn = dir(now.net, was.net),
        gm = dir(now.muscle, was.muscle),
        fr = dir(now.rate[i], was.rate[i]);
      if (d === 'sign') return (k === 'net' ? gn : gm) === says ? 1 : 0.02;
      if (k === 'muscle' && d === 'net') return gn === gm ? 1 : 0.05;
      if (k === 'net' && d === 'fire' && fr === gn) return 1;
      const up = d === 'fire' ? dir(now.rate[i], was.rate[i]) : dir(q[d], p[d]),
        got =
          k === 'fire'
            ? dir(now.rate[i], was.rate[i])
            : k === 'net'
              ? dir(now.net, was.net) * says
              : dir(now.muscle, was.muscle) * says;
      return up === got || d === 'speed' ? 1 : 0.05;
    };
  const order = LK.concat(['sign', 'links', 'fire', 'net', 'muscle']);
  order.forEach((k) => {
    if (!C[k]) return;
    const ok = ALL[k].from
      .filter((d) => here[d])
      .map((d) => [pull(k, d) + (LAWS[k] && d[0] !== '.' ? 1e-5 : 0), d])
      .filter((x) => x[0] > 1e-7)
      .sort((x, y) => y[0] - x[0]);
    if (ok.length) {
      best[k] = ok[0][1];
      here[k] = true;
    }
  });
  const got = order.filter((k) => best[k]),
    end = got[got.length - 1],
    path = [];
  for (let k = end; k && k !== from; k = best[k]) path.unshift(k);
  const tail = end || from,
    next =
      end === 'muscle'
        ? null
        : ['fire', 'net', 'muscle', 'work']
            .concat(order)
            .find((k) => !here[k] && ALL[k].from.includes(tail) && !(k === 'fire' && tail === 'send')) ||
          null;
  return {
    path,
    next,
    also: got.filter((k) => !path.includes(k)),
    still: order.length - got.length,
    late: !late && next && LAWS[next] && LAWS[next].takes === 'days',
  };
};

/* A fresh network, every part typical. */
export const fresh = () => START.map(([type, x, y]) => ({ type, x, y, v: plain() }));
