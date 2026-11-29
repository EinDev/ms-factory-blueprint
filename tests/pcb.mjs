// PCB placer (js/pcb.js): solver plan placed into EXISTING station blocks, belts routed freely. Checks: simulated output reaches the goal rate,
// pieces stay on the floor and off existing machines, selected blocks only, not-enough-floor error, Solver "Place in station" button + undo.
// Run: node tests/pcb.mjs   (PW = playwright module path, CHROME = browser binary; both optional; CASE=<regex on label>)   Exit 1 on FAIL or page error.
import {createRequire} from 'module';
import path from 'path';
import {fileURLToPath, pathToFileURL} from 'url';
const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PW || 'playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const br = await chromium.launch(process.env.CHROME ? {executablePath: process.env.CHROME, headless: true} : {headless: true});
const pg = await (await br.newContext({viewport: {width: 1400, height: 900}})).newPage();
const errs = [];
pg.on('pageerror', e => errs.push(e.message));
pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await pg.goto(pathToFileURL(ROOT + '/index.html').href);
await pg.waitForFunction(() => window.__fb && typeof pcbRun === 'function' && window.__slv);
let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) fails++ };
const flt = process.env.CASE && new RegExp(process.env.CASE);

// station of gw x gh 2x2 blocks on level 0; optional extra pieces (existing factory)
const setup = (gw, gh, extra) => pg.evaluate(([gw, gh, extra]) => {
  S.blocks = []; uid = 1; layer = 0; sel = new Set();
  const cls = CATALOG.blocks.find(b => b.name === 'BPO_Station_02').class;
  for (let i = 0; i < gw; i++) for (let j = 0; j < gh; j++) S.blocks.push({id: uid++, cls, x: i * 2, y: j * 2, h: 0, rot: 0, pid: 0});
  (extra || []).forEach(b => {const o = {id: uid++, h: 0, rot: 0, pid: 0, ...b}; if (b.name) {o.cls = CATALOG.blocks.find(q => q.name === b.name).class; delete o.name} S.blocks.push(o)});
  all(); return S.blocks.length;
}, [gw, gh, extra || null]);

// place + simulate: rate into the goal sinks (or, hand-crafted goal, into the ingredient sinks) over [warm, warm+win] s
const run = (item, rate, mode, opts) => pg.evaluate(([item, rate, mode, opts]) => {
  const R = solverRun(item, rate, 1, mode, {}), n0 = S.blocks.length, before = JSON.stringify(S.blocks);
  const P = pcbRun(R, 0, R.mk, {seed: 3, only: opts.only ? S.blocks.filter(b => opts.only.includes(b.id)) : null});
  if (!P.ok) return {why: P.why};
  const A = pcbApply(P, 0); if (!A.ok) return {why: A.why};
  const add = S.blocks.slice(n0), ids = new Set(add.map(b => b.id));
  const kept = JSON.stringify(S.blocks.slice(0, n0)) === before;
  const bad = noBuildWhy(add.map(mItem)).length;
  // every enabled port of a new machine / container has a belt or splitter on its outer cell (no live port left dangling)
  const occ = new Map(); S.blocks.filter(b => b.h === 0 && isM(b)).forEach(b => {const d = dim(b); for (let i = 0; i < d.w; i++) for (let j = 0; j < d.h; j++) occ.set((b.x + i) + ',' + (b.y + j), b)});
  let dangling = 0; add.filter(b => !isBelt(b) && def(b.cls).category !== 'Splitters').forEach(b => portsOf(b).forEach(p => {if (!p.en) return; const t = occ.get((p.x + p.nx) + ',' + (p.y + p.ny)); if (!t || !(isBelt(t) || def(t.cls).category === 'Splitters')) dangling++}));
  const inSel = opts.only ? add.every(b => {const f = floorAt(0, Math.floor(b.x / FC), Math.floor(b.y / FC)); const g = floorAt(0, Math.floor((b.x + 2) / FC), Math.floor((b.y + 2) / FC)); return (f && opts.only.includes(f.id)) || (g && opts.only.includes(g.id))}) : true;
  const Ar = areas(0), door = Ar.rects.filter(r => !Ar.floors.some(f => f === r)).filter(r => !Ar.floors.some(f => r.x >= f.x && r.y >= f.y && r.x + r.w <= f.x + f.w && r.y + r.h <= f.y + f.h));
  const inDoor = add.filter(b => !isBelt(b)).filter(b => {const d = dim(b); return door.some(r => hitR({x: b.x, y: b.y, w: d.w, h: d.h}, r))}).map(b => shortCls(b.cls) + '@' + b.x + ',' + b.y);
  const ugLong = ugPairs(add).filter(q => q.n > q.max).map(q => q.n + '/' + q.max);   // at most maxApart cells inclusive (Mk1: 8 = 6 between, confirmed in game)
  const tiers = {}; add.filter(b => /Conveyor|Splitter|Underground/.test(b.cls)).forEach(b => {const t = /3$/.test(b.cls) ? 3 : /2$/.test(b.cls) ? 2 : 1; tiers['Mk' + t] = (tiers['Mk' + t] || 0) + 1});
  const sinks = add.filter(b => b.ct && !b.ct.length);
  const want = {};
  if (P.hand.includes(item)) R.plan.edges.forEach(e => {if (e.to === item) want[e.from] = (want[e.from] || 0) + e.flow}); else want[item] = R.plan.nodes[item].made;
  smSet(true); simReset();
  const stock = () => {const o = {}; sinks.forEach(b => {const cn = SIM.C.get(b.id); if (cn) cn.st.forEach((r, k) => {o[k] = (o[k] || 0) + r.n})}); return o};
  let s0 = {}; for (let s = 0; s < opts.warm + opts.win; s++) {simAdvance(1, 1); if (s === opts.warm - 1) s0 = stock()}
  const s1 = stock(), got = {}; Object.keys(want).forEach(k => {got[k] = Math.round(((s1[k] || 0) - (s0[k] || 0)) * 60 / opts.win * 100) / 100});
  smSet(false);
  return {stat: P.stat, tiers, kept, bad, dangling, inSel, inDoor, ugLong, want, got, added: add.length, ms: P.stat.ms, warn: P.warn, assign: P.assign, rs: S.blocks.filter(b => rsOk(b.cls)).map(b => b.rs || ''), boxes: add.filter(b => b.ct).map(b => b.ct.map(c => c.item).join('') || 'sink')};
}, [item, rate, mode, opts]);

