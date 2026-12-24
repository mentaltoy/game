import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceExploration as step, createExploration, getExplorationPose as read,
  DOORS, nearbyDoor, selectDoor, requestJump} from '../dist/exploration-v19.js';
import {hitsDoor} from '../dist/door-prompt-v21.js';

const world={width:1644,height:957,characterHeight:957*.278};
const make=(start='lab',x=582)=>createExploration({world,x,speed:160,height:world.characterHeight,
  runSpeed:365.75,runStride:292.6,supportLockedAscent:true,supportLockedDescent:true,
  runStairs:true,doubleAscent:true},{start,manualDoors:true});

function travel(s,input,seconds,hz=60,running=true) {
  for(let i=0;i<Math.round(seconds*hz);i++)step(s,input,1/hz,{running});
}

test('running past the laboratory door never enters, approaching from either side offers the same door',()=>{
  const s=make();
  assert.equal(nearbyDoor(s),null);
  assert.equal(selectDoor(s,DOORS.lab),false);
  travel(s,1,7);
  assert.equal(s.scene,'lab');
  assert.equal(read(s).x,s.room.bounds.max);
  assert.equal(s.door,0);
  assert.equal(nearbyDoor(s),DOORS.lab);
  assert.equal(s.marker,1);
  assert.equal(selectDoor(s,DOORS.tunnel),false);
  travel(s,-1,2);
  assert.equal(nearbyDoor(s),null);
  assert.equal(s.marker,0);
  assert.equal(s.door,0);
});

test('one choice centres the character, crosses once and releases control in either room',()=>{
  for(const running of [true,false])for(const hz of [20,30,60,120])for(const start of ['lab','tunnel']) {
    const s=make(start,1170);
    travel(s,s.toward,4,hz,running);
    const chosen=nearbyDoor(s);
    assert.equal(chosen,DOORS[start]);
    assert.ok(selectDoor(s,chosen));
    assert.equal(selectDoor(s,chosen),false);
    assert.equal(requestJump(s,1,true),false);
    let transitions=0;
    for(let i=0;i<4*hz;i++) {
      const room=s.scene;
      step(s,0,1/hz,{running});
      if(s.scene!==room)transitions++;
      if(s.passage){
        assert.ok(Math.abs(read(s).x-s.centre)<3);
        assert.equal(s.door,1);
        assert.equal(nearbyDoor(s),null);
      }
    }
    assert.equal(transitions,1);
    assert.equal(s.scene,chosen.destination);
    assert.equal(s.door,0);
    assert.equal(nearbyDoor(s),DOORS[s.scene]);
    assert.ok(read(s).settled);
  }
});

test('choosing in motion wins over a pending jump, the held direction resumes after crossing',()=>{
  const s=make('lab',1190);
  travel(s,1,.43);
  assert.ok(requestJump(s,1,true));
  assert.ok(selectDoor(s,DOORS.lab));
  assert.equal(s.buffer,null);
  travel(s,1,3);
  assert.equal(s.scene,'tunnel');
  assert.equal(read(s).locomotion,'run');
  assert.equal(read(s).facing,1);
  assert.ok(read(s).x>s.centre+200);
  assert.equal(s.door,0);
  assert.equal(nearbyDoor(s),null);
});

test('an airborne player cannot select a door, even when crossing its centre',()=>{
  const s=make('lab',1270);
  assert.ok(requestJump(s,1,true));
  travel(s,1,.47);
  assert.equal(read(s).jumpPhase,'air');
  assert.equal(nearbyDoor(s),null);
  assert.equal(selectDoor(s,DOORS.lab),false);
  travel(s,1,1);
  assert.equal(nearbyDoor(s),DOORS.lab);
  assert.equal(s.door,0);
});

test('touch follows projection and camera with a generous target in portrait and Home Screen landscape',()=>{
  for(const [width,height,ratio] of [[852,393,2],[365,212,2],[1100,640,1]]) {
    const bounds={width,height,left:14,top:21};
    const canvas={width:width*ratio,height:height*ratio,getBoundingClientRect:()=>bounds};
    const scale=Math.min(canvas.width/1644,canvas.height/(957*(width===852?.79:1)));
    const extra=canvas.height-957*scale;
    const view={scale,x:(canvas.width-1644*scale)/2,y:extra*(extra<0?.62:.5)};
    for(const start of ['lab','tunnel']) {
      const s=make(start),d=DOORS[start];
      s.camera=start==='lab'?0:45;
      const x=bounds.left+(view.x+(s.centre-s.camera)*scale)/ratio;
      const y=bounds.top+(view.y+d.y*s.scale*scale)/ratio;
      const mid=y+d.h*s.scale*scale/(2*ratio);
      const hit=(px,py)=>hitsDoor(d,s,view,canvas,px,py);
      assert.ok(hit(x,y-48*scale/ratio));
      assert.ok(hit(x+21,mid));
      assert.ok(hit(x-21,mid));
      assert.ok(hit(x,y+d.h*s.scale*scale/ratio));
      assert.equal(hit(x+100,mid),false);
      assert.equal(hit(x,y-90),false);
    }
  }
});
