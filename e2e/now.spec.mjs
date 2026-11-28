// 現場頁（底部的「現場」）：旅途中看的那一頁。照走時只有下一站；按「出發去下一站」前進並問上一站的評分；
// 「累了／腳痛」與「下一站快關門趕不上」會給幾種走法讓他選，選了才套。這一支把那一頁做得到的事一件一條：
//   下一站卡、出發與評分、我現在在這站、略過引擎排的站、試走的時鐘、今天走完了、路旁的店（我進去了）、
//   真的時間與試走切換、隔天自己換到今天（重新打開、切回前景）、補評卡、
//   早餐的「吃飯店早餐」「改天去」與復原、累了的三種走法、趕不上時的改案、套用之後存在這台裝置、收到新打包就丟掉、套過走法的那天回規劃頁改了就清掉、
//   評分按幾顆星就記幾顆、落後不到門檻不寫落後、
//   沒有「幾點關」的兩種站（白天站寫天黑前、固定時段寫幾點散場）、營業時間分兩段的店寫哪一段的關門時間。
// 每一條：開頁回 2xx（openApp、reloadOk）、用角色與文字斷言看得到、操作之後斷言結果、主控台錯誤 0 筆（fixtures.mjs 自動查）。
// 時鐘是釘住的（fixtures.mjs）：預設是基本世界出發前一天——今天不是旅程裡的日子，現場頁自動用試走、停在第一天；要「今天就是旅程的某一天」的那幾組各自用 test.use({ now }) 指定。
// 店名、日期從世界檔來（e2e/world/base.world.mjs、now-limits.world.mjs、lunch-break.world.mjs）；時刻與改案的內容是 App 現在排出來的，引擎的排法改了要跟著改（node e2e/world/_dump.mjs base 看現在排成什麼樣）。
import { test, expect, reloadOk } from './fixtures.mjs';
import { openApp, loadPack, gotoTab, gotoPlan, tabBar, settled, undoBar, dayBlock, stopCard, stopNames, readDay, expectDay, pressOnStop, openCorridor, corridorRow, openDropped, setNow, T, BASE } from './helpers.mjs';
import * as LIMITS from './world/now-limits.world.mjs';
import * as LB from './world/lunch-break.world.mjs';
import * as NEWER from './world/base-newer.world.mjs';

const { P, D1, D2, D3 } = BASE;
const n = (p) => p.name_zh;

// === 需修改 ===
/** 畫面上的字（src/ui/text.js「現場」那一段；改了文案這裡跟著改）。 */
const N = {
  pickDay: '哪一天',
  simulate: '試走模式',
  simOff: '用真的時間',
  plus15: '＋15 分',
  plus60: '＋60 分',
  simReset: '回到出門',
  jumpToday: '切到今天',
  nextStop: '下一站',
  late: (min) => `下一站　落後 ${min} 分`,
  early: (min) => `下一站　不急，還有 ${min} 分`,
  leave: '出發去下一站',
  arrived: '我現在在這站',
  dayDone: '今天走完了',
  maps: 'Google Maps 路線',
  skip: '略過這站',
  hotel: '吃飯店早餐',
  later: '改天去',
  back: '改回來',
  tired: '累了／腳痛',
  tiredClose: '先不用',
  tiredTitle: '先坐一下，少走路',
  proposals: '接下來可以這樣走',
  take: '照這個走',
  rateTitle: (name) => `${name} 怎麼樣？`,
  rateSkip: '略過',
  stars: ['1 踩雷', '2 留著', '3 順路才排', '4 備案', '5 優先', '6 必去'],
  rateLater: (when, names) => `${when}去的 ${names.join('、')} 還沒評分`,
  corridorNow: (names) => `會經過：${names.join('、')}`,
  corridorTitle: '這段路會經過的店，不是站：不排時間；進去了算落後，先吃留白',
  visitedDone: '進去過了',
  applied: /^現場改過，這天(有 \d+ 分鐘的勉強|沒有勉強的地方)$/,
  appliedDropped: '旅程更新過了，現場改過的走法已丟掉，照引擎重排的走',
  // 引擎排進來的站，下一站卡上的那一句
  noteBreakfast: '引擎先挑的早餐；不去就按『吃飯店早餐』或『改天去』',
  noteOnway: '順路排進來的，不想去可以略過',
  noteRest: '引擎插的恢復站，不想休息可以略過',
  // 同一家休息站在規劃頁那張卡上的那一句
  planNoteRest: '引擎插的恢復站，不要就按『不去了』',
  // 改案的名字（src/strategies/）
  sitOnly: '只坐一下，其他照走',
  goHome: '回住宿，今天到此為止',
  cutTail: '塞不下的砍掉',
};
/** 基本世界第一天 App 排出來的每一站（幾點到）：「我現在在這站」那份清單就是這幾行。 */
const DAY1 = [
  { at: '09:03', p: P.bfA }, { at: '09:41', p: P.museum }, { at: '11:47', p: P.lunchA }, { at: '12:50', p: P.onway }, { at: '13:23', p: P.vintageA },
  { at: '14:57', p: P.cafeA }, { at: '16:32', p: P.garden }, { at: '17:51', p: P.dinnerA }, { at: '19:25', p: P.barA },
];
/** 山城一日（e2e/world/now-limits.world.mjs）：兩站幾點到、卡上「幾點關」的位置寫什麼（天黑的時刻是 App 照 9/23 與那一站的座標算的）。 */
const LIMIT = {
  shrine: { at: '11:10', leg: '走 10 分　天黑 17:26 前', arrive: '11:10 到，待 45 分', warn: (name) => `${name} 17:26 天黑，這樣走會趕不上` },
  hall: { at: '18:20', leg: '走 6 分　20:30 散場', arrive: '18:20 到，待 160 分', warn: (name) => `${name} 20:30 就散了，這樣走會趕不上` },
};
// === 需修改（以上）===

