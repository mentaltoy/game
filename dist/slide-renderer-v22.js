// Each cell is an independent painting of the whole body. Register the
// floor and the size of the head, not the height of the crouching figure.
// Columns: time, physical scale at 266px, belt x/y, tilt from vertical,
// principal floor contacts, crown x, top y, width, colour reference group.
const W=424,H=432,BASE=428;
const poses=[
  [0,   .673,190,200, .15,[328,61],216,36,63,0],
  [.04, .615,174,207,-.18,[318,82],200,22,70,1],
  [.08, .636,158,240,-.19,[336,112],145,72,64,0],
  [.12, .596,155,271,-.28,[330,172],165,73,71,1],
  [.16, .620,152,303,-.43,[378,211,52],127,118,67,0],
  [.20, .618,161,316,-.61,[380,224,47],102,141,67,0],
  [.26, .617,152,334,-.72,[380,192,50],105,164,67,0],
  [.33, .617,165,345,-1.03,[392,185,88],75,204,67,0],
  [.44, .595,170,335,-1.02,[393,200,87],81,195,73,1],
  [.52, .580,155,327,-.69,[383,212,51],110,153,73,1],
  [.575,.615,129,322,-.37,[381,191,51],165,138,68,0],
  [.62, .532,145,311,-.54,[358,247,64],152,95,80,2],
  [.66, .558,163,315,-.62,[301,92],200,103,79,2],
  [.70, .578,173,305,-.68,[267,111],244,104,80,2],
  [.74, .546,184,286,-.75,[265,114],260,84,77,2],
  [.78, .584,204,280,-.80,[271,131],261,91,74,1],
  [.81, .577,133,235, .26,[198,121],254,77,77,1],
  [.845,.597,162,210, .40,[272,118],310,80,81,3],
  [.88, .606,174,209, .40,[268,100],315,69,82,3],
  [.915,.590,185,185, .36,[263,91],315,41,82,3],
  [.945,.592,205,179, .38,[274,85],328,27,82,3],
  [.975,.591,207,176, .27,[242,64],318,15,82,3],
  [1.00,.553,221,147, .26,[255],311,-29,78,3],
  [1.03,.557,222,150, .34,[295],313,-38,79,3],
].map(([time,size,gx,gy,angle,contacts,crown,top,width,grade],cell)=>
  ({time,size,gx,gy:gy+48,angle,contacts,crown,top:top+48,width,grade,cell}));

// Waist translation in facing space. As the heel draws in, weight shifts
// forward onto the planted boot. The final segment rejoins a toe-off.
const hips=[-21,-20,-11,-19,-16,-9,-18,-8,-7,-13,-27,-13,-18,-18,-11,-8,-21,-44,-46,-47,-45,-36,-29,-26];
export function getSlidePlacement(pose) {
  let index=0;
  while(index+1<poses.length && pose.slideTime>=poses[index+1].time)index++;
  const frame=poses[index], facing=pose.facing, unit=pose.height/266;
  const scale=frame.size*unit;
  // Between gathering the legs and toe-off, share a fixed floor anchor
  // across all paintings, including the shortened slide near a stair.
  const root=index>=13 && index<=21
    ? frame.contacts[0]-(pose.slidePlant-pose.x)*facing/scale
    : frame.gx-hips[index]/frame.size;
  const contacts=frame.contacts.map((x,i)=>({
    x:pose.x+facing*(x-root)*scale, y:pose.floor, clearance:0, contact:i ? .68 : 1,
  }));
  return {frame,scale,root,facing,contacts,id:'slide-v22-'+index};
}

const clamp=x=>Math.max(0,Math.min(1,x));
function ease(x){x=clamp(x);return x*x*(3-2*x);}
function canvas(w,h) {
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  return c;
}

