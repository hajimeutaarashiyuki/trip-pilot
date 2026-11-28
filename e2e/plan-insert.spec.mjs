// 規劃頁（底部的「整趟」）把路旁的店加進行程：走廊清單（每一段路旁的「經過 N 家」／長段的提示鍵：展開、收合、「我進去了」）與「升級成站」（安插：排得下直接插，排不下在那一家底下跳一組選項）。
// 依據：原話 #57、#124（走廊清單）、#192（升級成站是安插，原本的行程不刪）、#193（選項要有簡介）、#194（排不下就跳一組選項問要壓縮哪一站或砍掉）；畫面規格在文件倉庫 DESIGN.md §1.9、§8 第 1 項。
// 測的是 app 4a0b82f 這一版真正的行為，畫面上的字照 src/ui/text.js 逐字寫（spec 不 import src/）。
//
// 流程清單（一條流程至少一條測試；每一條都在暫存夾的複本上把功能改壞看過它紅）：
//   走廊清單　　　 1 每一段路旁的「經過 N 家」：按了展開（每家有店名、店型、進去約幾分、離路線幾公尺、一行簡介、兩顆鍵），再按一次收合
//   　　　　　　　 2 走 10 分以上的那一段是整行的提示鍵「這段走 N 分，經過 X、Y 等 N 家，可升級」：一樣展開、收合
//   　　　　　　　 3 「我進去了」：那一列變成「進去過了」、清單還開著；重新整理後還記得，進去那天之後的日子那一段不再列它
//   升級成站　　　 4 排得下：插在兩站之間、原本每一站都在而且先後不變、後面順延、那天變成「這天照你調過的順序排」、復原列；復原回原樣
//   　　　　　　　 5 出門那一段的店：排成第一站；重新整理後插進來的站與順序都還在
//   　　　　　　　 6 已經照調過的順序排的那天再升級一家；「復原」只回最後一次
//   排不下的選項　 7 那組選項長什麼樣（為什麼排不下、「少待一點」「這站不去」兩組、每個選項的後果與簡介、「算了，不插」）；選「少待」的一項就排進去；復原
//   　　　　　　　 8 選「這站不去」的一項：插進去、那一站不去了；復原
//   　　　　　　　 9 「算了，不插」：選項收掉，什麼都沒變
//   　　　　　　　10 選項很多：「這站不去」6 個以上先列 4 個＋「再列 N 站」，按了在原位置展開、焦點落在第一個新選項
//   　　　　　　　11 選了還排不下就再問一輪；「這站不去」剛好 5 個時全列
//   　　　　　　　12 最多問三輪：第三輪的提示句、三輪選完排進去，復原列把三個調整都講出來
//   　　　　　　　12b 最後一輪只列選了就排得下的：走另一條路——第二輪還列著選了也不夠的，第三輪只剩一個
//   　　　　　　　13 一個選項都沒有：「這一段插不進這家」
//   正在試排…　　 14 升級成站、選項裡選一項：按下去先畫出「正在試排…」再出結果
// 二選一「或 B」與「今天排不進」的「排到別天」在 plan-insert-defer.spec.mjs。不在這一支的範圍：不去了、換一家、讓引擎重排這天（plan-edit.spec.mjs）、早餐（breakfast.spec.mjs）、現場頁。
// 這個範圍裡還沒有測試的（11-29；兩個假世界裡沒有這些情境，或要別的頁面配合）：現場頁下一站卡的「會經過：X、Y」與那裡的「我進去了」；沒有營業時間資料的店那一列寫「營業時間沒查到，要先確認」；
// 進去過的店引擎之後不再自己排進來；選項上的「原本排不進的 X 會排進來」與填站讓位「X 縮短成 N 分」；第二輪起一個選項都不剩的那一句「調到這裡還是排不下，這一段插不進這家」；
// 店名帶括號註記時鍵上用短店名、撞名時寫全名；升級之後按「讓引擎重排這天」（少待調過的停留不留）。
//
// 用兩個世界：基本世界（BASE）與這一支自己的 plan-insert（PI；每一天放了什麼寫在 e2e/world/plan-insert.world.mjs 檔首）。
// 斷言裡寫死的時刻、分鐘與句子是 11-29 當時引擎排出來的。引擎或規則改了這些會跟著變：先跑 node e2e/world/_dump.mjs base（或 plan-insert）看現在排成什麼樣——
// 那是需求變了，照實改這裡並講明原因。
import { test, expect, reloadOk } from './fixtures.mjs';
import { startWithPack, dayBlock, stopCard, expectDay, readDay, settled, undoBar, pressUndo, openCorridor, corridorRow, pressUpgrade, insertAsk, gotoTab, T, BASE } from './helpers.mjs';
import * as PI from './world/plan-insert.world.mjs';

const { P, D1, D2 } = BASE;
const n = (poi) => poi.name_zh;
const at = (time, poi) => ({ time, name: n(poi) });

/** 基本世界 3/11、3/12 原本的樣子。 */
const B_D1 = [
  at('09:03–09:33', P.bfA), at('09:41–11:41', P.museum), at('11:47–12:47', P.lunchA), at('12:50–13:20', P.onway), at('13:23–14:53', P.vintageA),
  at('14:57–16:27', P.cafeA), at('16:32–17:47', P.garden), at('17:51–19:21', P.dinnerA), at('19:25–21:25', P.barA),
];
const B_D2 = [
  at('09:20–09:50', P.bfB), at('10:00–11:00', P.bookstore), at('11:09–12:09', P.lunchB), at('12:14–13:29', P.record), at('13:33–14:48', P.cafeB),
  at('14:53–15:53', P.temple), at('16:03–17:18', P.cafeC), at('17:29–18:59', P.dinnerB), at('19:03–21:03', P.barB),
];
/** 自己的世界 5/8、5/9 原本的樣子。 */
const PI_D3 = [at('11:12–12:12', PI.P.morningMarket), at('12:16–13:16', PI.P.lunchE), at('13:21–14:21', PI.P.shrineE), at('14:25–15:40', PI.P.parkE), at('17:00–18:30', PI.P.dinnerE)];
const PI_D4 = [at('11:11–11:41', PI.P.lighthouse), at('11:44–12:44', PI.P.lunchH)];
/** 自己的世界 5/8 把出門那一段的雜貨二號升級成站之後的樣子，與那一次的復原列。 */
const PI_D3_FIRST = [
  at('11:06–11:36', PI.P.shopB), at('11:42–12:42', PI.P.morningMarket), at('12:46–13:46', PI.P.lunchE), at('13:51–14:51', PI.P.shrineE), at('14:55–16:10', PI.P.parkE), at('17:00–18:30', PI.P.dinnerE),
];
const PI_D3_FIRST_UNDO = '已把 雜貨二號 排成第一站（上午市集 之前），後面順延 30 分';