/** 「我現在在這站」清單上某一站那顆鍵的字（例「14:57 咖啡廳甲」）。 */
const at = (p) => { const row = DAY1.find((x) => x.p === p); return `${row.at} ${n(p)}`; };

// ── 這一支自己用的小函式（現場頁的操作；helpers.mjs 還沒有這幾支）──

/** 開 App、收一包（預設基本世界）、到現場頁。 */
async function openNow(page, pack = 'base', tripName = BASE.TRIP_NAME) {
  await openApp(page);
  await loadPack(page, pack, tripName);
  await gotoTab(page, T.tabs.now);
}

const button = (page, name) => page.getByRole('button', { name, exact: true });

/** 按一顆鍵：先斷言它在（紅的時候講得出是少了哪一顆），再按。 */
async function press(page, name) {
  await expect(button(page, name), `要有「${name}」這顆鍵`).toBeVisible();
  await button(page, name).click();
}

/** 下一站那張卡：一個沒有名稱的 section，用卡上最上面那一句「下一站…」認。 */
const nextCard = (page) => page.getByRole('main').locator('section').filter({ has: page.getByText(/^下一站(\s|$)/) });

/** 斷言下一站是誰；leg＝「走幾分　幾點關」那一行、arrive＝「幾點到，待幾分」那一行（給了才比）。會等。 */
async function expectNext(page, name, { leg = null, arrive = null } = {}) {
  const card = nextCard(page);
  await expect(card.getByRole('heading', { level: 2 }), '下一站的店名').toHaveText(name);
  if (leg) await expect(card.getByText(leg, { exact: true }), `${name}：卡上要寫「${leg}」`).toBeVisible();
  if (arrive) await expect(card.getByText(arrive, { exact: true }), `${name}：卡上要寫「${arrive}」`).toBeVisible();
}

/** 斷言卡上最上面那一句（「下一站」「下一站　落後 30 分」「下一站　不急，還有 33 分」）。 */
async function expectStatus(page, text) {
  await expect(nextCard(page).getByText(text, { exact: true }), `卡上最上面那一句要是「${text}」`).toBeVisible();
}

/** 今天走完了那一句。 */
const dayDone = (page) => page.getByRole('main').getByRole('heading', { level: 2, name: N.dayDone, exact: true });

/** 離站跳出來的評分那一塊（「X 怎麼樣？」、六顆星、「略過」）：一個沒有角色的區塊，用它的標題認、往上一層就是整塊。 */
const ratingSheet = (page, name) => page.getByRole('heading', { level: 3, name: N.rateTitle(name), exact: true }).locator('..');

/**
 * 按「出發去下一站」，等上一站（name）的評分跳出來；how 是要按哪一顆（'5 優先' 這種、或「略過」），給 null 就放著不按（忘了評）。
 * 評分那一塊貼在畫面底部、蓋住底部的分頁列：要換頁之前得先按掉它。
 */
async function leave(page, name, how = N.rateSkip) {
  await press(page, N.leave);
  const sheet = ratingSheet(page, name);
  await expect(sheet, `離開 ${name} 之後跳出它的評分`).toBeVisible();
  if (!how) return;
  await sheet.getByRole('button', { name: how, exact: true }).click();
  await expect(sheet, `按了「${how}」之後評分那一塊收掉`).toHaveCount(0);
}

/** 點開「我現在在這站」、選一站（label 例「14:57 咖啡廳甲」）。 */
async function jumpTo(page, label) {
  await page.getByText(N.arrived, { exact: true }).click();
  await press(page, label);
}

/** 斷言試走的時鐘現在幾點（那一格只有時刻，現場頁上別的地方不會單獨出現「HH:MM」）。 */
async function expectClock(page, hm) {
  await expect(page.getByRole('main').getByText(hm, { exact: true }), `試走的時鐘要是 ${hm}`).toBeVisible();
}

/** 改案清單裡的某一案（用它的名字認，往上一層就是那一案整塊：名字、一句話、新的時間表、少掉什麼、「照這個走」）。 */
const proposal = (page, label) => page.getByText(label, { exact: true }).locator('..');

/** 選某一案的「照這個走」。 */
async function take(page, label) {
  await expect(proposal(page, label), `改案裡要有「${label}」這一案`).toBeVisible();
  await proposal(page, label).getByRole('button', { name: N.take, exact: true }).click();
}

/** 「接下來可以這樣走」那一塊的標題（下一站趕不上時才有）。 */
const proposalsTitle = (page) => page.getByRole('heading', { level: 3, name: N.proposals, exact: true });

/** 補評卡（「昨天去的 … 還沒評分」那張）：一個沒有名稱的 section，用標題認。 */
const rateLaterCard = (page) => page.getByRole('main').locator('section').filter({ has: page.getByRole('heading', { level: 3, name: /還沒評分$/ }) });
/** 補評卡上某一家那一列（店名、六顆星、略過）：沒有角色的一塊，用裡面的店名認。 */
const rateLaterRow = (page, name) => rateLaterCard(page).locator('div').filter({ has: page.getByText(name, { exact: true }) });

/**
 * 這台裝置記下的評分：{ 店的 id: 幾顆星（1–6）或 '略過' }。
 * 這一支唯一不看畫面的地方——讀的是 App 存在這台裝置的資料（localStorage 的 trip-pilot:field）：畫面上現在沒有任何地方顯示評過幾顆星，用看得到的東西驗不到「按幾顆就記幾顆」。
 * 等評分在畫面上看得到（回灌或候選頁）再改成用畫面驗。之後回灌工具吃的就是這個值。
 */
const storedRatings = (page) => page.evaluate(() => {
  const field = JSON.parse(localStorage.getItem('trip-pilot:field') ?? 'null');
  return Object.fromEntries(Object.entries(field?.ratings ?? {}).map(([id, r]) => [id, r?.skipped ? '略過' : r?.rating]));
});

/** 試走的時鐘往後撥幾個小時，等時鐘走到 hm。 */
async function forward(page, hours, hm) {
  for (let i = 0; i < hours; i += 1) await press(page, N.plus60);
  await expectClock(page, hm);
}

