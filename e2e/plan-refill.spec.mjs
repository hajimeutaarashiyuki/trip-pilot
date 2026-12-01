// 換一家把別天已排的店挪過來之後，它原本那天空出來的位置由引擎補一家（原話 #206「這很嚴重要先修」），
// 與換掉過的店在換一家清單上一定列得到（原話 #208「換掉的店 不會自動捕進來 但換一家的選項還是要有這間店」）。
// 「補哪一家」是主控的推導（當成對那一站按了換一家、引擎從還沒排的店裡挑一家；11-29 裁決 D-5 起排得進的幾家先比補上去之後那天的勉強分數、一樣才照清單的先後），
// 畫面上的字照 src/ui/text.js（寫死在這一邊）。
// 世界檔：world/refill.world.mjs（補站四日：沒有早餐店，引擎不會在重排時順手存檔）、world/refill-breakfast.world.mjs（補早餐三日）、
// world/refill-choice.world.mjs（補站選店三日）、world/refill-morning.world.mjs（補站早晨兩日）。先看傾印：node e2e/world/_dump.mjs refill。
//
// 流程清單（每一條都看過紅：寫的時候功能還沒做——11-29 改程式之前先跑過這一支；之後補的在暫存夾的複本上把功能改壞看）：
//   補上　　　 1 挪過來：清單上那一家多一行「選了：…那一站改成 R」；它原本那天那一站換成 R（不是清單上最近、剛被換掉的那一家）、其餘各站不變、沒有少晚餐；
//   　　　　　　 復原列「（從 … 挪過來，那天補上 R）」；R 的卡多一句來由、鍵跟一般的站一樣；按「復原」兩天回原樣
//   　　　　　 2 補上之後重新整理：兩天的改動、補的那一家與卡上那一句都還在（這個世界引擎不會順手存檔）；設定頁「本機改動：2 天有改」
//   　　　　　 3 補上之後對那天按「讓引擎重排這天」：補的那一家還在
//   補不了　　 4 那天沒有別家能當晚餐：清單上「選了：…會少晚餐」；選了之後那一站空著、復原列「（…那天那一站空著）；… 今天沒排晚餐」
//   　　　　　 5 不是哪一餐、沒有同類的店：清單上「選了：…那一站會空著」；復原列「（…那天那一站空著）」
//   引擎排的站 6 挪走引擎填空檔的那一家：補的那一家記成引擎排的站——卡上是引擎那一句接來由、只有「不去了」
//   　　　　　12 引擎補上的那一站，之後別天再做一個動作、再重新整理：還在原位置、還是引擎排的站、那一句來由還在
//   早餐　　　 7 挪走引擎排的早餐：引擎再挑一家排在第一站，卡上是早餐那一句接來由、早餐的三顆鍵
//   　　　　　 8 挪走他勾的、當早餐的朝市：照早餐的清單補一家，是那天的早餐、他的勾選
//   換掉過的店 9 清單的先後：之前換掉的（帶小標）→ 還沒排的照多繞少的在前 → 帶日期小標的；換掉過的店不拿來補（清單上它最近也跳過）；
//   　　　　　　 補上的那一站的清單也列得到換掉過的店；選了它之後它不再是換掉的店
//   　　　　　10 一般清單最多 6 家，換掉過的店不佔名額：換掉過的＋最近的六家共七家，第七近的那一家排不上；它不順路（多繞 12 分）也列得到，選了換回去
//   　　　　　11 換回來：換進來的店早開門、那一站提早了，別家那一刻都還沒開——原本排在這個位置的那一家照列，選了回到原本的時刻
//   審查之後修的（主控 11-29 的裁決 D-3、D-4、D-5、D-6；都在暫存夾的複本上、拿修之前的程式看過紅）：
//   　　　　　13 引擎挑的補站那張卡上沒有「或 …」那一行（世界檔 refill-choice）
//   　　　　　14 補哪一家先比過再選：補的是補上去之後那天比較不勉強的那一家，不一定是清單上第一家（世界檔 refill-choice）
//   　　　　　15 換成當天勾了沒排進的那一家、再從「之前換掉的」換回來：那天逐站逐時刻回到一開始、那一家回到「今天排不進」（世界檔 refill-choice）
//   　　　　　16 補上的那一家剛好能當早餐也不搶早餐卡（世界檔 refill-morning）
//   這四條照範本說明 11-29 新加的寫法：時刻與店名從畫面讀回來比、文案用關鍵詞找，不把別條釘過的時刻與整句再抄一次。
//   第二段修的（主控 11-29 的裁決 D-1、D-2、D-7、D-8、E-3；每一種改壞寫在 e2e/defects.mjs，用 e2e-kit 的 bench.mjs 在副本上逐筆看過紅）：
//   　　　　　17 挪過來的那一家之後按「不去了」：補上的卡那一句照舊、而且還是真的（只點名原本排的是哪一家、不寫它挪到哪一天）；重新整理後一樣（D-1）
//   　　　　　18 對補上的那一家按「不去了」：只少那一站、那天照舊照他調過的順序排；復原之後補上的那一家與那一句都回來（D-7）
//   　　　　　19 補上的早餐（他的勾選）再按早餐的「換一家」：換進來的店卡上不帶「補上的」，重新整理後也沒有（世界檔 refill-breakfast；D-7）
//   　　　　　20 補上去的是他那天自己勾了沒排進的那一家：清單那一行、復原列、卡上那一句點名都用短店名；那張卡照舊可以出「或 B」（世界檔 refill-own；D-7、D-3）
//   　　　　　21 清單上「選了：…」那一行的顏色跟著後果走：講會少晚餐、午餐、夜間站的是黃字的顏色，其餘（改成 X、空著、會少早餐）是簡介的灰色；深色模式也對（世界檔 refill-cost；D-2／B-1）
//   　　　　　22 選了「那一站改成 X，那天會少夜間站」的那一家：那天補的就是 X、真的多一句「今晚沒排夜間站」，復原列接著講、再接那天站上多幾句（世界檔 refill-cost；D-2、D-8）
//   　　　　　23 選了「那一站會空著，那天會少夜間站」的那一家：那一站空著、那天多一句「今晚沒排夜間站」，復原列照實講（世界檔 refill-cost；D-2）
//   　　　　　24 復原列講它原本那天站上多出的黃字：只有站上多了就是「；M/D（w） 多 N 句提醒」，N 就是那天站卡上多出來的句數（世界檔 refill-cost；D-8）
//   第 15 條另外補一句（E-3）：換回來之後換進來過的那一家回到「今天排不進」，復原列講「；X 排不進了」。
//   第 6、7 條的復原列改成整句比（D-7：補上的那一家只在括號裡講一次，後面不再講成「多了引擎排的 X」「早餐換成 X」）。
//   第 17–24 條照同一種寫法：別條釘過的整句不再抄；句數、顏色、補的是哪一家從畫面讀回來比（句數與時刻是規則算的，對不對由單元測試釘）。
import { test, expect, reloadOk } from './fixtures.mjs';
import { startWithPack, gotoTab, dayBlock, stopCard, stopNames, readDay, settled, undoBar, pressUndo, pressOnStop, openSwap, openDropped, swapOption, chooseSwap, dateLabel, T } from './helpers.mjs';
import * as RF from './world/refill.world.mjs';
import * as RB from './world/refill-breakfast.world.mjs';
import * as RC from './world/refill-choice.world.mjs';
import * as RM from './world/refill-morning.world.mjs';
import * as RK from './world/refill-cost.world.mjs';
import * as RO from './world/refill-own.world.mjs';

const { P, D1, D2, D3, D4 } = RF;
const DAYS = [D1, D2, D3, D4];
const DAY1 = dateLabel(D1); const DAY2 = dateLabel(D2); const DAY3 = dateLabel(D3);
/** 店名（畫面上的）：N.dinnerA === '晚餐甲'。 */
const N = Object.fromEntries(Object.entries(P).map(([key, poi]) => [key, poi.name_zh]));
/** 點名用的短店名：括號裡的註記拿掉（清單上「選了：…」那一行、復原列、卡上那一句用的是這個；站卡標題與清單上那一列的店名是全名）。 */
const short = (name) => name.replace(/（[^）]*）/g, '').trim();
/** 店名括號裡的那幾個字（沒有括號回 null）：拿來確認點名的地方真的沒把註記帶出來。 */
const noteIn = (name) => name.match(/（([^）]*)）/)?.[1] ?? null;