// A fixed material calibration per source sheet, evaluated at load time.
// Use the approved V10 trouser swatch when the pager is on the far hip.
function prepare(image,cloth,frame,far) {
  const {gx,gy,angle,crown,top,width,grade,cell}=frame;
  const cos=Math.cos(angle),sin=Math.sin(angle);
  const ctx=image.getContext('2d',{willReadFrequently:true});
  const pixels=ctx.getImageData(0,0,W,H),data=pixels.data;
  const hair=[.745,.666,.654,.668][grade], clothGain=[.982,.916,.925,.976][grade];
  const skinGain=[.905,.876,.879,.94][grade], khaki=[.92,.862,.858,.883][grade];
  for(let i=0;i<data.length;i+=4) {
    if(!data[i+3])continue;
    const x=(i/4)%W, y=Math.floor(i/(4*W));
    const dx=x-gx, dy=y-gy;
    if(far && Math.abs(dx)<32 && Math.abs(dy)<32) {
      const u=dx*cos+dy*sin,v=dy*cos-dx*sin;
      const weight=1-ease(Math.max((Math.abs(u)-10)/5,(Math.abs(v)-16)/5));
      if(weight && !(cell===16 && u>2 && data[i]-data[i+1]>25)){
        const j=(Math.round(55+v)*112+Math.round(55+u))*4;
        for(let c=0;c<3;c++)data[i+c]+=weight*(cloth[j+c]-data[i+c]);
      }
    }
    const r=data[i],g=data[i+1],b=data[i+2];
    const head=(1-ease((y-top-38)/20))*(1-ease((Math.abs(x-crown)-26)/15));
    const dark=head*(1-ease((r-g-13)/13)*ease((y-top-9)/15));
    const neutral=(1-dark)*(1-ease((r-g-9)/12));
    const skin=(1-dark)*ease((r-g-27)/12);
    const warm=1-dark-neutral-skin;
    const gain=hair*dark+neutral*clothGain+skin*skinGain+warm*khaki;
    data[i]=r*(gain-.03*neutral);
    data[i+1]=g*(gain-.072*skin);
    data[i+2]=b*(gain+.025*neutral-.16*skin-.054*warm);
  }
  // Match the profile width at the same physical scale as the runner.
  const row=new Uint8ClampedArray(W*4);
  for(let y=top;y<top+80;y++) {
    const k=1+(width*frame.size/38-1)*(1-ease((y-top-53)/27));
    const offset=y*W*4;
    row.set(data.subarray(offset,offset+W*4));
    for(let x=Math.max(0,crown-57);x<Math.min(W,crown+57);x++){
      const sx=x+(x-crown)*(k-1)*(1-ease((Math.abs(x-crown)-39)/18));
      const j=Math.floor(sx)*4, t=sx-Math.floor(sx);
      const a=row[j+3]*(1-t),b=row[j+7]*t;
      const i=offset+x*4;
      if(a+b)for(let c=0;c<3;c++)data[i+c]=(a*row[j+c]+b*row[j+4+c])/(a+b);
      data[i+3]=a+b;
    }
  }
  ctx.putImageData(pixels,0,0);
}

// At rest the final push ends with the existing painted knee extension
// from a two-foot landing, instead of launching a new running stride.
function collect(pose) {
  if(pose.slideTime<.845 || pose.slideRunning)return null;
  const progress=clamp((pose.slideTime-.845)/.21);
  return {...pose,x:pose.x+pose.facing*pose.height*.082*(1-ease(progress)),
    jumpPhase:'land',jumpProgress:.34+progress*.66,jumpLift:0,
    jumpGroundTravel:0,jumpGroundShift:0,jumpContinuing:false};
}

export function createSlideRenderer({atlas,devicePatchAtlas,jumpRenderer}) {
  if(atlas?.width!==4*W || atlas?.height!==6*H || devicePatchAtlas?.width!==448 || devicePatchAtlas.height!==336)
    throw Error('Tavola della scivolata o cintura non disponibile');
  const cloth=canvas(112,112).getContext('2d',{willReadFrequently:true});
  cloth.drawImage(devicePatchAtlas,112,0,112,112,0,0,112,112);
  const patch=cloth.getImageData(0,0,112,112).data;
  const images=poses.map(frame=>[false,true].map(far=>{
    const image=canvas(W,H);
    image.getContext('2d',{willReadFrequently:true}).drawImage(atlas,
      frame.cell%4*W,Math.floor(frame.cell/4)*H,W,H,0,0,W,H);
    prepare(image,patch,frame,far);
    return image;
  }));
  return {
    source:{renderer:'whole-painted-slide-v22',grading:'slide-static-v22',
      frameCount:poses.length,device:'right-hip-hidden-when-left'},
    getArtwork(pose){
      const rise=collect(pose);
      return rise ? 'slide-recovery-'+jumpRenderer.getArtwork(rise) : getSlidePlacement(pose).id;
    },
    getFootprints(pose){
      const rise=collect(pose);
      return rise ? jumpRenderer.getFootprints(rise) : getSlidePlacement(pose).contacts;
    },
    draw(ctx,pose,{alpha=1,reflection=false}={}) {
      const rise=collect(pose);
      if(rise)return jumpRenderer.draw(ctx,rise,{alpha,reflection});
      const {frame,root,scale,facing}=getSlidePlacement(pose);
      ctx.save();
      ctx.globalAlpha*=alpha;
      ctx.imageSmoothingEnabled=true;
      ctx.imageSmoothingQuality='high';
      ctx.translate(pose.x,pose.floor);
      ctx.scale(facing*scale,(reflection?-.26:1)*scale);
      if(reflection)ctx.filter='blur(2px)';
      ctx.drawImage(images[frame.cell][Number(facing<0)],-root,-BASE);
      ctx.restore();
    },
  };
}
