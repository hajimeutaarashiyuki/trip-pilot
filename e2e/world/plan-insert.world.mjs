// e2e/plan-insert*.spec.mjs 自己的世界：基本世界做不出來的五種情境放在這裡（別支 spec 不要靠它——它跟著那兩支的需要改）。資料全是編的。
// 例外一條：e2e/plan-edit.spec.mjs 的「還原成打包版之後重新整理還是打包那一版」也收這一包——它要的是下面寫的那個性質：沒放早餐店、也沒放引擎會自己排進來的店
// （所以引擎不會在重排時順手存檔），用到 5/6 的花園與 5/7 排不進的巷口咖啡；改這個世界時那一條要一起跑。
// 每一天排成什麼樣、每一家路旁的店按「升級成站」會怎樣：node e2e/world/_dump.mjs plan-insert（寫到 .e2e/dump/plan-insert.txt）。
// 下面是 11-29、app 提交 4a0b82f 當時引擎排出來的樣子（引擎或規則改了以傾印為準）：
//   5/6（四）西北一圈，只勾四站、下午空著：老街 → 麵店 → 花園 → 北岸食堂。別天順延過來的咖啡廳排得進這一天。
//   5/7（五）西南一圈，勾了三家咖啡廳（一天最多兩家）：河畔咖啡 → 飯館 → 古寺 → 南岸食堂 → 轉角咖啡；巷口咖啡在「今天排不進」（有「排到別天」），
//             轉角咖啡的卡上有「或 巷口咖啡　今天只塞得下一家」。兩種順延都落在 5/6（5/8、5/9 是購物日，順延不排進購物日）。
//   5/8（六）東邊一圈（旅程第 3 天：11:00 出門、不排早餐）：上午市集 → 定食屋 → 神社 → 河濱公園 → 東岸食堂。
//             出門那一段走 12 分、路旁四家店：那一段的鍵是整行的提示「這段走 12 分，經過 巷口雜貨、雜貨一號 等 4 家，可升級」，四家升級都排得下（排成第一站）；
//             插了一家之後再插第二家就排不下（上午市集 13:00 關、神社 15:00 關），跳選項。
//             「定食屋 → 神社」路旁的舊書攤一升級就排不下（神社 15:00 關、差 22 分），而且選一項就排得下：舊書攤少待、神社少待、不去神社。
//   5/9（日）東南：燈塔展示室（主行程，12:00 關）→ 港口食堂。出門那一段走 11 分、路旁的路邊攤一升級就排不下、而且一個選項都沒有（「這一段插不進這家」）；
//             必去的「週日公休的店」這天沒開，在「今天排不進」裡——必去的站沒有「排到別天」。
//   巷口雜貨就在住宿旁邊，5/8 與 5/9 出門那一段路旁都有它（10:30 才開，所以 5/6、5/7 早上出門經過時不列）：拿來驗「我進去了」之後的日子不再列。
// 沒放早餐店、酒吧、引擎會自己排進來的店：每天就是他勾的那幾站，順延與安插之後別天不會跟著變。所以 5/6、5/7 有提示「今天沒排早餐」，四天都有黃字「今晚沒排夜間站」；
// 走廊清單上的店都是挖寶型的雜貨店，不靠「晚餐之後路旁又是晚餐類型的店」那種列法（那是他 11-28 說要改掉的）。
import { poi, street, store, cafe, food, hours, home, day, want, must, makeWorld, tripOf, packSpec } from './_kit.mjs';

// === 需修改 ===
/** 四天的日期：週四、週五、週六、週日。 */
export const D1 = '2027-05-06'; export const D2 = '2027-05-07'; export const D3 = '2027-05-08'; export const D4 = '2027-05-09';
/** 打包時間（寫死）。 */
export const PACKED_AT = '2027-04-20T12:00:00.000Z';
export const TRIP_ID = 'e2e-plan-insert';
export const TRIP_NAME = '河岸四日';
export const CITY_NAME = '河岸鎮';
export const HOME_NAME = '河岸旅館';
// === 需修改（以上）===

const LUNCH = hours('11:00', '14:30');
const DINNER = hours('17:00', '22:00');
const lunchShop = (id, name, xy) => food(id, name, xy, { hours: LUNCH, meals: { lunch: true } });
const dinnerShop = (id, name, xy) => food(id, name, xy, { hours: DINNER, dwellMin: 90, meals: { dinner: true } });
/** 挖寶型的店：引擎不會自己排、換一家與「或 B」不列，只出現在走廊清單——拿來按「升級成站」。 */
const digShop = (id, name, xy, over = {}) => store(id, name, xy, { curated: false, ...over });

