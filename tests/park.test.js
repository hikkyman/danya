import test from 'node:test';
import assert from 'node:assert/strict';
import { firstGate, nextGate, parkRow, inPark, noTraffic, junctionAt, RETURN_START, meetsWalker, ENTRY, EXIT, makeRoute, LOOP_START, ROUTE_RESET, DRAW_AHEAD, cornerPose, TURN_RADIUS, TURN_LENGTH, TURN_LEAD, CROSS_CENTER,
  MERGE, SPLIT, laneX, onCycleway, CITY_LANES, PARK_LANES, terrain, bendsAt, HILLS, DESCENTS, DROP_LENGTH, EASING_LENGTH, originalStation, speedAtTurn } from '../src/park-route.js';
import { clearForJet } from '../src/jetpack.js';

test('turn starts at a new 2000–2500 m mark, never at the former 640 m gate', () => {
  for (let i = 0; i <= 500; i++) {
    const rand = () => (i + .5) / 501;
    let gate = firstGate(rand);
    assert.equal(gate + ENTRY, 2000 + i);
    assert.ok(!inPark(640 - gate));
    for (let lap = 0; lap < 4; lap++) {
      const route = makeRoute(rand);
      const next = nextGate(gate, route, rand);
      assert.ok(next - gate >= 2000 && next - gate <= 2500);
      assert.equal((next-gate-route.extra)%40, 0);
      gate = next;
    }
  }
  assert.ok(!inPark(ENTRY-1) && !inPark(EXIT));
  assert.deepEqual(junctionAt(ENTRY), {start:ENTRY,direction:1});
  assert.deepEqual(junctionAt(EXIT), {start:RETURN_START,direction:-1});
  for (let p = ENTRY; p < EXIT; p++) assert.ok(inPark(p) && noTraffic(p));
});

test('each of 501 lengths is measured from the gate up to the left turn', () => {
  for(let i=0;i<=500;i++) {
    const route=makeRoute(()=> (i+.5)/501);
    assert.equal(route.length,1000+i);
    assert.equal(route.station(0),0);
    assert.equal(route.station(route.length),RETURN_START);
    assert.equal(route.station(route.exit),EXIT);
    assert.ok(inPark(route.station(route.exit-.01)));
    assert.ok(!inPark(route.station(route.exit)));
    assert.equal(junctionAt(route.station(route.length)).direction,-1);
    assert.ok(onCycleway(route.station(route.length-17)));
    assert.ok(!onCycleway(route.station(route.length-16)));
    let edge=LOOP_START;
    for(const [start,section] of route.sections) {
      assert.equal(start,edge);
      assert.ok(section.span>=20 && section.span<=59);
      assert.equal(route.station(start+section.span/2), LOOP_START);
      edge+=section.span;
    }
    assert.equal(edge,LOOP_START+route.extra);
    for (const at of [LOOP_START,edge]) {
      assert.ok(Math.abs(route.terrainAt(at).slope)<1e-8);
      assert.ok(Math.abs(route.bendAt(at).slope)<1e-8);
      assert.ok(Math.abs(route.terrainAt(at+.001).offset-route.terrainAt(at-.001).offset)<1e-7);
    }
    assert.equal(route.terrainAt(400).pitch,-Math.PI/4);
    assert.equal(route.terrainAt(840+route.extra).pitch,-50*Math.PI/180);
  }
});

