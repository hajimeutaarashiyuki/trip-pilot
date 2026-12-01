// 一天畫面上看得到的黃字與提示怎麼數（純函式；吃 planTrip 排出來的 plan）。
// 11-24 起畫面拿它寫復原列的「這天多 N 句提醒」（原本在 ui/other-days.js，那邊照舊匯出同名的函式）；11-29 搬到引擎這一層：
// 挪店補站挑候選、清單上先講後果、復原列講它原本那天，數的都是這一套（engine/choices.js swapOutcome）——兩邊各寫一份的話，清單上講的跟按下去之後看到的會對不上。

/** 累積型的黃字（今天走路會到 N 分、連跑）每站都會再響一次，畫面只在第一次超過的那站寫（ui/planner.js stopCard）。 */
export const CUMULATIVE_RULES = new Set(['walk-budget', 'walk-run', 'shop-run']);

/** 畫面不當成一句黃字或提示畫的：缺欄位跳過的規則、長段提示（畫在那一段的移動行上）。 */
const shown = (w) => Boolean(w?.msg) && w.code !== 'skipped-missing' && w.ruleId !== 'leg-suggest';

/**
 * 一天畫面上的黃字與提示，各算一筆的鍵（跟 ui/planner.js 畫的同一批：日期下面整天的＋每站卡上的；「到 X 要在門口等」寫在移動那一行、累積型一天只寫一次、長段提示不是黃字，都照畫面算）。
 * 整天的那幾句連字一起比（數字不比：「今天走路 132 分」變成 140 分是同一句）；每站的看是哪一條規則掛在哪一站。as：{ [poi id]: 當成哪一站 }。
 * stopsOnly：只數掛在站上的（整天的那幾句呼叫端另外逐句講的時候用，不重複算）。
 */
function shownWarnKeys(plan, as = {}, stopsOnly = false) {
  const inSeq = new Set((plan?.sequence ?? []).map((s) => s.poi.id));
  const keys = []; const once = new Set();
  for (const w of plan?.warnings ?? []) {
    if (!shown(w)) continue;
    if (!w.poiId) { if (!stopsOnly) keys.push(`${w.ruleId}||${String(w.msg).replace(/\d+/g, '#')}`); continue; }
    if (!inSeq.has(w.poiId) || w.ruleId === 'wait-at-door') continue;
    if (!CUMULATIVE_RULES.has(w.ruleId)) keys.push(`${w.ruleId}|${as[w.poiId] ?? w.poiId}`);
    else if (!once.has(w.ruleId)) { once.add(w.ruleId); keys.push(w.ruleId); }
  }
  return keys;
}

/**
 * 一個動作之後，那天畫面上比動作前多出幾句黃字與提示（11-24 傍晚主控定：復原列最後接「；這天多 N 句提醒」，只寫句數——黃字本身在那天看得到）。
 * before／after＝那天動作前後的 plan；as＝{ [換進來那一站的 id]: 被換掉那一站的 id }：同一條黃字只是換了店名（A 有「走回頭路」、換成 B 也有）不算多出來的。
 * 原位置換掉、其餘先後不動的代價就是這些（對抗審查量七天包 100 次換一家，50 次別站多出黃字：多半是走回頭路、兩個坐下來的站連著）；
 * 換掉主行程、必去、指定的站多出來的「今天的主行程沒排進去」「指定的 1 站今天排不進」也算在裡面（不另外擋：原話 #90 講的是「某一個行程」「點那個行程」，沒有排除哪一種站——主行程、必去、指定的站也能換是推導，他沒講過）。
 * stopsOnly（選填）：只數掛在站上的那幾句。
 */
export function addedWarnings(before, after, as = {}, { stopsOnly = false } = {}) {
  const had = new Map();
  for (const k of shownWarnKeys(before, {}, stopsOnly)) had.set(k, (had.get(k) ?? 0) + 1);
  let n = 0;
  for (const k of shownWarnKeys(after, as, stopsOnly)) { const left = had.get(k) ?? 0; if (left > 0) had.set(k, left - 1); else n += 1; }
  return n;
}

/**
 * 一個動作之後，那天整天的黃字與提示（日期下面那幾句，不掛在哪一站上的：今天沒排晚餐、今晚沒排夜間站、今天沒排早餐…）比動作前多出哪幾句：
 * [{ ruleId, msg, hint }]（照 after 的先後、同一句只列一次；整句比，連數字）。hint＝提示樣式的（「今天沒排早餐」），不是黃字。
 */
export function addedDayWarnings(before, after) {
  const day = (p) => (p?.warnings ?? []).filter((w) => !w.poiId && shown(w));
  const had = new Set(day(before).map((w) => w.msg));
  const out = [];
  for (const w of day(after)) if (!had.has(w.msg)) { had.add(w.msg); out.push({ ruleId: w.ruleId ?? null, msg: w.msg, hint: Boolean(w.hint) }); }
  return out;
}
