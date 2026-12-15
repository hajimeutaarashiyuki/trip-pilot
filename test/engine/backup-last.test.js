// 2026-12-08：逛的店（古著店、唱片行、雜貨選物店）裡研究標「備案」的，引擎自己挑店時排在沒標的後面（主控 12-08 的裁決；推導）。
// 只分兩級：這三類裡 researchRank 是 backup 的、其他——標首選的不往前提。備案只管先後、不是門：只有它一家候選時照拿、照插、照補。
// 做在哪幾處（每一處至少一條）：順路站的候選、填空檔的候選、挪店之後補站、二選一從還沒排的店裡挑的「或 B」、多日分配同一層的先後、單日搜尋裡分數完全一樣時的先後。
// 不動的（最後一條顧著）：吃喝類與咖啡廳既有的讀法（多日分配不主動分標備案的吃喝類、換一家清單繞路一樣時首選在前備案在後）；一般的店、書店不在這三類裡；
// 換一家的清單是列給他選的，先後照舊（繞路少的在前）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planTrip, fillCandidates, onTheWayCandidates } from '../../src/engine/trip.js';
import { swapOutcome } from '../../src/engine/choices.js';
import { swapCandidates } from '../../src/engine/swap.js';
import { allocateTrip } from '../../src/engine/allocate.js';
import { browseBackup, BROWSE_SHOP_CATEGORIES, SAME_TYPE_CATEGORIES, SHOP_CATEGORIES, researchRank } from '../../src/rules/_helpers.js';
import { loadRules } from '../../src/rules/index.js';
import { BUILTIN } from '../../src/rules/builtin.js';
import { makeLegFn } from '../../src/geo/matrix.js';
import rulesJson from '../../src/rules.json' with { type: 'json' };
import { POIS, KB, COUNTRY, TRIP } from '../fixtures/alloc-world.js';

const rules = loadRules(BUILTIN, rulesJson.rules);
const settings = rulesJson.settings;
const country = { mealSlots: { lunch: ['11:30', '13:30'], dinner: ['18:00', '20:30'] }, nightSlot: ['20:00', '24:00'], climate: { summerMonths: [6, 7, 8, 9] }, utcOffsetMin: 540 };
const kb = { zones: { town: { environment: 'town', lat: 38.26, lng: 140.87 } } };
const ALL = { thu: [['09:00', '23:00']], fri: [['09:00', '23:00']] };   // 2026-08-13 是週四、08-14 週五
const THU = '2026-08-13'; const FRI = '2026-08-14';
const poi = (id, over = {}) => ({ id, name_zh: id, category: 'street', walkFactor: 1, recovery: false, cafeLike: false, climbMin: 0, zoneId: 'town', hours: ALL, dwellMin: 70, daylightOnly: false, lat: 38.26, lng: 140.87, ...over });
const shop = (id, category = 'zakka', over = {}) => poi(id, { category, walkFactor: 0, dwellMin: 45, ...over });
const BACKUP = { researchRank: 'backup' };
const home = { id: 'home', name_zh: '飯店', zoneId: 'town', lat: 38.26, lng: 140.87 };
const flat = () => ({ walkMin: 5, rideMin: 0, climbMin: 0 });
const ids = (plan) => plan.sequence.map((s) => s.poi.id);
const dayOf = (picks, over = {}) => ({ date: THU, type: 'normal', picks: picks.map((p) => (typeof p === 'string' ? { poiId: p, priority: 'must' } : p)), ...over });
const tripOf = (...days) => ({ id: 't', party: 1, homeBases: [{ poi: home }], days });
const want = (...list) => list.map((p) => ({ poiId: p.id, priority: 'want' }));
/** 走路分鐘照表（兩個方向同值；表裡沒有的一律 10 分）。 */
const tableLeg = (table) => (a, b) => ({ walkMin: a.id === b.id ? 0 : table[`${a.id}|${b.id}`] ?? table[`${b.id}|${a.id}`] ?? 10, rideMin: 0, climbMin: 0 });

