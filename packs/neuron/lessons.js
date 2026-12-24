// The lessons for this pack. A lesson is data, not code: a list of steps,
// each with something to set up, something to say, and a check that notices
// when the student has seen it happen. The engine knows nothing about them,
// so another teacher writes lessons by writing this file.
//
// A step can carry:
//   level  the level to look at
//   set    conditions to put in place, by the level that owns them
//   laws   laws to switch on or off
//   check  (engine) => true once the student has seen the point of the step
//   hint   what to try, shown under the text
//   solution  what to set if the student asks to be shown. A step with a
//          solution is one the student is meant to do themselves.

const membrane = (engine) => engine.root.find('membrane').state;
const brain = (engine) => engine.root.find('brain').state;

export const lessons = [
  {
    id: 'resting',
    title: 'Why is the inside negative?',
    blurb: 'Where the resting potential comes from, and what holds it there.',
    steps: [
      {
        title: 'The cell at rest',
        text: 'Nothing is stimulating this membrane. Potassium leaks out faster than sodium leaks in, and the pump pushes three sodium out for every two potassium it brings back. The inside settles near -70 mV.',
        level: 'membrane',
        set: { stim: 0 },
        laws: { 'sodium-pump': true, leak: true, 'sodium-channel': true, 'potassium-channel': true },
        check: (e) => membrane(e).V < -60 && membrane(e).V > -80,
        hint: 'Watch the voltage line settle, and look at the leak currents underneath it.',
      },
      {
        title: 'Stop the pump',
        text: 'Switch the Na+/K+ pump off. This is what ouabain does. The gradients the cell was living on start to run down, and sodium builds up inside.',
        laws: { 'sodium-pump': false },
        check: (e) => membrane(e).cin.Na > 12.5,
        hint: 'Watch the sodium inside climb. Nothing dramatic happens at once: a cell dies of this slowly.',
      },
      {
        title: 'Start it again',
        text: 'Switch the pump back on and it starts carrying sodium out again. The pump is not what makes the voltage moment to moment; it is what keeps the gradients that make the voltage possible. Note that sodium does not come all the way back down here: in this model the pump is a little slower than the leak at rest, so the inside creeps up over a long run. That is a simplification, and a good thing to argue about.',
        laws: { 'sodium-pump': true },
        check: (e) => (membrane(e).currents['Na+/K+ pump'] ?? 0) > 1,
        hint: 'Look for the Na+/K+ pump bar coming back on the outward side.',
      },
    ],
  },

  {
    id: 'action-potential',
    title: 'Threshold and the action potential',
    blurb: 'Find the current that fires the cell, and watch the gates do it.',
    steps: [
      {
        title: 'Not enough',
        text: 'Put 2 uA/cm2 through the electrode. The membrane depolarises a little and stops. Sodium channels are opening, but not enough of them to feed each other.',
        level: 'membrane',
        set: { stim: 2 },
        check: (e) => membrane(e).V > -70 && membrane(e).spikes === 0,
        hint: 'Watch the line lift off the resting level and stay there.',
      },
      {
        title: 'Find the threshold',
        text: 'Raise the electrode current until the cell fires. Somewhere around 6 uA/cm2 the sodium coming in beats the potassium going out, and the rise becomes unstoppable.',
        solution: { stim: 8 },
        check: (e) => membrane(e).spikes > 0,
        hint: 'Drag Electrode current up slowly and watch for the first spike.',
      },
      {
        title: 'Watch the gates',
        text: 'Turn the current up and keep firing. m opens fast and lets sodium in, h shuts behind it, and n opens late to bring the voltage back down. The bar for each gate is at the bottom of the stage.',
        set: { stim: 15 },
        check: (e) => membrane(e).rate > 10,
        hint: 'Slow the clock right down with the slow-motion slider to follow one spike.',
      },
    ],
  },

  {
    id: 'ttx',
    title: 'Block a channel',
    blurb: 'What a toxin does, and which part of the spike it takes away.',
    steps: [
      {
        title: 'Firing steadily',
        text: 'Start from a cell that is firing, so you can see what is lost.',
        level: 'membrane',
        set: { stim: 15 },
        laws: { 'sodium-channel': true, 'potassium-channel': true },
        check: (e) => membrane(e).rate > 10,
        hint: 'Wait for a steady rate.',
      },
      {
        title: 'Tetrodotoxin: block Nav',
        text: 'Switch off the voltage-gated sodium channels. This is what the pufferfish toxin does. The cell can still be pushed around by the electrode, but it cannot fire.',
        laws: { 'sodium-channel': false },
        check: (e) => membrane(e).rate === 0,
        hint: 'The spikes stop within a second. The voltage still moves: the electrode is still on.',
      },
      {
        title: 'TEA: block Kv instead',
        text: 'Put sodium channels back and switch off the voltage-gated potassium channels instead. Now the cell can rise but struggles to come back down.',
        laws: { 'sodium-channel': true, 'potassium-channel': false },
        check: (e) => membrane(e).V > -40,
        hint: 'Compare where the voltage sits with where it sat at the start.',
      },
    ],
  },

  {
    id: 'myelin',
    title: 'A change that travels',
    blurb: 'Change one thing in the body and follow it down to the channels and back up.',
    steps: [
      {
        title: 'Start the neuron firing',
        text: 'Go to the membrane and give it enough current to fire steadily. Activity is one of the things that asks for myelin.',
        level: 'membrane',
        set: { stim: 15 },
        check: (e) => membrane(e).rate > 10,
        hint: 'The chain panel shows the rate rising at the neuron above.',
      },
      {
        title: 'Give the body iron',
        text: 'Myelin is built from lipids, and the cells that build it need iron. Raise Iron available and watch myelin thicken in the brain, two levels above the channels you were just looking at.',
        set: { iron: 90 },
        check: (e) => brain(e).myelin > 0.5,
        hint: 'Watch the Brain row in the chain panel.',
      },
      {
        title: 'Take the heat away',
        text: 'The brain works its own temperature out from the heat it makes, so to choose it you have to hold it. Hold the brain at 25 C. The channels slow down, firing falls, and myelination almost stops: one number, felt at every level.',
        level: 'brain',
        hold: { temperature: 25 },
        check: (e) => membrane(e).rate < 40,
        hint: 'The gates themselves are slower now, not just the myelin.',
      },
    ],
  },
];
