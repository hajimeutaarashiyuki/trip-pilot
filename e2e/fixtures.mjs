// 端對端測試共用的 fixture 與小工具。每一支 spec 都從這裡拿 test、expect，不直接從 @playwright/test 拿；
// 開頁一律經 gotoOk／reloadOk，另開瀏覽器環境一律經 newWatchedContext。這樣四件事不會漏：
//   1. 開頁的回應是 2xx（gotoOk、reloadOk）。
//   2. 關鍵元素看得到：spec 自己用 getByRole／getByText 斷言。
//   3. 操作之後預期的結果真的出現：spec 自己斷言。
//   4. 主控台錯誤（console.error）與沒接住的例外（pageerror）是 0 筆：consoleErrors 這個 auto fixture 每一條測試自動查，
//      連測試中途才開的分頁、newWatchedContext 另開的環境都算。找不到的資源（404）瀏覽器會印一筆主控台錯誤，所以也抓得到。
// 範本出自作者本機的 e2e-kit（不在這個倉庫）；專案裡這一份是自己的副本，範本改了不會自動跟。
// Trip Pilot 加的兩樣（都標了「Trip Pilot」）：
//   甲、時鐘固定。App 會看「今天」是哪一天（規劃頁自動捲到當天、現場頁選哪一天），引擎排一天最多算 0.8 秒（src/engine/core.js 用 Date.now() 算）——
//       不固定的話，測試結果會跟著哪一天跑、機器忙不忙而變。fixedClock 這個 auto fixture 每一條測試開頁之前就把時鐘釘在 now（預設是基本世界旅程的前一天早上），
//       釘住的只有 Date（Date.now()、new Date()）：setTimeout、requestAnimationFrame 照常走，畫面的「正在重排…」照常出現再消失。
//       要換時刻：整支 spec 用 test.use({ now: '2027-03-12 10:00' })，一條測試中途換用 setNow(page, '…')；要用真的時鐘 test.use({ now: null })。
//       做法是自己換掉頁面的 Date（freezeDate），不用 Playwright 的 page.clock：11-29 兩種都試過——page.clock 的 setFixedTime 與 install 都會連計時器一起換成假的，
//       計時器裡丟出來、沒人接的例外會被它接走改印成一筆 console.error，下面自檢的第一條（要記到一筆 pageerror）就紅了（各 1 failed／6 passed）；只換 Date 的 7 條全綠。
//       要快轉計時器（例如等四秒自己解除的鍵）的那一支 spec 自己用：test.use({ now: null }) 再叫 page.clock.install(…)。
//   乙、newWatchedContext 另開的環境也照設定擋 service worker、也釘同一個時刻（範本只帶 baseURL、語系、時區、視窗）。
// service worker 的開關：設定檔（playwright.config.mjs）預設擋掉，所以一般的 spec 開頁不會被它接手、畫面不會自己重新整理。
//   要放行 service worker 的測試只放 pwa*.spec.mjs（那一支自己 test.use({ serviceWorkers: 'allow' })）；別支不要開——放行之後全新的環境第一次開頁，頁面會自己重新整理一次，
//   按到一半畫面被換掉。放行的測試開頁用 helpers.mjs 的 openControlled（等到 service worker 接手、這一份頁面是重新整理出來的、已經載入完），不要自己數 load 事件或只看 controller：
//   11-29 實測 116 次裡 4 次整個過程只有一次 load；只看 controller 則是接手那一瞬間頁面還沒重新整理完。
//   要改頁面的檔（做出「有新版本」）就自己起一台伺服器、改自己那一份複本（pwa.spec.mjs 的 ownServer），不要改這一輪共用的建置產物。
import { test as base, expect } from '@playwright/test';

// === 需修改（Trip Pilot）===
/** 測試的時區相對 UTC 的寫法：要跟 playwright.config.mjs 的 timezoneId（Asia/Taipei）一致。 */
const TZ_OFFSET = '+08:00';
/** 預設的「現在」：基本世界（e2e/world/base.world.mjs）旅程第一天的前一天早上——今天不是旅程裡的日子，規劃頁不會自己捲、現場頁落在第一天。 */
export const DEFAULT_NOW = '2027-03-10 08:00';
// === 需修改（以上）===

/** 'YYYY-MM-DD HH:MM'（測試時區的當地時間）→ Date。寫錯格式直接丟錯，不讓時鐘靜靜落在別的時刻。 */
export function atLocal(when) {
  const m = typeof when === 'string' ? when.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})$/) : null;
  if (!m) throw new Error(`時刻要寫成 'YYYY-MM-DD HH:MM'：${when}`);
  return new Date(`${m[1]}T${m[2]}:00${TZ_OFFSET}`);
}

/**
 * Trip Pilot：在頁面裡跑的那一段——把 Date 換成「不帶參數就是 ms 那一刻」的版本（Date.now()、new Date()、Date() 都是）；帶參數的 new Date(…)、Date.parse、Date.UTC 照舊。
 * 第二次叫只換時刻。計時器（setTimeout、requestAnimationFrame）與 performance.now() 都不動。
 */
function freezeDateInPage(ms) {
  const g = globalThis;
  if (g.__e2eFixedNow) { g.__e2eFixedNow.ms = ms; return; }
  const RealDate = g.Date;
  const state = { ms };
  g.__e2eFixedNow = state;
  g.Date = new Proxy(RealDate, {
    construct: (target, args, newTarget) => Reflect.construct(target, args.length ? args : [state.ms], newTarget),
    apply: (target) => new target(state.ms).toString(),
    get: (target, key) => (key === 'now' ? () => state.ms : Reflect.get(target, key)),
  });
}

