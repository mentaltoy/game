import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRoomMotion, getRoomPose, updateRoomMotion } from '../dist/room-motion.js';
import { getDescentPlacement } from '../dist/descent-renderer-v15.js';
import { getRoomStairs } from '../dist/room-layout.js';
import { getAscentPlacement } from '../dist/ascent-renderer-v14.js';

const frames = JSON.parse(readFileSync(new URL('../dist/assets/stair-down-v15.json',import.meta.url)));
const up = JSON.parse(readFileSync(new URL('../dist/assets/stair-up-v14.json',import.meta.url)));
const world = {width:1644,height:957,characterHeight:266};
const nodes = getRoomStairs(world);
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);
const down = pose => getDescentPlacement(pose,{nodes,frames});
const poseAt = (index,phase=0) => ({
  mode:'stepping',facing:-1,height:266,supportLockedDescent:true,index,
  stepFrom:index,stepTo:index-1,supportFoot:index%2,stepPhase:phase,stepFromCollected:index===5,
});

test('V15 tracks reference only measured original whole drawings, one scale per sheet',()=>{
  const keys = new Set(), cells = new Set();
  for (const [track,sides] of Object.entries(frames.tracks)) {
    for (const [support,sequence] of Object.entries(sides)) {
      if(track!=='floor') assert.equal(sequence[0][0],0);
      let previous=-1;
      for(const [at,key] of sequence) {
        assert.ok(previous<at && at<1);
        previous=at;
        if(key==='idle')continue;
        keys.add(key);
        const f=frames.frames[key];
        assert.equal(f.support,support);
        assert.ok(frames.referenceHeight[f.sheet]>0);
        assert.ok(Number.isInteger(f.cell) && f.cell>=0 && f.cell<16);
        cells.add(f.sheet+'/'+f.cell);
        for(const [x,y] of [f.feet.L,f.feet.R,f.crown]) {
          assert.ok(x>0 && x<frames.cellWidth && y>0 && y<frames.cellHeight);
        }
      }
    }
  }
  assert.deepEqual(keys,new Set(Object.keys(frames.frames)));
  assert.equal(cells.size,25);
  for (const file of ['stair-down-v15.png','stair-links-v15.png']) {
    const png=readFileSync(new URL('../dist/assets/'+file,import.meta.url));
    assert.equal(png.readUInt32BE(16),frames.columns*frames.cellWidth);
    assert.equal(png.readUInt32BE(20),4*frames.cellHeight);
    assert.equal(png[25],6); // RGBA
  }
});

test('the downward gait keeps one forefoot per tread with alternating anatomical supports',()=>{
  for (const height of [133,266,532]) {
    const layout=nodes.map(n=>({x:n.x*height/266,y:n.y*height/266}));
    for(let i=5;i>=0;i--) {
      for(let j=0;j<100;j++) {
        const pose={...poseAt(i,j/100),height};
        if(!i)Object.assign(pose,{mode:'gathering',lastStep:{stepFrom:1,stepTo:0},gatherProgress:j/100});
        const d=getDescentPlacement(pose,{nodes:layout,frames});
        if(d.kind==='ground')continue;
        const support=i%2?'R':'L';
        assert.equal(d.support,support);
        assert.equal(d.supportIndex,i);
        near(d.scale,height/frames.referenceHeight[frames.frames[d.key].sheet]);
        near(d.feet[support].x,d.contact.x);
        near(d.feet[support].y,d.contact.y);
        near(d.contact.x,((i?1065.4-(5-i)*30:916)/266-29/505)*height);
        near(d.contact.y,(i?687+(5-i)*21:800)*height/266);
      }
    }
  }
});

test('hold, same-direction restart and collection all start on the landed painting',()=>{
  for(let i=4;i>0;i--) {
    const pose={...poseAt(i),lastStep:{stepFrom:i+1,stepTo:i}};
    const hold=down({...pose,mode:'contact-hold'});
    for(const d of [down(pose),down({...pose,mode:'gathering',gatherProgress:0})]) {
      assert.equal(d.key,hold.key);
      assert.deepEqual(d.feet,hold.feet);
      assert.deepEqual(d.head,hold.head);
    }
    assert.equal(down({...pose,mode:'turning',turn:{progress:.5}}),null);
    assert.equal(down({...pose,facing:1}),null);
    assert.equal(down({...pose,stepFromCollected:true}).kind,'ground');
  }
});

test('the landing shortcut descends through the same contact sequence at 30, 60 and 120 Hz',()=>{
  const sequences=[];
  for(const fps of [30,60,120])for(const running of [true,false]){
    const state=createRoomMotion({world,x:world.width*.715,facing:-1,supportLockedAscent:true,supportLockedDescent:true});
    assert.equal(state.surface,'upper');
    assert.equal(getRoomPose(state).facing,-1);
    let previous=null;
    const keys=[];
    for(let i=0;i<fps*6 && state.surface!=='lower';i++){
      updateRoomMotion(state,-1,1/fps,{running});
      const p=getRoomPose(state);
      if(p.surface!=='stairs'||p.mode!=='stepping')continue;
      assert.equal(getAscentPlacement(p,{nodes,frames:up.frames??up}),null);
      const d=down(p);
      if(d.kind!=='painted'||d.key===previous?.key)continue;
      if(previous){
        assert.ok(d.head.x<=previous.head.x+.01,'Recoil at '+d.key);
        assert.ok(previous.head.x-d.head.x<=8,'Horizontal head jump at '+d.key);
        assert.ok(Math.abs(d.head.y-previous.head.y)<=8,'Vertical head jump at '+d.key);
      }
      keys.push(d.key);
      previous=d;
    }
    assert.equal(state.surface,'lower');
    assert.deepEqual(keys.slice(-2),['a14','a15']);
    assert.equal(keys.filter(k=>k==='a15').length,1);
    assert.equal(keys.filter(k=>k==='a0').length,2);
    assert.equal(keys.filter(k=>k==='a7').length,2);
    sequences.push(keys);
  }
  for(const keys of sequences) assert.deepEqual(keys,sequences[0]);
});
