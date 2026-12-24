import test from 'node:test';
import assert from 'node:assert/strict';
import {drawWaterfall} from '../dist/waterfall-v21.js';

// Sample the rendered ribbons rather than a separate model of the fall.
function sample(time) {
  const ribbons=[], mist=[], spray=[];
  let path=[], depth=0;
  const point=(x,y)=>path.push([x,y]);
  drawWaterfall({
    save(){depth++}, restore(){depth--},
    beginPath(){path=[]}, moveTo:point, lineTo:point, closePath(){},
    ellipse(x,y){spray.push([x,y])},
    fill(){
      if(!path.length)return;
      const ys=path.map(p=>p[1]);
      ribbons.push((Math.min(...ys)+Math.max(...ys))/2);
    },
    createRadialGradient(x,y){mist.push([x,y]);return {addColorStop(){}}},
    fillRect(){},
  },time);
  assert.equal(depth,0);
  return {ribbons,mist,spray};
}

test('water accelerates down the painted cliff while mist rises from below',()=>{
  const a=sample(1), b=sample(1+1/24);
  assert.deepEqual(a,sample(1),'repainting at the same time must not introduce flicker');
  const speedAt=(top,bottom)=>{
    const dy=a.ribbons.flatMap((y,i)=>y>=top && y<bottom ? [b.ribbons[i]-y] : []);
    assert.ok(dy.length && dy.every(v=>v>0));
    return dy.reduce((s,v)=>s+v,0)/dy.length;
  };
  assert.ok(speedAt(510,575)>speedAt(395,430)*1.5);
  assert.ok(a.mist.some(([,y],i)=>y>565 && b.mist[i][1]<y));
  assert.ok(a.spray.some(([,y],i)=>y<550 && b.spray[i][1]>y));
});
