import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLabWindow,paintLabWindow} from '../dist/lab-window-v24.js';
import {paintLab} from '../dist/wing-v23.js';

const noop=()=>{};
function recorder(){
  const draws=[];
  let x=0,clipped=false;
  const stack=[];
  return {
    draws,beginPath:noop,moveTo:noop,lineTo:noop,closePath:noop,scale:noop,
    clip(){clipped=true;},
    save(){stack.push({x,clipped});},
    restore(){({x,clipped}=stack.pop());},
    translate(dx){x+=dx;},
    drawImage(image){draws.push({image,x,clipped});},
  };
}

// A uniformly opaque painting is enough to check actual alpha values
// across both mattes, including rows far from their lower boundary.
function fixture(t){
  const room={};
  const image=(w,h)=>({data:new Uint8ClampedArray(w*h*4)});
  const old=globalThis.document;
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document;});
  globalThis.document={createElement(){
    const canvas={};
    const ctx={
      ...recorder(),canvas,fill:noop,clearRect:noop,createImageData:image,
      getImageData(x,y,w,h){
        const result=image(w,h);
        result.data.fill(255);
        return result;
      },
      putImageData(data){canvas.data=data.data;},
    };
    return Object.assign(canvas,{getContext:()=>ctx});
  }};
  return createLabWindow(room);
}

test('lab palms are solid in their own plane and clear outside it',t=>{
  const [,middle,near]=fixture(t);
  for(const [plane,inside,outside] of [[near,390,near.width-1],[middle,570,middle.width-1]]){
    const alpha=(x,y)=>plane.image.data[4*((y-plane.y)*plane.width+x)+3];
    for(let y=305;y<=610;y++){
      assert.equal(alpha(inside,y),255);
      assert.equal(alpha(outside,y),0);
    }
  }
});

test('motion uses three camera depths through a fixed clip, with no accumulated drift',t=>{
  const layers=fixture(t);
  const position=camera=>{
    const ctx=recorder();
    paintLabWindow(ctx,layers,camera);
    assert.ok(ctx.draws.every(d=>d.clipped));
    return ctx.draws.map(({x},i)=>Math.round(x-layers[i].x));
  };
  assert.deepEqual(position(0),[]);
  assert.deepEqual(position(-500),[-52,-35,-20,-20]);
  assert.deepEqual(position(-1000),[-104,-70,-40,-40]);
  assert.deepEqual(position(-500),[-52,-35,-20,-20]);
  assert.deepEqual(position(-1644),[]);
  assert.deepEqual(position(0),[]);
});

test('the lab never requests tunnel foliage and uses the untouched room at rest or with reduced motion',t=>{
  const images={lab:{},chemistry:{},windowLayers:fixture(t),
    get forest(){assert.fail('the tunnel cannot supply foliage for the lab');}};
  for(const [camera,animate,count] of [[0,true,0],[-250,false,0],[-250,true,4]]){
    const ctx=recorder();
    ctx.createRadialGradient=()=>({addColorStop:noop});
    ctx.fillRect=ctx.arc=ctx.fill=noop;
    paintLab(ctx,{camera,world:{width:1644},elapsed:1},images,animate);
    assert.equal(ctx.draws.filter(d=>d.image===images.lab).length,1);
    assert.equal(ctx.draws.filter(d=>d.clipped).length,count);
  }
});