// 畫面上的字（src/ui/text.js）
const LIST_TITLE = '這段路會經過的店，不是站：不排時間；進去了算落後，先吃留白';
const PINNED = '這天照你調過的順序排';
const UNPIN = '讓引擎重排這天';
const VISITED_DONE = '進去過了';
const GROUP_LESS = '少待一點';
const GROUP_SKIP = '這站不去';
const CANCEL = T.cancelInsert;
const MORE = /^再列 \d+ 站$/;

// 有幾行字後面緊接著一顆鍵或連結（「這天照你調過的順序排」＋「讓引擎重排這天」、選項的提示句＋「算了，不插」、「↓ 11:00 出門，走 12 分」＋「路線」）：
// 那種行用 getByText 不加 exact（exact 比的是整行連鍵上的字）；句子本身夠長，不會撞到別的元素。
/** 日期下面那一行「這天照你調過的順序排」：升級成站之後那天就照他調過的順序排。 */
const pinnedNote = (page, date) => dayBlock(page, date).getByText(PINNED);
/** 復原列整條的字＝那一句＋「復原」「關閉」兩顆鍵：一次斷言那一句一字不差、兩顆鍵都在。 */
const expectUndo = (page, sentence) => expect(undoBar(page), '復原列（那一句＋「復原」「關閉」）').toHaveText(`${sentence}${T.undo}${T.close}`);
/** 排不下時那組選項裡的一顆鍵：用鍵上開頭的字找——店名後面緊接的字分得出是哪一種（/^大店（要插的這家）/、/^午餐店甲60 → 40 分/ 是少待，/^寺院寺院/ 是不去寺院：店名後面接店型）。 */
const optionKey = (ask, head) => ask.getByRole('button').filter({ hasText: head });
// 選項鍵上的字（鍵裡的每一行接在一起，中間沒有空白）——
/** 少待（後面某一站）：店名＋幾分變幾分＋後果＋那一站的簡介。 */
const less = (poi, change, note) => `${n(poi)}${change}${note}${n(poi)}的簡介`;
/** 少待（要插的這家）：店名後面標「（要插的這家）」，不附簡介（它的簡介就在上面那一列）。 */
const lessMine = (poi, change, note) => `${n(poi)}（要插的這家）${change}${note}`;
/** 這站不去：店名＋店型（引擎排的站再多一個小標「引擎排的」）＋後果（選了會多出來的黃字接在後面）＋簡介。 */
const skip = (poi, cat, note) => `${n(poi)}${cat}${note}${n(poi)}的簡介`;

/** 重新整理之後等旅程畫出來、沒有在重排。 */
async function reloadPlan(page, tripName) {
  await reloadOk(page);
  await expect(page.getByRole('heading', { level: 1, name: tripName, exact: true }), '重新整理之後旅程還在').toBeVisible();
  await settled(page);
}

/**
 * 在頁面裡每一個畫格記下頂端那一列現在是什麼——「正在試排…」「正在重排…」／復原列／沒有列——變了才記一筆。
 * 「正在試排…」只出現一兩個畫格，用斷言去等會錯過，所以在頁面裡逐格記下來、事後比先後。認的是畫面上的字（那一句、「復原」那顆鍵）。
 */
