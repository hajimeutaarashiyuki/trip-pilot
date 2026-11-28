// 設定頁「旅程資料」那一塊的五條流程：按「更新」收包、頁面與打包檔不同來源時收包（手機實際那條路）、換另一個包、帶 ?pack=<網址> 的連結、從檔案載入打包檔。
// 更新失敗的每一種在 settings-update-fail.spec.mjs；四個數字、同行那一行在 settings.spec.mjs；本機改動與還原成打包版在 plan-edit.spec.mjs。
// 每一條自己開 App、自己收包；店名與日期從世界檔拿。畫面上的字照 src/ui/text.js。
import path from 'node:path';
import { test, expect, gotoOk, reloadOk } from './fixtures.mjs';
import { APP, T, BASE, dateLabel, openApp, gotoTab, gotoPlan, pressUpdate, packStatus, packUrl, packsDir, origin, tabBar, expectDay, readDay, settled, openSwap, swapOption } from './helpers.mjs';
import * as ORDER from './world/settings-order.world.mjs';
import * as SECOND from './world/second.world.mjs';

const { P, D1, D2, D3, D4 } = BASE;
const DAYS = [D1, D2, D3, D4];
/** 基本世界第一天畫面上的店名（照先後）：引擎先挑的早餐、他勾的七站、午餐後一家引擎排進來的順路站。換序那一包排出來的行程跟基本世界相同。 */
const FIRST_DAY = [P.bfA, P.museum, P.lunchA, P.onway, P.vintageA, P.cafeA, P.garden, P.dinnerA, P.barA].map((p) => p.name_zh);
/** 第二趟（second.world.mjs）第一天畫面上的店名：他勾的四站（午餐店甲、博物館、咖啡廳甲、晚餐店甲）加引擎排的早餐與兩家填空檔的站。 */
const SECOND_DAY1 = [P.bfA, P.cafeE, P.lunchA, P.museum, P.cafeA, P.garden, P.dinnerA].map((p) => p.name_zh);

const settingsTitle = (page) => page.getByRole('heading', { level: 1, name: T.tabs.settings, exact: true });
const tripTitle = (page, name) => page.getByRole('heading', { level: 1, name, exact: true });
const urlField = (page) => page.getByLabel(T.packUrl);
const updateButton = (page) => page.getByRole('button', { name: T.update, exact: true });
/** 設定頁「旅程資料」第一行：這台裝置裡現在是哪一趟。 */
const tripLine = (page, name, packedAt) => page.getByText(`這台裝置裡的旅程：${name}（打包於 ${packedAt}）`, { exact: true });

/** 規劃頁四天每一站的時刻與店名：{ [日期]: [{ time, name }] }。 */
async function readTrip(page) {
  const out = {};
  for (const d of DAYS) out[d] = await readDay(page, d);
  return out;
}
/** 展開的換一家清單上每一家那顆鍵的字（照先後；空白收成一格）。 */
const optionTexts = async (list) => (await list.getByRole('button').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());

/** 設定頁的「從檔案載入」：按下去會開選檔的視窗，選 file（路徑，或 { name, mimeType, buffer }）。 */
async function chooseFile(page, file) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByText('從檔案載入', { exact: true }).click();
  await (await chooser).setFiles(file);
}

