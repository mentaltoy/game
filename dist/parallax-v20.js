import {drawWaterfall} from './waterfall-v21.js?v=21';

// Island's landscape layers use painting coordinates, before conversion
// to world pixels. A tracking factor of 1 moves with the architecture,
// 0 stays on the horizon. One camera sample drives every plane in a frame.
export const DEPTH = Object.freeze({ distant: .22, canopy: .54, near: .87 });

export function layerOffset(camera, tracking, reduced=false) {
  return reduced ? 0 : camera * (1-tracking);
}

export function paintLayers(ctx, layers, camera, reduced=false) {
  for (const layer of layers) {
    ctx.save();
    const x=layer.x+layerOffset(camera,layer.tracking,reduced);
    ctx.translate(x,layer.y);
    ctx.scale(layer.width/layer.image.width,layer.height/layer.image.height);
    ctx.drawImage(layer.image,0,0);
    // Details such as a waterfall belong to the same plane as their source.
    layer.detail?.(ctx);
    ctx.restore();
  }
}

// Six independent panes traced on the original 2061 × 763 tunnel. Outside
// them all pixels remain the original painting, including both crossbars.
function traceWindows(ctx) {
  ctx.beginPath();
  ctx.moveTo(187,121);ctx.lineTo(766,121);
  ctx.quadraticCurveTo(747,173,734,230);ctx.lineTo(219,230);
  ctx.quadraticCurveTo(206,170,187,121);ctx.closePath();
  ctx.moveTo(221,244);ctx.lineTo(730,244);
  ctx.bezierCurveTo(696,371,698,460,698,578);ctx.lineTo(241,578);
  ctx.bezierCurveTo(241,459,249,376,221,244);ctx.closePath();

  ctx.moveTo(798,121);ctx.lineTo(1374,121);
  ctx.quadraticCurveTo(1352,176,1338,230);ctx.lineTo(754,230);
  ctx.quadraticCurveTo(768,175,798,121);ctx.closePath();
  ctx.moveTo(751,244);ctx.lineTo(1333,244);
  ctx.bezierCurveTo(1301,367,1302,481,1303,578);ctx.lineTo(719,578);
  ctx.bezierCurveTo(717,463,720,360,751,244);ctx.closePath();

  ctx.moveTo(1401,121);ctx.lineTo(1943,121);
  ctx.quadraticCurveTo(1917,174,1899,230);ctx.lineTo(1358,230);
  ctx.quadraticCurveTo(1372,176,1401,121);ctx.closePath();
  ctx.moveTo(1354,244);ctx.lineTo(1894,244);
  ctx.bezierCurveTo(1859,360,1867,489,1867,578);ctx.lineTo(1323,578);
  ctx.bezierCurveTo(1321,473,1325,346,1354,244);ctx.closePath();
}

function legacyFalls(ctx,time) {
  ctx.save();
  ctx.lineCap='round';
  ctx.strokeStyle='#e7faef';
  for(let i=0;i<34;i++){
    const u=(time*(.45+(i%5)*.032)+i*.38197)%1;
    const x=1136+(i*19%14)-28*u-1.6*Math.sin(i+u*5);
    const y=376+228*u*u;
    ctx.globalAlpha=.21*Math.sin(u*Math.PI)**.6;
    ctx.lineWidth=.65+i%4*.31;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-1.4,y+3+13*u);ctx.stroke();
  }
  ctx.restore();
}

export function forestLayers([valley,canopy,fronds],time,animate,flow=false) {
  return [
    {image:valley,tracking:DEPTH.distant,x:-190,y:37,width:1770,height:656,
      detail:animate ? ctx=>(flow ? drawWaterfall : legacyFalls)(ctx,time) : null},
    {image:canopy,tracking:DEPTH.canopy,x:-75,y:160,width:1820,height:498},
    {image:fronds,tracking:DEPTH.near,x:82,y:110,width:2000,height:571},
  ];
}

export function paintForest(ctx,images,camera,time,flow=false) {
  ctx.save();
  traceWindows(ctx);
  ctx.clip();
  const layers=forestLayers(images,time,true,flow);
  paintLayers(ctx,layers,camera);
  // Distant haze seen through tinted glass, with faint diagonal highlights.
  const glass=ctx.createLinearGradient(0,120,0,578);
  glass.addColorStop(0,'rgba(151,192,185,.08)');
  glass.addColorStop(.55,'rgba(103,149,149,.14)');
  glass.addColorStop(1,'rgba(37,71,76,.32)');
  ctx.fillStyle=glass;
  ctx.fillRect(174,118,1785,462);
  ctx.fillStyle='rgba(224,248,241,.034)';
  for(const [x,w] of [[420,86],[522,14],[1156,58],[1752,133],[1897,13]]) {
    ctx.beginPath();ctx.moveTo(x,118);ctx.lineTo(x+w,118);
    ctx.lineTo(x+w-224,580);ctx.lineTo(x-224,580);ctx.closePath();ctx.fill();
  }
  ctx.restore();
}
