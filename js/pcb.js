// PCB-style factory placer: puts a solver plan into the EXISTING station blocks of a level (their free floor), no fixed scheme.
// 1) nets: one per item (producers -> consumers), split into belt-capacity groups; raw inputs come from source containers, the goal goes to sink containers.
// 2) placement: constructive seed + simulated annealing over free floor positions (cost = net wire length + overall span), machines kept 1+ cells apart.
// 3) routing: A* maze routing per group on the floor grid (undergrounds = vias over obstacles); fan-in = side merges into the trunk upstream of
//    every split, fan-out = a trunk belt turned into a splitter downstream of every merge. Failed groups are routed first on the next pass (rip-up and
//    reroute, congestion history); after that the placement is redone with more spacing. Ports not used by a belt are switched off.
// Pure on the model (S.blocks, areas, portsOf); pcbApply writes the result into S.blocks with undo.
const PCB={belt:["DAT_ConveyorBelt","DAT_ConveyorBelt2","DAT_ConveyorBelt3"],spl:["DAT_Splitter","DAT_Splitter_2","DAT_Splitter_3"],ug:["DAT_UndergroundBelt","DAT_UndergroundBelt_2","DAT_UndergroundBelt_3"],box:"DAT_Container"};
const pcbRng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const PCB_PT=new Map();
const pcbPorts=cls=>{let p=PCB_PT.get(cls);if(!p){p=portsOf({cls,x:0,y:0,rot:0,id:-1}).map(q=>({key:q.key,x:q.x,y:q.y,nx:q.nx,ny:q.ny,tg:q.tg,dir:q.dir}));PCB_PT.set(cls,p)}return p};
const pcbPI=I=>I.pp||pcbPorts(I.cls);   // instance ports (miners carry their own)
const pcbDir=(dx,dy)=>DIR.findIndex(d=>d[0]===dx&&d[1]===dy);

// ---- free floor grid of level L. only = blocks to use (null = every block of the level)
function pcbGrid(L,only){
  only=(only||[]).filter(b=>b&&!isM(b)&&b.h===L&&floorRect(b));if(!only.length)only=null;   // selected blocks without a floor (drone bay, dock, solar...) are ignored; none left = the whole level
  const A=areas(L);let R=A.rects.filter(r=>r.w>0&&r.h>0);if(!R.length)return null;
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;R.forEach(r=>{x0=Math.min(x0,r.x);y0=Math.min(y0,r.y);x1=Math.max(x1,r.x+r.w);y1=Math.max(y1,r.y+r.h)});
  const W=x1-x0,H=y1-y0,N=W*H,free=new Uint8Array(N),res=new Uint8Array(N),idx=(x,y)=>x<x0||y<y0||x>=x1||y>=y1?-1:(y-y0)*W+(x-x0);
  const box=only&&only.length?only.map(b=>{const r=floorRect(b);return r&&{x:r.x-2,y:r.y-2,w:r.w+4,h:r.h+4}}).filter(Boolean):null;   // +2: the door gap next to a chosen block
  R.forEach(r=>{for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++){if(box&&!box.some(q=>x>=q.x&&x<q.x+q.w&&y>=q.y&&y<q.y+q.h))continue;free[idx(x,y)]=1}});
  const rect=(r,f)=>{for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++){const i=idx(x,y);if(i>=0)f(i)}};
  A.blocked.concat(A.nob).forEach(r=>rect(r,i=>free[i]=0));
  const mark=(x,y)=>{const i=idx(x,y);if(i>=0)res[i]=1};
  S.blocks.forEach(b=>{if(b.h!==L)return;
    if(isM(b)){const d=dim(b);rect({x:b.x,y:b.y,w:d.w,h:d.h},i=>free[i]=0);
      if(isBelt(b)){const D=DIR[b.rot&3];mark(b.x+D[0],b.y+D[1])}   // an existing belt would feed into a new piece there
      portsOf(b).forEach(p=>{if(p.en)mark(p.x+p.nx,p.y+p.ny)});return}   // live port of an existing machine: a new belt there would link to it
    const d=def(b.cls);if(d&&d.elevator)portsOf(b).forEach(p=>{if(p.en)mark(p.x+p.nx,p.y+p.ny)});
    if(rsOk(b.cls)){const t=shapeTf(b);if(t){const d=DIR[(2+(b.rot|0))&3];t.sh.ports.forEach(pt=>{const[px,py]=t.f(pt[1],pt[2]);mark(Math.floor(px+d[0]*.5),Math.floor(py+d[1]*.5))})}return}   // drone bay: only the cell in front of each port pulls its ore (a miner the plan uses gets these back for its own belts)
    const n=nfRect(b);if(n)rect({x:n.x-1,y:n.y-1,w:n.w+2,h:n.h+2},i=>res[i]=1);   // docks: belts beside a bay pull from it
  });
  let nFree=0;for(let i=0;i<N;i++)if(free[i]&&!res[i])nFree++;
  const fl=new Uint8Array(N);A.floors.flatMap(r=>{const pr=polyRects(r.b);return pr?pr.ok:[r]}).forEach(r=>rect(r,i=>{if(free[i])fl[i]=1}));   // block floor proper: doorways, open-side strips and the elevator ring are belt-only (the game refuses machines there)
  let nFl=0;for(let i=0;i<N;i++)if(fl[i]&&!res[i])nFl++;
  return{L,x0,y0,W,H,N,free,res,fl,idx,nFree:nFl,pin:new Int32Array(N),only};
}

