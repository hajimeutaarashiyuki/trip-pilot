// 設定頁其餘的流程：「這四個數字你旅途中會想動」（一天走路上限、每天留白、預設幾點出門、每晚排夜間站）改了規劃頁跟著變、重新整理還在；
// 「同行：…」那一行（需求單的同行者對得上這趟時直接算進排程）。
// 收包、換包、從檔案載入在 settings-pack.spec.mjs；更新失敗在 settings-update-fail.spec.mjs；「本機改動：N 天有改」與「還原成打包版」在 plan-edit.spec.mjs。
// 數字欄填完按 Enter 送出（輸入框要送出或離開才算改了）。不走「填完直接按底部的分頁」那條路：11-29 在真瀏覽器實測，那樣按第一下會落空
// （輸入框一失焦就存檔、重排、整頁重畫，分頁那顆鍵在按下與放開之間被換掉——跟 11-24 修掉的「改完網址直接按更新」同一個原因，這兩格還沒修），已回報主控，這裡不把它寫成預期。
// 畫面上的字照 src/ui/text.js；時刻與分鐘數是基本世界 11-29 排出來的（node e2e/world/_dump.mjs base）。
import { test, expect, reloadOk } from './fixtures.mjs';
import { T, BASE, startWithPack, gotoTab, gotoPlan, dayBlock, stopCard, expectDay, readDay, settled } from './helpers.mjs';

const { P, D1, D2, D3, D4 } = BASE;
const WALK = '一天走路上限（分鐘）';
const SLOT = '每天留白（分鐘）';
const DEPART = '預設幾點出門';
const NIGHT = '每晚排夜間站';
const tripTitle = (page) => page.getByRole('heading', { level: 1, name: BASE.TRIP_NAME, exact: true });
/** 某一天日期下面的一行字（勉強幾分、留白、幾點出門……）。 */
const dayLine = (page, date, text) => dayBlock(page, date).getByText(text, { exact: false });

/** 到設定頁改一個數字欄：填完按 Enter 送出。 */
async function setNumber(page, label, value) {
  await gotoTab(page, T.tabs.settings);
  const field = page.getByLabel(label, { exact: true });
  await field.fill(String(value));
  await field.press('Enter');
  await expect(field, `${label} 填進去的值`).toHaveValue(String(value));
}
/** 到規劃頁、等重排做完。 */
async function toPlan(page) {
  await gotoPlan(page, BASE.TRIP_NAME);
  await settled(page);
}
/** 重新整理（人在規劃頁）、等旅程畫出來。 */
async function reloadPlan(page) {
  await reloadOk(page);
  await expect(tripTitle(page), '重新整理之後旅程還在').toBeVisible();
  await settled(page);
}

test('預設幾點出門改成 10:30：第一、二天晚出門、第一天不排早餐了；睡飽的第三天與標了早起的第四天不變；重新整理後還在', async ({ page }) => {
  await startWithPack(page);
  await expect(dayLine(page, D1, '↓ 09:00 出門，走 3 分'), '改之前第一天').toBeVisible();
  await expect(stopCard(page, D1, P.bfA.name_zh), '改之前第一天有引擎挑的早餐').toBeVisible();

  await gotoTab(page, T.tabs.settings);
  await expect(page.getByRole('heading', { level: 2, name: '這四個數字你旅途中會想動', exact: true })).toBeVisible();
  await expect(page.getByLabel(DEPART, { exact: true }), '預設值').toHaveValue('09:00');
  await page.getByLabel(DEPART, { exact: true }).fill('10:30');

  await toPlan(page);
  const LATE_DAY1 = [
    { time: '10:40–12:40', name: P.museum.name_zh },
    { time: '12:46–13:46', name: P.lunchA.name_zh },
    { time: '13:49–14:19', name: P.onway.name_zh },
    { time: '14:22–15:52', name: P.vintageA.name_zh },
    { time: '15:56–17:26', name: P.cafeA.name_zh },
    { time: '17:31–18:46', name: P.garden.name_zh },
    { time: '18:50–20:20', name: P.dinnerA.name_zh },
    { time: '20:24–22:24', name: P.barA.name_zh },
  ];
  await expect(dayLine(page, D1, '↓ 10:30 出門，走 10 分'), '第一天改成 10:30 出門').toBeVisible();
  await expectDay(page, D1, LATE_DAY1);
  await expect(stopCard(page, D1, P.bfA.name_zh), '10:30 出門已經過了早餐時段，第一天不排早餐').toHaveCount(0);
  await expect(dayLine(page, D2, '↓ 10:47 出門，走 13 分'), '第二天跟著變晚').toBeVisible();
  await expect(dayLine(page, D3, '↓ 11:00 出門，走 10 分'), '第三天本來就睡到 11:00，不變').toBeVisible();
  await expect(dayLine(page, D4, '↓ 09:00 出門，走 10 分'), '第四天標了早起 9:00 出門，不變').toBeVisible();

  await reloadPlan(page);
  await expect(dayLine(page, D1, '↓ 10:30 出門，走 10 分'), '重新整理之後第一天還是 10:30 出門').toBeVisible();
  await expectDay(page, D1, LATE_DAY1);
  await gotoTab(page, T.tabs.settings);
  await expect(page.getByLabel(DEPART, { exact: true }), '重新整理之後設定頁的值').toHaveValue('10:30');
});

