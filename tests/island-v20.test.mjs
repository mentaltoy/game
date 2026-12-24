import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {paintScene} from '../dist/passage-renderer-v19.js';
import {TUNNEL} from '../dist/exploration-v19.js';

const read=path=>readFileSync(new URL('../dist/'+path,import.meta.url));
test('the installed app always starts at the canonical game address',()=>{
  const html=read('index.html').toString();
  const manifest=JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.name,'island');
  assert.equal(manifest.short_name,manifest.name);
  for(const field of ['id','scope','start_url'])assert.equal(manifest[field],'/');
  assert.equal(manifest.display,'fullscreen');
  assert.equal(manifest.orientation,'landscape');
  assert.match(html,/<title>island<\/title>/);
  assert.match(html,/apple-mobile-web-app-capable" content="yes"/);
  assert.match(html,/apple-mobile-web-app-title" content="island"/);
  assert.match(html,/rel="manifest" href="\/manifest.webmanifest"/);
  for(const n of [180,192,512,32]){
    const url='/icons/'+(n===180?'apple-touch-icon':'island-'+n)+'.png';
    if(n===180||n===32)assert.ok(html.includes(url));
    else assert.ok(manifest.icons.some(i=>i.src===url&&i.sizes===n+'x'+n));
    const b=read(url.slice(1));
    assert.equal(b.readUInt32BE(16),n);
    assert.equal(b.readUInt32BE(20),n);
    assert.equal(b[25],2);
  }
});

// Record the transform at each real drawImage call. A math-only test of
// offsets would miss a static layer or a missing option in the renderer.
function sample(camera,animate=true,legacy=false,scale=957/763) {
  const transforms=[],draws={},noop=()=>{};
  let t={x:-camera*scale,s:1};
  const ctx={
    save(){transforms.push({...t});},restore(){t=transforms.pop();},
    translate(dx){t.x+=dx*t.s;},scale(sx){t.s*=sx;},
    drawImage(image){draws[image.name]={x:t.x/scale,w:image.width*t.s/scale};},
    beginPath:noop,moveTo:noop,lineTo:noop,arc:noop,ellipse:noop,fill:noop,fillRect:noop,
    quadraticCurveTo:noop,bezierCurveTo:noop,closePath:noop,clip:noop,stroke:noop,
    createLinearGradient:()=>({addColorStop:noop}),
  };
  const tunnel={name:'tunnel',...TUNNEL};
  const forest=['valley','canopy','fronds'].map((name,i)=>({name,width:i===1?2172:2061,height:i===1?724:763}));
  paintScene(ctx,{scene:'tunnel',camera:camera*scale,scale,elapsed:1,door:0},
    {tunnel,forest:legacy?null:forest},animate);
  assert.equal(transforms.length,0);
  return draws;
}
test('three vegetation depths track the camera in both directions inside the glass',()=>{
  const home=sample(0);
  const ratios={tunnel:1,valley:.22,canopy:.54,fronds:.87};
  assert.deepEqual(Object.keys(home),Object.keys(ratios));
  for (const x of [70,150,300,428.5,660,750,661,150,0]){
    const f=sample(x);
    for(const [name,v] of Object.entries(ratios)){
      assert.ok(Math.abs((home[name].x-f[name].x)-x*v)<1e-6,name);
      assert.ok(f[name].x<=Math.max(0,186-x));
      assert.ok(f[name].x+f[name].w>=Math.min(1310,1944-x));
    }
  }
});
test('reduced motion and the V19 comparison use the original still painting',()=>{
  assert.deepEqual(sample(535,false),sample(535,true,true));
  assert.deepEqual(Object.keys(sample(535,false)),['tunnel']);
});
