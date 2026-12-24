// @ts-check
// The cloth interface the 3D thread preview draws and simulates through. The preview never imports a cloth module
// directly: it is given a factory that returns an object with these members.
import {createCloth, clothIndices, CLOTH_RIM} from './clothSim.js';

/**
 * @typedef {Object} ClothSurface
 * @property {number} n Points along each side of the grid.
 * @property {number} count Points in the grid (n × n).
 * @property {number} rim Millimetres the visible cloth extends past the hoop's edge.
 * @property {boolean} active True while the surface moves or is pressed, so it has to be drawn again.
 * @property {(px: number, py: number) => void} press Starts a press at (px, py) mm, or moves it there while held.
 * @property {() => void} release Lifts the press.
 * @property {() => void} wave Sets the whole piece travelling in one swell.
 * @property {() => number} low The point of greatest height in mm, signed; zero when flat.
 * @property {(seconds: number) => void} step Advances the simulation by `seconds`.
 * @property {(px: number, py: number) => number} heightAt Height in mm at a point of the plane.
 * @property {(px: number, py: number) => number} stiffnessAt Stiffness at a point of the plane: 1 is bare cloth, more is embroidered.
 * @property {(segments: ArrayLike<number>) => void} setThreadDensity Sets how stiff each part of the cloth is from the thread laid on it.
 * @property {(out: Float32Array) => Float32Array} vertices Writes six numbers per point (position and normal) into `out`.
 * @property {() => Uint32Array} indices Triangle indices for the grid, matching the order of `vertices`.
 * @property {(segments: Float32Array, samples?: number, out?: Float32Array) => Float32Array} threadPoints
 *   Height and position of each stitch segment's ends, sampled along the cloth.
 */

/**
 * The flat Tensa cloth: a pinned grid the hoop holds, delegating every call to `createCloth` in clothSim.js.
 * @param {{hoopW: number, hoopH: number}} options
 * @returns {ClothSurface}
 */
export function createTensaCloth({hoopW, hoopH}) {
  const cloth = createCloth({hoopW, hoopH});
  return {
    get n() { return cloth.n; },
    get count() { return cloth.count; },
    rim: CLOTH_RIM,
    get active() { return cloth.active; },
    press(px, py) { cloth.press(px, py); },
    release() { cloth.release(); },
    wave() { cloth.wave(); },
    low() { return cloth.low(); },
    step(seconds) { cloth.step(seconds); },
    heightAt(px, py) { return cloth.heightAt(px, py); },
    stiffnessAt(px, py) { return cloth.stiffnessAt(px, py); },
    setThreadDensity(segments) { cloth.setThreadDensity(segments); },
    vertices(out) { return cloth.vertices(out); },
    indices() { return clothIndices(cloth.n); },
    threadPoints(segments, samples = 1, out) { return cloth.threadPoints(segments, samples, out); },
  };
}
