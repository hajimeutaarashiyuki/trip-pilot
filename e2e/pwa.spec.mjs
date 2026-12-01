// PWA：裝得起來（manifest 讀得到、service worker 註冊並接手）、斷網重新整理仍開得起來而且旅程還在；有新版本時只出橫幅、他按了「重新載入」才換（決策樹 Q16）。
// 這一支自己放行 service worker（設定檔預設擋掉）。放行之後全新的瀏覽器環境第一次開頁，service worker 一接手頁面會自己重新整理一次：每一條都先等那一次做完（helpers.mjs 的 openControlled）再操作。
// 兩條互不相干，跟別支 spec 一樣可以同時跑、可以重複跑（--repeat-each）：
//   「斷網」那一條用這一輪共用的伺服器，只讀不寫；
//   「有新版本」那一條要把頁面的檔換成新的一版，所以它自己起一台伺服器、供應這一輪建置產物的一份複本（每一次執行各一份），換檔只換自己的那一份——
//   11-29 之前它換的是共用的那一份 sw.js，同一時間在別的 worker 開頁的測試（這一支的另一條、重複跑時的另一次）就可能抓到換過的那一份。
// 另起的那一台用的是專案自己的 tools/serve-packs.mjs（createPackServer），跟共用的那一台、桌機那一台是同一支程式；只聽 127.0.0.1、埠跟系統要。
import path from 'node:path';
import { cp, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createPackServer } from '../tools/serve-packs.mjs';
import { test as base, expect, reloadOk, swReady } from './fixtures.mjs';
import { pickPort } from '../playwright.config.mjs';
import { T, BASE, gotoTab, gotoPlan, loadPack, openControlled, packStatus, packsDir, runDir, expectDay, readDay, settled } from './helpers.mjs';

// === 需修改 ===
const HOST = '127.0.0.1';
// === 需修改（以上）===

const test = base.extend({
  /**
   * 只給一條測試用的伺服器：頁面是這一輪建置產物的複本（放在這一條測試自己的輸出資料夾，每一次執行——含重複跑、重試——各一份），打包檔讀這一輪共用的那一份（只讀）。
   * 回 { origin, app（App 的網址）, appDir（頁面的檔在哪：要換版就改這裡的檔） }；測試結束時收掉。
   */
  ownServer: async ({}, use, testInfo) => {
    const appDir = testInfo.outputPath('app');
    const briefDir = testInfo.outputPath('briefs');
    await cp(path.join(runDir(), 'app'), appDir, { recursive: true });
    await mkdir(briefDir, { recursive: true });
    // 收需求單照開著（跟共用的那一台一樣）：App 開頁會問一次 ../brief 在不在，回 404 的話 Chrome 會印一筆主控台錯誤
    const server = createPackServer({ dir: packsDir(), appDir, briefDir, acceptBriefs: true });
    const port = await pickPort();
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, HOST, resolve); });
    const origin = `http://${HOST}:${port}`;
    await use({ origin, app: `${origin}/app/`, appDir });
    server.closeAllConnections();
    await new Promise((resolve) => { server.close(resolve); });
  },
});

test.use({ serviceWorkers: 'allow' });

const { P, D1 } = BASE;
const FIRST_DAY = [P.bfA, P.museum, P.lunchA, P.onway, P.vintageA, P.cafeA, P.garden, P.dinnerA, P.barA].map((p) => p.name_zh);
const tripTitle = (page) => page.getByRole('heading', { level: 1, name: BASE.TRIP_NAME, exact: true });
/** 頁尾那一行「版本 …」。 */
const versionLine = (page) => page.getByText(/^版本 \S+$/);
/** 這個瀏覽器環境裡 App 殼的快取名（每一版一個：trip-pilot-<版本>）。頁面正在換的那一瞬間問不到，回 null。 */
const cacheNames = (page) => page.evaluate(() => caches.keys()).catch(() => null);

/** 在現在這一份頁面上做個記號：頁面重新整理（換了一份）記號就不見，用來分辨「還是同一份」與「換過了」。 */
const markThisDocument = (page) => page.evaluate(() => { window.__e2eSameDocument = true; });
/**
 * 現在這一份頁面是不是做過記號的那一份。只問一次的地方用這一支：頁面剛好正在自己重新整理、問不到的話直接丟錯（那就是「換了」，不能當成沒換）。
 */
const sameDocument = (page) => page.evaluate(() => window.__e2eSameDocument === true);
/** 做過記號之後，頁面是不是已經換成新的一份、而且載入完了。等它換的地方用這一支（外面是 expect.poll）：正在換的那一瞬間問不到，當成還沒換完。 */
const documentReplaced = (page) => page.evaluate(() => window.__e2eSameDocument !== true && document.readyState === 'complete').catch(() => false);

