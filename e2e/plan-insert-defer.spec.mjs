// 規劃頁（底部的「整趟」）把一站挪到別天：站卡上的二選一「或 B」（選了 B 排在 A 的原位置、A 順延）與「今天排不進」清單的「排到別天」。
// 依據：原話 #119（二選一：選一間，另一間自動排進別天）、#138（沒選的可以再出現）、#181（都要有一次性的復原）；畫面規格在文件倉庫 DESIGN.md §6.3.2、§8 第 1 項。
// 測的是 app 4a0b82f 這一版真正的行為，畫面上的字照 src/ui/text.js 逐字寫（spec 不 import src/）。
//
// 流程清單（一條流程至少一條測試；每一條都在暫存夾的複本上把功能改壞看過它紅）：
//   二選一「或 B」　 1 卡上「或 B　今天只塞得下一家」＋B 的簡介；按了 B 排在 A 的原位置、那天變成「這天照你調過的順序排」、A 排到別天（卡上「從 M/D 順延」）、復原列；復原回原樣
//   　　　　　　　　 2 A 別天都排不進：復原列「A 先留在候選池（別天排不進）」、候選頁標「順延中：別天排得進再排」；復原
//   　　　　　　　　 3 B 是候選池裡順路的店（卡上寫多繞幾分）：別天跟著變了什麼、這天多幾句提醒都接在復原列後面；復原
//   　　　　　　　　 3b 選了 B 之後重新整理：兩天都還是選完的樣子（選的那一下有存進這支裝置）
//   排到別天　　　　 4 別天排得進：那一站出現在別天（卡上「從 M/D 順延」）、原本那天的「今天排不進」不見了、復原列；復原回去
//   　　　　　　　　 5 排到別天之後重新整理：順延過去的那一站還在
//   　　　　　　　　 6 別天都排不進：復原列「X 先留在候選池（別天排不進）」、它留在「今天排不進」、候選頁標「順延中」；復原
//   　　　　　　　　 7 必去的站排不進時那一條沒有「排到別天」
//   正在重排…　　　 8 排到別天、「或 B」：按下去先畫出「正在重排…」再出結果
// 這個範圍裡還沒有測試的（11-29；兩個假世界裡沒有這些情境）：順延之後擠掉別天他勾的站（復原列接「擠掉了 M/D 的 X」）；順延到的那天後來又排不進（那天的排不進清單寫「從 M/D 順延來的」）；
// 順延到已經照調過的順序排的日子；主題日優先；同一家順延第二次。
//
// 用兩個世界：自己的 plan-insert（PI：5/7 勾了三家咖啡廳、5/6 下午空著——順延排得進別天）與基本世界（BASE：3/14 勾了三家咖啡廳、別天都排不進——留在候選池）。
// 斷言裡寫死的時刻與句子是 11-29 當時引擎排出來的。引擎或規則改了這些會跟著變：先跑 node e2e/world/_dump.mjs plan-insert（或 base）看現在排成什麼樣——
// 那是需求變了，照實改這裡並講明原因。
import { test, expect, reloadOk } from './fixtures.mjs';
import { startWithPack, dayBlock, stopCard, expectDay, readDay, settled, undoBar, pressUndo, openDropped, gotoTab, T, BASE } from './helpers.mjs';
import * as PI from './world/plan-insert.world.mjs';

const n = (poi) => poi.name_zh;
const at = (time, poi) => ({ time, name: n(poi) });

