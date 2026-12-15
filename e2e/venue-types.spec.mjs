// 2026-12-05 加的五種店型在畫面上的樣子：雜貨選物店，與館所四類（博物館、美術館、海生館、動物園）。
// 依據（文件倉庫 12-01、12-05 兩份主控決策檔的 Z-4、Z2、M-3、M-4、M2、L9、L9c）：
//   雜貨選物店「整套照古著店」是他的話——非主題日一天最多兩家（順路站也算，原話 #185）、可以當主題日的類別；停留預設 45 分是預設。
//   館所「順路看」——博物館、美術館、海生館、動物園，手機上重排的引擎一律不拿來填空檔、不當順路站插、挪店之後也不拿來補（12-08 起只看店型：
//   知識庫有沒有標意義、他有沒有評六星都一樣；主控 12-08 的裁決 L9c 第 2 點，推導）；走廊清單照列，按「升級成站」、他自己勾的照一般的站排。
//   候選頁各成一組、放在哪裡是主控的推導。
// 畫面上的字照 src/ui/text.js 逐字寫（spec 不 import src/）。
//
// 流程清單（一條流程至少一條測試；每一條都在複本上把功能改壞看過它紅，改壞清單在 e2e/defects.mjs 的 L9- 那一段）：
//   候選頁　　 1 五種店型各成一組、標題是中文名（不露出程式裡的店型鍵）、每一組裡是對的店；雜貨選物店那一組接在古著店／唱片行後面，館所四類放在一起
//   順路看　　 2 有空檔的那天：路上那家沒有意義的博物館不在行程裡、那一段的走廊清單照列它；按「升級成站」排進行程、原本兩站都在；重新整理後還在
//   　　　　　 3 有意義的博物館引擎也不自己排（12-08 改的；原本是排進空檔）：空檔照舊空著、那一段的走廊清單照列它、按「升級成站」照排；
//   　　　　　   同一天出門順路的那家沒有意義的海生館不排、走廊清單照列（店型「海生館」、進去約 150 分）；他勾的美術館（沒有意義）照一般的站排、停留是美術館的預設 75 分
//   　　　　　 4 沒有空檔的日子：出門順路的那家沒有意義的資料館（算博物館）、動物園，引擎不當順路站插，走廊清單照列；
//   　　　　　   動物園按「升級成站」排成第一站、待動物園的預設 150 分，原本每一站都在
//   雜貨選物店 5 同一天勾三家：排兩家、第三家在「今天排不進」（理由是同類上限）、排進去的那一家卡上有「或 第三家」；站卡上的店型寫「雜貨選物店」、停留是預設 45 分
//   主題日　　 6 雜貨選物店主題日：那天的標題寫「雜貨選物店主題日，主行程：…」，勾的三家都排（主題日那一類不設上限）
//   　　　　　 7 需求單頁「主題日」的類別選得到「雜貨選物」（12-08 改的：比照「古著」不帶「店」字），選了重新整理後還在
//   挪店補站　 8 把別天的博物館挪過來：它原本那天空出來的位置，引擎不拿博物館來補（清單那一列寫「那一站會空著」、選了之後那一站空著）；
//   　　　　　   那一站的換一家清單照列那家博物館（他自己選的照排）（世界檔 venue-refill）
// 這個範圍裡還沒有端對端測試的（12-08）：多日分配器不把沒有意義的館所放進候選池、有意義的照分、需求單點名才放（桌機工具，沒有畫面；單元測試 test/engine/venue-pass-by.test.js 有）；
// 挪店之後有意義的、他評六星的館所也不補（單元測試同一檔有）；現場頁上這幾種店型的字；
// 順路的雜貨選物店也算進一天兩家、研究標備案的排在沒標的後面（e2e/zakka-onway.spec.mjs 有）。
//
// 用自己的世界 venue-types（每一天放了什麼寫在 e2e/world/venue-types.world.mjs 檔首）；第 8 條用 venue-refill。斷言裡寫死的時刻是 12-08 當時引擎排出來的；
// 引擎或規則改了這些會跟著變：先跑 node e2e/world/_dump.mjs venue-types（或 venue-refill）看現在排成什麼樣——那是需求變了，照實改這裡並講明原因。
import { test, expect, reloadOk } from './fixtures.mjs';
import { startWithPack, openApp, gotoTab, dayBlock, stopCard, expectDay, settled, undoBar, openCorridor, corridorRow, pressUpgrade, openDropped, openPoolGroup, openSwap, swapOption, dateLabel, T } from './helpers.mjs';
import * as W from './world/venue-types.world.mjs';
import * as R from './world/venue-refill.world.mjs';