test('browseBackup：只有古著店、唱片行、雜貨選物店標了備案才算；首選、沒標、別的店型（咖啡廳、吃的、一般的店、書店）都不算', () => {
  assert.deepEqual([...BROWSE_SHOP_CATEGORIES], ['vintage', 'record', 'zakka']);
  assert.deepEqual([...BROWSE_SHOP_CATEGORIES], SAME_TYPE_CATEGORIES.filter((c) => c !== 'cafe'), '就是同類上限那幾類扣掉咖啡廳');
  // 「逛店連跑」管的是另一組（多了一般的店、書店）：那兩類不在這裡
  assert.deepEqual(SHOP_CATEGORIES.filter((c) => !BROWSE_SHOP_CATEGORIES.includes(c)), ['store', 'bookstore']);
  for (const c of BROWSE_SHOP_CATEGORIES) {
    assert.equal(browseBackup(shop('x', c, BACKUP)), true, `${c}：標備案`);
    assert.equal(browseBackup(shop('x', c, { researchRank: 'first' })), false, `${c}：標首選`);
    assert.equal(browseBackup(shop('x', c)), false, `${c}：沒標`);
  }
  for (const c of ['cafe', 'food', 'bar', 'store', 'bookstore', 'drugstore', 'museum', 'garden']) assert.equal(browseBackup(shop('x', c, BACKUP)), false, `${c}：不在這三類裡`);
  assert.equal(browseBackup(null), false);
  // 讀法跟 researchRank 同一個：欄位優先，整個欄位沒有才看店名字樣
  const byName = shop('古著屋（備案）', 'vintage');
  assert.equal(researchRank(byName), 2);
  assert.equal(browseBackup(byName), true, '舊資料：註記還寫在店名裡');
});

test('順路站的候選：沒標備案的在前、標備案的在後，同一級照繞路少的在前；備案比較近也排後面；池子的上限先給沒標的；一般的店標備案不受這一條管', () => {
  const day = { date: THU, regionZones: ['town'], window: { startMin: 540, endMin: 1440 } };
  const plan = { sequence: [{ poi: poi('A') }] };
  // 住宿 → A 直接走 20 分；路上各家「走到它再走到 A」多繞幾分：近備案 1、乙 4、丙 6、遠備案 6、一般的店（標備案）2
  const leg = tableLeg({ 'home|A': 20, 'home|近備案': 10, '近備案|A': 11, 'home|乙': 12, '乙|A': 12, 'home|丙': 13, '丙|A': 13, 'home|遠備案': 13, '遠備案|A': 13, 'home|店': 11, '店|A': 11 });
  const pool = [shop('近備案', 'zakka', BACKUP), shop('遠備案', 'vintage', BACKUP), shop('乙', 'record'), shop('丙', 'zakka'), shop('店', 'store', BACKUP)];
  const out = onTheWayCandidates({ restPool: pool, day, home, plan, legFn: leg, settings });
  assert.deepEqual(out.map((c) => [c.poi.id, c.detourMin]), [['店', 2], ['乙', 4], ['丙', 6], ['近備案', 1]], '一般的店照繞路排在最前；逛的店裡標備案的排最後——池子只取 4 家，遠備案沒進來');
  // 繞路一樣、打包檔裡標備案的排前面：照樣是沒標的在前
  const same = tableLeg({ 'home|A': 20, 'home|備案': 12, '備案|A': 12, 'home|沒標': 12, '沒標|A': 12 });
  assert.deepEqual(onTheWayCandidates({ restPool: [shop('備案', 'zakka', BACKUP), shop('沒標')], day, home, plan, legFn: same, settings }).map((c) => c.poi.id), ['沒標', '備案']);
  // 標首選的不往前提：照繞路
  const first = tableLeg({ 'home|A': 20, 'home|首選': 13, '首選|A': 13, 'home|沒標': 12, '沒標|A': 12 });
  assert.deepEqual(onTheWayCandidates({ restPool: [shop('首選', 'zakka', { researchRank: 'first' }), shop('沒標')], day, home, plan, legFn: first, settings }).map((c) => c.poi.id), ['沒標', '首選']);
  // 備案不是門：只有它一家照拿；繞路超過 8 分的門照原本的繞路算（不因為是備案多算）
  assert.deepEqual(onTheWayCandidates({ restPool: [shop('近備案', 'zakka', BACKUP)], day, home, plan, legFn: leg, settings }).map((c) => c.poi.id), ['近備案']);
  const edge = tableLeg({ 'home|A': 20, 'home|備案': 14, '備案|A': 14 });
  assert.deepEqual(onTheWayCandidates({ restPool: [shop('備案', 'zakka', BACKUP)], day, home, plan, legFn: edge, settings }).map((c) => [c.poi.id, c.detourMin]), [['備案', 8]], '多繞剛好 8 分的備案照樣算順路');
});

