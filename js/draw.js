// ---- bottleneck colours / drawing
let BN=false,BM="B";
function bnCol(u,m){
  if(u==null)return"rgba(120,220,240,.9)";
  if(!(u>0))return"hsl(0,0%,55%)";
  if(m==="F"){const t=Math.min(u,1);return`hsl(${Math.round(140*t)},${Math.round(0+65*t)}%,${Math.round(55-9*t)}%)`}
  return`hsl(${Math.round(140*(1-Math.min(1,Math.max(0,(u-1)/0.25))))},65%,46%)`;
}
const simLive=()=>smOn()&&SIM.t>0;   // sim exists and has run (not reset): colours use simulated values, else static estimate
const bnK=()=>simLive()?simView():linksC(layer);
const bnU=(K,id)=>{const e=K.load.get(id),u=e?e.util:0;return BM==="B"&&simLive()&&smS().full.has(id)?Math.max(u||0,1.25):u};
function drawBnCells(s){
  if(typeof LOWD==="function"&&LOWD())return;   // big factory, low-detail mode: the bottleneck colours of every belt are not drawn
  const K=bnK();cx.save();cx.globalAlpha=.6;
  CUR.forEach(b=>{if(!isBelt(b))return;const d=dim(b);cx.fillStyle=bnCol(bnU(K,b.id),BM);cx.fillRect(V.ox+b.x*s,V.oy+b.y*s,d.w*s,d.h*s)});
  cx.restore();
}
const AMB="hsl(40,95%,55%)";
function mixMark(x,y,s){const r=Math.max(5,s*.2);cx.save();cx.fillStyle=AMB;cx.strokeStyle="rgba(0,0,0,.7)";cx.lineWidth=1;cx.beginPath();cx.arc(x,y,r,0,7);cx.fill();cx.stroke();
  cx.fillStyle="#000";cx.font=`bold ${Math.round(r*1.5)}px system-ui,sans-serif`;cx.textAlign="center";cx.textBaseline="middle";cx.fillText("!",x,y+.5);cx.restore()}
function drawBeltItems(s){
  if(s<10)return;
  const K=smK(),c=(x,y)=>[V.ox+(x+.5)*s,V.oy+(y+.5)*s],sz=Math.min(s*.5,22),seen=new Set();
  const segs=K.flow.concat(K.ug),icons=(e,u,a,b)=>{
    const n=Math.max(1,e.items.size),ks=[...e.items.keys()],ph=RM.matches?0:smPh;
    for(let k=0;k<n;k++){const f=b?(ph+k/n)%1:0,x=b?a[0]+(b[0]-a[0])*f:a[0],y=b?a[1]+(b[1]-a[1])*f:a[1],ic=img(ks[k%ks.length]);
      cx.fillStyle="rgba(235,240,245,.88)";cx.beginPath();cx.arc(x,y,sz*.55,0,7);cx.fill();
      if(ic&&ic.complete)cx.drawImage(ic,x-sz/2,y-sz/2,sz,sz);
      else{cx.fillStyle="rgba(255,255,255,.7)";cx.beginPath();cx.arc(x,y,sz/4,0,7);cx.fill()}}
    if(e.mixed){const m=b?[(a[0]+b[0])/2,(a[1]+b[1])/2]:a;mixMark(m[0],m[1]-(b?0:sz*.5),s)}};
  segs.forEach(({u,t:tg})=>{const e=K.load.get(u.id);if(!e)return;seen.add(u.id);const a=c(u.x,u.y);if(!vis(a[0]-s,a[1]-s,3*s,3*s))return;icons(e,u,a,c(tg.x,tg.y))});
  K.load.forEach((e,id)=>{if(seen.has(id))return;const b=lblk(id);if(b&&vis(V.ox+(b.x-1)*s,V.oy+(b.y-1)*s,3*s,3*s))icons(e,b,c(b.x,b.y),null)});
}
function drawLinks(s){
  const K=smOn()?smK():linksC(layer),c=(x,y)=>[V.ox+(x+.5)*s,V.oy+(y+.5)*s],lw=s>=12?2:1.5,BNK=bnK();
  cx.save();cx.lineCap="round";
  const head=(a,b,col,r)=>{const mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,an=Math.atan2(b[1]-a[1],b[0]-a[0]);
    cx.save();cx.translate(mx,my);cx.rotate(an);cx.fillStyle=col;cx.beginPath();cx.moveTo(r,0);cx.lineTo(-r,-r*.8);cx.lineTo(-r,r*.8);cx.closePath();cx.fill();cx.restore()};
  if(BN){
    const seg=(u,t,dash)=>{const a=c(u.x,u.y),b=c(t.x,t.y),cu=bnCol(bnU(BNK,u.id),BM),ct=bnCol(bnU(BNK,t.id),BM),g=cx.createLinearGradient(a[0],a[1],b[0],b[1]);
      g.addColorStop(0,cu);g.addColorStop(1,ct);return{a,b,cu,g}};
    K.flow.forEach(({u,t,merge})=>{const a0=c(u.x,u.y);if(!vis(a0[0]-2*s,a0[1]-2*s,4*s,4*s))return;const{a,b,cu,g}=seg(u,t);
      cx.strokeStyle=g;cx.lineWidth=merge?lw+1.5:lw;cx.beginPath();cx.moveTo(a[0],a[1]);cx.lineTo(b[0],b[1]);cx.stroke();
      head(a,b,cu,Math.max(3,s*.17));
      if(merge){cx.beginPath();cx.arc(b[0],b[1],Math.max(3,s*.18),0,7);cx.stroke()}
      const e=BNK.load.get(u.id);if(e&&e.mixed)mixMark((a[0]+b[0])/2,(a[1]+b[1])/2,s)});
    cx.setLineDash([4,3]);cx.lineWidth=lw;
    if(s>=ARROW_MIN_S)K.ug.forEach(({u,t})=>{const{a,b,g}=seg(u,t),P=ugPts(a,b,u.rot,ugSide(u.id),s);cx.strokeStyle=g;cx.beginPath();cx.moveTo(P[0][0],P[0][1]);P.slice(1).forEach(p=>cx.lineTo(p[0],p[1]));cx.stroke();
      const e=BNK.load.get(u.id);if(e&&e.mixed){cx.setLineDash([]);mixMark((a[0]+b[0])/2,(a[1]+b[1])/2,s);cx.setLineDash([4,3])}});
    cx.setLineDash([]);
  }
  if(!BN){
  const P=[new Path2D(),new Path2D()],HD=[new Path2D(),new Path2D()];   // batched: 0 normal, 1 merge; one stroke + one fill per colour
  K.flow.forEach(({u,t,merge})=>{
    const a=c(u.x,u.y),b=c(t.x,t.y);
    if(!vis(Math.min(a[0],b[0])-s,Math.min(a[1],b[1])-s,Math.abs(a[0]-b[0])+2*s,Math.abs(a[1]-b[1])+2*s))return;
    const k=merge?1:0,p=P[k],h=HD[k],r=Math.max(3,s*.17),mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,an=Math.atan2(b[1]-a[1],b[0]-a[0]),co=Math.cos(an),si=Math.sin(an);
    p.moveTo(a[0],a[1]);p.lineTo(b[0],b[1]);
    h.moveTo(mx+r*co,my+r*si);h.lineTo(mx+(-r)*co-(-.8*r)*si,my+(-r)*si+(-.8*r)*co);h.lineTo(mx+(-r)*co-(.8*r)*si,my+(-r)*si+(.8*r)*co);h.closePath();
    if(merge){const q=Math.max(3,s*.18);p.moveTo(b[0]+q,b[1]);p.arc(b[0],b[1],q,0,7)}
  });
  const COL=["rgba(120,220,240,.9)","hsl(150,60%,58%)"];
  [0,1].forEach(k=>{cx.strokeStyle=COL[k];cx.fillStyle=COL[k];cx.lineWidth=k?lw+1.5:lw;cx.stroke(P[k]);cx.fill(HD[k])});
  cx.setLineDash([4,3]);cx.strokeStyle="hsl(210,80%,72%)";cx.lineWidth=lw;
  if(s>=ARROW_MIN_S)K.ug.forEach(({u,t})=>{const P=ugPts(c(u.x,u.y),c(t.x,t.y),u.rot,ugSide(u.id),s);cx.beginPath();cx.moveTo(P[0][0],P[0][1]);P.slice(1).forEach(p=>cx.lineTo(p[0],p[1]));cx.stroke()});
  cx.setLineDash([]);
  }
  K.off.forEach(e=>{const p=e.port,a=c(p.x,p.y);cx.strokeStyle="rgba(255,90,90,.5)";cx.lineWidth=lw;cx.beginPath();cx.moveTo(a[0]+p.nx*.5*s,a[1]+p.ny*.5*s);cx.lineTo(a[0]+p.nx*.85*s,a[1]+p.ny*.85*s);cx.stroke()});
  K.ports.forEach(p=>{
    const a=c(p.bx,p.by),b=c(p.mx,p.my),mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2;
    cx.strokeStyle="hsl(190,80%,68%)";cx.lineWidth=lw;cx.beginPath();cx.moveTo(a[0],a[1]);cx.lineTo(b[0],b[1]);cx.stroke();
    cx.fillStyle="hsl(190,80%,68%)";cx.strokeStyle="rgba(0,0,0,.6)";cx.lineWidth=1;cx.beginPath();cx.arc(mx,my,Math.max(2.5,s*.13),0,7);cx.fill();cx.stroke();
  });
  cx.restore();
}
const CULLM=120;   // px slack around a block for the cull: badge text and port bars can spill past its rect
let CUR=[];   // this paint's layer blocks in view (set in paint0, cleared in paint)
// px box for a block's ports (CULLM slack): elevator ports + ring sit on its floorRect (F-view floor units), not on the 1x1 block cell
const portBox=(b,s)=>{const r=(def(b.cls)||{}).elevator&&floorRect(b);
  if(r){const m=CULLM+s;return[V.ox+r.x*s-m,V.oy+r.y*s-m,r.w*s+2*m,r.h*s+2*m]}   // +s: ring cell is one floor unit outside the floor
  const d=dim(b);return[V.ox+b.x*s-CULLM,V.oy+b.y*s-CULLM,d.w*s+2*CULLM,d.h*s+2*CULLM]};
