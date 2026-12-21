import { createGroundLocomotion, updateGroundLocomotion, getGroundLocomotionPose,
  getRunApproachDistance } from './run-motion.js?v=16';
import { createStairMotion, updateStairMotion, getStairPose, getStairRunApproachSpeed } from './stair-motion.js?v=18';
import { getRoomBounds, getRoomStairs } from './room-layout.js?v=8';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const SIMULATION_STEP = 1 / 240;
// In the mirrored V10 run, the far foot is L uphill and R downhill.
const FAR_CONTACT = .471534;
const NEAR_CONTACT = .896235;

function makeGround(state, surface, x, facing, runEntry = null) {
  const lower = surface === 'lower';
  const entry = lower ? state.nodes[0] : state.nodes.at(-1);
  const ground = createGroundLocomotion({
    x,
    min: lower ? state.bounds.min : entry.x,
    max: lower ? entry.x : state.bounds.max,
    floor: entry.y,
    height: state.height,
    speed: state.speed,
    runSpeed: state.runSpeed,
    runStride: state.runStride,
    facing, runEntry,
  });
  state.surface = surface;
  state.ground = ground;
  state.stairs = null;
}

function makeStairs(state, index, facing, runningEntry = false) {
  state.stairs = createStairMotion({
    nodes: state.nodes, height: state.height, index, facing,
    supportLockedAscent: state.supportLockedAscent, ascentStepDuration: state.ascentStepDuration,
    ascentGatherDuration: state.ascentGatherDuration,
    supportLockedDescent: state.supportLockedDescent, descentStepDuration: state.descentStepDuration,
    descentGatherDuration: state.descentGatherDuration,
    runStairs: state.runStairs, runningEntry, doubleAscent: state.doubleAscent,
  });
  state.stairs.fromUphillStop = !!state.fromUphillStop && facing === -1 && !runningEntry;
  state.fromUphillStop = false;
  state.ground = null;
  state.surface = 'stairs';
}

/** Coordinates are in the same world space as room-layout and the painting. */
export function createRoomMotion({ world, x, facing = 1, height = world?.characterHeight, speed = 160,
  runSpeed = speed * 2, runStride = height * 1.10,
  supportLockedAscent = false, ascentStepDuration = .45, ascentGatherDuration = .32,
  supportLockedDescent = false, descentStepDuration = .41, descentGatherDuration = .28, runStairs = false,
  doubleAscent = false }) {
  if (!world || ![world.width, world.height, x, height, speed, runSpeed, runStride].every(Number.isFinite)
    || world.width <= 0 || world.height <= 0 || height <= 0 || speed <= 0 || runSpeed < speed || runStride <= 0
    || !Number.isFinite(ascentStepDuration) || ascentStepDuration <= 0
    || !Number.isFinite(ascentGatherDuration) || ascentGatherDuration <= 0
    || !Number.isFinite(descentStepDuration) || descentStepDuration <= 0
    || !Number.isFinite(descentGatherDuration) || descentGatherDuration <= 0) {
    throw new Error('Invalid room motion dimensions.');
  }
  const dimensions = { width: world.width, height: world.height };
  const state = {
    world: dimensions, height, speed, runSpeed, runStride, runStairs: !!runStairs, doubleAscent: !!doubleAscent && !!runStairs,
    supportLockedAscent: !!supportLockedAscent, ascentStepDuration, ascentGatherDuration,
    supportLockedDescent: !!supportLockedDescent, descentStepDuration, descentGatherDuration,
    bounds: getRoomBounds(dimensions), nodes: getRoomStairs(dimensions),
    surface: 'lower', ground: null, stairs: null,
  };
  const position = clamp(x, state.bounds.min, state.bounds.max);
  if (position <= state.nodes[0].x) makeGround(state, 'lower', position, facing);
  else if (position >= state.nodes.at(-1).x) makeGround(state, 'upper', position, facing);
  else {
    // A deliberate spawn inside the stairs starts at the closest safe support.
    // Runtime handoffs never use this branch or snap to a different position.
    let index = 0;
    for (let i = 1; i < state.nodes.length; i++) {
      if (Math.abs(state.nodes[i].x - position) < Math.abs(state.nodes[index].x - position)) index = i;
    }
    makeStairs(state, index, facing);
  }
  return state;
}

