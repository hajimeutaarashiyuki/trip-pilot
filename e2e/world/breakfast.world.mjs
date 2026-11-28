// 早餐的世界：基本世界做不出來的四種早餐情境，放在同一趟四天的旅程裡（e2e/breakfast.spec.mjs 用；startWithPack(page, 'breakfast', TRIP_NAME)）。
//   甲、早餐的換一家清單超過六家（一般的清單最多六家，早餐的合格全列）：6/4（五）週五早餐店的清單有八家；6/3（四）飯糰店的清單是空的。
//   乙、換一家換進來的店剛好能當早餐，不搶早餐卡：6/3（四）把咖啡廳一換成早午餐咖啡。
//   丙、「改天去」的那一家在後面每個排得進的日子都列、「吃飯店早餐」的只推薦一次：6/3（四）的飯糰店 → 6/4（五）、6/5（六）的早餐卡。
//   丁、沒排到早餐的日子（提示「今天沒排早餐」＋「吃飯店早餐」），以及這種日子上的推薦「…這天早上可以去」＋「排進這天」：6/6（日）。
//       要讓 6/6 出現推薦：先把 6/5 的早餐換成遠處早餐店一，再對它按「吃飯店早餐」或「改天去」（引擎會挑的三家 6/6 都沒開，只有遠處早餐店天天開）。
// 每一天排成什麼樣，跑 node e2e/world/_dump.mjs breakfast 看（寫到 .e2e/dump/breakfast.txt）。資料全是編的。
// 座標：住宿在原點，[往東幾公尺, 往北幾公尺]；走路分鐘＝直線 ×1.3 ÷80 進位（_kit.mjs walkMinOf）。
//
// 哪一天的早餐是哪一家是「做出來」的，不靠引擎同分時誰先：
//   - 引擎會挑的早餐店只有三家，用公休日錯開（一家店整趟只當一天的早餐）：飯糰店週日公休、週五早餐店只開週五、週六早餐店只開週六。
//     6/3（四）只有飯糰店開 → 它是這天的早餐；6/4（五）飯糰店被佔走，剩週五早餐店；6/5（六）剩週六早餐店；6/6（日）三家都沒開 → 這天排不到早餐。
//   - 七家遠處早餐店與早午餐咖啡標了「落選兩次」（poolLosses: 2；src/engine/trip.js engineMayInsert）：引擎不主動排——不當早餐，也不當填站、順路站——
//     但早餐的換一家清單、一般的換一家清單照列。所以它們只在他自己按「換一家」的時候出現，天天都開。
//   - 每天的第一站都用營業時間卡住（咖啡廳一 10:45 就關、書店與神社 11:30 就關、溫泉 12:30 就關；其餘的站最早 10:30 才開）：引擎怎麼排它都是第一站，早上的時刻才看得準。
//     咖啡廳一關得早，6/3 的早餐換成任何一家遠處早餐店都會害它排不進，所以那天的早餐換一家清單是空的。
//
// 2026-11-29（app 提交 4a0b82f）排出來的樣子：
//   6/3（四）09:03–09:18 飯糰店 → 09:28 咖啡廳一 → 10:37 午餐店一 → 12:00 庭園 → 13:33 古著店 → 16:00 晚餐店一
//   6/4（五）09:22–09:52 週五早餐店 → 10:00 書店 → 11:05 午餐店二 → 12:10 唱片行 → 13:31 咖啡廳二 → 14:49 寺院 → 16:00 晚餐店二
//   6/5（六）09:17–09:47 週六早餐店 → 10:00 神社 → 11:04 午餐店三 → 12:11 咖啡廳三 → 13:33 博物館 → 16:00 晚餐店三
//   6/6（日）沒有早餐（提示「今天沒排早餐」）；10:30 溫泉 → 12:04 午餐店四 → 13:11 老街 → 14:29 咖啡廳四 → 16:00 晚餐店四
// 之後會動到這個世界的兩件事（都還沒落地）：原話 #205「我是可以接受30分鐘含交通工具時間」（早餐店離住宿的門 12／25 分改成 30 分：遠處早餐店靠的是「落選兩次」不是距離，
// 照理不受影響，要重跑傾印確認）；原話 #201「過9點之後就不用早餐了」（四天都是 09:00 出門，照「晚於 09:00 才不排」的讀法不受影響；讀法變了這四天就都沒有早餐，要改出門時刻）。
import { poi, street, museum, vintage, cafe, food, breakfastShop, hours, home, day, makeWorld, tripOf, packSpec } from './_kit.mjs';