/** 把一個檔整個換成 text：先寫到旁邊再改名蓋過去，伺服器不會讀到寫到一半的檔。 */
async function replaceFile(file, text) {
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, text, 'utf8');
  await rename(tmp, file);
}

test.describe('斷網', () => {
  // 斷網之後開頁，App 照例問一次同源的需求單端點在不在（HEAD ../brief），那一筆連不出去，Chrome 自己會在主控台印「Failed to load resource: net::ERR_INTERNET_DISCONNECTED」；
  // 最後故意在斷網時按「更新」也是同一筆。這是斷網本身造成的、頁面的程式關不掉：只放行這一筆——
  // 樣式寫到這兩個網址（需求單端點、基本世界那一包）：斷網時 App 殼的其他東西（頁面、圖示、manifest）都該由 service worker 從快取給，連不出去照樣算錯
  test.use({ allowedErrors: [/Failed to load resource: net::ERR_INTERNET_DISCONNECTED（資源 http:\/\/127\.0\.0\.1:\d+\/(brief|base\.json)）$/] });

  test('裝得起來：manifest 與圖示讀得到、service worker 註冊並接手；收包之後斷網重新整理仍開得起來，旅程與每一站都還在，換頁也行', async ({ page, context }) => {
    await openControlled(page);

    // manifest：頁面的 <link rel="manifest"> 指到的檔讀得到、是可以裝到主畫面的那一種。link 在 head 裡、畫面上看不到，沒有角色或文字可以抓，用標籤找
    await expect(page.locator('link[rel="manifest"]'), '頁面有指定 manifest').toHaveAttribute('href', './manifest.webmanifest');
    const manifestUrl = new URL('./manifest.webmanifest', page.url()).href;
    const res = await page.request.get(manifestUrl);
    expect(res.status(), 'manifest 的狀態碼').toBe(200);
    const manifest = await res.json();
    expect(manifest, 'manifest 的內容').toMatchObject({ name: T.appName, short_name: T.appName, display: 'standalone', start_url: './', scope: './' });
    expect(manifest.icons.map((i) => i.sizes), '圖示有 192 與 512').toEqual(expect.arrayContaining(['192x192', '512x512']));
    for (const icon of manifest.icons) {
      const img = await page.request.get(new URL(icon.src, manifestUrl).href);
      expect(img.status(), `圖示 ${icon.src} 的狀態碼`).toBe(200);
      expect(img.headers()['content-type'], `圖示 ${icon.src} 的類型`).toBe('image/png');
    }

    // service worker：註冊在 App 自己的範圍、已經啟用；App 殼存進這一版的快取
    const regs = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map((r) => ({ scope: new URL(r.scope).pathname, script: r.active ? new URL(r.active.scriptURL).pathname : null, state: r.active?.state ?? null })));
    expect(regs, '註冊的 service worker').toEqual([{ scope: '/app/', script: '/app/sw.js', state: 'activated' }]);
    const version = (await versionLine(page).innerText()).replace(/^版本 /, '');
    expect(await cacheNames(page), 'App 殼的快取（這一版一個）').toEqual([`trip-pilot-${version}`]);

    // 收包、看規劃頁
    await loadPack(page);
    await gotoPlan(page, BASE.TRIP_NAME);
    await settled(page);
    await expectDay(page, D1, FIRST_DAY);
    const before = await readDay(page, D1);

    // 斷網，重新整理：頁面由 service worker 從快取給，旅程從這台裝置讀。斷網之前先確認 service worker 就緒（還沒把檔存好就斷網，重新整理會直接失敗）
    expect(await swReady(page), '斷網之前 service worker 要就緒').toBe(true);
    await context.setOffline(true);
    const offline = await reloadOk(page);
    expect(offline.fromServiceWorker(), '斷網時頁面是 service worker 給的').toBe(true);
    await expect(tripTitle(page), '斷網重新整理之後旅程還在').toBeVisible();
    await expectDay(page, D1, before);
    await expect(versionLine(page), '斷網重新整理之後頁尾的版本').toHaveText(`版本 ${version}`);
    // 換頁照常（整個 App 是同一頁）
    await gotoTab(page, T.tabs.settings);
    await expect(page.getByText(`這台裝置裡的旅程：${BASE.TRIP_NAME}（打包於 2027/03/01 20:00）`, { exact: true }), '斷網時設定頁還寫得出這台裝置裡的旅程').toBeVisible();
    // 斷網時按「更新」：講連不上，原本的旅程還在
    await page.getByRole('button', { name: T.update, exact: true }).click();
    await expect(packStatus(page), '斷網時按「更新」').toHaveText('更新失敗：連不上桌機，或這台裝置沒有網路。這台裝置裡原本的旅程還在。');
    await gotoPlan(page, BASE.TRIP_NAME);
    await expectDay(page, D1, before);
    await context.setOffline(false);
  });
});

