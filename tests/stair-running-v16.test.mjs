import test from 'node:test';
import assert from 'node:assert/strict';
import { getRoomStairs } from '../dist/room-layout.js';
import { createRoomMotion, updateRoomMotion, getRoomPose } from '../dist/room-motion.js';
import { chooseRunFrame } from '../dist/run-renderer-v10.js';

const world = { width:1644, height:957, characterHeight:266 };
const nodes = getRoomStairs(world), top = nodes.length - 1;
const settings = { world, supportLockedAscent:true, supportLockedDescent:true, runStairs:true,
  runStride:world.characterHeight*1.10, runSpeed:world.characterHeight*1.10/.80 };
const join = direction => direction > 0 ? 0 : top;
const surface = direction => direction > 0 ? 'lower' : 'upper';
const point = p => [p.x,p.floor];
const support = index => [nodes[index].x,nodes[index].y];

function room(direction, distance=110, options={}) {
  const x = nodes[join(direction)].x - direction*distance;
  return createRoomMotion({ ...settings, x, facing:direction, ...options });
}
function tick(state,input,running=true,hz=240) {
  updateRoomMotion(state,input,1/hz,{running});
  return getRoomPose(state);
}
function until(state,input,reached,running=true,hz=240) {
  for(let i=0;i<10*hz;i++) {
    const p=tick(state,input,running,hz);
    if(reached(p))return p;
  }
  assert.fail('Expected a reachable stair state');
}
function verifySupport(pose) {
  assert.equal(pose.supportFoot,pose.index%2);
  const sole=pose.feet[pose.supportFoot];
  assert.ok(sole.planted);
  assert.equal(sole.nodeIndex,pose.index);
  assert.deepEqual([sole.x,sole.y],support(pose.index));
}

test('a held run connects the V10 far contact, all five alternating supports and the near exit without braking to idle',()=>{
  for(const d of [1,-1])for(const distance of [25,110,334,420]) {
    const state=room(d,distance), duration=d>0?.28:.24;
    let prev=getRoomPose(state),entryTick,exitTick;
    const contacts=[];
    for(let i=1;i<=5*240;i++) {
      const p=tick(state,d);
      assert.equal(p.locomotion,'run');
      assert.ok(!p.settled && p.speed>0 && d*(p.x-prev.x)>0);
      assert.ok(Math.abs(p.x-prev.x)<=settings.runSpeed/240+1e-8);
      assert.ok(Math.abs(p.floor-prev.floor)<.51);
      if(p.surface==='stairs') {
        assert.ok(p.stairRunning && !p.stairRunStopping && !p.stepFromCollected);
        assert.equal(p.mode,'stepping');
        assert.equal(p.stairRunEntry,p.stepFrom===join(d));
        assert.equal(p.stairRunExit,p.stepTo===join(-d));
        assert.equal(p.stepFrom,p.index);
        assert.equal(p.stepTo,p.index+d);
        verifySupport(p);
        if(prev.surface!=='stairs') {
          entryTick=i;
          assert.equal(p.stepPhase,0);
          assert.equal(chooseRunFrame(prev).cell,11);
          assert.ok(Math.abs(p.runPhase-prev.runPhase)<.003);
          assert.ok(Math.abs(p.speed-prev.speed)<5);
          assert.deepEqual(point(p),support(join(d)));
        }
        if(prev.index!==p.index) {
          assert.ok(Math.abs((i-entryTick)/240-contacts.length*duration)<1/240);
          contacts.push(p.index);
        }
      } else if(prev.surface==='stairs') {
        exitTick=i;
        assert.equal(p.surface,surface(-d));
        assert.deepEqual(point(p),support(join(-d)));
        assert.ok(prev.stairRunExit && prev.stairRunning);
        assert.equal(p.speed,prev.speed);
        assert.equal(p.runLevel,1);
        assert.equal(p.runTransition,null);
        assert.ok(Math.abs(p.runPhase-prev.runPhase)<.011);
        assert.equal(chooseRunFrame(p).cell,5);
        break;
      }
      prev=p;
    }
    assert.deepEqual(contacts,d>0?[0,1,2,3,4]:[5,4,3,2,1]);
    assert.equal(exitTick-entryTick,Math.round(top*duration*240));
    const flat=until(state,d,p=>p.speed===settings.runSpeed);
    assert.equal(flat.surface,surface(-d));
    assert.equal(flat.locomotion,'run');
  }
});