function drawPorts(s,only){   // only: [block] = a placement/paste ghost (not in S.blocks), drawn with the same bars + chevrons
  if(s<6)return;
  const Ln=Math.min(.6*s,18),T=Math.min(5,Math.max(3,.2*s));cx.save();cx.lineWidth=1;cx.strokeStyle="rgba(0,0,0,.75)";
  (only||(view==="F"&&CUR.length?lyBlocks().nm.concat(CUR):lyBlocks().all)).forEach(b=>{if((def(b.cls)||{}).elevator&&def(b.cls).elevator.hid)return;if(!vis(...portBox(b,s)))return;const bars=barPorts(b);
    // splitter input (back) face: no bar; small neutral chevron pointing into the machine (not clickable, no hover state)
    portsOf(b).filter(p=>!bars.some(q=>q.key===p.key)).forEach(p=>{const ex=V.ox+(p.x+.5+p.nx*.5)*s,ey=V.oy+(p.y+.5+p.ny*.5)*s,r=Math.min(8,Math.max(3,s*.2)),ix=-p.nx,iy=-p.ny,qx=-iy,qy=ix;
      cx.strokeStyle="rgba(230,240,255,.45)";cx.lineWidth=Math.max(1.5,s*.08);cx.beginPath();
      cx.moveTo(ex-ix*r+qx*r,ey-iy*r+qy*r);cx.lineTo(ex+ix*r,ey+iy*r);cx.lineTo(ex-ix*r-qx*r,ey-iy*r-qy*r);cx.stroke()});
    cx.lineWidth=1;cx.strokeStyle="rgba(0,0,0,.75)";
    bars.forEach(p=>{
    if(p.line){   // elevator: short tick on the outer edge of the ring cell behind the port (pos 4 = low side, pos 9 = high side)
      const low=p.pos==='start',rx=p.x+p.nx,ry=p.y+p.ny,k=(low?0:1);
      cx.save();cx.strokeStyle=p.en?"hsl(140,70%,48%)":"hsl(0,75%,55%)";cx.lineWidth=Math.max(2,s*.12);cx.beginPath();   // save/restore: the tick's stroke style must not leak into the next port
      if(p.ny){const X=V.ox+(rx+k)*s,Y0=V.oy+ry*s,Y1=V.oy+(ry+1)*s;cx.moveTo(X,Y0);cx.lineTo(X,Y1)}   // N/S wall: lateral edges are vertical
      else{const Y=V.oy+(ry+k)*s,X0=V.ox+rx*s,X1=V.ox+(rx+1)*s;cx.moveTo(X0,Y);cx.lineTo(X1,Y)}   // E/W wall: lateral edges are horizontal
      cx.stroke();cx.restore();return}
    const ex=V.ox+(p.x+.5+p.nx*.5)*s,ey=V.oy+(p.y+.5+p.ny*.5)*s,w=p.nx?T:Ln,h=p.nx?Ln:T;
    cx.fillStyle=p.en?"hsl(140,70%,48%)":"hsl(0,75%,55%)";cx.fillRect(ex-w/2,ey-h/2,w,h);cx.strokeRect(ex-w/2+.5,ey-h/2+.5,w-1,h-1);
    if(p.dir&&s>=10){for(let k=p.pr?-1:0;k<=0;k++){const r=Math.min(8,Math.max(3,s*.2)),sg=p.dir==="in"?-1:1,dx=p.nx*sg,dy=p.ny*sg,qx=ex+p.nx*(.35*s*(p.dir==="in"?-.2:.2)+k*r*1.1),qy=ey+p.ny*(.35*s*(p.dir==="in"?-.2:.2)+k*r*1.1);
      cx.fillStyle="#fff";cx.beginPath();cx.moveTo(qx+dx*r,qy+dy*r);cx.lineTo(qx-dx*r*.6-dy*r*.8,qy-dy*r*.6+dx*r*.8);cx.lineTo(qx-dx*r*.6+dy*r*.8,qy-dy*r*.6-dx*r*.8);cx.closePath();cx.fill();cx.stroke()}}
  })});
  cx.restore();
}
let PLC_LBL=false;   // preview: per-machine rate labels (off by default)
let PLC_PREV=false;   // true only while placer.js paints the preview modal: no block-size labels, container badges only when they fit their box
function drawBadges(s){
  if(s<10)return;
  cx.save();cx.textBaseline="top";cx.textAlign="center";
  const sm=smOn(),K=sm?null:linksC(layer);
  CUR.forEach(b=>{if(b.h!==layer||!isM(b)||!vis(V.ox+b.x*s-CULLM,V.oy+b.y*s-CULLM,dim(b).w*s+2*CULLM,dim(b).h*s+2*CULLM))return;const sto=isStore(b),r=recOf(b);if(!r&&!sto)return;
    const si=sto&&!sm?K.sto.get(b.id):null;if(sto&&!sm&&!(si&&(si.in||si.out||si.rows.length)))return;
    const cs=sm&&sto?smS().cont.get(b.id):null,ms=sm&&r?smS().mach.get(b.id):null;
    const d=dim(b),bw=d.w*s,bh=d.h*s,v=r?pm(r.o[1],r.t):0,txt=sm?(sto?"stock "+(cs?cs.have+(cs.rows.some(x=>x.inf)?" +∞":"")+" · in "+cs.in+" · out "+cs.out:"0 · in 0 · out 0")+" /min":ms?ms.st:"idle"):sto?"in "+si.in+" · out "+si.out+" /min":(v==null?"?":v)+"/min",ic=r?img(r.o[0]):cs&&cs.rows[0]?img(cs.rows[0].item):((b.ct||[]).length?img(b.ct[0].item):null);
    const sz=Math.max(24,Math.round(Math.min(bw,bh)*.45)),fs=Math.max(11,Math.min(14,sz*.4)),gap=3,nl0=sm&&sto?2:1,th=(fs+4)*nl0;
    const mx0=V.ox+b.x*s+bw/2,top=V.oy+b.y*s+bh/2-(sz+gap+th)/2;
    cx.font="bold "+fs+"px system-ui,sans-serif";
    const ln=sm&&sto?txt.split(" · in "):[txt];if(ln.length>1)ln[1]="in "+ln[1];
    const nl=ln.length,pw=Math.min(W-4,Math.max(...ln.map(t=>cx.measureText(t).width))+8),mx=mx0;
    const txtOk=!(PLC_PREV&&(pw>bw||sz+gap+th>bh||(!sto&&!PLC_LBL)));   // preview: text wider/taller than its box would collide with neighbour labels; icon stays
    cx.globalAlpha=.9;cx.shadowColor="rgba(0,0,0,.6)";cx.shadowBlur=4;cx.shadowOffsetY=1;
    if(ic&&ic.complete)cx.drawImage(ic,mx-sz/2,top,sz,sz);
    cx.shadowBlur=0;cx.shadowOffsetY=0;cx.globalAlpha=1;
    const py=top+sz+gap;
    if(txtOk){cx.fillStyle="rgba(0,0,0,.65)";cx.fillRect(mx-pw/2,py,pw,th);
    cx.fillStyle="#fff";ln.forEach((t,i)=>cx.fillText(t,mx,py+2+i*(fs+4)))}});
  cx.restore();
}
const ugTool=d=>d&&d.kind==="m"&&d.directional&&d.w===1&&d.h===1&&d.category==="Undergrounds";
// underground drag: entrance at the press cell, exit on the dominant axis of the drag, clamped to the tier max length (cells entrance..exit inclusive)
function ugDrag(g){
  const mx=def(g.cls).maxApart,dx=g.cur.x-g.c0.x,dy=g.cur.y-g.c0.y;
  if(!dx&&!dy)return{a:g.c0,b:g.c0,n:1,rot:placeRot};
  const h=Math.abs(dx)>=Math.abs(dy),v=h?dx:dy,k=Math.min(Math.abs(v),mx-1),sg=Math.sign(v),rot=h?(sg>0?0:2):(sg>0?1:3);
  return{a:g.c0,b:{x:g.c0.x+(h?sg*k:0),y:g.c0.y+(h?0:sg*k)},n:k+1,rot};
}
const runTool=d=>d&&d.kind==="m"&&d.directional&&d.w===1&&d.h===1&&d.category==="Conveyors";
const cutBelts=nb=>{const k=new Set(nb.map(n=>n.x+","+n.y));S.blocks=S.blocks.filter(b=>!(b.h===layer&&isBelt(b)&&k.has(b.x+","+b.y)))};
function beltStep(g,c){
  const t=g.tr;
  for(let k=0;k<999;k++){
    const l=t[t.length-1],dx=c.x-l.x,dy=c.y-l.y;if(!dx&&!dy)return;
    const n=Math.abs(dx)>=Math.abs(dy)?{x:l.x+Math.sign(dx),y:l.y}:{x:l.x,y:l.y+Math.sign(dy)};
    const i=t.findIndex(q=>q.x===n.x&&q.y===n.y);
    if(i>=0)t.length=i+1;else t.push(n);
  }
}
function beltCells(g){
  const t=g.tr;if(t.length<2)return[{x:t[0].x,y:t[0].y,rot:placeRot}];
  const R=(a,b)=>b.x>a.x?0:b.x<a.x?2:b.y>a.y?1:3;
  return t.map((c,i)=>({x:c.x,y:c.y,rot:i<t.length-1?R(c,t[i+1]):R(t[i-1],c)}));
}

// ---- canvas
const cv=$("cv");let cx=cv.getContext("2d");   // let: savIconCanvas (sav_export.js) swaps in its offscreen ctx for the .sav icon
let W=0,H=0,dpr=1,RCT=null;
function resize(){const r=cv.getBoundingClientRect();dpr=window.devicePixelRatio||1;W=r.width;H=r.height;cv.width=Math.max(1,W*dpr);cv.height=Math.max(1,H*dpr);paint()}
new ResizeObserver(resize).observe(cv);
const toCell=(px,py)=>({x:Math.floor((px-V.ox)/sc()),y:Math.floor((py-V.oy)/sc())});
let PF=0,DIRTY=true,USEB=false;
// body[data-mode] + #modeb badge (CSS in style.css); a pasting session is mode "paste"
const MODE_TXT={del:"Delete mode: click or drag a box to delete - X or Esc to exit",copy:"Copy: drag a box, then click to place",cfgcopy:"Copy config: click one building",cfgpaste:"Paste config: drag a box over buildings of the same type - Esc to exit",paste:"Paste: click to place - R rotate - V flip - Esc cancel"};
let modeKey="";
function syncMode(){const m=pasting?"paste":mode||"";if(m===modeKey)return;modeKey=m;document.body.dataset.mode=m;let el=$("modeb");if(!el){el=document.createElement("div");el.id="modeb";document.body.appendChild(el)}el.textContent=MODE_TXT[m]||""}
let raf=0;
// zoom with the wheel: the last full paint (a copy) is drawn scaled on each wheel frame; a full paint follows when the wheel pauses. Any other draw drops the copy.
const BIGF=()=>S.blocks.length>20000,LOWD=()=>BIGF()&&V.z<.2,WHEEL_BLIT=false;   // LOWD: big factory below 20% zoom (always, also while zooming or panning): belts, links, bottleneck colours and floor detail are not drawn   // BIGF: a big factory draws zoom/pan frames with less detail (real paints, no scaled copy: that ghosted)   // scaled blit of the last paint on wheel frames: OFF (ghosting); every wheel frame is a full paint
let ZS=null,ZW=false,ZT=0,ZC=null,OVC=null;
const zsKey=()=>view+"|"+layer+"|"+W+"|"+H+"|"+dpr;
const draw=(zw,quiet)=>{if(!zw)ZS=null;ZW=!!zw;syncMode();DIRTY=true;if(!zw&&!quiet)asv();/* wheel frames and the idle repaint skip the autosave timer (its save of a big factory is slow): the next edit saves the view too */if(!raf)raf=requestAnimationFrame(ts=>{raf=0;if(PF===ts)return;PF=ts;paint()});if(zw&&BIGF()&&V.z<.2){clearTimeout(ZT);ZT=setTimeout(()=>draw(0,1),160)}   /* detail comes back 160 ms after the last zoom/pan frame */};

