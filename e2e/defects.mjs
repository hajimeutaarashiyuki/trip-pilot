// 改壞清單（「每一條測試都看過紅」留成可以重跑的紀錄）。現在有兩條線：
//   「挪店之後補站、換掉過的店在清單上」（id 是 L1-、D、E 開頭；e2e/plan-refill.spec.mjs，與 e2e/plan-edit.spec.mjs 裡挪店的那三條）；
//   「候選頁照店型折起來」（id 是 L6- 開頭；e2e/pool.spec.mjs，與別支 spec 裡碰到候選頁的那幾條）。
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
// 改了 src/ 之後某一筆套不上，工具會講是哪一筆：把原文改成現在的寫法，或那個壞法已經不可能發生就拿掉。
// 清單是自己出的考題：想不到的壞法它量不到。只有單元測試顧得到的（句數怎麼數、同一條黃字換了店名不算…）不在這裡。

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
  { id: 'L6-36', where: 'pool', what: '「排最前面」做到店型那一層：有排的店型挪到前面，一家都沒排的店型被排到最後',
    edits: [[POOL, '  for (const [cat, list] of groups) {\n    const count', '  for (const [cat, list] of [...groups].sort((a, b) => Number(b[1].some((p) => planned.has(p.id))) - Number(a[1].some((p) => planned.has(p.id))))) {\n    const count']] },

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
];
