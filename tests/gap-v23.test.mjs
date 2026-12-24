import test from 'node:test';
import assert from 'node:assert/strict';
import {WING,followLab} from '../dist/wing-v23.js';
import {getJumpPlacement} from '../dist/jump-renderer-v19.js';
import {createExploration,requestJump,requestSlide,advanceExploration as step,getExplorationPose as read,
  retryExploration,nearbyDoor,DOORS,selectDoor,TUNNEL} from '../dist/exploration-v19.js';

const world={width:1644,height:957,characterHeight:957*.278};
const options={world,x:582,facing:1,height:world.characterHeight,speed:160,
  runStride:world.characterHeight*1.10,runSpeed:world.characterHeight*1.10/.80,
  supportLockedAscent:true,supportLockedDescent:true,runStairs:true,doubleAscent:true};
const wing=WING;
const edge=facing=>facing===1 ? wing.left : wing.right;
const make=(facing=-1,distance=400)=>createExploration({
  ...options,x:edge(facing)-facing*distance,facing},{manualDoors:true,wing});
const remaining=p=>(edge(p.facing)-p.x)*p.facing;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' versus '+b);

function move(s,direction,until,hz=60,running=true){
  for(let i=0;i<20*hz;i++) {
    step(s,direction,1/hz,{running});
    if(until(read(s)))return read(s);
  }
  throw Error('timeout '+JSON.stringify(read(s)));
}

test('a running jump clears the opening in both directions, with the original painted contacts',()=>{
  for(const hz of [20,30,60,120])for(const facing of [-1,1])for(const distance of [25,75,145]) {
    const s=make(facing);
    move(s,facing,p=>remaining(p)<=distance,hz);
    assert.ok(requestJump(s,facing,true));
    const phases=new Set();
    const p=move(s,facing,p=>{
      assert.equal(s.fall,null);
      if(!p.jumpPhase)return true;
      phases.add(p.jumpPhase);
      const {contact}=getJumpPlacement(p);
      if(contact) {
        assert.ok(contact.x<=wing.left || contact.x>=wing.right);
        assert.equal(contact.y,800);
      }
    },hz);
    assert.deepEqual([...phases],['load','air','land']);
    assert.ok(remaining(p)<wing.left-wing.right);
    close(p.speed,options.runSpeed);
    assert.equal(p.facing,facing);
    assert.equal(p.locomotion,'run');
  }
});

test('the trailing foot can launch on the lip, and one released swipe still carries through',()=>{
  for(const facing of [-1,1]){
    const s=make(facing);
    move(s,facing,p=>remaining(p)<0,120);
    assert.ok(requestJump(s,facing,true));
    const p=move(s,0,p=>p.settled);
    assert.equal(s.fall,null);
    assert.ok(remaining(p)<wing.left-wing.right);
    assert.equal(p.speed,0);
    assert.equal(p.facing,facing);
  }
});

test('an early jump, walking jump, missed edge or slide cannot cross the shaft',()=>{
  for(const facing of [-1,1])for(const hz of [20,30,60,120]) {
    for(const [action,running,distance,origin] of [
      [requestJump,true,210,'jump'],[requestJump,false,63,'jump'],[requestSlide,true,185,'slide'],
      [null,true,20,'run'],[null,false,20,'walk'],
    ]) {
      const s=make(facing);
      move(s,facing,p=>remaining(p)<=distance,hz,running);
      if(action)assert.ok(action(s,facing,running));
      const p=move(s,facing,p=>p.fallPhase,hz,running);
      assert.equal(p.fallFrom,origin);
      if(origin==='slide')assert.ok(p.fallSlideTime>.16 && p.fallOrigin.slidePhase);
      assert.equal(s.failed,false);
      assert.equal(s.buffer,null);
      assert.equal(s.jump,null);
      assert.equal(s.slide,null);
      assert.equal(requestJump(s,facing,true),false);
      assert.equal(requestSlide(s,facing,true),false);
      assert.equal(retryExploration(s),false);
      assert.equal(nearbyDoor(s),null);
      let prev=p;
      const end=move(s,-facing,p=>{
        assert.ok(p.x>wing.left && p.x<wing.right);
        assert.equal(p.floor,800);
        assert.equal(p.facing,facing);
        assert.ok(p.fallProgress>prev.fallProgress && p.fallDrop>prev.fallDrop);
        prev=p;
        return s.failed;
      },hz);
      assert.equal(end.fallPhase,'gone');
      assert.equal(end.fallDrop,470);
      assert.equal(end.fallProgress,1);
      step(s,-facing,1/hz);
      assert.deepEqual(read(s),end);
    }
  }
});

