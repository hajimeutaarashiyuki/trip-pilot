// 早餐（原話 #196「…早餐的按鈕會不太一樣 不是不去了可能是改天去或是我吃飯店早餐」、#197「…原定的早餐沒去到 後續的其中一天…可以再推薦我一次」）：
// 早餐卡長什麼樣、吃飯店早餐、改天去、改回來、沒去到的那家再推薦、早餐的換一家、沒排到早餐的日子、睡飽的日子、現場頁下一站是早餐；
// 吃飯店早餐／改天去／改回來／排進這天按了之後重新整理還在（各挑引擎不會順手存檔的那一天驗，原因寫在那兩條裡）。
// 前半用基本世界（e2e/world/base.world.mjs：3/11、3/12 是引擎先挑的早餐，3/13 睡飽，3/14 是他勾的朝市）；
// 後半用早餐的世界（e2e/world/breakfast.world.mjs：換一家清單八家、換進來的店能當早餐、推薦掛在好幾天、有一天排不到早餐）；
// 最後兩條用「含早餐四日」那一包（e2e/world/breakfast-hotel.world.mjs：同一批店，6/4 在打包檔裡就寫成吃飯店早餐、6/5 的主行程朝市就是那天的早餐）。
// 斷言裡的時刻與「多繞幾分」是 2026-11-29（app 提交 4a0b82f）引擎排出來的；引擎或規則改了，先跑 node e2e/world/_dump.mjs base／breakfast 看現在排成什麼樣，
// 確定是需求變了再照實改這裡，並講明改了哪一條、為什麼。
import { test, expect, reloadOk } from './fixtures.mjs';
import { startWithPack, gotoTab, gotoPlan, dayBlock, stopCard, pressOnStop, readDay, settled, undoBar, pressUndo, openSwap, swapOption, chooseSwap, expectDay, dateLabel, T, BASE } from './helpers.mjs';
import * as BF from './world/breakfast.world.mjs';
import * as HOTEL from './world/breakfast-hotel.world.mjs';

const { P, D1, D2, D3, D4 } = BASE;
const { K1, K2, K3, K4 } = BF;
const Q = BF.P;

// === 需修改 ===
/** 早餐相關的畫面文字（跟 src/ui/text.js 同一份；文案改了這裡跟著改）。 */
const L = {
  tag: '早餐',
  later: '改天去',
  hotel: '吃飯店早餐',
  back: '改回來',
  take: '排進這天',
  map: '地圖',
  skip: '略過這站',
  engineNote: '引擎先挑的早餐，不合意就按『換一家』；也可以改天去、或吃飯店早餐',
  engineNoteNow: '引擎先挑的早餐；不去就按『吃飯店早餐』或『改天去』',
  noBreakfast: '今天沒排早餐',
  swapTitle: '早餐換一家',
  swapEmpty: '附近沒有能當早餐、順路又開著的店',
  pinnedNote: '這天照你調過的順序排',
  unpin: '讓引擎重排這天',
  pickDay: '哪一天',
};
// === 需修改（以上）===

// ── 這一支自己的小工具（都用畫面上看得到的字與角色找）──

const names = (...pois) => pois.map((p) => p.name_zh);
/** 某個範圍裡的一顆鍵（名字要一字不差）。 */
const key = (scope, name) => scope.getByRole('button', { name, exact: true });
/** 站卡上的「早餐」小標（店型旁邊那一格；要一字不差，店名「早餐店甲」不算）。也拿來問一整天裡有沒有早餐卡。 */
const mealTag = (scope) => scope.getByText(L.tag, { exact: true });
/** 日期下面那一行小字（他說這天不排早餐：「早餐在飯店吃…」「早餐這天不排…」，後面跟著「改回來」）。 */
const offNote = (page, date) => dayBlock(page, date).getByText(/^早餐(在飯店吃|這天不排)/);
/** 日期下面那一行要剛好是這一句（後面跟著「改回來」那顆鍵）。 */
const offNoteIs = (page, date, sentence) => expect(offNote(page, date), `${dateLabel(date)} 日期下面那一行（那一句＋「改回來」）`).toHaveText(`${sentence}${L.back}`);
/** 日期下面沒有那一行。 */
const noOffNote = (page, date) => expect(offNote(page, date), `${dateLabel(date)} 日期下面沒有「早餐在飯店吃／早餐這天不排」那一行`).toHaveCount(0);
/** 日期下面的提示「今天沒排早餐」那一條（旁邊有一顆「吃飯店早餐」）。 */
const noBreakfastHint = (page, date) => dayBlock(page, date).getByRole('listitem').filter({ hasText: L.noBreakfast });
/** 復原列上要剛好是這一句（後面多接或少接半句都算不對；整列的字＝那一句＋「復原」「關閉」兩顆鍵）。 */
const undoSays = (page, sentence) => expect(undoBar(page), '復原列（那一句＋「復原」「關閉」）').toHaveText(`${sentence}${T.undo}${T.close}`);
/** 某一站卡上的時刻要是這個（卡上「HH:MM–HH:MM」那一格）。 */
const timeIs = (page, date, poi, time) => expect(stopCard(page, date, poi.name_zh).getByText(/^\d{2}:\d{2}–\d{2}:\d{2}$/), `${dateLabel(date)} ${poi.name_zh} 的時刻`).toHaveText(time);
/** 早餐卡該有的樣子：「早餐」小標、「換一家」「吃飯店早餐」「地圖」，沒有「不去了」；later＝有沒有「改天去」；engine＝有沒有引擎先挑的那一句。what＝哪一張卡（失敗訊息用）。 */
async function expectBreakfastCard(card, what, { later, engine }) {
  await expect(mealTag(card), `${what}：「早餐」小標`).toBeVisible();
  await expect(key(card, T.swap), `${what}：「換一家」`).toBeVisible();
  await expect(key(card, L.hotel), `${what}：「吃飯店早餐」`).toBeVisible();
  await expect(card.getByRole('link', { name: L.map, exact: true }), `${what}：「地圖」`).toBeVisible();
  await expect(key(card, T.remove), `${what}：早餐卡沒有「不去了」`).toHaveCount(0);
  await expect(key(card, L.later), later ? `${what}：「改天去」` : `${what}：這張早餐卡沒有「改天去」`).toHaveCount(later ? 1 : 0);
  await expect(card.getByText(L.engineNote, { exact: true }), engine ? `${what}：引擎先挑的那一句說明` : `${what}：不是引擎挑的，沒有那一句說明`).toHaveCount(engine ? 1 : 0);
}
/** 早餐卡上「或 X（M/D 沒去的）」那一行的鍵（鍵的名字就是 X 的店名）。 */
const offerKey = (page, date, onStop, offered) => key(stopCard(page, date, onStop.name_zh), offered.name_zh);