// ---- miners (Mining Drone Bays) on level L: each output port is an endless source of the bay's ore at belt speed (model.js dockBelts).
// A port is free when nothing stands on the floor cell outside it. ore = the bay's set ore (kept, never switched) or null (not set: we may assign one).
const pcbOreId=k=>k?Object.keys(ITEMS).find(id=>id.slice(5).toLowerCase()===k)||null:null;
function pcbBays(L,G){
  const occ=new Set();S.blocks.forEach(b=>{if(b.h!==L||!isM(b))return;const d=dim(b);for(let i=0;i<d.w;i++)for(let j=0;j<d.h;j++)occ.add((b.x+i)+","+(b.y+j))});
  return S.blocks.filter(b=>b.h===L&&rsOk(b.cls)).map(b=>{const t=shapeTf(b);if(!t)return null;const d=DIR[(2+(b.rot|0))&3];
    const ports=t.sh.ports.map((pt,i)=>{const[px,py]=t.f(pt[1],pt[2]);return{key:"B"+i,x:Math.floor(px+d[0]*.5),y:Math.floor(py+d[1]*.5),nx:d[0],ny:d[1]}})
      .filter(p=>!occ.has(p.x+","+p.y)&&(!G||(c=>c>=0&&G.free[c])(G.idx(p.x,p.y))));
    return{b,ore:pcbOreId(b.rs),ports}}).filter(q=>q&&q.ports.length);
}
// raw ore demand of a plan vs the free miner ports: alloc [{bay,item,amt,assign}], short [{item,need,have,bays}] (bays = extra bays needed, 2 ports each)
function pcbMiners(R,bays,mk){for(let t=0;t<mk;t++){const m=pcbMiners1(R,bays,t);if(!m.short.length)return m}return pcbMiners1(R,bays,mk)}   // slowest belt tier the miners can do it with (Mk2+ only when bays are short)
function pcbMiners1(R,bays,mk){
  const cap=MKS[mk][1]*0.999,need=new Map();
  Object.values(R.plan.nodes).forEach(n=>{const k=n.item.slice(5).toLowerCase();if(!RSL.includes(k))return;const d=n.rate-(n.made||0);if(n.item!==R.item&&d>1e-6)need.set(n.item,d)});
  const free=bays.slice(),alloc=[],short=[];
  [...need].sort((a,b)=>b[1]-a[1]).forEach(([it,d])=>{let left=d;
    const take=q=>{if(left<=1e-6)return;const amt=Math.min(left,q.ports.length*cap);alloc.push({bay:q,item:it,amt,assign:!q.ore});left-=amt;free.splice(free.indexOf(q),1)};
    free.filter(q=>q.ore===it).forEach(take);   // bays already set to this ore first
    free.filter(q=>!q.ore).forEach(take);   // then unset bays (assigned this ore)
    if(left>1e-6)short.push({item:it,need:d,have:d-left,bays:Math.ceil(left/(2*cap))})});
  return{alloc,short};
}
const pcbShortTxt=sh=>"Not enough miners: "+sh.map(q=>plnNm(q.item)+" "+plnR2(q.have)+" of "+plnR2(q.need)+"/min (≈"+q.bays+" more drone bay"+(q.bays>1?"s":"")+")").join(", ")+". The rest comes from source containers.";
// ---- nets from a solverRun result
function pcbNets(R,mk,mn){
  const P=R.plan,cap=MKS[mk][1],inst=[],nets=new Map(),byNode={};
  const net=it=>{let n=nets.get(it);if(!n)nets.set(it,n={item:it,prods:[],cons:[]});return n};
  const hand=new Set();   // crafter without belt ports (Armoury): hand-crafted, its inputs go to containers, its output (if used further) comes from a container
  for(const n of Object.values(P.nodes)){if(!n.rec||!n.machines)continue;
    const b=plnCb(n.crafter);if(!b)return{ok:false,why:plnNm(n.item)+": its machine has no known footprint"};
    if(!pcbPorts(b.id).length){hand.add(n.item);continue}
    const gr=n.rec.i.find(([x])=>x===n.item),o=n.rec.o[1],q=gr?gr[1]:0,nt=o-q,per=n.made/n.machines;
    byNode[n.item]=[];
    for(let k=0;k<n.machines;k++){const I={id:inst.length,kind:"m",cls:b.id,w:b.w,h:b.h,rec:rk(n.rec),item:n.item,ins:new Set(n.rec.i.map(x=>x[0])),cap:gr?n.pmach*o/nt:n.pmach};inst.push(I);byNode[n.item].push(I);
      net(n.item).prods.push({I,amt:gr?per*o/nt:per});if(gr)net(n.item).cons.push({I,amt:per*q/nt})}   // growth: gross output, its own input fed back from the same net
    if(gr){const d=def(PCB.box),I={id:inst.length,kind:"seed",cls:PCB.box,w:d.w,h:d.h,item:n.item,n:Math.ceil(q*n.machines*2)};inst.push(I);net(n.item).seed=I}   // growth loop: a seed container (finite stock) to start it
  }
  P.edges.forEach(e=>{if(e.to==null||e.from===e.to)return;const M=byNode[e.to];if(!M)return;M.forEach(I=>net(e.from).cons.push({I,amt:e.flow/M.length}))});
  // an item made by machines for several consumer kinds: each kind gets its own producers. On one shared trunk the kind nearest to it, running at
  // full speed (machine counts are rounded up), starves the others. Short of machines for that: extra producers (reported), so every kind gets its share.
  const extra=[];
  for(const [k,N] of [...nets]){if(!N.prods.length||N.prods.some(p=>p.I.kind!=="m"||p.I.cap!==N.prods[0].I.cap)||N.cons.some(q=>q.I===N.prods[0].I||q.I.item===N.item))continue;
    const by=new Map();N.cons.forEach(q=>{const t=q.I.kind+":"+(q.I.item||"");let l=by.get(t);if(!l)by.set(t,l=[]);l.push(q)});if(by.size<2)continue;
    const pm=N.prods[0].I.cap,ks=[...by].map(([t,l])=>({t,l,d:l.reduce((a,q)=>a+q.amt,0)})).sort((a,b)=>b.d-a.d);ks.forEach(o=>{o.n=Math.ceil(o.d/pm-1e-9)});
    const T=N.prods[0].I,tw=[...nets.values()].flatMap(M=>M.cons.filter(q=>q.I===T).map(q=>[M,q.amt]));
    for(let j=ks.reduce((a,o)=>a+o.n,0)-N.prods.length;j>0;j--){const I={...T,id:inst.length,ins:T.ins};inst.push(I);byNode[T.item].push(I);N.prods.push({I,amt:pm});tw.forEach(([M,a])=>M.cons.push({I,amt:a}));extra.push(T.item)}
    let spare=N.prods.length-ks.reduce((a,o)=>a+o.n,0);for(let i=0;spare>0;i=(i+1)%ks.length,spare--)ks[i].n++;
    nets.delete(k);let pi=0;ks.forEach(o=>{const ps=N.prods.slice(pi,pi+o.n).map(p=>({I:p.I,amt:o.d/o.n}));nets.set(k+"#"+o.t,{item:N.item,prods:ps,cons:o.l});pi+=o.n});
  }
  const box=n=>{const d=def(PCB.box);const I={id:inst.length,kind:n,cls:PCB.box,w:d.w,h:d.h};inst.push(I);return I};
  const sinks=(it,f)=>{if(!(f>0))return;const k=Math.ceil(Math.ceil(f/cap-1e-9)/4);for(let j=0;j<k;j++){const I=box("sink");I.item=it;net(it).cons.push({I,amt:f/k})}};
  const hin=new Map();P.edges.forEach(e=>{if(e.to!=null&&hand.has(e.to)&&!hand.has(e.from))hin.set(e.from,(hin.get(e.from)||0)+e.flow)});
  hin.forEach((f,it)=>sinks(it,f));   // hand-crafted step: its belt-made inputs are collected in containers
  for(const N of nets.values()){if(!N.prods.length||N.prods.some(p=>p.I.kind!=="m"))continue;   // demand above the planned share (extra machines downstream): machines make up to their full speed
    const D=N.cons.reduce((a,q)=>a+q.amt,0),Sp=N.prods.reduce((a,p)=>a+p.amt,0);if(D>Sp+1e-6&&Sp>0)N.prods.forEach(p=>{p.amt=Math.min(p.I.cap||p.amt,p.amt*D/Sp)})}
  (mn?mn.alloc:[]).forEach(a=>{const ps=a.bay.ports,x0=Math.min(...ps.map(p=>p.x)),y0=Math.min(...ps.map(p=>p.y));   // miners: fixed producers, their ports = the floor cells outside the bay ports
    const I={id:inst.length,kind:"bay",fixed:true,cls:a.bay.b.cls,b:a.bay.b,item:a.item,assign:a.assign,x:x0,y:y0,w:Math.max(...ps.map(p=>p.x))-x0+1,h:Math.max(...ps.map(p=>p.y))-y0+1,
      pp:ps.map(p=>({key:p.key,x:p.x-p.nx-x0,y:p.y-p.ny-y0,nx:p.nx,ny:p.ny}))};inst.push(I);if(net(a.item))net(a.item).prods.push({I,amt:a.amt})});
  for(const N of nets.values()){   // shortfall (raw item, or existing capacity) = source containers, 4 belts per container at most
    const D=N.cons.reduce((a,c)=>a+c.amt,0),Sp=N.prods.reduce((a,p)=>a+(p.I.kind==="m"?Math.max(p.amt,p.I.cap||0):p.amt),0),df=D-Sp;   // machines count at full speed
    if(df>1e-6){const k=Math.ceil(Math.ceil(df/MKS[0][1]-1e-9)/6);for(let j=0;j<k;j++){const I=box("src");I.item=N.item;N.prods.push({I,amt:df/k})}}
  }
  const g=R.item,made=P.nodes[g]&&P.nodes[g].made||0;
  if(made>0&&!hand.has(g))sinks(g,made);
  for(const [k,N] of nets)if(!N.prods.length||!N.cons.length)nets.delete(k);
  inst.forEach(I=>{I.nets=[]});for(const N of nets.values())new Set([...N.prods,...N.cons,...(N.seed?[{I:N.seed}]:[])].map(x=>x.I)).forEach(I=>I.nets.push(N));
  inst.forEach(I=>{I.need=I.kind==="m"?I.ins.size+1:1});
  for(let i=inst.length-1;i>=0;i--)if(inst[i].kind==="bay"&&!inst[i].nets.length)inst.splice(i,1);   // a miner whose ore the plan no longer needs
  return{ok:true,extra,inst:inst.filter(I=>I.kind!=="seed"||I.nets.length),nets:[...nets.values()],cap,hand:[...hand]};
}

