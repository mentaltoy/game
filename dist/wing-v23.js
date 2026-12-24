import {paintLabWindow} from './lab-window-v24.js?v=24';

// The original lab starts at x=0. The shaft lips are measured on the
// chemistry painting, not in screen coordinates. The tunnel has its own scale.
const WEST=-2099, EAST=2061;
export const WING=Object.freeze({
  min:WEST+99, left:-1123, right:-969, tunnelWidth:EAST+1679,
});
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));

// Leave the opening composition intact. Pan as the player runs past
// the desk, and settle with the gap still in sight on a retry.
export function followLab(state,pose,dt,snap=false){
  if(!state?.wing || !state.room)return;
  const lead=clamp((550-pose.x)*.27,0,310);
  const target=clamp(pose.x-state.world.width*.35-lead,WEST,0);
  const delta=state.camera-target;
  const k=14, slope=state.cameraVelocity+k*delta, decay=Math.exp(-k*dt);
  state.camera=clamp(target+(delta+slope*dt)*decay,WEST,0);
  state.cameraVelocity=(state.cameraVelocity-k*slope*dt)*decay;
  if(snap || (Math.abs(state.camera-target)<.015 && Math.abs(state.cameraVelocity)<.1)){
    state.camera=target;
    state.cameraVelocity=0;
  }
}

// Match the height of the worktops, walking line, and front edges of
// both slabs. All bands share their exact boundary in drawing space.
function matchDeck(ctx,image,x,w,ys){
  for(let i=1;i<ys.length;i++){
    const [sy,y]=ys[i-1],[bottom,end]=ys[i];
    ctx.drawImage(image,0,sy,image.width,bottom-sy,x,y,w,end-y);
  }
}
function light(ctx,x,y,r,colour,strength){
  ctx.save();
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,colour);
  g.addColorStop(1,'transparent');
  ctx.globalCompositeOperation='screen';
  ctx.globalAlpha=strength;
  ctx.fillStyle=g;
  ctx.fillRect(x-r,y-r,2*r,2*r);
  ctx.restore();
}

