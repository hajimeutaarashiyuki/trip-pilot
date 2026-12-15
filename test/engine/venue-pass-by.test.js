// 2026-12-05：館所四類「順路看」與雜貨選物店在引擎、多日分配器裡怎麼排（店型怎麼認、各張表在 test/data/venue-types.test.js）。
// 館所（博物館、美術館、海生館、動物園）12-08 起分兩個判斷式（主控 12-08 的裁決 L9c 第 2 點，推導）：
//   單日引擎自己挑店的三處——填空檔、順路站、挪店之後補站——只看店型（passByVenue），四類一律不拿，有沒有意義、是不是六星都一樣；
//   多日分配器照舊看 passByOnly：沒有標意義、沒評六星的不放進候選池；六星的照第③層分；有意義的（significance 有值而且有出處）12-15 起自成一層「館所」、
//   別的都分完了才分、標可去（主控決策檔 Q 節 Q1 第 4 點；細的在 test/engine/alloc-venue-last.test.js），停留照舊完整。
//   走廊清單與換一家的清單照列，他勾的、需求單點名的照一般的站排（升級成站由端對端 e2e/venue-types.spec.mjs 驗）。
// 雜貨選物店整套照古著店：非主題日一天最多 2 家（順路站也算）、算進逛店連跑、可以當主題日；研究標「備案」只影響先後，不擋它被排、被插（先後在 test/engine/backup-last.test.js）。
// 多日分配的報告「原本勾了、這次沒排」（report.pickedNotPlaced，12-08）也在這一檔。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planTrip, fillCandidates, onTheWayCandidates, engineMayInsert, corridorEligible } from '../../src/engine/trip.js';
import { allocateTrip, poolGatesOf, poolEligible, NAMED_BYPASS, levelOf } from '../../src/engine/allocate.js';
import { passByOnly, passByVenue, PASS_BY_CATEGORIES, researchRank } from '../../src/rules/_helpers.js';
import { loadRules } from '../../src/rules/index.js';
import { BUILTIN } from '../../src/rules/builtin.js';
import { makeLegFn } from '../../src/geo/matrix.js';
import rulesJson from '../../src/rules.json' with { type: 'json' };
import { POIS, KB, COUNTRY, TRIP } from '../fixtures/alloc-world.js';
import { stop, ctx, run, warnOf } from '../rules/_fixtures.js';

const rules = loadRules(BUILTIN, rulesJson.rules);
const settings = rulesJson.settings;
const country = { mealSlots: { lunch: ['11:30', '13:30'], dinner: ['18:00', '20:30'] }, nightSlot: ['20:00', '24:00'], climate: { summerMonths: [6, 7, 8, 9] }, utcOffsetMin: 540 };
const kb = { zones: { town: { environment: 'town', lat: 38.26, lng: 140.87 } } };
const ALL = { thu: [['09:00', '23:00']], fri: [['09:00', '23:00']] };   // 2026-08-13 是週四、08-14 週五
const poi = (id, over = {}) => ({ id, name_zh: id, category: 'street', walkFactor: 1, recovery: false, cafeLike: false, climbMin: 0, zoneId: 'town', hours: ALL, dwellMin: 70, daylightOnly: false, lat: 38.26, lng: 140.87, ...over });
const home = { id: 'home', name_zh: '飯店', zoneId: 'town', lat: 38.26, lng: 140.87 };
const flat = () => ({ walkMin: 5, rideMin: 0, climbMin: 0 });
const ids = (plan) => plan.sequence.map((s) => s.poi.id);

/** 有憑據的意義（知識庫欄位 significance＋significanceSource；跟多日分配器分第③層看的是同一組）。 */
const SIG = { significance: 'heritage', significanceSource: '國寶名錄' };
const venue = (id, category = 'museum', over = {}) => poi(id, { category, walkFactor: 0.5, dwellMin: 60, ...over });
const zakka = (id, over = {}) => poi(id, { category: 'zakka', walkFactor: 0, dwellMin: 45, ...over });
const dayOf = (picks, over = {}) => ({ date: '2026-08-13', type: 'normal', picks: picks.map((p) => (typeof p === 'string' ? { poiId: p, priority: 'must' } : p)), ...over });
const tripOf = (...days) => ({ id: 't', party: 1, homeBases: [{ poi: home }], days });