// === 需修改 ===
/** 四天的日期：週四、週五、週六、週日（跟基本世界錯開，畫面上是 6/3（四）…6/6（日））。 */
export const K1 = '2027-06-03'; export const K2 = '2027-06-04'; export const K3 = '2027-06-05'; export const K4 = '2027-06-06';
/** 打包時間（寫死）：畫面上是「2027/05/20 20:00」。 */
export const PACKED_AT = '2027-05-20T12:00:00.000Z';
export const TRIP_ID = 'e2e-breakfast';
export const TRIP_NAME = '早餐四日';
export const CITY_ID = 'e2e-breakfast-town';
export const CITY_NAME = '早餐鎮';
export const HOME_NAME = '早餐旅館';
// === 需修改（以上）===

const lunchShop = (id, name, xy, over = {}) => food(id, name, xy, { hours: hours('10:30', '14:30'), meals: { lunch: true }, ...over });
const dinnerShop = (id, name, xy) => food(id, name, xy, { hours: hours('16:00', '22:00'), dwellMin: 90, meals: { dinner: true } });
/** 落選兩次的店：引擎不主動排（早餐、填站、順路站都不拿），換一家清單照列。 */
const PASSED_OVER = { poolLosses: 2 };
const NUMERALS = ['一', '二', '三', '四', '五', '六', '七'];
/** 七家遠處早餐店的位置：都在住宿的南邊，離住宿走 13–21 分（早餐的換一家清單收走路 25 分以內的）。 */
const FAR_XY = [[0, -800], [150, -850], [-150, -900], [0, -1000], [250, -1050], [-250, -1100], [0, -1250]];

