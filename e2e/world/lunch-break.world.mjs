// 有午休的店（營業時間分兩段：11:00–14:30、17:00–22:00）用的世界：一個假的小鎮、一天的旅程。別的世界檔裡每一家吃的店都改寫成只有一段，這種店只有這裡有。
// 給 e2e/pages.spec.mjs（規劃頁站卡）與 e2e/now.spec.mjs（現場頁下一站卡）驗一件事：晚餐時段——也就是最後一段營業時間——去的那一站，卡上「幾點關」寫的是那一段的關門時間（22:00），
// 不是午休開始的時刻（14:30）。現場頁拿同一個時刻判斷「下一站快關門趕不上」，拿錯段的話一過 14:00 就會翻出改案。
// 午餐那一站（兩段食堂）也是兩段的店：午餐時段去的站該寫哪一段的關門時間還沒定，這個世界的測試不斷言那一張卡。
// 這一天排成什麼樣（11-29 當時引擎排出來的；引擎或規則改了以傾印為準）：書店 → 兩段食堂（11:04–12:04）→ 博物館 → 咖啡 → 庭園 → 兩段晚餐（17:00–18:30）→ 酒吧。
// 兩件事是試出來的（11-29 各改一樣重排過）：晚上勾了一家酒吧——沒有它，引擎把兩段晚餐排在 11:03（中午那一段一開門就去），這一天沒有晚餐、也沒有站落在最後一段；
// 兩家吃的店各只當一餐（午餐、晚餐）——都寫成兩餐都能當的話，引擎會把兩家對調（兩段晚餐當午餐、兩段食堂當晚餐）。
// 每一家店都勾了：引擎沒有別的店可以自己排進來。排成什麼樣跑 node e2e/world/_dump.mjs lunch-break 看（寫到 .e2e/dump/lunch-break.txt）。資料全是編的。
import { poi, food, museum, cafe, bar, hours, home, day, makeWorld, tripOf, packSpec } from './_kit.mjs';

// === 需修改 ===
/** 一天：週四。 */
export const D1 = '2027-07-01';
/** 打包時間（寫死）。 */
export const PACKED_AT = '2027-06-20T12:00:00.000Z';
export const TRIP_ID = 'e2e-lunch-break';
export const TRIP_NAME = '午休鎮一日';
export const CITY_NAME = '午休鎮';
/** 兩段營業時間（中間午休）。兩段的關門時刻不同，卡上寫錯段看得出來。 */
export const SHIFTS = [['11:00', '14:30'], ['17:00', '22:00']];
// === 需修改（以上）===

/** 每一家店（P.<鍵>.name_zh 是畫面上的店名）。座標：住宿在原點，[往東幾公尺, 往北幾公尺]。 */
export const P = {
  garden: poi('lb-garden', '午休庭園', [150, 250], { category: 'garden', dwellMin: 75, hours: hours('09:00', '19:00') }),
  lunch: food('lb-lunch', '兩段食堂', [300, 100], { hours: hours(SHIFTS), meals: { lunch: true } }),
  museum: museum('lb-museum', '午休博物館', [250, 0], { dwellMin: 90 }),
  cafe: cafe('lb-cafe', '午休咖啡', [300, 200], { dwellMin: 60, hours: hours('12:00', '21:00') }),
  bookstore: poi('lb-bookstore', '午休書店', [200, 300], { category: 'bookstore', dwellMin: 60, hours: hours('10:00', '20:00') }),
  dinner: food('lb-dinner', '兩段晚餐', [100, 200], { dwellMin: 90, hours: hours(SHIFTS), meals: { dinner: true } }),
  bar: bar('lb-bar', '午休酒吧', [50, 100]),
};

export const WORLD = makeWorld({ id: 'e2e-lunch-break', name: CITY_NAME, pois: Object.values(P), home: home('午休旅館') });

export const TRIP = tripOf(WORLD, { id: TRIP_ID, name: TRIP_NAME, days: [day(D1, Object.values(P), { anchor: P.museum })] });

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
