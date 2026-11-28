// 規劃頁「換一家」用的世界（e2e/plan-edit.spec.mjs 收這一包）：基本世界的店與四天的勾選原封不動，只多一家「深夜咖啡廳」。
// 為什麼要多這一家：晚餐那一站按「換一家」只該列能當晚餐的店，不該列咖啡廳（原話 #195）。基本世界第一、二天晚餐那一站的附近，沒有哪一家咖啡廳在晚餐時段開著又順路：
// 把規則改回「照店型列」，那兩份清單一個字都不變（11-29 實跑過改壞的版本），「晚餐的清單不列咖啡廳」那一條在基本世界不會紅。這一家放在美食街旁、開到 23:00、不是吃正餐的地方（meals: {}）：
//   第一天「庭園 → 晚餐店甲 → 酒吧甲」換成它只多繞 1 分、那個時段開著——照店型列（改掉之前的做法）它一定會出現在晚餐的清單上；
//   同一天下午的咖啡廳甲（不是哪一餐的站）按「換一家」列得出它（多繞 4 分）——同一家店咖啡廳的清單有、晚餐的清單沒有。
// 多了它之後四天排出來的行程跟基本世界逐站逐時刻相同（11-29 兩份傾印比過，只多它在清單上的那幾行：第一天咖啡廳甲的換一家清單與卡上的「或 深夜咖啡廳」、
// 「庭園 → 晚餐店甲」那一段路旁、第二天咖啡廳丙的換一家清單）。引擎或規則改了以 node e2e/world/_dump.mjs plan-edit 為準。資料全是編的。
import { cafe, hours, home, makeWorld, tripOf, packSpec } from './_kit.mjs';
import { P as BASE_P, CITY_NAME, HOME_NAME, daysOf } from './base.world.mjs';

export { D1, D2, D3, D4 } from './base.world.mjs';

// === 需修改 ===
/** 打包時間（寫死）：畫面上是「2027/03/02 20:00」。 */
export const PACKED_AT = '2027-03-02T12:00:00.000Z';
export const TRIP_ID = 'e2e-plan-edit';
export const TRIP_NAME = '小鎮換店';
/** 多出來的那一家：座標 [往東幾公尺, 往北幾公尺]（美食街在 [220–350, 700–790]、庭園在 [500, 520]）。 */
const NIGHT_CAFE = cafe('cafe-night', '深夜咖啡廳', [450, 600], { dwellMin: 60, hours: hours('12:00', '23:00') });
// === 需修改（以上）===

/** 每一家店：基本世界的全部＋cafeNight。 */
export const P = { ...BASE_P, cafeNight: NIGHT_CAFE };

export const WORLD = makeWorld({ id: 'e2e-town', name: CITY_NAME, pois: Object.values(P), home: home(HOME_NAME) });

/** 旅程：四天的勾選、主行程、幾點出門都跟基本世界一樣（daysOf），只是另一趟（id 與名字不同）。 */
export const TRIP = tripOf(WORLD, { id: TRIP_ID, name: TRIP_NAME, days: daysOf() });

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
