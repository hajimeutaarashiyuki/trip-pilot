// 挪店之後原本那天空出來的位置由引擎補一家（11-29；engine/choices.js swapOutcome、swapInPlace 的 refill）。
// 原話 #206「這很嚴重要先修」（先修是原話；怎麼補是主控的推導：當成對那一站按了換一家、引擎選第一家還沒排的）、
// #208「換掉的店 不會自動捕進來 但換一家的選項還是要有這間店」（補站不拿換掉過的店；選了它之後旅程檔上它不再是換掉的店）。
// 這裡驗引擎那一層：補哪一家（清單的先後、哪些店不拿、他勾了沒排進的先、不擋掉本來排得進來的勾選站）、記成什麼（勾選或引擎站，旅程檔分得出來）、
// 沒有店可補時空著、別天逐站逐時刻不變、補了之後交回引擎那一家還在。小世界：town 一區、所有站同座標、站間走 5 分（個別測試另給走路分鐘）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planTrip } from '../../src/engine/trip.js';
import { loadRules } from '../../src/rules/index.js';
import { BUILTIN } from '../../src/rules/builtin.js';
import rulesJson from '../../src/rules.json' with { type: 'json' };

const choices = await import('../../src/engine/choices.js');
const insert = await import('../../src/engine/insert.js');
const swap = await import('../../src/engine/swap.js');
const { swapInPlace, heldSwaps, pinnedSwapCheck } = choices;
const { pinnedOf, pinEntriesOf, applyInsert, insertTrial, unpinDay } = insert;

const rules = loadRules(BUILTIN, rulesJson.rules);
const settings = rulesJson.settings;
const COUNTRY = { mealSlots: { lunch: ['11:30', '13:30'], dinner: ['18:00', '20:30'] }, nightSlot: ['20:00', '24:00'], climate: { summerMonths: [] }, utcOffsetMin: 540 };
const JP = { ...COUNTRY, mealSlots: { breakfast: ['07:00', '10:00'], ...COUNTRY.mealSlots } };
const kb = { zones: { town: { environment: 'town', lat: 38.26, lng: 140.87 } } };
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const daily = (open, close) => Object.fromEntries(DAYS.map((k) => [k, [[open, close]]]));
const mk = (id, over = {}) => ({ id, name_zh: id, category: 'street', walkFactor: 1, recovery: false, cafeLike: false, climbMin: 0, zoneId: 'town', hours: daily('09:00', '23:00'), dwellMin: 60, daylightOnly: false, lat: 38.26, lng: 140.87, my: {}, ...over });
const cafe = (id, over = {}) => mk(id, { category: 'cafe', walkFactor: 0, recovery: true, cafeLike: true, meals: {}, ...over });
const eat = (id, over = {}) => mk(id, { category: 'food', walkFactor: 0, recovery: true, hours: daily('17:30', '22:00'), meals: { dinner: true }, ...over });
const home = { id: 'home', name_zh: '飯店', zoneId: 'town', lat: 38.26, lng: 140.87 };
/** 站間一律走 5 分；near 給了的那幾家，進出它的那一段走 near[id] 分（拿來讓清單上的先後不一樣）。 */
const legOf = (near = {}) => (a, b) => ({ walkMin: Math.min(near[a?.id] ?? 5, near[b?.id] ?? 5), rideMin: 0, climbMin: 0, mode: 'walk' });
/** 反過來：far 給了的那幾家，進出它的那一段走 far[id] 分（比 5 分遠）。 */
const legFar = (far = {}) => (a, b) => ({ walkMin: Math.max(far[a?.id] ?? 5, far[b?.id] ?? 5), rideMin: 0, climbMin: 0, mode: 'walk' });
const legFn = legOf();
const THU = '2026-08-13'; const FRI = '2026-08-14'; const SAT = '2026-08-15';
const AT = '2026-11-29T00:00:00.000Z';
const ids = (x) => (x.sequence ?? x).map((s) => s.poi.id);
const timed = (plan) => plan.sequence.map((s) => [s.poi.id, s.insertedBy ?? null, s.startMin, s.endMin]);
const tripOf = (days, over = {}) => ({ id: 't', party: 1, homeBases: [{ poi: home }], days: days.map((d) => ({ type: 'normal', ...d })), ...over });
const want = (...list) => list.map((id) => ({ poiId: id, priority: 'want' }));
const poisOf = (world) => Object.fromEntries(world.map((p) => [p.id, p]));
const dayOf = (trip, date) => trip.days.find((d) => d.date === date);
const argsOf = (pool, { leg = legFn, country = COUNTRY, visited = null } = {}) => ({ rules, settings, country, kb, legFn: leg, restPool: pool, ...(visited ? { options: { visited } } : {}) });
const run = (trip, world, args) => planTrip({ trip, pois: poisOf(world), ...args });
/** 這一站在那天的清單上選了 toPoi 會怎樣（試排＋補站）：swapOutcome 的結果。 */
const outcomeOf = ({ trip, world, args, date, from, to, before = run(trip, world, args), policy }) => ({
  before,
  out: choices.swapOutcome({ trip, date, fromPoiId: from.id, plan: before.days.find((d) => d.date === date).plan, pois: poisOf(world), planArgs: args, baseline: before, ...(policy ? { policy } : {}) })(to),
});
/** 真的選下去：照 swapOutcome 給的補站套進旅程檔、整趟重排。 */
const applyOf = ({ trip, world, args, date, from, to, before, out }) => {
  const next = swapInPlace({ trip, date, fromPoiId: from.id, toPoi: to, plan: before.days.find((d) => d.date === date).plan, pois: poisOf(world), at: AT, baseline: before, refill: out.refill });
  return { next, after: run(next, world, args) };
};

const A = mk('街區A'); const B = mk('街區B'); const C = mk('街區C');
const lunch = mk('午餐店', { category: 'food', walkFactor: 0, recovery: true, hours: daily('11:30', '14:30'), meals: { lunch: true } });
const dinA = eat('晚餐甲'); const dinS = eat('晚餐乙'); const din2 = eat('晚餐二'); const din3 = eat('晚餐三'); const din4 = eat('晚餐四'); const din5 = eat('晚餐五');
const THU_PICKS = [A.id, lunch.id, C.id, dinA.id];

test('挪別天他勾的晚餐：原本那天空出來的位置補一家——那一站的換一家清單上第一家哪一天都還沒排的店（照清單的先後，不是知識庫的先後），記成一筆勾選、旅程檔分得出來；那天其餘各站與先後不變、照舊釘住；第三天逐站逐時刻不變', () => {
  // 清單的先後：晚餐三（進出它的那一段走 4 分，多繞少）排在晚餐二（走 5 分）前面；知識庫裡晚餐二在前
  const world = [A, B, C, lunch, dinA, dinS, din2, din3, mk('街區D'), mk('街區E')];
  const args = argsOf(world, { leg: legOf({ [din3.id]: 4 }) });
  const trip = tripOf([{ date: THU, picks: want(...THU_PICKS) }, { date: FRI, picks: want(B.id, dinS.id) }, { date: SAT, picks: want('街區D', '街區E') }]);
  const { before, out } = outcomeOf({ trip, world, args, date: THU, from: dinA, to: dinS });
  assert.ok(ids(before.days[1].plan).includes(dinS.id) && before.days[1].plan.meals.dinner === dinS.id, `FRI 排了晚餐乙、它是那天的晚餐：${ids(before.days[1].plan).join('→')}`);
  assert.equal(out.ok, true);
  assert.deepEqual(out.refills.map((r) => [r.date, r.stopId, r.fill?.id ?? null, r.kind, r.meal, r.lost, r.engine]), [[FRI, dinS.id, din3.id, 'pick', 'dinner', null, false]]);
  assert.deepEqual(Object.keys(out.refill), [FRI]);
  const { next, after } = applyOf({ trip, world, args, date: THU, from: dinA, to: dinS, before, out });
  const fri = dayOf(next, FRI);
  assert.deepEqual(fri.picks, [{ poiId: B.id, priority: 'want' }, { poiId: din3.id, priority: 'want', via: 'swap', refill: { from: dinS.id, to: THU } }], '補的那一家是一筆勾選，在被挪走那一筆的位置；帶 refill 記號（引擎補的、原本這裡是誰、挪到哪一天）');
  assert.deepEqual(fri.pinned.sequence.map((e) => e.poiId), ids(before.days[1].plan).map((id) => (id === dinS.id ? din3.id : id)), '那天照畫面釘住：原順序、那一筆換成補的那一家');
  assert.deepEqual([fri.removed, fri.swapped], [undefined, undefined], '不是不去了、也不是換掉：不留紀錄');
  assert.deepEqual(dayOf(trip, FRI).picks, want(B.id, dinS.id), '不改傳入的');
  assert.equal(dayOf(next, SAT), dayOf(trip, SAT), '第三天的旅程檔原物件');
  assert.deepEqual(ids(after.days[0].plan), ids(before.days[0].plan).map((id) => (id === dinA.id ? dinS.id : id)), 'THU：原位置換掉');
  assert.deepEqual(ids(after.days[1].plan), ids(before.days[1].plan).map((id) => (id === dinS.id ? din3.id : id)), 'FRI：那一站換成補的那一家，其餘各站與先後不變');
  assert.deepEqual([after.days[1].plan.pinned, after.days[1].plan.meals.dinner, after.days[1].plan.dropped], [true, din3.id, []], 'FRI 照舊釘住、有晚餐、沒有站掉進排不進');
  assert.deepEqual(timed(after.days[2].plan), timed(before.days[2].plan), 'SAT 逐站逐時刻不變');
  assert.ok(!ids(after.days[0].plan).includes(din3.id) && !ids(after.days[2].plan).includes(din3.id), '補的那一家只在 FRI');
  // 補的那一家是後來才加進來的勾選：別天挑引擎插站的名單時「挑好才拿掉」（跟換進來的勾選同一種）
  assert.ok(insert.corridorPickIds(next).has(din3.id));
  // 交回引擎重排那天（engine/insert.js unpinDay）：補的那一家是勾選，還在
  const handed = run(unpinDay(next, FRI), world, args);
  assert.ok(!handed.days[1].plan.pinned && ids(handed.days[1].plan).includes(din3.id), `交回引擎之後補的那一家還在：${ids(handed.days[1].plan).join('→')}`);
});

