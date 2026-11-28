// 「店的先後照打包檔」用的世界（e2e/settings-pack.spec.mjs）：店與旅程跟基本世界一模一樣，只有打包檔裡店的先後不同——居酒屋排在晚餐店戊前面。
// 為什麼要另開一包：App 把打包檔存進這台裝置時，店是一筆一筆存的，讀回來會變成照 id 排（dinner-e 在 izakaya 前面）；11-24 修的洞就是「剛收完」與「重新整理之後」
// 店的先後不同、排出來的行程與清單跟著不同。引擎與換一家清單在兩家條件一樣時照店的先後取——第一天晚餐店甲的換一家清單，居酒屋與晚餐店戊都是「多繞 2 分」，誰在前面就看這個先後。
// 基本世界裡這兩家在打包檔的先後剛好跟 id 的排序一樣（先晚餐店戊、後居酒屋），讀回來的順序壞了也看不出來；這一包把它們對調，壞了清單的先後就會翻過來。
// 排出來的四天跟基本世界相同（node e2e/world/_dump.mjs settings-order 看）。
import { home, makeWorld, tripOf, packSpec } from './_kit.mjs';
import { P, CITY_NAME, HOME_NAME, daysOf } from './base.world.mjs';

// === 需修改 ===
/** 畫面上是「2027/03/02 20:00」。 */
export const PACKED_AT = '2027-03-02T12:00:00.000Z';
export const TRIP_ID = 'e2e-order';
export const TRIP_NAME = '小鎮四日換序';
/** 打包檔裡要排在前面的那一家、原本排在它前面的那一家（兩家在第一天晚餐的換一家清單上都是「多繞 2 分」）。 */
export const FIRST = P.izakaya;
export const SECOND = P.dinnerE;
// === 需修改（以上）===

/** 基本世界的店，把 FIRST 挪到 SECOND 前面，其餘先後不動。 */
const reordered = Object.values(P).filter((p) => p.id !== FIRST.id).flatMap((p) => (p.id === SECOND.id ? [FIRST, p] : [p]));

export const WORLD = makeWorld({ id: 'e2e-town', name: CITY_NAME, pois: reordered, home: home(HOME_NAME) });
export const TRIP = tripOf(WORLD, { id: TRIP_ID, name: TRIP_NAME, days: daysOf() });

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
