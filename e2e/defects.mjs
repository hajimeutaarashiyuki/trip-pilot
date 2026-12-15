// 改壞清單（「每一條測試都看過紅」留成可以重跑的紀錄）。現在有三條線：
//   「挪店之後補站、換掉過的店在清單上」（id 是 L1-、D、E 開頭；e2e/plan-refill.spec.mjs，與 e2e/plan-edit.spec.mjs 裡挪店的那三條）；
//   「候選頁照店型折起來」（id 是 L6- 開頭；e2e/pool.spec.mjs，與別支 spec 裡碰到候選頁的那幾條）；
//   「雜貨選物店與館所四類」（id 是 L9- 開頭；--only 帶要量的那幾筆）：
//       L9-01～L9-31：e2e/venue-types.spec.mjs 一支就抓得到每一筆；L9-32～L9-39：e2e/zakka-onway.spec.mjs；L9-40、L9-41：e2e/pack-version.spec.mjs。
//       L9-42～L9-62 的 kind 是「單元」：沒有畫面可以驗（桌機的多日分配工具與它的報告、單日引擎裡假世界走不到的那幾處先後），端對端照樣全綠是正常的——
//         量這幾筆 --cmd 換成單元測試：--cmd "node --test test/engine/backup-last.test.js test/engine/venue-pass-by.test.js test/engine/alloc-venue-last.test.js test/engine/alloc-region-skeleton.test.js test/tools/allocate.test.js"、--only 帶這幾筆
//         （工具看的是結束碼，不限定 Playwright；「先紅的」那一欄會寫「整輪跑不起來」，那是它只認得 Playwright 的報表，不是沒跑）。
//         12-08 主控點名要把這幾處也留成可以重跑的改壞才放進來（L9-58～L9-62 是 12-15 那兩條加的）；別條線照舊不放只有單元測試顧得到的。
// 別支 spec 的改壞之後各自補進來。不是測試檔：Playwright 只撿 *.spec.mjs、單元測試只掃 test/。
//
// 跑法（工具是作者本機的 e2e-kit，不在這個倉庫；它每一種都在系統暫存夾的副本上改，不動這個資料夾——跑的期間不要動這裡的檔）：
//   node "<e2e-kit>/bench/bench.mjs" <這個 app 資料夾> --defects e2e/defects.mjs                 只檢查每一筆套不套得上
//   node "<e2e-kit>/bench/bench.mjs" <這個 app 資料夾> --defects e2e/defects.mjs --run --all --jobs 2 --healthy 2 \
//        --cmd "npx playwright test <下面那幾支 spec> --workers=2" --out <結果檔.json>
//   專案資料夾要給這個 app 資料夾，不是上一層：工具會把給它的資料夾整個複製到暫存夾。同時最多 2 輪（--jobs 2；見 e2e/README.md「已知的界線」）。
//   --out 一定要帶：不帶的話結果會寫進這個資料夾的 bench-results/。
//   --cmd 只跑清單管得到的那幾支，整套跑的話「一次都沒紅過的測試」會列出別條線的一百多條：
//     兩條線一起量：e2e/plan-refill.spec.mjs e2e/plan-edit.spec.mjs e2e/pool.spec.mjs e2e/breakfast.spec.mjs e2e/plan-insert-defer.spec.mjs e2e/plan-insert.spec.mjs e2e/pages.spec.mjs
//     只量一條線：--cmd 只帶那一條線的 spec，再用 --only 帶那一條線每一筆的 id（工具沒有照開頭篩的旗標；--only 的結果不存檔）。
//       補站那一條線：e2e/plan-refill.spec.mjs e2e/plan-edit.spec.mjs
//       候選頁那一條線：e2e/pool.spec.mjs 就抓得到 where 是 pool 的每一筆；where 是 rows、pages 的幾筆（L6-20、21、22、25、47）還會紅在
//         e2e/breakfast.spec.mjs、e2e/plan-insert-defer.spec.mjs、e2e/plan-insert.spec.mjs、e2e/pages.spec.mjs 裡碰到候選頁的那幾條。
// 格式（工具定的）：id、what＝使用者會遇到什麼、edits＝[[檔名（相對於 app 資料夾）, 原文, 改成]…]；原文照字面比對，要在那個檔恰好出現一次。
//   where（候選頁那一條線才有）＝先紅在哪裡：pool＝候選頁那一支、rows＝別支裡看候選頁某一列的、pages＝分頁那一支。
//   kind 是「版面」的只有外觀變了：端對端的斷言抓不到（工具不把它算成沒抓到），單元測試 test/ui/pool.test.js 會紅。
//   kind 是「單元」的（L9-42～L9-62）沒有畫面：端對端的斷言抓不到，工具會把它算成沒抓到——跑端對端時用 --only 把它們排除，另外用單元測試的 --cmd 量（見上面）。
// 改了 src/ 之後某一筆套不上，工具會講是哪一筆：把原文改成現在的寫法，或那個壞法已經不可能發生就拿掉。
// 清單是自己出的考題：想不到的壞法它量不到。只有單元測試顧得到的（句數怎麼數、同一條黃字換了店名不算…）除了 L9-42～L9-62 都不在這裡。

const TEXT = 'src/ui/text.js';
const PLANNER = 'src/ui/planner.js';
const MEALS = 'src/ui/meals.js';
const OTHER = 'src/ui/other-days.js';
const APP = 'src/ui/app.js';
const CHOICES = 'src/engine/choices.js';
const POOL = 'src/ui/pool.js';
const HTML = 'src/index.html';
// 候選頁那一條線重複用到的原文
/** 樣式那幾筆都接在這一行後面（index.html 裡恰好一次）。 */
const CSS_ANCHOR = '.pool-group > .plain li:last-child { border-bottom: 0; }';
const css = (rule) => [HTML, CSS_ANCHOR, `${CSS_ANCHOR}\n  ${rule}`];
const SORT = 'return x.date === y.date ? x.at - y.at : (x.date < y.date ? -1 : 1);';
const TOGGLE = "box.addEventListener('toggle', () => { if (box.open) openGroups.add(cat); else openGroups.delete(cat); });";
const COUNT = 'const count = list.filter((p) => planned.has(p.id)).length;';
const PLANNED = '  const planned = plannedDays(state.plans);\n  const groups = new Map();';
// 雜貨選物店與館所四類那一條線用到的檔與原文
const TRIP = 'src/engine/trip.js';
const HELPERS = 'src/rules/_helpers.js';
const CATEGORY_TABLE = 'src/derive/category.json';
const DWELL_TABLE = 'src/derive/dwell.json';
/** 認店型的表裡雜貨選物那一條（整段，含結尾的換行）。 */
const ZAKKA_RULE = '  {\n   "key": "zakka",\n   "keywords": [\n    "雜貨選物"\n   ]\n  },\n';
// 12-08 的修正那一段用到的檔與原文
const PACK = 'src/data/pack.js';
const ALLOCATE = 'src/engine/allocate.js';
const ALLOCATE_TOOL = 'tools/allocate.mjs';
const CORE = 'src/engine/core.js';
const DIM_CAT = 'src/rules/dim-cat-count.js';
/** 單日引擎、補站那兩支從 rules/_helpers.js 拿東西的那一行（改回「看意義」的那幾筆要多拿 passByOnly）。 */
const TRIP_IMPORT = "import { SHOPPING_CATEGORIES, researchSaysSkip, notAStop, passByVenue, browseBackup } from '../rules/_helpers.js';";
const CHOICES_IMPORT = "import { SAME_TYPE_CATEGORIES, passByVenue, browseBackup } from '../rules/_helpers.js';";
/** 順路站候選的先後、「是不是逛的店裡標備案的」那一行、多日分配同一層的先後。 */
const ONWAY_SORT = '.sort((x, y) => browseBackup(x.p) - browseBackup(y.p) || x.detour - y.detour)';
const BACKUP_BODY = 'return BROWSE_SHOP_CATEGORIES.includes(p?.category) && researchRank(p) === 2;';
const ALLOC_ORDER = 'cmpNum(a.tier, b.tier) || cmpNum(a.backup, b.backup) || cmpNum(a.near, b.near)';

