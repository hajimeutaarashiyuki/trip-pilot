// e2e/plan-refill.spec.mjs 自己的世界：換一家把別天已排的店挪過來之後，它原本那天空出來的位置由引擎補一家（原話 #206「這很嚴重要先修」），
// 與換掉過的店在換一家清單上一定列得到（原話 #208「換掉的店 不會自動捕進來 但換一家的選項還是要有這間店」）。資料全是編的；別支 spec 不要靠它。
// 每一天排成什麼樣、每一站的換一家清單：node e2e/world/_dump.mjs refill（寫到 .e2e/dump/refill.txt）。下面寫的是 11-29 當時引擎排出來的樣子，引擎或規則改了以傾印為準。
//
// 沒有任何一家能當早餐的店：引擎不會替哪一天挑早餐，也就不會在重排時順手存檔——「重新整理還在不在」在這個世界驗得到（三天有提示「今天沒排早餐」）。
// 每天勾的站把下午排滿（到晚餐開門前等不到 30 分）：引擎沒有空檔可填，只有 6/12 早上那一段是故意留的。
//
// 晚餐（美食街在北邊，6/10、6/11 的晚餐都是當天最後一站，所以清單上的「多繞幾分」就是從前一站——那天的公園——走過去幾分）：
//   從公園甲（6/10）走：晚餐戊 1 分、晚餐己 2 分、晚餐庚 3 分、晚餐甲 4 分、晚餐辛 5 分、晚餐乙 5 分、晚餐丁 10 分（晚餐丙 11 分，不順路、不列）。
//   從公園乙（6/11）走：晚餐甲 1 分、晚餐乙 2 分、晚餐戊 4 分、晚餐辛 5 分、晚餐己 6 分、晚餐庚 7 分（晚餐丁 11 分，不列）。
//   6/10 晚餐甲的清單＝還沒排的四家（戊、己、庚、辛，多繞各不相同）＋別天已排的兩家（乙〔6/11〕、丁〔6/12〕），剛好六家。
//   把 6/11 的晚餐乙挪到 6/10：6/11 那一站的清單上最近的是晚餐甲（剛被換掉的，不拿），補的是晚餐戊；先把晚餐甲換成晚餐戊再挪，補的是晚餐辛（甲、戊都換掉過，不拿）。
//   6/12 的晚餐丁在南邊，它與它前面那兩站離美食街上沒排的每一家都走超過 10 分：把它挪走，那天少晚餐、補不了。
// 書店：只有書店甲（6/10）與書店乙（6/11）兩家——把書店乙挪到 6/10，6/11 那一站空著（不是哪一餐，沒有同類的店可補）。
// 咖啡廳與引擎排的站：6/12（早起日）早市 10:30 關、午餐丁 11:30 才開，中間那一段引擎填了咖啡補一；
//   6/10 咖啡甲的清單列得到它（帶「6/12（六）已排」），挪過來之後 6/12 那一段補的是咖啡補二，記成引擎排的站。
// 酒吧（6/13 最後一站）：酒吧丙離晚餐丙走 12 分；沒排的酒吧八家，離晚餐丙走 1–8 分各一家。把酒吧丙換成酒吧一之後，酒吧一的清單＝換掉過的酒吧丙＋最近的六家（二到七），酒吧八排不上。
//   酒吧丙多繞 12 分（超過順路的上限 10 分）還是列得到：它原本就排在這個位置，換得回去。
// 換回來的另一種：晚餐庚 16:30 就開門（別家 17:00）。6/10 的晚餐甲換成晚餐庚，那一站提早到 16:49——那一刻別家都還沒開、清單上不列；晚餐甲原本就排在這裡，照列，選了回到 17:00。
import { poi, street, store, cafe, food, bar, hours, home, day, want, makeWorld, tripOf, packSpec } from './_kit.mjs';

