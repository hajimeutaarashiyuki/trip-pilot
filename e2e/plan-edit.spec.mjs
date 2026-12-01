// 規劃頁（底部的「整趟」）改一站的那幾個動作：不去了、換一家（含把別天已排的店挪過來）、讓引擎重排這天、一次性的復原與「關閉」、
// 改動存在這支裝置與設定頁的「還原成打包版」、會重排的動作先出現「正在重排…」。測的是 app 4a0b82f 這一版真正的行為（挪店那三條 11-29 改成補站之後的行為），畫面上的字照 src/ui/text.js。
//
// 流程清單（一條流程至少一條測試；每一條都在暫存夾的複本上把功能改壞看過它紅）：
//   不去了　　　　 1 那一站消失、復原列、按「復原」回來（原話 #171）
//   　　　　　　　 2 同一天他勾的另一站因此排不進：復原列接「；X 排不進了」
//   　　　　　　　 3 別天的行程跟著變：復原列接「；別天跟著變了：…」，復原之後別天也回來
//   　　　　　　　 4 引擎排進來的順路站按「不去了」：那一家不再排回來；哪一種站卡上有哪幾顆鍵
//   　　　　　　　 4b 引擎排進來填空檔的站按「不去了」＝拒絕這一種：同一天另一家引擎排的也拿掉、沒有新的頂進來（那天要同時有兩家引擎排的站才驗得到，用第二趟那一包）
//   　　　　　　　 5 釘住的日子按「不去了」：只少那一站、其餘不動；連做兩個動作，「復原」只回最後一個
//   復原列　　　　 6 「關閉」只收掉那一列、不復原
//   　　　　　　　 6b 按了「復原」之後重新整理：還是復原後的樣子（復原也存進這支裝置）
//   換一家　　　　 7 晚餐的清單長什麼樣（「晚餐換一家」、只列能當晚餐的店、不列咖啡廳、簡介、「可以當晚餐：…」）；再按一次收起
//   　　　　　　　 8 選了一家：原位置換掉、其餘各站先後不變、那天變成「這天照你調過的順序排」、復原列、復原
//   　　　　　　　 9 不是哪一餐的站：清單沒有餐別那一句；換了之後這天多出黃字，復原列接「；這天多 N 句提醒」
//   　　　　　　　10 清單是空的那一站：照實寫（不是哪一餐一句、午餐一句）
//   　　　　　　　11 選別天已經排了的店（挪過來）：小標、說明、「選了：…」那一行、兩天怎麼變（它原本那天那一站由引擎補一家，原話 #206）、復原列的括號、復原兩天都回去
//   　　　　　　　　 （補站的其餘情境——補不了、引擎排的站、早餐、換掉過的店——在 plan-refill.spec.mjs）
//   　　　　　　　12 選當天勾了但排不進的那一家：它頂上那一站、「今天排不進」清空
//   讓引擎重排這天 13 釘住解除、那天交回引擎、復原列、挪店時補上的那一家還在；復原又釘回去
//   　　　　　　　14 交回引擎之後有他勾的站排不進：復原列接「；X 排不進了」
//   　　　　　　　14b 按了之後重新整理：那天還是交回引擎排的樣子、沒有釘回去
//   存在這支裝置　15 改了之後重新整理還在（復原列不留）；設定頁「本機改動：N 天有改」
//   　　　　　　　16 「還原成打包版」按兩次回到打包那一版
//   　　　　　　　16b 還原之後重新整理還是打包那一版——在引擎不會順手存檔的旅程上驗（河岸四日；為什麼寫在那一條裡）
//   　　　　　　　17 按了一下之後過幾秒沒按第二下：鍵自己回到原樣、沒有還原
//   　　　　　　　18 同一包再更新一次改動還在；收了比較新的包改動丟掉、行程換成新包的（第三天少一站），規劃頁頂端講一句
//   正在重排…　　 19 不去了、復原、換一家、讓引擎重排這天：每一個都先畫出「正在重排…」再出結果
// 不在這一支的範圍：早餐卡上的鍵與早餐的換一家、「或 B」、排到別天、走廊清單的升級成站、現場頁（現場套過走法的那天在規劃頁按「不去了」在 now.spec.mjs）。
// 這個範圍裡還沒有測試的（11-29；假世界裡沒有這些情境）：換一家清單上別天「勾了沒排進」的小標與它的復原列寫法、
// 「營業時間沒查到，要先確認」、有候選卻全被試排濾掉時的那半句、換掉主行程或指定站、引擎插的恢復站按「不去了」。
// （把別天引擎排的店挪過來、一般的清單最多六家，11-29 起在 plan-refill.spec.mjs。）
import { test, expect, reloadOk, atLocal, DEFAULT_NOW } from './fixtures.mjs';
import {
  openApp, loadPack, startWithPack, gotoTab, gotoPlan, dayBlock, stopCard, pressOnStop, readDay, stopNames, settled,
  undoBar, noticeBar, pressUndo, openSwap, swapOption, chooseSwap, openDropped, packStatus, dateLabel, T, BASE,
} from './helpers.mjs';
import * as PE from './world/plan-edit.world.mjs';   // 基本世界＋一家「深夜咖啡廳」（為什麼要它寫在那個檔的檔首）
import * as SECOND from './world/second.world.mjs';   // 同一個小鎮的第二趟：每天只勾四站，引擎各排了兩家填空檔的站（4b 用）
import * as NEWER from './world/base-newer.world.mjs';   // 基本世界那一趟在桌機改過重打的版本：第三天少一站（18 用）
import * as PI from './world/plan-insert.world.mjs';   // 河岸四日：沒有早餐店、沒有引擎會自己排進來的店（16b 用）

const { P, D1, D2, D3, D4 } = BASE;
const DAYS = [D1, D2, D3, D4];
/** 畫面上的日期：'3/11（四）'、'3/12（五）'、'3/14（日）'。 */
const DAY1 = dateLabel(D1); const DAY2 = dateLabel(D2); const DAY4 = dateLabel(D4);
/** 店名（畫面上的）：N.garden === '庭園'。 */
const N = Object.fromEntries(Object.entries(P).map(([key, poi]) => [key, poi.name_zh]));
const NIGHT_CAFE = PE.P.cafeNight.name_zh;

// === 需修改 ===
/** 畫面上的字（跟 src/ui/text.js 逐字相同；helpers.mjs 的 T 還沒有的先放這裡，文案改了跟著改）。 */
const SAY = {
  removed: (name, day) => `已把 ${name} 從 ${day} 拿掉`,
  swapped: (from, to, day) => `已把 ${day} 的 ${from} 換成 ${to}`,
  movedFilled: (day, fill) => `（從 ${day}挪過來，那天補上 ${fill}）`,
  willFill: (day, fill) => `選了：${day}那一站改成 ${fill}`,
  // 補上的那一站卡上那一句：這一支只認開頭與它點名的那一家（整句在 plan-refill.spec.mjs 第 1 條釘——11-29 裁決 D-1 之後那一句不寫挪到哪一天）
  refilledLead: /^補上的：/,
  unpinned: (day) => `已讓引擎重排 ${day}`,
  fell: (names) => `；${names} 排不進了`,
  moreWarnings: (n) => `；這天多 ${n} 句提醒`,
  pinned: '這天照你調過的順序排',
  unpin: '讓引擎重排這天',
  swapTitle: (meal) => `${meal}換一家`,
  moveHint: '標了日期的店原本在那一天，選了就挪到這裡',
  placedOn: (day) => `${day}已排`,
  detour: (min) => `· 多繞 ${min} 分`,
  mealNote: (meal, note) => `可以當${meal}：${note}`,
  noSwap: '附近沒有同類型、順路又開著的店',
  noSwapMeal: (meal) => `附近沒有能當${meal}、順路又開著的店`,
  onTheWay: '順路，引擎排進來的，不要就按『不去了』',
  filler: '引擎排進來填空檔的站，不要就按『不去了』',
  noDinner: '今天沒排晚餐',
  noNight: '今晚沒排夜間站',
  edits: (body) => `本機改動：${body}`,
  editsNone: '沒有',
  editsDays: (n) => `${n} 天有改`,
  reset: '還原成打包版',
  resetConfirm: '再按一次就還原',
  restored: '已還原成打包版，照打包檔重排了',
  editsDropped: '旅程更新過了，上一版的改動已丟掉',
};
// === 需修改（以上）===

