// 各支 spec 共用的操作：開 App、收包、到某一頁、找某一天與某一張站卡、按鍵、等重排做完、讀復原列與每天的站名時刻、時鐘、這一輪伺服器的資料夾、等 service worker 接手。
// test、expect、gotoOk、reloadOk、newWatchedContext 照舊從 ./fixtures.mjs 拿；這裡的東西都建在它們上面（開頁一律經 gotoOk，主控台錯誤照樣自動查）。
// 會按鍵的那幾支（gotoTab、pressOnStop、pressUndo、openSwap、chooseSwap、openCorridor、pressUpgrade、openDropped）都先斷言那顆鍵在、再按：
//   鍵不在的時候紅在一句講得出是哪一顆的話，不是紅在「locator.click 等了 15 秒」。
// 找元素的原則：用使用者看得到的東西（角色、文字、標籤）。這一檔裡有七處用了別的，各自寫了原因：
//   dayBlock（一天那一塊沒有角色名稱）、undoBar／noticeBar（一條沒有角色的列，裡面的句子每次不同）、openSwap（展開的換一家清單是沒有角色的區塊）、readDay（一次讀回整天的站名與時刻）、
//   openCorridor（出門那一段與展開的走廊清單）、corridorRow（走廊清單的一列）、insertAsk（排不下的那組選項）。
import path from 'node:path';
import { readFile, readdir } from 'node:fs/promises';
import { expect, gotoOk, setNow, DEFAULT_NOW } from './fixtures.mjs';
import { dateLabel } from './world/_kit.mjs';
import * as BASE from './world/base.world.mjs';

export { setNow, DEFAULT_NOW, dateLabel, BASE };

// === 需修改 ===
/** App 的首頁（相對於 baseURL）。 */
export const APP = './';
/** 畫面上的字（跟 src/ui/text.js 同一份；改了文案這裡跟著改）。 */
export const T = {
  appName: 'Trip Pilot',
  tabs: { plan: '整趟', now: '現場', pool: '候選', settings: '設定' },
  emptyHint: '還沒有旅程。出發前在電腦上排好、打包，再到「設定」按一次「更新」就會出現在這裡。',
  goUpdate: '去更新',
  packUrl: '打包檔網址（桌機）',
  update: '更新',
  updated: (tripName) => `更新好了：${tripName}`,
  updateFailed: '更新失敗：',
  noPack: '這台裝置還沒有旅程',
  lastPack: (tripName) => `這台裝置裡的旅程：${tripName}`,
  working: '正在重排…',
  trying: '正在試排…',
  undo: '復原',
  close: '關閉',
  swap: '換一家',
  remove: '不去了',
  upgrade: '升級成站',
  visited: '我進去了',
  cancelInsert: '算了，不插',
  dropped: '今天排不進',
  defer: '排到別天',
};
// === 需修改（以上）===

// ── 這一輪伺服器的資料夾與網址 ──

