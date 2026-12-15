// 整趟：把旅程的每一天交給 planDay（第一版：分天是他在規劃頁點的，引擎只排單日；決策樹 Q7）。
// 這裡負責把 Trip／Day 的資料翻成 planDay 要的 day 上下文：時窗、早起日、晚出門、一日遊、主題、主行程、指定站、當日區域。
import { planDay } from './core.js';
import { hmToMin, openIntervals, overlapMin } from './time.js';
import { haversineM, serviceDayOf } from '../geo/matrix.js';   // serviceDayOf：那天跑哪一種時刻表（末班分日別；11-06 第二批）
import { distToSegmentM } from '../geo/corridor.js';
import { evaluateSequence, retimeSequence } from './sequence.js';
import { SHOPPING_CATEGORIES, researchSaysSkip, notAStop, passByVenue, browseBackup } from '../rules/_helpers.js';   // 只借購物類店型清單篩順路站，不是規則邏輯（規則在 rules/shopping-day.js）；中間兩個是研究註記的讀法（engineMayInsert 用，分配器同一套）；passByVenue＝館所四類（填站、順路站的池不拿，只看店型；12-08）；browseBackup＝逛的店裡研究標備案的（填站、順路站的候選排後面，12-08）
import { CATEGORIES, classifyCategory } from '../data/schema.js';   // 主題日的店型要對得上知識庫的店型（themeCategoryOf）
import { proposeChoices, swappedAwayFrom, heldSwaps, engineFilledPicks } from './choices.js';   // 二選一（T16）：七天排完才對每天的序列算，不進分數與時刻；choices.js 的 defer 反過來用 planTrip 試排（模組互相引用只在呼叫時用到，沒問題）
import { personsOf, presentOn, mergeAdjustments, personAvoids, personAvoidWarnings, cityNamesOf } from './persons.js';   // 同行者（T19）：每天在場的人、合併後的調整（取最鬆，原話 #144）、不想去的店型
import { nightWalkCapMin, taxRefundBufferMin } from '../data/country.js';   // 國家層（T20）：離境日免稅緩衝、夜間步行風險對時窗尾端的上限（誰讀哪個鍵都記在 data/country.js）
import { dayTripNightHints, lastTrainHints, lastTrainMisses, planMealsOf, mealAssignments, breakfastSlotOf, breakfastHints } from '../rules/_slots.js';   // 一日遊晚回城還排了市區夜間站、他勾的站趕不上末班車的提示（原話 #190；11-06）：跟 person-avoid 同一種後處理，算法在規則那邊的共用尺；planMealsOf：每天哪一站是哪一餐（原話 #195）；早餐段與「今天沒排早餐」的提示（原話 #196）
import { breakfastChoiceOf, servesBreakfast, breakfastStop, isPlacedBreakfast, retimeWithBreakfast, tryBreakfastFirst, breakfastOptions, assignBreakfasts, breakfastOffers, breakfastFitDays, rememberedBreakfasts, blockedBreakfasts, breakfastKeepOf, BREAKFAST_POLICY } from './breakfast.js';   // 早餐（原話 #196、#197）：引擎替他挑店安插成第一站、推薦他沒去到的那家；breakfast.js 不 import 這一檔（引擎插站的門 engineMayInsert 由這裡傳進去）
import { samePlace, placeTwins } from './swap.js';   // 同一個地點在知識庫寫成兩筆（仙台朝市／仙台朝市商店街）：判「這家當過早餐沒」要當同一家；引擎自己插站的池與走廊清單也認（placeTwins：整批的對照表）
import { pinnedOf, pinnedEngineIds, refillEngineIds, corridorPickIds, insertDroppedEngine, planPinnedDay, pickStopOf, isLateVia, INSERT_DROP } from './insert.js';   // 釘住順序的日子（原話 #192、#194：升級成站＝安插，之後那天照他調過的順序排）：不跑搜尋，照旅程檔 days[].pinned 組序列；insert.js 不 import 這一檔

/**
 * 引擎插站的觸發：照他勾的排完後出現這些規則的警告才跑第二趟。
 * walk-run：DESIGN §1.3「走路連跑要破 150 才由引擎插恢復站」→ restCandidates（只拿恢復站，priority 'rest'）；
 * wait-at-door：等開門空檔填站，任何站都可以（原話 #161）→ fillCandidates（那段空檔內有開、離空檔最近的任何站型，priority 'filler'，綁在空檔內）；
 * late-departure：太晚出門——第一站很晚才開，早上的空檔也用填站填（同一個 fillCandidates；11-12 起這條單獨出現也會跑第二趟，見 FILL_TRIGGERS）。
 * 恢復站、填站、順路站一天合計最多插 settings.restInsertMaxPerDay 家（core.js maxOptional 以 optional 數上限）。
 */
export const REST_TRIGGER_RULES = new Set(['walk-run', 'wait-at-door', 'late-departure']);
/** 觸發規則 → 它插的站的種類；拒絕過哪一種就不再插那一種、那條警告降成提示 */
const TRIGGER_KIND = Object.freeze({ 'walk-run': 'rest', 'wait-at-door': 'filler', 'late-departure': 'filler' });
/**
 * 哪幾條警告會讓第二趟加填站（extraCandidates）：等開門、太晚出門。太晚出門 10-12 立規則時就寫了「它的警告也觸發填站（早上空檔）」（a76d306 的提交訊息；
 * fillCandidates 也認這條警告、算得出「時窗起點→第一站開門」那段空檔），但 extraCandidates 的開關一直只看等開門——第一趟只有「今天 11:16 才出門」、沒有任何一站等開門的日子，
 * 第二趟根本不跑，早上整段空著。11-12 審查在公務版 8/13 撞到（咖啡廳不再算午餐之後，第一趟的最佳解變成 11:16 才出門），這裡補上。
 */
const FILL_TRIGGERS = Object.freeze(['wait-at-door', 'late-departure']);
/** 他勾的站趕不上末班車時，把末班車當牆最多再試排幾次（每次把因此少掉的站免除再排；planTrip 內文）。預設：三次——一天裡真的趕不上的站很少超過兩家，每多試一次多跑一趟單日搜尋。 */
const LAST_TRAIN_RETRY_MAX = 3;

/**
 * 一天的時窗：預設 settings.dayWindow；晚出門日（旅程第 lateStartFromDay 天起、非一日遊、只有 normal 日）起點改 lateStartHM；早起日由 day.earlyDay 自帶出門時刻；
 * fixed 日（研討會那種整天被一件事釘住的日子，DESIGN §11.1 Q7）照 normal 的預設時窗、不套晚出門：出門時間由固定時段決定（會場是帶 fixedWindow 的站，
 * 排程自己對齊卡位時刻；要早於 09:00 出門就手標 earlyDay＋departHM，自動標早起日還沒做），其餘跟 normal 一樣（推導；10-14 T23）；
 * 抵達日起點不早於落地＋出關緩衝＋機場到據點的車程、離境日終點不晚於起飛－緩衝－車程（airportTransit 由 airportTransitMin 算：
 * zones.json 的 airport|<據點區> 連結，沒有就 0；10-13 七天實驗 F1：引擎原本當他 17:00 就站在飯店門口，v4 自己也只留 35 分）。
 * 國家層（country，打包檔 pack.country；T20）兩樣：離境日再扣免稅海關確認的緩衝 country.taxRefund.bufferMin，只在旅程日期（day.date）≥ taxRefund.effectiveFrom 時扣
 * （日本 2026-11-01 起的出境退款制、45 分；仙台 2026-08 不扣；data/country.js taxRefundBufferMin）；夜間步行風險 country.transportProfile.nightWalk.risk（原話 #145）
 * mid／high 時時窗尾端最晚 23:00／22:00（預設、推導；low 與缺照 settings.dayWindow，日本 low；nightWalkCapMin）——規則 night-slot 的時段尾端同一個上限。
 * 留白從時窗尾端扣（profile §8「每天留 90 分鐘」、DESIGN §4 days[].openSlotMin）：每天的落後額度 day.openSlotMin ?? settings.openSlotMinPerDay，
 * 排程時從收工時刻扣掉＝排在最後；departure 日一律 0（那天的尾端是飛機）。
 * 扣完整天只剩 settings.openSlotSkipBelowMin（預設 60）分或更少就不扣、記警告 open-slot-skipped（推導：抵達日很晚落地那種，扣了就沒得排）。
 * 回 { startMin, endMin（扣過的收工時刻，硬規則 window 看這個）, raw: { startMin, endMin }（原時窗，給畫面與夜間站）, openSlotMin（真的扣掉的分鐘）, taxRefundBufferMin（離境日真的扣掉的免稅緩衝，其餘 0）, warnings }
 */
export function dayWindow(day, index, settings, airportTransit = 0, country = null) {
  const [start, end] = (settings.dayWindow ?? ['09:00', '24:00']).map(hmToMin);
  let startMin = start;
  if (day.earlyDay && day.departHM) startMin = hmToMin(day.departHM);
  else if (!day.earlyDay && day.type === 'normal' && index + 1 >= (settings.lateStartFromDay ?? 3) && !day.dayTrip) startMin = hmToMin(settings.lateStartHM ?? '11:00');
  if (day.type === 'arrival' && day.arriveMin != null) startMin = Math.max(startMin, day.arriveMin + (settings.arrivalBufferMin ?? 60) + airportTransit);
  let endMin = end;
  const nightCap = nightWalkCapMin(country);
  if (nightCap != null) endMin = Math.min(endMin, nightCap);
  const departing = day.type === 'departure' && day.departAirportMin != null;
  const taxBuffer = departing ? taxRefundBufferMin(country, day.date) : 0;
  if (departing) endMin = Math.min(endMin, day.departAirportMin - (settings.departureBufferMin ?? 180) - airportTransit - taxBuffer);
  const raw = { startMin, endMin };
  const wanted = day.type === 'departure' ? 0 : Math.max(0, Number(day.openSlotMin ?? settings.openSlotMinPerDay ?? 90) || 0);
  const warnings = [];
  let openSlotMin = wanted;
  if (wanted > 0 && endMin - wanted <= startMin + (settings.openSlotSkipBelowMin ?? 60)) {
    openSlotMin = 0;
    warnings.push({ code: 'open-slot-skipped', msg: `時窗只有 ${endMin - startMin} 分鐘，留白 ${wanted} 分沒從時窗扣` });
  }
  return { startMin, endMin: endMin - openSlotMin, raw, openSlotMin, taxRefundBufferMin: taxBuffer, warnings };
}

/** 機場到據點的分鐘：legFn 查 settings.airportZoneId（預設 'airport'）那一區到據點區的搭車連結（車程＋轉乘走路）；沒有連結、據點就在機場區都回 0。 */
export function airportTransitMin({ legFn, home, settings = {} }) {
  const zone = settings.airportZoneId ?? 'airport';
  if (!legFn || !home?.zoneId || home.zoneId === zone) return 0;
  const leg = legFn({ id: '__airport', name_zh: '機場', zoneId: zone }, home);
  return leg && leg.source === 'link' ? (leg.rideMin ?? 0) + (leg.walkMin ?? 0) : 0;
}

/** 當日區域（第一版）：據點的 Zone ＋ 主行程的 Zone ＋ 所有候選的 Zone；之後換成據點圈 ∪ 錨點圈 ∪ 走廊。 */
export function regionZonesOf({ home, candidates, anchorPoi }) {
  const z = new Set([home?.zoneId, anchorPoi?.zoneId, ...candidates.map((c) => c.poi.zoneId)].filter(Boolean));
  return [...z];
}

/**
 * 這天「外地」的區（11-06；原話 #190）：當日區域裡、從那一區回住宿照 legFn 的判斷要搭車的區——拿區中心（kb.zones 的座標）當假站探路，
 * 走路超過 settings.walkVsRideMaxWalkMin 又有搭車連結才算搭車（geo/matrix.js rideLink，跟站對站的判斷同一份）；走得回住宿的區（一番町、國分町）不算。
 * 回 { [區 id]: { homeMin: 回據點的搭車＋走路分鐘, last?: { leaveByMin, departMin, fromZoneId }（回程那條路的末班；知識庫沒查到就沒有這個鍵） } }，一區都沒有回 null。
 * 讀它的：rules/_slots.js missedLastTrain（待到太晚回不了住宿 → 規則 last-train 與他勾的站的提示）、returnToTownMin（一日遊幾點回到市區 → night-slot、day-trip-night、晚回城的提示）。
 * 站的區不在表裡＝市區。legFn 沒有 rideLink（自訂的 legFn、示範資料）或據點沒有區就沒有這張表。
 * date、country：那一天的日期與國家層——末班分日別時（zones.json 的 last 寫 { weekday, saturday, holiday }）用那天的那一班（geo/matrix.js serviceDayOf：週六、週日與其餘；
 * 落在國家層的特殊時刻表期間或那一種沒寫，取最早的）；不給日期一律取最早的一班。
 */
export function awayOf({ zones = [], home = null, legFn = null, kb = null, date = null, country = null }) {
  if (typeof legFn?.rideLink !== 'function' || !home?.zoneId) return null;
  const serviceDay = serviceDayOf(date, country);
  const out = {};
  for (const z of zones) {
    if (!z || z === home.zoneId) continue;
    const center = kb?.zones?.[z];
    const link = legFn.rideLink({ id: `__zone:${z}`, zoneId: z, lat: center?.lat, lng: center?.lng }, home, serviceDay);
    if (!link) continue;
    out[z] = { homeMin: (link.rideMin ?? 0) + (link.walkMin ?? 0), ...(link.last ? { last: link.last } : {}) };
  }
  return Object.keys(out).length ? out : null;
}

/**
 * 當日區域裡區對區搭車的末班（11-06；原話 #190）：{ "<起區>|<訖區>": { leaveByMin, departMin, fromZoneId } }，只列知識庫有末班資料的方向（zones.json 連結的 last）；一筆都沒有回 null。
 * rules/_slots.js missedLastTrain 在一段移動真的搭車（leg.rideMin > 0）時查這張表：引擎核心把 leg 規範化成固定欄位，規則看不到 leg 上的末班，所以整理在 day 上。
 * legFn 沒有 linkBetween（自訂的 legFn、示範資料）就沒有這張表。date、country 同 awayOf（末班分日別時用那天的那一班）。
 */