test.describe('照走（試走第一天）', () => {
  test('還沒出發：日期選單、試走的時鐘、下一站卡上的店名、走幾分、幾點關、幾點到待多久，出發與累了兩顆鍵都看得到；重新整理還在', async ({ page }) => {
    await openNow(page);
    const see = async (when) => {
      const day = page.getByLabel(N.pickDay);
      await expect(day, `${when}：日期選單停在第一天`).toHaveValue(D1);
      await expect(day.getByRole('option'), `${when}：選單裡是旅程的四天`).toHaveText(['3/11（四）', '3/12（五）', '3/13（六）', '3/14（日）']);
      // 今天不是旅程裡的日子：自動用試走，時鐘停在第一天出門那一刻
      await expect(button(page, N.simOff), `${when}：試走中，那顆鍵寫「用真的時間」`).toBeVisible();
      await expectClock(page, '09:00');
      for (const b of [N.plus15, N.plus60, N.simReset]) await expect(button(page, b), `${when}：「${b}」`).toBeVisible();
      await expectStatus(page, N.nextStop);
      await expectNext(page, n(P.bfA), { leg: '走 3 分　10:30 關', arrive: '09:03 到，待 30 分' });
      await expect(nextCard(page).getByText(N.noteBreakfast, { exact: true }), `${when}：引擎先挑的早餐那一句`).toBeVisible();
      await expect(nextCard(page).getByRole('link', { name: N.maps, exact: true }), `${when}：「${N.maps}」`).toBeVisible();
      await expect(button(page, N.leave), `${when}：「${N.leave}」`).toBeVisible();
      await expect(button(page, N.tired), `${when}：「${N.tired}」`).toBeVisible();
      await expect(page.getByText(N.arrived, { exact: true }), `${when}：「${N.arrived}」`).toBeVisible();
    };
    await see('一進來');
    await reloadOk(page);
    await expect(tabBar(page)).toBeVisible();
    await see('重新整理之後');
  });

  test('按「出發去下一站」：下一站換成下一家，跳出上一站的評分（六顆星＋略過）；按了星或略過那一塊就收掉；重新整理後走到哪還記得', async ({ page }) => {
    await openNow(page);
    await press(page, N.leave);
    await expectNext(page, n(P.museum), { leg: '走 8 分　17:00 關', arrive: '09:41 到，待 120 分' });
    const sheet = ratingSheet(page, n(P.bfA));
    await expect(sheet, '跳出早餐店甲的評分').toBeVisible();
    await expect(sheet.getByRole('button'), '評分那一塊：六顆星與略過').toHaveText([...N.stars, N.rateSkip]);
    await sheet.getByRole('button', { name: '5 優先', exact: true }).click();
    await expect(sheet, '按了星，評分那一塊收掉').toHaveCount(0);
    await expectNext(page, n(P.museum));

    await press(page, N.leave);
    await expectNext(page, n(P.lunchA), { leg: '走 6 分　14:30 關', arrive: '11:47 到，待 60 分' });
    const sheet2 = ratingSheet(page, n(P.museum));
    await expect(sheet2, '跳出博物館的評分').toBeVisible();
    await sheet2.getByRole('button', { name: N.rateSkip, exact: true }).click();
    await expect(sheet2, '按了略過，評分那一塊收掉').toHaveCount(0);

    await reloadOk(page);
    await expect(tabBar(page)).toBeVisible();
    await expectNext(page, n(P.lunchA));
  });

  test('評分：按幾顆星就記幾顆、按「略過」記成略過；重新整理後還記著', async ({ page }) => {
    await openNow(page);
    await leave(page, n(P.bfA), '5 優先');
    await expect.poll(() => storedRatings(page), { message: '按了早餐店甲的「5 優先」之後，這台裝置記下的評分' }).toEqual({ [P.bfA.id]: 5 });
    await leave(page, n(P.museum), '2 留著');
    await leave(page, n(P.lunchA), N.rateSkip);
    const all = { [P.bfA.id]: 5, [P.museum.id]: 2, [P.lunchA.id]: '略過' };
    await expect.poll(() => storedRatings(page), { message: '三站各按了 5 顆、2 顆、略過之後，這台裝置記下的評分' }).toEqual(all);

    await reloadOk(page);
    await expect(tabBar(page), '重新整理之後底部的分頁列').toBeVisible();
    await expectNext(page, n(P.onway));
    await expect.poll(() => storedRatings(page), { message: '重新整理之後，這台裝置記下的評分' }).toEqual(all);
  });

  test('忘了按出發：點開「我現在在這站」列出今天每一站，選一站下一站就對到那一站（不問評分）', async ({ page }) => {
    await openNow(page);
    await page.getByText(N.arrived, { exact: true }).click();
    // 那一塊是一個沒有名稱的 <details>：用它那一句「我現在在這站」認
    const list = page.locator('details').filter({ has: page.getByText(N.arrived, { exact: true }) });
    await expect(list.getByRole('button'), '清單：今天每一站幾點到＋店名').toHaveText(DAY1.map((x) => `${x.at} ${n(x.p)}`));
    await list.getByRole('button', { name: at(P.cafeA), exact: true }).click();
    await expectNext(page, n(P.cafeA), { leg: '走 4 分　21:00 關', arrive: '14:57 到，待 90 分' });
    await expect(page.getByRole('heading', { name: /怎麼樣？$/ }), '不是按出發：不問評分').toHaveCount(0);
  });

  test('引擎排進來的站可以「略過這站」：直接到下一站、不問評分，隔天的補評卡也不問它', async ({ page }) => {
    await openNow(page);
    for (const p of [P.bfA, P.museum, P.lunchA]) await leave(page, n(p));
    // 下一站是引擎排進來的順路站：卡上一句說明、多一顆「略過這站」
    await expectNext(page, n(P.onway), { leg: '走 3 分　20:00 關', arrive: '12:50 到，待 30 分' });
    await expect(nextCard(page).getByText(N.noteOnway, { exact: true }), '順路站卡上的那一句').toBeVisible();
    await press(page, N.skip);
    await expectNext(page, n(P.vintageA));
    await expect(page.getByRole('heading', { name: /怎麼樣？$/ }), '略過不問評分').toHaveCount(0);
    await expect(button(page, N.skip), '他自己勾的站沒有「略過這站」').toHaveCount(0);

    // 再出發一站、不評分；試走換到隔天：補評卡只問忘了評的古著店甲（按過略過的三站與略過的順路小店都不問）
    await leave(page, n(P.vintageA), null);
    await page.getByLabel(N.pickDay).selectOption(D2);
    await expect(rateLaterCard(page).getByRole('heading', { level: 3 }), '隔天的補評卡只問忘了評的那一站').toHaveText(N.rateLater('昨天', [n(P.vintageA)]));
  });

  test('試走的時鐘：＋15 分、＋60 分往後撥，卡上跟著寫「不急，還有 N 分」或「落後 N 分」；「回到出門」回到出門那一刻的第一站', async ({ page }) => {
    await openNow(page);
    await leave(page, n(P.bfA));
    // 下一站是博物館（排 09:41 到、走 8 分）：09:00 出發會早 33 分
    await expectClock(page, '09:00');
    await expectStatus(page, N.early(33));
    await press(page, N.plus15);
    await expectClock(page, '09:15');
    await expectStatus(page, N.early(18));
    await press(page, N.plus15);
    await expectClock(page, '09:30');
    await expectStatus(page, N.nextStop);   // 差不到門檻：只寫「下一站」
    await press(page, N.plus60);
    await expectClock(page, '10:30');
    await expectStatus(page, N.late(57));
    // 回到出門：時鐘回到 09:00、回到第一站
    await press(page, N.simReset);
    await expectClock(page, '09:00');
    await expectNext(page, n(P.bfA));
  });

  test('最後一站也出發了：寫「今天走完了」，沒有下一站卡、也沒有出發鍵', async ({ page }) => {
    await openNow(page);
    await jumpTo(page, at(P.barA));
    await expectNext(page, n(P.barA), { leg: '走 4 分　24:00 關', arrive: '19:25 到，待 120 分' });
    await leave(page, n(P.barA), '6 必去');
    await expect(dayDone(page), '最後一站出發之後寫「今天走完了」').toBeVisible();
    await expect(nextCard(page), '沒有下一站卡').toHaveCount(0);
    await expect(button(page, N.leave), '沒有出發鍵').toHaveCount(0);
    await expect(button(page, N.tired), '沒有累了鍵').toHaveCount(0);
  });

  test('下一站那一段路旁的店：「會經過：…」點開看得到每一家（進去約幾分、離路線多遠、簡介），按「我進去了」變成「進去過了」、清單還開著；規劃頁同一段也記著', async ({ page }) => {
    await openNow(page);
    await jumpTo(page, at(P.lunchA));
    const card = nextCard(page);
    const toggle = card.getByRole('button', { name: N.corridorNow([n(P.big), n(P.small)]), exact: true });
    await expect(toggle, '卡上要有「會經過：大店、小店」，一開始是收著的').toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle, '點了之後展開').toHaveAttribute('aria-expanded', 'true');
    // 展開的清單是一個沒有角色的區塊，用樣式名找（跟 helpers.mjs 的 openCorridor 同一種找法）
    const list = card.locator('.corridor-list');
    await expect(list.getByText(N.corridorTitle, { exact: true }), '清單最上面那一句').toBeVisible();
    const big = corridorRow(list, n(P.big));
    const small = corridorRow(list, n(P.small));
    await expect(big.getByText('進去約 180 分，離路線 40 公尺', { exact: true }), '大店那一列').toBeVisible();
    await expect(big.getByText('大店的簡介', { exact: true }), '大店的簡介').toBeVisible();
    await expect(small.getByText('進去約 20 分，離路線 40 公尺', { exact: true }), '小店那一列').toBeVisible();
    await expect(list.getByRole('button', { name: T.upgrade, exact: true }), '現場頁的清單沒有「升級成站」').toHaveCount(0);

    await small.getByRole('button', { name: T.visited, exact: true }).click();
    await expect(small.getByText(N.visitedDone, { exact: true }), '小店：按了「我進去了」之後寫「進去過了」').toBeVisible();
    await expect(small.getByRole('button', { name: T.visited, exact: true }), '小店：那顆鍵不見了').toHaveCount(0);
    await expect(big.getByRole('button', { name: T.visited, exact: true }), '大店沒按：鍵還在').toBeVisible();
    await expect(toggle, '按了之後清單還開著').toHaveAttribute('aria-expanded', 'true');

    // 規劃頁「博物館 → 午餐店甲」那一段的清單也記著
    await gotoPlan(page, BASE.TRIP_NAME);
    const planList = await openCorridor(page, D1, n(P.museum));
    await expect(corridorRow(planList, n(P.small)).getByText(N.visitedDone, { exact: true }), '規劃頁同一段：小店也是「進去過了」').toBeVisible();
    await expect(corridorRow(planList, n(P.big)).getByRole('button', { name: T.visited, exact: true }), '規劃頁同一段：大店還沒').toBeVisible();
  });
});

