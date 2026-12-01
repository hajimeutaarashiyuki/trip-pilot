// 端對端測試的設定（Playwright Test）。跑法：在這個資料夾 npx playwright test。
// 範本出自作者本機的 e2e-kit（不在這個倉庫；做法與理由寫在那邊的說明檔，這個專案自己的寫法在 e2e/README.md）；這個專案改了「需修改」那一段，另外多三樣（各自標了「Trip Pilot」）。
// - 伺服器：webServer 自動起一台「測試專用」的（e2e/server.mjs：先建置、產生假世界的打包檔，再用專案自己的 tools/serve-packs.mjs 起服務），跑完 Playwright 自己收掉。
//   埠每次跟系統要一個空的：不跟桌機那一台（18810）搶、兩個對話同時跑不會撞、重開機後也不會落進 WinNAT 的排除區；要到 Chrome 不准連的埠會再要一個。
// - 瀏覽器：預設只用這台裝好的 Chrome（channel: 'chrome'），不另外下載 Playwright 的瀏覽器。要多跑一輪 WebKit 看 WITH_WEBKIT。
// - 通過與否只看斷言：截圖、錄影、trace 都關，不拿畫面當通過依據。
import { createServer } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

// === 需修改 ===
// 這一份是哪一天從範本複製來的：2026-11-29（之後對範本說明檔的「範本改版紀錄」，看那一天之後多了哪幾列；已經補到 2026-12-01 那一列）
const HOST = '127.0.0.1';
// 測試伺服器怎麼起（{port} 換成這一次的埠、{run} 換成這一輪的名字）
const SERVER_COMMAND = 'node e2e/server.mjs --port {port} --run {run}';
// 伺服器起來了沒，看這個網址回不回 2xx（建置與打包檔都好了才會開始聽）
const READY_PATH = '/app/index.html';
// App 掛在哪（baseURL）：伺服器把頁面供應在 /app/ 底下，打包檔在根目錄（/base.json）
const APP_PATH = '/app/';
// 視窗大小：手機優先
const VIEWPORT = { width: 390, height: 844 };
// 測試之間不共用狀態（每一條自己的瀏覽器環境、自己的 IndexedDB；伺服器只有需求單的資料夾是共用的——交需求單的測試各用各的城市名）
const WORKERS = 4;
// 整輪最多跑多久：比收尾關卡的上限（240 秒）短，逾時由 Playwright 自己停下來、印出失敗細節、收掉伺服器與 Chrome
const GLOBAL_TIMEOUT_MS = 200_000;
// 要不要多一輪 WebKit（iPhone 上的瀏覽器與 PWA 用的引擎；抓得到引擎層的差異，抓不到 iOS 專屬的行為）。
// 開之前這台要裝過 Playwright 這一版配的 WebKit（npx playwright install webkit）。開了之後 npx playwright test 兩種都跑；
// 只跑一種用 --project=chrome 或 --project=webkit。也可以不改這一行、只在那一次的環境變數設 E2E_WEBKIT=1。
const WITH_WEBKIT = process.env.E2E_WEBKIT === '1';
// === 需修改（以上）===

// Chrome 不准連的埠：連了是 net::ERR_UNSAFE_PORT，整輪一開頁就全紅。系統給的埠都在 1024 以上，所以只列 1024 以上的。
// 出處：Chromium 原始碼 net/base/port_util.cc 的 kRestrictedPorts；2026-11-29 拿這台的 Chrome 157 逐個開過，17 個都擋。
// 這台的動態埠從 1024 起，這 17 個全在裡面：不濾的話大約每 800 輪撞到一次（11-29 約 170 次開跑實際撞到 1 次：系統給了 6669，137 條裡 135 條紅）。
export const UNSAFE_PORTS = [1719, 1720, 1723, 2049, 3659, 4045, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6697, 10080];

