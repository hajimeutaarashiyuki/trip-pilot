// 候選頁（e2e/pool.spec.mjs）自己的世界：候選頁照店型折起來、展開之後排進行程的排最前面（原話 #214），基本世界做不出來的五種情境放在這裡。資料全是編的。
//   1. 打包檔裡店的先後故意跟行程反過來（吃的那一組：先寫後面的日子、同一天先寫晚餐再寫午餐）——候選頁要照日期、照那天行程的先後排，不能照打包檔。
//      基本世界的店是照日子寫的，打包檔的先後本來就跟日期一樣，排錯了也看不出來。
//   2. 同一家店勾在兩天（常去咖啡：7/8 與 7/10）：那一列兩天都要寫、先後照最早那一天——打包檔裡它寫在只排 7/9 的週五咖啡後面。
//   3. 有一種店型一家都沒勾（唱片行）：收合的那一列只寫店型與幾家，沒有「已排 N」。挖寶型（curated: false），引擎不會自己排它。
//   4. 住宿旁的巷口早餐沒人勾：引擎挑它當早餐的日子它也不算他排的（不進「已排 N」、先後留在沒排的那一邊）。
//   5. 兩家店名很長的店（美術館那一家 17 個字、常去咖啡那一家 14 個字；LONG_NAMES）：手機的寬度（390）店名跟狀態同一行放不下——狀態要整段換到下一行，不能從中間斷開。
//      字數是算過的：太短，狀態跟店名擠得進同一行；太長，店名自己就佔滿一行、沒修之前狀態也剛好整段在下一行（看不出有沒有修）。要改名字先看 LONG_NAMES 那一段的說明。
// 每一天排成什麼樣：node e2e/world/_dump.mjs pool（寫到 .e2e/dump/pool.txt）。測試裡的先後與「已排」是從規劃頁現在排出來的樣子對的，不寫死在測試裡。
import { poi, street, museum, store, cafe, food, breakfastShop, hours, home, day, want, makeWorld, tripOf, packSpec } from './_kit.mjs';

// === 需修改 ===
/** 三天的日期：週四、週五、週六。 */
export const D1 = '2027-07-08'; export const D2 = '2027-07-09'; export const D3 = '2027-07-10';
/** 打包時間（寫死）。 */
export const PACKED_AT = '2027-06-20T12:00:00.000Z';
export const TRIP_ID = 'e2e-pool';
export const TRIP_NAME = '候選三日';
export const CITY_NAME = '候選鎮';
export const HOME_NAME = '候選旅館';
/**
 * 店名很長的兩家（情境 5）。候選頁一列的內容寬 358px（390 減左右各 16）、店名每個字 17px、狀態的字 14px、店名與狀態中間一個全形空白：
 *   gallery 17 個字（289px）：後面接「已排 7/8（四）」（約 102px）同一行放不下，店名自己放得下一行。字數要在 15–19 之間。
 *   cafeTwice 14 個字（238px）：後面接排兩天的「已排 7/8（四）、7/10（六）」（約 186px）放不下。字數要在 10–19 之間。
 */
export const LONG_NAMES = { gallery: '候選鎮立近現代美術館暨雕刻庭園分館', cafeTwice: '每次來都會去坐一下的常去咖啡' };
// === 需修改（以上）===

const lunchShop = (id, name, xy) => food(id, name, xy, { hours: hours('11:00', '14:30'), meals: { lunch: true } });
const dinnerShop = (id, name, xy) => food(id, name, xy, { hours: hours('17:00', '22:00'), dwellMin: 90, meals: { dinner: true } });

/** 每一家店（P.<鍵>.name_zh 是畫面上的店名）。這裡的先後就是打包檔裡的先後——吃的那一組故意倒著寫。座標：住宿在原點，[往東幾公尺, 往北幾公尺]。 */
export const P = {
  // 吃的（7 家）：沒人勾的早餐店、7/10 的午餐、7/9 的晚餐與午餐、7/8 的晚餐與午餐、沒人勾的一家
  bfNear: breakfastShop('bf-near', '巷口早餐', [100, 50]),
  lunch3: lunchShop('lunch-3', '午餐店三', [100, -300]),
  dinner2: dinnerShop('dinner-2', '晚餐店二', [-200, 300]),
  lunch2: lunchShop('lunch-2', '午餐店二', [-300, 100]),
  dinner1: dinnerShop('dinner-1', '晚餐店一', [200, 300]),
  lunch1: lunchShop('lunch-1', '午餐店一', [300, 100]),
  dinnerSpare: dinnerShop('dinner-spare', '備用晚餐店', [-100, -350]),
  // 咖啡廳（2 家）：只排 7/9 的寫在前面，7/8 與 7/10 都勾的寫在後面（店名很長的那一家；檔首與測試的說明裡叫它「常去咖啡」）
  cafeLate: cafe('cafe-late', '週五咖啡', [-350, 250], { dwellMin: 60 }),
  cafeTwice: cafe('cafe-twice', LONG_NAMES.cafeTwice, [350, 250], { dwellMin: 60 }),
  // 唱片行（1 家）：沒人勾
  record: poi('record-dig', '舊唱片行', [0, 450], { category: 'record', dwellMin: 60, hours: hours('11:00', '20:00'), curated: false }),
  // 每天的主行程（第一天的美術館是店名很長的另一家）
  gallery: museum('gallery', LONG_NAMES.gallery, [450, 0], { dwellMin: 90 }),
  oldStreet: street('old-street', '老街', [-450, 0], { dwellMin: 60 }),
  park: poi('park', '公園', [250, -350], { category: 'garden', dwellMin: 60, hours: hours('09:00', '19:00') }),
  // 一般的店（沒人勾）
  shop: store('shop', '雜貨店', [0, -150]),
};

export const WORLD = makeWorld({ id: 'e2e-pool-town', name: CITY_NAME, pois: Object.values(P), home: home(HOME_NAME) });

/** 三天各勾哪幾站（實際的先後與時刻是 App 排的）。常去咖啡勾在第一天與第三天。 */
export const PICKS = {
  [D1]: [P.gallery, P.dinner1, P.lunch1, P.cafeTwice],
  [D2]: [P.oldStreet, P.dinner2, P.lunch2, P.cafeLate],
  [D3]: [P.park, P.lunch3, P.cafeTwice],
};
/** 每天的主行程。 */
export const ANCHORS = { [D1]: P.gallery, [D2]: P.oldStreet, [D3]: P.park };

export const TRIP = tripOf(WORLD, {
  id: TRIP_ID, name: TRIP_NAME,
  days: [D1, D2, D3].map((date) => day(date, PICKS[date].map((p) => want(p)), { anchor: ANCHORS[date] })),
});

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
