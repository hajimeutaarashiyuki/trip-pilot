// 候選頁（底部的「候選」）：這個城市所有的候選，照店型分組，每一家寫排在哪一天。
//   分組與每組幾家、已排在哪一天／沒排進、引擎自己排進來的站不算他排的、品項小標、
//   「順延中」（排到別天但別天也排不進）、早餐那一站按「吃飯店早餐」「改天去」而拿掉的勾選站寫實情。
// 每一條：開頁回 2xx（openApp）、用角色與文字斷言看得到、操作之後斷言結果、主控台錯誤 0 筆（fixtures.mjs 自動查）。
// 店與每天勾了什麼從基本世界來（e2e/world/base.world.mjs）；排在哪一天是 App 現在排出來的（node e2e/world/_dump.mjs base）。
import { test, expect } from './fixtures.mjs';
import { startWithPack, gotoTab, gotoPlan, settled, undoBar, pressOnStop, pressUndo, openDropped, openSwap, chooseSwap, stopCard, T, BASE } from './helpers.mjs';

const { P, D1, D4 } = BASE;
const n = (p) => p.name_zh;

// === 需修改 ===
/** 畫面上的字（src/ui/text.js「候選」那一段與店型的名字）。 */
const L = {
  title: '候選',
  planned: (day) => `已排 ${day}`,
  notPlanned: '沒排進',
  deferred: '順延中：別天排得進再排',
  hotel: (day) => `${day} 早餐在飯店吃，這天不去`,
  later: (day) => `${day} 不排早餐，改天去`,
  hotelKey: '吃飯店早餐',
  laterKey: '改天去',
};
/** 店型鍵 → 畫面上的名字（基本世界用到的那幾種）。 */
const CATEGORY = { food: '吃的', cafe: '咖啡廳', museum: '博物館', store: '店', vintage: '古著店', garden: '庭園', bar: '酒吧', temple: '寺院', record: '唱片行', bookstore: '書店', drugstore: '藥妝', street: '街區', shrine: '神社', market: '市場', onsen: '溫泉' };
// === 需修改（以上）===

/** 基本世界的店照店型分組（照世界檔裡的先後，候選頁也是這個先後）：[[店型鍵, [店…]], …]。 */
const GROUPS = (() => {
  const map = new Map();
  for (const p of Object.values(P)) map.set(p.category, [...(map.get(p.category) ?? []), p]);
  return [...map];
})();
const heading = (cat) => `${CATEGORY[cat]}（${GROUPS.find(([c]) => c === cat)[1].length}）`;

/** 某一種店型那一組（標題「咖啡廳（8）」＋下面的清單）：一個沒有名稱的 section，用它的標題認。 */
const group = (page, cat) => page.getByRole('main').locator('section').filter({ has: page.getByRole('heading', { level: 2, name: heading(cat), exact: true }) });
/** 某一家店那一列。 */
const row = (page, name) => page.getByRole('main').getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) });
/** 一列完整的字：店名、全形空白、狀態（有品項的店前面多品項）。 */
const line = (p, status) => `${p.item ?? ''}${n(p)}　${status}`;

test('候選頁：照店型分組、每組寫幾家；每一家寫已排在哪一天，沒排的寫「沒排進」；引擎自己排進來的站不算他排的；規劃頁改了這裡跟著變', async ({ page }) => {
  await startWithPack(page);
  await gotoTab(page, T.tabs.pool);
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1, name: L.title, exact: true }), '候選頁的標題').toBeVisible();
  // 每一組的標題：店型＋幾家，照世界檔裡第一次出現的先後
  await expect(main.getByRole('heading', { level: 2 }), '店型分組').toHaveText(GROUPS.map(([cat]) => heading(cat)));
  expect(GROUPS.map(([cat]) => heading(cat)).slice(0, 3), '前三組（對一下世界檔沒被改掉）').toEqual(['吃的（14）', '咖啡廳（8）', '博物館（1）']);

  // 酒吧那一組：兩家排在不同天、一家沒人勾
  await expect(group(page, 'bar').getByRole('listitem'), '酒吧那一組').toHaveText([
    line(P.barA, L.planned('3/11（四）')), line(P.izakaya, L.notPlanned), line(P.barB, L.planned('3/12（五）')),
  ]);
  // 咖啡廳那一組：八家照世界檔的先後；咖啡廳辛是他勾了但第四天排不進的，寫「沒排進」
  await expect(group(page, 'cafe').getByRole('listitem'), '咖啡廳那一組').toHaveText([
    line(P.bfCafe, L.notPlanned), line(P.cafeA, L.planned('3/11（四）')), line(P.cafeB, L.planned('3/12（五）')), line(P.cafeC, L.planned('3/12（五）')),
    line(P.cafeE, L.planned('3/13（六）')), line(P.cafeF, L.planned('3/14（日）')), line(P.cafeG, L.planned('3/14（日）')), line(P.cafeH, L.notPlanned),
  ]);
  // 引擎自己排進來的站（第一天的早餐店甲、順路小店；第二天的早餐店乙）不算他排的
  for (const p of [P.bfA, P.onway, P.bfB]) await expect(row(page, n(p)), `${n(p)}（引擎排的）那一列`).toContainText(L.notPlanned);
  // 他勾的朝市排在第四天
  await expect(row(page, n(P.market)), '他勾的朝市').toContainText(L.planned('3/14（日）'));

  // 規劃頁按「不去了」，這裡那一家變回「沒排進」；按「復原」又是已排
  await expect(row(page, n(P.garden)), '庭園一開始').toContainText(L.planned('3/11（四）'));
  await gotoPlan(page, BASE.TRIP_NAME);
  await pressOnStop(page, D1, n(P.garden), T.remove);
  await settled(page);
  await gotoTab(page, T.tabs.pool);
  await expect(row(page, n(P.garden)), '規劃頁按了不去了之後，庭園那一列').toContainText(L.notPlanned);
  await gotoPlan(page, BASE.TRIP_NAME);
  await pressUndo(page);
  await gotoTab(page, T.tabs.pool);
  await expect(row(page, n(P.garden)), '規劃頁按了復原之後，庭園那一列').toContainText(L.planned('3/11（四）'));
});