/** 自己的世界 5/6、5/7 原本的樣子。 */
const PI_D1 = [at('09:08–10:38', PI.P.oldStreet), at('11:00–12:00', PI.P.lunchN), at('12:04–13:19', PI.P.gardenN), at('17:00–18:30', PI.P.dinnerN)];
const PI_D2 = [at('10:00–11:00', PI.P.cafe1), at('11:04–12:04', PI.P.lunchS), at('12:08–13:08', PI.P.templeS), at('17:00–18:30', PI.P.dinnerS), at('18:33–19:33', PI.P.cafe3)];
/** 基本世界 3/12、3/14 原本的樣子。 */
const B = BASE.P;
const B_D2 = [
  at('09:20–09:50', B.bfB), at('10:00–11:00', B.bookstore), at('11:09–12:09', B.lunchB), at('12:14–13:29', B.record), at('13:33–14:48', B.cafeB),
  at('14:53–15:53', B.temple), at('16:03–17:18', B.cafeC), at('17:29–18:59', B.dinnerB), at('19:03–21:03', B.barB),
];
const B_D4 = [
  at('09:10–10:10', B.market), at('10:15–11:45', B.cafeF), at('11:49–12:49', B.lunchD), at('12:53–13:08', B.drugB), at('13:17–15:17', B.onsen), at('15:24–16:24', B.cafeG), at('17:00–18:30', B.dinnerD),
];

// 畫面上的字（src/ui/text.js）
const PINNED = '這天照你調過的順序排';
const OR = '或';
const ONLY_ONE_FITS = '今天只塞得下一家';
const SAME_TYPE_FULL = '同類的店一天最多 2 家、勾了 3 家，它排在後面';
const DROPPED_HEAD = /^今天排不進：\d+$/;

/** 日期下面那一行「這天照你調過的順序排」：選了「或 B」的那天就照他調過的順序排。那一行後面接著一顆小鍵，所以不加 exact（exact 比的是整行連鍵上的字）。 */
const pinnedNote = (page, date) => dayBlock(page, date).getByText(PINNED);
/** 某一天「今天排不進：N」那一行（沒有站排不進的日子沒有這一行）。 */
const droppedHead = (page, date) => dayBlock(page, date).getByText(DROPPED_HEAD);
/** 復原列整條的字＝那一句＋「復原」「關閉」兩顆鍵：一次斷言那一句一字不差、兩顆鍵都在。 */
const expectUndo = (page, sentence) => expect(undoBar(page), '復原列（那一句＋「復原」「關閉」）').toHaveText(`${sentence}${T.undo}${T.close}`);
/** 候選頁上某一家店那一列（店名＋它排在哪一天／沒排進／順延中）。 */
const poolRow = (page, poi) => page.getByRole('listitem').filter({ has: page.getByText(n(poi), { exact: true }) });
/** 「今天排不進」清單上某一家店那一條。 */
const droppedItem = (list, poi) => list.getByRole('listitem').filter({ has: list.page().getByText(n(poi), { exact: true }) });
/** 把每一天現在的樣子讀下來（之後拿來比「別天沒有跟著變」「復原後回原樣」）。 */
async function snapshot(page, dates) {
  const out = [];
  for (const date of dates) out.push([date, await readDay(page, date)]);
  return out;
}
const expectSame = async (page, snap) => { for (const [date, was] of snap) await expectDay(page, date, was); };

/**
 * 在頁面裡每一個畫格記下頂端那一列現在是什麼——「正在重排…」「正在試排…」／復原列／沒有列——變了才記一筆。
 * 「正在重排…」只出現一兩個畫格，用斷言去等會錯過，所以在頁面裡逐格記下來、事後比先後。認的是畫面上的字（那一句、「復原」那顆鍵）。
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
  }, [[T.working, T.trying], T.undo]);
}
/** 做一個動作，斷言這段期間頂端那一列依序是 expected（例：['沒有列', '正在重排…', '復原列']）。先叫過 watchTopBar。 */
async function expectTopBar(page, what, act, expected) {
  await page.evaluate(() => { window.__e2eTopBar.length = 0; });
  await expect.poll(() => page.evaluate(() => window.__e2eTopBar.join(' → ')), { message: `按「${what}」之前頂端那一列` }).toBe(expected[0]);
  await act();
  await settled(page);
  await expect.poll(() => page.evaluate(() => window.__e2eTopBar.join(' → ')), { message: `按了「${what}」之後，頂端那一列依序是` }).toBe(expected.join(' → '));
}

// ── 二選一「或 B」 ──