// ── 這一支自己用的小函式（共用的 helpers.mjs 還沒有；回報裡列了建議加進去的）──

/** 四天畫面上每一站的時刻與店名：{ [日期]: [{ time, name }] }。動作前先留一份，之後拿來比「哪幾天沒變」「復原之後回到原樣」。dates：別的世界檔的旅程給它自己的日期。 */
async function snapshot(page, dates = DAYS) {
  const out = {};
  for (const date of dates) out[date] = await readDay(page, date);
  return out;
}
/**
 * 斷言某一天畫面上的行程（會等到變成這樣為止）：expected 是店名的陣列（只比先後）或 [{ time, name }]（時刻也比）。
 * 跟 helpers.mjs 的 expectDay 同一件事，多一個 when（是哪一步之後）寫進失敗訊息：這一支每條測試都按好幾步，紅的時候要看得出是哪一步。
 */
async function expectStops(page, date, expected, when) {
  const namesOnly = expected.every((x) => typeof x === 'string');
  await expect.poll(async () => (namesOnly ? stopNames(page, date) : readDay(page, date)), { message: `${when}：${dateLabel(date)} 畫面上的行程` }).toEqual(expected);
}
/** 斷言這幾天畫面上的行程（站、先後、時刻）跟 snap 那一份一樣。 */
async function expectDays(page, snap, when, dates = DAYS) {
  for (const date of dates) await expectStops(page, date, snap[date], when);
}
/** 復原列整條的字：那一句後面接「復原」「關閉」兩顆鍵（復原列沒有角色，整條一起比，順便驗兩顆鍵都在、先後對）。 */
const undoLine = (sentence) => `${sentence}${T.undo}${T.close}`;
/** 某一天日期下面那一行「這天照你調過的順序排」（釘住的日子才有）與它旁邊的小鍵。 */
const pinnedNote = (page, date) => dayBlock(page, date).getByText(SAY.pinned);
const unpinKey = (page, date) => dayBlock(page, date).getByRole('button', { name: SAY.unpin, exact: true });
/** 設定頁「本機改動：…」那一行（沒有角色，用開頭的字找）與還原鍵。 */
const editsLine = (page) => page.getByText(/^本機改動：/);
const resetKey = (page) => page.getByRole('button', { name: SAY.reset, exact: true });
const confirmKey = (page) => page.getByRole('button', { name: SAY.resetConfirm, exact: true });
/** 等規劃頁畫好（重新整理、換頁之後）。 */
async function planReady(page, tripName = BASE.TRIP_NAME) {
  await expect(page.getByRole('heading', { level: 1, name: tripName, exact: true }), '規劃頁的旅程名').toBeVisible();
  await settled(page);
}
/** 按某一張站卡的「換一家」、選清單上的某一家，等重排做完（那一家不在清單上的話紅在「換一家清單上要有…」那一句）。 */
async function swapTo(page, date, from, to) {
  await chooseSwap(page, await openSwap(page, date, from), to);
}

// ── 不去了 ──

test('不去了：那一站從那天消失，頂端出現復原列（那一句＋「復原」「關閉」）；按「復原」整趟回到原樣、復原列收掉', async ({ page }) => {
  await startWithPack(page);
  const before = await snapshot(page);
  expect(before[D1].map((s) => s.name), '按之前第一天有庭園').toContain(N.garden);

  await pressOnStop(page, D1, N.garden, T.remove);
  await settled(page);
  await expect(undoBar(page), '按了「不去了」之後的復原列').toHaveText(undoLine(SAY.removed(N.garden, DAY1)));
  await expect(undoBar(page).getByRole('button', { name: T.undo, exact: true })).toBeVisible();
  await expect(undoBar(page).getByRole('button', { name: T.close, exact: true })).toBeVisible();
  await expect(stopCard(page, D1, N.garden), '按了「不去了」之後庭園那張卡').toHaveCount(0);
  // 沒釘住的日子那天交給引擎重排（先後可能變、引擎可能補站），但他勾的其他站都還在
  const after = await stopNames(page, D1);
  for (const pick of BASE.PICKS[D1]) if (pick !== P.garden) expect(after, `第一天他勾的 ${pick.name_zh} 還在`).toContain(pick.name_zh);
  await expectDays(page, before, '按了第一天的「不去了」，別天不變', [D2, D3, D4]);

  await pressUndo(page);
  await expect(undoBar(page), '按了「復原」之後復原列收掉').toHaveCount(0);
  await expectDays(page, before, '按了「復原」之後回到原樣');
});

test('不去了之後同一天他勾的另一站排不進：復原列接「；X 排不進了」，那一站出現在「今天排不進」；復原之後回來', async ({ page }) => {
  await startWithPack(page);
  const before = await snapshot(page);
  await expect(stopCard(page, D4, N.cafeG), '按之前咖啡廳庚排在第四天').toBeVisible();

  await pressOnStop(page, D4, N.lunchD, T.remove);
  await settled(page);
  await expect(undoBar(page), '按了「不去了」之後的復原列').toHaveText(undoLine(`${SAY.removed(N.lunchD, DAY4)}${SAY.fell(N.cafeG)}`));
  await expect(stopCard(page, D4, N.lunchD), '午餐店丁那張卡').toHaveCount(0);
  await expect(stopCard(page, D4, N.cafeG), '咖啡廳庚不在行程裡了').toHaveCount(0);
  const dropped = await openDropped(page, D4);
  await expect(dropped.getByRole('listitem').filter({ hasText: N.cafeG }), '「今天排不進」清單上的咖啡廳庚').toBeVisible();

  await pressUndo(page);
  await expectDays(page, before, '按了「復原」之後回到原樣');
  await expect((await openDropped(page, D4)).getByRole('listitem').filter({ hasText: N.cafeG }), '復原之後咖啡廳庚不在「今天排不進」').toHaveCount(0);
});

test('不去了讓別天的行程也跟著變：復原列接「；別天跟著變了：…」講是哪一天、變了什麼；復原之後別天也回來', async ({ page }) => {
  await startWithPack(page);
  const before = await snapshot(page);

  await pressOnStop(page, D1, N.dinnerA, T.remove);
  await settled(page);
  // 第一天少了晚餐、引擎重排之後不再排順路小店，第四天引擎能挑的店跟著不一樣（引擎的排法改了這一句會變：以實際畫面為準、照實改）
  await expect(undoBar(page), '按了「不去了」之後的復原列').toHaveText(undoLine(
    `${SAY.removed(N.dinnerA, DAY1)}；別天跟著變了：${DAY4} ${N.cafeG} 排不進了、${N.cafeH} 排進來了、多了引擎排的 ${N.onway}、順序也變了`,
  ));
  await expect(stopCard(page, D1, N.dinnerA), '晚餐店甲那張卡').toHaveCount(0);
  await expect(stopCard(page, D4, N.onway), '第四天多了引擎排的順路小店').toBeVisible();
  await expect(stopCard(page, D4, N.cafeH), '第四天咖啡廳辛排進來了').toBeVisible();
  await expect(stopCard(page, D4, N.cafeG), '第四天咖啡廳庚排不進了').toHaveCount(0);
  await expectDays(page, before, '復原列沒提到的日子不變', [D2, D3]);

  await pressUndo(page);
  await expectDays(page, before, '按了「復原」之後四天都回到原樣');
});

