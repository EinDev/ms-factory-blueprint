// Import save guide (#dSavF): Import save shows the save folder (copy), which file to pick (_S.sav, not _M.sav), the last imported file;
// its Choose area opens the file chooser, a dropped file is imported, Cancel closes it. Desktop and phone page.
// Run: node tests/sav_dialog.mjs   (PW = playwright module path, CHROME = browser binary; both optional)   Exit 1 on FAIL or page error.
import {createRequire} from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {fileURLToPath, pathToFileURL} from 'url';
const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PW || 'playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const br = await chromium.launch(process.env.CHROME ? {executablePath: process.env.CHROME, headless: true} : {headless: true});
const errs = []; let fails = 0; const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) fails++ };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'savdlg-')), fM = path.join(dir, 'Test Game_M.sav');
const fstr = s => {const b = Buffer.alloc(4 + s.length + 1); b.writeInt32LE(s.length + 1, 0); b.write(s, 4, 'latin1'); return b};
fs.writeFileSync(fM, Buffer.concat([Buffer.from('GVAS'), Buffer.alloc(8, 1), fstr('/Script/MainSequence.SavedMetaData'), fstr('SlotName'), fstr('StrProperty'), Buffer.alloc(9, 0), fstr('Test Game_S'), Buffer.alloc(8, 0)]));
// desktop
let ctx = await br.newContext({viewport: {width: 1400, height: 900}, permissions: ['clipboard-read', 'clipboard-write']}), pg = await ctx.newPage();
pg.on('pageerror', e => errs.push(e.message));
await pg.goto(pathToFileURL(ROOT + '/index.html').href); await pg.waitForFunction(() => window.__fb);
await pg.evaluate(() => $('impSav').click());
const d = await pg.evaluate(() => ({open: $('dSavF').open, dir: $('savDir').textContent, txt: $('dSavF').textContent, last: $('savLast').hidden}));
check(d.open && d.dir === '%LOCALAPPDATA%\\MainSequence\\Saved\\SaveGames' && /_S\.sav/.test(d.txt) && /_M\.sav/.test(d.txt) && d.last, 'guide opens: folder, pick _S.sav not _M.sav, no last file yet');
await pg.click('#savCopy'); await pg.waitForTimeout(200);
check(/Copied|Ctrl\+C/.test(await pg.textContent('#savCopy')), 'Copy button reports the copy');
const [fc] = await Promise.all([pg.waitForEvent('filechooser'), pg.click('#savDrop')]);
await fc.setFiles(fM); await pg.waitForTimeout(300);
const a = await pg.evaluate(() => ({open: $('dSavF').open, toast: $('toast').textContent}));
check(!a.open && /Pick Test Game_S\.sav/.test(a.toast), 'Choose opens the file chooser; a picked _M.sav closes the guide and names the _S.sav');
await pg.evaluate(() => $('impSav').click());
check(await pg.evaluate(() => !$('savLast').hidden && /Last imported: Test Game_M\.sav/.test($('savLast').textContent)), 'guide shows the last file');
// drop a file on the Choose area
const dt = await pg.evaluateHandle(() => {const t = new DataTransfer(); t.items.add(new File([new Uint8Array([71, 86, 65, 83, 0, 0, 0, 0, 47])], 'x_M.sav')); return t});
await pg.dispatchEvent('#savDrop', 'drop', {dataTransfer: dt}); await pg.waitForTimeout(300);
check(await pg.evaluate(() => !$('dSavF').open && /Save read failed|summary file/.test($('toast').textContent)), 'a dropped file is read (guide closes)');
await pg.evaluate(() => $('impSav').click()); await pg.click('#savFX');
check(await pg.evaluate(() => !$('dSavF').open), 'Cancel closes the guide');
await ctx.close();
// phone page: Menu > Import save opens the same guide
ctx = await br.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}); pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
await pg.goto(pathToFileURL(ROOT + '/m.html').href); await pg.waitForFunction(() => window.__fb && document.getElementById('mSel'));
await pg.tap('#mtb [data-s="mMenu"]'); await pg.tap('#mMenu [data-p="impSav"]'); await pg.waitForTimeout(200);
const m = await pg.evaluate(() => {const r = $('dSavF').getBoundingClientRect(); return {open: $('dSavF').open, fits: r.right <= innerWidth + 0.5 && document.documentElement.scrollWidth <= innerWidth}});
check(m.open && m.fits, 'phone: Menu > Import save opens the guide, fits the screen');
await pg.screenshot({path: ROOT + '/tests/shots/sav-dialog-phone.png'});
check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
await br.close(); fs.rmSync(dir, {recursive: true, force: true});
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails || errs.length ? 1 : 0);