test('after every park length the next entry aligns with the road beyond the loaded city', () => {
  const gate=2435;
  for(let i=0;i<=500;i++) {
    const route=makeRoute(()=> (i+.5)/501);
    for(const chance of [0,.5,1-Number.EPSILON]) {
      const next=nextGate(gate,route,()=>chance);
      assert.ok(next-gate>=2000 && next-gate<=2500);
      assert.equal((next-gate-route.extra)%TURN_LENGTH,0);
      assert.ok(next+ENTRY-100 >= gate+route.exit+ROUTE_RESET+DRAW_AHEAD);
    }
  }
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

test('the left exit turns onto a parallel city road with no position or heading jump', () => {
  assert.equal(RETURN_START + TURN_LENGTH, EXIT);
  for (let k = -4; k <= TURN_LENGTH + 4; k += .125) {
    const at = RETURN_START + k;
    const {start, direction} = junctionAt(at);
    const pose = cornerPose(at-start, direction);
    const right = cornerPose(k);
    assert.ok(Math.abs(pose.x + right.x) < 1e-8);
    assert.equal(pose.z, right.z);
    assert.ok(Math.abs(pose.angle + right.angle) < 1e-8);
    assert.ok(noTraffic(at));
    const next = cornerPose(k+.001, direction);
    assert.ok(Math.abs(next.angle-pose.angle)<.0001);
    assert.ok(Math.abs(Math.hypot(next.x-pose.x,next.z-pose.z)-.001)<1e-7);
  }
  assert.equal(cornerPose(TURN_LENGTH,-1).angle,-Math.PI/2);
  assert.ok(SPLIT <= RETURN_START);
});

test('three city lanes merge into two signed cycle lanes and split back smoothly', () => {
  assert.equal(onCycleway(ENTRY),false);
  assert.equal(onCycleway(ENTRY+TURN_LENGTH),true);
  assert.equal(onCycleway(EXIT),false);
  for (const lane of [0,1,2]) {
    assert.equal(laneX(lane,MERGE),CITY_LANES[lane]);
    for (const p of [-140,-80,0,275,600,700])
      assert.equal(laneX(lane,p),PARK_LANES[Math.min(1,lane)]);
    assert.equal(laneX(lane,SPLIT),CITY_LANES[lane]);
  }
  for(let t=MERGE;t<=SPLIT;t+=.5) {
    assert.ok(laneX(1,t)-laneX(0,t)>=3.19);
    for(const lane of [0,1])assert.ok(Math.abs(laneX(lane,t)-laneX(lane,t-.5))<.14);
  }
});

test('the original gentle and moderate hills keep their gradients and heights', () => {
  assert.equal(HILLS.length,4);
  for(const [i,hill] of HILLS.entries()) {
    const {start,length,amplitude}=hill;
    assert.equal(originalStation(start),[40,220,340,500][i]);
    const top = start + length/2;
    assert.ok(Math.abs(terrain(top).offset - terrain(start).offset - amplitude*2) < 1e-8);
    for(const point of [start,top,start+length]) {
      assert.ok(Math.abs(terrain(point).slope)<1e-9);
      assert.ok(Math.abs(terrain(point+.001).offset-terrain(point-.001).offset)<1e-7);
    }
    const ascent=terrain(start+length/4).slope;
    const descent=terrain(start+length*.75).slope;
    assert.ok(Math.abs(ascent+descent)<1e-8);
    if (i%2===0) assert.ok(ascent>.08 && ascent<.11);
    else assert.ok(ascent>.30 && ascent<.33);
  }
});

test('45° and 50° descents have smooth joins, 36 m at full pitch and no distance gain', () => {
  assert.deepEqual(DESCENTS.map(d=>d.degrees),[45,50]);
  assert.equal(DROP_LENGTH-2*EASING_LENGTH,36);
  for(const {start, degrees, run, height} of DESCENTS) {
    const begin=terrain(start), end=terrain(start+DROP_LENGTH);
    assert.equal(Math.abs(begin.slope),0);
    assert.equal(end.slope,0);
    assert.ok(Math.abs(begin.offset-end.offset-height) < 1e-8);
    assert.ok(Math.abs(DROP_LENGTH-end.shortening+begin.shortening-run) < 1e-8);
    assert.equal(originalStation(start),originalStation(start+DROP_LENGTH));
    for (let step=0; step<DROP_LENGTH; step+=.5) {
      const a=terrain(start+step), b=terrain(start+step+.5);
      const dx=.5-(b.shortening-a.shortening), dy=b.offset-a.offset;
      const pitch=-Math.atan2(dy,dx)*180/Math.PI;
      assert.ok(Math.abs(Math.hypot(dx,dy)-.5)<.000004);
      assert.ok(pitch>=0 && pitch<degrees+1e-8);
      if(step>=EASING_LENGTH && step<DROP_LENGTH-EASING_LENGTH)
        assert.ok(Math.abs(pitch-degrees)<1e-8);
      assert.ok(Math.abs(b.pitch-a.pitch)<.011);
      assert.equal(bendsAt(start+step).offset,0);
    }
  }
});

test('camera and road agree on the slope and finish level before the exit', () => {
  for(let p=0;p<RETURN_START;p++){
    const h=.0001, a=terrain(p-h), b=terrain(p+h);
    const grade=(b.offset-a.offset)/(2*h-b.shortening+a.shortening);
    assert.ok(Math.abs(grade-terrain(p).slope)<.00001);
    assert.ok(Math.abs(bendsAt(p).curvature)<1/170);
  }
  for(let p=RETURN_START-80; p<=EXIT+30; p++) {
    assert.equal(terrain(p).slope,0);
    assert.equal(bendsAt(p).offset,0);
  }
});

test('turns ease from 38 to 32 m/s and restore cruising speed without slowing the initial pace', () => {
  for (const cruise of [18,19,24,38]) {
    assert.equal(speedAtTurn(cruise,18,-40), cruise);
    assert.equal(speedAtTurn(cruise,18,TURN_LENGTH+36), cruise);
    let previous=cruise;
    for(let p=-40;p<TURN_LENGTH+36;p++) {
      const speed=speedAtTurn(cruise,18,p);
      assert.ok(speed>=18 && speed<=cruise && Math.abs(speed-previous)<.251);
      if(p>=0 && p<=TURN_LENGTH && cruise===38) assert.equal(speed,32);
      previous=speed;
    }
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
