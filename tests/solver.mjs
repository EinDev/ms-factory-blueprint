// Solver (js/solver.js, SOLVER_CONCEPT.md): the three modes, existing capacity, block estimate, UI window and Copy to Planner.
// Run: node tests/solver.mjs   (PW = playwright module path, CHROME = browser binary; both optional)   Exit 1 on FAIL or page error.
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
await pg.waitForFunction(() => window.__fb && typeof solverRun === 'function' && window.__slv);
let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) fails++ };

const R = await pg.evaluate(() => {
  const by = plnBy(false, true), out = {};
  // goal with a deep tree and alternatives somewhere in it
  const goals = [...by.keys()].filter(k => ITEMS[k]).map(k => {const P = slvPlan(k, 10, 2, {}, {}); return {k, n: Object.values(P.nodes).filter(n => n.rec).length, a: Object.values(P.nodes).filter(n => n.rec && n.alts > 1).length}}).filter(g => g.a >= 2).sort((a, b) => b.n - a.n);
  out.goal = goals[0] && goals[0].k;out.nGoals = goals.length;
  const G = out.goal, t0 = performance.now();
  for (const m of ['space', 'resources', 'efficiency']) {
    const r = solverRun(G, 10, 2, m, {}), d = slvPlan(G, 10, r.mk, {}, {}), ds = slvStats(d);
    out[m] = {score: r.score, blocks: r.blockEstimate, area: r.blockArea, mach: r.machineTotal, mk: r.mk, evals: r.evals, def: {area: ds.area, mach: ds.machines, eff: ds.eff},
      goalRate: r.plan.nodes[G].made, picksValid: Object.entries(r.pick).every(([it, k]) => (by.get(it) || []).some(x => rk(x.r) === k)),
      planMatch: (() => {const P = plan(G, 10, r.mk, {}, r.pick, {}); return Object.values(P.nodes).filter(n => n.rec).reduce((a, n) => a + n.machines, 0) === r.machineTotal})()};
  }
  out.ms = performance.now() - t0;
  // existing capacity: one intermediate fully external, one partly
  const P0 = slvPlan(G, 10, 2, {}, {}), mids = Object.values(P0.nodes).filter(n => n.rec && n.item !== G).sort((a, b) => b.machines - a.machines);
  const A = mids[0];
  out.extFull = {item: A.item, before: slvStats(P0).machines, after: slvStats(slvPlan(G, 10, 2, {}, {ext: [A.item]})).machines, raw: !slvPlan(G, 10, 2, {}, {ext: [A.item]}).nodes[A.item].rec};
  const half = A.rate / 2, Ph = slvPlan(G, 10, 2, {}, {extRates: {[A.item]: half}}), nh = Ph.nodes[A.item];
  out.extHalf = {rate: A.rate, made: nh.made, ext: nh.ext, mach: nh.machines, want: Math.ceil(half / A.pmach - 1e-9), total: slvStats(Ph).machines};
  const Pg = slvPlan(G, 10, 2, {}, {extRates: {[G]: 4}});
  out.extGoal = {made: Pg.nodes[G].made, rate: Pg.nodes[G].rate, ext: Pg.nodes[G].ext};
  const Pall = slvPlan(G, 10, 2, {}, {extRates: {[G]: 20}});
  out.extAll = {mach: slvStats(Pall).machines, goal: !!Pall.nodes[G]};
  // block estimate: machines per block grows with the block, an Assembler 5x5 (+gutter) packs 4 per 14x14
  out.mpb = SLV_BS.map(b => slvMpb('CRAFT_Assembler', b));
  // resources: lowest belt tier carrying the biggest flow
  const rr = solverRun(G, 1, 2, 'resources', {});out.resMk = {mk: rr.mk, max: Math.max(...rr.plan.edges.map(e => e.flow))};
  // locked recipe is kept by the search
  const alt = Object.values(P0.nodes).find(n => n.rec && n.alts > 1), other = by.get(alt.item).map(x => rk(x.r)).find(k => k !== rk(alt.rec));
  out.lock = solverRun(G, 10, 2, 'space', {lock: {[alt.item]: other}}).pick[alt.item] === other || !solverRun(G, 10, 2, 'space', {lock: {[alt.item]: other}}).plan.nodes[alt.item].rec;
  return out;
});
console.log(JSON.stringify(R));
check(R.goal, 'found a goal with >= 2 choice nodes (' + R.nGoals + ' candidates): ' + R.goal);
for (const m of ['space', 'resources', 'efficiency']) {
  const x = R[m];
  check(x.picksValid, m + ': every pick is a real recipe key');
  check(x.planMatch, m + ': plan() with the picks gives the same machine total (' + x.mach + ')');
  check(Math.abs(x.goalRate - 10) < 1e-6, m + ': goal planned at 10/min');
}
check(R.space.area <= R.space.def.area, 'space: area ' + R.space.area + ' <= default ' + R.space.def.area);
check(R.resources.mach <= R.resources.def.mach, 'resources: machines ' + R.resources.mach + ' <= default ' + R.resources.def.mach);
check(R.efficiency.score >= R.efficiency.def.eff - 1e-9, 'efficiency: ' + R.efficiency.score + ' >= default ' + R.efficiency.def.eff);
check(R.resources.mach <= R.space.mach && R.space.area <= R.resources.area, 'each mode wins its own metric');
check(R.efficiency.mk === 2, 'efficiency keeps the top belt tier');
check(R.ms < 5000, 'three solves in ' + Math.round(R.ms) + ' ms');
check(R.extFull.raw && R.extFull.after < R.extFull.before, 'ext item is raw and machines drop ' + R.extFull.before + ' -> ' + R.extFull.after);
check(Math.abs(R.extHalf.made - R.extHalf.rate / 2) < 1e-6 && Math.abs(R.extHalf.ext - R.extHalf.rate / 2) < 1e-6 && R.extHalf.mach === R.extHalf.want, 'ext rate: only the delta is planned (' + R.extHalf.made + ' of ' + R.extHalf.rate + ', ' + R.extHalf.mach + ' machines)');
check(Math.abs(R.extGoal.made - 6) < 1e-6 && R.extGoal.rate === 10 && R.extGoal.ext === 4, 'existing goal rate subtracted (makes 6 of 10)');
check(R.extAll.mach === 0 && R.extAll.goal, 'goal fully covered: nothing to build');
check(R.mpb[0] === 4 && R.mpb[1] > R.mpb[0] && R.mpb[2] > R.mpb[1], 'Assembler per block 14x14/14x30/30x30: ' + R.mpb.join('/'));
check(R.resMk.mk === [60, 120, 180].findIndex(c => R.resMk.max <= c + 1e-9) || (R.resMk.mk === 2 && R.resMk.max > 180), 'resources: lowest belt tier ' + R.resMk.mk + ' for max flow ' + R.resMk.max);
check(R.lock, 'locked recipe kept');

