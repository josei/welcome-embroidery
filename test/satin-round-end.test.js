import {test} from 'node:test';
import assert from 'node:assert/strict';
import {packThreadBuffers, SHOULDER_STATIONS, shoulderStationMm, satinEndSink} from '../src/threadBuffers.js';
import {SHOULDER_MM, shoulderHeight, needleDip} from '../src/threadPieces.js';

// One satin tube with the given real ends (1 at a side that is a real end), built the way the 3D preview builds its buffers.
function tube(startCap, endCap) {
  const caps = new Float32Array([startCap, endCap]);
  return packThreadBuffers(new Uint8Array([1]), caps, new Float32Array([0, 0, 0]));
}

// The triangles whose three corners all lie on stations from `lo` to `hi` of one tube (its corners are station-major, eight a station).
function trianglesWithin(buffers, lo, hi) {
  const ringSize = 8;
  const stationOf = (/** @type {number} */ c) => Math.floor(c / ringSize);
  let count = 0;
  for (let t = 0; t < buffers.indices.length; t += 3) {
    const stations = [buffers.indices[t], buffers.indices[t + 1], buffers.indices[t + 2]].map(stationOf);
    if (stations.every((s) => s >= lo && s <= hi)) count++;
  }
  return count;
}

test('a satin tube is built on ten stations: a real end sits at each side of its grid', () => {
  const buffers = tube(1, 1);
  assert.equal(buffers.corners.length / 2, 10 * 8, 'ten stations of eight corners');
});

test('a satin real end has one fan and two full bands: 40 triangles from its start to the shoulder top', () => {
  // Stations 1 (the real start) to 4 (the shoulder's top): the fan at the real start and the two bands above it.
  assert.equal(trianglesWithin(tube(1, 0), 1, 4), 40);
  assert.equal(trianglesWithin(tube(0, 0), 1, 4), 48, 'without a real end the same stations hold three full bands');
});

test('a satin tube with a real end at each side has 96 triangles, and one with none has 112', () => {
  assert.equal(tube(1, 1).indices.length / 3, 96);
  assert.equal(tube(0, 0).indices.length / 3, 112);
  assert.equal(tube(1, 0).indices.length / 3, 104);
});

test('a straight ribbon still has six stations and ten triangles', () => {
  const ribbon = packThreadBuffers(new Uint8Array([0]), new Float32Array([1, 1]), new Float32Array([0, 0, 0]));
  assert.equal(ribbon.indices.length / 3, 10);
  assert.equal(ribbon.corners.length / 2, 12);
});

test('the shoulder stations go from the real end to the shoulder top in three segments', () => {
  const stations = [];
  for (let j = 0; j <= SHOULDER_STATIONS + 1; j++) stations.push(shoulderStationMm(j, SHOULDER_MM));
  assert.equal(SHOULDER_STATIONS, 2, 'two stations between the end and the top give three segments');
  assert.equal(stations[0], 0, 'the first station is the real end');
  assert.ok(Math.abs(stations.at(-1) - SHOULDER_MM) < 1e-12, 'the last is the shoulder\'s top');
  for (let j = 1; j < stations.length; j++) assert.ok(stations[j] > stations[j - 1], 'stations rise along the thread');
});

test('a short piece caps its shoulder stations at half its length', () => {
  assert.ok(Math.abs(shoulderStationMm(SHOULDER_STATIONS + 1, 0.1) - 0.1) < 1e-12);
});

test('a chord between two shoulder stations stays within 4% of the quarter-round\'s radius', () => {
  // The quarter-round is a circle of radius 1 about (1, 0) in units of SHOULDER_MM and the full height.
  const stations = [];
  for (let j = 0; j <= SHOULDER_STATIONS + 1; j++) stations.push(shoulderStationMm(j, SHOULDER_MM));
  let worst = 0;
  for (let j = 1; j < stations.length; j++) {
    const a = [stations[j - 1] / SHOULDER_MM, shoulderHeight(stations[j - 1])];
    const b = [stations[j] / SHOULDER_MM, shoulderHeight(stations[j])];
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    worst = Math.max(worst, 1 - Math.hypot(mx - 1, my));
  }
  assert.ok(worst < 0.04, `the worst chord sags ${worst} of the radius`);
});

test('a real end\'s sink is zero at the tip and rises with its round cap', () => {
  assert.equal(satinEndSink(0), 0, 'the sink is gone at the tip, where the cap has no height');
  assert.ok(satinEndSink(0.05) > 0, 'the sink is back above zero once the cap has risen');
  assert.ok(satinEndSink(0.05) < needleDip(0.05), 'the cap holds the sink shallower than the plain taper');
  assert.equal(satinEndSink(SHOULDER_MM), 0, 'the sink is gone at the end of the taper');
});
