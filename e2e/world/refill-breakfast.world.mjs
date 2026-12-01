// e2e/plan-refill.spec.mjs 的第二個世界：被挪走的那一家是那天的早餐（原話 #206 的落地：引擎排的早餐照引擎挑早餐的規矩再挑一家；他勾的站當早餐就照早餐的換一家清單補）。
// 資料全是編的；別支 spec 不要靠它。每一天排成什麼樣：node e2e/world/_dump.mjs refill-breakfast（寫到 .e2e/dump/refill-breakfast.txt）；下面是 11-29 當時的樣子，引擎改了以傾印為準。
// 住宿旁四家早餐店（也供午餐）：6/10、6/11 引擎各挑一家排成第一站（早餐一、早餐二），早餐三哪一天都沒排——拿來補；早餐四離得遠一點、營業不固定，
//   引擎挑早餐與補早餐都排在早餐三後面，所以補上早餐三之後它還是沒排的那一家（補上的早餐再按早餐的「換一家」，清單上有它可選）。除了它們，這個世界沒有引擎會自己排進來的店。
//   6/11 午餐二的換一家清單列得到 6/10 引擎排的那一家早餐（它也能當午餐，帶「6/10（四）已排」）：挪過來之後 6/10 的早餐由引擎再挑一家（剩下的那一家）。
//   6/12（早起日）的早餐是他自己勾的朝市（11:00 關，一定排第一站）；6/11 西市場的換一家清單列得到它（同店型，帶「6/12（六）已排」）：
//   挪過來之後 6/12 的早餐照早餐的換一家清單補第一家，記成他的勾選。
import { poi, museum, food, hours, home, day, want, makeWorld, tripOf, packSpec } from './_kit.mjs';

// === 需修改 ===
/** 三天：週四、週五、週六。 */
export const D1 = '2027-06-10'; export const D2 = '2027-06-11'; export const D3 = '2027-06-12';
export const PACKED_AT = '2027-05-21T12:00:00.000Z';
export const TRIP_ID = 'e2e-refill-breakfast';
export const TRIP_NAME = '補早餐三日';
export const CITY_NAME = '早餐鎮';
export const HOME_NAME = '早餐旅館';
// === 需修改（以上）===

const lunchShop = (id, name, xy) => food(id, name, xy, { hours: hours('11:00', '14:30'), meals: { lunch: true } });
const dinnerShop = (id, name, xy) => food(id, name, xy, { hours: hours('17:00', '22:00'), dwellMin: 90, meals: { dinner: true } });
const garden = (id, name, xy) => poi(id, name, xy, { category: 'garden', dwellMin: 90, hours: hours('09:00', '19:00') });
/** 住宿旁的早餐店：早上到中午都開，也能當午餐。 */
const morningShop = (id, name, xy, over = {}) => food(id, name, xy, { dwellMin: 30, hours: hours('07:00', '14:00'), meals: { breakfast: `${name}的早餐`, lunch: true }, ...over });
const market = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'market', dwellMin: 60, ...over });

/** 每一家店。座標：住宿在原點，[往東幾公尺, 往北幾公尺]。 */
export const P = {
  bf1: morningShop('bf-1', '早餐一', [100, 50]),
  bf2: morningShop('bf-2', '早餐二', [-120, 80]),
  bf3: morningShop('bf-3', '早餐三', [60, -150]),
  // 第四家（11-29 加的）：離住宿遠一點、營業不固定——引擎替他挑早餐與補早餐時都排在早餐三後面，所以它一直是哪一天都沒排的那一家；
  // 補上的早餐（早餐三）再按早餐的「換一家」時，清單上才有店可選
  bf4: morningShop('bf-4', '早餐四', [-150, 250], { closeRisk: 'irregular' }),
  // 6/10（四）：東邊
  museum1: museum('museum-1', '博物館一', [400, 100], { dwellMin: 120 }),
  lunch1: lunchShop('lunch-1', '午餐一', [550, 200]),
  park1: garden('park-1', '公園一', [600, 400]),
  dinner1: dinnerShop('dinner-1', '晚餐一', [450, 500]),
  // 6/11（五）：西北邊，早上先逛西市場（公園二中午才開，所以午餐排在它前面）
  westMarket: market('west-market', '西市場', [-150, 120], { hours: hours('08:00', '11:00') }),
  lunch2: lunchShop('lunch-2', '午餐二', [-80, 220]),
  park2: poi('park-2', '公園二', [-150, 350], { category: 'garden', dwellMin: 90, hours: hours('12:00', '19:00') }),
  dinner2: dinnerShop('dinner-2', '晚餐二', [-100, 500]),
  // 6/12（六，早起日）：南邊，他勾的朝市能當早餐、11:00 關
  morningMarket: market('morning-market', '朝市', [-50, -120], { hours: hours('06:30', '11:00'), meals: { breakfast: '市場裡的海鮮丼' } }),
  lunch3: lunchShop('lunch-3', '午餐三', [100, -250]),
  park3: garden('park-3', '公園三', [250, -400]),
  dinner3: dinnerShop('dinner-3', '晚餐三', [150, -550]),
};

export const WORLD = makeWorld({ id: 'e2e-breakfast-refill-town', name: CITY_NAME, pois: Object.values(P), home: home(HOME_NAME) });

export const PICKS = {
  [D1]: [P.museum1, P.lunch1, P.park1, P.dinner1],
  [D2]: [P.westMarket, P.lunch2, P.park2, P.dinner2],
  [D3]: [P.morningMarket, P.lunch3, P.park3, P.dinner3],
};

export const TRIP = tripOf(WORLD, {
  id: TRIP_ID, name: TRIP_NAME,
  days: [
    day(D1, PICKS[D1].map((p) => want(p))),
    day(D2, PICKS[D2].map((p) => want(p))),
    day(D3, PICKS[D3].map((p) => want(p)), { earlyDay: true, departHM: '09:00' }),
  ],
});

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
