import { STAIR_STANDARD } from './stair-study/stair-standard.mjs';

// Left-facing turn cell 6: head at x=176 and forefoot at x=147, H=505.
// Align to the same part of the boot on every tread, including the floor.
const TOE_OFFSET = (147 - 176) / 505;
function supportPoint(nodes,index,height) {
  const top = nodes.at(-1), steps = nodes.length - 1 - index;
  const unit = height / STAIR_STANDARD.referenceHeight;
  // The floor includes the extra depth painted at the foot of the stairs.
  const x = index === 0 ? nodes[0].x : top.x - steps * STAIR_STANDARD.tread * unit;
  const y = index === 0 ? nodes[0].y : top.y + steps * STAIR_STANDARD.rise * unit;
  return {x:x + TOE_OFFSET * height, y, clearance:0, contact:1};
}

export function getDescentPlacement(pose,{nodes,frames}) {
  if (!pose.supportLockedDescent || pose.facing !== -1 || pose.turn) return null;
  let track, phase;
  if (pose.mode === 'stepping') {
    track = pose.stepFromCollected ? 'entry' : 'cycle';
    phase = pose.stepPhase;
  } else if (pose.lastStep?.stepFrom > pose.lastStep?.stepTo && pose.mode === 'gathering') {
    track = 'gather';
    phase = pose.gatherProgress;
  } else if (pose.mode === 'contact-hold') {
    track = 'cycle';
    phase = 0;
  } else return null;

  const supportIndex = pose.index;
  const support = pose.supportFoot === 0 ? 'L' : 'R';
  const sequence = frames.tracks[track][support];
  let key = sequence[0][1];
  for (const [at,id] of sequence) if (at <= phase) key = id;
  // The fifth drop is deeper. The rear boot stays on the last tread for
  // one more drawing while the other toe travels down to floor level.
  if (pose.mode === 'stepping' && pose.stepTo === 0) {
    for (const [at,id] of frames.tracks.floor[support] ?? []) if (at <= phase) key = id;
  }
  if (key === 'idle') {
    const node = nodes[supportIndex];
    return {kind:'ground', id:'stair-collected', pose:{...pose,x:node.x,floor:node.y,walkWeight:0}};
  }
  const frame = frames.frames[key];
  if (frame?.support !== support) throw new Error('Missing descent support for '+key);
  const contact = supportPoint(nodes,supportIndex,pose.height);
  const scale = pose.height / frames.referenceHeight[frame.sheet];
  const [soleX,soleY] = frame.feet[support];
  const x = contact.x - soleX * scale, y = contact.y - soleY * scale;
  const point = ([u,v]) => ({x:x+u*scale, y:y+v*scale});
  return {
    kind:'painted', id:'stair-descent-v15-'+key, key, track, support, supportIndex, scale, x, y,
    width:frames.cellWidth*scale, height:frames.cellHeight*scale, contact,
    head:point(frame.crown), feet:{L:point(frame.feet.L), R:point(frame.feet.R)},
  };
}

// A single, static exposure correction for the two sheets. Protect the
// original alpha, skin highlights and shoe detail. No temporal blending.
function registerColour(image,frame) {
  const {width,data} = image;
  const link = frame.sheet === 'links';
  const passing = link && (frame.cell === 12 || frame.cell === 14);
  const ramp = v => Math.min(1,Math.max(0,v));
  for (let i=0; i<data.length; i+=4) {
    if (!data[i+3]) continue;
    const y = Math.floor(i/(4*width))-frame.crown[1];
    const r=data[i], g=data[i+1], b=data[i+2];
    const warm = ramp((r-g-13)/13);
    const head = 1-ramp((y-39)/18);
    const hair = head*(1-warm);
    const cloth = (1-head)*(1-warm)*(1-ramp((y-129)/19));
    const khaki = ramp((y-147)/15)*(1-ramp((y-278)/36))*ramp((r-g-8)/12)*(1-ramp((r-1.26*g)/14));
    const gain = 1 - hair*.12 - khaki*.045 + cloth*.025 - (link ? .065 : 0)
      - (passing ? .038*khaki + .025*cloth : 0);
    data[i]   = r*gain;
    data[i+1] = g*(gain - .025*warm*head);
    data[i+2] = b*(gain - .055*khaki - .065*warm*head + .035*cloth);
  }
}

export function createDescentRenderer({atlas,links,frames,groundRenderer,nodes}) {
  const {columns,cellWidth:w,cellHeight:h} = frames;
  const sheets = {cycle:atlas,links};
  const drawings = new Map();
  const sources = new Map();
  for (const [key,frame] of Object.entries(frames.frames)) {
    const source = sheets[frame.sheet];
    if (source.width !== columns*w || source.height !== 4*h) throw new Error('Invalid descent atlas');
    const id = frame.sheet + '/' + frame.cell;
    if (sources.has(id)) {
      drawings.set(key,sources.get(id));
      continue;
    }
    const image=document.createElement('canvas');
    image.width=w; image.height=h;
    const ctx=image.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(source,frame.cell%columns*w,Math.floor(frame.cell/columns)*h,w,h,0,0,w,h);
    const pixels=ctx.getImageData(0,0,w,h);
    registerColour(pixels,frame);
    ctx.putImageData(pixels,0,0);
    drawings.set(key,image);
    sources.set(id,image);
  }
  const placement = pose => getDescentPlacement(pose,{nodes,frames});
  const ground = (pose,d) => d?.pose ?? {...pose,walkWeight:0};
  return {
    source:{renderer:'whole-painted-descent-v15',frameCount:sources.size,grading:'descent-static-v15'},
    getPlacement:placement,
    getArtwork(pose){return placement(pose)?.id ?? (pose.turn ? 'turn-painted-v4' : 'stair-collected');},
    getFootprints(pose){
      const d=placement(pose);
      return d?.kind==='painted' ? [d.contact] : groundRenderer.getFootprints(ground(pose,d));
    },
    draw(ctx,pose,options={}){
      const d=placement(pose);
      if (d?.kind!=='painted') return groundRenderer.draw(ctx,ground(pose,d),options);
      if (options.reflection || (options.alpha??1)<=0) return;
      ctx.save();
      ctx.globalAlpha*=options.alpha??1;
      ctx.imageSmoothingEnabled=true;
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(drawings.get(d.key),d.x,d.y,d.width,d.height);
      ctx.restore();
    },
  };
}