// 基本世界 11-29 排出來的樣子（只列這一支用得到的；整份見 .e2e/dump/base.txt）
const D1_STOPS = names(P.bfA, P.museum, P.lunchA, P.onway, P.vintageA, P.cafeA, P.garden, P.dinnerA, P.barA);
const D2_STOPS = names(P.bfB, P.bookstore, P.lunchB, P.record, P.cafeB, P.temple, P.cafeC, P.dinnerB, P.barB);
const D4_STOPS = names(P.market, P.cafeF, P.lunchD, P.drugB, P.onsen, P.cafeG, P.dinnerD);
// 早餐的世界 11-29 排出來的樣子（整份見 .e2e/dump/breakfast.txt）
const K1_STOPS = names(Q.onigiri, Q.cafe1, Q.lunch1, Q.garden, Q.vintage, Q.dinner1);
const K2_STOPS = names(Q.friday, Q.bookstore, Q.lunch2, Q.record, Q.cafe2, Q.temple, Q.dinner2);
const K3_STOPS = names(Q.saturday, Q.shrine, Q.lunch3, Q.cafe3, Q.museum, Q.dinner3);
const K4_STOPS = names(Q.onsen, Q.lunch4, Q.street, Q.cafe4, Q.dinner4);
const startBreakfastWorld = (page) => startWithPack(page, 'breakfast', BF.TRIP_NAME);

