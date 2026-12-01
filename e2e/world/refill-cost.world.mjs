// e2e/plan-refill.spec.mjs 的第五個世界：清單上「選了：…」那一行照實講、顏色跟著後果走（主控 11-29 的裁決 D-2／B-1，推導）。資料全是編的；別支 spec 不要靠它。
// 每一天排成什麼樣、每一站的換一家清單：node e2e/world/_dump.mjs refill-cost（寫到 .e2e/dump/refill-cost.txt；清單上哪一行是黃字的顏色傾印會標出來）；下面是 11-29 當時的樣子，引擎改了以傾印為準。
//
// 三天的晚上都在北邊的美食街一帶，互相走得到（換一家清單列得到別天的店）：
//   8/5（四）晚餐甲 → 酒吧甲。8/6（五）居酒屋乙：吃的類、待到 20:00 以後——它是那天的晚餐，也是那天唯一的夜間站。8/7（六，睡飽的日子、沒勾午餐）晚餐丙 → 酒吧丙。
// 「那一站改成 X，那天會少夜間站」：8/5 晚餐甲的清單列得到居酒屋乙〔8/6（五）已排〕。挪過來之後 8/6 那一站補的是晚餐補——只當晚餐、20:00 前就吃完，那天多一句「今晚沒排夜間站」。
// 「那一站會空著，那天會少夜間站」：8/5 酒吧甲的清單列得到酒吧丙〔8/7（六）已排〕。這個世界沒有第三家酒吧，挪過來之後 8/7 那一站空著、那天多一句「今晚沒排夜間站」。
// 「會少晚餐」：8/5 晚餐甲的清單也列得到晚餐丙〔8/7（六）已排〕；晚餐補離 8/7 那一帶太遠（不順路），補不了。
// 「會少早餐」：住宿旁只有兩家早餐店（也供午餐），8/5、8/6 引擎各挑一家（8/7 11:00 才出門、不排早餐）。8/5 午餐甲的清單列得到 8/6 引擎排的那一家早餐：挪過來之後 8/6 沒有別家可挑——
//   那天多的是提示樣式的「今天沒排早餐」，不是黃字。
// 沒有代價的兩種：午餐乙〔8/6（五）已排〕（補得上午餐補）、書店丙〔8/7（六）已排〕（8/5 書店甲的清單；不是哪一餐，空著也不多出整天的黃字）。
//   同一份清單上的書店乙〔8/6（五）已排〕不一樣：它不是夜間站，但把它從 8/6 拿走之後後面各站提早一個小時，居酒屋乙 20:00 前就吃完——那天照樣少夜間站
//   （「那一站會空著，那天會少夜間站」；清單那一行看的是試排出來那天真的多了哪幾句，不是照被挪走那一站的店型猜）。8/5 的公園甲清單上的公園乙同理。
// 只有站上多黃字的一種（復原列的「；8/5（四） 多 N 句提醒」）：8/6 書店乙的清單列得到書店甲〔8/5（四）已排〕。8/5 沒有別家書店可補，那一站空著——
//   午餐甲接著咖啡甲、兩個坐下來的站連在一起，站卡上多一句黃字；整天的提醒沒有多（酒吧甲還在）。
// 8/7 沒勾午餐：那天日期下面一直有一句黃字「今天沒排午餐」——測試拿它當「黃字是什麼顏色」的對照。
import { poi, store, cafe, food, bar, hours, home, day, want, makeWorld, tripOf, packSpec } from './_kit.mjs';

// === 需修改 ===
/** 三天的日期：週四、週五、週六。 */
export const D1 = '2027-08-05'; export const D2 = '2027-08-06'; export const D3 = '2027-08-07';
/** 打包時間（寫死）。 */
export const PACKED_AT = '2027-07-20T12:00:00.000Z';
export const TRIP_ID = 'e2e-refill-cost';
export const TRIP_NAME = '補站代價三日';
export const CITY_NAME = '代價鎮';
export const HOME_NAME = '代價旅館';
// === 需修改（以上）===

const lunchShop = (id, name, xy, over = {}) => food(id, name, xy, { hours: hours('11:00', '14:30'), meals: { lunch: true }, ...over });
const dinnerShop = (id, name, xy, over = {}) => food(id, name, xy, { hours: hours('17:00', '22:00'), dwellMin: 90, meals: { dinner: true }, ...over });
const garden = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'garden', dwellMin: 90, hours: hours('09:00', '19:00'), ...over });
const bookstore = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'bookstore', dwellMin: 90, hours: hours('10:00', '20:00'), ...over });
const afternoonCafe = (id, name, xy, over = {}) => cafe(id, name, xy, { dwellMin: 90, hours: hours('12:00', '21:00'), ...over });
/** 住宿旁的早餐店：早上到中午都開，也能當午餐。 */
const morningShop = (id, name, xy) => food(id, name, xy, { dwellMin: 30, hours: hours('07:00', '14:00'), meals: { breakfast: `${name}的早餐`, lunch: true } });