// === 需修改 ===
/** 畫面上的字（跟 src/ui/text.js 逐字相同；文案改了跟著改）。 */
const SAY = {
  swapped: (from, to, day) => `已把 ${day} 的 ${from} 換成 ${to}`,
  movedFilled: (day, fill) => `（從 ${day}挪過來，那天補上 ${fill}）`,
  movedEmpty: (day) => `（從 ${day}挪過來，那天那一站空著）`,
  willFill: (day, fill) => `選了：${day}那一站改成 ${fill}`,
  willEmpty: (day) => `選了：${day}那一站會空著`,
  willLose: (day, meal) => `選了：${day}會少${meal}`,
  willNight: '，那天會少夜間站',
  refilled: (name) => `補上的：原本排的 ${name} 挪走了，不合意就按『換一家』`,
  refilledEngine: (name) => `補上的：原本排的 ${name} 挪走了`,
  moreOn: (day, n) => `${day} 多 ${n} 句提醒`,
  andMore: (n) => `、多 ${n} 句提醒`,
  fell: (name) => `；${name} 排不進了`,
  held: '之前換掉的',
  placedOn: (day) => `${day}已排`,
  detour: (min) => `· 多繞 ${min} 分`,
  intro: (name) => `${name}的簡介`,
  filler: '引擎排進來填空檔的站，不要就按『不去了』',
  breakfastInserted: '引擎先挑的早餐，不合意就按『換一家』；也可以改天去、或吃飯店早餐',
  breakfastNote: (name) => `可以當早餐：${name}的早餐`,
  noDinner: '今天沒排晚餐',
  noBreakfast: '今天沒排早餐',
  noLunch: '今天沒排午餐',
  noNight: '今晚沒排夜間站',
  pinned: '這天照你調過的順序排',
  unpin: '讓引擎重排這天',
  unpinned: (day) => `已讓引擎重排 ${day}`,
  edits: (body) => `本機改動：${body}`,
  editsDays: (n) => `${n} 天有改`,
  swapTitle: (meal) => `${meal}換一家`,
  later: '改天去', hotel: '吃飯店早餐', map: '地圖', breakfastTag: '早餐',
  or: '或',
};
// === 需修改（以上）===

/** 四天畫面上每一站的時刻與店名。 */
async function snapshot(page, dates = DAYS) {
  const out = {};
  for (const date of dates) out[date] = await readDay(page, date);
  return out;
}
/** 斷言某一天畫面上的行程（會等）：expected 是店名的陣列（只比先後）或 [{ time, name }]。when 寫進失敗訊息。 */
async function expectStops(page, date, expected, when) {
  const namesOnly = expected.every((x) => typeof x === 'string');
  await expect.poll(async () => (namesOnly ? stopNames(page, date) : readDay(page, date)), { message: `${when}：${dateLabel(date)} 畫面上的行程（看假世界：node e2e/world/_dump.mjs refill）` }).toEqual(expected);
}
async function expectDays(page, snap, when, dates = DAYS) {
  for (const date of dates) await expectStops(page, date, snap[date], when);
}
const undoLine = (sentence) => `${sentence}${T.undo}${T.close}`;
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/**
 * 復原列整句、頭尾釘住，只有最後准接「；M/D（w） 多 N 句提醒」「；這天多 N 句提醒」那一種半句（days＝哪幾天可以有：日期的寫法或 '這天'）。
 * 句數是規則算出來的（換進來的店讓那天多了幾句黃字），不在這裡手抄；別的字多一個少一個都會紅——補上的那一家被重複講成「多了引擎排的 X」「早餐換成 X」「X 排進來了」就是紅在這裡。
 */
const undoLineMore = (sentence, days) => new RegExp(`^${esc(sentence)}(?:；(?:${days.map(esc).join('|')}) ?多 \\d+ 句提醒)*\\s*${esc(T.undo)}\\s*${esc(T.close)}\\s*$`);
const pinnedNote = (page, date) => dayBlock(page, date).getByText(SAY.pinned);
/** 站卡自己那一排鍵上的字（照先後；不含換一家清單裡的與路旁的）。那一排是卡裡一個沒有角色的區塊，用樣式名找。 */
const cardKeys = (card) => card.locator(':scope > .actions').getByRole('button').or(card.locator(':scope > .actions').getByRole('link')).allTextContents();
/** 換一家清單上的一列整列的字：店名＋小標、多繞幾分、（選了會怎樣）、簡介。 */
const row = (name, { tag = '', detour, will = '', note = '' }) => `${name}${tag} ${SAY.detour(detour)}${will}${note}${SAY.intro(name)}`;
async function planReady(page, tripName) {
  await expect(page.getByRole('heading', { level: 1, name: tripName, exact: true }), '規劃頁的旅程名').toBeVisible();
  await settled(page);
}

// ── 補上 ──

test('換一家選別天已排的店（挪過來）：清單上那一家多一行「選了：…那一站改成 R」；選了之後它原本那天那一站換成 R——不是清單上最近、剛被換掉的那一家——其餘各站不變、沒有少晚餐；復原列「（從 … 挪過來，那天補上 R）」；R 的卡多一句來由、鍵跟一般的站一樣；復原兩天回原樣', async ({ page }) => {
  await startWithPack(page, 'refill', RF.TRIP_NAME);
  const before = await snapshot(page);
  expect(before[D1].at(-1).name, '按之前 6/10 最後一站').toBe(N.dinnerA);
  expect(before[D2].at(-1).name, '按之前 6/11 最後一站').toBe(N.dinnerB);

  const list = await openSwap(page, D1, N.dinnerA);
  const moving = swapOption(list, N.dinnerB);
  await expect(moving.getByText(SAY.placedOn(DAY2), { exact: true }), '晚餐乙的小標').toBeVisible();
  await expect(moving.getByText(SAY.willFill(DAY2, N.dinnerE), { exact: true }), '晚餐乙那一列講選了之後 6/11 那一站改成誰').toBeVisible();
  await expect(swapOption(list, N.dinnerE).getByText(/^選了：/), '哪一天都還沒排的店沒有那一行').toHaveCount(0);
  await moving.click();
  await settled(page);

  await expect(undoBar(page), '挪過來之後的復原列').toHaveText(undoLine(`${SAY.swapped(N.dinnerA, N.dinnerB, DAY1)}${SAY.movedFilled(DAY2, N.dinnerE)}`));
  await expectStops(page, D1, [...before[D1].slice(0, -1), { time: '17:00–18:30', name: N.dinnerB }], '挪過來之後這天：晚餐乙在晚餐甲原本的位置');
  // 6/11 那一站的清單上最近的是晚餐甲（走 1 分）——它剛被換掉，不拿；補的是下一家還沒排的晚餐戊（走 4 分）
  await expectStops(page, D2, [...before[D2].slice(0, -1), { time: '17:00–18:30', name: N.dinnerE }], '挪過來之後它原本那天：那一站換成晚餐戊、其餘各站連時刻都不變');
  await expect(dayBlock(page, D2).getByText(SAY.noDinner, { exact: true }), '6/11 沒有少晚餐').toHaveCount(0);
  await expect(pinnedNote(page, D1), '這天釘住').toBeVisible();
  await expect(pinnedNote(page, D2), '它原本那天也釘住').toBeVisible();
  await expectDays(page, before, '挪店只動這兩天，其餘不變', [D3, D4]);

  const filled = stopCard(page, D2, N.dinnerE);
  await expect(filled.getByText(SAY.refilled(N.dinnerB), { exact: true }), '補上的那一家卡上多一句來由').toBeVisible();
  expect(await cardKeys(filled), '補上的那一家：鍵跟一般的站一樣').toEqual([T.swap, T.remove, SAY.map]);
  await expect(stopCard(page, D1, N.dinnerB).getByText(/^補上的：/), '挪過來的那一家不是補上的').toHaveCount(0);

  await pressUndo(page);
  await expectDays(page, before, '按了「復原」之後四天回到原樣');
  await expect(pinnedNote(page, D1), '復原之後 6/10 沒釘住').toHaveCount(0);
  await expect(pinnedNote(page, D2), '復原之後 6/11 沒釘住').toHaveCount(0);
  await expect(dayBlock(page, D2).getByText(/^補上的：/), '復原之後沒有補上的站').toHaveCount(0);
});

test('補上之後重新整理：兩天的改動、補的那一家與卡上那一句都還在、復原列不留；設定頁「本機改動：2 天有改」（這個世界沒有引擎挑的早餐，引擎不會順手存檔）', async ({ page }) => {
  await startWithPack(page, 'refill', RF.TRIP_NAME);
  await expect(page.getByText(/^引擎先挑的早餐/), '這一包沒有引擎挑的早餐（有的話這一條驗不到動作自己有沒有存）').toHaveCount(0);
  await chooseSwap(page, await openSwap(page, D1, N.dinnerA), N.dinnerB);
  const edited = await snapshot(page);
  expect(edited[D2].at(-1).name, '挪過來之後 6/11 最後一站是補上的晚餐戊').toBe(N.dinnerE);

  await reloadOk(page);
  await planReady(page, RF.TRIP_NAME);
  await expectDays(page, edited, '重新整理之後四天跟按完時一樣');
  await expect(stopCard(page, D2, N.dinnerE).getByText(SAY.refilled(N.dinnerB), { exact: true }), '重新整理之後補上的那一家卡上那一句還在').toBeVisible();
  await expect(pinnedNote(page, D1), '重新整理之後 6/10 還是釘住的').toBeVisible();
  await expect(pinnedNote(page, D2), '重新整理之後 6/11 還是釘住的').toBeVisible();
  await expect(undoBar(page), '重新整理之後不能再復原那個動作').toHaveCount(0);
  await gotoTab(page, T.tabs.settings);
  await expect(page.getByText(/^本機改動：/), '設定頁那一行').toContainText(SAY.edits(SAY.editsDays(2)));
});

