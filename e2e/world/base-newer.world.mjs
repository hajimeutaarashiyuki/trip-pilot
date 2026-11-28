// 基本世界那一趟「在桌機改過、重新打包」的版本（給「旅程更新過了」用）：同一個旅程 id 與名字，打包時間比較晚，第三天少勾一站（豆子店）。
// 先收 base、在規劃頁改一點東西，再收這一包：規劃頁頂端要出「旅程更新過了，上一版的改動已丟掉」，第三天沒有豆子店。
// 拿掉的是帶品項的店：引擎不會自己把它排回來（拿掉一般的景點的話，引擎可能把它當順路站又排進去，畫面上看不出差別——11-29 拿掉神社試過就是這樣）。
import { tripOf, packSpec } from './_kit.mjs';
import { WORLD, P, PICKS, D3, TRIP_ID, TRIP_NAME, daysOf } from './base.world.mjs';

// === 需修改 ===
/** 畫面上是「2027/03/05 20:00」（基本世界是 2027/03/01 20:00）。 */
export const PACKED_AT = '2027-03-05T12:00:00.000Z';
/** 這一版拿掉的那一站。 */
export const REMOVED = P.bean;
// === 需修改（以上）===

export const TRIP = tripOf(WORLD, { id: TRIP_ID, name: TRIP_NAME, days: daysOf({ ...PICKS, [D3]: PICKS[D3].filter((p) => p.id !== REMOVED.id) }) });

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
