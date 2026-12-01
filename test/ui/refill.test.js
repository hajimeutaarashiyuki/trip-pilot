// 挪店之後原本那天補站、換掉過的店在清單上（11-29；原話 #206「這很嚴重要先修」、#208「換掉的店 不會自動捕進來 但換一家的選項還是要有這間店」），從鍵按到畫面：
// 把 app.js 的 state 載入小世界、畫進假 DOM、找到鍵來按，再看旅程檔、排出來的序列、復原列、清單上每一列與站卡上的字。引擎那一層在 test/engine/refill.test.js。
// 小世界見 _world.js（THU 的順序釘死；FRI／SAT／SUN 引擎各排一家早餐，三家早餐店都用掉了）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './_dom.js';
import { loadWorld, makeTrip, idsOf, stateOf, pois as WORLD_POIS, THU, FRI, SAT, SUN, A, C, D, E, F, G, Z, lunch, dinner, bar, izakaya, dinner2, cafe, noodle, stand, bakery, ORDER1 } from './_world.js';
import { TEXT } from '../../src/ui/text.js';
import { swapListOf, swapWillOf } from '../../src/ui/meals.js';
import { otherDayChanges, otherDaysText } from '../../src/ui/other-days.js';
import { swapInPlace } from '../../src/engine/choices.js';

const dom = installDom();   // 要在 app.js 載入之前：它一載入就讀 localStorage
const app = await import('../../src/ui/app.js');
const { state } = app;
const EDITS_KEY = 'trip-pilot:trip-edits';

async function settle() {
  for (let i = 0; i < 400 && state.busy; i += 1) await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(state.busy, false, '動作沒有跑完');
}
function load(trip = makeTrip(), extra = []) {
  dom.storage.clear();
  loadWorld(state, trip);
  for (const p of extra) { state.pois[p.id] = p; state.pool.push({ poi: p }); }
  app.replanAll();
}
const plan = (date) => state.plans[date].plan;
const tripDay = (date) => state.trip.days.find((d) => d.date === date);
const dayNode = (date) => dom.root.querySelectorAll('section.day').find((n) => n.dataset.date === date) ?? assert.fail(`畫面上沒有 ${date}`);
const cardOf = (date, name) => dayNode(date).querySelectorAll('article.card').find((c) => c.querySelector('h3')?.textContent === name) ?? assert.fail(`${date} 沒有「${name}」的站卡`);
const labels = (node) => dom.findAll((n) => n.tag === 'button' || n.tag === 'a', node).map((n) => n.textContent);
const cardKeys = (card) => labels(card.children.find((c) => typeof c !== 'string' && c.className === 'actions'));
const press = (label, node = dom.root) => { const b = dom.buttons(label, node)[0] ?? assert.fail(`找不到鍵「${label}」：${labels(node).join('｜')}`); b.click(); };
const undoBar = () => dom.root.querySelectorAll('.undo-bar').filter((n) => !n.classList.contains('notice')).map((n) => n.children[0].textContent);
const stored = () => JSON.parse(dom.storage.get(EDITS_KEY) ?? 'null');
/** 展開某一張站卡的換一家清單，回每一列（鍵）。 */
const openList = (date, name) => { const card = cardOf(date, name); if (!card.querySelector('.swap-list')) press('換一家', card); return card.querySelector('.swap-list').querySelectorAll('.alt'); };
const rowOf = (rows, name) => rows.find((b) => b.querySelector('strong').textContent === name) ?? assert.fail(`清單上沒有「${name}」：${rows.map((b) => b.querySelector('strong').textContent).join('、')}`);
const timesOf = (date) => plan(date).sequence.map((s) => [s.poi.id, s.insertedBy ?? null, s.startMin, s.endMin]);
const pinNote = (date) => dayNode(date).querySelectorAll('.day-note').map((n) => n.textContent).filter((t) => t.includes('照你調過的順序'));
const street = (id, over = {}) => ({ ...Z, id, name_zh: id, highlight: `${id}的簡介`, ...over });