test('引擎排進來的順路站：卡上寫是引擎排的、只有「不去了」沒有「換一家」；按了之後那一家不再排回這天、也沒有別的順路站，重新整理後也一樣。主行程那一站只有「換一家」沒有「不去了」', async ({ page }) => {
  // 這一條驗得到的是「按掉的那一家不再出現」：基本世界第一天除了順路小店沒有第二家引擎會排的店，「這天不要再排這一種」要看下一條（那天同時有兩家）
  await startWithPack(page);
  const onway = stopCard(page, D1, N.onway);
  await expect(onway.getByText(SAY.onTheWay, { exact: true }), '順路小店卡上那一句').toBeVisible();
  await expect(onway.getByRole('button', { name: T.remove, exact: true }), '引擎排的站有「不去了」').toBeVisible();
  await expect(onway.getByRole('button', { name: T.swap, exact: true }), '引擎排的站沒有「換一家」').toHaveCount(0);
  const anchor = stopCard(page, D1, N.museum);
  await expect(anchor.getByRole('button', { name: T.swap, exact: true }), '主行程有「換一家」').toBeVisible();
  await expect(anchor.getByRole('button', { name: T.remove, exact: true }), '主行程沒有「不去了」').toHaveCount(0);
  const plain = stopCard(page, D1, N.garden);
  await expect(plain.getByRole('button', { name: T.swap, exact: true }), '一般的站有「換一家」').toBeVisible();
  await expect(plain.getByRole('button', { name: T.remove, exact: true }), '一般的站有「不去了」').toBeVisible();

  await pressOnStop(page, D1, N.onway, T.remove);
  await settled(page);
  await expect(undoBar(page), '按了「不去了」之後的復原列').toHaveText(undoLine(SAY.removed(N.onway, DAY1)));
  const rejected = async (when) => {
    await expect(stopCard(page, D1, N.onway), `${when}：順路小店不在第一天`).toHaveCount(0);
    await expect(dayBlock(page, D1).getByText(SAY.onTheWay, { exact: true }), `${when}：第一天沒有別的順路站頂進來`).toHaveCount(0);
    const names = await stopNames(page, D1);
    for (const pick of BASE.PICKS[D1]) expect(names, `${when}：他勾的 ${pick.name_zh} 還在`).toContain(pick.name_zh);
  };
  await rejected('按了之後');

  await reloadOk(page);
  await planReady(page);
  await rejected('重新整理之後');
});

test('引擎排進來填空檔的站：卡上寫「引擎排進來填空檔的站…」、只有「不去了」；按其中一家的「不去了」＝這天不要引擎再排這一種——同一天另一家引擎排的也拿掉、沒有新的頂進來，他勾的站都在、別天不動；重新整理後也一樣', async ({ page }) => {
  // 小鎮二訪（world/second.world.mjs）第一天只勾四站，引擎排了兩家填空檔的站（咖啡廳戊、庭園）。同一天有兩家引擎排的站，才驗得到「引擎記得他拒絕過這一種」：
  // 只記得按掉的是哪一家的話，另一家還在、空出來的位置還可能再補一家。
  const { D1: S1, D2: S2 } = SECOND;
  const DAY = dateLabel(S1);
  await startWithPack(page, 'second', SECOND.TRIP_NAME);
  const before = await snapshot(page, [S1, S2]);
  expect(before[S1].map((s) => s.name), '按之前第一天：引擎挑的早餐、他勾的四站、兩家填空檔的站').toEqual([N.bfA, N.cafeE, N.lunchA, N.museum, N.cafeA, N.garden, N.dinnerA]);
  for (const name of [N.cafeE, N.garden]) {
    const card = stopCard(page, S1, name);
    await expect(card.getByText(SAY.filler, { exact: true }), `${name} 卡上那一句（引擎排進來填空檔的站）`).toBeVisible();
    await expect(card.getByRole('button', { name: T.remove, exact: true }), `${name}：引擎排的站有「不去了」`).toBeVisible();
    await expect(card.getByRole('button', { name: T.swap, exact: true }), `${name}：引擎排的站沒有「換一家」`).toHaveCount(0);
  }

  await pressOnStop(page, S1, N.garden, T.remove);
  await settled(page);
  await expect(undoBar(page), '按了「不去了」之後的復原列').toHaveText(undoLine(SAY.removed(N.garden, DAY)));
  const rejected = async (when) => {
    await expect(stopCard(page, S1, N.garden), `${when}：按掉的庭園不在這天`).toHaveCount(0);
    await expect(stopCard(page, S1, N.cafeE), `${when}：同一天另一家引擎排的（咖啡廳戊）也不排了`).toHaveCount(0);
    await expect(dayBlock(page, S1).getByText(SAY.filler, { exact: true }), `${when}：這天沒有任何引擎排進來填空檔的站（沒有新的頂進來）`).toHaveCount(0);
    await expect(dayBlock(page, S1).getByText(SAY.onTheWay, { exact: true }), `${when}：這天也沒有引擎排的順路站`).toHaveCount(0);
    // 只剩引擎挑的早餐與他勾的四站（沒有站可以填早上的空檔，早餐與出門跟著晚）
    await expectStops(page, S1, [
      { time: '09:30–10:00', name: N.bfA }, { time: '11:00–12:00', name: N.lunchA }, { time: '12:06–14:06', name: N.museum }, { time: '14:15–15:45', name: N.cafeA }, { time: '17:00–18:30', name: N.dinnerA },
    ], `${when}：這天只剩引擎挑的早餐與他勾的四站`);
    await expectStops(page, S2, before[S2], `${when}：第二天不動（那一天引擎排的兩家照舊）`);
  };
  await rejected('按了之後');

  await reloadOk(page);
  await planReady(page, SECOND.TRIP_NAME);
  await rejected('重新整理之後');
});

test('釘住的日子按「不去了」：只少那一站、其餘各站先後不動、那天還是照調過的順序排；連做了兩個動作，「復原」只回最後那一個', async ({ page }) => {
  await startWithPack(page);
  await swapTo(page, D1, N.dinnerA, N.izakaya);   // 第一個動作：換一家，第一天從此釘住
  await expect(pinnedNote(page, D1), '換了一家之後第一天釘住').toBeVisible();
  const pinned = await stopNames(page, D1);
  expect(pinned, '釘住的那一版有庭園與居酒屋').toEqual(expect.arrayContaining([N.garden, N.izakaya]));

  await pressOnStop(page, D1, N.garden, T.remove);   // 第二個動作
  await settled(page);
  await expect(undoBar(page), '復原列只講最後一個動作').toHaveText(undoLine(SAY.removed(N.garden, DAY1)));
  await expectStops(page, D1, pinned.filter((name) => name !== N.garden), '釘住的日子按了「不去了」：原順序只少庭園');
  await expect(pinnedNote(page, D1), '按了「不去了」那天還是釘住的').toBeVisible();

  await pressUndo(page);
  // 回到第一個動作做完的樣子：庭園回來、居酒屋還在（換一家沒有被復原）
  await expectStops(page, D1, pinned, '按了「復原」：只回最後一個動作（庭園回來、換進來的居酒屋還在）');
  await expect(pinnedNote(page, D1), '復原之後那天還是釘住的').toBeVisible();
  await expect(undoBar(page), '復原只有一次：按過就沒有復原列了').toHaveCount(0);
});

// ── 復原列的「關閉」──