test('館所的兩個判斷式：passByOnly（多日分配器讀）——四類裡沒有標意義、沒評六星的才是「順路看」，有意義要有值也有出處；passByVenue（單日引擎讀）——只看店型，四類都是，有意義的、六星的也是', () => {
  assert.deepEqual([...PASS_BY_CATEGORIES], ['museum', 'artmuseum', 'aquarium', 'zoo']);
  for (const c of PASS_BY_CATEGORIES) {
    assert.equal(passByOnly(venue('x', c)), true, c);
    assert.equal(passByOnly(venue('x', c, SIG)), false, `${c}：有意義、有出處`);
    assert.equal(passByOnly(venue('x', c, { significance: 'heritage' })), true, `${c}：只有店家自述（沒有出處）`);
    assert.equal(passByOnly(venue('x', c, { significance: '', significanceSource: '國寶名錄' })), true, `${c}：出處有、意義是空的`);
    // 只看店型的那一個：有沒有意義、幾顆星都一樣
    assert.equal(passByVenue(venue('x', c)), true, `${c}（只看店型）`);
    assert.equal(passByVenue(venue('x', c, SIG)), true, `${c}：有意義也算（只看店型）`);
    assert.equal(passByVenue(venue('x', c, { my: { rating: 6 } })), true, `${c}：六星也算（只看店型）`);
  }
  for (const c of ['zakka', 'vintage', 'record', 'store', 'garden', 'shrine', 'cafe', 'venue', 'spot']) {
    assert.equal(passByOnly(poi('x', { category: c })), false, c);
    assert.equal(passByVenue(poi('x', { category: c, ...SIG })), false, `${c}（只看店型）`);
  }
  assert.equal(passByOnly(null), false);
  assert.equal(passByVenue(null), false);
  // 他評六星的（原話 #39「六星下次必須再次造訪」；分配器的第③層）不算順路看；五星以下、沒評的照算
  assert.equal(passByOnly(venue('x', 'museum', { my: { rating: 6 } })), false, '六星');
  assert.equal(passByOnly(venue('x', 'museum', { my: { rating: 5 } })), true, '五星');
  assert.equal(passByOnly(venue('x', 'museum', { my: {} })), true, '沒評');
  // 這兩條都不放進引擎插站共用的那道門（恢復站、早餐、現場改案的池都讀它；填站、順路站、補站各自另外擋）、也不放進走廊清單的門——有意義的館所也一樣
  assert.equal(engineMayInsert(venue('x')), true);
  assert.equal(corridorEligible(venue('x')), true);
  assert.equal(engineMayInsert(venue('x', 'aquarium', SIG)), true);
  assert.equal(corridorEligible(venue('x', 'aquarium', SIG)), true);
});

test('填空檔的池不拿館所（四類都一樣；有意義的、他評六星的也不拿——只看店型）；雜貨選物店、別的店型照拿', () => {
  const day = { date: '2026-08-13', regionZones: ['town'], window: { startMin: 540, endMin: 1440 } };
  const seq = [{ poi: poi('A'), arriveMin: 540, startMin: 540, endMin: 600, waitMin: 0 }, { poi: poi('B', { hours: { thu: [['12:00', '23:00']] } }), arriveMin: 605, startMin: 720, endMin: 790, waitMin: 115 }];
  const plan = { sequence: seq, warnings: [{ ruleId: 'wait-at-door', code: 'soft', poiId: 'B', msg: '' }] };
  const pool = [venue('博物館'), venue('美術館', 'artmuseum'), venue('海生館', 'aquarium'), venue('動物園', 'zoo'), venue('國寶博物館', 'museum', SIG), venue('名畫美術館', 'artmuseum', SIG), venue('有名的海生館', 'aquarium', SIG), venue('有名的動物園', 'zoo', SIG), venue('六星博物館', 'museum', { my: { rating: 6 } }), zakka('雜貨選物店'), poi('庭園', { category: 'garden', walkFactor: 0.5 })];
  assert.deepEqual(fillCandidates({ restPool: pool, candidates: [], day, home, plan, settings }).map((c) => c.poi.id).sort(), ['庭園', '雜貨選物店'].sort());
});

