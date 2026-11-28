// 端對端測試的設定（Playwright Test）。跑法：在這個資料夾 npx playwright test。
// 範本出自作者本機的 e2e-kit（不在這個倉庫）；這個專案改了「需修改」那一段，另外多四樣（各自標了「Trip Pilot」）。
// - 伺服器：webServer 自動起一台「測試專用」的（e2e/server.mjs：先建置、產生假世界的打包檔，再用專案自己的 tools/serve-packs.mjs 起服務），跑完 Playwright 自己收掉。
//   埠每次跟系統要一個空的：不跟桌機那一台（18810）搶、兩個對話同時跑不會撞、重開機後也不會落進 WinNAT 的排除區。
// - 瀏覽器：用這台裝好的 Chrome（channel: 'chrome'），不另外下載 Playwright 的瀏覽器。
// - 通過與否只看斷言：截圖、錄影、trace 都關，不拿畫面當通過依據。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
// Trip Pilot：跟系統要埠改用 e2e/ports.mjs 的 freePort（範本是直接用系統給的）——系統偶爾會給到 Chrome 不准連的埠，那一輪每一條開頁都紅在 net::ERR_UNSAFE_PORT；表與理由在那一檔
import { freePort } from './e2e/ports.mjs';

// === 需修改 ===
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
// === 需修改（以上）===

// 跟系統要一個現在沒人用、Chrome 也連得上的埠（e2e/ports.mjs）。
// 寫回環境變數：Playwright 的 worker 會重讀這支設定，從繼承的環境變數拿到同一個埠，不會各自再要一次
if (!process.env.E2E_PORT) process.env.E2E_PORT = String(await freePort({ host: HOST }));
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
  use: {
    baseURL: `${ORIGIN}${APP_PATH}`,
    channel: 'chrome',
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
