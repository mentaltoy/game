import test from 'node:test';
import assert from 'node:assert/strict';
import { createStairMotion, updateStairMotion, getStairPose } from '../dist/stair-motion.js';
import { createRoomMotion, updateRoomMotion, getRoomPose } from '../dist/room-motion.js';
import { getRoomBounds, getRoomStairs } from '../dist/room-layout.js';

const world = { width:1644, height:957, characterHeight:266 };
const nodes = getRoomStairs(world), top = nodes.length-1, bounds = getRoomBounds(world);
const locked = { supportLockedAscent:true, supportLockedDescent:true };
const stair = options => createStairMotion({ nodes, height:266, facing:-1, ...locked, ...options });
const room = options => createRoomMotion({ world, x:bounds.max, ...locked, ...options });
const point = p => [p.x,p.floor];
const support = i => [nodes[i].x,nodes[i].y];

function tick(state,input,hz=240,running=false) {
  if(state.world) {
    updateRoomMotion(state,input,1/hz,{running});
    return getRoomPose(state);
  }
  updateStairMotion(state,input,1/hz);
  return getStairPose(state);
}
function until(state,input,reached,hz=240,running=false) {
  for(let i=0;i<15*hz;i++) {
    const pose=tick(state,input,hz,running);
    if(reached(pose))return pose;
  }
  assert.fail('Expected a reachable descent state');
}

test('descent can stop on every interior contact and resume without gathering or swapping support',()=>{
  for(const hz of [30,60,120]) {
    const state=stair();
    for(let i=top-1;i>0;i--) {
      const step=until(state,-1,p=>p.stepPhase>.35,hz);
      assert.equal(step.stepFromCollected,i===top-1);
      assert.equal(step.stepTo,i);
      const held=until(state,0,p=>p.settled,hz);
      assert.equal(held.mode,'contact-hold');
      assert.equal(held.descentProgress,top-i);
      assert.equal(held.walkWeight,1);
      assert.deepEqual(point(held),support(i));
      assert.deepEqual(held.feet.map(f=>f.nodeIndex).sort((a,b)=>a-b),[i,i+1]);
      assert.ok(held.feet.every(f=>f.planted));
      for(let f=0;f<hz;f++)assert.deepEqual(tick(state,0,hz),held);
      const resumed=tick(state,-1,hz);
      assert.equal(resumed.stepFrom,i);
      assert.equal(resumed.stepTo,i-1);
      assert.equal(resumed.stepFromCollected,false);
      assert.equal(resumed.supportFoot,held.supportFoot);
      assert.deepEqual(resumed.feet[resumed.supportFoot],held.feet[held.supportFoot]);
    }
  }
});

test('one continuous descent transfers weight at each tread and gathers at the lower join',()=>{
  const state=stair(),contacts=[];
  let prev=0,previousFoot=state.supportFoot;
  for(let frame=1;frame<4*240;frame++) {
    const p=tick(state,-1);
    assert.ok(p.descentProgress>=prev && p.descentProgress-prev<.011);
    assert.equal(p.ascentProgress,null);
    assert.deepEqual([p.feet[p.supportFoot].x,p.feet[p.supportFoot].y],support(p.index));
    if(previousFoot!==p.supportFoot) {
      contacts.push([p.index,frame/240]);
      assert.equal(p.descentProgress,top-p.index);
      previousFoot=p.supportFoot;
    }
    if(p.mode==='gathering') {
      assert.deepEqual(point(p),support(0));
      assert.equal(p.descentProgress,top);
      assert.equal(state.gather.duration,.28);
    }
    if(p.exitDirection===-1)break;
    prev=p.descentProgress;
  }
  assert.deepEqual(contacts.map(([index])=>index),[4,3,2,1,0]);
  // The first step accelerates and the final one brakes. The middle steps
  // keep their cadence within a single fixed simulation tick.
  for(let i=1;i<contacts.length-1;i++) {
    assert.ok(Math.abs(contacts[i][1]-contacts[i-1][1]-.41)<1/240);
  }
  const end=getStairPose(state);
  assert.equal(end.exitDirection,-1);
  assert.ok(end.feet.every(f=>f.planted && f.nodeIndex===0));
});

