# 端對端測試（e2e）

網頁功能有沒有正常，看這裡的斷言：Playwright Test 開真的 Chrome，照使用者會做的動作按一遍，看畫面上有沒有出現該出現的東西。截圖只用來看版面與視覺，不拿來當通過的依據。

```
npm ci
npx playwright test                         全部（平常 30 秒上下）
npx playwright test e2e/plan-edit.spec.mjs  只跑一支
npx playwright test -g "標題裡的字"          只跑某幾條
npx playwright test --list                  列出每一條的標題（就是流程清單）
```

需要這台電腦裝了 Chrome（設定用的是 `channel: 'chrome'`，不另外下載瀏覽器）。`npm test` 是單元測試（`node --test`，掃的是 `test/`），跟這裡分開。

## 每條測試要查的四件事

| 要查的事 | 怎麼寫 |
|---|---|
| 開頁的回應是 2xx | 開頁用 `gotoOk(page, url)`（或 helpers 的 `openApp`），重新整理用 `reloadOk(page)` |
| 關鍵元素看得到 | `await expect(page.getByRole(…)).toBeVisible()`，或 `getByText` |
| 操作之後預期的結果真的出現 | 按完再斷言結果（文字、站名的先後、時刻、狀態），不是只斷言「沒有錯」 |
| 主控台錯誤與沒接住的例外是 0 筆 | `test`、`expect` 一律從 `./fixtures.mjs` 拿，每一條自動查（含中途才開的分頁）。service worker 印的錯誤、它裡面沒接住的例外也算（只有 Chrome 那一輪） |

不准的寫法：`waitForTimeout` 這類固定睡眠（等東西出現用斷言自己會等的 `toBeVisible`、`toHaveText`、`expect.poll`）、`test.skip`／`fixme`／`only`、截圖或畫面比對、`expect.soft`、為了過而加 `allowedErrors`。`allowedErrors` 只給測試故意製造、瀏覽器一定會印的那一筆（404、連不上、斷網、伺服器回 500），開在那一條自己的 describe，旁邊寫原因。樣式寫到出錯的那個資源的網址（找不到資源的那一類訊息後面接著「（資源 網址）」；網址帶查詢字串的話要寫到那裡），只放過那一個。放兩個以上的樣式要多包一層、帶選項：`test.use({ allowedErrors: [[/甲/, /乙/], { scope: 'test' }] })`——直接寫 `[/甲/, /乙/]` 會被 Playwright 當成 [值, 選項]，`fixtures.mjs` 會當場丟錯。

元素用使用者看得到的東西找（角色、文字、欄位名）。真的沒有角色或文字可以抓才用樣式名，旁邊寫原因。

畫面上的字寫死在測試這一邊（`helpers.mjs` 的 `T`、各支 spec 檔首的常數），不要從 `src/ui/text.js` 匯入：從來源匯入的話，文案被改錯測試也會跟著過。

每一條新寫或改過斷言的測試都要看過它紅：把它驗的那個功能暫時改壞，確認這一條會紅、紅的訊息看得懂，再改回來（做法見「看紅」）。

## 檔案

