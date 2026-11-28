// 「幾點關」的另外兩種（e2e/now.spec.mjs 收這一包）：基本世界的站都有營業時間，卡上一律寫「HH:MM 關」；這裡補上
//   白天站——沒有營業時間的神社，只能白天去：卡上寫「天黑 HH:MM 前」，天黑也是趕不上就要改案的時限（原話 #159）；
//   固定時段的站——音樂廳的演奏會釘 19:00–20:30：卡上寫「20:30 散場」，到場時已經散了才算趕不上。
// 一個假的山城、一天的旅程。資料全是編的。排成什麼樣跑 node e2e/world/_dump.mjs now-limits 看（.e2e/dump/now-limits.txt）。
import { poi, cafe, food, hours, home, day, want, makeWorld, tripOf, packSpec, COUNTRY } from './_kit.mjs';

// === 需修改 ===
/** 一天：週四（秋分那一天——天黑的時刻是 App 照日期與座標算的，換日期那一句的時刻會跟著變）。 */
export const D1 = '2027-09-23';
/** 打包時間（寫死）。 */
export const PACKED_AT = '2027-09-01T12:00:00.000Z';
export const TRIP_ID = 'e2e-now-limits';
export const TRIP_NAME = '山城一日';
export const CITY_NAME = '山城';
/** 演奏會釘住的時段（從 0:00 起算的分鐘：19:00–20:30；旅程檔 picks[].fixedWindow 的寫法）。 */
export const CONCERT = { startMin: 19 * 60, endMin: 20 * 60 + 30 };
// === 需修改（以上）===

/** 每一家店（P.<鍵>.name_zh 是畫面上的店名）。 */
export const P = {
  // 沒有營業時間的神社：App 推成白天站（只能白天去）
  shrine: poi('hill-shrine', '山頂神社', [300, 520], { category: 'shrine', hours: null, dwellMin: 45 }),
  lunch: food('lunch-hill', '山城午餐', [520, 300], { hours: hours('11:00', '14:30'), meals: { lunch: true } }),
  cafe: cafe('cafe-hill', '山城咖啡', [650, 80], { dwellMin: 60, hours: hours('10:00', '20:00') }),
  dinner: food('dinner-hill', '山城晚餐', [420, -160], { hours: hours('17:00', '22:00'), dwellMin: 60, meals: { dinner: true } }),
  // 音樂廳：那天的演奏會是固定時段
  hall: poi('concert-hall', '音樂廳', [150, -320], { category: 'venue', hours: hours('10:00', '22:00'), dwellMin: 90 }),
};

// 這個世界不測早餐：國家層不放早餐段
const COUNTRY_NO_BREAKFAST = { ...COUNTRY, mealSlots: { lunch: COUNTRY.mealSlots.lunch, dinner: COUNTRY.mealSlots.dinner } };

export const WORLD = makeWorld({ id: 'e2e-hill-town', name: CITY_NAME, pois: Object.values(P), home: home('山城旅館'), country: COUNTRY_NO_BREAKFAST });

export const TRIP = tripOf(WORLD, {
  id: TRIP_ID, name: TRIP_NAME,
  days: [day(D1, [want(P.shrine), want(P.lunch), want(P.cafe), want(P.dinner), want(P.hall, { fixedWindow: { ...CONCERT } })], { anchor: P.hall })],
});

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
