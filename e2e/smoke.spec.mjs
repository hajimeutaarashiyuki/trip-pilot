// 最基本的一條流程：第一次打開沒有旅程 → 設定頁收基本世界的包 → 規劃頁看得到第一天的站名與時刻 → 重新整理後還在。
// 每一條測試都要有的四件事：開頁回 2xx（openApp、reloadOk）、用角色與文字斷言看得到、操作之後斷言結果、主控台錯誤 0 筆（fixtures.mjs 自動查）。
// 寫法給其他 spec 當樣本：test、expect 從 ./fixtures.mjs 拿，操作用 ./helpers.mjs；店名、日期從世界檔來（BASE＝e2e/world/base.world.mjs）。
import { test, expect, reloadOk } from './fixtures.mjs';
import { openApp, loadPack, gotoPlan, packStatus, tabBar, dayBlock, stopCard, expectDay, T, BASE } from './helpers.mjs';

const { P } = BASE;
// 基本世界第一天（3/11 週四，9:00 出門）App 排出來的樣子：引擎先挑的早餐、他勾的七站、午餐後一家引擎排進來的順路站。
// 引擎的排法改了這一段會跟著變（node e2e/world/_dump.mjs base 看現在排成什麼樣）：那是需求變了，照實改這裡並講明原因。
const FIRST_DAY = [
  { time: '09:03–09:33', name: P.bfA.name_zh },
  { time: '09:41–11:41', name: P.museum.name_zh },
  { time: '11:47–12:47', name: P.lunchA.name_zh },
  { time: '12:50–13:20', name: P.onway.name_zh },
  { time: '13:23–14:53', name: P.vintageA.name_zh },
  { time: '14:57–16:27', name: P.cafeA.name_zh },
  { time: '16:32–17:47', name: P.garden.name_zh },
  { time: '17:51–19:21', name: P.dinnerA.name_zh },
  { time: '19:25–21:25', name: P.barA.name_zh },
];

test('第一次打開沒有旅程；到設定頁收包，規劃頁看得到第一天每一站的店名與時刻；重新整理後還在', async ({ page }) => {
  // 第一次打開：沒有旅程，叫他去設定頁更新
  await openApp(page);
  await expect(page.getByRole('heading', { level: 1, name: T.appName, exact: true })).toBeVisible();
  await expect(page.getByText(T.emptyHint, { exact: true }), '沒有旅程時的那一句').toBeVisible();
  const goUpdate = page.getByRole('link', { name: T.goUpdate, exact: true });
  await expect(goUpdate, '沒有旅程時的「去更新」').toBeVisible();
  await goUpdate.click();
  await expect(page.getByRole('heading', { level: 1, name: T.tabs.settings, exact: true })).toBeVisible();
  await expect(tabBar(page).getByRole('link', { name: T.tabs.settings, exact: true })).toHaveClass(/active/);
  await expect(page.getByText(T.noPack, { exact: true })).toBeVisible();

  // 收包：填桌機的打包檔網址、按「更新」
  await loadPack(page);
  await expect(packStatus(page), '更新完那一句').toHaveText(`更新好了：${BASE.TRIP_NAME}（2027/03/01 20:00）`);
  await expect(page.getByText(`這台裝置裡的旅程：${BASE.TRIP_NAME}（打包於 2027/03/01 20:00）`, { exact: true })).toBeVisible();

  // 規劃頁：旅程的名字、四天的日期、第一天每一站的時刻與店名
  await gotoPlan(page, BASE.TRIP_NAME);
  for (const label of ['3/11（四）', '3/12（五）', '3/13（六）', '3/14（日）']) {
    await expect(page.getByRole('heading', { level: 2, name: label, exact: true })).toBeVisible();
  }
  await expectDay(page, BASE.D1, FIRST_DAY);
  const museum = stopCard(page, BASE.D1, P.museum.name_zh);
  await expect(museum.getByText('09:41–11:41', { exact: true }), '博物館那張卡上的時刻').toBeVisible();
  await expect(museum.getByText('博物館的簡介　17:00 關', { exact: true }), '卡上的簡介與幾點關').toBeVisible();
  await expect(dayBlock(page, BASE.D1).getByText(`主行程：${P.museum.name_zh}`, { exact: true }), '第一天的主行程').toBeVisible();
  await expect(dayBlock(page, BASE.D1).getByText('↓ 09:00 出門，走 3 分', { exact: false }), '第一天幾點出門').toBeVisible();

  // 重新整理：旅程存在這台裝置裡，不用再收一次
  await reloadOk(page);
  await expect(page.getByRole('heading', { level: 1, name: BASE.TRIP_NAME, exact: true }), '重新整理之後旅程還在').toBeVisible();
  await expectDay(page, BASE.D1, FIRST_DAY);
});
