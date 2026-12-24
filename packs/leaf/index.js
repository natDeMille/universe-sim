// A deliberately small pack, here to prove the parts travel. It is not a
// biology lesson: it is a plant, a leaf and a chloroplast, using the same
// core laws and the same proteins pack the neuron uses, with nothing added
// to the engine.
//
// If this works, a kidney pack or a soil pack is the same shape.

import { Level, Law, q } from '../../engine/engine.js';
import * as proteins from '../proteins/index.js';

export function laws() {
  return {
    photosynthesis: new Law({
      name: 'photosynthesis',
      label: 'Photosynthesis',
      requires: ['temperature', 'light'],
      because: 'Without it the plant has no way to turn light into sugar.',
      step(level, dt, { conditions, below }) {
        const celsius = conditions.temperature - 273.15;
        const warmth = celsius > 5 && celsius < 40 ? 1 : 0.1;
        // Nothing happens if the protein that does the work has come apart.
        const machinery = below.chloroplast?.folded ?? 1;
        level.state.sugar += conditions.light * warmth * machinery * 0.2 * dt;
        level.state.rate = conditions.light * warmth * machinery;
      },
    }),
  };
}

export function attach(root, lib) {
  const law = lib.use('leaf');
  const earth = root.find('earth');
  if (!earth) throw new Error('the leaf pack needs an Earth to grow on');

  const plant = earth.add(new Level({
    name: 'plant', label: 'Plant', scale: 0.4,
    requires: ['temperature'],
    requiresBelow: ['leaf'],
    conditions: { light: q(0.7, '', { min: 0, max: 1, label: 'Daylight' }) },
    state: { sugar: 0 },
    summarise: (l) => ({ sugar: l.state.sugar }),
  }));

  const leaf = plant.add(new Level({
    name: 'leaf', label: 'Leaf', scale: 0.05,
    requires: ['temperature', 'light'],
    requiresBelow: ['chloroplast'],
    timestep: 0.05,
    state: { sugar: 0, rate: 0 },
    laws: [law.photosynthesis],
    summarise: (l) => ({ sugar: l.state.sugar, rate: l.state.rate }),
  }));

  const chloroplast = leaf.add(new Level({
    name: 'chloroplast', label: 'Chloroplast', scale: 5e-6,
    requires: ['temperature'],
    requiresBelow: ['chlorophyll'],
    state: { folded: 1 },
    summarise: (l) => ({ folded: l.state.folded }),
  }));

  // The same proteins pack the neuron uses, in a completely different place.
  proteins.attach(chloroplast, lib, { name: 'chlorophyll', label: 'Chlorophyll protein' });

  return plant;
}

export const pack = {
  id: 'leaf',
  title: 'A leaf',
  blurb: 'A small second pack, to show the core and the proteins travel.',
  needs: ['core', 'proteins'],
  attach,
  laws,
};
