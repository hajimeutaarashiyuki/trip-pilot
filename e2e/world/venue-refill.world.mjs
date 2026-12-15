// e2e/venue-types.spec.mjs 的第二個世界：把別天的博物館挪過來之後，它原本那天空出來的位置引擎不拿「順路看」的館所來補（2026-12-05）。資料全是編的；別支 spec 不要靠它。
// 每一天排成什麼樣、每一站的換一家清單：node e2e/world/_dump.mjs venue-refill（寫到 .e2e/dump/venue-refill.txt）；下面是 12-05 當時的樣子，引擎改了以傾印為準。
//
// 兩天各勾一座庭園、一家博物館，三家博物館都沒有標意義（他勾的照一般的站排）：
//   9/16（四）甲地庭園 → 甲地博物館。9/17（五）乙地庭園 → 乙地博物館。
//   路旁博物館哪一天都沒勾：離乙地庭園走 7 分（乙地博物館那一站的換一家清單列得到它），離甲地庭園走 11 分（9/16 那一站的清單列不到，多繞超過 10 分）；
//   離每一段路都超過 100 公尺，走廊清單不列。
// 9/16 甲地博物館的換一家清單列得到乙地博物館〔9/17（五）已排〕：挪過來之後 9/17 那一站能補的同類只有路旁博物館——引擎不拿館所補（12-08 起有沒有標意義都一樣），
//   所以清單那一列寫「選了：9/17（五）那一站會空著」，選了之後 9/17 只剩乙地庭園。（被換掉的甲地博物館是「之前換掉的」，補站本來就不拿。）
// 9/17 乙地博物館的換一家清單照列路旁博物館：清單是給他自己選的，不受順路看管。
// 沒放吃的店：兩天都有「今天沒排…」的提示與黃字，這一支不看那些。
import { poi, hours, home, day, want, makeWorld, tripOf, packSpec } from './_kit.mjs';

// === 需修改 ===
/** 兩天的日期：週四、週五。 */
export const D1 = '2027-09-16'; export const D2 = '2027-09-17';
/** 打包時間（寫死）。 */
export const PACKED_AT = '2027-08-27T12:00:00.000Z';
export const TRIP_ID = 'e2e-venue-refill';
export const TRIP_NAME = '館所補站兩日';
export const CITY_NAME = '補館鎮';
export const HOME_NAME = '補館旅館';
// === 需修改（以上）===

const garden = (id, name, xy) => poi(id, name, xy, { category: 'garden', dwellMin: 60, hours: hours('09:00', '19:00') });
/** 沒有標意義的博物館（店型寫知識庫那種自由文字；停留用博物館的預設 60 分）。 */
const plainMuseum = (id, name, xy) => poi(id, name, xy, { category: '博物館', hours: hours('09:00', '17:00') });

/** 每一家店（P.<鍵>.name_zh 是畫面上的店名）。座標：住宿在原點，[往東幾公尺, 往北幾公尺]。 */
export const P = {
  // 9/16（四）：西北
  parkA: garden('park-a', '甲地庭園', [-150, 300]),
  museumA: plainMuseum('museum-a', '甲地博物館', [-150, 600]),
  // 9/17（五）：東北
  parkB: garden('park-b', '乙地庭園', [150, 300]),
  museumB: plainMuseum('museum-b', '乙地博物館', [150, 600]),
  // 哪一天都沒勾
  roadside: plainMuseum('museum-roadside', '路旁博物館', [450, 600]),
};

export const WORLD = makeWorld({ id: 'e2e-venue-refill-town', name: CITY_NAME, pois: Object.values(P), home: home(HOME_NAME) });

/** 兩天各勾哪幾站（實際的先後與時刻是 App 排的）。 */
export const PICKS = {
  [D1]: [P.parkA, P.museumA],
  [D2]: [P.parkB, P.museumB],
};

export const TRIP = tripOf(WORLD, {
  id: TRIP_ID, name: TRIP_NAME,
  days: [
    day(D1, PICKS[D1].map((p) => want(p))),
    day(D2, PICKS[D2].map((p) => want(p))),
  ],
});

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