const SPR=new Map();
function spr(key,w,h,fn){const k=key+"|"+dpr;let c=SPR.get(k);if(!c){if(SPR.size>800)SPR.clear();c=document.createElement("canvas");c.width=Math.ceil(w*dpr);c.height=Math.ceil(h*dpr);const g=c.getContext("2d");g.scale(dpr,dpr);g.imageSmoothingQuality="high";fn(g);SPR.set(k,c)}return c}
const blit=(c,x,y)=>cx.drawImage(c,x,y,c.width/dpr,c.height/dpr);
function drawIcon(d,x,y,w,h,alpha){
  const i=img(d&&d.icon);if(!i||!i.complete||!i.naturalWidth)return;
  const z=Math.min(w,h)*.72;if(z<10)return;
  cx.save();cx.globalAlpha=alpha;cx.imageSmoothingQuality="high";cx.drawImage(i,x+(w-z)/2,y+(h-z)/2,z,z);cx.restore();
}
const ARROW_MIN_S=10;   // zoom (px per unit, sc()) below which belt direction arrows and underground links are hidden
// arrow sprites: one canvas per (size, rotation, alpha), drawn with drawImage (no save/rotate/path per arrow; the lag came from per-arrow state changes)
const ARS=new Map();
function arrow(x,y,w,h,rot,alpha){
  const r=Math.min(w,h)*.3;if(r<3)return;
  const q=Math.round(r),S=2*q+4,key=q+"|"+(rot&3)+"|"+Math.round(alpha*100);
  let sp=ARS.get(key);
  if(!sp){sp=document.createElement("canvas");sp.width=sp.height=S;const g=sp.getContext("2d");
    g.translate(S/2,S/2);g.rotate((rot&3)*Math.PI/2);
    g.fillStyle=`rgba(255,255,255,${alpha})`;g.strokeStyle=`rgba(0,0,0,${alpha*.7})`;g.lineWidth=1;
    g.beginPath();g.moveTo(q,0);g.lineTo(-q*.7,-q*.75);g.lineTo(-q*.3,0);g.lineTo(-q*.7,q*.75);g.closePath();g.fill();g.stroke();
    if(ARS.size>400)ARS.clear();ARS.set(key,sp)}
  cx.drawImage(sp,Math.round(x+w/2-S/2),Math.round(y+h/2-S/2));
}
// entrance marks (Layout, model.js entrances()): door slot = light bar on the edge + white chevron pointing INTO the block; ports side (no doors) = mint bar + chevron pointing out to the ports. Rotates with the block
const ENT_DOOR_S=44;
let ENTC=null;   // door/port marks of a block: computed once per block set (it was rebuilt for every block on every paint)
const entC=(b,force)=>{if(force||b.id==null)return entrances(b,true);const k=PK+"|"+S.closed.length;if(!ENTC||ENTC.k!==k)ENTC={k,m:new Map()};let v=ENTC.m.get(b.id);if(v===undefined){v=entrances(b,true);ENTC.m.set(b.id,v)}return v};
function entMark(b,x,y,alpha,s,w,h,force){   // force: placement/paste ghost, always show the door marks (they show the rotation)
  if(alpha<.5||s<5)return;const E=entC(b,force);if(!E.length)return;   // bar = full door slot length (scales with zoom); only the chevron is capped (r <= 9); door marks (many on stations) only when a cell is >= ENT_DOOR_S px
  const t=Math.max(2,Math.min(5,s*.12)),r=Math.min(9,Math.max(3,s*.12)),L=Math.max(5,DOORW/FC*s),lh=s>=18?Math.min(12,Math.max(9,s/3))+6:0;
  E.forEach(e=>{if(!e.port&&s<ENT_DOOR_S&&!force)return;const D=DIR[e.ed],ex=V.ox+e.x*s,ey=V.oy+e.y*s,hz=D[0]===0,Lm=e.len?Math.max(5,e.len*s):L,bw=hz?Lm:t,bh=hz?t:Lm,   // e.len: wider/narrower than the standard door slot (adapter gaps)
    bx=D[0]>0?ex-t:D[0]<0?ex:ex-Lm/2,by=D[1]>0?ey-t:D[1]<0?ey:ey-Lm/2,sg=e.port?1:-1,   // door: chevron looks inward, port: outward
    dd=r+t+(D[1]<0?lh:0),cx0=ex-D[0]*dd,cy0=ey-D[1]*dd;
    cx.save();cx.fillStyle=e.port?`hsla(140,85%,75%,${alpha})`:`hsla(${hue(catOf(b)||"")},90%,86%,${alpha*.9})`;cx.strokeStyle=`rgba(0,0,0,${alpha*.6})`;cx.lineWidth=1;
    cx.fillRect(bx,by,bw,bh);cx.strokeRect(bx+.5,by+.5,bw-1,bh-1);
    cx.translate(cx0,cy0);cx.rotate(Math.atan2(D[1]*sg,D[0]*sg));
    cx.fillStyle=e.port?`hsla(140,85%,75%,${alpha})`:`rgba(255,255,255,${alpha})`;cx.strokeStyle=`rgba(0,0,0,${alpha*.7})`;
    cx.beginPath();cx.moveTo(r,0);cx.lineTo(-r*.5,-r*.9);cx.lineTo(-r*.5,r*.9);cx.closePath();cx.fill();cx.stroke();cx.restore()});
}
// belts (Conveyors + Undergrounds) are grey, lighter per Mk (name suffix 2/3, none = Mk1); key "~belt<mk>" replaces the category in fills/strokes
const BELT_L=[0,30,42,54];
const beltKey=d=>d&&d.directional&&(d.category==="Conveyors"||d.category==="Undergrounds")?"~belt"+Math.min(3,+(/(\d)$/.exec(d.name||"")||[0,1])[1]||1):"";
const tileKey=b=>beltKey(def(b.cls))||catOf(b)||"";
const kFill=(k,a)=>k[0]==="~"?`hsla(0,0%,${BELT_L[k[5]]}%,${a})`:k?fill(k,a):`rgba(120,125,135,${a})`;
const kStroke=(k,a)=>k[0]==="~"?`hsla(0,0%,${BELT_L[k[5]]+16}%,${a})`:k?`hsla(${hue(k)},70%,70%,${a})`:`rgba(190,195,205,${a})`;
// Layout: tint only what the walls enclose (interior + the walls themselves), so nothing spills past a dock shaft or a corner diagonal. false = no usable interior (open blocks): the caller fills the whole tile
function shapeFill(b,t,q,s,x,y,w,h){
  const sh=t.sh,k=s/FC,P=(u,v)=>{const p=t.f(u,v);return[V.ox+(p[0]+q)*k,V.oy+(p[1]+q)*k]};
  cx.beginPath();
  if(sh.hatch==="ring"){const[a,c]=P(sh.ring.c[0],sh.ring.c[1]);cx.arc(a,c,sh.ring.ro*k,0,2*Math.PI)}
  else{if(!sh.walls.length)return false;   // props only (solar, armour): no enclosure
    const dock=SHIPEND(b),I=interiorRects(sh,dock);let ar=0;I.forEach(r=>ar+=(r[2]-r[0])*(r[3]-r[1]));
    if(ar<.35*(sh.fw||16)*(sh.fh||16))return false;
    I.concat(wallPlan(sh,dock,sh.chain?chainOpenEdges(b).map(e=>sh.chain.closing[e]):[]).w).forEach(r=>{const p0=P(r[0],r[1]),p1=P(r[2],r[3]);cx.rect(Math.min(p0[0],p1[0]),Math.min(p0[1],p1[1]),Math.abs(p1[0]-p0[0]),Math.abs(p1[1]-p0[1]))})}
  cx.fill();return true;
}
function drawBlock(b,alpha,isSel){
  const s=sc(),d=dim(b),x=V.ox+b.x*s,y=V.oy+b.y*s,w=d.w*s,h=d.h*s,cat=tileKey(b),df=def(b.cls),m=isM(b);
  const shp=!m&&view!=="F"&&s>=4&&shapeTf(b);   // Layout: blocks with a real plan (walls, props, ring) show it instead of a plain rectangle
  cx.fillStyle=kFill(cat,alpha*(shp?.45:.8));
  const q=shp?(floorRect(b)?1:shp.f!==shp.f0?NFQ:0):0;
  if(!shp||!shapeFill(b,shp,q,s,x,y,w,h))cx.fillRect(x,y,w,h);
  if(shp){const nb=BAYHIT.length;cx.save();cx.globalAlpha=Math.min(1,alpha);cx.translate(q*s/FC,q*s/FC);drawShapeFloor({floors:[{b}]},s/FC);cx.restore();BAYHIT.length=nb}   // the Factory floor frame puts the hull 1 cell outside the tile origin; Layout aligns the hull with the tile   // 1 block = FC floor cells; no bay hit areas in Layout
  if(!shp)drawIcon(df,x,y,w,h,Math.min(1,alpha));
  if(df&&df.directional&&s>=ARROW_MIN_S&&!(LK&&cat[0]==="~"&&alpha>.5))arrow(x,y,w,h,b.rot,Math.min(1,alpha));   // link mode: the link lines show the direction
  cx.lineWidth=1;cx.strokeStyle=kStroke(cat,alpha);
  if(!shp)cx.strokeRect(x+.5,y+.5,w-1,h-1);
  if(m&&RCT&&b.h===layer&&outside(b,RCT)){cx.save();cx.setLineDash([5,3]);cx.lineWidth=2;cx.strokeStyle=`hsla(45,95%,62%,${Math.min(1,alpha+.1)})`;cx.strokeRect(x+1,y+1,w-2,h-2);cx.restore()}
  if(!shp||ENTL)entMark(b,x,y,alpha,s,w,h);   // shaped blocks show their real doors in the plan
  if(isSel){cx.lineWidth=2.5;cx.strokeStyle="#fff";cx.strokeRect(x+1,y+1,w-2,h-2)}
  if(s>=(m?10:18)&&alpha>.5&&(!m||Math.max(w,h)>=2*s)&&!(df&&df.directional)){
    const t0=b.nm&&nmOk(b.cls)?b.nm:df?lab(df):shortCls(b.cls),fs=Math.min(12,Math.max(9,s/3));
    cx.save();cx.beginPath();cx.rect(x+2,y+2,w-4,h-4);cx.clip();
    cx.fillStyle="#fff";cx.font=fs+"px system-ui,sans-serif";cx.textBaseline="top";
    cx.shadowColor="rgba(0,0,0,.8)";cx.shadowBlur=3;
    const ell=(q,max)=>{if(cx.measureText(q).width<=max)return q;let r=q;while(r&&cx.measureText(r+"…").width>max)r=r.slice(0,-1);return r+"…"};   // label cut to the block width with an ellipsis
    cx.fillText(ell(t0,w-8),x+4,y+4);
    if(b.nm&&nmOk(b.cls)){cx.fillStyle="rgba(190,195,205,.8)";cx.fillText(ell(df?lab(df):shortCls(b.cls),w-8),x+4,y+6+fs)}   // named block: the building name in grey replaces the rotation line
    else if(b.rot){cx.fillStyle="rgba(255,255,255,.7)";cx.fillText("r"+b.rot,x+4,y+6+fs)}
    cx.restore();
  }
}
const fid=k=>FITEMS.find(id=>fkey(id)===String(k||"").toLowerCase());
function bayBox(b,i,x,y,w,h,bg){
  const f=i<0?b.rs:((b.df||[])[i]||{}).item;
  if(bg){cx.fillStyle=f?"rgba(40,110,70,.9)":"rgba(0,0,0,.55)";cx.fillRect(x,y,w,h)}
  cx.lineWidth=f?2:1;cx.strokeStyle=f?"hsl(140,70%,48%)":"rgba(255,255,255,.8)";cx.strokeRect(x+.5,y+.5,w-1,h-1);
  if(f){const id=fid(f),im=id&&img(id),z=Math.min(w,h)*.72;if(im&&im.complete&&im.naturalWidth&&z>=10)cx.drawImage(im,x+(w-z)/2,y+(h-z)/2,z,z)}
  BAYHIT.push({b,i,x,y,w,h})}