test('補站不拿的店（原話 #208「換掉的店 不會自動捕進來」＋推導）：剛被換掉的那一家、這趟換掉過的店、別天已經排了或勾了的店、按過「不去了」的店、之前按過「我進去了」的店、同一處的另一筆——清單上排在前面也跳過', () => {
  const held = eat('換掉過的'); const gone = eat('不去了的'); const been = eat('進去過的'); const twin = eat('晚餐乙別館', { samePlace: dinS.id }); const heldTwin = eat('換掉過的別館', { samePlace: held.id });
  // 晚餐二在知識庫最後、進出它走 5 分；前面每一家都近（走 2 分）——照清單的先後它排最後，卻是唯一能補的
  const world = [A, B, C, lunch, dinA, dinS, held, heldTwin, gone, been, twin, din4, din2, mk('街區D'), eat('晚餐六')];
  const near = Object.fromEntries([dinA, held, heldTwin, gone, been, twin, din4].map((p) => [p.id, 2]));
  const args = argsOf(world, { leg: legOf(near), visited: { [been.id]: THU } });
  const trip = tripOf([
    { date: THU, picks: want(...THU_PICKS) },
    { date: FRI, picks: want(B.id, dinS.id) },
    { date: SAT, picks: want('街區D', din4.id, '晚餐六'), swapped: [{ from: held.id, to: '晚餐六', at: AT, hold: true }], removed: [{ poiId: gone.id, at: AT }] },
  ]);
  const { before, out } = outcomeOf({ trip, world, args, date: THU, from: dinA, to: dinS });
  assert.equal(out.ok, true);
  assert.deepEqual(out.refills.map((r) => [r.date, r.fill?.id ?? null]), [[FRI, din2.id]], '只剩晚餐二可以補');
  const { after } = applyOf({ trip, world, args, date: THU, from: dinA, to: dinS, before, out });
  assert.deepEqual(ids(after.days[1].plan), ids(before.days[1].plan).map((id) => (id === dinS.id ? din2.id : id)));
  // 拿掉晚餐二：沒有店可補——那個位置空著、那天少了晚餐（lost 講是哪一餐）
  const bare = world.filter((p) => p.id !== din2.id);
  const none = outcomeOf({ trip, world: bare, args: argsOf(bare, { leg: legOf(near), visited: { [been.id]: THU } }), date: THU, from: dinA, to: dinS });
  assert.deepEqual([none.out.ok, none.out.refill, none.out.refills.map((r) => [r.date, r.stopId, r.fill, r.kind, r.lost])], [true, null, [[FRI, dinS.id, null, null, 'dinner']]]);
});

test('沒有店可補：不是哪一餐的站空著（lost 是 null）、是那天某一餐的講是哪一餐；只是勾了沒排進的那一家沒有位置要補（refills 是空的）', () => {
  // FRI 勾三家咖啡廳（同類一天最多 2 家）：有一家排不進
  const c1 = cafe('咖啡一', { my: { rating: 5 } }); const c2 = cafe('咖啡二', { my: { rating: 5 } }); const c3 = cafe('咖啡三'); const cx = cafe('咖啡甲');
  const world = [A, B, dinA, dinS, c1, c2, c3, cx];
  const args = argsOf(world);
  const trip = tripOf([{ date: THU, picks: want(A.id, cx.id, dinA.id) }, { date: FRI, picks: want(B.id, c1.id, c2.id, c3.id, dinS.id) }]);
  const before = run(trip, world, args);
  assert.deepEqual(before.days[1].plan.dropped.map((x) => x.poi.id), [c3.id]);
  // 街區：世界裡沒有別的街區（只有 A、B 兩家，都勾了）——挪走 FRI 的街區B，那個位置空著
  const street = outcomeOf({ trip, world, args, date: THU, from: A, to: B, before });
  assert.deepEqual(street.out.refills.map((r) => [r.date, r.stopId, r.fill, r.lost]), [[FRI, B.id, null, null]]);
  // 晚餐：沒有別家能當晚餐——少晚餐
  const meal = outcomeOf({ trip, world, args, date: THU, from: dinA, to: dinS, before });
  assert.deepEqual(meal.out.refills.map((r) => [r.date, r.stopId, r.fill, r.lost]), [[FRI, dinS.id, null, 'dinner']]);
  // 勾了沒排進的咖啡三：畫面上沒有站要動
  const idle = outcomeOf({ trip, world, args, date: THU, from: cx, to: c3, before });
  assert.deepEqual([idle.out.ok, idle.out.refills, idle.out.refill], [true, [], null]);
});

test('他那天勾了沒排進的同類站先補（推導：他勾的先於引擎挑的）：挪走一家咖啡廳，空出來的位置給那天排不進的那一家——不是知識庫裡沒勾過的咖啡廳；那一筆勾選留著、多一個 refill 記號', () => {
  const c1 = cafe('咖啡一', { my: { rating: 5 } }); const c2 = cafe('咖啡二', { my: { rating: 5 } }); const c3 = cafe('咖啡三'); const cx = cafe('咖啡甲'); const fresh = cafe('沒勾過的咖啡');
  const world = [A, B, fresh, c1, c2, c3, cx];
  const args = argsOf(world, { leg: legOf({ [fresh.id]: 2 }) });   // 沒勾過的那一家在清單上排最前面（多繞最少）
  const trip = tripOf([{ date: THU, picks: want(A.id, cx.id) }, { date: FRI, picks: want(B.id, c1.id, c2.id, c3.id) }]);
  const { before, out } = outcomeOf({ trip, world, args, date: THU, from: cx, to: c1 });
  assert.deepEqual(before.days[1].plan.dropped.map((x) => x.poi.id), [c3.id]);
  assert.deepEqual(out.refills.map((r) => [r.fill?.id ?? null, r.kind]), [[c3.id, 'own']]);
  const { next, after } = applyOf({ trip, world, args, date: THU, from: cx, to: c1, before, out });
  assert.deepEqual(dayOf(next, FRI).picks, [{ poiId: B.id, priority: 'want' }, { poiId: c2.id, priority: 'want' }, { poiId: c3.id, priority: 'want', refill: { from: c1.id, to: THU, own: true } }], '咖啡一那筆拿掉；咖啡三自己那筆留著（不改成後來才加的勾選），記號帶 own（他自己的勾選；裁決 D-3）');
  assert.deepEqual(ids(after.days[1].plan), ids(before.days[1].plan).map((id) => (id === c1.id ? c3.id : id)), '咖啡三排在咖啡一原本的位置');
  assert.deepEqual(after.days[1].plan.dropped, [], '排不進清單清空了');
  // 對照（比做法用的開關）：不先看他勾的——補的是沒勾過的那一家，他勾的咖啡三照舊排不進（同類上限）
  const blind = outcomeOf({ trip, world, args, date: THU, from: cx, to: c1, before, policy: { ...choices.REFILL_POLICY, ownFirst: false, keepRevived: false } });
  assert.deepEqual(blind.out.refills.map((r) => [r.fill?.id ?? null, r.kind]), [[fresh.id, 'pick']]);
});