test('每天留白改成 30：規劃頁每天那一行變成「留白 30 分」，重新整理後還在；改成 0 就寫「這天沒留白」', async ({ page }) => {
  await startWithPack(page);
  await expect(dayLine(page, D1, '留白 90 分（排在最後）'), '改之前').toBeVisible();

  await gotoTab(page, T.tabs.settings);
  await expect(page.getByLabel(SLOT, { exact: true }), '預設值').toHaveValue('90');
  await setNumber(page, SLOT, 30);
  await toPlan(page);
  await expect(dayLine(page, D1, '留白 30 分（排在最後）'), '留白改成 30 之後第一天那一行').toBeVisible();
  await expect(dayLine(page, D2, '留白 30 分（排在最後）'), '留白改成 30 之後第二天那一行').toBeVisible();
  await expect(dayLine(page, D3, '留白 30 分（排在最後；等開門用掉 13 分）'), '留白改成 30 之後第三天那一行').toBeVisible();
  await expect(dayLine(page, D4, '留白 30 分（排在最後；等開門用掉 26 分）'), '留白改成 30 之後第四天那一行').toBeVisible();
  await expect(page.getByText(/^留白 90 分/), '沒有哪一天還寫留白 90 分').toHaveCount(0);

  await reloadPlan(page);
  await expect(dayLine(page, D1, '留白 30 分（排在最後）'), '重新整理之後留白還是 30').toBeVisible();
  await gotoTab(page, T.tabs.settings);
  await expect(page.getByLabel(SLOT, { exact: true }), '重新整理之後設定頁的值').toHaveValue('30');

  await setNumber(page, SLOT, 0);
  await toPlan(page);
  await expect(page.getByText('這天沒留白', { exact: true }), '留白設 0：四天都寫這天沒留白').toHaveCount(4);
  await expect(page.getByText(/^留白 \d+ 分/)).toHaveCount(0);
});

test('一天走路上限改成 30：第一天出現「今天走路會到 71 分，超過上限 30」、勉強的分鐘變多；重新整理後還在；改回 150 就消失', async ({ page }) => {
  await startWithPack(page);
  const over = dayBlock(page, D1).getByText('今天走路會到 71 分，超過上限 30', { exact: true });
  await expect(dayLine(page, D1, '這天有 10 分鐘的勉強'), '改之前').toBeVisible();
  await expect(over, '改之前沒有超過上限的黃字').toHaveCount(0);

  await gotoTab(page, T.tabs.settings);
  await expect(page.getByLabel(WALK, { exact: true }), '預設值').toHaveValue('150');
  await setNumber(page, WALK, 30);
  await toPlan(page);
  await expect(over, '走到博物館那一站就超過上限').toBeVisible();
  await expect(stopCard(page, D1, P.museum.name_zh).getByText('今天走路會到 71 分，超過上限 30', { exact: true }), '黃字寫在第一次超過的那一站').toBeVisible();
  await expect(dayLine(page, D1, '這天有 118 分鐘的勉強'), '第一天勉強的分鐘').toBeVisible();

  await reloadPlan(page);
  await expect(over, '重新整理之後走路上限還是 30').toBeVisible();
  await expect(dayLine(page, D1, '這天有 118 分鐘的勉強')).toBeVisible();
  await gotoTab(page, T.tabs.settings);
  await expect(page.getByLabel(WALK, { exact: true }), '重新整理之後設定頁的值').toHaveValue('30');

  await setNumber(page, WALK, 150);
  await toPlan(page);
  await expect(over, '改回 150').toHaveCount(0);
  await expect(dayLine(page, D1, '這天有 10 分鐘的勉強')).toBeVisible();
});