test('補上之後對它原本那天按「讓引擎重排這天」：那天交回引擎，補的那一家還在（它是一筆勾選）；復原又釘回去', async ({ page }) => {
  await startWithPack(page, 'refill', RF.TRIP_NAME);
  await chooseSwap(page, await openSwap(page, D1, N.dinnerA), N.dinnerB);
  const pinned = await snapshot(page);
  await dayBlock(page, D2).getByRole('button', { name: SAY.unpin, exact: true }).click();
  await settled(page);
  await expect(undoBar(page), '按了「讓引擎重排這天」之後的復原列').toHaveText(undoLine(SAY.unpinned(DAY2)));
  await expect(pinnedNote(page, D2), '6/11 那一行小字消失').toHaveCount(0);
  const after = await stopNames(page, D2);
  expect(after, '交回引擎之後補的那一家還在').toContain(N.dinnerE);
  for (const pick of RF.PICKS[D2]) if (pick !== P.dinnerB) expect(after, `6/11 他勾的 ${pick.name_zh} 還在`).toContain(pick.name_zh);
  expect(after, '晚餐乙已經挪到 6/10，不會回來').not.toContain(N.dinnerB);
  await expect(dayBlock(page, D2).getByText(SAY.noDinner, { exact: true }), '交回引擎之後 6/11 還是有晚餐').toHaveCount(0);
  await pressUndo(page);
  await expectDays(page, pinned, '按了「復原」之後回到調過的順序');
  await expect(pinnedNote(page, D2), '復原之後 6/11 又釘回去').toBeVisible();
});

// ── 補不了 ──

test('它原本那天沒有別家能當晚餐：清單上那一家寫「選了：…會少晚餐」；選了之後那一站空著、其餘不變，復原列「（從 … 挪過來，那天那一站空著）；… 今天沒排晚餐」；復原回原樣', async ({ page }) => {
  await startWithPack(page, 'refill', RF.TRIP_NAME);
  const before = await snapshot(page);
  expect(before[D3].at(-1).name, '按之前 6/12 最後一站').toBe(N.dinnerD);
  const list = await openSwap(page, D1, N.dinnerA);
  const moving = swapOption(list, N.dinnerD);
  await expect(moving.getByText(SAY.willLose(DAY3, '晚餐'), { exact: true }), '晚餐丁那一列講選了之後 6/12 會少晚餐').toBeVisible();
  await moving.click();
  await settled(page);

  // 最後那半句是 6/10 自己多的一句黃字（晚餐丁在南邊，從公園甲過去走了回頭路）——既有的寫法，不是這一條要驗的
  await expect(undoBar(page), '挪過來之後的復原列').toHaveText(undoLine(`${SAY.swapped(N.dinnerA, N.dinnerD, DAY1)}${SAY.movedEmpty(DAY3)}；${DAY3} ${SAY.noDinner}；${DAY1} 多 1 句提醒`));
  await expect(stopCard(page, D1, N.dinnerD).getByText(`到 ${N.dinnerD} 這段走回頭路 1 分`, { exact: true }), '6/10 多的那一句黃字在晚餐丁的卡上').toBeVisible();
  await expectStops(page, D3, before[D3].slice(0, -1), '6/12：原順序只少晚餐丁、沒有補');
  await expect(dayBlock(page, D3).getByText(SAY.noDinner, { exact: true }), '6/12 日期下面多一句').toBeVisible();
  await expect(dayBlock(page, D3).getByText(/^補上的：/), '6/12 沒有補上的站').toHaveCount(0);
  await expect(pinnedNote(page, D3), '6/12 也釘住').toBeVisible();
  await pressUndo(page);
  await expectDays(page, before, '按了「復原」之後回到原樣');
});

test('不是哪一餐的站、它原本那天沒有同類的店可補：清單上「選了：…那一站會空著」；選了之後那一站空著，復原列「（從 … 挪過來，那天那一站空著）」', async ({ page }) => {
  await startWithPack(page, 'refill', RF.TRIP_NAME);
  const names = await stopNames(page, D2);
  const list = await openSwap(page, D1, N.bookA);
  await expect(list.getByRole('button'), '書店甲的換一家清單（就一家別天已排的書店）').toHaveText([row(N.bookB, { tag: SAY.placedOn(DAY2), detour: 3, will: SAY.willEmpty(DAY2) })]);
  await chooseSwap(page, list, N.bookB);
  await expect(undoBar(page), '挪過來之後的復原列').toContainText(`${SAY.swapped(N.bookA, N.bookB, DAY1)}${SAY.movedEmpty(DAY2)}`);
  await expectStops(page, D2, names.filter((name) => name !== N.bookB), '6/11：原順序只少書店乙');
  await expect(dayBlock(page, D2).getByText(/^補上的：/), '6/11 沒有補上的站').toHaveCount(0);
});

// ── 被挪走的是引擎排的站 ──

test('挪走引擎排進來填空檔的那一家：清單上「選了：…那一站改成 R」；它原本那天那個位置補的 R 記成引擎排的站——卡上是引擎那一句接來由、只有「不去了」沒有「換一家」；復原回原樣', async ({ page }) => {
  await startWithPack(page, 'refill', RF.TRIP_NAME);
  const before = await snapshot(page);
  const at = before[D3].findIndex((s) => s.name === N.cafeFill1);
  await expect(stopCard(page, D3, N.cafeFill1).getByText(SAY.filler, { exact: true }), '按之前 6/12 的咖啡補一是引擎排進來填空檔的站').toBeVisible();

  // 咖啡補一、咖啡補二的店名帶括號裡的註記：清單上那一列與站卡標題是全名，「選了：…」那一行、復原列、卡上那一句點名用短店名
  const list = await openSwap(page, D1, N.cafeA);
  await expect(list.getByRole('button'), '咖啡甲的換一家清單：還沒排的在前、別天引擎排的在後').toHaveText([
    row(N.cafeFill2, { detour: 5 }),
    row(N.cafeFill1, { tag: SAY.placedOn(DAY3), detour: 4, will: SAY.willFill(DAY3, short(N.cafeFill2)) }),
  ]);
  await chooseSwap(page, list, N.cafeFill1);
  // 整句：補上的那一家只在括號裡講一次，後面不再接「多了引擎排的 咖啡補二」（11-29 裁決 D-7）。括號後面只准接「；M/D 多 N 句提醒」——
  // 這天（6/10）咖啡補一換進來之後公園甲那一段多一句走回頭路的黃字，既有的寫法、不是這一條要驗的，句數不手抄
  await expect(undoBar(page), '挪過來之後的復原列（補上的那一家只講一次）').toHaveText(undoLineMore(`${SAY.swapped(N.cafeA, short(N.cafeFill1), DAY1)}${SAY.movedFilled(DAY3, short(N.cafeFill2))}`, [DAY1, DAY3]));
  await expectStops(page, D3, before[D3].map((s) => s.name).map((name) => (name === N.cafeFill1 ? N.cafeFill2 : name)), '6/12：那個位置換成咖啡補二，其餘各站先後不變');
  expect((await stopNames(page, D3)).indexOf(N.cafeFill2), '咖啡補二在咖啡補一原本的位置').toBe(at);
  const filled = stopCard(page, D3, N.cafeFill2);
  await expect(filled.getByText(`${SAY.filler}；${SAY.refilledEngine(short(N.cafeFill1))}`, { exact: true }), '補上的那一家：引擎那一句後面接來由').toBeVisible();
  expect(await cardKeys(filled), '補上的引擎站只有「不去了」').toEqual([T.remove, SAY.map]);
  await pressUndo(page);
  await expectDays(page, before, '按了「復原」之後回到原樣');
});

// 這一條的重新整理驗的是「存下來的內容讀回來還帶著引擎補的記號」；「動作自己有沒有存」由上面第 2 條驗——
// 這裡挪走引擎站之後，重排會把那天釘住的順序記回旅程檔一次（被挪走的那一筆改記在最後）、順手存檔，驗不到動作自己的那一次。
test('引擎補上的那一站，之後別天再做一個動作、再重新整理：它還在原位置、還是引擎排的站，卡上那一句來由也還在', async ({ page }) => {
  await startWithPack(page, 'refill', RF.TRIP_NAME);
  await chooseSwap(page, await openSwap(page, D1, N.cafeA), N.cafeFill1);
  const note = `${SAY.filler}；${SAY.refilledEngine(short(N.cafeFill1))}`;
  const filled = stopCard(page, D3, N.cafeFill2);
  await expect(filled.getByText(note, { exact: true }), '挪過來之後補上的那一家卡上那一句').toBeVisible();
  const day3 = await readDay(page, D3);

  // 別天再做一個動作（6/13 的庭園丙按「不去了」）：整趟會再排一次、改動再存一次
  await pressOnStop(page, D4, N.gardenC, T.remove);
  await settled(page);
  await expect.poll(() => stopNames(page, D4), { message: '6/13 的庭園丙拿掉了' }).not.toContain(N.gardenC);
  await expectStops(page, D3, day3, '別天做了動作之後 6/12 逐站逐時刻不變');
  await expect(filled.getByText(note, { exact: true }), '別天做了動作之後那一句還在').toBeVisible();
  expect(await cardKeys(filled), '別天做了動作之後它還是引擎排的站（只有「不去了」）').toEqual([T.remove, SAY.map]);

  await reloadOk(page);
  await planReady(page, RF.TRIP_NAME);
  await expectStops(page, D3, day3, '重新整理之後 6/12 逐站逐時刻不變');
  await expect(filled.getByText(note, { exact: true }), '重新整理之後那一句還在').toBeVisible();
  expect(await cardKeys(filled), '重新整理之後它還是引擎排的站').toEqual([T.remove, SAY.map]);
});