test('補的那一家不能擋掉本來排得進來的勾選站（推導）：那天有他勾了沒排進的站、少了被挪走的那一家就排得進來——補了會害它排不進的候選跳過，換下一家；都不行就不補', () => {
  // FRI：兩家各待 300 分的庭園排滿了，他勾的（可去的）街區排不進；挪走一家庭園它就排得進來。
  // 候選的庭園：待 300 分的那一家在清單上排前面（補了街區又排不進）、待 60 分的排後面（補了街區照樣排得進來）。
  // 兩家都離別的站走 9、10 分：換一家的清單列得到（多繞 ≤ 10），但引擎不會把它們當順路站自己排進哪一天（多繞要 ≤ 8）
  // 這一條原本用博物館當例子；12-08 起館所（有沒有意義都一樣）引擎補站一律不拿（test/engine/venue-pass-by.test.js），改用庭園——一樣沒有同類上限的店型；這一條驗的事沒變
  const hall = (id, dwellMin) => mk(id, { category: 'garden', walkFactor: 0, dwellMin });
  const m1 = hall('庭園一', 300); const m2 = hall('庭園二', 300);
  const big = hall('大庭園', 300); const small = hall('小庭園', 60); const mx = hall('庭園甲', 60);
  const U = mk('排不進的街區', { walkFactor: 0, dwellMin: 240 });
  const world = [A, big, small, m1, m2, mx, U];
  const far = legFar({ [big.id]: 9, [small.id]: 10 });
  const args = argsOf(world, { leg: far });
  const trip = tripOf([{ date: THU, picks: want(A.id, mx.id) }, { date: FRI, picks: [...want(m1.id, m2.id), { poiId: U.id, priority: 'maybe' }] }]);
  const { before, out } = outcomeOf({ trip, world, args, date: THU, from: mx, to: m1 });
  assert.deepEqual([ids(before.days[1].plan).sort(), before.days[1].plan.dropped.map((x) => x.poi.id)], [[m1.id, m2.id].sort(), [U.id]], 'FRI：兩家庭園排進去、街區排不進');
  assert.deepEqual(out.refills.map((r) => [r.fill?.id ?? null, r.kind]), [[small.id, 'pick']], '大庭園在清單前面，但補了它街區就排不進：跳過，補小庭園');
  const { after } = applyOf({ trip, world, args, date: THU, from: mx, to: m1, before, out });
  assert.ok(ids(after.days[1].plan).includes(small.id) && ids(after.days[1].plan).includes(U.id) && after.days[1].plan.dropped.length === 0, `FRI：小庭園補上、街區也排進來了：${ids(after.days[1].plan).join('→')}`);
  // 只剩大庭園可補：不補（位置空著），街區照舊排得進來
  const bare = world.filter((p) => p.id !== small.id);
  const none = outcomeOf({ trip, world: bare, args: argsOf(bare, { leg: far }), date: THU, from: mx, to: m1 });
  assert.deepEqual(none.out.refills.map((r) => r.fill), [null]);
  // 對照（比做法用的開關）：不管它——補大庭園，街區排不進
  const blind = outcomeOf({ trip, world, args, date: THU, from: mx, to: m1, before, policy: { ...choices.REFILL_POLICY, keepRevived: false } });
  assert.deepEqual(blind.out.refills.map((r) => r.fill?.id ?? null), [big.id]);
});

test('被挪走的是那天的某一餐：補的那一家要真的算那一餐（推導）——清單上排前面、也能當晚餐，補上去之後那天的晚餐卻算到別站的候選跳過，換下一家', () => {
  // FRI：街區B → 大晚餐店（待 120 分，是那天的晚餐）→ 串燒酒吧（也能當晚餐；排在後面、跟晚餐段重疊得少，所以晚餐算大晚餐店）。
  // 候選：立食小店在清單上最近，但只待 20 分——補上去之後串燒酒吧提早、跟晚餐段重疊得比它多，晚餐變成算串燒酒吧（補的那一家沒有接下那一餐）；
  // 晚餐六待 120 分，補上去就是那天的晚餐
  const big = eat('大晚餐店', { dwellMin: 120 });
  const pub = mk('串燒酒吧', { category: 'bar', walkFactor: 0, recovery: true, hours: daily('17:30', '24:00'), dwellMin: 90, meals: { dinner: '串燒吃得飽' } });
  const quick = eat('立食小店', { dwellMin: 20 }); const full = eat('晚餐六', { dwellMin: 120 });
  const world = [A, B, C, lunch, dinA, big, pub, quick, full];
  const args = argsOf(world, { leg: legOf({ [quick.id]: 2 }) });
  const trip = tripOf([{ date: THU, picks: want(...THU_PICKS) }, { date: FRI, picks: want(B.id, big.id, pub.id) }]);
  const { before, out } = outcomeOf({ trip, world, args, date: THU, from: dinA, to: big });
  assert.deepEqual([ids(before.days[1].plan), before.days[1].plan.meals.dinner], [[B.id, big.id, pub.id], big.id], 'FRI：大晚餐店排在串燒酒吧前面、是那天的晚餐');
  assert.deepEqual(swap.swapCandidates({ plan: before.days[1].plan, stopId: big.id, pool: world, legFn: args.legFn, date: FRI, settings, day: before.days[1].day }).map((c) => c.poi.id).filter((id) => [quick.id, full.id].includes(id)), [quick.id, full.id], '那一站的清單上立食小店排在晚餐六前面');
  assert.deepEqual(out.refills.map((r) => [r.fill?.id ?? null, r.kind, r.meal, r.lost]), [[full.id, 'pick', 'dinner', null]], '立食小店補上去不算那天的晚餐：跳過，補晚餐六');
  const { after } = applyOf({ trip, world, args, date: THU, from: dinA, to: big, before, out });
  assert.deepEqual([ids(after.days[1].plan), after.days[1].plan.meals.dinner], [[B.id, full.id, pub.id], full.id], 'FRI：晚餐六在原位置、是那天的晚餐');
});

// ---- 被挪走的是引擎排的站 ----
const fillWorld = () => {
  const first = mk('早的', { hours: daily('09:00', '11:00') }); const late = mk('晚開', { hours: daily('12:00', '23:00') });
  const first2 = mk('早的二', { hours: daily('09:00', '11:00') }); const late2 = mk('晚開二', { hours: daily('12:00', '23:00') });
  // 八家咖啡廳都能填那段空檔（一段只塞得下一家）；最後一家待得久（填掉的分鐘多、分數高）：它一進得了某一天挑的那六家，那天就會改排它
  const fills = ['咖啡廳一', '咖啡廳二', '咖啡廳三', '咖啡廳四', '咖啡廳五', '咖啡廳六', '咖啡廳七'].map((id) => cafe(id, { dwellMin: 70 }));
  const longer = cafe('咖啡廳八', { dwellMin: 100 });
  const cx = cafe('咖啡甲');
  const pool = [...fills, longer];
  const world = [A, cx, first, late, first2, late2, ...pool];
  const trip = tripOf([{ date: THU, picks: want(A.id, cx.id) }, { date: FRI, picks: want(first.id, late.id) }, { date: SAT, earlyDay: true, departHM: '09:00', picks: want(first2.id, late2.id) }]);
  return { first, late, first2, late2, fills, longer, cx, pool, world, trip };
};

