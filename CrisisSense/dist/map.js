// A small orthographic 3D renderer for a fictional riverfront. Each building is
// a solid with an x/y footprint and a height. No location service is involved.
import {areas, symbols} from './scenario.js';
import {icon} from './icons.js';

export const mapBase = '<canvas id="city" aria-hidden="true"></canvas><canvas id="traffic" aria-hidden="true"></canvas><div id="markers"></div>';
export function mapMarkup(items,escape) {
  const used = new Map();
  return items.map(i=>{
    const n=used.get(i.area)||0;
    used.set(i.area,n+1);
    const [x,y]=areas[i.area];
    const dx=n?Math.cos((n-1)*2.4)*Math.sqrt(n)*72:0;
    const dy=n?Math.sin((n-1)*2.4)*Math.sqrt(n)*60+43:0;
    const name=escape(i.title+' · '+i.priority+' · '+i.area);
    return `<button class="marker ${i.priority}" data-case="${i.id}" data-x="${x+dx}" data-y="${y+dy}" title="${name}" aria-label="${name}">${icon(symbols[i.type],18)}<span aria-hidden="true"></span></button>`;
  }).join('');
}

const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const river=y=>742-.48*y+34*Math.sin(y/89);
const districtNames=[
  ['Brajalalchak',159,130],['Durgachak',524,183],
  ['Basudevpur',120,269],['Haldia',275,236],['Township',398,321],['Dock complex',534,347]
];

// Precompute the same city on every device. Blocks line up with the road grid.
function buildCity() {
  let seed=73621;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const towers=[],roads=[],boats=[],trees=[];
  for(let x=-480;x<1350;x+=56) {
    for(let y=-660;y<1080;y+=52) {
      if(Math.abs(x+28-river(y+26))<105)continue;
      const park=rand()<.105;
      const dense=Math.exp(-(((x-310)/128)**2+((y-159)/112)**2));
      const cols=rand()>.67?3:2,rows=rand()>.65?3:2;
      for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
        const cx=x+6+(i+.5)*44/cols,cy=y+6+(j+.5)*40/rows;
        if(park){trees.push([cx,cy,rand()*3+4]);continue;}
        if(rand()<.13)continue;
        const w=(.69+.25*rand())*44/cols,d=(.68+.23*rand())*40/rows;
        const h=4+rand()**2*22+dense*(12+rand()**2*105);
        towers.push({x:cx,y:cy,w,d,h,t:rand(),light:rand(),antenna:h>53&&rand()>.42});
      }
    }
  }
  for(let x=-448;x<=1288;x+=56)roads.push([x,-720,x,1080,x%168===0]);
  for(let y=-676;y<=1040;y+=52)roads.push([-490,y,1360,y,y%156===0]);
  for(let i=0;i<23;i++){
    const y=-510+i*61;
    boats.push([river(y)+(rand()-.5)*100,y,rand()*13+10]);
  }
  return {towers,roads,trees,boats};
}
const world=buildCity();
export function camera(width,height,view) {
  const s=Math.sin(view.yaw),c=Math.cos(view.yaw);
  const scale=Math.min(width/778,height/420)*view.zoom;
  const lift=Math.cos(view.tilt),depth=Math.sin(view.tilt);
  const centerX=width*.5+view.panX,centerY=height*.535+view.panY;
  function project(x,y,z=0){
    x-=382;y-=210;
    return [centerX+scale*(x*c-y*s),centerY+scale*((x*s+y*c)*depth-z*lift)];
  }
  return {project,scale,s,c,depth,lift};
}

function prepare(canvas,width,height){
  const ratio=Math.min(window.devicePixelRatio||1.0,2);
  const w=Math.round(width*ratio), h=Math.round(height*ratio);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  const ctx=canvas.getContext('2d');
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.clearRect(0,0,width,height);
  return ctx;
}