test('有新版本：只出「有新版本」橫幅、頁面還是舊版，不會自己換；按「重新載入」才換成新版，之後不再出橫幅', async ({ page, ownServer }) => {
  await openControlled(page, ownServer.app);
  const v1 = (await versionLine(page).innerText()).replace(/^版本 /, '');
  const v2 = `${v1}-next`;
  await expect(page.getByRole('status'), '沒有新版本時沒有橫幅').toHaveCount(0);
  await loadPack(page, 'base', BASE.TRIP_NAME, ownServer.origin);
  await gotoPlan(page, BASE.TRIP_NAME);
  await settled(page);
  await expectDay(page, D1, FIRST_DAY);

  // 做出「桌機重建了一版」：建置就是把版本字串寫進頁面與 sw.js（每一版的快取名不同），所以把自己那一份複本的這兩個檔換成版本字串不同的一份——伺服器每次請求都讀檔。
  const swFile = path.join(ownServer.appDir, 'sw.js');
  const htmlFile = path.join(ownServer.appDir, 'index.html');
  const swV1 = await readFile(swFile, 'utf8');
  const htmlV1 = await readFile(htmlFile, 'utf8');
  expect(swV1.split(v1).length - 1, 'sw.js 裡有這一版的版本字串').toBeGreaterThan(0);
  expect(htmlV1.split(v1).length - 1, 'index.html 裡有這一版的版本字串').toBeGreaterThan(0);
  await replaceFile(htmlFile, htmlV1.split(v1).join(v2));
  await replaceFile(swFile, swV1.split(v1).join(v2));

  // 重新整理（＝下一次打開 App）：頁面還是舊版的 service worker 從快取給的；瀏覽器發現 sw.js 變了、在背景裝好新版，頁面只多一條橫幅
  await reloadOk(page);
  await markThisDocument(page);
  const banner = page.getByRole('status');
  await expect(banner, '有新版本的橫幅').toBeVisible();
  await expect(banner.getByText('有新版本', { exact: true }), '橫幅上的字').toBeVisible();
  const reload = banner.getByRole('button', { name: '重新載入', exact: true });
  await expect(reload, '橫幅上的「重新載入」').toBeVisible();
  // 不自動換：頁面還是舊版，旅程照舊；新版裝好了在等，新舊兩版的快取都在；而且從重新整理到現在一直是同一份頁面——
  // 這一句放在最後問：中間任何一刻頁面自己重新整理過，記號就不見了
  await expect(versionLine(page), '橫幅出現時頁面還是舊版').toHaveText(`版本 ${v1}`);
  await expect(tripTitle(page), '橫幅出現時旅程照舊').toBeVisible();
  await expectDay(page, D1, FIRST_DAY);
  expect(await cacheNames(page), '新版裝好了在等，舊版的快取還在').toEqual([`trip-pilot-${v1}`, `trip-pilot-${v2}`]);
  expect(await sameDocument(page), '橫幅出現之後還是同一份頁面（沒有自己重新整理）').toBe(true);

  // 按「重新載入」：新版接手、頁面重新整理成新版，舊版的快取清掉，橫幅不見
  await reload.click();
  await expect.poll(() => documentReplaced(page), { message: '按了「重新載入」之後頁面重新整理' }).toBe(true);
  await expect(versionLine(page), '頁尾換成新版本').toHaveText(`版本 ${v2}`);
  await expect(page.getByRole('status'), '換完之後橫幅不見').toHaveCount(0);
  await expect.poll(() => cacheNames(page), { message: '舊版的快取清掉了' }).toEqual([`trip-pilot-${v2}`]);
  await expect(tripTitle(page), '換版之後旅程還在').toBeVisible();
  await expectDay(page, D1, FIRST_DAY);

  // 再重新整理一次：已經是新版。請瀏覽器當場再查一次有沒有更新的版本（查完才斷言，不然橫幅可能只是還沒出來）——沒有，所以不再出橫幅
  await reloadOk(page);
  await expect(versionLine(page), '再重新整理一次還是新版本').toHaveText(`版本 ${v2}`);
  await expect(tripTitle(page), '再重新整理一次旅程還在').toBeVisible();
  const pending = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    await reg.update();
    return Boolean(reg.installing || reg.waiting);
  });
  expect(pending, '已經是新版，沒有更新的版本在等').toBe(false);
  await expect(page.getByRole('status'), '已經是新版：不再出橫幅').toHaveCount(0);
});
