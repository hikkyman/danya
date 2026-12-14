import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { clearForJet, speedFactor, advancePack } from '../src/jetpack.js';

const item = (x, z, type='vehicle', halfLen=2) => ({ position:{ x, z }, userData:{ type, halfLen, height:2 } });
test('a jet gives exactly double speed, including with a cocktail', () => {
  assert.equal(speedFactor(true, 0), 2);
  assert.equal(speedFactor(true, 1.45), 2);
  assert.equal(speedFactor(false, 1.45), 1.45);
  assert.equal(speedFactor(false, 0), 1);
});
test('clear by bumper, not centre, and keep the other lanes, coins and bonuses', () => {
  assert.ok(clearForJet(item(0,-10,'vehicle',6),0,5));
  assert.ok(clearForJet(item(0,-4.9,'barrier',0),0,5));
  assert.ok(clearForJet(item(-3.2,-4,'gate',0),-3.2,5));
  for (const v of [item(3.2,-2),item(-3.2,0),item(0,-7.1),item(0,4),item(0,-1,'coin'),item(0,-2,'bonus')])
    assert.equal(clearForJet(v,0,5),false);
  assert.equal(clearForJet(item(0,-4),0,1),false);
  assert.equal(clearForJet(item(0,-1),0,0),false);
});
test('thrown pack stays above asphalt after turning, bounces and settles', () => {
  const pack = new THREE.Mesh(new THREE.BoxGeometry(.7,.8,.4));
  pack.position.set(0,1.55,0);
  const motion = {vy:1,age:0,base:pack.quaternion.clone(),spin:1};
  let rebounds=0;
  for(let i=0;i<120;i++) {
    const vy=motion.vy;
    advancePack(pack,motion,1/120,.006,[]);
    assert.ok(new THREE.Box3().setFromObject(pack).min.y>=-1e-6);
    if(vy<0 && motion.vy>0) rebounds++;
  }
  assert.ok(rebounds>=1);
  assert.equal(motion.vy,0);
  assert.ok(new THREE.Box3().setFromObject(pack).min.y<.05);
});
test('a following car cannot swallow the pack', () => {
  const pack = new THREE.Mesh(new THREE.BoxGeometry(.7,.8,.4));
  pack.position.set(0,1.5,0);
  const motion = {vy:1,age:0,base:pack.quaternion.clone(),spin:1};
  for(let i=0;i<65;i++) {
    advancePack(pack,motion,1/90,.055,[item(0,3.6)]);
    assert.ok(new THREE.Box3().setFromObject(pack).max.z<=1.61);
  }
});
