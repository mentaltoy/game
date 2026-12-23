import { createGroundLocomotion, getGroundLocomotionPose } from './run-motion.js?v=16';

const LOAD = .11, FLIGHT = .62, LAND = .14;
const TOUCHDOWN = LOAD + FLIGHT, END = TOUCHDOWN + LAND;
const directionOf = value => Number.isFinite(value) ? Math.sign(value) : 0;
const distance = (from, to, duration) => (from + to) * .5 * duration;

/**
 * Freeze the flat controller for the duration of a jump. A room hands us
 * room.ground (null on the steps), a corridor its own ground controller.
 * The existing controller owns the turn, so only take off facing forward.
 */
export function startJump(ground, direction, { running, min = -Infinity, max = Infinity } = {}) {
  if (!ground?.ground) return null;
  const pose = getGroundLocomotionPose(ground);
  const input = directionOf(direction);
  if (pose.turn || (input && input !== pose.facing)) return null;
  min = Math.max(min, ground.ground.min);
  max = Math.min(max, ground.ground.max);
  if (!(min <= pose.x && pose.x <= max)) return null;
  running ??= pose.locomotion === 'run';

  // Reserve room for a first step on landing before the stair handoff.
  // Shorten the impulse at take-off so the actor never hits an invisible
  // wall in midair. All speeds and distances here are in facing space.
  const space = pose.facing > 0 ? max - pose.x : pose.x - min;
  const available = space - Math.min(pose.height * .18, space * .15);
  const wanted = input ? (running ? ground.runSpeed : ground.walkSpeed) : pose.speed;
  const initialSpeed = Math.min(pose.speed, available / (2 * LOAD));
  const limit = (available - initialSpeed * LOAD * .5) / (LOAD * .5 + FLIGHT + LAND);
  const flightSpeed = Math.min(wanted, limit);
  const loadTravel = distance(initialSpeed, flightSpeed, LOAD);
  return {
    pose, running, initialSpeed, flightSpeed, loadTravel, limit,
    contactTravel: loadTravel + flightSpeed * FLIGHT,
    elapsed: 0, remainder: 0, landing: null,
  };
}

function finishJump(jump, ground) {
  const { pose, landing, contactTravel } = jump;
  const { min, max } = ground.ground;
  // The supporting foot is the far one in the last landing drawing.
  // Start directly on the matching painted contact without a second
  // acceleration from idle. runEntry seeds the underlying walk phase too.
  const next = createGroundLocomotion({
    x: pose.x + pose.facing * (contactTravel + landing.travel),
    min, max, height: pose.height, floor: pose.floor, facing: pose.facing,
    speed: ground.walkSpeed, runSpeed: ground.runSpeed, runStride: ground.runStride,
    runEntry: landing.speed ? { speed: landing.speed, phase: landing.running ? .471534 : .69625 } : null,
  });
  if (landing.speed && !landing.running) {
    next.locomotion = next.pendingLocomotion = 'walk';
    next.runPhase = 0;
  }
  Object.assign(ground, next);
}

/** Returns true on completion. Give jump.remainder to the normal controller. */
export function updateJump(jump, ground, direction, dt, { running = jump.running } = {}) {
  if (jump.elapsed >= END) return true;
  const next = jump.elapsed + (Number.isFinite(dt) ? Math.max(0, Math.min(.1, dt)) : 0);
  jump.elapsed = Math.min(END, next);
  // Only contact can change the horizontal velocity. A released swipe
  // carries through the arc and absorbs the remaining momentum on landing.
  if (!jump.landing && next >= TOUCHDOWN) {
    const forward = jump.flightSpeed > 0 && directionOf(direction) === jump.pose.facing;
    const speed = forward ? Math.min(jump.limit, running ? ground.runSpeed : ground.walkSpeed) : 0;
    jump.landing = { speed, running: forward && running, travel: distance(jump.flightSpeed, speed, LAND) };
  }
  if (next < END) return false;
  jump.remainder = next - END;
  finishJump(jump, ground);
  return true;
}

/** The painted ground poses use shift/travel to keep the support planted. */
export function getJumpPose(jump, ground) {
  const { pose, elapsed, initialSpeed, flightSpeed, landing } = jump;
  const loading = elapsed < LOAD;
  const duration = loading ? LOAD : landing ? LAND : FLIGHT;
  const localTime = loading ? elapsed : elapsed - (landing ? TOUCHDOWN : LOAD);
  const progress = Math.min(1, localTime / duration);
  const from = loading ? initialSpeed : flightSpeed, to = landing ? landing.speed : flightSpeed;
  const speed = from + (to - from) * progress;
  const travel = distance(from, speed, localTime);
  const previous = loading ? 0 : landing ? jump.contactTravel : jump.loadTravel;
  const airborne = !loading && !landing;
  const running = landing ? landing.running : jump.running;
  return {
    ...pose, x: pose.x + pose.facing * (previous + travel), speed, velocity: speed * pose.facing,
    mode: 'jumping', walking: false, settled: false, runTransition: null,
    locomotion: running ? 'run' : 'walk',
    jumpPhase: loading ? 'load' : landing ? 'land' : 'air',
    jumpProgress: progress, jumpMoving: flightSpeed > 0,
    jumpContinuing: landing ? landing.speed > 0 : flightSpeed > 0,
    jumpLift: airborne ? 4 * progress * (1 - progress) * .418 * pose.height : 0,
    jumpLoadTravel: jump.loadTravel, jumpGroundShift: airborne ? 0 : travel,
    jumpGroundTravel: loading ? jump.loadTravel : landing ? landing.travel : 0,
  };
}