test('二選一「或 B」（沒選的那家別天排得進）：按了巷口咖啡排在轉角咖啡的原位置、那天變成「這天照你調過的順序排」，轉角咖啡排到 5/6、卡上寫「從 5/7（五） 順延」；按「復原」四天都回原樣', async ({ page }) => {
  await startWithPack(page, 'plan-insert', PI.TRIP_NAME);
  await expectDay(page, PI.D1, PI_D1);
  await expectDay(page, PI.D2, PI_D2);
  const before = await snapshot(page, [PI.D1, PI.D2, PI.D3, PI.D4]);

  // 轉角咖啡的卡：店名下面一行「或 [巷口咖啡]　今天只塞得下一家」＋巷口咖啡的簡介
  const card = stopCard(page, PI.D2, n(PI.P.cafe3));
  const orKey = card.getByRole('button', { name: n(PI.P.cafe2), exact: true });
  await expect(card.getByText(OR, { exact: true }), '卡上的「或」').toBeVisible();
  await expect(orKey, '「或」後面那一家是一顆鍵').toBeVisible();
  await expect(card.getByText(ONLY_ONE_FITS, { exact: true }), '為什麼二選一').toBeVisible();
  await expect(card.getByText('巷口咖啡的簡介', { exact: true }), '那一家的簡介').toBeVisible();

  await orKey.click();
  await settled(page);
  await expectUndo(page, '轉角咖啡 已排到 5/6（四）');
  // 5/7：巷口咖啡在轉角咖啡原本的位置（最後一站），其餘各站先後與時刻不變
  await expectDay(page, PI.D2, [...PI_D2.slice(0, 4), at('18:35–19:35', PI.P.cafe2)]);
  await expect(pinnedNote(page, PI.D2), '5/7 變成照他調過的順序排').toBeVisible();
  await expect(droppedHead(page, PI.D2), '巷口咖啡排進去了：5/7 沒有站排不進').toHaveCount(0);
  // 5/6：轉角咖啡排進來了（那天整天重排），卡上寫從哪一天順延
  await expectDay(page, PI.D1, [at('10:00–11:00', PI.P.cafe3), at('11:10–12:25', PI.P.gardenN), at('12:29–13:29', PI.P.lunchN), at('13:32–15:02', PI.P.oldStreet), at('17:00–18:30', PI.P.dinnerN)]);
  await expect(stopCard(page, PI.D1, n(PI.P.cafe3)).getByText('從 5/7（五） 順延', { exact: true }), '順延過來的站卡上的小字').toBeVisible();
  await expectSame(page, before.slice(2));   // 5/8、5/9 不跟著變

  await pressUndo(page);
  await expectSame(page, before);
  await expect(pinnedNote(page, PI.D2), '復原之後 5/7 不再是照調過的順序排').toHaveCount(0);
  await expect(droppedHead(page, PI.D2), '復原之後巷口咖啡回到「今天排不進」').toHaveText('今天排不進：1');
  await expect(stopCard(page, PI.D2, n(PI.P.cafe3)).getByRole('button', { name: n(PI.P.cafe2), exact: true }), '復原之後「或 巷口咖啡」回來').toBeVisible();
  await expect(undoBar(page), '復原只有一次').toHaveCount(0);
});

