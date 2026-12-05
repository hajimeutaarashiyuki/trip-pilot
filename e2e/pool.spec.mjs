// 候選頁（底部的「候選」）：這個城市所有的候選，照店型分組，每一家寫排在哪一天。
//   分組與每組幾家、已排在哪一天／沒排進、引擎自己排進來的站不算他排的、品項小標、
//   「順延中」（排到別天但別天也排不進）、早餐那一站按「吃飯店早餐」「改天去」而拿掉的勾選站寫實情；
//   每一組預設收合、點了展開再點收起、收合的那一列寫已排幾家、展開後排進行程的排最前面、展開了哪幾組換頁回來還在、換成另一趟旅程全部收合、
//   每一列的狀態不從中間斷開、從捲到下面的規劃頁或設定頁切過來時從頂端開始看（11-29 與 12-05，原話 #214 與主控的裁決；最後七條）。
// 每一條：開頁回 2xx（openApp）、用角色與文字斷言看得到、操作之後斷言結果、主控台錯誤 0 筆（fixtures.mjs 自動查）。
// 店與每天勾了什麼從基本世界來（e2e/world/base.world.mjs）；排在哪一天是 App 現在排出來的（node e2e/world/_dump.mjs base）。
// 最後七條裡有三條從候選頁自己的世界開始（e2e/world/pool.world.mjs：打包檔的先後故意跟行程反過來、同一家店勾在兩天、有一種店型一家都沒勾、兩家店名很長的店）；換旅程那一條拿它當「另一趟旅程」。
import { test, expect, reloadOk } from './fixtures.mjs';
import { startWithPack, loadPack, gotoTab, gotoPlan, settled, undoBar, pressOnStop, pressUndo, openDropped, openSwap, chooseSwap, stopCard, stopNames, poolGroup, openPoolGroup, poolRow, poolStatus, dateLabel, T, BASE } from './helpers.mjs';
import * as POOL from './world/pool.world.mjs';

const { P, D1, D4 } = BASE;
const W = POOL.P;
const n = (p) => p.name_zh;

// === 需修改 ===
/** 畫面上的字（src/ui/text.js「候選」那一段與店型的名字）。 */
const L = {
  title: '候選',
  planned: (day) => `已排 ${day}`,
  plannedCount: (count) => `已排 ${count}`,
  notPlanned: '沒排進',
  deferred: '順延中：別天排得進再排',
  hotel: (day) => `${day} 早餐在飯店吃，這天不去`,
  later: (day) => `${day} 不排早餐，改天去`,
  hotelKey: '吃飯店早餐',
  laterKey: '改天去',
};
/** 店型鍵 → 畫面上的名字（基本世界與候選頁的世界用到的那幾種）。 */
const CATEGORY = { food: '吃的', cafe: '咖啡廳', museum: '博物館', store: '店', vintage: '古著店', garden: '庭園', bar: '酒吧', temple: '寺院', record: '唱片行', bookstore: '書店', drugstore: '藥妝', street: '街區', shrine: '神社', market: '市場', onsen: '溫泉' };
// === 需修改（以上）===

/** 一個世界的店照店型分組（照世界檔裡的先後，候選頁各組也是這個先後）：[[店型鍵, [店…]], …]。 */
const groupsOf = (stores) => {
  const map = new Map();
  for (const p of Object.values(stores)) map.set(p.category, [...(map.get(p.category) ?? []), p]);
  return [...map];
};
/** 基本世界、候選頁自己的世界（e2e/world/pool.world.mjs）各自的分組。 */
const GROUPS = groupsOf(P);
const W_GROUPS = groupsOf(W);
/** 某一種店型有幾家、各叫什麼（照世界檔裡的先後）、那一組的標題「咖啡廳（8）」。 */
const sizeOf = (groups, cat) => groups.find(([c]) => c === cat)[1].length;
const namesOf = (groups, cat) => groups.find(([c]) => c === cat)[1].map(n);
const titleOf = (groups, cat) => `${CATEGORY[cat]}（${sizeOf(groups, cat)}）`;
const heading = (cat) => titleOf(GROUPS, cat);
/** 收合的那一列完整的字：標題、全形空白、已排幾家；一家都沒排的只有標題。 */
const lineOf = (groups, cat, planned) => (planned ? `${titleOf(groups, cat)}　${L.plannedCount(planned)}` : titleOf(groups, cat));
/** 某一組收合的那一列（標題＋已排幾家，整列可以按）。它是原生的 summary，Playwright 沒有給它角色，用標籤名找：那一組（details）裡只有這一個。 */
const groupLine = (page, title) => poolGroup(page, title).locator('summary');
/**
 * 某一組收合列上「已排 N」那一段（一家都沒排的組沒有這一段）。它是一個沒有角色的 span：先用角色找到那一組，裡面用字找——
 * 結尾是數字的只有收合列這一段（每一家那一列的「已排 3/11（四）」結尾是括號）。toHaveText 只比字，看不看得到要另外斷言。
 */
