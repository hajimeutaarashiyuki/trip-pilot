// e2e/plan-refill.spec.mjs 的第三個世界：審查之後修的三件事（主控 11-29 的裁決 D-3、D-5、D-6；都是推導）。資料全是編的；別支 spec 不要靠它。
// 每一天排成什麼樣、每一站的換一家清單：node e2e/world/_dump.mjs refill-choice（寫到 .e2e/dump/refill-choice.txt）；下面是 11-29 當時的樣子，引擎改了以傾印為準。
// 沒有任何一家能當早餐的店（引擎不替哪一天挑早餐，也就不會在重排時順手存檔）；每天勾的站把白天排滿（引擎沒有空檔可填、不會把沒排的咖啡廳自己排進哪一天）。
//
// D-3　引擎挑的補站不出二選一：7/8 他勾的咖啡甲旁邊有兩家哪一天都沒排的咖啡廳（咖啡子多繞 1 分、咖啡丑多繞 3 分）——咖啡甲的卡上本來就有「或 咖啡子」。
//   7/9 咖啡乙的換一家清單列得到咖啡甲〔7/8（四）已排〕：挪過去之後 7/8 那個位置由引擎補一家（子或丑），另一家還在候選池裡、照規則配得成「或 B」——
//   補上的那張卡不能出（它是引擎挑的，不合意的出口是「換一家」）。
// D-5　補哪一家先比過再選：7/9 的晚餐乙後面接酒吧乙（18:30 才開）。公園乙與酒吧乙之間有兩家哪一天都沒排的晚餐店——快食晚餐（順路、只待 30 分）在晚餐乙的換一家清單上排第一，
//   慢食晚餐（多繞 2 分、待 90 分）排第二。7/8 晚餐甲的清單列得到晚餐乙〔7/9（五）已排〕：挪過去之後 7/9 那個位置補的是慢食晚餐
//   （補快食晚餐的話 17:30 就吃完，酒吧要在門口等將近一小時、那天比較勉強）。
// D-6　換回來要回到原樣：7/10（早起日）勾了三家咖啡廳（同類一天最多兩家，有一家排不進），每一筆勾選各帶自己的停留（75、50、45 分；正本的旅程檔每一筆都帶）。
//   排進去的那一家換成排不進的那一家、再從「之前換掉的」換回來：那天逐站逐時刻回到一開始，換進來過的那一家回到「今天排不進」。
//   7/10 的三家咖啡廳在南邊，離 7/8、7/9 的咖啡廳都走超過 10 分：不會出現在那兩天的清單上。
import { poi, store, cafe, food, bar, hours, home, day, want, makeWorld, tripOf, packSpec } from './_kit.mjs';

// === 需修改 ===
/** 三天的日期：週四、週五、週六。 */
export const D1 = '2027-07-08'; export const D2 = '2027-07-09'; export const D3 = '2027-07-10';
/** 打包時間（寫死）。 */
export const PACKED_AT = '2027-06-20T12:00:00.000Z';
export const TRIP_ID = 'e2e-refill-choice';
export const TRIP_NAME = '補站選店三日';
export const CITY_NAME = '選店鎮';
export const HOME_NAME = '選店旅館';
/** 7/10 三家咖啡廳各自那筆勾選寫的停留（分）：三個數字要不一樣，換來換去之後看得出是誰的。 */
export const CAFE_DWELL = Object.freeze({ cafeP: 75, cafeQ: 50, cafeR: 45 });
// === 需修改（以上）===

const lunchShop = (id, name, xy, over = {}) => food(id, name, xy, { hours: hours('11:00', '14:30'), meals: { lunch: true }, ...over });
const dinnerShop = (id, name, xy, over = {}) => food(id, name, xy, { hours: hours('17:00', '22:00'), dwellMin: 90, meals: { dinner: true }, ...over });
const garden = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'garden', dwellMin: 90, hours: hours('09:00', '19:00'), ...over });
const bookstore = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'bookstore', dwellMin: 90, hours: hours('10:00', '20:00'), ...over });
const afternoonCafe = (id, name, xy, over = {}) => cafe(id, name, xy, { dwellMin: 90, hours: hours('12:00', '21:00'), ...over });