test('挪別天引擎排的站：空出來的位置補一家同店型、過得了引擎插站那道門的店，記成引擎排的站（釘住的順序裡那一筆帶 refill 記號、停留不比原本那一站久）；被挪走的那一筆照舊記著不排；後面的日子挑插站的名單不變（逐站逐時刻相同）', () => {
  const { first, late, fills, longer, cx, pool, world, trip } = fillWorld();
  const args = argsOf(pool);
  const { before, out } = outcomeOf({ trip, world, args, date: THU, from: cx, to: fills[0] });
  assert.deepEqual([ids(before.days[1].plan), ids(before.days[2].plan)[1]], [[first.id, fills[0].id, late.id], fills[1].id], '換之前：FRI 的空檔填咖啡廳一、SAT 填咖啡廳二');
  const was = before.days[1].plan.sequence[1];
  assert.deepEqual(out.refills.map((r) => [r.date, r.stopId, r.fill?.id ?? null, r.kind, r.engine]), [[FRI, fills[0].id, fills[2].id, 'engine', true]], '咖啡廳二是 SAT 的站、不拿；補咖啡廳三');
  const { next, after } = applyOf({ trip, world, args, date: THU, from: cx, to: fills[0], before, out });
  const fri = dayOf(next, FRI);
  assert.deepEqual(fri.picks, want(first.id, late.id), '引擎排的站不在勾選裡：勾選不動');
  assert.deepEqual(fri.pinned.sequence.map((e) => [e.poiId, e.insertedBy ?? null, e.off ?? false]), [[first.id, null, false], [fills[2].id, 'engine', false], [fills[0].id, 'engine', true], [late.id, null, false]], '補的那一筆在原位置；被挪走的那一筆記著但不排');
  const entry = fri.pinned.sequence[1];
  assert.deepEqual([entry.priority, entry.refill], [was.priority, { from: fills[0].id, to: THU }]);
  assert.ok(entry.dwellMin <= was.dwellMin, `停留不比原本那一站久：${entry.dwellMin} ≤ ${was.dwellMin}`);
  assert.deepEqual(pinnedOf(fri).sequence[1].refill, { from: fills[0].id, to: THU }, 'pinnedOf 讀得回那個記號');
  assert.deepEqual([...insert.refillEngineIds(next)], [fills[2].id]);
  assert.deepEqual(ids(after.days[1].plan), [first.id, fills[2].id, late.id]);
  const stop = after.days[1].plan.sequence[1];
  assert.deepEqual([stop.insertedBy, stop.priority, stop.refill], ['engine', was.priority, { from: fills[0].id, to: THU }], '排出來的那一站是引擎排的、帶著來由');
  assert.deepEqual(timed(after.days[1].plan).filter(([id]) => id !== fills[2].id), timed(before.days[1].plan).filter(([id]) => id !== fills[0].id), 'FRI 其餘各站時刻不動');
  assert.deepEqual(timed(after.days[2].plan), timed(before.days[2].plan), 'SAT 逐站逐時刻不變（補的那一家是「挑好才拿掉」：SAT 挑的那六家照舊，待得久的咖啡廳八進不來）');
  assert.ok(longer.id && !ids(after.days[2].plan).includes(longer.id));
  // 釘住的順序重寫之後記號還在：再把別的店升級進 FRI（engine/insert.js applyInsert 從排好的序列重寫整條順序）
  const extra = mk('路旁小店', { category: 'store', walkFactor: 0, dwellMin: 30, curated: false });
  const friNow = after.days[1];
  const trial = insertTrial({ plan: friNow.plan, day: friNow.day, home, poi: extra, legIndex: 3, legFn, rules, settings, country: COUNTRY, kb });
  assert.equal(trial.fits, true);
  const inserted = applyInsert(next, FRI, trial, AT);
  assert.deepEqual(pinnedOf(dayOf(inserted, FRI)).sequence.find((e) => e.poiId === fills[2].id).refill, { from: fills[0].id, to: THU });
  assert.deepEqual(pinEntriesOf(friNow.plan.sequence, FRI)[1].refill, { from: fills[0].id, to: THU });
});

test('沒有過得了引擎插站那道門的店：引擎排的站被挪走之後那個位置空著（帶品項的店、挖寶型的店引擎不自己排）', () => {
  const { first, late, fills, cx, world, trip } = fillWorld();
  // 候選池只剩被挪走的那一家、SAT 的那一家、一家帶品項的、一家挖寶型的
  const item = cafe('賣豆子的咖啡廳', { dwellMin: 70, item: '咖啡豆' }); const dig = cafe('挖寶咖啡廳', { dwellMin: 70, curated: false });
  const pool = [fills[0], fills[1], item, dig];
  const w = [...world.filter((p) => p.category !== 'cafe' || p.id === cx.id), ...pool];
  const args = argsOf(pool);
  const { before, out } = outcomeOf({ trip, world: w, args, date: THU, from: cx, to: fills[0] });
  assert.deepEqual(ids(before.days[1].plan), [first.id, fills[0].id, late.id]);
  assert.deepEqual(out.refills.map((r) => [r.stopId, r.fill, r.engine, r.lost]), [[fills[0].id, null, true, null]]);
  const { after } = applyOf({ trip, world: w, args, date: THU, from: cx, to: fills[0], before, out });
  assert.deepEqual(ids(after.days[1].plan), [first.id, late.id], 'FRI 少掉那一家、沒有補');
});

// ---- 被挪走的是早餐 ----
test('挪走引擎排的早餐：照引擎挑早餐的規矩再挑一家（扣掉被挪走的、別天排了的）排在原位置，記成引擎排的早餐；沒有別家可挑就空著、lost 是早餐', () => {
  const bf = (id, over = {}) => mk(id, { category: 'food', walkFactor: 0, recovery: true, dwellMin: 20, hours: daily('07:00', '22:00'), meals: { breakfast: `${id}的早餐`, lunch: true }, ...over });
  const b1 = bf('早餐一'); const b2 = bf('早餐二'); const b3 = bf('早餐三');
  const world = [A, B, C, lunch, b1, b2, b3];
  const args = argsOf(world, { country: JP });
  const trip = tripOf([{ date: THU, picks: want(A.id, lunch.id) }, { date: FRI, picks: want(B.id, C.id) }]);
  const before = run(trip, world, args);
  const friBf = before.days[1].plan.sequence[0];
  assert.deepEqual([friBf.insertedBy, friBf.priority, before.days[1].plan.meals.breakfast], ['engine', 'breakfast', friBf.poi.id], `FRI 第一站是引擎排的早餐：${ids(before.days[1].plan).join('→')}`);
  const thuBf = before.days[0].plan.meals.breakfast;
  const spare = [b1, b2, b3].find((p) => p.id !== friBf.poi.id && p.id !== thuBf);
  const { out } = outcomeOf({ trip, world, args, date: THU, from: lunch, to: friBf.poi, before });
  assert.deepEqual(out.refills.map((r) => [r.date, r.stopId, r.fill?.id ?? null, r.kind, r.meal, r.lost, r.engine]), [[FRI, friBf.poi.id, spare.id, 'engine', 'breakfast', null, true]]);
  const { next, after } = applyOf({ trip, world, args, date: THU, from: lunch, to: friBf.poi, before, out });
  const seq = dayOf(next, FRI).pinned.sequence;
  assert.deepEqual(seq.slice(0, 2).map((e) => [e.poiId, e.priority, e.off ?? false, e.refill ?? null]), [[spare.id, 'breakfast', false, { from: friBf.poi.id, to: THU }], [friBf.poi.id, 'breakfast', true, null]]);
  const p = after.days[1].plan;
  assert.deepEqual([ids(p), p.meals.breakfast, p.sequence[0].insertedBy, p.sequence[0].priority, p.pinned], [ids(before.days[1].plan).map((id) => (id === friBf.poi.id ? spare.id : id)), spare.id, 'engine', 'breakfast', true]);
  assert.ok(!p.warnings.some((w) => w.ruleId === 'breakfast-slot'), '那天沒有「今天沒排早餐」');
  // 沒有別家：空著，少早餐
  const bare = world.filter((x) => x.id !== spare.id);
  const none = outcomeOf({ trip, world: bare, args: argsOf(bare, { country: JP }), date: THU, from: lunch, to: friBf.poi });
  assert.deepEqual(none.out.refills.map((r) => [r.fill, r.lost]), [[null, 'breakfast']]);
  assert.deepEqual(none.out.refills[0].dayWarned, [{ ruleId: 'breakfast-slot', msg: '今天沒排早餐', hint: true }], '少早餐那一句是提示樣式（hint），不是黃字');
});

test('挪走他勾的、自己落在早餐時段的站：照早餐的換一家清單補第一家（記成一筆勾選、是那天的早餐）', () => {
  const morning = (id, over = {}) => mk(id, { category: 'food', walkFactor: 0, recovery: true, dwellMin: 30, hours: daily('07:00', '10:30'), meals: { breakfast: `${id}的早餐` }, ...over });
  const m1 = morning('晨間一'); const m2 = morning('晨間二'); const m0 = morning('晨間甲');
  const world = [A, B, C, m0, m1, m2];
  const args = argsOf(world, { country: JP });
  // THU 他勾的晨間甲是早餐；FRI 他勾的晨間一是早餐。把 THU 的晨間甲換成晨間一（早餐的清單不列別天的店，這裡直接問）
  const trip = tripOf([{ date: THU, picks: want(m0.id, A.id) }, { date: FRI, picks: want(m1.id, B.id, C.id) }]);
  const before = run(trip, world, args);
  assert.deepEqual([before.days[1].plan.meals.breakfast, before.days[1].plan.sequence[0].insertedBy ?? null], [m1.id, null], 'FRI 的早餐是他勾的晨間一');
  const { out } = outcomeOf({ trip, world, args, date: THU, from: m0, to: m1, before });
  assert.deepEqual(out.refills.map((r) => [r.date, r.stopId, r.fill?.id ?? null, r.kind, r.meal, r.lost]), [[FRI, m1.id, m2.id, 'pick', 'breakfast', null]]);
  const { after } = applyOf({ trip, world, args, date: THU, from: m0, to: m1, before, out });
  assert.deepEqual([ids(after.days[1].plan), after.days[1].plan.meals.breakfast], [ids(before.days[1].plan).map((id) => (id === m1.id ? m2.id : id)), m2.id]);
});

