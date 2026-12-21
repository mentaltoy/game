import { STAIR_STANDARD } from './stair-study/stair-standard.mjs';

// Stair traversal is separate from the approved flat-ground controller.
// A released command completes the current safe support, never an airborne
// freeze or a snap onto the nearest stair. Each support is an actual tread.
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const approach = (value, target, amount) => value + clamp(target-value, -amount, amount);
const smoother = t => t*t*t*(t*(t*6-15)+10);
const mix = (a,b,t) => a+(b-a)*t;
const GATHER_TIME = .14;
const TURN_RATE = 1/.34, TURN_ACCEL = TURN_RATE/.05;
const runRate = facing => 1/(facing===1 ? .28 : .24);
const DOUBLE_SECONDS = .36;
const TOE_OFF = .73;

// One extra tread during the unweighted part of the stride. Retain the
// standard 30 x 21 geometry and scale gravity with the character.
function flightOffset(step,height) {
  if (!step?.double || step.progress<=TOE_OFF) return null;
  const u=(step.progress-TOE_OFF)/(1-TOE_OFF);
  const unit=height/STAIR_STANDARD.referenceHeight;
  const flightTime=DOUBLE_SECONDS*(1-TOE_OFF);
  return {x:STAIR_STANDARD.tread*unit*u,
    lift:unit*u*(STAIR_STANDARD.rise + .5*1500*flightTime**2*(1-u))};
}

export function getStairRunApproachSpeed(nodes,facing) {
  const index=facing===1 ? 0 : nodes.length-1;
  return Math.abs(nodes[index+facing].x-nodes[index].x)*runRate(facing);
}

function contactLocked(state) {
  return state.facing===1 ? state.supportLockedAscent : state.supportLockedDescent;
}
function stepRate(state) {
  if(!contactLocked(state)) return state.baseRate;
  return state.facing===1 ? state.ascentRate : state.descentRate;
}

export function createStairMotion({ nodes, height, facing = 1, index, stepDuration = .34,
  supportLockedAscent = false, ascentStepDuration = .45, ascentGatherDuration = .32,
  supportLockedDescent = false, descentStepDuration = .41, descentGatherDuration = .28,
  runStairs = false, runningEntry = false, doubleAscent = false }) {
  if (!Array.isArray(nodes) || nodes.length < 2 || !Number.isFinite(height) || height <= 0
    || !Number.isFinite(stepDuration) || stepDuration <= 0
    || !Number.isFinite(ascentStepDuration) || ascentStepDuration <= 0
    || !Number.isFinite(ascentGatherDuration) || ascentGatherDuration <= 0
    || !Number.isFinite(descentStepDuration) || descentStepDuration <= 0
    || !Number.isFinite(descentGatherDuration) || descentGatherDuration <= 0
    || !nodes.every((node,i) => Number.isFinite(node?.x) && Number.isFinite(node?.y)
      && (!i || node.x > nodes[i-1].x && node.y <= nodes[i-1].y))) {
    throw new Error('Stair supports must run from lower left to upper right.');
  }
  facing = facing < 0 ? -1 : 1;
  index ??= facing === 1 ? 0 : nodes.length-1;
  if (!Number.isInteger(index) || index < 0 || index >= nodes.length) throw new Error('Invalid stair entry support.');
  const points = nodes.map(node => ({ ...node })), point = points[index];
  const state={
    nodes: points, height, facing, index, x: point.x, floor: point.y,
    supportLockedAscent: !!supportLockedAscent, ascentGatherDuration,
    supportLockedDescent: !!supportLockedDescent, descentGatherDuration,
    baseRate: 1/stepDuration, ascentRate: 1/ascentStepDuration, descentRate: 1/descentStepDuration,
    runStairs: !!runStairs, doubleAscent: !!doubleAscent, rate: 0, stepCount: 0, supportFoot: runStairs ? index%2 : 1,
    feet: [0,1].map(() => ({ x: point.x, y: point.y, nodeIndex:index, planted:true })),
    step: null, lastStep: null, lastStepWasRun: false, gather: null, turn: null, mode:'idle', exitDirection:0
  };
  state.maxRate=stepRate(state);
  if(state.runStairs && runningEntry) startStep(state,true,true);
  return state;
}