test.describe('今天是旅程的第一天（3/11 09:30）', () => {
  test.use({ now: `${D1} 09:30` });

  test('用真的時間：沒有試走的時鐘，落後幾分照現在算；按「試走模式」才有時鐘，按「用真的時間」回來', async ({ page }) => {
    await openNow(page);
    await expect(page.getByLabel(N.pickDay), '日期選單停在今天').toHaveValue(D1);
    const real = async (when) => {
      await expect(button(page, N.simulate), `${when}：用真的時間時那顆鍵寫「試走模式」`).toBeVisible();
      await expect(button(page, N.plus15), `${when}：真的時間沒有試走的時鐘`).toHaveCount(0);
      // 現在 09:30、走 3 分 09:33 到，排定 09:03：落後 30 分
      await expectStatus(page, N.late(30));
    };
    await real('一進來');
    await expect(button(page, N.jumpToday), '看的就是今天：沒有「切到今天」').toHaveCount(0);
    await expect(proposalsTitle(page), '只是落後、下一站還趕得上：不翻出改案').toHaveCount(0);

    await press(page, N.simulate);
    await expect(button(page, N.simOff), '試走中那顆鍵寫「用真的時間」').toBeVisible();
    await expectClock(page, '09:00');   // 試走從出門那一刻開始
    await expectStatus(page, N.nextStop);

    await press(page, N.simOff);
    await real('按了「用真的時間」');
  });

  test('隔天重新打開：現場頁自己換到今天、從今天第一站開始；昨天走到哪還記得，回頭看昨天時多一顆「切到今天」', async ({ page }) => {
    await openNow(page);
    await leave(page, n(P.bfA));
    await expectNext(page, n(P.museum));

    await setNow(page, `${D2} 08:30`);
    await reloadOk(page);
    await expect(tabBar(page)).toBeVisible();
    const day = page.getByLabel(N.pickDay);
    await expect(day, '隔天打開：日期換到今天').toHaveValue(D2);
    await expectNext(page, n(P.bfB), { leg: '走 4 分　10:30 關', arrive: '09:20 到，待 30 分' });
    await expectStatus(page, N.early(46));
    await expect(button(page, N.jumpToday), '看的就是今天：沒有「切到今天」').toHaveCount(0);

    // 回頭看昨天：進度還在博物館；看的不是今天所以自動用試走，多一顆「切到今天」
    await day.selectOption(D1);
    await expectNext(page, n(P.museum));
    await expect(button(page, N.simOff), '看的不是今天：自動用試走').toBeVisible();
    await press(page, N.jumpToday);
    await expect(day, '按了「切到今天」').toHaveValue(D2);
    await expectNext(page, n(P.bfB));
    await expect(button(page, N.jumpToday), '回到今天之後那顆鍵不見').toHaveCount(0);
  });

  test('App 沒關、隔天切回前景：現場頁也自己換到今天', async ({ page }) => {
    await openNow(page);
    await expect(page.getByLabel(N.pickDay), '一開始在第一天').toHaveValue(D1);
    await setNow(page, `${D2} 08:30`);
    // 「切回前景」沒有使用者在頁面裡做得到的動作：直接發瀏覽器那一刻會發的事件（頁面本來就是看得見的狀態）
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.getByLabel(N.pickDay), '切回前景：日期換到今天').toHaveValue(D2);
    await expectNext(page, n(P.bfB));
  });

  test('離站沒評分的站，隔天在現場頁頂端補一張卡：評過的與按過略過的不問；在卡上評了或略過那一列就消失，全部處理完卡就不見', async ({ page }) => {
    await openNow(page);
    await leave(page, n(P.bfA), '5 優先');
    await leave(page, n(P.museum), N.rateSkip);
    await leave(page, n(P.lunchA), null);        // 忘了評：放著不按
    await press(page, N.leave);                  // 再出發一站：評分那一塊換成這一站的，也不按
    await expect(ratingSheet(page, n(P.onway)), '評分那一塊換成順路小店的').toBeVisible();
    await expect(ratingSheet(page, n(P.lunchA)), '午餐店甲的評分被換掉了').toHaveCount(0);

    await setNow(page, `${D2} 08:30`);
    await reloadOk(page);
    await expect(tabBar(page)).toBeVisible();
    const title = rateLaterCard(page).getByRole('heading', { level: 3 });
    await expect(title, '隔天的補評卡：只問沒按的兩站').toHaveText(N.rateLater('昨天', [n(P.lunchA), n(P.onway)]));
    await expect(rateLaterRow(page, n(P.lunchA)).getByRole('button'), '補評卡每一家一列：六顆星與略過').toHaveText([...N.stars, N.rateSkip]);

    await rateLaterRow(page, n(P.lunchA)).getByRole('button', { name: '3 順路才排', exact: true }).click();
    await expect(title, '評了午餐店甲：卡上剩順路小店').toHaveText(N.rateLater('昨天', [n(P.onway)]));
    await rateLaterRow(page, n(P.onway)).getByRole('button', { name: N.rateSkip, exact: true }).click();
    await expect(rateLaterCard(page), '都處理完：卡不見了').toHaveCount(0);
    await expectNext(page, n(P.bfB));

    await reloadOk(page);
    await expect(tabBar(page)).toBeVisible();
    await expectNext(page, n(P.bfB));
    await expect(rateLaterCard(page), '重新整理也不會再問').toHaveCount(0);
    // 補評卡上按的也照按的那一顆記（離站當下按的 5 顆與略過、隔天補的 3 顆與略過）
    await expect.poll(() => storedRatings(page), { message: '這台裝置記下的評分（離站時按的與隔天在補評卡上按的）' }).toEqual({ [P.bfA.id]: 5, [P.museum.id]: '略過', [P.lunchA.id]: 3, [P.onway.id]: '略過' });
  });
});

