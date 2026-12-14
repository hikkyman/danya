import test from 'node:test';
import assert from 'node:assert/strict';
import { firstGate, nextGate, parkRow, inPark, noTraffic, parkTurn, meetsWalker, ENTRY, EXIT, SHORT_TURN, cornerPose, TURN_RADIUS, TURN_LENGTH, TURN_LEAD, CROSS_CENTER,
  MERGE, SPLIT, laneX, onCycleway, CITY_LANES, PARK_LANES, profile, WAVES } from '../src/park-route.js';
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

test('automatic right turn is tangent to both streets and fits the intersection', () => {
  const end = cornerPose(TURN_LENGTH);
  assert.deepEqual(cornerPose(-8), {x:0, z:8, angle:0});
  assert.equal(end.angle, Math.PI / 2);
  assert.ok(Math.abs(end.x - CROSS_CENTER) < 1e-10 && end.z === -CROSS_CENTER);
  assert.ok(Math.abs(cornerPose(TURN_LENGTH+5).x - end.x - 5) < 1e-10);
  for (let k=0; k<=TURN_LENGTH; k++) {
    const { x, z, angle } = cornerPose(k);
    const next = cornerPose(k+.01);
    assert.ok(Math.abs(Math.hypot(next.x-x, next.z-z) - .01) < 1e-6);
    if (k < TURN_LEAD || k > TURN_LENGTH-TURN_LEAD) continue;
    for (const lane of CITY_LANES) {
      const r = Math.hypot(x+lane*Math.cos(angle)-TURN_RADIUS, z+lane*Math.sin(angle)+TURN_LEAD);
      assert.ok(Math.abs(r-(TURN_RADIUS-lane)) < 1e-8);
    }
  }
});

test('three city lanes merge into two signed cycle lanes and split back smoothly', () => {
  assert.equal(onCycleway(ENTRY),false);
  assert.equal(onCycleway(ENTRY+TURN_LENGTH),true);
  assert.equal(onCycleway(EXIT),false);
  for (const lane of [0,1,2]) {
    assert.equal(laneX(lane,MERGE),CITY_LANES[lane]);
    for (const p of [-140,-80,0,275,600,740])
      assert.equal(laneX(lane,p),PARK_LANES[Math.min(1,lane)]);
    assert.equal(laneX(lane,SPLIT),CITY_LANES[lane]);
  }
  for(let t=MERGE;t<=SPLIT;t+=.5) {
    assert.ok(laneX(1,t)-laneX(0,t)>=3.19);
    for(const lane of [0,1])assert.ok(Math.abs(laneX(lane,t)-laneX(lane,t-.5))<.14);
  }
});

test('long park bends and grades join level, with two 10 m crests', () => {
  const [bend,hill]=WAVES;
  for(const w of WAVES) {
    for(const at of [-140,0,678,EXIT])assert.deepEqual(profile(at,w),{offset:0,slope:0,curvature:0});
    for(let p=0;p<=670;p++) {
      const rate=(profile(p+.01,w).offset-profile(p-.01,w).offset)/.02;
      assert.ok(Math.abs(rate-profile(p,w).slope)<.00002);
      assert.ok(Math.abs(profile(p,bend).curvature)<1/170);
      assert.ok(Math.abs(profile(p,hill).slope)<.106);
    }
  }
  for(const top of [196,496]) {
    assert.equal(profile(top,hill).offset,10);
    assert.ok(profile(top-75,hill).slope>.1 && profile(top+75,hill).slope<-.1);
  }
});

test('always an adjacent or unchanged safe lane, walkers and prams never use the coin line', () => {
  let n = 582;
  const rng = () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let run = 0; run < 200; run++) {
    let previous = 1;
    const directions = new Set();
    for (let block = 2; block <= 16; block++) {
      const { free, people } = parkRow(block, previous, rng);
      assert.ok(Math.abs(free - previous) <= 1 && free >= 0 && free <= 1);
      assert.equal(people.length,1);
      assert.equal(people[0].lane,1-free);
      if(people[0].cyclist) assert.equal(people[0].toward, people[0].lane===0);
      assert.equal(new Set([free, ...people.map(p => p.lane)]).size, people.length + 1);
      if (block === 2) assert.ok(people[0].pram);
      if(people[0].cyclist)directions.add(people[0].toward);
      previous = free;
    }
    assert.equal(directions.size,2);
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
