// Pack only complete, unmodified drawings. Run with pngjs on NODE_PATH.
// The original near/far contacts and the two drawings just before landing
// are retained to make the raised knee come down before the next tread.
const { PNG } = require('pngjs');
const fs = require('node:fs');
const path = require('node:path');
const assets = path.join(__dirname, '../../dist/assets');
const previous = PNG.sync.read(fs.readFileSync(path.join(assets,'stair-run-up-v16.png')));
const lift = PNG.sync.read(fs.readFileSync(path.join(__dirname,'knee-lift.png')));
const output = new PNG({width:1024,height:1536});
const cells = [
  [previous,0], [previous,1], [previous,2], [previous,3],
  [lift,4], [lift,5], [lift,6], [previous,6],
  [previous,8], [previous,9], [previous,10], [previous,11],
  [previous,12], [lift,13], [lift,15], [previous,15],
];
for (const [i,[sheet,c]] of cells.entries()) {
  if (sheet.width!==1024 || sheet.height!==1536) throw Error('Expected a 4x4 sheet');
  PNG.bitblt(sheet,output,c%4*256,Math.floor(c/4)*384,256,384,i%4*256,Math.floor(i/4)*384);
}
fs.writeFileSync(path.join(assets,'stair-run-up-v17.png'),PNG.sync.write(output));