test('挪別天他勾的站：清單上那一列先講「選了：8/14（五）那一站改成 街區Z」；選了之後那天那一站換成補的那一家（一筆勾選、帶來由）、其餘不變、照舊釘住，別天逐站逐時刻不變；復原列「（從 … 挪過來，那天補上 街區Z）」；補上的那一家卡上多一句、鍵跟一般的站一樣；存進本機；復原兩天都回去', async () => {
  load();
  const friBefore = idsOf(plan(FRI)); const others = [SAT, SUN].map(timesOf);
  assert.ok(friBefore.includes(D.id) && !friBefore.includes(Z.id), friBefore.join('、'));
  const rows = openList(THU, C.name_zh);
  // 還沒排的街區Z 沒有那一行；FRI／SAT／SUN 的街區各有一行（各自問：選了之後它原本那天補誰）
  assert.equal(rowOf(rows, Z.name_zh).textContent, '街區Z（備用） · 多繞 5 分街區Z（備用）的簡介');
  assert.equal(rowOf(rows, D.name_zh).textContent, '街區D8/14（五）已排 · 多繞 5 分選了：8/14（五）那一站改成 街區Z街區D的簡介');
  assert.equal(rowOf(rows, F.name_zh).textContent, '街區F8/15（六）已排 · 多繞 5 分選了：8/15（六）那一站改成 街區Z街區F的簡介');
  assert.deepEqual(rowOf(rows, D.name_zh).children.filter((n) => n.textContent !== '').map((n) => n.className || n.tag), ['strong', 'cat', '#text', 'nb', 'intro', 'intro'], '「選了：…」那一行在簡介前面、跟簡介同一種小字');
  assert.deepEqual(rowOf(rows, D.name_zh).querySelectorAll('.intro').map((n) => n.textContent), ['選了：8/14（五）那一站改成 街區Z', '街區D的簡介']);
  rowOf(rows, D.name_zh).click(); await settle();
  assert.deepEqual(undoBar(), ['已把 8/13（四） 的 街區C 換成 街區D（從 8/14（五）挪過來，那天補上 街區Z）']);
  assert.deepEqual(idsOf(plan(THU)), ORDER1.map((id) => (id === C.id ? D.id : id)), 'THU：原位置換掉');
  assert.deepEqual(idsOf(plan(FRI)), friBefore.map((id) => (id === D.id ? Z.id : id)), 'FRI：那一站換成街區Z，其餘各站先後不變');
  assert.deepEqual([plan(FRI).pinned, pinNote(FRI)], [true, ['這天照你調過的順序排讓引擎重排這天']]);
  assert.deepEqual([SAT, SUN].map(timesOf), others, '這天與原本那天以外逐站、逐時刻不變');
  assert.deepEqual(tripDay(FRI).picks, [{ poiId: Z.id, priority: 'want', via: 'swap', refill: { from: D.id, to: THU } }, { poiId: E.id, priority: 'want' }]);
  assert.deepEqual(stored().days[FRI].picks, tripDay(FRI).picks, '補的那一筆跟著存進本機');
  // 站卡：補上的那一家多一句來由（店名用短的）、鍵跟一般的站一樣；挪過來的那一家沒有那一句
  const card = cardOf(FRI, Z.name_zh);
  assert.ok(card.querySelectorAll('p').some((n) => n.textContent === '補上的：原本排的 街區D 挪走了，不合意就按『換一家』'), dom.text(card));
  assert.deepEqual(cardKeys(card), ['換一家', '不去了', '地圖']);
  assert.ok(!dom.text(cardOf(THU, D.name_zh)).includes('補上的'));
  // 復原
  press('復原'); await settle();
  assert.deepEqual([idsOf(plan(THU)), idsOf(plan(FRI)), plan(FRI).pinned ?? false, tripDay(FRI).pinned, stored()], [ORDER1, friBefore, false, undefined, null], '復原：兩天回到原樣、補的那一筆不見、本機改動的鍵回到原樣');
  assert.ok(!dom.text().includes('補上的'));
});

test('點名都用短店名（括號裡的註記拿掉）：補上的卡那一句點名原本排的那一家、清單那一行與復原列的括號點名補上的那一家、復原列前半句點名挪過來的那一家', async () => {
  // FRI 勾一家店名帶註記的街區（取代街區D；街區D 從這個世界拿掉）；候選池裡還沒排的街區只剩街區Z（備用）（店名也帶註記）
  const noted = street('街區丁（河邊那一段）');
  const trip = makeTrip();
  trip.days.find((d) => d.date === FRI).picks = [{ poiId: noted.id, priority: 'want' }, { poiId: E.id, priority: 'want' }];
  dom.storage.clear();
  loadWorld(state, trip);
  // 放在候選池最前面：清單上別天已排的幾家多繞都一樣、照池子的先後列，一般的清單只列六家
  state.pois[noted.id] = noted; state.pool.unshift({ poi: noted });
  state.pool = state.pool.filter((c) => c.poi.id !== D.id);
  delete state.pois[D.id];
  app.replanAll();
  const row = rowOf(openList(THU, C.name_zh), noted.name_zh);
  assert.deepEqual(row.querySelectorAll('.intro').map((n) => n.textContent)[0], '選了：8/14（五）那一站改成 街區Z', '清單上那一列的店名是全名，「選了：…」那一行點名用短的');
  row.click(); await settle();
  assert.deepEqual(undoBar(), ['已把 8/13（四） 的 街區C 換成 街區丁（從 8/14（五）挪過來，那天補上 街區Z）']);
  const card = cardOf(FRI, Z.name_zh);
  assert.ok(card.querySelectorAll('p').some((n) => n.textContent === '補上的：原本排的 街區丁 挪走了，不合意就按『換一家』'), dom.text(card));
});

test('沒有店可補：清單上那一列講「選了：8/14（五）會少早餐」（是那天的某一餐）或「…那一站會空著」；選了之後那一站空著，復原列「（從 … 挪過來，那天那一站空著）」後面照舊接那天多出來的提示', async () => {
  load();
  // THU 的午餐清單：三家都是別天引擎排的早餐（三家早餐店都用掉了，沒有第四家可以補）
  const rows = openList(THU, lunch.name_zh);
  assert.equal(rows[0].textContent, '麵店8/14（五）已排 · 多繞 5 分選了：8/14（五）會少早餐麵店的簡介');
  rows[0].click(); await settle();
  assert.deepEqual(undoBar(), ['已把 8/13（四） 的 午餐店 換成 麵店（從 8/14（五）挪過來，那天那一站空著）；8/14（五） 今天沒排早餐']);
  assert.equal(plan(FRI).meals.breakfast, null);
  press('復原'); await settle();
  // 不是哪一餐、沒有同類的店：把候選池裡還沒排的街區Z 拿掉，再把 FRI 的街區D 挪到 THU
  state.pool = state.pool.filter((c) => c.poi.id !== Z.id);
  delete state.pois[Z.id];
  app.replanAll();
  const bare = openList(THU, C.name_zh);
  assert.equal(rowOf(bare, D.name_zh).textContent, '街區D8/14（五）已排 · 多繞 5 分選了：8/14（五）那一站會空著街區D的簡介');
  rowOf(bare, D.name_zh).click(); await settle();
  assert.deepEqual(undoBar(), ['已把 8/13（四） 的 街區C 換成 街區D（從 8/14（五）挪過來，那天那一站空著）']);
  assert.ok(!idsOf(plan(FRI)).includes(D.id) && !dom.text().includes('補上的'));
});

