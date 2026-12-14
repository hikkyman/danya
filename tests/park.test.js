import test from 'node:test';
import assert from 'node:assert/strict';
import { parkAt, inPark, noTraffic, parkTurn, parkRow, meetsWalker, SHORTCUT, LAP } from '../src/park-route.js';
import { clearForJet } from '../src/jetpack.js';

test('same entrance, turn, exit and traffic buffers on both starts and repeated laps', () => {
  for (const offset of [0, SHORTCUT]) for (let lap = 0; lap < 4; lap++) {
    const gate = lap * LAP + (offset ? 200 : 640);
    const pos = d => parkAt(offset + gate + d);
    assert.equal(pos(0), 0);
    assert.ok(parkTurn(pos(-90)).slope > 0 && parkTurn(pos(710)).slope < 0);
    assert.equal(parkTurn(pos(0)), null);
    assert.equal(inPark(pos(-141)), false);
    assert.equal(inPark(pos(780)), false);
    for (let m = -140; m < 780; m++) assert.ok(inPark(pos(m)) && noTraffic(pos(m)));
    assert.ok(!noTraffic(pos(850)));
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