test.describe('今天是旅程的第一天，比排定晚一點（3/11 09:15）', () => {
  test.use({ now: `${D1} 09:15` });

  test('落後 15 分以內不寫落後：現在出發會晚 15 分，卡上只寫「下一站」；再晚 1 分才寫「落後 16 分」', async ({ page }) => {
    await openNow(page);
    await expect(page.getByLabel(N.pickDay), '日期選單停在今天').toHaveValue(D1);
    await expect(button(page, N.simulate), '用真的時間（那顆鍵寫「試走模式」）').toBeVisible();
    // 現在 09:15、走 3 分 09:18 到，排定 09:03：晚 15 分，還在門檻內
    await expectNext(page, n(P.bfA), { leg: '走 3 分　10:30 關', arrive: '09:03 到，待 30 分' });
    await expectStatus(page, N.nextStop);
    await expect(nextCard(page).getByText(/落後/), '晚 15 分：卡上沒有「落後」').toHaveCount(0);

    // 再過一分鐘打開：晚 16 分，過了門檻
    await setNow(page, `${D1} 09:16`);
    await reloadOk(page);
    await expect(tabBar(page), '重新整理之後底部的分頁列').toBeVisible();
    await expectNext(page, n(P.bfA));
    await expectStatus(page, N.late(16));
  });
});