// ---- placement
function pcbPlace(G,inst,nets,rnd,gap){
  const own=new Int32Array(G.N),{W,H,x0,y0}=G;
  const okCell=i=>i>=0&&G.free[i]&&!G.res[i];
  const legal=(I,x,y)=>{
    for(let j=y-gap;j<y+I.h+gap;j++)for(let i=x-gap;i<x+I.w+gap;i++){const c=G.idx(i,j),inF=i>=x&&i<x+I.w&&j>=y&&j<y+I.h;
      if(inF){if(!okCell(c)||!G.fl[c])return false;if(own[c]&&own[c]!==I.id+1)return false}else if(c>=0&&own[c]&&own[c]!==I.id+1)return false}
    let p=0;for(const q of pcbPI(I)){const c=G.idx(x+q.x+q.nx,y+q.y+q.ny);if(okCell(c)&&!own[c])p++}
    return p>=I.need;
  };
  const put=(I,v)=>{for(let j=I.y;j<I.y+I.h;j++)for(let i=I.x;i<I.x+I.w;i++)own[G.idx(i,j)]=v?I.id+1:0};
  const cx=I=>I.x+I.w/2,cy=I=>I.y+I.h/2;
  const ncost=N=>{const all=[...N.prods,...N.cons].map(q=>q.I).filter(I=>I.x!=null);if(all.length<2)return 0;
    let a=1e9,b=-1e9,c=1e9,d=-1e9;all.forEach(I=>{a=Math.min(a,cx(I));b=Math.max(b,cx(I));c=Math.min(c,cy(I));d=Math.max(d,cy(I))});
    let s=0;N.cons.forEach(q=>{if(q.I.x==null)return;let m=1e9;N.prods.forEach(p=>{if(p.I.x!=null&&p.I!==q.I)m=Math.min(m,Math.abs(cx(p.I)-cx(q.I))+Math.abs(cy(p.I)-cy(q.I)))});if(m<1e9)s+=m});
    return (b-a+d-c)*N.w+0.5*s};
  nets.forEach(N=>{N.w=Math.max(1,Math.ceil(N.cons.reduce((a,c)=>a+c.amt,0)/MKS[0][1]))});
  const span=()=>{let a=1e9,b=-1e9,c=1e9,d=-1e9;inst.forEach(I=>{if(I.x==null)return;a=Math.min(a,I.x);b=Math.max(b,I.x+I.w);c=Math.min(c,I.y);d=Math.max(d,I.y+I.h)});return a>b?0:(b-a)+(d-c)};
  const SPAN=2+nets.length*0.25;
  // constructive seed: goal side first, then upstream in plan order; each instance at the best of the first legal spots found around its placed neighbours
  const mov=inst.filter(I=>!I.fixed);
  const order=mov.slice().sort((p,q)=>(p.kind==="sink"?0:p.kind==="m"?1:2)-(q.kind==="sink"?0:q.kind==="m"?1:2));
  const fcs=[];for(let i=0;i<G.N;i++)if(G.free[i]&&!G.res[i])fcs.push(i);
  let fx=0,fy=0;fcs.forEach(i=>{fx+=i%W;fy+=(i/W)|0});fx=fx/fcs.length+x0;fy=fy/fcs.length+y0;
  for(const I of order){
    const nb=I.nets.flatMap(N=>[...N.prods,...N.cons].map(q=>q.I)).filter(J=>J!==I&&J.x!=null);
    let tx=fx,ty=fy;if(nb.length){tx=nb.reduce((a,J)=>a+cx(J),0)/nb.length;ty=nb.reduce((a,J)=>a+cy(J),0)/nb.length}
    tx=Math.round(tx-I.w/2+(rnd()-.5)*4);ty=Math.round(ty-I.h/2+(rnd()-.5)*4);
    let best=null,bc=1e18,found=0,checks=0;
    for(let r=0;r<Math.max(W,H)&&found<24&&checks<60000;r++){
      for(let k=-r;k<=r&&found<24;k++)for(const [i,j] of r?[[tx+k,ty-r],[tx+k,ty+r],[tx-r,ty+k],[tx+r,ty+k]]:[[tx,ty]]){checks++;
        if(!legal(I,i,j))continue;found++;I.x=i;I.y=j;const c=I.nets.reduce((a,N)=>a+ncost(N),0)+SPAN*span();if(c<bc){bc=c;best=[i,j]}I.x=I.y=null}}
    if(!best)return{ok:false,why:"not enough free floor for "+(I.kind==="m"?lab(def(I.cls))+" ("+plnNm(I.item)+")":"a container")+": add blocks or clear space"};
    I.x=best[0];I.y=best[1];put(I,true);
  }
  // simulated annealing: move one instance (radius shrinks) or swap two of the same size
  const tot=()=>nets.reduce((a,N)=>a+ncost(N),0)+SPAN*span();
  let cur=tot(),T=Math.max(4,cur/Math.max(4,inst.length)*.6);const it=Math.min(60000,3000+mov.length*250),rad0=Math.max(W,H)/2;
  for(let k=0;k<it;k++){
    const t=k/it,temp=T*Math.pow(.002,t),rad=Math.max(2,rad0*Math.pow(.03,t)),I=mov[(rnd()*mov.length)|0];
    if(rnd()<.2&&mov.length>1){const J=mov[(rnd()*mov.length)|0];if(J===I||J.w!==I.w||J.h!==I.h)continue;
      const aff=new Set([...I.nets,...J.nets]),b0=[...aff].reduce((a,N)=>a+ncost(N),0);
      [I.x,J.x]=[J.x,I.x];[I.y,J.y]=[J.y,I.y];const b1=[...aff].reduce((a,N)=>a+ncost(N),0),d=b1-b0;
      if(d<=0||rnd()<Math.exp(-d/temp)){put(I,true);put(J,true);cur+=d}else{[I.x,J.x]=[J.x,I.x];[I.y,J.y]=[J.y,I.y]}continue}
    const nx=Math.round(I.x+(rnd()*2-1)*rad),ny=Math.round(I.y+(rnd()*2-1)*rad),ox=I.x,oy=I.y;
    put(I,false);if(!legal(I,nx,ny)){put(I,true);continue}
    const s0=SPAN*span(),c0=I.nets.reduce((a,N)=>a+ncost(N),0);I.x=nx;I.y=ny;const d=I.nets.reduce((a,N)=>a+ncost(N),0)+SPAN*span()-c0-s0;
    if(d<=0||rnd()<Math.exp(-d/temp)){cur+=d}else{I.x=ox;I.y=oy}put(I,true);
  }
  return{ok:true,own};
}

