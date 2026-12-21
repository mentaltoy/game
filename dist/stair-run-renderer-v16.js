import { STAIR_STANDARD } from './stair-study/stair-standard.mjs';

// During flight the soles are free. Use the crown, not a planted-foot
// landmark, to keep the body on the same path as the trailing leg extends.
const EXTENSION = {
  shirt:[89,89,104,102],
  L:[{cell:0,crown:[151,18]},{cell:1,crown:[151,18]}],
  R:[{cell:2,crown:[152,19]},{cell:3,crown:[151.5,19]}],
};

// Each half-cycle starts on the weight-bearing foot. All drawings in a
// half-cycle share one world-space point, even when the heel lifts.
export function getStairRunPlacement(pose, {nodes, frames}) {
  const gathering = !!pose.stairRunGather && !!frames.tracks.up.collect;
  if (!gathering && !pose.stairRunHold && (!pose.stairRunning || pose.mode !== 'stepping')) return null;
  const direction = pose.facing === 1 ? 'up' : 'down';
  const track = frames.tracks[direction];
  const supportIndex = pose.index;
  const support = pose.supportFoot === 0 ? 'L' : 'R';
  const sequence = track[support];
  // The floor is flat behind the runner. Start with the trailing boot
  // already lifting so that the previous, lower tread isn't implied here.
  const floorEntry = direction === 'up' && supportIndex === 0;
  const start = floorEntry ? 1 : 0;
  const t = pose.stairRunHold || gathering ? 0 : pose.stepPhase;
  const fromRest = !!pose.stepFromCollected;
  // After a turn the boots start together. With right support after an
  // uphill turn, the near arm must lead. Join the tucked downhill pose
  // directly instead of winding the same arm backward on the second beat.
  const rightLead = pose.stairRunAfterAscent && support === 'R';
  let phase = sequence[start].at + (1 - sequence[start].at)*t;
  if (fromRest) phase = .26 + .74 * Math.max(0,(t-.28)/.72);
  // Finish extending the stance leg just before takeoff, including when
  // a shortened wind-up follows a reversal on the first tread.
  if (pose.stairDouble) phase = t<.65 ? t*.75/.65 : .75+(t-.65)*.25/.35;
  const leaving = pose.stairRunExit && direction === 'down';
  if (leaving) phase = Math.min(1,phase / track.exit.at);
  let frame = sequence[0];
  for (const f of sequence) if (f.at <= phase) frame = f;

  const top = nodes.at(-1), depth = nodes.length - 1 - supportIndex;
  const unit = pose.height / STAIR_STANDARD.referenceHeight;
  const point = supportIndex === 0 ? nodes[0] : {
    x: top.x - depth * STAIR_STANDARD.tread * unit,
    y: top.y + depth * STAIR_STANDARD.rise * unit,
  };
  const contact = {x:point.x + track.offset * unit, y:point.y, contact:1, clearance:0};
  if (fromRest && t < (rightLead ? .16 : .28)) {
    const first = rightLead || t < .14;
    const runLevel = first ? .15 : .5;
    // The turn ends with the boots just downhill of the node. Carry
    // that offset through the two push-off poses to avoid a backward hop.
    const x = pose.stairRunAfterAscent ? point.x - (first ? 8 : 10) * unit
      : point.x + pose.facing * (first ? 0 : 4) * unit;
    return {kind:'launch',id:'stair-run-'+direction+'-launch-'+Number(!first),
      support, supportIndex, contact, pose:{...pose, x, floor:point.y, runLevel}};
  }
  // Start on the same foot and painting as a held stride. As the rear
  // shoe lifts and joins the support, the arms unfold and the body rises.
  // Both sheets use a single reference height each, including bent poses.
  let sheet = direction;
  if (gathering) {
    const progress = pose.gatherProgress;
    if (progress >= .11) frame = sequence[1];
    for (const f of track.collect[support]) {
      if (f.at > progress) break;
      sheet = 'collect';
      frame = f;
    }
  }
  const scale = pose.height / (sheet==='collect' ? track.collect.referenceHeight : track.referenceHeight);
  // The drop to the floor is deeper than one tread. Release the high toe
  // before the long landing stride, with no planted shadow during flight.
  const flight = !!pose.stairFlight || (leaving && t >= track.exit.at);
  if (pose.stairFlight) {
    contact.x += pose.stairFlight.x;
    contact.y -= pose.stairFlight.lift;
    contact.clearance = pose.stairFlight.lift;
    contact.contact = 0;
  } else if (flight) {
    frame = track.exit;
    contact.x = nodes[0].x - 53 * unit;
    contact.y = nodes[0].y - 4 * unit;
    contact.clearance = 4 * unit;
    contact.contact = 0;
  }
  let x = contact.x - frame.sole[0]*scale;
  let y = contact.y - frame.sole[1]*scale;
  if(pose.stairFlight && t>=.79){
    const extended=EXTENSION[support][t<.91 ? 0 : 1];
    x+=(frame.crown[0]-extended.crown[0])*scale;
    y+=(frame.crown[1]-extended.crown[1])*scale;
    frame=extended;
    sheet='flight';
  }
  return {
    kind:'painted', flight, sheet, id:'stair-run-'+sheet+(sheet==='flight'?'-v18-':track.collect ? '-v17-' : '-v16-')+frame.cell,
    direction, frame, scale, support, supportIndex, contact, x, y,
    width:frames.cellWidth*scale, height:frames.cellHeight*scale,
    head:{x:x+frame.crown[0]*scale, y:y+frame.crown[1]*scale},
  };
}

