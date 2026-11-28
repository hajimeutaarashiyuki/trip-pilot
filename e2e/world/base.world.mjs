// 基本世界：一個假的小鎮、四天的旅程。各支 spec 預設收這一包（helpers.mjs 的 loadPack(page) 不給名字就是它）。
// 每一樣東西是什麼、哪一天排成什麼樣，跑 node e2e/world/_dump.mjs base 看（寫到 .e2e/dump/base.txt）。
// 座標：住宿在原點，[往東幾公尺, 往北幾公尺]；走路分鐘＝直線 ×1.3 ÷80 進位（_kit.mjs walkMinOf）。資料全是編的。
// 四天各自放了什麼（11-29 當時 App 排出來的樣子；引擎改了以傾印為準）：
//   3/11（四）9:00 出門：引擎挑的早餐＋勾的七站（主行程博物館）＋一家引擎排進來的順路站。「博物館 → 午餐店甲」那一段路旁有小店（升級排得下）與大店（排不下、跳選項，「這站不去」7 個）；
//             晚餐店甲的換一家清單同時有沒排的店（晚餐店戊、帶「可以當晚餐」說明的居酒屋）與別天已排的店（晚餐店乙）；博物館的換一家清單是空的；晚餐後那一段路旁是兩家能當晚餐的店。
//   3/12（五）9:00 出門：勾滿八站、沒有主行程。「咖啡廳乙 → 寺院」那一段路旁的大倉庫一升級就跳選項（「這站不去」8 個）；咖啡廳丙卡上有「或 晨間喫茶」。
//   3/13（六）睡飽的日子（11:00 出門、不排早餐）：兩家帶品項的店（豆子店：咖啡豆；藥妝甲：香水）。
//   3/14（日）早起日標 9:00 出門：朝市是他勾的站、自己落在早餐時段（同一處另有一筆朝市食堂）；藥妝乙是香水的第二家店；勾了三家咖啡廳只排得進兩家（咖啡廳辛在「今天排不進」，咖啡廳庚卡上有「或 咖啡廳辛」）。
import { poi, street, museum, store, vintage, cafe, food, breakfastShop, bar, drugstore, hours, home, day, want, makeWorld, tripOf, packSpec } from './_kit.mjs';

// === 需修改 ===
/** 四天的日期：週四、週五、週六、週日。 */
export const D1 = '2027-03-11'; export const D2 = '2027-03-12'; export const D3 = '2027-03-13'; export const D4 = '2027-03-14';
/** 打包時間（寫死）：畫面上是「2027/03/01 20:00」（測試的時區是 Asia/Taipei）。 */
export const PACKED_AT = '2027-03-01T12:00:00.000Z';
export const TRIP_ID = 'e2e-base';
export const TRIP_NAME = '小鎮四日';
export const CITY_NAME = '小鎮';
export const HOME_NAME = '假日旅館';
// === 需修改（以上）===

const LUNCH = hours('11:00', '14:30');
const DINNER = hours('17:00', '22:00');
const lunchShop = (id, name, xy, over = {}) => food(id, name, xy, { hours: LUNCH, meals: { lunch: true }, ...over });
const dinnerShop = (id, name, xy, over = {}) => food(id, name, xy, { hours: DINNER, dwellMin: 90, meals: { dinner: true }, ...over });
/** 挖寶型的店：引擎不會自己排、換一家與「或 B」也不列，只出現在走廊清單——拿來按「升級成站」。 */
const digShop = (id, name, xy, over = {}) => store(id, name, xy, { curated: false, ...over });