/** Trip Pilot：把這個瀏覽器環境的「現在」釘在 date：之後開的每一頁、每一次重新整理都是，已經開著的頁當場換。 */
async function freezeDate(context, date) {
  const ms = date.getTime();
  await context.addInitScript(freezeDateInPage, ms);
  for (const page of context.pages()) await page.evaluate(freezeDateInPage, ms);
}

/** 這個瀏覽器環境裡每一頁（含之後開的新頁）的 console error 與 pageerror 記進 errors */
function watchContext(context, errors) {
  const watch = (page) => {
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error（${page.url()}）：${msg.text()}`);
    });
    page.on('pageerror', (err) => errors.push(`pageerror（${page.url()}）：${err.message}`));
  };
  for (const p of context.pages()) watch(p);
  context.on('page', watch);
}

/** newWatchedContext 在每一個測試裡開的環境（TestInfo → [{ context, errors }]）：consoleErrors 收尾時一起查、一起關 */
const extraContexts = new WeakMap();
/** Trip Pilot：這一個測試現在釘在哪個時刻（TestInfo → 'YYYY-MM-DD HH:MM' 或 null）：newWatchedContext 另開的環境釘同一個 */
const nowOfTest = new WeakMap();

export const test = base.extend({
  // 例外清單，預設是空的。真的避不掉的那一筆（例如故意測斷線時瀏覽器印的網路錯誤）才在那一支 spec 開：
  //   test.use({ allowedErrors: [/net::ERR_INTERNET_DISCONNECTED/] });   // 旁邊寫為什麼避不掉
  // 不准為了讓測試過而加：加一筆就是少查一種錯。
  allowedErrors: [[], { option: true }],

  // Trip Pilot：這一條測試的「現在」（'YYYY-MM-DD HH:MM'，測試時區的當地時間）；null＝不釘、用真的時鐘
  now: [DEFAULT_NOW, { option: true }],

  // Trip Pilot：開頁之前把時鐘釘住（只釘 Date，計時器照常走）
  fixedClock: [async ({ context, now }, use, testInfo) => {
    nowOfTest.set(testInfo, now ?? null);
    if (now) await freezeDate(context, atLocal(now));
    await use();
  }, { auto: true }],

  consoleErrors: [async ({ context, allowedErrors }, use, testInfo) => {
    const errors = [];
    watchContext(context, errors);
    await use(errors);
    const others = extraContexts.get(testInfo) ?? [];
    extraContexts.delete(testInfo);
    const left = (list) => list.filter((e) => !allowedErrors.some((re) => re.test(e)));
    try {
      expect(left(errors), '主控台錯誤與沒接住的例外要是 0 筆').toEqual([]);
      others.forEach((o, i) => {
        expect(left(o.errors), `newWatchedContext 另開的第 ${i + 1} 個環境：主控台錯誤與沒接住的例外要是 0 筆`).toEqual([]);
      });
    } finally {
      for (const o of others) await o.context.close();
    }
  }, { auto: true }],
});

export { expect };

/** 回應有、而且是 2xx */
function expect2xx(res, what) {
  expect(res, `${what}要有回應（同一頁只換 # 後面的字不會有回應：那種情況直接點連結，或先開別的網址）`).not.toBeNull();
  const status = res.status();
  expect(status, `${what}的狀態碼要是 2xx（拿到 ${status}）`).toBeGreaterThanOrEqual(200);
  expect(status, `${what}的狀態碼要是 2xx（拿到 ${status}）`).toBeLessThan(300);
  return res;
}

/** 開一個網址，斷言有回應而且是 2xx；回傳那個回應 */
export async function gotoOk(page, url) {
  return expect2xx(await page.goto(url), `${url} `);
}

/** 重新整理，斷言有回應而且是 2xx；回傳那個回應 */
export async function reloadOk(page) {
  return expect2xx(await page.reload(), '重新整理');
}

/**
 * Trip Pilot：把「現在」換成另一個時刻（'YYYY-MM-DD HH:MM'，測試時區的當地時間）。整個瀏覽器環境一起換（傳 page 或 context 都行），之後開的頁、重新整理後也是這個時刻。
 * App 只在開頁與回到前景時看今天是哪一天：換完要重新整理（reloadOk）或重新開頁才看得到變化。
 */
export async function setNow(pageOrContext, when) {
  const context = typeof pageOrContext.context === 'function' ? pageOrContext.context() : pageOrContext;
  await freezeDate(context, atLocal(when));
  nowOfTest.set(test.info(), when);
}

/**
 * 同一個測試裡另開一個全新的瀏覽器環境（「換一台裝置」「另一個人」）：選項照 config 的 use，opts 可以蓋掉。
 * 一樣記每一頁的 console error 與 pageerror。回 { context, errors }；這一個測試收尾時自動斷言 0 筆、關掉。
 * Trip Pilot：service worker 擋不擋照設定（範本沒帶這一項，另開的環境會放行）、時鐘釘在這個測試現在的時刻。
 */
export async function newWatchedContext(browser, opts = {}) {
  const info = test.info();
  const { baseURL, locale, timezoneId, viewport, serviceWorkers } = info.project.use;
  const context = await browser.newContext({ baseURL, locale, timezoneId, viewport, serviceWorkers, ...opts });
  const now = nowOfTest.get(info);
  if (now) await freezeDate(context, atLocal(now));
  const errors = [];
  watchContext(context, errors);
  const list = extraContexts.get(info) ?? [];
  list.push({ context, errors });
  extraContexts.set(info, list);
  return { context, errors };
}