function paintCity(ctx,width,height,cam,fast){
  const {project:P,scale,s,c,depth,lift}=cam;
  function path(points){
    ctx.beginPath();
    for(let i=0;i<points.length;i++){
      const p=points[i];
      if(!i)ctx.moveTo(p[0],p[1]);else ctx.lineTo(p[0],p[1]);
    }
  }
  function polygon(points,fill,stroke,lineWidth=.6){
    path(points);ctx.closePath();ctx.fillStyle=fill;ctx.fill();
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lineWidth;ctx.stroke();}
  }
  function line(a,b,color,w=1){
    ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke();
  }
  function stroke(points,color,thickness){
    path(points);ctx.strokeStyle=color;ctx.lineWidth=thickness;ctx.stroke();
  }
  const land=ctx.createLinearGradient(0,0,width,height);
  land.addColorStop(0,'#122c46');land.addColorStop(1,'#0c2237');
  ctx.fillStyle=land;ctx.fillRect(0,0,width,height);
  for(const [x,y,x2,y2,main] of world.roads){
    const a=P(x,y),b=P(x2,y2);
    line(a,b,'#081b2d',scale*(main?10:6));
    line(a,b,main?'#497899':'#264663',scale*(main?5:2.8));
    line(a,b,main?'#a6eaff':'#608cb0',scale*(main?1.2:.6));
  }
  const left=[],right=[];
  for(let y=-900;y<=1500;y+=10){
    left.push(P(river(y)-83,y));right.push(P(river(y)+83,y));
  }
  const water=ctx.createLinearGradient(width*.45,0,width,height);
  water.addColorStop(0,'#11466a');water.addColorStop(.58,'#08618a');water.addColorStop(1,'#0b314f');
  polygon([...left,...right.slice().reverse()],water);
  for(const bank of [left,right]){
    stroke(bank,'#0b4665',12*scale);stroke(bank,'#298596',4*scale);stroke(bank,'#7ad5e0',1.2*scale);
  }
  for(let i=0;i<490;i++){
    const y=(i*83.47)%1400-470;
    const x=river(y)+Math.sin(i*24.7)*72;
    line(P(x,y),P(x+3+(i%9),y),'#77ddee33',.7);
  }
  for(const [x,y,len] of world.boats){
    const a=P(x,y),b=P(x-len*.38,y+len);
    line(a,b,'#061a30',5*scale);line(a,b,'#7499b0',2.5*scale);
    line(a,P(x-1.5,y+4),'#dfebec',3*scale);
  }
  for(const [x,y,r] of world.trees){
    const [u,v]=P(x,y);
    if(u<0||v<0||u>width||v>height)continue;
    ctx.beginPath();ctx.ellipse(u,v,r*scale,r*depth*scale,0,0,2*Math.PI);
    ctx.fillStyle='#0e504f';ctx.fill();ctx.strokeStyle='#207871';ctx.lineWidth=.8;ctx.stroke();
  }
  // Cull before sorting, so only visible buildings incur face and window work.
  const blocks=[];
  for(const t of world.towers){
    const [u,v]=P(t.x,t.y);
    if(u< -30*scale||v< -30*scale||u>width+30*scale||v>height+(t.h+30)*scale)continue;
    blocks.push(t);
  }
  blocks.sort((a,b)=>(a.x-b.x)*s+(a.y-b.y)*c);
  const roofs=['#507a99','#395d7e','#416887','#355675','#6795ae','#3f6a88'];
  for(const t of blocks){
    const {x,y,w,d,h}=t,dx=w*.5,dy=d*.5;
    const x1=x-dx,x2=x+dx,y1=y-dy,y2=y+dy;
    const roof=[P(x1,y1,h),P(x2,y1,h),P(x2,y2,h),P(x1,y2,h)];
    const top=roofs[Math.floor(t.t*roofs.length)];
    const heightPx=h*scale*lift;
    function facade(a,b,color){
      const A=roof[a],B=roof[b];
      polygon([A,B,[B[0],B[1]+heightPx],[A[0],A[1]+heightPx]],color);
      if(fast||heightPx<6)return;
      const steps=Math.floor(h/5);
      const lum=t.light>.68?'#ffd797':'#83d6ff';
      ctx.lineWidth=Math.min(1.4,Math.max(.65,scale*.95));
      for(let j=1;j<steps;j++){
        const f=j*heightPx/steps;
        if((Math.floor(t.light*60)+j*3)%5===0)continue;
        const start=((j+Math.floor(t.t*13))%3)*.16+.09;
        const end=(j%3===0?.54:.9);
        line([A[0]+(B[0]-A[0])*start,A[1]+(B[1]-A[1])*start+f],
             [A[0]+(B[0]-A[0])*end,A[1]+(B[1]-A[1])*end+f],
             j%3===1?lum+'e8':lum+'80',ctx.lineWidth);
      }
    }
    if(lift>.01){
      if(s>0)facade(1,2,'#0d2039');else facade(3,0,'#102944');
      if(c>0)facade(2,3,t.light>.6?'#22486a':'#183956');else facade(0,1,'#1b3b5d');
    }
    polygon(roof,top,fast?null:'#9ccae156',.55);
    if(h>31&&!fast){
      polygon([P(x-dx*.6,y-dy*.6,h+1),P(x+dx*.6,y-dy*.6,h+1),P(x+dx*.6,y+dy*.6,h+1),P(x-dx*.6,y+dy*.6,h+1)],'#254765','#98d8ed',.7);
    }
    if(t.antenna){
      const tip=P(x,y,h+14);line(P(x,y,h),tip,'#82b8d9',1);
      ctx.fillStyle='#ffc286';ctx.fillRect(tip[0]-1,tip[1]-1,2,2);
    }
  }
  // Cable-stayed river crossings. Supports, deck and cables share world coordinates.
  for(const y of [-104,208,468]){
    const m=river(y),a=m-113,b=m+113;
    line(P(a,y),P(b,y),'#0b2f49',15*scale);
    line(P(a,y,5),P(b,y,5),'#5889a5',11*scale);
    line(P(a,y,5),P(b,y,5),'#183e5a',7*scale);
    line(P(a,y,5),P(b,y,5),'#fbc67e',1.3*scale);
    for(const x of [m-50,m+50]){
      for(const side of [-5,5]){
        const top=P(x,y+side,42);
        line(P(x,y+side),top,'#96c4dc',2.7*scale);
        for(let n=-4;n<=4;n++) if(n)line(top,P(x+n*12,y+side,5),'#aad2eaac',.7*scale);
      }
    }
  }
  const haze=ctx.createLinearGradient(0,0,0,height);
  haze.addColorStop(0,'#091d38a8');haze.addColorStop(.30,'#11233b0a');haze.addColorStop(.68,'#061d2a00');haze.addColorStop(1,'#0415299c');
  ctx.fillStyle=haze;ctx.fillRect(0,0,width,height);
  ctx.textAlign='center';ctx.lineJoin='round';
  for (const [name,x,y] of districtNames){
    if(width<480)continue;
    const [u,v]=P(x,y);
    const large=name==='Haldia';
    ctx.font=large?'800 19px Lato, sans-serif':'700 11px Lato, sans-serif';
    ctx.lineWidth=3.4;ctx.strokeStyle='#0b2338e0';ctx.fillStyle=large?'#f5fbff':'#dbedf9';
    ctx.strokeText(name.toUpperCase(),u,v);ctx.fillText(name.toUpperCase(),u,v);
  }
}