| 檔 | 管什麼 |
|---|---|
| `playwright.config.mjs`（上一層） | 視窗 390×844、時區、4 個 worker、測試專用伺服器怎麼起、埠跟系統要（避開 Chrome 不准連的那 17 個）、要不要多跑一輪 WebKit |
| `fixtures.mjs` | `test`、`expect`、`gotoOk`、`reloadOk`、`newWatchedContext`；時鐘固定（`now`）；主控台錯誤自動查 |
| `helpers.mjs` | 各支 spec 共用的操作與畫面上的字（下面有清單） |
| `server.mjs` | 測試專用伺服器：每一輪先建置、產生假世界的打包檔，再用 `tools/serve-packs.mjs` 起服務 |
| `world/` | 合成的假世界與旅程（下面有清單） |
| `selftest.spec.mjs`、`kit.spec.mjs` | fixtures 與地基的自檢（改了 fixtures、時鐘、世界檔的產生方式，它們要還是綠的） |
| `smoke.spec.mjs` | 第一次打開 → 收包 → 規劃頁有行程 → 重新整理還在 |
| `pages.spec.mjs`、`pages-links.spec.mjs` | 空白頁與示範旅程、底部四個分頁、規劃頁「看」的那一半、地圖與路線連結 |
| `plan-edit.spec.mjs` | 規劃頁改一站：不去了、復原、換一家（含把別天的店挪過來）、讓引擎重排這天、改動存在這台裝置、還原成打包版 |
| `plan-refill.spec.mjs` | 換一家把別天的店挪過來之後，它原本那天空出來的位置由引擎補一家（補上／補不了／引擎排的站／早餐／他那天勾了沒排進的那一家）；清單上「選了：…」那一行講的後果與它的顏色；補上的卡那一句、對補上的那一家再按「不去了」「換一家」；復原列講它原本那天多了什麼；換掉過的店在清單上（小標、先後、不佔名額、換回來）；引擎挑的補站不出「或 B」、不搶早餐卡；換成當天勾了沒排進的那一家再換回來 |
| `defects.mjs` | 改壞清單（不是測試）：把功能一次改壞一處、看哪幾條測試會紅，「看過紅」留成可以重跑的紀錄（見「看紅」） |
| `plan-insert.spec.mjs` | 路旁的店：走廊清單、我進去了、升級成站、排不下時的那組選項 |
| `plan-insert-defer.spec.mjs` | 「或 B」、今天排不進的「排到別天」 |
| `breakfast.spec.mjs` | 早餐卡的鍵、吃飯店早餐、改天去、再推薦一次、早餐的換一家 |
| `now.spec.mjs` | 現場頁：下一站、出發與評分、試走的時鐘、累了、趕不上時的改案、隔天補評 |
| `pool.spec.mjs` | 候選頁：每一家排在哪一天、每一組收合與展開（點整列、鍵盤）、收合列的「已排 N」、展開後的先後、展開了哪幾組怎麼記（換頁、重新整理、換另一趟旅程）、每一列的狀態不從中間斷開、從捲到下面的規劃頁或設定頁切過來時從頂端開始看 |
| `settings.spec.mjs`、`settings-pack.spec.mjs`、`settings-update-fail.spec.mjs` | 設定頁四個數字、收包的各種走法、更新失敗的各種情況 |
| `brief.spec.mjs`、`brief-submit.spec.mjs` | 需求單：填寫、提交、複製、存檔、清空 |
| `pwa.spec.mjs` | 裝得起來、斷網開得起來、有新版本的橫幅 |

## 測試專用的伺服器

測試只連自己起的那一台：埠每次跟系統要，只聽 127.0.0.1。每一輪的東西都在 `.e2e/run-<名字>/`（不進版控，下一輪開跑時清掉舊的）：

- `app/`：這一刻 `src/` 建出來的頁面
- `packs/<世界檔名>.json`：假世界的打包檔
- `briefs/`：需求單交到這裡
- `server.log`：伺服器每個請求一行（查「到底有沒有發請求」很好用）
- `test-results/`：失敗時 Playwright 寫的 `error-context.md`

要改頁面的檔才測得到的事（例如「有新版本」）：自己起一台只給那一條用的伺服器、改自己那一份複本（`pwa.spec.mjs` 的 `ownServer`），不要動這一輪共用的那一份。

## spec 的起手式

```js
import { test, expect, reloadOk } from './fixtures.mjs';
import { startWithPack, pressOnStop, settled, undoBar, expectDay, T, BASE } from './helpers.mjs';
const { P, D1 } = BASE;

test('不去了：那一站從那天消失，頂端出現復原列', async ({ page }) => {
  await startWithPack(page);                               // 開 App、收基本世界、到規劃頁
  await pressOnStop(page, D1, P.garden.name_zh, T.remove); // 按第一天「庭園」那張卡的「不去了」
  await settled(page);                                     // 等「正在重排…」消失
  await expect(undoBar(page), '按了「不去了」之後的復原列').toContainText('已把 庭園 從 3/11（四） 拿掉');
});
```

- 每條測試自己把需要的狀態準備好（自己收包），不靠別條留下的東西。
- 店名、日期從世界檔拿（`BASE.P.<鍵>.name_zh`、`BASE.D1`…），不要把字串散寫。
- spec 不要匯入 `src/` 的東西（世界檔與 `world/_kit.mjs` 是純資料，可以）。
- 斷言盡量帶一句白話訊息（是哪一步之後、在驗什麼），紅的時候才看得出是哪裡。