test('排一天：路上兩家雜貨選物店繞路一樣、只再插得下一家——插的是沒標備案的那一家（標備案的那一家在知識庫裡排前面也一樣）', () => {
  // A 是他勾的雜貨選物店、B 是街區；C、D 都在 A → B 的路上（各走 3 分），同類一天最多 2 家，所以只插得下一家
  const leg = tableLeg({ 'home|A': 10, 'A|B': 10, 'home|B': 20, 'A|C': 3, 'C|B': 3, 'home|C': 12, 'A|D': 3, 'D|B': 3, 'home|D': 12, 'C|D': 1 });
  const C = shop('C', 'zakka', { dwellMin: 30, ...BACKUP }); const D = shop('D', 'zakka', { dwellMin: 30 });
  const plan = planTrip({ trip: tripOf(dayOf(['A', 'B'], { designated: ['A', 'B'] })), pois: { A: shop('A'), B: poi('B') }, rules, settings, country, kb, legFn: leg, restPool: [C, D] }).days[0].plan;
  assert.deepEqual(ids(plan), ['A', 'D', 'B'], `插的是沒標備案的 D：${ids(plan).join('→')}`);
  assert.deepEqual([plan.sequence[1].priority, plan.sequence[1].insertedBy], ['onway', 'engine']);
});

test('填空檔的候選：沒標備案的在前、標備案的在後，同一級照離空檔近的在前；兩家一樣合適時排進空檔的是沒標的', () => {
  const day = { date: THU, regionZones: ['town'], window: { startMin: 540, endMin: 1440 } };
  const seq = [{ poi: poi('A'), arriveMin: 540, startMin: 540, endMin: 600, waitMin: 0 }, { poi: poi('B', { hours: { thu: [['12:00', '23:00']] } }), arriveMin: 605, startMin: 720, endMin: 790, waitMin: 115 }];
  const plan = { sequence: seq, warnings: [{ ruleId: 'wait-at-door', code: 'soft', poiId: 'B', msg: '' }] };
  // 標備案的就在空檔中點上（0 公尺），沒標的兩家各離 110、330 公尺左右
  const pool = [shop('備案雜貨', 'zakka', BACKUP), poi('庭園', { category: 'garden', walkFactor: 0.5, lat: 38.263 }), shop('沒標雜貨', 'zakka', { lat: 38.261 }), shop('備案古著', 'vintage', { lat: 38.2605, ...BACKUP })];
  assert.deepEqual(fillCandidates({ restPool: pool, candidates: [], day, home, plan, settings }).map((c) => c.poi.id), ['沒標雜貨', '庭園', '備案雜貨', '備案古著']);
  // 備案不是門：只有它一家照拿
  assert.deepEqual(fillCandidates({ restPool: [pool[0]], candidates: [], day, home, plan, settings }).map((c) => c.poi.id), ['備案雜貨']);
  // 排一天：早的 11:00 關、晚開 12:00 才開，中間的空檔只塞得下一家（各待 60 分），兩家雜貨選物店一樣合適（位置、停留都一樣）——排進去的是沒標備案的那一家
  const early = poi('早的', { walkFactor: 0.5, hours: { thu: [['09:00', '11:00']] } });
  const late = poi('晚開', { walkFactor: 0.5, hours: { thu: [['12:00', '23:00']] } });
  const trip = tripOf(dayOf([early.id, late.id], { designated: [early.id, late.id] }));
  const planGap = (restPool) => planTrip({ trip, pois: { [early.id]: early, [late.id]: late }, rules, settings, country, kb, legFn: flat, restPool }).days[0].plan;
  const both = planGap([shop('備案雜貨', 'zakka', { dwellMin: 60, ...BACKUP }), shop('沒標雜貨', 'zakka', { dwellMin: 60 })]);
  // （填完之後另一家還順路，引擎會再把它當順路站插在後面——那是順路站的規矩，這裡只看填空檔的那一站是誰）
  assert.deepEqual(both.sequence.filter((s) => s.priority === 'filler').map((s) => [s.poi.id, s.insertedBy]), [['沒標雜貨', 'engine']], ids(both).join('→'));
  const only = planGap([shop('備案雜貨', 'zakka', { dwellMin: 60, ...BACKUP })]);
  assert.deepEqual(only.sequence.filter((s) => s.priority === 'filler').map((s) => s.poi.id), ['備案雜貨'], `只有備案那一家時照排：${ids(only).join('→')}`);
});

