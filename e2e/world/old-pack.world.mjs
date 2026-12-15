// 2026-12-08 以前打的舊包（版本 2）：內容就是基本世界那一包，只把 meta.version 標成 2（給 e2e/pack-version.spec.mjs 用）。
// 12-08 打包檔升到版本 3——12-05 起的包帶著版本 2 的 App 不認得的店型鍵；手機裡、桌機上原本那些版本 2 的包，新版 App 要照舊收得進、排出來跟現打的一樣。
// 基本世界沒有 12-05 才有的那幾種店型（雜貨選物店、美術館、海生館、動物園），所以這一包跟舊版打包工具打出來的只差版本那一個數字。
// 版本數字在這裡是寫死的（跟 too-new 那一包「現打的版本加一」不一樣）：以後打包檔再升版，這一包照樣是「比 App 舊的包」，不用跟著改。
import base from './base.world.mjs';

/** 這一包標的版本。 */
export const OLD_VERSION = 2;

export default { ...base, patch: (pack) => { pack.meta.version = OLD_VERSION; } };
