import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceExploration as step, createExploration, getExplorationPose as read,
  requestJump, passageShade, TUNNEL} from '../dist/exploration-v19.js';

const world={width:1644,height:957,characterHeight:957*.278};
const make=(start='lab',x=582)=>createExploration({world,x,speed:160,height:world.characterHeight,
  runSpeed:365.75,runStride:292.6,supportLockedAscent:true,supportLockedDescent:true,
  runStairs:true,doubleAscent:true},{start});
const until=(s,key,condition,hz=60,running=true)=>{
  for(let i=0;i<hz*16;i++) {
    step(s,key,1/hz,{running});
    const p=read(s);
    assert.ok(s.door>=0 && s.door<=1 && Number.isFinite(p.x));
    if(p.passage)assert.equal(s.door,1);
    if(condition(p))return p;
  }
  assert.fail('Timed out at '+s.scene+' '+read(s).x);
};

test('both gaits cross the painted doorway in both directions, including at a low frame rate',()=>{
  for(const running of [true,false]) for(const hz of [20,30,60,120]) {
    const s=make();
    const walk=(key,condition)=>until(s,key,condition,hz,running);
    walk(1,p=>p.surface==='stairs');
    assert.equal(requestJump(s,1,running),false);
    walk(1,p=>p.passage==='enter');
    assert.equal(requestJump(s,1,running),false);
    assert.ok(Math.abs(s.centre-read(s).x)<3);
    walk(1,p=>p.passage==='exit');
    assert.ok(passageShade(s)>.7);
    assert.equal(s.scene,'tunnel');
    walk(1,p=>p.x>960 && s.door===0);
    assert.ok(s.camera>0);
    walk(-1,p=>p.passage==='enter');
    walk(-1,p=>p.passage==='exit');
    assert.equal(s.scene,'lab');
    assert.equal(s.camera,0);
    walk(-1,p=>p.surface==='lower' && p.x<=600);
    assert.equal(s.door,0);
  }
});

test('release in front of an opening door preserves the room, reversing closes it',()=>{
  for(const scene of ['lab','tunnel']) {
    const s=make(scene,1160),dir=s.toward;
    until(s,dir,()=>s.door>.4);
    until(s,0,p=>p.settled&&s.door===1);
    assert.equal(s.scene,scene);
    assert.equal(s.passage,null);
    until(s,-dir,()=>s.door===0);
    assert.equal(s.scene,scene);
  }
});

test('releasing while inside the doorway finishes one crossing and waits for input',()=>{
  const s=make('lab',1240);
  until(s,1,p=>p.passage==='enter');
  for(let i=0;i<180;i++)step(s,0,1/60);
  assert.equal(s.scene,'tunnel');
  assert.equal(read(s).x,s.centre);
  assert.ok(read(s).settled && !s.passage);
  until(s,-1,p=>s.scene==='lab'&&!p.passage);
  assert.equal(read(s).facing,-1);
});

test('a short upward swipe carries momentum and never turns into a second jump',()=>{
  const s=make('tunnel');
  until(s,1,p=>p.speed>360);
  const x=read(s).x;
  assert.ok(requestJump(s,1,true));
  until(s,0,p=>p.jumpLift>105);
  assert.equal(requestJump(s,1,true),false);
  until(s,0,p=>p.settled);
  assert.ok(read(s).x-x>260);
  assert.ok(requestJump(s,-1,true));
  until(s,0,p=>p.jumpPhase==='air'&&p.facing===-1);
  until(s,0,p=>p.settled);
  assert.equal(s.scene,'tunnel');
  assert.equal(s.buffer,null);
});

test('tunnel endpoints and camera stay on the painted floor',()=>{
  const s=make('tunnel');
  until(s,1,p=>p.settled&&p.x>2000);
  for(let i=0;i<60;i++)step(s,1,1/60);
  assert.equal(s.camera,TUNNEL.width*s.scale-world.width);
  assert.ok(read(s).x-s.camera<world.width-90);
  assert.equal(read(s).floor,TUNNEL.floor*s.scale);
  assert.ok(requestJump(s,1,true));
  until(s,1,p=>p.jumpPhase==='air');
  until(s,1,p=>p.settled);
  assert.equal(read(s).x,s.corridor.ground.max);
});