/** 這一輪測試自己的資料夾（app/.e2e/run-<名字>/）：建置產物 app/、打包檔 packs/、需求單 briefs/、伺服器的請求紀錄 server.log。 */
export function runDir() {
  if (!process.env.E2E_RUN_DIR) throw new Error('沒有 E2E_RUN_DIR：要經 npx playwright test 跑（playwright.config.mjs 會設）');
  return process.env.E2E_RUN_DIR;
}
/** 伺服器收到的需求單寫在這個資料夾（畫面上寫成「briefs/<名字>.brief.md」；正式那一台是 trips/）。 */
export const briefsDir = () => path.join(runDir(), 'briefs');
/** 伺服器供應的打包檔在這個資料夾（<名字>.json）。 */
export const packsDir = () => path.join(runDir(), 'packs');
/** 讀伺服器寫出來的一份需求單（名字不含 .brief.md）；沒有這個檔回 null。 */
export async function readBrief(name) {
  try { return await readFile(path.join(briefsDir(), `${name}.brief.md`), 'utf8'); } catch (err) { if (err.code === 'ENOENT') return null; throw err; }
}
/** 伺服器的需求單資料夾裡現在有哪些檔（檔名，照字母排；歷史檔在 _brief-history/ 底下，寫成 '_brief-history/<檔名>'）。 */
export async function listBriefs() {
  const top = await readdir(briefsDir(), { withFileTypes: true });
  const out = [];
  for (const e of top) {
    if (e.isFile()) out.push(e.name);
    else if (e.isDirectory()) for (const f of await readdir(path.join(briefsDir(), e.name))) out.push(`${e.name}/${f}`);
  }
  return out.sort();
}
/** 測試伺服器的網址開頭（http://127.0.0.1:<這一次的埠>）。 */
export function origin() {
  if (!process.env.E2E_ORIGIN) throw new Error('沒有 E2E_ORIGIN：要經 npx playwright test 跑');
  return process.env.E2E_ORIGIN;
}
/**
 * 某個世界檔產生的打包檔的網址：packUrl() 是基本世界，packUrl('second') 是 e2e/world/second.world.mjs 那一包。
 * from 是哪一台伺服器（網址開頭）：預設這一輪共用的那一台；測試自己另起的伺服器（e2e/pwa.spec.mjs）給它自己的。
 */
export const packUrl = (name = 'base', from = origin()) => `${from}/${name}.json`;

// ── 開 App、換頁 ──

/** 底部的分頁列。 */
export const tabBar = (page) => page.getByRole('navigation', { name: '主選單' });

/**
 * 開 App（回應要是 2xx），等到分頁列出現。hash 給 '#/settings' 這種就直接開在那一頁。
 * at 是 App 在哪：預設這一輪共用的那一台（相對於 baseURL）；測試自己另起的伺服器給完整的網址（'http://127.0.0.1:<埠>/app/'）。
 */
export async function openApp(page, hash = '', at = APP) {
  const res = await gotoOk(page, `${at}${hash}`);
  await expect(tabBar(page), '開了 App 之後底部的分頁列（整趟／現場／候選／設定）').toBeVisible();
  return res;
}

/** 按底部的分頁（'整趟'｜'現場'｜'候選'｜'設定'），等到那一顆變成選中的。 */
export async function gotoTab(page, label) {
  const link = tabBar(page).getByRole('link', { name: label, exact: true });
  await expect(link, `底部的分頁列要有「${label}」`).toBeVisible();
  await link.click();
  await expect(link, `按了底部的「${label}」之後那一顆是選中的`).toHaveClass(/active/);
}

/** 到規劃頁（底部的「整趟」）；給 tripName 就順便等到那趟旅程的標題出現。 */
export async function gotoPlan(page, tripName = null) {
  await gotoTab(page, T.tabs.plan);
  if (tripName) await expect(page.getByRole('heading', { level: 1, name: tripName, exact: true }), `規劃頁的標題是旅程的名字「${tripName}」`).toBeVisible();
}

// ── 收包 ──

/** 設定頁那一行結果（「更新好了：…」「更新失敗：…」「更新中…」）。沒有角色，用它開頭的字找。 */
export const packStatus = (page) => page.getByText(/^(更新好了：|更新失敗：|更新中…|先填桌機的打包檔網址|已還原成打包版)/);

/**
 * 在設定頁填打包檔網址、按「更新」。不等結果（要測更新失敗就用這一支，再自己斷言 packStatus）。
 * url 可以是 packUrl('名字')，也可以是任何網址（測連不上、回 404）。人在哪一頁都行：不在設定頁會先按底部的「設定」。
 */
export async function pressUpdate(page, url) {
  const field = page.getByLabel(T.packUrl);
  if (!(await field.isVisible())) await gotoTab(page, T.tabs.settings);
  await field.fill(url);
  await page.getByRole('button', { name: T.update, exact: true }).click();
}