const groupCount = (page, title) => poolGroup(page, title).getByText(/已排 \d+$/);

/**
 * 規劃頁上每一天排著的站，照日期、照畫面的先後：[{ date, name, picked }]。picked＝是不是他那天勾的（世界檔的 PICKS）；不是的就是引擎自己排進來的。
 * 候選頁的「已排」與展開後的先後都拿這一份對，不把引擎排出來的結果抄進測試。叫的時候人要在規劃頁、沒有在重排。
 */
async function shownStops(page, world) {
  const out = [];
  for (const date of Object.keys(world.PICKS).sort()) {
    const picked = new Set(world.PICKS[date].map(n));
    for (const name of await stopNames(page, date)) out.push({ date, name, picked: picked.has(name) });
  }
  expect(out.length, '規劃頁上讀得到排著的站').toBeGreaterThan(0);
  return out;
}
/** 一組展開之後該有的先後：他勾的、排著的照 shown 的先後（同一家排在兩天取最早那一次），其餘照 names（打包檔）的先後接在後面。 */
function orderOf(names, shown) {
  const planned = shown.filter((x) => x.picked && names.includes(x.name)).map((x) => x.name).filter((name, i, all) => all.indexOf(name) === i);
  return [...planned, ...names.filter((name) => !planned.includes(name))];
}

/** 一列完整的字：店名、全形空白、狀態（有品項的店前面多品項）。那一列怎麼找：helpers.mjs 的 poolRow（先把它那一組展開）；整組的列：openPoolGroup。 */
const line = (p, status) => `${p.item ?? ''}${n(p)}　${status}`;
/**
 * 一組展開之後每一列完整的字。先後不手抄：照 orderOf 從規劃頁現在排的樣子推（shown；已排的在前、其餘照打包檔的先後）；
 * 每一家的狀態照 planned 寫的（[[店, 狀態]…]），沒列到的就是「沒排進」。
 */
const rowsOf = (groups, cat, shown, planned) => {
  const shops = groups.find(([c]) => c === cat)[1];
  const status = new Map(planned.map(([p, text]) => [n(p), text]));
  return orderOf(shops.map(n), shown).map((name) => line(shops.find((p) => n(p) === name), status.get(name) ?? L.notPlanned));
};
/** 量一個元素在畫面上的位置與大小（量不到就紅在這裡）。 */
async function boxOf(locator, what) {
  const box = await locator.boundingBox();
  expect(box, `${what}量得到位置`).toBeTruthy();
  return box;
}

