// The universes a person can choose from. Each one is data: which laws are
// off, which conditions differ, and where to look first. Nothing here is
// drawn or simulated; the engine works out what survives.
//
// A universe can carry:
//   id, title, line   what it is called and the question it asks
//   changes           the level to highlight on its card
//   level             the level to open on
//   off               universal laws switched off
//   set               conditions to change, by level name
//   free              conditions a level works out for itself, by level name
//   lessons           true only where lessons make sense: our own universe

export const universes = [
  {
    id: 'ours',
    title: 'Our universe',
    line: 'Every law at its real value. This is where your lessons live.',
    level: 'membrane',
    lessons: true,
  },
  {
    id: 'hot-earth',
    title: 'A hotter Earth',
    line: 'Trap more heat. How far down does it reach?',
    changes: 'earth',
    level: 'earth',
    set: { earth: { greenhouse: 0.6 } },
    free: { earth: ['temperature'] },
  },
  {
    id: 'no-charge',
    title: 'Without electric charge',
    line: 'Can a neuron still send a signal?',
    changes: 'neuron',
    level: 'neuron',
    off: ['electromagnetism'],
  },
  {
    id: 'no-diffusion',
    title: 'Where nothing spreads',
    line: 'What happens when no gradient can build?',
    changes: 'membrane',
    level: 'neuron',
    off: ['diffusion'],
  },
  {
    id: 'no-heat',
    title: 'Without heat',
    line: 'Does anything survive if nothing can move?',
    changes: 'universe',
    level: 'matter',
    off: ['thermodynamics'],
  },
];

// Named on the page so nobody thinks they were forgotten. The engine has no
// law for these yet.
export const later = [
  'Without the strong force', 'Flatland', 'Heavier electrons', 'Time runs backward',
];

export function findUniverse(id) {
  return universes.find((u) => u.id === id) || null;
}

// Turn a freshly loaded universe into the one that was chosen.
export function applyUniverse(engine, chosen) {
  for (const name of chosen.off || []) engine.setLaw(name, false);
  for (const [level, values] of Object.entries(chosen.set || {})) {
    for (const [key, value] of Object.entries(values)) engine.set(level, key, value);
  }
  for (const [level, keys] of Object.entries(chosen.free || {})) {
    for (const key of keys) engine.setMode(level, key, 'worked');
  }
  return engine;
}
