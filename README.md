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

## Heat, and how a value gets decided

Laws are the same everywhere; each level keeps its own state; and only real
things cross between levels. Heat goes from hot to cold, so a warm body sends
heat out to the Earth around it, not the other way.

Each value at a level is decided in one of three ways:

- **worked out** from a store, the way the Earth's temperature follows from
  sunlight coming in and infrared going out;
- **shared** with the level around it, because it is the same stuff: a neuron
  is far too small to differ from the brain it sits in;
- **held** by a person or a thermostat, and the engine records what holding it
  took, which is what a body's thermostat is doing when the room turns cold.

A **Store** holds an amount of something real (joules now; moles and coulombs
later) and the level's value follows from it. Flows are worked out **once**, at
the boundary, and handed to both sides. When each side worked out the same flow
for itself, energy appeared from nowhere whenever two levels ran at different
speeds. `engine.ledger` reports heat in, heat out, what a thermostat put in,
what is now stored, and the error between them; a test keeps it at zero.

## Dials, not just switches

Switching a universal law off ends everything that needed it, which teaches one
thing once. A law can also say `adjustable: true`, and then it is told
`ctx.strength` (0 to 1) and does that much of its work. At 0 it provides
nothing, the same as being switched off. `engine.setStrength(law, fraction)`
moves it; the page gives any adjustable law a dial.

`engine.strain()` says whether each level is **steady**, **straining** or
**failing**, by comparing it with itself a while ago. A firing cell swings a
hundred millivolts every few milliseconds, so instants say nothing: each
level's numbers are averaged over stretches of simulated time and those
averages are compared. A level that cannot run at all is failing; one whose
averages are drifting is straining; one whose activity has stopped has failed.
A level can name its bookkeeping in `counters` (a clock, a tally) so that it is
left out, and give its numbers readable words in `names`.

**What the sodium pump actually does here.** Turning the pump down at rest
works as you would hope: sodium creeps in at 0.06 mM/s at full strength, 0.12
at half and 0.19 at none, the resting potential sags from -68.9 to -67.3 mV,
and the membrane reads steady, straining, straining. Under a steady electrode
current it is different: the cell loads sodium and falls silent after 15 to 25
seconds **at any pump strength**, and a weaker pump actually buys more spikes,
because this pump is electrogenic and its outward current also brakes the cell.
That is a property of NeuroSim's numbers, where each spike moves about 1 mM of
sodium and a real cell moves about 0.01 mM. Watching the rundown needs the
clock at real time; at the membrane's default slow motion it takes far too long.

## How far a change reaches

Everything in a universe is connected, so the useful question is not whether a
change reaches a level but how much of it arrives. Let go of a slider and
`engine.reach(level, key)` runs the universe twice, once as it is and once with
the change, compares what every level reports, and puts everything back. Each
level comes back as **direct** (its own readings moved), **buffered** (it held
steady, but its thermostat is working harder), **faint** or **none**, and the
rail marks them. Nothing is written down in advance, so it works for any
condition in any pack: raise the sunlight and the Earth lights up while the
body does not, until you switch its thermostat off.

## Choosing a universe

The first page lists the universes in `packs/universes.js`. Each is data: which
laws are off, which conditions differ, and the level to open on. The engine
works out what survives, so a card never claims a result. Only our universe has
lessons, because they are written for the real laws. The class page is a sample
from `ui/sample-class.js`: no accounts, nothing stored.

The address says where you are: `#explore`, `#browse`, `#class`, `#u/hot-earth`,
`#u/ours/neuron`, `#lessons/resting`.

## Choosing lessons

The button in the header names the lesson you are on and opens a drawer with
the ones you have added, grouped by the pack they come from. Browse is where
more are found. What you add and finish is kept in the browser. The packages on
Browse are examples from `ui/browse-examples.js`: they show where posted
packages would go, and do not run yet.

## Build order

1. Repo and a page that loads
2. The engine: levels, laws, conditions, step
3. The neuron pack: the real maths from NeuroSim
4. The workspace: zoom, selection, the inspector
5. One cross-level chain, demonstrated end to end
6. Three lessons on top
7. Heat really moving between levels, and showing how far a change reaches
   ← **here**. Diffusion and charge move onto
   the same boundary code next, then chemical reactions and gravity.

## Designing a neuron

`#design` opens a network of 18 neurons. Open one, pick its type, choose any of
31 parts and change it; the strip at the bottom follows what that sets off.

- `packs/neuron/anatomy.js` holds the types, the parts and the laws. Each law is
  one entry saying what it depends on, so the path of a change is worked out
  from that list and never written by hand. A part with no law says so.
- `ui/neuron-art.js` holds the drawings, and `ui/design.js` the page.
- Firing is run 8 times with different random nudges. A change only counts when
  it is bigger than the spread between those runs.

It uses its own fast summary model and does **not** feed the universe yet: a
neuron designed here does not appear when you enter one. "Ask AI what else"
shows ready-made example ideas; there is no AI behind it.

## Tests

    node engine/engine.test.mjs          # the engine: units, locking, substeps, save, rewind
    node packs/packs.test.mjs            # the core stands alone, packs plug in and come out
    node packs/universes.test.mjs        # each universe you can choose really changes something
    node ui/my-lessons.test.mjs          # added and finished lessons are remembered
    node packs/neuron/pack.test.mjs      # the neuron: resting potential, spikes, TTX, the iron chain
    node packs/neuron/lessons.test.mjs   # every lesson can actually be finished
    node packs/neuron/anatomy.test.mjs   # the designer: textbook directions, and no false alarms

No libraries, no install. They print what passed and exit non-zero on a failure.

## Where the science comes from

`packs/neuron/membrane.js` is NeuroSim's membrane maths, unchanged: the
Hodgkin-Huxley gating equations, the Nernst equation, leak conductances and
the Na+/K+ pump, in mV, ms, mS/cm^2 and mM. Two things were added: gating
rates scale with temperature (Q10 = 3, referenced to 37 C, so at 37 C the
numbers are NeuroSim's exactly), and myelination is sped up for teaching,
since the real thing takes days.

## Where the heat numbers come from

- **Earth**: 240 W absorbed per square metre and a 15 C average surface, from
  NASA's energy budget. The greenhouse setting (0.385) is what holds back
  enough infrared to give 15 C; turn it to zero and the surface works out at
  about -18 C, which is what it would really be.
- **Body**: about 100 W at rest, of which the brain makes about 15 W and hands
  to the body across their boundary. 70 kg, 3,500 J per kg per K.
- **Brain**: 0.66 J per gram per minute, about 15 W for 1.4 kg, which leaves it
  roughly half a degree above the body.

## Known simplifications

- Intracellular sodium creeps up over a long run: NeuroSim's pump is tuned
  for short runs and is a little slower than the sodium leak at rest. The
  "Why is the inside negative?" lesson says so rather than hiding it.
- In the neuron designer, directions follow the textbook but the exact amounts
  come from simplified formulas, not measurements.
- Myelination runs far faster than the real thing, which takes days.
- Levels above the neuron are summary models, not simulations of their parts.
- The body, brain and Earth are treated as evenly warm lumps, each with one
  temperature, and their heat loss is set so that they balance where they
  really sit. The times they take are the right order, not medical figures.
- Thermodynamics is not a rule a single particle follows: it appears when
  there are a lot of them. The particle level is where you can watch it fail,
  not where the law lives.
- The membrane is only accurate up to about 25 ms per update, because the
  engine caps how many substeps it takes. Past that a level is marked coarse
  and the page says so.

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