test('設定頁按「更新」收包：出現「更新好了」與打包時間，規劃頁有四天的行程；重新整理後每一站的時刻、換一家清單都跟剛收完時一樣，條件一樣的兩家照打包檔的先後', async ({ page }) => {
  await openApp(page);
  await gotoTab(page, T.tabs.settings);
  await expect(settingsTitle(page)).toBeVisible();
  await expect(page.getByText(T.noPack, { exact: true }), '還沒收包時設定頁寫的那一句').toBeVisible();

  // 收「換序」那一包：店與旅程跟基本世界一樣，只有打包檔裡居酒屋排在晚餐店戊前面（world/settings-order.world.mjs）
  await pressUpdate(page, packUrl('settings-order'));
  await expect(packStatus(page), '按「更新」之後那一句').toHaveText(`更新好了：${ORDER.TRIP_NAME}（2027/03/02 20:00）`);
  await expect(tripLine(page, ORDER.TRIP_NAME, '2027/03/02 20:00'), '設定頁寫這台裝置裡是哪一趟').toBeVisible();
  await expect(page.getByText(T.noPack, { exact: true })).toHaveCount(0);

  // 規劃頁：旅程的名字、四天的日期、第一天每一站
  await gotoPlan(page, ORDER.TRIP_NAME);
  await settled(page);
  for (const d of DAYS) await expect(page.getByRole('heading', { level: 2, name: dateLabel(d), exact: true }), `規劃頁有 ${dateLabel(d)}`).toBeVisible();
  await expectDay(page, D1, FIRST_DAY);
  const fresh = await readTrip(page);
  for (const d of DAYS) expect(fresh[d].length, `${dateLabel(d)} 排了幾站`).toBeGreaterThanOrEqual(7);
  for (const d of DAYS) for (const s of fresh[d]) expect(s.time, `${dateLabel(d)} ${s.name} 的時刻`).toMatch(/^\d{2}:\d{2}–\d{2}:\d{2}$/);

  // 抽兩份換一家清單。第一天晚餐：居酒屋與晚餐店戊都是「多繞 2 分」，誰在前面照打包檔裡的先後（居酒屋先）
  const dinner = await openSwap(page, D1, P.dinnerA.name_zh);
  await expect(dinner.getByText('晚餐換一家', { exact: true })).toBeVisible();
  await expect(swapOption(dinner, ORDER.FIRST.name_zh).getByText('· 多繞 2 分', { exact: true })).toBeVisible();
  await expect(swapOption(dinner, ORDER.SECOND.name_zh).getByText('· 多繞 2 分', { exact: true })).toBeVisible();
  await expect(dinner.getByRole('button'), '第一天晚餐的換一家清單：條件一樣的兩家照打包檔的先後').toHaveText([new RegExp(`^${ORDER.FIRST.name_zh}`), new RegExp(`^${ORDER.SECOND.name_zh}`), new RegExp(`^${P.dinnerB.name_zh}`)]);
  const freshDinner = await optionTexts(dinner);
  const bar = await openSwap(page, D1, P.barA.name_zh);
  await expect(bar.getByRole('button'), '第一天酒吧的換一家清單').toHaveText([new RegExp(`^${P.izakaya.name_zh}`), new RegExp(`^${P.barB.name_zh}`)]);
  const freshBar = await optionTexts(bar);

  // 重新整理：旅程存在這台裝置裡，讀回來排出來的要跟剛收完時一模一樣（11-24 修過的洞：讀回來的店家先後）
  await reloadOk(page);
  await expect(tripTitle(page, ORDER.TRIP_NAME), '重新整理之後旅程還在').toBeVisible();
  for (const d of DAYS) await expectDay(page, d, fresh[d]);
  const dinnerAgain = await openSwap(page, D1, P.dinnerA.name_zh);
  await expect.poll(() => optionTexts(dinnerAgain), { message: '重新整理之後第一天晚餐的換一家清單要跟剛收完時一樣' }).toEqual(freshDinner);
  const barAgain = await openSwap(page, D1, P.barA.name_zh);
  await expect.poll(() => optionTexts(barAgain), { message: '重新整理之後第一天酒吧的換一家清單要跟剛收完時一樣' }).toEqual(freshBar);
});

