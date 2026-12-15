// 2026-12-08：引擎自己把路上的雜貨選物店當順路站插進來——插不插、插哪一家。
// 依據（文件倉庫 12-05 主控決策檔的 Z2、L9c 第 1 點）：雜貨選物店整套照古著店是他的話——路過值得逛的店引擎直接排（原話 #170）、
//   非主題日同類一天最多兩家、順路站也算（原話 #185）；研究標「備案」的只當排先後用、不當門——引擎自己挑店時，逛的店（古著店、唱片行、雜貨選物店）裡
//   標備案的排在沒標的後面（主控 12-08 的裁決，推導）。
// 畫面上的字照 src/ui/text.js 逐字寫（spec 不 import src/）。
//
// 流程清單（一條流程一條測試；改壞清單在 e2e/defects.mjs 的 L9-32～L9-39）：
//   1 出門那一段路上有一家沒勾的雜貨選物店：引擎當順路站插進來，卡上寫是順路、引擎排的，只有「不去了」沒有「換一家」
//   2 那天已經勾了兩家雜貨選物店：路上的第三家不插，走廊清單照列
//   3 路上兩家位置對稱、繞路一樣，一家研究標了備案、一家沒標：插的是沒標的那一家，標備案的在那一段的走廊清單裡
//     （這一條是先寫的：12-08 在還沒有「備案排後面」的程式上看過它紅——插的是打包檔裡排在前面、標備案的那一家）
// 這個範圍裡還沒有端對端測試的（12-08）：填空檔、挪店之後補站、「或 B」、多日分配（桌機工具，沒有畫面）這幾處的「備案排後面」只有單元測試（test/engine/backup-last.test.js）。
//
// 用自己的世界 zakka-onway（每一天放了什麼寫在 e2e/world/zakka-onway.world.mjs 檔首）。斷言裡寫死的時刻是 12-08 當時引擎排出來的；
// 引擎或規則改了這些會跟著變：先跑 node e2e/world/_dump.mjs zakka-onway 看現在排成什麼樣——那是需求變了，照實改這裡並講明原因。
import { test, expect } from './fixtures.mjs';
import { startWithPack, dayBlock, stopCard, expectDay, openCorridor, corridorRow, T } from './helpers.mjs';
import * as W from './world/zakka-onway.world.mjs';

const WORLD = 'zakka-onway';
const { P, D1, D2, D3 } = W;
const n = (poi) => poi.name_zh;
const at = (time, poi) => ({ time, name: n(poi) });

// 畫面上的字（src/ui/text.js）
const ONWAY_NOTE = '順路，引擎排進來的，不要就按『不去了』';
const ZAKKA = '雜貨選物店';

/** 引擎排出來的三天（12-08）。 */
const DAY1 = [at('09:08–09:53', P.laneN), at('10:01–11:01', P.gardenN)];
const DAY2 = [at('09:15–10:15', P.gardenE), at('10:19–11:04', P.shopE1), at('11:08–11:53', P.shopE2)];
const DAY3 = [at('09:09–10:09', P.gardenW), at('10:13–10:58', P.laneWPlain), at('11:02–11:47', P.shopW)];

/** 引擎排的順路站那張卡：店型、那一句說明、只有「不去了」。 */
async function expectOnwayCard(page, date, poi) {
  const card = stopCard(page, date, n(poi));
  await expect(card.getByText(ONWAY_NOTE, { exact: true }), `${n(poi)} 卡上寫是順路、引擎排進來的`).toBeVisible();
  await expect(card.getByText(ZAKKA, { exact: true }), `${n(poi)} 那張卡的店型`).toBeVisible();
  await expect(card.getByRole('button'), `引擎排的順路站只有「${T.remove}」、沒有「${T.swap}」`).toHaveText([T.remove]);
}

/** 走廊清單的某一列：店型、進去約幾分與離路線幾公尺、「升級成站」。 */
async function expectCorridorRow(list, poi, line) {
  const row = corridorRow(list, n(poi));
  await expect(row, `走廊清單列著 ${n(poi)}`).toBeVisible();
  await expect(row.getByText(ZAKKA, { exact: true }), `${n(poi)} 那一列的店型`).toBeVisible();
  await expect(row.getByText(line, { exact: true }), `${n(poi)} 那一列：進去約幾分、離路線幾公尺`).toBeVisible();
  await expect(row.getByRole('button', { name: T.upgrade, exact: true }), `${n(poi)} 那一列的「${T.upgrade}」`).toBeVisible();
}

test('出門那一段路上有一家沒勾的雜貨選物店：引擎當順路站插在出門與北庭園之間，卡上寫是順路、引擎排的，只有「不去了」', async ({ page }) => {
  await startWithPack(page, WORLD, W.TRIP_NAME);
  // 11/4：只勾了北庭園；北巷雜貨在出門那一段路上（多繞 1 分），引擎自己排進來、待這一類預設的 45 分
  await expectDay(page, D1, DAY1);
  await expectOnwayCard(page, D1, P.laneN);
  await expect(dayBlock(page, D1).getByText(ONWAY_NOTE, { exact: true }), '11/4 引擎排的順路站只有這一家').toHaveCount(1);
});

test('那天已經勾了兩家雜貨選物店：出門路上的第三家引擎不插（同類一天最多 2 家，順路站也算），那一段的走廊清單照列它', async ({ page }) => {
  await startWithPack(page, WORLD, W.TRIP_NAME);
  // 11/5：東巷雜貨跟 11/4 的北巷雜貨一樣順路，但這天已經有東街雜貨甲、乙兩家
  await expectDay(page, D2, DAY2);
  await expect(stopCard(page, D2, n(P.laneE)), '東巷雜貨不在 11/5 的行程裡').toHaveCount(0);
  await expect(dayBlock(page, D2).getByText(ONWAY_NOTE, { exact: true }), '11/5 沒有引擎排的順路站').toHaveCount(0);
  const list = await openCorridor(page, D2, null);
  await expect(list.getByRole('strong'), '11/5 出門那一段路旁只有這一家').toHaveText([n(P.laneE)]);
  await expectCorridorRow(list, P.laneE, '進去約 45 分，離路線 15 公尺');
});

test('路上兩家雜貨選物店位置對稱、繞路一樣，一家研究標了備案、一家沒標：引擎插的是沒標的那一家，標備案的在那一段的走廊清單裡', async ({ page }) => {
  await startWithPack(page, WORLD, W.TRIP_NAME);
  // 11/6：西庭園 → 西街雜貨 中間的路上有西巷雜貨甲（標備案、打包檔裡排在前面）與西巷雜貨乙（沒標）；這天已經勾了一家雜貨選物店，只再插得下一家
  await expectDay(page, D3, DAY3);
  await expectOnwayCard(page, D3, P.laneWPlain);
  await expect(stopCard(page, D3, n(P.laneWBackup)), '標備案的西巷雜貨甲沒有被排進 11/6').toHaveCount(0);
  await expect(dayBlock(page, D3).getByText(ONWAY_NOTE, { exact: true }), '11/6 引擎排的順路站只有一家').toHaveCount(1);
  // 標備案的那一家照樣在會經過的清單裡（備案不是門：列給他看、他按「升級成站」才排）
  const list = await openCorridor(page, D3, n(P.gardenW));
  await expect(list.getByRole('strong'), '「西庭園 → 西巷雜貨乙」那一段路旁只有這一家').toHaveText([n(P.laneWBackup)]);
  await expectCorridorRow(list, P.laneWBackup, '進去約 45 分，離路線 24 公尺');
});