/** 每一家店（P.<鍵>.name_zh 是畫面上的店名）。座標：住宿在原點，[往東幾公尺, 往北幾公尺]。 */
export const P = {
  // 7/8（四）：西北一圈
  storeA: store('store-a', '選物店甲', [-100, 250], { dwellMin: 120, hours: hours('09:00', '20:00') }),
  lunchA: lunchShop('lunch-a', '午餐甲', [0, 420]),
  bookA: bookstore('book-a', '書店甲', [80, 520]),
  cafeA: afternoonCafe('cafe-a', '咖啡甲', [150, 600]),
  parkA: garden('park-a', '公園甲', [200, 700]),
  dinnerA: dinnerShop('dinner-a', '晚餐甲', [400, 700]),
  // 咖啡甲旁邊、哪一天都沒排的兩家咖啡廳（照「書店甲 → 它 → 公園甲」算：咖啡子多繞 1 分、咖啡丑多繞 3 分）
  cafeSpare1: afternoonCafe('cafe-spare-1', '咖啡子', [150, 560]),
  cafeSpare2: afternoonCafe('cafe-spare-2', '咖啡丑', [0, 640]),
  // 7/9（五）：東北一圈
  shrineB: poi('shrine-b', '神社乙', [300, 250], { category: 'shrine', dwellMin: 90, hours: hours('09:00', '17:00') }),
  bookB: bookstore('book-b', '書店乙', [200, 450], { dwellMin: 60 }),
  lunchB: lunchShop('lunch-b', '午餐乙', [350, 480]),
  storeB: store('store-b', '選物店乙', [520, 520], { dwellMin: 90, hours: hours('11:00', '20:00') }),
  cafeB: afternoonCafe('cafe-b', '咖啡乙', [600, 640], { dwellMin: 75 }),
  parkB: garden('park-b', '公園乙', [440, 700], { dwellMin: 75 }),
  dinnerB: dinnerShop('dinner-b', '晚餐乙', [500, 760]),
  barB: bar('bar-b', '酒吧乙', [520, 800]),   // 18:30 才開：晚餐吃到 18:30 接著去剛好
  // 公園乙與酒吧乙之間、哪一天都沒排的兩家晚餐店（照「公園乙 → 它 → 酒吧乙」算：快食晚餐順路、慢食晚餐多繞 2 分）。
  // 快食晚餐只待 30 分：補上去的話 17:30 就吃完、酒吧要在門口等將近一小時；慢食晚餐待 90 分，吃完剛好接酒吧
  dinnerQuick: dinnerShop('dinner-quick', '快食晚餐', [470, 740], { dwellMin: 30 }),
  dinnerSlow: dinnerShop('dinner-slow', '慢食晚餐', [600, 720]),
  // 7/10（六，早起日 9:00 出門）：南邊一圈，三家咖啡廳勾在同一天
  storeC: store('store-c', '選物店丙', [-50, -300], { dwellMin: 120, hours: hours('09:00', '20:00') }),
  lunchC: lunchShop('lunch-c', '午餐丙', [60, -400]),
  cafeP: afternoonCafe('cafe-p', '咖啡寅', [150, -480]),
  cafeQ: afternoonCafe('cafe-q', '咖啡卯', [230, -540]),
  cafeR: afternoonCafe('cafe-r', '咖啡辰', [180, -600]),
  parkC: garden('park-c', '公園丙', [300, -620]),
  bookC: bookstore('book-c', '書店丙', [380, -680], { dwellMin: 60 }),
  dinnerC: dinnerShop('dinner-c', '晚餐丙', [450, -760]),
};

export const WORLD = makeWorld({ id: 'e2e-refill-choice-town', name: CITY_NAME, pois: Object.values(P), home: home(HOME_NAME) });

/** 三天各勾哪幾站（照這個先後寫進旅程檔；實際的先後與時刻是 App 排的）。 */
export const PICKS = {
  [D1]: [P.storeA, P.lunchA, P.bookA, P.cafeA, P.parkA, P.dinnerA],
  [D2]: [P.shrineB, P.bookB, P.lunchB, P.storeB, P.cafeB, P.parkB, P.dinnerB, P.barB],
  [D3]: [P.storeC, P.lunchC, P.cafeP, P.cafeQ, P.cafeR, P.parkC, P.bookC, P.dinnerC],
};
/** 7/10 的三家咖啡廳（照旅程檔的先後）。 */
export const D3_CAFES = [P.cafeP, P.cafeQ, P.cafeR];
const dwellOf = (p) => { const key = Object.keys(CAFE_DWELL).find((k) => P[k] === p); return key ? { dwellMin: CAFE_DWELL[key] } : {}; };

export const TRIP = tripOf(WORLD, {
  id: TRIP_ID, name: TRIP_NAME,
  days: [
    day(D1, PICKS[D1].map((p) => want(p))),
    day(D2, PICKS[D2].map((p) => want(p))),
    // 旅程第 3 天起 App 預設 11:00 才出門：這一天要 9:00 出門得標早起日
    day(D3, PICKS[D3].map((p) => want(p, dwellOf(p))), { earlyDay: true, departHM: '09:00' }),
  ],
});

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
