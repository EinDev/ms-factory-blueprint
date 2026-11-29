// Solver on the phone page (m.html): Tools sheet > Solver opens the bottom sheet, a goal renders the summary + table, Copy to Planner closes the sheet and opens the planner.
// Run: node tests/solver_mobile.mjs   (PW = playwright module path, CHROME = browser binary; both optional)   Exit 1 on FAIL or page error.
import {createRequire} from 'module';
import path from 'path';
import {fileURLToPath, pathToFileURL} from 'url';
const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PW || 'playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const br = await chromium.launch(process.env.CHROME ? {executablePath: process.env.CHROME, headless: true} : {headless: true});
const pg = await (await br.newContext({hasTouch: true, isMobile: true, deviceScaleFactor: 2, viewport: {width: 390, height: 844}})).newPage();
const errs = [];
pg.on('pageerror', e => errs.push(e.message));
pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await pg.goto(pathToFileURL(path.join(ROOT, 'm.html')).href);
await pg.waitForFunction(() => window.__fb && document.getElementById('mSel') && window.__slv);
let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) fails++ };

await pg.tap('#mtb [data-s="mTools"]');
await pg.tap('#mTools [data-p="slvB"]');
check(await pg.isVisible('#slvW'), 'Tools > Solver opens the solver sheet');
const box = await pg.evaluate(() => {const r = document.getElementById('slvW').getBoundingClientRect(); return {l: r.left, r: r.right, w: innerWidth, sw: document.documentElement.scrollWidth}});
check(box.l >= 0 && box.r <= box.w + 0.5 && box.sw <= box.w, 'sheet fits the phone width (no page scroll sideways)');
// pick a goal through the real picker: tap the item button, type, choose
await pg.tap('#slvItemB');
await pg.keyboard.type('Reinforced');
await pg.waitForTimeout(150);
const picked = await pg.evaluate(() => {const o = [...document.querySelectorAll('[role="option"]')].find(x => /Reinforced/.test(x.textContent)); if (!o) return false; o.click(); return true});
if (!picked) await pg.evaluate(() => window.__slv.setItem('ITEM_ReinforcedPlates'));
await pg.fill('#slvRate', '20'); await pg.dispatchEvent('#slvRate', 'change');
const ui = await pg.evaluate(() => ({item: $('slvItem').value, rows: document.querySelectorAll('#slvOut .slvT tbody tr').length, sum: (document.querySelector('#slvOut .slvSum') || {}).textContent || ''}));
check(/ITEM_/.test(ui.item) && ui.rows >= 2 && /Total machines/.test(ui.sum), 'summary + table on the phone (' + ui.item + ', ' + ui.rows + ' rows)');
await pg.screenshot({path: ROOT + '/tests/shots/solver-mobile.png'});
await pg.tap('#slvCopy');
const cp = await pg.evaluate(() => ({solver: !$('slvW').hidden, pln: !$('pln').hidden, item: $('plnItem').value}));
check(!cp.solver && cp.pln && cp.item === ui.item, 'Copy to Planner: sheet closes, planner shows the goal');
// Place in station on the phone: sheet closes, factory on the floor
await pg.evaluate(() => {S.blocks = []; uid = 1; const cls = CATALOG.blocks.find(b => b.name === 'BPO_Station_02').class; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) S.blocks.push({id: uid++, cls, x: i * 2, y: j * 2, h: 0, rot: 0, pid: 0}); all(); $('pln').hidden = true});
await pg.tap('#mtb [data-s="mTools"]'); await pg.tap('#mTools [data-p="slvB"]');
await pg.tap('#slvPlace');
await pg.waitForFunction(() => /Placed|not|failed|error/i.test(document.getElementById('slvPlMsg').textContent));
const pl = await pg.evaluate(() => ({msg: $('slvPlMsg').textContent, open: !$('slvW').hidden, n: S.blocks.filter(isM).length}));
check(/^Placed/.test(pl.msg) && !pl.open && pl.n > 0, 'Place in station on the phone: ' + pl.msg.slice(0, 60) + ', sheet closed');
check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
await br.close();
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails || errs.length ? 1 : 0);