// Fixed per-sheet palette and sampled shirt luminance. Register once, keeping
// silhouettes, brushwork, warm skin and the dark belt device distinct.
const SHIRT = {
  up:   [100,101,105,106,102,92,89,85,84,87,91,104,105,103,103,102],
  down: [96,96,97,100,98,99,99,99,96,97,98,100,96,97,96,95],
};
function grade({width,data},direction,frame,shirt) {
  const down = direction === 'down';
  const hairTrim = direction==='collect' ? .34 : direction==='flight' ? .305 : .25;
  const shirtGain = 96 / shirt[frame.cell] - 1;
  const ramp = v => Math.min(1,Math.max(0,v));
  for (let i=0; i<data.length; i+=4) {
    if (!data[i+3]) continue;
    const y = Math.floor(i/(4*width))-frame.crown[1];
    const r=data[i], g=data[i+1];
    const warm=ramp((r-g-13)/13), head=1-ramp((y-39)/18);
    const hair=head*(1-warm), cloth=(1-head)*(1-warm)*(1-ramp((y-125)/22));
    const khaki=ramp((y-142)/22)*(1-ramp((y-271)/40))*ramp((r-g-7)/11)*(1-ramp((r-1.26*g)/14));
    const skin=warm*(1-ramp((y-152)/21));
    const gain=1 - (down ? .18*hair : 0) - khaki*(down ? .12 : .085) + cloth*shirtGain;
    // The uphill paintings have deeper shadows. Match the gentler contrast
    // of the flat run in RGB, never changing the alpha channel.
    const lift = down ? 0 : 1;
    const contrast = 1 - lift*(.24 + .08*skin);
    const mid = 85 + 14*cloth + 31*khaki + 35*skin;
    const pedestal = (1-contrast)*mid;
    const rim = lift;
    data[i]   = r*contrast*(gain + skin*(down ? -.07 : .08) - .035*cloth) + pedestal + rim*8*hair;
    data[i+1] = g*contrast*(gain + skin*(down ? -.16 : .05)) + pedestal + rim*9*hair;
    data[i+2] = data[i+2]*contrast*(gain + skin*(down ? -.27 : -.10) - .075*khaki
      + (down ? .025 : .10)*cloth) + pedestal + rim*11*hair;
    if (!down && y<53) {
      // The ochre highlights at the crown share the face's hue. Mask
      // spatially up there, then feather around the temple and ear.
      const x = i/4%width - frame.crown[0];
      const fringe=21-10*ramp((x-1)/16);
      const lock=(1-ramp((y-35)/17))*(1-ramp((y-fringe)/12)*ramp((r-g-13)/15));
      data[i]   *= 1-lock*(hairTrim+.022);
      data[i+1] *= 1-lock*hairTrim;
      data[i+2] *= 1-lock*(hairTrim-.041);
    }
  }
}

export function createStairRunRenderer({runUp,runDown,runStop,runFlight,frames,nodes,runRenderer}) {
  const {columns,cellWidth:w,cellHeight:h} = frames;
  const drawings = {};
  const sheets = {up:runUp,down:runDown};
  if (frames.tracks.up.collect) sheets.collect=runStop;
  if (runFlight) sheets.flight=runFlight;
  for (const [direction,atlas] of Object.entries(sheets)) {
    const track=direction==='flight' ? EXTENSION : direction==='collect' ? frames.tracks.up.collect : frames.tracks[direction];
    drawings[direction] = new Map();
    const rows=direction==='flight' ? 1 : 4;
    if (atlas.width!==columns*w || atlas.height!==rows*h) throw new Error('Invalid stair run atlas');
    const {L,R} = track;
    const sequence = [...L,...R];
    if (track.exit) sequence.push(track.exit);
    for (const frame of sequence) {
      const image=document.createElement('canvas');
      image.width=w; image.height=h;
      const ctx=image.getContext('2d',{willReadFrequently:true});
      const {cell}=frame;
      ctx.drawImage(atlas,cell%columns*w,Math.floor(cell/columns)*h,w,h,0,0,w,h);
      const pixels=ctx.getImageData(0,0,w,h);
      grade(pixels,direction,frame,track.shirt ?? SHIRT[direction]);
      ctx.putImageData(pixels,0,0);
      drawings[direction].set(cell,image);
    }
  }
  const placement = pose => getStairRunPlacement(pose,{nodes,frames});
  return {
    source:{renderer:'whole-painted-stair-run-v18',frameCount:Object.values(drawings).reduce((n,s)=>n+s.size,0),
      grading:'stair-run-static-v18'},
    getPlacement:placement,
    getArtwork(pose){return placement(pose).id;},
    getFootprints(pose){
      const d=placement(pose);
      return d.flight ? [] : [d.contact];
    },
    draw(ctx,pose){
      const d=placement(pose);
      if (d.kind==='launch') return runRenderer.draw(ctx,d.pose);
      ctx.save();
      ctx.imageSmoothingEnabled=true;
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(drawings[d.sheet].get(d.frame.cell),d.x,d.y,d.width,d.height);
      ctx.restore();
    },
  };
}