function hatch(x,y,w,h,c){
  cx.save();cx.beginPath();cx.rect(x,y,w,h);cx.clip();
  cx.strokeStyle=c||"rgba(255,255,255,.13)";cx.lineWidth=1;cx.beginPath();
  for(let k=-h;k<w;k+=9){cx.moveTo(x+k,y+h);cx.lineTo(x+k+h,y)}
  cx.stroke();cx.restore();
}
let ENTL=false;   // Layout: door/port marks on shaped blocks (off: the drawn plan shows the doors; tests turn it on)
let NBH=true;   // no-build hatch layer on/off (tests)
// grey no-build hatch (same pattern as the red elevator-shaft hatch): faint fill + diagonal lines (+ dashed border when bd)
function nbHatch(x,y,w,h,bd){
  if(!NBH)return;cx.fillStyle="rgba(150,160,175,.07)";cx.fillRect(x,y,w,h);hatch(x,y,w,h,"rgba(170,180,195,.3)");
  if(bd){cx.save();cx.setLineDash([5,3]);cx.lineWidth=1.5;cx.strokeStyle="rgba(170,180,195,.5)";cx.strokeRect(x+.5,y+.5,w-1,h-1);cx.restore()}
}
function note(t,x,y,w,c){
  cx.save();cx.beginPath();cx.rect(x+2,y+2,w-4,40);cx.clip();
  cx.fillStyle=c||"rgba(255,255,255,.75)";cx.font="11px system-ui,sans-serif";cx.textBaseline="top";cx.fillText(t,x+5,y+4);cx.restore();
}
// block Name (dock, industrial dock, shipyard core, elevator...) under the class note, top-left of the block on the Factory floor
function nameTag(b,x,y,w){if(!b||!b.nm||!nmOk(b.cls)||w<40)return;
  cx.save();cx.beginPath();cx.rect(x+2,y+2,w-4,40);cx.clip();cx.font="bold 12px system-ui,sans-serif";cx.textBaseline="top";
  let t=b.nm;while(t.length>1&&cx.measureText(t).width>w-10)t=t.slice(0,-1);if(t!==b.nm)t+="…";
  cx.shadowColor="rgba(0,0,0,.9)";cx.shadowBlur=3;cx.fillStyle="#fff";cx.fillText(t,x+5,y+19);cx.restore();
}
const GRIDOFF=1;   // Factory floor: floor model puts a floor at its tile origin and the 1-thick hull 1 unit outside it, so the grid lines (cell borders) sit 1 unit before the model origin: hulls land exactly on the cell lines
function grid(major,off=0){
  const s=sc(),x0=Math.floor(-V.ox/s),x1=Math.ceil((W-V.ox)/s),y0=Math.floor(-V.oy/s),y1=Math.ceil((H-V.oy)/s);
  cx.lineWidth=1;
  const st=i=>i===0?"rgba(120,220,240,.5)":i%major===0?"rgba(140,160,200,.26)":"rgba(140,160,200,.09)";
  if(s>=7){
    for(let i=x0;i<=x1;i++){cx.strokeStyle=st(i);const X=Math.round(V.ox+(i-off)*s)+.5;cx.beginPath();cx.moveTo(X,0);cx.lineTo(X,H);cx.stroke()}
    for(let j=y0;j<=y1;j++){cx.strokeStyle=st(j);const Y=Math.round(V.oy+(j-off)*s)+.5;cx.beginPath();cx.moveTo(0,Y);cx.lineTo(W,Y);cx.stroke()}
  }else{
    cx.strokeStyle="rgba(120,220,240,.5)";
    const ox=Math.round(V.ox-off*s)+.5,oy=Math.round(V.oy-off*s)+.5;cx.beginPath();cx.moveTo(ox,0);cx.lineTo(ox,H);cx.moveTo(0,oy);cx.lineTo(W,oy);cx.stroke();
  }
}
function pieces(a,b,cuts){const o=[];let p=a;cuts.slice().sort((u,v)=>u[0]-v[0]).forEach(c=>{if(c[0]>p)o.push([p,c[0]]);p=Math.max(p,c[1])});if(p<b)o.push([p,b]);return o}
// blocks with a real hull (Industrial Dock): ONE roofless plan from the collider/mesh data: hall tint, port pods (green ports + bay numbers, display only), console, one connected wall outline with joined corners
function wallPlan(sh,dock,extra){   // extra: closing wall rects (shipyard open lateral edges), cached per combination   // walls in floor frame: bridge gaps < .5 between rects (flush end caps), add the missing corner squares (outer vertex chamfered)
  extra=extra||[];const ck=extra.join('|');sh._wps=sh._wps||{};if(sh._wps[ck])return sh._wps[ck];
  let w=sh.walls.concat(extra).map(a=>a.slice());const ov=(a0,a1,b0,b1)=>Math.min(a1,b1)-Math.max(a0,b0),E=.5;
  if(dock){   // dock-only clean-up of the long shaft bars (dock magic numbers: bar >= 15 wide, partition at x 20..24): small end caps merge into one flush, identical end; inner end runs to the partition's inner face (closes the doorway gap)
    const bars=w.filter(a=>a[2]-a[0]>=15),small=a=>a[2]-a[0]<3&&a[3]-a[1]<3,part=Math.min(...w.filter(a=>a[0]>=20&&a[0]<24&&a[3]-a[1]>=8).map(a=>a[0]));
    bars.forEach(b=>w.filter(small).forEach(c=>{if(c[0]>=b[2]-E&&c[0]-b[2]<E&&ov(b[1],b[3],c[1],c[3])>.3)b[2]=Math.max(b[2],c[2])}));
    const endX=Math.max(...bars.map(b=>b[2]));bars.forEach(b=>{b[2]=endX;if(b[0]>part&&b[0]-part<2)b[0]=part});
    w=w.filter(a=>!small(a)||a[0]<endX-3);   // caps are now part of the bars
  }
  for(let i=0;i<w.length;i++)for(let j=0;j<w.length;j++){if(i===j)continue;const A=w[i],B=w[j];
    if(B[0]>A[2]&&B[0]-A[2]<E&&ov(A[1],A[3],B[1],B[3])>.3){A[2]=B[0];if(Math.abs(A[1]-B[1])<.7&&Math.abs(A[3]-B[3])<.7){B[1]=A[1];B[3]=A[3]}}
    else if(B[1]>A[3]&&B[1]-A[3]<E&&ov(A[0],A[2],B[0],B[2])>.3)A[3]=B[1]}
  const corners=[],T=1.5e-3;
  w.forEach(H=>w.forEach(V=>{if(H===V||H[3]-H[1]>=H[2]-H[0]||V[3]-V[1]<=V[2]-V[0])return;
    const left=Math.abs(H[2]-V[0])<T,right=Math.abs(H[0]-V[2])<T,above=Math.abs(H[3]-V[1])<T,below=Math.abs(H[1]-V[3])<T;
    if(!(left||right)||!(above||below))return;
    const tx=left?V[0]:V[2],ty=above?H[3]:H[1],bx=[V[0],H[1],V[2],H[3]];
    corners.push({box:bx,out:[bx[0]+bx[2]-tx,bx[1]+bx[3]-ty]})}));
  if(!dock)w.forEach(H=>w.forEach(V=>{if(H===V||H[3]-H[1]>=H[2]-H[0]||V[3]-V[1]<=V[2]-V[0])return;   // overlapping wall bars (elevator): the missing outer corner square, chamfered like a station corner
    const e=.01;if(Math.min(H[2],V[2])-Math.max(H[0],V[0])<=e||Math.min(H[3],V[3])-Math.max(H[1],V[1])<=e)return;
    const xr=V[0]<H[0]-e?[V[0],H[0],V[0]]:V[2]>H[2]+e?[H[2],V[2],V[2]]:null,yr=H[1]<V[1]-e?[H[1],V[1],H[1]]:H[3]>V[3]+e?[V[3],H[3],H[3]]:null;
    if(xr&&yr)corners.push({box:[xr[0],yr[0],xr[1],yr[1]],out:[xr[2],yr[2]]})}));
  return sh._wps[ck]={w,corners};
}
// interior of a closed wall outline, shape frame: raster (0.1) of the wall union + closing walls + door-gap seals + collinear gap seals (<= 7), flood from outside, the rest = interior as merged rects. Cached per shape.
function interiorRects(sh,dock){
  if(sh._in)return sh._in;const RS=.1,wp=wallPlan(sh,dock,sh.chain?Object.values(sh.chain.closing):[]),S=wp.w.concat(wp.corners.map(c=>c.box));
  (sh.gaps||[]).forEach(g=>S.push(g[0]==="W"||g[0]==="E"?[g[1]-.1,g[2],g[3]+.1,g[4]]:[g[1],g[2]-.1,g[3],g[4]+.1]));   // door gaps: sealed (the opening leads to the neighbour, not into the hatch)
  wp.w.forEach(A=>wp.w.forEach(B=>{if(A===B)return;const hz=A[2]-A[0]>A[3]-A[1]&&B[2]-B[0]>B[3]-B[1],vt=A[3]-A[1]>=A[2]-A[0]&&B[3]-B[1]>=B[2]-B[0];
    if(hz&&Math.abs(A[1]-B[1])<.3&&Math.abs(A[3]-B[3])<.3&&B[0]-A[2]>.05&&B[0]-A[2]<=7)S.push([A[2],A[1],B[0],A[3]]);
    if(vt&&Math.abs(A[0]-B[0])<.3&&Math.abs(A[2]-B[2])<.3&&B[1]-A[3]>.05&&B[1]-A[3]<=7)S.push([A[0],A[3],A[2],B[1]]);
    // parallel bars whose ends line up (channel mouth / shaft end): seal across that end, <= 7 apart
    if(hz&&B[1]-A[3]>.05&&B[1]-A[3]<=7&&Math.min(A[2],B[2])-Math.max(A[0],B[0])>2){if(Math.abs(A[2]-B[2])<.3)S.push([A[2]-.4,A[3],A[2],B[1]]);if(Math.abs(A[0]-B[0])<.3)S.push([A[0],A[3],A[0]+.4,B[1]])}
    if(vt&&B[0]-A[2]>.05&&B[0]-A[2]<=7&&Math.min(A[3],B[3])-Math.max(A[1],B[1])>2){if(Math.abs(A[3]-B[3])<.3)S.push([A[2],A[3]-.4,B[0],A[3]]);if(Math.abs(A[1]-B[1])<.3)S.push([A[2],A[1],B[0],A[1]+.4])}}));
  const x0=Math.min(...S.map(r=>r[0]))-1,y0=Math.min(...S.map(r=>r[1]))-1,nx=Math.ceil((Math.max(...S.map(r=>r[2]))+1-x0)/RS),ny=Math.ceil((Math.max(...S.map(r=>r[3]))+1-y0)/RS),g=new Uint8Array(nx*ny);   // 1 solid, 2 outside
  S.forEach(r=>{for(let j=Math.ceil((r[1]-y0)/RS-.5);j<=Math.floor((r[3]-y0)/RS-.5);j++)for(let i=Math.ceil((r[0]-x0)/RS-.5);i<=Math.floor((r[2]-x0)/RS-.5);i++)if(i>=0&&j>=0&&i<nx&&j<ny)g[j*nx+i]=1});
  const st=[0];g[0]=2;while(st.length){const c=st.pop(),i=c%nx,j=(c-i)/nx;[[1,0],[-1,0],[0,1],[0,-1]].forEach(([a,b])=>{const u=i+a,v=j+b;if(u>=0&&v>=0&&u<nx&&v<ny&&!g[v*nx+u]){g[v*nx+u]=2;st.push(v*nx+u)}})}
  const out=[];let prev=null;
  for(let j=0;j<ny;j++){const runs=[];for(let i=0;i<nx;i++)if(!g[j*nx+i]){let k=i;while(k<nx&&!g[j*nx+k])k++;runs.push([i,k]);i=k}
    const key=runs.join(";");if(prev&&prev.key===key)prev.rows++;else{prev={key,runs,j,rows:1};out.push(prev)}}
  return sh._in=out.flatMap(p=>p.runs.map(([a,b])=>[x0+a*RS,y0+p.j*RS,x0+b*RS,y0+(p.j+p.rows)*RS])).concat(sh.chain?Object.values(sh.chain.closing):[]);   // closing-wall strips count as interior: with an attached neighbour there is no wall there and the hatch runs on, drawn closing walls cover it
}
// grey no-build hatch of a shaped block, clipped to its enclosed interior (Industrial Dock: minus the buildable floor box; Command Module / Blueprint Unit: inside the ring circle)
// hatch rects (shape frame): interior; a ports block (dock, drone bay) hatches its wall gap on the port side out to the port edge (u=0), the buildable strip in front of the ports stays outside
function hatchRects(sh,dock){return interiorRects(sh,dock).concat(sh.hatchAdd||[]).map(r=>{const q=r.slice();if(sh.entrance&&sh.entrance.kind==="ports"){if(q[0]>0&&q[0]<=.5)q[0]=0;if(q[2]>0&&q[2]<=.5)q[2]=0}return q})}
function hatchShape(b,t,s){
  const sh=t.sh,P=(u,v)=>t.f(u,v).map((n,i)=>i?V.oy+n*s:V.ox+n*s);cx.save();cx.beginPath();
  if(sh.hatch==="ring"){const[a,c]=P(sh.ring.c[0],sh.ring.c[1]);cx.arc(a,c,sh.ring.ri*s,0,2*Math.PI)}
  else hatchRects(sh,SHIPEND(b)).forEach(r=>{const p=P(r[0],r[1]),q=P(r[2],r[3]);cx.rect(Math.min(p[0],q[0]),Math.min(p[1],q[1]),Math.abs(q[0]-p[0]),Math.abs(q[1]-p[1]))});
  cx.clip();
  const fr=SHIPEND(b)&&floorRect(b);if(fr){cx.beginPath();cx.rect(0,0,W,H);cx.rect(V.ox+fr.x*s,V.oy+fr.y*s,fr.w*s,fr.h*s);cx.clip("evenodd")}
  nbHatch(0,0,W,H,false);cx.restore();
}
function drawShapeFloor(A,s,wo){   // wo: walls only (tall block seen from a level above its base)
  const X=x=>Math.round(V.ox+x*s),Y=y=>Math.round(V.oy+y*s),ST="rgba(150,165,190,.6)",WF="#262e3c";
  A.floors.forEach(r=>{if(r.w!=null&&!vis(V.ox+(r.x-24)*s,V.oy+(r.y-24)*s,(r.w+48)*s,(r.h+48)*s))return;   // off screen (a shape reaches at most ~24 cells past its floor)
    const b=r.b,t=shapeTf(b);if(!t)return;
    const sh=t.sh,dock=SHIPEND(b),tr=(a,c,e,g)=>{const[p,q]=t.f(a,c),[u,v]=t.f(e,g);return{x:Math.min(p,u),y:Math.min(q,v),w:Math.abs(u-p),h:Math.abs(v-q)}};
    const rc=(q,f,g=0)=>{cx.fillStyle=f;const x0=X(q.x),y0=Y(q.y);cx.fillRect(x0-g,y0-g,X(q.x+q.w)-x0+2*g,Y(q.y+q.h)-y0+2*g)};
    if(!wo&&(dock||r.w!=null)&&sh.hatch)hatchShape(b,t,s);   // floored blocks (dock, elevator): hatch behind the shape   // Industrial Dock: grey hatch inside the walls, minus the buildable floor box, behind everything
    const d=def(b.cls),R0=floorRect(b),hall=dock?tr(0,0,Math.min(...sh.walls.filter(w=>w[0]>=20&&w[0]<24&&w[3]-w[1]>=8).map(w=>w[0])),d.fh):R0&&{x:R0.x,y:R0.y,w:R0.w,h:R0.h};   // dock: hall up to the partition (shaft beyond); other blocks: whole floor; no-floor blocks: no tint
    if(!wo&&hall&&!sh.polys)rc(hall,"rgba(150,190,230,.08)");   // hall interior (floor tint, as the floor itself)
    // pods (dock only): one per decoded port cell (1 cell, contiguous), x extent from the arm mesh rows of that cell
    const pods=!dock?[]:podsOf(sh,tr);
    const marks=dock?pods:sh.ports.map(([bay,x,y])=>({bay,x,y}));   // port markers: dock = one per pod (numbered); other shapes = one per SHAPES port (unnumbered)
    const props=sh.props.map(a=>tr(...a));
    // ring (Command Module / Blueprint Unit): true annulus with the door opening cut flush at the gap edges (horizontal ends), from the fitted circle radii
    const rg=sh.ring,ringPath=()=>{const[ccx,ccy]=t.f(rg.c[0],rg.c[1]).map((n,i)=>i?V.oy+n*s:V.ox+n*s),base=({E:0,S:1,W:2,N:3})[rg.gap.side]*Math.PI/2+(b.rot&3)*Math.PI/2,ao=Math.asin(rg.gap.half/rg.ro),ai=Math.asin(rg.gap.half/rg.ri);
      cx.beginPath();cx.arc(ccx,ccy,rg.ro*s,base+ao,base-ao+2*Math.PI);cx.arc(ccx,ccy,rg.ri*s,base-ai+2*Math.PI,base+ai,true);cx.closePath()};
    if(rg){ringPath();cx.fillStyle=ST;cx.strokeStyle=ST;cx.lineWidth=2;cx.stroke();cx.fill()}
    if(!wo){props.forEach(q=>rc(q,ST,1));props.forEach(q=>rc(q,"#3b4659"));}
    if(rg&&!wo){ringPath();cx.fillStyle="#3b4659";cx.fill()}
    if(!wo){pods.forEach(p=>rc(p.q,ST,1));pods.forEach(p=>rc(p.q,"#2c3648"));}
    // walls: strokes (grown 1px) under all fills = outline of the union only
    const wp=wallPlan(sh,dock,sh.chain?chainOpenEdges(b).map(k=>sh.chain.closing[k]):[]),wr=wp.w.map(a=>tr(...a)),poly=wp.corners.map(c=>{const[x0,y0,x1,y1]=c.box,o=c.out,k=Math.min(x1-x0,y1-y0)*.6;
      return[[x0,y0],[x1,y0],[x1,y1],[x0,y1]].flatMap(v=>{if(v[0]!==o[0]||v[1]!==o[1])return[v];const dx=v[0]===x0?1:-1,dy=v[1]===y0?1:-1;const pr=[[v[0]+dx*k,v[1]],[v[0],v[1]+dy*k]];return dx===dy?pr.reverse():pr}).map(v=>t.f(...v).map((n,i)=>Math.round(i?V.oy+n*s:V.ox+n*s)))});
    const path=pg=>{cx.beginPath();pg.forEach((v,i)=>i?cx.lineTo(v[0],v[1]):cx.moveTo(v[0],v[1]));cx.closePath()};
    wr.forEach(q=>rc(q,ST,1));poly.forEach(pg=>{path(pg);cx.fillStyle=ST;cx.strokeStyle=ST;cx.lineWidth=2;cx.stroke();cx.fill()});
    wr.forEach(q=>rc(q,WF));poly.forEach(pg=>{path(pg);cx.fillStyle=WF;cx.fill()});
    if(s>=10&&!wo)bayRects(b).forEach(q=>{const x0=X(q.x),y0=Y(q.y);bayBox(b,q.i,x0,y0,X(q.x+q.w)-x0,Y(q.y+q.h)-y0)});
    // ports (display only): green bar on each port's edge (dock: pod floor-facing edge), bay number only on numbered ports
    if(s>=6&&!wo){const Ln=Math.min(.6*s,18),Tk=Math.min(5,Math.max(3,.2*s)),odd=b.rot&1;cx.save();cx.lineWidth=1;cx.strokeStyle="rgba(0,0,0,.75)";
      marks.forEach(p=>{const[ex,ey]=t.f(p.x,p.y).map((n,i)=>i?V.oy+n*s:V.ox+n*s),w=odd?Ln:Tk,h=odd?Tk:Ln;
        cx.fillStyle="hsl(140,70%,48%)";cx.fillRect(ex-w/2,ey-h/2,w,h);cx.strokeRect(ex-w/2+.5,ey-h/2+.5,w-1,h-1)});
      (sh.iports||[]).forEach(([sd,x,y])=>{const[ex,ey]=t.f(x,y).map((n,i)=>i?V.oy+n*s:V.ox+n*s),v=("EW".includes(sd))!==!!odd,w=v?Tk:Ln,h=v?Ln:Tk;   // info ports (elevator): same bar, vertical on E/W sides, display only
        cx.fillStyle="hsl(140,70%,48%)";cx.fillRect(ex-w/2,ey-h/2,w,h);cx.strokeRect(ex-w/2+.5,ey-h/2+.5,w-1,h-1)});
      if(s>=10){cx.font="600 "+Math.min(13,Math.max(9,s*.6))+"px system-ui,sans-serif";cx.textAlign="center";cx.textBaseline="middle";cx.fillStyle="rgba(255,255,255,.9)";
        const bm=Math.max(...marks.map(p=>p.bay||0));marks.forEach(p=>{if(p.bay==null)return;const[tx,ty]=t.f(p.x+1,p.y).map((n,i)=>i?V.oy+n*s:V.ox+n*s);cx.fillText(String(dock?bm+1-p.bay:p.bay),tx,ty)})}
      cx.restore()}
  });
}
const BAYHIT=[];   // dock bay number labels of the last paint: {b,i (0-based filter slot),x,y screen px}
function paintFloorBase(s){
  const LB=[],A=typeof HAR==="function"?HAR(layer):areas(layer),R=(r,f)=>f(V.ox+r.x*s,V.oy+r.y*s,r.w*s,r.h*s),T=.5;   // HAR: the areas() result cached per block set (it was rebuilt on every paint)
  if(LOWD()){cx.fillStyle="rgba(48,60,76,.95)";A.floors.forEach(r=>{const x=V.ox+r.x*s,y=V.oy+r.y*s,w=r.w*s,h=r.h*s;if(x>W||y>H||x+w<0||y+h<0)return;cx.fillRect(x,y,w,h)});return A}   // zooming / panning a big factory: plain floor rects, the full floor comes back 160 ms after the last frame
  // gap strips: only between two facing floor blocks; strip = the distance between their SHELLS, long axis = overlap of their shells
  if(!A.strips){   // the gap strips are found once per areas() result (they were rebuilt on every paint)
    const SH=A.floors.map(r=>{const Q=((def(r.b.cls)||{}).floorInset)||0;return{r,x:r.x-Q,y:r.y-Q,w:r.w+2*Q,h:r.h+2*Q}}),st=[];
    const own2=new Map();SH.forEach(e=>{const d=fcell(e.r.b);for(let i=0;i<d.cw;i++)for(let j=0;j<d.ch;j++)own2.set((d.cx+i)+","+(d.cy+j),e)});
    SH.forEach(e=>{const d=fcell(e.r.b),seen=new Set();
      const put=(nb,ax)=>{if(!nb||nb===e||seen.has(nb))return;seen.add(nb);if(!passage(e.r.b,nb.r.b,ax==="x"?0:1))return;   // no door passage (corridor long side, no matching door): no tint between the blocks
        if(ax==="x"){if(nb.x<=e.x+e.w)return;const y0=Math.max(e.y,nb.y),y1=Math.min(e.y+e.h,nb.y+nb.h);if(y1<=y0)return;st.push({x:e.x+e.w,y:y0,w:nb.x-(e.x+e.w),h:y1-y0})}
        else{if(nb.y<=e.y+e.h)return;const x0=Math.max(e.x,nb.x),x1=Math.min(e.x+e.w,nb.x+nb.w);if(x1<=x0)return;st.push({x:x0,y:e.y+e.h,w:x1-x0,h:nb.y-(e.y+e.h)})}};
      for(let j=0;j<d.ch;j++)put(own2.get((d.cx+d.cw)+","+(d.cy+j)),"x");
      for(let i=0;i<d.cw;i++)put(own2.get((d.cx+i)+","+(d.cy+d.ch)),"y");
    });A.strips=st}
  cx.fillStyle="rgba(70,80,100,.5)";
  A.strips.forEach(q=>R(q,(X,Y,W2,H2)=>{if(vis(X,Y,W2,H2))cx.fillRect(X,Y,W2,H2)}));
  A.floors.forEach(r=>{
    const T=.5,Q=((def(r.b.cls)||{}).floorInset)||0,sx=r.x-Q,sy=r.y-Q,sw=r.w+2*Q,sn=r.h+2*Q;
    if(!vis(V.ox+(sx-T)*s-4,V.oy+(sy-T)*s-4,(sw+2*T)*s+8,(sn+2*T)*s+8))return;   // off screen
    const noShape=!shapeTf(r.b);   // shell = floor + inset ring (elevator 1): same 0.5 wall band as a station
    const x=V.ox+r.x*s,y=V.oy+r.y*s,w=r.w*s,h=r.h*s,c=catOf(r.b),pr=polyRects(r.b);   // pr: real polygon floor (Corner): cut cells stay dark
    if(Q){cx.fillStyle="rgba(150,190,230,.08)";R({x:sx,y:sy,w:sw,h:sn},(X,Y,W2,H2)=>cx.fillRect(X,Y,W2,H2))}   // inset ring inside the shell: floor colour
    cx.fillStyle="rgba(150,190,230,.08)";if(pr)pr.ok.forEach(q=>R(q,(X,Y,W2,H2)=>cx.fillRect(X,Y,W2,H2)));else cx.fillRect(x,y,w,h);
    if(!r.known)hatch(x,y,w,h);
    cx.lineWidth=1;cx.strokeStyle=`hsla(${hue(c)},70%,70%,.5)`;if(!pr)cx.strokeRect(x+.5,y+.5,w-1,h-1);
    // walls: dark band outside the floor edge, gaps at the doors
    wallBands([r],s);
    if(w>70&&!PLC_PREV)LB.push(()=>{const d=def(r.b.cls);note(`${lab(d)}  ${r.w}×${r.h}`+(r.known?(r.guess?" · floor !?":""):" · floor unknown !?")+(doorTxt(r.b)?" · "+doorTxt(r.b):""),x,y,w);if(!((def(r.b.cls)||{}).elevator&&!def(r.b.cls).elevator.hid))nameTag(r.b,x,y,w)});   // drawn after the shapes: wall corners must not hide the label
  });
  drawShapeFloor(A,s);LB.forEach(f=>f());
  const NF=lyBlocks().nf;
  NF.forEach(b=>{const r=nfOut(b);cx.lineWidth=1;cx.strokeStyle=`hsla(${hue(catOf(b)||"")},70%,70%,.3)`;cx.strokeRect(V.ox+r.x*s+.5,V.oy+r.y*s+.5,r.w*s-1,r.h*s-1)});   // faint tile outline: the shape sits inside its block cell
  NF.forEach(b=>{const t=shapeTf(b);if(t&&t.sh.hatch)return hatchShape(b,t,s);const r=nfRect(b);nbHatch(V.ox+r.x*s,V.oy+r.y*s,r.w*s,r.h*s,true)});   // grey no-build hatch on the whole tile, behind the shape
  drawShapeFloor({floors:NF.map(b=>({b}))},s);   // nofloor blocks (solar, turret, drone bay): roofless collider plan, no floor tint
  NF.forEach(b=>{const r=nfOut(b),w=r.w*s;{if(w>70)note(`${lab(def(b.cls))}  ${r.w}×${r.h}`,V.ox+r.x*s,V.oy+r.y*s,w);nameTag(b,V.ox+r.x*s,V.oy+r.y*s,w)}});   // label like floor blocks: name + tile size, top-left
  A.floors.forEach(r=>{const Q=((def(r.b.cls)||{}).floorInset)||0;if(!Q)return;   // elevator: ring cells inside the door slot are open buildable floor
    cx.fillStyle="rgba(150,190,230,.08)";
    for(let ed=0;ed<4;ed++)r.cuts[ed].forEach(([a0,a1])=>{const v=ed%2===0,ring=ed===0?{x:r.x+r.w,y:a0,w:Q,h:a1-a0}:ed===2?{x:r.x-Q,y:a0,w:Q,h:a1-a0}:ed===1?{x:a0,y:r.y+r.h,w:a1-a0,h:Q}:{x:a0,y:r.y-Q,w:a1-a0,h:Q};R(ring,(X,Y,W2,H2)=>cx.fillRect(X,Y,W2,H2))});
  });
  A.blocked.forEach(e=>R(e,(x,y,w,h)=>{
    cx.fillStyle="rgba(255,70,70,.14)";cx.fillRect(x,y,w,h);hatch(x,y,w,h,"rgba(255,110,110,.5)");
    cx.save();cx.setLineDash([5,3]);cx.lineWidth=1.5;cx.strokeStyle="hsl(0,75%,62%)";cx.strokeRect(x+.5,y+.5,w-1,h-1);cx.restore();
    if(w>60)note("Elevator shaft: no build",x,y,w,"hsl(0,80%,78%)");
    if(e.b&&e.b.nm&&w>=40){   // elevator name, centred on the shaft
      cx.save();cx.beginPath();cx.rect(x+2,y+2,w-4,h-4);cx.clip();
      const fs=Math.min(18,Math.max(11,w/9));cx.font="bold "+fs+"px system-ui,sans-serif";cx.textAlign="center";cx.textBaseline="middle";
      let t=e.b.nm;while(t.length>1&&cx.measureText(t).width>w-10)t=t.slice(0,-1);if(t!==e.b.nm)t+="…";
      cx.shadowColor="rgba(0,0,0,.9)";cx.shadowBlur=4;cx.fillStyle="#fff";cx.fillText(t,x+w/2,y+h/2);cx.restore();
    }
  }));
  A.doors.forEach(r=>R(r,(x,y,w,h)=>{
    cx.save();
    if(!r.open){cx.fillStyle="rgba(150,60,60,.5)";cx.fillRect(x,y,w,h);cx.strokeStyle="rgba(255,120,120,.9)";cx.lineWidth=1.5;cx.strokeRect(x+.5,y+.5,w-1,h-1)}
    else{cx.fillStyle="rgba(160,170,190,.07)";cx.fillRect(x,y,w,h);cx.strokeStyle="rgba(190,200,220,.5)";cx.lineWidth=1.5;cx.setLineDash([4,3]);cx.strokeRect(x+.5,y+.5,w-1,h-1)}   // an opening: connected or not it looks the same (grey dashed); a door is a Doorway Wall buildable
    cx.restore();
  }));
  A.mis.forEach(r=>R(r,(x,y,w,h)=>{cx.save();cx.fillStyle="rgba(255,70,70,.9)";cx.fillRect(x,y,w,h);cx.restore();if(w>60)note("needs Station Adapter",x,y+h/2,w,"hsl(0,80%,78%)")}));   // large connector next to a normal block: no doorway
  return A;
}
let LKC=null,LKP=false,PK="";   // links() cache persists across paints, keyed by layer + block-set key
const linksC=L=>{if(!LKP)return links(L);if(!LKC||LKC.L!==L||LKC.k!==PK)LKC={L,k:PK,K:links(L)};return LKC.K};
// underground belt tunnel: thin dashed line (dark halo + light core) entrance centre -> exit centre; the gap cells stay free.
// pts (optional) = the drawn polyline: centre, offset start, offset end, centre (the tunnel runs beside the belt direction line, see ugSide)
function ugLine(a,b,s,over,pv,col,pts){
  pts=pts||[a,b];cx.save();cx.lineCap="round";cx.lineJoin="round";cx.beginPath();cx.moveTo(pts[0][0],pts[0][1]);pts.slice(1).forEach(p=>cx.lineTo(p[0],p[1]));
  const lw=pts.length>2?Math.max(1.5,s*.06):Math.max(2,s*.1);cx.strokeStyle="rgba(0,0,0,.55)";cx.lineWidth=lw+(pts.length>2?1.5:Math.max(1,s*.04)+2);cx.stroke();   /* offset tunnels: thinner, so the outer tracks fit in the cell */
  cx.setLineDash(pv?[2,Math.max(4,s*.2)]:[Math.max(4,s*.3),Math.max(3,s*.2)]);cx.strokeStyle=over?"hsl(0,85%,65%)":col||(pv?"hsl(215,95%,62%)":"hsl(190,90%,72%)");cx.lineWidth=lw;cx.stroke();
  if(pts.length>2&&!pv){const p=pts[1],q=pts[pts.length-2],mx=(p[0]+q[0])/2,my=(p[1]+q[1])/2,an=Math.atan2(q[1]-p[1],q[0]-p[0]),r=Math.max(3,Math.min(s*.1,8)),co=Math.cos(an),si=Math.sin(an);   // arrowhead mid-tunnel: its direction
    cx.setLineDash([]);cx.beginPath();cx.moveTo(mx+r*co,my+r*si);cx.lineTo(mx-r*co+.7*r*si,my-r*si-.7*r*co);cx.lineTo(mx-r*co-.7*r*si,my-r*si+.7*r*co);cx.closePath();
    cx.lineWidth=2;cx.strokeStyle="rgba(0,0,0,.6)";cx.stroke();cx.fillStyle=over?"hsl(0,85%,65%)":col||"hsl(190,90%,72%)";cx.fill()}
  if(col){cx.setLineDash([]);cx.fillStyle=col;(pts.length>2?[pts[1],pts[pts.length-2]]:[a,b]).forEach(p=>{cx.beginPath();cx.arc(p[0],p[1],Math.max(3,s*.12),0,7);cx.fill()})}   // overlapping pair: coloured ends
  cx.restore();
}
// all underground pairs of the block set + the overlap index of each (found once per block set; drawing only culls)
function ugDrawList(){const L=lyBlocks();if(L.ugd)return L.ugd;
  // side by direction: east / south tunnels run over (left of) the belt line, west / north ones under (right of) it, so two tunnels going opposite
  // ways on one line are always split. Same direction on one line (any tier): a tunnel that overlaps or touches (end to end) the previous one on
  // its track moves one track further out (-1, -2, -3 / +1, +2, +3) with its own colour, instead of merging into one line
  const ps=ugPairs(L.v),by=new Map(),out=ps.map(q=>{const[dx]=DIR[q.u.rot],a=dx?q.u.x:q.u.y,b=dx?q.t.x:q.t.y,z={q,lo:Math.min(a,b),hi:Math.max(a,b),key:(dx?"h":"v")+(dx?q.u.y:q.u.x)+((q.u.rot&3)<2?"+":"-")};
    (by.get(z.key)||by.set(z.key,[]).get(z.key)).push(z);return z});
  const TR=[1,2,3];
  by.forEach(l=>{l.sort((p,q)=>p.lo-q.lo||q.hi-p.hi);const end=new Map(),sg=(l[0].q.u.rot&3)<2?-1:1;
    l.forEach(z=>{const t=TR.find(t=>!(end.get(t)>=z.lo-1))||TR[TR.length-1];z.side=sg*t;z.tk=t-1;end.set(t,Math.max(end.get(t)??-1e9,z.hi))})});
  L.ugs=new Map();out.forEach(z=>{L.ugs.set(z.q.u.id,z.side);L.ugs.set(z.q.t.id,z.side)});
  return L.ugd=out.map(z=>({q:z.q,k:z.tk?z.tk:-1,side:z.side}))}
