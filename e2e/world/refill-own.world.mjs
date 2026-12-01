// e2e/plan-refill.spec.mjs 的第六個世界：補上去的是他那天自己勾了、沒排進的那一家（主控 11-29 的裁決 A-3、D-3、D-7；都是推導）。資料全是編的；別支 spec 不要靠它。
// 每一天排成什麼樣、每一站的換一家清單：node e2e/world/_dump.mjs refill-own（寫到 .e2e/dump/refill-own.txt）；下面是 11-29 當時的樣子，引擎改了以傾印為準。
// 沒有任何一家能當早餐的店（引擎不替哪一天挑早餐，也就不會在重排時順手存檔）；每天勾的站把白天排滿（引擎不會把沒排的咖啡廳自己排進哪一天）。
//
// 7/23（五）勾了三家咖啡廳（同類一天最多兩家）：有一家在「今天排不進」。三家的店名都帶括號裡的註記——清單那一行、復原列、卡上那一句點名用的是短店名（括號裡的拿掉）。
// 7/22（四）咖啡甲的換一家清單列得到 7/23 排進去的咖啡廳〔7/23（五）已排〕：挪過來之後 7/23 空出來的位置先補他那天勾了沒排進的那一家（他勾的先於引擎挑的），
//   不是旁邊哪一天都沒排的咖啡子、咖啡丑。補上去的那一家是他自己的勾選：卡上多一句來由、鍵跟一般的站一樣，而且照舊可以出「或 B」（咖啡子、咖啡丑還在候選池裡）。
import { poi, store, cafe, food, hours, home, day, want, makeWorld, tripOf, packSpec } from './_kit.mjs';

// === 需修改 ===
/** 兩天的日期：週四、週五。 */
export const D1 = '2027-07-22'; export const D2 = '2027-07-23';
/** 打包時間（寫死）。 */
export const PACKED_AT = '2027-07-01T12:00:00.000Z';
export const TRIP_ID = 'e2e-refill-own';
export const TRIP_NAME = '補站自己勾的兩日';
export const CITY_NAME = '勾選鎮';
export const HOME_NAME = '勾選旅館';
// === 需修改（以上）===

const lunchShop = (id, name, xy, over = {}) => food(id, name, xy, { hours: hours('11:00', '14:30'), meals: { lunch: true }, ...over });
const dinnerShop = (id, name, xy, over = {}) => food(id, name, xy, { hours: hours('17:00', '22:00'), dwellMin: 90, meals: { dinner: true }, ...over });
const garden = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'garden', dwellMin: 90, hours: hours('09:00', '19:00'), ...over });
const bookstore = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'bookstore', dwellMin: 90, hours: hours('10:00', '20:00'), ...over });
const afternoonCafe = (id, name, xy, over = {}) => cafe(id, name, xy, { dwellMin: 60, hours: hours('12:00', '21:00'), ...over });

/** 每一家店（P.<鍵>.name_zh 是畫面上的店名）。座標：住宿在原點，[往東幾公尺, 往北幾公尺]。 */
export const P = {
  // 7/22（四）：西北一圈
  storeA: store('store-a', '選物店甲', [-100, 250], { dwellMin: 120, hours: hours('09:00', '20:00') }),
  lunchA: lunchShop('lunch-a', '午餐甲', [0, 420]),
  bookA: bookstore('book-a', '書店甲', [80, 520]),
  cafeA: afternoonCafe('cafe-a', '咖啡甲', [150, 600], { dwellMin: 90 }),
  parkA: garden('park-a', '公園甲', [200, 700]),
  dinnerA: dinnerShop('dinner-a', '晚餐甲', [400, 700]),
  // 7/23（五）：東北一圈，三家咖啡廳勾在同一天（店名帶括號裡的註記）
  shrineB: poi('shrine-b', '神社乙', [300, 250], { category: 'shrine', dwellMin: 90, hours: hours('09:00', '17:00') }),
  bookB: bookstore('book-b', '書店乙', [200, 450], { dwellMin: 60 }),
  lunchB: lunchShop('lunch-b', '午餐乙', [350, 480]),
  storeB: store('store-b', '選物店乙', [520, 520], { dwellMin: 90, hours: hours('11:00', '20:00') }),
  cafeP: afternoonCafe('cafe-p', '咖啡寅（本店限定豆）', [430, 560]),
  cafeQ: afternoonCafe('cafe-q', '咖啡卯（分店週五公休前）', [520, 600]),
  cafeR: afternoonCafe('cafe-r', '咖啡辰（二樓靠窗）', [470, 640]),
  parkB: garden('park-b', '公園乙', [440, 700], { dwellMin: 75 }),
  dinnerB: dinnerShop('dinner-b', '晚餐乙', [500, 760]),
  // 7/23 那幾家咖啡廳中間、哪一天都沒排的兩家
  cafeSpare1: afternoonCafe('cafe-spare-1', '咖啡子', [480, 590]),
  cafeSpare2: afternoonCafe('cafe-spare-2', '咖啡丑', [450, 610]),
};

export const WORLD = makeWorld({ id: 'e2e-refill-own-town', name: CITY_NAME, pois: Object.values(P), home: home(HOME_NAME) });

/** 兩天各勾哪幾站（照這個先後寫進旅程檔；實際的先後與時刻是 App 排的）。 */
export const PICKS = {
  [D1]: [P.storeA, P.lunchA, P.bookA, P.cafeA, P.parkA, P.dinnerA],
  [D2]: [P.shrineB, P.bookB, P.lunchB, P.storeB, P.cafeP, P.cafeQ, P.cafeR, P.parkB, P.dinnerB],
};
/** 7/23 的三家咖啡廳（照旅程檔的先後）。 */
export const D2_CAFES = [P.cafeP, P.cafeQ, P.cafeR];
/** 哪一天都沒排的兩家咖啡廳。 */
export const SPARE_CAFES = [P.cafeSpare1, P.cafeSpare2];

export const TRIP = tripOf(WORLD, {
  id: TRIP_ID, name: TRIP_NAME,
  days: [
    day(D1, PICKS[D1].map((p) => want(p))),
    day(D2, PICKS[D2].map((p) => want(p))),
  ],
});

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
