// 四個分頁與開頭、規劃頁「看」的那一半（按鍵改行程的另有 spec）：
//   第一次打開的空白頁、載入示範旅程、底部四個分頁怎麼換與重新整理停在哪、
//   規劃頁每一天的標頭與每一張站卡上的字、整天的提醒放在哪、「幾點關」的另外兩種寫法、營業時間分兩段的店寫哪一段的關門時間、打開規劃頁自己捲到今天。
// 每一條都是：開頁回 2xx（openApp、reloadOk）、用角色與文字斷言看得到、操作之後斷言結果、主控台錯誤 0 筆（fixtures.mjs 自動查）。
// 店名、日期從世界檔來（e2e/world/base.world.mjs、now-limits.world.mjs、lunch-break.world.mjs；每天排成什麼樣看 node e2e/world/_dump.mjs base）。
// 時刻這類數字是 App 現在排出來的：引擎的排法改了要跟著改，那是需求變了，照實改並講明原因。
import { test, expect, reloadOk } from './fixtures.mjs';
import { openApp, startWithPack, gotoTab, gotoPlan, tabBar, dayBlock, stopCard, stopNames, pressOnStop, expectDay, settled, undoBar, openDropped, poolRow, setNow, T, BASE } from './helpers.mjs';
import * as LIMITS from './world/now-limits.world.mjs';
import * as LB from './world/lunch-break.world.mjs';

const { P, D1, D2, D3, D4 } = BASE;
const DAY_LABELS = ['3/11（四）', '3/12（五）', '3/13（六）', '3/14（日）'];

// === 需修改 ===
/** App 內建的示範旅程（src/demo/sendai.js；畫面上的字照那一檔）。 */
const DEMO = {
  button: '載入仙台示範',
  name: '仙台示範（8/13、8/17）',
  D1: '2026-08-13',
  D2: '2026-08-17',
  days: ['8/13（四）', '8/17（一）'],
  anchor1: '主行程：大崎八幡宮',
  anchor2: '古著店主題日，主行程：Utah',
  first: { name: '大崎八幡宮', time: '09:35–10:35', leg: '車 30 分、走 5 分', closes: '16:00 關', query: '大崎八幡宮 仙台' },
};
/** 畫面上的字（src/ui/text.js）：這一支用到、helpers.mjs 的 T 還沒有的幾句。 */
const X = {
  fillBrief: '先填需求單',
  poolTitle: '候選',
  packSection: '旅程資料',
  settingsTitle: '這四個數字你旅途中會想動',
  leave: '出發去下一站',
  tired: '累了／腳痛',
  pickDay: '哪一天',
  map: '地圖',
  route: '路線',
};
/** 第三天（睡飽的日子）App 排出來的樣子：11:00 出門、沒有早餐。 */
const THIRD_DAY = [
  { time: '11:10–12:25', name: P.cafeE.name_zh },
  { time: '12:30–13:00', name: P.bean.name_zh },
  { time: '13:08–13:23', name: P.drugA.name_zh },
  { time: '13:27–14:27', name: P.lunchC.name_zh },
  { time: '14:35–15:35', name: P.streetC.name_zh },
  { time: '15:39–16:39', name: P.shrine.name_zh },
  { time: '17:00–18:30', name: P.dinnerC.name_zh },
];
/** 每一天標頭上的字（勉強幾分那一行只驗有這一行，數字是引擎內部的分數）。 */
const HEAD = {
  [D1]: { anchor: '主行程：博物館', slot: '留白 90 分（排在最後）', depart: '↓ 09:00 出門，走 3 分' },
  [D2]: { anchor: '主行程：還沒選', slot: '留白 90 分（排在最後）', depart: '↓ 09:16 出門，走 4 分' },
  [D3]: { anchor: '主行程：街區丙', slot: '留白 90 分（排在最後；等開門用掉 13 分）', depart: '↓ 11:00 出門，走 10 分' },
  [D4]: { anchor: '主行程：溫泉', slot: '留白 90 分（排在最後；等開門用掉 26 分）', depart: '↓ 09:00 出門，走 10 分' },
};
/** 山城一日（e2e/world/now-limits.world.mjs）那兩站卡上「幾點關」的位置寫什麼：天黑的時刻是 App 照 9/23 與那一站的座標算的。 */
const LIMIT_TEXT = { dark: '天黑 17:26 前', ends: '20:30 散場', hallTime: '18:20–21:00' };
// === 需修改（以上）===