export function createScene(root,view) {
  const canvas=root.querySelector('#city'),traffic=root.querySelector('#traffic');
  let frame,redraw,cam,ctx,width,height,elapsed=0,previous=0,shown=true,disposed=false;
  const roads=world.roads.filter(([x,y,u,v,main])=>main&&(x===u?x>=0&&x<850:y>=0&&y<580));
  function animate(now) {
    frame=0;
    if(disposed||!shown||!ctx)return;
    if(!view.paused)frame=requestAnimationFrame(animate);
    if(now-previous<42&&previous&&!view.paused)return;
    if(previous&&!view.paused)elapsed+=Math.min(now-previous,120);
    previous=now;
    ctx.clearRect(0,0,width,height);
    for(let j=0;j<123;j++){
      const [x,y,u,v]=roads[j%roads.length];
      const sign=j%2?-1:1;
      const f=((elapsed*.000023*(1+(j%5)*.17)*sign+j*.319)%1+1)%1;
      const X=x+(u-x)*f,Y=y+(v-y)*f;
      if(Math.abs(X-river(Y))<95&&Y!==-104&&Y!==208&&Y!==468)continue;
      const [a,b]=cam.project(X,Y,2);
      if(a<0||b<0||a>width||b>height)continue;
      const color=sign>0?'#ffe0a4':'#8ff7ff';
      ctx.shadowColor=color;ctx.shadowBlur=5;ctx.fillStyle=color;
      ctx.beginPath();ctx.arc(a,b,1.35,0,Math.PI*2);ctx.fill();
    }
  }
  function place(){
    const occupied=[];
    for(const el of root.querySelectorAll('.marker')){
      const [x,y]=cam.project(Number(el.dataset.x),Number(el.dataset.y));
      const stem=width<500?23:35;
      let u=x,v=y-stem;
      for(let n=0;n<10&&occupied.some(q=>Math.hypot(q[0]-u,q[1]-v)<(width<500?33:42));n++){
        u=x+Math.cos(n*2.4)*Math.sqrt(n+1)*40;v=y-stem+Math.sin(n*2.4)*Math.sqrt(n+1)*38;
      }
      occupied.push([u,v]);
      el.style.left=u+'px';el.style.top=v+'px';
      el.style.setProperty('--stem',Math.hypot(x-u,y-v)+'px');
      el.style.setProperty('--angle',Math.atan2(u-x,y-v)+'rad');
    }
  }
  function draw(fast=false){
    if(disposed)return;
    width=root.clientWidth;height=root.clientHeight;
    if(!width||!height)return;
    cam=camera(width,height,view);
    paintCity(prepare(canvas,width,height),width,height,cam,fast);
    ctx=prepare(traffic,width,height);
    place();
    cancelAnimationFrame(frame);previous=0;animate(performance.now());
  }
  function schedule(fast=false){
    cancelAnimationFrame(redraw);redraw=requestAnimationFrame(()=>draw(fast));
  }
  const resize=new ResizeObserver(()=>schedule());
  const visible=new IntersectionObserver(([e])=>{
    shown=e.isIntersecting;
    if(shown)schedule();else cancelAnimationFrame(frame);
  });
  resize.observe(root);visible.observe(root);
  draw();
  return {schedule,place:()=>cam&&place(),destroy(){
    disposed=true;resize.disconnect();visible.disconnect();
    cancelAnimationFrame(frame);cancelAnimationFrame(redraw);
  }};
}

export function rotate(view,dx,dy){
  view.yaw+=dx*.008;
  view.tilt=clamp(view.tilt+dy*.006,.48,1.46);
}
