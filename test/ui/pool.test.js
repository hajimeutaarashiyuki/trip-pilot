// 候選頁（ui/pool.js）：他勾的站各排在哪幾天（plannedDays）、一組裡的先後（poolOrder）、畫出來的每一組（renderPool：店型的先後、收合列的「已排 N」、每一列怎麼寫、
// 狀態自己包成一段、展開了哪幾組記在記憶體、換成另一趟旅程全部收合）。
// 原話 #214「在候選那邊 依分類將清單折起來 不然看起來太亂了  以及有排進的點 跳到順序最前面 並日期順序排序」；
// 預設收合、收合列寫已排幾家、同一天的先後、同一家排兩天怎麼算、展開狀態怎麼記，是主控的推導（文件倉庫決策檔 2026-11-29-b4 的 L6）；
// 換旅程全部收合（預設）、狀態整段一起換行（推導）是主控 11-29 看過實作之後的裁決（同一個資料夾的 rulings-pool.md A-3、A-4）。
// 真瀏覽器裡點不點得開、換頁回來還在不在、狀態有沒有從中間斷，由 e2e/pool.spec.mjs 驗；這裡釘排序的細節與畫出來的字。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './_dom.js';

installDom();   // renderPool 用 el() 畫，要先有假的 document
const { plannedDays, poolOrder, renderPool } = await import('../../src/ui/pool.js');

const THU = '2026-08-13'; const FRI = '2026-08-14'; const SAT = '2026-08-15';
const stop = (id, over = {}) => ({ poi: { id }, ...over });
/** { 日期: [站…] } → state.plans 的形狀。 */
const plansOf = (days) => Object.fromEntries(Object.entries(days).map(([date, sequence]) => [date, { date, plan: { sequence, dropped: [] } }]));
const shop = (id, category = 'cafe', over = {}) => ({ id, name_zh: id, category, ...over });
const ids = (list) => list.map((p) => p.id);

test('plannedDays：他勾的站各排在哪幾天——每一家照日期由早到晚（plans 的鍵不照日期排也一樣）、記那天行程裡的第幾站；引擎自己排進來的站不算；同一家排在兩天兩筆都在', () => {
  // 鍵故意不照日期：星期六先寫
  const plans = plansOf({
    [SAT]: [stop('a'), stop('twice')],
    [THU]: [stop('breakfast', { insertedBy: 'engine' }), stop('twice'), stop('b'), stop('filler', { insertedBy: 'engine' })],
    [FRI]: [],
  });
  const planned = plannedDays(plans);
  assert.deepEqual([...planned.keys()].sort(), ['a', 'b', 'twice'], '引擎排的 breakfast、filler 不在裡面');
  assert.deepEqual(planned.get('twice'), [{ date: THU, at: 1 }, { date: SAT, at: 1 }], '兩天都在，早的在前');
  assert.deepEqual(planned.get('b'), [{ date: THU, at: 2 }], 'at 是那天整份行程裡的第幾站（引擎排的站也佔位置）');
  assert.deepEqual(planned.get('a'), [{ date: SAT, at: 0 }]);
  assert.equal(plannedDays({}).size, 0, '沒有任何一天');
  assert.equal(plannedDays(undefined).size, 0, '還沒排（沒有 plans）');
});

test('poolOrder：排進行程的在最前面，照日期由早到晚、同一天照那天行程的先後；同一家排在兩天的照最早那一天；其餘照原本的先後接在後面；不改傳入的陣列', () => {
  // 打包檔的先後：沒排的、星期六的、星期四下午的、兩天都排的（四、六）、星期五的、沒排的、星期四早上的
  const list = ['none1', 'sat', 'thuLate', 'twice', 'fri', 'none2', 'thuEarly'].map((id) => shop(id));
  const plans = plansOf({
    [THU]: [stop('thuEarly'), stop('other'), stop('twice'), stop('thuLate')],
    [FRI]: [stop('fri')],
    [SAT]: [stop('twice'), stop('sat')],
  });
  const before = ids(list);
  const sorted = poolOrder(list, plannedDays(plans));
  assert.deepEqual(ids(sorted), ['thuEarly', 'twice', 'thuLate', 'fri', 'sat', 'none1', 'none2']);
  assert.deepEqual(ids(list), before, '傳入的陣列沒有被改');
  // 一家都沒排：照原本的先後；全部都排了：全部照日期
  assert.deepEqual(ids(poolOrder(list, new Map())), before);
  assert.deepEqual(ids(poolOrder([shop('sat'), shop('fri')], plannedDays(plans))), ['fri', 'sat']);
  assert.deepEqual(poolOrder([], plannedDays(plans)), []);
});

