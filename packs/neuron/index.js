// The neuron pack: NEUR 2201's living neuron, built on the engine.
//
// A pack exports build(), which returns the root Level. Nothing in the engine
// knows what any of these names mean, so another teacher's pack is this file
// with different words in it.
//
// The membrane maths is NeuroSim's, unchanged; see membrane.js.

import { Level, Law, q, Store } from '../../engine/engine.js';
import * as proteins from '../proteins/index.js';
import * as mem from './membrane.js';
import { lessons } from './lessons.js';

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

// This pack's own laws, made fresh for each universe. The universal ones
// come from the core.
export function laws() {
  return {
    // --- the membrane. Each law is one part of it, and each can be switched
    // off: no Nav is what tetrodotoxin does, no pump is what ouabain does.
    sodiumPump: new Law({
      name: 'sodium-pump',
      label: 'Na+/K+ pump',
      requires: ['concentration-gradients'],
      provides: ['ion-gradients'],
      // Turn this down rather than off and the cell does not stop: it keeps
      // firing while its gradients run down, then goes quiet. That is the
      // thing worth watching, and it is why the dial exists.
      adjustable: true,
      step(level, dt, { strength = 1 }) {
        const ms = dt * 1000;
        const s = level.state;
        const n15 = Math.pow(s.cin.Na, 1.5);
        const ip = strength * mem.PUMP_MAX * (n15 / (n15 + 31.6228)) * (s.cout.K / (s.cout.K + 1.5));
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
    // A body does not stay at 37 C because of thermodynamics. Making heat as
    // fast as you lose it only balances at one outside temperature, so living
    // things hold their temperature on purpose: shivering, sweating, burning
    // more fuel. Switch this off and the body goes wherever the heat takes it.
    thermostat: new Law({
      name: 'thermostat',
      label: 'Thermostat',
      requires: ['temperature'],
      provides: ['body-temperature-held'],
      origin: 'body',
      because: 'Without it a body drifts to whatever temperature its surroundings leave it at.',
    }),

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

// Put a body, and everything in it, into a universe the core has built.
export function attach(root, lib) {
  const law = lib.use('neuron');

  const earth = root.find('earth');
  if (!earth) throw new Error('the neuron pack needs an Earth to stand on');

  // A 70 kg body at rest makes about 100 W and loses it to the air around it.
  // It is held at 37 C by its thermostat, and the engine records what that
  // costs: hold it in a colder room and the figure goes up.
  const BODY_CAPACITY = 70 * 3500;        // joules per K
  const BODY_LOSS = 100 / (37 - 15);      // W per K, so 100 W balances at 15 C
  const BRAIN_CAPACITY = 1.4 * 3600;      // joules per K
  const BRAIN_LOSS = 30;                  // W per K to the body around it

  const body = earth.add(new Level({
    name: 'body', label: 'Body', scale: 1.7,
    // Charge is what holds its molecules together.
    requires: ['temperature', 'charge'],
    conditions: {
      temperature: q(37, 'C', { min: 20, max: 45, label: 'Body temperature' }),
      iron: q(25, '', { min: 0, max: 100, label: 'Iron available' }),
      // 100 W at rest in all, of which the brain makes about 15 W and hands
      // it to the body through their boundary, so the rest of the body makes
      // 85 W. Counting the brain's share here too would warm the body twice.
      metabolism: q(85, 'W', { min: 45, max: 585, label: 'Heat the rest of the body makes' }),
    },
    // Held while the thermostat is working, worked out from its own heat
    // store the moment it is not.
    modes: { temperature: () => (law.thermostat.enabled ? 'held' : 'worked') },
    stores: {
      heat: new Store({
        drives: 'temperature',
        capacity: BODY_CAPACITY,
        conductance: BODY_LOSS,
        law: 'thermodynamics',
        source: (level) => level.conditionValues().metabolism || 0,
      }),
    },
    laws: [law.thermostat],
    summarise: (l) => ({
      'temperature C': l.conditionValues().temperature - 273.15,
      'thermostat W': l.stores.heat.held,
      'heat lost W': l.stores.heat.lastFlowOut,
    }),
  }));

  // A brain runs warm: about 15 W in 1.4 kg, which leaves it roughly half a
  // degree above the body it sits in. Its temperature is worked out, not told.
  const brain = body.add(new Level({
    name: 'brain', label: 'Brain', scale: 0.15,
    requires: ['temperature', 'iron'],
    requiresBelow: ['neuron'],
    timestep: 0.05,
    conditions: {
      temperature: q(37.5, 'C', { min: 20, max: 45, label: 'Brain temperature' }),
      activity: q(15, 'W', { min: 5, max: 40, label: 'Heat the brain makes' }),
    },
    state: { myelin: 0.3, speed: 0, firing: 0 },
    stores: {
      heat: new Store({
        drives: 'temperature',
        capacity: BRAIN_CAPACITY,
        conductance: BRAIN_LOSS,
        law: 'thermodynamics',
        source: (level) => level.conditionValues().activity || 0,
      }),
    },
    laws: [law.myelination, law.conduction],
    summarise: (l) => ({
      myelin: l.state.myelin, speed: l.state.speed,
      'temperature C': l.conditionValues().temperature - 273.15,
    }),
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
    // Its own clock and its tally of spikes only ever rise, so they say
    // nothing about whether the membrane is coping.
    counters: ['t', 'spikes'],
    // The engine has to say which number is drifting, so give it words.
    names: {
      'cin.Na': 'sodium inside', 'cin.K': 'potassium inside', 'cin.Cl': 'chloride inside',
      'cout.Na': 'sodium outside', 'cout.K': 'potassium outside',
      V: 'the voltage', rate: 'its firing', prevV: 'the voltage',
    },
    laws: [law.sodiumPump, law.leak, law.sodiumChannel, law.potassiumChannel],
    before: beforeMembrane,
    after: afterMembrane,
    summarise: (l) => ({ V: l.state.V, rate: l.state.rate, spikes: l.state.spikes }),
  }));

  // The channel in the membrane is a protein like any other, so it comes
  // from the pack that knows about proteins.
  proteins.attach(membrane, lib);

  return body;
}

export const pack = {
  id: 'neuron',
  title: 'NEUR 2201 · The living neuron',
  blurb: 'A neuron with real Hodgkin-Huxley channels, and the body it lives in.',
  needs: ['core', 'proteins'],
  attach,
  laws,
  lessons,
};
