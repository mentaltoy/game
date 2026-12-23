// Twenty complete paintings on one physical scale. Columns are crown X,
// bottom of sole, planted toe X (ground only), belt LED centre and profile width.
const W=256, H=384, REFERENCE=375;
const cells=[
  [153,369,120,126,175,58],
  [158,354,120,124,165,54],
  [177,334,121,121,157,59],
  [152.5,357,95,115,171,60],
  [145.5,356,73,127,158,55],
  [146.5,360,null,128,161,60],
  [147,345,null,121,160,59],
  [140,295,null,114,161,58],
  [144.5,283,null,114,156,55],
  [138.5,273,null,103,155,60],
  [132.5,281,null,97,166,56],
  [138,323,null,99,166,58],
  [114,311,null,81,159,60],
  [137.5,347,null,105,167,59],
  [142.5,352,150,114,168,60],
  [164,336,157,132,164,55],
  [148.5,342,139,100,165,60],
  [146.5,344,119,112,170,56],
  [144,354,109,110,171,59],
  [159.5,344,119,120,174,59]
].map(([crown,bottom,toe,gearX,gearY,profile],cell)=>({cell,crown,bottom,toe,gearX,gearY,profile}));

const clamp = t=>Math.min(1,Math.max(0,t));
const ease = t=>clamp(t)**2*(3-2*clamp(t));
const air = [[0,4],[.058,5],[.138,6],[.231,7],[.312,8],[.411,9],
  [.523,10],[.634,11],[.728,12],[.827,13],[.93,14]];
const loading = [[0,0],[.17,1],[.38,2],[.66,3],[.86,4]];
const landing = [[0,14],[.16,15],[.34,16],[.52,17],[.72,18],[.88,0]];
function frameAt(sequence,t) {
  let index=sequence[0][1];
  for(const [at,cell] of sequence)if(t>=at)index=cell;
  return cells[index];
}
function launch(travel,scale) {
  const support= -40*scale+travel*.28;
  // A short approach drives off the bent leg; sprinting rolls onto the toe.
  const final=cells[travel>42*scale?4:3];
  return {support,final,head:support+(final.crown-final.toe)*scale-travel};
}
export function getJumpPlacement(pose) {
  const t=clamp(pose.jumpProgress), scale=pose.height/REFERENCE, facing=pose.facing<0?-1:1;
  const travel=pose.jumpGroundTravel||0, shift=pose.jumpGroundShift||0;
  let frame,headX,baseline,contact;
  if(pose.jumpPhase==='air') {
    frame=frameAt(air,t);
    const start=launch(pose.jumpLoadTravel||0,scale);
    headX=pose.x+facing*(start.head*(1-ease(t/.30)) - 4*scale*ease((t-.75)/.25));
    // Preserve the ballistic arc of the head. No floor-normalisation of
    // folded poses: the feet draw up into the jump as the knees bend.
    baseline= start.final.bottom + (352-start.final.bottom)*ease(t);
    baseline=Math.max(frame.bottom,baseline);
  } else {
    let point,toe;
    if(pose.jumpPhase==='load') {
      const start=launch(travel,scale);
      frame=t<.86 ? frameAt(loading,t) : start.final;
      if(frame.cell===0 && travel>35*scale)frame=cells[1];
      point=start.support;
      toe=frame.toe;
    } else {
      const run=pose.jumpContinuing&&pose.locomotion==='run';
      frame=t>=.80 && run ? cells[19] : t>=.88 && pose.jumpContinuing ? cells[18] : frameAt(landing,t);
      point=travel*.10+2*scale;
      // Follow the same spot on the planted boot as the weight rolls
      // from forefoot to sole and the opposite foot lifts into the run.
      const weight=ease(travel/(66*scale));
      toe=frame.cell===0 ? 139 : frame.toe;
      toe+=(frame.crown+2-toe)*(1-weight);
      // The leading foot takes over as the other knee lifts for the run.
      if(run && frame.cell===19)point+=travel*.175;
      if(!pose.jumpContinuing && frame.cell===0)point+=travel*.65;
    }
    const fixed=pose.x+(point-shift)*facing;
    headX=fixed+(frame.crown-toe)*scale*facing;
    baseline=frame.bottom;
    contact={x:fixed,y:pose.floor,contact:1,clearance:0};
  }
  return {frame,scale,facing,headX,baseline,contact,id:'jump-v19-'+frame.cell,
    headY:pose.floor-(baseline-14)*scale-pose.jumpLift};
}

function canvas(w,h) {
  const out=document.createElement('canvas');
  out.width=w;out.height=h;
  return out;
}

