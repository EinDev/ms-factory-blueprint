// Solver (SOLVER_CONCEPT.md): goal item + rate -> best recipe picks for an optimisation mode, on top of plan() (planner.js). Pure part first (no DOM), UI below.
// mode: "space" (fewest station block area), "resources" (fewest machines, then input lines / belts), "efficiency" (best output per machine, prefers enriched ores, top belt).
// opts: {ext:[items made elsewhere, no rate = all of it], extRates:{item:rate available}, proto, enr, obs, lock:{item:recipeKey the user fixed}, no:[crafters not unlocked]}.
// mk = the highest belt tier the player has (0..2): space keeps it, resources uses the lowest tier <= mk that carries every flow on one belt, efficiency uses mk.
const SLV_BS=[{id:"14x14",W:14,H:14,u:1,blk:"BPO_Station_01"},{id:"14x30",W:14,H:30,u:2,blk:"BPO_Station_2x1"},{id:"30x30",W:30,H:30,u:4,blk:"BPO_Station_02"}];   // u = area in 1x1 blocks
const SLV_EXH=8,SLV_EXH_MAX=4096;   // exhaustive search up to 8 choice nodes and 4096 combinations, else greedy per node + coordinate descent
const SLV_SPECIAL=/^ITEM_Enriched\w*Ore$|^ITEM_Protomatter$/;
// machines of a crafter one block floor holds: footprint + 1 cell of belt gutter per machine, both orientations
function slvMpb(crafter,bs){const b=plnCb(crafter);if(!b)return 0;const w=b.w+1,h=b.h+1;return Math.max(Math.floor(bs.W/w)*Math.floor(bs.H/h),Math.floor(bs.W/h)*Math.floor(bs.H/w))}
// block choice for one node: the size with the least total area for its machines; a tie goes to the larger block (more machines packed per block)
function slvNodeBlocks(n){
  if(!n.rec||!n.machines)return null;let best=null;
  for(const bs of SLV_BS){const m=slvMpb(n.crafter,bs);if(!m)continue;const blocks=Math.ceil(n.machines/m),area=blocks*bs.u;if(!best||area<best.area||(area===best.area&&bs.u>best.bs.u))best={bs,mpb:m,blocks,area}}
  return best;
}
const slvCap=i=>MKS[i][1];
// plan + existing capacity: items with a rate in extRates are raw in the main plan, their missing part (demand - available) is planned on its own and merged; repeated until the deficits settle
function slvPlan(item,rate,mk,pick,opts){
  opts=opts||{};const er=opts.extRates||{},rated=Object.keys(er).filter(k=>er[k]>0&&k!==item),ext=new Set([...(opts.ext||[]).filter(k=>k!==item),...rated]);
  const po={proto:!!opts.proto,enr:!!opts.enr,obs:!!opts.obs,ext:[...ext],no:opts.no},have=er[item]>0?er[item]:0,main=Math.max(0,rate-have);
  const parts=[{root:item,P:main>0?plan(item,main,mk,{},pick,po):{nodes:{},edges:[],cycle:false}}];
  let def={};
  for(let k=0;k<8;k++){
    const D={};parts.forEach(p=>Object.values(p.P.nodes).forEach(n=>{if(n.item!==p.root)D[n.item]=(D[n.item]||0)+n.rate}));
    const nd={};rated.forEach(it=>{const d=(D[it]||0)-er[it];if(d>1e-9)nd[it]=d});
    if(rated.every(it=>Math.abs((nd[it]||0)-(def[it]||0))<1e-9))break;
    def=nd;parts.length=1;Object.entries(nd).forEach(([it,d])=>parts.push({root:it,P:plan(it,d,mk,{},pick,{...po,ext:po.ext.filter(x=>x!==it)})}));
  }
  const nodes={},agg=new Map();let cycle=false;
  parts.forEach(p=>{cycle=cycle||!!p.P.cycle;
    Object.values(p.P.nodes).forEach(n=>{const o=nodes[n.item]||(nodes[n.item]={item:n.item,rate:0,made:0,ext:0,rec:null,crafter:null,alts:n.alts,pmach:null,machines:0,util:0});
      o.rate+=n.item===p.root&&p.root!==item?0:n.rate;   // a deficit plan's root is already counted as demand in the plan that consumes it
      if(n.rec){o.rec=n.rec;o.crafter=n.crafter;o.pmach=n.pmach;o.made+=n.rate}});
    p.P.edges.forEach(e=>{if(e.to==null&&p.root!==item)return;const key=e.from+"|"+e.to,a=agg.get(key)||{from:e.from,to:e.to,flow:0};a.flow+=e.flow;agg.set(key,a)})});
  if(!nodes[item])nodes[item]={item,rate,made:0,ext:0,rec:null,crafter:null,alts:0,pmach:null,machines:0,util:0};
  Object.values(nodes).forEach(n=>{
    if(n.item===item)n.ext=Math.min(have,rate),n.rate=rate;
    else if(er[n.item]>0)n.ext=Math.min(er[n.item],n.rate);
    else if(ext.has(n.item))n.ext=n.rate;
    n.machines=n.rec&&n.made>0?Math.ceil(n.made/n.pmach-1e-9):0;n.util=n.machines?n.made/(n.machines*n.pmach):0;
  });
  const edges=[...agg.values()].map(e=>({...e,belts:Math.ceil(e.flow/slvCap(mk)-1e-9)}));
  return {item,rate,nodes,edges,cycle};
}
// whole-plan figures used by every mode
function slvStats(P){
  const cr=Object.values(P.nodes).filter(n=>n.rec&&n.machines>0);let blocks=0,area=0,mach=0,frac=0,spec=0;
  cr.forEach(n=>{const b=slvNodeBlocks(n);n.blk=b;if(b){blocks+=b.blocks;area+=b.area}else{blocks=area=Infinity}mach+=n.machines;frac+=n.made/n.pmach;if(n.rec.i.some(([x])=>SLV_SPECIAL.test(x)))spec++});
  const belts=P.edges.filter(e=>e.to!=null).reduce((a,e)=>a+e.belts,0),lines=P.edges.filter(e=>e.to!=null).length;
  return {blocks,area,machines:mach,frac,spec,belts,lines,crafted:cr.length,eff:mach?P.rate/mach:0};
}
// spec score: lower = better for space (block area) and resources (machines); higher = better for efficiency (items/min per machine)
function solverScore(P,mode,mk){const s=slvStats(P);return mode==="space"?s.area:mode==="resources"?s.machines:s.eff}
// full ordering used by the search (lexicographic, lower wins): the spec score first, then the mode's tie-breaks
function slvKey(P,mode,lk){const s=slvStats(P),c=(P.cycle?1:0)+(lk?Object.values(P.nodes).filter(n=>!n.rec&&lk.has(n.item)).reduce((a,n)=>a+1+n.rate/1e6,0):0);   // lk: items only a locked machine makes (would come from containers): avoided first
  if(mode==="space")return [c,s.area,s.blocks,s.crafted,s.machines,s.belts];
  if(mode==="resources")return [c,s.machines,s.spec,s.lines,s.belts,s.frac];
  return [c,-s.eff,s.frac,-s.spec,s.machines,s.belts];
}
const slvLess=(a,b)=>{for(let i=0;i<a.length;i++){if(a[i]<b[i]-1e-9)return true;if(a[i]>b[i]+1e-9)return false}return false};
function solverPickRecipes(item,rate,mk,mode,opts){
  opts=opts||{};const lock=opts.lock||{},by=plnBy(!!opts.proto,!opts.obs,opts.no),all0=opts.no&&opts.no.length?plnBy(!!opts.proto,!opts.obs):by,lk=new Set([...all0.keys()].filter(k=>!by.get(k))),memo=new Map();let evals=0;
  const ev=pick=>{const key=JSON.stringify(Object.keys(pick).sort().map(k=>[k,pick[k]]));let r=memo.get(key);if(!r){evals++;const P=slvPlan(item,rate,mk,pick,opts);r={P,k:slvKey(P,mode,lk)};memo.set(key,r)}return r};
  const alts=it=>(by.get(it)||[]).map(x=>rk(x.r));
  const choices=P=>Object.values(P.nodes).filter(n=>n.rec&&n.made>0&&!(n.item in lock)&&alts(n.item).length>1).map(n=>n.item);
  let pick={...lock},best=ev(pick);
  const C=choices(best.P),combos=C.reduce((a,it)=>a*alts(it).length,1);
  if(C.length&&C.length<=SLV_EXH&&combos<=SLV_EXH_MAX){   // exhaustive over the choice nodes of the default plan
    const rec=(i,p)=>{if(i===C.length){const r=ev(p);if(slvLess(r.k,best.k)){best=r;pick=p}return}alts(C[i]).forEach(a=>rec(i+1,{...p,[C[i]]:a}))};rec(0,{...lock});
  }else if(C.length){   // greedy: best recipe per node with the rest on default, then combined
    const g={...lock};C.forEach(it=>{let bk=null,ba=null;alts(it).forEach(a=>{const r=ev({...lock,[it]:a});if(!bk||slvLess(r.k,bk)){bk=r.k;ba=a}});g[it]=ba});
    const r=ev(g);if(slvLess(r.k,best.k)){best=r;pick=g}
  }
  // coordinate descent: one node at a time, also reaches nodes that only exist under the new picks
  for(let pass=0;pass<6;pass++){let moved=false;
    for(const it of choices(best.P))for(const a of alts(it)){if(pick[it]===a)continue;const p={...pick,[it]:a},r=ev(p);if(slvLess(r.k,best.k)){best=r;pick=p;moved=true}}
    if(!moved)break}
  // keep only picks that matter in the final plan (unreached nodes dropped)
  const used={};Object.keys(pick).forEach(k=>{const n=best.P.nodes[k];if(n&&n.rec)used[k]=rk(n.rec)});
  return {pick:used,score:solverScore(best.P,mode,mk),evals,P:best.P};
}
function solverRun(item,rate,mk,mode,opts){
  opts=opts||{};mk=mk==null?2:mk;
  const r=solverPickRecipes(item,rate,mk,mode,opts);let mkU=mk;
  if(mode==="resources"){const mx=Math.max(0,...r.P.edges.map(e=>e.flow));mkU=mk;for(let i=0;i<=mk;i++)if(mx<=slvCap(i)+1e-9){mkU=i;break}}
  const P=mkU===mk?r.P:slvPlan(item,rate,mkU,r.pick,opts),s=slvStats(P);
  const D=slvPlan(item,rate,mkU,{},{...opts,lock:{}}).nodes;   // default recipes (no pick) for the "non-default" highlight
  const rows=Object.values(P.nodes).map(n=>({...n,isDef:!n.rec||!D[n.item]||!D[n.item].rec||rk(D[n.item].rec)===rk(n.rec),locked:!!(opts.lock&&n.item in opts.lock)}));
  return {item,rate,mode,mk:mkU,mkIn:mk,pick:r.pick,score:solverScore(P,mode,mkU),evals:r.evals,blockEstimate:s.blocks,blockArea:s.area,machineTotal:s.machines,stats:s,plan:P,rows,cycle:P.cycle};
}