/** 每一頁最後一次用 loadPack 收進來的是哪個世界檔（dumpHint 用）。 */
const worldOfPage = new WeakMap();

/**
 * 收包：到設定頁、填網址、按「更新」，等到「更新好了：<旅程名>」。name 是世界檔的名字（預設基本世界）；tripName 是那一包的旅程名（預設基本世界的）。
 * App 要先開著（openApp）。收完人還在設定頁。from 是跟哪一台伺服器收（預設這一輪共用的那一台，見 packUrl）。
 */
export async function loadPack(page, name = 'base', tripName = BASE.TRIP_NAME, from = origin()) {
  await pressUpdate(page, packUrl(name, from));
  await expect(packStatus(page), `收包（${name}）：按「更新」之後設定頁那一句`).toContainText(T.updated(tripName));
  worldOfPage.set(page, name);
}

/** 開 App、收基本世界（或指定的那一包）、到規劃頁：大多數流程測試的起手式。回來時規劃頁已經畫好、沒有在重排。 */
export async function startWithPack(page, name = 'base', tripName = BASE.TRIP_NAME) {
  await openApp(page);
  await loadPack(page, name, tripName);
  await gotoPlan(page, tripName);
  await settled(page);
}

// ── 規劃頁：一天、一張站卡 ──

/**
 * 規劃頁某一天的那一塊（日期標題、整天的提示、每一張站卡、排不進清單都在裡面）。date 是 '2027-03-11' 這種。
 * 那一塊是一個沒有名稱的 section，沒有角色可以抓：用裡面的日期標題（「3/11（四）」）認。
 */
export function dayBlock(page, date) {
  return page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: dateLabel(date), exact: true }) });
}

/** 某一天的某一張站卡（用店名認）。卡上的鍵、字都在它裡面找：stopCard(page, D1, '博物館').getByRole('button', { name: '換一家' })。 */
export function stopCard(page, date, name) {
  return dayBlock(page, date).getByRole('article').filter({ has: page.getByRole('heading', { level: 3, name, exact: true }) });
}

/** 按某一張站卡上的鍵（'換一家'｜'不去了'｜'改天去'｜'吃飯店早餐'…）。會重排的鍵按完接著叫 settled(page)。 */
export async function pressOnStop(page, date, name, button) {
  const key = stopCard(page, date, name).getByRole('button', { name: button, exact: true });
  await expect(key, `${dateLabel(date)} ${name} 那張卡上要有「${button}」`).toBeVisible();
  await key.click();
}

/**
 * 讀回某一天畫面上每一站的時刻與店名（照畫面的先後）：[{ time: '09:41–11:41', name: '博物館' }, …]。
 * 一次讀整天，所以直接照卡的結構讀（每張卡第一行的時刻、標題的店名）；要斷言用 expectDay（它會等）。
 */
export async function readDay(page, date) {
  return dayBlock(page, date).getByRole('article').evaluateAll((cards) => cards.map((card) => ({
    time: card.querySelector('.time')?.textContent ?? '',
    name: card.querySelector('h3')?.textContent ?? '',
  })));
}

/** 某一天畫面上的店名（照先後）。 */
export async function stopNames(page, date) {
  return (await readDay(page, date)).map((s) => s.name);
}

/**
 * 釘了引擎確切結果（哪幾站、先後、時刻）的斷言紅了，先看是不是引擎的排法變了：失敗訊息最後帶這一句，照著跑就看得到這個假世界現在排成什麼樣（寫到 .e2e/dump/）。
 * 世界檔的名字是這一頁最後一次用 loadPack 收的那一包；不是用它收的（從檔案載入、自己按「更新」）就留給讀的人自己填。
 */
export function dumpHint(page) {
  return `假世界現在排成什麼樣：node e2e/world/_dump.mjs ${worldOfPage.get(page) ?? '<世界檔的名字>'}`;
}

/**
 * 斷言某一天排成這樣（會等到畫面變成這樣為止）：expected 可以是店名的陣列（只比先後），也可以是 [{ time, name }]（時刻也比）。
 */