test('二選一「或 B」（沒選的那家別天都排不進）：咖啡廳辛排在咖啡廳庚的原位置，復原列寫「咖啡廳庚 先留在候選池（別天排不進）」，候選頁標「順延中：別天排得進再排」；按「復原」回原樣', async ({ page }) => {
  const { D1, D2, D3, D4 } = BASE;
  await startWithPack(page);
  await expectDay(page, D4, B_D4);
  const before = await snapshot(page, [D1, D2, D3, D4]);

  const card = stopCard(page, D4, n(B.cafeG));
  await expect(card.getByText(OR, { exact: true }), '卡上的「或」').toBeVisible();
  await expect(card.getByText(ONLY_ONE_FITS, { exact: true }), '為什麼二選一').toBeVisible();
  await card.getByRole('button', { name: n(B.cafeH), exact: true }).click();
  await settled(page);
  await expectUndo(page, '咖啡廳庚 先留在候選池（別天排不進）');
  // 3/14：咖啡廳辛在咖啡廳庚原本的位置，其餘各站先後不變
  await expectDay(page, D4, [...B_D4.slice(0, 5), at('15:21–16:21', B.cafeH), B_D4[6]]);
  await expect(pinnedNote(page, D4), '3/14 變成照他調過的順序排').toBeVisible();
  await expect(droppedHead(page, D4), '咖啡廳辛排進去了：3/14 沒有站排不進').toHaveCount(0);
  await expectSame(page, before.slice(0, 3));   // 別天不跟著變

  // 候選頁：沒選的咖啡廳庚標順延中、選的咖啡廳辛排在 3/14
  await gotoTab(page, T.tabs.pool);
  await expect(poolRow(page, B.cafeG), '候選頁的咖啡廳庚').toHaveText('咖啡廳庚　順延中：別天排得進再排');
  await expect(poolRow(page, B.cafeH), '候選頁的咖啡廳辛').toHaveText('咖啡廳辛　已排 3/14（日）');

  // 復原列在下一個動作前都在：換頁回來還能按
  await gotoTab(page, T.tabs.plan);
  await pressUndo(page);
  await expectSame(page, before);
  await expect(pinnedNote(page, D4), '復原之後 3/14 不再是照調過的順序排').toHaveCount(0);
  await expect(droppedHead(page, D4), '復原之後咖啡廳辛回到「今天排不進」').toHaveText('今天排不進：1');
  await gotoTab(page, T.tabs.pool);
  await expect(poolRow(page, B.cafeG), '復原之後候選頁的咖啡廳庚').toHaveText('咖啡廳庚　已排 3/14（日）');
  await expect(poolRow(page, B.cafeH), '復原之後候選頁的咖啡廳辛').toHaveText('咖啡廳辛　沒排進');
});

test('二選一「或 B」（B 是候選池裡順路的店）：卡上寫「或 晨間喫茶　多繞 5 分」；按了晨間喫茶排在咖啡廳丙的原位置、咖啡廳丙排到 3/11，別天跟著變了什麼、這天多幾句提醒都接在復原列那一句後面；按「復原」四天都回原樣', async ({ page }) => {
  const { D1, D2, D3, D4 } = BASE;
  await startWithPack(page);
  await expectDay(page, D2, B_D2);
  const before = await snapshot(page, [D1, D2, D3, D4]);

  const card = stopCard(page, D2, n(B.cafeC));
  await expect(card.getByText(OR, { exact: true }), '卡上的「或」').toBeVisible();
  await expect(card.getByText('多繞 5 分', { exact: true }), '候選池來的那一家寫順路或多繞幾分').toBeVisible();
  await expect(card.getByText('晨間喫茶的簡介', { exact: true }), '那一家的簡介').toBeVisible();
  await card.getByRole('button', { name: n(B.bfCafe), exact: true }).click();
  await settled(page);

  // 咖啡廳丙排到 3/11 之後 3/11 整天重排，3/14 引擎排的站也跟著換：復原列把別天變了什麼、3/12 多幾句提醒都講出來
  await expectUndo(page, '咖啡廳丙 已排到 3/11（四）；別天跟著變了：3/14（日） 咖啡廳庚 排不進了、咖啡廳辛 排進來了、多了引擎排的 順路小店、順序也變了；3/12（五） 多 1 句提醒');
  // 3/12：晨間喫茶在咖啡廳丙原本的位置（寺院後面、晚餐店乙前面），其餘各站先後不變
  await expectDay(page, D2, [...B_D2.slice(0, 6), at('15:57–16:42', B.bfCafe), at('17:00–18:30', B.dinnerB), at('18:34–20:34', B.barB)]);
  await expect(pinnedNote(page, D2), '3/12 變成照他調過的順序排').toBeVisible();
  // 3/11：咖啡廳丙排進來了，卡上寫從哪一天順延
  await expect(stopCard(page, D1, n(B.cafeC)).getByText('從 3/12（五） 順延', { exact: true }), '順延過來的站卡上的小字').toBeVisible();
  // 復原列講的 3/14 那幾件事，畫面上對得上
  await expect(droppedItem(await openDropped(page, D4), B.cafeG), '3/14 咖啡廳庚在「今天排不進」').toBeVisible();
  await expect(stopCard(page, D4, n(B.cafeH)), '3/14 咖啡廳辛排進來了').toBeVisible();
  await expect(stopCard(page, D4, n(B.onway)), '3/14 多了引擎排的順路小店').toBeVisible();
  await expectSame(page, [before[2]]);   // 復原列沒提到的 3/13 沒有變

  await pressUndo(page);
  await expectSame(page, before);
  await expect(pinnedNote(page, D2), '復原之後 3/12 不再是照調過的順序排').toHaveCount(0);
  await expect(stopCard(page, D2, n(B.cafeC)).getByRole('button', { name: n(B.bfCafe), exact: true }), '復原之後「或 晨間喫茶」回來').toBeVisible();
});