// UI
await pg.click('#winM');
await pg.click('#slvB');
check(await pg.isVisible('#slvW'), 'solver window opens from Windows');
// research checkboxes: all off by default (base Assembler / Refinery, Mk1 belts)
const ups = await pg.evaluate(() => [...document.querySelectorAll('#slvUp input')].map(i => i.id + '=' + i.checked));
check(ups.length === 11 && ups.every(u => /=false$/.test(u)), 'research checkboxes, all off by default: ' + ups.join(' '));
const base = await pg.evaluate(() => {
  const crs = R => [...new Set(Object.values(R.plan.nodes).filter(n => n.rec).map(n => n.crafter))];
  window.__slv.setItem('ITEM_ReinforcedPlates'); $('slvRate').value = 30; window.__slv.run();
  const R1 = window.__slv.S.last, sum1 = document.querySelector('#slvOut .slvSum').textContent;
  window.__slv.setItem('ITEM_TitaniumPlates'); $('slvRate').value = 60; $('slvMode').value = 'efficiency'; window.__slv.run();
  const R2 = window.__slv.S.last;
  window.__slv.setItem('ITEM_EncodedSimulationMatrix'); $('slvRate').value = 1; $('slvMode').value = 'space'; window.__slv.run();
  const warn = [...document.querySelectorAll('#slvOut .warnline')].map(d => d.textContent).join(' | ');
  $('slvUpL3').click(); const l2 = $('slvUpL2').checked, mk = window.__slv.S.last.mk;
  $('slvUpEC').click(); window.__slv.setItem('ITEM_TitaniumPlates'); $('slvRate').value = 60; $('slvMode').value = 'efficiency'; window.__slv.run();
  const R3a = window.__slv.S.last;   // chamber but no Ore Enrichment research: the enriched-ore plate recipe is still locked
  $('slvUpOE').click(); window.__slv.run();
  const R3 = window.__slv.S.last;
  window.__slv.setItem('ITEM_MagneticCoils'); $('slvRate').value = 60; window.__slv.run();
  const mc = window.__slv.S.last.rows.find(n => n.item === 'ITEM_MagneticCoils'), mcSel = !!document.querySelector('#slvOut .slvAlt[data-item="ITEM_MagneticCoils"]');
  return {c3a: crs(R3a), mcIn: mc.rec.i.map(x => x[0]), mcSel, c1: crs(R1), belt1: /Belt: Mk1/.test(sum1), raw2: R2.rows.filter(n => !n.rec).map(n => n.item), c3: crs(R3), warn, l2, mk};
});
check(!base.c1.includes('CRAFT_AdvancedAssembler') && base.belt1, 'nothing ticked: Reinforced Plates without the Advanced Assembler, Mk1 belts (' + base.c1 + ')');
check(!base.raw2.some(i => /Enriched/.test(i)), 'Enrichment Chamber off: efficiency mode avoids enriched-ore recipes (raw ' + base.raw2 + ')');
check(!base.c3a.includes('CRAFT_Enrichment'), 'Enrichment Chamber alone: enriched-ore plates still need Ore Enrichment (' + base.c3a + ')');
check(base.c3.includes('CRAFT_Enrichment'), 'Enrichment Chamber + Ore Enrichment ticked: efficiency mode uses it (' + base.c3 + ')');
check(base.mcIn.join() === 'ITEM_NickelPlates' && !base.mcSel, 'Magnetic Coils Alt not ticked: only the base recipe, no recipe choice shown (' + base.mcIn + ')');
check(/Needs research you have not ticked: .+\((Supercomputer|Advanced Assembler)/.test(base.warn), 'locked machine named in a warning: ' + base.warn.slice(0, 120));
check(base.l2 && base.mk === 2, 'Logistics Mk3 ticks Mk2 too, belt tier Mk3');
await pg.reload(); await pg.waitForFunction(() => window.__fb && window.__slv);
const kept = await pg.evaluate(() => [$('slvUpL3').checked, $('slvUpEC').checked, $('slvUpAA').checked]);
check(kept.join() === 'true,true,false', 'ticks remembered after a reload (' + kept + ')');
// the rest of the UI checks as a fully researched player
await pg.evaluate(() => {document.querySelectorAll('#slvUp input').forEach(i => {if (!i.checked) i.click()}); $('slvMode').value = 'space'});
if (!(await pg.isVisible('#slvW'))) await pg.evaluate(() => $('slvB').click());
await pg.evaluate(g => window.__slv.setItem(g), R.goal);
await pg.fill('#slvRate', '10'); await pg.dispatchEvent('#slvRate', 'change');
await pg.selectOption('#slvMode', 'resources');
const ui = await pg.evaluate(() => ({rows: document.querySelectorAll('#slvOut .slvT tbody tr').length, sum: document.querySelector('#slvOut .slvSum').textContent, alts: document.querySelectorAll('#slvOut .slvAlt').length}));
check(ui.rows > 2 && /Total machines/.test(ui.sum) && /station blocks/.test(ui.sum), 'summary + table rendered (' + ui.rows + ' rows)');
check(ui.alts >= 1, 'Alts selects shown');
await pg.screenshot({path: ROOT + '/tests/shots/solver.png'});
await pg.click('#slvCopy');
const cp = await pg.evaluate(() => ({vis: !$('pln').hidden, item: $('plnItem').value, rate: $('plnRate').value, pick: PLN_PICK, want: window.__slv.S.last.pick, boxes: document.querySelectorAll('#plnOut .plnBox').length}));
check(cp.vis && cp.item === R.goal && +cp.rate === 10 && JSON.stringify(cp.pick) === JSON.stringify(cp.want) && cp.boxes > 2, 'Copy to Planner opens the planner with item, rate and picks');
// existing capacity UI
await pg.click('#slvExtOn');
check(await pg.isVisible('#slvExtAdd'), 'existing capacity section shows');
check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
await br.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails || errs.length ? 1 : 0);
