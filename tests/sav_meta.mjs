// Import save: the game's <slot>_M.sav (GVAS SavedMetaData: name, playtime, screenshot, no stations) gets a clear message naming the _S.sav to pick.
// A synthetic _M file (same string layout as the game's) is built here; a non-GVAS file still goes to the station reader.
// Run: node tests/sav_meta.mjs   (PW = playwright module path, CHROME = browser binary; both optional)   Exit 1 on FAIL or page error.
import {createRequire} from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {fileURLToPath, pathToFileURL} from 'url';
const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PW || 'playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fstr = s => {const b = Buffer.alloc(4 + s.length + 1); b.writeInt32LE(s.length + 1, 0); b.write(s, 4, 'latin1'); return b};
const meta = Buffer.concat([Buffer.from('GVAS'), Buffer.from([3, 0, 0, 0, 0x0a, 2, 0, 0]), fstr('++UE5+Release-5.7'), Buffer.alloc(16, 1), fstr('/Script/MainSequence.SavedMetaData'),
  fstr('DisplayName'), fstr('TextProperty'), Buffer.alloc(9, 0), fstr('My Game-Autosave'), fstr('SlotName'), fstr('StrProperty'), Buffer.alloc(9, 0), fstr('My Game-Autosave_S'), fstr('Playtime'), fstr('IntProperty'), Buffer.alloc(16, 0)]);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'savmeta-')), fM = path.join(dir, 'My Game-Autosave_M.sav'), fX = path.join(dir, 'junk.sav');
fs.writeFileSync(fM, meta); fs.writeFileSync(fX, Buffer.alloc(64, 7));
const br = await chromium.launch(process.env.CHROME ? {executablePath: process.env.CHROME, headless: true} : {headless: true});
const pg = await (await br.newContext()).newPage();
const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto(pathToFileURL(ROOT + '/index.html').href); await pg.waitForFunction(() => window.__fb);
let fails = 0; const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) fails++ };
await pg.setInputFiles('#savFile', fM); await pg.waitForTimeout(400);
const t1 = await pg.evaluate(() => $('toast').textContent);
check(/summary file \(_M\.sav/.test(t1) && /Pick My Game-Autosave_S\.sav/.test(t1), '_M.sav: names the _S.sav to pick (' + t1 + ')');
await pg.waitForTimeout(4000);
check(await pg.evaluate(() => $('toast').classList.contains('show')), 'message stays up longer than the 2.4 s default');
await pg.setInputFiles('#savFile', fX); await pg.waitForTimeout(400);
const t2 = await pg.evaluate(() => $('toast').textContent);
check(/Save read failed: Not a Main Sequence _S\.sav/.test(t2), 'other files still go to the station reader (' + t2 + ')');
check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
await br.close(); fs.rmSync(dir, {recursive: true, force: true});
console.log(fails ? fails + ' FAILED' : 'ALL PASS');
process.exit(fails || errs.length ? 1 : 0);