test('候選頁：照店型分組、每組寫幾家；每一家寫已排在哪一天，沒排的寫「沒排進」；引擎自己排進來的站不算他排的；規劃頁改了這裡跟著變', async ({ page }) => {
  await startWithPack(page);
  const shown = await shownStops(page, BASE);   // 規劃頁現在排成什麼樣：下面兩組展開後的先後拿它推（rowsOf），不把引擎排出來的先後抄進來
  await gotoTab(page, T.tabs.pool);
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1, name: L.title, exact: true }), '候選頁的標題').toBeVisible();
  // 每一組的標題：店型＋幾家，照世界檔裡第一次出現的先後
  await expect(main.getByRole('heading', { level: 2 }), '店型分組').toHaveText(GROUPS.map(([cat]) => heading(cat)));
  expect(GROUPS.map(([cat]) => heading(cat)).slice(0, 3), '前三組（對一下世界檔沒被改掉）').toEqual(['吃的（14）', '咖啡廳（8）', '博物館（1）']);

  // 每一組預設是收合的（原話 #214）：要看裡面的列先展開那一組。展開後已排的在前、沒排的在後（先後怎麼排另有一條驗）
  // 酒吧那一組：兩家排在不同天、一家沒人勾（居酒屋）
  await expect((await openPoolGroup(page, heading('bar'))).getByRole('listitem'), '酒吧那一組').toHaveText(rowsOf(GROUPS, 'bar', shown, [
    [P.barA, L.planned('3/11（四）')], [P.barB, L.planned('3/12（五）')],
  ]));
  // 咖啡廳那一組八家：已排的六家，其餘兩家是沒人勾的晨間喫茶、他勾了但第四天排不進的咖啡廳辛（都寫「沒排進」）
  await expect((await openPoolGroup(page, heading('cafe'))).getByRole('listitem'), '咖啡廳那一組').toHaveText(rowsOf(GROUPS, 'cafe', shown, [
    [P.cafeA, L.planned('3/11（四）')], [P.cafeB, L.planned('3/12（五）')], [P.cafeC, L.planned('3/12（五）')],
    [P.cafeE, L.planned('3/13（六）')], [P.cafeF, L.planned('3/14（日）')], [P.cafeG, L.planned('3/14（日）')],
  ]));
  // 引擎自己排進來的站（第一天的早餐店甲、順路小店；第二天的早餐店乙）不算他排的
  for (const p of [P.bfA, P.onway, P.bfB]) await expect(await poolRow(page, n(p)), `${n(p)}（引擎排的）那一列`).toContainText(L.notPlanned);
  // 他勾的朝市排在第四天
  await expect(await poolRow(page, n(P.market)), '他勾的朝市').toContainText(L.planned('3/14（日）'));

  // 規劃頁按「不去了」，這裡那一家變回「沒排進」；按「復原」又是已排
  await expect(await poolRow(page, n(P.garden)), '庭園一開始').toContainText(L.planned('3/11（四）'));
  await gotoPlan(page, BASE.TRIP_NAME);
  await pressOnStop(page, D1, n(P.garden), T.remove);
  await settled(page);
  await gotoTab(page, T.tabs.pool);
  await expect(await poolRow(page, n(P.garden)), '規劃頁按了不去了之後，庭園那一列').toContainText(L.notPlanned);
  await gotoPlan(page, BASE.TRIP_NAME);
  await pressUndo(page);
  await gotoTab(page, T.tabs.pool);
  await expect(await poolRow(page, n(P.garden)), '規劃頁按了復原之後，庭園那一列').toContainText(L.planned('3/11（四）'));
});

test('候選頁的品項小標：為了買某樣東西才去的店，店名前面寫那樣東西（香水、咖啡豆）；一般的店沒有', async ({ page }) => {
  await startWithPack(page);
  const shown = await shownStops(page, BASE);   // 店那一組展開後的先後拿它推（rowsOf）
  await gotoTab(page, T.tabs.pool);
  await expect((await poolRow(page, n(P.drugA))).getByText('香水', { exact: true }), '藥妝甲那一列前面的品項小標「香水」').toBeVisible();
  await expect((await poolRow(page, n(P.drugB))).getByText('香水', { exact: true }), '藥妝乙（同一樣東西的第二家）那一列前面的品項小標「香水」').toBeVisible();
  await expect((await poolRow(page, n(P.bean))).getByText('咖啡豆', { exact: true }), '豆子店那一列前面的品項小標「咖啡豆」').toBeVisible();
  // 整頁帶品項的就這三家（收合的那幾組裡的也算：字在頁面裡）
  await expect(page.getByRole('main').getByText(/^(香水|咖啡豆)$/), '帶品項小標的店').toHaveCount(3);
  // 店那一組五家：只有豆子店前面有品項（line 會把品項接在店名前面）；它是這一組唯一他勾了、排進行程的
  await expect((await openPoolGroup(page, heading('store'))).getByRole('listitem'), '店那一組：只有豆子店前面有品項').toHaveText(rowsOf(GROUPS, 'store', shown, [
    [P.bean, L.planned('3/13（六）')],
  ]));
});