test.describe('早餐（基本世界）', () => {
  test('早餐卡：有「早餐」小標，鍵是「換一家」「改天去」「吃飯店早餐」「地圖」、沒有「不去了」；引擎挑的多一句說明', async ({ page }) => {
    await startWithPack(page);
    // 3/11 第一站是引擎先挑的早餐
    await expectDay(page, D1, D1_STOPS);
    await timeIs(page, D1, P.bfA, '09:03–09:33');
    await expectBreakfastCard(stopCard(page, D1, P.bfA.name_zh), '3/11 的早餐店甲', { later: true, engine: true });
    // 對照：同一天一般的站（庭園）沒有「早餐」小標，鍵是「不去了」，沒有早餐那兩顆
    const garden = stopCard(page, D1, P.garden.name_zh);
    await expect(key(garden, T.remove), '一般的站（庭園）有「不去了」').toBeVisible();
    await expect(mealTag(garden), '一般的站（庭園）沒有「早餐」小標').toHaveCount(0);
    await expect(key(garden, L.hotel), '一般的站（庭園）沒有「吃飯店早餐」').toHaveCount(0);
    await expect(key(garden, L.later), '一般的站（庭園）沒有「改天去」').toHaveCount(0);
  });

  test('旅程最後一天的早餐卡沒有「改天去」；他勾的站自己落在早餐時段也是早餐卡，沒有引擎那一句', async ({ page }) => {
    await startWithPack(page);
    await expectDay(page, D4, D4_STOPS);
    await timeIs(page, D4, P.market, '09:10–10:10');
    await expectBreakfastCard(stopCard(page, D4, P.market.name_zh), '3/14（最後一天）的朝市', { later: false, engine: false });
    // 對照：不是最後一天的早餐卡有「改天去」
    await expect(key(stopCard(page, D2, P.bfB.name_zh), L.later), '3/12 的早餐卡有「改天去」').toBeVisible();
  });

  test('睡飽的日子（11:00 出門）不排早餐：沒有早餐卡，也沒有「今天沒排早餐」的提示', async ({ page }) => {
    await startWithPack(page);
    const day = dayBlock(page, D3);
    await expect(day.getByText('↓ 11:00 出門，走 10 分', { exact: false }), '3/13 是 11:00 出門的日子').toBeVisible();
    await expectDay(page, D3, names(P.cafeE, P.bean, P.drugA, P.lunchC, P.streetC, P.shrine, P.dinnerC));
    await timeIs(page, D3, P.cafeE, '11:10–12:25');
    await expect(mealTag(day), '3/13 沒有哪一張卡帶「早餐」小標').toHaveCount(0);
    await expect(day.getByText(L.noBreakfast), '3/13 沒有「今天沒排早餐」').toHaveCount(0);
    await expect(key(day, L.hotel), '3/13 沒有「吃飯店早餐」').toHaveCount(0);
    // 對照：前一天有早餐卡（不是整頁都找不到「早餐」小標）
    await expect(mealTag(stopCard(page, D2, P.bfB.name_zh)), '3/12 的早餐卡有「早餐」小標').toBeVisible();
  });

  test('吃飯店早餐：那天不排早餐，日期下面寫「早餐在飯店吃」＋「改回來」，復原列可以復原；重新整理後還記得', async ({ page }) => {
    await startWithPack(page);
    await pressOnStop(page, D1, P.bfA.name_zh, L.hotel);
    await settled(page);
    await undoSays(page, '3/11（四） 的早餐改成在飯店吃');
    // 這天少了早餐那一站，其餘各站先後不變、第一站變成博物館（少了早餐，提早到 09:10）
    await expectDay(page, D1, D1_STOPS.slice(1));
    await timeIs(page, D1, P.museum, '09:10–11:10');
    await offNoteIs(page, D1, '早餐在飯店吃');
    await expect(key(dayBlock(page, D1), L.back), '3/11 的「改回來」').toBeVisible();

    // 復原：早餐回來、那一行收掉
    await pressUndo(page);
    await expectDay(page, D1, D1_STOPS);
    await timeIs(page, D1, P.bfA, '09:03–09:33');
    await noOffNote(page, D1);
    await expect(undoBar(page), '復原之後復原列收掉').toHaveCount(0);

    // 再按一次、重新整理：這是存在這台裝置上的改動
    await pressOnStop(page, D1, P.bfA.name_zh, L.hotel);
    await settled(page);
    await offNoteIs(page, D1, '早餐在飯店吃');
    await reloadOk(page);
    await expect(page.getByRole('heading', { level: 1, name: BASE.TRIP_NAME, exact: true }), '重新整理之後旅程還在').toBeVisible();
    await expect(offNote(page, D1), '重新整理之後 3/11 日期下面那一行還在').toHaveText(`早餐在飯店吃${L.back}`);
    await expectDay(page, D1, D1_STOPS.slice(1));
  });

  test('吃飯店早餐之後，沒去到的那一家在後面的日子推薦一次：早餐卡多一行「或 X（3/11 沒去的）」，按了換成它，可以復原', async ({ page }) => {
    await startWithPack(page);
    await expect(offerKey(page, D2, P.bfB, P.bfA), '還沒按之前 3/12 的早餐卡沒有「或 早餐店甲」').toHaveCount(0);
    await pressOnStop(page, D1, P.bfA.name_zh, L.hotel);
    await settled(page);

    // 3/12 的早餐卡多一行：或 早餐店甲（3/11 沒去的）＋多繞幾分＋它能當早餐的說明
    const next = stopCard(page, D2, P.bfB.name_zh);
    await expect(offerKey(page, D2, P.bfB, P.bfA), '3/12 早餐卡上「或 早餐店甲」那顆鍵').toBeVisible();
    await expect(next.getByText('（3/11 沒去的）多繞 4 分', { exact: true }), '哪一天沒去的、多繞幾分').toBeVisible();
    await expect(next.getByText('可以當早餐：早餐店甲的早餐', { exact: true }), '推薦的那一家能當早餐的說明').toBeVisible();
    // 只是推薦，沒有自己換：3/12 的早餐還是早餐店乙
    await expectDay(page, D2, D2_STOPS);
    await timeIs(page, D2, P.bfB, '09:20–09:50');
    // 3/14（他勾的朝市當早餐）沒有那一行
    await expect(offerKey(page, D4, P.market, P.bfA), '3/14 的早餐卡沒有「或 早餐店甲」').toHaveCount(0);

    // 按了：3/12 的早餐換成早餐店甲，其餘各站先後與時刻不變
    await offerKey(page, D2, P.bfB, P.bfA).click();
    await settled(page);
    await undoSays(page, '已把 早餐店甲 排成 3/12（五） 的早餐');
    await expectDay(page, D2, [P.bfA.name_zh, ...D2_STOPS.slice(1)]);
    await timeIs(page, D2, P.bfA, '09:15–09:45');
    await timeIs(page, D2, P.bookstore, '10:00–11:00');
    await expectBreakfastCard(stopCard(page, D2, P.bfA.name_zh), '3/12 換進來的早餐店甲', { later: true, engine: false });

    // 復原：回到早餐店乙，那一行又在
    await pressUndo(page);
    await expectDay(page, D2, D2_STOPS);
    await timeIs(page, D2, P.bfB, '09:20–09:50');
    await expect(offerKey(page, D2, P.bfB, P.bfA), '復原之後 3/12 的「或 早餐店甲」又在').toBeVisible();
  });

  test('「改回來」：那天回到照常排早餐，日期下面那一行與後面日子的推薦都收掉，沒有復原列', async ({ page }) => {
    await startWithPack(page);
    await pressOnStop(page, D1, P.bfA.name_zh, L.hotel);
    await settled(page);
    await offNoteIs(page, D1, '早餐在飯店吃');
    await expect(offerKey(page, D2, P.bfB, P.bfA), '按「改回來」之前 3/12 有「或 早餐店甲」').toBeVisible();

    await key(dayBlock(page, D1), L.back).click();
    await settled(page);
    await expectDay(page, D1, D1_STOPS);
    await timeIs(page, D1, P.bfA, '09:03–09:33');
    await timeIs(page, D1, P.museum, '09:41–11:41');
    await noOffNote(page, D1);
    await expect(offerKey(page, D2, P.bfB, P.bfA), '「改回來」之後 3/12 的推薦收掉').toHaveCount(0);
    await expect(undoBar(page), '「改回來」沒有復原列').toHaveCount(0);
  });

  test('按了「改天去」「吃飯店早餐」而後面沒有排得進那一家的日子：復原列會講', async ({ page }) => {
    await startWithPack(page);
    // 3/12 的早餐店乙：後面 3/13 睡飽不排早餐、3/14 是他勾的朝市，哪一天都排不進
    await pressOnStop(page, D2, P.bfB.name_zh, L.later);
    await settled(page);
    await undoSays(page, '3/12（五） 不排早餐，早餐店乙 改天去；目前後面沒有排得進這家的日子');
    await offNoteIs(page, D2, '早餐這天不排（早餐店乙 改天去）');
    await expectDay(page, D2, D2_STOPS.slice(1));
    await expect(offerKey(page, D4, P.market, P.bfB), '3/14 沒有「或 早餐店乙」').toHaveCount(0);

    await pressUndo(page);
    await expectDay(page, D2, D2_STOPS);
    // 吃飯店早餐（那一句裡沒有店名）：後半句把店名寫出來
    await pressOnStop(page, D2, P.bfB.name_zh, L.hotel);
    await settled(page);
    await undoSays(page, '3/12（五） 的早餐改成在飯店吃；原定的 早餐店乙 目前後面沒有排得進的日子');
    await offNoteIs(page, D2, '早餐在飯店吃');
  });

  test('早餐是他勾的站時換一家：原位置換掉、其餘各站先後不變，那天變成「這天照你調過的順序排」；可以復原', async ({ page }) => {
    await startWithPack(page);
    const list = await openSwap(page, D4, P.market.name_zh);
    await expect(list.getByText(L.swapTitle, { exact: true }), '清單最上面「早餐換一家」').toBeVisible();
    await expect(list.getByRole('button').getByRole('strong'), '朝市的早餐換一家清單上的店名').toHaveText(names(P.bfC, P.bfFar));
    await expect(swapOption(list, P.bfC.name_zh), '早餐店丙那一列：多繞幾分').toContainText('· 多繞 2 分');
    await expect(swapOption(list, P.bfC.name_zh), '早餐店丙那一列：能當早餐的說明').toContainText('可以當早餐：早餐店丙的早餐');
    await expect(swapOption(list, P.bfFar.name_zh), '遠處早餐店那一列：多繞幾分').toContainText('· 多繞 24 分');

    await chooseSwap(page, list, P.bfC.name_zh);
    await undoSays(page, '已把 3/14（日） 的 朝市 換成 早餐店丙；這天多 1 句提醒');
    await expectDay(page, D4, [P.bfC.name_zh, ...D4_STOPS.slice(1)]);
    await timeIs(page, D4, P.bfC, '09:19–09:49');
    await timeIs(page, D4, P.cafeF, '10:00–11:30');
    await expectBreakfastCard(stopCard(page, D4, P.bfC.name_zh), '3/14 換進來的早餐店丙', { later: false, engine: false });
    await expect(dayBlock(page, D4).getByText(L.pinnedNote), '3/14 日期下面「這天照你調過的順序排」').toBeVisible();
    await expect(key(dayBlock(page, D4), L.unpin), '3/14 的「讓引擎重排這天」').toBeVisible();

    await pressUndo(page);
    await expectDay(page, D4, D4_STOPS);
    await timeIs(page, D4, P.market, '09:10–10:10');
    await expect(dayBlock(page, D4).getByText(L.pinnedNote), '復原之後 3/14 不再釘住').toHaveCount(0);
  });

  test('他勾的站當早餐時按「吃飯店早餐」：復原列與日期下面都寫出店名，候選頁寫「早餐在飯店吃，這天不去」；「改回來」就放回去', async ({ page }) => {
    await startWithPack(page);
    await pressOnStop(page, D4, P.market.name_zh, L.hotel);
    await settled(page);
    await undoSays(page, '3/14（日） 的早餐改成在飯店吃，朝市 這天不去');
    await offNoteIs(page, D4, '早餐在飯店吃（朝市 這天不去）');
    await expect(stopCard(page, D4, P.market.name_zh), '朝市不在 3/14 的行程裡了').toHaveCount(0);
    await expect(mealTag(dayBlock(page, D4)), '3/14 沒有早餐卡').toHaveCount(0);

    // 候選頁：那一列寫實情，不寫「沒排進」
    await gotoTab(page, T.tabs.pool);
    const row = page.getByRole('listitem').filter({ has: page.getByText(P.market.name_zh, { exact: true }) });
    await expect(row, '候選頁朝市那一列').toContainText('3/14（日） 早餐在飯店吃，這天不去');
    await expect(row, '候選頁朝市那一列不寫「沒排進」').not.toContainText('沒排進');

    // 回規劃頁按「改回來」：朝市放回去、還是那天的早餐
    await gotoPlan(page, BASE.TRIP_NAME);
    await key(dayBlock(page, D4), L.back).click();
    await settled(page);
    await expectDay(page, D4, D4_STOPS);
    await timeIs(page, D4, P.market, '09:10–10:10');
    await expect(mealTag(stopCard(page, D4, P.market.name_zh)), '「改回來」之後朝市又是 3/14 的早餐').toBeVisible();
    await gotoTab(page, T.tabs.pool);
    await expect(row, '「改回來」之後候選頁朝市那一列').toContainText('已排 3/14（日）');
  });

  test('「吃飯店早餐」與「改回來」都存進這支裝置：按了「吃飯店早餐」重新整理，那天還是不排早餐、那一站不在；按了「改回來」重新整理，那一站回來、那一行不見', async ({ page }) => {
    // 用 3/14 他勾的朝市驗，不用 3/11、3/12 引擎先挑的早餐：那兩天引擎每次重排會把「這天挑了哪一家早餐」記回旅程、順手存一次，
    // 動作自己忘了存也會被那一次存檔帶過去（重新整理看不出來）；3/14 的早餐是他勾的站，存不存完全看動作自己。
    await startWithPack(page);
    await expectDay(page, D4, D4_STOPS);
    const packed = await readDay(page, D4);

    await pressOnStop(page, D4, P.market.name_zh, L.hotel);
    await settled(page);
    await undoSays(page, '3/14（日） 的早餐改成在飯店吃，朝市 這天不去');
    await offNoteIs(page, D4, '早餐在飯店吃（朝市 這天不去）');
    await expect(stopCard(page, D4, P.market.name_zh), '按了之後朝市不在 3/14').toHaveCount(0);
    const off = await readDay(page, D4);

    await reloadOk(page);
    await expect(page.getByRole('heading', { level: 1, name: BASE.TRIP_NAME, exact: true }), '重新整理之後旅程還在').toBeVisible();
    await settled(page);
    await expect(stopCard(page, D4, P.market.name_zh), '按了「吃飯店早餐」重新整理：朝市還是不在 3/14').toHaveCount(0);
    await expect(offNote(page, D4), '按了「吃飯店早餐」重新整理：3/14 日期下面那一行還在').toHaveText(`早餐在飯店吃（朝市 這天不去）${L.back}`);
    await expectDay(page, D4, off);

    await key(dayBlock(page, D4), L.back).click();
    await settled(page);
    await expectDay(page, D4, packed);
    await noOffNote(page, D4);

    await reloadOk(page);
    await expect(page.getByRole('heading', { level: 1, name: BASE.TRIP_NAME, exact: true }), '再重新整理之後旅程還在').toBeVisible();
    await settled(page);
    await expect(stopCard(page, D4, P.market.name_zh), '按了「改回來」重新整理：朝市還在 3/14').toBeVisible();
    await expect(offNote(page, D4), '按了「改回來」重新整理：3/14 沒有「早餐在飯店吃」那一行').toHaveCount(0);
    await expectDay(page, D4, packed);
  });

  test('現場頁：下一站是早餐時鍵是「吃飯店早餐」「改天去」，沒有「略過這站」；按了那天不排早餐、頁上有復原列，可以復原', async ({ page }) => {
    await startWithPack(page);
    await gotoTab(page, T.tabs.now);
    const nextStop = (name) => page.getByRole('heading', { level: 2, name, exact: true });
    await expect(nextStop(P.bfA.name_zh), '現場頁的下一站是 3/11 的早餐店甲').toBeVisible();
    await expect(page.getByText(L.engineNoteNow, { exact: true }), '現場頁引擎先挑的那一句').toBeVisible();
    await expect(key(page, L.hotel), '現場頁的「吃飯店早餐」').toBeVisible();
    await expect(key(page, L.later), '現場頁的「改天去」').toBeVisible();
    await expect(key(page, L.skip), '下一站是早餐：沒有「略過這站」').toHaveCount(0);

    await key(page, L.later).click();
    await settled(page);
    await undoSays(page, '3/11（四） 不排早餐，早餐店甲 改天去');
    await expect(nextStop(P.museum.name_zh), '按了之後下一站變成博物館').toBeVisible();
    await expect(page.getByText('09:10 到，待 120 分', { exact: true }), '博物館幾點到').toBeVisible();
    await expect(key(page, L.hotel), '下一站不是早餐了：沒有「吃飯店早餐」').toHaveCount(0);

    await pressUndo(page);
    await expect(nextStop(P.bfA.name_zh), '復原之後下一站又是早餐店甲').toBeVisible();
    await expect(key(page, L.later), '復原之後「改天去」又在').toBeVisible();
    // 規劃頁同一趟：3/11 的早餐還在
    await gotoTab(page, T.tabs.plan);
    await expectDay(page, D1, D1_STOPS);
  });

  test('現場頁：旅程最後一天下一站是早餐時只有「吃飯店早餐」，沒有「改天去」；按了下一站換成後面那一站', async ({ page }) => {
    await startWithPack(page);
    await gotoTab(page, T.tabs.now);
    await page.getByLabel(L.pickDay).selectOption(D4);
    const nextStop = (name) => page.getByRole('heading', { level: 2, name, exact: true });
    await expect(nextStop(P.market.name_zh), '現場頁 3/14 的下一站是朝市').toBeVisible();
    await expect(key(page, L.hotel), '現場頁的「吃飯店早餐」').toBeVisible();
    await expect(key(page, L.later), '最後一天沒有「改天去」').toHaveCount(0);

    await key(page, L.hotel).click();
    await settled(page);
    await undoSays(page, '3/14（日） 的早餐改成在飯店吃，朝市 這天不去');
    await expect(nextStop(P.onsen.name_zh), '按了之後下一站變成溫泉').toBeVisible();
    await expect(key(page, L.hotel), '下一站不是早餐了：沒有「吃飯店早餐」').toHaveCount(0);
  });
});