// Material gains are fixed per illustration, calibrated against V10.
const shirt=[106,98,103,105,97,108,104,104,101,105,100,105,103,101,105,102,104,101,106,110];
const trousers=[128,127,133,129,117,124,123,119,115,114,112,122,123,126,129,127,130,129,135,123];
const hair=[90,84,89,90,86,92,89,90,85,90,85,90,90,88,91,87,89,87,92,90];
function prepare(ctx,patch,frame,far) {
  const {gearX,gearY,cell}=frame;
  const pixels=ctx.getImageData(0,0,W,H),data=pixels.data;
  for(let i=0;i<data.length;i+=4) {
    if(!data[i+3])continue;
    const x=i/4%W,y=Math.floor(i/(4*W));
    const dx=x-gearX,dy=y-gearY;
    if(far && Math.abs(dx)<24 && Math.abs(dy)<23) {
      // The hand overlaps the belt in the rebound. Keep it in front of
      // the V10 cloth patch. Preserve original alpha for both directions.
      const lean=cell===2 ? .32 : .13;
      const u=dx+lean*dy,v=dy-lean*dx;
      const core=Math.max((Math.abs(u)-8)/4,(Math.abs(v-1)-14)/4);
      const strap=Math.hypot((u+12)/5,(v-4)/9);
      let mix=Math.max(1-ease(core),1-ease((strap-.8)/.5));
      if((cell===10||cell===16) && data[i]-data[i+1]>29 && data[i+1]-data[i+2]<53)mix=0;
      if(mix) {
        const j=(Math.round(v*1.35+55)*112+Math.round(u*1.35+56))*4;
        for(let c=0;c<3;c++)data[i+c]+=mix*(patch[j+c]-data[i+c]);
      }
    }
    const r=data[i],g=data[i+1],b=data[i+2];
    const head=1-ease((y-53)/13);
    const warm=ease((r-g-14)/15);
    const darkHair=head*(1-warm*ease((y-27)/12));
    const cloth=(1-head)*(1-ease((y-gearY+21)/15))*(1-warm);
    const khaki=ease((y-gearY+8)/17)*ease((r-g-10)/10)*(1-ease((r-g-29)/10))*(1-ease((y-frame.bottom+65)/30));
    const skin=warm*(1-darkHair)*(1-ease((y-gearY-8)/12));
    const gain=1+(66/hair[cell]-1)*darkHair+(96/shirt[cell]-1)*cloth+(115/trousers[cell]-1)*khaki;
    data[i]  =r*(gain-.02*cloth-.013*skin);
    data[i+1]=g*(gain-.065*skin);
    data[i+2]=b*(gain+.055*cloth-.051*khaki-.13*skin);
  }
  // Register only the profile width at load time, as in the running
  // paintings. Keep the crown fixed and soften the correction at the
  // collar. Outside this band the full-size drawing stays untouched.
  if(frame.profile>54){
    const row=new Uint8ClampedArray(W*4);
    for(let y=0;y<83;y++){
      const factor=1+(frame.profile/54-1)*(1-ease((y-60)/23));
      const offset=y*W*4;
      row.set(data.subarray(offset,offset+W*4));
      for(let x=0;x<W;x++){
        const sx=frame.crown+(x-frame.crown)*factor;
        const i=offset+x*4;
        if(sx<0 || sx>=W-1){data[i+3]=0;continue;}
        const j=Math.floor(sx)*4, t=sx-Math.floor(sx);
        const a=row[j+3]*(1-t), b=row[j+7]*t;
        if(a+b)for(let k=0;k<3;k++)data[i+k]=(a*row[j+k]+b*row[j+4+k])/(a+b);
        data[i+3]=a+b;
      }
    }
  }
  ctx.putImageData(pixels,0,0);
}

export function createJumpRenderer({atlas,devicePatchAtlas}) {
  if(atlas?.width!==4*W||atlas?.height!==5*H||devicePatchAtlas?.width!==448||devicePatchAtlas?.height!==336)
    throw Error('Tavola del salto o cintura non disponibile');
  const cloth=canvas(112,112).getContext('2d',{willReadFrequently:true});
  cloth.drawImage(devicePatchAtlas,112,0,112,112,0,0,112,112);
  const patch=cloth.getImageData(0,0,112,112).data;
  const images=cells.map(frame=>[false,true].map(far=>{
    const image=canvas(W,H),ctx=image.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(atlas,frame.cell%4*W,Math.floor(frame.cell/4)*H,W,H,0,0,W,H);
    prepare(ctx,patch,frame,far);
    return image;
  }));
  return {
    source:{renderer:'whole-painted-jump-v19',grading:'jump-static-v19',
      frameCount:cells.length,referenceHeight:REFERENCE,device:'right-hip-hidden-when-left'},
    getArtwork(pose){return getJumpPlacement(pose).id;},
    getPlacement:getJumpPlacement,
    getFootprints(pose){
      const {contact}=getJumpPlacement(pose);
      return contact?[contact]:[];
    },
    draw(ctx,pose,{alpha=1,reflection=false}={}) {
      const {frame,scale,facing,headX,baseline}=getJumpPlacement(pose);
      ctx.save();
      ctx.globalAlpha*=alpha;
      ctx.imageSmoothingEnabled=true;
      ctx.imageSmoothingQuality='high';
      ctx.translate(headX,pose.floor);
      ctx.scale(facing*scale,(reflection?-.26:1)*scale);
      if(reflection)ctx.filter='blur(2px)';
      ctx.drawImage(images[frame.cell][Number(facing<0)],-frame.crown,-baseline-pose.jumpLift/scale);
      ctx.restore();
    },
  };
}
