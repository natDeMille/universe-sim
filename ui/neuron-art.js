// The pictures of a neuron at each level, as plain shapes. Each part is
// [part, surface, colour, shapes]; a shape is [path, tone or colour, line width].
// Change a number here and only the drawing changes.

import { TYPES, body } from '../packs/neuron/anatomy.js';

export const mix = (c, k) =>
  '#' +
  [1, 3, 5]
    .map((i) => {
      const v = parseInt(c.slice(i, i + 2), 16),
        t = k < 0 ? 0 : 255;
      return Math.round(v + (t - v) * Math.abs(k))
        .toString(16)
        .padStart(2, '0');
    })
    .join('');
export const span = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export const oval = (x, y, a, b) =>
  'M' +
  (x + a) +
  ' ' +
  y +
  'A' +
  a +
  ' ' +
  b +
  ' 0 1 1 ' +
  (x - a) +
  ' ' +
  y +
  'A' +
  a +
  ' ' +
  b +
  ' 0 1 1 ' +
  (x + a) +
  ' ' +
  y;
const tube = (x, y, w, h) => {
  const q = Math.min(w, h) / 2;
  return (
    'M' +
    (x + q) +
    ' ' +
    y +
    'H' +
    (x + w - q) +
    'A' +
    q +
    ' ' +
    q +
    ' 0 0 1 ' +
    (x + w) +
    ' ' +
    (y + q) +
    'V' +
    (y + h - q) +
    'A' +
    q +
    ' ' +
    q +
    ' 0 0 1 ' +
    (x + w - q) +
    ' ' +
    (y + h) +
    'H' +
    (x + q) +
    'A' +
    q +
    ' ' +
    q +
    ' 0 0 1 ' +
    x +
    ' ' +
    (y + h - q) +
    'V' +
    (y + q) +
    'A' +
    q +
    ' ' +
    q +
    ' 0 0 1 ' +
    (x + q) +
    ' ' +
    y +
    'Z'
  );
};
export const GLYPH = {
  pyramidal: 'M0-11L11 9H-11Z',
  basket: oval(0, 0, 10, 10),
  purkinje: 'M0 11C-4 4-12 0-11-8C-5-12 5-12 11-8C12 0 4 4 0 11Z',
  motor: 'M-5-10H5L11 0L5 10H-5L-11 0Z',
  sensory: 'M0-12L11 0L0 12L-11 0Z',
};
/* branches grown the same way every time, so a slider changes the tree instead of reshuffling it */
const grower = (seed) => {
  const by = {};
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const tips = [],
    twigs = [];
  const go = (x, y, a, len, w, depth, spread, n) => {
    const b = a + (rnd() - 0.5) * 0.35,
      x2 = x + Math.cos(b) * len,
      y2 = y + Math.sin(b) * len,
      k = (rnd() - 0.5) * len * 0.25,
      key = Math.max(1.6, w).toFixed(1);
    by[key] =
      (by[key] || '') +
      'M' +
      x.toFixed(1) +
      ' ' +
      y.toFixed(1) +
      'Q' +
      ((x + x2) / 2 - Math.sin(b) * k).toFixed(1) +
      ' ' +
      ((y + y2) / 2 + Math.cos(b) * k).toFixed(1) +
      ' ' +
      x2.toFixed(1) +
      ' ' +
      y2.toFixed(1);
    if (depth < 3) twigs.push([(x + x2) / 2, (y + y2) / 2, b, w], [x2, y2, b, w]);
    if (depth < 1) {
      tips.push([x2, y2]);
      return;
    }
    const r1 = rnd(),
      r2 = rnd(),
      kids = [-1, 1];
    if (n > 1 && r1 < (n - 1) * 1.6) kids.push(0);
    if (n < 1 && r2 < (1 - n) * 1.5) kids.pop();
    kids.forEach((s) =>
      go(x2, y2, b + s * spread * (0.7 + rnd() * 0.5), len * 0.78, w * 0.68, depth - 1, spread, n),
    );
  };
  return { go, tips, twigs, shapes: (tone) => Object.keys(by).map((w) => [by[w], tone || 0, +w]) };
};
/* each type's picture: where the cell body sits, how its dendrites leave, and where the axon runs */
const FORM = {
  pyramidal: {
    at: [-170, 40],
    dend: [
      [-90, 78, 15, 4, 0.5],
      [150, 40, 8, 3, 0.5],
      [95, 38, 8, 3, 0.5],
      [200, 38, 7, 3, 0.45],
    ],
    end: [150, 105],
    bend: [-20, 130],
    segs: 4,
    fan: [0.1, 42, 2, 0.5],
    ax: 7,
    body: 'M0-44C8-34 34 18 36 26C34 38-34 38-36 26C-34 18-8-34 0-44Z',
  },
  basket: {
    at: [-130, 0],
    dend: [
      [-70, 44, 9, 3, 0.55],
      [-140, 44, 9, 3, 0.55],
      [180, 44, 9, 3, 0.5],
      [120, 44, 9, 3, 0.55],
      [60, 40, 8, 3, 0.5],
    ],
    end: [20, 0],
    bend: [-50, 24],
    segs: 0,
    fan: [0, 56, 4, 0.6],
    ax: 5,
    body: oval(0, 0, 32, 30),
  },
  purkinje: {
    at: [-90, 120],
    dend: [[-96, 54, 17, 6, 0.42]],
    end: [180, 160],
    bend: [30, 205],
    segs: 4,
    fan: [-0.2, 34, 1, 0.5],
    ax: 7,
    body: 'M0-46C8-34 30-14 30 8C30 28 16 38 0 38C-16 38-30 28-30 8C-30-14-8-34 0-46Z',
  },
  motor: {
    at: [-215, 0],
    dend: [
      [-60, 46, 11, 3, 0.5],
      [-120, 50, 11, 3, 0.5],
      [180, 44, 10, 3, 0.5],
      [120, 50, 11, 3, 0.5],
      [60, 46, 11, 3, 0.5],
    ],
    end: [200, 20],
    bend: [0, -24],
    segs: 5,
    fan: [0.05, 46, 2, 0.55],
    ax: 10,
    body: 'M-44-6C-34-16-32-40-18-42C-4-38 12-46 24-38C34-30 34-16 48-4C40 12 36 30 22 40C6 36-10 46-24 38C-36 28-36 8-44-6Z',
  },
  sensory: {
    at: [-60, -70],
    dend: [[180, 42, 8, 4, 0.42]],
    dendAt: [-200, 62],
    end: [200, 62],
    bend: [0, 62],
    segs: 5,
    fan: [0, 40, 2, 0.5],
    ax: 8,
    body: oval(0, 0, 40, 36),
    stem: true,
  },
};
const bez = (a, c, e, t) => [
  (1 - t) * (1 - t) * a[0] + 2 * t * (1 - t) * c[0] + t * t * e[0],
  (1 - t) * (1 - t) * a[1] + 2 * t * (1 - t) * c[1] + t * t * e[1],
];
const line = (pts) => 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
const scaleD = (d, k, x, y) => {
  let i = 0;
  return d.replace(/([A-Za-z])|(-?\d*\.?\d+)/g, (m, c) =>
    c ? ((i = 0), ' ' + c) : ' ' + (+m * k + (i++ % 2 ? y : x)).toFixed(1),
  );
};
const drawCell = (type, v) => {
  const F = FORM[type],
    c = TYPES[type].c,
    [X, Y] = F.at,
    z = v.soma.size < 1 ? 0.5 + 0.5 * v.soma.size : 0.65 + 0.35 * v.soma.size,
    S0 = F.stem ? F.dendAt : F.at,
    stretch = v.axon.len < 1 ? v.axon.len : 1 + 0.25 * (v.axon.len - 1);
  const E = [S0[0] + (F.end[0] - S0[0]) * stretch, F.end[1]],
    C = [S0[0] + (F.bend[0] - S0[0]) * stretch, F.bend[1]],
    at = (t) => bez(S0, C, E, t),
    aw = F.ax * v.axon.wide * Math.sqrt(v.fils.n);
  const g = grower(11);
  F.dend.forEach((q) =>
    g.go(
      F.stem ? S0[0] : X + Math.cos((q[0] * Math.PI) / 180) * 20 * z,
      F.stem ? S0[1] : Y + Math.sin((q[0] * Math.PI) / 180) * 20 * z,
      (q[0] * Math.PI) / 180,
      q[1],
      q[2],
      q[3],
      q[4],
      v.dend.n,
    ),
  );
  const h = grower(5);
  h.go(E[0], E[1], F.fan[0], F.fan[1], aw * 0.8, F.fan[2], F.fan[3], v.ends.n);
  const b = 5.5 + 2 * v.ves.n,
    axon = [[line(span(25, (i) => at(i / 24))), -0.08, aw]];
  if (F.stem)
    axon.push(['M' + X + ' ' + Y + 'C' + X + ' 0 ' + (X + 6) + ' 30 ' + (X + 16) + ' 60', -0.08, aw]);
  const mw = aw + 4 + 11 * Math.sqrt(v.myelin.wrap),
    gap = (aw + 24) / Math.hypot(E[0] - S0[0], E[1] - S0[1]);
  const my =
    F.segs && v.myelin.wrap > 0.02
      ? [
          [
            span(F.segs, (i) => {
              const a = 0.2 + (0.76 * i) / F.segs,
                e = Math.max(a + 0.01, a + 0.76 / F.segs - gap);
              return line(span(7, (k) => at(a + ((e - a) * k) / 6)));
            }).join(''),
            0,
            mw,
          ],
        ]
      : [];
  const cutAt = span(Math.max(0, F.segs - 1), (i) => {
      const e = 0.2 + (0.76 * (i + 1)) / F.segs;
      return line([at(e - gap * 0.5 - 0.006), at(e - gap * 0.5 + 0.006)]);
    }).join(''),
    nd = F.segs
      ? [[cutAt, 'transparent', 30]].concat(v.nodes.n < 0.04 ? [] : [[cutAt, 0, aw + 3 + 4 * v.nodes.n]])
      : [],
    ai = line(span(6, (i) => at((F.stem ? 0.02 : 0.1) + i * 0.014)));
  const bumps =
    TYPES[type].spiny && v.spines.n > 0.02
      ? g.twigs
          .map((q, i) =>
            (i * 7) % 10 < v.spines.n * 6.6
              ? [1, -1]
                  .map((s) =>
                    oval(
                      +(q[0] - Math.sin(q[2]) * s * (q[3] / 2 + 3)).toFixed(1),
                      +(q[1] + Math.cos(q[2]) * s * (q[3] / 2 + 3)).toFixed(1),
                      2.6,
                      2.6,
                    ),
                  )
                  .join('')
              : '',
          )
          .join('')
      : '';
  const dx = 0,
    body =
      type === 'basket'
        ? oval(X, Y, 32 * z, 30 * z)
        : type === 'sensory'
          ? oval(X, Y, 40 * z, 36 * z)
          : scaleD(F.body, z, X, Y);
  return [
    ['dend', 'smooth', mix(c, 0.12), g.shapes()],
    [
      'spines',
      'smooth',
      mix(c, 0.45),
      bumps
        ? [
            [bumps, 'transparent', 8],
            [bumps, 0],
          ]
        : [],
    ],
    ['axon', 'smooth', mix(c, -0.05), axon],
    ['ends', 'shiny', mix(c, 0.2), h.shapes(-0.15).concat(h.tips.map((p) => [oval(p[0], p[1], b, b), 0]))],
    ['myelin', 'shiny', '#efe6cf', my],
    ['nodes', 'smooth', '#d9608f', nd],
    ['ais', 'smooth', '#d9608f', [[ai, 0, aw + 2 + 3 * v.ais.n]]],
    [
      'soma',
      'smooth',
      c,
      [
        [body, 0],
        [oval(X + dx, Y + 4, 14 * z, 13 * z), mix(c, -0.55)],
        [oval(X + 3, Y + 2, 5 * z, 5 * z), mix(c, -0.8)],
      ],
    ],
  ].filter((p) => p[3].length);
};
const many = (n, x) => (x < 0.04 ? 0 : Math.max(1, Math.round(n * x)));
const arc = (x, y, r, a, b) => {
  const p = (t) => (x + Math.cos(t) * r).toFixed(1) + ' ' + (y + Math.sin(t) * r).toFixed(1);
  return 'M' + p(a) + 'A' + r + ' ' + r + ' 0 0 1 ' + p(b);
};
const bean = (x, y, a, l, w) => {
  const c = Math.cos(a),
    s = Math.sin(a),
    at = (u, k) => (x + u * c - k * s).toFixed(1) + ' ' + (y + u * s + k * c).toFixed(1);
  return [
    ['M' + at(-l, 0) + 'L' + at(l, 0), 0, w],
    [
      'M' +
        at(-l - w * 0.15, -w * 0.2) +
        span(6, (i) => 'L' + at(-l + ((i + 0.5) * l) / 3, (i % 2 ? -1 : 1) * w * 0.24)).join(''),
      0.5,
      2.6,
    ],
  ];
};
const pore = (x, w, y) => [
  [tube(x - w - 6, y, w + 2, 130), 0],
  [tube(x + 4, y, w + 2, 130), 0.06],
  [oval(x, y + 8, w + 4, 11), 0.18],
  [oval(x, y + 7, w * 0.45, 5), '#141821'],
];
/* inside the cell body, cut open */
const drawInside = (c, light) => {
  const v = c.v,
    T = TYPES[c.type].c,
    blob =
      'M-385 10C-385-130-262-216-110-212C40-210 130-150 180-70C215-16 300 12 420 18V96C300 100 225 112 172 152C100 206 0 222-110 220C-270 216-385 150-385 10Z',
    X = -205,
    Y = 4,
    R = 90;
  const nu = [
    [oval(X, Y, R, R), 0],
    ...span(many(5, v.nucleus.n), (i) => {
      const a = i * 1.35 - 0.5,
        x = X + Math.cos(a) * 48,
        y = Y + Math.sin(a) * 50;
      return ['M' + (x - 20).toFixed(0) + ' ' + y.toFixed(0) + 'q7-13 14 0t14 0t14 0', 0.45, 3.5];
    }),
  ];
  const P = span(14, (i) => {
    const a = ((i + 0.5) * Math.PI) / 7;
    return [oval(+(X + Math.cos(a) * R).toFixed(1), +(Y + Math.sin(a) * R).toFixed(1), 9, 9), 0];
  }).concat(
    v.pores.n < 0.04
      ? []
      : span(14, (i) => {
          const a = ((i + 0.5) * Math.PI) / 7,
            h = 1 + 4 * v.pores.n;
          return [
            oval(+(X + Math.cos(a) * R).toFixed(1), +(Y + Math.sin(a) * R).toFixed(1), h, h),
            '#1b1630',
          ];
        }),
  );
  const sheets = span(many(3, v.rer.n), (i) => 110 + i * 17),
    er = sheets
      .map((r) => [arc(X, Y, r, -1.15, 1.15), 0, 8])
      .concat(
        sheets.map((r) => [
          span(13, (i) => {
            const a = -1.1 + i * 0.183;
            return oval(
              +(X + Math.cos(a) * (r + 6)).toFixed(1),
              +(Y + Math.sin(a) * (r + 6)).toFixed(1),
              2.8,
              2.8,
            );
          }).join(''),
          0.65,
        ]),
      );
  const gol = span(many(4, v.golgi.n), (i) => [
    'M' +
      (4 + i * 5) +
      ' ' +
      (-150 + i * 15) +
      'Q' +
      58 +
      ' ' +
      (-116 + i * 15) +
      ' ' +
      (112 - i * 5) +
      ' ' +
      (-150 + i * 15),
    i % 2 ? 0.12 : 0,
    9,
  ]).concat(
    v.golgi.n < 0.04 ? [] : [[oval(-4, -122, 7, 7) + oval(124, -126, 7, 7) + oval(112, -98, 6, 6), 0.25]],
  );
  const se =
    v.ser.n < 0.04
      ? []
      : [
          [
            'M-30 120C0 100 20 140 48 120S90 104 112 124M-10 158C14 138 36 172 62 152S104 140 122 146M8 116C0 134 4 144 10 152M64 118C60 134 64 142 70 148',
            0,
            5 + 5 * v.ser.n,
          ],
        ];
  const spots = [
    [-300, -118, 0.7],
    [62, -44, -0.25],
    [-98, -172, -0.1],
    [-300, 132, -0.7],
    [-112, 176, 0.15],
    [-340, 10, 1.4],
  ];
  const mi = spots.slice(0, many(4, v.mito.n)).reduce((o, s) => o.concat(bean(s[0], s[1], s[2], 17, 27)), []);
  const balls = (l, n, r) => l.slice(0, n).map((p) => [oval(p[0], p[1], r, r), 0]);
  const rows = (n, a, b) => span(n, (i) => (n === 1 ? (a + b) / 2 : a + ((b - a) * i) / (n - 1)));
  const tu = rows(many(4, v.tubes.n), 30, 84).map((y) => [
      'M30 ' +
        (y * 0.9 + 6).toFixed(1) +
        'C150 ' +
        y.toFixed(1) +
        ' 230 ' +
        y.toFixed(1) +
        ' 420 ' +
        y.toFixed(1),
      0,
      5.5,
    ]),
    fi = rows(many(5, v.fils.n), 36, 78);
  return [
    [
      '',
      'smooth',
      T,
      [
        [blob, light ? 0.72 : -0.72],
        [blob, 0, 11],
      ],
    ],
    ['rer', 'smooth', '#4f9bd6', er],
    ['nucleus', 'smooth', '#7c6cc4', nu],
    [
      'nucleolus',
      'smooth',
      '#c05a9a',
      v.nucleolus.n < 0.04 ? [] : [[oval(X - 8, Y + 6, 14 + 11 * v.nucleolus.n, 13 + 10 * v.nucleolus.n), 0]],
    ],
    ['pores', 'smooth', '#cbbff2', P],
    [
      'fils',
      'smooth',
      '#8f9db5',
      fi
        .map((y) => ['M170 ' + y.toFixed(1) + span(9, (i) => 'q14-4 28 0').join(''), 0.15, 2.6])
        .concat([['M170 57H420', 'transparent', 60]]),
    ],
    ['tubes', 'smooth', '#a9b6cc', tu],
    ['ser', 'shiny', '#5cc9a0', se],
    ['golgi', 'shiny', '#e98a4b', gol],
    ['mito', 'smooth', '#dd6b4d', mi],
    [
      'lyso',
      'shiny',
      '#8cbf4f',
      balls(
        [
          [-10, -66],
          [-165, 148],
          [-355, -62],
          [-40, 196],
          [-215, -140],
        ],
        many(3, v.lyso.n),
        13,
      ),
    ],
    [
      'perox',
      'shiny',
      '#d9b84a',
      balls(
        [
          [-26, -96],
          [-240, 166],
          [-250, -160],
          [12, -18],
          [-366, 70],
        ],
        many(3, v.perox.n),
        9,
      ),
    ],
  ].filter((p) => p[3].length);
};
/* one terminal and the next cell */
const drawSynapse = (c, light, muscle) => {
  const v = c.v,
    T = TYPES[c.type].c,
    B =
      'M-150-245C-140-196-152-172-212-134C-296-78-296 30-200 62H100C196 30 196-78 112-134C52-172 40-196 50-245Z';
  const pts = [
    [-120, -84],
    [-60, -96],
    [0, -80],
    [60, -88],
    [-180, -48],
    [-150, -14],
    [-95, -42],
    [-35, -48],
    [25, -38],
    [84, -46],
    [110, 0],
    [-210, -4],
    [-70, 0],
    [-10, -4],
    [50, 2],
    [-110, -116],
    [20, -116],
    [-240, -40],
  ];
  const sites = [-172, -92, -10, 72],
    ves = pts
      .slice(0, many(12, v.ves.n))
      .concat(v.ves.n < 0.04 ? [] : sites.slice(0, many(4, v.ves.n)).map((x) => [x, 32]));
  const S = sites.slice(0, many(3, v.snare.n)),
    C = [-132, -50, 31, -212, 110].slice(0, many(3, v.ca.n)),
    U = [-238, 138, -262, 162].slice(0, many(2, v.reup.n));
  const rel = many(12, Math.min(1.5, body(c, true).send)),
    skin = 'M-360 176C-280 142 180 142 260 176V260H-360Z',
    R = [-150, -50, 50];
  return [
    [
      '',
      'smooth',
      T,
      [
        [B, light ? 0.72 : -0.72],
        [B, 0, 10],
      ],
    ],
    ['tubes', 'smooth', '#a9b6cc', [['M-80-245V-190M-50-245V-196M-20-245V-190', 0, 5.5]]],
    ['mito', 'smooth', '#dd6b4d', bean(-50, -150, 0.1, 20, 28)],
    [
      'ser',
      'shiny',
      '#5cc9a0',
      v.ser.n < 0.04 ? [] : [['M70-100C100-112 104-78 134-82S150-50 148-34', 0, 4 + 5 * v.ser.n]],
    ],
    ['ves', 'shiny', '#e3c04a', ves.map((p) => [oval(p[0], p[1], 13, 13), 0])],
    [
      'snare',
      'smooth',
      '#a487d8',
      S.map((x) => ['M' + (x - 12) + ' 40l-5 7l7 5l-5 7M' + (x + 12) + ' 40l5 7l-7 5l5 7', 0, 5]),
    ],
    [
      'ca',
      'smooth',
      '#d9608f',
      C.map((x) => [
        [tube(x - 14, 40, 12, 44), 0],
        [tube(x + 2, 40, 12, 44), 0.08],
      ]).reduce((a, b) => a.concat(b), []),
    ],
    ['reup', 'shiny', '#4fb3a5', U.map((x, i) => [oval(x, 30 - Math.floor(i / 2) * 44, 15, 21), 0])],
    [
      '',
      'shiny',
      '#e3c04a',
      span(rel, (i) => [oval(-180 + ((i * 67) % 262), 92 + ((i * 17) % 26), 4.5, 4.5), 0]),
    ],
    [
      '@next',
      'smooth',
      muscle ? '#b5524a' : '#7f8aa0',
      [
        [skin, light ? 0.45 : -0.5],
        ['M-360 176C-280 142 180 142 260 176', 0, 9],
      ].concat(
        R.reduce(
          (o, x) =>
            o.concat([
              [tube(x - 15, 126, 13, 52), 0.1],
              [tube(x + 2, 126, 13, 52), 0.18],
            ]),
          [],
        ),
      ),
    ],
  ].filter((p) => p[3].length);
};
const SPOT = { na: -310, k: -190, leak: -78, pump: 35, rec: 160 };
const drawSkin = (v) => {
  const row = (k, f) => {
      const n = k === 'pump' ? many(1, v[k].n) : many(2, v[k].n);
      return [].concat.apply(
        [],
        span(n, (i) => f(SPOT[k] + (i - (n - 1) / 2) * 44)),
      );
    },
    fat = span(33, (i) => -448 + i * 28),
    h = Math.round(26 * (0.5 + 0.5 * v.fat.n)),
    y0 = -h,
    y1 = 18 + h;
  return [
    [
      'fluid',
      'smooth',
      '#5cc9a0',
      [['M-420-240H420V-60H-420Z', 'transparent']].concat(
        span(many(5, v.fluid.k), (i) => [
          oval(-340 + i * 92 - (i > 5 ? 500 : 0), -150 - ((i * 41) % 50), 8, 8),
          0,
        ]),
        span(13, (i) => [oval(-388 + i * 47, -122 - ((i * 37) % 84), 7, 7), '#4f86c6']),
      ),
    ],
    [
      'fat',
      'smooth',
      '#8e7440',
      [
        [
          fat
            .map(
              (x) =>
                'M' +
                (x - 5) +
                ' ' +
                (y0 + 8) +
                'V4M' +
                (x + 5) +
                ' ' +
                (y0 + 8) +
                'V4M' +
                (x - 5) +
                ' ' +
                (y1 - 8) +
                'V14M' +
                (x + 5) +
                ' ' +
                (y1 - 8) +
                'V14',
            )
            .join(''),
          0.35,
          3.5,
        ],
        [fat.map((x) => oval(x, y0, 12, 12)).join(''), 0],
        [fat.map((x) => oval(x, y1, 12, 12)).join(''), -0.12],
      ],
    ],
    ['na', 'smooth', '#4f86c6', row('na', (x) => pore(x, 12, -58))],
    ['k', 'smooth', '#5cc9a0', row('k', (x) => pore(x, 11, -58))],
    ['leak', 'smooth', '#a9b4c4', row('leak', (x) => pore(x, 8, -58))],
    [
      'pump',
      'shiny',
      '#e3b23c',
      row('pump', (x) => [
        [
          'M' +
            (x - 20) +
            '-46C' +
            (x - 16) +
            '-66 ' +
            (x + 16) +
            '-66 ' +
            (x + 20) +
            '-46V50C' +
            (x + 34) +
            ' 72 ' +
            (x + 20) +
            ' 104 ' +
            x +
            ' 102C' +
            (x - 20) +
            ' 104 ' +
            (x - 34) +
            ' 72 ' +
            (x - 20) +
            ' 50Z',
          0,
        ],
        ['M' + x + ' 96V70', '#4a3508', 9],
      ]),
    ],
    [
      'anchor',
      'smooth',
      '#a487d8',
      span(many(3, v.anchor.n), (i) => [
        tube(SPOT.rec - 62 + i * 4, 84 + i * 17, 124 - i * 8, 13),
        i % 2 ? 0.15 : 0,
      ]),
    ],
    [
      'rec',
      'shiny',
      '#d9608f',
      row('rec', (x) => [
        [tube(x - 17, -50, 15, 128), 0],
        [tube(x + 2, -50, 15, 128), 0.06],
        [
          'M' +
            (x - 9) +
            '-46C' +
            (x - 10) +
            '-66 ' +
            (x - 21) +
            '-70 ' +
            (x - 18) +
            '-84M' +
            (x + 9) +
            '-46C' +
            (x + 10) +
            '-66 ' +
            (x + 21) +
            '-70 ' +
            (x + 18) +
            '-84',
          0,
          11,
        ],
      ]),
    ],
    ['', 'shiny', '#5cc9a0', span(13, (i) => [oval(-370 + i * 61, 156 + ((i * 29) % 46), 8, 8), 0])],
  ].filter((p) => p[3].length);
};
export const DRAW = {
  neuron: (c) => drawCell(c.type, c.v),
  inside: drawInside,
  synapse: drawSynapse,
  membrane: (c) => drawSkin(c.v),
};