const ugSide=id=>{const L=lyBlocks();if(!L.ugs)ugDrawList();return L.ugs.get(id)||-1};
const ugPts=(a,b,rot,side,s)=>{const[dx]=DIR[rot&3],o=Math.sign(side)*s*Math.min(.4,.16+.12*(Math.abs(side)-1)),   /* every track stays inside its row of cells (max 0.4 of a cell from the centre) */f=p=>dx?[p[0],p[1]+o]:[p[0]+o,p[1]];return[a,f(a),f(b),b]};
function drawUG(s){
  if(s<ARROW_MIN_S||LOWD())return;   // zoomed out: same threshold as the belt arrows
  const c=b=>[V.ox+(b.x+.5)*s,V.oy+(b.y+.5)*s];
  ugDrawList().forEach(({q,k,side})=>{const a=c(q.u),b=c(q.t);if(!vis(Math.min(a[0],b[0])-s,Math.min(a[1],b[1])-s,Math.abs(a[0]-b[0])+2*s,Math.abs(a[1]-b[1])+2*s))return;
    const pts=ugPts(a,b,q.u.rot,side,s);
    if(k<0){ugLine(a,b,s,q.n>q.max,false,null,pts);return}
    ugLine(a,b,s,q.n>q.max,false,["","hsl(130,75%,58%)","hsl(25,90%,62%)"][k],pts)});   // further tracks (a same-direction neighbour on the line): own colour
}
// Layout view: a block spanning several levels (catalog `levels`) shows on every level it covers
const lvDist=b=>layer<b.h?b.h-layer:Math.max(0,layer-(b.h+lvl(b)-1));   // levels between the viewed level and the nearest level the block covers (ghost layers count a tall block from its nearest storey)
const onLv=b=>b.h===layer||(view!=="F"&&b.h<layer&&layer<b.h+lvl(b));
let LYB=null;function lyBlocks(){const k=PK+"|"+layer+"|"+view;if(!LYB||LYB.k!==k){const all=S.blocks.filter(onLv);LYB={k,all,v:all.filter(inView),nm:all.filter(b=>!inView(b)),nf:all.filter(b=>!isM(b)&&nfRect(b))}}return LYB}
// F view of a big factory: only the blocks near the viewport (bucket grid of 64 cells built once per block set); m = margin in px
function vpBlocks(m){
  const L=lyBlocks(),v=L.v;if(view!=="F"||v.length<3000)return v;
  if(!L.g){const g=new Map();let mw=1,mh=1;v.forEach((b,i)=>{const d=dim(b);if(d.w>mw)mw=d.w;if(d.h>mh)mh=d.h;const k=(b.x>>6)+","+(b.y>>6);let a=g.get(k);if(!a)g.set(k,a=[]);a.push(i)});L.g=g;L.mw=mw;L.mh=mh}
  const s=sc(),mg=Math.ceil(m/s)+1,f=n=>Math.floor(n/64),ix=[];
  for(let i=f(-V.ox/s-mg-L.mw);i<=f((W-V.ox)/s+mg);i++)for(let j=f(-V.oy/s-mg-L.mh);j<=f((H-V.oy)/s+mg);j++){const a=L.g.get(i+","+j);if(a)for(const n of a)ix.push(n)}
  const r=ix.sort((a,b)=>a-b).map(n=>v[n]);r.tot=v.length;return r}