## fixtures.mjs 的選項

- `now`：這條測試的「現在」，寫 `'YYYY-MM-DD HH:MM'`（時區 Asia/Taipei）。預設是基本世界旅程第一天的前一天早上（今天不是旅程裡的日子：規劃頁不會自己捲、現場頁落在第一天）。整支換：`test.use({ now: '2027-03-12 10:00' })`；中途換：`setNow(page, '…')` 再 `reloadOk(page)`。
- 釘住的只有 `Date`，計時器照常走。要快轉計時器的那一條：`test.use({ now: null })` 再用 `page.clock.install(…)`，兩個不要同時開。
- service worker 預設擋掉。要放行的測試只放 `pwa*.spec.mjs` 與 `selftest.spec.mjs` 的「Service Worker」那一組（`test.use({ serviceWorkers: 'allow' })`），開頁用 `openControlled`。
- `swReady(page, 毫秒)`：等這一頁的 service worker 就緒，等不到回 false。測離線之前用它，不直接等 `navigator.serviceWorker.ready`（沒註冊或裝不起來時整條測試會吊到逾時）。這個 App 在 service worker 接手的那一刻會自己重新整理一次，所以先 `openControlled` 再叫它：頁面正在換的那一瞬間叫它會丟錯（範本原本的寫法在這裡 60 次紅 55 次）。
- `newWatchedContext(browser)`：另開一個瀏覽器環境（另一台裝置、另一個人），主控台一樣會查。

## helpers.mjs 有什麼

- 字與資料：`T`（畫面上的字）、`BASE`（基本世界檔的所有匯出）、`dateLabel('2027-03-11')` → `'3/11（四）'`。
- 這一輪的資料夾與網址：`runDir()`、`packsDir()`、`briefsDir()`、`readBrief(名字)`、`listBriefs()`、`origin()`、`packUrl(世界檔名, 跟哪一台收?)`。
- 開 App 與換頁：`openApp(page, hash?, 網址?)`、`tabBar(page)`、`gotoTab(page, '設定')`、`gotoPlan(page, 旅程名?)`。
- 收包：`pressUpdate(page, url)`（不等結果，測更新失敗用）、`packStatus(page)`（設定頁那一行結果）、`loadPack(page, 世界檔名?, 旅程名?)`、`startWithPack(page, 世界檔名?, 旅程名?)`。
- 規劃頁：`dayBlock(page, 日期)`、`stopCard(page, 日期, 店名)`、`pressOnStop(page, 日期, 店名, 鍵名)`、`readDay(page, 日期)` → `[{ time, name }]`、`stopNames(page, 日期)`、`expectDay(page, 日期, 期望)`（會等；失敗訊息帶怎麼看假世界）、`dumpHint(page)`、`settled(page)`（等「正在重排…」「正在試排…」消失；會重排的鍵按完都要叫）。
- 候選頁：每一組預設是收合的，收合時裡面的店用角色找不到（`getByRole('listitem')` 是空的）——要看哪一家那一列用 `poolRow(page, 店名)`（先把它所在的那一組展開、回那一列；每次回到候選頁都重新叫，已經開著就不會再按），要看整組的列用 `openPoolGroup(page, 標題)`（標題是那一列上的「咖啡廳（8）」；回那一組，裡面每一家是一個 listitem）。`poolGroup(page, 標題)` 只找那一組、不展開。`poolStatus(列)` 是那一列裡狀態那一段（「已排 3/11（四）」「沒排進」…）；`poolRow` 會順便確認它看得到。
- 復原列：`undoBar(page)`、`noticeBar(page)`、`undoText(page)`、`pressUndo(page)`。
- 換一家：`openSwap(page, 日期, 店名)` → 展開的清單；`swapOption(list, 店名)` → 那一家的鍵；`chooseSwap(page, list, 店名)`（先斷言那一家在清單上、再按、等重排做完——選一家請用這一支）。
- 走廊清單與安插：`openCorridor(page, 日期, 起點那一站 | null)`（null＝出門那一段）、`corridorRow(list, 店名)`、`pressUpgrade(page, list, 店名)`、`insertAsk(list, 店名)`（排不下時那組選項）。
- 今天排不進：`openDropped(page, 日期)`。
- PWA：`openControlled(page)`（等 service worker 接手、這一份頁面是重新整理出來的、已經載入完）。