test('候選頁的品項小標：為了買某樣東西才去的店，店名前面寫那樣東西（香水、咖啡豆）；一般的店沒有', async ({ page }) => {
  await startWithPack(page);
  await gotoTab(page, T.tabs.pool);
  await expect(row(page, n(P.drugA)).getByText('香水', { exact: true }), '藥妝甲那一列前面的品項小標「香水」').toBeVisible();
  await expect(row(page, n(P.drugB)).getByText('香水', { exact: true }), '藥妝乙（同一樣東西的第二家）那一列前面的品項小標「香水」').toBeVisible();
  await expect(row(page, n(P.bean)).getByText('咖啡豆', { exact: true }), '豆子店那一列前面的品項小標「咖啡豆」').toBeVisible();
  // 整頁帶品項的就這三家
  await expect(page.getByRole('main').getByText(/^(香水|咖啡豆)$/), '帶品項小標的店').toHaveCount(3);
  await expect(group(page, 'store').getByRole('listitem'), '店那一組：只有豆子店前面有品項').toHaveText([
    line(P.small, L.notPlanned), line(P.big, L.notPlanned), line(P.onway, L.notPlanned), line(P.bigB, L.notPlanned), line(P.bean, L.planned('3/13（六）')),
  ]);
});

test('排不進的站按「排到別天」而別天也排不進：候選頁那一家寫「順延中：別天排得進再排」', async ({ page }) => {
  await startWithPack(page);
  const dropped = await openDropped(page, D4);
  await dropped.getByRole('listitem').filter({ has: page.getByText(n(P.cafeH), { exact: true }) }).getByRole('button', { name: T.defer, exact: true }).click();
  await settled(page);
  await expect(undoBar(page), '按了「排到別天」的復原列').toContainText(`${n(P.cafeH)} 先留在候選池（別天排不進）`);

  await gotoTab(page, T.tabs.pool);
  await expect(row(page, n(P.cafeH)), '咖啡廳辛那一列').toHaveText(line(P.cafeH, L.deferred));
  // 別的店不受影響
  await expect(row(page, n(P.cafeG)), '咖啡廳庚照舊').toHaveText(line(P.cafeG, L.planned('3/14（日）')));
  await expect(row(page, n(P.bfCafe)), '沒人勾的店還是「沒排進」').toHaveText(line(P.bfCafe, L.notPlanned));
});

test('早餐那一站按「吃飯店早餐」「改天去」而拿掉的勾選站：候選頁寫實情（哪一天早餐在飯店吃／不排早餐改天去），不寫「沒排進」', async ({ page }) => {
  await startWithPack(page);
  // 第四天的朝市是他勾的站、落在早餐時段：按「吃飯店早餐」
  await pressOnStop(page, D4, n(P.market), L.hotelKey);
  await settled(page);
  await expect(stopCard(page, D4, n(P.market)), '朝市從第四天拿掉了').toHaveCount(0);
  // 第一天的早餐換成早餐店丙（換了就變成他勾的），再按「改天去」
  const list = await openSwap(page, D1, n(P.bfA));
  await chooseSwap(page, list, n(P.bfC));
  await pressOnStop(page, D1, n(P.bfC), L.laterKey);
  await settled(page);
  await expect(undoBar(page), '按了「改天去」的復原列').toContainText(`3/11（四） 不排早餐，${n(P.bfC)} 改天去`);

  await gotoTab(page, T.tabs.pool);
  await expect(row(page, n(P.market)), '朝市那一列（第四天按了吃飯店早餐）').toHaveText(line(P.market, L.hotel('3/14（日）')));
  await expect(row(page, n(P.bfC)), '早餐店丙那一列（第一天按了改天去）').toHaveText(line(P.bfC, L.later('3/11（四）')));
  // 引擎先挑、沒被他換過的早餐店不算他勾的，照舊寫「沒排進」
  await expect(row(page, n(P.bfB)), '早餐店乙（引擎先挑的，沒被換過）').toHaveText(line(P.bfB, L.notPlanned));
});