test('排不進的站按「排到別天」而別天也排不進：候選頁那一家寫「順延中：別天排得進再排」', async ({ page }) => {
  await startWithPack(page);
  const dropped = await openDropped(page, D4);
  await dropped.getByRole('listitem').filter({ has: page.getByText(n(P.cafeH), { exact: true }) }).getByRole('button', { name: T.defer, exact: true }).click();
  await settled(page);
  await expect(undoBar(page), '按了「排到別天」的復原列').toContainText(`${n(P.cafeH)} 先留在候選池（別天排不進）`);

  await gotoTab(page, T.tabs.pool);
  await expect(await poolRow(page, n(P.cafeH)), '咖啡廳辛那一列').toHaveText(line(P.cafeH, L.deferred));
  // 別的店不受影響
  await expect(await poolRow(page, n(P.cafeG)), '咖啡廳庚照舊').toHaveText(line(P.cafeG, L.planned('3/14（日）')));
  await expect(await poolRow(page, n(P.bfCafe)), '沒人勾的店還是「沒排進」').toHaveText(line(P.bfCafe, L.notPlanned));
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
  await expect(await poolRow(page, n(P.market)), '朝市那一列（第四天按了吃飯店早餐）').toHaveText(line(P.market, L.hotel('3/14（日）')));
  await expect(await poolRow(page, n(P.bfC)), '早餐店丙那一列（第一天按了改天去）').toHaveText(line(P.bfC, L.later('3/11（四）')));
  // 引擎先挑、沒被他換過的早餐店不算他勾的，照舊寫「沒排進」
  await expect(await poolRow(page, n(P.bfB)), '早餐店乙（引擎先挑的，沒被換過）').toHaveText(line(P.bfB, L.notPlanned));
});

// ── 照店型折起來、排進行程的排最前面（原話 #214「在候選那邊 依分類將清單折起來 不然看起來太亂了 以及有排進的點 跳到順序最前面 並日期順序排序」）──
// 預設收合、收合的那一列寫已排幾家、展開了哪幾組怎麼記、同一天的先後，是主控的推導（文件倉庫 docs/reports/agents/2026-11-29-b4/main-controller/decisions-b4.md 的 L6）。
// 「已排幾家」與展開後的先後不寫死在這裡：先在規劃頁讀現在排成什麼樣（shownStops），候選頁要跟它對得上。排序的細節（同一家排兩天、跨日、沒排的接在後面）由 test/ui/pool.test.js 釘。

test('候選頁每一組預設是收合的：只看到店型與幾家那一列、一家店都看不到；點那一列展開、再點收起，別組不跟著動；整列都按得到、鍵盤的 Tab 走得到、Enter 與空白鍵都開得了（推導）', async ({ page }) => {
  await startWithPack(page);
  await gotoTab(page, T.tabs.pool);
  const main = page.getByRole('main');
  const rows = main.getByRole('listitem');   // 畫面上看得到的每一列店（收合的那幾組裡的不算）
  const title = main.getByRole('heading', { level: 2, name: heading('bar'), exact: true });
  const barA = main.getByText(n(P.barA), { exact: true });
  await expect(title, '酒吧那一組的那一列（店型＋幾家）').toBeVisible();
  await expect(rows, '一進候選頁每一組都是收合的：畫面上一家店都沒有').toHaveCount(0);
  await expect(barA, '收合時看不到酒吧甲').toBeHidden();

  // 點酒吧那一列：展開，出現的只有這一組的店
  await title.click();
  await expect(barA, '點了酒吧那一列之後看得到酒吧甲').toBeVisible();
  await expect(rows, '展開的只有酒吧那一組（幾家照世界檔）').toHaveCount(sizeOf(GROUPS, 'bar'));
  await expect(main.getByText(n(P.cafeA), { exact: true }), '咖啡廳那一組沒有跟著展開').toBeHidden();

  // 再點一次：收起來
  await title.click();
  await expect(barA, '再點一次酒吧那一列，酒吧甲收起來了').toBeHidden();
  await expect(rows, '又是一家店都沒有').toHaveCount(0);

  // 整列都按得到（推導：定案寫「點那一列展開」）：點那一列最右邊——標題的字以外的地方——也展開、再點收起
  const bar = groupLine(page, heading('bar'));
  const rightEnd = async () => { const box = await boxOf(bar, '酒吧那一列'); return [box.x + box.width - 8, box.y + box.height / 2]; };
  await page.mouse.click(...await rightEnd());
  await expect(barA, '點酒吧那一列最右邊（標題以外的地方）：展開').toBeVisible();
  await page.mouse.click(...await rightEnd());
  await expect(barA, '再點一次那一列最右邊：收起').toBeHidden();

  // 鍵盤（推導：定案寫「鍵盤開得了」）：Tab 走得到每一列——焦點放在前一組那一列，按 Tab 就到酒吧那一列；Enter、空白鍵都能展開與收起
  const order = GROUPS.map(([cat]) => heading(cat));
  const before = order[order.indexOf(heading('bar')) - 1];
  expect(before, '酒吧前面還有一組（世界檔的先後改到沒有了，這一段要換一組驗）').toBeTruthy();
  await groupLine(page, before).focus();
  await page.keyboard.press('Tab');
  await expect(bar, `焦點在「${before}」那一列時按 Tab：焦點到酒吧那一列`).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(barA, '焦點在酒吧那一列上按 Enter：展開').toBeVisible();
  await page.keyboard.press('Enter');
  await expect(barA, '再按一次 Enter：收起').toBeHidden();
  await page.keyboard.press('Space');
  await expect(barA, '焦點在酒吧那一列上按空白鍵：展開').toBeVisible();
  await page.keyboard.press('Space');
  await expect(barA, '再按一次空白鍵：收起').toBeHidden();
});