test.describe('早餐的鍵（下一站是引擎先挑的早餐）', () => {
  test('按「吃飯店早餐」：那天不排早餐、下一站變成原本的第二站，頁上有一次復原；按「復原」早餐回來', async ({ page }) => {
    await openNow(page);
    await expect(button(page, N.later), '早餐卡上也有「改天去」').toBeVisible();
    await press(page, N.hotel);
    await settled(page);
    await expect(undoBar(page).getByText('3/11（四） 的早餐改成在飯店吃', { exact: true }), '頁上的復原列那一句').toBeVisible();
    await expectNext(page, n(P.museum), { leg: '走 10 分　17:00 關', arrive: '09:10 到，待 120 分' });
    await expect(button(page, N.hotel), '下一站不是早餐了：沒有早餐那兩顆鍵').toHaveCount(0);

    await undoBar(page).getByRole('button', { name: T.undo, exact: true }).click();
    await settled(page);
    await expectNext(page, n(P.bfA), { leg: '走 3 分　10:30 關', arrive: '09:03 到，待 30 分' });
    await expect(undoBar(page), '復原之後那一列收掉').toHaveCount(0);
    await expect(button(page, N.hotel), '早餐回來了：鍵也回來').toBeVisible();
  });

  test('按「改天去」：那天不排早餐、那一家留給後面的日子；出發到下一站之後這一頁不再留復原列，規劃頁那天寫「早餐這天不排（…改天去）」', async ({ page }) => {
    await openNow(page);
    await press(page, N.later);
    await settled(page);
    await expect(undoBar(page).getByText(`3/11（四） 不排早餐，${n(P.bfA)} 改天去`, { exact: true }), '頁上的復原列那一句').toBeVisible();
    await expectNext(page, n(P.museum), { leg: '走 10 分　17:00 關' });

    await leave(page, n(P.museum));
    await expectNext(page, n(P.lunchA));
    await expect(undoBar(page), '出發之後現場頁不再留復原列').toHaveCount(0);

    await gotoPlan(page, BASE.TRIP_NAME);
    await expect(dayBlock(page, D1).getByText(`早餐這天不排（${n(P.bfA)} 改天去）`), '規劃頁第一天日期下面那一行').toBeVisible();
    await expect(dayBlock(page, D1).getByRole('button', { name: N.back, exact: true }), '旁邊一顆「改回來」').toBeVisible();
    await expect(stopCard(page, D1, n(P.bfA)), '第一天沒有早餐店甲那張卡了').toHaveCount(0);
  });
});

