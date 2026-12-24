// The neuron pack: NEUR 2201's living neuron, built on the engine.
//
// A pack exports build(), which returns the root Level. Nothing in the engine
// knows what any of these names mean, so another teacher's pack is this file
// with different words in it.
//
// The membrane maths is NeuroSim's, unchanged; see membrane.js.

import { Level, Law, q } from '../../engine/engine.js';
import * as mem from './membrane.js';

const Z = (ion) => mem.Z[ion];

// Before the laws run: work out where each ion would like to sit, and start
// the tally of currents from nothing.
function beforeMembrane(level, dt, { conditions }) {
  const s = level.state;
  for (const ion of ['Na', 'K', 'Cl', 'Ca']) {
    s.E[ion] = mem.nernst(ion, s.cout[ion], s.cin[ion], conditions.temperature);
  }
  s.currents = {};
  s.ionFlux = {};
  s.prevV = s.V;
}

// After the laws: add up whatever ran, move the voltage, move the ions, and
// notice a spike. This happens however many laws are switched off.
function afterMembrane(level, dt, { conditions }) {
  const ms = dt * 1000;
  const s = level.state;

  let total = 0;
  for (const part in s.currents) total += s.currents[part];
  total -= conditions.stim || 0;                       // the electrode

  s.V = mem.clamp(s.V - (total * ms) / mem.CM, -140, 80);

  for (const ion in s.ionFlux) {
    const I = s.ionFlux[ion];
    s.cin[ion] += (-I / Z(ion)) * mem.K_CONC * ms;
    if (ion === 'K') s.cout.K += I * mem.K_OUT * ms;
  }
  // The bath holds the outside roughly steady; the inside has potassium to spare.
  s.cout.K += ((mem.CONC_OUT.K - s.cout.K) / 40) * ms;
  for (const ion of ['Na', 'Cl', 'Ca']) {
    s.cout[ion] += ((mem.CONC_OUT[ion] - s.cout[ion]) / 3000) * ms;
  }
  for (const ion in s.cin) s.cin[ion] = Math.max(s.cin[ion], 1e-6);

  s.t += ms;
  const since = s.spikeTimes.length ? s.t - s.spikeTimes[s.spikeTimes.length - 1] : Infinity;
  if (s.prevV < 0 && s.V >= 0 && since > 2) {
    s.spikes += 1;
    s.spikeTimes.push(s.t);
  }
  while (s.spikeTimes.length && s.t - s.spikeTimes[0] > 1000) s.spikeTimes.shift();
  s.rate = s.spikeTimes.length;                        // spikes in the last second
}

// Every law is made fresh for each universe, so two universes open side by
// side can disagree about which laws are switched on.
function makeLaws() {
  return {
    // Thermodynamics is something particles do, so that is where it acts and
    // where an error about it points. Everything larger inherits it.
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
      because: 'Without it there is no charge, so no voltage across any membrane.',
    }),

    diffusion: new Law({
      name: 'diffusion',
      label: 'Diffusion',
      requires: ['temperature'],
      provides: ['concentration-gradients'],
      origin: 'particles',
      because: 'Without it nothing spreads out, so no gradient can build or be spent.',
    }),

    // What thermodynamics looks like where it happens: particles carrying
    // energy around. Switch thermodynamics off and this stops dead, which is
    // the thing you can watch.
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
          // A knock from a neighbour now and then, so it never looks like a
          // clockwork loop.
          if (random() < 0.02 * dt * 60) {
            const a = random() * Math.PI * 2;
            d.vx = Math.cos(a); d.vy = Math.sin(a);
          }
        }
        level.state.speed = speed;
      },
    }),

    // --- the membrane. Each law is one part of it, and each can be switched
    // off: no Nav is what tetrodotoxin does, no pump is what ouabain does.
    sodiumPump: new Law({
      name: 'sodium-pump',
      label: 'Na+/K+ pump',
      requires: ['concentration-gradients'],
      provides: ['ion-gradients'],
      step(level, dt) {
        const ms = dt * 1000;
        const s = level.state;
        const n15 = Math.pow(s.cin.Na, 1.5);
        const ip = mem.PUMP_MAX * (n15 / (n15 + 31.6228)) * (s.cout.K / (s.cout.K + 1.5));
        s.currents['Na+/K+ pump'] = (s.currents['Na+/K+ pump'] || 0) + ip;
        s.cin.Na += -3 * ip * mem.K_CONC * ms;
        s.cin.K += 2 * ip * mem.K_CONC * ms;
        s.cout.K -= 2 * ip * mem.K_OUT * ms;
      },
    }),

    leak: new Law({
      name: 'leak',
      label: 'Leak channels',
      requires: ['ion-gradients'],
      step(level) {
        for (const ion in mem.G_LEAK) {
          mem.conduct(level.state, 'Leak ' + ion, mem.G_LEAK[ion], { [ion]: 1 });
        }
      },
    }),

    sodiumChannel: new Law({
      name: 'sodium-channel',
      label: 'Nav (voltage-gated Na+)',
      requires: ['ion-gradients', 'voltage'],
      step(level, dt, { conditions }) {
        const ms = dt * 1000 * mem.q10(conditions.temperature - 273.15);
        const s = level.state;
        s.m = mem.gateStep(s.m, mem.aM(s.V), mem.bM(s.V), ms);
        s.h = mem.gateStep(s.h, mem.aH(s.V), mem.bH(s.V), ms);
        mem.conduct(s, 'Nav', mem.G_NA * s.m ** 3 * s.h, { Na: 1 });
      },
    }),

    potassiumChannel: new Law({
      name: 'potassium-channel',
      label: 'Kv (voltage-gated K+)',
      requires: ['ion-gradients', 'voltage'],
      step(level, dt, { conditions }) {
        const ms = dt * 1000 * mem.q10(conditions.temperature - 273.15);
        const s = level.state;
        s.n = mem.gateStep(s.n, mem.aN(s.V), mem.bN(s.V), ms);
        mem.conduct(s, 'Kv', mem.G_K * s.n ** 4, { K: 1 });
      },
    }),

    // --- above the cell
    // Myelin thickens where there is iron to build it with and activity asking
    // for it, and only at a temperature the cells can work at. The rate is
    // sped up for teaching: real myelination takes days, not seconds.
    myelination: new Law({
      name: 'myelination',
      label: 'Myelination',
      requires: ['temperature', 'iron'],
      step(level, dt, { conditions, below }) {
        const celsius = conditions.temperature - 273.15;
        const supply = Math.min(1, conditions.iron / 50);
        const activity = Math.min(1, (below.neuron?.rate ?? 0) / 40);
        const target = supply * (0.35 + 0.65 * activity);
        const rate = 0.25 * (celsius > 30 && celsius < 42 ? 1 : 0.15);
        level.state.myelin += (target - level.state.myelin) * rate * dt;
      },
    }),

    // A myelinated axon carries the signal faster: about 1 m/s bare, up to
    // about 100 m/s with thick myelin.
    conduction: new Law({
      name: 'conduction',
      label: 'Conduction',
      requires: ['temperature'],
      step(level, dt, { below }) {
        level.state.myelin = mem.clamp(level.state.myelin, 0, 1);
        level.state.speed = 1 + 99 * level.state.myelin;
        level.state.firing = below.neuron?.rate ?? 0;
      },
    }),

    // The neuron is the membrane seen from one step out: it fires at whatever
    // rate the channels produced.
    firing: new Law({
      name: 'firing',
      label: 'Action potentials',
      requires: ['voltage'],
      step(level, dt, { below }) {
        level.state.rate = below.membrane?.rate ?? 0;
        level.state.voltage = below.membrane?.V ?? 0;
      },
    }),
  };
}