export async function expectDay(page, date, expected) {
  const namesOnly = expected.every((x) => typeof x === 'string');
  await expect.poll(async () => (namesOnly ? stopNames(page, date) : readDay(page, date)), { message: `${dateLabel(date)} 畫面上的行程（${dumpHint(page)}）` }).toEqual(expected);
}

// ── 候選頁：照店型分組，每一組預設是收合的（原話 #214）──

/**
 * 候選頁某一種店型那一組（收合列「咖啡廳（8）　已排 6」＋展開後的清單）。title 是收合列上的標題（「咖啡廳（8）」）。
 * 那一組是原生的 details：角色是 group、沒有名稱，用裡面的標題認。收合時裡面的店不在畫面上，用角色找不到——要看裡面的列先叫 openPoolGroup 或 poolRow。
 */
export const poolGroup = (page, title) => page.getByRole('main').getByRole('group').filter({ has: page.getByRole('heading', { level: 2, name: title, exact: true }) });

/** 把一組展開（已經開著就不按），等到裡面的清單出現。what＝哪一組（失敗訊息用）。 */
async function expandPoolGroup(group, what) {
  const title = group.getByRole('heading', { level: 2 });
  await expect(title, `候選頁要有${what}那一組的收合列`).toBeVisible();
  if ((await group.getAttribute('open')) === null) await title.click();
  await expect(group.getByRole('list'), `按開候選頁${what}那一組之後，裡面的清單`).toBeVisible();
  return group;
}

/** 把候選頁某一種店型那一組展開（已經開著就不按）、回那一組：裡面每一家是一個 listitem。 */
export const openPoolGroup = (page, title) => expandPoolGroup(poolGroup(page, title), `「${title}」`);

/**
 * 候選頁某一列裡狀態那一段（店名後面的「已排 3/11（四）」「沒排進」「順延中…」）。row 是 poolRow 回的那一列。
 * 那一段沒有角色、每一列的字都不同：取列裡每一段有字的（品項小標、店名、狀態）最後一段。
 */
export const poolStatus = (row) => row.getByText(/\S/).last();

/**
 * 候選頁上某一家店那一列（品項小標、店名、排在哪一天／沒排進／順延中…）：先把它所在的那一組展開，再回那一列。
 * 收合的那幾組裡的字還在頁面裡（只是不在畫面上），所以用店名找得到它在哪一組。每次回到候選頁都重新叫一次（已經開著就不會再按）。
 * 順便確認狀態那一段真的看得到：拿到這一列的人接著用 toHaveText／toContainText 比整列的字，那兩個只比字——狀態被樣式藏起來、整列還在的時候照樣過（12-01 審查量到的）。
 */
export async function poolRow(page, name) {
  const group = page.getByRole('main').getByRole('group').filter({ has: page.getByText(name, { exact: true }) });
  await expandPoolGroup(group, `「${name}」所在的`);
  const row = group.getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) });
  await expect(row, `候選頁「${name}」那一列`).toBeVisible();
  await expect(poolStatus(row), `候選頁「${name}」那一列的狀態（店名後面那一段）要看得到`).toBeVisible();
  return row;
}

// ── 等重排做完、復原列、狀態列 ──

/**
 * 等重排（或試排）做完：畫面上沒有「正在重排…」「正在試排…」了。按了會重排的鍵之後叫（那一句在按下去的當下就畫出來，所以不會漏等）。
 */
export async function settled(page) {
  await expect(page.getByText(T.working, { exact: true }), '重排要做完').toHaveCount(0);
  await expect(page.getByText(T.trying, { exact: true }), '試排要做完').toHaveCount(0);
}

/**
 * 復原列（剛做完一個動作，頁面頂端那一條：一句話＋「復原」「關閉」）。它是一個沒有角色的 div、句子每次不同，只能用樣式名找；
 * 裡面的句子用 expect(undoBar(page)).toContainText('…')，鍵用 undoBar(page).getByRole('button', { name: '復原' })。
 */