/** 畫候選頁，回每一組：{ box（那個 details）, line（收合列的字）, open（有沒有展開）, rows（每一列的字，照畫面的先後） }。 */
function drawPool(state) {
  const nodes = renderPool({ state });
  assert.equal(nodes[0].tag, 'h1');
  return nodes.slice(1).map((box) => {
    assert.equal(box.tag, 'details', '每一組是原生的 details');
    const summary = box.children.find((c) => c.tag === 'summary') ?? assert.fail('每一組要有 summary（收合列）');
    return { box, line: summary.textContent, title: summary.querySelector('h2')?.textContent, open: box.getAttribute('open') !== null, rows: box.querySelectorAll('li').map((li) => li.textContent) };
  });
}
/** 模擬瀏覽器把一組展開／收合之後發的 toggle 事件。 */
function toggle(box, open) {
  box.open = open;
  for (const fn of box.listeners.toggle ?? assert.fail('details 上沒有聽 toggle')) fn({ target: box, currentTarget: box });
}
const poolState = () => ({
  trip: { id: 'trip-a', days: [{ date: THU }, { date: FRI }, { date: SAT }] },
  // 打包檔的先後：咖啡廳三家（沒排、星期六、四與六都排）、唱片行一家（沒人勾）、吃的兩家（引擎排的早餐、他勾的午餐）。
  // 一家都沒排的唱片行故意夾在中間：「排最前面」是每一組裡面的事，店型那一層照打包檔、不會把有排的店型挪到前面
  pool: [shop('cafeNone'), shop('cafeSat'), shop('cafeTwice'), shop('record', 'record'), shop('bf', 'food'), shop('lunch', 'food', { item: '便當' })].map((poi) => ({ poi })),
  plans: plansOf({
    [THU]: [stop('bf', { insertedBy: 'engine' }), stop('cafeTwice'), stop('lunch')],
    [FRI]: [],
    [SAT]: [stop('cafeSat'), stop('cafeTwice')],
  }),
});

test('renderPool：每一組一個 details、預設收合；店型照打包檔的先後（一家都沒排的不會被挪到後面）；收合列寫「店型（幾家）」，後面接這一類排了幾家（同一家排兩天算一家、引擎排的不算），一家都沒排就不接；展開後的每一列照 poolOrder、已排的把每一天都寫出來', () => {
  const groups = drawPool(poolState());
  assert.deepEqual(groups.map((g) => g.title), ['咖啡廳（3）', '唱片行（1）', '吃的（2）'], '店型的先後照打包檔裡第一次出現的先後');
  assert.deepEqual(groups.map((g) => g.open), [false, false, false], '預設全部收合');
  assert.deepEqual(groups.map((g) => g.line), ['咖啡廳（3）　已排 2', '唱片行（1）', '吃的（2）　已排 1']);
  assert.deepEqual(groups[0].rows, ['cafeTwice　已排 8/13（四）、8/15（六）', 'cafeSat　已排 8/15（六）', 'cafeNone　沒排進']);
  assert.deepEqual(groups[1].rows, ['record　沒排進']);
  assert.deepEqual(groups[2].rows, ['便當lunch　已排 8/13（四）', 'bf　沒排進'], '品項小標照舊在店名前面；引擎排的早餐不算他排的');
});

test('renderPool：每一列的狀態自己包成一段（.keep：放不下就整段換到下一行，不從中間斷），店名與狀態中間的全形空白留在那一段外面；收合列的「已排 N」標成不折行（.nb）——整列的字不變', () => {
  const [cafe] = drawPool(poolState());
  const rows = cafe.box.querySelectorAll('li');
  assert.deepEqual(rows.map((li) => li.querySelectorAll('.keep').map((s) => s.textContent)), [['已排 8/13（四）、8/15（六）'], ['已排 8/15（六）'], ['沒排進']], '每一列一段，裡面只有狀態的字（沒有前面的全形空白）');
  assert.deepEqual(rows.map((li) => li.textContent), ['cafeTwice　已排 8/13（四）、8/15（六）', 'cafeSat　已排 8/15（六）', 'cafeNone　沒排進'], '整列的字照舊：店名、全形空白、狀態');
  const summary = cafe.box.children.find((c) => c.tag === 'summary');
  assert.deepEqual(summary.querySelectorAll('.nb').map((s) => s.textContent), ['　已排 2'], '收合列上已排幾家那一段');
});

test('renderPool：展開了哪幾組記在記憶體——展開之後重畫還開著（別組不跟著開），收合之後重畫就收著', () => {
  const state = poolState();
  const [cafe] = drawPool(state);
  toggle(cafe.box, true);
  assert.deepEqual(drawPool(state).map((g) => g.open), [true, false, false], '重畫（換頁回來、規劃頁改了東西回來）咖啡廳那一組還開著');
  // 行程變了再畫也一樣（記的是哪一種店型開著，不是那一次畫的東西）
  const changed = { ...state, plans: plansOf({ [THU]: [], [FRI]: [], [SAT]: [] }) };
  assert.deepEqual(drawPool(changed).map((g) => [g.line, g.open]), [['咖啡廳（3）', true], ['唱片行（1）', false], ['吃的（2）', false]]);
  const [again] = drawPool(state);
  toggle(again.box, false);
  assert.deepEqual(drawPool(state).map((g) => g.open), [false, false, false], '收合之後重畫是收著的');
});

