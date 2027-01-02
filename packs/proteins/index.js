// The proteins pack: a protein, and the particles it is made of.
//
// It belongs to no subject. A neuron pack puts one in a membrane, a leaf pack
// puts one in a chloroplast, a kidney pack puts one in a tubule. It is never
// loaded on its own: another pack asks for it and says where it goes.

import { Level, Law } from '../../engine/engine.js';
import * as core from '../core/index.js';

export function laws() {
  return {
    folding: new Law({
      name: 'folding',
      label: 'Folding',
      // The particles it is made of are inside it, not above it, so that
      // dependency is requiresBelow on the level, not a requirement here.
      // Charge is what holds the folds: the attractions along the chain.
      requires: ['temperature', 'charge'],
      provides: ['folded-protein'],
      because: 'A chain that cannot fold is not a protein, only a string of amino acids.',
      step(level, dt, { conditions }) {
        // Proteins hold their shape over a range and come apart outside it.
        const celsius = conditions.temperature - 273.15;
        const target = celsius > 0 && celsius < 50 ? 1 : 0;
        level.state.folded += (target - level.state.folded) * 2 * dt;
      },
    }),

    gating: new Law({
      name: 'gating',
      label: 'Gating',
      requires: ['folded-protein'],
      because: 'A channel opens and shuts because its parts are being knocked about.',
      step(level, dt, { below }) {
        level.state.jiggle = below.particles?.speed ?? 0;
      },
    }),
  };
}

// Put a protein inside something. Returns the level, so the pack that asked
// can hang more off it.
export function attach(host, lib, { name = 'protein', label = 'Channel protein' } = {}) {
  const own = lib.use('proteins');
  const protein = host.add(new Level({
    name, label, scale: 5e-9,
    requires: ['temperature', 'charge'],
    requiresBelow: [name + '-particles'],
    timestep: 2.5e-5,
    laws: [own.folding, own.gating],
    state: { folded: 1, jiggle: 0, open: 0 },
    summarise: (l) => ({ folded: l.state.folded, open: l.state.open }),
  }));

  core.addParticles(protein, lib, { name: name + '-particles', label: 'Particles' });
  return protein;
}

export const pack = {
  id: 'proteins',
  title: 'Proteins',
  blurb: 'A protein and the particles it is made of. Any pack can put one inside itself.',
  standalone: false,      // another pack decides where this goes
  needs: ['core'],
  attach,
  laws,
};
