// e2e/plan-refill.spec.mjs 的第四個世界：補上的那一家不搶早餐卡（主控 11-29 的裁決 D-4，推導；比照換一家那條路 11-24 的防護）。資料全是編的；別支 spec 不要靠它。
// 每一天排成什麼樣：node e2e/world/_dump.mjs refill-morning（寫到 .e2e/dump/refill-morning.txt）；下面是 11-29 當時的樣子，引擎改了以傾印為準。
// 住宿旁兩家只賣早餐的店（各待 20 分）：兩天各由引擎挑一家排成第一站。
// 7/16 他勾的晨間咖啡（不能當早餐）9:00 就開，別的站 10:30 才開，所以它排在早餐後面、還在早餐時段裡。
// 早午餐咖啡哪一天都沒排：能當早餐、待 60 分、營業不固定（引擎替他挑早餐時排在營業固定的那兩家後面，所以兩天的早餐都不是它）。
// 7/15 下午咖啡的換一家清單列得到晨間咖啡〔7/16（五）已排〕：挪過去之後 7/16 那個位置補早午餐咖啡——它落在早餐時段、待得比早餐店久，
//   不擋的話「哪一站是這天的早餐」會改算它（早餐的小標與「改天去／吃飯店早餐」移到它身上、原本的早餐變成一般的站）。
import { poi, store, cafe, food, breakfastShop, hours, home, day, want, makeWorld, tripOf, packSpec } from './_kit.mjs';

// === 需修改 ===
/** 兩天：週四、週五。 */
export const D1 = '2027-07-15'; export const D2 = '2027-07-16';
export const PACKED_AT = '2027-06-21T12:00:00.000Z';
export const TRIP_ID = 'e2e-refill-morning';
export const TRIP_NAME = '補站早晨兩日';
export const CITY_NAME = '早晨鎮';
export const HOME_NAME = '早晨旅館';
// === 需修改（以上）===

const lunchShop = (id, name, xy) => food(id, name, xy, { hours: hours('11:00', '14:30'), meals: { lunch: true } });
const dinnerShop = (id, name, xy) => food(id, name, xy, { hours: hours('17:00', '22:00'), dwellMin: 90, meals: { dinner: true } });
const garden = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'garden', dwellMin: 90, hours: hours('09:00', '19:00'), ...over });

/** 每一家店。座標：住宿在原點，[往東幾公尺, 往北幾公尺]。 */
export const P = {
  bf1: breakfastShop('bf-1', '早餐一', [80, 40], { dwellMin: 20 }),
  bf2: breakfastShop('bf-2', '早餐二', [-90, 60], { dwellMin: 20 }),
  // 哪一天都沒排：能當早餐的咖啡廳（營業不固定）
  brunchCafe: cafe('brunch-cafe', '早午餐咖啡', [120, 260], { dwellMin: 60, hours: hours('07:00', '21:00'), meals: { breakfast: '厚片吐司與咖啡' }, closeRisk: 'irregular' }),
  // 7/15（四）：西北邊
  museum1: poi('museum-1', '博物館一', [-200, 250], { category: 'museum', dwellMin: 120, hours: hours('09:00', '17:00') }),
  lunch1: lunchShop('lunch-1', '午餐一', [-80, 330]),
  noonCafe: cafe('noon-cafe', '下午咖啡', [60, 300], { dwellMin: 90, hours: hours('12:00', '21:00') }),
  park1: garden('park-1', '公園一', [200, 380]),
  store1: store('store-1', '選物店一', [320, 300], { dwellMin: 60 }),
  dinner1: dinnerShop('dinner-1', '晚餐一', [300, 480]),
  // 7/16（五）：東北邊，晨間咖啡 9:00 就開、不能當早餐；博物館二 10:30 才開
  morningCafe: cafe('morning-cafe', '晨間咖啡', [150, 200], { dwellMin: 60, hours: hours('09:00', '21:00') }),
  museum2: poi('museum-2', '博物館二', [250, 330], { category: 'museum', dwellMin: 90, hours: hours('10:30', '17:00') }),
  lunch2: lunchShop('lunch-2', '午餐二', [380, 400]),
  park2: garden('park-2', '公園二', [480, 520]),
  store2: store('store-2', '選物店二', [560, 420], { dwellMin: 90 }),
  book2: poi('book-2', '書店二', [600, 540], { category: 'bookstore', dwellMin: 60, hours: hours('10:00', '20:00') }),
  dinner2: dinnerShop('dinner-2', '晚餐二', [520, 620]),
};

export const WORLD = makeWorld({ id: 'e2e-refill-morning-town', name: CITY_NAME, pois: Object.values(P), home: home(HOME_NAME) });

export const PICKS = {
  [D1]: [P.museum1, P.lunch1, P.noonCafe, P.park1, P.store1, P.dinner1],
  [D2]: [P.morningCafe, P.museum2, P.lunch2, P.park2, P.store2, P.book2, P.dinner2],
};

export const TRIP = tripOf(WORLD, {
  id: TRIP_ID, name: TRIP_NAME,
  days: [
    day(D1, PICKS[D1].map((p) => want(p))),
    day(D2, PICKS[D2].map((p) => want(p))),
  ],
});

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
