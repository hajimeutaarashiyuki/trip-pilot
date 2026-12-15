// e2e/zakka-onway.spec.mjs 的世界：引擎自己把路上的雜貨選物店當順路站插進來的三種情況（2026-12-08）。資料全是編的；別支 spec 不要靠它。
// 每一天排成什麼樣、每一段的走廊清單：node e2e/world/_dump.mjs zakka-onway（寫到 .e2e/dump/zakka-onway.txt）；下面是 12-08 當時的樣子，引擎改了以傾印為準。
//
// 三天（週四到週六），都是 9:00 出門、都不是主題日，這趟沒有購物日：
//   11/4（四）北邊：勾北庭園。出門那一段路上有一家沒勾的雜貨選物店（北巷雜貨，多繞 1 分）——引擎當順路站插在出門與北庭園之間，
//             卡上寫「順路，引擎排進來的…」、只有「不去了」。
//   11/5（五）東邊：勾東庭園與兩家雜貨選物店（東街雜貨甲、乙）。出門那一段路上還有一家沒勾的（東巷雜貨，位置跟 11/4 那一家一樣順路）——
//             非主題日同類一天最多 2 家、順路站也算（原話 #185），所以不插；那一段的走廊清單照列它。
//   11/6（六）西邊：勾西庭園與一家雜貨選物店（西街雜貨）。兩站中間的路上有兩家沒勾的，位置上下對稱（多繞一樣是 1 分）：
//             西巷雜貨甲研究標了備案（researchRank 'backup'；打包檔裡排在前面）、西巷雜貨乙沒標。這天只再插得下一家（同類上限）——
//             插的是沒標的西巷雜貨乙；標備案的西巷雜貨甲在走廊清單裡（12-08 主控裁決：逛的店裡研究標備案的，引擎自己挑店時排後面；推導）。
//             沒有那一條先後時，繞路一樣就照打包檔的先後，插的會是排在前面的西巷雜貨甲。
// 沒放吃的店：三天都有「今天沒排…」的提示與黃字，這一支不看那些。
import { poi, hours, home, day, want, makeWorld, tripOf, packSpec } from './_kit.mjs';

// === 需修改 ===
/** 三天的日期：週四、週五、週六。 */
export const D1 = '2027-11-04'; export const D2 = '2027-11-05'; export const D3 = '2027-11-06';
/** 打包時間（寫死）。 */
export const PACKED_AT = '2027-10-20T12:00:00.000Z';
export const TRIP_ID = 'e2e-zakka-onway';
export const TRIP_NAME = '順路雜貨三日';
export const CITY_NAME = '順路鎮';
export const HOME_NAME = '順路旅館';
// === 需修改（以上）===

const garden = (id, name, xy) => poi(id, name, xy, { category: 'garden', dwellMin: 60, hours: hours('09:00', '18:00') });
/** 雜貨選物店（停留用這一類的預設 45 分）。over 給 { researchRank: 'backup' } 就是研究標了備案的。 */
const zakka = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'zakka', hours: hours('09:00', '20:00'), ...over });

/** 每一家店（P.<鍵>.name_zh 是畫面上的店名）。座標：住宿在原點，[往東幾公尺, 往北幾公尺]。這裡的先後就是打包檔裡的先後。 */
export const P = {
  // 11/4（四）：北邊
  gardenN: garden('garden-n', '北庭園', [0, 900]),
  laneN: zakka('zakka-lane-n', '北巷雜貨', [15, 450]),
  // 11/5（五）：東邊
  gardenE: garden('garden-e', '東庭園', [900, 0]),
  shopE1: zakka('zakka-e1', '東街雜貨甲', [1100, 0]),
  shopE2: zakka('zakka-e2', '東街雜貨乙', [1300, 0]),
  laneE: zakka('zakka-lane-e', '東巷雜貨', [450, 15]),
  // 11/6（六）：西邊。標備案的那一家排在沒標的前面
  gardenW: garden('garden-w', '西庭園', [-500, 0]),
  shopW: zakka('zakka-w', '西街雜貨', [-900, 0]),
  laneWBackup: zakka('zakka-lane-w1', '西巷雜貨甲', [-700, 12], { researchRank: 'backup' }),
  laneWPlain: zakka('zakka-lane-w2', '西巷雜貨乙', [-700, -12]),
};

export const WORLD = makeWorld({ id: 'e2e-zakka-onway-town', name: CITY_NAME, pois: Object.values(P), home: home(HOME_NAME) });

/** 三天各勾哪幾站（實際的先後與時刻是 App 排的）。 */
export const PICKS = {
  [D1]: [P.gardenN],
  [D2]: [P.gardenE, P.shopE1, P.shopE2],
  [D3]: [P.gardenW, P.shopW],
};

const early = { earlyDay: true, departHM: '09:00' };

export const TRIP = tripOf(WORLD, {
  id: TRIP_ID, name: TRIP_NAME, shoppingDays: [],
  days: [
    day(D1, PICKS[D1].map((p) => want(p)), early),
    day(D2, PICKS[D2].map((p) => want(p)), early),
    day(D3, PICKS[D3].map((p) => want(p)), early),
  ],
});

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