const WORLD = 'venue-types';
const { P, D1, D2, D3, D4 } = W;
const n = (poi) => poi.name_zh;
const at = (time, poi) => ({ time, name: n(poi) });

// 畫面上的字（src/ui/text.js）
const PINNED = '這天照你調過的順序排';
const FILLER_NOTE = '引擎排進來填空檔的站，不要就按『不去了』';
const ONLY_ONE = '今天只塞得下一家';
/** 程式裡的店型鍵：畫面上不該看到。 */
const RAW_KEYS = /zakka|artmuseum|aquarium|zoo/i;

/** 候選頁每一組的標題（照畫面的先後）與裡面的店。打包檔裡店型第一次出現的先後是：動物園、市場、雜貨選物店、庭園、博物館、海生館、古著店、唱片行、美術館。 */
const GROUPS = [
  { title: '市場（2）', shops: [P.marketA, P.marketB] },
  { title: '庭園（2）', shops: [P.gardenA, P.gardenB] },
  { title: '博物館（3）', shops: [P.treasure, P.folk, P.corner] },
  { title: '美術館（1）', shops: [P.gallery] },
  { title: '海生館（1）', shops: [P.aquarium] },
  { title: '動物園（1）', shops: [P.zoo] },
  { title: '古著店（1）', shops: [P.vintage] },
  { title: '唱片行（1）', shops: [P.record] },
  { title: '雜貨選物店（6）', shops: [P.zakka1, P.zakka2, P.zakka3, P.zakka4, P.zakka5, P.zakka6] },
];

/** 引擎排出來的四天（12-08；9/9 原本中間有引擎排進空檔的國寶館，12-08 起館所不填空檔）。 */
const DAY1 = [at('09:09–10:09', P.marketA), at('12:30–13:30', P.gardenA)];
const DAY2 = [at('09:09–10:09', P.marketB), at('12:30–13:30', P.gardenB)];
const DAY3 = [at('11:09–12:24', P.gallery), at('12:27–13:12', P.zakka1), at('13:15–14:00', P.zakka2)];
const DAY4 = [at('11:09–11:54', P.zakka4), at('11:56–12:41', P.zakka5), at('12:43–13:28', P.zakka6)];
/** 沒人勾的那五家館所（國寶館有標意義、其餘四家沒有）：引擎不會自己把它們排進任何一天。 */
const PASS_BY = [P.treasure, P.aquarium, P.zoo, P.folk, P.corner];

/** 重新整理之後等旅程畫出來、沒有在重排。 */
async function reloadPlan(page) {
  await reloadOk(page);
  await expect(page.getByRole('heading', { level: 1, name: W.TRIP_NAME, exact: true }), '重新整理之後旅程還在').toBeVisible();
  await settled(page);
}

/** 四天的行程裡都沒有那幾家沒人勾的館所。 */
async function expectNoneScheduled(page) {
  for (const date of [D1, D2, D3, D4]) {
    for (const p of PASS_BY) await expect(stopCard(page, date, n(p)), `${n(p)}（館所、沒人勾）不在 ${date} 的行程裡`).toHaveCount(0);
  }
}