// ── 被挪走的是早餐 ──

test('挪走引擎排的早餐：那天的早餐由引擎再挑一家排在第一站——卡上是早餐那一句接來由、早餐的鍵照舊、沒有「今天沒排早餐」；復原回原樣', async ({ page }) => {
  const { P: B, D1: B1, D2: B2, D3: B3 } = RB;
  const dates = [B1, B2, B3];
  await startWithPack(page, 'refill-breakfast', RB.TRIP_NAME);
  const before = await snapshot(page, dates);
  expect(before[B1][0].name, '按之前 6/10 第一站是引擎挑的早餐一').toBe(B.bf1.name_zh);

  const list = await openSwap(page, B2, B.lunch2.name_zh);
  const moving = swapOption(list, B.bf1.name_zh);
  await expect(moving.getByText(SAY.placedOn(dateLabel(B1)), { exact: true }), '早餐一的小標').toBeVisible();
  await expect(moving.getByText(SAY.willFill(dateLabel(B1), B.bf3.name_zh), { exact: true }), '早餐一那一列講選了之後 6/10 那一站改成誰').toBeVisible();
  await moving.click();
  await settled(page);

  // 整句：補上的早餐只在括號裡講一次，後面不再接「早餐換成 早餐三」（11-29 裁決 D-7）。括號後面只准接「；M/D 多 N 句提醒」——
  // 這天（6/11）早餐一換進午餐那一站之後多了黃字（走回頭路、兩個坐下來的站連著），既有的寫法、不是這一條要驗的，句數不手抄
  await expect(undoBar(page), '挪過來之後的復原列（補上的早餐只講一次）').toHaveText(undoLineMore(`${SAY.swapped(B.lunch2.name_zh, B.bf1.name_zh, dateLabel(B2))}${SAY.movedFilled(dateLabel(B1), B.bf3.name_zh)}`, [dateLabel(B1), dateLabel(B2)]));
  await expectStops(page, B1, [B.bf3.name_zh, ...before[B1].slice(1).map((s) => s.name)], '6/10：第一站換成早餐三，其餘各站先後不變');
  await expect(dayBlock(page, B1).getByText(SAY.noBreakfast), '6/10 沒有「今天沒排早餐」').toHaveCount(0);
  const filled = stopCard(page, B1, B.bf3.name_zh);
  await expect(filled.getByText(SAY.breakfastTag, { exact: true }), '補上的那一家是那天的早餐（小標）').toBeVisible();
  await expect(filled.getByText(`${SAY.breakfastInserted}；${SAY.refilledEngine(B.bf1.name_zh)}`, { exact: true }), '補上的早餐：引擎那一句後面接來由').toBeVisible();
  expect(await cardKeys(filled), '補上的早餐：早餐卡的鍵').toEqual([T.swap, SAY.later, SAY.hotel, SAY.map]);
  await pressUndo(page);
  await expectDays(page, before, '按了「復原」之後回到原樣', dates);
});

test('挪走他勾的、當早餐的朝市：照早餐的換一家清單補一家——它是那天的早餐、是他的勾選（卡上多一句來由、有「換一家」）；復原回原樣', async ({ page }) => {
  const { P: B, D1: B1, D2: B2, D3: B3 } = RB;
  const dates = [B1, B2, B3];
  await startWithPack(page, 'refill-breakfast', RB.TRIP_NAME);
  const before = await snapshot(page, dates);
  expect(before[B3][0].name, '按之前 6/12 第一站是他勾的朝市').toBe(B.morningMarket.name_zh);

  const list = await openSwap(page, B2, B.westMarket.name_zh);
  await expect(list.getByRole('button'), '西市場的換一家清單（就一家別天已排的市場）').toHaveText([row(B.morningMarket.name_zh, { tag: SAY.placedOn(dateLabel(B3)), detour: 7, will: SAY.willFill(dateLabel(B3), B.bf3.name_zh) })]);
  await chooseSwap(page, list, B.morningMarket.name_zh);
  await expect(undoBar(page), '挪過來之後的復原列').toContainText(`${SAY.swapped(B.westMarket.name_zh, B.morningMarket.name_zh, dateLabel(B2))}${SAY.movedFilled(dateLabel(B3), B.bf3.name_zh)}`);
  await expectStops(page, B3, [B.bf3.name_zh, ...before[B3].slice(1).map((s) => s.name)], '6/12：第一站換成早餐三，其餘各站先後不變');
  await expect(dayBlock(page, B3).getByText(SAY.noBreakfast), '6/12 沒有「今天沒排早餐」').toHaveCount(0);
  const filled = stopCard(page, B3, B.bf3.name_zh);
  await expect(filled.getByText(SAY.breakfastTag, { exact: true }), '補上的那一家是那天的早餐（小標）').toBeVisible();
  await expect(filled.getByText(SAY.refilled(B.morningMarket.name_zh), { exact: true }), '補上的那一家卡上多一句來由').toBeVisible();
  await expect(filled.getByText(/^引擎先挑的早餐/), '它是他的勾選，不是引擎排的早餐').toHaveCount(0);
  // 6/12 是旅程最後一天：早餐卡沒有「改天去」
  expect(await cardKeys(filled), '補上的那一家：早餐卡的鍵').toEqual([T.swap, SAY.hotel, SAY.map]);
  await pressUndo(page);
  await expectDays(page, before, '按了「復原」之後回到原樣', dates);
});

// ── 換掉過的店 ──

test('換掉過的店在換一家清單上列在最前面、帶小標「之前換掉的」；清單的先後：之前換掉的 → 還沒排的照多繞少的在前 → 帶日期小標的。補站不拿換掉過的店（清單上它最近也跳過）；補上的那一站的清單也列得到換掉過的店；選了它之後它不再是換掉的店', async ({ page }) => {
  await startWithPack(page, 'refill', RF.TRIP_NAME);
  // 先看換之前的清單：還沒排的四家照多繞少的在前（各不相同），別天已排的兩家在後
  const first = await openSwap(page, D1, N.dinnerA);
  await expect(first.getByText(SAY.swapTitle('晚餐'), { exact: true }), '清單最上面那一句').toBeVisible();
  await expect(first.getByRole('button'), '6/10 晚餐甲的換一家清單').toHaveText([
    row(N.dinnerE, { detour: 1 }), row(N.dinnerF, { detour: 2 }), row(N.dinnerG, { detour: 3 }), row(N.dinnerH, { detour: 5 }),
    row(N.dinnerB, { tag: SAY.placedOn(DAY2), detour: 5, will: SAY.willFill(DAY2, N.dinnerE) }),
    row(N.dinnerD, { tag: SAY.placedOn(DAY3), detour: 10, will: SAY.willLose(DAY3, '晚餐') }),
  ]);
  await chooseSwap(page, first, N.dinnerE);   // 晚餐甲換成晚餐戊：晚餐甲變成換掉過的店
  await expect(undoBar(page), '換了之後的復原列').toHaveText(undoLine(SAY.swapped(N.dinnerA, N.dinnerE, DAY1)));

  // 換進來的那一站自己的清單（換回來）：晚餐甲多繞 4 分，比晚餐己、晚餐庚遠，還是排最前面
  const back = await openSwap(page, D1, N.dinnerE);
  await expect(back.getByRole('button'), '6/10 晚餐戊的換一家清單：之前換掉的 → 還沒排的 → 帶日期小標的').toHaveText([
    row(N.dinnerA, { tag: SAY.held, detour: 4 }),
    row(N.dinnerF, { detour: 2 }), row(N.dinnerG, { detour: 3 }), row(N.dinnerH, { detour: 5 }),
    row(N.dinnerB, { tag: SAY.placedOn(DAY2), detour: 5, will: SAY.willFill(DAY2, N.dinnerH) }),
    row(N.dinnerD, { tag: SAY.placedOn(DAY3), detour: 10, will: SAY.willLose(DAY3, '晚餐') }),
  ]);

  // 把 6/11 的晚餐乙挪過來：6/11 那一站的清單上晚餐甲（走 1 分）、晚餐戊（走 4 分）最近——一家是之前換掉的、一家是剛被換掉的，都不拿；補晚餐辛（走 5 分）
  await chooseSwap(page, back, N.dinnerB);
  await expect(undoBar(page), '挪過來之後的復原列').toHaveText(undoLine(`${SAY.swapped(N.dinnerE, N.dinnerB, DAY1)}${SAY.movedFilled(DAY2, N.dinnerH)}`));
  expect((await stopNames(page, D2)).at(-1), '6/11 補的是晚餐辛').toBe(N.dinnerH);

  // 補上的那一站的清單：換掉過的兩家都列得到（他自己決定要不要排到這天）
  const filled = await openSwap(page, D2, N.dinnerH);
  await expect(filled.getByRole('button'), '6/11 晚餐辛（補上的）的換一家清單').toHaveText([
    row(N.dinnerA, { tag: SAY.held, detour: 1 }), row(N.dinnerE, { tag: SAY.held, detour: 4 }),
    row(N.dinnerF, { detour: 6 }), row(N.dinnerG, { detour: 7 }),
    new RegExp(`^${N.dinnerB}${SAY.placedOn(DAY1)} `),
  ]);
  // 選了換掉過的晚餐甲：跟選一般候選一樣原位置換掉；之後它是 6/11 的站，別的清單上帶的是日期小標，不再是「之前換掉的」
  await chooseSwap(page, filled, N.dinnerA);
  await expect(undoBar(page), '選了換掉過的店之後的復原列').toHaveText(undoLine(SAY.swapped(N.dinnerH, N.dinnerA, DAY2)));
  expect((await stopNames(page, D2)).at(-1), '6/11 最後一站換成晚餐甲').toBe(N.dinnerA);
  await expect(dayBlock(page, D2).getByText(/^補上的：/), '晚餐甲是他自己選的，卡上不寫「補上的」（那一句不跟著那個位置留下來）').toHaveCount(0);
  const again = await openSwap(page, D1, N.dinnerB);
  await expect(swapOption(again, N.dinnerA).getByText(SAY.placedOn(DAY2), { exact: true }), '晚餐甲現在帶的是日期小標').toBeVisible();
  await expect(swapOption(again, N.dinnerA).getByText(SAY.held, { exact: true }), '晚餐甲不再是「之前換掉的」').toHaveCount(0);
  await expect(swapOption(again, N.dinnerE).getByText(SAY.held, { exact: true }), '晚餐戊還是「之前換掉的」').toBeVisible();
  await expect(swapOption(again, N.dinnerH).getByText(SAY.held, { exact: true }), '剛被換掉的晚餐辛也是「之前換掉的」').toBeVisible();
});

