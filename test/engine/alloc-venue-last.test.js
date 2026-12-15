// 2026-12-15：有標意義的館所（博物館、美術館、海生館、動物園）在多日分配裡自成一層「館所」——別的都分完了才分、分進去標「可去」。
// 依據：文件倉庫 12-05 主控決策檔 Q 節 Q1 第 4 點（推導；原話是 #215 的 12-08 補充「具有全國或當地的代表性」，怎麼排是推導：有時間、順路才排）。
// 12-08 那一版把它們跟六星、別的意義類一起放第③層（最先分、標想去）：主控在真資料上量到兩家市中心的小美術館一標就擠掉三家他原本排得進的店、九家換天。
// 不變的：他評六星的館所照舊③、需求單點名的照舊②、沒有標意義的照舊不進候選池（passBy 那道門）、不是館所的意義類點照舊③；
//   單日引擎（手機上重排）照舊一律不拿館所（test/engine/venue-pass-by.test.js）。程式只看知識庫的 significance 與 significanceSource 兩個欄位有沒有值，不看是哪一種意義。
// 當日區域多算指定站所在的區（Q1 第 9 點）在 test/engine/alloc-region-skeleton.test.js。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allocateTrip, levelOf, poolGatesOf, LEVEL_NAMES } from '../../src/engine/allocate.js';
import { PASS_BY_CATEGORIES } from '../../src/rules/_helpers.js';
import { loadRules } from '../../src/rules/index.js';
import { BUILTIN } from '../../src/rules/builtin.js';
import { makeLegFn } from '../../src/geo/matrix.js';
import rulesJson from '../../src/rules.json' with { type: 'json' };
import { POIS, KB, COUNTRY, TRIP } from '../fixtures/alloc-world.js';

const rules = loadRules(BUILTIN, rulesJson.rules);
const settings = rulesJson.settings;
const legFn = makeLegFn({ walk: {}, settings, zoneLinks: KB.links });
const SIG = { significance: 'heritage', significanceSource: '國寶名錄' };
const like = (base, id, name, over = {}) => ({ ...base, id, name_zh: name, name_local: id, ...over });
const sigMuseum = like(POIS.gardeng, 'mussig', '國寶博物館', { category: 'museum', ...SIG });
const plainMuseum = like(POIS.gardeng, 'musplain', '順路博物館', { category: 'museum' });
const sixStarMuseum = like(POIS.gardeng, 'mussix', '六星博物館', { category: 'museum', my: { rating: 6 } });
const sigShrine = like(POIS.gardeng, 'shrinesig', '國寶神社', { category: 'shrine', ...SIG });

// 只有一天的旅程（小世界的 08-14：主行程小鎮庭園、指定站小鎮寺，骨架 2 站），站數上限用設定壓小——「那天剩幾個位子」數得出來
const ONE_DAY = { ...TRIP, days: [TRIP.days[1]] };
const SKELETON = { gardeng: POIS.gardeng, templet: POIS.templet };
const alloc = (extra, max, over = {}) => allocateTrip({
  trip: ONE_DAY, pois: { ...SKELETON, ...extra }, kb: KB, country: COUNTRY, settings: { ...settings, allocTargetStops: max, allocMaxStops: max }, rules, legFn, options: { verify: false }, ...over,
});
const picksOf = (r) => r.days[0].picks.map((p) => `${p.poiId}:${p.priority}`);
const reportPick = (r, id) => r.report.days.flatMap((d) => d.picks).find((p) => p.poiId === id);

test('館所那一層：有標意義的館所四類（意義有值、也有出處）不算第③層，自成一層「館所」；是哪一種意義不看；六星的照舊③、需求單點名的照舊②、不是館所的意義類照舊③', () => {
  assert.equal(LEVEL_NAMES.venue, '館所');
  for (const category of PASS_BY_CATEGORIES) {
    for (const significance of ['heritage', 'representative', 'origin']) {
      const lv = levelOf({ ...sigMuseum, category, significance });
      assert.deepEqual([lv.level, lv.why], ['venue', `有標意義的館所（${significance}），最後才分`], `${category}／${significance}`);
    }
    // 只有店家自述（沒有出處）、出處有但意義是空的：不算有意義——照舊是順路看的館所，連池都不進（下面另一條）
    assert.equal(levelOf({ ...sigMuseum, category, significanceSource: null }).level, 'rest', `${category}：沒有出處`);
    assert.equal(levelOf({ ...sigMuseum, category, significance: '' }).level, 'rest', `${category}：意義是空的`);
    // 他評六星的照舊③（原話 #39「六星下次必須再次造訪」），有沒有另外標意義都一樣
    assert.deepEqual(levelOf({ ...sixStarMuseum, category }), { level: 3, why: '六星' }, `${category}：六星`);
    assert.deepEqual(levelOf({ ...sixStarMuseum, category, ...SIG }), { level: 3, why: '六星' }, `${category}：六星又有意義`);
    // 需求單點名的照舊②（總則 3：點名的一律排）
    assert.equal(levelOf({ ...sigMuseum, category }, { go: ['國寶博物館'], buy: [] }).level, 2, `${category}：需求單點名`);
  }
  // 不是館所的意義類點照舊③
  for (const category of ['shrine', 'temple', 'garden', 'food', 'vintage', 'zakka', 'store', 'venue', 'spot']) {
    assert.deepEqual(levelOf({ ...sigShrine, category }), { level: 3, why: '意義類（heritage）' }, category);
  }
});

