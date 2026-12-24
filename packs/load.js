// Loading a universe: the core, plus whatever packs are added on top.
//
// The core builds the root. Every other pack is handed that root and puts
// its own levels inside it. A pack that is not standalone (proteins) is not
// attached by name here; the pack that wants one asks for it.

import { pack as core } from './core/index.js';

export function loadUniverse(packs = []) {
  const lib = { laws: core.laws(), packs: {}, use: null };

  // Each pack's own laws are made once per universe, so two universes can
  // disagree about what is switched on.
  for (const p of [core, ...packs]) {
    if (p.laws && p !== core) lib.packs[p.id] = p.laws();
  }
  lib.use = (id) => {
    if (!lib.packs[id]) throw new Error('this universe has no pack called ' + id);
    return lib.packs[id];
  };

  const root = core.build(lib);
  const loaded = [core];

  for (const p of packs) {
    if (p === core || p.standalone === false) continue;
    for (const need of p.needs || []) {
      const there = need === 'core' || packs.some((q) => q.id === need);
      if (!there) throw new Error(p.id + ' needs the ' + need + ' pack');
    }
    p.attach(root, lib);
    loaded.push(p);
  }

  return {
    root,
    lib,
    packs: loaded,
    title: loaded.length > 1 ? loaded[loaded.length - 1].title : core.title,
    lessons: loaded.flatMap((p) => p.lessons || []),
  };
}