test('頁面與打包檔不在同一個來源（手機實際那條路：頁面在一個網址、打包檔在桌機）：按「更新」照樣收得到，規劃頁有第一天每一站；重新整理後還在', async ({ page }) => {
  // 手機上頁面是 GitHub Pages 供應的、打包檔在桌機，對瀏覽器是兩個來源：桌機那支伺服器要在打包檔的回應帶允許跨來源的標頭，頁面才讀得到。
  // 別的測試頁面與打包檔都在同一個網址開頭，伺服器少了那個標頭也看不出來。這裡不另起伺服器：同一台用 localhost 開頁面、打包檔網址照舊填 127.0.0.1——
  // 主機名不同，對瀏覽器就是兩個來源（測試伺服器只聽 127.0.0.1，localhost 連到的是同一台）。
  const pageOrigin = origin().replace('127.0.0.1', 'localhost');
  expect(pageOrigin, '頁面的來源（localhost）跟打包檔的來源（127.0.0.1）不是同一個').not.toBe(origin());
  const asked = [];
  page.on('request', (req) => { if (req.url() === packUrl('base')) asked.push(new URL(req.frame().url()).origin); });

  await openApp(page, '', `${pageOrigin}/app/`);
  await gotoTab(page, T.tabs.settings);
  await expect(page.getByText(T.noPack, { exact: true }), '還沒收包').toBeVisible();
  await pressUpdate(page, packUrl('base'));
  await expect(packStatus(page), '跨來源按「更新」之後那一句').toHaveText(`更新好了：${BASE.TRIP_NAME}（2027/03/01 20:00）`);
  expect(asked, '打包檔那一筆請求是從 localhost 那一頁發到 127.0.0.1 的').toEqual([pageOrigin]);
  await expect(tripLine(page, BASE.TRIP_NAME, '2027/03/01 20:00'), '設定頁寫這台裝置裡是哪一趟').toBeVisible();

  await gotoPlan(page, BASE.TRIP_NAME);
  await settled(page);
  await expectDay(page, D1, FIRST_DAY);
  const before = await readDay(page, D1);

  await reloadOk(page);
  await expect(tripTitle(page, BASE.TRIP_NAME), '重新整理之後旅程還在').toBeVisible();
  await expectDay(page, D1, before);
});

test('換另一個包：改完打包檔網址直接按「更新」，第一下就換成那一趟；重新整理後還是那一趟、網址也還在', async ({ page }) => {
  const asked = [];
  page.on('request', (req) => { if (req.url() === packUrl('second')) asked.push(req.method()); });

  // 第一包：填完網址先離開輸入框、再按「更新」（這樣按，11-24 修之前也收得到——這一條要驗的是下面第二包那一下）
  await openApp(page);
  await gotoTab(page, T.tabs.settings);
  await urlField(page).fill(packUrl('base'));
  await urlField(page).blur();
  await updateButton(page).click();
  await expect(packStatus(page), '第一包').toHaveText(`更新好了：${BASE.TRIP_NAME}（2027/03/01 20:00）`);
  await expect(tripLine(page, BASE.TRIP_NAME, '2027/03/01 20:00')).toBeVisible();

  // 第二包：改完網址，人還在輸入框裡就直接按「更新」，只按這一下
  await urlField(page).fill(packUrl('second'));
  await updateButton(page).click();
  await expect(packStatus(page), '改完網址直接按「更新」，第一下就要生效').toHaveText(`更新好了：${SECOND.TRIP_NAME}（2027/03/20 20:00）`);
  expect(asked, '第二包的請求發了幾次').toEqual(['GET']);
  await expect(tripLine(page, SECOND.TRIP_NAME, '2027/03/20 20:00'), '設定頁換成第二趟').toBeVisible();

  // 規劃頁換成第二趟：兩天、日期不同
  await gotoPlan(page, SECOND.TRIP_NAME);
  await settled(page);
  await expect(page.getByRole('heading', { level: 2 }), '第二趟的兩天').toHaveText([dateLabel(SECOND.D1), dateLabel(SECOND.D2)]);
  await expectDay(page, SECOND.D1, SECOND_DAY1);

  // 重新整理：還是第二趟（這台裝置裡打包時間最新的那一趟），設定頁的網址也還是第二包的
  await reloadOk(page);
  await expect(tripTitle(page, SECOND.TRIP_NAME), '重新整理之後').toBeVisible();
  await expectDay(page, SECOND.D1, SECOND_DAY1);
  await gotoTab(page, T.tabs.settings);
  await expect(urlField(page), '重新整理之後設定頁的網址').toHaveValue(packUrl('second'));
  await expect(tripLine(page, SECOND.TRIP_NAME, '2027/03/20 20:00')).toBeVisible();
});