test('挪別天引擎排的站：補的那一家記成引擎排的站——卡上是引擎那一句後面接來由、只有「不去了」；復原列「…那天補上 X」；那天其餘各站不變', async () => {
  // FRI：只開早上的街區 → 12:00 才開的街區，中間等開門的空檔引擎填了一家咖啡廳；候選池另有一家咖啡廳沒排。THU 勾一家咖啡廳（把街區C 換掉）
  const everyDay = (open, close) => Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((k) => [k, [[open, close]]]));
  const early = street('只開早上的街區', { hours: everyDay('09:00', '11:00') }); const noon = street('中午才開的街區', { hours: everyDay('12:00', '23:00') });
  const fill1 = { ...cafe, id: '空檔咖啡廳', name_zh: '空檔咖啡廳', highlight: '空檔咖啡廳的簡介', curated: true, dwellMin: 70 };
  const fill2 = { ...cafe, id: '另一家咖啡廳', name_zh: '另一家咖啡廳', highlight: '另一家咖啡廳的簡介', curated: true, dwellMin: 70 };
  const mine = { ...cafe, id: '他勾的咖啡廳', name_zh: '他勾的咖啡廳', highlight: '他勾的咖啡廳的簡介', curated: true };
  const trip = makeTrip();
  trip.days.find((d) => d.date === FRI).picks = [early, noon].map((p) => ({ poiId: p.id, priority: 'want' }));
  const thu = trip.days.find((d) => d.date === THU);
  thu.picks = thu.picks.map((p) => (p.poiId === C.id ? { ...p, poiId: mine.id } : p));
  thu.pinned.sequence = thu.pinned.sequence.map((e) => (e.poiId === C.id ? { poiId: mine.id } : e));
  // 還沒排的街區Z 先拿掉：那段空檔只有兩家咖啡廳可填
  dom.storage.clear();
  loadWorld(state, trip);
  for (const p of [early, noon, fill1, fill2, mine]) { state.pois[p.id] = p; state.pool.push({ poi: p }); }
  state.pool = state.pool.filter((c) => c.poi.id !== Z.id);
  delete state.pois[Z.id];
  app.replanAll();
  const friBefore = idsOf(plan(FRI));
  const filler = plan(FRI).sequence.find((s) => s.insertedBy === 'engine' && s.priority === 'filler') ?? assert.fail(`FRI 的空檔引擎沒填站：${friBefore.join('、')}`);
  assert.ok([fill1.id, fill2.id].includes(filler.poi.id), `填空檔的是其中一家咖啡廳：${filler.poi.id}`);
  const spare = [fill1, fill2].find((p) => p.id !== filler.poi.id);
  assert.ok(![THU, FRI, SAT, SUN].some((d) => idsOf(plan(d)).includes(spare.id)), '另一家咖啡廳哪一天都還沒排');
  const rows = openList(THU, mine.name_zh);
  assert.equal(rowOf(rows, filler.poi.name_zh).textContent, `${filler.poi.name_zh}8/14（五）已排 · 多繞 5 分選了：8/14（五）那一站改成 ${spare.name_zh}${filler.poi.name_zh}的簡介`);
  rowOf(rows, filler.poi.name_zh).click(); await settle();
  assert.deepEqual(undoBar(), [`已把 8/13（四） 的 他勾的咖啡廳 換成 ${filler.poi.name_zh}（從 8/14（五）挪過來，那天補上 ${spare.name_zh}）`]);
  assert.deepEqual(idsOf(plan(FRI)), friBefore.map((id) => (id === filler.poi.id ? spare.id : id)));
  const stop = plan(FRI).sequence.find((s) => s.poi.id === spare.id);
  assert.deepEqual([stop.insertedBy, stop.priority], ['engine', 'filler']);
  const card = cardOf(FRI, spare.name_zh);
  assert.ok(card.querySelectorAll('p').some((n) => n.textContent === `引擎排進來填空檔的站，不要就按『不去了』；補上的：原本排的 ${filler.poi.name_zh} 挪走了`), dom.text(card));
  assert.deepEqual(cardKeys(card), ['不去了', '地圖']);
  assert.deepEqual(tripDay(FRI).picks.map((p) => p.poiId), [early.id, noon.id], '引擎排的站不進勾選');
  press('復原'); await settle();
  assert.deepEqual([idsOf(plan(FRI)), tripDay(FRI).pinned, stored()], [friBefore, undefined, null]);
});