/** 每一家店（P.<鍵>.name_zh 是畫面上的店名）。 */
export const P = {
  // 引擎會挑的三家早餐店，都在住宿旁（走 3 分）。飯糰店只待 15 分：待得短，後面那一站才有機會比它「更像早餐」（情境乙）
  onigiri: breakfastShop('bf-onigiri', '飯糰店', [120, 40], { dwellMin: 15, hours: hours('07:00', '10:30', ['sun']) }),
  friday: breakfastShop('bf-friday', '週五早餐店', [-140, 60], { hours: hours('07:00', '10:30', ['mon', 'tue', 'wed', 'thu', 'sat', 'sun']) }),
  saturday: breakfastShop('bf-saturday', '週六早餐店', [40, 150], { hours: hours('07:00', '10:30', ['mon', 'tue', 'wed', 'thu', 'fri', 'sun']) }),
  // 七家遠處早餐店：引擎不挑，早餐的換一家清單才有
  ...Object.fromEntries(FAR_XY.map((xy, i) => [`far${i + 1}`, breakfastShop(`bf-far-${i + 1}`, `遠處早餐店${NUMERALS[i]}`, xy, PASSED_OVER)])),
  // 能當早餐的咖啡廳，在咖啡廳一附近：引擎不挑，咖啡廳一的換一家清單有它
  brunch: cafe('cafe-brunch', '早午餐咖啡', [900, 300], { hours: hours('08:00', '18:00'), meals: { breakfast: '鬆餅與歐姆蛋，供應到 11:00' }, ...PASSED_OVER }),
  // 6/3（四）：往東；第一站咖啡廳一 10:45 就關
  cafe1: cafe('cafe-1', '咖啡廳一', [700, 0], { dwellMin: 60, hours: hours('09:00', '10:45') }),
  lunch1: lunchShop('lunch-1', '午餐店一', [900, 500]),
  garden: poi('garden', '庭園', [600, 700], { category: 'garden', dwellMin: 90, hours: hours('12:00', '18:00') }),
  vintage: vintage('vintage-1', '古著店', [450, 750], { dwellMin: 120, hours: hours('13:00', '20:00') }),
  dinner1: dinnerShop('dinner-1', '晚餐店一', [300, 600]),
  // 6/4（五）：往西；第一站書店 10:00 才開、11:30 就關
  bookstore: poi('bookstore', '書店', [-600, 200], { category: 'bookstore', dwellMin: 60, hours: hours('10:00', '11:30') }),
  lunch2: lunchShop('lunch-2', '午餐店二', [-750, 0]),
  record: poi('record', '唱片行', [-800, 250], { category: 'record', dwellMin: 75, hours: hours('11:00', '20:00') }),
  cafe2: cafe('cafe-2', '咖啡廳二', [-500, 450], { dwellMin: 75, hours: hours('12:00', '21:00') }),
  temple: poi('temple', '寺院', [-400, 300], { category: 'temple', dwellMin: 60, hours: hours('12:00', '17:00') }),
  dinner2: dinnerShop('dinner-2', '晚餐店二', [-300, 500]),
  // 6/5（六）：往北；第一站神社 10:00 才開、11:30 就關
  shrine: poi('shrine', '神社', [0, 900], { category: 'shrine', dwellMin: 60, hours: hours('10:00', '11:30') }),
  lunch3: lunchShop('lunch-3', '午餐店三', [200, 1000]),
  cafe3: cafe('cafe-3', '咖啡廳三', [-200, 1000], { dwellMin: 75, hours: hours('12:00', '21:00') }),
  museum: museum('museum-3', '博物館', [150, 850], { dwellMin: 120, hours: hours('13:00', '17:00') }),
  dinner3: dinnerShop('dinner-3', '晚餐店三', [100, 700]),
  // 6/6（日）：往西北；第一站溫泉 10:30 才開、12:30 就關（早上有空：沒去到的那家早餐排進來不會讓別的站變晚）
  onsen: poi('onsen', '溫泉', [-700, 500], { category: 'onsen', dwellMin: 90, hours: hours('10:30', '12:30') }),
  lunch4: lunchShop('lunch-4', '午餐店四', [-800, 300], { hours: hours('11:30', '14:30') }),
  cafe4: cafe('cafe-4', '咖啡廳四', [-600, 700], { dwellMin: 75, hours: hours('12:00', '21:00') }),
  street: street('street-4', '老街', [-500, 600], { dwellMin: 75, hours: hours('13:00', '20:00') }),
  dinner4: dinnerShop('dinner-4', '晚餐店四', [-400, 400]),
};

/** 七家遠處早餐店（照 一…七）。 */
export const FAR = NUMERALS.map((_, i) => P[`far${i + 1}`]);

export const WORLD = makeWorld({ id: CITY_ID, name: CITY_NAME, pois: Object.values(P), home: home(HOME_NAME) });

/** 四天各勾哪幾站（實際的先後與時刻是 App 排的；每天的早餐都不是勾的，是引擎挑的）。 */
export const PICKS = {
  [K1]: [P.cafe1, P.lunch1, P.garden, P.vintage, P.dinner1],
  [K2]: [P.bookstore, P.lunch2, P.record, P.cafe2, P.temple, P.dinner2],
  [K3]: [P.shrine, P.lunch3, P.cafe3, P.museum, P.dinner3],
  [K4]: [P.onsen, P.lunch4, P.cafe4, P.street, P.dinner4],
};

export const TRIP = tripOf(WORLD, {
  id: TRIP_ID, name: TRIP_NAME,
  days: [
    day(K1, PICKS[K1]),
    day(K2, PICKS[K2]),
    // 旅程第 3 天起 App 預設 11:00 才出門（那樣就沒有早餐）：這兩天標早起日、9:00 出門
    day(K3, PICKS[K3], { earlyDay: true, departHM: '09:00' }),
    day(K4, PICKS[K4], { earlyDay: true, departHM: '09:00' }),
  ],
});

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