// ---- belt-capacity groups of a net (after placement): units of <= cap, cut along the net's widest axis
function pcbGroups(N,cap){
  const C=cap+1e-6,cx=I=>I.x+I.w/2,cy=I=>I.y+I.h/2,all=[...N.prods,...N.cons].map(q=>q.I);
  const sx=Math.max(...all.map(cx))-Math.min(...all.map(cx)),sy=Math.max(...all.map(cy))-Math.min(...all.map(cy)),pr=I=>sx>=sy?cx(I)+cy(I)*.01:cy(I)+cx(I)*.01;
  const chunk=l=>l.flatMap(q=>{const n=Math.max(1,Math.ceil(q.amt/C-1e-9));return Array.from({length:n},()=>({I:q.I,amt:q.amt/n}))}).sort((a,b)=>pr(a.I)-pr(b.I));
  const P=chunk(N.prods),Q=chunk(N.cons),D=Q.reduce((a,q)=>a+q.amt,0);
  if(D<=C&&P.reduce((a,p)=>a+p.amt,0)<=C*1.0001)return[{item:N.item,prods:P,cons:Q}];
  const G=[];let g=null;
  for(const q of Q){if(!g||g.d+q.amt>C+1e-9){g={item:N.item,prods:[],cons:[],d:0};G.push(g)}g.cons.push(q);g.d+=q.amt}
  const tot=P.reduce((a,p)=>a+p.amt,0),k=Math.min(1,tot/D);let pi=0,left=P.length?P[0].amt:0;   // supply shared in proportion (rounded-up machines make a little more than asked)
  for(let j=0;j<G.length;j++){let need=G[j].d*(tot>=D?tot/D:1);const last=j===G.length-1;
    while(pi<P.length&&(need>1e-9||last)){const t=last?left:Math.min(left,need);if(t>1e-9&&!G[j].prods.some(p=>p.I===P[pi].I&&(p.amt+=t)))G[j].prods.push({I:P[pi].I,amt:t});need-=t;left-=t;if(left<=1e-9){pi++;left=pi<P.length?P[pi].amt:0}}
  }
  void k;return G.filter(g=>g.prods.length&&g.cons.length);
}

