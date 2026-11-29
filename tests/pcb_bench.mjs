// Place in station benchmark (js/pcb.js): fixed cases x seeds; per case: placed / attempts, tries, ms, belts, undergrounds, splitters, footprint (span w*h).
// No asserts: prints one line per case + totals, BENCH_JSON=<file> writes the raw numbers. Compare runs before / after an engine change.
// Run: node tests/pcb_bench.mjs   (SEEDS=4, CASE=<regex>)
import {createRequire} from 'module';
import fs from 'fs';
import path from 'path';
import {fileURLToPath, pathToFileURL} from 'url';
const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PW || 'playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const br = await chromium.launch(process.env.CHROME ? {executablePath: process.env.CHROME, headless: true} : {headless: true});
const pg = await (await br.newContext()).newPage();
await pg.goto(pathToFileURL(ROOT + '/index.html').href); await pg.waitForFunction(() => window.__fb && typeof pcbRun === 'function');
if (process.env.UGW) await pg.evaluate(w => { globalThis.PCB_UGW = +w }, process.env.UGW);
if (process.env.HW) await pg.evaluate(w => { globalThis.PCB_HW = +w }, process.env.HW);
if (process.env.BUD) await pg.evaluate(w => { globalThis.PCB_BUD = +w }, process.env.BUD);
if (process.env.UGW) await pg.evaluate(w => { globalThis.PCB_UGW = +w }, process.env.UGW);
if (process.env.HW) await pg.evaluate(w => { globalThis.PCB_HW = +w }, process.env.HW);
if (process.env.BUD) await pg.evaluate(w => { globalThis.PCB_BUD = +w }, process.env.BUD);
const SEEDS = +process.env.SEEDS || 4, flt = process.env.CASE && new RegExp(process.env.CASE);
// station: 'grid:WxH' (2x2 B blocks) or 'user' (row of 2x2 A blocks with 6 unset drone bays on top, the reported station)
const CASES = [
  ['grid:3x3', 'ITEM_Capacitor', 30, 0], ['grid:3x3', 'ITEM_HullPlates', 120, 0], ['grid:3x3', 'ITEM_BasicCircuit', 60, 0],
  ['grid:3x3', 'ITEM_Servomotor', 10, 0], ['grid:3x3', 'ITEM_Enzyme', 30, 0], ['grid:4x4', 'ITEM_Thruster', 10, 0],
  ['grid:4x4', 'ITEM_ReinforcedPlates', 10, 0], ['grid:4x4', 'ITEM_AdvancedCircuits', 10, 1], ['grid:5x5', 'ITEM_BackpackMk1', 5, 0],
  ['user', 'ITEM_Capacitor', 30, 0], ['user', 'ITEM_Capacitor', 60, 0], ['user', 'ITEM_HullPlates', 60, 0],
];
const rows = [];
for (const [st, item, rate, mk] of CASES) {
  const label = st + ' ' + item.slice(5) + ' ' + rate + (mk ? ' Mk' + (mk + 1) : '');
  if (flt && !flt.test(label)) continue;
  const r = await pg.evaluate(([st, item, rate, mk, SEEDS]) => {
    const mkSt = () => {S.blocks = []; uid = 1; layer = 0;
      if (st === 'user') {const a = CATALOG.blocks.find(b => b.name === 'BPO_Station_02A').class, bc = CATALOG.blocks.find(b => b.name === 'BPO_MiningDroneBayBlock').class;
        [[17, 19], [19, 19], [21, 19], [18, 21], [20, 21]].forEach(([x, y]) => S.blocks.push({id: uid++, cls: a, x, y, h: 0, rot: 0, pid: 0}));
        for (let i = 0; i < 6; i++) S.blocks.push({id: uid++, cls: bc, x: 17 + i, y: 18, h: 0, rot: 3, pid: 0})}
      else {const [w, h] = st.slice(5).split('x').map(Number), c = CATALOG.blocks.find(b => b.name === 'BPO_Station_02').class; for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) S.blocks.push({id: uid++, cls: c, x: i * 2, y: j * 2, h: 0, rot: 0, pid: 0})}
      all()};
    mkSt(); const R = solverRun(item, rate, mk, 'resources', {}), out = [];
    for (let s = 1; s <= SEEDS; s++) {const t0 = performance.now(), P = pcbRun(R, 0, mk, {seed: s}), ms = performance.now() - t0;
      out.push(P.ok ? {ok: 1, ms, tries: P.stat.tries, belts: P.stat.belts, ug: P.stat.ug, spl: P.stat.splitters, area: P.stat.span[0] * P.stat.span[1], machines: P.stat.machines} : {ok: 0, ms, why: P.why.slice(0, 60)})}
    return out}, [st, item, rate, mk, SEEDS]);
  const ok = r.filter(x => x.ok), avg = f => ok.length ? Math.round(ok.reduce((a, x) => a + x[f], 0) / ok.length * 10) / 10 : '-';
  const row = {label, ok: ok.length, n: r.length, ms: Math.round(r.reduce((a, x) => a + x.ms, 0) / r.length), tries: avg('tries'), belts: avg('belts'), ug: avg('ug'), spl: avg('spl'), area: avg('area'), fails: r.filter(x => !x.ok).map(x => x.why)};
  rows.push(row);
  console.log(`${label.padEnd(34)} ok ${row.ok}/${row.n}  ms ${String(row.ms).padStart(5)}  tries ${row.tries}  belts ${row.belts}  ug ${row.ug}  spl ${row.spl}  area ${row.area}${row.fails.length ? '  FAIL: ' + [...new Set(row.fails)].join(' | ') : ''}`);
}
const sum = f => rows.reduce((a, r) => a + (typeof r[f] === 'number' ? r[f] : 0), 0);
console.log(`TOTAL ok ${sum('ok')}/${sum('n')}  ms ${sum('ms')}  tries ${Math.round(sum('tries') * 10) / 10}  belts ${Math.round(sum('belts'))}  ug ${Math.round(sum('ug'))}  spl ${Math.round(sum('spl'))}  area ${Math.round(sum('area'))}`);
if (process.env.BENCH_JSON) fs.writeFileSync(process.env.BENCH_JSON, JSON.stringify(rows, null, 1));
await br.close();