/** 每一家店（P.<鍵>.name_zh 是畫面上的店名）。 */
export const P = {
  // 住宿旁的早餐（走路 12 分內的四家，引擎替他挑的就是這幾家）與一家遠的（走 17 分：引擎不挑，早餐的「換一家」清單才有）
  bfA: breakfastShop('bf-a', '早餐店甲', [130, 60]),
  bfB: breakfastShop('bf-b', '早餐店乙', [-180, 90]),
  bfC: breakfastShop('bf-c', '早餐店丙', [60, -260]),
  bfCafe: cafe('bf-cafe', '晨間喫茶', [-240, -150], { hours: hours('07:00', '18:00'), meals: { breakfast: '厚片吐司套餐，供應到 11:00' } }),
  bfFar: breakfastShop('bf-far', '遠處早餐店', [-900, 500]),
  // 第一天：往東一圈
  museum: museum('museum', '博物館', [600, 0], { dwellMin: 120 }),
  small: digShop('dig-small', '小店', [720, 40], { dwellMin: 20 }),
  big: digShop('dig-big', '大店', [820, -40], { dwellMin: 180 }),
  lunchA: lunchShop('lunch-a', '午餐店甲', [950, 0]),
  onway: store('store-onway', '順路小店', [950, 170]),
  vintageA: vintage('vintage-a', '古著店甲', [950, 340], { dwellMin: 90 }),
  cafeA: cafe('cafe-a', '咖啡廳甲', [750, 480], { dwellMin: 90, hours: hours('12:00', '21:00') }),
  garden: poi('garden', '庭園', [500, 520], { category: 'garden', dwellMin: 75, hours: hours('09:00', '19:00') }),
  barA: bar('bar-a', '酒吧甲', [120, 620]),
  // 美食街（第一、二天的晚餐在這一帶，另有兩家沒排的：晚餐店戊、能當晚餐的居酒屋）
  dinnerA: dinnerShop('dinner-a', '晚餐店甲', [350, 700]),
  dinnerB: dinnerShop('dinner-b', '晚餐店乙', [250, 790]),
  dinnerE: dinnerShop('dinner-e', '晚餐店戊', [300, 750]),
  izakaya: bar('izakaya', '居酒屋', [220, 700], { hours: hours('17:00', '24:00'), meals: { dinner: '串燒與釜飯，吃得飽' }, guide: { intro: '居酒屋的導讀' } }),
  // 第二天：往西一圈，勾滿八站（再插一站一定排不下）
  temple: poi('temple', '寺院', [-400, 0], { category: 'temple', dwellMin: 60, hours: hours('09:00', '17:00') }),
  bigB: digShop('dig-big-b', '大倉庫', [-520, 60], { dwellMin: 150 }),
  cafeB: cafe('cafe-b', '咖啡廳乙', [-650, 100], { dwellMin: 75 }),
  lunchB: lunchShop('lunch-b', '午餐店乙', [-800, 0]),
  record: poi('record', '唱片行', [-800, 280], { category: 'record', dwellMin: 75, hours: hours('11:00', '20:00') }),
  bookstore: poi('bookstore', '書店', [-650, 480], { category: 'bookstore', dwellMin: 60, hours: hours('10:00', '20:00') }),
  cafeC: cafe('cafe-c', '咖啡廳丙', [-350, 600], { dwellMin: 75, hours: hours('12:00', '21:00') }),
  barB: bar('bar-b', '酒吧乙', [60, 720]),
  // 第三天（睡飽的日子）：往東南一圈，兩家帶品項的店
  drugA: drugstore('drug-a', '藥妝甲', [0, -280], { item: '香水' }),
  lunchC: lunchShop('lunch-c', '午餐店丙', [150, -450]),
  bean: store('bean', '豆子店', [330, -560], { item: '咖啡豆' }),
  streetC: street('street-c', '街區丙', [560, -640], { dwellMin: 60 }),
  shrine: poi('shrine', '神社', [700, -450], { category: 'shrine', dwellMin: 60, hours: hours('09:00', '17:00') }),
  cafeE: cafe('cafe-e', '咖啡廳戊', [500, -330], { dwellMin: 75 }),
  dinnerC: dinnerShop('dinner-c', '晚餐店丙', [300, -200]),
  // 第四天：往西南，朝市（同一處寫成兩筆）、同一種品項的第二家店
  market: poi('market', '朝市', [-280, -480], { category: 'market', dwellMin: 60, hours: hours('06:30', '10:30'), meals: { breakfast: '市場裡的海鮮丼與玉子燒' } }),
  marketDiner: breakfastShop('market-diner', '朝市食堂', [-280, -480], { hours: hours('06:30', '10:30'), samePlace: 'market' }),
  drugB: drugstore('drug-b', '藥妝乙', [-460, -300], { item: '香水' }),
  lunchD: lunchShop('lunch-d', '午餐店丁', [-560, -480]),
  onsen: poi('onsen', '溫泉', [-250, -750], { category: 'onsen', dwellMin: 120, hours: hours('10:00', '22:00') }),
  cafeF: cafe('cafe-f', '咖啡廳己', [-460, -680], { dwellMin: 90, hours: hours('10:00', '21:00') }),
  cafeG: cafe('cafe-g', '咖啡廳庚', [-620, -640], { dwellMin: 60, hours: hours('11:00', '21:00') }),
  cafeH: cafe('cafe-h', '咖啡廳辛', [-380, -600], { dwellMin: 60, hours: hours('11:00', '21:00') }),
  dinnerD: dinnerShop('dinner-d', '晚餐店丁', [-150, -300]),
};

export const WORLD = makeWorld({ id: 'e2e-town', name: CITY_NAME, pois: Object.values(P), home: home(HOME_NAME) });

/** 四天各勾哪幾站（照這個先後寫進旅程檔；實際的先後與時刻是 App 排的）。 */
export const PICKS = {
  [D1]: [P.museum, P.lunchA, P.vintageA, P.cafeA, P.garden, P.dinnerA, P.barA],
  [D2]: [P.temple, P.cafeB, P.lunchB, P.record, P.bookstore, P.cafeC, P.dinnerB, P.barB],
  [D3]: [P.drugA, P.lunchC, P.bean, P.streetC, P.shrine, P.cafeE, P.dinnerC],
  [D4]: [P.market, P.drugB, P.lunchD, P.cafeF, P.cafeG, P.cafeH, P.onsen, P.dinnerD],
};

/** 每天的主行程（第二天故意沒有：畫面寫「主行程：還沒選」）。主行程那一站沒有「不去了」，升級排不下時也不會出現在「這站不去」裡。 */
export const ANCHORS = { [D1]: P.museum, [D3]: P.streetC, [D4]: P.onsen };

/** 四天的旅程檔寫法（picks 可以換一份：base-newer 用它做「在桌機改過」的版本）。 */
export function daysOf(picks = PICKS) {
  const anchor = (date) => (ANCHORS[date] && picks[date].some((p) => p.id === ANCHORS[date].id) ? { anchor: ANCHORS[date] } : {});
  return [
    day(D1, picks[D1].map((p) => want(p)), anchor(D1)),
    day(D2, picks[D2].map((p) => want(p)), anchor(D2)),
    // 旅程第 3 天起 App 預設 11:00 才出門：這一天就是睡飽的日子
    day(D3, picks[D3].map((p) => want(p)), anchor(D3)),
    // 第 4 天要 9:00 出門得標早起日（旅程檔的寫法；早起日下午最多一個不是坐下來的站）
    day(D4, picks[D4].map((p) => want(p)), { ...anchor(D4), earlyDay: true, departHM: '09:00' }),
  ];
}

export const TRIP = tripOf(WORLD, { id: TRIP_ID, name: TRIP_NAME, days: daysOf() });

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