各支 spec 檔首還有只給那一支用的小函式與常數。兩支以上都用得到的再搬進 `helpers.mjs`，搬了就把各支自己那一份刪掉。

## 假世界（world/）

資料全是編的，不抄知識庫、旅程檔與打包檔。每一個 `<名字>.world.mjs` 是一份世界加旅程，伺服器開跑時逐一產生成 `/<名字>.json`。

| 世界檔 | 旅程 | 做什麼用 |
|---|---|---|
| `base` | 小鎮四日（3/11–3/14，42 家店） | 一般的情境都在這裡：引擎先挑的早餐、挪店、空清單、走廊清單、或 B、今天排不進、品項小標、睡飽的日子 |
| `base-newer` | 同一趟「在桌機改過重打」（第三天少一家） | 收到比較新的包 |
| `second` | 小鎮二訪（兩天） | 換另一趟；第一天引擎自己排了兩家填空檔的站 |
| `too-new`、`not-json` | — | 更新失敗：版本比 App 新、回來的不是打包檔 |
| `plan-edit` | 小鎮換店（基本世界加一家晚上還開著的咖啡廳） | 換一家只列能當那一餐的店 |
| `plan-insert` | 河岸四日（沒有早餐店與酒吧） | 安插、順延的各種結果；每天只有他勾的那幾站，別天不會跟著變 |
| `pool` | 候選三日（7/8–7/10，14 家店） | 候選頁展開之後的先後與收合列的「已排 N」：打包檔裡店的先後故意跟行程反過來、同一家店勾在兩天、有一種店型一家都沒勾（夾在有排的店型中間）；兩家店名很長的店（手機的寬度店名與狀態同一行放不下，字數是算過的） |
| `breakfast`、`breakfast-hotel` | 早餐四日、含早餐四日 | 早餐的每一種情境（用公休日錯開，每天只有一家可挑） |
| `pages-links` | 湖鎮兩日（兩區之間要搭車） | 路線連結（走路或大眾運輸、座標或店名） |
| `now-limits` | 山城一日（白天站與固定時段的站） | 現場頁「天黑前」「散場」 |
| `settings-order` | 小鎮四日換序（基本世界調換兩家店的先後） | 讀回手機裡的旅程要照打包檔的順序 |
| `lunch-break` | 午休鎮一日（兩家營業時間分兩段的店） | 站卡與現場頁寫哪一段的關門時間 |
| `refill` | 補站四日（沒有早餐店；美食街上四家沒排的晚餐店、八家沒排的酒吧） | 挪店之後補站、換掉過的店在清單上；換一家清單每一家多繞幾分各不相同（清單的先後驗得到）；引擎不會順手存檔 |
| `refill-breakfast` | 補早餐三日（住宿旁四家早餐店，第四家一直沒排） | 被挪走的是那天的早餐（引擎排的、他勾的朝市）；補上的早餐再按早餐的「換一家」 |
| `refill-choice` | 補站選店三日（沒有早餐店；7/8 咖啡甲旁兩家沒排的咖啡廳、7/9 晚餐乙旁兩家沒排的晚餐店（快食、慢食）、7/10 勾了三家咖啡廳各帶自己的停留） | 引擎挑的補站不出「或 B」；補哪一家先比過再選；換成當天勾了沒排進的那一家再換回來 |
| `refill-morning` | 補站早晨兩日（住宿旁兩家早餐店、一家沒排又能當早餐的咖啡廳） | 補上的那一家剛好能當早餐也不搶早餐卡 |
| `refill-cost` | 補站代價三日（8/6 的居酒屋是那天的晚餐也是唯一的夜間站；8/7 沒勾午餐，日期下面一直有一句黃字） | 清單上「選了：…」那一行的六種寫法與兩種顏色（改成 X／會空著，各自有沒有「，那天會少夜間站」；會少晚餐；會少早餐）；復原列講它原本那天多的整天提醒與站上多幾句 |
| `refill-own` | 補站自己勾的兩日（7/23 勾了三家咖啡廳、一家排不進；店名帶括號裡的註記） | 補上去的是他那天自己勾了沒排進的那一家（卡上照舊可以出「或 B」）；清單、復原列、卡上那一句點名用短店名 |