test('換一家清單（swapListOf）：換掉過的店排在最前面、帶小標「之前換掉的」、不佔最多 6 家的名額；它不過「推薦什麼」那道門也列（挖寶型）；已經排在別天的照帶日期小標的列', async () => {
  // 把 THU 的街區C 換成街區Z：街區C 是換掉過的店
  const extras = ['街區甲', '街區乙', '街區丙', '街區丁', '街區戊', '街區己', '街區庚'].map((id) => street(id));
  load(makeTrip(), extras);
  app.swapStop(THU, C.id, Z); await settle();
  assert.deepEqual(tripDay(THU).swapped.map((x) => [x.from, x.hold]), [[C.id, true]]);
  const stopOf = (date, id) => plan(date).sequence.find((s) => s.poi.id === id);
  const view = (list) => list.cands.map((c) => [c.poi.id, c.tag, Boolean(c.held)]);
  // 換進來的那一站自己的清單：街區C（之前換掉的）＋還沒排的六家；第七家沒排的與別天已排的排不上
  const back = swapListOf(state, THU, stopOf(THU, Z.id));
  assert.deepEqual(view(back), [[C.id, '之前換掉的', true], ...extras.slice(0, 6).map((p) => [p.id, null, false])]);
  assert.equal(back.hint, null, '沒有帶日期小標的店就沒有那一行說明');
  // 別天同類的站的清單（FRI 的街區D）也列得到它
  const other = swapListOf(state, FRI, stopOf(FRI, D.id));
  assert.deepEqual(view(other)[0], [C.id, '之前換掉的', true]);
  assert.equal(other.cands.length, 7);
  // 畫面：小標緊跟在店名後面
  const rows = openList(THU, Z.name_zh);
  assert.equal(rows[0].textContent, '街區C之前換掉的 · 多繞 5 分街區C的簡介');
  assert.equal(rows.length, 7);
  // 挖寶型的店被換掉之後照列（平常這種店清單不列）：他勾的挖寶咖啡廳換成別家，再看換進來那一站的清單
  const dig = { ...cafe, id: '挖寶咖啡廳', name_zh: '挖寶咖啡廳', highlight: '挖寶咖啡廳的簡介', curated: false };
  const plain = { ...cafe, id: '一般咖啡廳', name_zh: '一般咖啡廳', highlight: '一般咖啡廳的簡介', curated: true };
  const friCafe = { ...cafe, id: '別天的咖啡廳', name_zh: '別天的咖啡廳', highlight: '別天的咖啡廳的簡介', curated: true };   // FRI 他勾的另一家咖啡廳
  const trip = makeTrip();
  const thu = trip.days.find((d) => d.date === THU);
  thu.picks = thu.picks.map((p) => (p.poiId === C.id ? { ...p, poiId: dig.id } : p));
  thu.pinned.sequence = thu.pinned.sequence.map((e) => (e.poiId === C.id ? { poiId: dig.id } : e));
  trip.days.find((d) => d.date === FRI).picks.push({ poiId: friCafe.id, priority: 'want' });
  load(trip, [dig, plain, friCafe]);
  assert.ok(idsOf(plan(FRI)).includes(friCafe.id), `FRI 排了別天的咖啡廳：${idsOf(plan(FRI)).join('、')}`);
  assert.deepEqual(view(swapListOf(state, THU, stopOf(THU, dig.id))).map((r) => r[0]), [plain.id, friCafe.id], '換之前：清單不列挖寶型的（候選池裡另一家挖寶的咖啡廳沒列）');
  assert.deepEqual(view(swapListOf(state, FRI, stopOf(FRI, friCafe.id))).map((r) => r[0]), [plain.id], '換之前：別天那一站的清單也不列挖寶型的（他勾在 THU 的那一家也一樣）');
  app.swapStop(THU, dig.id, plain); await settle();
  assert.deepEqual(view(swapListOf(state, THU, stopOf(THU, plain.id))), [[dig.id, '之前換掉的', true], [friCafe.id, '8/14（五）已排', false]]);
  // 別天同店型的站的清單也列得到它——那裡不是它原本的位置，靠的是換掉過的店不過「推薦什麼」那道門
  assert.deepEqual(view(swapListOf(state, FRI, stopOf(FRI, friCafe.id))), [[dig.id, '之前換掉的', true], [plain.id, '8/13（四）已排', false]]);
  // 換掉過的店後來排到別天了：照別天已排的列（帶日期小標、不是「之前換掉的」）
  load(makeTrip(), extras);
  app.swapStop(THU, C.id, Z); await settle();
  app.swapStop(FRI, D.id, C); await settle();
  const moved = swapListOf(state, THU, stopOf(THU, Z.id));
  assert.deepEqual(view(moved).find((r) => r[0] === C.id) ?? null, null, '六家還沒排的已經滿了，別天已排的街區C 排不上');
  assert.deepEqual(view(moved)[0], [D.id, '之前換掉的', true], '剛在 FRI 被換掉的街區D 是換掉過的店');
  assert.deepEqual(tripDay(THU).swapped.map((x) => [x.from, x.hold ?? false]), [[C.id, false]], '街區C 選進 FRI 之後不再是換掉的店');
});

test('補站不拿換掉過的店：先把晚餐店換成晚餐二店（晚餐店變成換掉過的店），再把別天的晚餐挪過來——那天空出來的位置補的是晚餐四店，不是晚餐店、也不是剛被換掉的晚餐二店；補上的那一站的清單列得到那兩家', async () => {
  // FRI 多勾一家晚餐三店；候選池多一家沒排的晚餐四店（四家晚餐店營業時間相同；居酒屋早半小時開門，先拿掉——換成它那一站會提早，17:30 才開的店就不算「那個時段有開」）
  const dinner3 = { ...dinner2, id: '晚餐三店', name_zh: '晚餐三店', highlight: '晚餐三店的簡介' };
  const dinner4 = { ...dinner2, id: '晚餐四店', name_zh: '晚餐四店', highlight: '晚餐四店的簡介' };
  const trip = makeTrip();
  trip.days.find((d) => d.date === FRI).picks.push({ poiId: dinner3.id, priority: 'want' });
  dom.storage.clear();
  loadWorld(state, trip);
  for (const p of [dinner3, dinner4]) { state.pois[p.id] = p; state.pool.push({ poi: p }); }
  state.pool = state.pool.filter((c) => c.poi.id !== izakaya.id);
  delete state.pois[izakaya.id];
  app.replanAll();
  assert.equal(plan(FRI).meals.dinner, dinner3.id);
  app.swapStop(THU, dinner.id, dinner2); await settle();
  const names = (rows) => rows.map((b) => [b.querySelector('strong').textContent, b.querySelector('.cat')?.textContent ?? null]);
  const rows = openList(THU, dinner2.name_zh);
  assert.deepEqual(names(rows), [[dinner.name_zh, '之前換掉的'], [dinner4.name_zh, null], [dinner3.name_zh, '8/14（五）已排']]);
  assert.ok(rowOf(rows, dinner3.name_zh).textContent.includes('選了：8/14（五）那一站改成 晚餐四店'), rowOf(rows, dinner3.name_zh).textContent);
  rowOf(rows, dinner3.name_zh).click(); await settle();
  assert.ok(undoBar()[0].startsWith('已把 8/13（四） 的 晚餐二店 換成 晚餐三店（從 8/14（五）挪過來，那天補上 晚餐四店）'), undoBar()[0]);
  assert.equal(plan(FRI).meals.dinner, dinner4.id);
  // 補上的那一站的清單：換掉過的兩家都列得到，排在最前面
  assert.deepEqual(names(openList(FRI, dinner4.name_zh)), [[dinner.name_zh, '之前換掉的'], [dinner2.name_zh, '之前換掉的'], [dinner3.name_zh, '8/13（四）已排']]);
});