test('收合的那一列寫這一類排了幾家（「已排 N」）：引擎自己排進來的不算、同一家排在兩天只算一家；一家都沒排的只寫店型與幾家；規劃頁按了「不去了」數字跟著少', async ({ page }) => {
  await startWithPack(page, 'pool', POOL.TRIP_NAME);
  const shown = await shownStops(page, POOL);
  /** 這一種店型他勾的、規劃頁上排著的有幾家（同一家排在兩天算一家）。 */
  const plannedIn = (cat) => new Set(shown.filter((x) => x.picked && namesOf(W_GROUPS, cat).includes(x.name)).map((x) => x.name)).size;
  // 這個世界要有這三種情況，下面的斷言才分得出對錯（世界檔或引擎的排法改到沒有了，先紅在這裡）
  expect(plannedIn('record'), '唱片行那一組一家都沒排').toBe(0);
  expect(shown.filter((x) => !x.picked).map((x) => x.name), '規劃頁上有引擎自己排進來的站（巷口早餐）').toContain(n(W.bfNear));
  expect(shown.filter((x) => x.name === n(W.cafeTwice)).map((x) => x.date), '常去咖啡兩天都排進去了').toEqual([POOL.D1, POOL.D3]);

  await gotoTab(page, T.tabs.pool);
  for (const [cat] of W_GROUPS) {
    const count = plannedIn(cat);
    const title = titleOf(W_GROUPS, cat);
    await expect(groupLine(page, title), `${CATEGORY[cat]}那一組收合的那一列（規劃頁上他勾的排著 ${count} 家；0 家就只有店型與幾家）`).toHaveText(lineOf(W_GROUPS, cat, count));
    // 「已排 N」那一段要真的在畫面上（上面那一句只比字，字被樣式藏起來也會過）；一家都沒排的組沒有這一段
    if (count) {
      await expect(groupCount(page, title), `${CATEGORY[cat]}那一組收合列上的「已排 ${count}」看得到`).toBeVisible();
      await expect(groupCount(page, title), `${CATEGORY[cat]}那一組收合列上已排幾家那一段`).toHaveText(L.plannedCount(count));
    } else await expect(groupCount(page, title), `${CATEGORY[cat]}那一組一家都沒排：收合列上沒有「已排 N」那一段`).toHaveCount(0);
  }

  // 規劃頁把週五咖啡按掉：咖啡廳那一列少一家
  const before = plannedIn('cafe');
  expect(before, '按掉之前咖啡廳那一組排著兩家以上（按掉一家之後還有「已排 N」可以看）').toBeGreaterThan(1);
  await gotoPlan(page, POOL.TRIP_NAME);
  await pressOnStop(page, POOL.D2, n(W.cafeLate), T.remove);
  await settled(page);
  await expect(stopCard(page, POOL.D2, n(W.cafeLate)), '週五咖啡從 7/9 拿掉了').toHaveCount(0);
  await gotoTab(page, T.tabs.pool);
  await expect(groupLine(page, titleOf(W_GROUPS, 'cafe')), '按了「不去了」之後咖啡廳那一列').toHaveText(lineOf(W_GROUPS, 'cafe', before - 1));
  await expect(groupCount(page, titleOf(W_GROUPS, 'cafe')), `按了「不去了」之後咖啡廳那一列上的「已排 ${before - 1}」看得到`).toBeVisible();
});