const tallLabels=()=>{const A=tallAbove();return A.floors.concat(A.nfb.map(b=>({...nfOut(b),b})))};
let TLB=null;function tallAbove(){const k=PK+"|"+layer;if(!TLB||TLB.k!==k)TLB={k,v:areas(layer,true)};return TLB.v}
// wall bands (dark, outside the floor edge, gaps at the doors) of block floors without a decoded shape: same as paintFloorBase
function wallBands(fl,s){const T=.5,R=(r,f)=>f(V.ox+r.x*s,V.oy+r.y*s,r.w*s,r.h*s);cx.fillStyle="#262e3c";cx.strokeStyle="rgba(150,165,190,.6)";cx.lineWidth=1;
  fl.forEach(r=>{if(shapeTf(r.b))return;const Q=((def(r.b.cls)||{}).floorInset)||0,sx=r.x-Q,sy=r.y-Q,sw=r.w+2*Q,sn=r.h+2*Q;
    for(let ed=0;ed<4;ed++){const v=ed%2===0,a0=(v?sy:sx)-T,a1=(v?sy+sn:sx+sw)+T;
      pieces(a0,a1,r.wcuts[ed]).forEach(([p,q])=>{const b=ed===0?{x:sx+sw,y:p,w:T,h:q-p}:ed===2?{x:sx-T,y:p,w:T,h:q-p}:ed===1?{x:p,y:sy+sn,w:q-p,h:T}:{x:p,y:sy-T,w:q-p,h:T};
        R(b,(X,Y,W2,H2)=>{cx.fillRect(X,Y,W2,H2);cx.strokeRect(X+.5,Y+.5,W2-1,H2-1)})})}})}
