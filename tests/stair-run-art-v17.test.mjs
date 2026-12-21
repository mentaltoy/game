import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getStairRunPlacement } from '../dist/stair-run-renderer-v16.js';
import { getRoomStairs } from '../dist/room-layout.js';
import { createRoomMotion, updateRoomMotion, getRoomPose } from '../dist/room-motion.js';

const asset = file => readFileSync(new URL('../dist/assets/'+file,import.meta.url));
const frames = JSON.parse(asset('stair-run-v17.json'));
const world = {width:1644,height:957,characterHeight:266};
const nodes = getRoomStairs(world);
const placement = pose => getStairRunPlacement(pose,{nodes,frames});
const poseAt = (index,facing,stepPhase) => ({
  facing,stepPhase,index,supportFoot:index%2,height:266,stairRunning:true,mode:'stepping',
  stairRunExit:index+facing===0 || index+facing===5,
});
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-6, a+' vs '+b);

const {up, down} = frames.tracks;

test('the two new sheets contain registered full drawings for both supports',()=>{
  assert.deepEqual(down,JSON.parse(asset('stair-run-v16.json')).tracks.down);
  for(const [name,track,n] of [['up',up,8],['stop',up.collect,7]]){
    const png=asset('stair-run-'+name+'-v17.png');
    assert.equal(png.readUInt32BE(16),frames.columns*frames.cellWidth);
    assert.equal(png.readUInt32BE(20),4*frames.cellHeight);
    assert.equal(png[25],6);
    const used=new Set();
    for(const sequence of [track.L,track.R]){
      assert.equal(sequence.length,n);
      let prev=-1;
      for(const {cell,at,sole,crown} of sequence){
        assert.ok(Number.isInteger(cell)&&cell>=0&&cell<16&&!used.has(cell));
        used.add(cell);
        assert.ok(at>prev&&at<1);
        prev=at;
        assert.ok(track.shirt[cell]>0);
        for(const [x,y] of [crown,sole])assert.ok(x>0 && x<frames.cellWidth && y>0 && y<frames.cellHeight);
        assert.ok(sole[1]-crown[1]>310);
      }
    }
  }
});

test('both uphill swings pass through knee lift and extension on a stationary support',()=>{
  const seen=new Set();
  let head;
  for(let i=0;i<5;i++){
    const stance=placement(poseAt(i,1,0));
    for(let j=0;j<240;j++){
      const d=placement(poseAt(i,1,j/240));
      seen.add(d.frame.cell);
      assert.equal(d.scale,266/up.referenceHeight);
      assert.deepEqual(d.contact,stance.contact);
      near(d.x+d.scale*d.frame.sole[0],stance.contact.x);
      near(d.y+d.scale*d.frame.sole[1],stance.contact.y);
      if(head){
        assert.ok(d.head.x>=head.x-1,d.id+' retreats');
        assert.ok(Math.abs(d.head.y-head.y)<12,d.id+' height jump');
      }
      head=d.head;
    }
  }
  assert.equal(seen.size,16);
});

function approach(target,hz,pause,running=true){
  const state=createRoomMotion({world,x:779,facing:1,runStairs:true,
    supportLockedAscent:true,supportLockedDescent:true,runStride:292.6,runSpeed:365.75});
  const tick=input=>{
    updateRoomMotion(state,input,1/hz,{running});
    return getRoomPose(state);
  };
  let input=1,hold=0;
  const poses=[];
  for(let i=0;i<8*hz;i++){
    const p=tick(input);
    if(p.surface!=='stairs'){
      if(poses.length)break;
      continue;
    }
    poses.push(p);
    if(p.facing===-1 && p.stepPhase>.4)break;
    if(input===1 && p.stepTo===target && p.stepPhase>=.45)input=pause?0:-1;
    if(p.mode==='contact-hold' && ++hold>=hz/4 && target<5)input=-1;
  }
  return poses;
}

test('reversing on any intermediate tread lifts the trailing shoe before turning, even after a pause',()=>{
  for(const hz of [30,60,120])for(const pause of [false,true])for(let i=1;i<5;i++){
    const poses=approach(i,hz,pause);
    const held=poses.filter(p=>p.stairRunHold);
    assert.equal(held.length,pause?Math.ceil(hz/4):0);
    const gather=poses.filter(p=>p.stairRunGather);
    assert.ok(gather.length>=Math.floor(hz*.32)-1);
    const drawings=gather.map(placement);
    const first=drawings[0];
    assert.equal(first.frame.cell,i%2?8:0);
    for(const p of held)assert.deepEqual(placement(p),first);
    for(const d of drawings){
      assert.equal(d.kind,'painted');
      assert.equal(d.supportIndex,i);
      assert.equal(d.support,i%2?'R':'L');
      assert.deepEqual(d.contact,first.contact);
      near(d.x+d.frame.sole[0]*d.scale,first.contact.x);
      near(d.y+d.frame.sole[1]*d.scale,first.contact.y);
    }
    const cells=drawings.filter(d=>d.sheet==='collect').map(d=>d.frame.cell);
    assert.deepEqual([...new Set(cells)],up.collect[first.support].map(f=>f.cell));
    assert.equal(drawings.at(-1).sheet,'collect');
    assert.ok(poses.some(p=>p.mode==='turning'&&!placement(p)));
    const launch=poses.filter(p=>p.stairRunAfterAscent&&p.stepPhase<.28).map(placement);
    assert.equal(new Set(launch.map(d=>d.id)).size,2);
    assert.ok(launch[0].pose.x<first.contact.x);
    if(i%2)assert.equal(launch.at(-1).frame.cell,i===1?10:9);
    else assert.ok(launch.at(-1).pose.x<launch[0].pose.x);
  }
});

test('walking turns and walking arrivals keep their dedicated collection and handoff',()=>{
  for(const poses of [approach(3,60,false,false),approach(5,60,true,false)]){
    assert.ok(poses.some(p=>p.mode==='gathering'));
    assert.ok(poses.every(p=>!p.stairRunGather && !p.stairRunAfterAscent));
  }
});
