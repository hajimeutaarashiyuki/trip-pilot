// 測試專用的伺服器：node e2e/server.mjs --port <埠> [--run <這一輪的名字>]
// 給 playwright.config.mjs 的 webServer 用。每次開跑做四件事，全部落在 app/.e2e/run-<這一輪>/ 底下（.gitignore 有列，兩輪同時跑各用各的）：
//   1. 建置：tools/build.mjs 的 build() 建到 app/——頁面要先建置才有（src/index.html 沒有 script 標籤）；測的是這一刻 src/ 的程式，不是 dist、也不是桌機的發布副本。
//   2. 打包檔：e2e/world/ 底下每個 <名字>.world.mjs 產生成 packs/<名字>.json（e2e/world/_pack.mjs：走 tools/pack.mjs 那一條路）。
//   3. 需求單的暫存夾 briefs/（空的）。
//   4. 起服務：tools/serve-packs.mjs 的 createPackServer——就是桌機 18810 那一支的程式：/app/ 供應頁面、/<名字>.json 供應打包檔、POST /brief 收需求單。
//      所以「設定頁按更新」「需求單提交」走的是跟正式一樣的路。只聽 127.0.0.1；埠是 Playwright 跟系統要的，不是 18810，也不讀專案的 packs/、不寫 trips/。
// 舊的 run-* 資料夾在開跑時清掉：伺服器還活著、而且是一小時內開的那幾輪不動（另一個終端正在跑的）。
// 測試要讀這一輪的資料夾（例如驗需求單真的寫出檔案）：playwright.config.mjs 把路徑放在環境變數 E2E_RUN_DIR，e2e/helpers.mjs 的 runDir()、readBrief() 包好了。
import { appendFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../tools/build.mjs';
import { createPackServer } from '../tools/serve-packs.mjs';
import { buildAllWorlds } from './world/_pack.mjs';

// === 需修改 ===
const HOST = '127.0.0.1';
/** 舊的那一輪留多久一定清（伺服器的行程號可能被別的程式撿去用，看起來「還活著」）：整輪測試上限是 200 秒，一小時前開的不可能還在跑。 */
const STALE_AFTER_MS = 60 * 60 * 1000;
/** 還沒寫出 server.json 的資料夾（另一輪剛開、正在建置）先不動，超過這麼久才當成壞掉的清掉。 */
const HALF_BUILT_AFTER_MS = 10 * 60 * 1000;
// === 需修改（以上）===

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const E2E_ROOT = path.join(APP_ROOT, '.e2e');

const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback;
};
const port = Number(arg('port', '0'));
const run = arg('run', `${Date.now().toString(36)}-${process.pid}`);
if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(run)) { console.error(`--run 只收英數、底線、連字號：${run}`); process.exit(2); }
const runDir = path.join(E2E_ROOT, `run-${run}`);

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (err) { return err.code === 'EPERM'; } };

/** 清掉沒人在用的舊輪次；清不掉（檔案被佔著）就留著，下一輪再清。 */
async function sweep() {
  let names;
  try { names = await readdir(E2E_ROOT); } catch { return; }
  for (const name of names) {
    const dir = path.join(E2E_ROOT, name);
    if (!name.startsWith('run-') || dir === runDir) continue;
    let keep = false;
    try {
      const info = JSON.parse(await readFile(path.join(dir, 'server.json'), 'utf8'));
      keep = Number.isInteger(info.pid) && alive(info.pid) && Date.now() - Date.parse(info.startedAt) < STALE_AFTER_MS;
    } catch {
      try { keep = Date.now() - (await stat(dir)).mtimeMs < HALF_BUILT_AFTER_MS; } catch { keep = false; }
    }
    if (!keep) await rm(dir, { recursive: true, force: true, maxRetries: 2 }).catch(() => {});
  }
}

async function main() {
  // 先佔住自己的資料夾、寫下行程號，再清別人的：兩輪同時開跑時彼此看得到對方還活著
  await mkdir(runDir, { recursive: true });
  const info = { pid: process.pid, port, startedAt: new Date().toISOString() };
  await writeFile(path.join(runDir, 'server.json'), `${JSON.stringify(info)}\n`, 'utf8');
  await sweep();

  const appDir = path.join(runDir, 'app');
  const packsDir = path.join(runDir, 'packs');
  const briefDir = path.join(runDir, 'briefs');
  const [built, worlds] = await Promise.all([
    build({ outDir: appDir }),
    buildAllWorlds({ outDir: packsDir, workDir: path.join(runDir, 'work') }),
    mkdir(briefDir, { recursive: true }),
  ]);

  const logFile = path.join(runDir, 'server.log');
  const log = (line) => { appendFile(logFile, `${line}\n`).catch(() => {}); };
  const server = createPackServer({ dir: packsDir, appDir, briefDir, acceptBriefs: true, log });
  server.on('error', (err) => { console.error(`測試伺服器起不來：${err.message}`); process.exit(1); });
  server.listen(port, HOST, () => {
    const at = `http://${HOST}:${server.address().port}`;
    log(`${new Date().toISOString()} 測試伺服器 ${at}/app/ ← ${appDir}（建置 ${built.version}，${built.bytes} bytes）；打包檔 ${worlds.map((w) => w.name).join('、')}；需求單 → ${briefDir}`);
    console.log(`e2e server ready: ${at}/app/ (run ${run}, ${worlds.length} world files)`);
  });
  const stop = () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 500).unref(); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((err) => { console.error(`測試伺服器開跑失敗：${err?.stack ?? err}`); process.exit(1); });