/** 跟系統要一個現在沒人用的埠，先占著：回 { port, close } */
function openFreePort() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, HOST, () => resolve({ port: s.address().port, close: () => new Promise((done) => { s.close(done); }) }));
  });
}
/**
 * 要一個 Chrome 連得上的空埠。要到不准連的那幾個就先占著再要一個（放掉的話系統可能又給同一個），找到之後一起放掉。
 * open 可以換掉，給 selftest.spec.mjs 用。測試裡另外起的伺服器、「連不上」用的沒人在聽的埠也從這裡要（e2e/pwa.spec.mjs、e2e/settings-update-fail.spec.mjs）。
 */
export async function pickPort(open = openFreePort) {
  const held = [];
  try {
    for (let i = 0; i < 50; i += 1) {
      const s = await open();
      held.push(s);
      if (!UNSAFE_PORTS.includes(s.port)) return s.port;
    }
    throw new Error('連續 50 次都要到 Chrome 不准連的埠');
  } finally {
    await Promise.all(held.map((s) => s.close()));
  }
}
// 寫回環境變數：Playwright 的 worker 會重讀這支設定，從繼承的環境變數拿到同一個埠，不會各自再要一次
if (!process.env.E2E_PORT) process.env.E2E_PORT = String(await pickPort());
const PORT = Number(process.env.E2E_PORT);
const ORIGIN = `http://${HOST}:${PORT}`;

// Trip Pilot：這一輪自己的資料夾 .e2e/run-<名字>/（建置產物、打包檔、需求單暫存夾、Playwright 的輸出都在裡面），兩輪同時跑不會互相蓋。
// 同樣寫回環境變數：worker 與 e2e/helpers.mjs 的 runDir() 讀 E2E_RUN_DIR，伺服器從命令列拿同一個名字。
const HERE = path.dirname(fileURLToPath(import.meta.url));
if (!process.env.E2E_RUN) process.env.E2E_RUN = `${Date.now().toString(36)}-${process.pid}`;
const RUN = process.env.E2E_RUN;
const RUN_DIR = path.join(HERE, '.e2e', `run-${RUN}`);
process.env.E2E_RUN_DIR = RUN_DIR;
process.env.E2E_ORIGIN = ORIGIN;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.spec.mjs',
  // Trip Pilot：輸出放進這一輪自己的資料夾（範本是共用的 test-results/）——Playwright 每次開跑會先清空輸出資料夾，共用的話會清到另一輪正在寫的檔
  outputDir: path.join(RUN_DIR, 'test-results'),
  fullyParallel: WORKERS > 1,
  workers: WORKERS,
  retries: 0,
  forbidOnly: true,
  timeout: 45_000,
  globalTimeout: GLOBAL_TIMEOUT_MS,
  expect: { timeout: 8_000 },
  reporter: [['list']],
  projects: [
    { name: 'chrome', use: { channel: 'chrome' } },
    ...(WITH_WEBKIT ? [{ name: 'webkit', use: { browserName: 'webkit' } }] : []),
  ],
  use: {
    baseURL: `${ORIGIN}${APP_PATH}`,
    headless: true,
    locale: 'zh-TW',
    timezoneId: 'Asia/Taipei',
    viewport: VIEWPORT,
    // Trip Pilot：預設擋掉 service worker。App 會註冊 sw.js；全新的瀏覽器環境第一次開頁，sw 一接手（clients.claim）頁面就自己重新整理一次（src/main.js 的 controllerchange），
    // 測試按到一半畫面被換掉。要測 PWA／離線的那一支 spec 自己開：test.use({ serviceWorkers: 'allow' })——放行的測試只放 pwa*.spec.mjs，開頁用 e2e/helpers.mjs 的 openControlled（說明在 e2e/fixtures.mjs 檔首）。
    serviceWorkers: 'block',
    // 卡住的一步 15 秒就算失敗，不讓每一條都吃滿 45 秒
    navigationTimeout: 15_000,
    actionTimeout: 15_000,
    screenshot: 'off',
    video: 'off',
    trace: 'off',
  },
  webServer: {
    command: SERVER_COMMAND.replace('{port}', String(PORT)).replace('{run}', RUN),
    url: `${ORIGIN}${READY_PATH}`,
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
