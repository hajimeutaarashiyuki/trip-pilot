// 同一個小鎮的第二趟旅程（給「換包」用）：在設定頁把網址換成這一包、按「更新」，畫面要換成這一趟。
// 店是基本世界的同一批（同一個城市）；旅程不同：兩天、名字與日期都不一樣。打包時間比基本世界晚（App 重開時載的是打包時間最新的那一趟）。
// 每天只勾四站，所以引擎各排了兩家填空檔的站（4/3：咖啡廳戊、庭園；4/4：咖啡廳丙、書店）——e2e/plan-edit.spec.mjs 拿 4/3 驗「拒絕其中一家，同一天另一家也拿掉」。
import { day, tripOf, packSpec } from './_kit.mjs';
import { WORLD, P } from './base.world.mjs';

// === 需修改 ===
/** 兩天：週六、週日。 */
export const D1 = '2027-04-03'; export const D2 = '2027-04-04';
/** 畫面上是「2027/03/20 20:00」。 */
export const PACKED_AT = '2027-03-20T12:00:00.000Z';
export const TRIP_ID = 'e2e-second';
export const TRIP_NAME = '小鎮二訪';
// === 需修改（以上）===

export const PICKS = {
  [D1]: [P.museum, P.lunchA, P.cafeA, P.dinnerA],
  [D2]: [P.temple, P.lunchB, P.record, P.dinnerB],
};

export const TRIP = tripOf(WORLD, { id: TRIP_ID, name: TRIP_NAME, days: [day(D1, PICKS[D1]), day(D2, PICKS[D2])] });

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
