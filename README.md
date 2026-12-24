# Universe sim

A simulator where you choose the laws of a universe, nest levels of scale inside
each other, and watch a change at one level travel to the others.

Built for NEUR 2201 first. Nothing in the engine is about neuroscience: a subject
arrives as a **pack**, and the neuron pack is simply the first one.

## Running it

No build step. Open `index.html` in a browser, or serve the folder:

```
python3 -m http.server 8000
```

Then go to `http://localhost:8000`. It must be served over http, not opened as a
file, because the code uses JavaScript modules.

## How it is laid out

```
index.html        the single page
css/app.css       colour tokens, light and dark, plus layout
engine/engine.js  Levels, Laws, conditions, the step loop, the dependency check
packs/neuron/     the NEUR 2201 content: levels, laws and drawings
ui/app.js         wires the engine to the page
```

## The idea in one paragraph

A **Level** is one scale: a universe, a body, a neuron, a protein. Levels nest.
**Conditions** set high up flow down until a level sets its own. **Laws** run at a
level and declare what they require and what they provide. If a level's
requirements are not met it is marked at risk or locked, which is how "turn off
this law and see which levels survive" works.

## Build order

1. Repo and a page that loads ← **here**
2. The engine: levels, laws, conditions, step
3. The neuron pack: the real maths from NeuroSim
4. The workspace: zoom, selection, the inspector
5. One cross-level chain, demonstrated end to end
6. Three lessons on top

## Tests

    node engine/engine.test.mjs          # the engine: units, locking, substeps, save, rewind
    node packs/packs.test.mjs            # the core stands alone, packs plug in and come out
    node packs/neuron/pack.test.mjs      # the neuron: resting potential, spikes, TTX, the iron chain
    node packs/neuron/lessons.test.mjs   # every lesson can actually be finished

No libraries, no install. They print what passed and exit non-zero on a failure.

## Where the science comes from

`packs/neuron/membrane.js` is NeuroSim's membrane maths, unchanged: the
Hodgkin-Huxley gating equations, the Nernst equation, leak conductances and
the Na+/K+ pump, in mV, ms, mS/cm^2 and mM. Two things were added: gating
rates scale with temperature (Q10 = 3, referenced to 37 C, so at 37 C the
numbers are NeuroSim's exactly), and myelination is sped up for teaching,
since the real thing takes days.

## Known simplifications

- Intracellular sodium creeps up over a long run: NeuroSim's pump is tuned
  for short runs and is a little slower than the sodium leak at rest. The
  "Why is the inside negative?" lesson says so rather than hiding it.
- Myelination runs far faster than the real thing, which takes days.
- Levels above the neuron are summary models, not simulations of their parts.

## Packs

The core is a universe, an Earth, particles and the laws that hold
everywhere. It loads on its own: open the page with every pack unticked and
you still get a universe with particles moving at whatever temperature it
has. Everything else is added on top.

    packs/core        the universe, the Earth, particles, the universal laws
    packs/proteins    a protein and the particles it is made of; goes anywhere
    packs/neuron      body, brain, neuron, membrane; asks for a protein inside
    packs/leaf        a small second pack, to show the same parts travel
    packs/load.js     builds a universe from the core plus a list of packs

A pack says what it needs, brings its own laws and its own lessons, and
attaches its levels inside a universe the core built. The neuron pack and
the leaf pack both put the same proteins pack inside themselves, in
completely different places, with no change to the engine.