test('復原列的「關閉」：只把那一列收掉、不復原——那一站還是不在，重新整理後也不在', async ({ page }) => {
  await startWithPack(page);
  const before = await stopNames(page, D1);
  await pressOnStop(page, D1, N.barA, T.remove);
  await settled(page);
  await expect(undoBar(page), '按了「不去了」之後的復原列').toHaveText(undoLine(SAY.removed(N.barA, DAY1)));

  await undoBar(page).getByRole('button', { name: T.close, exact: true }).click();
  await expect(undoBar(page), '按了「關閉」復原列收掉').toHaveCount(0);
  const withoutBar = before.filter((name) => name !== N.barA);   // 酒吧甲是最後一站：拿掉之後其餘各站照舊
  await expectStops(page, D1, withoutBar, '按了「關閉」不是復原：酒吧甲還是不在');
  await expect(dayBlock(page, D1).getByText(SAY.noNight, { exact: true }), '少了夜間站，日期下面多一句').toBeVisible();

  await reloadOk(page);
  await planReady(page);
  await expectStops(page, D1, withoutBar, '重新整理之後酒吧甲還是不在');
});

test('按了「復原」之後重新整理：還是復原後的樣子（那一站在、四天跟動作前一樣），設定頁寫「本機改動：沒有」', async ({ page }) => {
  await startWithPack(page);
  const before = await snapshot(page);
  await pressOnStop(page, D1, N.garden, T.remove);
  await settled(page);
  await expect(undoBar(page), '按了「不去了」之後的復原列').toHaveText(undoLine(SAY.removed(N.garden, DAY1)));
  await expect(stopCard(page, D1, N.garden), '按了「不去了」之後庭園那張卡').toHaveCount(0);
  await pressUndo(page);
  await expectDays(page, before, '按了「復原」之後回到原樣');

  // 復原也要存進這支裝置：只改畫面的話，重新整理之後讀回來的是「不去了」那一版
  await reloadOk(page);
  await planReady(page);
  await expect(stopCard(page, D1, N.garden), '復原之後重新整理：庭園還在第一天').toBeVisible();
  await expectDays(page, before, '復原之後重新整理：四天還是動作前的樣子');
  await expect(undoBar(page), '重新整理之後沒有復原列').toHaveCount(0);
  await gotoTab(page, T.tabs.settings);
  await expect(editsLine(page), '復原之後重新整理，設定頁那一行').toHaveText(SAY.edits(SAY.editsNone));
});

// ── 換一家 ──

test('晚餐那一站按「換一家」：最上面寫「晚餐換一家」，只列能當晚餐的店——美食街旁晚上還開著的咖啡廳不列（它在咖啡廳的清單上）；每家有多繞幾分與簡介，不是吃的店多一行「可以當晚餐：…」；再按一次「換一家」清單收起', async ({ page }) => {
  await startWithPack(page, 'plan-edit', PE.TRIP_NAME);
  // 先看那家咖啡廳「列得出來」：同一天下午的咖啡廳甲（不是哪一餐的站）的清單上有它
  const cafeList = await openSwap(page, D1, N.cafeA);
  await expect(swapOption(cafeList, NIGHT_CAFE), '咖啡廳甲的換一家清單上的深夜咖啡廳').toBeVisible();

  const dinner = stopCard(page, D1, N.dinnerA);
  const list = await openSwap(page, D1, N.dinnerA);
  await expect(list.getByText(SAY.swapTitle('晚餐'), { exact: true }), '清單最上面那一句').toBeVisible();
  // 就這三家、照這個先後：還沒排的在前，別天已經排了的在後
  await expect(list.getByRole('button'), '晚餐的換一家清單列的店').toHaveText([new RegExp(`^${N.dinnerE} `), new RegExp(`^${N.izakaya} `), new RegExp(`^${N.dinnerB}`)]);
  await expect(swapOption(list, NIGHT_CAFE), '晚餐的清單不列咖啡廳').toHaveCount(0);

  const food = swapOption(list, N.dinnerE);
  await expect(food.getByText(SAY.detour(2), { exact: true }), '晚餐店戊多繞幾分').toBeVisible();
  await expect(food.getByText(`${N.dinnerE}的簡介`, { exact: true }), '晚餐店戊的簡介').toBeVisible();
  await expect(food.getByText(/^可以當晚餐：/), '吃的店沒有另外的說明').toHaveCount(0);
  const bar = swapOption(list, N.izakaya);
  await expect(bar.getByText(SAY.mealNote('晚餐', '串燒與釜飯，吃得飽'), { exact: true }), '居酒屋（不是吃的店型、卻能當晚餐）多的那一行').toBeVisible();
  await expect(bar.getByText('居酒屋的導讀', { exact: true }), '居酒屋的簡介（用導讀的那一句）').toBeVisible();

  await dinner.getByRole('button', { name: T.swap, exact: true }).click();
  await expect(dinner.getByText(SAY.swapTitle('晚餐'), { exact: true }), '再按一次「換一家」清單收起').toHaveCount(0);
  await expect(swapOption(cafeList, NIGHT_CAFE), '別張卡開著的清單不受影響').toBeVisible();
});

test('換一家選了一家：換進來的店在原本那一站的位置、其餘各站先後不變、後面的時刻順延；日期下面出現「這天照你調過的順序排」＋「讓引擎重排這天」；復原列「已把 … 的 A 換成 B」；別天不變；復原回原樣', async ({ page }) => {
  await startWithPack(page);
  const before = await snapshot(page);
  const at = before[D1].findIndex((s) => s.name === N.dinnerA);
  expect(before[D1].slice(at).map((s) => s.name), '按之前第一天最後兩站').toEqual([N.dinnerA, N.barA]);
  await expect(pinnedNote(page, D1), '按之前第一天沒釘住').toHaveCount(0);

  await swapTo(page, D1, N.dinnerA, N.izakaya);
  await expect(undoBar(page), '換了之後的復原列').toHaveText(undoLine(SAY.swapped(N.dinnerA, N.izakaya, DAY1)));
  // 前面七站連時刻都不變；居酒屋待 120 分（晚餐店甲 90 分）、走過去多 2 分，後面的酒吧甲跟著晚
  await expectStops(page, D1, [...before[D1].slice(0, at), { time: '17:53–19:53', name: N.izakaya }, { time: '19:56–21:56', name: N.barA }], '換了之後：居酒屋在晚餐店甲原本的位置、其餘先後不變');
  await expect(pinnedNote(page, D1), '換了之後第一天變成釘住的日子').toBeVisible();
  await expect(unpinKey(page, D1), '「讓引擎重排這天」那顆鍵').toBeVisible();
  for (const date of [D2, D3, D4]) await expect(pinnedNote(page, date), `${dateLabel(date)} 沒有被釘住`).toHaveCount(0);
  await expectDays(page, before, '換了第一天的一站，別天不變', [D2, D3, D4]);

  await pressUndo(page);
  await expect(undoBar(page), '按了「復原」之後復原列收掉').toHaveCount(0);
  await expectDays(page, before, '按了「復原」之後回到原樣');
  await expect(pinnedNote(page, D1), '復原之後第一天回到沒釘住').toHaveCount(0);
});