const h1 = (page, name) => page.getByRole('heading', { level: 1, name, exact: true });
const tab = (page, label) => tabBar(page).getByRole('link', { name: label, exact: true });
/** 某一天的日期標題。 */
const dayHead = (page, date) => dayBlock(page, date).getByRole('heading', { level: 2 });

test.describe('開頭與四個分頁', () => {
  test('第一次打開（這台裝置沒有旅程）：整趟、現場、候選都是同一張空白頁——一句說明、「去更新」、「載入仙台示範」；按「去更新」到設定頁，寫「這台裝置還沒有旅程」', async ({ page }) => {
    await openApp(page);
    const main = page.getByRole('main');
    await expect(tab(page, T.tabs.plan), '一打開落在「整趟」').toHaveClass(/active/);
    for (const label of [T.tabs.plan, T.tabs.now, T.tabs.pool]) {
      if (label !== T.tabs.plan) await gotoTab(page, label);
      await expect(h1(page, T.appName), `${label}：沒有旅程時是空白頁（標題 ${T.appName}）`).toBeVisible();
      await expect(main.getByText(T.emptyHint, { exact: true }), `${label}：沒有旅程時的那一句`).toBeVisible();
      await expect(main.getByRole('link', { name: T.goUpdate, exact: true }), `${label}：「${T.goUpdate}」`).toBeVisible();
      await expect(main.getByRole('button', { name: DEMO.button, exact: true }), `${label}：「${DEMO.button}」`).toBeVisible();
    }
    // 這一頁是桌機那支伺服器程式供應的（收得了需求單），所以空白頁還多一顆「先填需求單」
    await expect(main.getByRole('link', { name: X.fillBrief, exact: true }), `空白頁的「${X.fillBrief}」`).toBeVisible();

    // 重新整理：還在候選那一頁，還是空白頁
    await reloadOk(page);
    await expect(tab(page, T.tabs.pool), '重新整理之後還在「候選」').toHaveClass(/active/);
    await expect(main.getByText(T.emptyHint, { exact: true }), '重新整理之後還是空白頁').toBeVisible();

    // 按「去更新」：到設定頁（沒有旅程也開得了）
    await main.getByRole('link', { name: T.goUpdate, exact: true }).click();
    await expect(tab(page, T.tabs.settings), '按了「去更新」到設定頁').toHaveClass(/active/);
    await expect(h1(page, T.tabs.settings), '設定頁的標題').toBeVisible();
    await expect(main.getByText(T.noPack, { exact: true }), '設定頁寫這台裝置還沒有旅程').toBeVisible();
    await expect(main.getByText(T.emptyHint, { exact: true }), '設定頁不是空白頁').toHaveCount(0);
  });

  test('按「載入仙台示範」：整趟出現示範的兩天（主行程、第一站的時刻、要搭車的那一段），現場有下一站，候選有清單', async ({ page }) => {
    await openApp(page);
    const main = page.getByRole('main');
    await main.getByRole('button', { name: DEMO.button, exact: true }).click();

    // 整趟
    await expect(h1(page, DEMO.name), '按了之後規劃頁的標題是示範旅程的名字').toBeVisible();
    await settled(page);
    await expect(main.getByRole('heading', { level: 2 }), '示範旅程的兩天').toHaveText(DEMO.days);
    await expect(dayBlock(page, DEMO.D1).getByText(DEMO.anchor1, { exact: true }), '示範第一天的主行程').toBeVisible();
    await expect(dayBlock(page, DEMO.D2).getByText(DEMO.anchor2, { exact: true }), '示範第二天：主題日那一行').toBeVisible();
    await expect(stopCard(page, DEMO.D1, DEMO.first.name).getByText(DEMO.first.time, { exact: true }), '示範第一站的時刻').toBeVisible();
    expect((await stopNames(page, DEMO.D1)).length, '示範第一天排了幾站').toBeGreaterThanOrEqual(5);
    expect((await stopNames(page, DEMO.D2)).length, '示範第二天排了幾站').toBeGreaterThanOrEqual(5);
    // 出門那一段要搭車：寫「車 N 分、走 N 分」，路線連結是大眾運輸；示範的住宿沒有座標，不帶起點（Google Maps 用現在位置）
    const depart = dayBlock(page, DEMO.D1).getByText(`↓ 09:00 出門，${DEMO.first.leg}`);
    await expect(depart, '示範第一天出門那一段（要搭車）').toBeVisible();
    await expect(depart.getByRole('link', { name: X.route, exact: true }), '出門那一段的「路線」：大眾運輸、不帶起點').toHaveAttribute('href', `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(DEMO.first.query)}&travelmode=transit`);

    // 現場：下一站是第一天的第一站
    await gotoTab(page, T.tabs.now);
    await expect(main.getByRole('heading', { level: 2, name: DEMO.first.name, exact: true }), '現場頁的下一站').toBeVisible();
    await expect(main.getByText(`${DEMO.first.leg}　${DEMO.first.closes}`, { exact: true }), '現場頁：搭車幾分走幾分、幾點關').toBeVisible();
    await expect(main.getByRole('button', { name: X.leave, exact: true }), `現場頁的「${X.leave}」`).toBeVisible();

    // 候選：示範的店照店型分組、寫排在哪一天（每一組預設是收合的：poolRow 先把那一組展開）
    await gotoTab(page, T.tabs.pool);
    await expect(h1(page, X.poolTitle), '候選頁的標題').toBeVisible();
    await expect(await poolRow(page, DEMO.first.name), '候選頁：示範第一站那一列').toContainText('已排 8/13（四）');
  });

  test('底部分頁：整趟／現場／候選／設定各自的標題與關鍵元素看得到，選中的那一顆有標示；重新整理停在同一頁', async ({ page }) => {
    await startWithPack(page);
    const main = page.getByRole('main');
    // 每一頁要看得到什麼
    const pages = [
      { label: T.tabs.plan, hash: /#\/plan$/, see: async (when) => {
        await expect(h1(page, BASE.TRIP_NAME), `${when}整趟：旅程的名字`).toBeVisible();
        await expect(main.getByRole('heading', { level: 2 }), `${when}整趟：每一天的日期`).toHaveText(DAY_LABELS);
      } },
      { label: T.tabs.now, hash: /#\/now$/, see: async (when) => {
        await expect(page.getByLabel(X.pickDay), `${when}現場：日期選單停在第一天`).toHaveValue(D1);
        await expect(main.getByRole('heading', { level: 2, name: P.bfA.name_zh, exact: true }), `${when}現場：下一站的店名`).toBeVisible();
        await expect(main.getByRole('button', { name: X.leave, exact: true }), `${when}現場：「${X.leave}」`).toBeVisible();
        await expect(main.getByRole('button', { name: X.tired, exact: true }), `${when}現場：「${X.tired}」`).toBeVisible();
      } },
      { label: T.tabs.pool, hash: /#\/pool$/, see: async (when) => {
        await expect(h1(page, X.poolTitle), `${when}候選：標題`).toBeVisible();
        await expect(main.getByRole('heading', { level: 2, name: '咖啡廳（8）', exact: true }), `${when}候選：照店型分組`).toBeVisible();
      } },
      { label: T.tabs.settings, hash: /#\/settings$/, see: async (when) => {
        await expect(h1(page, T.tabs.settings), `${when}設定：標題`).toBeVisible();
        await expect(main.getByRole('heading', { level: 2, name: X.packSection, exact: true }), `${when}設定：「${X.packSection}」那一段`).toBeVisible();
        await expect(main.getByText(`這台裝置裡的旅程：${BASE.TRIP_NAME}（打包於 2027/03/01 20:00）`, { exact: true }), `${when}設定：這台裝置裡的旅程`).toBeVisible();
        await expect(main.getByRole('heading', { level: 2, name: X.settingsTitle, exact: true }), `${when}設定：四個數字那一段`).toBeVisible();
        await expect(page.getByLabel('一天走路上限（分鐘）'), `${when}設定：一天走路上限`).toHaveValue('150');
        await expect(page.getByLabel('每天留白（分鐘）'), `${when}設定：每天留白`).toHaveValue('90');
        await expect(page.getByLabel('預設幾點出門'), `${when}設定：預設幾點出門`).toHaveValue('09:00');
        await expect(page.getByLabel('每晚排夜間站'), `${when}設定：每晚排夜間站`).toBeChecked();
      } },
    ];
    for (const p of [pages[1], pages[2], pages[3], pages[0]]) {
      await gotoTab(page, p.label);
      await expect(page, `按「${p.label}」之後的網址`).toHaveURL(p.hash);
      await p.see('');
      for (const other of pages) if (other !== p) await expect(tab(page, other.label), `在「${p.label}」時「${other.label}」不是選中的`).not.toHaveClass(/active/);
      // 重新整理：停在同一頁
      await reloadOk(page);
      await expect(tab(page, p.label), `重新整理之後還在「${p.label}」`).toHaveClass(/active/);
      await p.see('重新整理之後，');
    }
    // 每一頁最底下那一行版本（建置時寫進去的：時間＋內容的指紋）
    await expect(page.getByText(/^版本 \d{12}-[0-9a-f]{8}$/), '頁面最底下的版本那一行').toBeVisible();
  });

  test('頁尾的版本那一行不會擋住底部的分頁：頁面捲到它跟分頁列疊在一起的位置，分頁照樣按得到', async ({ page }) => {
    // 11-29 候選頁折起來之後量到的：版本那一行原本畫在固定的分頁列上面，疊在一起時分頁中間那一條（16px 高）的點擊被它接走。
    // 規劃頁很長，捲到接近頁尾就會疊在一起；候選頁變短之後，展開一組就可能不用捲也疊在一起。
    await startWithPack(page);
    const version = page.getByText(/^版本 \d/);
    const link = tab(page, T.tabs.pool);
    const centerY = async (locator) => { const box = await locator.boundingBox(); return box.y + box.height / 2; };
    await expect(version, '頁面最底下的版本那一行').toBeVisible();
    // 捲到版本那一行的正中間落在「候選」那顆鍵的正中間
    const delta = (await centerY(version)) - (await centerY(link));
    await page.evaluate((dy) => window.scrollBy(0, dy), delta);
    await expect.poll(async () => Math.abs((await centerY(version)) - (await centerY(link))), { message: '版本那一行捲到跟分頁列疊在一起了（兩者正中間差幾 px）' }).toBeLessThan(4);
    await gotoTab(page, T.tabs.pool);
    await expect(h1(page, X.poolTitle), '按了「候選」真的換到候選頁').toBeVisible();
  });
});