/** 每一家店（P.<鍵>.name_zh 是畫面上的店名）。座標：住宿在原點，[往東幾公尺, 往北幾公尺]。 */
export const P = {
  bf1: morningShop('bf-1', '早餐一', [100, 50]),
  bf2: morningShop('bf-2', '早餐二', [-120, 80]),
  // 8/5（四）：西北一圈，晚上到美食街
  storeA: store('store-a', '選物店甲', [-100, 250], { dwellMin: 120, hours: hours('09:00', '20:00') }),
  lunchA: lunchShop('lunch-a', '午餐甲', [0, 420]),
  bookA: bookstore('book-a', '書店甲', [80, 520]),
  cafeA: afternoonCafe('cafe-a', '咖啡甲', [150, 600]),
  parkA: garden('park-a', '公園甲', [200, 700]),
  dinnerA: dinnerShop('dinner-a', '晚餐甲', [400, 700]),
  barA: bar('bar-a', '酒吧甲', [420, 780]),
  // 8/6（五）：東北一圈。居酒屋乙是吃的類、17:00 開到半夜、一坐就是快三小時：那天的晚餐，也待進夜間時段
  shrineB: poi('shrine-b', '神社乙', [300, 250], { category: 'shrine', dwellMin: 90, hours: hours('09:00', '17:00') }),
  bookB: bookstore('book-b', '書店乙', [200, 450], { dwellMin: 60 }),
  lunchB: lunchShop('lunch-b', '午餐乙', [350, 480]),
  storeB: store('store-b', '選物店乙', [520, 520], { dwellMin: 90, hours: hours('11:00', '20:00') }),
  cafeB: afternoonCafe('cafe-b', '咖啡乙', [600, 640], { dwellMin: 75 }),
  parkB: garden('park-b', '公園乙', [440, 700], { dwellMin: 75 }),
  izakayaB: food('izakaya-b', '居酒屋乙', [500, 760], { hours: hours('17:00', '24:00'), dwellMin: 170, meals: { dinner: true } }),
  // 哪一天都沒排的兩家：晚餐補在居酒屋乙旁邊（只當晚餐、待 90 分）；午餐補在午餐乙旁邊
  dinnerSpare: dinnerShop('dinner-spare', '晚餐補', [600, 720]),
  lunchSpare: lunchShop('lunch-spare', '午餐補', [380, 440]),
  // 8/7（六，11:00 出門、沒勾午餐）：西邊一圈，晚上回到美食街西側
  streetC: poi('street-c', '街區丙', [-550, 350], { category: 'street', dwellMin: 60 }),
  vintageC: poi('vintage-c', '古著丙', [-500, 500], { category: 'vintage', dwellMin: 120, hours: hours('11:00', '20:00') }),
  gardenC: garden('garden-c', '庭園丙', [-350, 600]),
  bookC: bookstore('book-c', '書店丙', [-200, 650]),
  dinnerC: dinnerShop('dinner-c', '晚餐丙', [0, 720]),
  barC: bar('bar-c', '酒吧丙', [50, 800]),
};

export const WORLD = makeWorld({ id: 'e2e-refill-cost-town', name: CITY_NAME, pois: Object.values(P), home: home(HOME_NAME) });

/** 三天各勾哪幾站（照這個先後寫進旅程檔；實際的先後與時刻是 App 排的）。 */
export const PICKS = {
  [D1]: [P.storeA, P.lunchA, P.bookA, P.cafeA, P.parkA, P.dinnerA, P.barA],
  [D2]: [P.shrineB, P.bookB, P.lunchB, P.storeB, P.cafeB, P.parkB, P.izakayaB],
  [D3]: [P.streetC, P.vintageC, P.gardenC, P.bookC, P.dinnerC, P.barC],
};

export const TRIP = tripOf(WORLD, {
  id: TRIP_ID, name: TRIP_NAME,
  days: [
    day(D1, PICKS[D1].map((p) => want(p))),
    day(D2, PICKS[D2].map((p) => want(p))),
    // 旅程第 3 天起 App 預設 11:00 才出門：睡飽的日子
    day(D3, PICKS[D3].map((p) => want(p))),
  ],
});

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
