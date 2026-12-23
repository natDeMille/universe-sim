// The membrane biophysics, carried over from NeuroSim (NEUR 2201) unchanged.
//
// Units are NeuroSim's, which are the ones the textbook uses:
//   mV, ms, mS/cm^2, uA/cm^2 (positive = outward), mM.
// The engine counts time in seconds, so each law converts once, at the top of
// its step. Nothing here knows the engine exists.

export const Z = { Na: 1, K: 1, Cl: -1, Ca: 2 };
export const CM = 1.0;                  // uF/cm^2
export const K_CONC = 0.00002;          // mM per (uA/cm^2 * ms), inside
export const K_OUT = 0.0006;            // the outside shell fills faster
export const REFERENCE_C = 37;          // the temperature NeuroSim assumed

export const CONC_IN = { Na: 12, K: 140, Cl: 7, Ca: 0.0001 };
export const CONC_OUT = { Na: 145, K: 4, Cl: 120, Ca: 2 };
export const G_LEAK = { K: 0.12, Na: 0.07, Cl: 0.05 };
export const G_NA = 120;
export const G_K = 36;
export const PUMP_MAX = 5.0;

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// RT/F in mV. 8.314 J/(mol K), 96485 C/mol; ~26.7 mV at 37 C.
export const rtOverF = (kelvin) => (8.314 * kelvin) / 96485 * 1000;

export function nernst(ion, cout, cin, kelvin) {
  return (rtOverF(kelvin) / Z[ion]) * Math.log(Math.max(cout, 1e-9) / Math.max(cin, 1e-9));
}

// Hodgkin-Huxley gating. vtrap keeps the rate finite where the formula is 0/0.
const vtrap = (x, y) => (Math.abs(x / y) < 1e-6 ? y * (1 - x / y / 2) : x / (Math.exp(x / y) - 1));
export const aM = (V) => 0.1 * vtrap(-(V + 40), 10);
export const bM = (V) => 4 * Math.exp(-(V + 65) / 18);
export const aH = (V) => 0.07 * Math.exp(-(V + 65) / 20);
export const bH = (V) => 1 / (1 + Math.exp(-(V + 35) / 10));
export const aN = (V) => 0.01 * vtrap(-(V + 55), 10);
export const bN = (V) => 0.125 * Math.exp(-(V + 65) / 80);

// One gate, stepped exactly over dt rather than by Euler, so a coarse step
// cannot overshoot.
export function gateStep(x, a, b, dt) {
  const tau = 1 / (a + b);
  const inf = a * tau;
  return inf + (x - inf) * Math.exp(-dt / tau);
}

// Gates open and shut faster when the cell is warmer. Q10 = 3, the usual
// value for channel gating, referenced to the 37 C NeuroSim ran at: at 37 C
// this is 1 and the maths is NeuroSim's exactly.
export const q10 = (celsius) => Math.pow(3, (celsius - REFERENCE_C) / 10);

// A membrane sitting at rest, with the gates already at their steady values.
export function restingMembrane(V = -70) {
  return {
    V,
    m: aM(V) / (aM(V) + bM(V)),
    h: aH(V) / (aH(V) + bH(V)),
    n: aN(V) / (aN(V) + bN(V)),
    cin: { ...CONC_IN },
    cout: { ...CONC_OUT },
    currents: {},          // part name -> uA/cm^2, filled by the laws each step
    E: {},                 // ion -> mV, worked out before the laws run
    spikes: 0,
    spikeTimes: [],        // ms, the last second of them
    rate: 0,               // Hz
    t: 0,                  // ms since the run started
  };
}

// Add a current through one part of the membrane. g in mS/cm^2, fractions say
// which ions carry it.
export function conduct(state, part, g, ions) {
  for (const ion in ions) {
    const I = g * ions[ion] * (state.V - state.E[ion]);
    state.currents[part] = (state.currents[part] || 0) + I;
    state.ionFlux = state.ionFlux || {};
    state.ionFlux[ion] = (state.ionFlux[ion] || 0) + I;
  }
}
