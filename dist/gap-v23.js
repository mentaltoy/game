// All positions refer to the normal floor of the lower laboratory.
const FALL_TIME=.60, DEPTH=470;
const clamp=(x,low,high)=>Math.max(low,Math.min(x,high));

export function extendLab(room,wing,x) {
  // The stair controller uses room.bounds again when leaving the last tread.
  room.bounds.min=wing.min;
  if(room.surface!=='lower')return;
  const floor=room.ground.ground;
  floor.min=wing.min;
  floor.x=clamp(x,floor.min,floor.max);
}

export function takeoff(ground,wing,direction,running) {
  // A final push from the rear foot, only with a running approach.
  // Only startJump sees this speed. The real ground controller receives
  // the landing, returning to normal speed through the painted recovery.
  const {x,facing,velocity}=ground.ground;
  const distance=facing===1 ? wing.left-x : x-wing.right;
  if(!running || direction!==facing || velocity*facing<ground.runSpeed*.75 ||
      distance< -ground.ground.height*.05 || distance>ground.runSpeed)return ground;
  return {...ground,runSpeed:ground.runSpeed*1.15};
}

export function nearGap(wing,x,runSpeed) {
  // A display frame is capped at 50ms. Include a little more than the
  // longest possible frame of travel on either side of the opening.
  const margin=runSpeed*.08;
  return x>=wing.left-margin && x<=wing.right+margin;
}

export function lostSupport(state,pose) {
  const {left,right}=state.wing;
  const {facing,height,speed}=pose;
  // The painted take-off remains planted on the trailing foot. Test
  // the landing itself, never the projected shadow of an airborne jump.
  if(pose.jumpPhase==='load' || pose.jumpPhase==='air')return false;
  // A single simulation step can span touchdown and the first pixel of
  // recovery. Use the actual contact even at non-integer refresh rates.
  const contact=pose.x-facing*(pose.jumpGroundShift??0);
  const x=contact>left && contact<right ? contact : pose.x;
  if(x<=left || x>=right)return false;
  const from=pose.jumpPhase ? 'jump' : pose.slidePhase ? 'slide' : pose.locomotion;
  const overhang=facing===1 ? x-left : right-x;
  // Allow the runner to push off while the back foot still touches the lip.
  // A failed landing or a slide has no additional take-off window.
  if(from==='run' && speed>0 && overhang<height*.05)return false;

  // Keep the remaining horizontal momentum in the shaft. If the runner
  // catches the opposite wall, the impact pushes him slightly back in.
  const centre=(left+right)/2;
  const target=centre+facing*Math.min((right-left)*.10,speed*.05);
  // The renderer can retain the head placement of the outgoing painting,
  // including a slide with the upper body still very close to the floor.
  state.fall={x,facing,travel:target-x,from,origin:pose,elapsed:0};
  state.jump=state.slide=state.buffer=null;
  state.marker=0;
  return true;
}

export function advanceFall(state,dt) {
  state.fall.elapsed=Math.min(FALL_TIME,state.fall.elapsed+dt);
  state.failed=state.fall.elapsed>=FALL_TIME;
}

export function fallingPose(fall,pose) {
  const t=fall.elapsed/FALL_TIME;
  const velocity=fall.travel*3*(1-t)**2/FALL_TIME;
  // A missed landing already has downward velocity. Otherwise gravity
  // starts from rest. Keep the floor reference intact for the shaft mask.
  const descent=t*t+(fall.from==='jump' ? .45*t*(1-t) : 0);
  return {...pose,mode:'falling',walking:false,settled:false,turn:null,runTransition:null,
    facing:fall.facing,x:fall.x+fall.travel*(1-(1-t)**3),velocity,speed:Math.abs(velocity),
    fallPhase:t===1?'gone':'fall',fallProgress:t,fallFrom:fall.from,fallSlideTime:fall.origin.slideTime??0,
    fallOrigin:fall.origin,fallDrop:DEPTH*descent};
}

export function checkpoint(state) {
  const {left,right,min}=state.wing;
  const {facing}=state.fall;
  const edge=facing===1 ? left : right;
  return {x:clamp(edge-facing*400,min,state.room.nodes[0].x),facing};
}
