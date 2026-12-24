import {createGroundLocomotion,getGroundLocomotionPose} from './run-motion.js?v=16';

// Seconds from the gesture. The heel leads, the hip takes the weight,
// then the two feet gather before the planted boot pushes the runner up.
export const DROP=.225, RISE=.565, PUSH=.765, END=1.055;
const distance=(a,b,t)=>(a+b)*.5*t;
const at=(a,b,t,duration)=>a+(b-a)*t/duration;

export function startSlide(ground,direction,{running=true}={}) {
  if(!ground?.ground)return null;
  const pose=getGroundLocomotionPose(ground);
  if(pose.turn || (direction && direction!==pose.facing))return null;
  const {min,max}=ground.ground;
  const space=pose.facing>0 ? max-pose.x : pose.x-min;
  // Even the shortest slide needs room for an extended leg and a stable
  // recovery. Reserve that space up front rather than clipping at a stair.
  if(space<pose.height*.74)return null;
  const drive=running ? ground.runSpeed : ground.walkSpeed*1.52;
  const initial=Math.max(pose.speed,drive*.40);
  const peak=Math.max(drive,pose.speed)*1.12;
  const coast=drive*.64, gather=drive*.36;
  const down=distance(initial,peak,DROP);
  const low=down+distance(peak,coast,RISE-DROP);
  const stand=low+distance(coast,gather,PUSH-RISE);
  const full=stand+distance(gather,ground.runSpeed,END-PUSH);
  // The toe reaches furthest just before the front knee folds.
  const extended=low+distance(coast,at(coast,gather,.055,PUSH-RISE),.055);
  const ratio=Math.min(1,(space-pose.height*.095)/full,
    (space-pose.height*.55)/extended,(space-pose.height*.245)/stand);
  return {pose,elapsed:0,remainder:0,ratio,initial:initial*ratio,peak:peak*ratio,
    coast:coast*ratio,gather:gather*ratio,down:down*ratio,low:low*ratio,
    stand:stand*ratio,exit:null};
}

export function getSlidePose(s) {
  const {pose,elapsed:t,initial,peak,coast,gather,down,low,stand}=s;
  let travel,speed;
  if(t<DROP) {
    speed=at(initial,peak,t,DROP);
    travel=distance(initial,speed,t);
  } else if(t<RISE) {
    speed=at(peak,coast,t-DROP,RISE-DROP);
    travel=down+distance(peak,speed,t-DROP);
  } else if(t<PUSH) {
    speed=at(coast,gather,t-RISE,PUSH-RISE);
    travel=low+distance(coast,speed,t-RISE);
  } else {
    speed=at(gather,s.exit.speed,t-PUSH,END-PUSH);
    travel=stand+distance(gather,speed,t-PUSH);
  }
  return {...pose,x:pose.x+pose.facing*travel,velocity:pose.facing*speed,speed,
    mode:'sliding',settled:false,walking:false,runTransition:null,
    slidePhase:t<DROP?'drop':t<RISE?'glide':'rise',slideTime:t,
    slidePlant:pose.x+pose.facing*(stand+pose.height*.11),slideRunning:!!s.exit?.running};
}

export function updateSlide(s,ground,input,dt,{running=true}={}) {
  if(s.elapsed>=END)return true;
  const next=s.elapsed+Math.min(.1,Math.max(0,dt));
  s.elapsed=Math.min(next,END);
  // Read intent at the last push. A quick flick alone finishes at rest.
  if(next>=PUSH && !s.exit) {
    const forward=input===s.pose.facing;
    s.exit={speed:forward ? (running?ground.runSpeed:ground.walkSpeed)*s.ratio : 0,
      running:forward && running};
  }
  if(next<END)return false;
  s.remainder=next-END;
  const {x,facing,floor,height,speed}=getSlidePose(s);
  const {min,max}=ground.ground;
  const nextGround=createGroundLocomotion({x,facing,floor,height,min,max,speed:ground.walkSpeed,
    runSpeed:ground.runSpeed,runStride:ground.runStride,
    runEntry:speed ? {speed,phase:s.exit.running ? .546832 : .69625} : null});
  if(speed&&!s.exit.running){
    nextGround.locomotion=nextGround.pendingLocomotion='walk';
    nextGround.runPhase=0;
  }
  Object.assign(ground,nextGround);
  return true;
}
