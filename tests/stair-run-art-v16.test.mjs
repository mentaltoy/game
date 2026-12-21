import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getStairRunPlacement } from '../dist/stair-run-renderer-v16.js';
import { getRoomStairs } from '../dist/room-layout.js';
import { createRoomMotion, updateRoomMotion, getRoomPose } from '../dist/room-motion.js';
import { chooseRunFrame } from '../dist/run-renderer-v10.js';

const asset = file => readFileSync(new URL('../dist/assets/'+file,import.meta.url));
const frames = JSON.parse(asset('stair-run-v16.json'));
const world = {width:1644,height:957,characterHeight:266};
const nodes = getRoomStairs(world);
const placement = pose => getStairRunPlacement(pose,{nodes,frames});
const poseAt = (index,facing,stepPhase) => ({
  facing,stepPhase,index,supportFoot:index%2,height:266,stairRunning:true,mode:'stepping',
  stairRunExit:index+facing===0 || index+facing===5,
});
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-6, a+' vs '+b);

test('the 29 original stair paintings use valid, ordered cells and complete landmarks',()=>{
  let cells=0;
  for(const [name,track] of Object.entries(frames.tracks)){
    const png=asset('stair-run-'+name+'-v16.png');
    assert.equal(png.readUInt32BE(16),frames.columns*frames.cellWidth);
    assert.equal(png.readUInt32BE(20),4*frames.cellHeight);
    assert.equal(png[25],6); // RGBA
    const used=new Set();
    for(const sequence of [track.L,track.R]){
      assert.equal(sequence[0].at,0);
      assert.ok(sequence.every((f,i)=>f.at<1 && (!i||f.at>sequence[i-1].at)));
    }
    for(const {cell,crown,sole} of [...track.L,...track.R,...(track.exit?[track.exit]:[])]){
      assert.ok(Number.isInteger(cell)&&cell>=0&&cell<16&&!used.has(cell));
      used.add(cell);
      for(const [x,y] of [crown,sole])assert.ok(x>0 && x<256 && y>0 && y<384);
      assert.ok(sole[1]-crown[1]>310);
    }
    cells+=used.size;
  }
  assert.equal(cells,29);
});

test('each painted support locks the selected toe and the head advances across steps',()=>{
  for(const facing of [1,-1]){
    let head;
    const painted = new Set();
    for(let i=facing>0?0:5; i>=0 && i+facing>=0 && i+facing<=5; i+=facing){
      const stance=placement(poseAt(i,facing,0));
      for(let j=0;j<240;j++){
        const d=placement(poseAt(i,facing,j/240));
        painted.add(d.id);
        assert.equal(d.support,i%2?'R':'L');
        assert.equal(d.scale,stance.scale);
        if(!d.flight){
          assert.deepEqual(d.contact,stance.contact);
          near(d.x+d.scale*d.frame.sole[0],d.contact.x);
          near(d.y+d.scale*d.frame.sole[1],d.contact.y);
        } else {
          assert.equal(i,1);
          assert.equal(facing,-1);
          assert.equal(d.contact.contact,0);
          near(d.contact.y+d.contact.clearance,nodes[0].y);
        }
        if(head){
          assert.ok((d.head.x-head.x)*facing>=-1, d.id+' retreats');
          assert.ok(Math.abs(d.head.y-head.y)<12, d.id+' height jump');
        }
        head=d.head;
      }
    }
    assert.equal(painted.size,facing===1?14:15);
  }
});

test('turns launch from collected feet, while a split stance resumes the same contact',()=>{
  for(const facing of [1,-1])for(let i=1;i<5;i++){
    const pose=poseAt(i,facing,0);
    const hold={...pose,mode:'contact-hold',stairRunning:false,stairRunHold:true};
    assert.deepEqual(placement(hold),placement(pose));
    assert.equal(placement({...hold,stairRunHold:false}),null);
    const launch=stepPhase=>placement({...pose,stepPhase,stepFromCollected:true});
    assert.equal(chooseRunFrame(launch(.05).pose).cell,0);
    assert.equal(chooseRunFrame(launch(.2).pose).cell,1);
    assert.equal(launch(.32).kind,'painted');
    assert.ok(![0,8].includes(launch(.32).frame.cell));
  }
});

test('the release drawing is visible even at 30 Hz, only on uninterrupted exits to the floor',()=>{
  for(const hz of [30,60,120]){
    const state=createRoomMotion({world,x:1180,facing:-1,runStairs:true,
      supportLockedAscent:true,supportLockedDescent:true,runStride:292.6,runSpeed:365.75});
    let flight=0;
    for(let tick=0;tick<3*hz;tick++){
      updateRoomMotion(state,-1,1/hz,{running:true});
      const p=getRoomPose(state);
      if(placement(p)?.flight)flight++;
      if(p.surface==='lower')break;
    }
    assert.ok(flight>0&&flight<=Math.ceil(hz*.04));
  }
  assert.ok(!placement({...poseAt(1,-1,.99),stairRunExit:false,stairRunStopping:true}).flight);
});