test('一般的換一家清單最多 6 家，換掉過的店不佔名額：酒吧丙換成酒吧一之後，酒吧一的清單＝換掉過的酒吧丙＋最近的六家，共七家；第七近的酒吧八排不上。酒吧丙多繞 12 分（超過順路的上限）還是列得到——它原本就排在這個位置；選了就換回去', async ({ page }) => {
  await startWithPack(page, 'refill', RF.TRIP_NAME);
  const before = await snapshot(page);
  const first = await openSwap(page, D4, N.barC);
  await expect(first.getByRole('button'), '6/13 酒吧丙的換一家清單：八家沒排的酒吧只列最近的六家').toHaveText([1, 2, 3, 4, 5, 6].map((k) => row(N[`bar${k}`], { detour: k })));
  await chooseSwap(page, first, N.bar1);
  const list = await openSwap(page, D4, N.bar1);
  await expect(list.getByRole('button'), '6/13 酒吧一的換一家清單：換掉過的酒吧丙＋最近的六家').toHaveText([
    row(N.barC, { tag: SAY.held, detour: 12 }),
    ...[2, 3, 4, 5, 6, 7].map((k) => row(N[`bar${k}`], { detour: k })),
  ]);
  await expect(swapOption(list, N.bar8), '第七近的酒吧八排不上').toHaveCount(0);
  await chooseSwap(page, list, N.barC);
  // 最後那半句：酒吧丙那一段本來就有一句「走回頭路」的黃字（酒吧一沒有），換回去又出現——既有的寫法
  await expect(undoBar(page), '換回去之後的復原列').toHaveText(undoLine(`${SAY.swapped(N.bar1, N.barC, dateLabel(D4))}；這天多 1 句提醒`));
  await expectStops(page, D4, before[D4], '換回去之後 6/13 跟一開始逐站逐時刻相同');
});

test('換回來：換進來的店比較早開門、那一站提早了——那一刻別家都還沒開，清單上只列得到原本排在這個位置的那一家（帶「之前換掉的」）；選了回到原本的時刻', async ({ page }) => {
  await startWithPack(page, 'refill', RF.TRIP_NAME);
  const before = await snapshot(page);
  await chooseSwap(page, await openSwap(page, D1, N.dinnerA), N.dinnerG);   // 晚餐庚 16:30 就開門
  await expectStops(page, D1, [...before[D1].slice(0, -1), { time: '16:49–18:19', name: N.dinnerG }], '換成晚餐庚：那一站提早到 16:49');
  const list = await openSwap(page, D1, N.dinnerG);
  await expect(list.getByRole('button'), '6/10 晚餐庚的換一家清單：16:49 還沒開門的店不列，原本排在這裡的晚餐甲照列').toHaveText([row(N.dinnerA, { tag: SAY.held, detour: 4 })]);
  await chooseSwap(page, list, N.dinnerA);
  await expect(undoBar(page), '換回去之後的復原列').toHaveText(undoLine(SAY.swapped(N.dinnerG, N.dinnerA, DAY1)));
  await expectStops(page, D1, before[D1], '換回去之後 6/10 跟一開始逐站逐時刻相同（晚餐甲等到 17:00 開門）');
});

// ── 審查之後修的（主控 11-29 的裁決 D-3、D-4、D-6）──
// 這幾條的時刻與店名都從畫面讀回來比（補的是哪一家、哪一家排不進由引擎決定，不寫死）；卡上那一句只認開頭「補上的：」（整句怎麼寫是別條在釘的）。

/** 某一天畫面上「補上的」那張卡（卡上有一句開頭是「補上的：」的字）。 */
const filledCard = (page, date) => dayBlock(page, date).getByRole('article').filter({ has: page.getByText(/補上的：/) });
/** 卡上二選一那一行開頭的「或」。 */
const orLine = (card) => card.getByText(SAY.or, { exact: true });
/** 斷言某一天畫面上逐站逐時刻就是 expected（會等）。world 寫進失敗訊息（傾印哪一個世界檔）。 */
async function expectSameDay(page, date, expected, when, world) {
  await expect.poll(() => readDay(page, date), { message: `${when}：${dateLabel(date)} 畫面上的行程（看假世界：node e2e/world/_dump.mjs ${world}）` }).toEqual(expected);
}

test('引擎挑的補站那張卡上沒有「或 …」那一行——那一家是引擎補的、不是他挑的，不合意的出口是卡上的「換一家」；他自己勾的咖啡廳排在同一個位置的時候有', async ({ page }) => {
  const { P: C, D1: C1, D2: C2, D3: C3 } = RC;
  await startWithPack(page, 'refill-choice', RC.TRIP_NAME);
  await expect(orLine(stopCard(page, C1, C.cafeA.name_zh)), '按之前：7/8 他勾的咖啡甲那張卡有「或 B」（這個位置配得出二選一）').toBeVisible();
  await expect(filledCard(page, C1), '按之前 7/8 沒有補上的卡').toHaveCount(0);

  // 7/9 的咖啡乙換成咖啡甲〔7/8（四）已排〕：7/8 空出來的位置由引擎補一家
  await chooseSwap(page, await openSwap(page, C2, C.cafeB.name_zh), C.cafeA.name_zh);
  const filled = filledCard(page, C1);
  await expect(filled, '挪過去之後 7/8 有一張補上的卡').toHaveCount(1);
  const spares = [C.cafeSpare1.name_zh, C.cafeSpare2.name_zh];
  const name = await filled.getByRole('heading', { level: 3 }).textContent();
  expect(spares, '補上的是那兩家沒排的咖啡廳之一').toContain(name);
  const other = spares.find((x) => x !== name);
  for (const date of [C1, C2, C3]) expect(await stopNames(page, date), `另一家（${other}）哪一天都還沒排——它還在候選池裡，照規則配得成「或 B」`).not.toContain(other);
  await expect(orLine(filled), '補上的那張卡不出「或 B」').toHaveCount(0);
  expect(await cardKeys(filled), '補上的那張卡的出口是「換一家」「不去了」').toEqual([T.swap, T.remove, SAY.map]);
});

test('補哪一家先比過再選：空出來的位置補的是補上去之後那天比較不勉強的那一家，不一定是那一站的換一家清單上第一家——快食晚餐排第一、只待 30 分，補了它酒吧要在門口等；補的是排第二的慢食晚餐', async ({ page }) => {
  const { P: C, D1: C1, D2: C2 } = RC;
  await startWithPack(page, 'refill-choice', RC.TRIP_NAME);
  // 7/9 晚餐乙那一站自己的清單：還沒排的兩家照多繞少的在前（快食晚餐、慢食晚餐）
  const own = await openSwap(page, C2, C.dinnerB.name_zh);
  await expect(own.getByRole('button').nth(0).getByText(C.dinnerQuick.name_zh, { exact: true }), '7/9 晚餐乙的換一家清單第一家是快食晚餐').toBeVisible();
  await expect(own.getByRole('button').nth(1).getByText(C.dinnerSlow.name_zh, { exact: true }), '第二家是慢食晚餐').toBeVisible();

  // 7/8 的晚餐甲換成晚餐乙〔7/9（五）已排〕：清單上那一行先講 7/9 那一站改成誰，按下去補的就是它
  const list = await openSwap(page, C1, C.dinnerA.name_zh);
  await expect(swapOption(list, C.dinnerB.name_zh).getByText(/^選了：/), '晚餐乙那一列先講選了之後 7/9 那一站改成慢食晚餐').toContainText(C.dinnerSlow.name_zh);
  await chooseSwap(page, list, C.dinnerB.name_zh);
  const filled = filledCard(page, C2);
  await expect(filled.getByRole('heading', { level: 3, name: C.dinnerSlow.name_zh, exact: true }), '7/9 補上的是慢食晚餐（清單上的第二家）').toBeVisible();
  expect(await stopNames(page, C2), '快食晚餐沒有排進 7/9').not.toContain(C.dinnerQuick.name_zh);
  expect((await stopNames(page, C2)).at(-1), '補上之後酒吧乙還是 7/9 最後一站').toBe(C.barB.name_zh);
  await expect(filled.getByText(/等開門/), '補上慢食晚餐之後，下一站（酒吧乙）不用在門口等').toHaveCount(0);
});