test('每晚排夜間站關掉：第四天「今晚沒排夜間站」那一句不見、勉強少 10 分；重新整理後還是關的；開回來那一句又出現', async ({ page }) => {
  await startWithPack(page);
  const missing = dayBlock(page, D4).getByText('今晚沒排夜間站', { exact: true });
  await expect(missing, '改之前第四天有這一句').toBeVisible();
  await expect(dayLine(page, D4, '這天有 111 分鐘的勉強')).toBeVisible();

  await gotoTab(page, T.tabs.settings);
  await expect(page.getByLabel(NIGHT, { exact: true }), '預設是開的').toBeChecked();
  await page.getByLabel(NIGHT, { exact: true }).uncheck();
  await toPlan(page);
  await expect(missing, '關掉之後不再提醒').toHaveCount(0);
  await expect(dayLine(page, D4, '這天有 101 分鐘的勉強'), '少掉沒排夜間站的那 10 分').toBeVisible();
  await expect(stopCard(page, D1, P.barA.name_zh), '他自己勾的酒吧照排').toBeVisible();

  await reloadPlan(page);
  await expect(missing, '重新整理之後夜間站還是關的').toHaveCount(0);
  await gotoTab(page, T.tabs.settings);
  await expect(page.getByLabel(NIGHT, { exact: true }), '重新整理之後還是關的').not.toBeChecked();

  await page.getByLabel(NIGHT, { exact: true }).check();
  await toPlan(page);
  await expect(missing, '開回來').toBeVisible();
  await expect(dayLine(page, D4, '這天有 111 分鐘的勉強')).toBeVisible();
});

// 「本機改動：N 天有改」與「還原成打包版」（按兩次才還原、還原之後重新整理還是打包那一版）在 plan-edit.spec.mjs 的「存在這支裝置」那一組驗，這裡不重複。

test('需求單寫了對得上這趟的同行者：設定頁「同行」那一行寫出是誰、哪幾天、怎麼調整，同行那幾天跟著重排；城市對不上就不算、講明原因', async ({ page }) => {
  await startWithPack(page);
  const day1 = await readDay(page, D1);
  const day3 = await readDay(page, D3);
  await gotoTab(page, T.tabs.settings);
  await expect(page.getByText('同行：一個人', { exact: true }), '還沒填需求單').toBeVisible();

  // 從設定頁進需求單頁，寫這一趟的城市與日期，加一位只同行 3/12–13、體力輕鬆一點、不排夜間站的同行者
  await page.getByRole('main').getByRole('link', { name: '需求單', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: '需求單', exact: true })).toBeVisible();
  const city = page.getByLabel('城市（可多個，主據點寫第一個）', { exact: true });
  await city.fill(BASE.CITY_NAME);
  await page.getByLabel('日期從', { exact: true }).fill(D1);
  await page.getByLabel('到', { exact: true }).fill(D4);
  await page.getByRole('button', { name: '新增同行者', exact: true }).click();
  // 同行者那一段：沒有名稱的 section，用裡面的標題認
  const companion = page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: /^3\. 同行者/ }) });
  await companion.getByLabel('名字或稱呼', { exact: true }).fill('阿明');
  await companion.getByLabel('只同行哪幾天（空＝整趟）', { exact: true }).fill('3/12–13');
  // 下拉選單的欄位名後面接著每一個選項的字（「體力正常輕鬆一點可以操」），整句比對找不到，只比開頭
  await companion.getByLabel(/^體力/).selectOption({ label: '輕鬆一點' });
  await companion.getByLabel(/^夜間站/).selectOption({ label: '不排' });

  // 回設定頁：離開需求單頁那一下重排
  await gotoTab(page, T.tabs.settings);
  await settled(page);
  await expect(page.getByText('同行：我、阿明（3/12–3/13，輕鬆，不排夜間站）（需求單）', { exact: true }), '設定頁同行那一行').toBeVisible();

  // 同行的 3/13 走路上限變緊、整天重排；他不在的 3/11 不變
  await toPlan(page);
  await expectDay(page, D3, [
    { time: '11:08–12:08', name: P.lunchC.name_zh },
    { time: '12:12–12:42', name: P.bean.name_zh },
    { time: '12:47–14:02', name: P.cafeE.name_zh },
    { time: '14:06–15:06', name: P.shrine.name_zh },
    { time: '15:10–16:10', name: P.streetC.name_zh },
    { time: '16:21–16:36', name: P.drugA.name_zh },
    { time: '17:00–18:30', name: P.dinnerC.name_zh },
  ]);
  await expectDay(page, D1, day1);

  // 需求單的城市改成別的：對不上這趟，同行者不算、設定頁講明，行程回到一個人的排法
  await gotoTab(page, T.tabs.settings);
  await page.getByRole('main').getByRole('link', { name: '需求單', exact: true }).click();
  await expect(page.getByLabel('城市（可多個，主據點寫第一個）', { exact: true }), '需求單填的東西還在').toHaveValue(BASE.CITY_NAME);
  await page.getByLabel('城市（可多個，主據點寫第一個）', { exact: true }).fill('別的城市');
  await gotoTab(page, T.tabs.settings);
  await settled(page);
  await expect(page.getByText('同行：一個人；需求單的城市或日期跟這趟對不上，裡面的同行者沒算', { exact: true })).toBeVisible();
  await toPlan(page);
  await expectDay(page, D3, day3);
});
