// 2026-12-15：多日分配的「當日區域」多算那一天骨架裡每一站所在的區（主行程、指定站、固定時段的站）。
// 依據：文件倉庫 12-05 主控決策檔 Q 節 Q1 第 9 點（推導）。原本只看據點圈與主行程圈：他那天指定要去的站在別的區時，那一區的候選（就在指定站旁邊）
//   會被「不在當日區域」擋掉——主控在真資料上量到的是某一天指定了別區的一座神社、同一區的兩家博物館卻進不了那一天。
// 做法（regionZonesFor 的 skeletonPois；設計與理由寫在那個函式的註解）：
//   只加那一站所在的那一區（不加它的步行圈、不加直達的區——那是主行程才有的圈）；抵達日、離境日一樣加（他指定了就會去）；
//   一日遊那天據點步行圈裡的骨架站不加——那天白天人在外地，據點圈照舊只給回城後的夜間站與晚餐（原話 #189、#190 那兩條的判法都靠「據點圈不在當日區域」）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allocateTrip, regionZonesFor, zoneGraph } from '../../src/engine/allocate.js';
import { loadRules } from '../../src/rules/index.js';
import { BUILTIN } from '../../src/rules/builtin.js';
import { makeLegFn } from '../../src/geo/matrix.js';
import rulesJson from '../../src/rules.json' with { type: 'json' };
import { POIS, KB, COUNTRY, TRIP, HOME } from '../fixtures/alloc-world.js';

const rules = loadRules(BUILTIN, rulesJson.rules);
const settings = rulesJson.settings;
const legFn = makeLegFn({ walk: {}, settings, zoneLinks: KB.links });
const graph = zoneGraph({ kb: KB });
const like = (base, id, name, over = {}) => ({ ...base, id, name_zh: name, name_local: id, ...over });
/** 遠方（搭車 65 分的那一區）的一座神社：拿來當「主行程以外的指定站」。 */
const farShrine = like(POIS.far1, 'farshrine', '遠方神社', { category: 'shrine', walkFactor: 0.5 });
const zonesOf = (args) => regionZonesFor({ home: HOME, graph, settings, ...args }).zones;
const alloc = (trip, pois, over = {}) => allocateTrip({ trip, pois, kb: KB, country: COUNTRY, settings, rules, legFn, options: { verify: false }, ...over });
const dayOf = (r, date) => r.days.find((d) => d.date === date).picks.map((p) => p.poiId);
const reasonOf = (r, id) => r.unplaced.find((u) => u.poiId === id)?.reason ?? null;

test('regionZonesFor：那一天骨架裡每一站所在的區都算進當日區域（接在原本那幾區後面、不重複）；只加那一區，不加它走路相鄰的區；沒給骨架就是原本的樣子', () => {
  const before = zonesOf({ day: { type: 'normal' }, anchorPoi: POIS.gardeng });
  assert.deepEqual(before, ['town', 'hill'], '原本：據點圈 ∪ 主行程圈');
  assert.deepEqual(zonesOf({ day: { type: 'normal' }, anchorPoi: POIS.gardeng, skeletonPois: [] }), before);
  // 主行程在小鎮、另外指定了一站在遠方：遠方那一區算進來
  assert.deepEqual(zonesOf({ day: { type: 'normal' }, anchorPoi: POIS.gardeng, skeletonPois: [POIS.gardeng, POIS.templet, farShrine] }), ['town', 'hill', 'far']);
  // 骨架都在原本的區域裡：不變、不重複
  assert.deepEqual(zonesOf({ day: { type: 'normal' }, anchorPoi: POIS.gardeng, skeletonPois: [POIS.gardeng, POIS.templet, POIS.shrinea] }), before);
  // 沒有主行程的日子（據點圈）也加；沒有區的站、空的不算
  assert.deepEqual(zonesOf({ day: { type: 'normal' }, anchorPoi: null, skeletonPois: [farShrine, { id: 'nozone' }, null] }), ['town', 'hill', 'far']);
  // 只加那一站所在的那一區：c 跟 d 走路 5 分相鄰，指定站在 c，d 不算
  const g = zoneGraph({ kb: { links: { 'a|b': { mode: 'walk', rideMin: 0, walkMin: 10 }, 'c|d': { mode: 'walk', rideMin: 0, walkMin: 5 }, 'a|c': { mode: 'bus', rideMin: 40, walkMin: 5 } } } });
  assert.deepEqual(regionZonesFor({ day: { type: 'normal' }, home: { zoneId: 'a' }, anchorPoi: null, graph: g, settings, skeletonPois: [{ id: 'x', zoneId: 'c' }] }).zones, ['a', 'b', 'c']);
});

