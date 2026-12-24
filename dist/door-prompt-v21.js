import {ease} from './exploration-v19.js?v=23';

// The tip sits just above the lintel. Coordinates are in world pixels
// so both rooms share the same small amber signal at the same scale.
const top=-60, tip=-38;
export function paintDoorPrompt(ctx,door,scale,progress) {
  const t=ease(progress);
  if(!t)return;
  ctx.save();
  ctx.translate((door.x+door.w/2)*scale,door.y*scale-8*(1-t));
  ctx.globalAlpha=t;
  ctx.lineJoin='round';
  ctx.beginPath();
  ctx.moveTo(-17,top);
  ctx.lineTo(17,top);
  ctx.lineTo(0,tip);
  ctx.closePath();
  ctx.strokeStyle='rgba(29,22,12,.85)';
  ctx.lineWidth=6;
  ctx.stroke();
  const gold=ctx.createLinearGradient(0,top,0,tip);
  gold.addColorStop(0,'#fff6c8');
  gold.addColorStop(1,'#ffb03d');
  ctx.fillStyle=gold;
  ctx.shadowColor='#ffad39';
  ctx.shadowBlur=8;
  ctx.fill();
  ctx.restore();
}

// Invert the actual canvas transform, including Home Screen overscan,
// the moving camera and any CSS/device pixel ratio. The hit area covers
// both the marker and the door and stays usable in portrait.
export function hitsDoor(door,state,view,canvas,clientX,clientY) {
  const bounds=canvas.getBoundingClientRect();
  const sx=canvas.width/(bounds.width*view.scale);
  const sy=canvas.height/(bounds.height*view.scale);
  const x=(clientX-bounds.left)*sx-view.x/view.scale+state.camera;
  const y=(clientY-bounds.top)*sy-view.y/view.scale;
  const dx=x-(door.x+door.w/2)*state.scale;
  const dy=y-door.y*state.scale;
  return Math.abs(dx)<=Math.max(door.w*state.scale/2+8,22*sx)
    && dy>=top-12-8*sy && dy<=door.h*state.scale+6*sy;
}