test.describe('早餐（早餐的世界）', () => {
  test('早餐的換一家清單：最上面寫「早餐換一家」，每家寫多繞幾分與「可以當早餐：…」，合格的全列（八家，不受一般清單六家的限制）；沒有合格的店時照實寫', async ({ page }) => {
    await startBreakfastWorld(page);
    await expectDay(page, K2, K2_STOPS);
    const list = await openSwap(page, K2, Q.friday.name_zh);
    await expect(list.getByText(L.swapTitle, { exact: true }), '清單最上面「早餐換一家」').toBeVisible();
    const [far1, far2, far3, far4, far5, far6, far7] = BF.FAR;
    const listed = [[far1, 21], [far3, 24], [far2, 25], [far4, 28], [far6, 30], [Q.brunch, 30], [far5, 32], [far7, 36]];
    await expect(list.getByRole('button'), '清單上的家數（八家：超過一般清單的六家）').toHaveCount(listed.length);
    await expect(list.getByRole('button').getByRole('strong'), '清單上的店名，照先後').toHaveText(listed.map(([poi]) => poi.name_zh));
    for (const [poi, detour] of listed) {
      const option = swapOption(list, poi.name_zh);
      await expect(option, `${poi.name_zh} 那一列：多繞幾分`).toContainText(`· 多繞 ${detour} 分`);
      await expect(option, `${poi.name_zh} 那一列：簡介`).toContainText(`${poi.name_zh}的簡介`);
      await expect(option, `${poi.name_zh} 那一列：能當早餐的說明`).toContainText(poi === Q.brunch ? '可以當早餐：鬆餅與歐姆蛋，供應到 11:00' : `可以當早餐：${poi.name_zh}的早餐`);
    }
    // 6/3 的飯糰店：後面的咖啡廳一 10:45 就關，換哪一家都會害它排不進——清單是空的，那一句照餐別寫
    const empty = await openSwap(page, K1, Q.onigiri.name_zh);
    await expect(empty.getByText(L.swapTitle, { exact: true }), '空清單最上面也寫「早餐換一家」').toBeVisible();
    await expect(empty.getByText(L.swapEmpty, { exact: true }), '空清單那一句（照餐別寫）').toBeVisible();
    await expect(empty.getByRole('button'), '空清單沒有店').toHaveCount(0);
  });

  test('早餐換一家選了一家：它排成那天的第一站、就是那天的早餐，其餘各站先後不變，那天不釘住、別天不變；可以復原', async ({ page }) => {
    await startBreakfastWorld(page);
    const far1 = BF.FAR[0];
    await timeIs(page, K2, Q.friday, '09:22–09:52');
    const list = await openSwap(page, K2, Q.friday.name_zh);
    await chooseSwap(page, list, far1.name_zh);
    await undoSays(page, '已把 6/4（五） 的 週五早餐店 換成 遠處早餐店一；這天多 1 句提醒');
    await expectDay(page, K2, [far1.name_zh, ...K2_STOPS.slice(1)]);
    await timeIs(page, K2, far1, '09:13–09:43');
    await timeIs(page, K2, Q.bookstore, '10:02–11:02');
    // 換進來的那一家是他指定的早餐：早餐卡的鍵都在，沒有引擎先挑的那一句
    await expectBreakfastCard(stopCard(page, K2, far1.name_zh), '6/4 換進來的遠處早餐店一', { later: true, engine: false });
    await expect(dayBlock(page, K2).getByText(L.pinnedNote), '引擎排的早餐換一家：6/4 不釘住').toHaveCount(0);
    // 別天的早餐不跟著變
    await expectDay(page, K1, K1_STOPS);
    await expectDay(page, K3, K3_STOPS);

    await pressUndo(page);
    await expectDay(page, K2, K2_STOPS);
    await timeIs(page, K2, Q.friday, '09:22–09:52');
    await expectBreakfastCard(stopCard(page, K2, Q.friday.name_zh), '復原之後 6/4 的週五早餐店', { later: true, engine: true });
  });

  test('換一家換進來的店剛好能當早餐時不搶早餐卡：原本的早餐繼續是早餐，換進來的那一家是一般的站', async ({ page }) => {
    await startBreakfastWorld(page);
    await expectDay(page, K1, K1_STOPS);
    await timeIs(page, K1, Q.onigiri, '09:03–09:18');
    // 咖啡廳一（不是哪一餐）的換一家清單：同店型的早午餐咖啡——它標了能當早餐
    const list = await openSwap(page, K1, Q.cafe1.name_zh);
    await expect(list.getByRole('button').getByRole('strong'), '咖啡廳一的換一家清單上的店名').toHaveText(names(Q.brunch));
    await expect(swapOption(list, Q.brunch.name_zh), '早午餐咖啡那一列：多繞幾分').toContainText('· 多繞 3 分');
    await chooseSwap(page, list, Q.brunch.name_zh);
    await undoSays(page, '已把 6/3（四） 的 咖啡廳一 換成 早午餐咖啡');
    await expectDay(page, K1, [Q.onigiri.name_zh, Q.brunch.name_zh, ...K1_STOPS.slice(2)]);
    // 換進來的早午餐咖啡 09:32–10:17，比只待 15 分的飯糰店更靠近早餐時段；早餐卡還是飯糰店
    await timeIs(page, K1, Q.brunch, '09:32–10:17');
    await timeIs(page, K1, Q.onigiri, '09:03–09:18');
    await expectBreakfastCard(stopCard(page, K1, Q.onigiri.name_zh), '6/3 原本的早餐飯糰店', { later: true, engine: true });
    const swappedIn = stopCard(page, K1, Q.brunch.name_zh);
    await expect(mealTag(swappedIn), '換進來的早午餐咖啡沒有「早餐」小標').toHaveCount(0);
    await expect(key(swappedIn, T.remove), '換進來的早午餐咖啡是一般的站：有「不去了」').toBeVisible();
    await expect(key(swappedIn, L.hotel), '換進來的早午餐咖啡沒有「吃飯店早餐」').toHaveCount(0);
    await expect(key(swappedIn, L.later), '換進來的早午餐咖啡沒有「改天去」').toHaveCount(0);
  });

  test('吃飯店早餐只推薦一次：後面第一個排得進的日子有「或 X」，再後面的日子沒有', async ({ page }) => {
    await startBreakfastWorld(page);
    await pressOnStop(page, K1, Q.onigiri.name_zh, L.hotel);
    await settled(page);
    await undoSays(page, '6/3（四） 的早餐改成在飯店吃');
    await offNoteIs(page, K1, '早餐在飯店吃');
    await expectDay(page, K1, K1_STOPS.slice(1));
    await expect(offerKey(page, K2, Q.friday, Q.onigiri), '6/4 的早餐卡有「或 飯糰店」').toBeVisible();
    await expect(stopCard(page, K2, Q.friday.name_zh).getByText('（6/3 沒去的）多繞 4 分', { exact: true }), '6/4 那一行：哪一天沒去的、多繞幾分').toBeVisible();
    await expect(mealTag(stopCard(page, K3, Q.saturday.name_zh)), '6/5 的早餐卡還在（週六早餐店）').toBeVisible();
    await expect(offerKey(page, K3, Q.saturday, Q.onigiri), '6/5 的早餐卡沒有「或 飯糰店」（只推薦一次）').toHaveCount(0);
  });

  test('改天去：那天不排早餐，那一家在後面每個排得進的日子都列成「或 X」；選了一天之後別天不再列，原本那天寫改到哪一天去', async ({ page }) => {
    await startBreakfastWorld(page);
    await pressOnStop(page, K1, Q.onigiri.name_zh, L.later);
    await settled(page);
    await undoSays(page, '6/3（四） 不排早餐，飯糰店 改天去');
    await offNoteIs(page, K1, '早餐這天不排（飯糰店 改天去）');
    await expectDay(page, K1, K1_STOPS.slice(1));
    await timeIs(page, K1, Q.cafe1, '09:12–10:12');
    // 後面兩個有早餐的日子都列（6/6 飯糰店公休、不列）
    await expect(offerKey(page, K2, Q.friday, Q.onigiri), '6/4 的早餐卡有「或 飯糰店」').toBeVisible();
    await expect(stopCard(page, K2, Q.friday.name_zh).getByText('（6/3 沒去的）多繞 4 分', { exact: true }), '6/4 那一行：哪一天沒去的、多繞幾分').toBeVisible();
    await expect(offerKey(page, K3, Q.saturday, Q.onigiri), '6/5 的早餐卡也有「或 飯糰店」').toBeVisible();
    await expect(stopCard(page, K3, Q.saturday.name_zh).getByText('（6/3 沒去的）多繞 3 分', { exact: true }), '6/5 那一行：哪一天沒去的、多繞幾分').toBeVisible();
    await expect(key(dayBlock(page, K4), Q.onigiri.name_zh), '6/6（飯糰店公休）沒有「飯糰店」那顆鍵').toHaveCount(0);

    // 選 6/5：飯糰店變成 6/5 的早餐，其餘各站先後與時刻不變
    await offerKey(page, K3, Q.saturday, Q.onigiri).click();
    await settled(page);
    await undoSays(page, '已把 飯糰店 排成 6/5（六） 的早餐');
    await expectDay(page, K3, [Q.onigiri.name_zh, ...K3_STOPS.slice(1)]);
    await timeIs(page, K3, Q.onigiri, '09:30–09:45');
    await timeIs(page, K3, Q.shrine, '10:00–11:00');
    await expectBreakfastCard(stopCard(page, K3, Q.onigiri.name_zh), '6/5 換進來的飯糰店', { later: true, engine: false });
    await offNoteIs(page, K1, '早餐這天不排（飯糰店 改到 6/5（六） 去）');
    await expect(offerKey(page, K2, Q.friday, Q.onigiri), '選了 6/5 之後 6/4 不再列「或 飯糰店」').toHaveCount(0);
    await expectDay(page, K2, K2_STOPS);
  });

  test('沒排到早餐的日子：日期下面提示「今天沒排早餐」，旁邊一顆「吃飯店早餐」；按了提示收掉、改寫「早餐在飯店吃」，「改回來」提示又出現', async ({ page }) => {
    await startBreakfastWorld(page);
    await expectDay(page, K4, K4_STOPS);
    await timeIs(page, K4, Q.onsen, '10:30–12:00');
    const hint = noBreakfastHint(page, K4);
    await expect(hint, '6/6 的提示「今天沒排早餐」').toBeVisible();
    await expect(key(hint, L.hotel), '提示旁邊的「吃飯店早餐」').toBeVisible();
    await expect(mealTag(dayBlock(page, K4)), '6/6 沒有早餐卡').toHaveCount(0);
    // 對照：排到早餐的日子沒有這一條
    await expect(noBreakfastHint(page, K3), '6/5 排到早餐了：沒有「今天沒排早餐」').toHaveCount(0);

    await key(hint, L.hotel).click();
    await settled(page);
    await undoSays(page, '6/6（日） 的早餐改成在飯店吃');
    await expect(noBreakfastHint(page, K4), '按了之後 6/6 的提示收掉').toHaveCount(0);
    await offNoteIs(page, K4, '早餐在飯店吃');
    await expectDay(page, K4, K4_STOPS);

    await key(dayBlock(page, K4), L.back).click();
    await settled(page);
    await expect(noBreakfastHint(page, K4), '「改回來」之後 6/6 的提示又出現').toBeVisible();
    await noOffNote(page, K4);
  });

  test('沒有早餐站的日子上的推薦：日期下面「6/5 沒去的 X 這天早上可以去」＋「排進這天」，按了排成那天的第一站、其餘各站不變；可以復原', async ({ page }) => {
    await startBreakfastWorld(page);
    const far1 = BF.FAR[0];
    // 先把 6/5 的早餐換成遠處早餐店一（引擎不會自己排它），再說這天吃飯店早餐：它就是「沒去到的那一家」
    const list = await openSwap(page, K3, Q.saturday.name_zh);
    await chooseSwap(page, list, far1.name_zh);
    await timeIs(page, K3, far1, '09:13–09:43');
    await pressOnStop(page, K3, far1.name_zh, L.hotel);
    await settled(page);
    await undoSays(page, '6/5（六） 的早餐改成在飯店吃，遠處早餐店一 這天不去');
    await offNoteIs(page, K3, '早餐在飯店吃（遠處早餐店一 這天不去）');

    // 6/6 沒有早餐站：推薦寫在日期下面，附那一家能當早餐的說明與簡介
    const offer = dayBlock(page, K4).getByText(/^6\/5 沒去的 遠處早餐店一 這天早上可以去/);
    await expect(offer, '6/6 日期下面那一行推薦').toBeVisible();
    await expect(offer, '推薦那一行：能當早餐的說明').toContainText('可以當早餐：遠處早餐店一的早餐');
    await expect(offer, '推薦那一行：簡介').toContainText('遠處早餐店一的簡介');
    await expect(key(offer, L.take), '推薦那一行的「排進這天」').toBeVisible();
    await expect(noBreakfastHint(page, K4), '還沒按「排進這天」：6/6 還是沒排早餐').toBeVisible();
    await expectDay(page, K4, K4_STOPS);

    await key(offer, L.take).click();
    await settled(page);
    await undoSays(page, '已把 遠處早餐店一 排成 6/6（日） 的早餐');
    await expectDay(page, K4, [far1.name_zh, ...K4_STOPS]);
    await timeIs(page, K4, far1, '09:30–10:00');
    await timeIs(page, K4, Q.onsen, '10:30–12:00');
    await expectBreakfastCard(stopCard(page, K4, far1.name_zh), '6/6（最後一天）排進來的遠處早餐店一', { later: false, engine: false });
    await expect(noBreakfastHint(page, K4), '排進來之後 6/6 沒有「今天沒排早餐」').toHaveCount(0);
    await expect(offer, '排進來之後那一行推薦收掉').toHaveCount(0);
    await offNoteIs(page, K3, '早餐在飯店吃（遠處早餐店一 改到 6/6（日） 去）');

    await pressUndo(page);
    await expectDay(page, K4, K4_STOPS);
    await expect(offer, '復原之後 6/6 那一行推薦又在').toBeVisible();
    await expect(noBreakfastHint(page, K4), '復原之後 6/6 又是沒排早餐').toBeVisible();
  });

  test('他指定的早餐按「改天去」：復原列與日期下面寫出店名，候選頁寫「不排早餐，改天去」，後面沒有早餐站的日子出現推薦', async ({ page }) => {
    await startBreakfastWorld(page);
    const far1 = BF.FAR[0];
    const list = await openSwap(page, K3, Q.saturday.name_zh);
    await chooseSwap(page, list, far1.name_zh);
    await expectBreakfastCard(stopCard(page, K3, far1.name_zh), '6/5 換進來的遠處早餐店一', { later: true, engine: false });

    await pressOnStop(page, K3, far1.name_zh, L.later);
    await settled(page);
    await undoSays(page, '6/5（六） 不排早餐，遠處早餐店一 改天去');
    await offNoteIs(page, K3, '早餐這天不排（遠處早餐店一 改天去）');
    await expectDay(page, K3, K3_STOPS.slice(1));
    await expect(dayBlock(page, K4).getByText(/^6\/5 沒去的 遠處早餐店一 這天早上可以去/), '6/6 日期下面那一行推薦').toBeVisible();

    await gotoTab(page, T.tabs.pool);
    const row = page.getByRole('listitem').filter({ has: page.getByText(far1.name_zh, { exact: true }) });
    await expect(row, '候選頁遠處早餐店一那一列').toContainText('6/5（六） 不排早餐，改天去');
    await expect(row, '候選頁遠處早餐店一那一列不寫「沒排進」').not.toContainText('沒排進');
  });

  test('「改天去」與「排進這天」都存進這支裝置：按了「改天去」重新整理，那天還是不排早餐；在後面的日子按「排進這天」重新整理，那一家還是那天的早餐', async ({ page }) => {
    // 用他指定的早餐（換一家換進來的遠處早餐店一）與沒有早餐站的 6/6 驗：這兩處引擎沒有自己挑早餐——引擎挑的早餐每次重排會記回旅程、順手存一次，
    // 動作自己忘了存也會被帶過去（基本世界那一條「吃飯店早餐與改回來都存進這支裝置」同一個理由）。
    const title = page.getByRole('heading', { level: 1, name: BF.TRIP_NAME, exact: true });
    await startBreakfastWorld(page);
    const far1 = BF.FAR[0];
    await chooseSwap(page, await openSwap(page, K3, Q.saturday.name_zh), far1.name_zh);
    await timeIs(page, K3, far1, '09:13–09:43');

    await pressOnStop(page, K3, far1.name_zh, L.later);
    await settled(page);
    await undoSays(page, '6/5（六） 不排早餐，遠處早餐店一 改天去');
    await offNoteIs(page, K3, '早餐這天不排（遠處早餐店一 改天去）');
    await expect(stopCard(page, K3, far1.name_zh), '按了「改天去」之後遠處早餐店一不在 6/5').toHaveCount(0);
    const off = await readDay(page, K3);

    await reloadOk(page);
    await expect(title, '重新整理之後旅程還在').toBeVisible();
    await settled(page);
    await expect(stopCard(page, K3, far1.name_zh), '按了「改天去」重新整理：遠處早餐店一還是不在 6/5').toHaveCount(0);
    await expect(offNote(page, K3), '按了「改天去」重新整理：6/5 日期下面那一行還在').toHaveText(`早餐這天不排（遠處早餐店一 改天去）${L.back}`);
    await expectDay(page, K3, off);

    // 6/6 沒有早餐站：日期下面那一行推薦，按「排進這天」
    const offer = dayBlock(page, K4).getByText(/^6\/5 沒去的 遠處早餐店一 這天早上可以去/);
    await expect(key(offer, L.take), '6/6 那一行推薦的「排進這天」').toBeVisible();
    await key(offer, L.take).click();
    await settled(page);
    await undoSays(page, '已把 遠處早餐店一 排成 6/6（日） 的早餐');
    await expectDay(page, K4, [far1.name_zh, ...K4_STOPS]);
    const taken = await readDay(page, K4);

    await reloadOk(page);
    await expect(title, '再重新整理之後旅程還在').toBeVisible();
    await settled(page);
    await expect(mealTag(stopCard(page, K4, far1.name_zh)), '按了「排進這天」重新整理：遠處早餐店一還是 6/6 的早餐').toBeVisible();
    await expectDay(page, K4, taken);
    await offNoteIs(page, K3, '早餐這天不排（遠處早餐店一 改到 6/6（日） 去）');
  });
});