test('reversals gather on each supporting leg and turn in place before climbing',()=>{
  for(const target of [2,3]) {
    const state=stair();
    until(state,-1,p=>p.stepTo===target && p.stepPhase>.4);
    const held=until(state,0,p=>p.mode==='contact-hold');
    let sawGather=false,sawTurn=false;
    const up=until(state,1,p=>{
      if(p.mode==='stepping')return true;
      assert.deepEqual(point(p),point(held));
      if(p.facing===-1)assert.equal(p.descentProgress,top-target);
      else assert.equal(p.descentProgress,null);
      if(p.mode==='gathering')sawGather=true;
      if(p.turn) {
        assert.ok(sawGather);
        assert.ok(p.feet.every(f=>f.planted && f.nodeIndex===target));
        sawTurn=true;
      }
      return false;
    });
    assert.ok(sawTurn);
    assert.equal(up.stepFromCollected,true);
    assert.equal(up.stepFrom,target);
    assert.equal(up.stepTo,target+1);
    assert.equal(up.descentProgress,null);
    assert.ok(Math.abs(up.ascentProgress-target)<.01);
    assert.equal(state.maxRate,1/.45);
  }
});

test('turning back down midway preserves the same tread sequence as descending from the top',()=>{
  for(const target of [1,2,3,4]) {
    const fromTop=stair();
    const direct=until(fromTop,-1,p=>p.stepFrom===target && p.stepPhase>.15);
    const fromBottom=stair({facing:1});
    until(fromBottom,1,p=>p.stepTo===target && p.stepPhase>.1);
    const down=until(fromBottom,-1,p=>p.facing===-1 && p.stepPhase>.15);
    assert.equal(down.stepFrom,target);
    assert.equal(down.stepFromCollected,true);
    assert.equal(direct.supportFoot,down.supportFoot);
    assert.deepEqual(direct.feet[direct.supportFoot],down.feet[down.supportFoot]);
    assert.ok(Math.abs(direct.descentProgress-down.descentProgress)<.011);
    until(fromBottom,1,p=>p.turn?.progress>.25);
    const resumed=until(fromBottom,-1,p=>p.mode==='stepping'||p.exitDirection===-1);
    assert.equal(resumed.facing,-1);
    assert.equal(resumed.stepFrom,target-1);
    assert.ok(Math.abs(resumed.descentProgress-(top-target+1))<.011);
  }
});

test('releasing over the last riser restores ground idle, then the return turn and ascent',()=>{
  for(const hz of [30,60,120])for(const running of [true,false]) {
    const state=room();
    until(state,-1,p=>p.stepTo===0 && p.stepPhase>.4,hz,running);
    const landed=until(state,0,p=>p.surface==='lower',hz,running);
    assert.equal(landed.facing,-1);
    assert.equal(landed.settled,true);
    assert.deepEqual(point(landed),support(0));
    const turn=until(state,1,p=>p.turn,hz,running);
    assert.equal(turn.surface,'lower');
    assert.deepEqual(point(turn),support(0));
    const next=until(state,1,p=>p.mode==='stepping',hz,running);
    assert.equal(next.stepFrom,0);
    assert.equal(next.stepTo,1);
    assert.ok(next.ascentProgress>=0 && next.ascentProgress<.05);
    assert.equal(next.descentProgress,null);
  }
});

test('directional timing is opt-in and passed unchanged through the room boundary',()=>{
  const state=room({descentStepDuration:.46,descentGatherDuration:.36});
  until(state,-1,p=>p.stepPhase>.2);
  assert.equal(state.stairs.maxRate,1/.46);
  until(state,1,p=>p.mode==='gathering');
  for(let i=0;i<76;i++) {
    const p=tick(state,i%2?-1:1);
    assert.equal(p.mode,'gathering');
    assert.equal(state.stairs.gather.duration,.36);
  }
  const old=stair({supportLockedDescent:false});
  until(old,-1,p=>p.stepPhase>.25);
  assert.equal(old.maxRate,1/.34);
  const collecting=until(old,0,p=>p.mode==='gathering');
  assert.equal(collecting.descentProgress,null);
  assert.equal(old.gather.duration,.14);
  for(const value of [0,-1,NaN,Infinity]) {
    assert.throws(()=>stair({descentGatherDuration:value}));
    assert.throws(()=>room({descentStepDuration:value}));
  }
});