/** 走廊清單的某一列：店型與「進去約幾分，離路線幾公尺」。 */
async function expectCorridorRow(list, poi, category, line) {
  const row = corridorRow(list, n(poi));
  await expect(row, `走廊清單列著 ${n(poi)}`).toBeVisible();
  await expect(row.getByText(category, { exact: true }), `${n(poi)} 那一列的店型`).toBeVisible();
  await expect(row.getByText(line, { exact: true }), `${n(poi)} 那一列：進去約幾分、離路線幾公尺`).toBeVisible();
  await expect(row.getByRole('button', { name: T.upgrade, exact: true }), `${n(poi)} 那一列的「升級成站」`).toBeVisible();
}

test('候選頁：雜貨選物店、美術館、海生館、動物園各成一組、標題是中文名；雜貨選物店那一組接在古著店、唱片行後面，館所四類放在一起；每一組裡是對的店', async ({ page }) => {
  await startWithPack(page, WORLD, W.TRIP_NAME);
  await gotoTab(page, T.tabs.pool);
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 2 }), '候選頁每一組的標題，照畫面的先後').toHaveText(GROUPS.map((g) => g.title));
  for (const g of GROUPS) {
    const group = await openPoolGroup(page, g.title);
    await expect(group.getByRole('listitem'), `「${g.title}」那一組有幾家`).toHaveCount(g.shops.length);
    for (const p of g.shops) await expect(group.getByRole('listitem').filter({ has: page.getByText(n(p), { exact: true }) }), `「${g.title}」那一組裡有 ${n(p)}`).toBeVisible();
  }
  await expect(main, '候選頁上不露出程式裡的店型鍵').not.toContainText(RAW_KEYS);
});

test('順路看：有空檔的那天，路上那家沒有標意義的博物館引擎不排進行程；那一段的走廊清單照列它；按「升級成站」就排進行程、原本兩站都在，重新整理後還在', async ({ page }) => {
  await startWithPack(page, WORLD, W.TRIP_NAME);
  // 9/10：晨間市場 11:00 關、午後花園 12:30 才開，鄉土博物館就在兩站中間——引擎不排它，空檔照舊空著
  await expectDay(page, D2, DAY2);
  // 走廊清單照列：店名、店型、進去約幾分（博物館的預設 60 分）、離路線幾公尺、「升級成站」
  const list = await openCorridor(page, D2, n(P.marketB));
  await expect(list.getByRole('strong'), '「晨間市場 → 午後花園」那一段路旁只有這一家').toHaveText([n(P.folk)]);
  await expectCorridorRow(list, P.folk, '博物館', '進去約 60 分，離路線 20 公尺');
  // 升級成站：插在兩站中間，原本兩站都在、先後不變
  await pressUpgrade(page, list, n(P.folk));
  await expectDay(page, D2, [at('09:09–10:09', P.marketB), at('10:14–11:14', P.folk), at('12:30–13:30', P.gardenB)]);
  await expect(undoBar(page), '復原列').toContainText(`已把 ${n(P.folk)} 插在 ${n(P.marketB)} 和 ${n(P.gardenB)} 之間`);
  await expect(dayBlock(page, D2).getByText(PINNED), '升級之後那天照他調過的順序排').toBeVisible();
  await expect(stopCard(page, D2, n(P.folk)).getByText('博物館', { exact: true }), '排進去的那張卡的店型').toBeVisible();
  // 重新整理後還在
  await reloadPlan(page);
  await expectDay(page, D2, [n(P.marketB), n(P.folk), n(P.gardenB)]);
});