test('換成當天勾了沒排進的那一家、再從「之前換掉的」換回來：那天逐站逐時刻回到一開始（各家照自己那筆勾選的停留），換進來過的那一家回到「今天排不進」，復原列照實講「；X 排不進了」、不把它講成被擠掉', async ({ page }) => {
  const { D3: C3 } = RC;
  await startWithPack(page, 'refill-choice', RC.TRIP_NAME);
  const before = await readDay(page, C3);
  const placed = before.map((s) => s.name);
  const cafes = RC.D3_CAFES.map((p) => p.name_zh);
  const left = cafes.filter((name) => !placed.includes(name));
  expect(left, '7/10 勾了三家咖啡廳，排不進的有一家').toHaveLength(1);
  const out = left[0];
  await expect((await openDropped(page, C3)).getByText(out, { exact: true }), '按之前「今天排不進」列的是它').toBeVisible();

  // 排進去的兩家咖啡廳裡，找一家清單上列得到它的（換了不會害別的站排不進才列）
  let from = null; let list = null;
  for (const name of cafes.filter((x) => x !== out)) {
    list = await openSwap(page, C3, name);
    if (await swapOption(list, out).count()) { from = name; break; }
    await stopCard(page, C3, name).getByRole('button', { name: T.swap, exact: true }).click();
    await expect(list, `${name} 的清單收起來`).toHaveCount(0);
  }
  expect(from, '排進去的咖啡廳至少有一家的換一家清單列得到排不進的那一家').not.toBeNull();

  // 換過去：那一站換成它；兩家各自的停留不同，後面的時刻跟著變
  await chooseSwap(page, list, out);
  const swapped = await readDay(page, C3);
  expect(swapped.map((s) => s.name), '換過去之後那一站換成原本排不進的那一家').toEqual(placed.map((name) => (name === from ? out : name)));
  expect(swapped.map((s) => s.time), '兩家的停留不同：換過去之後時刻跟一開始不一樣（不然驗不到換回來有沒有還原）').not.toEqual(before.map((s) => s.time));

  // 換回來：清單最前面是被換掉的那一家，帶「之前換掉的」
  const back = await openSwap(page, C3, out);
  const first = back.getByRole('button').first();
  await expect(first.getByText(from, { exact: true }), '換回來的清單第一家是被換掉的那一家').toBeVisible();
  await expect(first.getByText(SAY.held, { exact: true }), '它帶「之前換掉的」').toBeVisible();
  await chooseSwap(page, back, from);
  await expectSameDay(page, C3, before, '換回來之後逐站逐時刻跟一開始相同', 'refill-choice');
  await expect((await openDropped(page, C3)).getByText(out, { exact: true }), '換進來過的那一家回到「今天排不進」').toBeVisible();
  // 換進來過的那一家回到排不進，復原列要講（11-29 裁決 E-3）：用「不去了」讓同一天別的站掉進排不進時那半句「；X 排不進了」，不寫成「擠掉了…」（沒有誰擠它）。
  // 最後可能再接「；這天多 N 句提醒」（換回來的那一家自己那幾句黃字回來了），句數不手抄
  await expect(undoBar(page), '換回來之後有復原列').toBeVisible();
  await expect(undoBar(page), '換回來之後的復原列：講換進來過的那一家排不進了').toHaveText(undoLineMore(`${SAY.swapped(out, from, dateLabel(C3))}${SAY.fell(out)}`, ['這天']));
  await expect(undoBar(page), '復原列不把回到排不進的那一家講成被擠掉').not.toContainText('擠掉');
});

test('補上的那一家剛好能當早餐也不搶早餐卡：早餐的小標與鍵留在原本的早餐上，補上的那一家是一般的站（換一家、不去了）', async ({ page }) => {
  const { P: M, D1: M1, D2: M2 } = RM;
  await startWithPack(page, 'refill-morning', RM.TRIP_NAME);
  const before = await stopNames(page, M2);
  expect(before[1], '按之前 7/16 第二站是他勾的晨間咖啡（排在早餐後面、還在早餐時段裡）').toBe(M.morningCafe.name_zh);
  const breakfast = stopCard(page, M2, before[0]);
  await expect(breakfast.getByText(SAY.breakfastTag, { exact: true }), '按之前 7/16 第一站是那天的早餐（小標）').toBeVisible();
  const keys = await cardKeys(breakfast);
  expect(keys, '早餐卡有「吃飯店早餐」').toContain(SAY.hotel);

  // 7/15 的下午咖啡換成晨間咖啡〔7/16（五）已排〕：7/16 那個位置補上能當早餐的早午餐咖啡
  await chooseSwap(page, await openSwap(page, M1, M.noonCafe.name_zh), M.morningCafe.name_zh);
  expect(await stopNames(page, M2), '7/16：晨間咖啡的位置換成早午餐咖啡，其餘各站先後不變').toEqual(before.map((name) => (name === M.morningCafe.name_zh ? M.brunchCafe.name_zh : name)));
  const filled = filledCard(page, M2);
  await expect(filled.getByRole('heading', { level: 3, name: M.brunchCafe.name_zh, exact: true }), '補上的那張卡是早午餐咖啡').toBeVisible();
  await expect(breakfast.getByText(SAY.breakfastTag, { exact: true }), '原本的早餐還是那天的早餐（小標還在）').toBeVisible();
  expect(await cardKeys(breakfast), '原本的早餐：早餐卡的鍵照舊').toEqual(keys);
  await expect(filled.getByText(SAY.breakfastTag, { exact: true }), '補上的那一家不是那天的早餐').toHaveCount(0);
  expect(await cardKeys(filled), '補上的那一家是一般的站').toEqual([T.swap, T.remove, SAY.map]);
});

// ── 第二段修的（主控 11-29 的裁決 D-1、D-2、D-7、D-8）──
// 補的是哪一家、句數、顏色都從畫面讀回來比；卡上那一句、復原列的括號這些別條釘過的句子，這裡只認開頭或用檔首同一份 SAY 組，不另外抄一份。

/** 某一天站卡上的黃字與提示（每一句的字，照畫面的先後）：卡上的黃字是卡裡的清單項目；「等開門」寫在移動那一行，不在裡面。 */
const cardWarnings = (page, date) => dayBlock(page, date).getByRole('article').getByRole('listitem').allTextContents();
/** 換一家清單上的一列裡「選了：…」那一行。 */
const willLine = (row) => row.getByText(/^選了：/);

test('挪過來的那一家之後按「不去了」：補上的那張卡那一句照舊、而且還是真的——只點名原本排的是哪一家，不寫它挪到哪一天（那一家現在哪一天都不在）；重新整理後一樣', async ({ page }) => {
  await startWithPack(page, 'refill', RF.TRIP_NAME);
  await chooseSwap(page, await openSwap(page, D1, N.dinnerA), N.dinnerB);   // 6/11 的晚餐乙挪到 6/10，6/11 那一站由引擎補一家
  const note = filledCard(page, D2).getByText(/^補上的：/);
  await expect(note, '挪過來之後 6/11 補上的那張卡那一句').toBeVisible();
  await expect(note, '那一句點名原本排的晚餐乙').toContainText(N.dinnerB);
  const said = await note.textContent();
  expect(said, '那一句不寫日期：寫了「挪到 6/10」，那一家之後再被拿掉、挪走、換掉就變成假話').not.toMatch(/\d+\/\d+/);

  // 在 6/10 對挪過來的晚餐乙按「不去了」：它現在哪一天都不在了
  await pressOnStop(page, D1, N.dinnerB, T.remove);
  await settled(page);
  await expect.poll(() => stopNames(page, D1), { message: '按了「不去了」之後 6/10 沒有晚餐乙' }).not.toContain(N.dinnerB);
  for (const date of [D2, D3, D4]) expect(await stopNames(page, date), `${dateLabel(date)} 也沒有晚餐乙`).not.toContain(N.dinnerB);
  await expect(note, '晚餐乙被拿掉之後，補上的那張卡那一句還看得到').toBeVisible();
  await expect(note, '而且一個字都沒變').toHaveText(said);

  await reloadOk(page);
  await planReady(page, RF.TRIP_NAME);
  await expect(note, '重新整理之後那一句還看得到').toBeVisible();
  await expect(note, '重新整理之後一個字都沒變').toHaveText(said);
});