function swingFoot(from, to, progress, lift) {
  const t=smoother(clamp(progress,0,1));
  return { x:mix(from.x,to.x,t), y:mix(from.y,to.y,t)-Math.sin(Math.PI*t)*lift,
    nodeIndex:progress >= 1 ? to.nodeIndex : null, planted:progress >= 1 };
}
function nextIsOutside(state, facing=state.facing) {
  const next=state.index+facing;
  return next < 0 || next >= state.nodes.length;
}
function startStep(state,running,entry=false) {
  if(nextIsOutside(state)) return false;
  const fromCollected=!entry && state.feet.every(foot=>foot.planted && foot.nodeIndex===state.index);
  // Only reselect the lead foot with both soles on the same step. A
  // mid-flight reversal must keep the original supporting leg until then.
  if(fromCollected && state.doubleAscent) state.supportFoot=state.index%2;
  if(fromCollected && !state.runStairs && state.facing===-1 && state.supportLockedDescent) {
    // At a turn both soles are already together. Pick the same stance foot
    // as a through descent from the landing, even after a shorter climb.
    state.supportFoot=1-(state.nodes.length-1-state.index)%2;
  }
  // The first riser includes a depth change. Pair the two longer strides
  // above it so that the original lead foot arrives on the upper floor.
  const remaining=state.nodes.length-1-state.index;
  const double=state.doubleAscent && running && state.facing===1 && state.index>0 &&
    ((remaining===4 && state.supportFoot===1) || (remaining===2 && state.supportFoot===0));
  const next=state.index+(double ? 2 : state.facing), movingFoot=1-state.supportFoot;
  state.maxRate=double ? 1/DOUBLE_SECONDS : running ? runRate(state.facing) : stepRate(state);
  state.rate=running ? state.maxRate : Math.min(state.rate,state.maxRate);
  state.step={ fromIndex:state.index, toIndex:next, progress:0, movingFoot,
    footFrom:{...state.feet[movingFoot]}, fromCollected, running, double, entry, stopping:false };
  state.mode='stepping';
  if(entry) placeStep(state);
  return true;
}
function placeStep(state) {
  const step=state.step, from=state.nodes[step.fromIndex], to=state.nodes[step.toIndex];
  state.x=mix(from.x,to.x,step.progress);
  state.floor=mix(from.y,to.y,step.progress);
  // The leading foot is planted before weight transfers completely. The
  // other shoe remains at its previous real support throughout the swing.
  const flight=flightOffset(step,state.height);
  if(flight)state.feet[state.supportFoot]={x:from.x+flight.x,y:from.y-flight.lift,nodeIndex:null,planted:false};
  state.feet[step.movingFoot]=swingFoot(step.footFrom,{...to,nodeIndex:step.toIndex},
    step.progress/(step.double ? 1 : .72),state.height*(step.double ? .15 : .095));
}
function startGather(state) {
  state.rate=0;
  const movingFoot=1-state.supportFoot, foot=state.feet[movingFoot], to=state.nodes[state.index];
  if(Math.abs(foot.x-to.x)<1e-8 && Math.abs(foot.y-to.y)<1e-8) {
    state.gather=null; state.mode='idle'; return;
  }
  // Capture the timing now: an input reversal during collection must not
  // retime the authored transition or change the moving foot's trajectory.
  const duration=contactLocked(state)
    ? (state.facing===1 ? state.ascentGatherDuration : state.descentGatherDuration)
    : GATHER_TIME;
  state.gather={ elapsed:0, duration, movingFoot, from:{...foot} };
  state.mode='gathering';
}
function finishStep(state, wanted, running) {
  const step=state.step;
  state.lastStep={ stepFrom:step.fromIndex,stepTo:step.toIndex };
  state.lastStepWasRun=step.running;
  state.index=step.toIndex; state.supportFoot=step.movingFoot;
  state.x=state.nodes[state.index].x; state.floor=state.nodes[state.index].y;
  state.feet[step.movingFoot]={ x:state.x,y:state.floor,nodeIndex:state.index,planted:true };
  state.step=null; state.stepCount++;
  if(step.double && !running && wanted===1 && !nextIsOutside(state)) startGather(state);
  else if(wanted===state.facing && !nextIsOutside(state)) startStep(state,running);
  else if(step.running && !step.stopping) {
    // The next stride belongs to the flat. Preserve this last support's
    // velocity instead of gathering the trailing foot or entering idle.
    state.mode='run-exit'; state.exitDirection=state.facing;
  }
  else if(contactLocked(state) && !wanted && !nextIsOutside(state)) {
    // Keep the just-landed split stance on an interior tread. A released
    // command must not replace the painted contact with a flat-ground idle.
    state.rate=0; state.mode='contact-hold';
  }
  else startGather(state);
}
function updateStep(state,wanted,dt,running) {
  const step=state.step;
  step.stopping=step.running && (wanted!==state.facing || !running);
  const last=step.toIndex===0 || step.toIndex===state.nodes.length-1;
  const stopping=!step.double && (wanted!==state.facing || (last && (!step.running || !running)));
  const rate=state.maxRate;
  const acceleration=state.maxRate/(stopping ? .11 : .09);
  const desired=stopping?Math.min(state.maxRate,Math.sqrt(2*acceleration*(1-step.progress))):state.maxRate;
  const previous=state.rate;
  state.rate=approach(state.rate,desired,acceleration*dt);
  const travel=(previous+state.rate)*.5*dt;
  const progress=step.progress+travel;
  step.progress=Math.min(1,progress);
  placeStep(state);
  if(step.progress>=1-1e-9) {
    finishStep(state,wanted,running);
    // .28 and .24 seconds are fractional numbers of simulation ticks.
    // Carry the rest onto the next running tread to keep the exact tempo.
    if(step.running && state.step?.running && progress>1) {
      state.step.progress=(progress-1)*state.maxRate/rate;
      placeStep(state);
    }
  }
}
function updateGather(state,dt) {
  const gather=state.gather;
  gather.elapsed=Math.min(gather.duration,gather.elapsed+dt);
  const to={...state.nodes[state.index],nodeIndex:state.index};
  state.feet[gather.movingFoot]=swingFoot(gather.from,to,gather.elapsed/gather.duration,state.height*.065);
  if(gather.elapsed>=gather.duration) { state.gather=null; state.mode='idle'; }
}
function updateTurn(state,wanted,dt) {
  const turn=state.turn;
  if(wanted) turn.goal=wanted===turn.sourceFacing?0:1;
  const distance=turn.goal-turn.progress;
  const desired=Math.sign(distance)*Math.min(TURN_RATE,Math.sqrt(2*TURN_ACCEL*Math.abs(distance)));
  const previous=turn.velocity;
  turn.velocity=approach(turn.velocity,desired,TURN_ACCEL*dt);
  const next=turn.progress+(previous+turn.velocity)*.5*dt;
  if(turn.goal===1?next>=1:next<=0) {
    state.facing=turn.goal===1?turn.targetFacing:turn.sourceFacing;
    state.turn=null; state.mode='idle';
  } else turn.progress=clamp(next,0,1);
}
function substep(state,wanted,dt,running) {
  if(state.mode==='run-exit') {
    if(wanted===state.facing && running) return;
    startGather(state);
  }
  state.exitDirection=0;
  if(state.turn) { updateTurn(state,wanted,dt); return; }
  if(state.gather) { updateGather(state,dt); return; }
  if(state.step) { updateStep(state,wanted,dt,running); return; }
  if(!wanted) return;
  if(state.mode==='contact-hold' && (wanted!==state.facing ||
      (!running && state.doubleAscent && state.supportFoot!==state.index%2))) {
    // The released trailing foot is gathered before the existing turn. A
    // direct resume in the same direction instead keeps both real supports.
    startGather(state); return;
  }
  if(wanted!==state.facing) {
    state.turn={sourceFacing:state.facing,targetFacing:wanted,progress:0,velocity:0,goal:1};
    state.mode='turning'; return;
  }
  if(nextIsOutside(state,wanted)) { state.exitDirection=wanted; return; }
  startStep(state,running);
  updateStep(state,wanted,dt,running);
}

