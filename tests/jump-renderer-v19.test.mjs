import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getJumpPlacement } from '../dist/jump-renderer-v19.js';
import { createGroundLocomotion, updateGroundLocomotion } from '../dist/run-motion.js';
import { startJump, updateJump, getJumpPose } from '../dist/jump-motion-v19.js';

const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,`${x} vs ${y}`);
function sample({facing,move,hold,hz,height},check) {
  const ratio=height/266;
  const g=createGroundLocomotion({x:3000,min:0,max:6000,height,floor:560,
    facing,speed:160*ratio,runStride:292.6*ratio,runSpeed:365.75*ratio});
  if(move)for(let i=0;i<hz;i++)updateGroundLocomotion(g,facing,1/hz,{running:true});
  const jump=startJump(g,move?facing:0,{running:true});
  do {
    const pose=getJumpPose(jump,g);
    check(pose,getJumpPlacement(pose));
  } while(!updateJump(jump,g,hold?facing:0,1/hz,{running:true}));
}

test('the jump uses the full set of twenty original paintings at one scale',()=>{
  const png=readFileSync(new URL('../dist/assets/jump-v19.png',import.meta.url));
  assert.equal(png.readUInt32BE(16),256*4);
  assert.equal(png.readUInt32BE(20),384*5);
  assert.equal(png[25],6);
  const seen=new Set();
  for(const height of [133,266,399])for(const move of [true,false]){
    sample({facing:1,move,hold:move,hz:120,height},(pose,d)=>{
      seen.add(d.frame.cell);
      close(d.scale,height/375);
      assert.ok(d.baseline>=d.frame.bottom);
      if(pose.jumpPhase==='air')assert.equal(d.contact,undefined);
      else {
        close(d.contact.y,pose.floor);
        close(d.frame.bottom,d.baseline);
        assert.equal(d.contact.contact,1);
      }
    });
  }
  assert.deepEqual([...seen].sort((a,b)=>a-b),Array.from({length:20},(_,i)=>i));
});

test('both directions keep support during load, clear the floor in flight and plant before running',()=>{
  for(const hz of [30,60,120])for(const facing of [1,-1])for(const move of [true,false]){
    let load,land,airborne=0,returned=false;
    sample({facing,move,hold:move,hz,height:266},(pose,d)=>{
      assert.equal(d.facing,facing);
      const bottomY=d.headY+(d.frame.bottom-14)*d.scale;
      if(pose.jumpPhase==='load') {
        load??=d.contact.x;
        close(d.contact.x,load);
        close(d.headX+facing*(d.frame.toe-d.frame.crown)*d.scale,load);
        close(bottomY,pose.floor);
      } else if(pose.jumpPhase==='air') {
        assert.ok(bottomY<=pose.floor-pose.jumpLift+1e-6);
        airborne++;
      } else {
        assert.ok(airborne>0);
        returned=true;
        close(bottomY,pose.floor);
        land??=d.contact.x;
        if(d.frame.cell!==19)close(d.contact.x,land);
        if(d.frame.cell===19)assert.ok(move);
      }
    });
    assert.ok(returned);
  }
});
