// Pack full drawings without resizing into 4 columns of five rows.
// The first two columns identify sheet and cell, the last two are crop origins.
const { PNG } = require('pngjs');
const fs = require('node:fs');
const path = require('node:path');
const sources = Object.fromEntries(['sheet','links','trans'].map(name =>
  [name,PNG.sync.read(fs.readFileSync(path.join(__dirname,name+'.png')))]));
const cells = [
  ["links",0,29,36],
  ["sheet",0,29,49],
  ["links",1,336,71],
  ["trans",2,643,48],
  ["sheet",3,955,49],
  ["links",3,953,46],
  ["links",4,33,442],
  ["trans",4,40,442],
  ["sheet",5,340,446],
  ["trans",5,348,442],
  ["sheet",6,652,442],
  ["links",6,649,440],
  ["trans",7,975,444],
  ["trans",8,47,868],
  ["links",8,39,864],
  ["sheet",9,321,882],
  ["links",9,336,879],
  ["sheet",11,949,874],
  ["links",11,951,868],
  ["trans",11,939,872]
];
const w=256, h=384;
const atlas=new PNG({width:w*4,height:h*5});
for (const [i,[name,cell,sx,sy]] of cells.entries()) {
  const src=sources[name];
  if (src.width!==1254 || src.height!==1254) throw Error('Expected square 4 by 3 master');
  // Clip to the original cell to avoid a neighbouring drawing in the
  // transparent gutters. The faint matte of the third sheet peaks at 16/255.
  const x0=Math.round(cell%4*src.width/4), x1=Math.round((cell%4+1)*src.width/4);
  const y0=Math.floor(cell/4)*src.height/3, y1=y0+src.height/3;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(x+sx<x0||x+sx>=x1||y+sy<y0||y+sy>=y1)continue;
    const j=((sy+y)*src.width+sx+x)*4;
    if(src.data[j+3] <= (name==='trans'?16:4)) continue;
    if(!x||!y||x===w-1||y===h-1)throw Error('Clipped artwork in cell '+i);
    src.data.copy(atlas.data,((Math.floor(i/4)*h+y)*atlas.width+i%4*w+x)*4,j,j+4);
  }
}
fs.writeFileSync(path.join(__dirname,'../../dist/assets/jump-v19.png'),PNG.sync.write(atlas));
