// 打包檔的版本（2026-12-08 升到 3）：打包工具現打的包標 3；12-08 以前打的版本 2 舊包，新版 App 照舊收得進、排出來跟現打的那一包一樣。
// 依據（文件倉庫 12-08 主控決策檔的 L9c 第 3 點，推導）：12-05 起的包帶著版本 2 的 App 不認得的店型鍵（雜貨選物店、美術館、海生館、動物園），
//   舊版 App 收下去那幾家會變成「其他」——升一版，讓舊版 App 擋下來、叫他先更新 App。
// 這一支把版本數字寫死（3 與 2）：別支不寫死（settings-update-fail.spec.mjs 的「版本太新」是現打的版本加一，升版不該讓它紅）；
//   以後打包檔再升版，改這裡的 PACK_VERSION 與 test/data/pack.test.js 那一條。
// 流程清單（改壞清單在 e2e/defects.mjs 的 L9-40、L9-41）：
//   1 現打的包標版本 3、收得進；版本 2 的舊包（world/old-pack）在另一台裝置收得進，設定頁那一行、規劃頁四天每一站的時刻都跟現打的那一包一樣
// 這個範圍裡還沒有端對端測試的（12-08）：舊版 App（版本 2 的那一版）收版本 3 的包會擋——舊版 App 不在這個倉庫裡，那一句
//   （「更新失敗：打包檔版本 3 比 App 新，先更新 App。」）12-08 是拿舊版的建置在真瀏覽器看的；新版 App 擋「比它新的包」在 settings-update-fail.spec.mjs。
import { test, expect, newWatchedContext } from './fixtures.mjs';
import { startWithPack, packUrl, packStatus, readDay, gotoTab, T, BASE } from './helpers.mjs';
import { OLD_VERSION } from './world/old-pack.world.mjs';

// === 需修改 ===
/** 打包工具現在打出來的版本（src/data/pack.js PACK_VERSION；這一支故意寫死）。 */
const PACK_VERSION = 3;
// === 需修改（以上）===

const { D1, D2, D3, D4 } = BASE;
const DAYS = [D1, D2, D3, D4];
const PACKED = '2027/03/01 20:00';

/** 規劃頁四天每一站的時刻與店名：{ [日期]: [{ time, name }] }。 */
async function readTrip(page) {
  const out = {};
  for (const d of DAYS) out[d] = await readDay(page, d);
  return out;
}

/** 設定頁那兩行：按「更新」之後那一句、這台裝置裡是哪一趟。 */
async function expectLoaded(page, what) {
  await gotoTab(page, T.tabs.settings);
  await expect(packStatus(page), `${what}：按「更新」之後那一句`).toHaveText(`更新好了：${BASE.TRIP_NAME}（${PACKED}）`);
  await expect(page.getByText(`這台裝置裡的旅程：${BASE.TRIP_NAME}（打包於 ${PACKED}）`, { exact: true }), `${what}：設定頁寫這台裝置裡是哪一趟`).toBeVisible();
  await expect(page.getByText(/比 App 新/), `${what}：沒有「比 App 新」那一句`).toHaveCount(0);
}

test('打包檔版本：現打的包標版本 3、收得進；12-08 以前打的版本 2 舊包照舊收得進，規劃頁四天每一站的時刻跟現打的那一包一樣', async ({ page, browser, request }) => {
  // 兩包各標哪一版（伺服器上的檔）
  const fresh = await request.get(packUrl('base'));
  expect(fresh.status(), '現打的那一包的狀態碼').toBe(200);
  expect((await fresh.json()).meta.version, '打包工具現打的包標的版本').toBe(PACK_VERSION);
  const old = await request.get(packUrl('old-pack'));
  expect(old.status(), '舊包的狀態碼').toBe(200);
  expect((await old.json()).meta.version, '舊包標的版本').toBe(OLD_VERSION);
  expect(OLD_VERSION, '舊包比現打的舊').toBeLessThan(PACK_VERSION);

  // 這台裝置收現打的那一包
  await startWithPack(page);
  const now = await readTrip(page);
  for (const d of DAYS) expect(now[d].length, `現打的那一包 ${d} 排了幾站`).toBeGreaterThanOrEqual(7);
  await expectLoaded(page, '現打的包');

  // 另一台裝置（另一個瀏覽器環境）收版本 2 的舊包：收得進、排出來一樣
  const other = await newWatchedContext(browser);
  const page2 = await other.context.newPage();
  await startWithPack(page2, 'old-pack');
  expect(await readTrip(page2), '舊包排出來的四天，跟現打的那一包逐站逐時刻一樣').toEqual(now);
  await expectLoaded(page2, '版本 2 的舊包');
});
