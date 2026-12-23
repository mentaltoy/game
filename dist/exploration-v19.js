import {createGroundLocomotion, getGroundLocomotionPose, updateGroundLocomotion} from './run-motion.js?v=16';
import {createRoomMotion, getRoomPose, updateRoomMotion} from './room-motion.js?v=18';
import {startJump, getJumpPose, updateJump} from './jump-motion-v19.js?v=19';

// Both doors face the camera. Coordinates below are measured on the two
// paintings. The camera height and the actor's scale stay constant in play.
export const DOORS = {
  lab:    {x: 1349, y: 426, w: 127, h: 254, direction: 1},
  tunnel: {x: 41, y: 346, w: 106, h: 238, direction: -1},
};
export const TUNNEL = {width:2061, height:763, floor:611};
const CROSS = .54, EXIT = .43;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function ease(t) {
  t=clamp(t,0,1);
  return t*t*(3-2*t);
}
export function geometry(scene, world) {
  const scale=scene==='tunnel' ? world.height/TUNNEL.height : 1;
  const door=DOORS[scene];
  return {scale, centre:(door.x+door.w/2)*scale, toward:door.direction, door};
}
function enterScene(state, scene, arriving=false) {
  const {world, roomOptions}=state;
  const {centre,scale,toward}=geometry(scene,world);
  state.scene=scene;
  state.centre=centre;
  state.toward=toward;
  state.scale=scale;
  state.door=arriving ? 1 : 0;
  state.doorTarget=arriving;
  state.camera=0;
  state.cameraVelocity=0;
  state.buffer=null;
  if(scene==='lab') {
    state.room=createRoomMotion(arriving ? {...roomOptions,x:centre,facing:-1} : roomOptions);
    state.room.bounds.max=centre;
    if(state.room.surface==='upper') state.room.ground.ground.max=centre;
    state.corridor=null;
  } else {
    state.room=null;
    state.corridor=createGroundLocomotion({
      ...roomOptions, min:centre, max:(TUNNEL.width-103)*scale,
      x:arriving ? centre : 320*scale, facing:1, floor:TUNNEL.floor*scale,
    });
  }
}
export function createExploration(roomOptions,{start='lab'}={}) {
  const state={world:roomOptions.world,roomOptions,passage:null,jump:null,elapsed:0};
  enterScene(state,start==='tunnel' ? 'tunnel' : 'lab');
  return state;
}
const groundOf=state=>state.room ? state.room.ground : state.corridor;
const normalPose=state=>state.room ? getRoomPose(state.room)
  : {...getGroundLocomotionPose(state.corridor),surface:'tunnel'};

export function getExplorationPose(state) {
  if(state.jump) return {...getJumpPose(state.jump,groundOf(state)),surface:state.room?.surface??'tunnel'};
  const pose=normalPose(state);
  if(!state.passage)return pose;
  const {entering,time}=state.passage;
  const progress=clamp(time/(entering ? CROSS : EXIT),0,1);
  const depth=entering ? ease(progress) : 1-ease(progress);
  // One short step away from the camera, with the supporting foot reaching
  // the painted sill; reverse depth in the new room as the actor comes out.
  const sill=(DOORS[state.scene].y+DOORS[state.scene].h)*state.scale;
  const doorPose={...pose, height:pose.height*(1-.094*depth),
    floor:pose.floor+(sill-pose.floor-7)*depth,settled:false,
    passage:entering?'enter':'exit',doorProgress:progress};
  if(!entering && progress>=.49) {
    // Use the approved frontal-to-profile turn once both boots are indoors.
    return {...doorPose,turn:{sourceFacing:pose.facing,targetFacing:-pose.facing,
      progress:.5*(1-ease((progress-.49)/.51))}};
  }
  return doorPose;
}