// ── 挪店之後補站、二選一的「或 B」：兩家沒勾的雜貨選物店，標備案的離得近（走 9 分）、沒標的遠一點（走 10 分）——
//    換一家的清單都列得到（多繞 ≤ 10），引擎不會自己把它們當順路站排進哪一天（多繞要 ≤ 8）
const A = poi('街區A'); const B = poi('街區B');
const zx = shop('雜貨甲'); const z1 = shop('雜貨一');
const nearBackup = shop('近的備案', 'zakka', BACKUP); const farPlain = shop('遠的沒標');
const FAR = { [nearBackup.id]: 9, [farPlain.id]: 10 };
const farLeg = (a, b) => ({ walkMin: Math.max(FAR[a?.id] ?? 5, FAR[b?.id] ?? 5), rideMin: 0, climbMin: 0, mode: 'walk' });
function twoDays(world) {
  const pois = Object.fromEntries(world.map((p) => [p.id, p]));
  const trip = tripOf({ date: THU, type: 'normal', picks: want(A, zx) }, { date: FRI, type: 'normal', picks: want(B, z1) });
  const planArgs = { rules, settings, country, kb, legFn: farLeg, restPool: world };
  const before = planTrip({ trip, pois, ...planArgs });
  return { pois, trip, planArgs, before };
}

test('挪店之後補站：空出來的雜貨選物店位置，沒標備案的排得進就補它（標備案的比較近、在清單上排前面也一樣）；只剩標備案的那一家時照補；換一家的清單先後照舊', () => {
  const world = [A, B, zx, z1, nearBackup, farPlain];
  const { pois, trip, planArgs, before } = twoDays(world);
  assert.ok(ids(before.days[1].plan).includes(z1.id) && before.days.every((d) => d.plan.sequence.every((s) => !s.insertedBy)), `挪之前：兩天都沒有引擎自己排的站：${before.days.map((d) => ids(d.plan).join('→')).join('｜')}`);
  // 那一站的換一家清單是列給他選的：照舊繞路少的在前（標備案的比較近，排前面）
  assert.deepEqual(swapCandidates({ plan: before.days[1].plan, stopId: z1.id, pool: world, legFn: farLeg, date: FRI, settings, day: before.days[1].day }).map((c) => c.poi.id).filter((id) => id !== zx.id), [nearBackup.id, farPlain.id]);
  const out = swapOutcome({ trip, date: THU, fromPoiId: zx.id, plan: before.days[0].plan, pois, planArgs, baseline: before })(z1);
  assert.equal(out.ok, true);
  assert.deepEqual(out.refills.map((r) => [r.date, r.stopId, r.fill?.id ?? null, r.kind]), [[FRI, z1.id, farPlain.id, 'pick']], '引擎補的是沒標備案的那一家');
  // 只剩標備案的那一家：照補（備案不是門）
  const lone = twoDays(world.filter((p) => p.id !== farPlain.id));
  const loneOut = swapOutcome({ trip: lone.trip, date: THU, fromPoiId: zx.id, plan: lone.before.days[0].plan, pois: lone.pois, planArgs: lone.planArgs, baseline: lone.before })(z1);
  assert.deepEqual(loneOut.refills.map((r) => [r.fill?.id ?? null, r.kind]), [[nearBackup.id, 'pick']]);
});

test('二選一的「或 B」（從還沒排的店裡挑的那一種）：沒標備案的先當 B，標備案的比較近也一樣；只有標備案的那一家時照出', () => {
  const choiceOn = (world) => {
    const { before } = twoDays(world);
    return (before.days[1].plan.choices ?? []).find((c) => c.poiId === z1.id) ?? null;
  };
  const both = choiceOn([A, B, zx, z1, nearBackup, farPlain]);
  assert.deepEqual([both?.source, both?.options], ['pool', [z1.id, farPlain.id]], JSON.stringify(both));
  const lone = choiceOn([A, B, zx, z1, nearBackup]);
  assert.deepEqual([lone?.source, lone?.options], ['pool', [z1.id, nearBackup.id]], JSON.stringify(lone));
});

