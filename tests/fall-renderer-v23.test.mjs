import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {getFallPlacement,createFallRenderer} from '../dist/fall-renderer-v23.js';
import {getSlidePlacement} from '../dist/slide-renderer-v22.js';
import {fallingPose} from '../dist/gap-v23.js';

const wing={left:-1123,right:-969};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} vs ${b}`);
const origin={x:wing.left+14,facing:1,height:266,floor:800};

test('both directions use all eight complete paintings without changing scale or bobbing',()=>{
  const png=readFileSync(new URL('../dist/assets/fall-v23.png',import.meta.url));
  const width=png.readUInt32BE(16), height=png.readUInt32BE(20);
  assert.deepEqual([width,height,png[25]],[1774,887,6]);
  assert.throws(()=>createFallRenderer({atlas:{width,height}}),/cintura/);
  for(const hz of [30,60,120])for(const facing of [-1,1]){
    const cells=new Set();
    let previousY=-Infinity;
    for(let i=0;i<.6*hz;i++){
      const p=fallingPose({origin,from:'run',facing,x:origin.x,travel:64*facing,elapsed:i/hz},origin);
      const {scale,headY,frame,facing:direction}=getFallPlacement(p,wing);
      assert.equal(direction,facing);
      cells.add(frame.cell);
      assert.ok(frame.x>=0 && frame.x+frame.w<=width);
      assert.ok(frame.y>=0 && frame.y+frame.h<=height);
      assert.ok(frame.crownY>=frame.y && frame.crownY<frame.y+frame.h);
      assert.ok(headY>=previousY);
      previousY=headY;
      close(scale,p.height/397);
      close(headY-p.fallDrop,p.floor-356*scale);
    }
    assert.deepEqual([...cells],[0,1,2,3,4,5,6,7]);
  }
});

test('the first falling pose follows the head all the way through a slide',()=>{
  for(const facing of [-1,1])for(let i=0;i<=105;i++){
    const slide={...origin,facing,slidePhase:'glide',slideTime:i/100,slidePlant:origin.x+facing*28};
    const p=fallingPose({origin:slide,from:'slide',facing,x:origin.x,travel:facing*65,elapsed:0},origin);
    const {headX,headY}=getFallPlacement(p,wing);
    const {frame,scale,root}=getSlidePlacement(slide);
    close(headX,slide.x+facing*(frame.crown-root)*scale);
    close(headY,slide.floor-(428-frame.top)*scale);
  }
});

test('a short jump redirects the foot away from the landing wall in either direction',()=>{
  for(const facing of [-1,1]) {
    const x=facing===1 ? wing.right-1 : wing.left+1;
    const jump={...origin,x,facing,jumpPhase:'land'};
    const p=fallingPose({origin:jump,from:'jump',facing,x,travel:-facing*60,elapsed:0},origin);
    const {frame,tilt}=getFallPlacement(p,wing);
    assert.equal(frame.cell,1);
    assert.ok(tilt>0);
  }
});