/* Light on the surfaces: smooth, shiny or bumpy. */
export const LIGHT = `<defs>
<filter id="lk-smooth" filterUnits="userSpaceOnUse" x="-460" y="-340" width="920" height="680" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="8" result="h"></feGaussianBlur><feDiffuseLighting in="h" surfaceScale="9" diffuseConstant="1.15" lighting-color="#ffffff" result="d"><feDistantLight azimuth="240" elevation="55"></feDistantLight></feDiffuseLighting><feComposite in="SourceGraphic" in2="d" operator="arithmetic" k1="1" k2="0.08" k3="0" k4="0" result="c"></feComposite><feComposite in="c" in2="SourceGraphic" operator="in"></feComposite></filter>
<filter id="lk-shiny" filterUnits="userSpaceOnUse" x="-460" y="-340" width="920" height="680" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="8" result="h"></feGaussianBlur><feDiffuseLighting in="h" surfaceScale="9" diffuseConstant="1.15" lighting-color="#ffffff" result="d"><feDistantLight azimuth="240" elevation="55"></feDistantLight></feDiffuseLighting><feComposite in="SourceGraphic" in2="d" operator="arithmetic" k1="1" k2="0.08" k3="0" k4="0" result="c"></feComposite><feSpecularLighting in="h" surfaceScale="9" specularConstant="0.9" specularExponent="38" lighting-color="#ffffff" result="s"><feDistantLight azimuth="240" elevation="42"></feDistantLight></feSpecularLighting><feComposite in="c" in2="s" operator="arithmetic" k1="0" k2="1" k3="0.8" k4="0" result="e"></feComposite><feComposite in="e" in2="SourceGraphic" operator="in"></feComposite></filter>
<filter id="lk-bumpy" filterUnits="userSpaceOnUse" x="-460" y="-340" width="920" height="680" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="8" result="b"></feGaussianBlur><feTurbulence type="fractalNoise" baseFrequency="0.15" numOctaves="2" seed="4" result="n"></feTurbulence><feComposite in="b" in2="n" operator="arithmetic" k1="0.2" k2="0.88" k3="0" k4="0" result="h"></feComposite><feDiffuseLighting in="h" surfaceScale="11" diffuseConstant="1.15" lighting-color="#ffffff" result="d"><feDistantLight azimuth="240" elevation="55"></feDistantLight></feDiffuseLighting><feComposite in="SourceGraphic" in2="d" operator="arithmetic" k1="1" k2="0.08" k3="0" k4="0" result="c"></feComposite><feComposite in="c" in2="SourceGraphic" operator="in"></feComposite></filter>
</defs>`;
