// The neuron pack. Step 3 replaces the placeholder maths with NeuroSim's;
// the shape of the file stays as it is.
//
// A pack exports build(), which returns the root Level. Nothing in the engine
// knows what any of these names mean.

import { Level, Law, q } from '../../engine/engine.js';

const thermodynamics = new Law({
  name: 'thermodynamics',
  label: 'Thermodynamics',
  provides: ['temperature', 'heat'],
});

const electromagnetism = new Law({
  name: 'electromagnetism',
  label: 'Electromagnetism',
  provides: ['charge', 'voltage'],
});

// Placeholder until step 3. Myelin grows toward what the available iron
// supports, and only in the temperature range where the cells work.
const myelination = new Law({
  name: 'myelination',
  label: 'Myelination',
  requires: ['temperature', 'iron'],
  step(level, dt, { conditions }) {
    const celsius = conditions.temperature - 273.15;
    const target = Math.min(1, conditions.iron / 50);
    const rate = 0.6 * (celsius > 30 && celsius < 42 ? 1 : 0.2);
    level.state.myelin += (target - level.state.myelin) * rate * dt;
  },
});

// Placeholder until step 3. Signals travel faster with more myelin, and the
// brain's firing rate is read back from what the neuron below reported.
const conduction = new Law({
  name: 'conduction',
  label: 'Conduction',
  requires: ['temperature'],
  step(level, dt, { below }) {
    level.state.speed = 2 + 100 * level.state.myelin;
    level.state.firing = below.neuron?.rate ?? 0;
  },
});

// Placeholder until step 3, where the Hodgkin-Huxley equations go.
const excitability = new Law({
  name: 'excitability',
  label: 'Membrane excitability',
  requires: ['voltage', 'temperature'],
  step(level, dt, { conditions }) {
    const speedUp = 1 + 1.4 * (level.parent?.state.myelin ?? 0);
    level.state.rate = Math.max(0, conditions.drive * speedUp * 0.1);
    level.state.phase = (level.state.phase + dt * level.state.rate) % 1;
  },
});

export function build() {
  const universe = new Level({
    name: 'universe', label: 'Universe', scale: 8.8e26,
    laws: [thermodynamics, electromagnetism],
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
    summarise: (l) => ({}),
  }));

  const brain = body.add(new Level({
    name: 'brain', label: 'Brain', scale: 0.15,
    requires: ['temperature', 'iron'],
    timestep: 0.05,
    conditions: { drive: q(10, '', { min: 0, max: 60, label: 'Input drive' }) },
    state: { myelin: 0.3, speed: 0, firing: 0 },
    laws: [myelination, conduction],
    summarise: (l) => ({ myelin: l.state.myelin, speed: l.state.speed }),
  }));

  const neuron = brain.add(new Level({
    name: 'neuron', label: 'Neuron', scale: 2e-5,
    requires: ['voltage', 'temperature'],
    timestep: 0.001,
    state: { rate: 0, phase: 0 },
    laws: [excitability],
    summarise: (l) => ({ rate: l.state.rate }),
  }));

  const membrane = neuron.add(new Level({
    name: 'membrane', label: 'Membrane', scale: 1e-7,
    requires: ['voltage'],
    timestep: 2.5e-5,          // the step NeuroSim uses for the channel maths
  }));

  membrane.add(new Level({
    name: 'protein', label: 'Protein', scale: 5e-9,
    requires: ['temperature'],
    timestep: 2.5e-5,
  }));

  return universe;
}

export const pack = {
  id: 'neuron',
  title: 'NEUR 2201 · The living neuron',
  build,
};