test('補上的早餐（記成他的勾選）再按早餐的「換一家」：換進來的那一筆不沿用「補上的」記號——那是他自己選的（engine/breakfast.js swapBreakfast；11-29 裁決 D-7）', () => {
  const morning = (id, over = {}) => mk(id, { category: 'food', walkFactor: 0, recovery: true, dwellMin: 30, hours: daily('07:00', '10:30'), meals: { breakfast: `${id}的早餐` }, ...over });
  const m1 = morning('晨間一'); const m2 = morning('晨間二'); const m3 = morning('晨間三'); const m0 = morning('晨間甲');
  // 晨間三離得遠（進出它走 9 分）：補站照早餐的清單先拿晨間二，晨間三還是哪一天都沒排的那一家
  const world = [A, B, C, m0, m1, m2, m3];
  const args = argsOf(world, { country: JP, leg: legFar({ [m3.id]: 9 }) });
  const trip = tripOf([{ date: THU, picks: want(m0.id, A.id) }, { date: FRI, picks: want(m1.id, B.id, C.id) }]);
  const { before, out } = outcomeOf({ trip, world, args, date: THU, from: m0, to: m1 });
  assert.deepEqual(out.refills.map((r) => [r.fill?.id ?? null, r.kind, r.meal]), [[m2.id, 'pick', 'breakfast']], 'FRI 的早餐被挪走，補的是晨間二（一筆勾選）');
  const { next, after } = applyOf({ trip, world, args, date: THU, from: m0, to: m1, before, out });
  const filledPick = dayOf(next, FRI).picks.find((p) => p.poiId === m2.id);
  assert.deepEqual(insert.refillMark(filledPick.refill), { from: m1.id, to: THU }, '補上的那一筆帶記號');
  assert.equal(after.days[1].plan.meals.breakfast, m2.id);
  // 對補上的早餐按「換一家」選晨間三：那一筆勾選換成晨間三、標成他指定的早餐，其餘欄位照舊，「補上的」記號拿掉
  const again = choices.swapBreakfastTrip({ trip: next, date: FRI, toPoi: m3, plan: after.days[1].plan, at: AT });
  const swappedIn = dayOf(again, FRI).picks.find((p) => p.poiId === m3.id);
  const { refill: _mark, ...rest } = filledPick;
  assert.deepEqual(swappedIn, { ...rest, poiId: m3.id, breakfast: true }, '換進來的那一筆：沒有 refill');
  assert.ok(!dayOf(again, FRI).picks.some((p) => insert.refillMark(p.refill)), '那天沒有哪一筆勾選還帶「補上的」記號');
  const replanned = run(again, world, args).days[1].plan;
  assert.deepEqual([replanned.meals.breakfast, ids(replanned)], [m3.id, ids(after.days[1].plan).map((id) => (id === m2.id ? m3.id : id))], '晨間三在原位置、是那天的早餐');
});

// ---- 換掉過的店（#208）----
test('選了之前換掉的店（原話 #208「換一家的選項還是要有這間店」）：旅程檔上它不再是換掉的店（hold 拿掉）；它那筆勾選照它被換掉之前的樣子記（原本是一般勾選就不記 via），別天挑插站的名單不變', () => {
  const ca = cafe('咖啡甲'); const cb = cafe('咖啡乙'); const cc = cafe('咖啡丙');
  const world = [A, B, ca, cb, cc];
  const args = argsOf(world);
  const trip = tripOf([{ date: THU, picks: want(A.id, ca.id) }, { date: FRI, picks: want(B.id, cc.id) }]);
  const thu = run(trip, world, args).days[0].plan;
  const t1 = swapInPlace({ trip, date: THU, fromPoiId: ca.id, toPoi: cb, plan: thu, pois: poisOf(world), at: AT });
  assert.deepEqual([[...heldSwaps(t1).pre], dayOf(t1, THU).swapped], [[ca.id], [{ from: ca.id, to: cb.id, at: AT, hold: true }]]);
  // 換回來：咖啡甲不再是換掉的店；換成咖啡乙是換掉的店
  const t2 = swapInPlace({ trip: t1, date: THU, fromPoiId: cb.id, toPoi: ca, plan: run(t1, world, args).days[0].plan, pois: poisOf(world), at: AT });
  assert.deepEqual(dayOf(t2, THU).swapped, [{ from: ca.id, to: cb.id, at: AT }, { from: cb.id, to: ca.id, at: AT, hold: true, via: 'swap' }]);
  assert.deepEqual([[...heldSwaps(t2).pre], [...heldSwaps(t2).late]], [[], [cb.id]]);
  assert.deepEqual(dayOf(t2, THU).picks, want(A.id, ca.id), '咖啡甲那筆勾選跟一開始一樣（一般的勾選、沒有 via）');
  // 在別天選它（FRI 的咖啡丙換成咖啡甲）：一樣不再是換掉的店，THU 那筆紀錄的 hold 拿掉、其餘不動
  const t3 = swapInPlace({ trip: t1, date: FRI, fromPoiId: cc.id, toPoi: ca, plan: run(t1, world, args).days[1].plan, pois: poisOf(world), at: AT });
  assert.deepEqual(dayOf(t3, THU).swapped, [{ from: ca.id, to: cb.id, at: AT }]);
  assert.deepEqual(dayOf(t3, FRI).picks, want(B.id, ca.id));
  assert.deepEqual([[...heldSwaps(t3).pre], [...heldSwaps(t3).late]], [[cc.id], []]);
  assert.equal(dayOf(t1, THU).swapped[0].hold, true, '不改傳入的');
  // 換掉的那一家原本是後來才加進來的勾選（hold 那筆帶 via）：選回來那筆勾選照樣記 via（別天還是「挑好才拿掉」）
  const t4 = swapInPlace({ trip: t2, date: THU, fromPoiId: ca.id, toPoi: cb, plan: run(t2, world, args).days[0].plan, pois: poisOf(world), at: AT });
  assert.deepEqual(dayOf(t4, THU).picks, [{ poiId: A.id, priority: 'want' }, { poiId: cb.id, priority: 'want', via: 'swap' }]);
  assert.deepEqual([[...heldSwaps(t4).pre], [...heldSwaps(t4).late]], [[ca.id], []]);
});

test('換一家的候選：換掉過的店不過「推薦什麼」那道門（挖寶型、研究判可略過、還沒解鎖）也列——它本來就在他的行程裡（swapCandidates 的 ungated）；其餘的門照舊', () => {
  const dig = cafe('挖寶咖啡廳', { curated: false }); const far = cafe('很遠的挖寶咖啡廳', { curated: false }); const cx = cafe('咖啡甲');
  const world = [A, cx, dig, far];
  const plan = run(tripOf([{ date: THU, picks: want(A.id, cx.id) }]), world, argsOf(world)).days[0].plan;
  const list = (ungated) => swap.swapCandidates({ plan, stopId: cx.id, pool: world, legFn: legFar({ [far.id]: 30 }), date: THU, settings, ...(ungated ? { ungated } : {}) }).map((c) => c.poi.id);
  assert.deepEqual(list(), [], '平常挖寶型的不列');
  assert.deepEqual(list(new Set([dig.id, far.id])), [dig.id], '換掉過的照列；順路那道門照舊（很遠的那一家不列）');
});

test('換回來一定列得到（推導自原話 #208）：原本就排在這個位置、被他換掉的店不過「同店型」「順路」「那個時段有開」那幾道門（swapCandidates 的 original），別的店照舊要過；slotOrigins 照那天的 swapped 紀錄往回追', () => {
  const cx = cafe('咖啡甲'); const far = cafe('很遠的咖啡廳'); const closed = cafe('還沒開的咖啡廳', { hours: daily('15:00', '23:00') }); const other = mk('街區乙'); const near = cafe('附近的咖啡廳');
  const world = [A, cx, far, closed, other, near];
  const plan = run(tripOf([{ date: THU, picks: want(A.id, cx.id) }]), world, argsOf([])).days[0].plan;   // 引擎沒有店可插：就是他勾的兩站
  assert.deepEqual(ids(plan), [A.id, cx.id]);
  const list = (original) => swap.swapCandidates({ plan, stopId: cx.id, pool: world, legFn: legFar({ [far.id]: 30 }), date: THU, settings, ...(original ? { original } : {}) }).map((c) => [c.poi.id, c.detourMin, c.open]);
  assert.deepEqual(list(), [[near.id, 5, true]], '平常：很遠的、那個時段沒開的、不同店型的都不列');
  assert.deepEqual(list(new Set([far.id, closed.id, other.id])), [[closed.id, 5, false], [other.id, 5, true], [near.id, 5, true], [far.id, 30, true]], '原本排在這個位置的那幾家照列（多繞幾分、有沒有開照實帶出來）');
  // 這一站是從哪幾家換來的：A→B、B→C 之後 C 的來源是 A 與 B；換回 A 之後 A 的來源是 B 與 C；別的位置的紀錄不混進來
  const day = { swapped: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'x', to: 'y' }, { from: 'c', to: 'a' }] };
  assert.deepEqual([[...choices.slotOrigins(day, 'c')].sort(), [...choices.slotOrigins(day, 'a')].sort(), [...choices.slotOrigins(day, 'y')]], [['a', 'b'], ['b', 'c'], ['x']]);
  assert.deepEqual([[...choices.slotOrigins(day, '沒換過的')], [...choices.slotOrigins(null, 'a')], [...choices.slotOrigins({ swapped: [null, { to: 'a' }] }, 'a')]], [[], [], []]);
});