test('多日分配：主行程以外的指定站在別的區——那一區的候選過得了「當日區域」那一關、分進那一天；沒指定的日子照舊進不去', () => {
  const pois = { shrinea: POIS.shrinea, gardeng: POIS.gardeng, templet: POIS.templet, templesea: POIS.templesea, farshrine: farShrine, far1: POIS.far1, street1: POIS.street1 };
  // 原本的旅程檔：遠方小屋哪一天都不在當日區域
  const plain = alloc(TRIP, pois);
  assert.equal(reasonOf(plain, 'far1'), '不在當日區域');
  assert.equal(reasonOf(plain, 'farshrine'), '不在當日區域');
  // 08-14 多指定一站遠方神社（主行程還是小鎮庭園）：遠方那一區算進 08-14 的當日區域，遠方小屋分進 08-14
  const trip = { ...TRIP, days: TRIP.days.map((d) => (d.date === '2026-08-14' ? { ...d, designated: ['templet', 'farshrine'] } : d)) };
  const r = alloc(trip, pois);
  assert.deepEqual(r.report.days.map((d) => d.regionZones), [['town', 'hill'], ['town', 'hill', 'far'], ['sea'], ['town']]);
  assert.ok(dayOf(r, '2026-08-14').includes('far1'), `遠方小屋分進 08-14：${JSON.stringify(r.days.map((d) => d.picks.map((p) => p.poiId)))}`);
  assert.equal(reasonOf(r, 'far1'), null);
  for (const date of ['2026-08-13', '2026-08-15', '2026-08-16']) assert.ok(!dayOf(r, date).includes('far1'), `${date} 沒有遠方小屋`);
  // 固定時段的站也是骨架：08-13 有一場釘在遠方的活動（不是主行程、沒寫進指定站），遠方那一區一樣算進那天
  const fixedTrip = { ...TRIP, days: TRIP.days.map((d) => (d.date === '2026-08-13' ? { ...d, picks: [...d.picks.filter((p) => p.poiId !== 'far1'), { poiId: 'farshrine', priority: 'must', fixedWindow: { start: '14:00', end: '15:00' } }] } : d)) };
  const fixed = alloc(fixedTrip, pois);
  assert.deepEqual(fixed.report.days[0].regionZones, ['town', 'hill', 'far']);
  assert.ok(dayOf(fixed, '2026-08-13').includes('far1'), `遠方小屋分進 08-13：${JSON.stringify(fixed.unplaced)}`);
});

test('一日遊照舊只拿主行程那一區與路上：據點步行圈裡的骨架站不把據點圈算進來（回城後的夜間站與晚餐照舊走各自的判法）；外地別的區的指定站照加', () => {
  // 原本的樣子：主行程在海邊，當日區域只有海邊；據點圈另外記成回城後可去的範圍
  const base = regionZonesFor({ day: { type: 'normal', dayTrip: true }, home: HOME, anchorPoi: POIS.templesea, graph, settings, skeletonPois: [POIS.templesea] });
  assert.deepEqual(base, { zones: ['sea'], nightZones: ['town', 'hill'] });
  // 那天另外指定了一站在小鎮（據點那一區）、一站在山丘（走路相鄰）：當日區域不變
  const withTown = regionZonesFor({ day: { type: 'normal', dayTrip: true }, home: HOME, anchorPoi: POIS.templesea, graph, settings, skeletonPois: [POIS.templesea, POIS.templet, POIS.shrinea] });
  assert.deepEqual(withTown, { zones: ['sea'], nightZones: ['town', 'hill'] });
  // 指定站在外地的另一區：照加
  assert.deepEqual(zonesOf({ day: { type: 'normal', dayTrip: true }, anchorPoi: POIS.templesea, skeletonPois: [POIS.templesea, farShrine] }), ['sea', 'far']);
  // 分配：只有一日遊那一天、指定站小鎮寺在據點——小鎮的街區照舊不在當日區域、只供午餐的小鎮食堂不會被當成那天的午餐；
  // 小鎮的酒吧照舊當回城後的夜間站、小鎮的晚餐食堂照舊當回城後的晚餐（理由欄寫回到市區才吃）
  const trip = { ...TRIP, days: [{ ...TRIP.days[2], designated: ['templet'] }] };
  const pois = { templesea: POIS.templesea, templet: POIS.templet, street1: POIS.street1, foodl: POIS.foodl, foodd: POIS.foodd, barn1: POIS.barn1, foodsea: POIS.foodsea };
  const r = alloc(trip, pois);
  assert.deepEqual(r.report.days[0].regionZones, ['sea']);
  assert.deepEqual(r.report.days[0].nightZones, ['town', 'hill']);
  assert.equal(reasonOf(r, 'street1'), '不在當日區域');
  // 午餐食堂（小鎮，11:00–14:00 才開）：據點附近的店那天只當晚餐，晚餐已經是晚餐食堂——它沒有被當成那天的午餐
  assert.equal(reasonOf(r, 'foodl'), '晚餐有了（一日遊那天據點附近的店只當晚餐）');
  const picks = r.report.days[0].picks;
  assert.deepEqual(picks.filter((p) => p.level !== 'skeleton').map((p) => [p.poiId, p.slot]), [['foodsea', 'lunch'], ['foodd', 'dinner'], ['barn1', 'night']]);
  assert.match(picks.find((p) => p.poiId === 'foodd').why, /一日遊回到市區才吃/);
});

