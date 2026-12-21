import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRoomMotion, updateRoomMotion, getRoomPose } from '../dist/room-motion.js';
import { getStairRunPlacement } from '../dist/stair-run-renderer-v16.js';

const asset = file => readFileSync(new URL('../dist/assets/'+file,import.meta.url));
const frames = JSON.parse(asset('stair-run-v17.json'));
const world = {width:1644,height:957,characterHeight:266};
const room = (doubleAscent=true) => createRoomMotion({world,x:779,runStairs:true,doubleAscent,
  supportLockedAscent:true,supportLockedDescent:true,runStride:292.6,runSpeed:365.75});
const tick = (s,input,hz,running=true) => getRoomPose(updateRoomMotion(s,input,1/hz,{running}));
function until(s,input,hz,reached,running=true) {
  for(let i=0;i<6*hz;i++) {
    const p=tick(s,input,hz,running);
    if(reached(p))return p;
  }
  assert.fail('Timed out waiting for pose');
}
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
const draw = (s,p) => getStairRunPlacement(p,{nodes:s.nodes,frames});

test('one entry and two longer strides reach the original flat run on the right foot',()=>{
  const png=asset('stair-flight-v18.png');
  assert.equal(png.readUInt32BE(16),frames.columns*frames.cellWidth);
  assert.equal(png.readUInt32BE(20),frames.cellHeight);
  assert.equal(png[25],6);
  for(const hz of [30,60,120]){
    const s=room(),steps=new Map(),paintings=new Set();
    let count=0,last;
    const floor=until(s,1,hz,p=>{
      if(p.surface!=='stairs')return p.surface==='upper';
      steps.set(p.index,[p.stepTo,p.supportFoot]);
      assert.equal(p.stairDouble,p.index!==0);
      close(p.ascentProgress,p.index+(p.stepTo-p.index)*p.stepPhase);
      const d=draw(s,p);
      if(p.stairFlight){
        assert.ok(d.flight && p.feet.every(f=>!f.planted));
        assert.equal(d.contact.contact,0);
        assert.ok(d.contact.clearance>0);
        if(d.sheet==='flight')paintings.add(d.frame.cell);
      }else{
        assert.equal(d.contact.contact,1);
        assert.ok(p.feet[p.supportFoot].planted);
        close(d.x+d.frame.sole[0]*d.scale,d.contact.x);
        close(d.y+d.frame.sole[1]*d.scale,d.contact.y);
        if(last?.supportIndex===p.index)assert.deepEqual(d.contact,last.contact);
      }
      if(last){
        assert.ok(d.head.x-last.head.x>=-1);
        assert.ok(Math.abs(d.head.y-last.head.y)<13);
      }
      count++;
      last=d;
      return false;
    });
    assert.equal(count,hz);
    assert.deepEqual([...steps],[[0,[1,0]],[1,[3,1]],[3,[5,0]]]);
    assert.deepEqual([...paintings],[2,3,0,1]);
    assert.equal(floor.locomotion,'run');
    // At display time some substeps may have already advanced on the flat.
    close(floor.runPhase,.896235+(floor.x-s.nodes.at(-1).x)/s.runStride);
  }
});

test('a release or reversal in flight lands before holding or gathering',()=>{
  for(const hz of [30,60,120])for(const index of [3,5])for(const resume of [false,true]){
    const s=room();
    until(s,1,hz,p=>p.stairFlight && p.stepTo===index);
    const landing=until(s,resume?0:-1,hz,p=>!p.stairFlight);
    assert.equal(landing.index,index);
    assert.ok(landing.feet[landing.supportFoot].planted);
    if(resume && index===3){
      assert.ok(landing.stairRunHold);
      assert.deepEqual(tick(s,0,hz),landing);
      const next=tick(s,1,hz);
      assert.equal(next.stepTo,5);
      assert.equal(next.supportFoot,0);
      continue;
    }
    assert.ok(landing.stairRunGather);
    const anchor=draw(s,landing).contact;
    const used=new Set();
    until(s,resume?0:-1,hz,p=>{
      if(!p.stairRunGather)return true;
      const d=draw(s,p);
      assert.deepEqual(d.contact,anchor);
      if(d.sheet==='collect')used.add(d.frame.cell);
      return false;
    });
    assert.equal(used.size,7);
    if(resume)assert.equal(getRoomPose(s).surface,'upper');
    const back=until(s,-1,hz,p=>p.stairRunning);
    assert.equal(back.stepFrom,index);
    assert.ok(back.stepFromCollected && back.stairRunAfterAscent);
    assert.equal(back.stepTo,index-1);
    assert.equal(back.supportFoot,index%2);
    until(s,-1,hz,p=>p.surface==='lower');
  }
});

test('both running variants stop on the landing using the same planted uphill drawings',()=>{
  for(const useDouble of [false,true]){
    const s=room(useDouble);
    until(s,1,60,p=>p.stepTo===5 && p.stepPhase>.5);
    const start=until(s,0,60,p=>p.stairRunGather);
    const d=draw(s,start);
    assert.equal(d.support,'R');
    close(d.contact.x,s.nodes.at(-1).x-5);
    close(d.contact.y,s.nodes.at(-1).y);
    const idle=until(s,0,60,p=>p.surface==='upper');
    assert.ok(idle.settled);
    assert.deepEqual(tick(s,0,60),idle);
  }
});

test('walking from a double stride collects the feet before returning to single step timing',()=>{
  for(const hold of [true,false]){
    const s=room();
    until(s,1,60,p=>p.stairFlight && p.stepTo===3);
    if(hold)until(s,0,60,p=>p.stairRunHold);
    const gather=until(s,1,60,p=>p.stairRunGather,false);
    assert.equal(gather.index,3);
    const walk=until(s,1,60,p=>p.mode==='stepping',false);
    assert.ok(!walk.stairRunning && !walk.stairDouble && walk.stepFromCollected);
    assert.equal(walk.stepTo,4);
    assert.equal(walk.supportFoot,1);
    until(s,1,60,p=>p.surface==='upper',false);
  }
});

test('the alternate stride is opt-in and does not change walking or downhill supports',()=>{
  for(const [doubleAscent,running] of [[false,true],[true,false],[true,true]]){
    const s=room(doubleAscent),up=new Set(),down=new Set();
    until(s,1,60,p=>{
      if(p.mode==='stepping')up.add(p.index);
      return p.surface==='upper'&&p.x>1160;
    },running);
    until(s,-1,60,p=>{
      if(p.mode==='stepping'){
        assert.ok(!p.stairDouble && !p.stairFlight);
        down.add(p.index);
      }
      return p.surface==='lower';
    },running);
    assert.deepEqual([...up],doubleAscent&&running?[0,1,3]:[0,1,2,3,4]);
    assert.deepEqual([...down],[5,4,3,2,1]);
  }
});
