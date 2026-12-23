import test from 'node:test';
import assert from 'node:assert/strict';
import { createGroundLocomotion, updateGroundLocomotion, getGroundLocomotionPose } from '../dist/run-motion.js';
import { createRoomMotion, updateRoomMotion, getRoomPose } from '../dist/room-motion.js';
import { chooseRunFrame } from '../dist/run-renderer-v10.js';
import { startJump, updateJump, getJumpPose } from '../dist/jump-motion-v19.js';

const world = { width: 1644, height: 957, characterHeight: 266 };
const flat = (options = {}) => createGroundLocomotion({
  x: 700, min: 90, max: 1554, floor: 800, height: world.characterHeight, runSpeed: 365.75, ...options,
});
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' vs ' + b);
const rates = [30, 60, 120];

function play(ground, jump, direction, running, hz = 60) {
  const poses = [getJumpPose(jump, ground)];
  for (let frame = 1; frame <= hz; frame++) {
    const done = updateJump(jump, ground, direction, 1 / hz, { running });
    const p = getJumpPose(jump, ground);
    poses.push(p);
    if (done) {
      close(frame / hz - jump.remainder, .87);
      close(getGroundLocomotionPose(ground).x, p.x);
      close(getGroundLocomotionPose(ground).velocity, p.velocity);
      return poses;
    }
    assert.ok(!p.settled && !p.turn);
  }
  assert.fail('Jump did not finish.');
}

test('a standing jump follows a symmetric, scaled arc and returns to the same sole', () => {
  for (const height of [133, 266]) {
    const ground = flat({ height });
    const initial = getGroundLocomotionPose(ground);
    const jump = startJump(ground, 0);
    const poses = play(ground, jump, 0, true, 100);
    for (const p of poses) {
      assert.equal(p.x, initial.x);
      assert.equal(p.floor, initial.floor);
      assert.equal(p.jumpMoving, false);
      assert.ok(p.jumpProgress >= 0 && p.jumpProgress <= 1);
      if (p.jumpPhase !== 'air') assert.equal(p.jumpLift, 0);
    }
    close(poses[42].jumpLift, .418 * height);
    for (let i = 12; i <= 42; i++) {
      close(poses[i].jumpLift, poses[84 - i].jumpLift);
      assert.ok(poses[i].jumpLift > poses[i - 1].jumpLift);
    }
    assert.deepEqual(getGroundLocomotionPose(ground), initial);
  }
});

test('a held jump carries through to the matching running or walking contact at 30/60/120 Hz', () => {
  for (const facing of [-1, 1]) for (const running of [true, false]) for (const hz of rates) {
    const ground = flat({ facing });
    for (let i = 0; i < hz / 2; i++) updateGroundLocomotion(ground, facing, 1 / hz, { running });
    const start = getGroundLocomotionPose(ground);
    const jump = startJump(ground, facing, { running });
    const poses = play(ground, jump, facing, running, hz);
    for (const p of poses) {
      close(p.velocity, start.velocity);
      if (p.jumpPhase === 'air') continue;
      const offset = p.jumpPhase === 'load' ? 0 : .73 * start.velocity;
      close(p.x - facing * p.jumpGroundShift, start.x + offset);
      assert.ok(p.jumpGroundShift <= p.jumpGroundTravel + 1e-7);
    }
    const exit = getGroundLocomotionPose(ground);
    assert.equal(exit.locomotion, running ? 'run' : 'walk');
    assert.equal(exit.walkWeight, 1);
    assert.equal(exit.runTransition, null);
    if (running) assert.equal(chooseRunFrame(exit).id, 'run10-11');
    else close(exit.walkPhase, .69625);
    updateGroundLocomotion(ground, facing, jump.remainder, { running });
    const elapsed = (poses.length - 1) / hz;
    close(getGroundLocomotionPose(ground).x, start.x + elapsed * start.velocity);
  }
});

test('a short swipe and an opposite command preserve the launch until ground contact', () => {
  for (const input of [0, -1]) for (const hz of rates) {
    const ground = flat();
    const jump = startJump(ground, 1, { running: true });
    const poses = play(ground, jump, input, true, hz);
    for (const [i, p] of poses.entries()) {
      assert.equal(p.facing, 1);
      if (i) assert.ok(p.x >= poses[i - 1].x);
      if (p.jumpPhase === 'air') close(p.speed, ground.runSpeed);
      if (p.jumpPhase === 'land') assert.equal(p.jumpContinuing, false);
    }
    assert.equal(getGroundLocomotionPose(ground).settled, true);
    close(getGroundLocomotionPose(ground).x, 700 + (.055 + .62 + .07) * ground.runSpeed);
    updateGroundLocomotion(ground, input, 1 / hz);
    assert.equal(!!getGroundLocomotionPose(ground).turn, input === -1);
  }
});

test('jumps respect both stair boundaries and can continue onto the staircase', () => {
  for (const facing of [-1, 1]) for (const hz of rates) {
    const room = createRoomMotion({ world, x: facing === 1 ? 820 : 1160, facing,
      runStairs: true, doubleAscent: true, supportLockedAscent: true, supportLockedDescent: true });
    const jump = startJump(room.ground, facing, { running: true });
    const poses = play(room.ground, jump, facing, true, hz);
    const node = facing === 1 ? room.nodes[0] : room.nodes.at(-1);
    for (const p of poses) {
      assert.ok((node.x - p.x) * facing > 0);
      assert.equal(p.floor, node.y);
    }
    for (let i = 0; i < hz && room.surface !== 'stairs'; i++)
      updateRoomMotion(room, facing, 1 / hz, { running: true });
    assert.equal(room.surface, 'stairs');
    assert.equal(startJump(room.ground, facing), null);
    assert.equal(getRoomPose(room).stairRunning, true);
    for (let i = 0; i < 2 * hz && room.surface === 'stairs'; i++)
      updateRoomMotion(room, facing, 1 / hz, { running: true });
    assert.equal(room.surface, facing === 1 ? 'upper' : 'lower');
  }
});

test('turns keep their own poses, and a narrower jump area leaves the real bounds intact', () => {
  const ground = flat();
  assert.equal(startJump(ground, -1), null);
  assert.equal(startJump(ground, 1, { max: 650 }), null);
  const jump = startJump(ground, 1, { max: 780, running: false });
  const initial = getJumpPose(jump, ground);
  updateJump(jump, ground, 1, NaN);
  assert.deepEqual(getJumpPose(jump, ground), initial);
  const poses = play(ground, jump, 1, true);
  assert.ok(poses.every(p => p.x >= 700 && p.x <= 780));
  assert.equal(ground.ground.max, 1554);
  const turning = flat();
  updateGroundLocomotion(turning, -1, .05);
  assert.ok(getGroundLocomotionPose(turning).turn);
  assert.equal(startJump(turning, 1), null);
});
