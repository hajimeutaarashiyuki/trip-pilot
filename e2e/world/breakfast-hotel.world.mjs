// 早餐的世界的另一趟旅程（e2e/breakfast.spec.mjs 最後一段用；startWithPack(page, 'breakfast-hotel', TRIP_NAME)）：同一批店、同樣四天，差兩件事——
//   甲、住宿含早餐：6/4（五）在打包檔裡已經先寫成「吃飯店早餐」（出國前規劃時寫進旅程檔的 days[].breakfast；原話 #196「但我也有可能在飯店吃早餐」的推導）。
//       收了這一包，那一天一開始就不排早餐、日期下面寫「早餐在飯店吃」＋「改回來」；按了「改回來」才照常由引擎挑早餐（週五早餐店）。
//   乙、主行程剛好是那天的早餐：6/5（六）多勾一站朝市（能當早餐、10:30 就關，所以一定排在早上第一站），而且它是那天的主行程。
//       早餐卡照樣有「早餐」小標與「換一家」，但沒有「改天去」「吃飯店早餐」（主行程與指定站本來就沒有「不去了」，同一個條件）；
//       它的「換一家」走一般的清單（順路 10 分以內、能當早餐的店），不走早餐自己的：清單上只有就在神社前面的神社前茶屋。
// 朝市與神社前茶屋只在這一包的知識庫裡（早餐的世界那一包沒有：多一家能當早餐的店，那邊八家的換一家清單會跟著變）。
// 神社前茶屋跟遠處早餐店一樣標了「落選兩次」：引擎不主動排，換一家清單照列。
// 每一天排成什麼樣，跑 node e2e/world/_dump.mjs breakfast-hotel 看。資料全是編的。
import { poi, cafe, hours, home, day, makeWorld, tripOf, packSpec } from './_kit.mjs';
import { P as SHOPS, PICKS, K1, K2, K3, K4, CITY_ID, CITY_NAME, HOME_NAME } from './breakfast.world.mjs';

// === 需修改 ===
/** 住宿含早餐的那一天、主行程就是早餐的那一天。 */
export const HOTEL_DAY = K2; export const ANCHOR_DAY = K3;
/** 打包時間（寫死）：畫面上是「2027/05/21 20:00」。 */
export const PACKED_AT = '2027-05-21T12:00:00.000Z';
export const TRIP_ID = 'e2e-breakfast-hotel';
export const TRIP_NAME = '含早餐四日';
// === 需修改（以上）===

/** 6/5 的主行程：在去神社的路上（離住宿走 5 分），06:30–10:30。 */
export const MARKET = poi('market', '朝市', [20, 300], { category: 'market', dwellMin: 60, hours: hours('06:30', '10:30'), meals: { breakfast: '市場裡的海鮮丼與玉子燒' } });

/** 神社前面的茶屋（離神社走 2 分）：能當早餐、引擎不主動排；朝市的「換一家」清單上唯一的一家。 */
export const TEAHOUSE = cafe('cafe-shrine', '神社前茶屋', [50, 820], { hours: hours('07:00', '18:00'), meals: { breakfast: '粥與烤飯糰，供應到 10:30' }, poolLosses: 2 });

export const WORLD = makeWorld({ id: CITY_ID, name: CITY_NAME, pois: [...Object.values(SHOPS), MARKET, TEAHOUSE], home: home(HOME_NAME) });

export const TRIP = tripOf(WORLD, {
  id: TRIP_ID, name: TRIP_NAME,
  days: [
    day(K1, PICKS[K1]),
    // 旅程檔的寫法（DESIGN §4 days[].breakfast）：mode 'hotel'＝吃飯店早餐；poiId null＝沒有原定的那一家
    day(K2, PICKS[K2], { breakfast: { mode: 'hotel', poiId: null, at: PACKED_AT } }),
    day(K3, [MARKET, ...PICKS[K3]], { earlyDay: true, departHM: '09:00', anchor: MARKET }),
    day(K4, PICKS[K4], { earlyDay: true, departHM: '09:00' }),
  ],
});

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