test('展開一組之後的先後：排進行程的排最前面、照日期由早到晚、同一天照那天行程的先後，沒排的照原本的先後接在後面；同一家排在兩天的照最早那一天排、兩天都寫出來；店型那一層的先後不動', async ({ page }) => {
  await startWithPack(page, 'pool', POOL.TRIP_NAME);
  const shown = await shownStops(page, POOL);
  const foods = namesOf(W_GROUPS, 'food');   // 打包檔裡的先後
  const expected = orderOf(foods, shown);
  // 這個世界吃的那一組，打包檔的先後跟行程三處不一樣，重排了才對得上（世界檔或引擎的排法改到沒有了，先紅在這裡）
  const dayOf = (p) => shown.find((x) => x.picked && x.name === n(p))?.date;
  expect(expected.indexOf(foods[0]), '打包檔裡排第一的巷口早餐不是他勾的：要排到已排的那幾家後面').toBeGreaterThan(0);
  expect([dayOf(W.lunch3), dayOf(W.lunch1)], '打包檔裡寫在前面的午餐店三排在比較晚的那一天').toEqual([POOL.D3, POOL.D1]);
  expect(shown.filter((x) => x.date === POOL.D1 && [n(W.lunch1), n(W.dinner1)].includes(x.name)).map((x) => x.name), '第一天的行程午餐店一在晚餐店一前面（打包檔裡是晚餐店一寫在前面）').toEqual([n(W.lunch1), n(W.dinner1)]);

  await gotoTab(page, T.tabs.pool);
  // 「排最前面」是每一組裡面的先後，不是把有排的店型挪到前面（定案 L6 第 3、4 點，推導）：店型照打包檔的先後，一家都沒排的唱片行留在中間
  const recordAt = W_GROUPS.findIndex(([cat]) => cat === 'record');
  expect(shown.some((x) => x.picked && namesOf(W_GROUPS, 'record').includes(x.name)), '唱片行那一組一家都沒排').toBe(false);
  expect(W_GROUPS.slice(recordAt + 1).some(([cat]) => shown.some((x) => x.picked && namesOf(W_GROUPS, cat).includes(x.name))), '唱片行後面還有排了店的店型（世界檔改到沒有了，下面那一句就分不出對錯）').toBe(true);
  await expect(page.getByRole('main').getByRole('heading', { level: 2 }), '店型的先後照打包檔：一家都沒排的那一組不會被挪到後面').toHaveText(W_GROUPS.map(([cat]) => titleOf(W_GROUPS, cat)));

  const food = await openPoolGroup(page, titleOf(W_GROUPS, 'food'));
  await expect(food.getByRole('listitem').getByRole('strong'), '吃的那一組每一列的店名，照畫面的先後').toHaveText(expected);

  // 咖啡廳那一組：兩天都排的常去咖啡照最早那一天排在前面、兩天都寫；打包檔裡寫在它前面的週五咖啡只排第二天
  const twice = shown.filter((x) => x.picked && x.name === n(W.cafeTwice)).map((x) => dateLabel(x.date));
  expect(twice, '常去咖啡排在第一天與第三天').toEqual([dateLabel(POOL.D1), dateLabel(POOL.D3)]);
  const cafes = await openPoolGroup(page, titleOf(W_GROUPS, 'cafe'));
  await expect(cafes.getByRole('listitem'), '咖啡廳那一組').toHaveText([
    line(W.cafeTwice, L.planned(twice.join('、'))), line(W.cafeLate, L.planned(dateLabel(POOL.D2))),
  ]);
});