test('換回來一定列得到（推導自原話 #208）：晚餐店換成早半小時開門的居酒屋，那一站提早到 17:00——17:30 才開的店那一刻都不算有開，清單上只有原本排在這裡的晚餐店（之前這份清單是空的）；選了回到原本那一版', async () => {
  load();
  const before = timesOf(THU);
  app.swapStop(THU, dinner.id, izakaya); await settle();
  assert.notDeepEqual(timesOf(THU), before);
  const rows = openList(THU, izakaya.name_zh);
  assert.deepEqual(rows.map((b) => [b.querySelector('strong').textContent, b.querySelector('.cat')?.textContent ?? null]), [[dinner.name_zh, '之前換掉的']], '晚餐二店 17:30 才開、不列；晚餐店照列');
  rows[0].click(); await settle();
  assert.ok(undoBar()[0].startsWith('已把 8/13（四） 的 居酒屋 換成 晚餐店'), undoBar()[0]);
  assert.deepEqual(timesOf(THU), before, '換回去之後逐站逐時刻跟一開始相同');
  // 晚餐店不再是換掉的店、居酒屋是：晚餐店那一站的清單上居酒屋排最前面
  assert.deepEqual(openList(THU, dinner.name_zh).map((b) => [b.querySelector('strong').textContent, b.querySelector('.cat')?.textContent ?? null])[0], [izakaya.name_zh, '之前換掉的']);
});

test('換成當天勾了沒排進的那一家、再從「之前換掉的」換回來（裁決 D-6）：那天逐站逐時刻回到一開始、勾選逐筆相同（各自的停留都在），換進來過的那一家回到「今天排不進」；復原列照實講它排不進了（裁決 E-3：用「不去了」那半句「；X 排不進了」），不把它講成被擠掉', async () => {
  // SAT 勾三家咖啡廳（同類一天最多 2 家）：有一家排不進。每一筆勾選各帶自己的停留（正本的旅程檔就是這樣）。帶 item：引擎不會自己把它們插進別天
  const mkCafe = (id) => ({ ...cafe, id, name_zh: id, highlight: `${id}的簡介`, curated: true, item: '咖啡豆' });
  const cafes = ['咖啡一', '咖啡二', '咖啡三'].map(mkCafe);
  const trip = makeTrip();
  trip.days.find((d) => d.date === SAT).picks = [{ poiId: F.id, priority: 'want' }, { poiId: G.id, priority: 'want' }, ...cafes.map((p, i) => ({ poiId: p.id, priority: 'want', dwellMin: [75, 50, 45][i] }))];
  load(trip, cafes);
  assert.equal(plan(SAT).dropped.length, 1, `SAT 排不進的：${plan(SAT).dropped.map((x) => x.poi.id).join('、')}`);
  const out = plan(SAT).dropped[0].poi.id;
  const a = cafes.find((p) => p.id !== out && idsOf(plan(SAT)).includes(p.id));
  const before = timesOf(SAT); const picksBefore = JSON.parse(JSON.stringify(tripDay(SAT).picks));
  // 換過去：排進去的那一家換成當天排不進的那一家
  rowOf(openList(SAT, a.name_zh), out).click(); await settle();
  assert.deepEqual([idsOf(plan(SAT)), plan(SAT).dropped], [before.map(([id]) => (id === a.id ? out : id)), []]);
  assert.notDeepEqual(timesOf(SAT), before, '兩家的停留不同，換過去之後時刻變了');
  // 換回來：清單最前面是被換掉的那一家，帶「之前換掉的」
  const rows = openList(SAT, out);
  assert.deepEqual([rows[0].querySelector('strong').textContent, rows[0].querySelector('.cat')?.textContent ?? null], [a.name_zh, '之前換掉的']);
  rows[0].click(); await settle();
  // 11-29 裁決 E-3：換進來過的那一家回到今天排不進，復原列要講——跟「不去了」讓同一天別的站掉進排不進時同一種講法（「；X 排不進了」），不寫成「擠掉了…」（沒有誰擠它）
  assert.deepEqual(undoBar(), [`已把 8/15（六） 的 ${out} 換成 ${a.name_zh}；${out} 排不進了`]);
  assert.deepEqual(timesOf(SAT), before, '逐站逐時刻回到一開始（被換回來的那一家照它自己的停留）');
  assert.deepEqual(plan(SAT).dropped.map((x) => x.poi.id), [out], '換進來過的那一家回到今天排不進');
  assert.deepEqual(tripDay(SAT).picks, picksBefore, '勾選逐筆、逐欄位、連先後都跟一開始相同');
  assert.ok(dayNode(SAT).querySelectorAll('details').some((n) => dom.text(n).includes(out)), '「今天排不進」那一塊列得到它');
  // 它還是那天的勾選、不是換掉過的店：那一站的清單上它照舊列得到，選了一樣是這一站換成它
  rowOf(openList(SAT, a.name_zh), out).click(); await settle();
  assert.deepEqual([idsOf(plan(SAT)), plan(SAT).dropped], [before.map(([id]) => (id === a.id ? out : id)), []]);
});