test('不是哪一餐的站（下午的咖啡廳）按「換一家」：清單沒有餐別那一句、列的是同店型；換了之後後面的時刻跟著提早、這天多出一句黃字，復原列接「；這天多 1 句提醒」；復原回原樣', async ({ page }) => {
  await startWithPack(page, 'plan-edit', PE.TRIP_NAME);
  const before = await snapshot(page);
  const at = before[D1].findIndex((s) => s.name === N.cafeA);
  const backtrack = stopCard(page, D1, N.dinnerA).getByText(`到 ${N.dinnerA} 這段走回頭路 1 分`, { exact: true });
  await expect(backtrack, '按之前晚餐店甲的卡上沒有黃字').toHaveCount(0);

  const list = await openSwap(page, D1, N.cafeA);
  await expect(list.getByText(/(早餐|午餐|晚餐)換一家/), '不是哪一餐：沒有餐別那一句').toHaveCount(0);
  await expect(list.getByRole('button'), '咖啡廳甲的換一家清單（就一家同店型的：店名、多繞幾分、簡介）').toHaveText([`${NIGHT_CAFE} ${SAY.detour(4)}${NIGHT_CAFE}的簡介`]);
  await chooseSwap(page, list, NIGHT_CAFE);

  await expect(undoBar(page), '換了之後的復原列').toHaveText(undoLine(`${SAY.swapped(N.cafeA, NIGHT_CAFE, DAY1)}${SAY.moreWarnings(1)}`));
  // 深夜咖啡廳待 60 分（咖啡廳甲 90 分）：後面三站原順序、時刻提早
  await expectStops(page, D1, [
    ...before[D1].slice(0, at),
    { time: '15:03–16:03', name: NIGHT_CAFE }, { time: '16:05–17:20', name: N.garden }, { time: '17:24–18:54', name: N.dinnerA }, { time: '18:58–20:58', name: N.barA },
  ], '換了之後：深夜咖啡廳在咖啡廳甲原本的位置、後面三站原順序提早');
  await expect(backtrack, '多出來的那一句黃字在晚餐店甲的卡上').toBeVisible();
  await expect(pinnedNote(page, D1), '換了之後第一天釘住').toBeVisible();

  await pressUndo(page);
  await expectDays(page, before, '按了「復原」之後回到原樣');
  await expect(backtrack, '復原之後那一句黃字不見了').toHaveCount(0);
});

test('換一家清單是空的那一站：照實寫——不是哪一餐「附近沒有同類型、順路又開著的店」；午餐那一站最上面仍寫「午餐換一家」，下面「附近沒有能當午餐、順路又開著的店」', async ({ page }) => {
  await startWithPack(page);
  const museum = await openSwap(page, D1, N.museum);
  await expect(museum, '博物館的清單整份就是那一句（沒有餐別那一句、沒有店）').toHaveText(SAY.noSwap);
  await expect(museum.getByRole('button'), '博物館的清單上的店').toHaveCount(0);

  const lunch = await openSwap(page, D1, N.lunchA);
  await expect(lunch.getByText(SAY.swapTitle('午餐'), { exact: true }), '午餐店甲的清單最上面那一句').toBeVisible();
  await expect(lunch.getByText(SAY.noSwapMeal('午餐'), { exact: true }), '午餐店甲的清單是空的時候那一句').toBeVisible();
  await expect(lunch.getByRole('button'), '午餐店甲的清單上的店').toHaveCount(0);
});

test('換一家選別天已經排了的店（挪過來）：那家帶小標「3/12（五）已排」、清單上方一行說明、那一列先講「選了：3/12（五）那一站改成 居酒屋」；選了之後這天原位置換掉，它原本那天那一站由引擎補上居酒屋（原話 #206）、其餘先後不變、也變成釘住的日子、沒有少晚餐；復原列括號「（從 3/12（五）挪過來，那天補上 居酒屋）」；補上的那一家卡上多一句來由；復原兩天都回去', async ({ page }) => {
  await startWithPack(page);
  const before = await snapshot(page);
  const at1 = before[D1].findIndex((s) => s.name === N.dinnerA);
  const at2 = before[D2].findIndex((s) => s.name === N.dinnerB);
  expect(before[D2].slice(at2).map((s) => s.name), '按之前第二天最後兩站').toEqual([N.dinnerB, N.barB]);
  const noDinner = dayBlock(page, D2).getByText(SAY.noDinner, { exact: true });
  await expect(noDinner, '按之前第二天有晚餐').toHaveCount(0);

  const list = await openSwap(page, D1, N.dinnerA);
  await expect(list.getByText(SAY.moveHint, { exact: true }), '清單上方那一行說明').toBeVisible();
  const elsewhere = swapOption(list, N.dinnerB);
  await expect(elsewhere.getByText(SAY.placedOn(DAY2), { exact: true }), '晚餐店乙的小標').toBeVisible();
  await expect(elsewhere.getByText(SAY.willFill(DAY2, N.izakaya), { exact: true }), '晚餐店乙那一列先講選了之後第二天那一站改成誰').toBeVisible();
  await expect(swapOption(list, N.dinnerE).getByText(/已排$/), '哪一天都還沒排的店沒有小標').toHaveCount(0);
  await expect(swapOption(list, N.dinnerE).getByText(/^選了：/), '哪一天都還沒排的店沒有「選了：…」那一行').toHaveCount(0);
  await elsewhere.click();
  await settled(page);

  await expect(undoBar(page), '挪過來之後的復原列').toHaveText(undoLine(`${SAY.swapped(N.dinnerA, N.dinnerB, DAY1)}${SAY.movedFilled(DAY2, N.izakaya)}`));
  // 這天：晚餐店乙在晚餐店甲原本的位置，前面七站連時刻都不變
  await expectStops(page, D1, [...before[D1].slice(0, at1), { time: '17:53–19:23', name: N.dinnerB }, { time: '19:27–21:27', name: N.barA }], '挪過來之後這天：晚餐店乙在晚餐店甲原本的位置');
  // 它原本那天：那一站的換一家清單上第一家還沒排的店是居酒屋（多繞 6 分；能當晚餐）——引擎把它補在晚餐店乙原本的位置，前面七站連時刻都不變；
  // 居酒屋待 120 分（晚餐店乙 90 分）、走過去少 1 分，後面的酒吧乙跟著晚（11-29 之前這裡是空著、多一句「今天沒排晚餐」：他說這件事要先修，原話 #206）
  await expectStops(page, D2, [...before[D2].slice(0, at2), { time: '17:28–19:28', name: N.izakaya }, { time: '19:31–21:31', name: N.barB }], '挪過來之後它原本那天：那一站補上居酒屋、其餘先後不變');
  await expect(noDinner, '第二天沒有少晚餐').toHaveCount(0);
  const filledNote = stopCard(page, D2, N.izakaya).getByText(SAY.refilledLead);
  await expect(filledNote, '補上的居酒屋卡上多一句來由').toBeVisible();
  await expect(filledNote, '那一句點名原本排在這個位置的晚餐店乙').toContainText(N.dinnerB);
  await expect(stopCard(page, D2, N.izakaya).getByRole('button', { name: T.swap, exact: true }), '補上的那一家有「換一家」').toBeVisible();
  await expect(stopCard(page, D2, N.izakaya).getByRole('button', { name: T.remove, exact: true }), '補上的那一家有「不去了」').toBeVisible();
  await expect(pinnedNote(page, D1), '這天釘住').toBeVisible();
  await expect(pinnedNote(page, D2), '它原本那天也釘住').toBeVisible();
  await expect(unpinKey(page, D2), '第二天的「讓引擎重排這天」').toBeVisible();
  await expectDays(page, before, '挪店只動這兩天，其餘不變', [D3, D4]);

  await pressUndo(page);
  await expectDays(page, before, '按了「復原」之後兩天都回到原樣');
  await expect(pinnedNote(page, D1), '復原之後第一天沒釘住').toHaveCount(0);
  await expect(pinnedNote(page, D2), '復原之後第二天沒釘住').toHaveCount(0);
  await expect(stopCard(page, D2, N.izakaya), '復原之後補上的居酒屋不在第二天').toHaveCount(0);
});