test('多日分配：同一層、同樣星等的逛的店，沒標備案的先分；一天 2 家滿了留在候選池的是標備案的那一家（它離主行程一樣近、id 排最前面也一樣）', () => {
  const allocLegFn = makeLegFn({ walk: {}, settings, zoneLinks: KB.links });
  const like = (base, id, name, over = {}) => ({ ...base, id, name_zh: name, name_local: id, ...over });
  // 三家雜貨選物店都在海邊（只有一日遊那天去得到），非主題日一天最多 2 家
  const sea = (id, name, over = {}) => like(POIS.vint1, id, name, { category: 'zakka', zoneId: 'sea', ...over });
  const base = { shrinea: POIS.shrinea, gardeng: POIS.gardeng, templet: POIS.templet, templesea: POIS.templesea };
  const run = (extra) => allocateTrip({ trip: TRIP, pois: { ...base, ...extra }, kb: KB, country: COUNTRY, settings, rules, legFn: allocLegFn, options: { verify: false } });
  const r = run({ zsa: sea('zsa', '海邊雜貨甲', BACKUP), zsb: sea('zsb', '海邊雜貨乙'), zsc: sea('zsc', '海邊雜貨丙') });
  const placed = r.days.flatMap((d) => d.picks.map((p) => p.poiId)).filter((id) => id.startsWith('zs'));
  assert.deepEqual(placed.sort(), ['zsb', 'zsc'], `分進去的是沒標備案的兩家：${placed.join('、')}`);
  assert.deepEqual(r.unplaced.filter((u) => u.poiId.startsWith('zs')).map((u) => [u.poiId, u.reason]), [['zsa', '雜貨選物店一天 2 家滿了']]);
  // 備案不是門：位子夠的時候照分
  const two = run({ zsa: sea('zsa', '海邊雜貨甲', BACKUP), zsb: sea('zsb', '海邊雜貨乙') });
  assert.deepEqual(two.days.flatMap((d) => d.picks.map((p) => p.poiId)).filter((id) => id.startsWith('zs')).sort(), ['zsa', 'zsb']);
  // 星等還是先比（沒去過的跟五、六星並列最前，四星其次）：標備案的那一家沒評、另外兩家他評四星——先分的是沒評的那一家，備案排在星等之後
  const starred = run({ zsa: sea('zsa', '海邊雜貨甲', BACKUP), zsb: sea('zsb', '海邊雜貨乙', { my: { rating: 4 } }), zsc: sea('zsc', '海邊雜貨丙', { my: { rating: 4 } }) });
  assert.deepEqual(starred.days.flatMap((d) => d.picks.map((p) => p.poiId)).filter((id) => id.startsWith('zs')).sort(), ['zsa', 'zsb'], '沒評的備案先於四星的（星等之後才看備案）');
});

test('同一天勾三家雜貨選物店、三家一樣想去也一樣順路：排不進的是標備案的那一家（它勾在最前面也一樣）；他標的想去／可去先看——標備案的那一家是想去、另外兩家是可去時留下的是它', () => {
  const shops = [shop('甲', 'zakka', BACKUP), shop('乙'), shop('丙')];
  const pois = Object.fromEntries(shops.map((p) => [p.id, p]));
  const run = (picks) => planTrip({ trip: tripOf(dayOf(picks)), pois, rules, settings, country, kb, legFn: flat, restPool: shops }).days[0].plan;
  const same = run(want(...shops));
  assert.deepEqual(same.dropped.map((x) => x.poi.id), ['甲'], `排進去的：${ids(same).join('→')}`);
  assert.match(same.dropped[0].reason, /同類的店一天最多 2 家、勾了 3 家/);
  const ranked = run([{ poiId: '甲', priority: 'want' }, { poiId: '乙', priority: 'maybe' }, { poiId: '丙', priority: 'maybe' }]);
  assert.ok(ids(ranked).includes('甲'), `想去的備案留著：${ids(ranked).join('→')}`);
  assert.equal(ranked.dropped.length, 1);
  assert.notEqual(ranked.dropped[0].poi.id, '甲');
});