test('清單那一行的顏色跟後果一致（裁決 D-2／B-1），從鍵按到畫面：被挪走的是那天唯一的夜間站、補上的只當晚餐——那一行接「，那天會少夜間站」、多一個樣式名（黃字的顏色）；補上去沒有代價的那一列照舊；選了之後復原列接著講那天多的那一句', async () => {
  // SUN：他勾的大居酒屋（能當晚餐、一坐三個多小時，待進夜間時段）是那天的晚餐也是唯一的夜間站。SAT：他勾了一家晚餐三店。
  // 哪一天都沒排、能當晚餐的只有晚餐二店與居酒屋（都只待 60 分，補在 17:00 那個位置 20:00 前就吃完）。
  // 用 SUN 不用 FRI：這個小世界 SAT、SUN 是早起日，它們的前一晚（FRI、SAT）本來就不排夜間站，那兩天少了夜間站不會多出那一句
  const bigIzakaya = { ...izakaya, id: '大居酒屋', name_zh: '大居酒屋', highlight: '大居酒屋的簡介', guide: undefined, dwellMin: 200 };
  const dinner3 = { ...dinner2, id: '晚餐三店', name_zh: '晚餐三店', highlight: '晚餐三店的簡介' };
  const trip = makeTrip();
  trip.days.find((d) => d.date === SUN).picks.push({ poiId: bigIzakaya.id, priority: 'want' });
  trip.days.find((d) => d.date === SAT).picks.push({ poiId: dinner3.id, priority: 'want' });
  load(trip, [bigIzakaya, dinner3]);
  const sunStop = plan(SUN).sequence.find((s) => s.poi.id === bigIzakaya.id) ?? assert.fail(`SUN 沒排進大居酒屋：${idsOf(plan(SUN)).join('、')}`);
  assert.ok(sunStop.endMin > 20 * 60 && plan(SUN).meals.dinner === bigIzakaya.id, `大居酒屋是 SUN 的晚餐、也待進夜間時段：${sunStop.startMin}–${sunStop.endMin}`);
  assert.ok(!plan(SUN).warnings.some((w) => w.ruleId === 'night-slot'), '換之前 SUN 有夜間站');
  const rows = openList(SAT, dinner3.name_zh);
  // 大居酒屋〔8/16（日）已排〕：補得上（只當晚餐的店），但那天少了夜間站
  const costly = rowOf(rows, bigIzakaya.name_zh);
  const will = costly.querySelectorAll('.intro')[0];
  assert.match(will.textContent, /^選了：8\/16（日）那一站改成 (晚餐二店|居酒屋)，那天會少夜間站$/);
  assert.deepEqual([will.className, costly.querySelectorAll('.intro')[1].className], ['intro adds', 'intro'], '那一行多一個樣式名（黃字的顏色）；簡介照舊');
  // 晚餐店〔8/13（四）已排〕：THU 還有酒吧，補上去沒有代價——照舊、沒有那個樣式名
  const plain = rowOf(rows, dinner.name_zh).querySelectorAll('.intro')[0];
  assert.match(plain.textContent, /^選了：8\/13（四）那一站改成 (晚餐二店|居酒屋)$/);
  assert.equal(plain.className, 'intro');
  // 還沒排的店沒有那一行
  assert.ok(!rowOf(rows, dinner2.name_zh).textContent.includes('選了：'));
  costly.click(); await settle();
  const filled = tripDay(SUN).picks.find((p) => p.refill) ?? assert.fail('SUN 沒有補上的那一筆');
  assert.ok(will.textContent.includes(state.pois[filled.poiId].name_zh), '清單上講的那一家就是補上的那一家');
  assert.ok(plan(SUN).warnings.some((w) => w.ruleId === 'night-slot' && !w.poiId), 'SUN 多了「今晚沒排夜間站」');
  assert.ok(undoBar()[0].startsWith(`已把 8/15（六） 的 晚餐三店 換成 大居酒屋（從 8/16（日）挪過來，那天補上 ${state.pois[filled.poiId].name_zh}）；8/16（日） 今晚沒排夜間站`), undoBar()[0]);
});