test('對補上的那一家按「不去了」：那天只少那一站、其餘各站連時刻不變、照舊照他調過的順序排，復原列講拿掉了誰；按「復原」補上的那一家與卡上那一句都回來', async ({ page }) => {
  await startWithPack(page, 'refill', RF.TRIP_NAME);
  await chooseSwap(page, await openSwap(page, D1, N.dinnerA), N.dinnerB);
  const filled = filledCard(page, D2);
  await expect(filled, '挪過來之後 6/11 有一張補上的卡').toHaveCount(1);
  const name = await filled.getByRole('heading', { level: 3 }).textContent();
  const withFill = await snapshot(page);
  expect(withFill[D2].at(-1).name, '補上的那一家是 6/11 最後一站（拿掉它，前面各站的時刻不會動）').toBe(name);

  await pressOnStop(page, D2, name, T.remove);
  await settled(page);
  await expect(undoBar(page), '按了「不去了」之後的復原列講拿掉了誰').toContainText(name);
  await expectStops(page, D2, withFill[D2].slice(0, -1), '按了「不去了」之後 6/11：只少補上的那一站');
  await expect(filledCard(page, D2), '6/11 沒有補上的卡了').toHaveCount(0);
  await expect(pinnedNote(page, D2), '6/11 照舊照他調過的順序排').toBeVisible();
  await expectDays(page, withFill, '別天不變', [D1, D3, D4]);

  await pressUndo(page);
  await expectDays(page, withFill, '按了「復原」之後四天回到按之前');
  await expect(filledCard(page, D2).getByRole('heading', { level: 3, name, exact: true }), '復原之後補上的那一家回來了、卡上那一句也在').toBeVisible();
});

test('補上的早餐（他的勾選）再按早餐的「換一家」：換進來的店是那天的早餐、卡上不帶「補上的」——那是他自己選的；重新整理後也沒有', async ({ page }) => {
  const { P: B, D2: B2, D3: B3 } = RB;
  await startWithPack(page, 'refill-breakfast', RB.TRIP_NAME);
  await chooseSwap(page, await openSwap(page, B2, B.westMarket.name_zh), B.morningMarket.name_zh);   // 朝市挪到 6/11：6/12 的早餐補一家，記成他的勾選
  const filled = filledCard(page, B3);
  await expect(filled, '挪過來之後 6/12 有一張補上的卡').toHaveCount(1);
  await expect(filled.getByText(SAY.breakfastTag, { exact: true }), '補上的那一家是那天的早餐（小標）').toBeVisible();
  const first = await filled.getByRole('heading', { level: 3 }).textContent();

  // 對補上的早餐按「換一家」：早餐的清單上有還沒排的那一家（世界檔的第四家早餐店）
  const list = await openSwap(page, B3, first);
  await expect(list.getByText(SAY.swapTitle('早餐'), { exact: true }), '補上的早餐的清單最上面那一句').toBeVisible();
  await chooseSwap(page, list, B.bf4.name_zh);
  await expect.poll(async () => (await stopNames(page, B3))[0], { message: '6/12 第一站換成早餐四' }).toBe(B.bf4.name_zh);
  expect(await stopNames(page, B3), '原本補上的那一家不在 6/12 了').not.toContain(first);
  await expect(stopCard(page, B3, B.bf4.name_zh).getByText(SAY.breakfastTag, { exact: true }), '換進來的早餐四是那天的早餐（小標）').toBeVisible();
  await expect(dayBlock(page, B3).getByText(/補上的：/), '換進來的是他自己選的：6/12 沒有哪一張卡還寫「補上的」').toHaveCount(0);

  await reloadOk(page);
  await planReady(page, RB.TRIP_NAME);
  await expect(stopCard(page, B3, B.bf4.name_zh).getByText(SAY.breakfastTag, { exact: true }), '重新整理之後早餐四還是 6/12 的早餐').toBeVisible();
  await expect(dayBlock(page, B3).getByText(/補上的：/), '重新整理之後也沒有「補上的」（存下來的那筆勾選不帶引擎補的記號）').toHaveCount(0);
});

test('補上去的是他那天自己勾了、沒排進的那一家（他勾的先於引擎挑的）：清單那一行、復原列、卡上那一句點名都用短店名（括號裡的註記不帶）；它離開「今天排不進」；那張卡照舊可以出「或 B」', async ({ page }) => {
  const { P: O, D1: O1, D2: O2 } = RO;
  const DAYO1 = dateLabel(O1); const DAYO2 = dateLabel(O2);
  await startWithPack(page, 'refill-own', RO.TRIP_NAME);
  const before = await stopNames(page, O2);
  const left = RO.D2_CAFES.map((p) => p.name_zh).filter((name) => !before.includes(name));
  expect(left, '7/23 勾了三家咖啡廳，排不進的有一家').toHaveLength(1);
  const own = left[0];
  expect(noteIn(own), '這個世界的咖啡廳店名帶括號裡的註記（沒有的話驗不到短店名）').not.toBeNull();
  await expect((await openDropped(page, O2)).getByText(own, { exact: true }), '按之前「今天排不進」列的是它').toBeVisible();

  // 7/22 咖啡甲的清單上帶「7/23（五）已排」的第一家：那一行先講 7/23 那一站改成誰——他勾了沒排進的那一家，不是旁邊沒排的咖啡子、咖啡丑
  const list = await openSwap(page, O1, O.cafeA.name_zh);
  const moving = list.getByRole('button').filter({ has: page.getByText(SAY.placedOn(DAYO2), { exact: true }) }).first();
  await expect(moving, `咖啡甲的清單上有帶「${SAY.placedOn(DAYO2)}」的咖啡廳`).toBeVisible();
  const movedName = await moving.getByRole('strong').textContent();
  await expect(willLine(moving), '那一列先講 7/23 那一站改成他勾了沒排進的那一家，用短店名').toHaveText(SAY.willFill(DAYO2, short(own)));
  await moving.click();
  await settled(page);

  // 復原列：補上的那一家只在括號裡講一次（不另外講成「X 排進來了」），兩家都用短店名
  const bar = undoBar(page);
  await expect(bar, '挪過來之後的復原列').toHaveText(undoLineMore(`${SAY.swapped(O.cafeA.name_zh, short(movedName), DAYO1)}${SAY.movedFilled(DAYO2, short(own))}`, [DAYO1, DAYO2]));
  await expect(bar, '復原列不帶補上的那一家括號裡的註記').not.toContainText(noteIn(own));
  await expect(bar, '復原列不帶挪過來的那一家括號裡的註記').not.toContainText(noteIn(movedName));

  // 7/23：那一站換成他勾的那一家、其餘各站先後不變；「今天排不進」沒有東西了
  await expect.poll(() => stopNames(page, O2), { message: `7/23 那一站換成 ${own}，其餘各站先後不變（看假世界：node e2e/world/_dump.mjs refill-own）` }).toEqual(before.map((name) => (name === movedName ? own : name)));
  await expect(dayBlock(page, O2).getByText(new RegExp(`^${T.dropped}：`)), '7/23 的「今天排不進」沒有東西了').toHaveCount(0);
  const filled = stopCard(page, O2, own);
  await expect(filled.getByText(/^補上的：/), '補上的那一家卡上那一句點名原本排的那一家，用短店名').toHaveText(SAY.refilled(short(movedName)));
  expect(await cardKeys(filled), '補上的那一家：鍵跟一般的站一樣').toEqual([T.swap, T.remove, SAY.map]);
  // 它是他自己的勾選、不是引擎挑的：卡上照舊可以出「或 B」（旁邊還有哪一天都沒排的咖啡廳）
  await expect(orLine(filled), '他自己勾的那一家補上去之後，卡上照舊有「或 B」').toBeVisible();
});

