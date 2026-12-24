import {getSlidePlacement} from './slide-renderer-v22.js?v=22';

// Eight full-body paintings. Source rectangles include the raised hands
// and have uneven gutters. The last two crowns sit well below the top.
const REFERENCE=397;
const frames=[
  // time, left, top, width, height, belt light x/y, lean, crown x/y
  [0,   78,  24, 292, 351, 211, 180,  .14, 245, 31],
  [.085,533, 38, 231, 363, 637, 186,  .15, 689, 45],
  [.165,960, 42, 274, 387,1087, 205,  .06,1128, 49],
  [.250,1395,18, 272, 380,1520, 176,  .12,1546, 25],
  [.335,110,459, 201, 396, 212, 621, -.13, 212,467],
  [.425,546,453, 201, 420, 657, 632, -.09, 631,475],
  [.525,1007,444,180, 443,1097, 650, -.10,1067,505],
  [.635,1465,444,166, 443,1538, 678, -.09,1512,536],
].map(([time,x,y,w,h,gearX,gearY,lean,crownX,crownY],cell)=>
  ({time,x,y,w,h,gearX,gearY,lean,crownX,crownY,cell}));

const ease=value=>{
  const t=Math.max(0,Math.min(1,value));
  return t*t*(3-2*t);
};

export function getFallPlacement(pose,wing) {
  const {fallProgress:t,fallOrigin:origin,height}=pose;
  const facing=pose.facing<0?-1:1, scale=height/REFERENCE;
  const slide=origin?.slidePhase ? getSlidePlacement(origin) : null;
  // Match the slide crown at its 428-pixel baseline. Feet can drop
  // before the head passes the lip. Rotate upright as the hips clear.
  const approach=slide ? (slide.frame.crown-slide.root)*slide.scale : 0;
  const startHeight=slide ? (428-slide.frame.top)*slide.scale
    : pose.fallFrom==='walk' ? height : 356*scale;
  const low=slide && startHeight<height*.78;
  const impact=pose.fallFrom==='jump' && wing && origin
    ? 1-ease((facing===1 ? wing.right-origin.x : origin.x-wing.left)/(height*.31)) : 0;
  const first=low ? .25 : pose.fallFrom==='walk' || impact>0 ? .085 : 0;
  const phase=first+(1-first)*t;
  let frame=frames[0];
  for(const next of frames)if(next.time<=phase)frame=next;
  // Avoid a bounding-box jump as the hands pass the crown. The head
  // follows the same ballistic path in all eight whole-body paintings.
  const turn=low ? ease(t/.35) : ease((phase-.16)/.33);
  const tilt=(Math.min(0,approach/height)*2.5+.105*impact)*(1-ease(t/.39));
  const headX=pose.x+facing*(approach*(1-ease(t/.36)) - 26*turn*scale);
  const headY=pose.floor+pose.fallDrop-startHeight;
  return {frame,scale,facing,headX,headY,tilt,id:'fall-v23-'+frame.cell};
}

function surface(width,height) {
  const image=document.createElement('canvas');
  image.width=width;
  image.height=height;
  return image.getContext('2d',{willReadFrequently:true});
}

// Calibrate once on load. The pager is on his right hip. From the other
// side, put the same swatch of belt and khaki as in the running paintings.
function prepare(atlas,patch,frame,far) {
  const {x,y,w,h,gearX,gearY,lean,crownX,crownY}=frame;
  const ctx=surface(w,h);
  ctx.drawImage(atlas,x,y,w,h,0,0,w,h);
  const pixels=ctx.getImageData(0,0,w,h), data=pixels.data;
  for(let i=0;i<data.length;i+=4) {
    if(!data[i+3])continue;
    const px=x+(i/4)%w, py=y+Math.floor(i/(4*w));
    const dx=px-gearX, dy=py-gearY;
    if(far && Math.abs(dx)<24 && Math.abs(dy)<27) {
      const u=dx+lean*dy,v=dy-lean*dx;
      const weight=1-ease(Math.max((Math.abs(u)-9)/5,(Math.abs(v-2)-16)/5));
      if(weight>0){
        const j=(Math.round(54+v*1.35)*112+Math.round(55+u*1.35))*4;
        for(let c=0;c<3;c++)data[i+c]+=weight*(patch[j+c]-data[i+c]);
      }
    }
    const r=data[i],g=data[i+1],b=data[i+2];
    const head=(1-ease((Math.abs(px-crownX)-24)/11))*(1-ease((py-crownY-40)/16));
    const skin=ease((r-g-24)/11)*(1-ease((dy-18)/20));
    const hair=head*(1-skin);
    const khaki=ease((dy+13)/20)*(1-skin);
    const shirt=(1-skin-hair)*(1-khaki);
    const gain=1-.21*hair-.08*shirt-.048*khaki;
    data[i]=r*(gain-.011*shirt);
    data[i+1]=g*(gain-.062*skin-.04*khaki);
    data[i+2]=b*(gain+.045*shirt-.153*skin-.135*khaki);
  }
  ctx.putImageData(pixels,0,0);
  return ctx.canvas;
}

export function createFallRenderer({atlas,devicePatchAtlas,wing}) {
  if(atlas?.width!==1774 || atlas.height!==887 || devicePatchAtlas?.width!==448 || devicePatchAtlas.height!==336)
    throw Error('Tavola della caduta o cintura non disponibile');
  const cloth=surface(112,112);
  cloth.drawImage(devicePatchAtlas,112,0,112,112,0,0,112,112);
  const patch=cloth.getImageData(0,0,112,112).data;
  const images=frames.map(frame=>[false,true].map(far=>prepare(atlas,patch,frame,far)));
  return {
    source:{renderer:'whole-painted-fall-v23',grading:'fall-static-v23',frameCount:frames.length,
      referenceHeight:REFERENCE,device:'right-hip-hidden-when-left'},
    getArtwork(pose){return pose.fallPhase==='gone'?'fall-gone':getFallPlacement(pose,wing).id;},
    getFootprints(){return [];},
    draw(ctx,pose,{alpha=1,reflection=false}={}) {
      if(reflection || pose.fallPhase==='gone')return;
      const {frame,scale,facing,headX,headY,tilt}=getFallPlacement(pose,wing);
      ctx.save();
      ctx.globalAlpha*=alpha;
      ctx.imageSmoothingEnabled=true;
      ctx.imageSmoothingQuality='high';
      ctx.translate(headX,headY);
      ctx.scale(facing*scale,scale);
      if(tilt)ctx.rotate(tilt);
      ctx.drawImage(images[frame.cell][Number(facing<0)],frame.x-frame.crownX,frame.y-frame.crownY);
      ctx.restore();
    },
  };
}