// === 需修改 ===
/** 四天的日期：週四、週五、週六、週日。 */
export const D1 = '2027-06-10'; export const D2 = '2027-06-11'; export const D3 = '2027-06-12'; export const D4 = '2027-06-13';
/** 打包時間（寫死）。 */
export const PACKED_AT = '2027-05-20T12:00:00.000Z';
export const TRIP_ID = 'e2e-refill';
export const TRIP_NAME = '補站四日';
export const CITY_NAME = '補站鎮';
export const HOME_NAME = '補站旅館';
// === 需修改（以上）===

const LUNCH = hours('11:00', '14:30');
const DINNER = hours('17:00', '22:00');
const lunchShop = (id, name, xy, over = {}) => food(id, name, xy, { hours: LUNCH, meals: { lunch: true }, ...over });
const dinnerShop = (id, name, xy, over = {}) => food(id, name, xy, { hours: DINNER, dwellMin: 90, meals: { dinner: true }, ...over });
const garden = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'garden', dwellMin: 90, hours: hours('09:00', '19:00'), ...over });
const bookstore = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'bookstore', dwellMin: 90, hours: hours('10:00', '20:00'), ...over });
/** 晚餐丙在哪（6/13 的酒吧都排在它西邊一直線上：第 k 家離它 61.5k − 30 公尺，剛好走 k 分）。 */
const DINNER_C = [-450, 600];
const barAt = (id, name, k, over = {}) => bar(id, name, [DINNER_C[0] - (61.5 * k - 30), DINNER_C[1]], over);

