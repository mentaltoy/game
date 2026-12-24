import {createLabWindow} from './lab-window-v24.js?v=24';
import {WING,followLab,clipDeck,paintShaft,plantReturn} from './wing-v23.js?v=24';
import {createFallRenderer} from './fall-renderer-v23.js?v=23';
import {createPreload} from './preload-v22.js?v=23';
import {createSlideRenderer} from './slide-renderer-v22.js?v=22';
import {prepareOffline} from './offline-v20.js?v=20';
import {createExploration,retryExploration,advanceExploration,getExplorationPose,requestJump,requestSlide,nearbyDoor,selectDoor} from './exploration-v19.js?v=23';
import {hitsDoor,paintDoorPrompt} from './door-prompt-v21.js?v=23';
import {createJumpRenderer} from './jump-renderer-v19.js?v=19';
import {createPassageRenderer,paintScene,paintShade} from './passage-renderer-v19.js?v=24';
import { createGroundLocomotion, updateGroundLocomotion, getGroundLocomotionPose } from './run-motion.js?v=16';
import { createSpriteRenderer } from './sprite-renderer.js?v=8';
import { attachScreenInput } from './screen-input.js?v=22';
import { createRoomMotion, updateRoomMotion, getRoomPose } from './room-motion.js?v=18';
import { drawForeground } from './room-layout.js?v=8';
import { createDescentRenderer } from './descent-renderer-v15.js?v=15';
import { createAscentRenderer } from './ascent-renderer-v14.js?v=18';
import { createStairRunRenderer } from './stair-run-renderer-v16.js?v=18';
import { createRunRenderer, chooseRunFrame, RUN_STRIDE_HEIGHT, RUN_PERIOD } from './run-renderer-v10.js?v=10';
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

const canvas = document.querySelector('#scene');
const ctx = canvas.getContext('2d', { alpha: false });
const stage = document.querySelector('#stage');
const loading = document.querySelector('#loading');
const notice = document.querySelector('#notice');
const leftButton = document.querySelector('#move-left');
const rightButton = document.querySelector('#move-right');
const fullscreenButton = document.querySelector('#fullscreen');
const walkButton = document.querySelector('#walk-mode');
const inputs = new Map();
const walkKeys = new Set();
let walkMode = false;
const studio = document.body.dataset.studio === 'true';
const options = new URLSearchParams(window.location.search);
const originalGlass = !studio && (!options.has('v') || options.get('v')==='24');
const wings = originalGlass || (!studio && options.get('v')==='23');
const currentVersion = wings || (!studio && options.get('v')==='22');
const failure = document.querySelector('#failure');
const retry = document.querySelector('#retry');
const manualDoors = currentVersion || (!studio && options.get('v')==='21');
const hasForest = manualDoors || (!studio && options.get('v')==='20');
const expanded = hasForest || (!studio && (options.get('v')==='19' || options.get('start')==='tunnel'));
const installed = !studio && (window.navigator?.standalone === true ||
  window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches);
if(installed)document.body.classList.add('game-app');
const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let journey, fallRenderer, slideRenderer, jumpRenderer, passageRenderer, paintings;
function currentPose() {
  if(journey)return getExplorationPose(journey);
  return studio ? getGroundLocomotionPose(motion) : getRoomPose(motion);
}
let world, motion, renderer, stairRenderer, stairRunRenderer, descentRenderer, runRenderer, pose, background;
let lastTime = 0, animation = 0, initialized = false;
let view = { scale: 1, x: 0, y: 0 };