export function requestJump(state,direction,running) {
  if(state.jump || state.passage || !groundOf(state))return false;
  state.buffer={direction,running,remaining:.64};
  return true;
}
function acceptJump(state,input,dt) {
  const b=state.buffer;
  const ground=groundOf(state);
  if(!ground || (input && b.direction && input!==b.direction)) { state.buffer=null; return input; }
  const jump=startJump(ground,b.direction,{running:b.running});
  if(jump) {
    state.jump=jump;
    state.buffer=null;
    if(state.room)state.room.fromUphillStop=false;
  } else if((b.remaining-=dt)<=0) state.buffer=null;
  return b.direction || input;
}
function normalStep(state,input,dt,running) {
  const p=normalPose(state);
  const toward=state.toward;
  const distance=(state.centre-p.x)*toward;
  const approaching=input===toward && p.facing===toward && !p.turn && distance<105;
  // Let the same deceleration used on the flat collect the feet before
  // turning into the doorway. A release before the sill never forces entry.
  const brake=p.locomotion==='run' ? state.roomOptions.runSpeed/.24 : state.roomOptions.speed/.14;
  const stopping=approaching && distance<=p.speed*p.speed/(2*brake)+2.5;
  const move=stopping ? 0 : input;
  if(state.room) updateRoomMotion(state.room,move,dt,{running});
  else updateGroundLocomotion(state.corridor,move,dt,{running});
  const pose=normalPose(state);
  if(approaching && pose.settled && Math.abs(state.centre-pose.x)<3 && state.door>=1) {
    state.passage={entering:true,time:0};
    state.buffer=null;
  }
}

export function advanceExploration(state,input,dt,{running=true}={}) {
  dt=clamp(dt,0,.05);
  state.elapsed+=dt;
  if(state.passage) {
    const p=state.passage;
    p.time+=dt;
    if(p.entering && p.time>=CROSS) {
      enterScene(state,state.scene==='lab'?'tunnel':'lab',true);
      state.passage={entering:false,time:p.time-CROSS};
    } else if(!p.entering && p.time>=EXIT)state.passage=null;
    return;
  }
  const command=state.buffer ? acceptJump(state,input,dt) : input;
  let remaining=dt;
  if(state.jump) {
    if(updateJump(state.jump,groundOf(state),input,dt,{running})) {
      remaining=state.jump.remainder;
      state.jump=null;
    } else remaining=0;
  }
  // Sample the end of the braking arc at the same rate as the controllers.
  if(remaining>0 && Math.abs(normalPose(state).x-state.centre)<110) {
    while(remaining>1e-8 && !state.passage) {
      const t=Math.min(remaining,1/240);
      normalStep(state,command,t,running);
      remaining-=t;
    }
  } else if(remaining>0) normalStep(state,command,remaining,running);
  const pose=getExplorationPose(state);
  const distance=Math.abs(state.centre-pose.x);
  if(distance<197)state.doorTarget=true;
  if(distance>239)state.doorTarget=false;
  state.door=clamp(state.door+(state.doorTarget?dt/.45:-dt/.52),0,1);
  if(state.corridor) {
    const max=TUNNEL.width*state.scale-state.world.width;
    const target=clamp(pose.x-state.world.width/2,0,max);
    // Exact critically damped tracking: no spring overshoot at the ends.
    const delta=state.camera-target;
    const velocity=state.cameraVelocity;
    const frequency=14;
    const slope=velocity+frequency*delta;
    const decay=Math.exp(-frequency*dt);
    state.camera=clamp(target+(delta+slope*dt)*decay,0,max);
    state.cameraVelocity=(velocity-frequency*slope*dt)*decay;
    if(Math.abs(state.camera-target)<.015 && Math.abs(state.cameraVelocity)<.1) {
      state.camera=target;
      state.cameraVelocity=0;
    }
  }
}

export function passageShade(state) {
  const p=state.passage;
  if(!p)return 0;
  return p.entering ? ease((p.time-CROSS+.17)/.17) : 1-ease(p.time/.16);
}