export const undoBar = (page) => page.locator('.undo-bar:not(.notice)');
/** 狀態列（不是動作的一句話：「旅程更新過了，上一版的改動已丟掉」；重排中的「正在重排…」也是這一條）。同上，用樣式名找。 */
export const noticeBar = (page) => page.locator('.undo-bar.notice');

/** 讀復原列上那一句（沒有復原列回 null）。要斷言就直接 expect(undoBar(page)).toContainText(…)，它會等。 */
export async function undoText(page) {
  const bar = undoBar(page);
  if (!(await bar.count())) return null;
  return bar.locator('span').first().textContent();
}

/** 按復原列的「復原」，等重排做完。 */
export async function pressUndo(page) {
  const key = undoBar(page).getByRole('button', { name: T.undo, exact: true });
  await expect(key, `頂端的復原列要有「${T.undo}」`).toBeVisible();
  await key.click();
  await settled(page);
}

// ── 換一家、走廊清單、排不進清單 ──

/**
 * 按某一張站卡的「換一家」、回展開的那份清單。清單是卡裡一個沒有角色的區塊，用樣式名找；
 * 裡面每一家是一顆鍵：swapOption(list, '居酒屋')；最上面那一句、空清單那一句用 list.getByText(…)。要選一家用 chooseSwap。
 */
export async function openSwap(page, date, name) {
  const card = stopCard(page, date, name);
  const key = card.getByRole('button', { name: T.swap, exact: true });
  await expect(key, `${dateLabel(date)} ${name} 那張卡上要有「${T.swap}」`).toBeVisible();
  await key.click();
  const list = card.locator('.swap-list');
  await expect(list, `按了 ${name} 的「${T.swap}」之後展開的清單`).toBeVisible();
  return list;
}
/** 換一家清單上的某一家（那顆鍵；鍵上除了店名還有小標與簡介，所以用裡面的店名認）。 */
export const swapOption = (list, name) => list.getByRole('button').filter({ has: list.page().getByText(name, { exact: true }) });

/** 選換一家清單上的某一家（list 是 openSwap 回的那一份）：先斷言那一家在清單上、再按，等重排做完。 */
export async function chooseSwap(page, list, name) {
  const option = swapOption(list, name);
  await expect(option, `換一家清單上要有「${name}」`).toBeVisible();
  await option.click();
  await settled(page);
}

/**
 * 某一段路旁的走廊清單：afterStop 是那一段的起點那一站的店名（「博物館 → 午餐店甲」那一段就給 '博物館'）；給 null 是出門那一段（住宿 → 第一站）。
 * 會按開那一段的鍵（「經過 N 家」或「這段走 N 分，經過…，可升級」），回展開的清單。
 * 兩處用樣式名：
 *   出門那一段（:scope > .leg-block）——出門那一行、路旁的鍵與展開的清單包在日期底下一個沒有角色、沒有名稱的區塊裡。用那一行的字（「↓ 09:00 出門…」）往上一層找的話，
 *     那一段路旁沒有店的日子會找到整天那一塊，別段的鍵也在裡面；它是那一天那一塊的直接子層，所以用樣式名認。
 *   展開的清單（.corridor-list）——一個沒有角色的區塊（不是 list），裡面第一行那一句每一段都一樣，分不出是哪一段的，所以在那一段的範圍裡用樣式名找。
 */
