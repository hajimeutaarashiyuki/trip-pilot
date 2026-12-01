// 改壞清單（「每一條測試都看過紅」留成可以重跑的紀錄）。現在只有「挪店之後補站、換掉過的店在清單上」那一條線（e2e/plan-refill.spec.mjs，
// 與 e2e/plan-edit.spec.mjs 裡挪店的那三條）；別支 spec 的改壞之後各自補進來。不是測試檔：Playwright 只撿 *.spec.mjs、單元測試只掃 test/。
//
// 跑法（工具是作者本機的 e2e-kit，不在這個倉庫；它每一種都在系統暫存夾的副本上改，不動這個資料夾——跑的期間不要動這裡的檔）：
//   node "<e2e-kit>/bench/bench.mjs" <這個 app 資料夾> --defects e2e/defects.mjs                 只檢查每一筆套不套得上
//   node "<e2e-kit>/bench/bench.mjs" <這個 app 資料夾> --defects e2e/defects.mjs --run --all --jobs 2 --healthy 2 \
//        --cmd "npx playwright test e2e/plan-refill.spec.mjs e2e/plan-edit.spec.mjs" --out <結果檔.json>
//   專案資料夾要給這個 app 資料夾，不是上一層：工具會把給它的資料夾整個複製到暫存夾。同時最多 2 輪（--jobs 2；見 e2e/README.md「已知的界線」）。
//   --cmd 只跑這兩支：清單只管這一條線，整套跑的話「一次都沒紅過的測試」會列出別條線的一百多條。
// 格式（工具定的）：id、what＝使用者會遇到什麼、edits＝[[檔名（相對於 app 資料夾）, 原文, 改成]…]；原文照字面比對，要在那個檔恰好出現一次。
// 改了 src/ 之後某一筆套不上，工具會講是哪一筆：把原文改成現在的寫法，或那個壞法已經不可能發生就拿掉。
// 清單是自己出的考題：想不到的壞法它量不到。只有單元測試顧得到的（句數怎麼數、同一條黃字換了店名不算…）不在這裡。

const TEXT = 'src/ui/text.js';
const PLANNER = 'src/ui/planner.js';
const MEALS = 'src/ui/meals.js';
const OTHER = 'src/ui/other-days.js';
const APP = 'src/ui/app.js';
const CHOICES = 'src/engine/choices.js';

export const DEFECTS = [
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
    edits: [['src/index.html', '.btn.alt .intro.adds { color: var(--warn); }', '.btn.alt .intro.adds { color: #9a6a12; }']] },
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
];
