// Assemble the selected whole drawings at native resolution. The masters
// have slightly uneven gutters; isolate each connected figure before packing.
const { PNG } = require('pngjs');
const fs = require('node:fs');
const path = require('node:path');
const sources = ['sheet','links','recovery','rise'].map(name =>
  PNG.sync.read(fs.readFileSync(path.join(__dirname,name+'.png'))));
const poses = [
  // sheet, cell, belt light x, y (also registration point for left-facing cloth)
  [0,0,164,224],[1,0,159,238],[0,1,560,269],[1,1,534,304],
  [0,2,981,330],[0,3,158,722],[0,5,984,741],[0,4,579,748],
  [1,4,571,751],[1,5,982,745],[0,6,129,1150],[2,3,128,731],
  [2,4,531,735],[2,5,944,725],[2,6,143,1122],[1,7,574,1113],
  [1,8,978,1070],[3,1,537,242],[3,2,962,241],[3,3,181,616],
  [3,4,595,610],[3,5,1019,607],[3,7,600,1009],[3,8,1013,1012]
];
const W=424,H=432;
const atlas=new PNG({width:W*4,height:H*6});
for (const [i,[id,cell,gx,gy]] of poses.entries()) {
  const {width:w,height:h,data}=sources[id];
  const mask=new Uint8Array(w*h), stack=[gy*w+gx];
  let bottom=0,left=w,right=0,top=h;
  while(stack.length) {
    const j=stack.pop();
    if(mask[j]||!(data[j*4+3]>24))continue;
    mask[j]=1;
    const x=j%w,y=Math.floor(j/w);
    bottom=Math.max(bottom,y); top=Math.min(top,y);
    left=Math.min(left,x); right=Math.max(right,x);
    stack.push(j-1,j+1,j-w,j+w);
  }
  if(bottom-top<160||bottom-top>=H-6||right-left>=W-8)throw Error('Check figure '+i);
  const x0=Math.floor((left+right-W)/2), y0=bottom+5-H;
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
    let j=y*w+x;
    if(mask[j])data.copy(atlas.data,((Math.floor(i/4)*H+y-y0)*atlas.width+i%4*W+x-x0)*4,j*4,j*4+4);
  }
  console.log(i,id,cell,'gear',gx-x0,gy-y0,'origin',x0,y0,'height',bottom-top+1,'width',right-left+1);
}
fs.writeFileSync(path.join(__dirname,'../../dist/assets/slide-v22.png'),PNG.sync.write(atlas));