test('展開了哪幾組只記在這一次開著的 App 裡：換頁回來、在規劃頁改了行程回來都還開著，收起來的換頁回來也還收著；重新整理之後回到全部收合', async ({ page }) => {
  await startWithPack(page);
  await gotoTab(page, T.tabs.pool);
  const main = page.getByRole('main');
  const rows = main.getByRole('listitem');
  const barA = main.getByText(n(P.barA), { exact: true });
  await openPoolGroup(page, heading('bar'));
  await expect(rows, '展開酒吧那一組').toHaveCount(sizeOf(GROUPS, 'bar'));

  // 換到整趟再回來
  await gotoPlan(page, BASE.TRIP_NAME);
  await gotoTab(page, T.tabs.pool);
  await expect(barA, '換頁回來酒吧那一組還開著').toBeVisible();
  await expect(rows, '換頁回來：開著的還是只有酒吧那一組').toHaveCount(sizeOf(GROUPS, 'bar'));

  // 在規劃頁改了行程（庭園不去了）再回來
  await gotoPlan(page, BASE.TRIP_NAME);
  await pressOnStop(page, D1, n(P.garden), T.remove);
  await settled(page);
  await gotoTab(page, T.tabs.pool);
  await expect(barA, '在規劃頁改了行程回來，酒吧那一組還開著').toBeVisible();
  await expect(rows, '改了行程回來：開著的還是只有酒吧那一組').toHaveCount(sizeOf(GROUPS, 'bar'));

  // 把它收起來，換頁回來還是收著的（記的是現在開著哪幾組，不是「開過」哪幾組）
  await main.getByRole('heading', { level: 2, name: heading('bar'), exact: true }).click();
  await expect(rows, '再點一次酒吧那一列：收起來了').toHaveCount(0);
  await gotoPlan(page, BASE.TRIP_NAME);
  await gotoTab(page, T.tabs.pool);
  await expect(main.getByRole('heading', { level: 2, name: heading('bar'), exact: true }), '收起來之後換頁回來，酒吧那一列在').toBeVisible();
  await expect(rows, '收起來之後換頁回來：酒吧那一組還是收著的，畫面上一家店都沒有').toHaveCount(0);

  // 再展開，然後重新整理：回到全部收合
  await openPoolGroup(page, heading('bar'));
  await expect(rows, '重新整理之前酒吧那一組是開著的').toHaveCount(sizeOf(GROUPS, 'bar'));
  await reloadOk(page);
  await expect(main.getByRole('heading', { level: 2, name: heading('bar'), exact: true }), '重新整理之後還在候選頁、酒吧那一列在').toBeVisible();
  await expect(rows, '重新整理之後每一組都收合：畫面上一家店都沒有').toHaveCount(0);
  await expect(barA, '重新整理之後看不到酒吧甲').toBeHidden();
});

test('展開了哪幾組跟著那一趟旅程（預設）：同一趟旅程收到新版的包還開著；換成另一趟旅程全部收合', async ({ page }) => {
  // 主控 11-29 的裁決（他沒講過這件，等級是預設）。兩趟旅程都有「吃的」這一種店型：展開的記號要是跟著店型走、不看是哪一趟，換過去之後那一組會是開著的。
  await startWithPack(page);
  await gotoTab(page, T.tabs.pool);
  const main = page.getByRole('main');
  const rows = main.getByRole('listitem');
  await openPoolGroup(page, heading('food'));
  await expect(rows, '展開吃的那一組').toHaveCount(sizeOf(GROUPS, 'food'));

  // 同一趟旅程（旅程的識別相同）在桌機改過重打的包：收了之後還開著
  await loadPack(page, 'base-newer');
  await gotoTab(page, T.tabs.pool);
  await expect(main.getByRole('heading', { level: 2, name: heading('food'), exact: true }), '收了新版的包之後，吃的那一列').toBeVisible();
  await expect(rows, '同一趟旅程收了新版的包：吃的那一組還開著').toHaveCount(sizeOf(GROUPS, 'food'));

  // 換成另一趟旅程（候選三日）：每一組都收合
  await loadPack(page, 'pool', POOL.TRIP_NAME);
  await gotoTab(page, T.tabs.pool);
  await expect(main.getByRole('heading', { level: 2, name: titleOf(W_GROUPS, 'food'), exact: true }), '換成候選三日之後，它的吃的那一列').toBeVisible();
  await expect(rows, '換成另一趟旅程：每一組都收合，畫面上一家店都沒有').toHaveCount(0);
});