**看假世界現在排成什麼樣**：`node e2e/world/_dump.mjs <世界名>`，結果在 `.e2e/dump/<世界名>.txt`（每天排成什麼、每一站的換一家清單、每一家路旁的店按升級會怎樣）。很多測試把這裡排出來的時刻與整句復原列寫死了；引擎或規則一改它們會紅，先看傾印確認新的結果是不是要的，是才改期望。

**加自己的世界檔**：基本世界很多測試靠它，不要改它；要新情境就另開一個檔。

```js
import { day, tripOf, packSpec } from './_kit.mjs';
import { WORLD, P } from './base.world.mjs';          // 沿用基本世界的店
export const D1 = '2027-05-01';
export const TRIP = tripOf(WORLD, { id: 'e2e-mine', name: '我的情境', days: [day(D1, [P.museum, P.lunchA], { anchor: P.museum })] });
export default packSpec(WORLD, TRIP, { generatedAt: '2027-04-01T12:00:00.000Z' });
```

要新的店用 `makeWorld({ id, name, pois: [...] })` 另組一個世界；積木（`poi`、`cafe`、`food`、`breakfastShop`、`bar`、`hours`、`day`、`want`…）在 `_kit.mjs`。世界檔寫錯（勾了不存在的店、店沒座標、打包工具出警告）伺服器會起不來，訊息講得出是哪一個檔。檔首寫清楚這個世界是為了哪些情境做的、哪裡故意跟一般的世界不一樣。

## 看紅

把功能改壞一律在複本上做，不要在真的 `src/` 上改（別的測試可能同時在跑）：把 `src`、`tools`、`e2e`、`playwright.config.mjs`、`package.json`、`package-lock.json` 複製到別的資料夾，`node_modules` 用目錄連結指回來，在複本裡改壞一處、跑對應的 spec、看它紅在哪一個斷言。

- 複本如果放在很深的資料夾，`npx playwright` 可能跑不起來；直接叫 `node node_modules/@playwright/test/cli.js test e2e/<檔>.spec.mjs`。
- 拆目錄連結只拆連結本身，不要遞迴刪。
- 「紅」要確認是測試真的跑了才紅（輸出裡有 `Running N tests`），不是指令沒跑起來的結束碼 1。

