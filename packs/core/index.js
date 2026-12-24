// The core pack: the universe, the ground it sits on, and the laws that hold
// everywhere. Nothing here is about neurons, or about any one subject.
//
// This pack runs on its own. Load it with nothing else and you get a universe
// with a temperature, an Earth, and particles you can watch moving. Every
// other pack is something added on top of it.

import { Level, Law, q } from '../../engine/engine.js';

// The laws are made fresh for each universe, so two universes open at once
// can disagree about which are switched on.
export function laws() {
  return {
    thermodynamics: new Law({
      name: 'thermodynamics',
      label: 'Thermodynamics',
      provides: ['temperature', 'heat'],
      origin: 'particles',
      because: 'Without it nothing has a temperature, so nothing moves, mixes or reacts.',
    }),

    electromagnetism: new Law({
      name: 'electromagnetism',
      label: 'Electromagnetism',
      provides: ['charge', 'voltage'],
      origin: 'particles',
      because: 'Without it there is no charge, so no voltage across anything.',
    }),

    diffusion: new Law({
      name: 'diffusion',
      label: 'Diffusion',
      requires: ['temperature'],
      provides: ['concentration-gradients'],
      origin: 'particles',
      because: 'Without it nothing spreads out, so no gradient can build or be spent.',
    }),

    // What thermodynamics looks like where it happens. Switch thermodynamics
    // off and this stops dead, which is the thing you can watch.
    thermalMotion: new Law({
      name: 'thermal-motion',
      label: 'Thermal motion',
      requires: ['temperature'],
      provides: ['thermal-motion'],
      step(level, dt, { conditions, random }) {
        const speed = Math.sqrt(Math.max(0, conditions.temperature) / 310) * 60;
        for (const d of level.state.dots) {
          d.x += d.vx * speed * dt;
          d.y += d.vy * speed * dt;
          if (d.x < 0 || d.x > 100) { d.vx *= -1; d.x = Math.max(0, Math.min(100, d.x)); }
          if (d.y < 0 || d.y > 100) { d.vy *= -1; d.y = Math.max(0, Math.min(100, d.y)); }
          if (random() < 0.02 * dt * 60) {
            const a = random() * Math.PI * 2;
            d.vx = Math.cos(a); d.vy = Math.sin(a);
          }
        }
        level.state.speed = speed;
      },
    }),
  };
}

// Everything is made of particles, so any pack can say so about its own
// parts. The level that calls this should declare requiresBelow: ['particles'].
export function addParticles(host, lib, { name = 'particles', label = 'Particles' } = {}) {
  return host.add(new Level({
    name, label, scale: 1e-10,
    // Particles with nothing moving them are not doing anything.
    requires: ['temperature', 'thermal-motion'],
    timestep: 0.002,
    laws: [lib.laws.thermalMotion],
    state: {
      speed: 0,
      dots: Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        return { x: 10 + (i * 37) % 80, y: 10 + (i * 61) % 80, vx: Math.cos(a), vy: Math.sin(a) };
      }),
    },
    summarise: (l) => ({ speed: l.state.speed }),
  }));
}

export function build(lib) {
  const universe = new Level({
    name: 'universe', label: 'Universe', scale: 8.8e26,
    // A universe with no thermodynamics is not this universe. Saying so is
    // what makes switching the law off stop everything, this level included.
    requires: ['temperature', 'charge'],
    laws: [lib.laws.thermodynamics, lib.laws.electromagnetism, lib.laws.diffusion],
    conditions: {
      temperature: q(2.7, 'K', { min: 0, max: 400, label: 'Background temperature' }),
    },
  });

  universe.add(new Level({
    name: 'earth', label: 'Earth', scale: 1.3e7,
    requires: ['temperature'],
    conditions: { temperature: q(15, 'C', { min: -90, max: 60, label: 'Surface temperature' }) },
  }));

  // Somewhere to see the laws acting, even with no other pack loaded.
  addParticles(universe, lib, { name: 'matter', label: 'Matter itself' });

  return universe;
}

export const pack = {
  id: 'core',
  title: 'The core universe',
  blurb: 'Space, a temperature, an Earth, and the laws that hold everywhere.',
  build,
  addParticles,
  laws,
};
