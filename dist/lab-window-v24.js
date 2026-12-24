import {paintLayers} from './parallax-v20.js?v=21';

// The glazing on interior.png, in painting pixels. The gaps leave the
// desk, task lamp, posts, braces and the banister in front of the trees.
const panes=[
  [[4,306],[25,306],[24,387],[4,387]],
  [[4,404],[24,404],[12,531],[4,531]],
  [[201,306],[294,306],[294,387],[157,387]],
  [[147,403],[294,403],[294,515],[280,508],[269,509],[263,515],
    [234,522],[227,515],[213,530],[201,537],[201,575],[140,575]],
  [[246,525],[265,519],[256,532],[239,532]],
  [[275,517],[294,521],[294,531],[290,537],[290,609],[287,609],[287,532],[266,532]],
  [[314,306],[759,306],[759,387],[314,387]],
  [[314,403],[759,403],[759,609],[314,609],[314,549],[330,548],
    [341,544],[337,531],[324,519],[325,509],[320,503],[314,504]],
  [[780,307],[913,307],[900,388],[780,388]],
  [[780,405],[897,405],[860,609],[780,609]],
  [[1089,309],[1202,309],[1202,390],[1046,390],[1050,369]],
  [[1042,406],[1202,406],[1202,576],[1149,576],[1090,609],[1007,609]],
  [[1106,609],[1152,584],[1153,609]],
  [[1161,585],[1202,585],[1202,609],[1161,609]],
];

function traceGlass(ctx) {
  ctx.beginPath();
  for(const [first,...rest] of panes){
    ctx.moveTo(...first);
    for(const point of rest)ctx.lineTo(...point);
    ctx.closePath();
  }
}

const top=300, height=316, width=1250;
function surface(w){
  const sheet=document.createElement('canvas');
  sheet.width=w;
  sheet.height=height;
  return sheet.getContext('2d');
}