async function watchTopBar(page) {
  await page.evaluate(([busyTexts, undo]) => {
    const log = (window.__e2eTopBar = []);
    const tick = () => {
      const spans = [...document.querySelectorAll('span')].map((node) => node.textContent);
      const busy = busyTexts.find((text) => spans.includes(text));
      const now = busy ?? ([...document.querySelectorAll('button')].some((node) => node.textContent === undo) ? '復原列' : '沒有列');
      if (log[log.length - 1] !== now) log.push(now);
      window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
  }, [[T.trying, T.working], T.undo]);
}
/** 做一個動作，斷言這段期間頂端那一列依序是 expected（例：['沒有列', '正在試排…', '復原列']）。先叫過 watchTopBar。 */
async function expectTopBar(page, what, act, expected) {
  await page.evaluate(() => { window.__e2eTopBar.length = 0; });
  await expect.poll(() => page.evaluate(() => window.__e2eTopBar.join(' → ')), { message: `按「${what}」之前頂端那一列` }).toBe(expected[0]);
  await act();
  await settled(page);
  await expect.poll(() => page.evaluate(() => window.__e2eTopBar.join(' → ')), { message: `按了「${what}」之後，頂端那一列依序是` }).toBe(expected.join(' → '));
}

// ── 走廊清單 ──

test('走廊清單：按「經過 2 家」展開，每家有店名、店型、進去約幾分、離路線幾公尺、一行簡介與兩顆鍵；再按一次收合，行程沒有動', async ({ page }) => {
  await startWithPack(page);
  const card = stopCard(page, D1, n(P.museum));   // 「博物館 → 午餐店甲」那一段的鍵畫在博物館那張卡的最下面
  const key = card.getByRole('button', { name: '經過 2 家', exact: true });
  await expect(key, '「博物館 → 午餐店甲」那一段的鍵').toBeVisible();
  await expect(key, '還沒按：收著').toHaveAttribute('aria-expanded', 'false');
  await expect(card.getByText(LIST_TITLE, { exact: true }), '還沒按：清單不在').toHaveCount(0);

  await key.click();
  await expect(key, '按了：展開').toHaveAttribute('aria-expanded', 'true');
  await expect(card.getByText(LIST_TITLE, { exact: true }), '清單最上面那一句').toBeVisible();
  const list = await openCorridor(page, D1, n(P.museum));   // 已經開著：只拿那份清單
  await expect(list.getByRole('strong'), '清單上的店名與先後').toHaveText([n(P.big), n(P.small)]);
  for (const [poi, line] of [[P.big, '進去約 180 分，離路線 40 公尺'], [P.small, '進去約 20 分，離路線 40 公尺']]) {
    const row = corridorRow(list, n(poi));
    await expect(row.getByText('店', { exact: true }), `${n(poi)}：店型`).toBeVisible();
    await expect(row.getByText(line, { exact: true }), `${n(poi)}：進去約幾分、離路線幾公尺`).toBeVisible();
    await expect(row.getByText(`${n(poi)}的簡介`, { exact: true }), `${n(poi)}：一行簡介`).toBeVisible();
    await expect(row.getByRole('button', { name: T.upgrade, exact: true }), `${n(poi)}：「升級成站」`).toBeVisible();
    await expect(row.getByRole('button', { name: T.visited, exact: true }), `${n(poi)}：「我進去了」`).toBeVisible();
  }

  await key.click();
  await expect(key, '再按一次：收合').toHaveAttribute('aria-expanded', 'false');
  await expect(card.getByText(LIST_TITLE, { exact: true }), '收合之後清單不在').toHaveCount(0);
  // 只是看清單：行程沒動、沒有復原列
  await expectDay(page, D1, B_D1);
  await expect(undoBar(page), '看清單不會出復原列').toHaveCount(0);
});

test('走廊清單：走 10 分以上的那一段是整行的提示鍵「這段走 12 分，經過 巷口雜貨、雜貨一號 等 4 家，可升級」，按了展開四家、再按一次收合', async ({ page }) => {
  await startWithPack(page, 'plan-insert', PI.TRIP_NAME);
  const day = dayBlock(page, PI.D3);
  await expect(day.getByText('↓ 11:00 出門，走 12 分'), '5/8 出門那一段走 12 分').toBeVisible();
  // 鍵上只點名前兩家，其餘寫「等 4 家」
  const key = day.getByRole('button', { name: '這段走 12 分，經過 巷口雜貨、雜貨一號 等 4 家，可升級', exact: true });
  await expect(key, '長段的提示鍵').toBeVisible();
  await expect(key, '還沒按：收著').toHaveAttribute('aria-expanded', 'false');
  await expect(day.getByText(LIST_TITLE, { exact: true }), '還沒按：清單不在').toHaveCount(0);

  await key.click();
  await expect(key, '按了：展開').toHaveAttribute('aria-expanded', 'true');
  const list = await openCorridor(page, PI.D3, null);
  await expect(list.getByText(LIST_TITLE, { exact: true }), '清單最上面那一句').toBeVisible();
  await expect(list.getByRole('strong'), '四家都列出來，離路線近的在前').toHaveText([n(PI.P.shopNear), n(PI.P.shopA), n(PI.P.shopB), n(PI.P.shopC)]);
  for (const [poi, line] of [[PI.P.shopNear, '進去約 30 分，離路線 20 公尺'], [PI.P.shopA, '進去約 30 分，離路線 30 公尺'], [PI.P.shopB, '進去約 30 分，離路線 40 公尺'], [PI.P.shopC, '進去約 30 分，離路線 50 公尺']]) {
    const row = corridorRow(list, n(poi));
    await expect(row.getByText(line, { exact: true }), `${n(poi)}：進去約幾分、離路線幾公尺`).toBeVisible();
    await expect(row.getByText(`${n(poi)}的簡介`, { exact: true }), `${n(poi)}：一行簡介`).toBeVisible();
    await expect(row.getByRole('button', { name: T.upgrade, exact: true }), `${n(poi)}：「升級成站」`).toBeVisible();
  }

  await key.click();
  await expect(key, '再按一次：收合').toHaveAttribute('aria-expanded', 'false');
  await expect(day.getByText(LIST_TITLE, { exact: true }), '收合之後清單不在').toHaveCount(0);
  await expectDay(page, PI.D3, PI_D3);
});

test('走廊清單的「我進去了」：那一列變成「進去過了」、清單還開著、行程沒動；重新整理後還記得，進去那天之後的日子那一段不再列這家', async ({ page }) => {
  await startWithPack(page, 'plan-insert', PI.TRIP_NAME);
  // 巷口雜貨在 5/8 與 5/9 出門那一段路旁都有
  const laterKey = dayBlock(page, PI.D4).getByRole('button', { name: /^這段走 11 分，經過/ });
  await expect(laterKey, '5/9 出門那一段原本經過兩家').toHaveText('這段走 11 分，經過 路邊攤、巷口雜貨，可升級');

  const list = await openCorridor(page, PI.D3, null);
  const row = corridorRow(list, n(PI.P.shopNear));
  await row.getByRole('button', { name: T.visited, exact: true }).click();
  await expect(row.getByText(VISITED_DONE, { exact: true }), '按了之後那一列寫「進去過了」').toBeVisible();
  await expect(row.getByRole('button', { name: T.visited, exact: true }), '「我進去了」那顆鍵換掉了').toHaveCount(0);
  await expect(row.getByRole('button', { name: T.upgrade, exact: true }), '進去過的店照樣可以升級成站').toBeVisible();
  await expect(corridorRow(list, n(PI.P.shopA)).getByRole('button', { name: T.visited, exact: true }), '同一段的另一家沒被動到').toBeVisible();
  await expect(list.getByText(LIST_TITLE, { exact: true }), '清單還開著').toBeVisible();
  // 只記一筆「進去過」：不重排、沒有復原列
  await expect(undoBar(page), '我進去了不出復原列').toHaveCount(0);
  await expectDay(page, PI.D3, PI_D3);

  // 重新整理：記在這台裝置上；進去那天（5/8）照列、還寫著「進去過了」，之後的日子（5/9）那一段不再列它
  await reloadPlan(page, PI.TRIP_NAME);
  const again = await openCorridor(page, PI.D3, null);
  await expect(again.getByRole('strong'), '重新整理之後 5/8 那一段照列四家').toHaveText([n(PI.P.shopNear), n(PI.P.shopA), n(PI.P.shopB), n(PI.P.shopC)]);
  await expect(corridorRow(again, n(PI.P.shopNear)).getByText(VISITED_DONE, { exact: true }), '重新整理之後 5/8 那一列還是「進去過了」').toBeVisible();
  await expect(laterKey, '5/9 那一段只剩一家').toHaveText('這段走 11 分，經過 路邊攤，可升級');
  const later = await openCorridor(page, PI.D4, null);
  await expect(later.getByRole('strong'), '5/9 那一段不再列巷口雜貨').toHaveText([n(PI.P.roadside)]);
});

// ── 升級成站：排得下 ──

test('升級成站（排得下）：小店插在博物館和午餐店甲之間，原本每一站都在、先後不變、後面順延 31 分，那天變成「這天照你調過的順序排」；按「復原」回原樣', async ({ page }) => {
  await startWithPack(page);
  await expectDay(page, D1, B_D1);
  const list = await openCorridor(page, D1, n(P.museum));
  await pressUpgrade(page, list, n(P.small));

  await expectUndo(page, '已把 小店 插在 博物館 和 午餐店甲 之間，後面順延 31 分');
  // 原本的九站一站不少、先後不變；小店排在博物館後面（知識庫寫停留 20 分，安插進來至少待 30 分），它後面每一站晚 31 分
  await expectDay(page, D1, [
    at('09:03–09:33', P.bfA), at('09:41–11:41', P.museum), at('11:44–12:14', P.small), at('12:18–13:18', P.lunchA), at('13:21–13:51', P.onway), at('13:54–15:24', P.vintageA),
    at('15:28–16:58', P.cafeA), at('17:03–18:18', P.garden), at('18:22–19:52', P.dinnerA), at('19:56–21:56', P.barA),
  ]);
  await expect(pinnedNote(page, D1), '那天變成照他調過的順序排').toBeVisible();
  await expect(dayBlock(page, D1).getByRole('button', { name: UNPIN, exact: true }), '旁邊有「讓引擎重排這天」').toBeVisible();
  await expect(stopCard(page, D1, n(P.small)).getByRole('button', { name: T.remove, exact: true }), '插進來的是他勾的站：卡上有「不去了」').toBeVisible();
  await expect(dayBlock(page, D1).getByText(LIST_TITLE, { exact: true }), '插完走廊清單收起來').toHaveCount(0);
  await expectDay(page, D2, B_D2);   // 別天不跟著變

  await pressUndo(page);
  await expectDay(page, D1, B_D1);
  await expect(pinnedNote(page, D1), '復原之後那天不再是照調過的順序排').toHaveCount(0);
  await expect(undoBar(page), '復原只有一次').toHaveCount(0);
});

test('出門那一段的店升級成站：排成第一站、後面順延，復原列寫「排成第一站（上午市集 之前）」；重新整理後插進來的站、時刻與「這天照你調過的順序排」都還在', async ({ page }) => {
  await startWithPack(page, 'plan-insert', PI.TRIP_NAME);
  await expectDay(page, PI.D3, PI_D3);
  const others = [];
  for (const date of [PI.D1, PI.D2, PI.D4]) others.push([date, await readDay(page, date)]);

  const list = await openCorridor(page, PI.D3, null);
  await pressUpgrade(page, list, n(PI.P.shopB));
  await expectUndo(page, PI_D3_FIRST_UNDO);
  await expectDay(page, PI.D3, PI_D3_FIRST);
  await expect(dayBlock(page, PI.D3).getByText('↓ 11:00 出門，走 6 分'), '出門那一段改成走到雜貨二號').toBeVisible();
  await expect(pinnedNote(page, PI.D3), '那天變成照他調過的順序排').toBeVisible();
  for (const [date, was] of others) await expectDay(page, date, was);   // 別天不跟著變

  // 改動存在這台裝置：重新整理後還在
  await reloadPlan(page, PI.TRIP_NAME);
  await expectDay(page, PI.D3, PI_D3_FIRST);
  await expect(pinnedNote(page, PI.D3), '重新整理之後那天還是照調過的順序排').toBeVisible();
  for (const [date, was] of others) await expectDay(page, date, was);
});

test('已經照調過的順序排的那天再升級一家：排不下就一樣跳選項（先插的那家也列在「這站不去」裡），上一次的復原列還在；選不去上午市集就排進去，復原列寫後面有的順延、有的提早；按「復原」只回這一次，先插的雜貨二號還在', async ({ page }) => {
  await startWithPack(page, 'plan-insert', PI.TRIP_NAME);
  const first = await openCorridor(page, PI.D3, null);
  await pressUpgrade(page, first, n(PI.P.shopB));
  await expectUndo(page, PI_D3_FIRST_UNDO);
  await expectDay(page, PI.D3, PI_D3_FIRST);

  // 出門那一段現在是「住宿 → 雜貨二號」，路旁還有兩家
  const list = await openCorridor(page, PI.D3, null);
  await expect(list.getByRole('strong'), '出門那一段剩下的兩家').toHaveText([n(PI.P.shopNear), n(PI.P.shopA)]);
  await pressUpgrade(page, list, n(PI.P.shopA));
  const ask = insertAsk(list, n(PI.P.shopA));
  await expect(ask.getByText('插進 雜貨一號 之後排不下：上午市集 待到 13:13，超過 13:00 關門；神社 待到 15:22，超過 15:00 關門（差 22 分）', { exact: true }), '卡住的每一句都講').toBeVisible();
  await expect(ask.getByRole('button'), '那組選項的每一顆鍵').toHaveText([
    CANCEL,
    less(PI.P.morningMarket, '60 → 35 分', '排得下，後面最多順延 31 分'),
    less(PI.P.lunchE, '60 → 30 分', '還差 13 分，要再調一項'),
    less(PI.P.shrineE, '60 → 30 分', '還差 13 分，要再調一項'),
    skip(PI.P.shopB, '店', '排得下，後面最多順延 1 分'),   // 先插的那一家也可以不去
    skip(PI.P.morningMarket, '市場', '排得下，後面最多順延 31 分、提早 30 分'),   // 有站變晚、也有站提早：兩個都寫
    skip(PI.P.lunchE, '吃的', '還差 13 分，要再調一項'),
    skip(PI.P.shrineE, '神社', '還差 13 分，要再調一項'),
    CANCEL,
  ]);
  // 還在問：上一次（插雜貨二號）的復原列還在，行程沒動
  await expectUndo(page, PI_D3_FIRST_UNDO);
  await expectDay(page, PI.D3, PI_D3_FIRST);

  await optionKey(ask, /^上午市集市場/).click();
  await settled(page);
  await expectUndo(page, '已把 雜貨一號 排成第一站（雜貨二號 之前），後面最多順延 31 分、提早 30 分；不去 上午市集');
  await expectDay(page, PI.D3, [
    at('11:04–11:34', PI.P.shopA), at('11:37–12:07', PI.P.shopB), at('12:16–13:16', PI.P.lunchE), at('13:21–14:21', PI.P.shrineE), at('14:25–15:40', PI.P.parkE), at('17:00–18:30', PI.P.dinnerE),
  ]);
  await expect(pinnedNote(page, PI.D3), '那天還是照他調過的順序排').toBeVisible();

  // 復原只對最後一次有效：回到插完雜貨二號的樣子
  await pressUndo(page);
  await expectDay(page, PI.D3, PI_D3_FIRST);
  await expect(pinnedNote(page, PI.D3), '先插的那一次還在：那天還是照調過的順序排').toBeVisible();
  await expect(undoBar(page), '沒有第二次復原').toHaveCount(0);
});

// ── 升級成站：排不下，跳一組選項 ──

test('升級成站排不下：那一家底下跳一組選項（為什麼排不下、「少待一點」「這站不去」、每個選項有後果與簡介、「算了，不插」），行程還沒動；選「舊書攤 60 → 35 分」就排進去；復原回原樣', async ({ page }) => {
  await startWithPack(page, 'plan-insert', PI.TRIP_NAME);
  await expectDay(page, PI.D3, PI_D3);
  const list = await openCorridor(page, PI.D3, n(PI.P.lunchE));   // 「定食屋 → 神社」那一段
  await pressUpgrade(page, list, n(PI.P.bookstall));

  const ask = insertAsk(list, n(PI.P.bookstall));
  await expect(ask.getByText('插進 舊書攤 之後排不下：神社 待到 15:22，超過 15:00 關門（差 22 分）', { exact: true }), '先講卡在哪').toBeVisible();
  await expect(ask.getByText('選一個讓它排得下，或算了不插：'), '提示句').toBeVisible();
  await expect(ask.getByText(GROUP_LESS, { exact: true }), '「少待一點」那一組').toBeVisible();
  await expect(ask.getByText(GROUP_SKIP, { exact: true }), '「這站不去」那一組').toBeVisible();
  // 選項三個以上：提示那一行的行尾也有一顆「算了，不插」，最底下再一顆
  await expect(ask.getByRole('button'), '那組選項的每一顆鍵（照畫面的先後）').toHaveText([
    CANCEL,
    lessMine(PI.P.bookstall, '60 → 35 分', '排得下，後面最多順延 36 分'),
    less(PI.P.shrineE, '60 → 35 分', '排得下，後面最多順延 61 分'),
    skip(PI.P.shrineE, '神社', '排得下，其餘各站的時刻不變'),
    CANCEL,
  ]);
  // 還在問：行程沒動、沒有復原列、清單還開著
  await expectDay(page, PI.D3, PI_D3);
  await expect(undoBar(page), '還沒選：沒有復原列').toHaveCount(0);
  await expect(list.getByText(LIST_TITLE, { exact: true }), '清單還開著').toBeVisible();

  await optionKey(ask, /^舊書攤（要插的這家）/).click();
  await settled(page);
  await expectUndo(page, '已把 舊書攤 插在 定食屋 和 神社 之間，後面順延 36 分；舊書攤 只待 35 分（原本 60 分）');
  await expectDay(page, PI.D3, [
    at('11:12–12:12', PI.P.morningMarket), at('12:16–13:16', PI.P.lunchE), at('13:19–13:54', PI.P.bookstall), at('13:57–14:57', PI.P.shrineE), at('15:01–16:16', PI.P.parkE), at('17:00–18:30', PI.P.dinnerE),
  ]);
  await expect(pinnedNote(page, PI.D3), '那天變成照他調過的順序排').toBeVisible();
  await expect(ask, '選完那組選項收掉').toHaveCount(0);

  await pressUndo(page);
  await expectDay(page, PI.D3, PI_D3);
  await expect(pinnedNote(page, PI.D3), '復原之後那天不再是照調過的順序排').toHaveCount(0);
});

test('排不下時選「這站不去」：大倉庫插進去、寺院不去了，其餘各站先後不變，復原列兩件事都講；候選頁上寺院變成「沒排進」；復原後寺院回來', async ({ page }) => {
  await startWithPack(page);
  await expectDay(page, D2, B_D2);
  const list = await openCorridor(page, D2, n(P.cafeB));   // 「咖啡廳乙 → 寺院」那一段
  await pressUpgrade(page, list, n(P.bigB));

  const ask = insertAsk(list, n(P.bigB));
  // 卡住的兩句都印：到寺院已經關門、一天最多 8 站——所以只有「這站不去」那一組
  await expect(ask.getByText('插進 大倉庫 之後排不下：寺院 17:24 到的時候不在營業時間內（09:00–17:00）；今天已經 8 站，上限 8', { exact: true }), '先講卡在哪').toBeVisible();
  await expect(ask.getByText('選一個讓它排得下，或算了不插：'), '提示句').toBeVisible();
  await expect(ask.getByText(GROUP_SKIP, { exact: true }), '「這站不去」那一組').toBeVisible();
  await expect(ask.getByText(GROUP_LESS, { exact: true }), '沒有選項的那一組不畫').toHaveCount(0);
  await expect(optionKey(ask, /^寺院寺院/), '不去寺院那一顆：後果與簡介').toHaveText(skip(P.temple, '寺院', '排得下，後面最多順延 88 分，用掉留白 1 分'));

  await optionKey(ask, /^寺院寺院/).click();
  await settled(page);
  await expectUndo(page, '已把 大倉庫 插在 咖啡廳乙 和 咖啡廳丙 之間，後面順延 88 分（用掉留白 1 分）；不去 寺院');
  await expectDay(page, D2, [
    at('09:20–09:50', P.bfB), at('10:00–11:00', P.bookstore), at('11:09–12:09', P.lunchB), at('12:14–13:29', P.record), at('13:33–14:48', P.cafeB),
    at('14:51–17:21', P.bigB), at('17:31–18:46', P.cafeC), at('18:57–20:27', P.dinnerB), at('20:31–22:31', P.barB),
  ]);
  await expect(pinnedNote(page, D2), '那天變成照他調過的順序排').toBeVisible();
  await expect(dayBlock(page, D2).getByText('留白 90 分（排在最後；調過的行程用掉 1 分）', { exact: true }), '留白那一行寫用掉幾分').toBeVisible();
  await expect(dayBlock(page, D2).getByText(/^今天排不進：/), '寺院是他選了不去的，不進「今天排不進」').toHaveCount(0);
  await expectDay(page, D1, B_D1);   // 別天不跟著變

  // 候選頁：寺院不在任何一天了、大倉庫排在 3/12（復原列在下一個動作前都在，換頁回來還能按）
  await gotoTab(page, T.tabs.pool);
  const poolRow = (poi) => page.getByRole('listitem').filter({ has: page.getByText(n(poi), { exact: true }) });
  await expect(poolRow(P.temple), '候選頁的寺院').toHaveText('寺院　沒排進');
  await expect(poolRow(P.bigB), '候選頁的大倉庫').toHaveText('大倉庫　已排 3/12（五）');
  await gotoTab(page, T.tabs.plan);

  await pressUndo(page);
  await expectDay(page, D2, B_D2);
  await expect(pinnedNote(page, D2), '復原之後那天不再是照調過的順序排').toHaveCount(0);
});

test('排不下時按「算了，不插」（提示行尾那一顆、最底下那一顆都一樣）：那組選項收掉、清單還開著、行程一站都沒動、沒有復原列', async ({ page }) => {
  await startWithPack(page);
  const list = await openCorridor(page, D1, n(P.museum));
  const ask = insertAsk(list, n(P.big));
  const nothingChanged = async (which) => {
    await expect(ask, `${which}：那組選項收掉`).toHaveCount(0);
    await expect(corridorRow(list, n(P.big)).getByRole('button', { name: T.upgrade, exact: true }), `${which}：清單還開著，大店還可以再按升級`).toBeVisible();
    await expect(undoBar(page), `${which}：沒有復原列`).toHaveCount(0);
    await expect(pinnedNote(page, D1), `${which}：那天沒有變成照調過的順序排`).toHaveCount(0);
    await expectDay(page, D1, B_D1);
  };

  await pressUpgrade(page, list, n(P.big));
  await expect(ask.getByRole('button', { name: CANCEL, exact: true }), '選項多：提示行尾一顆、最底下一顆').toHaveCount(2);
  await ask.getByRole('button', { name: CANCEL, exact: true }).first().click();
  await nothingChanged('按提示行尾那一顆');

  await pressUpgrade(page, list, n(P.big));
  await expect(ask, '再按一次升級又問一次').toBeVisible();
  await ask.getByRole('button', { name: CANCEL, exact: true }).last().click();
  await nothingChanged('按最底下那一顆');

  // 真的什麼都沒存：重新整理後還是原樣
  await reloadPlan(page, BASE.TRIP_NAME);
  await expectDay(page, D1, B_D1);
  await expect(pinnedNote(page, D1), '重新整理之後那天也沒有變成照調過的順序排').toHaveCount(0);
});

test('選項很多時：「這站不去」有 7 個，先列 4 個＋「再列 3 站」（「少待一點」7 個全列）；用鍵盤按了在原位置展開、焦點落在第一個新選項、重畫還開著；下一次再問又是收合的', async ({ page }) => {
  await startWithPack(page);
  const list = await openCorridor(page, D1, n(P.museum));
  await pressUpgrade(page, list, n(P.big));
  const ask = insertAsk(list, n(P.big));
  const lessGroup = [
    lessMine(P.big, '180 → 90 分', '還差 18 分，要再調一項'),
    less(P.lunchA, '60 → 30 分', '還差 78 分，要再調一項'),
    less(P.vintageA, '90 → 45 分', '還差 78 分，要再調一項'),
    less(P.cafeA, '90 → 45 分', '還差 78 分，要再調一項'),
    less(P.garden, '75 → 38 分', '還差 78 分，要再調一項'),
    less(P.dinnerA, '90 → 45 分', '還差 108 分，要再調一項'),
    less(P.barA, '120 → 60 分', '還差 108 分，要再調一項'),
  ];
  const skipShown = [
    skip(P.lunchA, '吃的', '還差 47 分，要再調一項'),
    skip(P.onway, '店引擎排的', '還差 78 分，要再調一項'),   // 引擎排進來的站多一個小標
    skip(P.vintageA, '古著店', '還差 78 分，要再調一項'),
    skip(P.cafeA, '咖啡廳', '還差 78 分，要再調一項'),
  ];
  const skipHidden = [
    skip(P.garden, '庭園', '還差 78 分，要再調一項'),
    skip(P.dinnerA, '吃的', '還差 108 分，要再調一項'),
    skip(P.barA, '酒吧', '還差 108 分，要再調一項'),
  ];
  await expect(ask.getByText('單選一項不夠：先選一項，下一輪再調，或算了不插：'), '沒有一個選了就排得下：提示句換一種寫法').toBeVisible();
  await expect(ask.getByRole('button'), '收合時的每一顆鍵').toHaveText([CANCEL, ...lessGroup, ...skipShown, '再列 3 站', CANCEL]);

  // 那顆是真的鍵：用鍵盤按
  const more = ask.getByRole('button', { name: MORE });
  await more.press('Enter');
  await expect(ask.getByRole('button'), '展開之後的每一顆鍵：三個新選項接在原位置').toHaveText([CANCEL, ...lessGroup, ...skipShown, ...skipHidden, CANCEL]);
  await expect(more, '「再列 3 站」不見了').toHaveCount(0);
  await expect(optionKey(ask, /^庭園庭園/), '焦點落在第一個新出來的選項（不去庭園）').toBeFocused();

  // 這一輪不再收回：按同一段另一家的「我進去了」讓畫面重畫，選項還是全列
  await corridorRow(list, n(P.small)).getByRole('button', { name: T.visited, exact: true }).click();
  await expect(corridorRow(list, n(P.small)).getByText(VISITED_DONE, { exact: true }), '小店那一列變成「進去過了」（畫面重畫了）').toBeVisible();
  await expect(ask.getByRole('button'), '重畫之後還是全列').toHaveText([CANCEL, ...lessGroup, ...skipShown, ...skipHidden, CANCEL]);

  // 下一次再問是新的一組：重新收合
  await ask.getByRole('button', { name: CANCEL, exact: true }).last().click();
  await expect(ask, '按「算了，不插」收掉').toHaveCount(0);
  await pressUpgrade(page, list, n(P.big));
  await expect(ask.getByRole('button', { name: '再列 3 站', exact: true }), '再問一次：又收合了').toBeVisible();
});

test('選了還排不下就再問一輪：第二輪最上面寫「已選：…」與還差幾分；「這站不去」剛好 5 個全列、沒有「再列」；再選一項就排進去，復原列把兩個調整都講出來', async ({ page }) => {
  await startWithPack(page);
  const list = await openCorridor(page, D1, n(P.museum));
  await pressUpgrade(page, list, n(P.big));
  const ask = insertAsk(list, n(P.big));
  await expect(optionKey(ask, /^大店（要插的這家）/), '第一輪：大店自己少待到底還差 18 分').toHaveText(lessMine(P.big, '180 → 90 分', '還差 18 分，要再調一項'));
  await optionKey(ask, /^大店（要插的這家）/).click();
  await settled(page);

  // 第二輪：還沒套進行程
  await expect(ask.getByText('已選：大店 只待 90 分（原本 180 分）', { exact: true }), '第二輪最上面：前一輪選的').toBeVisible();
  await expect(ask.getByText('還是排不下：庭園 待到 19:18，超過 19:00 關門（還差 18 分）', { exact: true }), '還卡在哪').toBeVisible();
  await expect(ask.getByText('再選一項（第 2 輪，最多 3 輪）：'), '提示句講第幾輪').toBeVisible();
  const fits = '排得下，後面最多順延 91 分';
  await expect(ask.getByRole('button'), '第二輪的每一顆鍵：「這站不去」5 個全列').toHaveText([
    CANCEL,
    less(P.lunchA, '60 → 40 分', `${fits}，用掉留白 6 分`),
    less(P.vintageA, '90 → 70 分', `${fits}，用掉留白 6 分`),
    less(P.cafeA, '90 → 70 分', `${fits}，用掉留白 6 分`),
    less(P.garden, '75 → 55 分', `${fits}，用掉留白 6 分`),
    skip(P.onway, '店引擎排的', fits),
    skip(P.lunchA, '吃的', '排得下，後面最多順延 30 分會多一句：今天沒排午餐'),   // 選了會多出來的黃字另起一行
    skip(P.garden, '庭園', fits),
    skip(P.vintageA, '古著店', fits),
    skip(P.cafeA, '咖啡廳', fits),
    CANCEL,
  ]);
  await expect(ask.getByRole('button', { name: MORE }), '剛好 5 個：不收').toHaveCount(0);
  await expect(undoBar(page), '第二輪還在問：沒有復原列').toHaveCount(0);
  await expectDay(page, D1, B_D1);

  await optionKey(ask, /^午餐店甲60 → 40 分/).click();
  await settled(page);
  await expectUndo(page, '已把 大店 插在 博物館 和 午餐店甲 之間，後面順延 91 分（用掉留白 6 分）；大店 只待 90 分（原本 180 分）；午餐店甲 少待 20 分（60→40）');
  await expectDay(page, D1, [
    at('09:03–09:33', P.bfA), at('09:41–11:41', P.museum), at('11:45–13:15', P.big), at('13:18–13:58', P.lunchA), at('14:01–14:31', P.onway), at('14:34–16:04', P.vintageA),
    at('16:08–17:38', P.cafeA), at('17:43–18:58', P.garden), at('19:02–20:32', P.dinnerA), at('20:36–22:36', P.barA),
  ]);
  await expect(pinnedNote(page, D1), '那天變成照他調過的順序排').toBeVisible();
  await expect(dayBlock(page, D1).getByText('留白 90 分（排在最後；調過的行程用掉 6 分）', { exact: true }), '留白那一行寫用掉幾分').toBeVisible();

  await pressUndo(page);
  await expectDay(page, D1, B_D1);
});

test('最多問三輪：前兩輪都選還排不下的，第三輪寫「最後一輪，只列選了就排得下的」而且每個選項都排得下；選了就排進去，復原列把三個調整都講出來', async ({ page }) => {
  await startWithPack(page);
  const list = await openCorridor(page, D1, n(P.museum));
  await pressUpgrade(page, list, n(P.big));
  const ask = insertAsk(list, n(P.big));
  const notEnough = ask.getByRole('button').filter({ hasText: '要再調一項' });
  const enough = ask.getByRole('button').filter({ hasText: '排得下' });

  // 第一輪：不去午餐店甲（還差 47 分）
  await expect(optionKey(ask, /^午餐店甲吃的/), '第一輪：不去午餐店甲還差 47 分').toHaveText(skip(P.lunchA, '吃的', '還差 47 分，要再調一項'));
  await optionKey(ask, /^午餐店甲吃的/).click();
  await settled(page);
  await expect(ask.getByText('已選：不去 午餐店甲', { exact: true }), '第二輪最上面：前一輪選的').toBeVisible();
  await expect(ask.getByText('還是排不下：庭園 待到 19:47，超過 19:00 關門（還差 47 分）', { exact: true }), '第二輪：還卡在哪').toBeVisible();
  await expect(ask.getByText('再選一項（第 2 輪，最多 3 輪）：'), '第二輪的提示句').toBeVisible();
  await expect(notEnough, '第二輪還列著選了也不夠的選項').toHaveCount(4);

  // 第二輪：古著店甲少待到底（還差 2 分）
  await expect(optionKey(ask, /^古著店甲90 → 45 分/), '第二輪：古著店甲少待到底還差 2 分').toHaveText(less(P.vintageA, '90 → 45 分', '還差 2 分，要再調一項'));
  await optionKey(ask, /^古著店甲90 → 45 分/).click();
  await settled(page);
  await expect(ask.getByText('已選：不去 午餐店甲、古著店甲 少待 45 分（90→45）', { exact: true }), '第三輪最上面：前兩輪選的').toBeVisible();
  await expect(ask.getByText('還是排不下：庭園 待到 19:02，超過 19:00 關門（還差 2 分）', { exact: true }), '第三輪：還卡在哪').toBeVisible();
  await expect(ask.getByText('最後一輪，只列選了就排得下的：'), '第三輪的提示句').toBeVisible();
  // 這條路走到第三輪時 7 個選項本來就都排得下，「不列選了還不夠的」在這裡看不出有沒有真的濾掉：那件事在下一條驗（走另一條路，第三輪只剩一個）
  await expect(notEnough, '最後一輪不列選了還不夠的').toHaveCount(0);
  await expect(enough, '最後一輪列出來的 7 個都排得下').toHaveCount(7);
  await expect(undoBar(page), '三輪都還在問：沒有復原列').toHaveCount(0);
  await expectDay(page, D1, B_D1);

  // 第三輪：咖啡廳甲少待 5 分
  await expect(optionKey(ask, /^咖啡廳甲90 → 85 分/), '第三輪：咖啡廳甲少待 5 分就排得下').toHaveText(less(P.cafeA, '90 → 85 分', '排得下，後面最多順延 120 分，用掉留白 5 分會多一句：今天沒排午餐'));
  await optionKey(ask, /^咖啡廳甲90 → 85 分/).click();
  await settled(page);
  await expectUndo(page, '已把 大店 插在 博物館 和 順路小店 之間，後面順延 120 分（用掉留白 5 分）；不去 午餐店甲；古著店甲 少待 45 分（90→45）；咖啡廳甲 少待 5 分（90→85）');
  await expectDay(page, D1, [
    at('09:03–09:33', P.bfA), at('09:41–11:41', P.museum), at('11:45–14:45', P.big), at('14:50–15:20', P.onway), at('15:23–16:08', P.vintageA),
    at('16:12–17:37', P.cafeA), at('17:42–18:57', P.garden), at('19:01–20:31', P.dinnerA), at('20:35–22:35', P.barA),
  ]);
  await expect(dayBlock(page, D1).getByText('今天沒排午餐', { exact: true }), '選項上預告的那一句黃字真的多出來').toBeVisible();
  await expect(pinnedNote(page, D1), '那天變成照他調過的順序排').toBeVisible();

  await pressUndo(page);
  await expectDay(page, D1, B_D1);
  await expect(dayBlock(page, D1).getByText('今天沒排午餐', { exact: true }), '復原之後那一句黃字也不見').toHaveCount(0);
});

test('最後一輪只列選了就排得下的：前兩輪都選「還差很多」的，第二輪還列著 8 個選了也不夠的，第三輪只剩一個（大店 180 → 130 分）；選了就排進去，復原列把三個調整都講出來', async ({ page }) => {
  await startWithPack(page);
  const list = await openCorridor(page, D1, n(P.museum));
  await pressUpgrade(page, list, n(P.big));
  const ask = insertAsk(list, n(P.big));
  const notEnough = ask.getByRole('button').filter({ hasText: '要再調一項' });

  // 第一輪：午餐店甲少待到底（還差 78 分）
  await expect(optionKey(ask, /^午餐店甲60 → 30 分/), '第一輪：午餐店甲少待到底還差 78 分').toHaveText(less(P.lunchA, '60 → 30 分', '還差 78 分，要再調一項'));
  await optionKey(ask, /^午餐店甲60 → 30 分/).click();
  await settled(page);
  await expect(ask.getByText('已選：午餐店甲 少待 30 分（60→30）', { exact: true }), '第二輪最上面：前一輪選的').toBeVisible();
  await expect(ask.getByText('再選一項（第 2 輪，最多 3 輪）：'), '第二輪的提示句').toBeVisible();
  const stillShort = '還差 48 分，要再調一項';
  await expect(ask.getByRole('button'), '第二輪的每一顆鍵：只有大店自己再少待排得下，其餘 8 個選了也不夠、照列').toHaveText([
    CANCEL,
    lessMine(P.big, '180 → 100 分', '排得下，後面最多順延 101 分，用掉留白 6 分'),
    less(P.vintageA, '90 → 45 分', stillShort),
    less(P.cafeA, '90 → 45 分', stillShort),
    less(P.garden, '75 → 38 分', stillShort),
    skip(P.lunchA, '吃的', '還差 47 分，要再調一項'),
    skip(P.onway, '店引擎排的', stillShort),
    skip(P.vintageA, '古著店', stillShort),
    skip(P.cafeA, '咖啡廳', stillShort),
    skip(P.garden, '庭園', stillShort),
    CANCEL,
  ]);
  await expect(notEnough, '第二輪列著 8 個選了也不夠的').toHaveCount(8);

  // 第二輪：古著店甲少待到底（還差 48 分）
  await optionKey(ask, /^古著店甲90 → 45 分/).click();
  await settled(page);
  await expect(ask.getByText('已選：午餐店甲 少待 30 分（60→30）、古著店甲 少待 45 分（90→45）', { exact: true }), '第三輪最上面：前兩輪選的').toBeVisible();
  await expect(ask.getByText('還是排不下：午餐店甲 14:48 到的時候不在營業時間內（11:00–14:30）；庭園 待到 19:33，超過 19:00 關門（還差 48 分）', { exact: true }), '第三輪：還卡在哪').toBeVisible();
  await expect(ask.getByText('最後一輪，只列選了就排得下的：'), '第三輪的提示句').toBeVisible();
  // 最後一輪：選了也不夠的（上一輪還列著的那幾個）都不列，只剩選了就排得下的那一個
  await expect(notEnough, '最後一輪不列選了還不夠的').toHaveCount(0);
  await expect(ask.getByRole('button'), '最後一輪的每一顆鍵：只剩一個選項與「算了，不插」').toHaveText([lessMine(P.big, '180 → 130 分', '排得下，後面最多順延 131 分'), CANCEL]);
  await expect(ask.getByText(GROUP_SKIP, { exact: true }), '最後一輪沒有「這站不去」那一組（沒有選了就排得下的）').toHaveCount(0);
  await expect(undoBar(page), '三輪都還在問：沒有復原列').toHaveCount(0);
  await expectDay(page, D1, B_D1);

  await optionKey(ask, /^大店（要插的這家）/).click();
  await settled(page);
  await expectUndo(page, '已把 大店 插在 博物館 和 午餐店甲 之間，後面順延 131 分；午餐店甲 少待 30 分（60→30）；古著店甲 少待 45 分（90→45）；大店 只待 130 分（原本 180 分）');
  await expectDay(page, D1, [
    at('09:03–09:33', P.bfA), at('09:41–11:41', P.museum), at('11:45–13:55', P.big), at('13:58–14:28', P.lunchA), at('14:31–15:01', P.onway), at('15:04–15:49', P.vintageA),
    at('15:53–17:23', P.cafeA), at('17:28–18:43', P.garden), at('18:47–20:17', P.dinnerA), at('20:21–22:21', P.barA),
  ]);
  await expect(pinnedNote(page, D1), '那天變成照他調過的順序排').toBeVisible();

  await pressUndo(page);
  await expectDay(page, D1, B_D1);
});

test('一個選項都沒有：寫「這一段插不進這家」，只剩一顆「算了，不插」，行程沒動', async ({ page }) => {
  await startWithPack(page, 'plan-insert', PI.TRIP_NAME);
  await expectDay(page, PI.D4, PI_D4);
  // 5/9 出門那一段：燈塔展示室只待 30 分（不能再少待）、是主行程（不能不去）、12:00 關
  const list = await openCorridor(page, PI.D4, null);
  await pressUpgrade(page, list, n(PI.P.roadside));
  const ask = insertAsk(list, n(PI.P.roadside));
  await expect(ask.getByText('插進 路邊攤 之後排不下：燈塔展示室 待到 12:12，超過 12:00 關門（差 12 分）', { exact: true }), '先講卡在哪').toBeVisible();
  await expect(ask.getByText('這一段插不進這家', { exact: true }), '沒有選項時的那一句').toBeVisible();
  await expect(ask.getByText(GROUP_LESS, { exact: true }), '沒有「少待一點」那一組').toHaveCount(0);
  await expect(ask.getByText(GROUP_SKIP, { exact: true }), '沒有「這站不去」那一組').toHaveCount(0);
  await expect(ask.getByRole('button'), '只剩一顆鍵').toHaveText([CANCEL]);
  await expectDay(page, PI.D4, PI_D4);
  await expect(undoBar(page), '沒有復原列').toHaveCount(0);

  await ask.getByRole('button', { name: CANCEL, exact: true }).click();
  await expect(ask, '按了收掉').toHaveCount(0);
  await expectDay(page, PI.D4, PI_D4);
});

// ── 正在試排… ──

test('升級成站與選項裡選一項，按下去都先畫出「正在試排…」再出結果：排不下是那組選項、排得下是復原列', async ({ page }) => {
  await startWithPack(page, 'plan-insert', PI.TRIP_NAME);
  await watchTopBar(page);
  const list = await openCorridor(page, PI.D3, n(PI.P.lunchE));
  const ask = insertAsk(list, n(PI.P.bookstall));

  const upgradeKey = corridorRow(list, n(PI.P.bookstall)).getByRole('button', { name: T.upgrade, exact: true });
  await expect(upgradeKey, '走廊清單上舊書攤那一列的「升級成站」').toBeVisible();
  await expectTopBar(page, '升級成站', () => upgradeKey.click(), ['沒有列', T.trying, '沒有列']);
  await expect(ask, '試排完排不下：跳出那組選項').toBeVisible();

  await expectTopBar(page, '舊書攤 60 → 35 分', () => optionKey(ask, /^舊書攤（要插的這家）/).click(), ['沒有列', T.trying, '復原列']);
  await expectUndo(page, '已把 舊書攤 插在 定食屋 和 神社 之間，後面順延 36 分；舊書攤 只待 35 分（原本 60 分）');
});