test('順路站的池不拿館所（有意義的、六星的也不拿——只看店型）；雜貨選物店是「值得逛」的店、照拿——研究標備案的也拿（備案不是門檻）', () => {
  const day = { date: '2026-08-13', regionZones: ['town'], window: { startMin: 540, endMin: 1440 } };
  const near = (a, b) => ({ walkMin: a.id === b.id ? 0 : 3, rideMin: 0, climbMin: 0 });
  const backup = zakka('備案雜貨選物店', { researchRank: 'backup' });
  assert.equal(researchRank(backup), 2, '這一家確實標了備案');
  const pool = [venue('博物館'), venue('海生館', 'aquarium'), venue('動物園', 'zoo'), venue('美術館', 'artmuseum'), venue('國寶博物館', 'museum', SIG), venue('有名的動物園', 'zoo', SIG), venue('六星美術館', 'artmuseum', { my: { rating: 6 } }), backup, poi('唱片行', { category: 'record', walkFactor: 0, dwellMin: 30 })];
  const out = onTheWayCandidates({ restPool: pool, day, home, plan: { sequence: [{ poi: poi('A') }] }, legFn: near, settings });
  assert.deepEqual(out.map((c) => c.poi.id).sort(), ['唱片行', '備案雜貨選物店'].sort());
  assert.equal(out.find((c) => c.poi.id === '備案雜貨選物店').dwellMin, 45);
});

// 等開門的情境：早的 11:00 關（只能排第一）、晚開 12:00 才開，中間空一個多小時。兩站的腳的負荷係數 0.5——係數 1 的話中間再插一家館所走路連跑會破表，
// 引擎本來就不插（2026-12-05 在沒改的程式上試過：係數 1 不插、0.5 與 0 會插成待 60 分的填站）
const first = poi('早的', { walkFactor: 0.5, hours: { thu: [['09:00', '11:00']] } });
const late = poi('晚開', { walkFactor: 0.5, hours: { thu: [['12:00', '23:00']] } });
const gapTrip = tripOf(dayOf([first.id, late.id], { designated: [first.id, late.id] }));
const gapPois = { [first.id]: first, [late.id]: late };
const planGap = (restPool) => planTrip({ trip: gapTrip, pois: gapPois, rules, settings, country, kb, legFn: flat, restPool }).days[0].plan;

test('有空檔的一天：路上那家博物館引擎不排進去（空檔照舊空著、等開門的黃字還在），走廊清單照列它——沒有標意義的、有意義的、他評六星的都一樣；同一個空檔換成雜貨選物店就排得進去', () => {
  const bare = planGap([]);
  assert.deepEqual(ids(bare), ['早的', '晚開']);
  const plain = planGap([venue('順路博物館')]);
  assert.deepEqual(ids(plain), ['早的', '晚開'], `沒有標意義的博物館不排進去：${ids(plain).join('→')}`);
  assert.ok(plain.warnings.some((w) => w.ruleId === 'wait-at-door' && !w.hint), '等開門的黃字還在');
  assert.ok((plain.corridor ?? []).flatMap((c) => c.pois.map((x) => x.poi.id)).includes('順路博物館'), '走廊清單照列');
  for (const category of ['artmuseum', 'aquarium', 'zoo']) assert.deepEqual(ids(planGap([venue('順路館', category)])), ['早的', '晚開'], category);
  // 有意義的、六星的：12-08 起單日引擎也不自己排（之前照原本的做法排進空檔——有意義的海生館因此被壓短、動物園只待 45 分）；多日分配器才分它們
  for (const [label, v] of [['有意義的博物館', venue('國寶博物館', 'museum', SIG)], ['有意義的海生館', venue('有名的海生館', 'aquarium', { ...SIG, dwellMin: 150 })], ['六星的動物園', venue('六星動物園', 'zoo', { my: { rating: 6 } })]]) {
    const p = planGap([v]);
    assert.deepEqual(ids(p), ['早的', '晚開'], `${label}不排進去：${ids(p).join('→')}`);
    assert.ok(p.sequence.every((s) => !s.insertedBy), `${label}：沒有引擎自己排的站`);
    assert.ok(p.warnings.some((w) => w.ruleId === 'wait-at-door' && !w.hint), `${label}：等開門的黃字還在`);
    assert.ok((p.corridor ?? []).flatMap((c) => c.pois.map((x) => x.poi.id)).includes(v.id), `${label}：走廊清單照列`);
  }
  // 對照：同一個空檔放一家雜貨選物店，引擎照樣會填（不是這個情境本來就填不進東西）
  const shop = planGap([zakka('路上的雜貨', { dwellMin: 60 })]);
  assert.deepEqual(shop.sequence.filter((s) => s.insertedBy === 'engine').map((s) => s.poi.id), ['路上的雜貨'], ids(shop).join('→'));
});