test('補上的那一家之後被換掉：換進來的店不沿用 refill 記號（那是他自己選的，不是引擎補的）', () => {
  const world = [A, B, C, lunch, dinA, dinS, din2, din3];
  const args = argsOf(world);
  const trip = tripOf([{ date: THU, picks: want(...THU_PICKS) }, { date: FRI, picks: want(B.id, dinS.id) }]);
  const { before, out } = outcomeOf({ trip, world, args, date: THU, from: dinA, to: dinS });
  const { next, after } = applyOf({ trip, world, args, date: THU, from: dinA, to: dinS, before, out });
  const filled = out.refills[0].fill;
  const other = [din2, din3].find((p) => p.id !== filled.id);
  const again = swapInPlace({ trip: next, date: FRI, fromPoiId: filled.id, toPoi: other, plan: after.days[1].plan, pois: poisOf(world), at: AT });
  assert.deepEqual(dayOf(again, FRI).picks.at(-1), { poiId: other.id, priority: 'want', via: 'swap' });
  assert.deepEqual(dayOf(again, FRI).swapped, [{ from: filled.id, to: other.id, at: AT, hold: true, via: 'swap' }], '補上的那一家被換掉：照舊記成換掉的店（它是後來才加進來的勾選）');
});

test('pinnedSwapCheck 照舊只回列不列（補不補得了不影響清單列誰）；沒給 baseline 時 swapOutcome 不補站', () => {
  const world = [A, B, C, lunch, dinA, dinS];
  const args = argsOf(world);
  const trip = tripOf([{ date: THU, picks: want(...THU_PICKS) }, { date: FRI, picks: want(B.id, dinS.id) }]);
  const before = run(trip, world, args);
  const base = { trip, date: THU, fromPoiId: dinA.id, plan: before.days[0].plan, pois: poisOf(world), planArgs: args };
  assert.equal(pinnedSwapCheck({ ...base, baseline: before })(dinS), true, '沒有店可補也照列');
  assert.deepEqual(choices.swapOutcome(base)(dinS), { ok: true, refills: [], refill: null });
  assert.deepEqual(choices.swapOutcome({ ...base, baseline: before })(null), { ok: false, refills: [], refill: null });
});

// ---- 審查之後的修正（主控 11-29 的裁決 D-3、D-4；都是推導）----
test('引擎挑的補站不出二選一（裁決 D-3）：補上的那一家是引擎補的、不是他挑的，卡上不出「或 B」——按了會把它當成「他沒選的那一家」順延進別天、擠掉他勾的站；它被他換成自己選的店之後那個位置照常出', () => {
  const c1 = cafe('咖啡一'); const cx = cafe('咖啡甲'); const f1 = cafe('沒排的咖啡一'); const f2 = cafe('沒排的咖啡二');
  const world = [A, B, cx, c1, f1, f2];
  const args = argsOf(world, { leg: legOf({ [f1.id]: 4 }) });   // 清單上沒排的咖啡一排在前面（多繞少）
  const trip = tripOf([{ date: THU, picks: want(A.id, cx.id) }, { date: FRI, picks: want(B.id, c1.id) }]);
  const { before, out } = outcomeOf({ trip, world, args, date: THU, from: cx, to: c1 });
  assert.deepEqual(before.days[1].plan.choices.map((c) => c.poiId), [c1.id], '換之前：FRI 他勾的咖啡一那張卡有「或 B」（這個世界出得了二選一）');
  assert.deepEqual(out.refills.map((r) => [r.fill?.id ?? null, r.kind]), [[f1.id, 'pick']]);
  const { next, after } = applyOf({ trip, world, args, date: THU, from: cx, to: c1, before, out });
  assert.deepEqual(dayOf(next, FRI).picks.at(-1).refill, { from: c1.id, to: THU }, '引擎挑的補站：記號沒有 own');
  assert.ok(ids(after.days[1].plan).includes(f1.id));
  assert.deepEqual(after.days[1].plan.choices.filter((c) => c.poiId === f1.id), [], '補上的那一站不出二選一（沒排的咖啡二還在候選池裡、照規則配得到）');
  assert.deepEqual(choices.engineFilledPicks(dayOf(next, FRI)), new Set([f1.id]));
  // 交回引擎重排那天：它還是引擎補的勾選，一樣不出
  const handed = run(unpinDay(next, FRI), world, args);
  assert.ok(ids(handed.days[1].plan).includes(f1.id));
  assert.deepEqual(handed.days[1].plan.choices.filter((c) => c.poiId === f1.id), []);
  // 他把補上的那一家換成自己選的（沒排的咖啡二）：那是他的勾選，不再算引擎挑的補站
  const mine = swapInPlace({ trip: next, date: FRI, fromPoiId: f1.id, toPoi: f2, plan: after.days[1].plan, pois: poisOf(world), at: AT });
  assert.equal(dayOf(mine, FRI).picks.at(-1).refill, undefined);
  assert.deepEqual([choices.engineFilledPicks(dayOf(mine, FRI)), choices.engineFilledPicks(null)], [new Set(), new Set()]);
});

test('他那天勾了沒排進、被補上去的那一種是他的勾選，照舊可以出二選一（裁決 D-3）：旅程檔的記號分得出這兩種——那一筆的 refill 多 own: true', () => {
  const c1 = cafe('咖啡一', { my: { rating: 5 } }); const c2 = cafe('咖啡二', { my: { rating: 5 } }); const c3 = cafe('咖啡三'); const cx = cafe('咖啡甲');
  const f1 = cafe('沒排的咖啡一'); const f2 = cafe('沒排的咖啡二');
  const world = [A, B, f1, f2, c1, c2, c3, cx];
  const args = argsOf(world);
  const trip = tripOf([{ date: THU, picks: want(A.id, cx.id) }, { date: FRI, picks: want(B.id, c1.id, c2.id, c3.id) }]);
  const { before, out } = outcomeOf({ trip, world, args, date: THU, from: cx, to: c1 });
  assert.deepEqual(out.refills.map((r) => [r.fill?.id ?? null, r.kind]), [[c3.id, 'own']]);
  const { next, after } = applyOf({ trip, world, args, date: THU, from: cx, to: c1, before, out });
  assert.deepEqual(dayOf(next, FRI).picks.find((p) => p.poiId === c3.id), { poiId: c3.id, priority: 'want', refill: { from: c1.id, to: THU, own: true } });
  assert.deepEqual(insert.refillMark({ from: 'a', to: 'b', own: true, extra: 1 }), { from: 'a', to: 'b', own: true }, 'refillMark 讀得回 own、其餘的鍵不收');
  assert.deepEqual(insert.refillMark({ from: 'a', to: 'b', own: 'yes' }), { from: 'a', to: 'b' });
  assert.deepEqual(choices.engineFilledPicks(dayOf(next, FRI)), new Set(), '他自己的勾選不算引擎挑的補站');
  assert.ok(after.days[1].plan.choices.some((c) => c.poiId === c3.id), `咖啡三（他勾的）那張卡照常可以出二選一：${JSON.stringify(after.days[1].plan.choices.map((c) => c.options))}`);
});