test('換一家選當天勾了但排不進的那一家：清單上有它（當天的店不帶日期小標）；選了它頂上那一站的位置，「今天排不進」就沒有東西了、被換掉的那一家也不會掉進去；復原回原樣', async ({ page }) => {
  await startWithPack(page);
  const before = await snapshot(page);
  const at = before[D4].findIndex((s) => s.name === N.cafeG);
  expect(before[D4].slice(at).map((s) => s.name), '按之前第四天最後兩站').toEqual([N.cafeG, N.dinnerD]);
  const droppedBlock = dayBlock(page, D4).getByText(/^今天排不進：\d+$/);
  await expect(droppedBlock, '按之前第四天有「今天排不進：1」').toHaveText(`${T.dropped}：1`);
  await expect((await openDropped(page, D4)).getByRole('listitem').filter({ hasText: N.cafeH }), '按之前咖啡廳辛在「今天排不進」').toBeVisible();

  const list = await openSwap(page, D4, N.cafeG);
  const own = swapOption(list, N.cafeH);
  await expect(own, '咖啡廳庚的換一家清單上有當天排不進的咖啡廳辛').toBeVisible();
  await expect(own.getByText(/(已排|勾了沒排進)$/), '當天的店不帶日期小標').toHaveCount(0);
  await own.click();
  await settled(page);

  await expect(undoBar(page), '換了之後的復原列').toHaveText(undoLine(SAY.swapped(N.cafeG, N.cafeH, DAY4)));
  await expectStops(page, D4, [...before[D4].slice(0, at), { time: '15:21–16:21', name: N.cafeH }, before[D4][at + 1]], '換了之後：咖啡廳辛在咖啡廳庚原本的位置、其餘先後不變');
  await expect(droppedBlock, '換了之後第四天沒有「今天排不進」').toHaveCount(0);
  await expect(pinnedNote(page, D4), '換了之後第四天釘住').toBeVisible();

  await pressUndo(page);
  await expectDays(page, before, '按了「復原」之後回到原樣');
  await expect(droppedBlock, '復原之後又是「今天排不進：1」').toHaveText(`${T.dropped}：1`);
});

// ── 讓引擎重排這天 ──

test('讓引擎重排這天：那天解除釘住、那一行小字消失、交回引擎重新排過，復原列「已讓引擎重排 …」；挪店時補上的那一家還在（它是一筆勾選，交回引擎不會又少晚餐）；別的釘住的日子不動；按「復原」又釘回原本調過的順序', async ({ page }) => {
  await startWithPack(page);
  await swapTo(page, D1, N.dinnerA, N.dinnerB);   // 把第二天的晚餐店乙挪到第一天：兩天都釘住，第二天那一站由引擎補上居酒屋
  const pinned = await snapshot(page);
  await expect(pinnedNote(page, D2), '挪店之後第二天釘住').toBeVisible();
  expect(pinned[D2].map((s) => s.name), '挪店之後第二天補上了居酒屋').toContain(N.izakaya);

  await unpinKey(page, D2).click();
  await settled(page);
  await expect(undoBar(page), '按了「讓引擎重排這天」之後的復原列').toHaveText(undoLine(SAY.unpinned(DAY2)));
  await expect(pinnedNote(page, D2), '第二天那一行小字消失').toHaveCount(0);
  await expect(unpinKey(page, D2), '第二天那顆鍵也收掉').toHaveCount(0);
  // 交回引擎：整天重新排過。補上的居酒屋是一筆勾選，還在（11-29 之前挪店不補站，交回引擎晚餐也補不回來——引擎自己不挑午晚餐）
  const after = await stopNames(page, D2);
  expect(after, '補上的居酒屋還在第二天').toContain(N.izakaya);
  await expect(dayBlock(page, D2).getByText(SAY.noDinner, { exact: true }), '交回引擎之後第二天還是有晚餐').toHaveCount(0);
  for (const pick of BASE.PICKS[D2]) if (pick !== P.dinnerB) expect(after, `第二天他勾的 ${pick.name_zh} 還在`).toContain(pick.name_zh);
  expect(after, '晚餐店乙已經挪到第一天，不會回到第二天').not.toContain(N.dinnerB);
  await expect(pinnedNote(page, D1), '第一天還是釘住的').toBeVisible();
  await expectDays(page, pinned, '只交回第二天，其餘不變', [D1, D3, D4]);

  await pressUndo(page);
  await expectDays(page, pinned, '按了「復原」之後回到調過的順序');
  await expect(pinnedNote(page, D2), '復原之後第二天又釘回去').toBeVisible();
  await expect(undoBar(page), '按了「復原」之後復原列收掉').toHaveCount(0);
});

test('讓引擎重排這天之後有他勾的站排不進：復原列接「；X 排不進了」，那一站出現在「今天排不進」；復原之後回到調過的順序', async ({ page }) => {
  await startWithPack(page);
  await swapTo(page, D4, N.cafeG, N.bfCafe);   // 第四天的咖啡廳庚換成晨間喫茶：照調過的順序排得下
  await expect(undoBar(page), '換了之後的復原列').toHaveText(undoLine(`${SAY.swapped(N.cafeG, N.bfCafe, DAY4)}${SAY.moreWarnings(1)}`));
  const pinned = await snapshot(page);
  await expect(stopCard(page, D4, N.bfCafe), '換進來的晨間喫茶').toBeVisible();

  await unpinKey(page, D4).click();
  await settled(page);
  await expect(undoBar(page), '按了「讓引擎重排這天」之後的復原列').toHaveText(undoLine(`${SAY.unpinned(DAY4)}${SAY.fell(N.bfCafe)}`));
  await expect(pinnedNote(page, D4), '第四天那一行小字消失').toHaveCount(0);
  await expect(stopCard(page, D4, N.bfCafe), '晨間喫茶不在行程裡了').toHaveCount(0);
  await expect((await openDropped(page, D4)).getByRole('listitem').filter({ hasText: N.bfCafe }), '「今天排不進」清單上的晨間喫茶').toBeVisible();

  await pressUndo(page);
  await expectDays(page, pinned, '按了「復原」之後回到調過的順序');
  await expect(pinnedNote(page, D4), '復原之後第四天又釘回去').toBeVisible();
});

test('讓引擎重排這天之後重新整理：那天還是交回引擎排的樣子——沒有釘回去、沒有「這天照你調過的順序排」，四天跟按完時一樣', async ({ page }) => {
  await startWithPack(page);
  await swapTo(page, D1, N.dinnerA, N.izakaya);   // 換一家：第一天從此釘住
  await expect(pinnedNote(page, D1), '換了一家之後第一天釘住').toBeVisible();

  await unpinKey(page, D1).click();
  await settled(page);
  await expect(undoBar(page), '按了「讓引擎重排這天」之後的復原列').toHaveText(undoLine(SAY.unpinned(DAY1)));
  await expect(pinnedNote(page, D1), '按了之後第一天那一行小字消失').toHaveCount(0);
  const after = await snapshot(page);
  expect(after[D1].map((s) => s.name), '交回引擎之後換進來的居酒屋還在第一天（換一家沒有被取消）').toContain(N.izakaya);

  // 解除釘住也要存進這支裝置：只改畫面的話，重新整理之後讀回來的還是釘住的那一版
  await reloadOk(page);
  await planReady(page);
  await expect(pinnedNote(page, D1), '重新整理之後第一天還是沒釘住').toHaveCount(0);
  await expect(unpinKey(page, D1), '重新整理之後第一天沒有「讓引擎重排這天」那顆鍵').toHaveCount(0);
  await expectDays(page, after, '重新整理之後四天跟按完時一樣');
});

// ── 改動存在這支裝置 ──