test('抵達日照舊是據點步行圈：沒有骨架站、骨架站都在圈裡時一區不多；指定站在圈外才多那一區', () => {
  assert.deepEqual(zonesOf({ day: { type: 'arrival' }, anchorPoi: null }), ['town', 'hill']);
  assert.deepEqual(zonesOf({ day: { type: 'arrival' }, anchorPoi: null, skeletonPois: [POIS.templet, POIS.shrinea] }), ['town', 'hill']);
  assert.deepEqual(zonesOf({ day: { type: 'arrival' }, anchorPoi: null, skeletonPois: [POIS.templet, POIS.templesea] }), ['town', 'hill', 'sea']);
  // 抵達日有主行程時也一樣：主行程是骨架站，只多它所在的那一區；它走路相鄰的區（c 旁邊的 d）照舊不拿——抵達日沒有主行程圈。對照：普通日才拿
  const g = zoneGraph({ kb: { links: { 'a|b': { mode: 'walk', rideMin: 0, walkMin: 10 }, 'c|d': { mode: 'walk', rideMin: 0, walkMin: 5 }, 'a|c': { mode: 'bus', rideMin: 40, walkMin: 5 } } } });
  const anchorC = { id: 'x', zoneId: 'c' };
  const zonesG = (type) => regionZonesFor({ day: { type }, home: { zoneId: 'a' }, anchorPoi: anchorC, graph: g, settings, skeletonPois: [anchorC] }).zones;
  assert.deepEqual(zonesG('arrival'), ['a', 'b', 'c']);
  assert.deepEqual(zonesG('normal'), ['a', 'b', 'c', 'd']);
  // 分配：抵達日沒有骨架站——海邊的候選照舊不在當日區域、小鎮與山丘的照分
  const trip = { ...TRIP, days: [{ date: '2026-08-13', type: 'arrival', arriveAirportMin: 12 * 60, picks: [] }] };
  const r = alloc(trip, { street1: POIS.street1, shrinea: POIS.shrinea, cafesea: POIS.cafesea });
  assert.deepEqual(r.report.days[0].regionZones, ['town', 'hill']);
  assert.deepEqual(dayOf(r, '2026-08-13').sort(), ['shrinea', 'street1']);
  assert.equal(reasonOf(r, 'cafesea'), '不在當日區域');
});

test('離境日照舊只拿據點那一區（走路相鄰的區也不拿）：沒有骨架站、骨架站在據點那一區時不變；指定站在別的區才多那一區', () => {
  assert.deepEqual(zonesOf({ day: { type: 'departure' }, anchorPoi: null }), ['town']);
  assert.deepEqual(zonesOf({ day: { type: 'departure' }, anchorPoi: null, skeletonPois: [POIS.templet] }), ['town']);
  assert.deepEqual(zonesOf({ day: { type: 'departure' }, anchorPoi: null, skeletonPois: [POIS.templet, POIS.shrinea] }), ['town', 'hill']);
  // 分配：離境日沒有骨架站——山丘（走路 10 分）的候選照舊不在當日區域
  const depart = { ...TRIP, days: [TRIP.days[3]] };
  const pois = { street1: POIS.street1, hillshop: like(POIS.street1, 'hillshop', '山丘街區', { zoneId: 'hill' }), shrinea: POIS.shrinea };
  const plain = alloc(depart, pois);
  assert.deepEqual(plain.report.days[0].regionZones, ['town']);
  assert.deepEqual(dayOf(plain, '2026-08-16'), ['street1']);
  assert.equal(reasonOf(plain, 'hillshop'), '不在當日區域');
  // 離境日指定了山丘神社：山丘那一區算進來，山丘街區過得了區域那一關
  const picked = alloc({ ...depart, days: [{ ...depart.days[0], designated: ['shrinea'] }] }, pois);
  assert.deepEqual(picked.report.days[0].regionZones, ['town', 'hill']);
  assert.ok(dayOf(picked, '2026-08-16').includes('hillshop'), JSON.stringify(picked.unplaced));
});
