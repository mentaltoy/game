// Pack full transparent cells, without re-scaling or cutting out limbs.
// Only the two airborne drawings per foot are needed for the long ascent.
const { PNG } = require('pngjs');
const fs = require('node:fs');
const path = require('node:path');
const src = PNG.sync.read(fs.readFileSync(path.join(__dirname,'extension.png')));
if (src.width!==1024 || src.height!==1536) throw Error('Expected 4x4 source sheet');
const dest = new PNG({width:1024,height:384});
for (const [col,cell] of [6,7,14,15].entries()) {
  PNG.bitblt(src,dest,(cell%4)*256,Math.floor(cell/4)*384,256,384,col*256,0);
}
fs.writeFileSync(path.join(__dirname,'../../dist/assets/stair-flight-v18.png'),PNG.sync.write(dest));