test('他自己勾的順路看館所照一般的站排（勾了就不是引擎主動排的）', () => {
  const m = venue('順路博物館'); const z = venue('順路動物園', 'zoo', { dwellMin: 150 });
  const plan = planTrip({ trip: tripOf(dayOf([{ poiId: m.id, priority: 'want' }, { poiId: z.id, priority: 'want' }])), pois: { [m.id]: m, [z.id]: z }, rules, settings, country, kb, legFn: flat, restPool: [m, z] }).days[0].plan;
  assert.deepEqual(ids(plan).sort(), [m.id, z.id].sort());
  assert.deepEqual(plan.dropped, []);
  assert.ok(plan.sequence.every((s) => !s.insertedBy));
});

// ── 挪店之後補站（engine/choices.js swapOutcome）──
test('挪店之後補站不拿館所：空出來的博物館位置，清單上那兩家——沒有標意義的、有意義的——引擎都不補，位置空著（只看店型）；那一站的換一家清單照列（他自己選的照排）；他那天勾了沒排進的博物館照補', async () => {
  const { swapOutcome } = await import('../../src/engine/choices.js');
  const { swapCandidates } = await import('../../src/engine/swap.js');
  const THU = '2026-08-13'; const FRI = '2026-08-14';
  const A = poi('街區A'); const B = poi('街區B');
  const mx = venue('博物館甲'); const m1 = venue('博物館一');
  const plainNear = venue('沒有意義的博物館'); const sigFar = venue('國寶博物館', 'museum', SIG);
  // 兩家候選離別的站走 9、10 分：換一家的清單列得到（多繞 ≤ 10），引擎不會自己把它們當順路站排進哪一天（多繞要 ≤ 8）；沒有意義的那一家比較近、在清單上排前面
  const far = { [plainNear.id]: 9, [sigFar.id]: 10 };
  const legFn = (a, b) => ({ walkMin: Math.max(far[a?.id] ?? 5, far[b?.id] ?? 5), rideMin: 0, climbMin: 0, mode: 'walk' });
  const want = (...list) => list.map((p) => ({ poiId: p.id, priority: 'want' }));
  const outcome = (world, friPicks = want(B, m1)) => {
    const pois = Object.fromEntries(world.map((p) => [p.id, p]));
    const trip = tripOf({ date: THU, type: 'normal', picks: want(A, mx) }, { date: FRI, type: 'normal', picks: friPicks });
    const planArgs = { rules, settings, country, kb, legFn, restPool: world };
    const before = planTrip({ trip, pois, ...planArgs });
    const out = swapOutcome({ trip, date: THU, fromPoiId: mx.id, plan: before.days[0].plan, pois, planArgs, baseline: before })(m1);
    return { before, out };
  };
  const world = [A, B, mx, m1, plainNear, sigFar];
  const { before, out } = outcome(world);
  assert.ok(ids(before.days[1].plan).includes(m1.id) && before.days.every((d) => d.plan.sequence.every((s) => !s.insertedBy)), `挪之前：FRI 排了博物館一、兩天都沒有引擎自己排的站：${before.days.map((d) => ids(d.plan).join('→')).join('｜')}`);
  // 那一站的換一家清單：兩家都列、沒有意義的那一家在前面——清單是給他自己選的，不受這一條管
  assert.deepEqual(swapCandidates({ plan: before.days[1].plan, stopId: m1.id, pool: world, legFn, date: FRI, settings, day: before.days[1].day }).map((c) => c.poi.id).filter((id) => id !== mx.id), [plainNear.id, sigFar.id]);
  assert.equal(out.ok, true);
  // 12-08：有意義的那一家引擎也不補（之前補它）——館所由他自己選、或多日分配器分，單日引擎不自己挑
  assert.deepEqual([out.refill, out.refills.map((r) => [r.date, r.stopId, r.fill?.id ?? null, r.kind])], [null, [[FRI, m1.id, null, null]]], '兩家都是館所：不補，位置空著');
  // 只剩沒有意義的那一家、只剩有意義的那一家、候選是他評六星的：一樣不補
  for (const w of [world.filter((p) => p.id !== sigFar.id), world.filter((p) => p.id !== plainNear.id), [A, B, mx, m1, venue('六星博物館', 'museum', { my: { rating: 6 } })]]) {
    const none = outcome(w);
    assert.deepEqual([none.out.ok, none.out.refill, none.out.refills.map((r) => [r.date, r.stopId, r.fill, r.kind])], [true, null, [[FRI, m1.id, null, null]]], w.map((p) => p.id).join('、'));
  }
  // 他那天勾了沒排進的博物館（沒有意義）：那是他勾的，照補（不走引擎那道門）
  // 三家各待 300 分（腳的負荷係數給 0：一天排得下兩家，第三家排不進是因為時間不夠）
  const long = (id) => venue(id, 'museum', { dwellMin: 300, walkFactor: 0 });
  const long1 = long('博物館一'); const long2 = long('博物館二'); const mine = long('他勾的博物館');
  const own = (() => {
    const w = [A, B, mx, long1, long2, mine, plainNear, sigFar];
    const pois = Object.fromEntries(w.map((p) => [p.id, p]));
    const trip = tripOf({ date: THU, type: 'normal', picks: want(A, mx) }, { date: FRI, type: 'normal', picks: [...want(long1, long2), { poiId: mine.id, priority: 'maybe' }] });
    const planArgs = { rules, settings, country, kb, legFn, restPool: w };
    const b = planTrip({ trip, pois, ...planArgs });
    return { before: b, out: swapOutcome({ trip, date: THU, fromPoiId: mx.id, plan: b.days[0].plan, pois, planArgs, baseline: b })(long1) };
  })();
  assert.deepEqual(own.before.days[1].plan.dropped.map((x) => x.poi.id), [mine.id], `FRI：他勾的第三家排不進：${ids(own.before.days[1].plan).join('→')}`);
  assert.deepEqual(own.out.refills.map((r) => [r.fill?.id ?? null, r.kind]), [[mine.id, 'own']]);
});

