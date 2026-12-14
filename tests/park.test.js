import test from 'node:test';
import assert from 'node:assert/strict';
import { firstGate, nextGate, parkRow, inPark, noTraffic, parkTurn, meetsWalker, ENTRY, EXIT, SHORT_TURN, cornerPose, TURN_RADIUS, TURN_LENGTH } from '../src/park-route.js';
import { clearForJet } from '../src/jetpack.js';

test('turn starts at a new 2000–2500 m mark, never at the former 640 m gate', () => {
  for (let i = 0; i <= 500; i++) {
    const rand = () => (i + .5) / 501;
    let gate = firstGate(false, rand);
    assert.equal(gate + ENTRY, 2000 + i);
    assert.ok(!inPark(640 - gate));
    for (let lap = 0; lap < 4; lap++) {
      const next = nextGate(gate, rand);
      assert.ok(next - gate >= 2000 && next - gate <= 2500);
      assert.equal((next-gate)%40, 0);
      gate = next;
    }
  }
  assert.equal(firstGate(true) + ENTRY, SHORT_TURN);
  assert.ok(!inPark(ENTRY-1) && !inPark(EXIT));
  assert.ok(parkTurn(710).slope < 0);
  for (let p = ENTRY; p < EXIT; p++) assert.ok(inPark(p) && noTraffic(p));
});

test('automatic right turn is tangent to both streets and preserves three clear lanes', () => {
  const end = cornerPose(TURN_LENGTH);
  assert.deepEqual(cornerPose(-8), {x:0, z:8, angle:0});
  assert.equal(end.angle, Math.PI / 2);
  assert.ok(Math.abs(end.x - TURN_RADIUS) < 1e-10 && end.z === -TURN_RADIUS);
  assert.equal(cornerPose(TURN_LENGTH+5).x, end.x+5);
  for (let k=0; k<=TURN_LENGTH; k++) {
    const { x, z, angle } = cornerPose(k);
    const next = cornerPose(k+.01);
    assert.ok(Math.abs(Math.hypot(next.x-x, next.z-z) - .01) < 1e-6);
    for (const lane of [-3.2,0,3.2]) {
      const r = Math.hypot(x+lane*Math.cos(angle)-TURN_RADIUS, z+lane*Math.sin(angle));
      assert.ok(Math.abs(r-(TURN_RADIUS-lane)) < 1e-8);
    }
  }
});

test('always an adjacent or unchanged safe lane, walkers and prams never use the coin line', () => {
  let n = 582;
  const rng = () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let run = 0; run < 200; run++) {
    let previous = 1;
    for (let block = 2; block <= 16; block++) {
      const { free, people } = parkRow(block, previous, rng);
      assert.ok(Math.abs(free - previous) <= 1 && free >= 0 && free <= 2);
      assert.ok(people.length >= 1 && people.length <= 2);
      assert.equal(new Set([free, ...people.map(p => p.lane)]).size, people.length + 1);
      if (block === 2) assert.ok(people[0].pram);
      previous = free;
    }
  }
});

test('pram extends contact, jump clears, jet clears nearest edge only on current lane', () => {
  assert.ok(meetsWalker(.4, 1.5, 0, true));
  assert.ok(!meetsWalker(.4, 1.5, 0, false));
  assert.ok(!meetsWalker(.4, .2, 2, true));
  const walker = { position: { x: 0, z: -5.6 }, userData: { type: 'ped', pram: true } };
  assert.ok(clearForJet(walker, 0, 5));
  assert.ok(!clearForJet(walker, 3.2, 5));
});