// ---- routing
function pcbRouter(G,inst,own,mk){
  const N=G.N,W=G.W,piece=new Int8Array(N),rotA=new Int8Array(N),claim=new Int32Array(N),hist=new Float32Array(N),grp=new Int32Array(N);   // piece: 0 none, 1 belt, 2 splitter, 3 ug entrance, 4 ug exit
  const ugLen=t=>(def(PCB.ug[t])||{}).maxApart||8,used=new Map();   // used: instance id -> Set of port keys. ugLen: longest tunnel of tier t, cells entrance..exit inclusive (Mk1 8 = 6 between, confirmed in game)
  // route cost in conveyor-belt units from the catalog build cost (items per piece): a tunnel (2 pieces) costs what ~20 belts cost (Mk1: 8 motors + 2 frames each)
  const pcost=c=>((def(c)||{}).cost||[]).reduce((a,x)=>a+x[1],0)||1,UGW=globalThis.PCB_UGW==null?.5:globalThis.PCB_UGW;   // tunnels at half their material price: ~30% less material than the old flat cost, same footprint (tests/pcb_bench.mjs)
  const ugCost=t=>UGW*2*pcost(PCB.ug[t])/pcost(PCB.belt[t]);
  let ugMax=ugLen(mk),UGC=ugCost(mk),BUD=400000;   // set per group to its own tier; BUD: search budget (states), smaller on a group's retries
  const outer=(I,q)=>G.idx(I.x+q.x+q.nx,I.y+q.y+q.ny);
  const pinPen=new Float32Array(N);inst.forEach(I=>pcbPI(I).forEach(q=>{const c=outer(I,q);if(c>=0)pinPen[c]+=1.5}));   // keep port cells for the nets that need them
  const can=c=>c>=0&&G.free[c]&&!G.res[c]&&!G.pin[c]&&!own[c]&&!piece[c]&&!claim[c];   // pin: a miner port cell, only its own net starts there
  const freePorts=I=>pcbPI(I).filter(q=>!(used.get(I.id)||new Set()).has(q.key)).map(q=>({q,c:outer(I,q)})).filter(o=>I.kind==="bay"?o.c>=0&&G.pin[o.c]===I.b.id&&!piece[o.c]&&!claim[o.c]:can(o.c));
  // heap
  let hk=new Float64Array(1024),hv=new Int32Array(1024),hn=0;
  const hpush=(k,v)=>{if(hn===hk.length){const a=new Float64Array(hn*2),b=new Int32Array(hn*2);a.set(hk);b.set(hv);hk=a;hv=b}let i=hn++;while(i){const p=(i-1)>>1;if(hk[p]<=k)break;hk[i]=hk[p];hv[i]=hv[p];i=p}hk[i]=k;hv[i]=v};
  const hpop=()=>{const v=hv[0],k=hk[--hn],x=hv[hn];let i=0;for(;;){let c=2*i+1;if(c>=hn)break;if(c+1<hn&&hk[c+1]<hk[c])c++;if(hk[c]>=k)break;hk[i]=hk[c];hv[i]=hv[c];i=c}hk[i]=k;hv[i]=x;return v};
  const S8=N*8,gS=new Float64Array(S8),stamp=new Int32Array(S8),par=new Int32Array(S8),mv=new Int8Array(S8);let st=1;
  // A*: starts [{c,a,info}] (a = arrival dir), goal(c,a,forced) -> {cost,info}|null for a terminal at c; bbox heuristic
  function search(starts,goal,hb){
    st++;hn=0;const goalAt=new Map();let best=null;
    const HW=globalThis.PCB_HW==null?1:globalThis.PCB_HW,h=c=>{const x=c%W,y=(c/W)|0;return HW*(Math.max(0,hb.x0-x,x-hb.x1)+Math.max(0,hb.y0-y,y-hb.y1))};   // HW > 1 = weighted A* (greedier); 1 measured best
    starts.forEach((s,i)=>{const k=s.c*8+s.a;if(stamp[k]===st&&gS[k]<=s.g)return;stamp[k]=st;gS[k]=s.g;par[k]=-1-i;mv[k]=0;hpush(s.g+h(s.c),k)});
    let n=0;
    while(hn){const k=hpop(),c=(k/8)|0,a=k&3,f=(k>>2)&1,g=gS[k];
      if(best&&g+h(c)>=best.cost)break;if(++n>BUD)break;
      const t=goal(c,a,f,g===0&&par[k]<0);if(t&&(!best||g+t.cost<best.cost))best={k,cost:g+t.cost,info:t.info};
      for(let e=0;e<4;e++){if(f&&e!==a)continue;if(e===((a+2)&3)&&par[k]>=0)continue;
        const x=c%W+DIR[e][0],y=((c/W)|0)+DIR[e][1];if(x<0||y<0||x>=W||y>=G.H)continue;const n2=y*W+x;if(!can(n2))continue;
        const k2=n2*8+e,g2=g+1+(e!==a?.35:0)+hist[n2]+pinPen[n2];if(stamp[k2]!==st||g2<gS[k2]){stamp[k2]=st;gS[k2]=g2;par[k2]=k;mv[k2]=0;hpush(g2+h(n2),k2)}}
      if(!f&&par[k]>=0&&mv[k]===0){   // underground: entrance at c (arrived straight), exit 2..max-1 cells ahead
        for(let j=2;j<ugMax;j++){   /* exit j cells ahead: j+1 <= ugMax cells inclusive */const x=c%W+DIR[a][0]*j,y=((c/W)|0)+DIR[a][1]*j;if(x<0||y<0||x>=W||y>=G.H)break;const n2=y*W+x;if(!can(n2))continue;
          const k2=n2*8+a+4,g2=g+UGC+.05*j+hist[n2];if(stamp[k2]!==st||g2<gS[k2]){stamp[k2]=st;gS[k2]=g2;par[k2]=k;mv[k2]=1;hpush(g2+h(n2),k2)}}}
    }
    if(!best)return null;
    const path=[];let k=best.k;while(k>=0){path.push({c:(k/8)|0,a:k&3,ug:mv[k]===1});const p=par[k];if(p<0){path.si=-1-p;break}k=p}
    path.reverse();
    const cs=new Set(path.map(p=>p.c));if(cs.size!==path.length)return null;   // never cross itself
    return{path,info:best.info,cost:best.cost,start:starts[path.si]};
  }
  let PID=0,LOG=null;   // LOG: cells and claims of the group being routed (undone when it fails)
  // lay a path: belt rot at step i = direction to step i+1 (ug pairs keep the arrival dir); last rot = lastRot
  function lay(path,lastRot,g,zone){
    const out=[],pid=++PID;
    for(let i=0;i<path.length;i++){const p=path[i],nx=path[i+1],c=p.c;let r,kind=1;
      if(nx&&nx.ug){kind=3;r=nx.a}else if(p.ug){kind=4;r=p.a}else r=nx?nx.a:lastRot;
      if(p.ug&&nx&&!nx.ug)r=p.a;   // exit pushes straight on
      piece[c]=kind;rotA[c]=r;grp[c]=g.id+1;if(LOG)LOG.c.push(c);out.push({c,rot:r,kind,zone:typeof zone==="function"?zone(i):zone,pi:i,pid,arr:p.a,fromUg:p.ug});
    }
    return out;
  }
  function claimPort(I,q,c,inItem){claim[c]=I.id+1;let s=used.get(I.id);if(!s)used.set(I.id,s=new Set());s.add(q.key);if(inItem!=null){let d=fed.get(I.id);if(!d)fed.set(I.id,d=new Set());d.add(inItem)}if(LOG)LOG.p.push([I,q,c,inItem])}
  const fed=new Map(),spare=I=>freePorts(I).length-(I.kind==="m"?[...I.ins].filter(x=>!(fed.get(I.id)||new Set()).has(x)).length:0);   // free ports beyond the inputs it still needs
  const bbox=Is=>{let a=1e9,b=-1e9,c=1e9,d=-1e9;Is.forEach(I=>{a=Math.min(a,I.x-G.x0-1);b=Math.max(b,I.x-G.x0+I.w);c=Math.min(c,I.y-G.y0-1);d=Math.max(d,I.y-G.y0+I.h)});return{x0:a,x1:b,y0:c,y1:d}};
  const consGoal=(I,ports)=>{const m=new Map(ports.map(o=>[o.c,o.q]));return(c,a,f)=>{const q=m.get(c);if(!q)return null;const r=pcbDir(-q.nx,-q.ny);if(f&&r!==a)return null;return{cost:0,info:{I,q,r}}}};
  // route one group; returns null or an error text
  function routeGroup(g,rnd){let e=null;
    for(let k=0;k<4;k++){LOG={c:[],p:[]};e=routeG(g,rnd,k);   // k > 0: other trunk ends (random)
      if(e){LOG.c.forEach(c=>{if(c<0)return;piece[c]=0;rotA[c]=0;grp[c]=0});LOG.p.forEach(([I,q,c,it])=>{claim[c]=0;used.get(I.id).delete(q.key);if(it!=null&&fed.get(I.id))fed.get(I.id).delete(it)});g.T=null}
      LOG=null;if(!e)break}
    return e}
  function routeG(g,rnd,k){BUD=k?(globalThis.PCB_BUD||35000):400000;   /* a group's retries search less (dead-end searches were 75% of the work) */ugMax=ugLen(g.mk==null?mk:g.mk);UGC=Math.max(3,ugCost(g.mk==null?mk:g.mk)*(k?.5:1));   /* retry of a group: tunnels half price */
    const T=new Map(),P=[...new Map(g.prods.map(p=>[p.I.id,p.I])).values()],Q=[...new Map(g.cons.map(q=>[q.I.id,q.I])).values()];
    const d=(A,B)=>Math.abs(A.x+A.w/2-B.x-B.w/2)+Math.abs(A.y+A.h/2-B.y-B.h/2);
    const qc={x:Q.reduce((a,I)=>a+I.x+I.w/2,0)/Q.length,y:Q.reduce((a,I)=>a+I.y+I.h/2,0)/Q.length};
    P.sort((A,B)=>(Math.abs(B.x-qc.x)+Math.abs(B.y-qc.y))-(Math.abs(A.x-qc.x)+Math.abs(A.y-qc.y))+(rnd()-.5)*(k?60:6));   // farthest producer starts the trunk
    const p0=P[0],pc={x:P.reduce((a,I)=>a+I.x+I.w/2,0)/P.length,y:P.reduce((a,I)=>a+I.y+I.h/2,0)/P.length},dp=I=>Math.abs(I.x+I.w/2-pc.x)+Math.abs(I.y+I.h/2-pc.y);
    Q.sort((A,B)=>dp(B)-dp(A)+(rnd()-.5)*(k?60:6));const c0=Q[0];   // trunk = farthest producer to farthest consumer: merges land near its start, splits near its end
    const sp0=freePorts(p0);if(!sp0.length)return"no free port on "+lab(def(p0.cls));
    const cp0=freePorts(c0);if(!cp0.length)return"no free port on "+lab(def(c0.cls));
    const r0=search(sp0.map(o=>({c:o.c,a:pcbDir(o.q.nx,o.q.ny),g:0,o})),consGoal(c0,cp0),bbox([c0]));
    if(!r0)return"no path "+plnNm(g.item)+" "+lab(def(p0.cls))+" -> "+lab(def(c0.cls));
    claimPort(p0,r0.start.o.q,r0.start.o.c);claimPort(c0,r0.info.q,r0.path[r0.path.length-1].c,g.item);
    const L0=r0.path.length,tr=lay(r0.path,r0.info.r,g,i=>i);tr.forEach(s=>T.set(s.c,{...s,trunk:true,end:s.pi===0||s.pi===L0-1}));
    let mMax=-1,sMin=1e9;   // mMax: furthest trunk cell a producer joined; sMin: first trunk cell turned into a splitter (split-first order)
    // fan-in: every other producer merges from the side into the trunk (or a feeder) upstream of every split
    const doMerges=()=>{for(const I of P.slice(1)){
      const sp=freePorts(I);if(!sp.length)return"no free port on "+lab(def(I.cls));
      const lim=sMin<1e9?Math.min(L0-2,sMin-1):Q.length>1?(k<2?Math.min(L0-3,Math.ceil(L0*.6)):L0-3):L0-1;if(lim<0)return"trunk too short to merge "+plnNm(g.item);   // one consumer: no split needed, merges may join anywhere; several: first tries keep merges in the first 60% of the trunk so its end stays free for splits
      const tg=[...T.values()].filter(s=>s.kind===1&&s.zone<=lim);if(!tg.length)return"nothing to merge into";
      const tm=new Map(tg.map(s=>[s.c,s]));
      const goal=(c,a,f,first)=>{let b=null;for(let e=0;e<4;e++){if(f&&e!==a)continue;if(!first&&e===((a+2)&3))continue;const x=c%W+DIR[e][0],y=((c/W)|0)+DIR[e][1];if(x<0||y<0||x>=W||y>=G.H)continue;
        const s=tm.get(y*W+x);if(!s||s.rot===((e+2)&3))continue;const cost=.6*s.zone;if(!b||cost<b.cost)b={cost,info:{s,e}}}return b};
      const hb=(()=>{let a=1e9,b=-1e9,c=1e9,dd=-1e9;tg.forEach(s=>{const x=s.c%W,y=(s.c/W)|0;a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,y);dd=Math.max(dd,y)});return{x0:a-1,x1:b+1,y0:c-1,y1:dd+1}})();
      const r=search(sp.map(o=>({c:o.c,a:pcbDir(o.q.nx,o.q.ny),g:0,o})),goal,hb);
      if(!r)return"no path to merge "+plnNm(g.item)+" from "+lab(def(I.cls));
      claimPort(I,r.start.o.q,r.start.o.c);const z=r.info.s.zone;mMax=Math.max(mMax,z);
      lay(r.path,r.info.e,g,z).forEach(s=>T.set(s.c,{...s,feeder:true,end:s.pi===0}));
    }
    return null};
    // fan-out: every other consumer branches off a trunk/branch belt downstream of every merge; that belt becomes a splitter
    const doSplits=()=>{for(const I of Q.slice(1)){
      const cp=freePorts(I);if(!cp.length)return"no free port on "+lab(def(I.cls));
      const st0=[];
      for(const s of T.values()){
        if(s.feeder||s.end||s.zone<=mMax||s.fromUg)continue;
        if(s.kind===1&&s.arr==null)continue;   // a splitter takes its input from behind: it faces the way the belt arrives (sr); on a corner the trunk leaves by a side port
        if(s.kind!==1&&s.kind!==2)continue;
        if(!G.fl[s.c])continue;   // no splitter in a doorway
        const sr=s.kind===2?s.sr:s.arr;for(const e of [sr,(sr+1)&3,(sr+3)&3]){if(e===s.rot||(s.sides&&s.sides.has(e)))continue;   /* free outputs: front + both sides, minus the trunk's own exit */const x=s.c%W+DIR[e][0],y=((s.c/W)|0)+DIR[e][1];if(x<0||y<0||x>=W||y>=G.H)continue;const c=y*W+x;if(!can(c))continue;st0.push({c,a:e,g:s.kind===2?0:.5,s,e})}
      }
      P.forEach(p=>{if(spare(p)<(p.kind==="m"?2:1)||(P.length>1&&p.kind!=="src"&&p.kind!=="bay")||(p.kind==="m"&&p.item===g.item&&Q.includes(p)))return;   /* a growth machine shares its output evenly over its belts: its loop must go through a priority splitter */   /* a machine keeps a port for its inputs; a container or miner has none */freePorts(p).forEach(o=>st0.push({c:o.c,a:pcbDir(o.q.nx,o.q.ny),g:1.5,o,p}))});   // or its own belt from another port of a producer (a source container has 8; a machine shares its output over its belts)
      if(!st0.length)return"no room to split "+plnNm(g.item)+" (merges reach the end of the trunk)";
      const r=search(st0,consGoal(I,cp),bbox([I]));
      if(!r)return"no path "+plnNm(g.item)+" to "+lab(def(I.cls));
      if(r.start.p)claimPort(r.start.p,r.start.o.q,r.start.o.c);
      else{const s=r.start.s;if(s.trunk&&s.zone<sMin)sMin=s.zone;if(s.kind===1){piece[s.c]=2;s.kind=2;s.sr=s.arr;s.sides=new Set();if(LOG)LOG.c.push(-1-s.c)}s.sides.add(r.start.e);if(I.kind==="m"&&I.item===g.item)s.prio=r.start.e}   /* growth machine fed back: that output has priority */
      claimPort(I,r.info.q,r.path[r.path.length-1].c,g.item);
      lay(r.path,r.info.r,g,Infinity).forEach(b=>T.set(b.c,{...b,branch:true,end:b.pi===0||b.pi===r.path.length-1}));
    }
    return null};
    // order: merges first (splits downstream of the last merge); odd retries: splits first, then merges upstream of the first split (fits when producers sit near the trunk's end)
    const e1=k&1?doSplits()||doMerges():doMerges()||doSplits();if(e1)return e1;
    // growth loop (the net's item is an input of its own machine): every splitter gives the output towards the growth machine priority, so the loop
    // keeps its share and only the surplus goes downstream (an even split starved it: Enzyme 20 of 30/min)
    if(c0.kind==="m"&&c0.item===g.item)T.forEach(s=>{if(s.kind===2&&s.trunk&&s.prio==null)s.prio=s.rot});
    g.T=T;return null;
  }
  return{routeGroup,piece,rotA,grp,used,hist,reset:()=>{piece.fill(0);rotA.fill(0);claim.fill(0);grp.fill(0);used.clear();fed.clear()},cells:g=>[...g.T.keys()]};
}