test('補上的那一家不搶早餐卡（裁決 D-4；比照換一家那條路 11-24 的防護）：那天已經有早餐、被挪走的不是那一站、補的那一家剛好能當早餐——補的那筆勾選記 breakfast: false，原本的早餐繼續是早餐', () => {
  const bf = (id, over = {}) => mk(id, { category: 'food', walkFactor: 0, recovery: true, dwellMin: 20, hours: daily('07:00', '22:00'), meals: { breakfast: `${id}的早餐` }, ...over });
  const b1 = bf('早餐店一'); const b2 = bf('早餐店二');
  const cs = cafe('晨間咖啡', { hours: daily('09:00', '22:00') });   // FRI 他勾的（別的站 11:00 才開，所以它排在早上）；不能當早餐
  // 哪一天都沒排、能當早餐；營業不固定：引擎替他挑早餐時排在營業固定的兩家後面，所以兩天的早餐都不是它
  const cr = cafe('有早餐的咖啡廳', { hours: daily('07:00', '22:00'), meals: { breakfast: '厚片吐司' }, closeRisk: 'irregular' });
  const cx = cafe('下午的咖啡廳', { hours: daily('12:00', '22:00') });
  const late = (id) => mk(id, { hours: daily('11:00', '23:00') });
  const world = [late('晚開的街區A'), late('晚開的街區B'), late('晚開的街區C'), b1, b2, cs, cx, cr];
  const args = argsOf(world, { country: JP });
  const trip = tripOf([{ date: THU, picks: want('晚開的街區A', cx.id) }, { date: FRI, picks: want(cs.id, '晚開的街區B', '晚開的街區C') }]);
  const before = run(trip, world, args);
  const fri0 = before.days[1].plan;
  const bfId = fri0.meals.breakfast;
  assert.ok([b1.id, b2.id].includes(bfId) && fri0.sequence[0].insertedBy === 'engine' && ids(fri0)[1] === cs.id, `FRI：引擎排的早餐 → 晨間咖啡：${ids(fri0).join('→')}`);
  const { out } = outcomeOf({ trip, world, args, date: THU, from: cx, to: cs, before });
  assert.deepEqual(out.refills.map((r) => [r.fill?.id ?? null, r.kind, r.meal, r.lost]), [[cr.id, 'pick', null, null]]);
  const { next, after } = applyOf({ trip, world, args, date: THU, from: cx, to: cs, before, out });
  assert.deepEqual(dayOf(next, FRI).picks[0], { poiId: cr.id, priority: 'want', via: 'swap', breakfast: false, refill: { from: cs.id, to: THU } }, '補的那一筆記成不當早餐');
  const fri1 = after.days[1].plan;
  assert.deepEqual([ids(fri1), fri1.meals.breakfast], [ids(fri0).map((id) => (id === cs.id ? cr.id : id)), bfId], '原本的早餐還是早餐，補上的那一家是一般的站');
  // 被挪走的就是那天的早餐時不記：補的那一家頂的就是早餐的位置（上面「挪走他勾的、自己落在早餐時段的站」那一條驗了補的那一家是那天的早餐）
});

test('補上去會害那天原本的早餐不再是早餐的候選跳過（裁決 D-4 的另一半：補站不讓那天的早餐換人、也不讓它消失）——只有這一家可補時那個位置空著', () => {
  // FRI：晨間街區（09:05–09:35）→ 他勾的早餐小館（09:40 起，落在早餐時段、是那天的早餐）→ 接著的街區。
  // 把晨間街區挪走之後唯一能補的是要逛 120 分的長街區：補上去早餐小館要 11 點多才吃得到，不算早餐了。
  // 進出長街區的每一段都走 9 分：換一家的清單列得到（多繞 ≤ 10），引擎不會把它當順路站自己排進哪一天（多繞要 ≤ 8）
  const morning = mk('晨間街區', { hours: daily('09:00', '09:40'), dwellMin: 30 });
  const diner = mk('早餐小館', { category: 'food', walkFactor: 0, recovery: true, dwellMin: 20, hours: daily('09:30', '11:40'), meals: { breakfast: '定食' } });
  const noon = mk('接著的街區', { hours: daily('10:00', '23:00') });
  const long = mk('長街區', { dwellMin: 120 });
  // THU 只勾街區C（09:05 起）：晨間街區只開到 09:40，換得進那個位置。世界裡沒勾過的街區只有長街區一家
  const world = [C, morning, diner, noon, long];
  const args = argsOf(world, { country: JP, leg: legFar({ [long.id]: 9 }) });
  const trip = tripOf([{ date: THU, picks: want(C.id) }, { date: FRI, picks: want(morning.id, diner.id, noon.id) }]);
  const before = run(trip, world, args);
  assert.deepEqual([ids(before.days[0].plan), ids(before.days[1].plan), before.days[1].plan.meals.breakfast], [[C.id], [morning.id, diner.id, noon.id], diner.id], 'FRI：晨間街區 → 早餐小館（那天的早餐）→ 接著的街區');
  const base = { trip, date: THU, fromPoiId: C.id, plan: before.days[0].plan, pois: poisOf(world), planArgs: args, baseline: before };
  for (const pick of ['first', 'score', 'warn']) {
    const out = choices.swapOutcome({ ...base, policy: { ...choices.REFILL_POLICY, pick } })(morning);
    assert.deepEqual([out.ok, out.refills.map((r) => [r.stopId, r.fill, r.lost]), out.refill], [true, [[morning.id, null, null]], null], `${pick}：長街區不補（補了早餐小館就不算早餐），那個位置空著`);
  }
  // 對照：真的把長街區補上去，早餐小館還排得進，但那天的早餐沒了
  const forced = run(swapInPlace({ ...base, toPoi: morning, at: AT, refill: { [FRI]: { poi: long, kind: 'pick', stopId: morning.id } } }), world, args).days[1].plan;
  assert.deepEqual([ids(forced), forced.meals.breakfast, forced.dropped], [[long.id, diner.id, noon.id], null, []]);
});

test('補哪一家先比過再選（裁決 D-5，推導）：排得進的候選裡，補上去之後那天「勉強」的分數最低的那一家——不一定是清單上第一家；一樣就照清單的先後。比做法用的開關 REFILL_POLICY.pick 另有兩種：first 拿清單上第一家排得進的、warn 拿多出的黃字句數最少的', () => {
  // FRI：下午的街區 → 下午的咖啡廳 → 晚餐乙（營業時間把先後定住）。晚餐乙被挪走之後能補的有兩家：能吃晚餐的咖啡廳（清單上排前面：多繞少）與晚餐二。
  // 咖啡廳接咖啡廳會多一句「兩家咖啡廳連著」（勉強多 40 分）；補晚餐二不會
  const walk = mk('下午的街區', { hours: daily('13:30', '15:00') });
  const c9 = cafe('下午的咖啡廳', { hours: daily('14:30', '17:00') });
  const cafeDin = cafe('能吃晚餐的咖啡廳', { hours: daily('17:30', '22:00'), meals: { dinner: '咖哩飯' } });
  const world = [A, C, lunch, dinA, dinS, walk, c9, cafeDin, din2];
  const args = argsOf(world, { leg: legOf({ [cafeDin.id]: 4 }) });
  const trip = tripOf([{ date: THU, picks: want(...THU_PICKS) }, { date: FRI, picks: want(walk.id, c9.id, dinS.id) }]);
  const before = run(trip, world, args);
  assert.deepEqual(ids(before.days[1].plan), [walk.id, c9.id, dinS.id]);
  const listed = swap.swapCandidates({ plan: before.days[1].plan, stopId: dinS.id, pool: world, legFn: args.legFn, date: FRI, settings, day: before.days[1].day }).map((c) => c.poi.id);
  assert.deepEqual(listed.filter((id) => [cafeDin.id, din2.id].includes(id)), [cafeDin.id, din2.id], '那一站的清單上能吃晚餐的咖啡廳排在晚餐二前面');
  const fillOf = (pick) => outcomeOf({ trip, world, args, date: THU, from: dinA, to: dinS, before, ...(pick ? { policy: { ...choices.REFILL_POLICY, pick } } : {}) }).out.refills[0];
  const first = fillOf('first'); const score = fillOf('score'); const warn = fillOf('warn');
  assert.deepEqual([first.fill.id, score.fill.id, warn.fill.id], [cafeDin.id, din2.id, din2.id], 'first 拿清單上第一家；比過的兩種都避開會多一句黃字的那一家');
  assert.equal(choices.REFILL_POLICY.pick, 'score', '平常用的是比勉強分數的那一種');
  assert.equal(fillOf().fill.id, din2.id);
  // 每一筆 refills 帶著補上之後那天比原本多了什麼（清單上先講後果、復原列講它原本那天用）：站上的黃字多幾句、整天的多哪幾句
  assert.deepEqual([first.stopWarned, first.dayWarned, score.stopWarned, score.dayWarned], [1, [], 0, []], '補咖啡廳：站上多一句（兩家咖啡廳連著）；補晚餐二：沒有多');
  // 真的套下去：補上的那一站、那天的勉強分數就是試排比的那一版
  const { out } = outcomeOf({ trip, world, args, date: THU, from: dinA, to: dinS, before });
  const { after } = applyOf({ trip, world, args, date: THU, from: dinA, to: dinS, before, out });
  const blind = applyOf({ trip, world, args, date: THU, from: dinA, to: dinS, before, out: outcomeOf({ trip, world, args, date: THU, from: dinA, to: dinS, before, policy: { ...choices.REFILL_POLICY, pick: 'first' } }).out });
  assert.deepEqual(ids(after.days[1].plan), [walk.id, c9.id, din2.id]);
  assert.ok(after.days[1].plan.penaltyMin < blind.after.days[1].plan.penaltyMin, `補晚餐二那天比較不勉強：${after.days[1].plan.penaltyMin} < ${blind.after.days[1].plan.penaltyMin}`);
  assert.ok(blind.after.days[1].plan.warnings.some((w) => w.ruleId === 'cafe-adjacent' && w.poiId === cafeDin.id) && !after.days[1].plan.warnings.some((w) => w.ruleId === 'cafe-adjacent'));
  // 兩家一樣勉強時照清單的先後：那天沒有咖啡廳（沒有「兩家咖啡廳連著」這回事）、兩家走過去一樣遠——補的是清單上排前面的那一家
  const bare = world.filter((p) => p.id !== c9.id);
  const even = argsOf(bare);
  const plainTrip = tripOf([{ date: THU, picks: want(...THU_PICKS) }, { date: FRI, picks: want(walk.id, dinS.id) }]);
  const tb = run(plainTrip, bare, even);
  const tied = (pick) => choices.swapOutcome({ trip: plainTrip, date: THU, fromPoiId: dinA.id, plan: tb.days[0].plan, pois: poisOf(bare), planArgs: even, baseline: tb, policy: { ...choices.REFILL_POLICY, pick } })(dinS);
  const forced = (poi) => run(swapInPlace({ trip: plainTrip, date: THU, fromPoiId: dinA.id, toPoi: dinS, plan: tb.days[0].plan, pois: poisOf(bare), at: AT, baseline: tb, refill: { [FRI]: { ...tied('first').refill[FRI], poi } } }), bare, even).days[1].plan;
  assert.deepEqual([ids(forced(cafeDin)).at(-1), ids(forced(din2)).at(-1), forced(cafeDin).penaltyMin], [cafeDin.id, din2.id, forced(din2).penaltyMin], '兩家補上去那天一樣勉強');
  assert.deepEqual(['first', 'score', 'warn'].map((pick) => tied(pick).refills[0].fill.id), [cafeDin.id, cafeDin.id, cafeDin.id], '一樣就照清單的先後');
});