test('每一家那一列的狀態不從中間斷開（推導）：手機的寬度店名與狀態同一行放不下時，狀態整段換到下一行；同一家排兩天的狀態也整段不斷', async ({ page }) => {
  // 主控 11-29 的裁決（他的原話是「不然看起來太亂了」）：改之前會出現「已」留在上一行尾、「排 8/14（五）」掉到下一行。這一條量的是位置，不是字。
  expect(page.viewportSize()?.width, '這一條量的是手機的寬度（playwright.config.mjs 的 VIEWPORT）').toBe(390);
  await startWithPack(page, 'pool', POOL.TRIP_NAME);
  const shown = await shownStops(page, POOL);
  /** 這一家他勾的、規劃頁上排著的那幾天 → 那一列的狀態（「已排 7/8（四）、7/10（六）」）。 */
  const statusOf = (p) => L.planned(shown.filter((x) => x.picked && x.name === n(p)).map((x) => dateLabel(x.date)).join('、'));
  expect(shown.filter((x) => x.picked && x.name === n(W.cafeTwice)).length, '常去咖啡排在兩天（狀態寫兩個日期）').toBe(2);
  await gotoTab(page, T.tabs.pool);

  // 對照：店名短的週五咖啡，狀態跟店名在同一行——一行的狀態有多高、一行的店名有多高
  const shortRow = await poolRow(page, n(W.cafeLate));
  await expect(poolStatus(shortRow), '週五咖啡那一列的狀態').toHaveText(statusOf(W.cafeLate));
  const short = { name: await boxOf(shortRow.getByRole('strong'), '週五咖啡的店名'), status: await boxOf(poolStatus(shortRow), '週五咖啡的狀態') };
  expect(short.status.y, '店名短的那一列：狀態跟店名在同一行（對照用）').toBeLessThan(short.name.y + short.name.height / 2);

  for (const p of [W.gallery, W.cafeTwice]) {
    const row = await poolRow(page, n(p));
    await expect(poolStatus(row), `${n(p)}那一列的狀態`).toHaveText(statusOf(p));
    const whole = await boxOf(row, `${n(p)}那一列`);
    const name = await boxOf(row.getByRole('strong'), `${n(p)}的店名`);
    const status = await boxOf(poolStatus(row), `${n(p)}的狀態`);
    expect(Math.round(status.height), `${n(p)}：狀態「${statusOf(p)}」只有一行高（沒有從中間斷成兩行；一行是 ${Math.round(short.status.height)}px）`).toBe(Math.round(short.status.height));
    expect(Math.round(name.height), `${n(p)}：店名自己放得下一行（放不下的話這個世界檔的店名太長，量不出狀態有沒有斷）`).toBe(Math.round(short.name.height));
    expect(status.y, `${n(p)}：店名與狀態同一行放不下，狀態整段在店名的下一行（還在同一行的話是世界檔的店名太短，量不出狀態有沒有斷）`).toBeGreaterThan(name.y + name.height / 2);
    expect(status.x + status.width, `${n(p)}：狀態沒有超出那一列的右邊`).toBeLessThanOrEqual(whole.x + whole.width + 0.5);
  }
});

test('從捲到下面的規劃頁、設定頁按「候選」：候選頁從頂端開始看——標題在畫面上，不是停在跟著捲下來的位置（推導）', async ({ page }) => {
  // 主控 12-05 定的（他沒講過這件）。換頁時瀏覽器留著原本捲到的位置，新的頁面比較短就停在它的最底下：
  // 12-01 審查量到七天包（23 組，收合時整頁 1,201px）從捲到底的規劃頁按「候選」，候選頁停在最底下、標題與前 6 組在畫面外。
  // 基本世界只有 15 組，收合時剛好一個畫面高、捲不動，看不出來——所以把視窗縮矮，讓候選頁比畫面高（設定頁在這個視窗裡也捲得動）。
  await startWithPack(page);
  await page.setViewportSize({ width: 390, height: 480 });
  const scrollY = () => page.evaluate(() => Math.round(window.scrollY));
  const title = page.getByRole('main').getByRole('heading', { level: 1, name: L.title, exact: true });
  // 走三趟。前兩趟從規劃頁：每一次切過來都要從頂端開始，不是只有開 App 之後的第一次；第三趟從設定頁：不是只管從規劃頁切過來的。
  // from＝出發的那一頁、deep＝它在這個視窗裡至少捲得到幾 px、go＝怎麼到那一頁（第一趟不用動：收完包人就在規劃頁）
  const legs = [
    { when: '第一次', from: '規劃頁', deep: 1000, go: async () => {} },
    { when: '回規劃頁再來一次', from: '規劃頁', deep: 1000, go: () => gotoPlan(page, BASE.TRIP_NAME) },
    { when: '第三趟', from: '設定頁', deep: 100, go: () => gotoTab(page, T.tabs.settings) },
  ];
  for (const { when, from, deep, go } of legs) {
    await go();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(scrollY, { message: `${when}：${from}捲到底了（捲了幾 px）` }).toBeGreaterThan(deep);
    await gotoTab(page, T.tabs.pool);
    await expect(title, `${when}：換到候選頁`).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), `${when}：這個視窗裡候選頁比畫面高（捲得動幾 px；捲不動的話下面兩句量不出東西）`).toBeGreaterThan(100);
    await expect(title, `${when}從捲到底的${from}換過來：候選頁的標題在畫面上`).toBeInViewport();
    await expect.poll(scrollY, { message: `${when}從捲到底的${from}換過來：候選頁從頂端開始（捲了幾 px）` }).toBe(0);
  }
});