test('改動存在這支裝置：挪店之後重新整理，兩天的改動（含引擎補上的那一家與它卡上那一句）與「這天照你調過的順序排」都還在、復原列不留；設定頁寫「本機改動：2 天有改」', async ({ page }) => {
  // 基本世界這兩天的早餐是引擎挑的、引擎重排時會順手存檔：「動作自己有沒有存」在這裡驗不到，那一件在 plan-refill.spec.mjs 用沒有早餐店的世界驗
  await startWithPack(page);
  const packed = await snapshot(page);
  await swapTo(page, D1, N.dinnerA, N.dinnerB);
  const edited = await snapshot(page);
  expect(edited[D1], '挪店之後第一天跟打包那一版不一樣').not.toEqual(packed[D1]);
  expect(edited[D2], '挪店之後第二天跟打包那一版不一樣').not.toEqual(packed[D2]);
  expect(edited[D2].map((s) => s.name), '挪店之後第二天補上了居酒屋').toContain(N.izakaya);
  await expect(undoBar(page), '挪店之後有復原列').toBeVisible();

  await reloadOk(page);
  await planReady(page);
  await expectDays(page, edited, '重新整理之後改動還在');
  const filledNote = stopCard(page, D2, N.izakaya).getByText(SAY.refilledLead);
  await expect(filledNote, '重新整理之後補上的居酒屋卡上那一句還在').toBeVisible();
  await expect(filledNote, '重新整理之後那一句還是點名晚餐店乙').toContainText(N.dinnerB);
  await expect(pinnedNote(page, D1), '重新整理之後第一天還是釘住的').toBeVisible();
  await expect(pinnedNote(page, D2), '重新整理之後第二天還是釘住的').toBeVisible();
  await expect(undoBar(page), '重新整理之後不能再復原那個動作').toHaveCount(0);

  await gotoTab(page, T.tabs.settings);
  await expect(editsLine(page), '設定頁那一行').toContainText(SAY.edits(SAY.editsDays(2)));
  await expect(resetKey(page), '設定頁的還原鍵').toBeVisible();
});

test('還原成打包版：沒改過時設定頁寫「本機改動：沒有」、沒有還原鍵；改了之後按第一下只變成「再按一次就還原」，再按一下才還原——規劃頁回到打包那一版、不再釘住，重新整理後也是', async ({ page }) => {
  await openApp(page);
  await loadPack(page);
  await expect(editsLine(page), '剛收包、還沒改過').toHaveText(SAY.edits(SAY.editsNone));
  await expect(resetKey(page), '沒改過就沒有還原鍵').toHaveCount(0);
  await gotoPlan(page, BASE.TRIP_NAME);
  await settled(page);
  const packed = await snapshot(page);

  await swapTo(page, D1, N.dinnerA, N.izakaya);
  await expect(stopCard(page, D1, N.izakaya), '換進來的居酒屋').toBeVisible();
  await gotoTab(page, T.tabs.settings);
  await expect(editsLine(page), '改了一天之後設定頁那一行').toContainText(SAY.edits(SAY.editsDays(1)));

  await resetKey(page).click();
  await expect(confirmKey(page), '第一下：鍵上的字變成「再按一次就還原」').toBeVisible();
  await expect(editsLine(page), '第一下還沒還原').toContainText(SAY.edits(SAY.editsDays(1)));
  await confirmKey(page).click();
  await expect(editsLine(page), '第二下才還原').toHaveText(SAY.edits(SAY.editsNone));
  await expect(packStatus(page), '還原之後設定頁那一句').toHaveText(SAY.restored);
  await expect(resetKey(page), '還原之後沒有還原鍵').toHaveCount(0);

  await gotoPlan(page, BASE.TRIP_NAME);
  await settled(page);
  await expectDays(page, packed, '還原之後規劃頁回到打包那一版');
  await expect(pinnedNote(page, D1), '還原之後第一天不再釘住').toHaveCount(0);
  await expect(undoBar(page), '還原之後沒有復原列').toHaveCount(0);

  // 這裡的重新整理在基本世界驗不到「還原有沒有把存著的改動刪掉」（原因寫在下一條）：留著是驗重新整理之後畫面沒有別的東西跑出來
  await reloadOk(page);
  await planReady(page);
  await expectDays(page, packed, '還原之後重新整理還是打包那一版');
});

test('還原成打包版之後重新整理還是打包那一版（在引擎不會順手存檔的旅程上驗）：改了兩天（不去了、排到別天）→ 設定頁「本機改動：2 天有改」→ 還原 → 四天回到打包那一版、「本機改動：沒有」，重新整理後也是', async ({ page }) => {
  // 為什麼換一包：基本世界 3/11、3/12 的早餐是引擎挑的，引擎每次重排會把「這天挑了哪一家早餐」記回旅程、順手存一次——
  // 還原那一下就算忘了刪掉存著的改動，也會被那一次存檔蓋成「沒有改動」，上一條的重新整理在基本世界一定會過。
  // 河岸四日（world/plan-insert.world.mjs）沒有早餐店、也沒有引擎會自己排進來的店：存著的改動刪不刪，完全看「還原成打包版」自己。
  const PI_DAYS = [PI.D1, PI.D2, PI.D3, PI.D4];
  const M = { garden: PI.P.gardenN.name_zh, cafe: PI.P.cafe2.name_zh };
  await startWithPack(page, 'plan-insert', PI.TRIP_NAME);
  await expect(page.getByText(/^引擎先挑的早餐/), '這一包沒有引擎挑的早餐（有的話這一條驗不到還原有沒有把存著的改動刪掉：換一個沒有的世界）').toHaveCount(0);
  const packed = await snapshot(page, PI_DAYS);
  expect(packed[PI.D1].map((s) => s.name), '打包那一版 5/6 有花園').toContain(M.garden);

  // 改兩天：5/6 不去花園；5/7 排不進的巷口咖啡排到別天（落在 5/6）
  await pressOnStop(page, PI.D1, M.garden, T.remove);
  await settled(page);
  await expect(undoBar(page), '按了「不去了」之後的復原列').toHaveText(undoLine(SAY.removed(M.garden, dateLabel(PI.D1))));
  const dropped = await openDropped(page, PI.D2);
  const deferKey = dropped.getByRole('listitem').filter({ has: page.getByText(M.cafe, { exact: true }) }).getByRole('button', { name: T.defer, exact: true });
  await expect(deferKey, `5/7「今天排不進」清單上 ${M.cafe} 的「${T.defer}」`).toBeVisible();
  await deferKey.click();
  await settled(page);
  await expect(undoBar(page), '按了「排到別天」之後的復原列').toHaveText(undoLine(`${M.cafe} 已排到 ${dateLabel(PI.D1)}`));
  const edited = await snapshot(page, PI_DAYS);
  expect(edited[PI.D1].map((s) => s.name), '改了之後 5/6：花園不在、巷口咖啡排進來').toEqual(expect.arrayContaining([M.cafe]));
  expect(edited[PI.D1].map((s) => s.name), '改了之後 5/6 沒有花園').not.toContain(M.garden);

  await gotoTab(page, T.tabs.settings);
  await expect(editsLine(page), '改了兩天之後設定頁那一行').toContainText(SAY.edits(SAY.editsDays(2)));
  await resetKey(page).click();
  await expect(confirmKey(page), '第一下：鍵上的字變成「再按一次就還原」').toBeVisible();
  await confirmKey(page).click();
  await expect(editsLine(page), '第二下才還原').toHaveText(SAY.edits(SAY.editsNone));
  await expect(packStatus(page), '還原之後設定頁那一句').toHaveText(SAY.restored);

  await gotoPlan(page, PI.TRIP_NAME);
  await settled(page);
  await expectDays(page, packed, '還原之後規劃頁回到打包那一版', PI_DAYS);

  await reloadOk(page);
  await planReady(page, PI.TRIP_NAME);
  await expectDays(page, packed, '還原之後重新整理還是打包那一版（存著的改動真的刪掉了）', PI_DAYS);
  await gotoTab(page, T.tabs.settings);
  await expect(editsLine(page), '還原之後重新整理，設定頁那一行').toHaveText(SAY.edits(SAY.editsNone));
  await expect(resetKey(page), '還原之後重新整理，沒有還原鍵').toHaveCount(0);
});