// ── 多日分配器 ──
const allocLegFn = makeLegFn({ walk: {}, settings, zoneLinks: KB.links });
const alloc = (pois, over = {}) => allocateTrip({ trip: TRIP, pois, kb: KB, country: COUNTRY, settings, rules, legFn: allocLegFn, options: { verify: false }, ...over });
const like = (base, id, name, over = {}) => ({ ...base, id, name_zh: name, name_local: id, ...over });
const plainMuseum = like(POIS.gardeng, 'musplain', '順路博物館', { category: 'museum' });
const plainZoo = like(POIS.gardeng, 'zooplain', '順路動物園', { category: 'zoo', dwellMin: 150 });
const sigMuseum = like(POIS.gardeng, 'mussig', '國寶博物館', { category: 'museum', ...SIG });
const backupZakka = like(POIS.vint1, 'zakkab', '備案雜貨選物店', { category: 'zakka', researchRank: 'backup' });
const ALLOC_POIS = { ...POIS, musplain: plainMuseum, zooplain: plainZoo, mussig: sigMuseum, zakkab: backupZakka };
const placedIds = (r) => r.days.flatMap((d) => d.picks.map((p) => p.poiId));
const inPool = (r, id) => placedIds(r).includes(id) || r.unplaced.some((u) => u.poiId === id);

test('多日分配器：順路看的館所不進候選池（多一道「不主動排」的門 passBy）；有意義的過門、在「館所」那一層（12-15 起不是第③層：別的都分完了才分）、有位子就照排；需求單點名的照點名那一層排、理由欄寫明', () => {
  assert.deepEqual(poolGatesOf(plainMuseum), ['passBy']);
  assert.deepEqual(poolGatesOf(plainZoo), ['passBy']);
  assert.deepEqual(poolGatesOf(sigMuseum), []);
  assert.equal(poolEligible(plainMuseum), false);
  assert.ok(NAMED_BYPASS.has('passBy'), '點名蓋得過（總則 3：點名的一律排）');
  assert.equal(levelOf(sigMuseum).level, 'venue');
  const r = alloc(ALLOC_POIS);
  for (const id of ['musplain', 'zooplain']) assert.equal(inPool(r, id), false, `${id} 沒被點名不進池`);
  assert.ok(inPool(r, 'mussig'), '有意義的博物館在候選池裡');
  // 候選只有它一家的時候確定排得進去、標可去（這個小世界的店多，別的都分完之後不一定還有位子——最後才分就是這個意思）
  const only = alloc({ shrinea: POIS.shrinea, gardeng: POIS.gardeng, templet: POIS.templet, templesea: POIS.templesea, mussig: sigMuseum });
  assert.deepEqual(only.days.flatMap((d) => d.picks).find((p) => p.poiId === 'mussig'), { poiId: 'mussig', priority: 'maybe' }, `有意義的博物館排進去、標可去：${JSON.stringify(only.unplaced)}`);
  // 需求單點名：照點名那一層排
  const named = alloc(ALLOC_POIS, { brief: { persons: [{ isMe: true, go: { designated: ['順路博物館', '順路動物園'] }, buy: { own: [] } }], errands: [] } });
  const picks = named.report.days.flatMap((d) => d.picks);
  for (const [id, name] of [['musplain', '順路博物館'], ['zooplain', '順路動物園']]) {
    const p = picks.find((x) => x.poiId === id);
    assert.ok(p, `${id} 被點名：排進去`);
    assert.deepEqual([p.level, p.why], [2, `需求單點名「${name}」（順路看的館所，點名照排）`]);
  }
  assert.deepEqual(named.report.briefUnmatched, []);
});