test('選了「或 B」之後重新整理：兩天都還是選完的樣子——巷口咖啡在 5/7、那天還是「這天照你調過的順序排」，轉角咖啡在 5/6、還寫著「從 5/7（五） 順延」', async ({ page }) => {
  await startWithPack(page, 'plan-insert', PI.TRIP_NAME);
  const orKey = stopCard(page, PI.D2, n(PI.P.cafe3)).getByRole('button', { name: n(PI.P.cafe2), exact: true });
  await expect(orKey, '轉角咖啡卡上「或 巷口咖啡」那顆鍵').toBeVisible();
  await orKey.click();
  await settled(page);
  await expectUndo(page, '轉角咖啡 已排到 5/6（四）');
  const after = await snapshot(page, [PI.D1, PI.D2, PI.D3, PI.D4]);
  expect(after[0][1].map((s) => s.name), '選完 5/6 有轉角咖啡').toContain(n(PI.P.cafe3));
  expect(after[1][1].map((s) => s.name), '選完 5/7 有巷口咖啡、沒有轉角咖啡').toEqual(expect.arrayContaining([n(PI.P.cafe2)]));
  expect(after[1][1].map((s) => s.name), '選完 5/7 沒有轉角咖啡').not.toContain(n(PI.P.cafe3));

  // 選的那一下要存進這支裝置：只改畫面的話，重新整理之後又回到選之前（轉角咖啡在 5/7、巷口咖啡在「今天排不進」）
  await reloadOk(page);
  await expect(page.getByRole('heading', { level: 1, name: PI.TRIP_NAME, exact: true }), '重新整理之後旅程還在').toBeVisible();
  await settled(page);
  await expect(stopCard(page, PI.D2, n(PI.P.cafe2)), '選了「或 巷口咖啡」重新整理：巷口咖啡還在 5/7').toBeVisible();
  await expect(stopCard(page, PI.D1, n(PI.P.cafe3)), '選了「或 巷口咖啡」重新整理：轉角咖啡還在 5/6').toBeVisible();
  await expectSame(page, after);
  await expect(pinnedNote(page, PI.D2), '重新整理之後 5/7 還是照調過的順序排').toBeVisible();
  await expect(stopCard(page, PI.D1, n(PI.P.cafe3)).getByText('從 5/7（五） 順延', { exact: true }), '重新整理之後轉角咖啡的卡上還寫著從哪一天順延').toBeVisible();
  await expect(droppedHead(page, PI.D2), '重新整理之後 5/7 還是沒有「今天排不進」').toHaveCount(0);
  await expect(undoBar(page), '重新整理之後不能再復原那個動作').toHaveCount(0);
});

// ── 「今天排不進」的「排到別天」 ──