test('release on each interior step holds real supports and resumes from that split without a restart',()=>{
  for(const d of [1,-1])for(const hz of [30,60,120]) {
    const state=room(d);
    for(let i=join(d)+d;i!==join(-d);i+=d) {
      const step=until(state,d,p=>p.stepPhase>.32,true,hz);
      assert.equal(step.stepTo,i);
      const braking=tick(state,0,false,hz);
      assert.ok(braking.stairRunning && braking.stairRunStopping);
      const held=until(state,0,p=>p.settled,false,hz);
      assert.equal(held.mode,'contact-hold');
      assert.equal(held.stairRunning,false);
      assert.deepEqual(point(held),support(i));
      verifySupport(held);
      assert.equal(held.feet[1-held.supportFoot].nodeIndex,i-d);
      assert.deepEqual(tick(state,0,false,hz),held);
      const resumed=tick(state,d,true,hz);
      assert.ok(resumed.stairRunning && !resumed.stairRunEntry && !resumed.stepFromCollected);
      assert.equal(resumed.index,i);
      assert.deepEqual(resumed.feet[held.supportFoot],held.feet[held.supportFoot]);
    }
  }
});

test('reversals land, gather and turn at the same tread before running back, including at the final join',()=>{
  for(const d of [1,-1])for(let i=join(d)+d;i>=0 && i<=top;i+=d) {
    const state=room(d);
    until(state,d,p=>p.stepTo===i && p.stepPhase>.45);
    let gathered=false,turned=false;
    const back=until(state,-d,p=>{
      if(p.stairRunning && p.facing===-d)return true;
      if(p.stairRunning) {
        assert.ok(p.stairRunStopping && !p.stairRunExit);
        return false;
      }
      assert.deepEqual(point(p),support(i));
      if(p.mode==='gathering')gathered=true;
      if(p.turn) {
        assert.ok(gathered);
        assert.ok(p.feet.every(f=>f.planted && f.nodeIndex===i));
        turned=true;
      }
      return false;
    });
    assert.ok(turned && back.stepFromCollected && !back.stairRunEntry);
    assert.equal(back.stepTo,i-d);
    verifySupport(back);
  }
});

test('release over the final riser collects before flat idle and allows an immediate return',()=>{
  for(const d of [1,-1]) {
    const state=room(d);
    until(state,d,p=>p.stairRunExit && p.stepPhase>.7);
    const gather=until(state,0,p=>p.mode==='gathering',false);
    assert.deepEqual(point(gather),support(join(-d)));
    const idle=until(state,0,p=>p.surface===surface(-d),false);
    assert.ok(idle.settled);
    assert.deepEqual(point(idle),point(gather));
    const turn=until(state,-d,p=>p.turn);
    assert.deepEqual(point(turn),point(idle));
    const back=until(state,-d,p=>p.stairRunning);
    assert.ok(back.stepFromCollected && !back.stairRunEntry);
    assert.equal(back.stepFrom,join(-d));
    verifySupport(back);
  }
});

test('gait switches commit only at tread contacts and the approved walking cadence remains available',()=>{
  for(const d of [1,-1]) {
    const state=room(d);
    const running=until(state,d,p=>p.stairRunning && p.stepPhase>.35);
    const walk=until(state,d,p=>{
      if(p.index!==running.index)return true;
      assert.ok(p.stairRunning && p.stairRunStopping);
      return false;
    },false);
    assert.ok(!walk.stairRunning && !walk.settled && !walk.stepFromCollected);
    assert.equal(walk.index,running.stepTo);
    assert.equal(state.stairs.maxRate,1/(d>0?.45:.41));
    verifySupport(walk);
    const next=until(state,d,p=>{
      if(p.index!==walk.index)return true;
      assert.equal(p.stairRunning,false);
      return false;
    });
    assert.ok(next.stairRunning && !next.stairRunEntry && !next.stepFromCollected);
    assert.equal(next.index,walk.stepTo);
    verifySupport(next);
  }
});

test('running stairs are opt-in, walking keeps all V15 timing and movement, and repeated runs agree at 30/60/120 Hz',()=>{
  for(const d of [1,-1]) {
    const disabled=room(d,110,{runStairs:false});
    const oldEntry=until(disabled,d,p=>p.surface==='stairs');
    assert.ok(oldEntry.settled && !oldEntry.stairRunning);
    const old=room(d,110,{runStairs:false}), current=room(d);
    for(let i=0;i<6*120;i++) {
      const a=tick(old,d,false,120), b=tick(current,d,false,120);
      assert.equal(b.surface,a.surface);
      assert.equal(b.mode,a.mode);
      assert.equal(b.stepPhase,a.stepPhase);
      assert.equal(b.speed,a.speed);
      assert.deepEqual(point(b),point(a));
      assert.equal(b.locomotion,'walk');
    }
  }
  const samples=[30,60,120].map(hz=>{
    const state=room(1,334), track=[];
    for(const d of [1,-1,1])for(let i=1;i<=7*hz;i++) {
      const p=tick(state,d,true,hz);
      if(i%(hz/30)===0)track.push([p.surface,p.index,p.stepPhase,p.x,p.floor,p.runPhase,p.speed]);
    }
    return track;
  });
  assert.deepEqual(samples[0],samples[1]);
  assert.deepEqual(samples[1],samples[2]);
});