test('復原列講它原本那天站上多出的黃字（裁決 D-8），從鍵按到畫面：咖啡廳與晚餐之間的街區被挪走、沒有店可補——那天兩個坐下來的站連在一起，復原列最後接「；8/14（五） 多 1 句提醒」；復原之後沒有那一句黃字', async () => {
  // FRI：街區D、他勾的咖啡廳、街區E、晚餐二店。候選池裡沒排的街區先拿掉（街區Z）：哪一家街區被挪走都沒有店可補
  const myCafe = { ...cafe, id: '他勾的咖啡廳', name_zh: '他勾的咖啡廳', highlight: '他勾的咖啡廳的簡介', curated: true };
  const trip = makeTrip();
  trip.days.find((d) => d.date === FRI).picks = [D, myCafe, E, dinner2].map((p) => ({ poiId: p.id, priority: 'want' }));
  dom.storage.clear();
  loadWorld(state, trip);
  state.pois[myCafe.id] = myCafe; state.pool.push({ poi: myCafe });
  state.pool = state.pool.filter((c) => c.poi.id !== Z.id);
  delete state.pois[Z.id];
  app.replanAll();
  // 找夾在兩個坐下來的站中間的那一家街區（引擎排的先後不寫死）
  const seq = plan(FRI).sequence;
  const sits = (s) => Boolean(s?.poi?.recovery);
  const between = seq.find((s, i) => [D.id, E.id].includes(s.poi.id) && sits(seq[i - 1]) && sits(seq[i + 1])) ?? assert.fail(`FRI 沒有夾在兩個坐下來的站中間的街區：${idsOf(plan(FRI)).join('、')}`);
  const stopWarns = (date) => plan(date).warnings.filter((w) => w.poiId && w.ruleId !== 'wait-at-door').map((w) => w.msg);
  const friBefore = stopWarns(FRI);
  const row = rowOf(openList(THU, C.name_zh), between.poi.name_zh);
  assert.ok(row.textContent.includes('選了：8/14（五）那一站會空著'), row.textContent);
  row.click(); await settle();
  const added = stopWarns(FRI).filter((m) => !friBefore.includes(m));
  assert.deepEqual(added.length, 1, `FRI 站上多一句黃字：${added.join('｜')}`);
  assert.match(added[0], /兩個坐下來的站連著/);
  assert.deepEqual(undoBar(), [`已把 8/13（四） 的 街區C 換成 ${between.poi.name_zh}（從 8/14（五）挪過來，那天那一站空著）；8/14（五） 多 1 句提醒`]);
  press('復原'); await settle();
  assert.deepEqual(stopWarns(FRI), friBefore, '復原之後 FRI 站上的黃字回到原樣');
});

test('otherDayChanges：補上的那一家不重複講（復原列前半句的括號講過了）——不算「排進來了」、不算「多了引擎排的」、不算「早餐換成」；那天別的變化照舊講', () => {
  const s = (id, extra = {}) => ({ poi: { id, name_zh: id }, ...extra });
  const before = { [FRI]: { plan: { sequence: [s('早餐甲', { insertedBy: 'engine', priority: 'breakfast' }), s('甲'), s('乙')], dropped: [{ poi: { id: '丁', name_zh: '丁' } }], meals: { breakfast: '早餐甲' }, warnings: [] } } };
  const afterOf = (sequence, meals = { breakfast: '早餐甲' }, warnings = []) => ({ [FRI]: { plan: { sequence, dropped: [], meals, warnings } } });
  // 他勾的乙挪走、補上丙（勾選）；原本排不進的丁也排進來了
  const pick = otherDayChanges({ before, after: afterOf([s('早餐甲', { insertedBy: 'engine', priority: 'breakfast' }), s('甲'), s('丙'), s('丁')]), dates: [THU], moved: { date: FRI, poiId: '乙', fillId: '丙' } });
  assert.deepEqual(pick.map((c) => [c.revived.map((p) => p.id), c.came, c.gone, c.breakfast]), [[['丁'], [], [], null]]);
  assert.equal(otherDaysText(pick, 2, FRI), '8/14（五） 丁 排進來了');
  // 引擎排的早餐挪走、補上早餐乙（引擎排的）：一句都不用講
  const bf = otherDayChanges({ before: { [FRI]: { plan: { ...before[FRI].plan, dropped: [] } } }, after: afterOf([s('早餐乙', { insertedBy: 'engine', priority: 'breakfast' }), s('甲'), s('乙')], { breakfast: '早餐乙' }), dates: [THU], moved: { date: FRI, poiId: '早餐甲', fillId: '早餐乙' } });
  assert.deepEqual(bf, []);
  // 沒有補（fillId 沒給）：照舊
  const none = otherDayChanges({ before: { [FRI]: { plan: { ...before[FRI].plan, dropped: [] } } }, after: afterOf([s('甲'), s('乙')], { breakfast: null }, [{ ruleId: 'breakfast-slot', msg: '今天沒排早餐' }]), dates: [THU], moved: { date: FRI, poiId: '早餐甲' } });
  assert.equal(otherDaysText(none, 2, FRI), '8/14（五） 今天沒排早餐');
});

test('畫面上的字：復原列的括號、清單上「選了：…」那一行、站卡上的來由、小標（ui/text.js）', () => {
  assert.equal(TEXT.swapMovedFrom('placed', '8/12（三）'), '（從 8/12（三）挪過來）');
  assert.equal(TEXT.swapMovedFrom('engine', '8/12（三）', '司'), '（從 8/12（三）挪過來，那天補上 司）');
  assert.equal(TEXT.swapMovedFrom('placed', '8/12（三）', null), '（從 8/12（三）挪過來，那天那一站空著）');
  assert.equal(TEXT.swapMovedFrom('dropped', '8/13（四）', null), '（原本勾在 8/13（四）、那天沒排進）');
  assert.equal(TEXT.swapWill.fill('8/12（三）', '司'), '選了：8/12（三）那一站改成 司');
  assert.equal(TEXT.swapWill.empty('8/12（三）'), '選了：8/12（三）那一站會空著');
  assert.equal(TEXT.swapWill.lose('8/12（三）', '晚餐'), '選了：8/12（三）會少晚餐');
  // 卡上那一句不寫它挪到哪一天（11-29 裁決 D-1）：那家店之後再被挪走、按「不去了」、換掉，寫了日期就變成假話
  assert.equal(TEXT.refilled('かけはし'), '補上的：原本排的 かけはし 挪走了，不合意就按『換一家』');
  assert.equal(TEXT.refilledEngine('かけはし'), '補上的：原本排的 かけはし 挪走了');
  assert.equal(TEXT.swapHeld, '之前換掉的');
  // 清單那一行後面接的半句（裁決 D-2）、復原列講它原本那天站上多幾句（裁決 D-8；跟「這天多 N 句提醒」同一個句型）
  assert.equal(TEXT.swapWill.night, '，那天會少夜間站');
  assert.equal(TEXT.otherDays.warnedMore(2), '多 2 句提醒');
  assert.deepEqual([TEXT.moreWarnings(2), TEXT.moreWarnings(1, '8/12（三）')], ['這天多 2 句提醒', '8/12（三） 多 1 句提醒']);
});