let GHB=null;function ghostBlocks(){const k=PK+"|"+view+"|"+layer;if(!GHB||GHB.k!==k)GHB={k,v:S.blocks.filter(b=>!onLv(b)&&inView(b))};return GHB.v}
let LBM=null;const lblk=id=>{if(!LBM)LBM=new Map(lyBlocks().all.map(b=>[b.id,b]));return LBM.get(id)};
const vis=(x,y,w,h)=>x<W&&y<H&&x+w>0&&y+h>0;
// static layer cache: only smFrame paints (USEB) read it; any other paint (edits, resize, export) repaints fresh and marks DIRTY
const OFFC={};let BASEFILL=false;
function cached(name,fn){
  if(!USEB)return fn();
  const k=[view,layer,V.ox,V.oy,V.z,W,H,dpr,PK,LK].join();let o=OFFC[name];
  if(!o||o.k!==k||DIRTY||o.c.width!==cv.width||o.c.height!==cv.height){
    // fill: draw on the main canvas exactly like a fresh paint, then copy the result out (copy is exact; drawing on a 2nd canvas is not)
    if(!o)o=OFFC[name]={c:document.createElement("canvas")};
    o.c.width=cv.width;o.c.height=cv.height;o.g=o.c.getContext("2d");o.k=k;
    o.st=fn();
    o.g.setTransform(1,0,0,1,0,0);o.g.drawImage(cv,0,0);
    BASEFILL=true;
    return;
  }
  RCT=o.st.RCT;CUR=o.st.CUR;
  cx.setTransform(1,0,0,1,0,0);cx.drawImage(o.c,0,0);cx.setTransform(dpr,0,0,dpr,0,0);
}
function paint(pk){
  tbSync();
  if(touchGhost()){hover=toCell(W/2,H/2);hoverIn=true;if(ugPend){ugPend.cur=hover;const en=S.blocks.find(b=>b.id===ugPend.id),g=ugDrag(ugPend);if(en&&g.n>1)en.rot=g.rot}}   // touch placing: the ghost is fixed at the canvas centre, the view pans under it
  if(MOB&&typeof mPlaceSync==="function")mPlaceSync();
  if(WHEEL_BLIT&&!touchGhost()&&ZW&&ZS&&!USEB&&!smOn()&&ZS.k===zsKey()){   // no blit while the simulation draws (its overlays would be scaled with the base)   // wheel frame: scaled copy of the last full paint (blocks unchanged: any other draw cleared ZS)
    const f=V.z/ZS.z;cx.setTransform(1,0,0,1,0,0);cx.clearRect(0,0,cv.width,cv.height);cx.drawImage(ZS.c,dpr*(V.ox-f*ZS.ox),dpr*(V.oy-f*ZS.oy),cv.width*f,cv.height*f);return}
  if(!USEB)DIRTY=true;LKP=true;PK=pk||blkKey();LBM=null;try{paint0()}finally{LKP=false;LBM=null;CUR=[]}
  if(view==="F"&&typeof HAR==="function")setTimeout(()=>{try{HAR(layer);HLK(layer);hit({x:-1e9,y:-1e9})}catch(e){}},50);   // hover tables are built right after a paint, not on the first mouse move
  if(WHEEL_BLIT&&!USEB&&!smOn()&&(!ZS||ZS.k!==zsKey())){   // the base is a clean paint: never a simulation frame (moving flow dots would be baked in and smear on zoom)
    if(!ZC||ZC.width!==cv.width||ZC.height!==cv.height){ZC=document.createElement("canvas");ZC.width=cv.width;ZC.height=cv.height}
    ZC.getContext("2d").drawImage(cv,0,0);ZS={c:ZC,z:V.z,ox:V.ox,oy:V.oy,k:zsKey()}}
}
let OUTC=null;
let FLAT_S=5;   // let: tests set FLAT_S=0 for exact block pixels. below this zoom (px per cell) blocks are batched as flat rects (no icon/arrow/label/door marks are drawn there anyway)
function drawBlocks(list,alpha,useSel){
  const s=sc(),flat=s<FLAT_S||(view==="L"&&list.length>300&&s<14),fl=new Map(),st=new Map(),full=[];   // Layout view with hundreds of blocks: flat rects up to 14px per cell (icons and labels cost ~0.1 ms per block)
  // big factories (thousands of pieces): belts, undergrounds and splitters are batched as flat rects up to ARROW_MIN_S (no direction arrows below it anyway) and skipped below 2px per cell;
  // the "outside the buildable floor" test (slow, per piece) is cached per block set
  const bigL=(list.tot||list.length)>3000,beltFlat=bigL&&s<ARROW_MIN_S;
  if(!OUTC||OUTC.k!==PK||OUTC.r!==RCT){OUTC={k:PK,r:RCT,m:new Map()}}
  const outC=b=>{let v=OUTC.m.get(b.id);if(v===undefined){v=outside(b,RCT);OUTC.m.set(b.id,v)}return v};
  list.forEach(b=>{
    const bf=beltFlat&&isBelt(b);
    if(bf&&(s<2||LOWD()))return;   // belts are skipped in the low-detail mode of a big factory (and below 2px per cell)
    const d=dim(b),x=V.ox+b.x*s,y=V.oy+b.y*s,w=d.w*s,h=d.h*s;
    if(x>W||y>H||x+w<0||y+h<0)return;
    if((!flat&&!bf)||(useSel&&sel.has(b.id)&&b.h===layer)||(isM(b)&&RCT&&b.h===layer&&outC(b))){full.push(b);return}
    const k=tileKey(b);
    let p=fl.get(k);if(!p)fl.set(k,p=new Path2D());p.rect(x,y,w,h);
    if(s>=3){let q=st.get(k);if(!q)st.set(k,q=new Path2D());q.rect(x+.5,y+.5,w-1,h-1)}
  });
  if(flat||beltFlat){
    fl.forEach((p,k)=>{cx.fillStyle=kFill(k,alpha*.8);cx.fill(p)});
    cx.lineWidth=1;st.forEach((q,k)=>{cx.strokeStyle=kStroke(k,alpha);cx.stroke(q)});
  }
  full.forEach(b=>drawBlock(b,alpha,useSel&&sel.has(b.id)));
}
function paint0(){
  cx.setTransform(dpr,0,0,dpr,0,0);cx.imageSmoothingEnabled=true;cx.imageSmoothingQuality="high";cx.clearRect(0,0,W,H);
  const s=sc(),F=view==="F";
  if(F&&SM&&SIM&&SIM.sig!==PK){simReset();SIM.sig=PK;smClkUp()}
  cached("base",()=>{
  RCT=null;
  BAYHIT.length=0;
  if(F)RCT=paintFloorBase(s).rects;
  if(F){const A2=tallAbove();if(A2.floors.length||A2.nfb.length){cx.save();wallBands(A2.floors,s);drawShapeFloor(A2,s,true);drawShapeFloor({floors:A2.nfb.map(b=>({...nfOut(b),b}))},s,true);cx.restore()   // tall block from a lower level: walls and door gaps only (no floor, ports or machines), nothing buildable
  }}
  grid(F?16:8,F?GRIDOFF:0);
  if($("ghost").checked){const gA=new Map();ghostBlocks().forEach(b=>{if(($("ghostAll").checked||lvDist(b)===1)&&vis(V.ox+b.x*s,V.oy+b.y*s,dim(b).w*s,dim(b).h*s)){const a=Math.max(.08,.3-.07*lvDist(b));let g=gA.get(a);if(!g)gA.set(a,g=[]);g.push(b)}});gA.forEach((g,a)=>drawBlocks(g,a,false))}
  const cur=vpBlocks(CULLM+20*s);CUR=cur;   // +20 cells: an underground pair (max 13 cells) is found whole at the screen edge
  drawBlocks(cur,.92,true);   // viewport cull inside drawBlocks
  if(F)tallLabels().forEach(r=>{const x=V.ox+r.x*s,y=V.oy+r.y*s,w=r.w*s;if(w>90&&vis(x,y,w,r.h*s)){cx.save();cx.shadowColor="rgba(0,0,0,.9)";cx.shadowBlur=3;cx.fillStyle="rgba(215,225,240,.95)";cx.font="11px system-ui,sans-serif";cx.textAlign="left";cx.textBaseline="top";cx.fillText(nameOf(r.b)+" - from level "+(r.b.h+1),x+5,y+4,w-8);cx.restore()}});   // label on top of everything, top-left like the floor labels   // viewport cull inside drawBlocks
  cx.fillStyle="rgba(255,60,60,.5)";
  // overlap marks: the duplicate cells of this layer, found once per paint key (all blocks; only the ones on screen are drawn, same pixels as before)
  let oh=0;S.blocks.forEach(a=>{if(a.h===layer){const d=dim(a);oh=(Math.imul(oh,31)+a.x*7+a.y*13+d.w*17+d.h*19)|0}});   // own signature (positions + current dims): stale red after a delete / rotation otherwise
  const OVK=layer+"|"+S.blocks.length+"|"+oh;
  if(!OVC||OVC.k!==OVK){const occ=new Set(),ov=[];S.blocks.forEach(a=>{if(a.h!==layer)return;const d=dim(a);for(let i=0;i<d.w;i++)for(let j=0;j<d.h;j++){const k=((a.x+i+32768)*65536+(a.y+j+32768))*2+(isM(a)?1:0);   // machines (floor cells) and blocks (block cells) are different grids: never compared
    if(occ.has(k))ov.push(a.x+i,a.y+j);else occ.add(k)}});OVC={k:OVK,ov}}
  for(let t=0;t<OVC.ov.length;t+=2){const X=V.ox+OVC.ov[t]*s,Y=V.oy+OVC.ov[t+1]*s;if(X<W&&Y<H&&X+s>0&&Y+s>0)cx.fillRect(X,Y,s,s)}
  return{RCT,CUR};
  });
  if(F&&smOn())drawSimMach(s);
  if(F&&BN&&(!LK||s<ARROW_MIN_S))drawBnCells(s);
  if(F&&LK&&s>=ARROW_MIN_S)drawLinks(s);   // live: flow links read sim state (smK) when sim is on
  if(F&&smOn())drawSimFull(s);
  if(F)drawUG(s);
  if(F&&ugPend&&ugPend.cls&&ugTool(def(ugPend.cls))){   // pending underground: blue dotted line + n / max, red when the second click would be refused
    const g=ugDrag(ugPend),c=b=>[V.ox+(b.x+.5)*s,V.oy+(b.y+.5)*s],a=c(g.a),b=c(g.b),ok=ugOk(g);
    if(g.n>1)ugLine(a,b,s,!ok,true);
    cx.save();cx.fillStyle=ok?"hsl(215,95%,75%)":"hsl(0,85%,70%)";cx.font="bold 12px system-ui,sans-serif";cx.textBaseline="bottom";cx.fillText(`${g.n} / ${def(ugPend.cls).maxApart}${ok?"":" invalid"}`,(a[0]+b[0])/2+6,(a[1]+b[1])/2-6);
    if(g.n>1){const px=V.ox+g.b.x*s,py=V.oy+g.b.y*s;cx.strokeStyle=ok?"hsl(215,95%,62%)":"hsl(0,85%,65%)";cx.setLineDash([3,3]);cx.lineWidth=1.5;cx.strokeRect(px+.5,py+.5,s-1,s-1)}
    cx.restore();
  }
  if(F&&smOn())drawBeltItems(s);
  if(F&&smOn())drawSimRouters(s);
  if(F&&window.EXO_LANES)drawExoLanes(s);
  if(F){drawPorts(s);drawBadges(s)}
  if(F){
    cx.save();cx.setLineDash([5,3]);cx.lineWidth=1.5;cx.strokeStyle="hsl(45,95%,62%)";cx.fillStyle="hsl(45,95%,62%)";cx.font="11px system-ui,sans-serif";cx.textBaseline="bottom";
    ugWarn().forEach((u,id)=>{
      const a=S.blocks.find(b=>b.id===id);if(!a||a.h!==layer)return;
      const ax=V.ox+(a.x+.5)*s,ay=V.oy+(a.y+.5)*s,bx=V.ox+(u.to.x+.5)*s,by=V.oy+(u.to.y+.5)*s;
      cx.beginPath();cx.moveTo(ax,ay);cx.lineTo(bx,by);cx.stroke();
      cx.fillText(`length ${u.n} > max ${u.max}`,(ax+bx)/2+4,(ay+by)/2-3);
    });
    cx.restore();
  }
  if(drag&&drag.k==="box"){
    const r=boxRect(),dl=mode==="del";cx.fillStyle=dl?"rgba(255,90,90,.15)":"rgba(120,220,240,.12)";cx.strokeStyle=dl?"rgba(255,90,90,.9)":"rgba(120,220,240,.9)";cx.lineWidth=1;
    cx.fillRect(r.x,r.y,r.w,r.h);cx.strokeRect(r.x+.5,r.y+.5,r.w,r.h);
  }else if(drag&&drag.k==="belt"){
    const d=def(active);
    beltCells(drag).forEach(c=>{const px=V.ox+c.x*s,py=V.oy+c.y*s;cx.fillStyle=kFill(beltKey(d)||d.category,.5);cx.fillRect(px,py,s,s);drawIcon(d,px,py,s,s,.8);arrow(px,py,s,s,c.rot,.9)});
  }else if(pasting&&pasting.pl&&!drag&&hoverIn){
    const pT=plT(pasting.pl,pasting.rot,pasting.fl),bs=pT.blocks.map(q=>({id:-1,cls:q.cls,x:hover.x+q.x,y:hover.y+q.y,h:layer,rot:q.rot||0}));
    bs.forEach(b=>{const d=dim(b);drawBlock(b,.45,false);entMark(b,V.ox+b.x*s,V.oy+b.y*s,.9,s,d.w*s,d.h*s,true)});
    cx.save();cx.fillStyle="hsla(45,95%,62%,.8)";
    pT.ms.forEach(m=>{const e=dim(m);cx.fillRect(V.ox+(hover.x+m.x/FC)*s,V.oy+(hover.y+m.y/FC)*s,e.w/FC*s,e.h/FC*s)});cx.restore();
    bs.forEach(b=>{const d=dim(b);if(nonM().some(o=>{if(!lvHit(o,b,layer))return false;const e=dim(o);return hitR({x:o.x,y:o.y,w:e.w,h:e.h},{x:b.x,y:b.y,w:d.w,h:d.h})})){cx.strokeStyle="hsl(0,85%,60%)";cx.lineWidth=2;cx.strokeRect(V.ox+b.x*s,V.oy+b.y*s,d.w*s,d.h*s)}});
  }else if(pasting&&!drag&&hoverIn){
    const kk=clip.some(q=>!isM(q))?FC:1,g=clipT(pasting.rot,pasting.fl).map(b=>({...b,x:b.x+(isM(b)?kk:1)*hover.x,y:b.y+(isM(b)?kk:1)*hover.y,h:layer})).filter(b=>view==="F"||!isM(b));
    g.forEach(b=>{drawBlock(b,.45,false);if(!isM(b)){const d=dim(b);entMark(b,V.ox+b.x*s,V.oy+b.y*s,.9,s,d.w*s,d.h*s,true)}});
    if(F)drawPorts(s,g.filter(isM));   // ports show the rotation
    if(noBuild(g.filter(isM).map(mItem))){cx.strokeStyle="hsl(0,85%,60%)";cx.lineWidth=2;g.forEach(b=>{const d=dim(b);cx.strokeRect(V.ox+b.x*s,V.oy+b.y*s,d.w*s,d.h*s)})}
  }else if(active&&(!drag||(MOB&&drag.k==="pan"))&&hoverIn){
    const d=def(active),dd=dimOf(d,placeRot),bw=dd.w,bh=dd.h,px=V.ox+hover.x*s,py=V.oy+hover.y*s;
    const gb={id:-1,cls:active,x:hover.x,y:hover.y,h:layer,rot:placeRot,pid:0},gsh=d.kind!=="m"&&view!=="F"&&s>=4&&shapeTf(gb);   // Layout: a shaped block previews with its real plan
    if(gsh)drawBlock(gb,.6,false);
    else{cx.fillStyle=kFill(beltKey(d)||d.category,.5);cx.fillRect(px,py,bw*s,bh*s);
    drawIcon(d,px,py,bw*s,bh*s,.8);
    if(d.directional)arrow(px,py,bw*s,bh*s,placeRot,.9)}
    if(F&&d.kind==="m")drawPorts(s,[{id:-1,cls:active,x:hover.x,y:hover.y,h:layer,rot:placeRot}]);   // ports show the rotation (splitter)
    if(d.kind!=="m"&&!gsh)entMark({id:-1,cls:active,x:hover.x,y:hover.y,h:layer,rot:placeRot},px,py,.9,s,bw*s,bh*s,true);   // doors/ports show which way the block is rotated
    cx.strokeStyle=d.kind==="m"&&noBuild([{id:-1,x:hover.x,y:hover.y,w:bw,h:bh,l:layer,belt:isBelt({cls:active})}])?"hsl(0,85%,60%)":d.kind==="m"&&RCT&&!onArea(hover.x,hover.y,bw,bh,RCT)?"hsl(45,95%,62%)":"#fff";
    if(!gsh){cx.setLineDash([5,4]);cx.lineWidth=1.5;cx.strokeRect(px+.5,py+.5,bw*s-1,bh*s-1);cx.setLineDash([])}
    if(touchGhost()){   // centre frame + ticks (the fixed placing point)
      const m=Math.max(6,s*.5);cx.save();cx.strokeStyle="hsl(190,90%,65%)";cx.lineWidth=1.5;cx.strokeRect(px-2.5,py-2.5,bw*s+5,bh*s+5);cx.beginPath();
      [[px+bw*s/2,py-2.5,0,-m],[px+bw*s/2,py+bh*s+2.5,0,m],[px-2.5,py+bh*s/2,-m,0],[px+bw*s+2.5,py+bh*s/2,m,0]].forEach(([x,y,a,b])=>{cx.moveTo(x,y);cx.lineTo(x+a,y+b)});cx.stroke();cx.restore();
      const tp2=tbPrev();if(tp2)tp2.forEach(c=>{const qx=V.ox+c.x*s,qy=V.oy+c.y*s;cx.fillStyle=kFill(beltKey(d)||d.category,.5);cx.fillRect(qx,qy,s,s);drawIcon(d,qx,qy,s,s,.8);arrow(qx,qy,s,s,c.rot,.9)})}
  }
  if(USEB&&BASEFILL){DIRTY=false;BASEFILL=false}
}
const boxRect=()=>({x:Math.min(drag.sx,drag.px),y:Math.min(drag.sy,drag.py),w:Math.abs(drag.px-drag.sx),h:Math.abs(drag.py-drag.sy)});