test('renderPool：展開了哪幾組跟著那一趟旅程（預設，主控 11-29 的裁決）——同一趟旅程收到新版的包（旅程的識別相同）照舊開著；換成另一趟旅程（識別不同）全部收合，換回來也是收合的', () => {
  const first = poolState();
  toggle(drawPool(first)[0].box, true);
  assert.deepEqual(drawPool(first).map((g) => g.open), [true, false, false], '先展開咖啡廳那一組');
  // 同一趟旅程重新打包：旅程是另一個物件、識別一樣，行程也可能不一樣
  const newer = { ...poolState(), trip: { ...first.trip, days: [{ date: THU }, { date: FRI }] }, plans: plansOf({ [THU]: [stop('lunch')], [FRI]: [] }) };
  assert.deepEqual(drawPool(newer).map((g) => g.open), [true, false, false], '同一趟旅程收了新版的包：還開著');
  // 另一趟旅程：店型一樣（都有咖啡廳），照樣全部收合
  const other = { ...poolState(), trip: { ...first.trip, id: 'trip-b' } };
  assert.deepEqual(drawPool(other).map((g) => g.open), [false, false, false], '換成另一趟旅程：全部收合');
  assert.deepEqual(drawPool(first).map((g) => g.open), [false, false, false], '再換回原本那一趟：也是收合的（換旅程那一下就清掉了）');
});

// 2026-12-05 加的店型（雜貨選物店、美術館、海生館、動物園）各成一組。店型的先後照舊是打包檔裡第一次出現的先後，只多兩條（主控的推導）：
// 雜貨選物店那一組緊接在古著店／唱片行那幾組的後面；美術館、海生館、動物園緊接在博物館那一組的後面（四類放在一起）。原本就有的店型一組都不挪。
const titlesOf = (cats) => drawPool({ trip: { id: `order-${cats.join('-')}`, days: [] }, pool: cats.map((category, i) => ({ poi: shop(`p${i}`, category) })), plans: {} }).map((g) => g.title);

test('renderPool：新的店型各成一組、用中文名；雜貨選物店緊接在古著店／唱片行後面，美術館、海生館、動物園緊接在博物館後面——不管它們在打包檔裡寫在哪；原本的店型照打包檔的先後、一組都不挪', () => {
  // 打包檔的先後：動物園、吃的、古著店、咖啡廳、唱片行、博物館、雜貨選物店、庭園、海生館、美術館（新的四類故意散在各處）
  assert.deepEqual(titlesOf(['zoo', 'food', 'vintage', 'cafe', 'record', 'museum', 'zakka', 'garden', 'aquarium', 'artmuseum']),
    ['吃的（1）', '古著店（1）', '咖啡廳（1）', '唱片行（1）', '雜貨選物店（1）', '博物館（1）', '美術館（1）', '海生館（1）', '動物園（1）', '庭園（1）']);
  // 原本就有的店型（沒有新的那幾類）：跟以前一樣照打包檔
  assert.deepEqual(titlesOf(['record', 'food', 'museum', 'vintage', 'cafe']), ['唱片行（1）', '吃的（1）', '博物館（1）', '古著店（1）', '咖啡廳（1）']);
  // 只有古著店、沒有唱片行：接在古著店後面；兩種都有、唱片行在前：接在後面那一組（古著店）的後面
  assert.deepEqual(titlesOf(['zakka', 'food', 'vintage', 'cafe']), ['吃的（1）', '古著店（1）', '雜貨選物店（1）', '咖啡廳（1）']);
  assert.deepEqual(titlesOf(['record', 'zakka', 'vintage', 'cafe']), ['唱片行（1）', '古著店（1）', '雜貨選物店（1）', '咖啡廳（1）']);
  // 古著店、唱片行都沒有：留在它自己第一次出現的位置
  assert.deepEqual(titlesOf(['food', 'zakka', 'cafe']), ['吃的（1）', '雜貨選物店（1）', '咖啡廳（1）']);
  // 沒有博物館：館所那幾類還是放在一起（美術館留在它自己的位置，海生館接在它後面、動物園再接在後面）
  assert.deepEqual(titlesOf(['food', 'zoo', 'cafe', 'artmuseum', 'garden', 'aquarium']), ['吃的（1）', '咖啡廳（1）', '美術館（1）', '海生館（1）', '動物園（1）', '庭園（1）']);
  // 只有一類館所：留在它自己的位置
  assert.deepEqual(titlesOf(['food', 'zoo', 'cafe']), ['吃的（1）', '動物園（1）', '咖啡廳（1）']);
  // 同一類的幾家還是同一組
  assert.deepEqual(titlesOf(['zakka', 'vintage', 'zakka', 'artmuseum', 'zakka']), ['古著店（1）', '雜貨選物店（3）', '美術館（1）']);
});
