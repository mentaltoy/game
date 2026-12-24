import test from 'node:test';
import assert from 'node:assert/strict';
import {createGroundLocomotion,getGroundLocomotionPose} from '../dist/run-motion.js';
import {startSlide,updateSlide,getSlidePose,END} from '../dist/slide-motion-v22.js';
import {getSlidePlacement} from '../dist/slide-renderer-v22.js';
import {createExploration,advanceExploration as step,getExplorationPose as read,
  requestJump,requestSlide,selectDoor,nearbyDoor,DOORS} from '../dist/exploration-v19.js';

const defaults={height:266,x:950,min:90,max:2600,floor:800,speed:160,runStride:292.6,runSpeed:365.75};
const ground=(facing=1,options={})=>createGroundLocomotion({...defaults,facing,
  runEntry:{speed:365.75,phase:.35},...options});
const world={width:1644,height:957,characterHeight:957*.278};
const make=(start='tunnel',x=582)=>createExploration({...defaults,world,x,height:world.characterHeight,
  supportLockedAscent:true,supportLockedDescent:true,runStairs:true,doubleAscent:true},{start,manualDoors:true});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' versus '+b);

test('in both directions the slide keeps its duration, ground contacts and running exit',()=>{
  let distance;
  for(const hz of [30,60,120])for(const direction of [1,-1]){
    const g=ground(direction),s=startSlide(g,direction),cells=new Set(),phases=new Set();
    let x=defaults.x,frames=0,plant;
    do{
      const p=getSlidePose(s),{frame,contacts}=getSlidePlacement(p);
      phases.add(p.slidePhase);
      cells.add(frame.cell);
      assert.ok(direction*(p.x-x)>=0);
      x=p.x;
      assert.equal(p.facing,direction);
      assert.ok(contacts.every(c=>c.y===defaults.floor && c.clearance===0));
      if(frame.cell>=13 && frame.cell<=21){
        plant??=contacts[0].x;
        close(contacts[0].x,plant);
      }
      assert.ok(++frames<=Math.ceil(hz*END));
    }while(!updateSlide(s,g,direction,1/hz));
    close(frames/hz-s.remainder,END);
    assert.deepEqual([...phases],['drop','glide','rise']);
    if(hz>=60)assert.equal(cells.size,24);
    const p=getGroundLocomotionPose(g);
    distance??=p.x-defaults.x;
    close((p.x-defaults.x)*direction,distance);
    close(p.x,getSlidePose(s).x);
    close(p.velocity,direction*defaults.runSpeed);
    assert.equal(p.locomotion,'run');
    close(p.runPhase,.546832);
  }
});

test('release, reversal or a change to walking give separate recoveries',()=>{
  for(const input of [0,-1,1]){
    const g=ground(),s=startSlide(g,1);
    while(!updateSlide(s,g,s.elapsed<.43?1:input,1/60,{running:input!==1})){}
    const p=getGroundLocomotionPose(g);
    assert.equal(p.facing,1);
    assert.equal(p.settled,input!==1);
    assert.equal(p.locomotion,'walk');
    close(p.speed,input===1?defaults.speed:0);
    close(p.x,getSlidePose(s).x);
  }
});

test('the extended leg fits a shorter landing and cannot strike the step',()=>{
  for(const facing of [1,-1])for(const space of [190,198,254,334,432]){
    const edge=defaults.x+facing*space;
    const g=ground(facing,facing>0?{max:edge}:{min:edge});
    assert.equal(startSlide(g,-facing),null);
    const s=startSlide(g,facing);
    if(space<197){assert.equal(s,null);continue;}
    do{
      const p=getSlidePose(s);
      for(const foot of getSlidePlacement(p).contacts)assert.ok(facing*(edge-foot.x)>=0);
    }while(!updateSlide(s,g,facing,1/240));
    assert.ok(facing*(edge-getGroundLocomotionPose(g).x)>0);
  }
});

test('a slide follows the tunnel camera, never overlaps another action and resumes the run',()=>{
  const s=make();
  for(let i=0;i<110;i++)step(s,1,1/60);
  assert.ok(requestSlide(s,1,true));
  step(s,1,1/60);
  assert.ok(s.slide);
  assert.equal(requestJump(s,1,true),false);
  assert.equal(requestSlide(s,1,true),false);
  const x=s.camera;
  for(let i=0;i<70;i++)step(s,1,1/60);
  assert.ok(s.camera>x);
  assert.equal(s.slide,null);
  assert.equal(read(s).locomotion,'run');
  assert.ok(requestJump(s,1,true));
  step(s,1,1/60);
  assert.ok(s.jump);
  assert.equal(requestSlide(s,1,true),false);
});

test('no delayed slide into a stairway or through a selected door',()=>{
  const s=make('lab',850);
  assert.ok(requestSlide(s,1,true));
  for(let i=0;i<60;i++)step(s,0,1/60);
  assert.equal(s.slide,null);
  assert.equal(s.buffer,null);
  close(read(s).x,850);
  for(let i=0;i<240 && read(s).surface!=='stairs';i++)step(s,1,1/60);
  assert.equal(read(s).surface,'stairs');
  assert.equal(requestSlide(s,1,true),false);
  const d=make('lab',1375);
  assert.ok(requestSlide(d,-1,true));
  assert.equal(nearbyDoor(d),DOORS.lab);
  assert.ok(selectDoor(d,DOORS.lab));
  assert.equal(d.buffer,null);
  assert.equal(requestSlide(d,1,true),false);
  for(let i=0;i<180;i++)step(d,0,1/60);
  assert.equal(d.scene,'tunnel');
  assert.equal(d.slide,null);
});