test('帶 ?pack=<網址> 的連結：打開就在設定頁、網址已經填好，按「更新」就收得到；重新整理後網址還在', async ({ page }) => {
  await gotoOk(page, `${APP}#/settings?pack=${encodeURIComponent(packUrl('second'))}`);
  await expect(tabBar(page)).toBeVisible();
  await expect(settingsTitle(page), '連結打開就是設定頁').toBeVisible();
  await expect(tabBar(page).getByRole('link', { name: T.tabs.settings, exact: true })).toHaveClass(/active/);
  await expect(page, '網址列收乾淨，不留那一串').toHaveURL(/#\/settings$/);
  await expect(urlField(page), '連結裡的網址已經填進去').toHaveValue(packUrl('second'));

  // 不用再打字，直接按「更新」
  await updateButton(page).click();
  await expect(packStatus(page)).toHaveText(`更新好了：${SECOND.TRIP_NAME}（2027/03/20 20:00）`);
  await gotoPlan(page, SECOND.TRIP_NAME);
  await settled(page);
  await expectDay(page, SECOND.D1, SECOND_DAY1);

  // 重新整理（這時的網址已經沒有 ?pack=）：網址存在這台裝置裡
  await reloadOk(page);
  await expect(tripTitle(page, SECOND.TRIP_NAME)).toBeVisible();
  await gotoTab(page, T.tabs.settings);
  await expect(urlField(page), '重新整理之後網址還在').toHaveValue(packUrl('second'));
});

test('從檔案載入打包檔：選了檔就收進來、規劃頁有行程、重新整理後還在；選到不是打包檔的檔，照實講、原本的旅程還在', async ({ page }) => {
  await openApp(page);
  await gotoTab(page, T.tabs.settings);
  await expect(page.getByText(T.noPack, { exact: true })).toBeVisible();

  // 選這一輪伺服器產生的基本世界打包檔（跟按「更新」抓到的是同一個檔）
  await chooseFile(page, path.join(packsDir(), 'base.json'));
  await expect(packStatus(page), '選了打包檔之後').toHaveText(`更新好了：${BASE.TRIP_NAME}（2027/03/01 20:00）`);
  await expect(tripLine(page, BASE.TRIP_NAME, '2027/03/01 20:00')).toBeVisible();
  await expect(urlField(page), '從檔案載入不會去動網址那一欄').toHaveValue('');
  await gotoPlan(page, BASE.TRIP_NAME);
  await settled(page);
  await expectDay(page, D1, FIRST_DAY);
  const before = await readDay(page, D1);

  await reloadOk(page);
  await expect(tripTitle(page, BASE.TRIP_NAME), '重新整理之後旅程還在').toBeVisible();
  await expectDay(page, D1, before);

  // 選到不是 JSON 的檔
  await gotoTab(page, T.tabs.settings);
  await chooseFile(page, { name: '筆記.json', mimeType: 'application/json', buffer: Buffer.from('這是一份筆記，不是打包檔') });
  await expect(packStatus(page), '選到不是 JSON 的檔').toHaveText('更新失敗：這個檔案不是打包檔。這台裝置裡原本的旅程還在。');
  // 選到是 JSON、但不是打包檔的檔（例如需求單存出來的那一種）
  await chooseFile(page, { name: 'brief-小鎮-2027-03-11.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ version: 1, city: '小鎮' })) });
  await expect(packStatus(page), '選到別種 JSON').toHaveText('更新失敗：這不是 Trip Pilot 的打包檔。這台裝置裡原本的旅程還在。');
  await expect(tripLine(page, BASE.TRIP_NAME, '2027/03/01 20:00'), '原本的旅程還在').toBeVisible();
  await gotoPlan(page, BASE.TRIP_NAME);
  await expectDay(page, D1, before);
});
