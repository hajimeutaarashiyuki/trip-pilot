// 候選池：這城所有候選，標排進哪天；照店型分組。二選一沒選、別天也排不進的（trip.deferred 裡 unplaced、或順延到的那天又排不進）標「順延中」（T16）；
// 被「吃飯店早餐／改天去」拿掉的勾選站寫實情「8/15（六） 早餐在飯店吃，這天不去」「…不排早餐，改天去」（ui/meals.js breakfastSkipMark；之前寫「沒排進」）。
// 11-29（原話 #214「在候選那邊 依分類將清單折起來 不然看起來太亂了  以及有排進的點 跳到順序最前面 並日期順序排序」）：每一組折起來、展開之後排進行程的排最前面。
// 下面標「推導」的細節是主控定的（文件倉庫決策檔 2026-11-29-b4 的 L6），不是他的原話：
//   每一組一個原生的 details，預設全部收合；收合的那一列寫店型與幾家，後面接這一類排了幾家「已排 N」，一家都沒排就不接。
//   展開了哪幾組只記在記憶體（openGroups）：換頁再回來、在規劃頁改了東西回來都還開著，重新整理就回到全部收合。
//   換成另一趟旅程（旅程的 id 不同）全部收合，同一趟旅程收到新版的包照舊開著（預設，主控 11-29 的裁決 A-3）。
//   每一家都畫在頁面裡，收合時由瀏覽器藏起來，展開不用重畫。
//   每一家那一列的狀態整段一起換行、不從中間斷（推導，裁決 A-4；樣式 .keep 與量到的數字在 index.html）。
// 12-05：各組的先後照打包檔裡店型第一次出現的先後，只有新加的雜貨選物店與美術館、海生館、動物園挪到它們該接的那一組後面（groupOrder；推導）。
import { el, dateLabel } from './dom.js';
import { TEXT, CATEGORY } from './text.js';
import { deferredMark } from './choices.js';
import { breakfastSkipMark } from './meals.js';

/** 展開著的那幾組（店型鍵）。只在記憶體、不存。 */
const openGroups = new Set();
/** openGroups 記的是哪一趟旅程的（旅程的 id）：畫的時候發現換了一趟就清掉。 */
let openFor = null;

/**
 * 他自己勾、畫面上排著的站各排在哪幾天：Map<店的 id, [{ date, at }]>，每一家的幾筆照日期由早到晚；at＝那天行程裡的第幾站。
 * 引擎自己排進來的站（insertedBy）不算他排的：候選池只標他自己勾進哪天。同一家排在兩天就有兩筆（旅程檔兩天都勾了它）。
 */
export function plannedDays(plans) {
  const out = new Map();
  for (const date of Object.keys(plans ?? {}).sort()) {
    (plans[date]?.plan?.sequence ?? []).forEach((s, at) => {
      if (s.insertedBy) return;
      if (!out.has(s.poi.id)) out.set(s.poi.id, []);
      const days = out.get(s.poi.id);
      if (days[days.length - 1]?.date !== date) days.push({ date, at });
    });
  }
  return out;
}

/**
 * 一組裡的先後（原話 #214）：排進行程的在最前面，照日期由早到晚；其餘的（沒排進、順延中、早餐拿掉的）照原本的先後接在後面。
 * 推導：同一天的照那天行程的先後；同一家排在兩天的照最早那一天。planned＝plannedDays 的結果。回新的陣列。
 */
export function poolOrder(list, planned) {
  const first = (p) => planned.get(p.id)?.[0] ?? null;
  const on = list.filter((p) => first(p)).sort((a, b) => {
    const x = first(a); const y = first(b);
    return x.date === y.date ? x.at - y.at : (x.date < y.date ? -1 : 1);
  });
  return [...on, ...list.filter((p) => !first(p))];
}

/**
 * 12-05 加的店型那一組放在誰後面（推導，主控定的）：雜貨選物店接在古著店、唱片行那兩組後面（整套照古著店的那一類放在一起），
 * 美術館、海生館、動物園接在博物館後面（館所四類放在一起，先後照這裡）。值＝要接在哪幾組後面：取畫面上最後面的那一組；一組都沒有就留在原位。
 */
const GROUP_AFTER = { zakka: ['vintage', 'record'], artmuseum: ['museum'], aquarium: ['museum', 'artmuseum'], zoo: ['museum', 'artmuseum', 'aquarium'] };

/**
 * 各組的先後：照打包檔裡店型第一次出現的先後（原本的做法），只把 GROUP_AFTER 那幾類挪到它該接的那一組後面；其餘各組一組都不動。
 * cats＝店型鍵照第一次出現的先後；回新的陣列。
 */
export function groupOrder(cats) {
  let order = [...cats];
  for (const [cat, after] of Object.entries(GROUP_AFTER)) {
    if (!order.includes(cat)) continue;
    const rest = order.filter((c) => c !== cat);
    const at = Math.max(...after.map((c) => rest.indexOf(c)));
    if (at < 0) continue;
    rest.splice(at + 1, 0, cat);
    order = rest;
  }
  return order;
}

export function renderPool({ state }) {
  // 換成另一趟旅程：展開的記號全部清掉。記的是店型，兩趟旅程常有同一種店型（吃的、咖啡廳），不清的話換過去那幾組一進來就是開著的
  const tripId = state.trip?.id ?? null;
  if (tripId !== openFor) { openGroups.clear(); openFor = tripId; }
  const planned = plannedDays(state.plans);
  const groups = new Map();
  for (const c of state.pool) {
    const cat = c.poi.category;
    if (!groups.has(cat)) groups.set(cat, []);
    groups.get(cat).push(c.poi);
  }
  const nodes = [el('h1', { text: TEXT.poolTitle })];
  for (const cat of groupOrder([...groups.keys()])) {
    const list = groups.get(cat);
    const count = list.filter((p) => planned.has(p.id)).length;
    const box = el('details', { class: 'pool-group', open: openGroups.has(cat) }, [
      el('summary', {}, [
        el('h2', { text: `${CATEGORY[cat] ?? cat}（${list.length}）` }),
        count ? el('span', { class: 'muted small nb', text: `　${TEXT.plannedCount(count)}` }) : null,   // nb：標題很長、螢幕很窄的時候折的是標題，「已排 N」不從中間斷
      ]),
      el('ul', { class: 'plain' }, poolOrder(list, planned).map((p) => {
        const days = planned.get(p.id);
        const pending = days ? null : deferredMark(state.trip, p.id, state.plans) ?? breakfastSkipMark(state.trip, p.id);
        const status = days ? TEXT.plannedOn(days.map((d) => dateLabel(d.date)).join('、')) : pending ?? TEXT.notPlanned;
        // 狀態的字自己包成一塊（.keep）：這一行放不下就整塊換到下一行。店名與狀態中間的全形空白留在那一塊外面（換行時留在上一行尾）；整列的字不變
        return el('li', {}, [p.item ? el('span', { class: 'cat item', text: p.item }) : null, el('strong', { text: p.name_zh }), el('span', { class: 'muted small' }, ['　', el('span', { class: 'keep', text: status })])]);
      })),
    ]);
    // 用點的、用鍵盤展開或收合，瀏覽器都發 toggle：照它現在開著沒有記下來，下次畫（換頁回來、重排之後）照樣開著
    box.addEventListener('toggle', () => { if (box.open) openGroups.add(cat); else openGroups.delete(cat); });
    nodes.push(box);
  }
  return nodes;
}