改壞可以寫成清單、交給工具做（12-01 起；工具是作者本機 e2e-kit 的 `bench/bench.mjs`，複本、目錄連結、跑完清掉都是它做）：每一種改壞在 `e2e/defects.mjs` 寫一筆（哪個檔、原文、改成什麼、使用者會遇到什麼），跑法寫在那個檔的檔首。它回兩件事：每一種改壞有沒有被哪一條測試抓到、這次跑的那幾支 spec 裡哪幾條一次都沒紅過。現在清單只有挪店補站那一條線（`plan-refill.spec.mjs` 與 `plan-edit.spec.mjs` 挪店的三條，30 種）；替別支 spec 補測試時把改壞接著寫進同一份。專案資料夾要給 `app\`，不要給上一層（工具會把給它的資料夾整個複製到暫存夾）。

## 已經踩過的坑

- **重新整理後還在不在，要在引擎不會順手存檔的地方驗。** 基本世界 3/11、3/12 的早餐是引擎挑的，引擎每次重排會把「這天挑哪一家」記回旅程並存一次——動作自己忘了存，在那兩天也會過。改用他勾的站當早餐的那一天（3/14）、或沒有早餐店的世界（`plan-insert`、`refill`）。
  沒有早餐店也還有一種順手存檔：釘住的日子重排之後，畫面上那一條順序跟旅程檔記的不一樣就會記回去、存一次——換一家把別天「引擎排的站」挪走時就是（被挪走的那一筆改記在順序最後）。所以 `plan-refill.spec.mjs` 驗「動作自己有沒有存」用的是挪走他勾的站那一條（第 2 條），不是挪走引擎站那一條。
- 字後面緊接一顆鍵或連結的那幾行（「這天照你調過的順序排」＋「讓引擎重排這天」這種），`getByText` 不能加 `exact`：`exact` 比的是整行連鍵上的字。
- 包在 label 裡的下拉選單與多行文字框，`getByLabel` 不能加 `exact`（選項的字、已經填的字都算進欄位名）：只比開頭，`getByLabel(/^體力/)`。
- 設定頁的數字欄 `fill` 之後要按 Enter 或離開輸入框才算改了。
- 現場頁按「出發去下一站」之後，評分那一塊會蓋住底部分頁列：先按星或「略過」才換得了頁。
- Windows 的剪貼簿讀回來換行是 CRLF，比對前換回 LF。
- 連一個沒人聽的埠、測試裡另外起伺服器要用 `playwright.config.mjs` 的 `pickPort()`（`import { pickPort } from '../playwright.config.mjs'`）：Chrome 有一張不准連的埠的表，抽到的話錯誤是 `ERR_UNSAFE_PORT`，不是「連不上」。
- 放行 service worker 之後不要數 load 事件、也不要只看 controller（116 次裡 4 次只有一次 load）：用 `openControlled`。
- 需求單頁的狀態句頁首頁尾各印一次：斷言用 `toHaveCount(2)` 或 `.first()`。
- 交到伺服器的需求單，城市名用 `brief-submit.spec.mjs` 的 `cityOf('某某鎮')`：同一輪重跑各用各的檔名，不會撞到上一次的。
- 「正在重排…」「正在試排…」只出現一兩個畫格，用斷言等會錯過：照 `plan-edit.spec.mjs` 的 `watchTopBar` 逐畫格取樣。
- 選了「或 B」「換一家」之後別天也可能跟著變（復原列會接「別天跟著變了：…」）；斷言別天之前先看傾印。
- 要當「哪一天都還沒排的候選」的店，引擎可能自己先把它排進某一天（順路站：不是吃的、咖啡廳、酒吧這幾種坐下來的店，又離某一段路多繞 8 分以內；填空檔的站：那天有一段等開門 30 分以上）——排進去之後它就變成「別天已排」。`refill` 世界的做法：沒排的候選都用吃的、咖啡廳、酒吧，每天把下午排滿。
- 換一家清單的「多繞幾分」是照那一站前後兩站算的；最後一站只算從前一站走過去幾分——要讓清單上每一家的分鐘各不相同，把那一站放在當天最後最好算（`refill` 世界的晚餐與酒吧）。
- 復原列常會多半句「；這天多 N 句提醒」（換進來的店讓那天多了黃字，例如走回頭路）：整句斷言之前先確認那半句是哪一句黃字來的，不是這一條要驗的就寫明。
- 挪店之後補的是哪一家，不一定是那一站的換一家清單上第一家：排得進的幾家裡挑補上去之後那天「勉強」分數最低的（一樣才照清單的先後；11-29）。要釘補誰先看傾印——清單上那一行「選了：…那一站改成 X」的 X 就是。`refill-choice` 世界的 7/9 是兩者不同的例子（清單第一家是快食晚餐，補的是慢食晚餐）。
- 引擎挑的補站那張卡不出「或 B」（他那天自己勾了沒排進、被補上去的那一種才出）；卡上二選一那一行用開頭的「或」找（`card.getByText('或', { exact: true })`）。
- 挪店的復原列常常不只括號那一段：後面可能接「；M/D 今晚沒排夜間站、多 1 句提醒」（它原本那天多的整天提醒、站上多幾句）與「；M/D 多 N 句提醒」（這天）。要整句比、又不想把句數抄進測試：`plan-refill.spec.mjs` 的 `undoLineMore(句子, [哪幾天])`——頭尾釘住，只放行「多 N 句提醒」那一種半句。
- 清單上「選了：…那一站會空著」的那一家不一定沒有代價：把它從那天拿走之後，後面各站會提早，原本待進 20:00 的那一站可能 20:00 前就結束，那天照樣多一句「今晚沒排夜間站」（`refill-cost` 世界 8/6 的書店乙、公園乙）。那一行寫什麼、什麼顏色，看的是試排出來那天真的多了哪幾句。
- 規則「每晚排夜間站」在早起日的前一晚不看（那一晚本來就不排）：要做「少了夜間站」的情境，那一天的隔天不能是早起日。
- `toHaveText`／`toContainText` 比的是整個元素的字：裡面某一小段被樣式藏起來、外層還看得到的時候照樣過（12-01 審查把候選頁每一列的狀態、收合列的「已排 N」各藏起來一次，66 條全綠）。會變的那一小段自己要有一句 `toBeVisible`：候選頁的列用 `poolRow`（它替狀態那一段查了），收合列的「已排 N」照 `pool.spec.mjs` 的 `groupCount`。
- 原生的 `details`／`summary`（候選頁的每一組）：只驗「焦點放上去按 Enter」分不出 Tab 走不走得到、空白鍵開不開得了、標題的字以外的地方按不按得到——照 `pool.spec.mjs`「每一組預設是收合的」那一條：從前一列按 Tab、Enter 與空白鍵各按一輪、用座標點那一列的最右邊。
- 量位置的斷言（候選頁的狀態有沒有從中間斷）靠的是字數算過的店名（`pool` 世界的 `LONG_NAMES`）：店名太短狀態擠得進同一行、太長店名自己就折行，兩種都量不出東西——那一條另外斷言了「店名自己放得下一行」「狀態在店名的下一行」，世界檔的店名被改到不合用會紅在那兩句。
- 換頁時瀏覽器留著原本捲到的位置（新的頁面比較短，就停在它的最底下）。要驗「換到某一頁之後畫面停在哪」，那一頁要比畫面高才量得出東西：基本世界的候選頁收合時剛好一個畫面高、捲不動——`pool.spec.mjs` 最後一條先把視窗縮矮（`page.setViewportSize`）再換頁，並另外斷言了「這個視窗裡候選頁捲得動」；出發的那一頁也要真的捲下去了（那一條各等到規劃頁、設定頁的捲動量超過一個數）。

## 多跑一輪 WebKit（手動，不是每次都跑）

iPhone 上的 Safari 與裝成 PWA 的頁面用的是 WebKit 引擎。同一套測試可以多跑一輪看引擎層的差異：

```
npx playwright install webkit                              這台裝過 Playwright 這一版配的 WebKit 就不用
E2E_WEBKIT=1 npx playwright test --project=webkit          PowerShell：$env:E2E_WEBKIT='1'; npx playwright test --project=webkit
```

不設 `E2E_WEBKIT` 就只有 Chrome（平常與收尾時跑的都是這個）。什麼時候跑：出門前，或動到儲存、日期、樣式那一類程式的時候。

2026-11-29 第一次試跑：164 條過 159、紅 5（86 秒），5 條都不是頁面在 WebKit 壞了——之後再跑，只看有沒有多出這 5 條以外的紅：

| 紅的那一條 | 原因 |
|---|---|
| brief-submit「複製需求單文字」 | 測試跟瀏覽器要剪貼簿權限用的名字（`clipboard-write`）只有 Chrome 認得 |
| pwa「斷網…仍開得起來」 | 故意斷網時瀏覽器印的那一筆主控台錯誤，WebKit 的字是 `WebKit encountered an internal error`，例外清單寫的是 Chrome 的字；功能的斷言都過 |
| settings-update-fail「連不上桌機」 | 同上，WebKit 的字是 `Could not connect to server` |
| brief「新增同行者…」（要辦的事的期限） | Playwright 的 Windows 版 WebKit 沒有 `datetime-local` 這種輸入框（退成一般文字框），iPhone 的 Safari 有 |
| settings「預設幾點出門改成 10:30」 | 同上，`time` 輸入框退成文字框，變成離開輸入框才存檔、整頁重畫，接著按的那一下落空 |

它抓不到的：iOS 專屬的行為（裝到主畫面之後、鍵盤、瀏海）與真資料才有的情況，那些照舊要實機走。

## 已知的界線

- 同時跑四輪以上整套、或整台機器的 CPU 被別的工作吃滿好幾分鐘時，整輪會超過設定檔的 200 秒上限而算失敗（每一條都過也一樣）。同時最多跑兩輪整套。
- 測的是桌機 Chrome 的手機尺寸視窗，不是手機。手機實機、版面、深色模式不是這裡驗的。
- 世界檔都是現在的打包工具現打的：舊版的打包檔、上一版存在手機裡的資料沒有測試。
