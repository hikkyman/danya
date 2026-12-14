import test from 'node:test';
import assert from 'node:assert/strict';
import { parkingPlan } from '../src/parking.js';

test('the car park occupies both sides of the two approach blocks only', () => {
  for (const id of [-3, 0, 1]) assert.deepEqual(parkingPlan(id), []);
  for (const id of [-2, -1]) {
    const spaces = parkingPlan(id);
    assert.deepEqual(spaces, parkingPlan(id));
    for (const side of [-1,1]) {
      const bank = spaces.filter(s => s.side === side);
      assert.equal(bank.length, 32);
      assert.ok(bank.some(s => !s.car) && bank.some(s => s.car));
    }
  }
});

test('parking bays clear the 7.6 m cycleway and do not overlap each other', () => {
  for (const id of [-2,-1]) {
    const spaces = parkingPlan(id);
    for (const [i, s] of spaces.entries()) {
      assert.ok(Math.abs(s.x) - s.width/2 >= 3.8 + 3.5);
      assert.ok(Math.abs(s.z) + s.depth/2 <= 20);
      if (s.car) assert.ok(Math.abs(s.car.offset) + 1.11 < s.width/2);
      for (const t of spaces.slice(i + 1))
        assert.ok(Math.abs(s.x - t.x) >= s.width-1e-6 || Math.abs(s.z - t.z) >= s.depth);
    }
  }
});