test('「今天排不進」的「排到別天」（別天排得進）：巷口咖啡排到 5/6、卡上寫「從 5/7（五） 順延」，5/7 的「今天排不進」不見了、候選頁寫已排 5/6；按「復原」回到「今天排不進」', async ({ page }) => {
  await startWithPack(page, 'plan-insert', PI.TRIP_NAME);
  await expectDay(page, PI.D1, PI_D1);
  const before = await snapshot(page, [PI.D1, PI.D2, PI.D3, PI.D4]);

  await expect(droppedHead(page, PI.D2), '5/7 有一站排不進').toHaveText('今天排不進：1');
  const list = await openDropped(page, PI.D2);
  const item = droppedItem(list, PI.P.cafe2);
  await expect(item, '那一條：店名、為什麼排不進、「排到別天」').toHaveText(`巷口咖啡 ${SAME_TYPE_FULL}${T.defer}`);
  await item.getByRole('button', { name: T.defer, exact: true }).click();
  await settled(page);

  await expectUndo(page, '巷口咖啡 已排到 5/6（四）');
  // 5/6：巷口咖啡排進來了（那天整天重排），卡上寫從哪一天順延
  await expectDay(page, PI.D1, [at('10:00–11:00', PI.P.cafe2), at('11:12–12:27', PI.P.gardenN), at('12:31–13:31', PI.P.lunchN), at('13:34–15:04', PI.P.oldStreet), at('17:00–18:30', PI.P.dinnerN)]);
  await expect(stopCard(page, PI.D1, n(PI.P.cafe2)).getByText('從 5/7（五） 順延', { exact: true }), '順延過來的站卡上的小字').toBeVisible();
  // 5/7：排好的那幾站不變，「今天排不進」不見了；它已經去別天了，轉角咖啡的卡不再出「或 巷口咖啡」
  await expectSame(page, before.slice(1));
  await expect(droppedHead(page, PI.D2), '5/7 的「今天排不進」不見了').toHaveCount(0);
  await expect(stopCard(page, PI.D2, n(PI.P.cafe3)).getByRole('button', { name: n(PI.P.cafe2), exact: true }), '5/7 不再拿它當「或 B」').toHaveCount(0);
  await gotoTab(page, T.tabs.pool);
  await expect(poolRow(page, PI.P.cafe2), '候選頁的巷口咖啡').toHaveText('巷口咖啡　已排 5/6（四）');
  await gotoTab(page, T.tabs.plan);

  await pressUndo(page);
  await expectSame(page, before);
  await expect(droppedHead(page, PI.D2), '復原之後回到「今天排不進」').toHaveText('今天排不進：1');
  await expect(droppedItem(await openDropped(page, PI.D2), PI.P.cafe2), '復原之後那一條還有「排到別天」').toContainText(T.defer);
  await expect(undoBar(page), '復原只有一次').toHaveCount(0);
});

test('排到別天之後重新整理：順延過去的那一站還在那一天、還寫著「從 5/7（五） 順延」，原本那天沒有「今天排不進」', async ({ page }) => {
  await startWithPack(page, 'plan-insert', PI.TRIP_NAME);
  const list = await openDropped(page, PI.D2);
  await droppedItem(list, PI.P.cafe2).getByRole('button', { name: T.defer, exact: true }).click();
  await settled(page);
  await expectUndo(page, '巷口咖啡 已排到 5/6（四）');
  const after = await snapshot(page, [PI.D1, PI.D2, PI.D3, PI.D4]);
  expect(after[0][1].map((s) => s.name), '5/6 有巷口咖啡').toContain(n(PI.P.cafe2));

  await reloadOk(page);
  await expect(page.getByRole('heading', { level: 1, name: PI.TRIP_NAME, exact: true }), '重新整理之後旅程還在').toBeVisible();
  await settled(page);
  await expectSame(page, after);
  await expect(stopCard(page, PI.D1, n(PI.P.cafe2)).getByText('從 5/7（五） 順延', { exact: true }), '重新整理之後卡上還寫著從哪一天順延').toBeVisible();
  await expect(droppedHead(page, PI.D2), '重新整理之後 5/7 還是沒有「今天排不進」').toHaveCount(0);
});