export function updateStairMotion(state,input,dt,{running=false}={}) {
  let remaining=clamp(Number.isFinite(dt)?dt:0,0,.1);
  const wanted=Math.sign(Number.isFinite(input)?input:0);
  while(remaining>1e-9) {
    const step=Math.min(remaining,1/240);
    substep(state,wanted,step,state.runStairs && !!running); remaining-=step;
  }
  return state;
}

export function getStairPose(state) {
  const phase=state.step?.progress??0, cyclePhase=((state.stepCount%2)+phase)/2;
  const exiting=state.mode==='run-exit';
  const stairRunning=!!state.step?.running || exiting;
  const from=state.step?.fromIndex??state.lastStep?.stepFrom, to=state.step?.toIndex??state.index;
  const speed=state.step||exiting ? state.rate*Math.abs(state.nodes[to].x-state.nodes[from].x) : 0;
  const settled=!state.step&&!state.gather&&!state.turn&&!exiting;
  const ascending=state.supportLockedAscent && state.facing===1;
  const ascentProgress=ascending && state.step ? from+(to-from)*phase
    : ascending && state.lastStep?.stepTo>state.lastStep?.stepFrom ? state.index : null;
  // Distance in treads from the top, independent of how many turns, stops or
  // climbs preceded this step. Keep that landing beat through collection.
  const descending=state.supportLockedDescent && state.facing===-1;
  const fromTop=state.nodes.length-1-state.index;
  const descentProgress=descending && state.step ? fromTop+phase
    : descending && state.lastStep?.stepTo<state.lastStep?.stepFrom ? fromTop : null;
  return {
    x:state.x,floor:state.floor,height:state.height,facing:state.facing,
    speed,velocity:speed*state.facing,stepPhase:phase,cyclePhase,walkPhase:cyclePhase,
    walkWeight:state.step || exiting || state.mode==='contact-hold'?1:state.gather?1-smoother(state.gather.elapsed/state.gather.duration):0,
    turn:state.turn?{ progress:state.turn.progress,sourceFacing:state.turn.sourceFacing,targetFacing:state.turn.targetFacing }:null,
    feet:state.feet.map(foot=>({...foot})),supportFoot:state.supportFoot,
    stepFrom:state.step?.fromIndex??state.index,stepTo:state.step?.toIndex??state.index,
    index:state.index,supportLockedAscent:state.supportLockedAscent,ascentProgress,
    supportLockedDescent:state.supportLockedDescent,descentProgress,
    stairRunGather:state.mode==='gathering' && state.lastStepWasRun && ascending,
    stairDouble:!!state.step?.double, stairFlight:flightOffset(state.step,state.height),
    stairRunAfterAscent:descending && !!state.step?.running && state.step.fromCollected
      && ((state.fromUphillStop && !state.lastStep) ||
        (state.lastStepWasRun && state.lastStep.stepFrom < state.lastStep.stepTo)),
    stairRunHold:state.mode==='contact-hold' && state.lastStepWasRun,
    stairRunning,stairRunEntry:!!state.step?.entry,stairRunStopping:stairRunning && !!state.step?.stopping,
    stairRunExit:stairRunning && !state.step?.stopping && (to===0 || to===state.nodes.length-1),
    stepFromCollected:state.step?.fromCollected??false,
    gatherProgress:state.gather?state.gather.elapsed/state.gather.duration:null,
    lastStep:state.lastStep?{...state.lastStep}:null,
    settled,walking:!!state.step || exiting,mode:state.mode,exitDirection:state.exitDirection
  };
}