test('清單上「選了：…」那一行照實講、顏色跟著後果走（swapWillOf；11-29 裁決 D-2／B-1）：那天多了「今晚沒排夜間站」就接半句「，那天會少夜間站」；多出黃字等級的整天提醒才是黃字的顏色，提示樣式的（今天沒排早餐）不算', () => {
  const from = { date: FRI, how: 'placed', poiId: 'x' };
  const yellow = (ruleId, msg) => ({ ruleId, msg, hint: false });
  const night = yellow('night-slot', '今晚沒排夜間站');
  const will = (r) => swapWillOf({ ok: true, refills: [{ date: FRI, stopId: 'x', engine: false, meal: null, fill: null, kind: null, lost: null, dayWarned: [], stopWarned: 0, ...r }] }, from);
  const X = { id: 'x2', name_zh: '晚餐補（美食街二樓）本店' };   // 店名帶括號裡的註記：那一行點名用短店名
  // 補上了、那天沒有多出整天的提醒：照舊、灰色
  assert.deepEqual(will({ fill: X, kind: 'pick' }), { text: '選了：8/14（五）那一站改成 晚餐補 本店', warn: false });
  // 補上了，但那天少了夜間站（被挪走的是那天唯一的夜間站、補上的只當晚餐）：接半句、黃字的顏色
  assert.deepEqual(will({ fill: X, kind: 'pick', meal: 'dinner', dayWarned: [night] }), { text: '選了：8/14（五）那一站改成 晚餐補 本店，那天會少夜間站', warn: true });
  // 空著：不是哪一餐也不是夜間站＝灰色；是那天唯一的夜間站＝接半句、黃字的顏色
  assert.deepEqual(will({}), { text: '選了：8/14（五）那一站會空著', warn: false });
  assert.deepEqual(will({ dayWarned: [night] }), { text: '選了：8/14（五）那一站會空著，那天會少夜間站', warn: true });
  // 少一餐：晚餐、午餐那一句是黃字；早餐那一句是提示樣式（他本來就可能吃飯店）＝灰色
  assert.deepEqual(will({ meal: 'dinner', lost: 'dinner', dayWarned: [yellow('meal-slots', '今天沒排晚餐')] }), { text: '選了：8/14（五）會少晚餐', warn: true });
  assert.deepEqual(will({ meal: 'lunch', lost: 'lunch', dayWarned: [yellow('meal-slots', '今天沒排午餐')] }), { text: '選了：8/14（五）會少午餐', warn: true });
  assert.deepEqual(will({ meal: 'breakfast', lost: 'breakfast', dayWarned: [{ ruleId: 'breakfast-slot', msg: '今天沒排早餐', hint: true }] }), { text: '選了：8/14（五）會少早餐', warn: false });
  // 晚餐兼夜間站的那一站補不了：兩件事都講（推導：照實講）
  assert.deepEqual(will({ meal: 'dinner', lost: 'dinner', dayWarned: [yellow('meal-slots', '今天沒排晚餐'), night] }), { text: '選了：8/14（五）會少晚餐，那天會少夜間站', warn: true });
  // 那天不看那一餐（少了那一餐卻沒有多出黃字）：字照講、顏色跟著實際多出的黃字走；多的是別種整天的黃字也是黃字的顏色
  assert.deepEqual(will({ meal: 'dinner', lost: 'dinner' }), { text: '選了：8/14（五）會少晚餐', warn: false });
  assert.deepEqual(will({ fill: X, kind: 'pick', dayWarned: [yellow('late-departure', '今天 10:38 才出門')] }), { text: '選了：8/14（五）那一站改成 晚餐補 本店', warn: true });
  // 舊呼叫端沒給 dayWarned 的那一筆：照舊、灰色；那一天沒有位置要補（只是勾了沒排進）、沒給 from：不寫
  const bare = swapWillOf({ ok: true, refills: [{ date: FRI, fill: null, lost: null }] }, from);
  assert.deepEqual(bare, { text: '選了：8/14（五）那一站會空著', warn: false });
  assert.deepEqual([swapWillOf({ ok: true, refills: [] }, from), swapWillOf({ ok: true, refills: [{ date: SAT, fill: null, lost: null }] }, from), swapWillOf(null, from), swapWillOf({ ok: true, refills: [{ date: FRI }] }, null)], [null, null, null, null]);
});

test('swapInPlace 沒給 refill 時照舊不補（清單試排、舊呼叫端）；state 形狀的清單在還沒排的店裡不重複列換掉過的店', () => {
  const st = stateOf();
  const next = swapInPlace({ trip: st.trip, date: THU, fromPoiId: C.id, toPoi: D, plan: st.plans[THU].plan, pois: WORLD_POIS, baseline: { days: Object.values(st.plans) } });
  assert.deepEqual(next.days.find((d) => d.date === FRI).picks.map((p) => p.poiId), [E.id]);
  const held = { ...st, trip: { ...st.trip, days: st.trip.days.map((d) => (d.date === SAT ? { ...d, swapped: [{ from: Z.id, to: F.id, at: 'T', hold: true }] } : d)) } };
  const list = swapListOf(held, THU, st.plans[THU].plan.sequence.find((s) => s.poi.id === C.id));
  assert.deepEqual(list.cands.filter((c) => c.poi.id === Z.id).map((c) => [c.tag, c.held]), [['之前換掉的', true]]);
  assert.ok(A.id && bar.id && SUN && stand.id && bakery.id && noodle.id);
});