export function lastLegsOf({ zones = [], legFn = null, date = null, country = null }) {
  if (typeof legFn?.linkBetween !== 'function') return null;
  const serviceDay = serviceDayOf(date, country);
  const out = {};
  for (const a of zones) for (const b of zones) {
    if (!a || !b || a === b) continue;
    const last = legFn.linkBetween(a, b, serviceDay)?.last;
    if (last) out[`${a}|${b}`] = last;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * planTrip({ trip, pois, rules, settings, country, kb, legFn, restPool, options }) → { days: [{ date, day, plan }], warnings }
 * - trip.days[]: { date, type, earlyDay, departHM?, dayTrip?, openSlotMin?, anchor?: { poiId } | { theme, poiIds[] }, picks: [{ poiId, priority, dwellMin?, fixedWindow?, errand? }], designated?: [poiId], nightSlotOff?, removed?: [{ poiId, insertedBy?, priority? }] }
 *   anchor.theme：主題日那一類的店型鍵（vintage／record／cafe／zakka 這種；需求單上的中文會翻，翻不出記整趟警告 theme-unknown、那天當普通日；themeCategoryOf）
 *   removed 帶 insertedBy 'engine' ＝ 他拒絕過引擎插的站：那天不再插同一種（priority 'rest' 恢復站／'filler' 填站；沒記 priority 的舊資料當恢復站）
 *   （profile §2.4 細則「拒絕＝跳過，不觸發改案、不罰、當天不再重插，連跑警告降成提示」；原話 #126 拒絕的是恢復，拒絕一家填站不等於拒絕恢復）
 *   openSlotMin：這天的留白分鐘（缺＝settings.openSlotMinPerDay；departure 日 0），dayWindow 從收工時刻扣掉
 *   picks[].errand：他勾的待辦站（順路購買，原話 #29）——購物類排在非購物日不罰（rules/shopping-day.js），排進去的 stop 帶 errand
 *   picks[].fixedWindow { startMin, endMin?, arriveEarlyMin?, afterMin? }：固定時段（花火只釘開始、研討會釘起訖；DESIGN §11.1 Q7）——
 *     arriveEarlyMin 缺補 settings.fixedBeforeMin 40、有 endMin 而 afterMin 缺補 settings.fixedAfterMin 30（fixedWindowOf，都是預設）；
 *     有 endMin 又沒寫 dwellMin 的站，停留＝釘住的整段（卡位提前量＋時段＋散場緩衝，fixedSpanMin），現場頁「待 N 分」才會是真的（10-14 T23）
 *   type 'fixed'：時窗照 normal、不套晚出門（dayWindow）；夜間站照排（rules/night-slot.js）；被固定時段的站蓋住的餐段不警告（rules/meal-slots.js）；
 *     沒有一站帶 fixedWindow 的 fixed 日記整趟警告 fixed-day-no-window（那天只會照營業時間排）
 * - trip.shoppingDays?：購物日覆寫（陣列，元素 'YYYY-MM-DD' 或 { date, fromHM }）；沒有就由 shoppingDaysOf 照完整天數推（DESIGN §1.5）；
 *   寫壞了（不是陣列、fromHM 或 settings.shoppingAfternoonHM 不是 HH:MM）記整趟警告 shopping-days-bad／shopping-from-bad、照樣排（跟 pick-unknown 一樣進 warnings；畫面目前不顯示整趟警告，plan-report 會印）
 * - 每天的 day 上下文：window 是扣過留白的時窗（硬規則 window、搜尋用）、windowRaw 原時窗（畫面、夜間站）、openSlotMin 真的扣掉的分鐘、openSlotSkipped 時窗太短沒扣（整趟 warnings 另有一條 open-slot-skipped）、
 *   taxRefundBufferMin 離境日扣掉的免稅緩衝（國家層 country.taxRefund，只在旅程日期 ≥ 生效日；T20；其餘日子 0）、
 *   shoppingDay（這天是不是購物日）、shoppingFromMin（購物時段從幾分起，整天都是就 null；非購物日 false／null）
 * - pois：{ [poiId]: poi }（已 normalize）
 * - restPool：引擎可插的站的來源（已規範化的 POI 陣列，可空；畫面與報告傳整個知識庫），每天由 restCandidates（恢復站）、fillCandidates（填空檔）、onTheWayCandidates（順路站）篩，三個池都先過 engineMayInsert；
 *   走廊清單（corridorFor，T15）也從這裡挑：每段走路旁 ≤ corridorListRadiusM、經過時開著的店，掛在 plan.corridor，不是站、不進分數；七天都排完才算（exclude 含任何一天引擎插過的站）
 * - 每天的 plan 多兩樣（attachCorridor）：plan.corridor [{ legIndex, pois[{ poi, distM, open }] }]（legIndex 0＝住宿→第一站；open true 經過時有開、null 沒營業時間資料）、長段提示 leg-suggest（warnings 裡 hint: true 的一條，不罰）
 * - 二選一（T16，choices.js proposeChoices）：七天排完再對每天的序列算，掛 plan.choices [{ date, poiId: A, slot, options: [A, B], source, detourMin, altPoi }]（沒有就空陣列），不進分數與時刻；
 *   pool＝restPool，exclude＝任何一天勾過／按過「不去了」的 ∪ 任何一天序列裡的站（含引擎插的）∪ 那天之前按過「我進去了」的 ∪ 這天換掉過的與 unplaced 的（choices.js swappedAwayFrom）
 * - picks[].deferredFrom：二選一沒選的那家順延到這天（choices.js defer 寫的；DESIGN §4 Stop.deferredFrom），排進去的 stop 帶著給畫面寫「從 8/15 順延」；
 *   順延過來卻排不進（落在那天的 plan.dropped）記整趟警告 deferred-dropped（不罰、不自動改 trip.deferred）
 * - options.onlyDates: ['YYYY-MM-DD']：只排清單內的日子，其餘日子跳過 planDay（那天回 { date, day, plan: null }；day 上下文照算，整趟的 exclude 也照常算）——
 *   順延試排用，一天一天試不用整趟重算（推導）；跳過的日子沒插過的站不會進 insertedSoFar，試排的那天可能插到別天已插的引擎站，只影響引擎插站、不影響試排的結論
 * - 同行者（T19，engine/persons.js；原話 #136、#144）：trip.persons[]: [{ id, name, isMe, dates?: ['YYYY-MM-DD']（同行哪幾天；缺或空＝整趟）, adjustments: { stamina: normal|easy|hard, nightSlot: default|less|none, dislikes, avoidCategories[] } }]，persons[0] 是他；
 *   沒有 persons 就從 trip.party 合成（行為跟現在一樣）；沒有 persons 而 brief（手機需求單）的 city／dates 對得上就用需求單的 persons（stamina／nightSlot 生效、
 *   「只同行哪幾天」讀得懂的轉成 dates；城市也對 kb.city＝打包檔的城市 id 與名字，persons.js cityNamesOf）。
 *   每天的 day 多三樣：party（那天在場人數，有 dates 的只算那幾天）、persons（在場的）、adjust: { stamina, nightSlot, avoidCategories, avoidBy }（人之間取最鬆）——
 *   stamina 進 rules/_helpers.js budgetMultiplier（easy 進 min、hard 最後乘）；nightSlot none → day.nightSlotOff（跟早起日前一晚同一條路）、less → day.nightSlotLess（rules/night-slot.js 罰分減半）；
 *   avoidCategories：引擎自己插的站（恢復站、填站、順路站、坐下來的地方；現場改案的池 ui/now.js fieldPool 同）與走廊清單都不拿那些店型，他勾的照排（總則 3）＋那站一條提示 person-avoid（hint，不罰；personAvoidWarnings）；
 *   avoidCategories 翻不出店型的記整趟警告 person-avoid-unknown
 * - 外地與末班車（11-06；原話 #190）：每天的 day 多兩張表，都選填（沒有就 null）——
 *   away { [區 id]: { homeMin, last? } }：當日區域裡「從那一區回住宿要搭車」的區（awayOf）；規則 last-train（待到太晚回不了住宿）、night-slot 與 day-trip-night（一日遊幾點回到市區）讀；
 *   lastLegs { "<起區>|<訖區>": { leaveByMin, departMin, fromZoneId } }：當日區域裡區對區搭車的末班（lastLegsOf）；規則 last-train（這一段搭車趕不趕得上）讀。
 *   末班資料來自知識庫 zones.json 連結的 last（geo/matrix.js）；分日別的（{ weekday, saturday, holiday }）照那天的日別取——day.serviceDay（geo/matrix.js serviceDayOf：
 *   'weekday'｜'saturday'｜'holiday'｜'special' 特殊時刻表期間，取最早的一班）。legFn 不是 makeLegFn 做的（示範資料、測試自訂的）就兩張都沒有，那幾條規則照平常算。
 *   末班車只擋引擎自己插的站；他勾的站趕不上照排、那站多一條提示 last-train（hint、不罰；rules/_slots.js lastTrainHints）——排出來有他勾的站趕不上時，先把末班車當牆再排
 *   （day.lastTrainWall { except }，只在這幾趟試排裡有、不留在回傳的 day 上），有「每一站都留著、趕得上的都趕上」的順序就用那個，真的趕不上的才照排掛提示（planTrip 內文）。
 *   一日遊回到市區已晚於 settings.dayTripNightReturnByHM、後面還排了他勾的市區夜間站：照排，那站多一條提示 day-trip-night（hint、不罰；rules/_slots.js dayTripNightHints）；
 *   引擎自己插的由規則 day-trip-night 擋。現場套過改案的那天（ui/applied.js）重算後這兩種提示都會重掛。
 * - 三餐（11-06 第二批；原話 #195）：每天的 plan 多一樣 meals { breakfast, lunch, dinner }，各是那一餐配到的站的 poi id 或 null（國家層沒有那一段、這天不需要、缺都是 null）——
 *   rules/_slots.js planMealsOf（mealAssignments：那家店能當那一餐、落在放寬後的時窗、每站最多算一餐；跟規則 meal-slots 同一把尺）。照排好的序列算，不進分數與時刻。
 *   現場套過改案的那天序列換了，要拿新序列重算（ui/applied.js；不重算會沿用引擎那一版）。
 * - 早餐（11-06 第二批；原話 #196「還有預設上每天都要有早餐的安排 但我也有可能在飯店吃早餐」、#197；engine/breakfast.js）：國家層 country.mealSlots 有 breakfast 才有這回事，沒有這個鍵時下面每一樣都不動作。
 *   · 要早餐的日子（早餐段跟原時窗有重疊、沒被固定時段蓋住、他沒說不排）而他勾的站裡沒有一站算早餐：每天都排完之後，引擎從 restPool 挑一家安插成第一站
 *     （stop.insertedBy 'engine'、priority 'breakfast'、optional——不佔每天 8 站與引擎插站的名額；另帶 detourMin）。原本的每一站都留著、先後不變，只是時刻順延；
 *     會害別的站撞硬規則就不排，那天 plan.warnings 多一條提示 { ruleId: 'breakfast-slot', code: 'hint', hint: true, msg: '今天沒排早餐' }（不是黃字、沒有 poiId）。
 *     整趟一家店只當一天的早餐（engine/breakfast.js assignBreakfasts）。能當早餐的店（知識庫 meals.breakfast）不再被拿去當恢復站、填站、順路站。
 *   · trip.days[].breakfast = { mode: 'hotel'｜'later', poiId, at, pick?, pickIndex?, movedTo? }：他說這天不排（吃飯店早餐／改天去；setBreakfast 寫的）——那天不排早餐、不提示；
 *     每天的 day 上下文多一樣 breakfast { mode, poiId, movedTo }（照常排的日子是 null）。poiId 那家別天引擎不拿（留給推薦）。
 *   · trip.days[].picks[].breakfast = true：他指定這一筆當那天的早餐（swapBreakfast／takeBreakfastOffer 寫的）——不進搜尋，排完之後安插成第一站（stop.breakfast true、priority 照那筆勾選、optional）；
 *     排成第一站會害別的站排不進就落到 plan.dropped（理由寫那一句），引擎另挑。這天不要早餐時當一般的站排。
 *   · trip.days[].picks[].breakfast = false：這一筆不當那天的早餐（換一家換進來、剛好能當早餐的店——engine/choices.js swapInPlace 第 5 步寫的；11-24 主控裁決甲5，推導）。
 *     每天的 day 上下文多一樣 notBreakfast: [poi id]（有才帶這個鍵）；配早餐的尺（rules/_slots.js）跳過它們，那天原本的早餐繼續是早餐。午餐晚餐照常算它。
 *   · 每天的 plan 多一樣 breakfastOffers [{ poiId, fromDate, mode, replaces, detourMin, shiftMin }]（沒有就空陣列）：他記著沒去到的那家可以排在這天（原話 #197），他按了才換。
 *   · 哪一站是這天的早餐一律看 plan.meals.breakfast（引擎排的、他指定的、他勾的站自己落在早餐時段的都算；engine/breakfast.js breakfastOfPlan、breakfastKind）。
 *   · removed 帶 insertedBy 'engine'、priority 'breakfast'（有人照一般的站對引擎排的早餐按了「不去了」）：那天引擎不再排早餐。
 *   · trip.days[].engineBreakfast = '<poi id>'（選填；打包檔沒有，畫面每次重排完記回來——engine/breakfast.js keepBreakfasts）：上一版引擎替這天挑的早餐。
 *     那一家在那天還排得進、沒被佔走就沿用，排不進的那天才重挑（assignBreakfasts 的 keep）：他只動了某一天，別天的早餐不跟著換店（11-12 畫面審查）。
 * - 釘住順序的日子（11-06 第二批；原話 #192「順路站 升級成站時 不應該把原本的行程刪掉 應該是安插進來」、#194；engine/insert.js）：
 *   trip.days[].pinned = { at, sequence: [{ poiId, dwellMin?, insertedBy?, priority? }] }（走廊清單「升級成站」安插之後 applyInsert 寫的）——那天不跑搜尋、
 *   不插恢復站／填站／順路站／坐下來的地方、引擎不另排早餐：照 pinned 的順序組序列（引擎插過的站照記著的放回去）、整條重定時刻、重算，收工線用原時窗（留白可以被用掉）；
 *   撞硬規則的站移到排不進清單、picks 裡有而順序裡沒有的（順延進來的）試每個位置插（planPinnedDay）。那天的 plan 多 pinned: true 與 openSlotUsedMin（用掉幾分留白），
 *   stats.nodes 是 0；day 上下文多 pinned: true（day.window 仍是扣過留白的收工——要重算這條序列的拿 engine/sequence.js rawWindowDay(day)）。
 *   三餐、提示、走廊清單、二選一、早餐的推薦這些後處理照掛。pinned 裡記著的引擎站，別天的引擎不再插同一家。「讓引擎重排這天」＝engine/insert.js unpinDay。
 *   pinned.sequence 的每一筆另可帶 slotOpenMin（那一站記的時候排在當天第二段以後的營業時間；之後提早到、前一段待不完時等到那一段開門）與 off: true（記著但不排的引擎站）；
 *   撞到別站被讓掉的引擎站各出一句提示（plan.warnings 的 { ruleId: 'pinned-order', hint: true }）、列在 plan.yielded。畫面每次重排完呼叫 engine/insert.js repinTrip 把那一條記回旅程檔。
 *   升級成站不動到別天（11-12 審查）：picks[].via 'corridor'（升級進來的那筆勾選）、removed[].via 'insert'（釘住的日子上不去的引擎站）與釘住的日子記著的引擎站，
 *   在別天都是「挑好引擎插站的名單之後才拿掉」（內文 lateIds）——名單的組成跟安插之前一樣，那天搜出來的行程也就不變。
 *   挪店之後引擎補上的站（11-29；engine/choices.js swapOutcome／swapInPlace 的 refill；原話 #206）：補的那一家是一筆勾選時 picks[].refill = { from: 原本排在這個位置、被挪走的那一家, to: 它挪到哪一天 }
 *   （新補的那筆另帶 via 'swap'——後來才加進來的勾選，別天挑好名單才拿掉）；記成引擎排的站時在 pinned.sequence[].refill（排出來的 stop 也帶 refill）。
 *   補上去的是他那天本來就勾了、沒排進的站時那筆的 refill 多 own: true（他的勾選）；沒有 own 的是引擎替他挑的店——那一站不出二選一（下面掛 plan.choices 時扣掉；主控 11-29 裁決 D-3，推導）。
 *   後一種在每一天都只走「挑好才拿掉」那條路，不算進「前幾天插過的」（內文 refilledEngine）——補之前它哪一天都沒排，算進去的話後面日子的名單會遞補一家。
 *   每天的 plan（釘不釘住都有）另多一樣 unplaced：排不進的勾選站（plan.dropped 的那幾家）照 picks 的先後、還沒定時刻的 stop 形狀——安插試算（insertTrial）插完之後拿它們
 *   照釘住的日子同一套再試排一次（之前因為同類上限排不進的，選了「不去」另一家同類之後會排得進來），試算才跟套完重排的一樣。沒有就是空陣列。
 */
export function planTrip({ trip, pois, rules, settings, country, kb, legFn, restPool = [], brief = null, options = {} }) {
  const out = []; const warnings = [];
  let prevTheme = null; let prevType = null;
  const onlyDates = Array.isArray(options.onlyDates) ? new Set(options.onlyDates) : null;
  const persons = personsOf(trip, brief, warnings, cityNamesOf(kb));   // 同行者（T19）：旅程檔 persons → 對得上的需求單（城市也對打包檔的 kb.city）→ 從 party 合成
  // 引擎不插的站：任何一天勾了的（含主行程；他勾的站由 picks 走）、任何一天按過「不去了」的（他拿掉的勾選站、拒絕過的引擎插站）（pickedOrRemoved）、
  // 前幾天已經插過的（同一家店不在兩天都被插）、走廊清單按過「我進去了」之後的日子（options.visited: { [poiId]: 'YYYY-MM-DD' }，裝置端 field.visited；
  // 原話 #138 去過的不再出現；進去那天本身照舊——visitedBefore）
  const pickedOrRemovedAnywhere = pickedOrRemoved(trip);
  // 升級成站（釘住）不能動到別天（原話 #192「順路站 升級成站時 不應該把原本的行程刪掉 應該是安插進來」；11-12 審查）：
  // 引擎每天挑恢復站／填站／順路站／坐下來的地方，都是「先扣掉不拿的店、再取最近的幾家」——多扣一家，名單就往後遞補一家，那天搜出來的行程會跟著變。
  // 所以因為安插才變成「別天不能拿」的店，改成挑好名單之後才拿掉（late）：名單的組成跟安插之前一樣，只是不准選它（它本來就沒被選上——選上的話就不會出現在走廊清單）。
  // 三種：(1) 釘住的日子記著的引擎站——排在它前面的日子不能把同一家先插走（輪到那天之後照舊算「前幾天插過的」）；
  // (2) 走廊清單升級成站加進來的那筆勾選（picks[].via 'corridor'；engine/insert.js applyInsert 寫的；之後對它按了「不去了」，removed 那一筆帶同一個記號、照樣算這一種）；
  // (3) 釘住的日子上不去的引擎站（removed[].via 'insert'：安插的選項裡選了「不去」的、釘住之後在畫面按「不去了」的）——那天之前的日子挑好才拿掉，那天起照舊算插過的。
  // 11-12 實跑（七天包，42 個直接排得下的安插套完之後對那天每一站各按一次不去了，共 333 次）：removed 不帶記號的話別天變了 15 次（14 次是拒絕引擎站），帶了是 0 次。
  // 上一版把 (1) 一開始就算成「插過」：七天包（段 K 待套用版）42 個直接排得下的安插有 15 個套了之後 8/15、8/18 跟著變（什麼都不插、只把 8/16 或 8/17 照原順序釘住也會）。
  // 沒有釘住的日子、沒有升級過的勾選時這三個集合都是空的，跟以前一樣。
  const pinnedEngine = pinnedEngineIds(trip);
  // 換一家、二選一選了 B 也不能動到別天（11-24；同一個道理）：換進來、原本哪一天都沒勾的 B 那筆勾選帶 via 'swap'，跟升級進來的勾選一樣算第 (2) 種（corridorPickIds 一起收）；
  // 換掉的 A（swapped[].hold；engine/choices.js heldSwaps）在每一天都照換之前的樣子不拿——原本是一般勾選的一開始就扣掉（pre）、原本是後來才加進來的挑好才拿掉（late）。
  // 沒有這兩種記號的舊紀錄照舊：換掉的店只在它被換掉的那一天不拿（swappedAwayFrom）。
  // 等級：推導、待收口（主控 11-24 裁決甲3 採用；10-16 的推導「換掉的店別天照舊可以被引擎排」作廢）。
  const swapHeld = heldSwaps(trip);
  const upgradedPicks =swapHeld.late.size ? new Set([...corridorPickIds(trip), ...swapHeld.late]) : corridorPickIds(trip);
  const insertDrops = insertDroppedEngine(trip);   // Map<日期, [poi id]>
  // 引擎自己插站要認「同一處」（知識庫欄位 samePlace：同一個地點寫成兩筆；主控 11-11 定「同一處當同一家」，11-17 補到引擎插站的池）：
  // 引擎不拿某一家的每一個理由（任何一天勾過、按過「不去了」、前幾天插過、去過、這天換掉過、留給早餐），同一處的另一筆都一起算——不拿（withTwins 把那一批 id 連同一處的另一筆一起收進來）；
  // 一批要插的候選裡同一處的兩筆只留排在前面的那一筆（onePerPlace；挑好名單之後才拿掉，名單的組成不變）。
  // 之前只有早餐、分配器、換一家認：七天包與公務包的 8/15，引擎把「瑞鳳殿（伊達政宗靈屋）」插在他勾的主行程「瑞鳳殿 盂蘭盆特別御開帳」前面，同一個地方連排兩站（10-27 起就這樣）。
  // 知識庫沒有任何一筆寫 samePlace 時 twinsOf 是空的，下面兩個函式原樣回傳、不多做事（舊打包檔每天的結果不變）。
  const twinsOf = placeTwins([...Object.values(pois ?? {}), ...restPool]);
  const withTwins = (ids) => {
    if (!twinsOf.size) return ids;
    const out = new Set(ids);
    for (const id of ids) for (const t of twinsOf.get(id) ?? []) out.add(t);
    return out;
  };
  const onePerPlace = (list, takenIds = []) => {
    if (!twinsOf.size) return list;
    const blocked = new Set();
    const block = (id) => { for (const t of twinsOf.get(id) ?? []) blocked.add(t); };
    for (const id of takenIds) block(id);
    return list.filter((c) => (blocked.has(c.poi.id) ? false : (block(c.poi.id), true)));
  };
  const lateIds = withTwins(new Set([...pinnedEngine, ...upgradedPicks, ...[...insertDrops.values()].flat()]));
  const notLate = (c) => !lateIds.has(c.poi.id);
  // 一開始就不拿的店（任何一天勾過、按過「不去了」的）要扣掉上面 (2)(3)：它們走「挑好才拿掉」那條路
  const preExcludedPicks = upgradedPicks.size || insertDrops.size ? pickedOrRemoved(trip, { skipLate: true }) : pickedOrRemovedAnywhere;
  const preExcluded = swapHeld.pre.size ? new Set([...preExcludedPicks, ...swapHeld.pre]) : preExcludedPicks;
  // 挪店之後引擎補上、記成引擎站的那幾家（釘住的順序裡帶 refill 的；engine/choices.js，11-29）：補之前它們哪一天都沒排，所以每一天都只走「挑好才拿掉」那條路
  // （它們已經在 pinnedEngine／lateIds 裡），不算進「前幾天插過的」——算進去的話，那天之後的日子一開始就扣掉它、名單遞補一家，行程會跟著變。
  const refilledEngine = refillEngineIds(trip);
  const insertedSoFar = new Set();
  const markInserted = (id) => { if (!refilledEngine.has(id)) insertedSoFar.add(id); };
  const pinnedPlaced = new Set();   // 前面釘住的日子真的排進去的引擎站：兩個釘住的日子記著同一家時只留前面那天的
  const poolById = new Map();       // 釘住的日子要把記著的引擎站對回 POI（pois 沒有就找 restPool）；用到才建
  const enginePoiOf = (id) => { if (pois[id]) return pois[id]; if (!poolById.size) for (const p of restPool) if (p?.id) poolById.set(p.id, p); return poolById.get(id) ?? null; };
  const shopping = shoppingDaysOf(trip, settings, warnings);   // 購物日欄位寫壞了記整趟警告、照樣排（總則 0）
  // 早餐（原話 #196；11-06 第二批）：國家層有早餐段才有這回事（沒有這個鍵時 bfSlot 是 null，下面跟早餐有關的每一步都不動作，舊打包檔的結果不變）。
  // 住宿旁邊能當早餐的店留給早餐（走路 ≤ settings.breakfastWalkMaxMin 的那幾家；bfReserved 併進每天的 exclude）：恢復站、填站、順路站三個池都不拿——
  // 不然填站先把那家用掉，同一家店又不在兩天都被插，輪到它該當早餐的那天就只剩備案或營業不固定的。離住宿遠的（松島的星鰻丼、上杉的麵包店）當不了引擎排的早餐，照舊可以當填站。
  // 11-11 實跑、11-12 換成最後的知識庫重跑相同（段 K 待套用版的七天包）：不保留的話，引擎把 そばの神田 當成 8/14 11:06 的填站（插在 11:35 的牛舌午餐前）、Cafe de 埃比昂 當成 8/16 早上的填站，
  // 三天的早餐變成 8/13 立ちそば処 杜、8/14 外帶飯糰 あみ（營業不固定）、8/16 DaTe Cafe O'rder（研究標備案）；保留之後是 杜、神田、埃比昂。
  // 代價：8/16 早上的填站從咖啡廳換成商店街（多一句「不是購物日」），七天包七天的分數合計從 3768.75 變 3718.75（8/14 少 2.75、8/15 多 16.25、8/16 少 63.5）；公務版、試走版兩種做法每天都相同。
  // 他自己勾的、走廊清單、換一家都不受影響。
  const bfSlot = breakfastSlotOf(country, settings);
  const nearSomeHome = bfSlot ? breakfastNearHome({ trip, legFn, settings }) : () => false;
  const bfReserved = bfSlot ? restPool.filter((p) => p && servesBreakfast(p) && nearSomeHome(p)).map((p) => p.id) : [];
  const work = [];   // 跟 out 一格對一格：每天排完之後安插早餐、掛提示要用的（住宿、這天拒絕過哪幾種引擎插站、他指定的早餐）；跳過沒排的日子是 null
  trip.days.forEach((d, index) => {
    const home = resolveHome(trip, d.date);
    // 安插的選項裡在這天選了「不去」的引擎站：從這天起照舊算「插過的」（它本來就是這天插的；這天之前的日子走挑好才拿掉那條路）
    for (const id of insertDrops.get(d.date) ?? []) insertedSoFar.add(id);
    // 時窗先算（下面要用它判這天要不要早餐）；它的整趟警告照舊在「固定時段日卻沒有固定時段」那句之後才記，警告的先後不變
    const win = dayWindow(d, index, settings, d.type === 'arrival' || d.type === 'departure' ? airportTransitMin({ legFn, home, settings }) : 0, country);
    // 他說這天不排早餐（旅程檔 days[].breakfast：吃飯店早餐／改天去）；這天要不要早餐的靜態那一半——早餐段跟原時窗有重疊、他沒說不排（被固定時段蓋住要排完才知道）
    const bfChoice = bfSlot ? breakfastChoiceOf(d) : null;
    const wantsBreakfast = Boolean(bfSlot) && !bfChoice && overlapMin(win.raw.startMin, win.raw.endMin, bfSlot.core[0], bfSlot.core[1]) > 0;
    let forcedBreakfast = null;   // 他指定當早餐的那一筆勾選（picks[].breakfast；engine/breakfast.js swapBreakfast／takeBreakfastOffer 寫的）
    // 釘住順序的日子（原話 #192、#194；engine/insert.js）：照 pinned 的順序排，不跑搜尋。指定的早餐在這種日子不抽出來——它在順序裡的哪個位置就排哪個位置
    const pin = pinnedOf(d);
    let pinBreakfastSeen = false;
    const ordered = [];   // 這天勾的每一站照 picks 的先後（含指定的早餐）：排完之後把排不進的那幾站照原樣記在 plan.unplaced，安插試算要拿它們再試排
    const candidates = (d.picks ?? []).map((p) => {
      const poi = pois[p.poiId];
      if (!poi) { warnings.push({ code: 'pick-unknown', date: d.date, msg: `${d.date} 的 ${p.poiId} 不在知識庫` }); return null; }
      // 指定的早餐不進搜尋：其餘的站照常排完，再把它安插成第一站——他換一家早餐、按了「或 X」之後，別的站的先後才不會跟著翻。這天不要早餐（晚出門日）就當一般的站排
      if (!pin && wantsBreakfast && p.breakfast === true && !forcedBreakfast) { forcedBreakfast = { poi, pick: p }; ordered.push({ poi, priority: p.priority ?? 'want', breakfastPick: p }); return null; }
      const fixedWindow = fixedWindowOf(p.fixedWindow, settings, warnings, d.date, poi);
      const cand = { poi, priority: p.priority ?? 'want', dwellMin: p.dwellMin ?? fixedSpanMin(fixedWindow), fixedWindow, designated: (d.designated ?? []).includes(p.poiId), isAnchor: d.anchor?.poiId === p.poiId || Boolean(d.anchor?.poiIds?.includes(p.poiId)), errand: Boolean(p.errand), deferredFrom: p.deferredFrom ?? null };
      if (pin && wantsBreakfast && p.breakfast === true && !pinBreakfastSeen) { pinBreakfastSeen = true; cand.breakfastPick = p; }
      ordered.push(cand);
      return cand;
    }).filter(Boolean);
    // 主行程：單站型用那站；主題型用骨架店的第一家當顯示名（畫面不得露出 theme 鍵值）
    const anchorPoi = d.anchor?.poiId ? pois[d.anchor.poiId] : (d.anchor?.poiIds?.length ? pois[d.anchor.poiIds[0]] : null);
    const themeCategory = themeCategoryOf(d, warnings);
    // fixed 日卻沒有任何一站帶固定時段（旅程檔手改漏了、或 fixedWindow 寫壞被拿掉）：那天會照營業時間當普通站排、整天像普通日，記整趟警告（10-14 T23 審查）
    if (d.type === 'fixed' && !candidates.some((c) => c.fixedWindow)) warnings.push({ code: 'fixed-day-no-window', date: d.date, msg: `${d.date} 標了固定時段日，但沒有一站帶固定時段（picks[].fixedWindow），會場會照營業時間當普通站排` });
    for (const w of win.warnings) warnings.push({ ...w, date: d.date, msg: `${d.date} ${w.msg}` });
    // 那天在場的人與合併後的調整（T19）：party＝在場人數（有 dates 的只算那幾天；倍率那條照舊 ≥2 就 partyWalkFactor）；人之間取最鬆（原話 #144）
    const present = presentOn(persons, d.date);
    const adjust = mergeAdjustments(present);
    // 釘住順序的日子：記在順序裡的引擎站也算這天的區域——它們當初是在當日區域裡挑的；之後他把同一區唯一勾的那一站按掉，那一區不能就這樣變成「出了今天的區域」再罰一次
    // （11-12 實跑：七天包 8/18 安插時選了「不去 伊達的牛舌本舖」，引擎插的 ふじや千舟 所在的區就不在當日區域裡了，試算 340.25 分、重排 280.25 分，差的 60 就是離開區域的罰）
    const pinEngineZones = pin ? pin.sequence.filter((e) => e.insertedBy === 'engine').map((e) => enginePoiOf(e.poiId)).filter(Boolean).map((p) => ({ poi: p })) : [];
    const notBreakfast = bfSlot ? (d.picks ?? []).filter((p) => p?.breakfast === false && p.poiId).map((p) => p.poiId) : [];
    const regionZones = regionZonesOf({ home, candidates: pin ? [...candidates, ...pinEngineZones] : candidates, anchorPoi });
    const day = {
      date: d.date, type: d.type ?? 'normal', earlyDay: Boolean(d.earlyDay), dayTrip: Boolean(d.dayTrip), party: present.length,
      persons: present, adjust,
      dayTripNext: prevType === 'daytrip' || Boolean(trip.days[index - 1]?.dayTrip),
      themeCategory, prevThemeCategory: prevTheme,
      anchorPoiId: anchorPoi?.id ?? null, anchorName: anchorPoi?.name_zh ?? d.anchor?.theme ?? null,
      designated: d.designated ?? [], designatedNames: Object.fromEntries((d.designated ?? []).map((id) => [id, pois[id]?.name_zh ?? id])),   // 規則 designated 的黃字寫店名用
      regionZones, homeZoneId: home?.zoneId ?? null,
      // 外地的區與末班車（原話 #190；11-06）：哪幾區回住宿要搭車、區對區搭車的末班；沒有就 null（規則 last-train、night-slot、day-trip-night 讀）。
      // serviceDay＝那天跑哪一種時刻表（末班分日別時取哪一班；日期看不懂是 null）
      away: awayOf({ zones: regionZones, home, legFn, kb, date: d.date, country }), lastLegs: lastLegsOf({ zones: regionZones, legFn, date: d.date, country }),
      serviceDay: serviceDayOf(d.date, country),
      window: { startMin: win.startMin, endMin: win.endMin }, windowRaw: win.raw, openSlotMin: win.openSlotMin,
      openSlotSkipped: win.warnings.some((w) => w.code === 'open-slot-skipped'),
      taxRefundBufferMin: win.taxRefundBufferMin,   // 離境日真的扣掉的免稅緩衝（國家層 taxRefund，T20）；plan-report 與之後的離境日畫面讀，其餘日子 0
      // 夜間站：早起日前一晚、旅程檔手標、在場有人「不排」（adjust.nightSlot none）都不排；「少排」（less）那天 night-slot 的罰分減半（推導）
      nightSlotOff: Boolean(d.nightSlotOff) || Boolean(trip.days[index + 1]?.earlyDay) || adjust.nightSlot === 'none',
      nightSlotLess: adjust.nightSlot === 'less',
      // 購物日（原話 #36、#55；DESIGN §1.5）：規則 shopping-day 讀；非購物日 false／null
      shoppingDay: shopping.has(d.date), shoppingFromMin: shopping.get(d.date)?.fromMin ?? null,
      // 早餐（原話 #196）：他說這天不排——{ mode: 'hotel' 吃飯店早餐｜'later' 改天去, poiId: 原定那家或 null, movedTo: 那家後來排到哪一天或 null }；照常排早餐的日子、國家層沒有早餐段都是 null。
      // 規則 breakfast-slot 與三餐的尺（rules/_slots.js）讀它：那天不要早餐、不罰、不提示
      breakfast: bfChoice ? { mode: bfChoice.mode, poiId: bfChoice.poiId, movedTo: bfChoice.movedTo } : null,
      // 這天照他調過的順序排（旅程檔 days[].pinned；engine/insert.js）：有才帶這個鍵。window 照舊是扣過留白的收工，重算這天的序列要用 rawWindowDay(day)
      ...(pin ? { pinned: true } : {}),
      // 這天不當早餐的站（旅程檔 picks[].breakfast === false：換一家換進來、剛好能當早餐的店；engine/choices.js swapInPlace 第 5 步，11-24）：有才帶這個鍵。
      // 配早餐的尺（rules/_slots.js）跳過它們——那天原本的早餐繼續是早餐
      ...(notBreakfast.length ? { notBreakfast } : {}),
    };
    // 只試排幾天（options.onlyDates）：其他日子不跑 planDay，plan 回 null；上下文與主題的傳遞照常
    if (onlyDates && !onlyDates.has(d.date)) {
      if (pin) for (const e of pin.sequence) if (e.insertedBy === 'engine') markInserted(e.poiId);   // 跳過沒排的釘住日：它記著的引擎站照樣算插過（跟整趟排時同一個池）
      out.push({ date: d.date, day, plan: null });
      work.push(null);
      prevTheme = themeCategory; prevType = d.dayTrip ? 'daytrip' : (d.type ?? 'normal');
      return;
    }
    // 先照他勾的排；走路連跑破表（插恢復站）或等開門超過留白（填空檔）才把那種站加進候選重排一次，有比較好才採用。
    // 不每天都加：價值 0 的候選不受上界剪枝，試走包的 8/15 一加就從 276 節點變 6 萬節點、撞 800 ms 預算（2026-10-11 實測），結果還一樣。
    // 他拒絕過哪一種（原話 #126；profile §2.4「當天不再重插，連跑警告降成提示」）那天就不插那一種、它的觸發警告標 hint，畫面用提示樣式。
    const rejected = rejectedKinds(d.removed);
    // 他在這天換掉過的站（二選一選了 B 頂掉的 A、「換一家」換掉的）與二選一沒選、別天也排不進的那家（trip.deferred 裡 unplaced）：這天引擎不再把它當恢復站／填站插回來
    // （choices.js swappedAwayFrom 只管這一天。別天：11-24 起原位置換掉的店帶 hold，引擎整趟都不自己排它——已經在上面的 preExcluded／lateIds 裡，主控 11-24 採用、推導待收口，
    //   10-16 的推導「別天照舊可以被引擎排」作廢；沒有 hold 的舊紀錄與 unplaced 的別天照舊。他自己從二選一、走廊清單、換一家清單照舊選得到——原話 #138）
    // 同一處的另一筆一起算（withTwins）：他勾的「瑞鳳殿 盂蘭盆特別御開帳」在這份清單裡，「瑞鳳殿（伊達政宗靈屋）」就也在；別天引擎已經插過的店的另一筆同理
    const exclude = withTwins(new Set([...preExcluded, ...insertedSoFar, ...visitedBefore(options.visited, d.date), ...swappedAwayFrom(trip, d.date), ...bfReserved]));
    // 坐下來的地方（spot：海邊、公園、展望台）每天都進第一趟候選（optional、價值 0、最多 settings.spotPoolMax 家）：它的用處是把等固定時段的時間坐掉，
    // 第二趟才加會看不到（第一趟為了少等會跑去別區再回來）；拒絕過恢復站的那天不加（原話 #172 採的做法；10-16）；在場的人不想去的店型不拿（T19）
    const spots = onePerPlace(rejected.has('rest') ? [] : restPool
      .filter((p) => p && p.category === 'spot' && engineMayInsert(p) && (day.regionZones ?? []).includes(p.zoneId) && !exclude.has(p.id) && !personAvoids(day.adjust, p))
      .slice(0, settings.spotPoolMax ?? 2)
      .map((p) => ({ poi: p, priority: 'rest', optional: true, insertedBy: 'engine', dwellMin: p.dwellMin ?? 30 }))
      .filter(notLate));   // 挑好才拿掉（見上面 lateIds）：下面恢復站、填站、順路站三個池同一個做法；同一處的兩筆只留前面那一筆（onePerPlace）
    // 這一天從搜尋排到順路站的整套（runDay）：平常就跑一次（他勾的全部）；早餐的推薦要知道「把他勾的那一站早餐換掉之後這天會排成什麼樣」時，拿少一站的勾選再跑一次（work[].replanWithout）。
    // 換一家、二選一選了 B 不走這裡（11-24 起）：那兩個動作都是原位置換掉、並把那天釘住（engine/choices.js swapInPlace），之後那天照釘住的順序排（下面 planPinnedDay）。
    // 11-17 的「他當場選的那一家沒排進去就多算 60 分再排一次」（candidate.chosen、engine/core.js chosenPullOf）因此沒有人用，拿掉了；
    // 他按「讓引擎重排這天」之後這天回到這裡整天重新搜尋，換進來的那一家跟其他勾選站一樣比分數。
    const runDay = (candidates) => {
      const planOnce = (dayCtx) => {
        let p = planDay({ candidates: [...candidates, ...spots], day: dayCtx, home, legFn, rules, settings, country, kb, options });
        // 恢復站與填站：同一處的兩筆只留前面那一筆，跟坐下來的地方同一處的也不留（同一趟搜尋裡不會把同一個地方排成兩站）
        const extra = onePerPlace(extraCandidates({ restPool, candidates, day: dayCtx, exclude, home, plan: p, settings, rejected, legFn }).filter(notLate), spots.map((c) => c.poi.id));
        if (extra.length) {
          const withExtra = planDay({ candidates: [...candidates, ...spots, ...extra], day: dayCtx, home, legFn, rules, settings, country, kb, options });
          if ((withExtra.complete && !p.complete) || (withExtra.complete === p.complete && withExtra.score > p.score)) p = withExtra;
        }
        return p;
      };
      let plan = planOnce(day);
      // 末班車對他勾的站不是牆（規則 last-train 只擋引擎插的；總則 0、3），但能趕上就該趕上。排出來有他勾的站趕不上時再排（平常日沒有人趕不上，不多跑）：
      // 把末班車當牆（day.lastTrainWall）排一次——他勾的每一站都還在，就是「換個順序就趕得上」，用它；有站因此少掉，那幾站才是真的趕不上，免除它們（except）再排，
      // 其餘的照樣要趕上；最多試 LAST_TRAIN_RETRY_MAX 次，試不出來就用原本的排法。最後還趕不上的站在下面掛提示。
      // 11-06 實跑比過（合成夾具 5 個＋審查的兩個探針共 7 個情境，另跑帶 14 條真末班的三個打包檔）：
      // (甲) 末班車對誰都是牆（上一版）：7 個情境裡他勾的站被丟掉 6 站，3 站是主行程；
      // (乙) 只放行、不再排：一站不丟，但換個順序就趕得上的那天照樣排成趕不上（夏天中午的市區會曬，分數偏好先逛市區再去海邊），
      //     而且一有站趕不上、同一天別的站也跟著排到末班之後（花火散場後才去逛市區的庭園、日歸湯泡完才去寺）——共 10 條提示；
      // (丙) 這裡的做法：一站不丟、提示 7 條，都是真的趕不上的。只當牆再排一次、不免除再排的話是 9 條（一站趕不上，別的站就沒人管）。
      // 三個打包檔上四種做法每天的序列都相同（沒有一站碰到末班，也就不會多跑）。
      const missesOf = (p) => lastTrainMisses({ sequence: p.sequence, day, home, legFn }).filter((m) => !m.stop.insertedBy).length;
      const missed = missesOf(plan);
      if (missed) {
        const mine = plan.sequence.filter((s) => !s.insertedBy).map((s) => s.poi.id);
        const except = [];
        for (let round = 0; round < LAST_TRAIN_RETRY_MAX; round++) {
          const trial = planOnce({ ...day, lastTrainWall: { except: [...except] } });
          const kept = new Set(trial.sequence.map((s) => s.poi.id));
          const lost = mine.filter((id) => !kept.has(id));
          if (lost.length) { except.push(...lost); continue; }
          // 每一站都在：整天沒有因此變得不成立、趕不上的站也沒有變多才採用
          if ((trial.complete || !plan.complete) && missesOf(trial) <= missed) plan = trial;
          break;
        }
      }
      // 順路站（原話 #170）：不進 DFS（價值 30 的候選會把節點吃爆，試走包兩天都撞 800 ms），改成貪婪插入——
      // 對排好的序列，每家候選試每個位置、整條重定時刻與重算分數，分數有變好、沒撞硬規則才收
      if (!(rejected.has('filler') || rejected.has('onway'))) {
        // 這天序列裡已經有的站（含剛才搜尋插進來的恢復站、填站）連同一處的另一筆都不當順路站；順路站彼此同一處的也只留一筆
        const onway = onePerPlace(onTheWayCandidates({ restPool, day, exclude: new Set([...exclude, ...withTwins(plan.sequence.map((s) => s.poi.id))]), home, plan, legFn, settings }).filter(notLate));
        plan = insertOnTheWay({ plan, onway, day, home, legFn, rules, settings, country, kb });
      }
      return plan;
    };
    // 釘住順序的日子不搜尋：照記著的順序組序列、重定時刻、重算（engine/insert.js planPinnedDay）。記著的引擎站還留不留得住在這裡判：
    // 任何一天勾過或按過「不去了」的、這天之前按過「我進去了」的、前面釘住的日子已經排過的不留；引擎排的早餐在這天不要早餐時（他說不排、早餐段不在時窗裡）不留
    const gonePinned = pin ? new Set([...pickedOrRemovedAnywhere, ...visitedBefore(options.visited, d.date), ...pinnedPlaced]) : null;
    const plan = pin
      ? planPinnedDay({ pinned: pin, candidates, swapped: d.swapped, enginePoi: enginePoiOf, engineGone: (id) => gonePinned.has(id), allowEngineBreakfast: wantsBreakfast, day, home, legFn, rules, settings, country, kb, options })
      : runDay(candidates);
    if (pin) for (const s of plan.sequence) if (s.insertedBy) pinnedPlaced.add(s.poi.id);
    for (const s of plan.sequence) if (s.insertedBy) markInserted(s.poi.id);
    // 釘住的日子記著的引擎站，這天之後的日子一律算插過——這天因為撞到別站暫時沒排進去的也算（釘住之前它就是這天插的，後面的日子本來就不拿它）
    if (pin) for (const e of pin.sequence) if (e.insertedBy === 'engine') markInserted(e.poiId);
    // 順延過來的站（picks[].deferredFrom）這天排不進了：整趟警告、不罰；trip.deferred 那筆不自動改（DESIGN §6.3.2 寫的 toDate 回 null／status 'dropped' 沒做，只出警告）
    for (const c of candidates) {
      if (c.deferredFrom && plan.dropped.some((x) => x.poi.id === c.poi.id)) warnings.push({ code: 'deferred-dropped', date: d.date, poiId: c.poi.id, msg: `${c.poi.name_zh ?? c.poi.id} 從 ${monthDay(c.deferredFrom)} 順延到這天，但這天排不進了` });
    }
    out.push({ date: d.date, day, plan });
    // replanWithout：這天少勾某一站會排成什麼樣（同一份不拿的店、同一套流程；只在算早餐的推薦時用，平常不跑）。同一站只重排一次：他記著好幾家沒去到的早餐時，每一家都會來問同一天
    const replans = new Map();
    const replanWithout = (poiId) => { if (!replans.has(poiId)) replans.set(poiId, runDay(candidates.filter((c) => c.poi.id !== poiId))); return replans.get(poiId); };
    work.push({ home, rejected, forcedBreakfast, replanWithout, pinned: Boolean(pin), ordered });
    prevTheme = themeCategory; prevType = d.dayTrip ? 'daytrip' : (d.type ?? 'normal');
  });
  // 早餐（原話 #196）：每天的站都排完才安插（engine/breakfast.js）——他指定的那一筆、沒指定就由引擎從知識庫挑一家，都排成第一站；原本的每一站留著、先後不變，只是時刻順延。
  // 整趟一起分（一家店只當一天的早餐；每一種分法都試過、挑整趟最好的）。回還記著、等著推薦的那幾家（下面掛推薦用）。
  const remembered = bfSlot ? planBreakfasts({ out, work, trip, pois, restPool, legFn, rules, settings, country, kb, visited: options.visited, taken: lateIds.size || swapHeld.pre.size ? new Set([...preExcluded, ...pinnedEngine, ...[...insertDrops.values()].flat()]) : pickedOrRemovedAnywhere, reserved: bfReserved, held: upgradedPicks, withTwins, onePerPlace }) : [];
  // 每天排完之後掛上去的（不進分數；早餐安插會整天重算警告，所以都在它之後）
  out.forEach((x, i) => {
    if (!x.plan) return;
    const { day } = x; const { home, rejected } = work[i];
    let plan = x.plan;
    // 他拒絕過哪一種引擎插的站，那一種的觸發警告降成提示（原話 #126）
    if (rejected.size) plan = { ...plan, warnings: plan.warnings.map((w) => (rejected.has(TRIGGER_KIND[w.ruleId]) ? { ...w, hint: true } : w)) };
    // 他勾的站是在場的人不想去的店型（T19）：照排，那站多一條提示 person-avoid（hint、不罰、不進規則檔——跟 leg-suggest 同一種後處理）
    const avoidHints = personAvoidWarnings(plan.sequence, day.adjust);
    if (avoidHints.length) plan = { ...plan, warnings: [...(plan.warnings ?? []), ...avoidHints] };
    // 一日遊回到市區已經晚於 settings.dayTripNightReturnByHM、後面還排了他勾的市區夜間站（原話 #190；11-06）：照排，那站多一條提示（hint、不罰；同一種後處理）
    const lateNightHints = dayTripNightHints({ sequence: plan.sequence, day, settings, country });
    if (lateNightHints.length) plan = { ...plan, warnings: [...(plan.warnings ?? []), ...lateNightHints] };
    // 他勾的站趕不上末班車（知識庫有那條路的末班才判）：照排，那站多一條提示（hint、不罰；同一種後處理）。引擎自己插的由規則 last-train 擋
    const lastTrain = lastTrainHints({ sequence: plan.sequence, day, home, legFn, kb });
    if (lastTrain.length) plan = { ...plan, warnings: [...(plan.warnings ?? []), ...lastTrain] };
    // 這天要早餐卻沒排到（引擎也排不進）：一句提示「今天沒排早餐」（hint、沒有 poiId；原話 #196 他本來就可能吃飯店，不是黃字）。他說這天不排的日子不提示
    const noBreakfast = bfSlot ? breakfastHints({ sequence: plan.sequence, day, settings, country }) : [];
    if (noBreakfast.length) plan = { ...plan, warnings: [...(plan.warnings ?? []), ...noBreakfast] };
    // 這天哪一站是哪一餐（原話 #195；11-06 第二批）：{ breakfast, lunch, dinner } 各是站的 id 或 null，照排好的序列算、不進分數（缺午餐晚餐的罰是規則 meal-slots 的事，同一把尺）。
    // 畫面拿它知道這一站是哪一餐、換一家（engine/swap.js）拿它決定列「能當那一餐的店」還是「同店型」
    // unplaced：這天排不進的勾選站（plan.dropped 的那幾家）照 picks 的先後、還沒定時刻的 stop 形狀（帶他寫的停留與固定時段）——走廊清單升級成站的安插試算（engine/insert.js insertTrial）
    // 插完要拿它們照釘住的日子同一套再試排一次，試算才會跟套完重排的一樣；沒有排不進的站就是空陣列
    const droppedIds = new Set((plan.dropped ?? []).map((q) => q.poi.id));
    x.plan = { ...plan, meals: planMealsOf({ sequence: plan.sequence, day, settings, country }), unplaced: droppedIds.size ? work[i].ordered.filter((c) => droppedIds.has(c.poi.id)).map((c) => pickStopOf(c, undefined, settings)) : [] };
  });
  // 走廊清單與長段提示（T15）：七天都排完才算，掛在排好的序列旁，不進分數、不改時刻。exclude 比引擎插站多扣「任何一天引擎插過的站」（不只前幾天）：
  // 同一家店在別天是站就不當走廊——10-16 審查：仙台朝市早餐是 8/16 的引擎站卻列在 8/12、8/15 的走廊，8/12 按「升級」會把它變成 8/12 的站、8/16 就不插了。今天序列裡的站 corridorFor 自己扣。
  // 按過「我進去了」的（options.visited）從進去那天之後不再列（visitedBefore；原話 #138），進去那天照列、勾要看得到
  const sequences = out.map((x) => x.plan?.sequence ?? []);
  for (const x of out) if (x.plan) x.plan = attachCorridor({ plan: x.plan, home: resolveHome(trip, x.date), pool: restPool, legFn, settings, day: x.day, exclude: corridorExclude(trip, sequences, visitedBefore(options.visited, x.date)) });
  // 二選一（T16）：也是七天排完才算（exclude 要扣任何一天序列裡的站，含別天引擎插的：XXNT 是 8/15 的引擎站就不當 8/17 的 B；
  // 這天換掉過的與 unplaced 的 A 也不當這天的 B——swappedAwayFrom，10-16 審查）；不進分數與時刻。
  // 同一處的另一筆一起算（withTwins；11-24 傍晚主控裁決乙6，跟引擎插站的池同一張對照表）：別天他勾的站、別天引擎已經排的站、按過「不去了」的站，另一筆都不拿來當 B
  // （這天行程裡的站的另一筆 engine/swap.js swapCandidates 本來就不列；來源是今天排不進的勾選站時由 proposeChoices 自己擋）。知識庫沒有 samePlace 時原樣
  // 引擎挑的補站（挪店之後補上、記成勾選的那一種；engine/choices.js engineFilledPicks）不出二選一（11-29 裁決 D-3）
  const inAnySequence = new Set(sequences.flat().map((s) => s.poi.id));
  out.forEach((x, i) => { if (x.plan) x.plan = { ...x.plan, choices: proposeChoices({ plan: x.plan, date: x.date, pool: restPool, legFn, settings, exclude: withTwins(new Set([...pickedOrRemovedAnywhere, ...inAnySequence, ...visitedBefore(options.visited, x.date), ...swappedAwayFrom(trip, x.date)])), engineFilled: engineFilledPicks(trip.days[i]) }) }; });
  // 早餐的推薦（原話 #197「後續的其中一天在不影響原定行程的前提下 可以再推薦我一次」）：他按過「吃飯店早餐」「改天去」而記著的那家，掛在後面合格的日子的 plan.breakfastOffers，
  // 他按了才換（engine/breakfast.js takeBreakfastOffer）。已經被勾進哪一天、或已經在哪一天序列裡的不再推薦。沒有就是空陣列（國家層沒有早餐段也是）。
  const offers = remembered.length
    ? breakfastOffers({
      entries: remembered.filter((e) => !pickedOrRemovedAnywhere.has(e.poi.id) && !inAnySequence.has(e.poi.id)),
      days: out.map((x, i) => (x.plan ? { date: x.date, day: x.day, plan: x.plan, home: work[i].home, visited: visitedBefore(options.visited, x.date), replanWithout: work[i].replanWithout, pinned: work[i].pinned } : null)).filter(Boolean),
      legFn, rules, settings, country, kb, giveWay: BREAKFAST_POLICY.giveWay,
    })
    : null;
  for (const x of out) if (x.plan) x.plan = { ...x.plan, breakfastOffers: offers?.get(x.date) ?? [] };
  return { days: out, warnings };
}

/**
 * 「住宿旁邊」的尺（引擎排得成早餐的店）：breakfastNearHome({ trip, legFn, settings }) → (poi) → 從這趟任何一晚的住宿走得到（不搭車）、走路 ≤ settings.breakfastWalkMaxMin（預設 12）。
 * planTrip 拿它把住宿旁能當早餐的店留給早餐（bfReserved：恢復站、填站、順路站三個池都不拿）；分配器 engine/allocate.js 拿同一把尺判「只供早餐的吃的店不分」——
 * 離住宿遠、要搭車的店引擎不會排成早餐（先吃再上車），留給早餐等於沒有人排它。
 */
export function breakfastNearHome({ trip, legFn, settings = {} }) {
  const homes = [...new Set((trip?.days ?? []).map((d) => resolveHome(trip, d.date)))];
  const maxWalk = settings.breakfastWalkMaxMin ?? 12;
  return (p) => homes.some((h) => { const leg = legFn(h, p); return Boolean(leg) && (leg.rideMin ?? 0) === 0 && (leg.walkMin ?? 0) <= maxWalk; });
}

/**
 * 整趟的早餐安插（planTrip 每天都排完之後呼叫；國家層有早餐段才會進來）。直接改 out[i].plan；回還記著、等著推薦的那幾家 [{ fromDate, mode, poiId, poi }]。
 * 1. 他指定的早餐（work[i].forcedBreakfast＝那天 picks 裡標 breakfast: true 的那一筆）：排成第一站（engine/breakfast.js tryBreakfastFirst）；
 *    排成第一站會害別的站撞硬規則就不排，落到那天的排不進清單（理由寫那一句），那天改由引擎挑。
 * 2. 他勾的站裡已經有一站算早餐的日子（rules/_slots.js mealAssignments）：不另排，那家連同一處的另一筆算被佔走。
 * 3. 要早餐卻沒有的日子（那天拒絕過引擎排的早餐——removed 記了 priority 'breakfast'——就不排）：breakfastOptions 列出排得進的店、assignBreakfasts 整趟一起分。
 *    不拿的店：任何一天勾過／按過「不去了」的（taken）、任何一天序列裡的（含引擎插的）、那天之前按過「我進去了」的、那天換掉過的，連同一處的另一筆；
 *    他記著要改天去的那幾家算被佔走（留給推薦），不扣在清單裡——這樣他按「吃飯店早餐」前後，其他日子可排的家數與先後都不變，挑到的店也就不變。
 *    held（走廊清單升級成站加進來的勾選，planTrip 的 lateIds 第 (2) 種）同一個做法：算被佔走、不扣在別天的清單裡（taken 已經不含它們）——
 *    他升級了一家能當早餐的店（站裡的 DaTe Cafe O'rder 就常出現在走廊清單），別天各家早餐的比較基準不能跟著變（原話 #192）。
 */
function planBreakfasts({ out, work, trip, pois, restPool, legFn, rules, settings, country, kb, visited, taken, reserved = [], held = new Set(), policy = BREAKFAST_POLICY, withTwins = (ids) => ids, onePerPlace = (list) => list }) {
  const poolById = new Map(restPool.filter(Boolean).map((p) => [p.id, p]));
  const byId = (id) => pois[id] ?? poolById.get(id) ?? null;
  const placed = (plan, r) => ({ ...plan, sequence: r.trial, score: r.ev.score, penaltyMin: r.ev.penaltyMin, warnings: r.ev.warnings, complete: r.ev.complete });
  const remembered = rememberedBreakfasts(trip).map((e) => ({ ...e, poi: byId(e.poiId) })).filter((e) => e.poi);
  const yielded = [];   // 順路站讓過位的日子（out 的索引）：早餐都排定之後再挑一次順路站
  out.forEach((x, i) => {
    const forced = work[i]?.forcedBreakfast;
    if (!x.plan || !forced) return;
    const r = tryBreakfastFirst({ sequence: x.plan.sequence, stop: breakfastStop(forced.poi, settings, forced.pick), day: x.day, home: work[i].home, legFn, rules, settings, country, kb, complete: x.plan.complete, giveWay: policy.giveWay });
    if (r.ok) { x.plan = placed(x.plan, r); if (r.displaced.length) yielded.push(i); }
    else x.plan = { ...x.plan, dropped: [...(x.plan.dropped ?? []), { poi: forced.poi, priority: forced.pick.priority ?? 'want', reason: breakfastDropReason(r), deferredFrom: null }] };
  });
  const inSequence = new Set(out.flatMap((x) => (x.plan?.sequence ?? []).map((s) => s.poi.id)));
  const placedElsewhere = held.size ? [...inSequence].filter((id) => !held.has(id)) : inSequence;   // 升級成站的那幾家不扣在別天的清單裡（下面算被佔走）；它自己那天的序列另外扣
  // 被佔走的店：他記著要改天去的那幾家（留給推薦）、他換掉過的早餐（換一家、按了「或 X」頂掉的；放出來的話別天的早餐會自己換成它）
  const used = [...remembered.map((e) => e.poi), ...blockedBreakfasts(trip).map(byId).filter(Boolean), ...[...held].map(byId).filter(Boolean)];
  const days = [];
  out.forEach((x, i) => {
    if (!x.plan) return;
    const a = mealAssignments({ sequence: x.plan.sequence, day: x.day, settings, country });
    if (a.stops.breakfast) { used.push(a.stops.breakfast.poi); return; }
    if (work[i].pinned) return;   // 釘住順序的日子引擎不另排早餐（那天不重排；原本排的那一家記在順序裡，上一行已經算它佔走）
    if (!a.missing.includes('breakfast') || work[i].rejected.has('breakfast')) return;
    const gone = new Set([...taken, ...placedElsewhere, ...(held.size ? x.plan.sequence.map((s) => s.poi.id) : []), ...visitedBefore(visited, x.date), ...swappedAwayFrom(trip, x.date)]);
    const gonePois = [...gone].map(byId).filter(Boolean);
    const excluded = (p) => gone.has(p.id) || gonePois.some((g) => samePlace(g, p));
    days.push({ date: x.date, index: i, options: breakfastOptions({ sequence: x.plan.sequence, complete: x.plan.complete, pool: restPool, day: x.day, home: work[i].home, legFn, rules, settings, country, kb, mayInsert: engineMayInsert, excluded, giveWay: policy.giveWay }) });
  });
  // 沿用上一版（旅程檔 days[].engineBreakfast；engine/breakfast.js keepBreakfasts 記的）：那一家在那天還排得進、沒被佔走就不換，他只動了某一天、別天的早餐才不會跟著換店。
  // 沒排的日子（options.onlyDates 跳過的）記著的那一家也算被佔走：只試排一天時，那一天不會把別天的早餐拿走（試排才跟整趟排的對得上）。沒有那一欄（打包檔剛載入）時跟以前一樣整趟一起分
  const keep = breakfastKeepOf(trip);
  if (keep.size) out.forEach((x) => { if (!x.plan) { const p = keep.has(x.date) ? byId(keep.get(x.date)) : null; if (p) used.push(p); } });
  const chosen = assignBreakfasts({ days, taken: used, order: policy.order, keep });
  for (const d of days) { const o = chosen.get(d.date); if (o) { out[d.index].plan = placed(out[d.index].plan, o); if (o.displaced.length) yielded.push(d.index); } }
  // 順路站是有空才排的：讓過位的那幾天，早餐排定之後照新的時刻再挑一次（排得進、分數有變好的照樣排回來；跟每天排完那一次同一套門）。
  // 不拿的店比照那一次，另外扣掉任何一天序列裡已經有的（含剛排定的早餐）。那天拒絕過填站或順路站就不挑。
  for (const i of yielded) {
    const x = out[i]; const w = work[i];
    if (w.rejected.has('filler') || w.rejected.has('onway')) continue;
    // 同一處的另一筆一起算、順路站彼此同一處的只留一筆（planTrip 傳進來的 withTwins／onePerPlace；跟每天排完那一次同一套）
    const exclude = withTwins(new Set([...taken, ...out.flatMap((y) => (y.plan?.sequence ?? []).map((s) => s.poi.id)).filter((id) => !held.has(id) || x.plan.sequence.some((s) => s.poi.id === id)), ...visitedBefore(visited, x.date), ...swappedAwayFrom(trip, x.date), ...reserved]));
    const onway = onePerPlace(onTheWayCandidates({ restPool, day: x.day, exclude, home: w.home, plan: x.plan, legFn, settings }).filter((c) => !held.has(c.poi.id)));
    x.plan = insertOnTheWay({ plan: x.plan, onway, day: x.day, home: w.home, legFn, rules, settings, country, kb });
  }
  return remembered;
}

/** 他指定的早餐排不成第一站時，排不進清單上的那一句。 */
function breakfastDropReason(r) {
  if (r?.why === 'ride') return '要搭車才到得了，不排成早餐';
  if (r?.why === 'hours-unknown') return '沒有營業時間資料，不排成早餐';
  if (r?.why === 'closed-today') return '今天沒開';
  if (r?.why === 'closed') return '出門的時候它還沒開，等它開門後面的站都要往後挪';
  if (r?.why === 'not-breakfast') return '排在第一站也落不進早餐的時段';
  if (r?.why === 'self') return `排成早餐（第一站）排不進：${r?.msg ?? '它自己撞到今天的限制'}`;
  if (r?.why === 'last-train') return '排成早餐（第一站）的話，後面有站會趕不上末班車';
  if (r?.why === 'day') return `排成早餐（第一站）的話，這天排不成：${r?.msg ?? '撞到整天的限制'}`;
  return `排成早餐（第一站）的話，後面的站要往後挪：${r?.msg ?? '有站會排不進'}`;
}

/**
 * 這家早餐後面有哪幾天排得進（11-17；原話 #196「…不是不去了可能是改天去或是我吃飯店早餐」、#197「…後續的其中一天在不影響原定行程的前提下 可以再推薦我一次」）。
 * breakfastLaterDays({ trip, days, date, poiId?, pois, restPool, legFn, rules, settings, country, kb, visited }) → ['YYYY-MM-DD'…]（照日期，可能是空陣列）或 null。
 * 問的是「date 那天的這一家早餐，在 date 之後的哪幾天排得成早餐」——純函式，不改傳入的、不重排整趟。畫面拿它做兩件事：
 * (1) 還沒按之前：回空陣列的那一家，早餐卡不出「改天去」（旅程最後一天後面沒有日子；要搭車才到的店哪天都當不了第一站）；
 * (2) 按了「改天去」「吃飯店早餐」之後：回空陣列就在復原列多講半句（後面沒有排得進的日子）——之前這種時候畫面沒有任何一句話（11-12 審查：試走版 8/15 的松島星鰻丼）。
 * 參數：trip＝現在的旅程檔；days＝planTrip 回的 days（或畫面 state.plans 的值，陣列或 { [date]: … } 都收；要是 trip 現在排出來的那一份）；date＝問哪一天的早餐；
 * poiId＝哪一家（不給：那天有「改天去／吃飯店早餐」的紀錄就問紀錄裡記著的那一家，沒有紀錄就問那天現在的早餐 plan.meals.breakfast）；
 * pois、restPool＝找得到那家店的 POI 的地方；legFn、rules、settings、country、kb＝跟 planTrip 同一份；visited＝planTrip 的 options.visited（{ [poiId]: 'YYYY-MM-DD' }，可不給）。
 * 回 null＝沒有哪一家可問：國家層沒有早餐段、沒有那一天、那天沒有早餐也沒有記著的店（他只是說在飯店吃、那天本來就沒排到）。
 * 答案怎麼來（合格的條件只有 engine/breakfast.js breakfastFitOn 那一套，跟引擎掛「或 X」用的是同一個函式）：
 * - 那家已經排在後面的哪一天（按過「或 X」、在別天的換一家選了它、他自己勾進別天；或紀錄上有 movedTo）：就回那幾天。
 * - 那天的紀錄就是這一家、還等著推薦：「改天去」＝引擎重排時掛了「或 X」的那幾天（plan.breakfastOffers，每個合格的日子都掛，這裡照抄）；
 *   「吃飯店早餐」＝引擎只在第一個合格的日子掛一次——一天都沒掛就是空陣列（引擎每一天都試過）；有掛就回那一天，再加上它之後、拿現在的行程試出來排得進的日子。
 * - 還沒按（沒有紀錄、或紀錄記的不是這一家）：後面每一天拿現在排好的行程試（breakfastFitDays）。
 * 「拿現在的行程試」比引擎掛推薦時寬一點的只有一種日子：那天的早餐是他勾的站自己落在早餐時段——引擎會真的少勾那一站重排一次再驗（planTrip 裡才做得到），這裡直接拿現在的序列試。
 * 所以還沒按時回的日子可能比按了之後多；反過來不會（這裡說排不進的，引擎也不會掛）。現場套過改案的日子（plan.applied）不算：那天畫面不出早餐的推薦（ui/applied.js）。
 * 11-17 在待套用版三包上量（每個有早餐的日子：還沒按問一次、按改天去與吃飯店早餐之後各問一次，共 27 次）：按了「改天去」之後的答案 8 天都等於引擎掛推薦的日子；
 * 還沒按說排不進、按了卻掛出推薦的 0 次；還沒按時多列一天的 4 次（都是 8/18——那天的早餐是他勾的朝市）。問一次（後面各天都試：重定時刻＋整天重算，不搜尋）平均 0.1 ms。
 */
export function breakfastLaterDays({ trip, days = [], date, poiId = null, pois = {}, restPool = [], legFn, rules, settings = {}, country = null, kb = null, visited = null }) {
  if (!breakfastSlotOf(country, settings)) return null;
  const tripDay = (trip?.days ?? []).find((d) => d?.date === date);
  if (!tripDay) return null;
  const list = (Array.isArray(days) ? days : Object.values(days ?? {})).filter((x) => x?.date && x.plan).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const rec = breakfastChoiceOf(tripDay);
  const id = poiId ?? (rec ? rec.poiId : list.find((x) => x.date === date)?.plan?.meals?.breakfast ?? null);
  if (!id) return null;
  const later = list.filter((x) => x.date > date);
  const placedOn = later.filter((x) => (x.plan.sequence ?? []).some((s) => s.poi.id === id)).map((x) => x.date);
  if (placedOn.length) return placedOn;
  const mine = rec && rec.poiId === id ? rec : null;
  if (mine?.movedTo) return [mine.movedTo];
  const tryOn = (candidates) => {
    const poi = pois?.[id] ?? restPool.find((p) => p?.id === id) ?? null;
    if (!poi) return [];
    const prepared = candidates.filter((x) => !x.plan.applied).map((x) => ({ date: x.date, day: x.day, plan: x.plan, home: resolveHome(trip, x.date), visited: visitedBefore(visited, x.date), pinned: Boolean(x.plan.pinned) }));
    return breakfastFitDays({ poi, fromDate: date, days: prepared, legFn, rules, settings, country, kb }).map((f) => f.date);
  };
  if (!mine) return tryOn(later);
  const offered = later.filter((x) => (x.plan.breakfastOffers ?? []).some((o) => o.poiId === id && o.fromDate === date)).map((x) => x.date);
  if (mine.mode === 'later' || !offered.length) return offered;
  return [offered[0], ...tryOn(later.filter((x) => x.date > offered[0]))];
}

/** '2026-08-15' → '8/15'（整趟警告的人話；畫面另有 dom.js dateLabel）。 */
function monthDay(date) {
  const m = String(date ?? '').match(/^\d{4}-(\d{2})-(\d{2})$/);
  return m ? `${Number(m[1])}/${Number(m[2])}` : String(date ?? '');
}

/**
 * 第二趟要加進候選的引擎插站：第一趟有 walk-run 警告 → 恢復站（restCandidates）、有 wait-at-door 或 late-departure 警告（FILL_TRIGGERS）→ 填站（fillCandidates）；
 * rejected（這天拒絕過的種類 'rest'／'filler'）那一種不加；同一家店兩邊都選到只留恢復站那份（不綁空檔）。
 */
export function extraCandidates({ restPool = [], candidates = [], day, exclude = new Set(), home = null, plan, settings = {}, rejected = new Set(), legFn = null }) {
  const triggered = (ruleId) => (plan?.warnings ?? []).some((w) => w.ruleId === ruleId);
  const rests = triggered('walk-run') && !rejected.has('rest') ? restCandidates({ restPool, candidates, day, exclude, home, settings }) : [];
  // 填站與順路站都是「引擎多排一家店」：拒絕過其中一種，那天兩種都不插（推導；拒絕恢復站只管恢復站）
  const shopRejected = rejected.has('filler') || rejected.has('onway');
  const fillers = FILL_TRIGGERS.some(triggered) && !shopRejected ? fillCandidates({ restPool, candidates, day, exclude, home, plan, settings, legFn }) : [];
  const seen = new Set(rests.map((c) => c.poi.id));
  return [...rests, ...fillers.filter((c) => (seen.has(c.poi.id) ? false : (seen.add(c.poi.id), true)))];
}

/**
 * 把順路站貪婪插進排好的序列：候選依繞路分鐘排序，每家試每個位置（整條重定時刻、重算整天分數），
 * 分數變好、沒有站撞硬規則才收；一天的引擎插站（恢復站、填站、順路站三種）合計不超過 settings.restInsertMaxPerDay。
 * 整天層級的硬規則也看（11-06 審查）：原本成立的一天、試排之後不成立（ev.complete 從 true 變 false）的跳過——每一站的硬規則都過不代表整天過，
 * 一日遊晚回城之後把落在夜間時段的店當順路站插進兩個他勾的市區站之間，撞的是整天規則 day-trip-night，站層級看不到。收下時 plan.complete 跟著重算的結果走。
 * 也不能害他勾的站趕不上末班車：他勾的站不受規則 last-train 擋（照排掛提示），所以插一家店把後面外地的站推過末班，站層級一樣看不到——試排後趕不上的站變多就跳過。
 */
export function insertOnTheWay({ plan, onway = [], day, home, legFn, rules, settings, country, kb }) {
  if (!onway.length || !plan?.sequence) return plan;
  const maxOptional = settings.restInsertMaxPerDay ?? 2;
  const evaluate = (sequence) => evaluateSequence({ sequence, day, home, legFn, rules, settings, country, kb });
  const waitSum = (s) => s.reduce((n, x) => n + (x.waitMin ?? 0), 0);
  const missCount = (s) => lastTrainMisses({ sequence: s, day, home, legFn }).length;
  const maxDetour = settings.onTheWayDetourMin ?? 8;
  const walkOnly = (leg) => leg && (leg.rideMin ?? 0) === 0 ? (leg.walkMin ?? 0) : null;
  let seq = plan.sequence; let best = evaluate(seq); let changed = false; let misses = missCount(seq);
  for (const c of onway) {
    if (seq.filter((s) => s.optional && !isPlacedBreakfast(s)).length >= maxOptional) break;   // 排成第一站的早餐不佔這個名額（engine/breakfast.js）
    const stop = { poi: c.poi, dwellMin: c.dwellMin, priority: c.priority, optional: true, insertedBy: 'engine', isAnchor: false, designated: false, fixedWindow: null, gap: null, errand: false, deferredFrom: null, detourMin: c.detourMin };
    // 只插在它真的順路的那一段（兩邊都走路、繞路 ≤ onTheWayDetourMin）：候選是看某一段算出來的，位置換了就不是順路
    // （10-13 七天實驗：8/15 BILLY'S ENT 被塞進兩段搭車之間、8/18 古著屋 JAM 被接在最後一站後面走回頭路）；最後一站之後沒有「下一站」，不插
    const onWayAt = (i) => {
      const prevPoi = i ? seq[i - 1].poi : home; const nextPoi = seq[i].poi;
      const direct = walkOnly(legFn(prevPoi, nextPoi)); const w1 = walkOnly(legFn(prevPoi, c.poi)); const w2 = walkOnly(legFn(c.poi, nextPoi));
      return direct != null && w1 != null && w2 != null && w1 + w2 - direct <= maxDetour;
    };
    let bestTrial = null;
    for (let i = isPlacedBreakfast(seq[0]) ? 1 : 0; i < seq.length; i++) {   // 早餐是第一站：不插在它前面
      if (!onWayAt(i)) continue;
      const trial = retimeWithBreakfast({ sequence: [...seq.slice(0, i), stop, ...seq.slice(i)], day, home, legFn, settings, country, kb });   // 沒有早餐站時就是 retimeSequence
      // 順路站自己不等開門，也不能害後面的站等：插在 11:00 才開的第一站前面，等於把「太晚出門」換成「在門口等 81 分」，
      // 分數上差不多、人卻站在門口（10-13 七天實驗 8/13）。填站同一條（原話 #164）。
      if ((trial[i].waitMin ?? 0) > 0 || waitSum(trial) > waitSum(seq)) continue;
      const ev = evaluate(trial);
      if (ev.breakdown.stops.some((s) => s.verdict !== 'ok')) continue;
      if (best.complete && !ev.complete) continue;   // 整天的硬規則：插了之後這一天不成立
      if (!(ev.score > best.score && (!bestTrial || ev.score > bestTrial.ev.score))) continue;
      const trialMisses = missCount(trial);
      if (trialMisses > misses) continue;   // 害後面的站趕不上末班車
      bestTrial = { trial, ev, misses: trialMisses };
    }
    if (bestTrial) { seq = bestTrial.trial; best = bestTrial.ev; misses = bestTrial.misses; changed = true; }
  }
  if (!changed) return plan;
  return { ...plan, sequence: seq, score: best.score, penaltyMin: best.penaltyMin, warnings: best.warnings, complete: best.complete };
}

/**
 * 順路站＝路過就能逛的店，不專程、不多走路（原話 #173「不需要專程去 而是路過的時候就可以去逛了 而不是專程一趟來增加額外的腳程」；
 * #170「如果有順路的話 直接就排行程進去就可以…主行程決定活動區域和路線 而不是決定當天的主題性」是同一件事的另一句）：
 * 第一趟排出來的每一段走路（住宿→第一站也算），知識庫裡繞路 ≤ settings.onTheWayDetourMin（8，原話 #184「允許繞路 8 分鐘 我覺得是可以的」）分鐘的站就是順路——
 * 繞路＝走到它再走到下一站，比直接走多出的分鐘；搭車段不算順路。候選：先過 engineMayInsert（知識庫裡本來就不主動排的店不拿）、在當日區域、不在 exclude、
 * 不是交通／活動／錢湯／一日遊（NO_FILL_CATEGORIES）、不是購物類（SHOPPING_CATEGORIES：百貨、商店街、藥妝、電器、outlet——順路站只拿「為了逛而去」的店，
 * 原話 #170 舉的是「值得逛的古著店」、#20「順路的探店」、#82「經過古著店之類的服裝店或是店家的逛街行程」；「為了買而去」的店只走購物日（#36、#55）或順路購買（#29），
 * 10-13 七天實驗引擎把藥妝店、百貨當順路站塞了五次）、不是館所（passByVenue：博物館、美術館、海生館、動物園，有沒有意義都不拿，12-08；見 PASS_BY 那一段）、營業時間要有（不知道開不開的不插）；
 * 依繞路分鐘取最近 settings.onTheWayPoolMax（預設 4）家——逛的店裡研究標備案的先排到沒標的後面再取（12-08）；價值 PRIORITY_VALUE.onway（預設 30，低於 maybe 的 45）、optional、insertedBy engine，
 * 站數、逛店連跑等規則照管；順路站也算進同類的家數（非主題日 ≤2 連順路站一起數；他 10-24 更正，原話 #185；rules/same-type-day.js、dim-cat-count.js），他不要就按「不去了」（記 priority 'onway'，那天不再插順路站）。
 * 順路是排順序的邏輯、不是另一種站：插進去的站受同一套規則（#185）；只插在它順路的那一段、不為了一家店回頭（#185 第三句「同一個區域就不用再逛第二遍了 除非會因為其他的行程而經過這個區域」，跟 zone-reentry 同一個意思；insertOnTheWay）。
 */
export function onTheWayCandidates({ restPool = [], day, exclude = new Set(), home = null, plan, legFn, settings = {} }) {
  if (!restPool.length || !plan?.sequence?.length) return [];
  const maxDetour = settings.onTheWayDetourMin ?? 8;
  // 順路站是「值得逛」的店，不拿恢復站（咖啡廳、餐廳、酒吧由恢復站與填站的邏輯管）；在場的人不想去的店型不拿（T19）
  const pool = restPool.filter((p) => engineMayInsert(p) && !NO_FILL_CATEGORIES.has(p.category) && !passByVenue(p) && !SHOPPING_CATEGORIES.includes(p.category) && p.recovery !== true && p.hours && (day.regionZones ?? []).includes(p.zoneId) && !exclude.has(p.id) && !personAvoids(day.adjust, p));
  if (!pool.length) return [];
  const walkOnly = (leg) => leg && (leg.rideMin ?? 0) === 0 ? (leg.walkMin ?? 0) : null;
  const stops = [home, ...plan.sequence.map((s) => s.poi)].filter(Boolean);
  const best = new Map();   // poiId → 最小繞路
  for (let i = 0; i + 1 < stops.length; i++) {
    const a = stops[i]; const b = stops[i + 1];
    const direct = walkOnly(legFn(a, b));
    if (direct == null) continue;
    for (const p of pool) {
      const w1 = walkOnly(legFn(a, p)); const w2 = walkOnly(legFn(p, b));
      if (w1 == null || w2 == null) continue;
      const detour = w1 + w2 - direct;
      if (detour <= maxDetour && detour < (best.get(p.id)?.detour ?? Infinity)) best.set(p.id, { p, detour });
    }
  }
  // 先後（12-08）：逛的店裡研究標備案的排在沒標的後面（browseBackup；只分兩級），同一級照繞路少的在前。排在取前幾家之前：池子的名額先給沒標的；
  // 備案不是門——繞路那道門照原本的繞路算，沒標的不夠時標備案的照樣進池、照樣插。下面 insertOnTheWay 照這個先後一家一家試。
  return [...best.values()].sort((x, y) => browseBackup(x.p) - browseBackup(y.p) || x.detour - y.detour).slice(0, settings.onTheWayPoolMax ?? 4)
    // 順路是看一下，不是待一下午：停留最多 onTheWayMaxDwellMin（預設 45；10-13 試走包把 135 分的商店街整條塞進 8/17）
    .map(({ p, detour }) => ({ poi: p, priority: 'onway', optional: true, insertedBy: 'engine', detourMin: detour, dwellMin: Math.min(p.dwellMin ?? settings.defaultDwellMin ?? 60, settings.onTheWayMaxDwellMin ?? 45) }));
}

/**
 * 走廊清單（原話 #57「在路程的旁邊塞我會經過的店家，讓我可以留意跟有個預期，如果我有進去我再從那裡面填寫我有進去」；DESIGN §1.9「走廊清單不是站」；T15）：
 * 排好的每一段走路（住宿→第一站也算；搭車段不算，人在車上經過什麼都進不去），知識庫裡離這段直線 ≤ settings.corridorListRadiusM（預設 100 m，DESIGN §4）的店。
 * 候選的門是 corridorEligible、不是引擎插站的 engineMayInsert（10-16 主控覆核：挖寶型、落選兩次、代購研究站都列，走廊清單正是被過濾掉的長尾回到他手上；只有他評 ≤2 星與 unlockWhen 未達的不列）、
 * 不是 NO_FILL_CATEGORIES（交通、活動、錢湯、一日遊、會場）、
 * 不是坐下來的地方（spot：他說的是「店家」，海邊、公園不是店；推導）、在當日區域、不在今天序列裡、不在 exclude（任何一天勾過、按過「不去了」的、任何一天引擎插過的、進去那天之後——corridorExclude）、
 * 也不是那些站「同一處的另一筆」（知識庫欄位 samePlace；11-11）；沒座標的算不出距離、不列。
 * 經過那段的時間要開著（openIntervals；離開上一站→到下一站之間任一分鐘有開就算，出門那段用到第一站的時刻倒推走路分鐘）：午休、當天休息的不列
 * （10-16 審查：喜助 8/13 14:39–14:54 午休卻列在提示鍵裡、仙台朝市早餐 17:30 已關卻在現場頁「會經過」，升級還會落到「不在營業時間內」）；
 * 沒有營業時間資料的照列、標 open: null（畫面寫「營業時間沒查到」）；序列沒帶時刻（純幾何的呼叫）就只看當天有沒有營業。藏掉還是標「沒開」待確認，先藏。
 * 同一家店靠近兩段時歸離它最近、而且經過時有開的那段（相鄰兩段共用一站，不然站旁的店會在前後兩段各出現一次；推導，跟 fillCandidates 歸空檔同一種做法）。
 * 每段最多 settings.corridorListMaxPerLeg（預設 5）家，依離路線的距離近到遠（DESIGN §4 寫按 itemRank 排，品項命中還沒做，先用距離；推導）。
 * 回 [{ legIndex, pois: [{ poi, distM, open }] }]，legIndex 0＝住宿→第一站，沒店的段不列；不排時間、不算步行預算、不進分數——
 * 順路繞得進去又插得下的店已由順路站直接排（原話 #170），這裡是順路站不拿的（恢復站、購物類、沒營業時間；10-16 審查：仙台包 36 家走廊店 35 家繞路 ≤ 8 分）與插不下的（每日上限、分數沒變好）。
 */
export function corridorFor({ plan, home = null, pool = [], legFn, settings = {}, day, exclude = new Set() }) {
  const seq = plan?.sequence ?? [];
  if (!pool.length || !seq.length || !legFn) return [];
  const radius = settings.corridorListRadiusM ?? 100;
  const maxPerLeg = settings.corridorListMaxPerLeg ?? 5;
  const inSeq = new Set(seq.map((s) => s.poi.id));
  // 同一個地點在知識庫寫成兩筆的（欄位 samePlace；仙台朝市／仙台朝市商店街）：其中一筆是站、或已經在 exclude 裡，另一筆也不列——
  // 11-11 審查：七天包 8/18 去「仙台朝市（買＋吃）」那一段的走廊清單列了「仙台朝市早餐（0 m）」，就是他要去的那個地方。知識庫沒有這個欄位時不多做事。
  const placed = pool.some((p) => p?.samePlace) || seq.some((s) => s.poi?.samePlace) ? [...seq.map((s) => s.poi), ...pool.filter((p) => p && exclude.has(p.id))] : [];
  const twinOfPlaced = (p) => placed.some((q) => q.id !== p.id && samePlace(q, p));
  // 在場的人不想去的店型（day.adjust.avoidCategories，T19）也不列：清單是給他決定要不要進去的，但同行者已經說了不去
  const cands = pool.filter((p) => p && hasCoords(p) && corridorEligible(p) && !NO_FILL_CATEGORIES.has(p.category) && p.category !== 'spot' && (day?.regionZones ?? []).includes(p.zoneId) && !inSeq.has(p.id) && !exclude.has(p.id) && !personAvoids(day?.adjust, p) && !twinOfPlaced(p));
  if (!cands.length) return [];
  const best = new Map();   // poiId → 離它最近、經過時有開的那段
  for (let i = 0; i < seq.length; i++) {
    const from = i === 0 ? home : seq[i - 1].poi; const to = seq[i].poi;
    if (!hasCoords(from) || !hasCoords(to)) continue;
    const leg = legFn(from, to);
    if (!leg || (leg.rideMin ?? 0) > 0) continue;
    // 經過這段的時間：離開上一站 → 到下一站（出門那段＝到第一站的時刻倒推走路分鐘）；序列沒帶時刻就是 NaN，openWhilePassing 只看當天有沒有營業
    const arriveMin = seq[i].arriveMin ?? seq[i].startMin;
    const leaveMin = i === 0 ? arriveMin - (leg.walkMin ?? 0) : seq[i - 1].endMin;
    for (const p of cands) {
      const distM = distToSegmentM(p, from, to);
      if (distM > radius || distM >= (best.get(p.id)?.distM ?? Infinity)) continue;
      const open = openWhilePassing(p, day?.date, leaveMin, arriveMin);
      if (open === false) continue;
      best.set(p.id, { poi: p, legIndex: i, distM, open });
    }
  }
  // 兩筆同一處、而且兩筆都不是站（都過了上面的門、都列得進某一段）：只列知識庫裡排前面的那一筆（pool 的順序；11-17）——清單上不要同一個地點出現兩次。
  // 在每段取前幾家之前拿掉，空出來的位子給別家。列的那一筆之後升級成站，另一筆就是「站的同一處」、本來就不列（上面的 twinOfPlaced）。知識庫沒有這個欄位時 twins 是空的、不多做事。
  const twins = placeTwins(cands);
  let hits = [...best.values()];
  if (twins.size) {
    const order = new Map(pool.map((p, i) => [p?.id, i]));
    const blocked = new Set();
    hits = [...hits].sort((a, b) => order.get(a.poi.id) - order.get(b.poi.id))
      .filter((h) => { if (blocked.has(h.poi.id)) return false; for (const t of twins.get(h.poi.id) ?? []) blocked.add(t); return true; });
  }
  const byLeg = new Map();
  for (const hit of hits) byLeg.set(hit.legIndex, [...(byLeg.get(hit.legIndex) ?? []), hit]);
  const name = (p) => String(p.name_zh ?? p.id);
  return [...byLeg.keys()].sort((a, b) => a - b).map((legIndex) => ({
    legIndex,
    pois: byLeg.get(legIndex)
      // 同距離時用店名排，locale 寫死：不寫的話吃裝置／CI 的預設 locale（GitHub runner 是 en-US），順序會跟桌機 zh-TW 不同（10-27 Actions 審查在 Linux 容器實測 corridor 測試翻掉）
      .sort((a, b) => a.distM - b.distM || name(a.poi).localeCompare(name(b.poi), 'zh-Hant-TW'))
      .slice(0, maxPerLeg)
      .map(({ poi, distM, open }) => ({ poi, distM: Math.round(distM), open })),
  }));
}

/** 經過這段（leaveMin→arriveMin）時這家店開著嗎：true 有開、false 沒開（午休、當天休息）、null 沒有營業時間資料。沒給時刻（NaN）就只看當天有沒有營業；沒給日期算不出，當有開。 */
function openWhilePassing(poi, date, leaveMin, arriveMin) {
  if (!date) return poi?.hours ? true : null;
  const iv = openIntervals(poi, date);
  if (iv === null) return null;
  if (!Number.isFinite(leaveMin) || !Number.isFinite(arriveMin)) return iv.length > 0;
  return iv.some(([open, close]) => open <= arriveMin && close >= leaveMin);
}

/**
 * 把走廊清單掛上一天的 plan，順便出長段提示（DESIGN §5.2「長段可升級」；原話 #124「在路途中還有可挖掘的地點…有興趣的話，應該是可以升級成大站」、#101）：
 * 一段走路 ≥ settings.legSuggestMin（預設 10）分、而且那段走廊清單有店 → plan.warnings 多一條 { ruleId: 'leg-suggest', code: 'hint', hint: true, legIndex, walkMin, msg }。
 * 純提示：不罰、不自動插（profile §2.4「長移動段只提示、不自動提站」），升級是他按的（規劃頁那段的鍵 → app.js upgradeCorridor）。
 * 放這裡當後處理、不進規則檔：它不影響搜尋與分數。DESIGN §5.2 寫的「兩個恢復站之間」是它的特例——沒店可升級的長段不提示（提示了也沒東西可按；推導）；
 * 「時間軸空檔 > 留白」那種等開門已有 wait-at-door，不重複出。
 * 回新的 plan：corridor 掛上、提示加進 warnings；sequence、score、penaltyMin、時刻都不動。現場套過改案的序列也走這裡重算（applied.js appliedPlan）。
 */
export function attachCorridor({ plan, home = null, pool = [], legFn, settings = {}, day, exclude = new Set() }) {
  const corridor = corridorFor({ plan, home, pool, legFn, settings, day, exclude });
  const minWalk = settings.legSuggestMin ?? 10;
  const hints = [];
  for (const c of corridor) {
    const from = c.legIndex === 0 ? home : plan.sequence[c.legIndex - 1].poi; const to = plan.sequence[c.legIndex].poi;
    const walkMin = legFn(from, to)?.walkMin ?? 0;
    if (walkMin < minWalk) continue;
    const names = c.pois.slice(0, 3).map((x) => x.poi.name_zh ?? x.poi.id).join('、');
    const more = c.pois.length > 3 ? ` 等 ${c.pois.length} 家` : '';
    hints.push({ ruleId: 'leg-suggest', code: 'hint', hint: true, legIndex: c.legIndex, walkMin, msg: `${from?.name_zh ?? '住宿'}→${to.name_zh ?? to.id} 這段走 ${walkMin} 分，經過 ${names}${more}，可升級成站` });
  }
  return { ...plan, corridor, warnings: hints.length ? [...(plan.warnings ?? []), ...hints] : (plan.warnings ?? []) };
}

/**
 * 走廊清單不列的站：任何一天勾過／拒絕過的（pickedOrRemoved）∪ 任何一天引擎插過的（sequences 裡 insertedBy 的站；同一家店在別天是站就不當走廊，不只前幾天）
 * ∪ visitedIds（那天之前按過「我進去了」的，呼叫端用 visitedBefore 算）。
 * planTrip 每天算一次、現場改案重算（applied.js appliedPlan）共用；今天序列裡的站 corridorFor 自己扣，不用放進來。
 */
export function corridorExclude(trip, sequences = [], visitedIds = []) {
  const out = pickedOrRemoved(trip);
  for (const seq of sequences) for (const s of seq ?? []) if (s?.insertedBy && s.poi?.id) out.add(s.poi.id);
  for (const id of visitedIds ?? []) if (id) out.add(id);
  return out;
}

/**
 * 按過「我進去了」之後的日子不再出現（原話 #138「如果前面已經去過，怎麼還會再次出現？有出現但我沒選擇，還是可以再次出現」）：
 * visited 是 { [poiId]: 'YYYY-MM-DD' }（裝置端 field.visited 的日期，ui/corridor.js visitedDates 轉的），回 date 之前去過的店 id；
 * 進去那天本身不算（那天的走廊清單上要看得到勾）。引擎插站的 exclude 與走廊清單都吃這份；他自己勾的 picks 不受影響。
 */
export function visitedBefore(visited = {}, date = '') {
  return Object.entries(visited ?? {}).filter(([, on]) => typeof on === 'string' && on < date).map(([id]) => id);
}

/**
 * 引擎不插、走廊清單也不列的站：任何一天勾了的（含主行程；他勾的站由 picks 走）、任何一天按過「不去了」的（他拿掉的勾選站、拒絕過的引擎插站）。planTrip 與現場套改案後重算（applied.js）共用。
 * skipLate（只有 planTrip 挑引擎插站的池時給）：不算「走廊清單升級成站加進來的勾選」（picks[].via 'corridor'；之後對它按了不去了，removed 那一筆也帶同一個記號）
 * 與「安插的選項裡選了不去的引擎站」（removed[].via 'insert'）——
 * 這兩種改成挑好名單之後才拿掉（planTrip 內文 lateIds），別天的名單才不會因為他安插了一家店而換掉組成。同一家店另外被一般的勾選、主行程、一般的「不去了」記著的照算。
 */
export function pickedOrRemoved(trip, { skipLate = false } = {}) {
  const days = trip?.days ?? [];
  const picked = days.flatMap((d) => [...(d.picks ?? []).filter((p) => !(skipLate && isLateVia(p?.via))).map((p) => p?.poiId), d.anchor?.poiId, ...(d.anchor?.poiIds ?? [])]);
  const removed = days.flatMap((d) => (d.removed ?? []).filter((r) => !(skipLate && ((r?.via === INSERT_DROP && r.insertedBy === 'engine') || isLateVia(r?.via)))).map((r) => r?.poiId));
  return new Set([...picked, ...removed].filter(Boolean));
}

/**
 * 引擎可插的恢復站（DESIGN §1.3：走路連跑要破 150 才由引擎插恢復站，來源＝候選池未勾 ∪ 當日區域 KB，標引擎插的、可拒絕）。
 * restPool 裡 recovery 的站、先過 engineMayInsert（知識庫裡本來就不主動排的店不拿）、在當日區域內、不在 exclude 裡（任何一天勾的、按過不去了的、前幾天插過的）；
 * 依到當天 picks 座標重心的直線距離取最近的 settings.restPoolMax 家（picks 都沒座標就以住宿為中心；沒座標的站排最後）。
 * 價值 0（priority 'rest'）、optional：排不進不算落選；排進去的 stop 帶 insertedBy: 'engine'，畫面上「不去了」就進 removed。
 */
export function restCandidates({ restPool = [], candidates = [], day, exclude = new Set(), home = null, settings = {} }) {
  if (!restPool.length) return [];
  const center = centroidOf(candidates.map((c) => c.poi)) ?? (hasCoords(home) ? { lat: home.lat, lng: home.lng } : null);
  const distance = (p) => (center && hasCoords(p) ? haversineM(center, p) : Infinity);
  return restPool
    // 錢湯／日歸溫泉要準備（毛巾、換洗，profile §5.9），引擎不自己插；他勾了才會在 picks 裡；在場的人不想去的店型不拿（T19）
    .filter((p) => engineMayInsert(p) && p.recovery === true && p.category !== 'onsen' && (day.regionZones ?? []).includes(p.zoneId) && !exclude.has(p.id) && !personAvoids(day.adjust, p))
    .map((p) => ({ p, d: distance(p) }))
    .sort((a, b) => (a.d === b.d ? 0 : a.d < b.d ? -1 : 1))
    .slice(0, settings.restPoolMax ?? 6)
    .map(({ p }) => ({ poi: p, priority: 'rest', optional: true, insertedBy: 'engine', dwellMin: p.dwellMin ?? Math.max(settings.restResetMin ?? 30, 30) }));
}

/**
 * 填等開門空檔的候選（原話 #161「任何站都可以」；他答的是「等開門的空檔」，所以填站綁在那段空檔內）。
 * 每個等開門警告（帶 poiId）算出那段空檔 gap：前一站結束 → 等開門那站的開門時刻；太晚出門的警告也算（2026-10-12 對抗審查：第一站永遠不會等開門，
 * 早上的空檔只能靠這條觸發）：gap＝時窗起點 → 第一站開門，中點取住宿與第一站
 * （openIntervals 找到達後第一個營業區間的開門；沒有結構化時段就用它排定的開始時刻）；不到 settings.fillMinGapMin（預設 15）分的空檔不填。
 * 候選：restPool 裡先過 engineMayInsert（知識庫裡本來就不主動排的店不拿）、不是交通、活動、錢湯、一日遊的站（NO_FILL_CATEGORIES；店型不另限，原話 #161「任何站都可以」——
 * 購物類填在非購物日由規則 shopping-day 罰掉，購物日照填）、不是館所（passByVenue：有沒有意義都不拿，12-08），在當日區域內、不在 exclude 裡（任何一天勾的、按過不去了的、前幾天插過的）、
 * 空檔開始時就已經開門（原話 #164：填站不能自己再等一次開門；沒有結構化時段視為有開；當天休息跳過），沒開的不佔 fillPoolMax 名額；
 * 依到「等開門那站與它前一站（沒有就住宿）中點」的直線距離取最近 settings.fillPoolMax 家——逛的店裡研究標備案的先排到沒標的後面再取（12-08）。
 * 等的那站前面整塊能往後挪時（搭車過來的那一塊，受各站關門時刻限制），鬆弛算成搭車前、上一區的空檔，填站也可以放那裡（upstreamGap，T24）。
 * 候選帶 gap（規則 filler-gap 擋在空檔外的排法）與 dwellMin = min(店的停留, 空檔長度 − fillMinGapMin)（留給兩段移動），裁完不到 fillMinGapMin 的不拿、不佔名額；
 * 價值 0（priority 'filler'）、optional、insertedBy 'engine'，可拒絕。
 * 同一家店靠近兩段空檔時歸離它比較近的那段。
 */
export function fillCandidates({ restPool = [], candidates = [], day, exclude = new Set(), home = null, plan, settings = {}, legFn = null }) {
  if (!restPool.length || !plan?.sequence?.length) return [];
  const pool = restPool.filter((p) => engineMayInsert(p) && !NO_FILL_CATEGORIES.has(p.category) && !passByVenue(p) && (day.regionZones ?? []).includes(p.zoneId) && !exclude.has(p.id) && !personAvoids(day.adjust, p));   // 在場的人不想去的店型不拿（T19）
  const out = new Map();
  const minGap = settings.fillMinGapMin ?? 15;
  // 一段空檔 → 離它最近、開始時有開的幾家店；同一家店靠近兩段空檔時歸離它比較近的那段（城裡的店不該綁在松島那段空檔裡，T24）
  const addGap = (gap, mid) => {
    const gapMin = gap.endMin - gap.startMin;
    if (gapMin < minGap) return;
    const distance = (p) => (mid && hasCoords(p) ? haversineM(mid, p) : Infinity);
    // 先後（12-08）：逛的店裡研究標備案的排在沒標的後面（browseBackup；只分兩級），同一級照離空檔近的在前；名額先給沒標的。
    // 搜尋裡價值一樣的候選照這個先後試、分數一樣時先試的留著（engine/core.js orderCandidates）——所以兩家一樣合適時排進空檔的是沒標的；標備案的那一家排起來分數比較高時，搜尋還是會挑它。
    pool.filter((p) => openFrom(p, day.date, gap.startMin, minGap))
      .map((p) => ({ p, d: distance(p) })).sort((a, b) => browseBackup(a.p) - browseBackup(b.p) || (a.d === b.d ? 0 : a.d < b.d ? -1 : 1)).slice(0, settings.fillPoolMax ?? 6)
      .forEach(({ p, d }) => {
        const prev = out.get(p.id);
        if (prev && prev.d <= d) return;
        const dwellMin = Math.min(p.dwellMin ?? settings.defaultDwellMin ?? 60, gapMin - minGap);
        if (dwellMin < minGap) return;
        out.set(p.id, { poi: p, priority: 'filler', optional: true, insertedBy: 'engine', gap, dwellMin, d });
      });
  };
  for (const w of plan.warnings.filter((x) => (x.ruleId === 'wait-at-door' || x.ruleId === 'late-departure') && x.poiId)) {
    const i = plan.sequence.findIndex((s) => s.poi.id === w.poiId);
    if (i < 0) continue;
    const waiting = plan.sequence[i]; const before = i > 0 ? plan.sequence[i - 1] : null;
    const gap = { startMin: before ? before.endMin : day.window.startMin, endMin: opensAt(waiting, day.date) };
    const mid = centroidOf([waiting.poi, before?.poi ?? home].filter(Boolean)) ?? centroidOf(candidates.map((c) => c.poi));
    addGap(gap, mid);
    // 錨點前的空檔倒推（T24，DESIGN §1.2「提早多久到錨點區＝錨點時限＋錨點區當天有開的候選夠不夠逛」、原話 #80「一大早到松島…逛無可逛」）：
    // 等的那站前面、搭車過來之後的整塊能往後挪多少，那段鬆弛就是搭車前、上一區的空檔——填站可以放那裡（城裡有的是店），
    // 搭車自然延後、整塊跟著往後貼、等的時間變短。10-13 七天實驗 8/16：松島的站 16:35 就用完、花火 18:30，空等 115 分，而仙台午餐後的空檔沒人填。
    const up = legFn ? upstreamGap({ sequence: plan.sequence, index: i, day, legFn, home }) : null;
    if (up) addGap(up.gap, hasCoords(up.near) ? { lat: up.near.lat, lng: up.near.lng } : mid);
  }
  return [...out.values()].map(({ d, ...c }) => c);
}

/**
 * 等的那站（index）前面、搭車過來之後連續走路到得了的那一塊（block）能往後挪多少（T24）：
 * 鬆弛 ＝ min(等的分鐘, block 裡「所在營業區間的關門時刻 − 它的結束」的最大值)——取最大值是樂觀估計，讓第二趟搜尋可以把 block 重排（先去早關門的那家）；
 * 排不開的硬規則 hours 會擋，填站是 optional，排不進就不插。block 前面要是搭車段（鬆弛在同一區時原本的空檔已經涵蓋）；block 裡有固定時段的站就不挪；
 * 沒結構化時段的站不設限。回 { gap: { startMin: 搭車前那站的結束（沒有就時窗起點）, endMin: 同＋鬆弛 }, near: 搭車前那站（沒有就住宿） }，沒有可挪的塊回 null。
 */
export function upstreamGap({ sequence, index, day, legFn, home }) {
  if (!Array.isArray(sequence) || index <= 0 || index >= sequence.length) return null;
  let start = index;
  for (let k = index - 1; k >= 0; k--) {
    const prevPoi = k > 0 ? sequence[k - 1].poi : home;
    start = k;
    if ((legFn(prevPoi, sequence[k].poi)?.rideMin ?? 0) > 0) break;
  }
  if (start >= index) return null;
  const beforeBlock = start > 0 ? sequence[start - 1].poi : home;
  if ((legFn(beforeBlock, sequence[start].poi)?.rideMin ?? 0) <= 0) return null;
  const waiting = sequence[index];
  let roomMax = 0;
  for (let k = start; k < index; k++) {
    const s = sequence[k];
    if (s.fixedWindow) return null;
    const intervals = openIntervals(s.poi, day.date);
    if (!intervals || !intervals.length) { roomMax = Infinity; continue; }
    const cur = intervals.find(([o, c]) => s.startMin >= o && s.startMin < c) ?? intervals.find(([, c]) => s.endMin <= c);
    if (!cur) continue;
    roomMax = Math.max(roomMax, cur[1] - s.endMin);
  }
  const slack = Math.min(waiting.waitMin ?? 0, roomMax);
  if (!(slack > 0)) return null;
  const prevStop = start > 0 ? sequence[start - 1] : null;
  const gapStart = prevStop ? prevStop.endMin : day.window.startMin;
  return { gap: { startMin: gapStart, endMin: gapStart + slack }, near: prevStop?.poi ?? home };
}

// 填空檔不拿的店型（推導；原話只說「任何站都可以」）：交通與資訊（不是地點）、活動（綁日期）、錢湯（要準備，profile §5.9）、
// 一日遊的複合條目（daytrip：「松島（遊覽船＋瑞巖寺＋圓通院）」那種是研究摘要，不是一個地點；10-13 七天實驗 8/14 引擎把「鹽竈（神社＋壽司）」當站插進去）、
// 會場（venue：研討會、演唱會的場地，只有旅程檔那天勾了它、帶 fixedWindow 才有意義；知識庫的營業時間寫的是那天的時段卻解析成七天都開，
// 不擋的話 8/13 等開門的空檔會把研討會會場當 60 分的填站插進去——10-14 T23 審查）。順路站的池同一張。
// PASS_BY——館所（博物館、美術館、海生館、動物園；12-05）不放進這一張：這一張同時管走廊清單（corridorFor），
// 放進來走廊清單也不列了，而順路看正是「經過時列給他看、他按升級成站才排」。所以另外擋，兩個判斷式（rules/_helpers.js；12-08 分開）：
// 單日引擎自己挑店的三處只看店型（passByVenue）——填站與順路站的池各自多過一道（上面兩處）、挪店之後補站也不拿（engine/choices.js refillCandidates），有沒有意義、是不是六星都不拿；
// 多日分配器看的是 passByOnly（engine/allocate.js poolGatesOf）：沒有意義的不放進候選池；六星的照第③層分進某一天，有意義的（significance 與出處都有）12-15 起在「館所」那一層、別的都分完了才分；排進去的停留完整。
// engineMayInsert 與走廊清單的門 corridorEligible 都不動——現場改案的池（ui/now.js fieldPool：研究填的備案）照舊。他勾的、需求單點名的、旅程檔已經寫的、走廊清單按「升級成站」的照一般的站排。
const NO_FILL_CATEGORIES = new Set(['logistics', 'event', 'onsen', 'daytrip', 'venue']);

/**
 * 引擎自己插的站（恢復站、填站、順路站三個池，與現場「累了」的池）共用的門：知識庫裡本來就不主動排的店不拿——
 * - curated === false：已確認挖寶型（總則 2「選品店優先，挖寶型排除」；profile §5.12 只允許手填 false；Second Street／JAM／Florida 09-07 文件測試已判不進）
 * - my.rating ≤ 2：「不會再去」「踩雷」，不主動排（profile §7 星等表）
 * - poolLosses ≥ 2：候選池落選兩次降權，排程不主動排（profile §7、原話 #89）
 * - unlockWhen 有值：「下次再說」層，未達條件不排（profile §7；善治郎那種）
 * - item 有值：代購研究的站是為了買某樣東西才查的，順路購買由代購清單管（原話 #87、#29；10-13 七天實驗引擎把「藤崎 香氛區（查證結果：未見 DKNY，可略過）」當站塞進 8/17）
 * - 研究判可略過（知識庫欄位 researchSkip）、不是一個地點的條目（notAStop，研究拿兩家比較的摘要那種）：11-06 加，跟分配器的 poolEligible 同一套讀法
 *   （rules/_helpers.js：有欄位照欄位，整個欄位沒有才退回店名字樣「可略過」「不可指望」「A vs B」）。10-13 驗收定的池本來就寫了要扣「研究判可略過」，
 *   之前靠 item 那條間接擋（仙台包可略過的三筆都是代購研究站）；不是地點的條目跟一日遊複合條目（NO_FILL_CATEGORIES 的 daytrip）同理，推導。
 * 他自己勾的站不走這裡（picks 照排，總則 3「指定行程凌駕偏好」）。10-14 T22。
 * 現況（11-06）：仙台包的 my 都是 {}、沒有一筆 poolLosses，src/ui 也還沒把評分寫進 poi.my（field.ratings 留在手機裡）；unlockWhen 11-06 標了兩筆
 * （たんや善治郎 仙台站前本店、「利久 vs 善治郎」；profile §5.1，原話 #6、#13）。真的擋到東西的是 curated:false、item、unlockWhen 三條，rating 與 poolLosses 兩條是門先立著、等資料接上。
 */
export function engineMayInsert(p) {
  if (!p) return false;
  if (p.curated === false) return false;
  if (Number.isFinite(p.my?.rating) && p.my.rating <= 2) return false;
  if ((p.poolLosses ?? 0) >= 2) return false;
  if (p.unlockWhen) return false;
  if (p.item) return false;
  if (researchSaysSkip(p)) return false;
  if (notAStop(p)) return false;
  return true;
}

/**
 * 走廊清單的門（T15，10-16 主控覆核）：跟 engineMayInsert 不同——走廊清單正是「被系統過濾掉的店以『你自己決定要不要進去』的形式回到手上」
 * （profile §8 走廊清單；DESIGN §4 poolLosses ≥2「排程不主動排（只進走廊清單）」；知識庫 Second Street／JAM／Florida／What'z up 的 _curated說明「留在知識庫給走廊清單與他自己勾」），
 * 所以挖寶型（curated:false）、落選兩次（poolLosses ≥2）、代購研究站（item；DESIGN §4 走廊按 itemRank 排，品項落點本來就該在走廊上）都列。
 * 不列的只有他自己鎖掉的：評過 ≤2 星（「不會再去」「踩雷」，profile §7）與 unlockWhen 未達（「下次再說」層）。實作代理原本借用 engineMayInsert，跟上面三處文件相反，10-16 改回。
 */
export function corridorEligible(p) {
  if (!p) return false;
  if (Number.isFinite(p.my?.rating) && p.my.rating <= 2) return false;
  if (p.unlockWhen) return false;
  return true;
}

/**
 * 購物日：shoppingDaysOf(trip, settings, warnings?) → Map<date, { shoppingDay: true, fromMin: number|null }>（fromMin 有值＝那天從幾分起才是購物時段）。
 * trip.shoppingDays 有值（陣列，元素 'YYYY-MM-DD' 或 { date, fromHM }）就照它（空陣列＝這趟沒有購物日）；
 * 沒有就照完整天數推（DESIGN §1.5、profile §5.10 原話 #36「出國的倒數一兩天才是購物行程」；門檻是 DESIGN 09-02 定的，預設等級）：
 * 完整天數 N＝type 不是 arrival／departure 的天數；N ≤ 2 → 只有離境日；N = 3 → 離境日＋前一天從 settings.shoppingAfternoonHM（預設 '13:00'）起；
 * N ≥ 4 → 含離境日的最後兩天整天。沒有 departure 日就拿最後一天當離境日。仙台那趟 7 天（N = 5）＝ 8/17 全天＋8/18。
 * 壞輸入不丟錯（總則 0「永遠回得出東西」；跟 planTrip 對 pick-unknown 的處理同一種，10-14 審查後改）：這些是他會手改的欄位，記進 warnings（planTrip 的整趟警告陣列，可不給）就好——
 * trip.shoppingDays 不是陣列 → shopping-days-bad、照天數推；fromHM 或 settings.shoppingAfternoonHM 不是 HH:MM → shopping-from-bad、那天當整天購物日。
 */
export function shoppingDaysOf(trip, settings = {}, warnings = null) {
  const out = new Map();
  const days = trip?.days ?? [];
  const warn = (w) => { if (Array.isArray(warnings)) warnings.push(w); };
  const given = trip?.shoppingDays;
  if (Array.isArray(given)) {
    for (const entry of given) {
      const date = typeof entry === 'string' ? entry : entry?.date;
      if (!date) { warn({ code: 'shopping-days-bad', msg: '購物日清單裡有一筆沒有日期，跳過它' }); continue; }
      const fromHM = entry && typeof entry === 'object' ? entry.fromHM ?? null : null;
      const fromMin = fromHM ? safeHmToMin(fromHM) : null;
      if (fromHM && fromMin == null) warn({ code: 'shopping-from-bad', date, msg: `${date} 的購物時段起點「${fromHM}」看不懂（要寫成 HH:MM），那天當整天購物日` });
      out.set(date, { shoppingDay: true, fromMin });
    }
    return out;
  }
  if (given != null) warn({ code: 'shopping-days-bad', msg: '購物日覆寫要是日期清單（旅程檔的 shoppingDays 不是陣列），先照天數自動推' });
  if (!days.length) return out;
  const full = days.filter((d) => d.type !== 'arrival' && d.type !== 'departure').length;
  let dep = days.length - 1;
  for (let i = days.length - 1; i >= 0; i--) if (days[i].type === 'departure') { dep = i; break; }
  out.set(days[dep].date, { shoppingDay: true, fromMin: null });
  if (dep >= 1 && full === 3) {
    const hm = settings.shoppingAfternoonHM ?? '13:00';
    const fromMin = safeHmToMin(hm);
    if (fromMin == null) warn({ code: 'shopping-from-bad', date: days[dep - 1].date, msg: `設定的購物日下午起點「${hm}」看不懂（要寫成 HH:MM），${days[dep - 1].date} 當整天購物日` });
    out.set(days[dep - 1].date, { shoppingDay: true, fromMin });
  } else if (dep >= 1 && full >= 4) out.set(days[dep - 1].date, { shoppingDay: true, fromMin: null });
  return out;
}

/** 'HH:MM' → 分鐘；格式不對回 null（hmToMin 會丟錯；這裡只給他會手改的購物日欄位用，時窗那些照舊丟）。 */
function safeHmToMin(hm) { try { return hmToMin(hm); } catch { return null; } }

/**
 * 旅程檔 picks[].fixedWindow 補齊預設（DESIGN §11.1 Q7「固定時段前 40 後 30 不排站」；10-14 T23）→ 新物件，沒有固定時段回 null。
 * - arriveEarlyMin 缺就用 settings.fixedBeforeMin（預設 40；數字出自 08-19 計畫 1 第 2159 行的夾具 arriveEarlyMin: 40／afterMin: 30 與 DESIGN Q7，預設等級。
 *   知識庫 8/14 研討會通勤條目的「建議研討會開始前 40 分出門」講的是出門時刻、門到門 25–30 分，不是到場提前量，不當出處——10-14 T23 審查）
 * - 有 endMin 而 afterMin 缺就用 settings.fixedAfterMin（預設 30）；沒有 endMin 的（花火那種只釘開始時刻）不補 afterMin，結束照停留算（schedule.js placeStop）
 * - 寫壞了（不是物件、startMin 不是分鐘數、endMin 早於開始、提前量或散場緩衝是負數）當沒有固定時段、記整趟警告 fixed-window-bad（總則 0；跟 shoppingDaysOf 的 shopping-days-bad 同一種處理，warnings 可不給）——
 *   不擋的話 placeStop 會算出 NaN 的時刻、或卡位時刻跑到開始之後、整天靜靜地壞掉
 */
export function fixedWindowOf(raw, settings = {}, warnings = null, date = null, poi = null) {
  if (raw == null) return null;
  const bad = (why) => {
    if (Array.isArray(warnings)) warnings.push({ code: 'fixed-window-bad', date, poiId: poi?.id ?? null, msg: `${date ?? ''} 的 ${poi?.name_zh ?? poi?.id ?? '這一站'} 的固定時段${why}，當沒有固定時段排`.trim() });
    return null;
  };
  if (typeof raw !== 'object' || !Number.isFinite(raw.startMin)) return bad('看不懂（startMin 要是從 0:00 起算的分鐘數）');
  const hasEnd = raw.endMin != null;
  if (hasEnd && !(Number.isFinite(raw.endMin) && raw.endMin >= raw.startMin)) return bad('的結束比開始早、或不是分鐘數');
  if ((raw.arriveEarlyMin != null && !(Number.isFinite(raw.arriveEarlyMin) && raw.arriveEarlyMin >= 0)) || (raw.afterMin != null && !(Number.isFinite(raw.afterMin) && raw.afterMin >= 0))) return bad('的提前量或散場緩衝不是 0 以上的分鐘數');
  const out = { ...raw, arriveEarlyMin: Number.isFinite(raw.arriveEarlyMin) ? raw.arriveEarlyMin : (settings.fixedBeforeMin ?? 40) };
  if (hasEnd) out.afterMin = Number.isFinite(raw.afterMin) ? raw.afterMin : (settings.fixedAfterMin ?? 30);
  return out;
}

/** 有起訖的固定時段釘住的整段分鐘（卡位提前量＋時段＋散場緩衝）；只釘開始的回 undefined（停留照 picks 或知識庫）。 */
export function fixedSpanMin(fw) {
  if (!fw || !Number.isFinite(fw.endMin)) return undefined;
  return (fw.endMin + (fw.afterMin ?? 0)) - (fw.startMin - (fw.arriveEarlyMin ?? 0));
}

/**
 * 主題日的店型：themeCategoryOf(day, warnings?) → 店型鍵或 null（沒有主題、或主題看不出是哪一類店）。
 * 來源是旅程檔 days[].anchor.theme（需求單 §1 骨架表的主題日欄，規劃者寫進旅程檔；DESIGN §4）。合法值是店型鍵（vintage／record／cafe／zakka 這種，src/data/schema.js CATEGORIES）；
 * 寫成需求單上的中文（古著／唱片行／咖啡廳／雜貨選物；寫全名「古著店」「雜貨選物店」也一樣）就照知識庫店型的對照表翻（derive/category.json，跟 normalizePoi 認店型同一張）；
 * 翻不出來記整趟警告 theme-unknown、那天當普通日排（同類 ≤2 照管）——不這樣的話畫面會寫「XX主題日」、引擎卻照普通日排、落選理由還寫同類上限（10-14 T25 審查）。
 * 壞輸入不丟錯（總則 0），跟 shoppingDaysOf 同一種處理；warnings 可不給。
 */
export function themeCategoryOf(day, warnings = null) {
  const raw = day?.anchor?.theme;
  if (raw == null || raw === '') return null;
  if (CATEGORIES.includes(raw)) return raw;
  const { key } = classifyCategory(raw);
  if (key !== 'other') return key;
  if (Array.isArray(warnings)) warnings.push({ code: 'theme-unknown', date: day.date, msg: `${day.date} 的主題「${raw}」看不出是哪一類店（寫古著、唱片行、咖啡廳、雜貨選物這種類別），那天當普通日排` });
  return null;
}

/** 等開門那站的開門時刻：到達後第一個營業區間的開門；拿不到（沒有結構化時段、或那個區間其實已經開了）就用它排定的開始時刻。 */
function opensAt(stop, date) {
  const open = openIntervals(stop.poi, date)?.find(([, close]) => stop.arriveMin < close)?.[0];
  return open != null && open > stop.arriveMin ? open : stop.startMin;
}

/** 這家店在空檔開始時就已經開門、而且至少再開 minGap 分：填站自己不能再等一次開門（原話 #164「禁」）。沒有結構化時段視為有開；當天休息沒開。 */
function openFrom(poi, date, atMin, minGap) {
  const intervals = openIntervals(poi, date);
  if (intervals === null) return true;
  return intervals.some(([open, close]) => open <= atMin && close >= atMin + minGap);
}

const hasCoords = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng);

/**
 * 這天拒絕過哪幾種引擎插的站（規劃頁「不去了」把 stop.insertedBy 與 priority 記進 removed）；舊資料沒記 priority 的當恢復站。
 * 'breakfast'：拒絕過引擎排的早餐——那天引擎不再排早餐（planBreakfasts）；不當成拒絕恢復站。早餐卡的正路是「吃飯店早餐」「改天去」（旅程檔 days[].breakfast），這裡只是有人照一般的站按了「不去了」時不出錯。
 */
function rejectedKinds(removed = []) {
  const kinds = new Set();
  for (const r of removed) if (r?.insertedBy === 'engine') kinds.add(r.priority === 'filler' || r.priority === 'onway' || r.priority === 'breakfast' ? r.priority : 'rest');
  return kinds;
}

/** 有座標的站的重心；一個都沒有回 null。 */
function centroidOf(list) {
  const pts = list.filter(hasCoords);
  if (!pts.length) return null;
  return { lat: pts.reduce((s, p) => s + p.lat, 0) / pts.length, lng: pts.reduce((s, p) => s + p.lng, 0) / pts.length };
}

export function resolveHome(trip, date) {
  const bases = trip.homeBases ?? [];
  const hit = bases.find((b) => (!b.fromDate || b.fromDate <= date) && (!b.toDate || date <= b.toDate)) ?? bases[0];
  return hit?.poi ?? { id: 'home', name_zh: '住宿', zoneId: null };
}