test('有意義的博物館引擎也不自己排：有空檔的那天空檔照舊空著，那一段的走廊清單照列它、按「升級成站」照排；同一天出門順路的那家沒有標意義的海生館不排、走廊清單照列；他自己勾的美術館（沒有標意義）照一般的站排，停留是美術館的預設 75 分', async ({ page }) => {
  await startWithPack(page, WORLD, W.TRIP_NAME);
  // 9/9：早市 11:00 關、午後庭園 12:30 才開，國寶館（有意義、有出處）就在兩站中間——引擎不拿館所填空檔，有沒有意義都一樣；出門那一段路旁的海景海生館也沒有被排進來
  await expectDay(page, D1, DAY1);
  await expectNoneScheduled(page);
  await expect(page.getByRole('main').getByText(FILLER_NOTE, { exact: true }), '四天都沒有引擎排進來填空檔的站').toHaveCount(0);
  // 海景海生館：出門那一段的走廊清單照列，店型寫「海生館」、進去約 150 分（海生館的預設）
  const list = await openCorridor(page, D1, null);
  await expect(list.getByRole('strong'), '9/9 出門那一段路旁只有這一家').toHaveText([n(P.aquarium)]);
  await expectCorridorRow(list, P.aquarium, '海生館', '進去約 150 分，離路線 60 公尺');
  // 他勾的美術館照排：9/11 的第一站，待 75 分
  const gallery = stopCard(page, D3, n(P.gallery));
  await expect(gallery.getByText('11:09–12:24', { exact: true }), '鎮立美術館待 75 分').toBeVisible();
  await expect(gallery.getByText('美術館', { exact: true }), '那張卡的店型').toBeVisible();
  await expect(page.getByRole('main'), '規劃頁上不露出程式裡的店型鍵').not.toContainText(RAW_KEYS);
  // 國寶館：「早市 → 午後庭園」那一段的走廊清單照列（博物館的預設 60 分）；他按「升級成站」就插在兩站中間，原本兩站都在、先後不變
  const gap = await openCorridor(page, D1, n(P.marketA));
  await expect(gap.getByRole('strong'), '「早市 → 午後庭園」那一段路旁只有這一家').toHaveText([n(P.treasure)]);
  await expectCorridorRow(gap, P.treasure, '博物館', '進去約 60 分，離路線 20 公尺');
  await pressUpgrade(page, gap, n(P.treasure));
  await expectDay(page, D1, [at('09:09–10:09', P.marketA), at('10:14–11:14', P.treasure), at('12:30–13:30', P.gardenA)]);
  await expect(undoBar(page), '復原列').toContainText(`已把 ${n(P.treasure)} 插在 ${n(P.marketA)} 和 ${n(P.gardenA)} 之間`);
  const card = stopCard(page, D1, n(P.treasure));
  await expect(card.getByText('博物館', { exact: true }), '國寶館那張卡的店型').toBeVisible();
  await expect(card.getByText(FILLER_NOTE, { exact: true }), '他自己升級的站不寫「引擎排進來填空檔的」').toHaveCount(0);
});

test('順路看：沒有空檔的日子，出門順路的那家沒有標意義的資料館（算博物館）、動物園，引擎不當順路站插，走廊清單照列；動物園按「升級成站」排成第一站、待 150 分，原本每一站都在', async ({ page }) => {
  await startWithPack(page, WORLD, W.TRIP_NAME);
  // 9/11、9/12 都是 11:00 出門、一站接一站：出門那一段路旁各有一家沒有標意義的館所，繞路都不到 8 分——引擎不把它們當順路站插
  await expectDay(page, D3, DAY3);
  await expectDay(page, D4, DAY4);
  await expectNoneScheduled(page);
  // 9/11 出門那一段：街角資料館（店型寫「資料館」→ 博物館）
  const list3 = await openCorridor(page, D3, null);
  await expect(list3.getByRole('strong'), '9/11 出門那一段路旁只有這一家').toHaveText([n(P.corner)]);
  await expectCorridorRow(list3, P.corner, '博物館', '進去約 60 分，離路線 30 公尺');
  // 9/12 出門那一段：山坡動物園，進去約 150 分（動物園的預設）
  const list4 = await openCorridor(page, D4, null);
  await expect(list4.getByRole('strong'), '9/12 出門那一段路旁只有這一家').toHaveText([n(P.zoo)]);
  await expectCorridorRow(list4, P.zoo, '動物園', '進去約 150 分，離路線 40 公尺');
  // 升級成站：排成第一站、待 150 分，原本三站都在、先後不變
  await pressUpgrade(page, list4, n(P.zoo));
  await expectDay(page, D4, [at('11:05–13:35', P.zoo), at('13:39–14:24', P.zakka4), at('14:26–15:11', P.zakka5), at('15:13–15:58', P.zakka6)]);
  await expect(undoBar(page), '復原列').toContainText(`已把 ${n(P.zoo)} 排成第一站（${n(P.zakka4)} 之前）`);
  await expect(dayBlock(page, D4).getByText(PINNED), '升級之後那天照他調過的順序排').toBeVisible();
  await expect(stopCard(page, D4, n(P.zoo)).getByText('動物園', { exact: true }), '排進去的那張卡的店型').toBeVisible();
  await expectDay(page, D3, DAY3);   // 別天不跟著變
  await expect(page.getByRole('main'), '規劃頁上不露出程式裡的店型鍵').not.toContainText(RAW_KEYS);
});

