// The first page: choose a universe, open a lesson, or visit the class.
// It draws from data (packs/universes.js, the lessons, ui/sample-class.js)
// and links with #addresses, so the back button works.

import { universes, later } from '../packs/universes.js';
import { sample } from './sample-class.js';

export const make = (tag, props = {}, kids = []) => {
  const { attrs = {}, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...[].concat(kids));
  return node;
};
const svg = (tag, attrs, text) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text) node.textContent = text;
  return node;
};

// The levels shown as rings, outermost first.
const RINGS = [
  ['universe', 'Universe'], ['earth', 'Earth'], ['brain', 'Brain'],
  ['neuron', 'Neuron'], ['membrane', 'Membrane'], ['protein', 'Protein'],
];
const radius = (i) => 96 - i * 15;

// A small picture of the levels, with the ones that matter drawn thick.
export function rings(thick) {
  const marked = [].concat(thick || []);
  const box = svg('svg', { viewBox: '0 0 200 200', 'aria-hidden': 'true', class: 'rings' });
  RINGS.forEach(([name], i) => box.append(svg('circle', {
    cx: 100, cy: 100, r: radius(i), class: 'ring-' + i + (marked.includes(name) ? ' changed' : ''),
  })));
  box.append(svg('circle', { cx: 100, cy: 100, r: 5, class: 'core' }));
  return box;
}

export function drawExplore(root) {
  const [ours, ...others] = universes;
  root.replaceChildren(
    make('h1', { textContent: 'Explore universes' }),
    make('section', { className: 'ours', attrs: { 'aria-labelledby': 'ours-title' } }, [
      rings(null),
      make('div', { className: 'say' }, [
        make('h2', { id: 'ours-title', textContent: ours.title }),
        make('p', { textContent: ours.line }),
        make('div', { className: 'ways' }, [
          make('a', { className: 'pill see', href: '#u/' + ours.id, textContent: 'Enter' }),
          make('a', { className: 'pill learn', href: '#lessons', textContent: 'Lessons' }),
          make('a', { className: 'pill make', href: '#design', textContent: 'Design a neuron' }),
        ]),
        make('div', { className: 'ways' }, [
          make('a', { className: 'class-link', href: '#class', textContent: sample.name + ', your sample class' }),
          make('a', { className: 'browse-link', href: '#browse', textContent: 'Browse lessons and packages' }),
        ]),
      ]),
    ]),
    make('h2', { className: 'what-if', textContent: 'What if…' }),
    make('ul', { className: 'cards' }, others.map((u) => make('li', {},
      make('a', { className: 'universe', href: '#u/' + u.id }, [
        rings(u.changes),
        make('span', { className: 'say' }, [
          make('span', { className: 'title', textContent: u.title }),
          make('span', { textContent: u.line }),
          make('span', { className: 'go', textContent: 'Enter →' }),
        ]),
      ])))),
    make('p', { className: 'later', textContent: 'Coming later: ' + later.join(', ') + '.' }),
  );
}

export function drawClass(root, lessons) {
  const week = sample.week.map((id) => lessons.find((l) => l.id === id)).filter(Boolean);
  const map = svg('svg', { viewBox: '0 0 520 520', class: 'who' });
  const R = (i) => 250 - i * 38;
  RINGS.forEach(([, label], i) => {
    map.append(svg('circle', { cx: 260, cy: 260, r: R(i), class: 'level' }));
    map.append(svg('text', { x: 260, y: 260 - R(i) + 22, 'text-anchor': 'middle' }, label));
  });
  for (const m of sample.classmates) {
    const i = RINGS.findIndex(([name]) => name === m.level);
    const x = 260 + Math.cos(m.angle) * R(i), y = 260 + Math.sin(m.angle) * R(i);
    const link = svg('a', { href: '#u/ours/' + m.level, 'aria-label': 'Join ' + m.name + ' in ' + RINGS[i][1] });
    link.append(svg('circle', { cx: x, cy: y, r: 24, class: 'hit' }));
    m.rings.forEach((c, k) => link.append(svg('circle', { cx: x, cy: y, r: 18 - k * 6, fill: c })));
    link.append(svg('text', { x, y: y + 36, 'text-anchor': 'middle', class: 'mate' }, m.name));
    map.append(link);
  }
  root.replaceChildren(
    make('div', { className: 'banner' }, [
      make('span', { textContent: 'Sample class. The classmates are made up.' }),
      make('h1', { textContent: sample.name }),
    ]),
    make('div', { className: 'class-body' }, [
      make('section', { attrs: { 'aria-labelledby': 'week-title' } }, [
        make('h2', { id: 'week-title', textContent: 'This week' }),
        make('ul', { className: 'week' }, week.map((l) => make('li', {},
          make('a', { href: '#lessons/' + l.id }, [
            make('span', { className: 'title', textContent: l.title }),
            make('span', { textContent: l.blurb }),
          ])))),
      ]),
      make('section', { attrs: { 'aria-labelledby': 'where-title' } }, [
        make('h2', { id: 'where-title', textContent: 'Who’s where' }),
        make('p', { textContent: 'Choose a classmate to open the level they are on.' }),
        map,
      ]),
    ]),
  );
}