// Only horizontal movement is possible. Continue the foliage across
// the two narrow mullions and just under the edges of the concrete,
// using samples from this painting only. Never sample the metal or lamp.
function behindPosts(room){
  const ctx=surface(width);
  ctx.drawImage(room,0,-top);
  const texture=ctx.getImageData(0,0,width,height);
  const pixels=texture.data;
  const index=(x,y)=>4*((y-top)*width+x);
  function mix(x,y,l,r,t){
    const p=index(x,y),k=t*t*(3-2*t);
    for(let c=0;c<3;c++)pixels[p+c]=Math.round(pixels[l+c]*(1-k)+pixels[r+c]*k);
  }
  const source=pixels.slice();
  // Keep the entire visible painting, including the small openings in
  // the lamp arm. Only pixels that start behind architecture need repair.
  ctx.clearRect(0,0,width,height);
  ctx.translate(0,-top);
  traceGlass(ctx);
  ctx.fill();
  const aperture=ctx.getImageData(0,0,width,height).data;
  const clamp=t=>Math.max(0,Math.min(t,1));
  for(let y=top+3;y<=612;y++){
    function bridge(a,b,slope){
      // Follow the veins of the frond crossing the second post.
      const dy=x=>Math.max(y<397?307:406,Math.min(y<397?386:608,y+slope*x));
      const sample=(x,v,c)=>{
        const k=index(x,Math.floor(v))+c;
        return source[k]+(v%1)*(source[k+4*width]-source[k]);
      };
      for(let x=a+1;x<b;x++){
        const t=(x-a)/(b-a),p=index(x,y);
        for(let c=0;c<3;c++)
          pixels[p+c]=sample(a,dy(a-x),c)*(1-t)+sample(b,dy(b-x),c)*t;
      }
    }
    function extend(a,b,from,v=y){
      for(let x=a+1;x<b;x++)
        mix(x,y,index(a,y),index(from+x-a,v),clamp((x-a)/12));
    }
    extend(y<397?23:Math.floor(22-(y-404)*.092),100,515);
    if(y<506)bridge(293,314,y<397?-.35:.28);
    if(y>=391 && y<=402)continue;
    if(y>=503){
      // Soft understory behind the desk and task lamp.
      for(let x=196;x<343;x++){
        const sx=248+Math.floor((x-196)*.29),sy=438+Math.floor((y-503)*.61);
        const t=clamp((x-293)/47);
        mix(x,y,index(sx,sy),index(x+96,y),t);
      }
    }
    // The top and bottom edges differ slightly between panes.
    if(y===305 || y===306 || y>=403 && y<406){
      const v=y<397?307:406;
      for(let x=780;x<912;x++)mix(x,y,index(x,v),index(x,v),0);
    }
    const slope=clamp((y-413)/52)*clamp((594-y)/32);
    bridge(758,780,y<397 ? .87 : -.26-.57*slope);
    const edge=y<397?Math.floor(911-(y-306)*.16):Math.floor(894-(y-405)*.181);
    const bank=1018+Math.round(29*clamp((584-y)/180));
    extend(edge,1000,y<397?1100:bank,y<397?Math.max(y,310):Math.max(y,408));
    // No metal from the handrail can be carried into the return pane.
    if(y>571){
      for(let x=1086;x<=1165;x++){
        const rail=578+Math.max(0,1150-x)*.55;
        const t=clamp((y-rail+8)/8)*clamp((1165-x)/6);
        mix(x,y,index(x,y),index(x-67,y),t);
      }
      for(let x=1165;x<=1200;x++)
        mix(x,y,index(x,y),index(x,y-20),clamp((y-571)/6)*clamp((591-y)/7));
    }
    extend(1200,width,y<397?1103:1053,y<397?Math.max(y,310):Math.min(y,575));
  }
  for(let p=0;p<pixels.length;p+=4){
    if(!aperture[p+3])continue;
    const x=(p/4)%width, y=top+Math.floor(p/4/width);
    if((x>=292 && x<=316 && y<503) || (x>=757 && x<=782))continue;
    for(let c=0;c<3;c++)pixels[p+c]=source[p+c];
  }
  // Soften the joins concealed by the task lamp and metalwork. Diffuse
  // into the hidden margin and two pixels of antialiasing at its edge.
  const hidden=[];
  for(const [x0,x1,y0,y1] of [[191,349,492,580],[1080,1203,571,611]]){
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
      const p=index(x,y);
      // Exclude the antialiased edge of the painted metal as well.
      if(aperture[p+3]<255 || aperture[p-5]<255 || aperture[p+11]<255 ||
        aperture[p+3-width*8]<255 || aperture[p+3+width*8]<255)hidden.push(p);
    }
  }
  const stride=width*4;
  for(let n=0;n<30;n++)for(const p of hidden){
    for(let i=p;i<p+3;i++)
      pixels[i]=(pixels[i-4]+pixels[i+4]+pixels[i-stride]+pixels[i+stride])*.25;
  }
  return texture;
}

// Split at the soft edges of the palms. The camera travels west only.
// Near foliage always covers its own footprint on the more distant plane,
// so no second copy is revealed when the camera reverses.
export function createLabWindow(room){
  const texture=behindPosts(room);
  const layer=(x,end,tracking,edge)=>{
    const ctx=surface(end-x);
    if(edge){
      // Write the matte into this copy, never onto the live scene.
      const copy=ctx.createImageData(end-x,height);
      for(let i=0;i<height;i++){
        const at=edge(i+top)-x;
        const row=4*i*(end-x),start=4*(i*width+x);
        copy.data.set(texture.data.subarray(start,start+4*(end-x)),row);
        for(let j=Math.max(0,Math.floor(at-12));j<end-x;j++){
          const t=Math.max(0,Math.min(1,(at+12-j)/24));
          copy.data[row+j*4+3]=255*t*t*(3-2*t);
        }
      }
      ctx.putImageData(copy,0,0);
    }else ctx.putImageData(texture,-x,0);
    return {image:ctx.canvas,x,y:top,width:end-x,height,tracking};
  };
  return [
    layer(0,1000,.896),
    layer(0,696,.93,y=>645-0.18*(y-410)+14*Math.sin((y-438)/30)),
    layer(0,574,.96,y=>518-.25*(y-420)+9*Math.sin((y-363)/24)),
    layer(1000,width,.96),
  ];
}

export function paintLabWindow(ctx,layers,camera){
  if(camera>=0 || camera<=-1644)return;
  ctx.save();
  traceGlass(ctx);
  ctx.clip();
  paintLayers(ctx,layers,camera);
  ctx.restore();
}
