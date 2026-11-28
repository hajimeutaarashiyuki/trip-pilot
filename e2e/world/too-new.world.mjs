// 版本比 App 認得的還新的打包檔（給「更新失敗」用）：內容就是基本世界那一包，只把 meta.version 加一。
// 收這一包，設定頁要寫「更新失敗：打包檔版本 N 比 App 新，先更新 App。」，原本的旅程不動。
// 版本號不寫死：打包工具打出來的是 App 現在認得的版本（src/data/pack.js PACK_VERSION），這裡再加一，以後 App 升版這一包照樣比它新。
import base from './base.world.mjs';

export default { ...base, patch: (pack) => { pack.meta.version += 1; } };