const CASES = [
  ['Capacitor 30 resources', 'ITEM_Capacitor', 30, 'resources', 3, 3],
  ['Hull Plates 120 space', 'ITEM_HullPlates', 120, 'space', 3, 3],
  ['Thruster 10 resources', 'ITEM_Thruster', 10, 'resources', 4, 4],
  ['Enzyme 30 (growth loop, seed)', 'ITEM_Enzyme', 30, 'resources', 3, 3],
  ['Backpack Mk1 5 (Armoury: hand-crafted)', 'ITEM_BackpackMk1', 5, 'resources', 5, 5],
];
for (const [label, item, rate, mode, gw, gh] of CASES) {
  if (flt && !flt.test(label)) continue;
  await setup(gw, gh);
  const r = await run(item, rate, mode, {warm: 1200, win: 1200});
  if (r.why) { check(false, label + ': ' + r.why); continue }
  console.log('   ' + label + ' ' + JSON.stringify(r.stat) + ' tiers ' + JSON.stringify(r.tiers) + ' got ' + JSON.stringify(r.got));
  check(r.bad === 0 && r.kept, label + ': every piece on free floor, existing blocks untouched');
  check(r.dangling === 0, label + ': no live port without a belt (' + r.dangling + ')');
  check(!r.ugLong.length, label + ': every underground at most maxApart cells long (Mk1: 6 between) (' + r.ugLong.slice(0, 4) + ')');
  check(!r.inDoor.length, label + ': no machine, container or splitter in a doorway (' + r.inDoor.slice(0, 4) + ')');
  const ok = Object.keys(r.want).every(k => r.got[k] >= r.want[k] * 0.95);
  check(ok, label + ': simulation delivers ' + JSON.stringify(r.got) + ' of ' + JSON.stringify(Object.fromEntries(Object.entries(r.want).map(([k, v]) => [k, Math.round(v * 100) / 100]))));
}