test.describe('規劃頁看得到的東西', () => {
  test('每一天的標頭：日期、主行程（沒選的寫「還沒選」）、這天有幾分鐘的勉強、留白、幾點出門走幾分', async ({ page }) => {
    await startWithPack(page);
    await expect(page.getByRole('main').getByRole('heading', { level: 2 }), '四天的日期').toHaveText(DAY_LABELS);
    for (const [date, head] of Object.entries(HEAD)) {
      const block = dayBlock(page, date);
      await expect(block.getByText(head.anchor, { exact: true }), `${date} 主行程那一行要是「${head.anchor}」`).toBeVisible();
      await expect(block.getByText(/^這天(有 \d+ 分鐘的勉強|沒有勉強的地方)$/), `${date} 勉強幾分那一行`).toBeVisible();
      await expect(block.getByText(head.slot, { exact: true }), `${date} 留白那一行要是「${head.slot}」`).toBeVisible();
      await expect(block.getByText(head.depart), `${date} 出門那一行要是「${head.depart}」`).toBeVisible();
    }
  });

  test('站卡：時刻、店型小標、早餐與品項的小標、簡介與幾點關、到下一站走幾分；睡飽的那天從 11:00 排起、沒有早餐；引擎排進來的站卡上有一句說明', async ({ page }) => {
    await startWithPack(page);
    // 睡飽的日子（第三天）：每一站的時刻與店名
    await expectDay(page, D3, THIRD_DAY);
    const card = (date, p) => stopCard(page, date, p.name_zh);
    // 店型小標（挑店名跟店型不同字的幾家）
    for (const [date, p, cat] of [[D3, P.cafeE, '咖啡廳'], [D3, P.bean, '店'], [D3, P.drugA, '藥妝'], [D3, P.lunchC, '吃的'], [D3, P.streetC, '街區'], [D1, P.vintageA, '古著店'], [D1, P.barA, '酒吧'], [D4, P.market, '市場']]) {
      await expect(card(date, p).getByText(cat, { exact: true }), `${p.name_zh} 的店型小標「${cat}」`).toBeVisible();
    }
    // 品項小標：為了買某樣東西才去的店
    await expect(card(D3, P.bean).getByText('咖啡豆', { exact: true }), '豆子店的品項小標「咖啡豆」').toBeVisible();
    await expect(card(D3, P.drugA).getByText('香水', { exact: true }), '藥妝甲的品項小標「香水」').toBeVisible();
    await expect(card(D4, P.drugB).getByText('香水', { exact: true }), '藥妝乙的品項小標「香水」').toBeVisible();
    await expect(dayBlock(page, D1).getByText('香水', { exact: true }), '第一天沒有帶品項的店').toHaveCount(0);
    // 早餐小標：引擎先挑的早餐（第一天）、他勾的朝市落在早餐時段（第四天）；睡飽的第三天沒有
    await expect(card(D1, P.bfA).getByText('早餐', { exact: true }), '第一天早餐店甲的「早餐」小標').toBeVisible();
    await expect(card(D4, P.market).getByText('早餐', { exact: true }), '第四天朝市的「早餐」小標').toBeVisible();
    await expect(dayBlock(page, D3).getByText('早餐', { exact: true }), '睡飽的日子不排早餐').toHaveCount(0);
    // 簡介與幾點關
    await expect(card(D3, P.streetC).getByText('街區丙的簡介　22:00 關', { exact: true }), '街區丙：簡介與幾點關').toBeVisible();
    await expect(card(D4, P.market).getByText('朝市的簡介　10:30 關', { exact: true }), '朝市：簡介與幾點關').toBeVisible();
    // 到下一站走幾分；到了還沒開門要等的寫出來
    await expect(card(D3, P.cafeE).getByText('↓ 走 5 分'), '咖啡廳戊 → 豆子店走幾分').toBeVisible();
    await expect(card(D3, P.shrine).getByText('↓ 走 8 分，等開門 13 分（算留白）'), '神社 → 晚餐店丙：走幾分＋等開門').toBeVisible();
    await expect(card(D3, P.dinnerC).getByText(/^↓/), '最後一站後面沒有移動那一行').toHaveCount(0);
    // 引擎排進來的站：卡上一句說明
    await expect(card(D1, P.bfA).getByText('引擎先挑的早餐，不合意就按『換一家』；也可以改天去、或吃飯店早餐', { exact: true }), '引擎先挑的早餐那一句').toBeVisible();
    await expect(card(D1, P.onway).getByText('順路，引擎排進來的，不要就按『不去了』', { exact: true }), '引擎排的順路站那一句').toBeVisible();
    // 卡上的鍵：一般的站「換一家」「不去了」；主行程沒有「不去了」；引擎排的順路站沒有「換一家」；每一張卡都有「地圖」
    await expect(card(D3, P.shrine).getByRole('button'), '一般的站：換一家、不去了').toHaveText([T.swap, T.remove]);
    await expect(card(D3, P.streetC).getByRole('button'), '主行程沒有「不去了」').toHaveText([T.swap]);
    await expect(card(D1, P.onway).getByRole('button'), '引擎排的順路站沒有「換一家」').toHaveText([T.remove]);
    for (const [date, p] of [[D3, P.shrine], [D3, P.streetC], [D1, P.onway]]) await expect(card(date, p).getByRole('link', { name: X.map, exact: true }), `${p.name_zh} 的「${X.map}」`).toBeVisible();
  });

  test('站卡第一列的小標排在一起：品項小標就在店型小標旁邊，跟「店型＋早餐」那一種隔一樣近，不會一個懸在中間、一個被推到最右邊', async ({ page }) => {
    // 原話「行程的標籤位置有點跑掉了 on鞋跟店 標籤間隔太開了 其他有兩個標籤的有些就是正常的」：
    // 那一列是兩端對齊的排法，品項小標沒有跟店型小標包成一組時會被推到最右邊（兩個小標隔六七十 px）。這一條量的是位置，不是字。
    await startWithPack(page);
    const card = (date, p) => stopCard(page, date, p.name_zh);
    /** 這張卡上兩個小標（左、右）之間隔幾 px、是不是在同一列 */
    const gapOf = async (date, p, left, right) => {
      const a = await card(date, p).getByText(left, { exact: true }).boundingBox();
      const b = await card(date, p).getByText(right, { exact: true }).boundingBox();
      expect(a && b, `${p.name_zh} 的「${left}」「${right}」兩個小標都量得到`).toBeTruthy();
      return { gap: Math.round(b.x - (a.x + a.width)), sameRow: Math.abs(a.y - b.y) <= 4 };
    };
    const normal = await gapOf(D1, P.bfA, '吃的', '早餐');   // 他說正常的那一種：店型＋早餐
    expect(normal, '第一天早餐店甲：店型與早餐小標在同一列、隔不超過 12px').toEqual({ gap: expect.any(Number), sameRow: true });
    expect(normal.gap, '第一天早餐店甲：店型與早餐小標隔幾 px').toBeLessThanOrEqual(12);
    for (const [date, p, cat, item] of [[D3, P.bean, '店', '咖啡豆'], [D3, P.drugA, '藥妝', '香水'], [D4, P.drugB, '藥妝', '香水']]) {
      const got = await gapOf(date, p, cat, item);
      expect(got.sameRow, `${p.name_zh}：店型「${cat}」與品項「${item}」在同一列`).toBe(true);
      expect(got.gap, `${p.name_zh}：店型「${cat}」與品項「${item}」隔幾 px（要跟店型＋早餐那一種一樣近）`).toBe(normal.gap);
    }
  });

  test('整天的提醒寫在日期下面（主行程之後、站卡之前），某一站自己的提醒寫在那張卡上；「今天排不進」點開看得到是哪一家、為什麼', async ({ page }) => {
    await startWithPack(page);
    const block = dayBlock(page, D4);
    await expect(block.getByText('今晚沒排夜間站', { exact: true }), '第四天整天的提醒').toBeVisible();
    // 由上到下的先後：日期 → 主行程 → 整天的提醒 → 勉強幾分 → 留白 → 第一站
    const text = await block.innerText();
    const marks = ['3/14（日）', '主行程：溫泉', '今晚沒排夜間站', '這天有', '留白 90 分', '09:10–10:10'];
    const at = marks.map((m) => text.indexOf(m));
    expect(at.every((i) => i >= 0), `第四天那一塊裡找得到 ${marks.join('、')}（位置 ${at.join('、')}）`).toBe(true);
    expect(at, `由上到下的先後要是 ${marks.join(' → ')}`).toEqual([...at].sort((a, b) => a - b));
    // 沒有整天提醒的日子不會有這一句
    await expect(dayBlock(page, D1).getByText('今晚沒排夜間站', { exact: true }), '第一天沒有這一句').toHaveCount(0);

    // 某一站自己的提醒在那張卡上
    await expect(stopCard(page, D4, P.lunchD.name_zh).getByText('咖啡廳己接著午餐店丁，兩個坐下來的站連著', { exact: true }), '午餐店丁那張卡上自己的提醒').toBeVisible();

    // 今天排不進：一行「今天排不進：N」，點開每一家寫為什麼
    await expect(block.getByText(`${T.dropped}：1`, { exact: true }), '第四天有一行「今天排不進：1」').toBeVisible();
    const dropped = await openDropped(page, D4);
    await expect(dropped.getByRole('listitem'), '排不進的清單一家').toHaveCount(1);
    await expect(dropped.getByRole('listitem'), '那一家寫為什麼排不進').toContainText(`${P.cafeH.name_zh} 同類的店一天最多 2 家、勾了 3 家，它排在後面`);
    await expect(dropped.getByRole('button', { name: T.defer, exact: true }), `那一家旁邊有「${T.defer}」`).toBeVisible();
    for (const date of [D1, D2, D3]) await expect(dayBlock(page, date).getByText(new RegExp(`^${T.dropped}：`)), `${date} 沒有排不進的站`).toHaveCount(0);
  });

  test('站卡上「幾點關」的另外兩種（山城一日）：沒有營業時間的白天站寫「天黑 HH:MM 前」，固定時段的站寫「HH:MM 散場」', async ({ page }) => {
    await startWithPack(page, 'now-limits', LIMITS.TRIP_NAME);
    const card = (p) => stopCard(page, LIMITS.D1, p.name_zh);
    // 山頂神社沒有營業時間、只能白天去：那個位置寫天黑前（時刻是 App 照日期與座標算的）
    await expect(card(LIMITS.P.shrine).getByText(`山頂神社的簡介　${LIMIT_TEXT.dark}`, { exact: true }), `白天站：卡上寫「${LIMIT_TEXT.dark}」`).toBeVisible();
    // 音樂廳的演奏會釘 19:00–20:30：寫幾點散場；卡上的時刻是提前 40 分卡位到散場後 30 分
    await expect(card(LIMITS.P.hall).getByText(`音樂廳的簡介　${LIMIT_TEXT.ends}`, { exact: true }), `固定時段的站：卡上寫「${LIMIT_TEXT.ends}」`).toBeVisible();
    await expect(card(LIMITS.P.hall).getByText(LIMIT_TEXT.hallTime, { exact: true }), '固定時段的站：卡上的時刻含卡位與散場').toBeVisible();
    // 有營業時間的店照舊寫幾點關
    await expect(card(LIMITS.P.cafe).getByText('山城咖啡的簡介　20:00 關', { exact: true }), '有營業時間的店照舊寫幾點關').toBeVisible();
  });

  test('站卡上的「幾點關」：營業時間分兩段（有午休）的店，晚餐時段去的那一站寫的是最後一段的關門時間，不是午休開始的時刻（午休鎮一日）', async ({ page }) => {
    await startWithPack(page, 'lunch-break', LB.TRIP_NAME);
    const card = (p) => stopCard(page, LB.D1, p.name_zh);
    // 兩段晚餐開 11:00–14:30、17:00–22:00，排在 17:00–18:30（最後一段）：卡上寫 22:00 關
    await expect(card(LB.P.dinner).getByText('17:00–18:30', { exact: true }), '兩段晚餐排在晚餐那一段').toBeVisible();
    await expect(card(LB.P.dinner).getByText('兩段晚餐的簡介　22:00 關', { exact: true }), '兩段晚餐：卡上寫最後一段的關門時間').toBeVisible();
    await expect(card(LB.P.dinner).getByText(/14:30 關/), '兩段晚餐：卡上不是午休開始的那個時刻').toHaveCount(0);
    // 對照：只有一段的店照舊
    await expect(card(LB.P.cafe).getByText('午休咖啡的簡介　21:00 關', { exact: true }), '只有一段的店照舊寫那一段的關門時間').toBeVisible();
  });
});