test('同一天勾三家雜貨選物店：照同類上限排兩家、第三家在「今天排不進」，排進去的文具選物店卡上有「或 第三家」；店型寫「雜貨選物店」、每家待預設的 45 分', async ({ page }) => {
  await startWithPack(page, WORLD, W.TRIP_NAME);
  await expectDay(page, D3, DAY3);
  for (const p of [P.zakka1, P.zakka2]) await expect(stopCard(page, D3, n(p)).getByText('雜貨選物店', { exact: true }), `${n(p)} 那張卡的店型`).toBeVisible();
  // 第三家：今天排不進，理由是同類上限
  const dropped = await openDropped(page, D3);
  await expect(dropped.getByRole('listitem'), '今天排不進的只有第三家').toHaveCount(1);
  await expect(dropped.getByRole('listitem')).toContainText(n(P.zakka3));
  await expect(dropped.getByRole('listitem')).toContainText('同類的店一天最多 2 家、勾了 3 家，它排在後面');
  // 排進去的文具選物店那張卡：店名下面一行「或 [布品選物店]　今天只塞得下一家」（雜貨選物店跟古著店一樣出二選一）
  const card = stopCard(page, D3, n(P.zakka2));
  await expect(card.getByText('或', { exact: true }), '卡上的「或」').toBeVisible();
  await expect(card.getByRole('button', { name: n(P.zakka3), exact: true }), '「或」後面那一家是一顆鍵').toBeVisible();
  await expect(card.getByText(ONLY_ONE, { exact: true }), '為什麼二選一').toBeVisible();
  await expect(page.getByRole('main'), '規劃頁上不露出程式裡的店型鍵').not.toContainText(RAW_KEYS);
});

test('雜貨選物店主題日：那天的標題寫「雜貨選物店主題日，主行程：香氛選物店」，勾的三家雜貨選物店都排、沒有一家掉進「今天排不進」', async ({ page }) => {
  await startWithPack(page, WORLD, W.TRIP_NAME);
  const day = dayBlock(page, D4);
  await expect(day.getByText(`雜貨選物店主題日，主行程：${n(P.zakka4)}`, { exact: true }), '9/12 的標題：是哪一類的主題日、主行程是哪一家').toBeVisible();
  // 主題日那一類不設上限：三家都排，每家待預設的 45 分
  await expectDay(page, D4, DAY4);
  for (const p of [P.zakka4, P.zakka5, P.zakka6]) await expect(stopCard(page, D4, n(p)).getByText('雜貨選物店', { exact: true }), `${n(p)} 那張卡的店型`).toBeVisible();
  await expect(day.getByText(new RegExp(`^${T.dropped}：\\d+$`)), '主題日那天沒有「今天排不進」').toHaveCount(0);
  await expect(day.getByText(ONLY_ONE, { exact: true }), '主題日那天不出二選一').toHaveCount(0);
});