function chemistry(ctx,art,time,animate){
  matchDeck(ctx,art,WEST,2106,[[0,0],[259,282],[282,305],[352,386],[365,403],[467,529],[555,654],[685,778],
    [705,800],[764,874],[846,957]]);
  if(!animate)return;
  for(const x of [WING.left-24,WING.right+24]){
    light(ctx,x,798,37,'#ffb323',.23+.085*Math.sin(2.6*time));
  }
  ctx.save();
  ctx.translate(WEST,0);
  ctx.scale(2106/1860,1);
  // Tiny bubbles inside the round flask. Light catches just one side.
  for(let i=0;i<8;i++){
    const t=(time*(.54+i*.045)+i*.38197)%1;
    const x=388+(i*13%22)+1.2*Math.sin(i+t*5);
    ctx.globalAlpha=Math.sin(t*Math.PI)*.68;
    ctx.fillStyle='#ffe29e';
    ctx.beginPath();ctx.arc(x,613-21*t,.75+i%3*.25,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
  light(ctx,WEST+(1412+56*(time*.62%1))*2106/1860,590,10,'#b4ff94',.24);
}

// Finish the cropped plants at both former screen edges. Near leaves
// pass slightly faster than the architecture, with foliage over the feet.
export function plantReturn(ctx,plant,state,animate){
  const tunnel=state.scene==='tunnel';
  const seam=tunnel ? EAST*state.scale : 0;
  if(seam<state.camera-545 || seam>state.camera+state.world.width+545)return;
  const offset=animate?(state.camera+state.world.width*.5-seam)*-.042:0;
  const x=seam+offset;
  ctx.save();
  if(tunnel){
    ctx.translate(x+446,0);ctx.scale(-1,1);
    ctx.drawImage(plant,0,755,770,218);
  }else{
    // The first composition stays identical while the new leaves
    // enter gently at the left edge, including on the way back.
    ctx.globalAlpha=clamp(-state.camera/180,0,1);
    ctx.translate(x-431,0);
    ctx.drawImage(plant,0,738,764,238);
  }
  ctx.restore();
}

// Preserved only for the historical ?v=23 link.
function legacyLabGlass(ctx,forest,offset){
  if(offset>=0 || offset<=-1644)return;
  const [,canopy,fronds]=forest;
  ctx.save();
  ctx.beginPath();
  ctx.rect(313,306,435,80);
  ctx.rect(313,404,435,206);
  ctx.moveTo(205,306);ctx.lineTo(293,306);ctx.lineTo(293,386);ctx.lineTo(157,386);ctx.closePath();
  ctx.moveTo(147,404);ctx.lineTo(293,404);ctx.lineTo(293,507);
  ctx.lineTo(232,507);ctx.lineTo(202,535);ctx.lineTo(202,572);ctx.lineTo(143,572);ctx.closePath();
  ctx.moveTo(768,306);ctx.lineTo(902,306);ctx.lineTo(901,386);ctx.lineTo(768,386);ctx.closePath();
  ctx.moveTo(768,404);ctx.lineTo(895,404);ctx.lineTo(858,610);ctx.lineTo(768,610);ctx.closePath();
  ctx.clip();
  const alpha=clamp(-offset/240,0,1);
  ctx.globalAlpha=.46*alpha;
  ctx.drawImage(canopy,-84+offset*.35,221,1500,410);
  ctx.globalAlpha=.40*alpha;
  ctx.drawImage(fronds,82+offset*.13,271,1115,369);
  ctx.restore();
}

export function paintLab(ctx,state,images,animate){
  const scroll=state.camera;
  if(scroll<0)chemistry(ctx,images.chemistry,state.elapsed,animate);
  if(scroll<=-state.world.width)return;
  // Skip the pale one-pixel scan border where the two paintings join.
  if(scroll===0)ctx.drawImage(images.lab,0,0);
  else ctx.drawImage(images.lab,2,0,1642,957,2,0,1642,957);
  if(scroll<0){
    // Close the join between equipment racks with the same utility riser.
    ctx.drawImage(images.chemistry,959,215,34,466,-30,105,34,672);
  }
  if(animate && images.windowLayers)paintLabWindow(ctx,images.windowLayers,scroll);
  else if(animate && images.legacyGlass)legacyLabGlass(ctx,images.forest,scroll);
}

export function clipDeck(ctx,wing,y,inside){
  ctx.beginPath();
  if(inside){
    ctx.rect(WEST,0,-WEST+1644,y);
    ctx.rect(wing.left,y,wing.right-wing.left,957-y);
  } else {
    ctx.rect(WEST,0,wing.left-WEST,957);
    ctx.rect(wing.right,0,1644-wing.right,957);
  }
  ctx.clip();
}

export function paintShaft(ctx,wing){
  const g=ctx.createLinearGradient(0,799,0,950);
  g.addColorStop(0,'rgba(9,8,7,0)');
  g.addColorStop(.52,'rgba(9,8,7,.42)');
  g.addColorStop(1,'#090807');
  ctx.fillStyle=g;
  ctx.fillRect(wing.left,799,wing.right-wing.left,158);
}

function radio(ctx,art,time,animate){
  ctx.save();
  ctx.translate(EAST-1,0);
  matchDeck(ctx,art,0,1680,[[0,0],[659,589],[740,660],[845,763]]);
  if(animate){
    ctx.scale(1680/1860,589/659);
    // Rotate only the reel hubs. The deck, reels' rims and VU meters stay fixed.
    for(const x of [1528,1622]){
      ctx.save();
      ctx.translate(x,360);
      ctx.beginPath();ctx.arc(0,0,42,0,2*Math.PI);ctx.clip();
      ctx.rotate(-time*(x===1528 ? .87 : 1.04));
      ctx.drawImage(art,x-44,316,88,88,-44,-44,88,88);
      ctx.restore();
    }
    const a=time*1.6;
    ctx.translate(361,517);
    ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,26,a-.44,a);ctx.closePath();
    ctx.fillStyle='rgba(134,248,99,.13)';ctx.fill();
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.cos(a)*26,Math.sin(a)*26);
    ctx.strokeStyle='rgba(200,254,147,.68)';ctx.stroke();
    ctx.translate(-361,-517);
    ctx.fillStyle='#ffefa5';
    for(let i=0;i<42;i++){
      const t=(time*(.32+i%5*.1)+i*.38197)%1;
      ctx.globalAlpha=.58*Math.sin(Math.PI*t)**3;
      ctx.fillRect(980+(i*73%208)+4*t,400+(i*23%67),3+i%6,.86);
    }
  }
  ctx.restore();
}

export function paintRadio(ctx,state,images,animate){
  if(state.camera+state.world.width<EAST*state.scale)return;
  radio(ctx,images.radio,state.elapsed,animate);
}
