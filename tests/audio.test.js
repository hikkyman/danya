import test from 'node:test';
import assert from 'node:assert/strict';
import { hornCandidate, atCrosswalk, trafficMix } from '../src/audio.js';

const car = (x, z, data = {}, id = 7) => ({ id, position: { x, z }, userData: { type: 'vehicle', halfLen: 2, moving: true, ...data } });
test('bell can only ring when a wheel reaches a marked zebra, once per pass', () => {
  assert.ok(atCrosswalk(true, -2, 0.5, 0));
  for (const args of [[false,-2,.5,0],[true,-4,1,0],[true,-1,.5,0],[true,-2,.5,1],[true,0,2,0]]) {
    assert.equal(atCrosswalk(...args), false);
  }
});
test('a driver reacts only to an actual cut-in, not a far or parked car', () => {
  const near = car(-3.2, -10, { oncoming: true, moving: false });
  assert.equal(hornCandidate([near], -3.2, 0, 18), near);
  assert.equal(hornCandidate([car(3.2,5)],3.2,0,18)?.position.z,5);
  for (const v of [car(0,-7),car(-3.2,-50),car(-3.2,-9,{moving:false}),car(-3.2,-9,{flung:{}}),car(-3.2,-7,{halted:true}),car(-3.2,-6,{waiting:true})])
    assert.equal(hornCandidate([v],-3.2,0,18),undefined);
  assert.equal(hornCandidate([near],-3.2,3,18),undefined);
});
test('the same car recedes, pans and drops in pitch, trucks have a separate engine', () => {
  const left = trafficMix(car(-3.2,-4),0);
  const right = trafficMix(car(3.2,8),0);
  assert.ok(left.gain>right.gain && left.pan<0 && right.pan>0 && left.rate>right.rate);
  assert.ok(left.gain<0.14);
  assert.notEqual(left.rate,trafficMix(car(-3.2,-4,{},10),0).rate);
  assert.notEqual(left.sound,trafficMix(car(3,-4,{halfLen:6}),0).sound);
  assert.equal(trafficMix(car(-3,-55),0),null);
  assert.equal(trafficMix(car(-3,-5,{flung:{}}),0),null);
});
