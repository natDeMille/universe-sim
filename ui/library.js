// The two places lessons are chosen: a drawer of the ones you have added, and
// a Browse page for finding more.

import { make, rings } from './explore.js';
import { sample } from './sample-class.js';
import { examples } from './browse-examples.js';

const levelsOf = (lesson) => [...new Set(lesson.steps.map((s) => s.level).filter(Boolean))];
const steps = (lesson) => lesson.steps.length + (lesson.steps.length === 1 ? ' step' : ' steps');

// The drawer. `courses` is [{ title, lessons }]; packs is what is running.
export function drawDrawer(root, { courses, mine, current, packs, onOpen, onRemove, onPack }) {
  const parts = [make('div', { className: 'drawer-top' + (courses ? '' : ' packages') }, [
    make('h2', { id: 'drawer-title', textContent: courses ? 'My lessons' : 'Packages' }),
    make('button', { type: 'button', className: 'close', textContent: '×', attrs: { 'aria-label': 'Close' }, onclick: () => root.close() }),
  ])];

  if (courses) {
    let any = false;
    for (const course of courses) {
      const chosen = mine.from(course.lessons);
      if (!chosen.length) continue;
      any = true;
      const done = chosen.filter((l) => mine.isDone(l.id)).length;
      parts.push(make('section', { className: 'course' }, [
        make('h3', { textContent: course.title }),
        make('p', { className: 'note', textContent: done + ' of ' + chosen.length + ' finished' }),
        make('ul', {}, chosen.map((l) => {
          const here = l.id === current;
          return make('li', { className: here ? 'here' : '' }, [
            make('a', { href: '#lessons/' + l.id, attrs: here ? { 'aria-current': 'true' } : {}, onclick: (e) => { e.preventDefault(); root.close(); onOpen(l.id); } }, [
              rings(levelsOf(l)),
              make('span', {}, [
                make('span', { className: 'title', textContent: l.title }),
                make('span', { className: 'note', textContent: here ? 'You are here' : mine.isDone(l.id) ? '✓ Finished' : steps(l) }),
              ]),
            ]),
            make('button', { type: 'button', className: 'close', textContent: '×', attrs: { 'aria-label': 'Take out ' + l.title }, onclick: () => onRemove(l.id) }),
          ]);
        })),
      ]));
    }
    if (!any) parts.push(make('p', { className: 'empty', textContent: 'No lessons here yet. Browse to add some.' }));
    parts.push(make('a', { className: 'pill learn wide', href: '#browse', textContent: '+ Add lessons', onclick: () => root.close() }));
  }

  parts.push(make('details', { open: !courses }, [
    make('summary', { textContent: 'Running in this universe' }),
    make('p', { className: 'note', textContent: 'The core laws always run. Untick a package to take it out.' }),
    ...packs.map((p) => make('label', { className: 'pack' }, [
      make('input', { type: 'checkbox', checked: p.on, onchange: (e) => onPack(p.id, e.target.checked) }),
      make('span', { textContent: p.title }),
    ])),
  ]));
  root.replaceChildren(...parts);
}

const KINDS = [['all', 'Everything'], ['lesson', 'Lessons'], ['class', 'Classes'], ['package', 'Packages']];
let kind = 'all', words = '';

export function drawBrowse(root, { courses, mine, onAdd, onRemove }) {
  const list = make('div', { className: 'shelves' });

  const card = (item, action) => make('li', { className: 'item is-' + item.kind }, [
    rings(item.levels),
    make('div', { className: 'say' }, [
      make('h3', { className: 'title', textContent: item.title }),
      make('p', { textContent: item.line }),
      make('div', { className: 'act' }, action),
    ]),
  ]);

  const lessonActions = (l) => {
    const box = make('div', { className: 'act' });
    const fill = () => {
      const have = mine.has(l.id);
      box.replaceChildren(
        make('button', { type: 'button', className: 'pill ' + (have ? 'added' : 'learn'), textContent: have ? '✓ Added' : '+ Add',
          attrs: { 'aria-pressed': String(have), 'aria-label': (have ? 'Added: ' : 'Add ') + l.title },
          onclick: () => { (have ? onRemove : onAdd)(l.id); fill(); box.querySelector('button').focus(); } }),
        make('a', { href: '#lessons/' + l.id, textContent: 'Open', attrs: { 'aria-label': 'Open ' + l.title } }),
        make('span', { className: 'note', textContent: steps(l) }));
    };
    fill();
    return box;
  };

  const shelves = [
    ...courses.map((c) => ({ kind: 'lesson', title: c.title, note: 'Lessons', items: c.lessons.map((l) => (
      { kind: 'lesson', title: l.title, line: l.blurb, levels: levelsOf(l), action: () => lessonActions(l) })) })),
    { kind: 'class', title: 'Classes', note: 'Learn with other people', items: [
      { kind: 'class', title: sample.name, line: 'A sample class with made-up classmates.', levels: ['brain', 'neuron', 'membrane', 'protein'],
        action: () => make('a', { className: 'pill together', href: '#class', textContent: 'Visit' }) }] },
    { kind: 'package', title: 'Packages', note: 'Examples of what people could post. They don’t run yet.', items: examples.map((x) => (
      { ...x, action: () => make('span', { className: 'note', textContent: 'Example' }) })) },
  ];

  const fill = () => {
    const w = words.trim().toLowerCase();
    const shown = shelves.filter((s) => kind === 'all' || s.kind === kind).map((s) => ({ ...s,
      items: s.items.filter((i) => !w || (s.title + ' ' + i.title + ' ' + i.line).toLowerCase().includes(w)) })).filter((s) => s.items.length);
    list.replaceChildren(...shown.map((s) => make('section', {}, [
      make('h2', { textContent: s.title }),
      make('p', { className: 'note', textContent: s.note }),
      make('ul', { className: 'cards' }, s.items.map((i) => card(i, i.action()))),
    ])));
    if (!shown.length) list.append(make('p', { textContent: 'Nothing matches that yet.' }));
  };

  const tabs = make('div', { className: 'kinds', attrs: { role: 'group', 'aria-label': 'What to show' } }, KINDS.map(([id, label]) => {
    const b = make('button', { type: 'button', textContent: label, className: 'kind is-' + id, attrs: { 'aria-pressed': String(id === kind) } });
    b.onclick = () => { kind = id; for (const x of tabs.children) x.setAttribute('aria-pressed', String(x === b)); fill(); };
    return b;
  }));
  const search = make('input', { type: 'search', value: words, placeholder: 'Search by topic', attrs: { 'aria-label': 'Search' } });
  search.oninput = () => { words = search.value; fill(); };

  fill();
  root.replaceChildren(make('h1', { textContent: 'Browse' }), make('div', { className: 'find' }, [tabs, search]), list);
}