// ---- whole run: R = solverRun result, L = level, mk = belt tier, opts {only:[blocks], seed, tries}
function pcbRun(R,L,mk,opts){
  opts=opts||{};const t0=performance.now();
  const G=pcbGrid(L,opts.only);if(!G)return{ok:false,why:"no station floor on this level: place station blocks first"};
  const bays=opts.noMiners?[]:pcbBays(L,G),mn=pcbMiners(R,bays,mk);
  mn.alloc.forEach(a=>a.bay.ports.forEach(p=>{const c=G.idx(p.x,p.y);G.pin[c]=a.bay.b.id;G.res[c]=0}));   // its port cells: free for its own belt only
  const nt=pcbNets(R,mk,mn);if(!nt.ok)return nt;nt.warn=mn.short.length?pcbShortTxt(mn.short):"";
  const area=nt.inst.filter(I=>!I.fixed).reduce((a,I)=>a+(I.w+1)*(I.h+1),0);if(area>G.nFree)return{ok:false,why:"not enough free floor: the machines need about "+area+" cells, "+(G.only?"the "+G.only.length+" selected block"+(G.only.length>1?"s have ":" has ")+G.nFree+" free. Select more blocks, or none to use the whole level":"this level has "+G.nFree+" free. Add blocks or clear space")};
  let last="";
  for(let tryN=0;tryN<(opts.tries||8);tryN++){
    const rnd=pcbRng((opts.seed||1)*7919+tryN*104729),gap=1+((tryN%6)>>1);   // gaps 1,1,2,2,3,3 with Mk1-first lines, then 1,1 with the fewest, fastest lines
    nt.inst.forEach(I=>{if(!I.fixed)I.x=I.y=null});   // miners stay where they are
    const pl=pcbPlace(G,nt.inst,nt.nets,rnd,gap);if(!pl.ok){last=pl.why;if(opts.log)opts.log.push('try '+tryN+' place: '+pl.why);if(gap>1&&tryN<6)tryN=5;continue}   /* wider spacing does not fit: go on with the fast-line tries */
    const capOf=t=>MKS[t][1],tierOf=f=>{for(let t=0;t<=mk;t++)if(f<=capOf(t)+1e-9)return t;return mk};
    const netT=N=>tryN>=6?mk:tierOf(Math.max(0,...N.prods.map(p=>p.I.kind==="bay"?p.amt/p.I.pp.length:p.I.kind==="src"?0:p.amt),...N.cons.map(q=>q.I.kind==="sink"?0:q.amt)));   // Mk2+ only where one machine / port / miner needs it (tries 4+: fewer, faster lines)
    const groups=nt.nets.flatMap(N=>pcbGroups(N,MKS[netT(N)][1]).map(g=>{g.mk=tierOf(Math.max(g.prods.reduce((a,p)=>a+p.amt,0),g.cons.reduce((a,q)=>a+q.amt,0)));if(N.seed&&g.cons.some(q=>q.I.kind==="m"&&q.I.item===N.item))g.prods.push({I:N.seed,amt:0});return g}));groups.forEach((g,i)=>{g.id=i});
    const hp=g=>{const a=[...g.prods,...g.cons].map(q=>q.I);return Math.max(...a.map(I=>I.x))-Math.min(...a.map(I=>I.x))+Math.max(...a.map(I=>I.y))-Math.min(...a.map(I=>I.y))};
    let order=groups.slice().sort((a,b)=>hp(a)-hp(b)),RT=pcbRouter(G,nt.inst,pl.own,mk),fail=null;
    let prevBad=1e9,stall=0;
    for(let pass=0;pass<8;pass++){
      RT.reset();fail=null;const bad=[];
      for(const g of order){const e=RT.routeGroup(g,rnd);if(e){bad.push(g);fail=fail||e}}
      if(!bad.length)break;
      if(bad.length>=prevBad){if(++stall>=2)break}else stall=0;prevBad=bad.length;   // rip-up and reroute stopped helping: next layout
      groups.forEach(g=>{if(g.T&&!bad.includes(g))g.T.forEach((s,c)=>{RT.hist[c]+=.6})});   // congestion history on the cells the good nets took
      order=bad.concat(order.filter(g=>!bad.includes(g)));groups.forEach(g=>{g.T=null});
    }
    if(fail){last=fail;if(opts.log)opts.log.push('try '+tryN+' gap '+gap+': '+fail);continue}
    return pcbOut(G,nt,groups,RT,mk,{tries:tryN+1,ms:Math.round(performance.now()-t0),gap});
  }
  return{ok:false,why:"routing failed: "+last,warn:nt.warn};
}
// pieces in floor coordinates (no ids): machines with recipe + unused ports off, containers, belts, splitters, underground pairs (pu = index of the partner in the list)
function pcbOut(G,nt,groups,RT,mk,st){
  const ms=[],X=c=>c%G.W+G.x0,Y=c=>((c/G.W)|0)+G.y0;
  const off=(cls,x,y,rot,keep)=>{const b={cls,x,y,rot,id:-1};return portsOf(b).filter(p=>p.tg&&!keep(p)).map(p=>p.key)};
  const asg=[];
  nt.inst.forEach(I=>{if(I.kind==="bay"){if(I.assign&&RT.used.get(I.id)&&RT.used.get(I.id).size)asg.push({id:I.b.id,rs:I.item.slice(5).toLowerCase()});return}
    const u=RT.used.get(I.id)||new Set(),m={cls:I.cls,x:I.x,y:I.y,rot:0,off:off(I.cls,I.x,I.y,0,p=>u.has(p.key))};
    if(I.kind==="m")m.rec=I.rec;else if(I.kind==="src")m.ct=[{item:I.item,n:0,inf:true}];else if(I.kind==="seed")m.ct=[{item:I.item,n:I.n,inf:false}];else m.ct=[];m.role=I.kind;ms.push(m)});
  let nb=0,ns=0,nu=0;
  groups.forEach(g=>{const ug=[];g.T.forEach(s=>{const x=X(s.c),y=Y(s.c);
    const t=g.mk==null?mk:g.mk;if(s.kind===2){ns++;const sides=s.sides||new Set(),sr=s.sr==null?s.rot:s.sr;const sp={cls:PCB.spl[t],x,y,rot:sr,id:-1};if(s.prio!=null){const q=portsOf(sp).find(p=>p.dir==="out"&&p.nx===DIR[s.prio][0]&&p.ny===DIR[s.prio][1]);if(q)s.pr=[prIdx(sp,q),-1]}
    ms.push({cls:PCB.spl[t],x,y,rot:sr,...(s.pr?{pr:s.pr}:{}),off:off(PCB.spl[t],x,y,sr,p=>p.dir==="in"||(p.nx===DIR[s.rot][0]&&p.ny===DIR[s.rot][1])||[...sides].some(e=>p.nx===DIR[e][0]&&p.ny===DIR[e][1]))});return}
    if(s.kind===3||s.kind===4){nu++;const m={cls:PCB.ug[t],x,y,rot:s.rot,ug:s.kind};ms.push(m);ug.push({m,s});return}
    nb++;ms.push({cls:PCB.belt[t],x,y,rot:s.rot})});
    // pair ug entrance -> the next exit along its direction in the same path
    ug.filter(o=>o.m.ug===3).forEach(o=>{const D=DIR[o.m.rot];for(let j=1;j<20;j++){const t=ug.find(q=>q.m.ug===4&&q.m.x===o.m.x+D[0]*j&&q.m.y===o.m.y+D[1]*j&&q.m.rot===o.m.rot&&q.s.pid===o.s.pid&&q.s.pi===o.s.pi+1);if(t){o.m.pu=ms.indexOf(t.m);t.m.pu=ms.indexOf(o.m);break}}})});
  ms.forEach(m=>{delete m.ug});
  let a=1e9,b=-1e9,c=1e9,d=-1e9;ms.forEach(m=>{const e=dim(m);a=Math.min(a,m.x);b=Math.max(b,m.x+e.w);c=Math.min(c,m.y);d=Math.max(d,m.y+e.h)});
  const blk=new Set();ms.forEach(m=>{const f=floorAt(G.L,Math.floor(m.x/FC),Math.floor(m.y/FC));if(f)blk.add(f.id)});
  return{ok:true,ms,hand:nt.hand,extra:nt.extra,assign:asg,warn:nt.warn,stat:{machines:nt.inst.filter(I=>I.kind==="m").length,containers:nt.inst.filter(I=>I.kind!=="m"&&I.kind!=="bay").length,miners:nt.inst.filter(I=>I.kind==="bay").length,extra:nt.extra.length,seeds:nt.inst.filter(I=>I.kind==="seed").length,belts:nb,splitters:ns,ug:nu,groups:groups.length,span:[b-a,d-c],blocks:blk.size,...st}};
}
// highest goal rate this level supports: every ore from its free miners (no shortfall) and the factory places on the free floor.
// run(rate) = solverRun result at that rate. Cheap limits (miners, floor area) by doubling + bisection, then real placements (bisection) below that.
// prog(text) gets progress; async (yields between placements). -> {ok, rate, by} | {ok:false, why}
async function pcbMaxRate(run,L,opts,prog){
  opts=opts||{};prog=prog||(()=>{});const G=pcbGrid(L,opts.only);if(!G)return{ok:false,why:"no station floor on this level: place station blocks first"};
  const bays=pcbBays(L,G),memo=new Map(),r2=v=>Math.floor(v*100)/100;
  const chk=r=>{let c=memo.get(r);if(c)return c;const R=run(r),mn=pcbMiners(R,bays,R.mk),nt=pcbNets(R,R.mk,mn);
    const area=nt.ok?nt.inst.filter(I=>!I.fixed).reduce((a,I)=>a+(I.w+1)*(I.h+1),0):Infinity;
    c={R,ok:!mn.short.length&&area<=G.nFree,by:mn.short.length?"miners ("+mn.short.map(q=>plnNm(q.item)).join(", ")+")":area>G.nFree?"free floor":""};memo.set(r,c);return c};
  let lo=0,hi=0.01,why="";
  if(!chk(hi).ok){const c=chk(hi);return{ok:false,why:c.by.startsWith("miners")?"no free miner for "+c.by.slice(8,-1)+" on this level":"not enough free floor even for 0.01/min"}}
  while(hi<1e7&&chk(hi).ok){lo=hi;hi*=2}why=chk(hi).by;
  for(let k=0;k<24&&hi-lo>0.005;k++){const m=(lo+hi)/2;if(chk(m).ok)lo=m;else{hi=m;why=chk(m).by}}
  lo=r2(lo);if(!(lo>0))return{ok:false,why:"limited by "+why+" below 0.01/min"};
  // real placement: the area estimate is optimistic (routing needs room); bisect down until it places
  const place=r=>{const R=run(r);for(let s=1;s<=4;s++)if(pcbRun(R,L,R.mk,{only:opts.only,seed:s,tries:4}).ok)return s;return 0};   // a few layouts per rate (routing is chaotic); returns the seed that placed
  prog("Max: trying "+lo+"/min…");await new Promise(f=>setTimeout(f,0));
  let sd=place(lo);if(sd)return{ok:true,rate:lo,by:why,seed:sd};
  let a=0,b=lo,sa=0;for(let k=0;k<8&&b-a>0.01;k++){const m=r2((a+b)/2);if(m<=a)break;prog("Max: trying "+m+"/min ("+(k+1)+"/8)…");await new Promise(f=>setTimeout(f,0));const s=place(m);if(s){a=m;sa=s}else b=m}
  return a>0?{ok:true,rate:a,by:"free floor (routing)",seed:sa}:{ok:false,why:"the factory does not fit on this level even at a low rate"};
}
// write a pcbRun result into the station (one undo step); returns the placed pieces
function pcbApply(res,L){
  const base=uid,ms=res.ms.map((m,i)=>({...m,id:base+i,h:L,pid:0,mid:0}));
  ms.forEach((m,i)=>{if(res.ms[i].pu!=null)m.pu=base+res.ms[i].pu;delete m.role;if(m.off&&!m.off.length)delete m.off});
  const bad=noBuildWhy(ms.map(mItem));if(bad.length)return{ok:false,why:"Cannot build here: "+bad[0].i.cls+" @"+bad[0].i.x+","+bad[0].i.y+" "+bad[0].why};
  push();uid=base+ms.length;ms.forEach(m=>S.blocks.push(m));
  (res.assign||[]).forEach(a=>{const b=S.blocks.find(q=>q.id===a.id);if(b&&!b.rs)b.rs=a.rs});   // unset miners get the ore they now feed (a set ore is never changed)
  all();
  return{ok:true,ms};
}