export async function openCorridor(page, date, afterStop = null) {
  const scope = afterStop ? stopCard(page, date, afterStop) : dayBlock(page, date).locator(':scope > .leg-block');
  const where = afterStop ? `${afterStop} 出發的那一段` : '出門那一段';
  const toggle = scope.getByRole('button', { name: /^(經過 \d+ 家$|這段走 \d+ 分，經過)/ });
  await expect(toggle, `${dateLabel(date)} ${where}要有路旁的鍵（「經過 N 家」或「這段走 N 分，經過…」）`).toBeVisible();
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  const list = scope.locator('.corridor-list');
  await expect(list, `按開 ${dateLabel(date)} ${where}路旁的鍵之後，展開的走廊清單`).toBeVisible();
  return list;
}
/**
 * 走廊清單上的某一家（那一列：店名、進去約幾分、「升級成站」「我進去了」，排不下時那組選項也在這一列裡）。
 * 用樣式名：一列是一個沒有角色的 div（清單不是 list、列也不是 listitem）；用店名找到的只是列裡的那幾個字，整列有幾層不一定（排不下時多一組選項），往上數層數會數錯。
 */
export const corridorRow = (list, name) => list.locator('.corridor-item').filter({ has: list.page().getByText(name, { exact: true }) });

/** 按走廊清單某一家的「升級成站」，等試排做完。排得下：頂端出復原列；排不下：那一列底下出一組選項（insertAsk）。 */
export async function pressUpgrade(page, list, name) {
  const key = corridorRow(list, name).getByRole('button', { name: T.upgrade, exact: true });
  await expect(key, `走廊清單上 ${name} 那一列要有「${T.upgrade}」`).toBeVisible();
  await key.click();
  await settled(page);
}
/**
 * 升級排不下時那一家底下的那組選項（「少待一點」「這站不去」「再列 N 站」「算了，不插」都在裡面）。
 * 用樣式名：那一組是一個沒有角色、沒有名稱的區塊；它跟那一列的「升級成站」「我進去了」同在一列裡，要把那兩顆鍵排除在外只能認這一塊本身。
 */
export const insertAsk = (list, name) => corridorRow(list, name).locator('.insert-ask');

/** 展開某一天的「今天排不進：N」、回那份清單（每一條一個 listitem：店名、理由、「排到別天」）。 */
export async function openDropped(page, date) {
  const block = dayBlock(page, date);
  const head = new RegExp(`^${T.dropped}：\\d+$`);
  const details = block.locator('details').filter({ has: page.getByText(head) });
  await expect(details.getByText(head), `${dateLabel(date)} 要有「${T.dropped}：N」那一行`).toBeVisible();
  if ((await details.getAttribute('open')) === null) await details.getByText(head).click();
  const list = details.getByRole('list');
  await expect(list, `展開 ${dateLabel(date)} 的「${T.dropped}」之後的清單`).toBeVisible();
  return list;
}

// ── service worker（只有 pwa*.spec.mjs 放行；其餘的 spec 照設定檔擋掉）──

/**
 * 這一頁是不是「由 service worker 接手、而且就是接手之後自己重新整理出來的那一份、已經載入完」。頁面正在換的那一瞬間問不到，當成還沒（外面用 expect.poll 等到是為止）。
 * 不數 load 事件、也不是只看 controller：11-29 實測第一份頁面還沒 load 完就被那一次重新整理換掉的時候（116 次裡 4 次），整個過程只會有一次 load；
 * 只看 controller 的話，接手那一瞬間頁面還沒重新整理完，接著操作會按到一半被換掉。
 */
const reloadedUnderSw = (page) => page.evaluate(() => Boolean(navigator.serviceWorker.controller) && document.readyState === 'complete'
  && performance.getEntriesByType('navigation')[0]?.type === 'reload').catch(() => false);

/**
 * 放行了 service worker 的測試用這一支開 App（不用 openApp）：全新的環境開 App，等到 service worker 裝好、接手、頁面自己重新整理完那一次。
 * 在那之前就操作的話，按到一半畫面會被那一次重新整理換掉。at 同 openApp。
 */
export async function openControlled(page, at = APP) {
  await openApp(page, '', at);
  await expect.poll(() => reloadedUnderSw(page), { message: 'service worker 接手、頁面自己重新整理完那一次' }).toBe(true);
  await expect(tabBar(page), 'service worker 接手、頁面重新整理之後底部的分頁列').toBeVisible();
}