test.describe('打開規劃頁自己捲到今天', () => {
  test('今天是旅程裡的日子：打開規劃頁捲到那一天，換頁再回來也會；今天不在旅程裡就停在最上面', async ({ page }) => {
    await startWithPack(page);
    // 預設的時鐘是出發前一天：不捲
    await expect(dayHead(page, D1), '今天不在旅程裡：第一天在畫面上').toBeInViewport();
    expect(await page.evaluate(() => window.scrollY), '今天不在旅程裡：停在最上面（捲了幾 px）').toBe(0);

    // 換成第三天早上、重新打開
    await setNow(page, `${D3} 10:00`);
    await reloadOk(page);
    await expect(h1(page, BASE.TRIP_NAME)).toBeVisible();
    await expect(dayHead(page, D3), '今天是 3/13：打開就捲到那一天').toBeInViewport();
    await expect(dayHead(page, D1), '第一天捲出畫面了').not.toBeInViewport();
    await expect.poll(async () => (await dayHead(page, D3).boundingBox())?.y ?? 9999, { message: '3/13 的日期在畫面上緣附近（離頂端幾 px）' }).toBeLessThan(120);

    // 換到候選再回整趟：又捲到今天
    await gotoTab(page, T.tabs.pool);
    await expect(h1(page, X.poolTitle), '換到候選頁').toBeVisible();
    await gotoPlan(page, BASE.TRIP_NAME);
    await expect(dayHead(page, D3), '換頁回來又捲到今天').toBeInViewport();
    await expect(dayHead(page, D1), '換頁回來：第一天不在畫面上').not.toBeInViewport();
  });

  test.describe('今天是第三天', () => {
    test.use({ now: `${D3} 10:00` });
    test('在規劃頁按鍵不會把畫面捲回今天：往回看 3/11、按一站的「不去了」，重排完畫面還在 3/11', async ({ page }) => {
      await startWithPack(page);
      await expect(dayHead(page, D3), '一進來在今天（3/13）').toBeInViewport();
      // 按第一天庭園的「不去了」（Playwright 會先把那張卡捲進畫面再按）
      await pressOnStop(page, D1, P.garden.name_zh, T.remove);
      await settled(page);
      await expect(undoBar(page), '復原列').toContainText(`已把 ${P.garden.name_zh} 從 3/11（四） 拿掉`);
      await expect(dayBlock(page, D1), '重排完畫面還在第一天').toBeInViewport();
      await expect(dayHead(page, D3), '沒有被捲回今天').not.toBeInViewport();
    });
  });
});