test.describe('累了／腳痛', () => {
  test('按了才展開三種走法（新的時間表、插了哪家休息、會少掉什麼），按「先不用」收起、行程不動；選「只坐一下」照這個走，下一站變成插進來休息的那一家，規劃頁那天標「現場改過」，重新整理還在', async ({ page }) => {
    await openNow(page);
    await leave(page, n(P.bfA));
    await expectNext(page, n(P.museum));
    await expect(button(page, N.take), '沒按「累了」之前不出改案').toHaveCount(0);

    await press(page, N.tired);
    await expect(button(page, N.tiredClose), '按了之後那顆鍵變成「先不用」').toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: N.tiredTitle, exact: true }), '展開那一塊的標題').toBeVisible();
    const sit = proposal(page, N.sitOnly);
    await expect(sit.getByText(new RegExp(`^09:07 ${n(P.bfCafe)} → 09:51 ${n(P.museum)} → `)), '只坐一下：新的時間表從休息那一家開始、博物館還在').toBeVisible();
    await expect(sit.getByText(`插了 ${n(P.bfCafe)} 休息`, { exact: true }), '只坐一下：寫插了哪一家').toBeVisible();
    const home = proposal(page, N.goHome);
    await expect(home.getByText('（今天到此為止）', { exact: true }), '回住宿：時間表是空的').toBeVisible();
    await expect(home.getByText(`少掉：${[P.museum, P.lunchA, P.vintageA, P.cafeA, P.garden, P.dinnerA, P.barA].map(n).join('、')}`, { exact: true }), '回住宿：他勾的站全部少掉').toBeVisible();
    await expect(button(page, N.take), '三案各一顆「照這個走」').toHaveCount(3);

    // 先不用：收起來，行程沒動
    await press(page, N.tiredClose);
    await expect(button(page, N.take), '按了「先不用」改案收起').toHaveCount(0);
    await expect(button(page, N.tired), '那顆鍵變回「累了／腳痛」').toBeVisible();
    await expectNext(page, n(P.museum), { arrive: '09:41 到，待 120 分' });

    // 再展開、選「只坐一下」
    await press(page, N.tired);
    await take(page, N.sitOnly);
    await expectNext(page, n(P.bfCafe), { leg: '走 7 分　18:00 關', arrive: '09:07 到，待 30 分' });
    await expect(nextCard(page).getByText(N.noteRest, { exact: true }), '引擎插的休息站卡上的那一句').toBeVisible();
    await expect(button(page, N.skip), '引擎插的休息站：可以略過').toBeVisible();
    await expect(button(page, N.take), '套了之後改案收起').toHaveCount(0);

    // 規劃頁那天：標「現場改過」，休息那一家排在早餐店甲後面
    const applied = async (when) => {
      await expect(dayBlock(page, D1).getByText(N.applied), `${when}：規劃頁第一天標「現場改過」`).toBeVisible();
      await expect.poll(async () => (await stopNames(page, D1)).slice(0, 3), { message: `${when}：第一天前三站` }).toEqual([P.bfA, P.bfCafe, P.museum].map(n));
      await expect(stopCard(page, D1, n(P.bfCafe)).getByText('09:07–09:37', { exact: true }), `${when}：休息那一家的時刻`).toBeVisible();
      await expect(stopCard(page, D1, n(P.bfCafe)).getByText(N.planNoteRest, { exact: true }), `${when}：休息那一家在規劃頁的卡上寫「引擎插的恢復站…」`).toBeVisible();
    };
    await gotoPlan(page, BASE.TRIP_NAME);
    await applied('套了之後');
    await expect(dayBlock(page, D2).getByText(N.applied), '別天沒有「現場改過」').toHaveCount(0);

    // 重新整理：套過的走法存在這台裝置
    await reloadOk(page);
    await expect(page.getByRole('heading', { level: 1, name: BASE.TRIP_NAME, exact: true })).toBeVisible();
    await settled(page);
    await applied('重新整理之後');
    await gotoTab(page, T.tabs.now);
    await expectNext(page, n(P.bfCafe));
  });

  test('選「回住宿，今天到此為止」：現場頁寫「今天走完了」；規劃頁那天只剩走過的站，沒去的都列在「今天排不進」', async ({ page }) => {
    await openNow(page);
    await jumpTo(page, at(P.museum));
    await press(page, N.tired);
    await take(page, N.goHome);
    await expect(dayDone(page), '選了回住宿：現場頁寫「今天走完了」').toBeVisible();

    await gotoPlan(page, BASE.TRIP_NAME);
    await expectDay(page, D1, [n(P.bfA)]);
    await expect(dayBlock(page, D1).getByText(N.applied), '規劃頁第一天標「現場改過」').toBeVisible();
    await expect(dayBlock(page, D1).getByText(`今天的主行程沒排進去（${n(P.museum)}）`, { exact: true }), '整天的提醒：主行程沒排進去').toBeVisible();
    const dropped = await openDropped(page, D1);
    await expect(dropped.getByRole('listitem'), '「今天排不進」列出沒去的七站').toHaveCount(7);
    await expect(dropped.getByRole('listitem').filter({ has: page.getByText(n(P.barA), { exact: true }) }), '每一家寫原因').toContainText('今天到此為止');
  });

  test('現場套過走法的那天，回規劃頁按一站的「不去了」：那一站真的拿掉、那天不再標「現場改過」（現場的走法清掉，回到引擎排的），重新整理後也是', async ({ page }) => {
    await openNow(page);
    await leave(page, n(P.bfA));
    await press(page, N.tired);
    await take(page, N.sitOnly);
    await expectNext(page, n(P.bfCafe));

    await gotoPlan(page, BASE.TRIP_NAME);
    await settled(page);
    const appliedLine = dayBlock(page, D1).getByText(N.applied);
    await expect(appliedLine, '套了之後規劃頁第一天標「現場改過」').toBeVisible();
    await expect(stopCard(page, D1, n(P.garden)), '按之前庭園在第一天').toBeVisible();

    // 套過的走法是一份寫死的時間表：規劃頁改了這天而它沒清掉的話，畫面照舊畫那一份——他按了「不去了」，那一站卻還在
    await pressOnStop(page, D1, n(P.garden), T.remove);
    await settled(page);
    await expect(undoBar(page), '按了「不去了」之後的復原列').toContainText(`已把 ${n(P.garden)} 從 3/11（四） 拿掉`);
    const cleared = async (when) => {
      await expect(stopCard(page, D1, n(P.garden)), `${when}：庭園不在第一天了`).toHaveCount(0);
      await expect(appliedLine, `${when}：第一天不再標「現場改過」`).toHaveCount(0);
      const names = await stopNames(page, D1);
      for (const p of BASE.PICKS[D1]) if (p !== P.garden) expect(names, `${when}：他勾的 ${n(p)} 還在`).toContain(n(p));
    };
    await cleared('按了之後');

    await reloadOk(page);
    await expect(page.getByRole('heading', { level: 1, name: BASE.TRIP_NAME, exact: true }), '重新整理之後旅程還在').toBeVisible();
    await settled(page);
    await cleared('重新整理之後');
  });

  test('現場改過的走法在收到新的打包檔之後丟掉：那天回到引擎排的，日期下面寫一句；行程也換成新包的（第三天少了新包拿掉的那一站）', async ({ page }) => {
    const removedInNewer = n(NEWER.REMOVED);   // 在桌機改過重打的那一版，第三天拿掉的那一站
    await openNow(page);
    await jumpTo(page, at(P.museum));
    await press(page, N.tired);
    await take(page, N.goHome);
    await expect(dayDone(page), '選了回住宿：現場頁寫「今天走完了」').toBeVisible();
    await gotoPlan(page, BASE.TRIP_NAME);
    await expect(stopCard(page, D3, removedInNewer), `舊的那一包第三天有${removedInNewer}`).toBeVisible();

    // 在桌機改過重打的那一包（同一趟旅程、打包時間比較晚）
    await loadPack(page, 'base-newer');
    await gotoPlan(page, BASE.TRIP_NAME);
    await settled(page);
    await expect(dayBlock(page, D1).getByText(N.appliedDropped, { exact: true }), '收了新包：第一天日期下面寫現場改過的走法丟掉了').toBeVisible();
    await expect(dayBlock(page, D1).getByText(N.applied), '不再標「現場改過」').toHaveCount(0);
    await expect(stopCard(page, D3, removedInNewer), `收了新包：第三天沒有${removedInNewer}了`).toHaveCount(0);
    await expectDay(page, D1, DAY1.map((x) => n(x.p)));
    // 走到哪還記得：現場頁的下一站回到博物館
    await gotoTab(page, T.tabs.now);
    await expectNext(page, n(P.museum), { arrive: '09:41 到，待 120 分' });
  });
});