test('多日分配器：研究標備案的雜貨選物店照進候選池、照排（備案只擋吃喝類，不擋這一類）', () => {
  assert.deepEqual(poolGatesOf(backupZakka), []);
  const r = alloc(ALLOC_POIS);
  assert.ok(inPool(r, 'zakkab'), '在候選池裡');
  const reason = r.unplaced.find((u) => u.poiId === 'zakkab')?.reason ?? '';
  assert.doesNotMatch(reason, /備案|保底/, `沒有被「備案不主動排」擋掉：${reason}`);
  // 只有它一家候選的時候確定排得進去
  const only = alloc({ shrinea: POIS.shrinea, gardeng: POIS.gardeng, templet: POIS.templet, templesea: POIS.templesea, zakkab: backupZakka });
  assert.ok(placedIds(only).includes('zakkab'), `備案的雜貨選物店排進去了：${JSON.stringify(only.unplaced)}`);
});

test('多日分配器的雜貨選物店主題日：同一份資料，非主題日每天最多分 2 家雜貨選物店（其餘留在候選池、理由講一天 2 家滿了）；把其中一天設成雜貨選物店主題日，那天分到 3 家以上、別天照舊最多 2 家', () => {
  const base = { shrinea: POIS.shrinea, gardeng: POIS.gardeng, templet: POIS.templet, templesea: POIS.templesea };
  const shops = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`zk${n}`, like(POIS.vint1, `zk${n}`, `雜貨選物${n}`, { category: 'zakka' })]));
  const pois = { ...base, ...shops };
  const perDay = (r) => r.days.map((d) => d.picks.filter((p) => pois[p.poiId]?.category === 'zakka').length);
  const plain = alloc(pois);
  assert.equal(Math.max(...perDay(plain)), 2, `非主題日一天最多 2 家：${perDay(plain).join('、')}`);
  assert.ok(plain.unplaced.some((u) => u.category === 'zakka' && /雜貨選物店一天 2 家滿了/.test(u.reason)), `有分不進去的、理由是同類上限：${JSON.stringify(plain.unplaced.map((u) => u.reason))}`);
  // 08-14（主行程在小鎮）設成雜貨選物店主題日（旅程檔寫中文店型）
  const themedTrip = { ...TRIP, days: TRIP.days.map((d) => (d.date === '2026-08-14' ? { ...d, anchor: { ...d.anchor, theme: '雜貨選物店' } } : d)) };
  const themed = alloc(pois, { trip: themedTrip });
  const n = perDay(themed);
  assert.ok(n[1] >= 3, `主題日那天分到 3 家以上：${n.join('、')}`);
  assert.ok(n.every((x, i) => i === 1 || x <= 2), `別天照舊最多 2 家：${n.join('、')}`);
  assert.ok(n[1] > perDay(plain)[1], `比不是主題日的時候多：${perDay(plain).join('、')} → ${n.join('、')}`);
  assert.deepEqual(themed.report.warnings.filter((w) => /主題/.test(w.msg ?? '')), [], '主題寫得對，沒有「看不出是哪一類店」的警告');
});