// ---------- UI (index.html #slvW; absent on pages without it) ----------
if(typeof document!=="undefined"&&document.getElementById("slvW")){
  const SLV={ext:[],lock:{},last:null};
  const slvModeNm={space:"Minimal Space",resources:"Minimal Building Resources",efficiency:"Most Output Efficiency"};
  // upgrades: off until the player ticks them (assume nothing past the base tier). Advanced Assembler = its recipes; Logistics Mk2/Mk3 = belt, splitter and underground tier
  // research: every machine past the base Assembler / Refinery and the belt tiers are off until ticked (assume nothing is unlocked); remembered in this browser
  const SLV_UP=[["AA","CRAFT_AdvancedAssembler","Advanced Assembler"],["EC","CRAFT_Enrichment","Enrichment Chamber"],["GC","CRAFT_GrowthChamber","Growth Chamber"],["SC","CRAFT_Supercomputer","Supercomputer"],["RS","CRAFT_RelicSynthesizer","Relic Synthesizer"],["AR","CRAFT_Armoury","Armoury"],["L2",null,"Logistics Mk2"],["L3",null,"Logistics Mk3"],
    // alternate recipes, each behind its own research (game data, extract/rea research.json all_imports REC_*): off = that recipe is not used
    ["OE",null,"Ore Enrichment",(c,r)=>c==="CRAFT_Refinery"&&r.i.some(([x])=>/^ITEM_Enriched\w*Ore$/.test(x)),"Ore Enrichment research: Titanium / Nickel / Cobalt Plates from enriched ore (Refinery)"],
    ["MC",null,"Magnetic Coils Alt",(c,r)=>r.o[0]==="ITEM_MagneticCoils"&&r.i.some(([x])=>x==="ITEM_CobaltPlates"),"Magnetic Coils alternate recipe: 2 Nickel + 2 Cobalt Plates -> 8 coils"],
    ["MG",null,"Maglev Coupling Alt",(c,r)=>r.o[0]==="ITEM_MaglevCoupling"&&c==="CRAFT_AdvancedAssembler","Maglev Coupling alternate recipe (Advanced Assembler)"]];
  const slvRecK=f=>Object.keys(RECS).flatMap(c=>RECS[c].filter(r=>f(c,r)).map(rk));
  $("slvUp").insertAdjacentHTML("beforeend",SLV_UP.map(([k,c,l,f,t])=>`<label class="chk" title="${t?esc(t):c?esc(l)+" (off: its recipes are not used)":esc(l)+": conveyor belt, splitter and underground belt"}"><input type="checkbox" id="slvUp${k}"> ${esc(l)}</label>`).join(""));
  const SLV_UPK="msfb.slvUp",slvNo=()=>SLV_UP.filter(([k,c,l,f])=>(c||f)&&!$("slvUp"+k).checked).flatMap(([k,c,l,f])=>c?[c]:slvRecK(f)),   // locked crafters + the recipe keys of locked alternate recipes
  slvMkMax=()=>$("slvUpL3").checked?2:$("slvUpL2").checked?1:0;
  try{const u=JSON.parse(localStorage.getItem(SLV_UPK)||"{}");SLV_UP.forEach(([k])=>{$("slvUp"+k).checked=!!u["slvUp"+k]})}catch(e){}
  const slvUpSave=()=>{try{localStorage.setItem(SLV_UPK,JSON.stringify(Object.fromEntries(SLV_UP.map(([k])=>["slvUp"+k,$("slvUp"+k).checked]))))}catch(e){}};
  const slvItems=()=>[...plnBy($("slvProto").checked,false,slvNo()).keys()].filter(k=>ITEMS[k]).sort((a,b)=>plnNm(a).localeCompare(plnNm(b)));
  const slvBtn=(b,v)=>{b.innerHTML=(v&&iurl(v)?'<img class="ic" alt="" src="'+iurl(v)+'">':'<span class="ic"></span>')+"<span>"+esc(v?plnNm(v):"(none)")+'</span><span class="ar" aria-hidden="true">▾</span>'};
  const slvOpts=()=>{const ext=[],er={};SLV.ext.forEach(x=>{if(!x.item)return;if(x.rate>0)er[x.item]=(er[x.item]||0)+x.rate;else ext.push(x.item)});
    return $("slvExtOn").checked?{ext,extRates:er}:{ext:[],extRates:{}}};
  function slvExtDraw(){
    const L=$("slvExtL");$("slvExt").hidden=!$("slvExtOn").checked;
    L.innerHTML=SLV.ext.map((x,i)=>`<div class="slvExtR"><button type="button" class="slvExtI" data-i="${i}" aria-haspopup="listbox" aria-label="Existing item ${i+1}"></button><input type="text" inputmode="decimal" data-calc data-i="${i}" class="slvExtN" placeholder="all" value="${x.rate>0?x.rate:""}" aria-label="Rate already available (items/min), empty = all of it"><button type="button" class="slvExtX" data-i="${i}" aria-label="Remove">&times;</button></div>`).join("")||'<div class="sub">No items yet.</div>';
    L.querySelectorAll(".slvExtI").forEach(b=>{const i=+b.dataset.i;slvBtn(b,SLV.ext[i].item);b.onclick=()=>inlinePick(b,slvItems(),id=>{SLV.ext[i].item=id;slvExtDraw();slvRun()},"(none)")});
    L.querySelectorAll(".slvExtN").forEach(e=>{e.onchange=()=>{const v=+e.value;SLV.ext[+e.dataset.i].rate=v>0?v:null;slvRun()}});
    L.querySelectorAll(".slvExtX").forEach(b=>{b.onclick=()=>{SLV.ext.splice(+b.dataset.i,1);slvExtDraw();slvRun()}});
  }
  // miners on this level for the raw ores: drone bays with that ore set (kept) or with no ore set (would be assigned); warning when they fall short
  function slvMinerHtml(R){if(typeof pcbBays!=="function")return"";const B=pcbBays(layer,null),M=pcbMiners(R,B,R.mk),ores=Object.values(R.plan.nodes).filter(n=>RSL.includes(n.item.slice(5).toLowerCase())&&n.item!==R.item&&n.rate>1e-6);
    if(!ores.length)return"";const a=M.alloc.filter(x=>!x.assign).length,u=M.alloc.filter(x=>x.assign).length;
    return `<div>Miners on this level: <b>${M.alloc.length}</b> of ${B.length} free drone bay${B.length===1?"":"s"} used${M.alloc.length?" ("+a+" already mining it"+(u?", "+u+" unset, would be set":"")+")":""}</div>`
      +(M.short.length?`<div class="warnline">${esc(pcbShortTxt(M.short))}</div>`:"")}
  const slvSolve=(it,rate)=>solverRun(it,rate,slvMkMax(),$("slvMode").value,{...slvOpts(),proto:$("slvProto").checked,enr:false,obs:false,lock:SLV.lock,no:slvNo()});
  function slvRun(){
    const it=$("slvItem").value,rate=+$("slvRate").value||0,O=$("slvOut");
    if(!it||!(rate>0)){O.innerHTML='<div class="sub">Pick a goal item and a rate above 0.</div>';SLV.last=null;return}
    const mode=$("slvMode").value,mk=slvMkMax(),o=slvOpts();
    const R=slvSolve(it,rate);SLV.last=R;
    const BY=plnBy($("slvProto").checked,true,slvNo()),ALL=plnBy($("slvProto").checked,true),cr=R.rows.filter(n=>n.rec),alt=cr.filter(n=>n.alts>1).length,nd=cr.filter(n=>!n.isDef).length;
    const order=R.rows.slice().sort((a,b)=>(a.item===it?-1:b.item===it?1:0)||(!!b.rec-!!a.rec)||b.rate-a.rate);
    const row=n=>{const sel=n.rec&&n.alts>1?`<select class="slvAlt" data-item="${esc(n.item)}" aria-label="Recipe for ${esc(plnNm(n.item))}">${(BY.get(n.item)||[]).map(x=>`<option value="${esc(rk(x.r))}"${rk(x.r)===rk(n.rec)?" selected":""}>${esc(plnCname(x.c))}: ${x.r.i.map(([y,q])=>q+" "+plnNm(y)).join(" + ")} -&gt; ${x.r.o[1]} (${secs(x.r.t)} s)</option>`).join("")}</select>`:(n.rec?'<span class="sub">only one</span>':"");
      const ex=n.ext>1e-9?` <span class="sub">(${plnR2(n.ext)} existing)</span>`:"";
      return `<tr class="${n.rec?"":"raw"}${n.isDef?"":" slvAltPick"}"><td>${itemHtml(n.item)}${n.locked?' <span class="sub" title="Fixed by you">&#128274;</span>':""}</td><td>${plnR2(n.rate)}${ex}</td><td>${n.rec?n.machines:"raw"}</td><td>${n.rec?esc(plnCname(n.crafter)):""}</td><td>${n.blk?n.blk.blocks+" &times; "+n.blk.bs.id:""}</td><td>${sel}</td></tr>`};
    const s=R.stats,score=mode==="efficiency"?plnR2(R.score)+" items/min per machine":mode==="space"?R.score+" block area (1x1 = 1)":R.score+" machines";
    O.innerHTML=`<div class="slvSum"><div><b>Goal:</b> ${esc(plnNm(it))} &times; ${plnR2(rate)}/min &middot; <b>Mode:</b> ${slvModeNm[mode]} &middot; <b>Belt:</b> ${MKS[R.mk][0]}${R.mk!==R.mkIn?" (lowest tier that carries every flow)":""}</div>`
      +`<div>Estimated station blocks: <b>${s.blocks}</b> <span class="sub">(area ${s.area} &times; 1x1)</span></div><div>Total machines: <b>${s.machines}</b></div>`
      +`<div>Recipe choices: <b>${cr.length}</b> items (${alt} with alternatives, ${nd} non-default)</div><div class="sub">Score: ${score} &middot; ${R.evals} plans compared</div>`
      +(R.cycle?'<div class="warnline">Recipe loop: figures approximate.</div>':"")+slvMinerHtml(R)
      +((l=>l.length?`<div class="warnline">Needs research you have not ticked: ${l.map(n=>esc(plnNm(n.item))+" ("+[...new Set(ALL.get(n.item).map(x=>plnCname(x.c)))].map(esc).join(" / ")+")").join(", ")}. Supplied from containers when placed.</div>`:"")(R.rows.filter(n=>!n.rec&&!n.ext&&ALL.get(n.item)&&!BY.get(n.item))))+`</div>`
      +`<div class="slvTW"><table class="slvT"><thead><tr><th>Item</th><th>Rate/min</th><th>Machines</th><th>Crafter</th><th>Blocks</th><th title="Recipe used for this item. Pick another one to fix it; the solver then plans around your choice">Recipe</th></tr></thead><tbody>${order.map(row).join("")}</tbody></table></div>`;
  }
  const slvItemSet=id=>{$("slvItem").value=id;slvBtn($("slvItemB"),id);SLV.lock={};const P=id&&plan(id,1,slvMkMax(),{},{},{proto:$("slvProto").checked,enr:false,no:slvNo()});const m=P&&P.nodes[id]&&P.nodes[id].pmach;if(m)$("slvRate").value=Math.max(1,Math.floor(m*100+1e-9)/100);slvRun()};
  slvBtn($("slvItemB"),"");
  $("slvItemB").onclick=()=>inlinePick($("slvItemB"),slvItems(),id=>{slvItemSet(id);$("slvItemB").focus()},"(none)");
  $("slvRate").oninput=$("slvRate").onchange=slvRun;
  $("slvMode").onchange=slvRun;
  SLV_UP.forEach(([k])=>{const i="slvUp"+k;$(i).onchange=()=>{if(i==="slvUpL3"&&$(i).checked)$("slvUpL2").checked=true;if(i==="slvUpL2"&&!$(i).checked)$("slvUpL3").checked=false;if(!/L\d/.test(k))SLV.lock={};slvUpSave();slvRun()}});   // Mk3 implies Mk2
  $("slvProto").onchange=()=>{if(!$("slvProto").checked)SLV.lock={};slvRun()};
  $("slvExtOn").onchange=()=>{slvExtDraw();slvRun()};
  $("slvExtAdd").onclick=()=>{SLV.ext.push({item:"",rate:null});slvExtDraw();const b=$("slvExtL").querySelector(".slvExtR:last-child .slvExtI");if(b)b.click()};
  $("slvReset").onclick=()=>{SLV.lock={};slvRun()};
  $("slvOut").onchange=ev=>{const t=ev.target;if(t.classList.contains("slvAlt")){SLV.lock[t.dataset.item]=t.value;slvRun()}};
  // Copy to Planner: same item, rate, belt, Protomatter / enriched settings and the solver's picks; the planner has no existing capacity, so those items are planned in full there
  $("slvCopy").onclick=()=>{const R=SLV.last;if(!R){toast("Nothing to copy: pick a goal item");return}
    $("plnProto").value=$("slvProto").checked?"1":"0";plnFillItems();$("plnItem").value=R.item;plnItemRefresh();
    $("plnRate").value=R.rate;$("plnMk").value=R.mk;$("plnEnr").checked=Object.values(R.plan.nodes).some(n=>n.rec&&n.rec.i.some(([x])=>PLN_ENR.test(x)));PLN_PICK={...R.pick};PLN_OFF=new Map();
    if(document.documentElement.classList.contains("mob"))slvT(true);   // phone: one sheet at a time, the planner takes the screen
    if($("pln").hidden)$("plnB").click();else{plnDraw();plnFit()}
    if(Object.keys(slvOpts().extRates).length||slvOpts().ext.length)toast("Copied. The planner has no existing capacity: those items are planned in full there")};
  // Place in station: pcb.js into the free floor of this level (selected blocks only, if any). Each click is a new layout (seed) and a new copy; Undo removes it.
  $("slvPlace").onclick=()=>{const R=SLV.last,M=$("slvPlMsg");if(!R){toast("Nothing to place: pick a goal item");return}
    const only=[...sel].map(id=>S.blocks.find(b=>b.id===id)).filter(b=>b&&!isM(b)&&b.h===layer&&floorRect(b));   // only blocks with a floor limit the placement
    M.textContent="Placing…";SLV.seed=(SLV.seed||0)+1;
    setTimeout(()=>{let P;try{P=pcbRun(R,layer,R.mk,{only:only.length?only:null,seed:SLV.seed})}catch(e){console.error(e);P={ok:false,why:"internal error: "+e.message}}
      if(!P.ok){M.textContent=P.why+(P.warn?" ⚠ "+P.warn:"");toast(P.why);return}
      const A=pcbApply(P,layer);if(!A.ok){M.textContent=A.why;toast(A.why);return}
      const s=P.stat,t=s.machines+" machines, "+(s.miners?s.miners+" miner"+(s.miners>1?"s":"")+(P.assign.length?" ("+P.assign.length+" newly set)":"")+", ":"")+s.containers+" containers, "+s.belts+" belts, "+s.splitters+" splitters, "+s.ug+" underground pieces in "+s.blocks+" block"+(s.blocks===1?"":"s")+" ("+s.span[0]+"×"+s.span[1]+" cells)"
        +(s.seeds?". Growth loop: put the seed items in the "+s.seeds+" seed container"+(s.seeds>1?"s":"")+" (pre-filled in the plan)":"")
        +(P.extra.length?". "+P.extra.length+" extra machine"+(P.extra.length>1?"s":"")+" ("+[...new Set(P.extra)].map(plnNm).join(", ")+") so each consumer gets its full share":"")
        +(P.hand.length?". Hand-crafted in the Armoury: "+P.hand.map(plnNm).join(", ")+" (its ingredients collect in containers)":"")+". Undo removes it.";
      M.textContent="Placed "+t+(P.warn?" ⚠ "+P.warn:"");toast(P.warn?"Placed, but not enough miners":"Placed "+s.machines+" machines");
      if(document.documentElement.classList.contains("mob"))slvT(true);   // phone: the sheet would cover the result
      if(view!=="F")setView("F");
      const x0=Math.min(...A.ms.map(b=>b.x)),x1=Math.max(...A.ms.map(b=>b.x+dim(b).w)),y0=Math.min(...A.ms.map(b=>b.y)),y1=Math.max(...A.ms.map(b=>b.y+dim(b).h)),c=CELLS.F;
      const cr=$("cv").getBoundingClientRect(),wr=$("slvW").hidden?null:$("slvW").getBoundingClientRect(),vw=wr&&wr.left>cr.left+200?Math.min(W,wr.left-cr.left):W;   // centre in the canvas part left of the Solver window
      V.z=Math.max(.2,Math.min(4,Math.min(vw*.85/((x1-x0)*c),H*.85/((y1-y0)*c))));V.ox=vw/2-(x0+x1)/2*c*V.z;V.oy=H/2-(y0+y1)/2*c*V.z;draw();
    },20)};
  // Max: highest rate the level's free miners and free floor support (pcbMaxRate), same block selection rule as Place in station
  $("slvMax").onclick=async()=>{const it=$("slvItem").value,M=$("slvPlMsg");if(!it){toast("Pick a goal item first");return}
    const only=[...sel].map(id=>S.blocks.find(b=>b.id===id)).filter(b=>b&&!isM(b)&&b.h===layer&&floorRect(b));
    $("slvMax").disabled=true;M.textContent="Max: checking miners and floor…";await new Promise(f=>setTimeout(f,20));
    let r;try{r=await pcbMaxRate(x=>slvSolve(it,x),layer,{only:only.length?only:null},t=>{M.textContent=t})}catch(e){console.error(e);r={ok:false,why:"internal error: "+e.message}}
    $("slvMax").disabled=false;
    if(!r.ok){M.textContent="Max: "+r.why;toast(r.why);return}
    $("slvRate").value=r.rate;slvRun();SLV.seed=r.seed-1;/* Place in station next uses the layout that fitted */M.textContent="Max "+r.rate+"/min on this level, limited by "+r.by+".";toast("Rate set to "+r.rate+"/min")};
  const slvT=h=>{$("slvW").hidden=h;$("slvB").setAttribute("aria-pressed",!h);if(typeof fmSync==="function")fmSync();if(!h)slvRun()};
  $("slvB").onclick=()=>slvT(!$("slvW").hidden);$("slvWX").onclick=()=>{slvT(true);$("slvB").focus()};
  slvExtDraw();
  window.__slv={S:SLV,run:slvRun,setItem:slvItemSet};
}