test('清單上「選了：…」那一行的顏色跟著後果走：講會少晚餐、午餐、夜間站的那幾列跟那天的黃字同一個顏色，其餘（改成 X、會空著、會少早餐）是簡介的灰色；深色模式也對', async ({ page }) => {
  const { P: K, D1: K1, D3: K3 } = RK;
  await startWithPack(page, 'refill-cost', RK.TRIP_NAME);
  // 對照用的兩種顏色從畫面上既有的字讀：黃字＝8/7 日期下面那一句「今天沒排午餐」；灰色＝清單上那一家自己那一行簡介
  const yellowLine = dayBlock(page, K3).getByText(SAY.noLunch, { exact: true });
  await expect(yellowLine, '8/7 日期下面有一句黃字「今天沒排午餐」（拿它當黃字的顏色）').toBeVisible();
  const colorOf = (locator) => locator.evaluate((node) => getComputedStyle(node).color);
  /** 8/5 四張站卡的清單逐列看：回 { yellow, grey, seen: 每一列「選了：…」那一行的字 }。 */
  const sweep = async (scheme) => {
    await page.emulateMedia({ colorScheme: scheme });
    const yellow = await colorOf(yellowLine);
    const seen = []; let grey = null;
    for (const stop of [K.lunchA, K.bookA, K.dinnerA, K.barA]) {
      const list = await openSwap(page, K1, stop.name_zh);
      const rows = list.getByRole('button').filter({ has: page.getByText(/^選了：/) });
      const count = await rows.count();
      for (let i = 0; i < count; i += 1) {
        const row = rows.nth(i);
        const shop = await row.getByRole('strong').textContent();
        const text = await willLine(row).textContent();
        grey = await colorOf(row.getByText(SAY.intro(shop), { exact: true }));
        const costly = /會少(晚餐|午餐|夜間站)/.test(text);
        await expect(willLine(row), `${scheme}：${stop.name_zh} 的清單上 ${shop} 那一列「${text}」${costly ? '要跟那天的黃字同一個顏色' : '要是簡介的灰色'}`).toHaveCSS('color', costly ? yellow : grey);
        seen.push(text);
      }
      await stopCard(page, K1, stop.name_zh).getByRole('button', { name: T.swap, exact: true }).click();
      await expect(list, `${stop.name_zh} 的清單收起來`).toHaveCount(0);
    }
    expect(grey, `${scheme}：簡介的灰色與黃字是兩種顏色`).not.toBe(yellow);
    return { yellow, grey, seen };
  };

  const light = await sweep('light');
  // 這個世界備了六種（看假世界：node e2e/world/_dump.mjs refill-cost）；少了哪一種，上面的顏色就有一邊沒驗到
  const kinds = {
    '那一站改成 X（那天沒有多出整天的提醒）': /那一站改成 [^，]+$/,
    '那一站改成 X，那天會少夜間站': new RegExp(`那一站改成 .+${esc(SAY.willNight)}$`),
    '那一站會空著（那天沒有多出整天的提醒）': /那一站會空著$/,
    '那一站會空著，那天會少夜間站': new RegExp(`那一站會空著${esc(SAY.willNight)}$`),
    '會少晚餐': /會少晚餐$/,
    '會少早餐': /會少早餐$/,
  };
  for (const [label, pattern] of Object.entries(kinds)) expect(light.seen.filter((text) => pattern.test(text)), `8/5 的清單上要有「${label}」的一列`).not.toHaveLength(0);

  const dark = await sweep('dark');
  expect(dark.seen, '深色模式清單上的字不變').toEqual(light.seen);
  expect(dark.yellow, '深色模式的黃字是另一個色值（顏色走樣式變數，不是寫死的）').not.toBe(light.yellow);
  expect(dark.grey, '深色模式的灰色也是另一個色值').not.toBe(light.grey);
});

test('選了寫著「那一站改成 X，那天會少夜間站」的那一家：它原本那天那一站補的就是 X、日期下面真的多一句「今晚沒排夜間站」；復原列接著講那一句、再接那天站上多幾句；復原之後那一句不見', async ({ page }) => {
  const { P: K, D1: K1, D2: K2 } = RK;
  const DAYK1 = dateLabel(K1); const DAYK2 = dateLabel(K2);
  await startWithPack(page, 'refill-cost', RK.TRIP_NAME);
  const noNight = dayBlock(page, K2).getByText(SAY.noNight, { exact: true });
  await expect(noNight, '按之前 8/6 有夜間站（居酒屋乙待進夜間時段）').toHaveCount(0);
  const warnsBefore = await cardWarnings(page, K2);

  const list = await openSwap(page, K1, K.dinnerA.name_zh);
  const moving = swapOption(list, K.izakayaB.name_zh);
  const lead = SAY.willFill(DAYK2, '');
  await expect(willLine(moving), '居酒屋乙那一列：補得上，但那天會少夜間站').toHaveText(new RegExp(`^${esc(lead)}.+${esc(SAY.willNight)}$`));
  const fill = (await willLine(moving).textContent()).slice(lead.length, -SAY.willNight.length);
  await moving.click();
  await settled(page);

  // 那一行講的、那一天實際的樣子、復原列，三邊相符
  await expect(filledCard(page, K2).getByRole('heading', { level: 3, name: fill, exact: true }), '8/6 補上的就是清單上講的那一家').toBeVisible();
  await expect(noNight, '8/6 日期下面真的多一句「今晚沒排夜間站」').toBeVisible();
  const warnsAfter = await cardWarnings(page, K2);
  for (const line of warnsBefore) expect(warnsAfter, `8/6 原本站卡上的黃字「${line}」還在（這個情境只多不少，句數才能直接相減）`).toContain(line);
  const more = warnsAfter.length - warnsBefore.length;
  expect(more, '8/6 站卡上的黃字變多了（看假世界：node e2e/world/_dump.mjs refill-cost）').toBeGreaterThan(0);
  await expect(undoBar(page), '復原列：括號講補誰，接著講 8/6 多的那一句與站上多幾句').toHaveText(undoLineMore(`${SAY.swapped(K.dinnerA.name_zh, K.izakayaB.name_zh, DAYK1)}${SAY.movedFilled(DAYK2, fill)}；${DAYK2} ${SAY.noNight}${SAY.andMore(more)}`, [DAYK1]));

  await pressUndo(page);
  await expect(noNight, '復原之後 8/6 沒有那一句').toHaveCount(0);
  await expect(filledCard(page, K2), '復原之後 8/6 沒有補上的卡').toHaveCount(0);
});

test('選了寫著「那一站會空著，那天會少夜間站」的那一家：它原本那天那一站空著、其餘各站連時刻不變，日期下面多一句「今晚沒排夜間站」；復原列照實講；復原之後回原樣', async ({ page }) => {
  const { P: K, D1: K1, D3: K3 } = RK;
  const DAYK1 = dateLabel(K1); const DAYK3 = dateLabel(K3);
  await startWithPack(page, 'refill-cost', RK.TRIP_NAME);
  const before = await readDay(page, K3);
  expect(before.at(-1).name, '按之前 8/7 最後一站是酒吧丙（挪走它，前面各站的時刻不會動）').toBe(K.barC.name_zh);
  const noNight = dayBlock(page, K3).getByText(SAY.noNight, { exact: true });
  await expect(noNight, '按之前 8/7 有夜間站').toHaveCount(0);

  const list = await openSwap(page, K1, K.barA.name_zh);
  const moving = swapOption(list, K.barC.name_zh);
  await expect(willLine(moving), '酒吧丙那一列：沒有店可補，而且那天會少夜間站').toHaveText(`${SAY.willEmpty(DAYK3)}${SAY.willNight}`);
  await moving.click();
  await settled(page);

  await expectSameDay(page, K3, before.slice(0, -1), '挪走之後 8/7：只少酒吧丙、其餘各站連時刻不變', 'refill-cost');
  await expect(noNight, '8/7 日期下面多一句「今晚沒排夜間站」').toBeVisible();
  await expect(filledCard(page, K3), '8/7 沒有補上的卡').toHaveCount(0);
  await expect(undoBar(page), '復原列：那一站空著，接著講 8/7 多的那一句').toHaveText(undoLineMore(`${SAY.swapped(K.barA.name_zh, K.barC.name_zh, DAYK1)}${SAY.movedEmpty(DAYK3)}；${DAYK3} ${SAY.noNight}`, [DAYK1]));

  await pressUndo(page);
  await expectSameDay(page, K3, before, '復原之後 8/7 回原樣', 'refill-cost');
  await expect(noNight, '復原之後 8/7 沒有那一句').toHaveCount(0);
});

test('復原列講它原本那天站上多出的黃字：那天沒有別的事要講就是「；M/D（w） 多 N 句提醒」，N 就是那天站卡上多出來的句數；復原之後那幾句黃字不見', async ({ page }) => {
  const { P: K, D1: K1, D2: K2 } = RK;
  const DAYK1 = dateLabel(K1); const DAYK2 = dateLabel(K2);
  await startWithPack(page, 'refill-cost', RK.TRIP_NAME);
  const warnsBefore = await cardWarnings(page, K1);

  // 8/6 的書店乙換成書店甲〔8/5（四）已排〕：8/5 沒有別家書店可補，那一站空著——整天的提醒沒有多，但前後兩站接在一起、站卡上多了黃字
  const list = await openSwap(page, K2, K.bookB.name_zh);
  const moving = swapOption(list, K.bookA.name_zh);
  await expect(willLine(moving), '書店甲那一列：那一站會空著（那天整天的提醒沒有多，所以沒有後半句）').toHaveText(SAY.willEmpty(DAYK1));
  await moving.click();
  await settled(page);

  await expect.poll(() => stopNames(page, K1), { message: '8/5 少了書店甲' }).not.toContain(K.bookA.name_zh);
  const warnsAfter = await cardWarnings(page, K1);
  for (const line of warnsBefore) expect(warnsAfter, `8/5 原本站卡上的黃字「${line}」還在（這個情境只多不少，句數才能直接相減）`).toContain(line);
  const more = warnsAfter.length - warnsBefore.length;
  expect(more, '8/5 那一站空著之後站卡上多了黃字（看假世界：node e2e/world/_dump.mjs refill-cost）').toBeGreaterThan(0);
  await expect(undoBar(page), '復原列：它原本那天站上多幾句，就講幾句').toHaveText(undoLineMore(`${SAY.swapped(K.bookB.name_zh, K.bookA.name_zh, DAYK2)}${SAY.movedEmpty(DAYK1)}；${SAY.moreOn(DAYK1, more)}`, [DAYK2]));

  await pressUndo(page);
  await expect.poll(() => cardWarnings(page, K1), { message: '復原之後 8/5 站卡上的黃字回到原樣' }).toEqual(warnsBefore);
});