function substep(state, input, dt, running) {
  if (state.surface === 'stairs') {
    updateStairMotion(state.stairs, input, dt, { running });
    const pose = getStairPose(state.stairs);
    if (pose.mode === 'run-exit') {
      makeGround(state, pose.facing > 0 ? 'upper' : 'lower', pose.x, pose.facing,
        { speed: pose.speed, phase: NEAR_CONTACT });
      return;
    }
    // On release the stair controller reports no requested exit. Once both
    // feet have collected at a join, give idle and any return turn to ground.
    const stoppedAtFoot = state.supportLockedDescent && !input && pose.index === 0;
    const stoppedRun = state.stairs.lastStepWasRun && !input && (pose.index === 0 || pose.index === state.nodes.length - 1);
    if (pose.settled && (pose.exitDirection || stoppedAtFoot || stoppedRun)) {
      const surface = pose.index === 0 ? 'lower' : 'upper';
      state.fromUphillStop = surface === 'upper' && state.stairs.lastStepWasRun;
      makeGround(state, surface, pose.x, pose.facing);
    }
    // The new ground instance advances on the next simulation tick, after the
    // complete step and gather. Its initial pose is at the exact same support.
    return;
  }

  const previous = getGroundLocomotionPose(state.ground);
  const towards = input || Math.sign(previous.velocity) || previous.facing;
  const towardsStairs = state.surface === 'lower' ? towards > 0 : towards < 0;
  const boundary = state.surface === 'lower' ? state.nodes[0].x : state.nodes.at(-1).x;
  const approach = state.runStairs && running && towardsStairs && input
    ? { speed: getStairRunApproachSpeed(state.nodes, input), phase: FAR_CONTACT } : null;
  const runAllowed = !!approach || !towardsStairs || Math.abs(boundary - previous.x) > getRunApproachDistance(state.ground);
  updateGroundLocomotion(state.ground, input, dt, { running, runAllowed, stairApproach: approach });
  const pose = getGroundLocomotionPose(state.ground);
  if (state.fromUphillStop && pose.x > state.nodes.at(-1).x) state.fromUphillStop = false;
  const runningEntry = !!approach && pose.locomotion === 'run' && !pose.turn;
  if ((!pose.settled && !runningEntry) || !input) return;
  const lower = state.surface === 'lower';
  const index = lower ? 0 : state.nodes.length - 1;
  const direction = lower ? 1 : -1;
  if (input === direction && pose.facing === direction && pose.x === state.nodes[index].x) {
    makeStairs(state, index, pose.facing, runningEntry);
  }
}

/**
 * Uses the controllers' existing fixed step size at the connecting boundary,
 * so a 30/60/120 Hz display does not add an extra frame of handoff delay.
 * The stair run is opt-in. Walking still uses the original settled handoff.
 */
export function updateRoomMotion(state, input, dt, { running = false } = {}) {
  const wanted = Math.sign(Number.isFinite(input) ? input : 0);
  let remaining = clamp(Number.isFinite(dt) ? dt : 0, 0, .1);
  while (remaining > 1e-9) {
    const step = Math.min(SIMULATION_STEP, remaining);
    substep(state, wanted, step, !!running);
    remaining -= step;
  }
  return state;
}

export function getRoomPose(state) {
  if (state.surface !== 'stairs') return { ...getGroundLocomotionPose(state.ground), surface: state.surface };
  const pose = getStairPose(state.stairs);
  const level = pose.stairRunning ? 1 : 0;
  const near = pose.supportFoot === (pose.facing === 1 ? 1 : 0);
  const start = near ? NEAR_CONTACT : FAR_CONTACT, end = near ? FAR_CONTACT + 1 : NEAR_CONTACT;
  return { ...pose, surface: state.surface, locomotion: level ? 'run' : 'walk',
    runPhase: level ? (start + (end - start) * pose.stepPhase) % 1 : 0,
    runWeight: level, runLevel: level, runTransition: null };
}