test('「今天排不進」的「排到別天」（別天都排不進）：復原列寫「咖啡廳辛 先留在候選池（別天排不進）」，它還在「今天排不進」、四天都沒動，候選頁標「順延中：別天排得進再排」；按「復原」候選頁回到「沒排進」', async ({ page }) => {
  const { D1, D2, D3, D4 } = BASE;
  await startWithPack(page);
  await expectDay(page, D4, B_D4);
  const before = await snapshot(page, [D1, D2, D3, D4]);
  await gotoTab(page, T.tabs.pool);
  await expect(poolRow(page, B.cafeH), '還沒按：候選頁的咖啡廳辛').toHaveText('咖啡廳辛　沒排進');
  await gotoTab(page, T.tabs.plan);

  const list = await openDropped(page, D4);
  await expect(droppedItem(list, B.cafeH), '那一條：店名、為什麼排不進、「排到別天」').toHaveText(`咖啡廳辛 ${SAME_TYPE_FULL}${T.defer}`);
  await droppedItem(list, B.cafeH).getByRole('button', { name: T.defer, exact: true }).click();
  await settled(page);
  await expectUndo(page, '咖啡廳辛 先留在候選池（別天排不進）');
  await expectSame(page, before);   // 哪一天都沒動
  await expect(droppedHead(page, D4), '它還在 3/14 的「今天排不進」').toHaveText('今天排不進：1');
  await expect(droppedItem(await openDropped(page, D4), B.cafeH), '那一條還在、理由沒變').toContainText(SAME_TYPE_FULL);
  await gotoTab(page, T.tabs.pool);
  await expect(poolRow(page, B.cafeH), '候選頁的咖啡廳辛').toHaveText('咖啡廳辛　順延中：別天排得進再排');

  await gotoTab(page, T.tabs.plan);
  await pressUndo(page);
  await expectSame(page, before);
  await gotoTab(page, T.tabs.pool);
  await expect(poolRow(page, B.cafeH), '復原之後候選頁的咖啡廳辛').toHaveText('咖啡廳辛　沒排進');
});

test('必去的站排不進時，「今天排不進」那一條沒有「排到別天」', async ({ page }) => {
  await startWithPack(page, 'plan-insert', PI.TRIP_NAME);
  await expect(droppedHead(page, PI.D4), '5/9 有一站排不進').toHaveText('今天排不進：1');
  const list = await openDropped(page, PI.D4);
  const item = droppedItem(list, PI.P.sundayOff);
  await expect(item, '那一條：店名與為什麼排不進，後面沒有鍵').toHaveText('週日公休的店 週日公休的店 今天沒開');
  await expect(item.getByRole('button'), '必去的站不能排到別天').toHaveCount(0);
  await expect(list.getByRole('button', { name: T.defer, exact: true }), '整份清單沒有「排到別天」').toHaveCount(0);
});

// ── 正在重排… ──

test('排到別天與「或 B」，按下去都先畫出「正在重排…」再出復原列', async ({ page }) => {
  await startWithPack(page, 'plan-insert', PI.TRIP_NAME);
  await watchTopBar(page);

  const list = await openDropped(page, PI.D2);
  await expectTopBar(page, '排到別天', () => droppedItem(list, PI.P.cafe2).getByRole('button', { name: T.defer, exact: true }).click(), ['沒有列', T.working, '復原列']);
  await expectUndo(page, '巷口咖啡 已排到 5/6（四）');
  await pressUndo(page);   // 回到原樣（復原自己也先畫「正在重排…」：那一條在 plan-edit.spec.mjs）

  const orKey = stopCard(page, PI.D2, n(PI.P.cafe3)).getByRole('button', { name: n(PI.P.cafe2), exact: true });
  await expectTopBar(page, '或 巷口咖啡', () => orKey.click(), ['沒有列', T.working, '復原列']);
  await expectUndo(page, '轉角咖啡 已排到 5/6（四）');
});
