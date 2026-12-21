import { STAIR_STANDARD } from './stair-study/stair-standard.mjs';

// Each half-cycle starts on the weight-bearing foot. All drawings in a
// half-cycle share one world-space point, even when the heel lifts.
export function getStairRunPlacement(pose, {nodes, frames}) {
  if (!pose.stairRunHold && (!pose.stairRunning || pose.mode !== 'stepping')) return null;
  const direction = pose.facing === 1 ? 'up' : 'down';
  const track = frames.tracks[direction];
  const supportIndex = pose.index;
  const support = pose.supportFoot === 0 ? 'L' : 'R';
  const sequence = track[support];
  // The floor is flat behind the runner. Start with the trailing boot
  // already lifting so that the previous, lower tread isn't implied here.
  const floorEntry = direction === 'up' && supportIndex === 0;
  const start = floorEntry ? 1 : 0;
  const t = pose.stairRunHold ? 0 : pose.stepPhase;
  const fromRest = !!pose.stepFromCollected;
  // After a turn the boots start together. Wind up using both original
  // acceleration drawings and join the cycle with the free boot already up.
  let phase = sequence[start].at + (1 - sequence[start].at)*t;
  if (fromRest) phase = .26 + .74 * Math.max(0,(t-.28)/.72);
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
  if (fromRest && t < .28) {
    const first = t < .14;
    const runLevel = first ? .15 : .5;
    const x = point.x + pose.facing * (first ? 0 : 4) * unit;
    return {kind:'launch',id:'stair-run-'+direction+'-launch-'+Number(!first),
      support, supportIndex, contact, pose:{...pose, x, floor:point.y, runLevel}};
  }
  const scale = pose.height / track.referenceHeight;
  // The drop to the floor is deeper than one tread. Release the high toe
  // before the long landing stride, with no planted shadow during flight.
  const flight = leaving && t >= track.exit.at;
  if (flight) {
    frame = track.exit;
    contact.x = nodes[0].x - 53 * unit;
    contact.y = nodes[0].y - 4 * unit;
    contact.clearance = 4 * unit;
    contact.contact = 0;
  }
  const x = contact.x - frame.sole[0]*scale;
  const y = contact.y - frame.sole[1]*scale;
  return {
    kind:'painted', flight, id:'stair-run-'+direction+'-v16-'+frame.cell,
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
function grade({width,data},direction,frame) {
  const down = direction === 'down';
  const shirtGain = 96 / SHIRT[direction][frame.cell] - 1;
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
    data[i]   = r*contrast*(gain + skin*(down ? -.07 : .08) - .035*cloth) + pedestal + lift*8*hair;
    data[i+1] = g*contrast*(gain + skin*(down ? -.16 : .05)) + pedestal + lift*9*hair;
    data[i+2] = data[i+2]*contrast*(gain + skin*(down ? -.27 : -.10) - .075*khaki
      + (down ? .025 : .10)*cloth) + pedestal + lift*11*hair;
  }
}

export function createStairRunRenderer({runUp,runDown,frames,nodes,runRenderer}) {
  const {columns,cellWidth:w,cellHeight:h} = frames;
  const drawings = {up:new Map(),down:new Map()};
  for (const [direction,atlas] of Object.entries({up:runUp,down:runDown})) {
    if (atlas.width!==columns*w || atlas.height!==4*h) throw new Error('Invalid stair run atlas');
    const {L,R} = frames.tracks[direction];
    const sequence = [...L,...R];
    if (frames.tracks[direction].exit) sequence.push(frames.tracks[direction].exit);
    for (const frame of sequence) {
      const image=document.createElement('canvas');
      image.width=w; image.height=h;
      const ctx=image.getContext('2d',{willReadFrequently:true});
      const {cell}=frame;
      ctx.drawImage(atlas,cell%columns*w,Math.floor(cell/columns)*h,w,h,0,0,w,h);
      const pixels=ctx.getImageData(0,0,w,h);
      grade(pixels,direction,frame);
      ctx.putImageData(pixels,0,0);
      drawings[direction].set(cell,image);
    }
  }
  const placement = pose => getStairRunPlacement(pose,{nodes,frames});
  return {
    source:{renderer:'whole-painted-stair-run-v16',frameCount:drawings.up.size+drawings.down.size,
      grading:'stair-run-static-v16'},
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
      ctx.drawImage(drawings[d.direction].get(d.frame.cell),d.x,d.y,d.width,d.height);
      ctx.restore();
    },
  };
}