/** 每一家店（P.<鍵>.name_zh 是畫面上的店名）。座標：住宿在原點，[往東幾公尺, 往北幾公尺]。 */
export const P = {
  // 6/10（四）：西北一圈，最後到美食街西口的公園甲
  storeA: store('store-a', '選物店甲', [-100, 250], { dwellMin: 120, hours: hours('09:00', '20:00') }),
  lunchA: lunchShop('lunch-a', '午餐甲', [0, 420]),
  bookA: bookstore('book-a', '書店甲', [80, 520]),
  cafeA: cafe('cafe-a', '咖啡甲', [150, 600], { dwellMin: 90, hours: hours('12:00', '21:00') }),
  parkA: garden('park-a', '公園甲', [200, 700]),
  dinnerA: dinnerShop('dinner-a', '晚餐甲', [400, 700]),
  // 6/11（五）：東北一圈，最後到美食街東口的公園乙
  shrineB: poi('shrine-b', '神社乙', [300, 250], { category: 'shrine', dwellMin: 90, hours: hours('09:00', '17:00') }),
  bookB: bookstore('book-b', '書店乙', [200, 450], { dwellMin: 60 }),
  lunchB: lunchShop('lunch-b', '午餐乙', [350, 480]),
  recordB: poi('record-b', '唱片行乙', [520, 520], { category: 'record', dwellMin: 90, hours: hours('11:00', '20:00') }),
  cafeB: cafe('cafe-b', '咖啡乙', [600, 640], { dwellMin: 75, hours: hours('12:00', '21:00') }),
  parkB: garden('park-b', '公園乙', [440, 700], { dwellMin: 75 }),
  dinnerB: dinnerShop('dinner-b', '晚餐乙', [500, 760]),
  // 美食街上沒排的四家（離兩個公園各不相同）
  dinnerE: dinnerShop('dinner-e', '晚餐戊', [240, 700]),
  dinnerF: dinnerShop('dinner-f', '晚餐己', [105, 700]),
  dinnerG: dinnerShop('dinner-g', '晚餐庚', [60, 700], { hours: hours('16:30', '22:00') }),   // 比別家早半小時開門：換成它那一站會提早，17:00 才開的店就不算「那個時段有開」
  dinnerH: dinnerShop('dinner-h', '晚餐辛', [320, 950]),
  // 6/12（六，早起日 9:00 出門）：早市 10:30 關、午餐丁 11:30 才開（中間那一段引擎會填一家咖啡廳），下午的兩站 12:00 才開；
  // 晚餐丁與它前面那兩站都在南邊，離美食街上沒排的每一家都走超過 10 分——晚餐丁的清單上沒有還沒排的店
  marketD: poi('market-d', '早市丁', [-50, 560], { category: 'market', dwellMin: 60, hours: hours('08:00', '10:30') }),
  // 這兩家的店名帶括號裡的註記（11-29 裁決 D-7）：清單上「選了：…」那一行、復原列、卡上那一句點名用的是短店名（括號裡的拿掉），站卡標題與清單上那一列的店名照舊是全名
  cafeFill1: cafe('cafe-fill-1', '咖啡補一（轉角那一間）', [-20, 480], { dwellMin: 60 }),
  cafeFill2: cafe('cafe-fill-2', '咖啡補二（巷子裡）', [10, 400], { dwellMin: 60 }),
  lunchD: lunchShop('lunch-d', '午餐丁', [50, 330], { hours: hours('11:30', '14:30') }),
  vintageD: poi('vintage-d', '古著丁', [140, 40], { category: 'vintage', dwellMin: 150, hours: hours('12:00', '20:00') }),
  cafeD: cafe('cafe-d', '咖啡丁', [220, -40], { dwellMin: 105, hours: hours('12:00', '21:00') }),
  dinnerD: dinnerShop('dinner-d', '晚餐丁', [200, 90]),
  // 6/13（日，11:00 出門）：西邊一圈，晚餐丙之後是酒吧丙（離晚餐丙走 12 分：照換一家清單的算法它「不順路」——多繞的上限是 10 分）
  lunchC: lunchShop('lunch-c', '午餐丙', [-600, 300]),
  streetC: street('street-c', '街區丙', [-720, 380], { dwellMin: 60 }),
  vintageC: poi('vintage-c', '古著丙', [-700, 520], { category: 'vintage', dwellMin: 120, hours: hours('11:00', '20:00') }),
  gardenC: garden('garden-c', '庭園丙', [-550, 560]),
  dinnerC: dinnerShop('dinner-c', '晚餐丙', DINNER_C),
  barC: barAt('bar-c', '酒吧丙', 12),
  // 沒排的八家酒吧：離晚餐丙走 1–8 分各一家
  bar1: barAt('bar-1', '酒吧一', 1), bar2: barAt('bar-2', '酒吧二', 2), bar3: barAt('bar-3', '酒吧三', 3), bar4: barAt('bar-4', '酒吧四', 4),
  bar5: barAt('bar-5', '酒吧五', 5), bar6: barAt('bar-6', '酒吧六', 6), bar7: barAt('bar-7', '酒吧七', 7), bar8: barAt('bar-8', '酒吧八', 8),
};

export const WORLD = makeWorld({ id: 'e2e-refill-town', name: CITY_NAME, pois: Object.values(P), home: home(HOME_NAME) });

/** 四天各勾哪幾站（照這個先後寫進旅程檔；實際的先後與時刻是 App 排的）。 */
export const PICKS = {
  [D1]: [P.storeA, P.lunchA, P.bookA, P.cafeA, P.parkA, P.dinnerA],
  [D2]: [P.shrineB, P.bookB, P.lunchB, P.recordB, P.cafeB, P.parkB, P.dinnerB],
  [D3]: [P.marketD, P.lunchD, P.vintageD, P.cafeD, P.dinnerD],
  [D4]: [P.lunchC, P.streetC, P.vintageC, P.gardenC, P.dinnerC, P.barC],
};

export const TRIP = tripOf(WORLD, {
  id: TRIP_ID, name: TRIP_NAME,
  days: [
    day(D1, PICKS[D1].map((p) => want(p))),
    day(D2, PICKS[D2].map((p) => want(p))),
    // 旅程第 3 天起 App 預設 11:00 才出門：這一天要 9:00 出門得標早起日
    day(D3, PICKS[D3].map((p) => want(p)), { earlyDay: true, departHM: '09:00' }),
    day(D4, PICKS[D4].map((p) => want(p))),
  ],
});

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