export const DEFECTS = [
  // ════ 挪店之後補站、換掉過的店在清單上 ════
  // ── 挪店之後補站（原話 #206）──
  { id: 'L1-01', what: '把別天的店挪過來之後，它原本那天空出來的位置沒有補（回到 11-24 那一版）',
    edits: [[APP, 'refill: outcome?.refill ?? null });', 'refill: null });']] },
  { id: 'L1-02', what: '補上的那張卡沒有「補上的：…」那一句',
    edits: [[PLANNER, 'const fill = refillOf(d, s);', 'const fill = null;']] },
  { id: 'L1-03', what: '清單上被挪走的是那天的某一餐、補不了時，那一行只寫「會空著」，沒講少哪一餐',
    edits: [[MEALS, "r.lost ? TEXT.swapWill.lose(day, MEAL_NAMES[r.lost] ?? '') : TEXT.swapWill.empty(day)", 'TEXT.swapWill.empty(day)']] },
  { id: 'L1-04', what: '沒有店可補時，復原列的括號沒講「那天那一站空著」',
    edits: [[TEXT, "'，那天那一站空著'", "''"]] },
  { id: 'L1-05', what: '引擎補上的站（記成引擎站）重新整理或再做一個動作之後，卡上那一句來由不見',
    edits: [['src/engine/insert.js', "      ...(e.insertedBy === 'engine' && e.off !== true && refillMark(e.refill) ? { refill: refillMark(e.refill) } : {}),\n", '']] },
  // ── 補哪一家（裁決 A-3、D-3、D-4、D-5）──
  { id: 'L1-06', what: '他那天勾了沒排進的同類站不先補，補的是引擎挑的店',
    edits: [[CHOICES, "ownFirst: true, keepRevived: true, engineGate: true, pick: 'score' });", "ownFirst: false, keepRevived: true, engineGate: true, pick: 'score' });"]] },
  { id: 'L1-07', what: '補的是清單上第一家排得進的，不比補上去之後那天勉強不勉強',
    edits: [[CHOICES, "ownFirst: true, keepRevived: true, engineGate: true, pick: 'score' });", "ownFirst: true, keepRevived: true, engineGate: true, pick: 'first' });"]] },
  { id: 'L1-08', what: '引擎挑的補站那張卡上出「或 B」',
    edits: [[CHOICES, 'if (!isChoiceStop(s) || engineFilled?.has(s.poi.id)) return;', 'if (!isChoiceStop(s)) return;']] },
  { id: 'L1-09', what: '他自己勾了沒排進、被補上去的那一家，卡上也不出「或 B」了',
    edits: [[CHOICES, 'if (m && !m.own) out.add(p.poiId);', 'if (m) out.add(p.poiId);']] },
  { id: 'L1-10', what: '補上的那一家剛好能當早餐時搶走那天的早餐卡（補不上或早餐換人）',
    edits: [[CHOICES, "          ...(c.kind !== 'engine' && breakfastId && servesMeal(c.poi, 'breakfast') !== false ? { notBreakfast: true } : {}),\n", '']] },
  // ── 換掉過的店在清單上（原話 #208）──
  { id: 'L1-11', what: '換掉過的店在清單上不排最前面、不帶「之前換掉的」、跟別家一起搶六家的名額',
    edits: [[MEALS, 'back.push({ ...c, held: true }); else free.push(c);', 'free.push(c); else free.push(c);']] },
  // ── 卡上那一句不寫去向（裁決 D-1）──
  { id: 'D1-01', what: '補上的卡那一句寫了它挪到哪一天（那一家之後再被拿掉、挪走、換掉就變成假話）',
    edits: [
      [TEXT, '  refilled: (name) => `補上的：原本排的 ${name} 挪走了，不合意就按『換一家』`,', '  refilled: (name, day) => `補上的：原本排的 ${name} 挪到 ${day}了，不合意就按『換一家』`,'],
      [PLANNER, 'TEXT.refilled(fillFrom)', 'TEXT.refilled(fillFrom, dateLabel(fill.to))'],
    ] },
  { id: 'D1-02', what: '引擎補上的站（引擎站、引擎早餐）那一句寫了它挪到哪一天',
    edits: [
      [TEXT, '  refilledEngine: (name) => `補上的：原本排的 ${name} 挪走了`,', '  refilledEngine: (name, day) => `補上的：原本排的 ${name} 挪到 ${day}了`,'],
      [PLANNER, 'TEXT.refilledEngine(fillFrom)', 'TEXT.refilledEngine(fillFrom, dateLabel(fill.to))'],
    ] },
  // ── 清單那一行照實講、顏色跟著後果走（裁決 D-2／B-1）──
  { id: 'D2-01', what: '清單寫「那一站改成 X」「會空著」，沒講那天會少夜間站',
    edits: [[MEALS, "added.some((w) => w.ruleId === 'night-slot') ? TEXT.swapWill.night : ''", "''"]] },
  { id: 'D2-02', what: '會少晚餐、少夜間站的那幾列跟別列一樣是灰色，分不出哪幾個選項要付代價',
    edits: [[MEALS, 'warn: added.some((w) => !w.hint) };', 'warn: false };']] },
  { id: 'D2-03', what: '帶「已排」小標的每一列都是黃字的顏色，沒有代價的也是',
    edits: [[MEALS, 'warn: added.some((w) => !w.hint) };', 'warn: true };']] },
  { id: 'D2-04', what: '「會少早餐」那一列也是黃字的顏色（那天自己那一句「今天沒排早餐」是灰色的提示）',
    edits: [[MEALS, 'warn: added.some((w) => !w.hint) };', 'warn: added.length > 0 };']] },
  { id: 'D2-05', what: '那一行該是黃字的顏色，樣式沒接上（畫出來還是灰色）',
    edits: [[PLANNER, "class: c.willWarn ? 'intro adds' : 'intro'", "class: 'intro'"]] },
  { id: 'D2-06', what: '那一行的黃字顏色寫死成亮色那一個色值，深色模式跟那天的黃字不是同一個顏色',
    edits: [[HTML, '.btn.alt .intro.adds { color: var(--warn); }', '.btn.alt .intro.adds { color: #9a6a12; }']] },
  // ── 復原列講它原本那天站上多出的黃字（裁決 D-8）、換回來講排不進（裁決 E-3）──
  { id: 'D8-01', what: '復原列沒講它原本那天站上多了幾句黃字',
    edits: [[OTHER, '  if (c.more > 0) parts.push(L.warnedMore(c.more));', '  if (c.more < 0) parts.push(L.warnedMore(c.more));']] },
  { id: 'D8-02', what: '復原列的句數把那天整天的那一句又算了一次（前面已經逐句講過）',
    edits: [[OTHER, '{ stopsOnly: true }) : 0;', '{ stopsOnly: false }) : 0;']] },
  { id: 'E3-01', what: '換回來之後換進來過的那一家回到「今天排不進」，復原列沒講',
    edits: [[APP, 'const backOut = fellNote(fell.filter((x) => x.poi.id === fromPoiId), shortName);', "const backOut = '';"]] },
  { id: 'E3-02', what: '換回來之後換進來過的那一家被講成「擠掉了…」',
    edits: [
      [APP, 'const squeezed = fell.filter((x) => x.poi.id !== toPoi.id && x.poi.id !== fromPoiId);', 'const squeezed = fell.filter((x) => x.poi.id !== toPoi.id);'],
      [APP, 'const backOut = fellNote(fell.filter((x) => x.poi.id === fromPoiId), shortName);', "const backOut = '';"],
    ] },
  // ── 測試的洞（裁決 D-7）──
  { id: 'D7-01', what: '補上的早餐再按早餐的「換一家」，換進來的店卡上還寫「補上的」',
    edits: [['src/engine/breakfast.js', 'const { dwellMin: _dwell, refill: _fill, ...keep } = p; return { ...keep, poiId: toPoiId, breakfast: true };', 'const { dwellMin: _dwell, ...keep } = p; return { ...keep, poiId: toPoiId, breakfast: true };']] },
  { id: 'D7-02', what: '補上的那一家在復原列又被講一次（「X 排進來了」「多了引擎排的 X」）',
    edits: [[OTHER, '&& s.poi.id !== to?.id && s.poi.id !== filled);', '&& s.poi.id !== to?.id);']] },
  { id: 'D7-03', what: '補上的早餐在復原列又被講成「早餐換成 X」',
    edits: [[OTHER, 'toId !== fromId && toId !== filled && !inA.has(toId)', 'toId !== fromId && !inA.has(toId)']] },
  { id: 'D7-04', what: '補上的那張卡沒有「不去了」',
    edits: [[PLANNER, ': [s.designated || s.isAnchor ? null : el(', ': [s.designated || s.isAnchor || fillFrom ? null : el(']] },
  { id: 'D7-05', what: '清單上「選了：…那一站改成 X」點名用了全名（帶括號裡的註記）',
    edits: [[MEALS, 'TEXT.swapWill.fill(day, shortName(r.fill.name_zh ?? r.fill.id))', 'TEXT.swapWill.fill(day, r.fill.name_zh ?? r.fill.id)']] },
  { id: 'D7-06', what: '復原列括號裡「那天補上 X」用了全名',
    edits: [[APP, 'filled.fill ? shortName(filled.fill.name_zh ?? filled.fill.id) : null', 'filled.fill ? (filled.fill.name_zh ?? filled.fill.id) : null']] },
  { id: 'D7-07', what: '補上的卡那一句點名原本那一家用了全名',
    edits: [[PLANNER, 'shortName(state.pois[fill.from].name_zh) : null;', 'state.pois[fill.from].name_zh : null;']] },

  // ════ 候選頁照店型折起來（原話 #214；標「推導」的細節是作者的助手定的，不是他的原話）════
  // 來源：實作、兩輪審查、兩輪修正各自用過的改壞整理成一份；同一種壞法不同改法的只留一筆。
  // ── 每一組折起來：預設收合、點那一列展開再點收起、鍵盤、整列都按得到（細節是推導）──
  { id: 'L6-01', where: 'pool', what: '一進候選頁每一組就是展開的（沒有折起來）',
    edits: [[POOL, 'open: openGroups.has(cat) }', 'open: true }']] },
  { id: 'L6-02', where: 'pool', what: '點收合的那一列（或用鍵盤）不會展開',
    edits: [[POOL, "el('summary', {}, [", "el('summary', { onclick: (e) => e.preventDefault() }, ["]] },
  { id: 'L6-03', where: 'pool', what: '收合的那一列不理鍵盤（Enter、空白鍵都開不了）',
    edits: [[POOL, '    nodes.push(box);', "    box.querySelector('summary').addEventListener('keydown', (e) => e.preventDefault());\n    nodes.push(box);"]] },
  { id: 'L6-04', where: 'pool', what: '空白鍵開不了（只有 Enter 開得了）',
    edits: [[POOL, "el('summary', {}, [", "el('summary', { onkeyup: (e) => { if (e.key === ' ') e.preventDefault(); } }, ["]] },
  { id: 'L6-05', where: 'pool', what: '收合的那一列用 Tab 走不到（程式把焦點放上去再按 Enter 照樣會開）',
    edits: [[POOL, "el('summary', {}, [", "el('summary', { tabindex: '-1' }, ["]] },
  { id: 'L6-06', where: 'pool', what: '只有標題那幾個字按得到：那一列右邊的記號與空白處按了沒反應',
    edits: [css('.pool-group > summary { pointer-events: none; }\n  .pool-group > summary > h2 { pointer-events: auto; }')] },
  { id: 'L6-07', where: 'pool', what: '展開一組之後換頁回來，每一組都是開著的',
    edits: [[POOL, 'open: openGroups.has(cat) }', 'open: openGroups.size > 0 }']] },
  { id: 'L6-08', where: 'pool', what: '點開一組，別組也全部跟著展開',
    edits: [[POOL, TOGGLE, "box.addEventListener('toggle', () => { if (box.open) { openGroups.add(cat); for (const d of box.parentNode.querySelectorAll('details')) d.open = true; } else openGroups.delete(cat); });"]] },
  { id: 'L6-09', where: 'pool', what: '展開的那一組收不起來',
    edits: [[POOL, TOGGLE, "box.addEventListener('toggle', () => { if (box.open) openGroups.add(cat); else box.open = true; });"]] },
  { id: 'L6-10', where: 'pool', what: '點開一組裡面是空的（要換頁回來才有店）',
    edits: [[POOL, "      el('ul', { class: 'plain' }, poolOrder(list, planned).map((p) => {", "      !openGroups.has(cat) ? null : el('ul', { class: 'plain' }, poolOrder(list, planned).map((p) => {"]] },

  // ── 收合的那一列寫這一類排了幾家「已排 N」（推導）──
  { id: 'L6-11', where: 'pool', what: '收合列的數字寫成整趟排了幾家（不分店型）',
    edits: [[POOL, COUNT, 'const count = planned.size;']] },
  { id: 'L6-12', where: 'pool', what: '收合列的數字把引擎自己排進來的站也算進去',
    edits: [[POOL, COUNT, 'const engineIds = new Set(Object.values(state.plans).flatMap((d) => (d.plan?.sequence ?? []).filter((s) => s.insertedBy).map((s) => s.poi.id))); const count = list.filter((p) => planned.has(p.id) || engineIds.has(p.id)).length;']] },
  { id: 'L6-13', where: 'pool', what: '收合列的數字算的是天數（同一家排兩天算成兩家）',
    edits: [[POOL, COUNT, 'const count = list.reduce((sum, p) => sum + (planned.get(p.id)?.length ?? 0), 0);']] },
  { id: 'L6-14', where: 'pool', what: '一家都沒排的組也寫「已排 0」',
    edits: [[POOL, "count ? el('span', { class: 'muted small nb', text: `　${TEXT.plannedCount(count)}` }) : null,", "el('span', { class: 'muted small nb', text: `　${TEXT.plannedCount(count)}` }),"]] },
  { id: 'L6-15', where: 'pool', what: '收合列的字寫錯（「已排 N」寫成「排了 N 家」）',
    edits: [[TEXT, 'plannedCount: (count) => `已排 ${count}`,', 'plannedCount: (count) => `排了 ${count} 家`,']] },
  { id: 'L6-16', where: 'pool', what: '規劃頁按了「不去了」，收合列的數字沒有跟著少（算一次就不更新）',
    edits: [[POOL, 'const openGroups = new Set();', 'const openGroups = new Set();\nconst countCache = new Map();'], [POOL, COUNT, 'if (!countCache.has(cat)) countCache.set(cat, list.filter((p) => planned.has(p.id)).length);\n    const count = countCache.get(cat);']] },
  // 12-01 的審查沒抓到；之後由「收合的那一列寫這一類排了幾家」那一條的 toBeVisible 抓
  { id: 'L6-17', where: 'pool', what: '收合列的「已排 N」看不到（字還在頁面裡，被樣式藏起來）',
    edits: [css('.pool-group > summary > span { display: none; }')] },

  // ── 每一家那一列：排在哪一天／沒排進／順延中／早餐拿掉的 ──
  { id: 'L6-18', where: 'pool', what: '引擎自己排進來的站也寫成他已排（那一列的狀態、先後、收合列的數字都跟著錯）',
    edits: [[POOL, '      if (s.insertedBy) return;\n', '']] },
  { id: 'L6-19', where: 'pool', what: '他勾了但那天排不進的店也寫已排',
    edits: [[POOL, PLANNED, '  const planned = plannedDays(state.plans);\n  for (const d of state.trip?.days ?? []) for (const pk of d.picks ?? []) if (!planned.has(pk.poiId)) planned.set(pk.poiId, [{ date: d.date, at: 999 }]);\n  const groups = new Map();']] },
  { id: 'L6-20', where: 'rows', what: '每一家都寫「沒排進」（已排的也是）',
    edits: [[POOL, "const status = days ? TEXT.plannedOn(days.map((d) => dateLabel(d.date)).join('、')) : pending ?? TEXT.notPlanned;", 'const status = TEXT.notPlanned;']] },
  { id: 'L6-21', where: 'rows', what: '「順延中」「早餐在飯店吃／改天去」不寫了，沒排的一律寫沒排進',
    edits: [[POOL, 'pending ?? TEXT.notPlanned;', 'TEXT.notPlanned;']] },
  { id: 'L6-22', where: 'rows', what: '那一列的狀態字寫錯（「已排」寫成「排在」）',
    edits: [[TEXT, 'plannedOn: (label) => `已排 ${label}`,', 'plannedOn: (label) => `排在 ${label}`,']] },
  { id: 'L6-23', where: 'pool', what: '同一家排兩天，那一列只寫最早那一天',
    edits: [[POOL, "days.map((d) => dateLabel(d.date)).join('、')", "[days[0]].map((d) => dateLabel(d.date)).join('、')"]] },
  { id: 'L6-24', where: 'pool', what: '同一家排兩天，那一列只寫最後那一天（改之前的寫法）',
    edits: [[POOL, "TEXT.plannedOn(days.map((d) => dateLabel(d.date)).join('、'))", 'TEXT.plannedOn(dateLabel(days[days.length - 1].date))']] },
  // 12-01 的審查沒抓到；之後由 helpers.mjs 的 poolRow 抓
  { id: 'L6-25', where: 'rows', what: '每一家那一列的狀態看不到（「已排 3/11（四）」「沒排進」被樣式藏起來，店名還在）',
    edits: [css('.pool-group > .plain li > span.muted { display: none; }')] },
  { id: 'L6-26', where: 'pool', what: '規劃頁改了東西，候選頁每一家的狀態沒有跟著變',
    edits: [[POOL, PLANNED, '  const planned = (renderPool.cache ??= plannedDays(state.plans));\n  const groups = new Map();']] },

  // ── 展開之後的先後：排進行程的排最前面、照日期、同一天照那天行程的先後；其餘照原本的先後（細節是推導）──
  { id: 'L6-27', where: 'pool', what: '展開之後完全沒有重排（照打包檔的先後）',
    edits: [[POOL, 'return [...on, ...list.filter((p) => !first(p))];', 'return [...list];']] },
  { id: 'L6-28', where: 'pool', what: '排進行程的被放到最後面（沒排的在前）',
    edits: [[POOL, 'return [...on, ...list.filter((p) => !first(p))];', 'return [...list.filter((p) => !first(p)), ...on];']] },
  { id: 'L6-29', where: 'pool', what: '已排的照日期倒著排（晚的在前）',
    edits: [[POOL, '(x.date < y.date ? -1 : 1)', '(x.date < y.date ? 1 : -1)']] },
  { id: 'L6-30', where: 'pool', what: '已排的只照那天排第幾站排，不看日期',
    edits: [[POOL, SORT, 'return x.at - y.at;']] },
  { id: 'L6-31', where: 'pool', what: '同一天的幾家先後倒過來',
    edits: [[POOL, 'x.date === y.date ? x.at - y.at', 'x.date === y.date ? y.at - x.at']] },
  { id: 'L6-32', where: 'pool', what: '同一天的幾家照打包檔的先後（不照那天的行程）',
    edits: [[POOL, 'x.date === y.date ? x.at - y.at', 'x.date === y.date ? list.indexOf(a) - list.indexOf(b)']] },
  { id: 'L6-33', where: 'pool', what: '同一家排兩天的照最後那一天排（不是最早那一天）',
    edits: [[POOL, 'const first = (p) => planned.get(p.id)?.[0] ?? null;', 'const first = (p) => planned.get(p.id)?.at(-1) ?? null;']] },
  { id: 'L6-34', where: 'pool', what: '沒排的那幾家倒著接在後面',
    edits: [[POOL, '...list.filter((p) => !first(p))];', '...list.filter((p) => !first(p)).reverse()];']] },
  { id: 'L6-35', where: 'pool', what: '第一次點開看到的是打包檔的先後，換頁回來才排好',
    edits: [[POOL, "el('ul', { class: 'plain' }, poolOrder(list, planned).map((p) => {", "el('ul', { class: 'plain' }, (openGroups.has(cat) ? poolOrder(list, planned) : list).map((p) => {"]] },
  // 前兩輪都沒抓到；之後由「展開一組之後的先後」那一條的店型先後抓
  // （12-05：那個迴圈改成照 groupOrder 排過的店型鍵走，這一筆的原文跟著改；壞法不變）
  { id: 'L6-36', where: 'pool', what: '「排最前面」做到店型那一層：有排的店型挪到前面，一家都沒排的店型被排到最後',
    edits: [[POOL, '  for (const cat of groupOrder([...groups.keys()])) {', '  for (const cat of groupOrder([...groups.keys()]).sort((a, b) => Number(groups.get(b).some((p) => planned.has(p.id))) - Number(groups.get(a).some((p) => planned.has(p.id))))) {']] },

  // ── 展開了哪幾組怎麼記：換頁、規劃頁改了東西回來還在；重新整理全部收合；換另一趟旅程全部收合（推導與預設）──
  { id: 'L6-37', where: 'pool', what: '展開的那一組換頁回來就收起來了（完全不記）',
    edits: [[POOL, `    ${TOGGLE}\n`, '']] },
  // 前兩輪端對端都沒抓到；之後由「展開了哪幾組只記在這一次開著的 App 裡」那一條抓
  { id: 'L6-38', where: 'pool', what: '收起來的那一組換頁回來又是開著的（只記開、不記收）',
    edits: [[POOL, 'if (box.open) openGroups.add(cat); else openGroups.delete(cat); });', 'if (box.open) openGroups.add(cat); });']] },
  { id: 'L6-39', where: 'pool', what: '在規劃頁改了行程回來，展開的那一組收起來了',
    edits: [[POOL, PLANNED, '  if (renderPool.last !== state.plans) { openGroups.clear(); renderPool.last = state.plans; }\n  const planned = plannedDays(state.plans);\n  const groups = new Map();']] },
  // 要連「是哪一趟旅程的」一起存才壞得成：只存展開的那幾組的話，重新整理後第一次畫候選頁會被「換了一趟旅程」那一行清掉
  // （12-02 量到：只存 openGroups 的寫法每一條都綠，不是測試漏了）
  { id: 'L6-40', where: 'pool', what: '重新整理之後展開的那一組還開著（展開的記號被存起來了）',
    edits: [
      [POOL, 'const openGroups = new Set();', "const openGroups = new Set(JSON.parse(globalThis.localStorage?.getItem('pool-open') ?? '[]'));"],
      [POOL, 'let openFor = null;', "let openFor = globalThis.localStorage?.getItem('pool-open-for') ?? null;"],
      [POOL, 'if (box.open) openGroups.add(cat); else openGroups.delete(cat); });', "if (box.open) openGroups.add(cat); else openGroups.delete(cat); globalThis.localStorage?.setItem('pool-open', JSON.stringify([...openGroups])); globalThis.localStorage?.setItem('pool-open-for', openFor ?? ''); });"],
    ] },
  { id: 'L6-41', where: 'pool', what: '換成另一趟旅程之後，上一趟展開過的那種店型一進來就是開著的',
    edits: [[POOL, '  if (tripId !== openFor) { openGroups.clear(); openFor = tripId; }\n', '']] },
  { id: 'L6-42', where: 'pool', what: '同一趟旅程收到新版的包，展開的那幾組也被收起來',
    edits: [[POOL, 'const tripId = state.trip?.id ?? null;', 'const tripId = state.packMeta?.generatedAt ?? null;']] },
  { id: 'L6-43', where: 'pool', what: '每次進候選頁都全部收合（換旅程的判斷每次都成立）',
    edits: [[POOL, '{ openGroups.clear(); openFor = tripId; }', '{ openGroups.clear(); }']] },

  // ── 每一家那一列的狀態不從中間斷開（推導）──
  { id: 'L6-44', where: 'pool', what: '店名長的那幾列，狀態從中間斷開（「已排」留在上一行尾、日期掉到下一行）',
    edits: [[HTML, '.keep { display: inline-block; }', '.keep { display: inline; }']] },
  { id: 'L6-45', where: 'pool', kind: '版面', what: '狀態換到下一行的那幾列，狀態前面多一格空白（全形空白跟著換行）',
    edits: [[POOL, "el('span', { class: 'muted small' }, ['　', el('span', { class: 'keep', text: status })])", "el('span', { class: 'muted small' }, [el('span', { class: 'keep', text: `　${status}` })])"]] },
  // 真瀏覽器量過：要窄到 200px 才看得出來
  { id: 'L6-46', where: 'pool', kind: '版面', what: '螢幕非常窄的時候，收合列的「已排 N」從中間斷成兩行',
    edits: [[POOL, "class: 'muted small nb', text: `　${TEXT.plannedCount(count)}`", "class: 'muted small', text: `　${TEXT.plannedCount(count)}`"]] },

  // ── 頁尾版本那一行不擋底部的分頁（推導；候選頁折起來之後變短，這個既有的毛病變得常發生）──
  { id: 'L6-47', where: 'pages', what: '頁尾版本那一行壓在底部分頁列上：捲到兩者疊在一起時，分頁中間那一條按不到',
    edits: [[HTML, 'color: color-mix(in srgb, var(--muted) 60%, var(--bg)); margin: 20px 0 0; }', 'opacity: .6; margin: 20px 0 0; }']] },

  // ── 從捲到下面的別頁（規劃頁、設定頁）切到候選頁：從頂端開始看（推導）──
  { id: 'L6-48', where: 'pool', what: '從捲到下面的規劃頁按「候選」，候選頁停在跟著捲下來的位置（它的最底下），標題與前幾組在畫面外',
    edits: [[APP, " if (state.route === '#/pool') window.scrollTo(0, 0); };", ' };']] },
  { id: 'L6-49', where: 'pool', what: '只有開 App 之後第一次切到候選頁會從頂端開始，之後再從捲到下面的規劃頁切過來又停在最底下',
    edits: [[APP, " if (state.route === '#/pool') window.scrollTo(0, 0); };", " if (state.route === '#/pool' && !apply.done) { apply.done = true; window.scrollTo(0, 0); } };"]] },
  { id: 'L6-50', where: 'pool', what: '只有從規劃頁切過來才從頂端開始：從捲到下面的設定頁按「候選」，候選頁停在跟著捲下來的位置',
    edits: [[APP, 'const apply = () => { state.route = location.hash', 'const apply = () => { const was = state.route; state.route = location.hash'],
      [APP, " if (state.route === '#/pool') window.scrollTo(0, 0); };", " if (state.route === '#/pool' && was === '#/plan') window.scrollTo(0, 0); };"]] },

  // ════ 雜貨選物店與館所四類（2026-12-05；e2e/venue-types.spec.mjs，世界檔 venue-types、venue-refill）════
  // ── 畫面上的中文名（露出程式裡的店型鍵算沒做完）──
  { id: 'L9-01', what: '雜貨選物店那一類在候選頁、站卡上露出程式裡的店型鍵（中文名漏了）',
    edits: [[TEXT, "record: '唱片行', zakka: '雜貨選物店', store: '店'", "record: '唱片行', store: '店'"]] },
  { id: 'L9-02', what: '美術館那一類露出程式裡的店型鍵',
    edits: [[TEXT, "artmuseum: '美術館', ", '']] },
  { id: 'L9-03', what: '海生館那一類露出程式裡的店型鍵',
    edits: [[TEXT, "aquarium: '海生館', ", '']] },
  { id: 'L9-04', what: '動物園那一類露出程式裡的店型鍵',
    edits: [[TEXT, "zoo: '動物園', ", '']] },
  // ── 候選頁各組的先後（推導）──
  { id: 'L9-05', what: '候選頁新的幾組照打包檔的先後、沒有挪到該接的那一組後面',
    edits: [[POOL, 'for (const cat of groupOrder([...groups.keys()])) {', 'for (const cat of groups.keys()) {']] },
  { id: 'L9-06', what: '候選頁雜貨選物店那一組沒有接在古著店、唱片行後面（留在打包檔的位置）',
    edits: [[POOL, "zakka: ['vintage', 'record'], ", '']] },
  { id: 'L9-07', what: '候選頁美術館、海生館、動物園沒有接在博物館後面',
    edits: [[POOL, ", artmuseum: ['museum'], aquarium: ['museum', 'artmuseum'], zoo: ['museum', 'artmuseum', 'aquarium']", '']] },
  { id: 'L9-08', what: '候選頁新的幾組接在「第一個」而不是「最後面那一個」後面：雜貨選物店夾在古著店與唱片行中間，館所的先後變成博物館、動物園、海生館、美術館',
    edits: [[POOL, 'const at = Math.max(...after.map((c) => rest.indexOf(c)));', 'const at = rest.indexOf(after[0]);']] },
  // ── 順路看：館所四類手機上重排的引擎不主動排（12-08 起只看店型：有沒有意義都一樣），走廊清單照列 ──
  { id: 'L9-09', what: '館所被引擎拿來填空檔',
    edits: [[TRIP, '!NO_FILL_CATEGORIES.has(p.category) && !passByVenue(p) && (day.regionZones', '!NO_FILL_CATEGORIES.has(p.category) && (day.regionZones']] },
  { id: 'L9-10', what: '館所被引擎當順路站插進行程',
    edits: [[TRIP, '!NO_FILL_CATEGORIES.has(p.category) && !passByVenue(p) && !SHOPPING_CATEGORIES', '!NO_FILL_CATEGORIES.has(p.category) && !SHOPPING_CATEGORIES']] },
  { id: 'L9-11', what: '順路看整個沒做：館所照舊被拿來填空檔、當順路站、補站',
    edits: [[HELPERS, 'return PASS_BY_CATEGORIES.includes(p?.category);', 'return false;']] },
  { id: 'L9-12', what: '手機上重排的引擎又去看有沒有意義（12-05 那一版的做法）：有意義的博物館被引擎排進空檔',
    edits: [[HELPERS, 'return PASS_BY_CATEGORIES.includes(p?.category);', 'return passByOnly(p);']] },
  { id: 'L9-13', what: '館所四類被放進「不填空檔」的那張表：走廊清單也不列了，沒辦法升級成站',
    edits: [[TRIP, "const NO_FILL_CATEGORIES = new Set(['logistics', 'event', 'onsen', 'daytrip', 'venue']);", "const NO_FILL_CATEGORIES = new Set(['logistics', 'event', 'onsen', 'daytrip', 'venue', 'museum', 'artmuseum', 'aquarium', 'zoo']);"]] },
  { id: 'L9-14', what: '把別天的博物館挪過來之後，它原本那天空出來的位置引擎拿博物館來補',
    edits: [[CHOICES, '(engineMayInsert(p) && !passByVenue(p))', 'engineMayInsert(p)']] },
  // ── 雜貨選物店整套照古著店 ──
  { id: 'L9-15', what: '雜貨選物店不算同類上限：同一天勾三家三家都排、不出二選一',
    edits: [[HELPERS, "export const SAME_TYPE_CATEGORIES = Object.freeze(['vintage', 'record', 'cafe', 'zakka']);", "export const SAME_TYPE_CATEGORIES = Object.freeze(['vintage', 'record', 'cafe']);"]] },
  { id: 'L9-16', what: '雜貨選物店照同類上限擋下第三家，但排進去的那一家卡上不出「或 第三家」',
    edits: [[CHOICES, '!s.fixedWindow && SAME_TYPE_CATEGORIES.includes(s.poi.category);', "!s.fixedWindow && ['vintage', 'record', 'cafe'].includes(s.poi.category);"]] },
  { id: 'L9-17', what: '旅程檔的主題寫「雜貨選物店」那天沒有當成主題日：標題沒有「雜貨選物店主題日」、第三家掉進排不進',
    edits: [[TRIP, "  if (key !== 'other') return key;", "  if (key !== 'other' && key !== 'zakka') return key;"]] },
  { id: 'L9-18', what: '需求單頁主題日的類別選不到雜貨選物店',
    edits: [['src/data/brief.js', "export const THEME_DAY_CATEGORIES = ['vintage', 'record', 'cafe', 'zakka'];", "export const THEME_DAY_CATEGORIES = ['vintage', 'record', 'cafe'];"]] },
  { id: 'L9-19', what: '需求單頁主題日的類別多了一個沒有字的選項（雜貨選物店的中文名漏了）',
    edits: [[TEXT, "cafe: '咖啡廳', zakka: '雜貨選物' },", "cafe: '咖啡廳' },"]] },
  // ── 認店型的那張表（src/derive/category.json）──
  // L9-23、L9-24 紅的方式是「整輪跑不起來」：世界檔那一家的店型認不出來，e2e/world/_pack.mjs 產生打包檔時就丟錯、測試伺服器起不來（不是哪一條的斷言紅；單元測試 test/data/venue-types.test.js 另外顧）。
  { id: 'L9-20', what: '雜貨選物店沒有自己的店型（表裡少了那一條）：全部變成一般的店',
    edits: [[CATEGORY_TABLE, ZAKKA_RULE, '']] },
  { id: 'L9-21', what: '雜貨選物那一條排在後面：括號裡寫了咖啡、市集、古著的雜貨選物店被那幾條先認走',
    edits: [[CATEGORY_TABLE, ZAKKA_RULE, ''], [CATEGORY_TABLE, '  {\n   "key": "store",', `${ZAKKA_RULE}  {\n   "key": "store",`]] },
  { id: 'L9-22', what: '美術館沒有從博物館拆出來：店型寫博物館、跟博物館同一組',
    edits: [[CATEGORY_TABLE, '  {\n   "key": "artmuseum",\n   "keywords": [\n    "美術館"\n   ]\n  },\n', ''], [CATEGORY_TABLE, '    "博物館",\n', '    "博物館",\n    "美術館",\n']] },
  { id: 'L9-23', what: '店型寫「資料館」的認不出來（變成「其他」）',
    edits: [[CATEGORY_TABLE, '    "資料館",\n', '']] },
  { id: 'L9-24', what: '店型寫「動物園」的認不出來（表裡少了動物園那一條）：變成「其他」',
    edits: [[CATEGORY_TABLE, '  {\n   "key": "zoo",\n   "keywords": [\n    "動物園",\n    "動物公園"\n   ]\n  },\n', '']] },
  // ── 預設停留（src/derive/dwell.json）──
  { id: 'L9-25', what: '雜貨選物店沒有自己的預設停留（每家待 60 分）',
    edits: [[DWELL_TABLE, '    "zakka": 45,\n', '']] },
  { id: 'L9-26', what: '美術館沒有自己的預設停留（待 60 分）',
    edits: [[DWELL_TABLE, '    "artmuseum": 75,\n', '']] },
  { id: 'L9-27', what: '海生館沒有自己的預設停留（走廊清單寫進去約 60 分）',
    edits: [[DWELL_TABLE, '    "aquarium": 150,\n', '']] },
  { id: 'L9-28', what: '動物園沒有自己的預設停留（走廊清單寫進去約 60 分、升級成站只待 60 分）',
    edits: [[DWELL_TABLE, '    "zoo": 150,\n', '']] },

  // ════ 12-08 的修正（主控的裁決 L9c）：館所只看店型、備案排後面、打包檔版本 3、多日分配的報告 ════
  // ── 館所：手機上重排的引擎只看店型（e2e/venue-types.spec.mjs 第 3 條；世界檔 venue-types 的 9/9）──
  { id: 'L9-29', what: '填空檔那一處又去看有沒有意義：有意義的博物館被引擎排進空檔',
    edits: [[TRIP, TRIP_IMPORT, TRIP_IMPORT.replace('passByVenue, ', 'passByVenue, passByOnly, ')],
      [TRIP, '!NO_FILL_CATEGORIES.has(p.category) && !passByVenue(p) && (day.regionZones', '!NO_FILL_CATEGORIES.has(p.category) && !passByOnly(p) && (day.regionZones']] },
  { id: 'L9-30', what: '順路站那一處又去看有沒有意義：有意義的博物館被引擎當順路站插進行程（只待順路站的 45 分）',
    edits: [[TRIP, TRIP_IMPORT, TRIP_IMPORT.replace('passByVenue, ', 'passByVenue, passByOnly, ')],
      [TRIP, '!NO_FILL_CATEGORIES.has(p.category) && !passByVenue(p) && !SHOPPING_CATEGORIES', '!NO_FILL_CATEGORIES.has(p.category) && !passByOnly(p) && !SHOPPING_CATEGORIES']] },
  // ── 需求單主題日的選單：寫「雜貨選物」（比照「古著」不帶「店」字；e2e/venue-types.spec.mjs 第 7 條）──
  { id: 'L9-31', what: '需求單頁主題日的選單寫成「雜貨選物店」（別的選項是「古著」「唱片行」「咖啡廳」）',
    edits: [[TEXT, "cafe: '咖啡廳', zakka: '雜貨選物' },", "cafe: '咖啡廳', zakka: '雜貨選物店' },"]] },
  // ── 路上的雜貨選物店當順路站（e2e/zakka-onway.spec.mjs；世界檔 zakka-onway）──
  { id: 'L9-32', what: '路上的雜貨選物店引擎不當順路站插（順路站的候選不拿雜貨選物店）',
    edits: [[TRIP, '!passByVenue(p) && !SHOPPING_CATEGORIES.includes(p.category) && p.recovery !== true', "!passByVenue(p) && p.category !== 'zakka' && !SHOPPING_CATEGORIES.includes(p.category) && p.recovery !== true"]] },
  { id: 'L9-33', what: '順路站整個不插（候選一家都不取）',
    edits: [[TRIP, '.slice(0, settings.onTheWayPoolMax ?? 4)', '.slice(0, 0)']] },
  { id: 'L9-34', what: '順路站不算進同類一天兩家：那天已經勾了兩家雜貨選物店，路上的第三家照插',
    edits: [[DIM_CAT, '    const cat = ctx.stop.poi.category;\n    return { ...cur, [cat]: (cur[cat] ?? 0) + 1 };', "    const cat = ctx.stop.poi.category;\n    if (ctx.stop.priority === 'onway') return cur;\n    return { ...cur, [cat]: (cur[cat] ?? 0) + 1 };"]] },
  // ── 備案排後面：逛的店（古著店、唱片行、雜貨選物店）裡研究標備案的，引擎自己挑店時排在沒標的後面（e2e/zakka-onway.spec.mjs 第 3 條）──
  { id: 'L9-35', what: '順路站的候選不分兩級：路上兩家繞路一樣，插的是打包檔裡排前面、標備案的那一家',
    edits: [[TRIP, ONWAY_SORT, '.sort((x, y) => x.detour - y.detour)']] },
  { id: 'L9-36', what: '順路站的候選分反了：標備案的排在沒標的前面',
    edits: [[TRIP, ONWAY_SORT, '.sort((x, y) => browseBackup(y.p) - browseBackup(x.p) || x.detour - y.detour)']] },
  { id: 'L9-37', what: '「備案排後面」整個沒做（哪一家都不算標備案的）',
    edits: [[HELPERS, BACKUP_BODY, 'return false;']] },
  { id: 'L9-38', what: '雜貨選物店不算逛的店：標備案的雜貨選物店照原本的先後',
    edits: [[HELPERS, "SAME_TYPE_CATEGORIES.filter((c) => c !== 'cafe')", "SAME_TYPE_CATEGORIES.filter((c) => c !== 'cafe' && c !== 'zakka')"]] },
  { id: 'L9-39', what: '變成「標首選的往前提」：沒標的跟標備案的落在同一級，照原本的先後（只該分兩級——標備案的、其他）',
    edits: [[HELPERS, BACKUP_BODY, 'return BROWSE_SHOP_CATEGORIES.includes(p?.category) && researchRank(p) !== 0;']] },
  // ── 打包檔版本 3（e2e/pack-version.spec.mjs；世界檔 old-pack）──
  { id: 'L9-40', what: '打包檔版本沒有升：新打的包還是標版本 2（版本 2 的舊版 App 照收，不認得的店型變成「其他」）',
    edits: [[PACK, 'export const PACK_VERSION = 3;', 'export const PACK_VERSION = 2;']] },
  { id: 'L9-41', what: '比 App 舊的包也不收：12-08 以前打的版本 2 舊包按「更新」寫「打包檔版本 2 比 App 新，先更新 App」',
    edits: [[PACK, 'if (pack.meta.version > PACK_VERSION) throw', 'if (pack.meta.version !== PACK_VERSION) throw']] },
  // ── 只有單元測試顧得到的（kind 是「單元」；端對端照樣全綠是正常的，量法見檔首）──
  // 單日引擎裡假世界走不到的那幾處先後（test/engine/backup-last.test.js）
  { id: 'L9-42', kind: '單元', what: '填空檔的候選不分兩級：標備案的照離空檔遠近跟沒標的混在一起排',
    edits: [[TRIP, '.sort((a, b) => browseBackup(a.p) - browseBackup(b.p) || (a.d === b.d ? 0 : a.d < b.d ? -1 : 1))', '.sort((a, b) => (a.d === b.d ? 0 : a.d < b.d ? -1 : 1))']] },
  { id: 'L9-43', kind: '單元', what: '挪店之後補站的候選不分兩級：清單上排前面、標備案的那一家先試',
    edits: [[CHOICES, 'const others = [...listed.filter((c) => !c.backup), ...listed.filter((c) => c.backup)];', 'const others = listed;']] },
  { id: 'L9-44', kind: '單元', what: '挪店之後補站：沒標的排得進，還是去比標備案的那一家——它比較近（勉強分數比較低）就補它',
    edits: [[CHOICES, 'if (best && c.backup && !best.backup) break;', '']] },
  { id: 'L9-45', kind: '單元', what: '二選一的「或 B」從還沒排的店裡挑的時候不分兩級：標備案的比較近就先當 B',
    edits: [[CHOICES, "const rank = (p) => (p.source === 'dropped' ? 0 : browseBackup(p.b) ? 2 : 1);", "const rank = (p) => (p.source === 'dropped' ? 0 : 1);"]] },
  { id: 'L9-46', kind: '單元', what: '多日分配同一層的先後不看備案：一天 2 家滿了，留在候選池的不一定是標備案的那一家',
    edits: [[ALLOCATE, ALLOC_ORDER, 'cmpNum(a.tier, b.tier) || cmpNum(a.near, b.near)']] },
  { id: 'L9-47', kind: '單元', what: '多日分配把備案排在星等前面：沒評的備案排到四星的沒標店後面（該是星等之後才看備案）',
    edits: [[ALLOCATE, ALLOC_ORDER, 'cmpNum(a.backup, b.backup) || cmpNum(a.tier, b.tier) || cmpNum(a.near, b.near)']] },
  { id: 'L9-48', kind: '單元', what: '同一天勾的同類超過上限、三家一樣想去也一樣順路：排不進的不是標備案的那一家（照勾的先後）',
    edits: [[CORE, 'return candidateValue(b) - candidateValue(a) || browseBackup(a.poi) - browseBackup(b.poi);', 'return candidateValue(b) - candidateValue(a);']] },
  { id: 'L9-49', kind: '單元', what: '咖啡廳也被當成逛的店：標備案的咖啡廳在順路站、填空檔的候選被排到後面（咖啡廳既有的讀法該一個字都不動）',
    edits: [[HELPERS, "Object.freeze(SAME_TYPE_CATEGORIES.filter((c) => c !== 'cafe'))", 'Object.freeze([...SAME_TYPE_CATEGORIES])']] },
  { id: 'L9-57', kind: '單元', what: '備案被當成門：標備案的店進不了順路站的候選，沒標的不夠時也不插',
    edits: [[TRIP, 'return [...best.values()].sort((x, y) =>', 'return [...best.values()].filter((x) => !browseBackup(x.p)).sort((x, y) =>']] },
  // 館所（test/engine/venue-pass-by.test.js）
  { id: 'L9-50', kind: '單元', what: '挪店之後補站那一處又去看有沒有意義：空出來的博物館位置引擎拿有意義的博物館來補',
    edits: [[CHOICES, CHOICES_IMPORT, CHOICES_IMPORT.replace('passByVenue, ', 'passByVenue, passByOnly, ')],
      [CHOICES, '(engineMayInsert(p) && !passByVenue(p))', '(engineMayInsert(p) && !passByOnly(p))']] },
  { id: 'L9-51', kind: '單元', what: '多日分配只看店型：有意義的、他評六星的館所也不放進候選池（該進候選池：六星的照第③層、有標意義的在「館所」那一層最後才分）',
    edits: [[HELPERS, 'return PASS_BY_CATEGORIES.includes(p?.category) && !(p.significance && p.significanceSource) && p.my?.rating !== 6;', 'return PASS_BY_CATEGORIES.includes(p?.category) && true;']] },
  // 多日分配的報告「原本勾了、這次沒排」與主題日（桌機工具，沒有畫面；test/engine/venue-pass-by.test.js、test/tools/allocate.test.js）
  { id: 'L9-52', kind: '單元', what: '多日分配的報告沒有「原本勾了、這次沒排」那一欄：他勾過的站寫回之後不見了，報告沒講',
    edits: [[ALLOCATE, 'overlap, pickedNotPlaced, briefUnmatched,', 'overlap, briefUnmatched,']] },
  { id: 'L9-53', kind: '單元', what: '「原本勾了、這次沒排」的理由不寫是哪一道門擋的（順路看的館所、研究判這趟可略過都寫成「沒有一天合適」）',
    edits: [[ALLOCATE, "gates?.length ? gates.map((g) => gateText(g, p)).join('、') : poolReason.get(o.id) ?? '沒有一天合適'", "poolReason.get(o.id) ?? '沒有一天合適'"]] },
  { id: 'L9-54', kind: '單元', what: '「原本勾了、這次沒排」把這次有排進去的站也列進來',
    edits: [[ALLOCATE, 'const pickedNotPlaced = originalAll.filter((o) => !inResult.has(o.id)).map((o) => {', 'const pickedNotPlaced = originalAll.map((o) => {']] },
  { id: 'L9-55', kind: '單元', what: '桌機的分配工具印報告時沒有「原本勾了、這次沒排」那一段',
    edits: [[ALLOCATE_TOOL, 'if (r.pickedNotPlaced?.length) {', 'if (r.pickedNotPlaced?.length < 0) {']] },
  { id: 'L9-56', kind: '單元', what: '多日分配在主題日也照同類上限：雜貨選物店主題日那天最多只分 2 家',
    edits: [[ALLOCATE, 'SAME_TYPE_CATEGORIES.includes(p.category) && day.themeCategory !== p.category && (day.cat[p.category] ?? 0)', 'SAME_TYPE_CATEGORIES.includes(p.category) && (day.cat[p.category] ?? 0)']] },

  // ════ 12-15 的修正（主控決策檔 Q 節 Q1 第 4、9 點）：有標意義的館所最後才分、當日區域多算那一天骨架站所在的區 ════
  // 都是桌機的多日分配（沒有畫面，kind 是「單元」）：test/engine/alloc-venue-last.test.js、test/engine/alloc-region-skeleton.test.js，
  // 與 test/engine/venue-pass-by.test.js、test/tools/allocate.test.js 裡講「館所」那一層的那幾條
  { id: 'L9-58', kind: '單元', what: '有標意義的館所又回到第③層：跟其餘那一層的店搶同一天最後一個位子是它贏、標「想去」（該是別的都分完了才分）',
    edits: [[ALLOCATE, "if (PASS_BY_CATEGORIES.includes(poi.category) && poi.significance && poi.significanceSource) return { level: 'venue',", "if (false) return { level: 'venue',"]] },
  { id: 'L9-59', kind: '單元', what: '「館所」那一層最後才分的那一步沒做：有標意義的館所那天有位子也不分，一律留在候選池',
    edits: [[ALLOCATE, "for (const cand of order(pending().filter((c) => c.level === 'venue'))) {", "for (const cand of order(pending().filter((c) => c.level === 'venue' && false))) {"]] },
  { id: 'L9-60', kind: '單元', what: '「館所」那一層排進去的標成「想去」（該是「可去」：有時間才去）',
    edits: [[ALLOCATE, "priority: cand.level === 2 || cand.level === 3 ? 'want' : 'maybe' };", "priority: cand.level === 2 || cand.level === 3 || cand.level === 'venue' ? 'want' : 'maybe' };"]] },
  { id: 'L9-61', kind: '單元', what: '當日區域不算那一天指定站所在的區：他指定了別區的一站，那一區的候選照舊被「不在當日區域」擋掉',
    edits: [[ALLOCATE, 'skeletonPois: skeleton.map((p) => poiMap[p.poiId]) });', 'skeletonPois: [] });']] },
  { id: 'L9-62', kind: '單元', what: '一日遊那天，據點附近的指定站把據點那一圈也算進當日區域：市區的店被當成那天白天的站、只供午餐的店被分成那天的午餐',
    edits: [[ALLOCATE, 'withSkeleton([...anchorCircle, ...corridor], homeCircle)', 'withSkeleton([...anchorCircle, ...corridor])']] },
];