export function build() {
  const law = makeLaws();

  const universe = new Level({
    name: 'universe', label: 'Universe', scale: 8.8e26,
    laws: [law.thermodynamics, law.electromagnetism, law.diffusion],
    conditions: {
      temperature: q(2.7, 'K', { min: 0, max: 400, label: 'Background temperature' }),
    },
  });

  const earth = universe.add(new Level({
    name: 'earth', label: 'Earth', scale: 1.3e7,
    requires: ['temperature'],
    conditions: { temperature: q(15, 'C', { min: -90, max: 60 }) },
  }));

  const body = earth.add(new Level({
    name: 'body', label: 'Body', scale: 1.7,
    requires: ['temperature'],
    conditions: {
      temperature: q(37, 'C', { min: 20, max: 45, label: 'Body temperature' }),
      iron: q(25, '', { min: 0, max: 100, label: 'Iron available' }),
    },
  }));

  const brain = body.add(new Level({
    name: 'brain', label: 'Brain', scale: 0.15,
    requires: ['temperature', 'iron'],
    requiresBelow: ['neuron'],
    timestep: 0.05,
    state: { myelin: 0.3, speed: 0, firing: 0 },
    laws: [law.myelination, law.conduction],
    summarise: (l) => ({ myelin: l.state.myelin, speed: l.state.speed }),
  }));

  const neuron = brain.add(new Level({
    name: 'neuron', label: 'Neuron', scale: 2e-5,
    requires: ['voltage', 'temperature'],
    requiresBelow: ['membrane'],
    timestep: 0.001,
    state: { rate: 0, voltage: -70 },
    laws: [law.firing],
    summarise: (l) => ({ rate: l.state.rate, voltage: l.state.voltage }),
  }));

  const membrane = neuron.add(new Level({
    name: 'membrane', label: 'Membrane', scale: 1e-7,
    requires: ['voltage', 'temperature', 'concentration-gradients'],
    requiresBelow: ['protein'],
    timestep: 2.5e-5,            // 0.025 ms, the step NeuroSim uses
    conditions: {
      stim: q(0, 'uA/cm2', { min: -20, max: 40, label: 'Electrode current' }),
    },
    state: mem.restingMembrane(),
    laws: [law.sodiumPump, law.leak, law.sodiumChannel, law.potassiumChannel],
    before: beforeMembrane,
    after: afterMembrane,
    summarise: (l) => ({ V: l.state.V, rate: l.state.rate, spikes: l.state.spikes }),
  }));

  const protein = membrane.add(new Level({
    name: 'protein', label: 'Channel protein', scale: 5e-9,
    // The protein is still there when the gradients run down; it just has
    // less to work with. That is a law going at risk, not a level stopping.
    requires: ['temperature'],
    requiresBelow: ['particles'],
    timestep: 2.5e-5,
    state: { open: 0 },
    summarise: (l) => ({ open: l.state.open }),
  }));

  // The smallest thing this pack models, and where the universal laws
  // actually act. Watching these stop is watching a law be taken away.
  protein.add(new Level({
    name: 'particles', label: 'Particles', scale: 1e-10,
    // Particles with no thermal motion are not doing anything, and a channel
    // protein opens because its parts are being knocked about.
    requires: ['temperature', 'thermal-motion'],
    timestep: 0.002,
    laws: [law.thermalMotion],
    state: {
      speed: 0,
      dots: Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        return { x: 10 + (i * 37) % 80, y: 10 + (i * 61) % 80, vx: Math.cos(a), vy: Math.sin(a) };
      }),
    },
    summarise: (l) => ({ speed: l.state.speed }),
  }));

  return universe;
}

export const pack = {
  id: 'neuron',
  title: 'NEUR 2201 · The living neuron',
  build,
};
