import {paintLab,paintRadio} from './wing-v23.js?v=24';
import {paintForest} from './parallax-v20.js?v=21';
import {DOORS,TUNNEL,ease,passageShade} from './exploration-v19.js?v=23';

// The steel panel slides behind its original painted jamb. The view on
// the far side is a crop of the *other* room, at the same floor level.
function drawDoor(ctx,scene,images,amount,flow) {
  if(amount<=0)return;
  const {x,y,w,h,direction}=DOORS[scene];
  const distance=ease(amount)*w;
  const opening=scene==='lab' ? [flow ? 837 : 1074,164,258,449] : [128,291,226,509];
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x-.4,y-.6,w+1,h+1,[6,6,0,0]);
  ctx.clip();
  ctx.drawImage(images[scene==='lab'?'tunnel':'lab'],...opening,x-1,y-1,w+2,h+2);
  ctx.fillStyle=scene==='lab'?'rgba(26,41,38,.22)':'rgba(25,21,19,.32)';
  ctx.fillRect(x-1,y-1,w+2,h+2);
  const recess=ctx.createLinearGradient(x,y,x+w,y);
  recess.addColorStop(0,'rgba(9,12,10,.92)');
  recess.addColorStop(.075,'rgba(21,21,17,.74)');
  recess.addColorStop(.1,'rgba(12,17,14,.2)');
  recess.addColorStop(.8,'rgba(25,22,18,.04)');
  recess.addColorStop(.93,'rgba(13,13,10,.62)');
  recess.addColorStop(1,'rgba(35,25,18,.9)');
  ctx.fillStyle=recess;
  ctx.fillRect(x-1,y-1,w+2,h+2);
  const lintel=ctx.createLinearGradient(0,y,0,y+h);
  lintel.addColorStop(0,'rgba(12,13,10,.95)');
  lintel.addColorStop(.06,'rgba(16,18,16,.47)');
  lintel.addColorStop(.4,'rgba(8,19,21,.03)');
  lintel.addColorStop(.95,'rgba(4,11,12,.08)');
  lintel.addColorStop(1,'rgba(15,14,10,.5)');
  ctx.fillStyle=lintel;
  ctx.fillRect(x-1,y-1,w+2,h+2);
  if(distance<w){
    ctx.shadowColor='rgba(12,12,10,.9)';
    ctx.shadowBlur=6;
    ctx.shadowOffsetX=-direction*2;
    ctx.drawImage(images[scene],x-1,y-1,w+2,h+2,x+distance*direction-1,y-1,w+2,h+2);
  }
  ctx.restore();
  // A soft spill across the deck becomes visible as the door opens.
  const light=ctx.createRadialGradient(x+w*.5,y+h,0,x+w*.5,y+h,w*.66);
  light.addColorStop(0,scene==='lab'?'#d8ffdf':'#f8c577');
  light.addColorStop(1,'transparent');
  ctx.save();
  ctx.translate(0,(y+h)*.78);
  ctx.scale(1,.22);
  ctx.fillStyle=light;
  ctx.globalCompositeOperation='screen';
  ctx.globalAlpha=.23*ease(amount);
  ctx.fillRect(x-w*.23,y+h-w*.6,w*1.46,w*1.24);
  ctx.restore();
}

// Broken highlights in the painted waterfall. The falling water is behind
// the window, while a few beads of rain cling to the near plane of glass.
function drawRainforest(ctx,time,offset,original) {
  if(original && offset<1199 && offset+1320>1150) {
    ctx.save();
    ctx.lineCap='round';
    ctx.strokeStyle='#e7faef';
    for(let i=0;i<34;i++){
      const u=(time*(.45+(i%5)*.032)+i*.38197)%1;
      const x=1184+(i*19%14)-23*u-1.6*Math.sin(i+u*5);
      const y=362+182*u*u;
      ctx.globalAlpha=.20*Math.sin(u*Math.PI)**.6;
      ctx.lineWidth=.65+i%4*.31;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-1.4,y+3+13*u);ctx.stroke();
    }
    ctx.restore();
  }
  ctx.save();
  ctx.lineWidth=.92;
  for(let i=0;i<55;i++){
    const x=267+(i*283.8)%1539;
    if(x<offset-2 || x>offset+1320 || (x>670&&x<775) || (x>1294&&x<1390))continue;
    const u=(time*(.085+(i%5)*.015)+i*.618034)%1;
    const y=264+(i*571%241)+55*u*u*u;
    const radius=.56+(i%4)*.24;
    ctx.globalAlpha=.36*Math.sin(u*Math.PI);
    ctx.strokeStyle='rgba(218,252,239,.48)';
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+.24,y-2-15*u*u);ctx.stroke();
    ctx.fillStyle='#192e2a';
    ctx.beginPath();ctx.ellipse(x,y,radius,1.4*radius,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#efffeb';
    ctx.beginPath();ctx.arc(x-.18,y+.7*radius,.77*radius,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
}

export function paintScene(ctx,state,images,animate=true) {
  ctx.save();
  ctx.scale(state.scale,state.scale);
  if(state.scene==='lab'){
    if(state.wing)paintLab(ctx,state,images,animate);
    else ctx.drawImage(images.lab,0,0);
  }
  else {
    ctx.drawImage(images.tunnel,0,0,TUNNEL.width,TUNNEL.height);
    const offset=state.camera/state.scale;
    if(offset<TUNNEL.width){
      if(images.forest && animate)paintForest(ctx,images.forest,offset,state.elapsed,images.flow);
      if(animate)drawRainforest(ctx,state.elapsed,offset,!images.forest);
    }
    if(state.wing)paintRadio(ctx,state,images,animate);
  }
  drawDoor(ctx,state.scene,images,state.door,images.flow);
  ctx.restore();
}

export function paintShade(ctx,state) {
  const darkness=passageShade(state);
  if(darkness===0)return;
  ctx.save();
  ctx.globalAlpha=darkness;
  ctx.fillStyle='#0f1716';
  ctx.fillRect(0,0,state.world.width,state.world.height);
  ctx.restore();
}

// Each cell is a complete drawing. The lifted rear sole in the back views
// projects below the other boot in perspective. Contact is on the far foot.
const cells=[
  [177,520,26],[183,521,-25],[179,520,-23],[175,514,-20],
  [187,524,-28],[179,522,-17],[176,529,-13],[183,529,9],
];
function choose(pose) {
  if(pose.passage==='exit')return pose.doorProgress<.25?6:7;
  const i=pose.doorProgress<.22?0:pose.doorProgress<.46?1:pose.doorProgress<.72?2:3;
  return pose.facing===-1 && i<2 ? i+4 : i;
}
export function createPassageRenderer(image) {
  const w=image.width/4,h=image.height/2;
  return {
    source:{renderer:'painted-passage-v19',frameCount:8,device:'right-hip-v19'},
    getArtwork(pose){return 'threshold-v19-'+choose(pose);},
    getFootprints(pose){
      const offset=cells[choose(pose)][2]*pose.height/505;
      return [{x:pose.x+offset,y:pose.floor,contact:.8}];
    },
    draw(ctx,pose,{alpha=1,reflection=false}={}) {
      const i=choose(pose),[x,y]=cells[i],scale=pose.height/505;
      ctx.save();
      ctx.translate(pose.x,pose.floor);
      ctx.scale(scale,reflection?-.26*scale:scale);
      ctx.globalAlpha*=alpha;
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(image,i%4*w,Math.floor(i/4)*h,w,h,-x,-y,w,h);
      ctx.restore();
    },
  };
}