test.describe('要快轉計時器的那一條', () => {
  // 那顆鍵按了第一下之後過 4 秒自己解除（src/ui/settings.js）：真的等太久，用 Playwright 的假時鐘快轉。照 fixtures.mjs 的說明這一條不釘 Date（now: null）、改用 page.clock。
  test.use({ now: null });

  test('還原成打包版按了一下之後過了幾秒沒按第二下：鍵自己回到「還原成打包版」、沒有還原；之後再按一下只是重新問一次', async ({ page }) => {
    await page.clock.install({ time: atLocal(DEFAULT_NOW) });
    await startWithPack(page);
    await swapTo(page, D1, N.dinnerA, N.izakaya);
    await gotoTab(page, T.tabs.settings);
    await expect(editsLine(page), '改了一天之後設定頁那一行').toContainText(SAY.edits(SAY.editsDays(1)));

    await resetKey(page).click();
    await expect(confirmKey(page), '第一下：鍵上的字變成「再按一次就還原」').toBeVisible();
    await page.clock.fastForward(5000);
    await expect(resetKey(page), '過了五秒：鍵回到「還原成打包版」').toBeVisible();
    await expect(confirmKey(page), '過了五秒：「再按一次就還原」不見了').toHaveCount(0);
    await expect(editsLine(page), '過了五秒：沒有還原').toContainText(SAY.edits(SAY.editsDays(1)));

    await resetKey(page).click();
    await expect(confirmKey(page), '隔太久的那一下不算第二下，只是重新問一次').toBeVisible();
    await expect(editsLine(page), '隔太久的那一下沒有還原').toContainText(SAY.edits(SAY.editsDays(1)));
    await gotoPlan(page, BASE.TRIP_NAME);
    await settled(page);
    await expect(stopCard(page, D1, N.izakaya), '換進來的居酒屋還在').toBeVisible();
  });
});

test('同一包再按一次「更新」：規劃頁的改動還在；收了比較新的包：改動丟掉、行程換成新包的（第三天少了新包拿掉的那一站）、設定頁「本機改動：沒有」、規劃頁頂端一句「旅程更新過了，上一版的改動已丟掉」（可以關掉、重新整理後不再出現）', async ({ page }) => {
  const removedInNewer = NEWER.REMOVED.name_zh;   // 在桌機改過重打的那一版，第三天拿掉的那一站
  await startWithPack(page);
  const packed = await snapshot(page);
  await expect(stopCard(page, D3, removedInNewer), `舊的那一包第三天有${removedInNewer}`).toBeVisible();
  await swapTo(page, D1, N.dinnerA, N.izakaya);
  const edited = await snapshot(page);

  await loadPack(page);   // 同一包（打包時間相同）
  await expect(editsLine(page), '同一包再更新一次之後設定頁那一行').toContainText(SAY.edits(SAY.editsDays(1)));
  await gotoPlan(page, BASE.TRIP_NAME);
  await settled(page);
  await expectDays(page, edited, '同一包再更新一次：改動還在');
  await expect(pinnedNote(page, D1), '同一包再更新一次：第一天還是釘住的').toBeVisible();
  await expect(noticeBar(page), '同一包：沒有「上一版的改動已丟掉」那一句').toHaveCount(0);
  await expect(stopCard(page, D3, removedInNewer), `同一包再更新一次：第三天的${removedInNewer}還在`).toBeVisible();

  await loadPack(page, 'base-newer');   // 在桌機改過、重新打包的那一版
  await expect(editsLine(page), '收了比較新的包之後設定頁那一行').toHaveText(SAY.edits(SAY.editsNone));
  await gotoPlan(page, BASE.TRIP_NAME);
  await settled(page);
  await expect(noticeBar(page), '收了比較新的包：規劃頁頂端那一句').toHaveText(`${SAY.editsDropped}${T.close}`);
  await expect(undoBar(page), '收了比較新的包：沒有復原列').toHaveCount(0);
  await expectStops(page, D1, packed[D1], '收了比較新的包：第一天回到打包的樣子（新包只動了第三天）');
  await expect(pinnedNote(page, D1), '收了比較新的包：第一天不再釘住').toHaveCount(0);
  // 畫面上的行程真的換成新包的：新包第三天拿掉的那一站不在了（只丟掉改動、行程卻還是舊包的話，這一站還在）
  await expect(stopCard(page, D3, removedInNewer), `收了比較新的包：第三天沒有${removedInNewer}了`).toHaveCount(0);

  await noticeBar(page).getByRole('button', { name: T.close, exact: true }).click();
  await expect(noticeBar(page), '那一句按「關閉」收掉').toHaveCount(0);
  await reloadOk(page);
  await planReady(page);
  await expect(noticeBar(page), '重新整理之後不再講那一句').toHaveCount(0);
  await expectStops(page, D1, packed[D1], '重新整理之後第一天還是打包的樣子');
  await expect(stopCard(page, D3, removedInNewer), `重新整理之後第三天還是沒有${removedInNewer}`).toHaveCount(0);
});

// ── 正在重排… ──

/**
 * 「正在重排…」只在畫面上停一個畫格加重排那幾十毫秒，從外面用 locator 斷言追不上（11-29 試過：按完馬上斷言，10 次 10 次都看不到）。
 * 改成在頁面裡每一個畫格（requestAnimationFrame：瀏覽器要畫下一格的那一刻）看一次頂端是哪一種列、連續相同的只記一次，測試再讀那份紀錄來斷言。
 * 不動 App 的計時器與畫格，量到的就是真的先後。認那一列用的是畫面上的字（「正在重排…」那一句、「復原」那顆鍵），不用樣式名。
 */
async function watchTopBar(page) {
  await page.evaluate(([working, undo]) => {
    const log = (window.__e2eTopBar = []);
    const has = (tag, text) => [...document.querySelectorAll(tag)].some((node) => node.textContent === text);
    const tick = () => {
      const now = has('span', working) ? working : has('button', undo) ? '復原列' : '沒有列';
      if (log[log.length - 1] !== now) log.push(now);
      window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
  }, [T.working, T.undo]);
}
/** 做一個動作，斷言這段期間每一個畫格頂端那一列依序是 expected（例：['沒有列', '正在重排…', '復原列']）。 */
async function expectTopBar(page, what, act, expected) {
  await page.evaluate(() => { window.__e2eTopBar.length = 0; });
  await expect.poll(() => page.evaluate(() => window.__e2eTopBar.join(' → ')), { message: `按「${what}」之前頂端那一列` }).toBe(expected[0]);
  await act();
  await settled(page);
  await expect.poll(() => page.evaluate(() => window.__e2eTopBar.join(' → ')), { message: `按了「${what}」之後，每一個畫格頂端那一列依序是` }).toBe(expected.join(' → '));
}

test('會重排的動作按下去先畫出「正在重排…」再出結果：不去了、復原、換一家、讓引擎重排這天都是', async ({ page }) => {
  await startWithPack(page);
  await watchTopBar(page);

  await expectTopBar(page, '不去了', () => pressOnStop(page, D1, N.garden, T.remove), ['沒有列', T.working, '復原列']);
  await expect(undoBar(page), '按了「不去了」之後的復原列').toHaveText(undoLine(SAY.removed(N.garden, DAY1)));

  await expectTopBar(page, '復原', () => undoBar(page).getByRole('button', { name: T.undo, exact: true }).click(), ['復原列', T.working, '沒有列']);
  await expect(stopCard(page, D1, N.garden), '復原之後庭園回來').toBeVisible();

  const list = await openSwap(page, D1, N.dinnerA);
  await expect(swapOption(list, N.izakaya), `換一家清單上要有「${N.izakaya}」`).toBeVisible();
  await expectTopBar(page, '換一家', () => swapOption(list, N.izakaya).click(), ['沒有列', T.working, '復原列']);
  await expect(undoBar(page), '換了之後的復原列').toHaveText(undoLine(SAY.swapped(N.dinnerA, N.izakaya, DAY1)));

  await expectTopBar(page, '讓引擎重排這天', () => unpinKey(page, D1).click(), ['復原列', T.working, '復原列']);
  await expect(undoBar(page), '按了「讓引擎重排這天」之後的復原列').toHaveText(undoLine(SAY.unpinned(DAY1)));
});