test('fall position and time are independent of display frequency',()=>{
  for(const facing of [-1,1])for(const action of [null,requestJump,requestSlide]) {
    let ref;
    for(const hz of [20,30,60,120]){
      const s=make(facing);
      for(let i=0;i<1.6*hz;i++) {
        if(i===.7*hz && action)assert.ok(action(s,facing,true));
        step(s,facing,1/hz);
      }
      const p=read(s);
      assert.equal(p.fallPhase,'fall');
      ref??=p;
      close(p.fallProgress,ref.fallProgress);
      close(p.x,ref.x);
      close(p.fallDrop,ref.fallDrop);
    }
  }
});

test('one pixel short of the far edge stays a miss even across a frame boundary',()=>{
  for(const facing of [-1,1])for(const hz of [20,30,60,90,120,240]){
    const s=make(facing);
    move(s,facing,p=>remaining(p)<190,hz);
    s.room.ground.ground.x=edge(facing)-151*facing;
    assert.ok(requestJump(s,facing,true));
    const p=move(s,facing,p=>p.fallPhase || p.jumpPhase==='land',hz);
    assert.equal(p.fallFrom,'jump');
    assert.ok(Math.abs(s.fall.x-edge(-facing))<1);
  }
});

test('retry stays on the approach side, preserves the camera and can immediately be played again',()=>{
  const s=make(-1);
  for(const facing of [-1,1]) {
    move(s,facing,()=>s.failed);
    s.camera=-1840;
    assert.equal(retryExploration(s),true);
    assert.equal(retryExploration(s),false);
    step(s,0,1/60);
    const spawn=read(s);
    assert.equal(spawn.facing,facing);
    assert.equal(spawn.settled,true);
    assert.equal(remaining(spawn),400);
    assert.equal(s.room.ground.ground.min,wing.min);
    assert.equal(s.camera,-1840);
    assert.equal(s.failed,false);
    assert.equal(s.fall,null);
    move(s,facing,p=>remaining(p)<80);
    assert.ok(requestJump(s,facing,true));
    move(s,facing,p=>remaining(p)<-500);
  }
});

test('a door round trip restores the extended lab through the existing stair handoff',()=>{
  const s=createExploration(options,{manualDoors:true,wing});
  move(s,1,p=>p.x>1310);
  assert.ok(selectDoor(s,DOORS.lab));
  move(s,0,p=>p.surface==='tunnel' && !p.passage);
  move(s,1,p=>p.settled && p.x>2500);
  for(let i=0;i<90;i++)step(s,1,1/60);
  close(read(s).x,(wing.tunnelWidth-103)*s.scale);
  close(s.camera,wing.tunnelWidth*s.scale-world.width);
  move(s,-1,()=>nearbyDoor(s));
  assert.ok(selectDoor(s,DOORS.tunnel));
  move(s,0,p=>p.surface==='upper' && !p.passage);
  move(s,-1,p=>p.x< -600);
  assert.equal(s.room.ground.ground.min,wing.min);
  move(s,-1,()=>s.failed);
  assert.ok(retryExploration(s));
  move(s,1,p=>p.surface==='upper');
  assert.equal(s.scene,'lab');
});

test('legacy rooms and jumps outside the new approach retain their limits and speed',()=>{
  const legacy=createExploration(options,{manualDoors:true});
  move(legacy,-1,p=>p.settled && p.facing===-1);
  assert.equal(read(legacy).x,90);
  assert.equal(legacy.fall,null);
  const tunnel=createExploration(options,{manualDoors:true,start:'tunnel'});
  close(tunnel.corridor.ground.max,(TUNNEL.width-103)*tunnel.scale);
  const s=createExploration(options,{manualDoors:true,wing});
  move(s,-1,p=>p.x<200);
  assert.ok(requestJump(s,-1,true));
  close(move(s,-1,p=>p.jumpPhase==='air').speed,options.runSpeed);
});

test('camera starts on the approved painting and frames either side for a retry',()=>{
  const s=createExploration(options,{manualDoors:true,wing});
  const track=()=>followLab(s,read(s),1/60);
  track();
  close(s.camera,0);
  for(const facing of [-1,1]){
    const a=make(facing);
    followLab(a,read(a),0,true); // direct lab start, before the first tick
    for(let i=0;i<240&&!a.failed;i++){
      step(a,facing,1/60);
      followLab(a,read(a),1/60);
      assert.ok(a.camera>=wing.min-99 && a.camera<=0);
      assert.ok(read(a).x-a.camera>0 && read(a).x-a.camera<world.width);
    }
    assert.ok(retryExploration(a));
    followLab(a,read(a),0,true);
    const x=read(a).x-a.camera;
    assert.ok(x>200 && x<world.width-200);
    assert.ok(wing.left-a.camera>100 && wing.right-a.camera<world.width-100);
    close(a.cameraVelocity,0);
  }
  move(s,-1,p=>p.x< -500);
  track();
  assert.ok(s.camera<0);
  move(s,1,p=>p.x>720);
  for(let i=0;i<100;i++)track();
  close(s.camera,0);
});