test('多日分配的報告「原本勾了、這次沒排」（report.pickedNotPlaced）：旅程檔裡原本勾著（不是骨架）、這次沒排進任何一天的站逐筆列——哪一天勾的、哪一家、為什麼；被門擋的寫那道門的人話，不是被門擋的寫它留在候選池的理由；骨架與這次有排進去的不列', () => {
  const skipShop = like(POIS.vint1, 'vintskip', '查過沒貨的古著店', { researchSkip: '目標品不在' });
  const pois = { ...ALLOC_POIS, vintskip: skipShop };
  // 08-13 原本就勾了喫茶一（排得進）與遠方小屋（不在哪一天的區域裡）；08-14 多勾一家沒有意義的博物館與古著一；08-15 多勾那家研究判可略過的店與一筆知識庫裡沒有的 id
  const trip = { ...TRIP, days: TRIP.days.map((d) => (d.date === '2026-08-14' ? { ...d, picks: [{ poiId: 'musplain', priority: 'want' }, { poiId: 'vint1', priority: 'want' }] }
    : d.date === '2026-08-15' ? { ...d, picks: [{ poiId: 'vintskip', priority: 'maybe' }, { poiId: 'ghost', priority: 'maybe' }] } : d)) };
  const r = alloc(pois, { trip });
  const placed = placedIds(r);
  assert.ok(placed.includes('cafe1') && placed.includes('vint1'), `喫茶一、古著一這次有排進去：${placed.join('、')}`);
  const farReason = r.unplaced.find((u) => u.poiId === 'far1')?.reason;
  assert.ok(farReason, '遠方小屋留在候選池、帶理由');
  assert.deepEqual(r.report.pickedNotPlaced, [
    { date: '2026-08-13', poiId: 'far1', name: '遠方小屋', reason: farReason },
    { date: '2026-08-14', poiId: 'musplain', name: '順路博物館', reason: '順路看的館所' },
    { date: '2026-08-15', poiId: 'vintskip', name: '查過沒貨的古著店', reason: '研究判這趟可略過' },
    { date: '2026-08-15', poiId: 'ghost', name: 'ghost', reason: '打包檔裡沒有這一筆' },
  ]);
  // 沒有這種站：空陣列（不是 undefined）
  const none = alloc({ shrinea: POIS.shrinea, gardeng: POIS.gardeng, templet: POIS.templet, templesea: POIS.templesea, cafe1: POIS.cafe1 }, { trip: { ...TRIP, days: TRIP.days.map((d) => ({ ...d, picks: d.picks.filter((p) => p.poiId !== 'far1') })) } });
  assert.deepEqual(none.report.pickedNotPlaced, []);
  // 有意義的博物館他勾了、多日分配照館所那一層分（12-15 起最後才分；這個小世界別的都分完還有位子）：排進去了就不在這一欄。
  // 那天滿了排不進的時候它會在這一欄、理由是留在候選池的那一句——test/engine/alloc-venue-last.test.js
  const sigTrip = { ...TRIP, days: TRIP.days.map((d) => (d.date === '2026-08-14' ? { ...d, picks: [{ poiId: 'mussig', priority: 'want' }] } : d)) };
  const sig = alloc(pois, { trip: sigTrip });
  assert.ok(placedIds(sig).includes('mussig'));
  assert.deepEqual(sig.report.pickedNotPlaced.map((x) => x.poiId), ['far1']);
});

// ── 雜貨選物店：整套照古著店 ──
test('雜貨選物店的規則：非主題日第三家 no、主題日不設上限、順路站也算進去；黃字寫「雜貨選物店」；算進逛店連跑；不是購物類；館所四類不受同類上限管', () => {
  const z = stop('雜貨甲', { category: 'zakka', walkFactor: 0, dwellMin: 45 });
  assert.equal(run('same-type-day', ctx(z, { acc: { 'dim-cat-count': { zakka: 3 } } })), 'no');
  assert.equal(run('same-type-day', ctx(z, { acc: { 'dim-cat-count': { zakka: 2 } } })), 'ok');
  assert.equal(run('same-type-day', ctx(z, { acc: { 'dim-cat-count': { zakka: 4 } }, day: { themeCategory: 'zakka' } })), 'ok', '主題日那一類無上限');
  assert.equal(run('same-type-day', ctx(z, { acc: { 'dim-cat-count': { zakka: 3 } }, day: { themeCategory: 'vintage' } })), 'no', '別類的主題日照舊 ≤2');
  assert.equal(warnOf('same-type-day', ctx(z, { acc: { 'dim-cat-count': { zakka: 3 } } })), '今天雜貨選物店已經 2 家，不是雜貨選物店主題日不再排');
  const onway = stop('雜貨乙', { category: 'zakka', walkFactor: 0, dwellMin: 45, priority: 'onway', insertedBy: 'engine' });
  assert.equal(run('same-type-day', ctx(onway, { acc: { 'dim-cat-count': { zakka: 3 } } })), 'no', '路過的第三家不插');
  assert.deepEqual(run('dim-cat-count', ctx(onway, { acc: { 'dim-cat-count': { zakka: 2 } } })), { zakka: 3 }, '順路站數進去');
  assert.equal(warnOf('item-gap', ctx(z, { day: { themeCategory: 'zakka', prevThemeCategory: 'zakka' } })), '昨天已經整天逛雜貨選物店，今天又是，會膩');
  // 逛店連跑：一家 +1、接在古著店後面照累計
  let v = run('dim-shop-run', ctx(z));
  assert.deepEqual(v, { count: 1, min: 45 });
  v = run('dim-shop-run', ctx(stop('古著', { category: 'vintage', walkFactor: 0, dwellMin: 60 }), { acc: { 'dim-shop-run': v } }));
  assert.deepEqual(v, { count: 2, min: 105 });
  // 不是購物類：非購物日排它不罰
  assert.equal(run('shopping-day', ctx(z, { day: { shoppingDay: false } })), 0);
  // 館所四類沒有同類上限、不算逛店連跑
  for (const category of ['museum', 'artmuseum', 'aquarium', 'zoo']) {
    const m = stop('館', { category });
    assert.equal(run('same-type-day', ctx(m, { acc: { 'dim-cat-count': { [category]: 5 } } })), 'ok', category);
    assert.deepEqual(run('dim-shop-run', ctx(m, { acc: { 'dim-shop-run': { count: 2, min: 105 } } })), { count: 2, min: 105 }, category);
  }
});