test.describe('早餐（含早餐四日：住宿含早餐、主行程是早餐）', () => {
  test('主行程剛好是那天的早餐：卡上有「早餐」小標與「換一家」「地圖」，沒有「改天去」「吃飯店早餐」「不去了」；換一家走一般的清單', async ({ page }) => {
    await startWithPack(page, 'breakfast-hotel', HOTEL.TRIP_NAME);
    const day = HOTEL.ANCHOR_DAY;
    const market = HOTEL.MARKET;
    await expect(dayBlock(page, day).getByText(`主行程：${market.name_zh}`, { exact: true }), '6/5 的主行程是朝市').toBeVisible();
    await expectDay(page, day, [market.name_zh, ...K3_STOPS.slice(1)]);
    await timeIs(page, day, market, '09:05–10:05');
    const card = stopCard(page, day, market.name_zh);
    await expect(mealTag(card), '主行程朝市：「早餐」小標').toBeVisible();
    await expect(key(card, T.swap), '主行程朝市：「換一家」').toBeVisible();
    await expect(card.getByRole('link', { name: L.map, exact: true }), '主行程朝市：「地圖」').toBeVisible();
    await expect(key(card, L.hotel), '主行程當早餐：沒有「吃飯店早餐」').toHaveCount(0);
    await expect(key(card, L.later), '主行程當早餐：沒有「改天去」').toHaveCount(0);
    await expect(key(card, T.remove), '主行程：沒有「不去了」').toHaveCount(0);
    // 對照：同一趟 6/3 引擎挑的早餐卡有那兩顆
    await expectBreakfastCard(stopCard(page, K1, Q.onigiri.name_zh), '6/3 的飯糰店', { later: true, engine: true });

    // 換一家：最上面照樣寫「早餐換一家」，但走的是一般的清單（順路 10 分以內、能當早餐的店）——只有就在神社前面的神社前茶屋。
    // （早餐自己的清單是從住宿算遠近、把候選排成第一站試排；主行程不能被那樣換掉，走那一條的話這份清單會是空的）
    const teahouse = HOTEL.TEAHOUSE;
    const list = await openSwap(page, day, market.name_zh);
    await expect(list.getByText(L.swapTitle, { exact: true }), '主行程朝市的換一家清單最上面「早餐換一家」').toBeVisible();
    await expect(list.getByRole('button').getByRole('strong'), '主行程朝市的換一家清單上的店名（一般的清單：順路的神社前茶屋）').toHaveText(names(teahouse));
    await expect(swapOption(list, teahouse.name_zh), '神社前茶屋那一列：多繞幾分').toContainText('· 多繞 2 分');
    await expect(swapOption(list, teahouse.name_zh), '神社前茶屋那一列：能當早餐的說明').toContainText('可以當早餐：粥與烤飯糰，供應到 10:30');
  });

  test('打包檔裡先寫好吃飯店早餐的日子：一開始就不排早餐、寫「早餐在飯店吃」，沒有「今天沒排早餐」；按「改回來」才由引擎挑早餐', async ({ page }) => {
    await startWithPack(page, 'breakfast-hotel', HOTEL.TRIP_NAME);
    const day = HOTEL.HOTEL_DAY;
    // 6/4 含早餐：第一站就是書店，沒有早餐卡、沒有提示
    await expectDay(page, day, K2_STOPS.slice(1));
    await timeIs(page, day, Q.bookstore, '10:00–11:00');
    await offNoteIs(page, day, '早餐在飯店吃');
    await expect(mealTag(dayBlock(page, day)), '6/4 沒有早餐卡').toHaveCount(0);
    await expect(noBreakfastHint(page, day), '6/4 他說了在飯店吃：沒有「今天沒排早餐」').toHaveCount(0);
    // 對照：別天照常排早餐
    await expectBreakfastCard(stopCard(page, K1, Q.onigiri.name_zh), '6/3 的飯糰店', { later: true, engine: true });
    await noOffNote(page, K1);

    await key(dayBlock(page, day), L.back).click();
    await settled(page);
    await expectDay(page, day, K2_STOPS);
    await timeIs(page, day, Q.friday, '09:22–09:52');
    await timeIs(page, day, Q.bookstore, '10:00–11:00');
    await expectBreakfastCard(stopCard(page, day, Q.friday.name_zh), '「改回來」之後 6/4 的週五早餐店', { later: true, engine: true });
    await noOffNote(page, day);
    await expect(undoBar(page), '「改回來」沒有復原列').toHaveCount(0);
  });
});