test('需求單頁的主題日：類別選得到「雜貨選物」（接在古著、唱片行、咖啡廳後面，跟「古著」一樣不帶「店」字），選了重新整理後還在', async ({ page }) => {
  await openApp(page, '#/brief');
  await expect(page.getByRole('heading', { level: 1, name: '需求單', exact: true })).toBeVisible();
  const s1 = page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: '1. 這趟的骨架', exact: true }) });
  // 這一節有兩顆「＋一列」：先固定時段、後主題日
  await s1.getByRole('button', { name: '＋一列', exact: true }).last().click();
  const category = s1.getByLabel(/^類別/);
  await expect(category.getByRole('option'), '主題日的類別選項').toHaveText(['古著', '唱片行', '咖啡廳', '雜貨選物']);
  await category.selectOption({ label: '雜貨選物' });
  await s1.getByLabel('日期', { exact: true }).fill('2027-09-11');
  await reloadOk(page);
  await expect(page.getByRole('heading', { level: 1, name: '需求單', exact: true }), '重新整理之後還在需求單頁').toBeVisible();
  const again = page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: '1. 這趟的骨架', exact: true }) });
  await expect(again.getByLabel(/^類別/), '選的是雜貨選物店').toHaveValue('zakka');
  await expect(again.getByLabel('日期', { exact: true })).toHaveValue('2027-09-11');
});

test('挪店之後補站不拿順路看的館所：把別天的博物館挪過來，它原本那天能補的只有一家博物館——清單那一列寫「那一站會空著」，選了之後那一站空著；那一站的換一家清單照列那家博物館（他自己選的照排）', async ({ page }) => {
  await startWithPack(page, 'venue-refill', R.TRIP_NAME);
  const DAY1 = dateLabel(R.D1); const DAY2 = dateLabel(R.D2);
  await expectDay(page, R.D1, [at('09:06–10:06', R.P.parkA), at('10:11–11:11', R.P.museumA)]);
  await expectDay(page, R.D2, [at('09:06–10:06', R.P.parkB), at('10:11–11:11', R.P.museumB)]);
  // 9/17 乙地博物館的換一家清單照列路旁博物館（館所也列：清單是給他自己選的）
  const own = await openSwap(page, R.D2, n(R.P.museumB));
  await expect(swapOption(own, n(R.P.roadside)), '乙地博物館的換一家清單列著路旁博物館').toBeVisible();
  // 9/16 甲地博物館的換一家清單：乙地博物館〔9/17（五）已排〕那一列講選了之後 9/17 那一站會空著——能補的只有路旁博物館，引擎不拿館所補
  const list = await openSwap(page, R.D1, n(R.P.museumA));
  const moving = swapOption(list, n(R.P.museumB));
  await expect(moving.getByText(`${DAY2}已排`, { exact: true }), '乙地博物館的小標').toBeVisible();
  await expect(moving.getByText(`選了：${DAY2}那一站會空著`, { exact: true }), '那一列講選了之後 9/17 那一站會空著').toBeVisible();
  await moving.click();
  await settled(page);
  await expect(undoBar(page), '挪過來之後的復原列').toContainText(`已把 ${DAY1} 的 ${n(R.P.museumA)} 換成 ${n(R.P.museumB)}（從 ${DAY2}挪過來，那天那一站空著）`);
  // 乙地博物館排在甲地博物館原本的位置（從甲地庭園走過去 7 分，所以晚 2 分）；9/17 只剩乙地庭園、時刻不變
  await expectDay(page, R.D1, [at('09:06–10:06', R.P.parkA), at('10:13–11:13', R.P.museumB)]);
  await expectDay(page, R.D2, [at('09:06–10:06', R.P.parkB)]);
  await expect(dayBlock(page, R.D2).getByText(/^補上的：/), '9/17 沒有補上的站').toHaveCount(0);
});