if (!flt || flt.test('tier')) {
  // Logistics Mk2 unlocked: Mk2 pieces only on lines over 60/min
  const tier = (item, rate) => pg.evaluate(([item, rate]) => {const R = solverRun(item, rate, 1, 'resources', {}), P = pcbRun(R, 0, 1, {seed: 2}); if (!P.ok) return {why: P.why};
    const c = {}; P.ms.filter(m => /Conveyor|Splitter|Underground/.test(m.cls)).forEach(m => {const t = /2$/.test(m.cls) ? 'Mk2' : 'Mk1'; c[t] = (c[t] || 0) + 1}); return c}, [item, rate]);
  await setup(3, 3); const a = await tier('ITEM_Capacitor', 10);
  check(!a.why && a.Mk1 > 0 && !a.Mk2, 'Mk2 unlocked, no line over 60/min: all Mk1 (' + JSON.stringify(a) + ')');
  await setup(4, 4); const b = await tier('ITEM_HullPlates', 120);
  check(!b.why && b.Mk1 > 0 && !b.Mk2, 'Hull Plates 120: every line fits Mk1, so no Mk2 (' + JSON.stringify(b) + ')');
  // throughput need: one nickel bay must deliver 140/min (2 ports), more than two Mk1 belts: its lines go Mk2, the rest stays Mk1
  await setup(4, 4, [{name: 'BPO_MiningDroneBayBlock', x: 8, y: 0, rot: 0, rs: 'nickelore'}, {name: 'BPO_MiningDroneBayBlock', x: 8, y: 2, rot: 0, rs: 'titaniumore'}]);
  const c = await tier('ITEM_Capacitor', 70);
  check(!c.why && c.Mk2 > 0 && c.Mk1 > 0, 'scarce miner (140/min from 2 ports): Mk2 on its lines, Mk1 elsewhere (' + JSON.stringify(c) + ')');
}
if (!flt || flt.test('miners')) {
  // A: bay set to nickel ore (kept), an unset bay (gets titanium ore), a bay set to silica (not needed: never switched, never used)
  const bay = (x, y, rot, rs) => ({name: 'BPO_MiningDroneBayBlock', x, y, rot, ...(rs ? {rs} : {})});
  await setup(3, 3, [bay(6, 0, 0, 'nickelore'), bay(6, 2, 0, null), bay(-1, 0, 2, 'silica')]);
  let r = await run('ITEM_Capacitor', 30, 'resources', {warm: 1200, win: 600});
  if (r.why) check(false, 'miners A: ' + r.why); else {
    console.log('   miners A ' + JSON.stringify({stat: r.stat, assign: r.assign, rs: r.rs, boxes: r.boxes, warn: r.warn, got: r.got}));
    check(r.stat.miners === 2 && JSON.stringify(r.rs) === JSON.stringify(['nickelore', 'titaniumore', 'silica']), 'miners A: nickel bay kept, unset bay set to titanium ore, silica bay untouched (' + r.rs + ')');
    check(r.boxes.every(b => b === 'sink') && !r.warn, 'miners A: no ore containers, no warning (' + r.boxes + ')');
    check(r.got.ITEM_Capacitor >= 30 * 0.95 && r.bad === 0, 'miners A: delivers ' + r.got.ITEM_Capacitor + ' from the miners');
  }
  // B: no free miner for titanium ore (only nickel + silica bays): warning, containers for the rest, assignments unchanged
  await setup(3, 3, [bay(6, 0, 0, 'nickelore'), bay(-1, 0, 2, 'silica')]);
  r = await run('ITEM_Capacitor', 30, 'resources', {warm: 1200, win: 600});
  if (r.why) check(false, 'miners B: ' + r.why); else {
    check(/Not enough miners: Titanium Ore 0 of 30\/min/.test(r.warn || ''), 'miners B: warning (' + r.warn + ')');
    check(JSON.stringify(r.rs) === JSON.stringify(['nickelore', 'silica']) && r.boxes.includes('ITEM_TitaniumOre') && !r.boxes.includes('ITEM_NickelOre'), 'miners B: assignments unchanged, titanium ore from a container (' + r.boxes + ')');
    check(r.got.ITEM_Capacitor >= 30 * 0.95, 'miners B: still delivers ' + r.got.ITEM_Capacitor);
  }
  // user station shape: a row of 2x2 A blocks with drone bays docked on top (rot 3), one bay selected; the first floor row under the bays must stay routable
  r = await pg.evaluate(() => {
    const st = CATALOG.blocks.find(b => b.name === 'BPO_Station_02A').class, bay = CATALOG.blocks.find(b => b.name === 'BPO_MiningDroneBayBlock').class;
    S.blocks = []; uid = 1; layer = 0;
    [[17, 19], [19, 19], [21, 19], [18, 21], [20, 21]].forEach(([x, y]) => S.blocks.push({id: uid++, cls: st, x, y, h: 0, rot: 0, pid: 0}));
    for (let i = 0; i < 6; i++) S.blocks.push({id: uid++, cls: bay, x: 17 + i, y: 18, h: 0, rot: 3, pid: 0});
    all();
    const R = solverRun('ITEM_Capacitor', 30, 1, 'resources', {}), P = pcbRun(R, 0, R.mk, {only: [S.blocks[6]]});
    return P.ok ? {ok: true, miners: P.stat.miners, warn: P.warn, boxes: P.ms.filter(m => m.ct).length} : {why: P.why};
  });
  check(r.ok && r.miners === 2 && !r.warn && r.boxes === 1, 'bays docked on top, a bay selected: placed from 2 miners, only the output container (' + JSON.stringify(r) + ')');
  // Solver summary shows the warning before placing
  await setup(3, 3, [bay(6, 0, 0, 'nickelore'), bay(-1, 0, 2, 'silica')]);
  const w = await pg.evaluate(() => {S.blocks = S.blocks.filter(b => !isM(b)); all(); $('slvW').hidden = false; window.__slv.setItem('ITEM_Capacitor'); $('slvRate').value = 30; window.__slv.run(); return [...document.querySelectorAll('#slvOut .slvSum div')].map(d => d.textContent).filter(t => /iner/.test(t)).join(' | ')});
  check(/Miners on this level: 1 of 2/.test(w) && /Not enough miners/.test(w), 'Solver summary: miners line + warning (' + w + ')');
  await pg.evaluate(() => {$('slvW').hidden = true});
}
if (!flt || flt.test('max')) {
  // Max rate: one nickel + one titanium bay on a big floor, Mk1 belts: nickel ore (2 per Capacitor) caps it near 60/min; the result must place without a miner warning
  const bay = (x, y, rot, rs) => ({name: 'BPO_MiningDroneBayBlock', x, y, rot, ...(rs ? {rs} : {})});
  await setup(5, 5, [bay(10, 0, 0, 'nickelore'), bay(10, 2, 0, 'titaniumore')]);
  const m = await pg.evaluate(async () => {const run = r => solverRun('ITEM_Capacitor', r, 0, 'resources', {}); const t0 = performance.now(); const x = await pcbMaxRate(run, 0, {}); x.ms = Math.round(performance.now() - t0);
    if (x.ok) {const R = run(x.rate), P = pcbRun(R, 0, R.mk, {seed: x.seed}); x.place = P.ok ? (P.warn || 'ok') : P.why; const R2 = run(x.rate * 1.05); x.short105 = pcbMiners(R2, pcbBays(0, null), R2.mk).short.length > 0} return x});
  check(m.ok && /miners \(Nickel Ore\)/.test(m.by) && m.short105 && m.place === 'ok', 'Max rate limited by the nickel miner, 5% more is short: ' + JSON.stringify(m));
  // the reported station shape through the button: 6 unset bays on top of 2x2 A blocks
  await pg.evaluate(() => {const st = CATALOG.blocks.find(b => b.name === 'BPO_Station_02A').class, bc = CATALOG.blocks.find(b => b.name === 'BPO_MiningDroneBayBlock').class;
    S.blocks = []; uid = 1; layer = 0; sel = new Set(); [[17, 19], [19, 19], [21, 19], [18, 21], [20, 21]].forEach(([x, y]) => S.blocks.push({id: uid++, cls: st, x, y, h: 0, rot: 0, pid: 0}));
    for (let i = 0; i < 6; i++) S.blocks.push({id: uid++, cls: bc, x: 17 + i, y: 18, h: 0, rot: 3, pid: 0}); all();
    if ($('slvW').hidden) $('slvB').click(); window.__slv.setItem('ITEM_Capacitor')});
  await pg.click('#slvMax');
  await pg.waitForFunction(() => /^Max [\d.]+\/min|^Max: (?!trying|checking)/.test(document.getElementById('slvPlMsg').textContent), null, {timeout: 120000});
  const u = await pg.evaluate(() => ({msg: $('slvPlMsg').textContent, rate: +$('slvRate').value}));
  console.log('   ' + u.msg);
  check(/^Max [\d.]+\/min on this level, limited by/.test(u.msg) && u.rate > 0, 'Max button on the reported station: ' + u.msg);
  await pg.click('#slvPlace');
  await pg.waitForFunction(() => /^Placed|not|failed|error/i.test(document.getElementById('slvPlMsg').textContent), null, {timeout: 60000});
  const pl = await pg.evaluate(() => $('slvPlMsg').textContent);
  check(/^Placed/.test(pl) && !/⚠/.test(pl), 'places at the max rate with no miner warning: ' + pl.slice(0, 100));
  await pg.evaluate(() => {$('slvW').hidden = true});
}
if (!flt || flt.test('existing')) {
  // existing factory in the middle block: an Assembler with a live port and a belt; the new factory must route around and never link to them
  await setup(3, 3, [{cls: 'DAT_Assembler', x: 40, y: 40, rec: null}, {cls: 'DAT_ConveyorBelt2', x: 45, y: 42, rot: 0}, {cls: 'DAT_ConveyorBelt2', x: 46, y: 42, rot: 0}]);
  const r = await run('ITEM_Capacitor', 30, 'resources', {warm: 1200, win: 600});
  check(!r.why && r.kept && r.bad === 0, 'existing machine + belts kept, nothing overlaps them' + (r.why ? ': ' + r.why : ''));
  check(!r.why && r.got.ITEM_Capacitor >= 30 * 0.95, 'existing pieces: still delivers ' + (r.got && r.got.ITEM_Capacitor));
}
if (!flt || flt.test('selected')) {
  await setup(3, 3);
  const r = await run('ITEM_Capacitor', 30, 'resources', {warm: 600, win: 600, only: [5]});
  check(!r.why && r.inSel, 'only the selected block is used' + (r.why ? ': ' + r.why : ''));
}
if (!flt || flt.test('floor')) {
  // a selected block without a floor (drone bay) does not limit the placement (it used to leave 0 free cells)
  await setup(2, 2, [{name: 'BPO_MiningDroneBayBlock', x: 4, y: 0, rot: 0}]);
  const sb = await pg.evaluate(() => {const R = solverRun('ITEM_Capacitor', 30, 1, 'resources', {}), bay = S.blocks.find(b => rsOk(b.cls)), a = pcbRun(R, 0, 1, {only: [bay]}), b = pcbRun(R, 0, 1, {only: [S.blocks[0]]}); return {a: a.ok ? 'ok' : a.why, b: b.ok ? 'ok' : b.why}});
  check(sb.a === 'ok', 'selected drone bay only: whole level used (' + sb.a + ')');
  check(sb.b === 'ok' || /selected block/.test(sb.b), 'one selected block: placed there, or the message names the selection (' + sb.b + ')');
  await pg.evaluate(() => {S.blocks = [{id: 1, cls: CATALOG.blocks.find(b => b.name === 'BPO_Station_01').class, x: 0, y: 0, h: 0, rot: 0, pid: 0}]; uid = 2; all()});
  const r = await pg.evaluate(() => pcbRun(solverRun('ITEM_AdvancedCircuits', 10, 1, 'resources', {}), 0, 1, {}));
  check(!r.ok && /not enough free floor/.test(r.why), 'too little floor: clear message (' + r.why + ')');
  const e = await pg.evaluate(() => {S.blocks = []; all(); return pcbRun(solverRun('ITEM_Capacitor', 10, 1, 'resources', {}), 0, 1, {})});
  check(!e.ok && /no station floor/.test(e.why), 'no blocks: clear message');
}
if (!flt || flt.test('button')) {
  await setup(3, 3);
  await pg.click('#winM'); await pg.click('#slvB');
  await pg.evaluate(() => window.__slv.setItem('ITEM_Capacitor'));
  await pg.fill('#slvRate', '30'); await pg.dispatchEvent('#slvRate', 'change');
  const n0 = await pg.evaluate(() => S.blocks.length);
  await pg.click('#slvPlace');
  await pg.waitForFunction(() => /Placed|not|failed|error/i.test(document.getElementById('slvPlMsg').textContent));
  const u = await pg.evaluate(() => ({msg: $('slvPlMsg').textContent, n: S.blocks.length, view}));
  check(/^Placed \d+ machines/.test(u.msg) && u.n > n0 && u.view === 'F', 'Place in station button: ' + u.msg.slice(0, 90));
  await pg.locator('#cv').screenshot({path: ROOT + '/tests/shots/pcb-capacitor.png'});
  await pg.evaluate(() => undo());
  check(await pg.evaluate(() => S.blocks.length) === n0, 'one Undo removes the placed factory');
}
check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
await br.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails || errs.length ? 1 : 0);