test('有標意義的博物館跟古著店搶同一天最後一個位子：古著店贏——館所最後才分；博物館留在候選池、理由是站數滿、層級標「館所」', () => {
  const r = alloc({ mussig: sigMuseum, vint1: POIS.vint1 }, 3);
  assert.deepEqual(picksOf(r), ['gardeng:must', 'templet:want', 'vint1:maybe']);
  assert.deepEqual(r.unplaced, [{ poiId: 'mussig', name: '國寶博物館', category: 'museum', level: 'venue', reason: '站數滿（上限 3）' }]);
  assert.deepEqual(r.report.pool.byLevel, { rest: 1, venue: 1 }, '過門的兩家各在哪一層');
  // 四類都一樣；是哪一種意義不看
  for (const category of PASS_BY_CATEGORIES) {
    const x = alloc({ mussig: { ...sigMuseum, category, significance: 'representative' }, vint1: POIS.vint1 }, 3);
    assert.deepEqual(picksOf(x), ['gardeng:must', 'templet:want', 'vint1:maybe'], category);
  }
  // 位子只剩一個、候選只有它：照排（最後才分不是不分）
  assert.deepEqual(picksOf(alloc({ mussig: sigMuseum }, 3)), ['gardeng:must', 'templet:want', 'mussig:maybe']);
});

test('那天還有位子：有標意義的博物館排進去、標「可去」（不是想去），排在其餘那一層的店後面；報告認得這一層（每天幾站、那一站的層級與理由）', () => {
  const r = alloc({ mussig: sigMuseum, vint1: POIS.vint1 }, 4);
  assert.deepEqual(picksOf(r), ['gardeng:must', 'templet:want', 'vint1:maybe', 'mussig:maybe']);
  assert.deepEqual(r.unplaced, []);
  const p = reportPick(r, 'mussig');
  assert.deepEqual([p.level, p.priority, p.why], ['venue', 'maybe', '有標意義的館所（heritage），最後才分']);
  assert.deepEqual(r.report.days[0].counts, { skeleton: 2, rest: 1, venue: 1, total: 4 });
  // 寫回旅程檔的那一筆只有 poiId 與 priority（跟其餘那一層的店一樣；不帶順路購買、不裁停留）
  assert.deepEqual(r.days[0].picks.at(-1), { poiId: 'mussig', priority: 'maybe' });
});

test('沒有標意義的館所照舊不進候選池（有位子也不分、不在「留在候選池」裡）；只有店家自述的也不進', () => {
  assert.deepEqual(poolGatesOf(plainMuseum), ['passBy']);
  assert.deepEqual(poolGatesOf(sigMuseum), [], '有標意義的過門');
  const selfSaid = { ...plainMuseum, id: 'musself', name_zh: '自述博物館', significance: 'heritage' };
  const r = alloc({ musplain: plainMuseum, musself: selfSaid, vint1: POIS.vint1 }, 8);
  assert.deepEqual(picksOf(r), ['gardeng:must', 'templet:want', 'vint1:maybe']);
  assert.deepEqual(r.unplaced, []);
  assert.deepEqual(r.report.pool.byLevel, { rest: 1 });
});

test('他評六星的館所照舊第③層：跟古著店搶最後一個位子是它贏、標想去；需求單點名的館所照舊第②層：一樣先分、標想去', () => {
  const six = alloc({ mussix: sixStarMuseum, vint1: POIS.vint1 }, 3);
  assert.deepEqual(picksOf(six), ['gardeng:must', 'templet:want', 'mussix:want']);
  assert.deepEqual(six.unplaced.map((u) => [u.poiId, u.reason]), [['vint1', '站數滿（上限 3）']]);
  assert.deepEqual([reportPick(six, 'mussix').level, reportPick(six, 'mussix').why], [3, '六星']);
  const brief = { persons: [{ isMe: true, go: { designated: ['國寶博物館'] }, buy: { own: [] } }], errands: [] };
  const named = alloc({ mussig: sigMuseum, vint1: POIS.vint1 }, 3, { brief });
  assert.deepEqual(picksOf(named), ['gardeng:must', 'templet:want', 'mussig:want']);
  assert.deepEqual([reportPick(named, 'mussig').level, reportPick(named, 'mussig').why], [2, '需求單點名「國寶博物館」']);
  // 沒有標意義的館所被點名：照舊蓋過順路看那道門、第②層（12-05 的行為）
  const namedPlain = alloc({ musplain: plainMuseum, vint1: POIS.vint1 }, 3, { brief: { persons: [{ isMe: true, go: { designated: ['順路博物館'] }, buy: { own: [] } }], errands: [] } });
  assert.deepEqual(picksOf(namedPlain), ['gardeng:must', 'templet:want', 'musplain:want']);
});

