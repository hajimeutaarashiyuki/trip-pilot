// 他只動了某一天，別天的行程有沒有跟著變（11-12 畫面審查）：純函式（可測，不碰 DOM）；寫回 state 在 app.js（接在復原列那一句後面）。
// 為什麼會變：規劃頁在沒釘住的日子按「不去了」「換一家」「讓引擎重排這天」、早餐的鍵，都是整趟重排——引擎自己插的站（恢復站、填站、順路站）是一天一天照日期挑的，
// 前面的日子用了哪幾家，後面的日子就不能再用；動了某一天，那天引擎挑的店會換，後面幾天能挑的店跟著不一樣。之前畫面一句話都沒有
// （待套用版七天包每一站各按一次「不去了」：50 次裡 17 次別天的站變了）。早餐另外由引擎沿用上一版（engine/breakfast.js keepBreakfasts），換一家清單也不列別天引擎排的站（ui/meals.js），
// 剩下的（50 次裡 15 次、都是引擎排的站換一家）在這裡講出來，他不要就按「復原」。釘住順序的日子不會動到別天（engine/trip.js lateIds）。
import { TEXT } from './text.js';
import { dateLabel } from './dom.js';
import { shortName } from './corridor.js';
import { addedDayWarnings, addedWarnings } from '../engine/warn-lines.js';

// 黃字與提示怎麼數（「這天多 N 句提醒」、累積型只寫一次）11-29 搬到 engine/warn-lines.js：挪店補站挑候選與這裡數的是同一套。這裡照舊匯出，畫面與測試的匯入不用改
export { CUMULATIVE_RULES, addedWarnings } from '../engine/warn-lines.js';

/**
 * 一個動作前後，動到的那幾天（dates）以外哪幾天的行程變了。before／after 是 state.plans 那種 { [date]: { plan } }。
 * 回 [{ date, dropped, revived, breakfast, gone, came, reordered, warned, more }]（照日期由前到後；沒變的日子不在裡面）——
 * - dropped：動作後才落到排不進清單的勾選站（POI 陣列）；revived：動作前排不進、現在排進來的勾選站。
 * - breakfast：那天的早餐換了店 { from, to }（POI 或 null；from 是原本那一家而且已經不在序列裡、to 是新排進來的那一家）；早餐沒動是 null。
 * - gone／came：其餘少掉的與多出來的站（引擎排的恢復站、填站、順路站；POI 陣列）。
 * - reordered：兩版都有的那幾站，先後變了（那天重新搜尋過：引擎排的站換了，他勾的站的順序可能跟著換——待套用版公務包 133 個動作裡有 8 個）。
 * 只有時刻不一樣（站與先後都相同）不算。
 * moved（選填；11-24）＝{ date, poiId }：換一家把別天的一家店挪過來時，它原本那一天與那家店的 id——那家店自己不見了由復原列前半句講（app.js swapStop），這裡不重複算進 gone；
 * 那一天另外多一樣 warned：比動作前多出來的整天黃字與提示（日期下面那幾句，沒有 poiId 的：今天沒排晚餐、今晚沒排夜間站、今天沒排早餐…；只有這一天看，別天照舊不比黃字）。
 * 11-24 傍晚起那一天不整天重排（照畫面釘住、原順序少掉那一家；engine/choices.js swapInPlace）：會進這份清單的只剩那天多出來的提示（warned）與因為空出位置排進來的站（revived）。
 * 11-29 起那個位置引擎會補一家（原話 #206；moved.fillId＝補上的那一家的 id，沒補就不給）：補上的那一家由復原列前半句的括號講（「那天補上 X」），這裡不重複算——
 * 不進 revived（他的勾選）、不進 came（引擎排的站）、它成了那天的早餐也不講「早餐換成」。
 * 那一天再多一樣 more（主控 11-29 裁決 D-8）：掛在站上的黃字比動作前多了幾句（engine/warn-lines.js addedWarnings 只數站上的——跟這天的「這天多 N 句提醒」同一套算法：
 * 補上的那一家當成被挪走的那一站比，同一條黃字只是換了店名不算；等開門寫在移動那一行、累積型一天只算一次）。整天的那幾句在 warned 逐句講，不算進這個數字。
 * 補上的那一家常常自己帶黃字（走回頭路、兩個坐下來的站連著），那個位置空著時前後兩站接在一起也會多——之前復原列對那一天站上多的黃字一個字都沒提
 * （對抗審查在七天包補上的 41 筆裡量到 12 筆那天站卡上的黃字變多）。moved.how 是 'dropped'（它在那天只是勾了沒排進、畫面上沒有站要動）不數。
 */