test('比勉強分數時他勾的還是先於引擎挑的：他那天勾了沒排進的同類站排得進，就不拿沒勾過的店來比——就算沒勾過的那一家補上去比較不勉強', () => {
  // FRI 只勾三家咖啡廳（同類一天最多 2 家）：可去的那一家排不進。把其中一家挪走之後，排不進的那一家不會自己排進來
  // （它是「可去」、接在另一家咖啡廳旁邊會多 50 分的勉強，照分數不划算），但補在空出來的位置排得進。
  const c1 = cafe('咖啡一', { my: { rating: 5 } }); const c2 = cafe('咖啡二', { my: { rating: 5 } }); const c3 = cafe('可去的咖啡'); const cx = cafe('咖啡甲'); const fresh = cafe('沒勾過的咖啡');
  const world = [A, fresh, c1, c2, c3, cx];
  const args = argsOf(world, { leg: legOf({ [fresh.id]: 2 }) });   // 沒勾過的那一家走過去比較近：補上去那天的勉強分數比較低
  const trip = tripOf([{ date: THU, picks: want(A.id, cx.id) }, { date: FRI, picks: [...want(c1.id, c2.id), { poiId: c3.id, priority: 'maybe' }] }]);
  const before = run(trip, world, args);
  assert.deepEqual([ids(before.days[1].plan).sort(), before.days[1].plan.dropped.map((x) => x.poi.id)], [[c1.id, c2.id].sort(), [c3.id]]);
  const fillOf = (policy) => outcomeOf({ trip, world, args, date: THU, from: cx, to: c1, before, ...(policy ? { policy } : {}) }).out;
  assert.deepEqual(fillOf().refills.map((r) => [r.fill?.id ?? null, r.kind]), [[c3.id, 'own']]);
  // 對照：不先看他勾的（比做法用的開關）——補的是沒勾過的那一家；它補上去確實比較不勉強
  const blind = fillOf({ ...choices.REFILL_POLICY, ownFirst: false });
  assert.deepEqual(blind.refills.map((r) => [r.fill?.id ?? null, r.kind]), [[fresh.id, 'pick']]);
  const penaltyOf = (out) => applyOf({ trip, world, args, date: THU, from: cx, to: c1, before, out }).after.days[1].plan.penaltyMin;
  assert.ok(penaltyOf(blind) < penaltyOf(fillOf()), `沒勾過的那一家比較不勉強：${penaltyOf(blind)} < ${penaltyOf(fillOf())}`);
});

test('被挪走的是引擎排的早餐時不比勉強分數：照引擎挑早餐的先後拿第一家（營業固定的先於不固定的——那個先後本身就是定過的規矩），就算後面那一家補上去比較不勉強', () => {
  const bf = (id, over = {}) => mk(id, { category: 'food', walkFactor: 0, recovery: true, dwellMin: 20, hours: daily('07:00', '22:00'), meals: { breakfast: `${id}的早餐`, lunch: true }, ...over });
  const b1 = bf('早餐一'); const b2 = bf('早餐二');
  const far = bf('繞路的早餐店');   // 營業固定，但進出它的每一段都走 9 分：排成第一站之後下一站多一句「走回頭路」
  const loose = bf('不固定的早餐店', { closeRisk: 'irregular' });
  const world = [A, B, C, lunch, b1, b2, far, loose];
  const args = argsOf(world, { country: JP, leg: legFar({ [far.id]: 9 }) });
  const trip = tripOf([{ date: THU, picks: want(A.id, lunch.id) }, { date: FRI, picks: want(B.id, C.id) }]);
  const before = run(trip, world, args);
  const friBf = before.days[1].plan.sequence[0];
  assert.deepEqual([friBf.insertedBy, friBf.priority, [b1.id, b2.id].includes(friBf.poi.id), [b1.id, b2.id].includes(before.days[0].plan.meals.breakfast)], ['engine', 'breakfast', true, true], '兩天的早餐是早餐一、早餐二；另外兩家哪一天都沒排');
  const fillOf = (pick) => outcomeOf({ trip, world, args, date: THU, from: lunch, to: friBf.poi, before, policy: { ...choices.REFILL_POLICY, pick } }).out;
  assert.deepEqual(['first', 'score', 'warn'].map((pick) => fillOf(pick).refills.map((r) => [r.fill?.id ?? null, r.kind])), [[[far.id, 'engine']], [[far.id, 'engine']], [[far.id, 'engine']]]);
  // 對照：不固定的那一家補上去其實比較不勉強（沒有走回頭路）——要是照分數比，補的會是它
  const dayPenalty = (poi) => { const out = fillOf('first'); const t = swapInPlace({ trip, date: THU, fromPoiId: lunch.id, toPoi: friBf.poi, plan: before.days[0].plan, pois: poisOf(world), at: AT, baseline: before, refill: { [FRI]: { ...out.refill[FRI], poi } } }); return run(t, world, args).days[1].plan; };
  const withFar = dayPenalty(far); const withLoose = dayPenalty(loose);
  assert.deepEqual([ids(withFar)[0], ids(withLoose)[0]], [far.id, loose.id]);
  assert.ok(withLoose.penaltyMin < withFar.penaltyMin, `不固定的那一家比較不勉強：${withLoose.penaltyMin} < ${withFar.penaltyMin}`);
});

test('refills 的 dayWarned：補不了（或補的那一家接不了那個角色）時，那天整天的黃字與提示多了哪幾句——帶哪一條規則、是不是提示樣式（少一餐、少夜間站、少早餐分得出來）', () => {
  const barT = mk('酒吧甲', { category: 'bar', walkFactor: 0, recovery: true, hours: daily('20:00', '24:00'), dwellMin: 120, meals: {} });
  const barX = mk('酒吧乙', { category: 'bar', walkFactor: 0, recovery: true, hours: daily('20:00', '24:00'), dwellMin: 120, meals: {} });
  const world = [A, B, C, lunch, dinA, dinS, barT, barX];
  const args = argsOf(world);
  const trip = tripOf([{ date: THU, picks: want(...THU_PICKS, barT.id) }, { date: FRI, picks: want(B.id, dinS.id, barX.id) }]);
  const before = run(trip, world, args);
  assert.deepEqual([ids(before.days[1].plan).sort(), before.days[1].plan.dropped], [[B.id, dinS.id, barX.id].sort(), []]);
  // 挪走 FRI 唯一的夜間站：沒有別家酒吧可補——那天多一句「今晚沒排夜間站」
  const night = outcomeOf({ trip, world, args, date: THU, from: barT, to: barX, before }).out.refills[0];
  assert.deepEqual([night.fill, night.lost, night.dayWarned, night.stopWarned], [null, null, [{ ruleId: 'night-slot', msg: '今晚沒排夜間站', hint: false }], 0]);
  // 挪走 FRI 的晚餐：沒有別家能當晚餐。那天本來就沒排午餐——規則把缺的幾餐寫成同一句，整句比所以是新的一句（少的是哪一餐看 lost，不要從這一句拆）
  assert.ok(before.days[1].plan.warnings.some((w) => w.ruleId === 'meal-slots' && w.msg === '今天沒排午餐'));
  const meal = outcomeOf({ trip, world, args, date: THU, from: dinA, to: dinS, before }).out.refills[0];
  assert.deepEqual([meal.fill, meal.lost, meal.dayWarned], [null, 'dinner', [{ ruleId: 'meal-slots', msg: '今天沒排午餐、晚餐', hint: false }]]);
});