/** 每一家店（P.<鍵>.name_zh 是畫面上的店名）。座標：住宿在原點，[往東幾公尺, 往北幾公尺]。 */
export const P = {
  // 5/6：西北
  oldStreet: street('old-street', '老街', [-200, 400], { dwellMin: 90 }),
  lunchN: lunchShop('lunch-n', '麵店', [-350, 500]),
  gardenN: poi('garden-n', '花園', [-500, 350], { category: 'garden', dwellMin: 75, hours: hours('09:00', '19:00') }),
  dinnerN: dinnerShop('dinner-n', '北岸食堂', [-250, 200]),
  // 5/7：西南，三家咖啡廳
  templeS: poi('temple-s', '古寺', [0, -500], { category: 'temple', dwellMin: 60, hours: hours('09:00', '17:00') }),
  lunchS: lunchShop('lunch-s', '飯館', [-150, -650]),
  cafe1: cafe('cafe-1', '河畔咖啡', [-300, -500], { dwellMin: 60, hours: hours('10:00', '21:00') }),
  cafe2: cafe('cafe-2', '巷口咖啡', [-450, -350], { dwellMin: 60, hours: hours('10:00', '21:00') }),
  cafe3: cafe('cafe-3', '轉角咖啡', [-300, -200], { dwellMin: 60, hours: hours('10:00', '21:00') }),
  dinnerS: dinnerShop('dinner-s', '南岸食堂', [-150, -300]),
  // 5/8：東邊。上午市集 13:00 關，所以一定排第一站；出門那一段（住宿 → 上午市集，直線 700 公尺）路旁四家，離路線 20、30、40、50 公尺
  morningMarket: poi('morning-market', '上午市集', [700, 0], { category: 'market', dwellMin: 60, hours: hours('08:00', '13:00') }),
  // 巷口雜貨離住宿 63 公尺：也在 5/9 出門那一段（住宿 → 燈塔展示室）旁邊 34 公尺
  shopNear: digShop('dig-near', '巷口雜貨', [60, -20], { hours: hours('10:30', '20:00') }),
  shopA: digShop('dig-a', '雜貨一號', [200, 30]),
  shopB: digShop('dig-b', '雜貨二號', [350, -40]),
  shopC: digShop('dig-c', '雜貨三號', [500, 50]),
  lunchE: lunchShop('lunch-e', '定食屋', [900, 0]),
  bookstall: digShop('dig-book', '舊書攤', [940, 150], { dwellMin: 60 }),
  shrineE: poi('shrine-e', '神社', [900, 300], { category: 'shrine', dwellMin: 60, hours: hours('09:00', '15:00') }),
  parkE: poi('park-e', '河濱公園', [750, 450], { category: 'garden', dwellMin: 75, hours: hours('09:00', '19:00') }),
  dinnerE: dinnerShop('dinner-e', '東岸食堂', [600, 300]),
  // 5/9：東南。燈塔展示室只待 30 分（不能再少待）、是主行程（不能不去）、12:00 關：前面多插一家就一定超過關門
  lighthouse: poi('lighthouse', '燈塔展示室', [400, -500], { category: 'museum', dwellMin: 30, hours: hours('09:00', '12:00') }),
  roadside: digShop('dig-road', '路邊攤', [200, -250], { hours: hours('09:00', '20:00') }),
  lunchH: lunchShop('lunch-h', '港口食堂', [550, -600]),
  sundayOff: store('sunday-off', '週日公休的店', [450, -650], { hours: hours('10:00', '20:00', ['sun']) }),
};

export const WORLD = makeWorld({ id: 'e2e-riverside', name: CITY_NAME, pois: Object.values(P), home: home(HOME_NAME) });

/** 四天各勾哪幾站（照這個先後寫進旅程檔；實際的先後與時刻是 App 排的）。5/9 的「週日公休的店」標必去。 */
export const PICKS = {
  [D1]: [P.oldStreet, P.lunchN, P.gardenN, P.dinnerN],
  [D2]: [P.templeS, P.lunchS, P.cafe1, P.cafe2, P.cafe3, P.dinnerS],
  [D3]: [P.morningMarket, P.lunchE, P.shrineE, P.parkE, P.dinnerE],
  [D4]: [P.lighthouse, P.lunchH, P.sundayOff],
};
/** 每天的主行程（5/7、5/8 沒有）。 */
export const ANCHORS = { [D1]: P.oldStreet, [D4]: P.lighthouse };

export const TRIP = tripOf(WORLD, {
  id: TRIP_ID, name: TRIP_NAME,
  days: [
    day(D1, PICKS[D1].map((p) => want(p)), { anchor: ANCHORS[D1] }),
    day(D2, PICKS[D2].map((p) => want(p))),
    // 旅程第 3 天起 App 預設 11:00 才出門
    day(D3, PICKS[D3].map((p) => want(p))),
    day(D4, PICKS[D4].map((p) => (p === P.sundayOff ? must(p) : want(p))), { anchor: ANCHORS[D4] }),
  ],
});

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
