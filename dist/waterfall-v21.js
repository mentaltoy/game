// The lip and the foot are traced on the original valley, in painting pixels.
// u is the age of the water. As it accelerates, the same interval of time
// covers a longer and longer brush stroke down the face of the cliff.
const xAt = u => 1144 - 22*u + 5*(1-u)**12;
const yAt = u => 374 + 38*u + 212*u*u;

function stroke(ctx, u, span, offset, width, tilt) {
  const a=Math.max(0,u-span), b=Math.min(1,u+span*.48);
  const x=xAt(u)+offset, y=yAt(u);
  const tip=xAt(b)+offset+tilt, base=xAt(a)+offset-tilt;
  const h=yAt(b)-yAt(a);
  ctx.beginPath();
  ctx.moveTo(base,yAt(a));
  ctx.lineTo(x-width*.34,y-h*.25);
  ctx.lineTo(x-width*.27,y+h*.05);
  ctx.lineTo(tip,yAt(b));
  ctx.lineTo(x+width*.28,y+h*.09);
  ctx.lineTo(x+width*.46,y-h*.17);
  ctx.lineTo(x+width*.31,y-h*.13);
  ctx.lineTo(x+width*.4,y-h*.3);
  ctx.closePath();
  ctx.fill();
}

// Each stream sheds foam at a slightly different speed. A blue shadow and
// a bright crest travel together so the flow still reads at phone scale.
function stream(ctx,time,lane,count,speed,size) {
  const phase=time*speed+(lane+2)*.618034;
  for(let i=0;i<count;i++) {
    const u=(phase+i/count)%1;
    const fade=Math.min(1,u*5,(1-u)*5);
    const seed=i*7+lane*11;
    const span=.10+Math.abs(seed%5)*.012;
    const offset=lane*(3.25+u*1.5)+Math.sin(seed+u*6)*1.5;
    const width=size*(.81+Math.abs(seed%4)*.12);
    const tilt=Math.sin(seed*1.6)*2.1;
    ctx.globalAlpha=fade*.38;
    ctx.fillStyle='#2e6771';
    stroke(ctx,u,span,offset+1.6,width,tilt);
    ctx.globalAlpha=fade*(.33+.045*Math.abs(seed%4));
    ctx.fillStyle='#ecfff6';
    stroke(ctx,u,span*.9,offset-width*.19,width*.83,tilt*.3);
    ctx.globalAlpha=fade*.59;
    ctx.fillStyle='#fffde5';
    stroke(ctx,u,span*.54,offset-width*.32,width*.4,tilt);
  }
}

function spray(ctx,time) {
  ctx.fillStyle='#e3f6eb';
  for(let i=0;i<30;i++) {
    const u=(time*(.54+i%3*.037)+i*.38197)%1;
    const side=i%2 ? 1 : -1;
    const x=xAt(u)+side*(7+u*(8+i%6))+Math.sin(i+u*8);
    const y=yAt(u);
    ctx.globalAlpha=.6*Math.sin(u*Math.PI);
    ctx.beginPath();
    ctx.ellipse(x,y,.6+i%3*.22,1+u*(2+i%4),.09,0,Math.PI*2);
    ctx.fill();
  }
  // The pool is hidden behind the lower pane. Mist rises above its edge.
  for(let i=0;i<8;i++) {
    const u=(time*(.37+(i%3)*.035)+i*.38197)%1;
    const x=1122+(i%2 ? 1 : -1)*(i+u*(25+i*2));
    const y=626-u*(51+i*3);
    const radius=14+u*24;
    const haze=ctx.createRadialGradient(x,y,0,x,y,radius);
    haze.addColorStop(0,'#e1f4ec');
    haze.addColorStop(1,'rgba(225,244,236,0)');
    ctx.fillStyle=haze;
    ctx.globalAlpha=.34*Math.sin(u*Math.PI);
    ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
  }
}

export function drawWaterfall(ctx,time) {
  ctx.save();
  stream(ctx,time,-2,8,.54,7);
  stream(ctx,time,0,6,.58,10);
  stream(ctx,time,2,7,.51,7);
  spray(ctx,time);
  ctx.restore();
}