test.describe('今天睡過頭（3/12 10:00 才打開）', () => {
  test.use({ now: `${D2} 10:00` });

  test('下一站快關門趕不上：卡上寫落後幾分，下面翻出「接下來可以這樣走」；選一案照這個走，下一站照那一案，規劃頁那天標「現場改過」', async ({ page }) => {
    await openNow(page);
    await expect(page.getByLabel(N.pickDay), '今天是 3/12').toHaveValue(D2);
    await expectNext(page, n(P.bfB), { leg: '走 4 分　10:30 關', arrive: '09:20 到，待 30 分' });
    await expectStatus(page, N.late(44));
    // 10:00 出發 10:04 到，再待 30 分就超過 10:30 關門：翻出改案
    await expect(page.getByText(`${n(P.bfB)} 10:30 關門，這樣走會趕不上`, { exact: true }), '趕不上那一句').toBeVisible();
    await expect(proposalsTitle(page), '翻出「接下來可以這樣走」').toBeVisible();
    await expect(button(page, N.leave), '改案只是多出來的選擇：照原本走的出發鍵還在').toBeVisible();
    await expect(proposal(page, N.cutTail).getByText(new RegExp(`^10:14 ${n(P.bookstore)} → 11:23 ${n(P.lunchB)} → `)), '「塞不下的砍掉」那一案的時間表：早餐不吃了、直接去書店').toBeVisible();

    await take(page, N.cutTail);
    await expectNext(page, n(P.bookstore), { leg: '走 14 分　20:00 關', arrive: '10:14 到，待 60 分' });
    await expect(proposalsTitle(page), '書店 20:00 才關：不再有改案').toHaveCount(0);

    await gotoPlan(page, BASE.TRIP_NAME);
    await expect(dayBlock(page, D2).getByText(N.applied), '規劃頁第二天標「現場改過」').toBeVisible();
    await expect.poll(async () => (await readDay(page, D2))[0], { message: '規劃頁第二天第一站' }).toEqual({ time: '10:14–11:14', name: n(P.bookstore) });
    await expect(stopCard(page, D2, n(P.bfB)), '早餐店乙不在行程裡了').toHaveCount(0);
  });
});

test.describe('下一站沒有「幾點關」的兩種（山城一日：e2e/world/now-limits.world.mjs）', () => {
  /** 開 App、收山城一日、到現場頁，用「我現在在這站」對到某一站（label 例「11:10 山頂神社」）。 */
  async function openAt(page, label) {
    await openNow(page, 'now-limits', LIMITS.TRIP_NAME);
    await jumpTo(page, label);
  }

  test('白天站（沒有營業時間的神社）：卡上寫「天黑 HH:MM 前」；快天黑才要出發，翻出改案「… 天黑，這樣走會趕不上」', async ({ page }) => {
    const shrine = n(LIMITS.P.shrine);
    await openAt(page, `${LIMIT.shrine.at} ${shrine}`);
    await expectNext(page, shrine, { leg: LIMIT.shrine.leg, arrive: LIMIT.shrine.arrive });
    await forward(page, 7, '16:00');
    await expect(proposalsTitle(page), '16:00 出發還來得及：不翻').toHaveCount(0);
    await forward(page, 1, '17:00');
    // 17:00 出發 17:10 到，再待 30 分就超過 17:26 天黑
    await expect(page.getByText(LIMIT.shrine.warn(shrine), { exact: true }), '天黑前趕不上那一句').toBeVisible();
    await expect(proposalsTitle(page), '翻出「接下來可以這樣走」').toBeVisible();
    await expect(button(page, N.take).first(), '至少一案可以選').toBeVisible();
  });

  test('固定時段的站（演奏會 19:00–20:30）：卡上寫「20:30 散場」；演奏中不算趕不上，散場之後才到才翻出改案「… 就散了，這樣走會趕不上」', async ({ page }) => {
    const hall = n(LIMITS.P.hall);
    await openAt(page, `${LIMIT.hall.at} ${hall}`);
    await expectNext(page, hall, { leg: LIMIT.hall.leg, arrive: LIMIT.hall.arrive });
    await forward(page, 11, '20:00');
    await expectStatus(page, N.late(106));
    await expect(proposalsTitle(page), '20:00 到場演奏會還沒散：不翻').toHaveCount(0);
    await forward(page, 1, '21:00');
    await expect(page.getByText(LIMIT.hall.warn(hall), { exact: true }), '散場之後才到那一句').toBeVisible();
    await expect(proposalsTitle(page), '翻出「接下來可以這樣走」').toBeVisible();
  });
});

test.describe('營業時間分兩段（有午休）的店（午休鎮一日：e2e/world/lunch-break.world.mjs）', () => {
  test('下一站是晚餐時段去的那一家（11:00–14:30、17:00–22:00 兩段）：卡上寫的是最後一段的關門時間「22:00 關」，不是午休開始的 14:30；到了晚餐時段離關門還久，不翻出改案', async ({ page }) => {
    const dinner = n(LB.P.dinner);
    await openNow(page, 'lunch-break', LB.TRIP_NAME);
    await jumpTo(page, `17:00 ${dinner}`);
    await expectNext(page, dinner, { leg: '走 2 分　22:00 關', arrive: '17:00 到，待 90 分' });
    await expect(nextCard(page).getByText(/14:30 關/), '卡上不是午休開始的那個時刻').toHaveCount(0);
    // 試走的時鐘撥到晚餐時段：17:00 出發 17:02 到，離 22:00 關門還有五個小時——拿錯段（14:30）的話這裡會說趕不上、翻出改案
    await forward(page, 8, '17:00');
    await expectStatus(page, N.nextStop);
    await expectNext(page, dinner, { leg: '走 2 分　22:00 關' });
    await expect(proposalsTitle(page), '17:00 出發離關門還久：不翻出改案').toHaveCount(0);
    await expect(page.getByText(/這樣走會趕不上$/), '沒有「…關門，這樣走會趕不上」那一句').toHaveCount(0);
  });
});