test('不是館所的意義類點照舊第③層：國寶神社跟古著店搶最後一個位子是神社贏、標想去；同一天還有館所時，先後是 ③ → 其餘 → 館所', () => {
  const r = alloc({ shrinesig: sigShrine, vint1: POIS.vint1 }, 3);
  assert.deepEqual(picksOf(r), ['gardeng:must', 'templet:want', 'shrinesig:want']);
  assert.deepEqual(r.unplaced.map((u) => [u.poiId, u.reason]), [['vint1', '站數滿（上限 3）']]);
  const all = alloc({ mussig: sigMuseum, vint1: POIS.vint1, shrinesig: sigShrine }, 8);
  assert.deepEqual(picksOf(all), ['gardeng:must', 'templet:want', 'shrinesig:want', 'vint1:maybe', 'mussig:maybe']);
  assert.deepEqual(all.report.pool.byLevel, { 3: 1, rest: 1, venue: 1 });
});

test('他原本勾了有標意義的博物館、這次那天滿了沒排進去：「原本勾了、這次沒排」那一欄照它留在候選池的理由寫（不是哪一道門擋的）；有位子時排進去就不在那一欄', () => {
  const trip = { ...ONE_DAY, days: [{ ...ONE_DAY.days[0], picks: [{ poiId: 'mussig', priority: 'want' }] }] };
  const full = alloc({ mussig: sigMuseum, vint1: POIS.vint1 }, 3, { trip });
  assert.deepEqual(full.report.pickedNotPlaced, [{ date: '2026-08-14', poiId: 'mussig', name: '國寶博物館', reason: '站數滿（上限 3）' }]);
  const room = alloc({ mussig: sigMuseum, vint1: POIS.vint1 }, 4, { trip });
  assert.deepEqual(room.report.pickedNotPlaced, []);
  assert.deepEqual(picksOf(room).at(-1), 'mussig:maybe', '他原本勾的是想去；骨架以外的勾選整批換成這次分的，館所那一層標可去');
});

// 小世界四天（含單日引擎驗證）在 12-15 改之前的分配結果：這個世界沒有任何有標意義的館所（兩家館所都沒標、另有一家有標意義的神社）。
// 期望值是在改之前的程式上跑出來抄的（每天 [poiId:想去程度]，含骨架）；改了「館所最後才分」「當日區域多算指定站所在的區」之後要逐站相同。
const BEFORE = [
  ['2026-08-13', ['shrinea:must', 'foodl:maybe', 'foodd:maybe', 'barn2:maybe', 'cafe3:maybe', 'street1:maybe', 'vint2:maybe']],
  ['2026-08-14', ['gardeng:must', 'templet:want', 'barn1:maybe', 'cafe1:maybe', 'foodsweet:maybe', 'street2:maybe', 'vint1:maybe']],
  ['2026-08-15', ['templesea:must', 'foodsea:maybe', 'cafesea:maybe']],
  ['2026-08-16', ['shrinesig:want', 'foodx:maybe', 'itema2:maybe', 'cafe2:maybe']],
];

test('沒有任何館所被標意義的世界：分配結果跟改之前逐站相同（每一天哪幾站、先後、想去程度；留在候選池的那幾家也一樣）', () => {
  const pois = { ...POIS, musplain: plainMuseum, zooplain: like(POIS.gardeng, 'zooplain', '順路動物園', { category: 'zoo', dwellMin: 150 }), shrinesig: sigShrine };
  const r = allocateTrip({ trip: TRIP, pois, kb: KB, country: COUNTRY, settings, rules, legFn });
  assert.deepEqual(r.days.map((d) => [d.date, d.picks.map((p) => `${p.poiId}:${p.priority}`)]), BEFORE);
  assert.deepEqual(r.unplaced.map((u) => u.poiId), ['foodback', 'barn3', 'depts', 'street3', 'closedpoi', 'far1', 'evente', 'itema1']);
  assert.deepEqual(r.report.pool.byLevel, { 3: 1, 4: 2, rest: 22 }, '沒有館所那一層');
  assert.deepEqual(r.report.days.map((d) => d.regionZones), [['town', 'hill'], ['town', 'hill'], ['sea'], ['town']], '每天的當日區域也沒變');
});