test('不動的幾處：咖啡廳、吃的、一般的店標備案，順路站與填空檔的候選照舊照遠近排；換一家清單繞路一樣時照舊首選在前、備案在後，繞路不一樣照繞路', () => {
  const day = { date: THU, regionZones: ['town'], window: { startMin: 540, endMin: 1440 } };
  // 順路站的候選：一般的店、書店標備案，照繞路排（咖啡廳、吃的是恢復站，本來就不當順路站）
  const leg = tableLeg({ 'home|A': 20, 'home|店備案': 10, '店備案|A': 11, 'home|書店備案': 11, '書店備案|A': 11, 'home|唱片': 12, '唱片|A': 12 });
  const onway = onTheWayCandidates({ restPool: [shop('唱片', 'record'), shop('書店備案', 'bookstore', BACKUP), shop('店備案', 'store', BACKUP)], day, home, plan: { sequence: [{ poi: poi('A') }] }, legFn: leg, settings });
  assert.deepEqual(onway.map((c) => c.poi.id), ['店備案', '書店備案', '唱片']);
  // 填空檔的候選：咖啡廳、吃的、一般的店標備案，照離空檔近的在前
  const seq = [{ poi: poi('A'), arriveMin: 540, startMin: 540, endMin: 600, waitMin: 0 }, { poi: poi('B', { hours: { thu: [['12:00', '23:00']] } }), arriveMin: 605, startMin: 720, endMin: 790, waitMin: 115 }];
  const plan = { sequence: seq, warnings: [{ ruleId: 'wait-at-door', code: 'soft', poiId: 'B', msg: '' }] };
  const fill = fillCandidates({ restPool: [shop('遠的街區', 'street', { lat: 38.263 }), shop('咖啡備案', 'cafe', { recovery: true, ...BACKUP }), shop('食堂備案', 'food', { recovery: true, lat: 38.2605, ...BACKUP }), shop('店備案', 'store', { lat: 38.261, ...BACKUP })], candidates: [], day, home, plan, settings });
  assert.deepEqual(fill.map((c) => c.poi.id), ['咖啡備案', '食堂備案', '店備案', '遠的街區']);
  // 換一家的清單（engine/swap.js）：繞路一樣時首選、沒標、備案；繞路不一樣時照繞路——咖啡廳與雜貨選物店都一樣（列給他選的，不是引擎挑的）
  for (const category of ['cafe', 'zakka']) {
    const cur = shop('現在這家', category); const sPlan = { sequence: [{ poi: poi('A'), startMin: 540, endMin: 600, dwellMin: 60 }, { poi: cur, startMin: 610, endMin: 655, dwellMin: 45 }] };
    const sameDetour = [shop('備案', category, BACKUP), shop('沒標', category), shop('首選', category, { researchRank: 'first' })];
    assert.deepEqual(swapCandidates({ plan: sPlan, stopId: cur.id, pool: sameDetour, legFn: flat, date: THU, settings, meal: null }).map((c) => c.poi.id), ['首選', '沒標', '備案'], category);
    const nearer = tableLeg({ 'A|備案': 3, 'A|沒標': 6, 'A|現在這家': 5 });
    assert.deepEqual(swapCandidates({ plan: sPlan, stopId: cur.id, pool: [shop('沒標', category), shop('備案', category, BACKUP)], legFn: nearer, date: THU, settings, meal: null }).map((c) => c.poi.id), ['備案', '沒標'], `${category}：備案比較近就排前面`);
  }
  // 多日分配：標備案的咖啡廳照舊不主動分（留池理由那一句不變）
  const allocLegFn = makeLegFn({ walk: {}, settings, zoneLinks: KB.links });
  const cafeBackup = { ...POIS.cafe2, id: 'cafeb', name_zh: '備案喫茶', name_local: 'cafeb', researchRank: 'backup' };
  const r = allocateTrip({ trip: TRIP, pois: { shrinea: POIS.shrinea, gardeng: POIS.gardeng, templet: POIS.templet, templesea: POIS.templesea, cafeb: cafeBackup }, kb: KB, country: COUNTRY, settings, rules, legFn: allocLegFn, options: { verify: false } });
  assert.deepEqual(r.unplaced.filter((u) => u.poiId === 'cafeb').map((u) => u.reason), ['研究標備案／保底的咖啡廳不主動排']);
});