export function otherDayChanges({ before = {}, after = {}, dates = [], moved = null } = {}) {
  const skip = new Set((dates ?? []).filter(Boolean));
  const out = [];
  for (const date of Object.keys(after ?? {}).sort()) {
    if (skip.has(date)) continue;
    const a = before?.[date]?.plan; const b = after?.[date]?.plan;
    if (!a?.sequence || !b?.sequence) continue;
    const away = moved?.date === date ? moved.poiId : null;
    const filled = moved?.date === date ? moved.fillId ?? null : null;
    const idsA = a.sequence.map((s) => s.poi.id); const idsB = b.sequence.map((s) => s.poi.id);
    const inA = new Set(idsA); const inB = new Set(idsB);
    const wasDropped = new Set((a.dropped ?? []).map((x) => x.poi.id));
    const dropped = (b.dropped ?? []).filter((x) => !wasDropped.has(x.poi.id)).map((x) => x.poi);
    const fromId = a.meals?.breakfast ?? null; const toId = b.meals?.breakfast ?? null;
    const to = toId && toId !== fromId && toId !== filled && !inA.has(toId) ? b.sequence.find((s) => s.poi.id === toId)?.poi ?? null : null;
    // 被挪走的那一家剛好是那天的早餐：有新的早餐才講「早餐換成 Y」；沒有就不重複講它沒排了（前半句講過了）
    const from = fromId && fromId !== toId && !inB.has(fromId) && !(fromId === away && !to) ? a.sequence.find((s) => s.poi.id === fromId)?.poi ?? null : null;
    const lost = a.sequence.filter((s) => !inB.has(s.poi.id) && s.poi.id !== from?.id && s.poi.id !== away && !dropped.some((p) => p.id === s.poi.id));
    const added = b.sequence.filter((s) => !inA.has(s.poi.id) && s.poi.id !== to?.id && s.poi.id !== filled);
    const revived = added.filter((s) => !s.insertedBy).map((s) => s.poi);
    const came = added.filter((s) => s.insertedBy).map((s) => s.poi);
    const gone = lost.map((s) => s.poi);
    const reordered = idsA.filter((id) => inB.has(id)).join('\n') !== idsB.filter((id) => inA.has(id)).join('\n');
    const warned = away ? addedDayWarnings(a, b).map((w) => w.msg) : [];
    const more = away && moved.how !== 'dropped' ? addedWarnings(a, b, filled ? { [filled]: away } : {}, { stopsOnly: true }) : 0;
    if (!dropped.length && !revived.length && !from && !to && !gone.length && !came.length && !reordered && !warned.length && !more) continue;
    out.push({ date, dropped, revived, breakfast: from || to ? { from, to } : null, gone, came, reordered, warned, more });
  }
  return out;
}

/** 一天變了什麼，寫成一段：「8/15（六） 引擎排的 Room-9 換成 TRUE VINTAGE」「8/16（日） 早餐換成 そばの神田」「8/13（四） 火星の庭 排不進了」。店名用短的。 */
function dayText(c) {
  const L = TEXT.otherDays;
  const names = (list) => list.map((p) => shortName(p.name_zh ?? p.id)).join('、');
  const parts = [];
  if (c.dropped.length) parts.push(L.dropped(names(c.dropped)));
  if (c.revived.length) parts.push(L.revived(names(c.revived)));
  if (c.breakfast?.from && c.breakfast.to) parts.push(L.breakfastTo(names([c.breakfast.to])));
  else if (c.breakfast?.from) parts.push(L.breakfastGone(names([c.breakfast.from])));
  else if (c.breakfast?.to) parts.push(L.breakfastNew(names([c.breakfast.to])));
  if (c.gone.length === 1 && c.came.length === 1) parts.push(L.swapped(names(c.gone), names(c.came)));
  else {
    if (c.gone.length) parts.push(L.gone(names(c.gone)));
    if (c.came.length) parts.push(L.came(names(c.came)));
  }
  if (c.reordered) parts.push(parts.length ? L.reorderedToo : L.reordered);
  if (c.warned?.length) parts.push(c.warned.join('、'));   // 那幾句黃字與提示照原文寫（「今天沒排早餐」）
  if (c.more > 0) parts.push(L.warnedMore(c.more));   // 站上多的黃字只寫句數，排在那天那一段最後（裁決 D-8）
  return L.day(dateLabel(c.date), parts.join('、'));
}

/**
 * 那一句（接在復原列後面）：「別天跟著變了：8/15（六） 引擎排的 Room-9 換成 TRUE VINTAGE；8/18（二） 少了引擎排的 ふじや千舟」。
 * 最多細講 max 天（預設 2；復原列貼在手機頂端，寫太長會佔掉畫面），其餘的只點日期：「；另外 8/18（二） 也變了」。沒有變回空字串。
 * originDate（選填；11-24 傍晚主控定）＝換一家把一家店挪過來時它原本那一天：那一天的事前半句的括號已經點過日期，直接接「8/12（三） 今天沒排晚餐」「8/13（四） 火星之庭 排進來了」，
 * 不掛「別天跟著變了：」；其餘的日子（照理不會有）照舊掛那個開頭、排在後面。
 */
export function otherDaysText(changes = [], max = 2, originDate = null) {
  if (!changes?.length) return '';
  const L = TEXT.otherDays;
  const own = changes.filter((c) => c.date === originDate).map(dayText);
  const others = originDate ? changes.filter((c) => c.date !== originDate) : changes;
  if (!others.length) return own.join('；');
  const rest = others.slice(max).map((c) => dateLabel(c.date));
  return [...own, L.lead([...others.slice(0, max).map(dayText), ...(rest.length ? [L.more(rest.join('、'))] : [])].join('；'))].join('；');
}