test('順路的雜貨選物店也算進非主題日一天 2 家：勾了兩家，路上的第三家不插；只勾一家時路上的第二家照插——那一家研究標了備案也照插', () => {
  const walk = { 'home|A': 10, 'A|B': 10, 'home|B': 20, 'A|C': 3, 'C|B': 3, 'home|C': 12 };
  const walkFn = (a, b) => ({ walkMin: walk[`${a.id}|${b.id}`] ?? walk[`${b.id}|${a.id}`] ?? 10, rideMin: 0, climbMin: 0 });
  const C = zakka('C', { dwellMin: 30, researchRank: 'backup' });
  const mk = () => tripOf(dayOf(['A', 'B'], { designated: ['A', 'B'] }));
  const two = planTrip({ trip: mk(), pois: { A: zakka('A'), B: zakka('B') }, rules, settings, country, kb, legFn: walkFn, restPool: [C] }).days[0].plan;
  assert.deepEqual(ids(two), ['A', 'B'], `已經兩家雜貨選物店，順路的 C 不插：${ids(two).join('→')}`);
  const one = planTrip({ trip: mk(), pois: { A: zakka('A'), B: poi('B') }, rules, settings, country, kb, legFn: walkFn, restPool: [C] }).days[0].plan;
  assert.deepEqual(ids(one), ['A', 'C', 'B'], `只勾一家，順路的 C（備案）當第二家插進去：${ids(one).join('→')}`);
  assert.deepEqual([one.sequence[1].priority, one.sequence[1].insertedBy], ['onway', 'engine']);
});

test('同一天勾三家雜貨選物店：非主題日排兩家、第三家在排不進（理由講同類上限）、排進去的出「或 B」；那天是雜貨選物店主題日（旅程檔寫中文）三家都排', () => {
  const shops = [zakka('甲'), zakka('乙'), zakka('丙')];
  const pois = Object.fromEntries(shops.map((p) => [p.id, p]));
  const picks = shops.map((p) => ({ poiId: p.id, priority: 'want' }));
  const normal = planTrip({ trip: tripOf(dayOf(picks)), pois, rules, settings, country, kb, legFn: flat, restPool: shops });
  const plan = normal.days[0].plan;
  assert.equal(plan.sequence.filter((s) => s.poi.category === 'zakka').length, 2, ids(plan).join('→'));
  assert.equal(plan.dropped.length, 1);
  assert.match(plan.dropped[0].reason, /同類的店一天最多 2 家、勾了 3 家|今天雜貨選物店已經 2 家/);
  assert.ok((plan.choices ?? []).some((c) => c.source === 'dropped' && c.options.includes(plan.dropped[0].poi.id)), `排進去的那一家出「或 ${plan.dropped[0].poi.id}」：${JSON.stringify(plan.choices)}`);
  const theme = planTrip({ trip: tripOf(dayOf(picks, { anchor: { theme: '雜貨選物店' } })), pois, rules, settings, country, kb, legFn: flat, restPool: shops });
  assert.deepEqual(theme.warnings, []);
  assert.equal(theme.days[0].day.themeCategory, 'zakka');
  assert.equal(theme.days[0].plan.sequence.filter((s) => s.poi.category === 'zakka').length, 3, ids(theme.days[0].plan).join('→'));
  assert.deepEqual(theme.days[0].plan.dropped, []);
});