function loadImage(path) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Impossibile caricare ${path}`));
    image.src = path;
  });
}

function resize() {
  const bounds = canvas.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(bounds.width * ratio));
  canvas.height = Math.max(1, Math.round(bounds.height * ratio));
  if (!world) return;
  // In landscape the installed game can use the decorative ceiling and
  // floor as overscan. Keep the route, lamps and foreground within view.
  const immersive=installed && canvas.width>canvas.height;
  const scale = Math.min(canvas.width / world.width, canvas.height / (world.height * (immersive ? .79 : 1)));
  const extraY = canvas.height - world.height * scale;
  view = {scale, x:(canvas.width-world.width*scale)/2, y:extraY*(extraY<0 ? .62 : .5)};
  render();
}

function drawFootShadow(foot) {
  const radius = pose.height * .085;
  ctx.save();
  ctx.translate(foot.x, foot.y + .6);
  ctx.scale(1, .13);
  const shade = ctx.createRadialGradient(0, 0, 1, 0, 0, radius);
  shade.addColorStop(0, `rgba(15,19,16,${.24 * (foot.contact ?? 1)})`);
  shade.addColorStop(1, 'rgba(15,19,16,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  ctx.restore();
}

function render() {
  if (!initialized) return;
  pose = currentPose();
  const paintPose = !pose.fallPhase && !studio && stairRenderer.prepareGroundPose
    ? stairRenderer.prepareGroundPose(pose,{isAirborne:pose.jumpPhase==='air' || pose.locomotion==='run' && !pose.runTransition && !!chooseRunFrame(pose)?.flight}) : pose;
  const actor = pose.fallPhase ? fallRenderer : pose.slidePhase ? slideRenderer : pose.jumpPhase ? jumpRenderer : pose.passage && !pose.turn ? passageRenderer
    : pose.surface === 'stairs' ? (pose.stairRunning || pose.stairRunHold || pose.stairRunGather ? stairRunRenderer : stairRenderer)
    : pose.locomotion === 'run' || pose.runTransition ? runRenderer : renderer;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#101615'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
  ctx.save();
  ctx.beginPath(); ctx.rect(0,0,world.width,world.height); ctx.clip();
  if(journey)ctx.translate(-journey.camera,0);
  if (studio) {
    ctx.fillStyle = '#cbc9bf'; ctx.fillRect(0, 0, world.width, world.height);
    ctx.fillStyle = '#c4c3b9'; ctx.fillRect(0, world.floor, world.width, world.height - world.floor);
    ctx.strokeStyle = '#aaa99f'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, world.floor); ctx.lineTo(world.width, world.floor); ctx.stroke();
  } else if(journey) paintScene(ctx,journey,paintings,animate);
  else ctx.drawImage(background, 0, 0, world.width, world.height);
  ctx.save();
  const tunnel=pose.surface==='tunnel';
  const floor=tunnel ? pose.floor : world.floor;
  const west=wings && !tunnel && journey.camera<0;
  if(west)clipDeck(ctx,WING,floor,false);
  ctx.save();
  ctx.beginPath(); ctx.rect(journey?.camera??0, floor, world.width, world.height * (tunnel ? .864 : .914) - floor); ctx.clip();
  if (!pose.fallPhase && !studio && (pose.surface === 'lower' || tunnel)) actor.draw(ctx, paintPose, { alpha: tunnel ? .16 : .085, reflection: true });
  ctx.restore();
  for (const footprint of actor.getFootprints(paintPose)) drawFootShadow(footprint);
  ctx.restore();
  if(pose.fallPhase) {
    ctx.save();
    clipDeck(ctx,WING,pose.floor,true);
    actor.draw(ctx,paintPose);
    ctx.restore();
  } else actor.draw(ctx, paintPose);
  if(west && journey.camera<WING.right)paintShaft(ctx,WING);
  if (!studio && !tunnel) {
    drawForeground(ctx, background, world);
    if(west)plantReturn(ctx,paintings.plant,journey,animate);
  } else if(tunnel && wings){
    plantReturn(ctx,paintings.plant,journey,animate);
  }
  if(journey?.manualDoors) {
    const door=nearbyDoor(journey,pose);
    canvas.dataset.doorAvailable=String(!!door);
    if(door)paintDoorPrompt(ctx,door,journey.scale,animate?journey.marker:1);
  }
  ctx.restore();
  if(journey) {
    paintShade(ctx,journey);
    const area=tunnel ? (wings && pose.x>2061*journey.scale?'radio':'tunnel') : (pose.x<0?'chemistry':'lab');
    if(canvas.dataset.area!==area){
      const titles={lab:'Interno · 01',tunnel:'Galleria · 02',radio:'Sala radio · 03',chemistry:'Laboratorio · 04'};
      document.querySelector('.scene-name').textContent=titles[area];
      canvas.dataset.area=area;
      canvas.dataset.scene=journey.scene;
    }
    if(wings)canvas.dataset.fall=pose.fallPhase??'';
    canvas.dataset.door=journey.door.toFixed(3);
    canvas.dataset.camera=journey.camera.toFixed(2);
    canvas.dataset.slide=pose.slidePhase??'';
    canvas.dataset.jump=pose.jumpPhase??'';
    canvas.dataset.lift=(pose.jumpLift??0).toFixed(2);
    canvas.dataset.passage=pose.passage??'';
  }
  canvas.dataset.position = pose.x.toFixed(2);
  canvas.dataset.motion = journey?.failed ? 'failed' : pose.fallPhase ? 'falling' : pose.passage ? 'crossing' : pose.slidePhase ? 'sliding' : pose.jumpPhase ? 'jumping' : pose.turn ? 'turning' : pose.settled ? 'idle' : pose.locomotion === 'run' ? 'running' : 'walking';
  canvas.dataset.turnProgress = pose.turn ? pose.turn.progress.toFixed(3) : '';
  canvas.dataset.facing = pose.facing === 1 ? 'right' : 'left';
  canvas.dataset.revision = originalGlass?'24':wings?'23':currentVersion?'22':manualDoors?'21':hasForest?'20':expanded?'19':'18';
  canvas.dataset.stairRunning = String(!!pose.stairRunning);
  canvas.dataset.descentProgress = Number.isFinite(pose.descentProgress)?pose.descentProgress.toFixed(4):'';
  canvas.dataset.stairMode = pose.surface==='stairs'?pose.mode:'';
  canvas.dataset.ascentProgress = Number.isFinite(pose.ascentProgress)?pose.ascentProgress.toFixed(4):'';
  canvas.dataset.stairIndex = Number.isFinite(pose.index)?String(pose.index):'';
  canvas.dataset.locomotion = pose.locomotion ?? 'walk';
  canvas.dataset.requestedGait = walkMode || walkKeys.size ? 'walk' : 'run';
  canvas.dataset.surface = pose.surface ?? 'studio';
  canvas.dataset.floor = pose.floor.toFixed(2);
  canvas.dataset.face = 'face-calibrated-v8';
  canvas.dataset.hair = renderer.source.hair;
  canvas.dataset.head = renderer.source.head;
  canvas.dataset.device = actor.source.device ?? renderer.source.device;
  canvas.dataset.artwork = pose.passage && pose.turn ? 'turn-painted-v4'
    : pose.fallPhase || pose.slidePhase || pose.jumpPhase || pose.passage || pose.surface === 'stairs'
    ? actor.getArtwork(paintPose) : pose.locomotion === 'run' || pose.runTransition ? 'run-painted-v10' : 'walk-approved-v4';
  const source = canvas.dataset.artwork.startsWith('stair-descent-') ? descentRenderer.source : actor.source;
  canvas.dataset.grade = source.grading ?? renderer.source.grade;
  canvas.dataset.renderer = source.renderer;
  canvas.dataset.frames = source.frameCount ?? renderer.source.walkFrames.length;
  canvas.dataset.phase = (pose.locomotion === 'run' ? pose.runPhase : pose.walkPhase).toFixed(4);
  canvas.dataset.walkWeight = pose.walkWeight.toFixed(4);
}

function inputDirection() {
  let sum = 0;
  for (const direction of inputs.values()) sum += direction;
  return clamp(sum, -1, 1);
}
function updateButtons() {
  const values = [...inputs.values()];
  leftButton.classList.toggle('is-active', values.includes(-1));
  rightButton.classList.toggle('is-active', values.includes(1));
}
function setInput(token, direction) {
  if(journey?.fall && direction)return;
  if (direction) inputs.set(token, direction); else inputs.delete(token);
  updateButtons();
}
function updateWalkButton() {
  const walking = walkMode || walkKeys.size > 0;
  walkButton?.setAttribute('aria-pressed', String(walking));
  if (walkButton) walkButton.title = walkMode ? 'Torna alla corsa' : 'Attiva la camminata';
  const hint = document.querySelector('#hint');
  if (hint?.firstChild) hint.firstChild.textContent = `Tieni premuto a sinistra o a destra per ${walking ? 'camminare' : 'correre'}`;
}
function clearInputs() { if(journey)journey.buffer=null; inputs.clear(); walkKeys.clear(); updateButtons(); updateWalkButton(); }
walkButton?.addEventListener('click', () => {
  if(journey?.fall)return;
  walkMode = !walkMode;
  updateWalkButton();
  render();
});
function jump(direction) {
  if(journey)requestJump(journey,direction,!walkMode && walkKeys.size===0);
}
function slide(direction) {
  if(journey)requestSlide(journey,direction,!walkMode && walkKeys.size===0);
}
function interact(x,y) {
  const door=journey && nearbyDoor(journey);
  if(!door || !hitsDoor(door,journey,view,canvas,x,y))return false;
  return selectDoor(journey,door);
}
const bindSurface=()=>attachScreenInput({ twoHands:manualDoors, onInteract:manualDoors ? interact : null, onSlide:currentVersion ? slide : null,
  element: document.querySelector('#experience'), onDirection: direction => setInput('screen-hold', direction),
  onJump:expanded ? jump : null });

let detachSurface=bindSurface();
function restart() {
  if(!journey?.failed || !retryExploration(journey))return;
  clearInputs();
  followLab(journey,currentPose(),0,true);
  lastTime=0;
  render();
  failure.close();
  detachSurface=bindSurface();
  canvas.focus?.({preventScroll:true});
  if(!document.hidden)animation=requestAnimationFrame(tick);
}
retry?.addEventListener('click',restart);
failure?.addEventListener('cancel',event=>event.preventDefault());

let lastAmbient=0;
function tick(time) {
  const dt = lastTime ? Math.min((time - lastTime) / 1000, .05) : 0;
  lastTime = time;
  if(journey?.failed)return;
  const wasSettled = pose?.settled;
  const falling=journey?.fall;
  const previousFacing = pose?.facing;
  const previousDoor=journey?.door, previousCamera=journey?.camera, previousMarker=journey?.marker;
  if(journey)advanceExploration(journey,inputDirection(),dt,{running:!walkMode && walkKeys.size===0});
  else if (studio) updateGroundLocomotion(motion, inputDirection(), dt, { running: !walkMode && walkKeys.size === 0 });
  else updateRoomMotion(motion, inputDirection(), dt, { running: !walkMode && walkKeys.size === 0 });
  pose = currentPose();
  if(wings && journey.room)followLab(journey,pose,dt);
  if(journey?.fall && !falling){
    detachSurface();
    clearInputs();
  }
  if (!pose.settled || !wasSettled || pose.facing !== previousFacing || previousDoor!==journey?.door
      || previousMarker!==journey?.marker || previousCamera!==journey?.camera || (animate && (journey?.scene==='tunnel' || wings && journey.camera<0) && time-lastAmbient>=1000/24)) {
    render();
    lastAmbient=time;
  }
  if(journey?.failed){
    failure.showModal();
    return;
  }
  animation = requestAnimationFrame(tick);
}

for (const [button, direction] of [[leftButton, -1], [rightButton, 1]]) {
  button.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    setInput(`pointer-${event.pointerId}`, direction);
  });
  const release = event => setInput(`pointer-${event.pointerId}`, 0);
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
  button.addEventListener('contextmenu', event => event.preventDefault());
  button.addEventListener('keydown', event => {
    if (![' ', 'Enter'].includes(event.key)) return;
    event.preventDefault(); setInput(`button-${direction}`, direction);
  });
  button.addEventListener('keyup', event => {
    if (![' ', 'Enter'].includes(event.key)) return;
    event.preventDefault(); setInput(`button-${direction}`, 0);
  });
  button.addEventListener('blur', () => setInput(`button-${direction}`, 0));
  // Assistive technology can activate a button without a pointer sequence.
  button.addEventListener('click', event => {
    if (event.detail !== 0) return;
    const token = `assist-${direction}`;
    setInput(token, direction); setTimeout(() => setInput(token, 0), 400);
  });
}

const keyDirections = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
window.addEventListener('keydown', event => {
  if(journey?.fall){
    if(['Enter','Space'].includes(event.code)){
      event.preventDefault();
      if(!event.repeat && journey.failed)restart();
    }
    return;
  }
  if(wings && event.repeat && (keyDirections[event.code] || event.code.startsWith('Shift')))return;
  if(currentVersion && ['ArrowDown','KeyS'].includes(event.code) && !event.altKey && !event.metaKey && !event.ctrlKey) {
    event.preventDefault();
    if(!event.repeat)slide(inputDirection());
    return;
  }
  if(manualDoors && journey && ['Enter','KeyE'].includes(event.code) &&
      !event.altKey && !event.metaKey && !event.ctrlKey && !event.target.closest?.('button')) {
    if(!event.repeat && selectDoor(journey,nearbyDoor(journey)))event.preventDefault();
    return;
  }
  if(expanded && ['Space','ArrowUp','KeyW'].includes(event.code) && !event.altKey && !event.metaKey && !event.ctrlKey) {
    if(event.code==='Space' && event.target.closest?.('button') && event.target.matches(':focus-visible'))return;
    event.preventDefault();
    if(!event.repeat)jump(inputDirection());
    return;
  }
  if (['ShiftLeft', 'ShiftRight'].includes(event.code)) {
    walkKeys.add(event.code); updateWalkButton(); return;
  }
  const direction = keyDirections[event.code];
  if (!direction || event.metaKey || event.ctrlKey || event.altKey) return;
  event.preventDefault(); setInput(event.code, direction);
});
window.addEventListener('keyup', event => {
  if (walkKeys.delete(event.code)) { updateWalkButton(); return; }
  if (!keyDirections[event.code]) return;
  event.preventDefault(); setInput(event.code, 0);
});
window.addEventListener('blur', clearInputs);
document.addEventListener('visibilitychange', () => {
  clearInputs(); cancelAnimationFrame(animation); lastTime = 0;
  if (canvas.dataset.ready==='true' && !document.hidden) animation = requestAnimationFrame(tick);
});

fullscreenButton.addEventListener('click', async () => {
  clearInputs();
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.querySelector('#experience').requestFullscreen) {
      await document.querySelector('#experience').requestFullscreen();
    } else {
      document.body.classList.toggle('is-fullscreen');
      notice.textContent = document.body.classList.contains('is-fullscreen') ? 'Ruota il telefono in orizzontale per ampliare la scena.' : '';
    }
  } catch {
    document.body.classList.toggle('is-fullscreen');
  }
  const expanded = !!document.fullscreenElement || document.body.classList.contains('is-fullscreen');
  fullscreenButton.setAttribute('aria-label', expanded ? 'Esci da schermo intero' : 'Schermo intero');
  resize();
});
document.addEventListener('fullscreenchange', () => {
  const active = !!document.fullscreenElement;
  fullscreenButton.setAttribute('aria-label', active ? 'Esci da schermo intero' : 'Schermo intero');
  resize();
});
new ResizeObserver(resize).observe(stage);
window.visualViewport?.addEventListener('resize', resize);

try {
  const doubleAscent = !studio && (options.get('passo') === '2' || (expanded && options.get('passo')!=='1'));
  if(expanded) {
    const touchHint=currentVersion?' · Scorri in basso per scivolare · Secondo dito per saltare · Tocca la porta per entrare'
      : manualDoors?' · Secondo dito per saltare · Tocca la porta per entrare':' · Scorri in alto per saltare';
    const keyboardHint=' · ← / → · Maiusc per camminare · Spazio per saltare'+
      (currentVersion?' · ↓ per scivolare':'')+(manualDoors?' · Invio per entrare':'');
    canvas.setAttribute('aria-label',canvas.getAttribute('aria-label')+' Per saltare scorri verso l’alto oppure premi Spazio.'+
      (currentVersion?' Per scivolare scorri in basso o premi la freccia giù.':'')+
      (manualDoors?' Puoi saltare anche toccando con un secondo dito. Vicino a una porta toccala o premi Invio per entrare.':''));
    document.querySelector('.keyboard-hint').textContent=keyboardHint;
    if(window.matchMedia('(pointer: coarse)').matches)document.querySelector('#hint').append(touchHint);
  }
  if(originalGlass)await prepareOffline();
  const baseImages=[
      'interior', 'walk-approved-v4', 'turn-painted-v4', 'walk-bridges-v4', 'walk-completion-v4',
      'walk-bridges-v5-arms', 'walk-completion-v5-arms', 'walk-start-v5-arms', 'device-hidden-v6',
      'run-painted-v10', 'run-device-hidden-v10', 'run-transitions-v9', 'run-transitions-device-hidden-v9',
      'stair-up-v14', 'stair-transitions-v14', 'stair-down-v15', 'stair-links-v15',
      'stair-run-up-v17','stair-run-down-v16','stair-run-stop-v17',
      ...(doubleAscent ? ['stair-flight-v18'] : []),
  ].map(name=>'assets/'+name+'.png');
  const tables=['stair-up-v14','stair-transitions-v14','stair-down-v15','stair-run-v17'].map(name=>'assets/'+name+'.json');
  const extras=expanded ? ['tunnel-v19','threshold-v19','jump-v19',...(currentVersion?['slide-v22']:[]),
      ...(wings?['chemistry-v23','radio-v23','fall-v23','plant-v23']:[])]
      .map(name=>'assets/'+name+'.png') : [];
  const layers=hasForest ? ['valley','canopy','fronds'].map(name=>'assets/'+name+'-v20.webp') : [];
  // Relative preparation costs observed on mobile WebKit and Chromium.
  const work={walk:6,run:4,jump:expanded?1:0,slide:currentVersion?1:0,
    down:studio?0:1,up:studio?0:5,stairRun:studio?0:1};
  const preload=createPreload(loading,[...baseImages,...tables,...extras,...layers],
    Object.values(work).reduce((sum,n)=>sum+n,0));
  const loadImages=paths=>Promise.all(paths.map(async path=>{
    const image=await loadImage(path);
    preload.loaded(path);
    return image;
  }));
  const [images,ascentFrames,transitionFrames,downFrames,stairRunFrames,extra,forest] = await Promise.all([
    loadImages(baseImages),
    ...tables.map(async path=>{
      const response=await fetch(path);
      if(!response.ok)throw new Error('Pose delle scale non disponibili');
      const data=await response.json();
      preload.loaded(path);
      return data;
    }),
    loadImages(extras), hasForest ? loadImages(layers) : null,
  ]);
  const [room,walkImage,turnImage,bridgeImage,extraImage,armBridgeImage,armExtraImage,armStartImage,
    devicePatchAtlas,runImage,runPatch,transitionImage,transitionDevicePatchAtlas,
    atlas,transitionAtlas,downAtlas,downLinks,runUp,runDown,runStop,runFlight] = images;
  await preload.prepared();
  background = room;
  renderer = createSpriteRenderer({ walkImage,turnImage,bridgeImage,extraImage,armBridgeImage,armExtraImage,
    armStartImage,devicePatchAtlas,extraColumns:2,extraRows:2,extraTimes:[.365,.865,null],extraSettleCell:3 });
  await preload.prepared(work.walk);
  runRenderer = createRunRenderer({ runImage,devicePatchAtlas:runPatch,transitionImage,transitionDevicePatchAtlas,groundRenderer:renderer });
  await preload.prepared(work.run);
  world = { width: background.width, height: background.height, floor: background.height * .836, characterHeight: background.height * (studio ? .55 : .278) };
  const runStride = world.characterHeight * RUN_STRIDE_HEIGHT;
  const runSpeed = runStride / RUN_PERIOD;
  const onLanding = options.get('start') === 'scala';
  const atGap=wings && options.get('start')==='lab';
  const roomOptions={ world, x:atGap?WING.right+400:world.width*(onLanding ? .715 : .354), facing:onLanding||atGap?-1:1,
    height:world.characterHeight, speed:160, runStride, runSpeed, supportLockedAscent:true, supportLockedDescent:true, runStairs:true, doubleAscent };
  if(expanded) {
    paintings={lab:room,tunnel:extra[0],forest,flow:manualDoors,chemistry:extra[4],radio:extra[5],plant:extra[7]};
    if(originalGlass && animate)paintings.windowLayers=createLabWindow(room);
    paintings.legacyGlass=wings && !originalGlass;
    passageRenderer=createPassageRenderer(extra[1]);
    jumpRenderer=createJumpRenderer({atlas:extra[2],devicePatchAtlas:runPatch});
    await preload.prepared(work.jump);
    if(currentVersion) {
      slideRenderer=createSlideRenderer({atlas:extra[3],devicePatchAtlas:runPatch,jumpRenderer});
      if(wings) {
        fallRenderer=createFallRenderer({atlas:extra[6],devicePatchAtlas:runPatch,wing:WING});
        canvas.dataset.gapLeft=String(WING.left);
        canvas.dataset.gapRight=String(WING.right);
      }
      await preload.prepared(work.slide);
    }
    journey=createExploration(roomOptions,{start:options.get('start'),manualDoors,wing:wings?WING:null});
    if(atGap)followLab(journey,currentPose(),0,true);
  }
  motion = studio
    ? createGroundLocomotion({ x: world.width * .5, min: world.width * .174, max: world.width * .826, height: world.characterHeight, floor: world.floor, speed: 250, runStride, runSpeed })
    : journey?.room ?? createRoomMotion(roomOptions);
  if (!studio) {
    descentRenderer=createDescentRenderer({atlas:downAtlas,links:downLinks,frames:downFrames,groundRenderer:renderer,nodes:motion.nodes});
    await preload.prepared(work.down);
    stairRenderer=createAscentRenderer({atlas,frames:ascentFrames,transitionAtlas,transitionFrames,groundRenderer:renderer,
      legacyRenderer:descentRenderer,nodes:motion.nodes});
    await preload.prepared(work.up);
    stairRunRenderer=createStairRunRenderer({runUp,runDown,runStop,runFlight,runRenderer,
      frames:stairRunFrames,nodes:motion.nodes});
    await preload.prepared(work.stairRun);
  }
  pose = currentPose();
  initialized = true;
  resize();
  await preload.finish();
  canvas.dataset.ready = 'true';
  if(!document.hidden)animation = requestAnimationFrame(tick);
} catch (error) {
  loading.setAttribute('role','alert');
  loading.textContent = 'La scena non è stata caricata. Ricarica la pagina per riprovare.';
  leftButton.disabled = rightButton.disabled = true;
  console.error(error);
}
