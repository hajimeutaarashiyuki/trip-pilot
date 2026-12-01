// 自檢：fixtures.mjs 真的抓得到該抓的東西。其他 spec 的「主控台錯誤 0 筆」都靠 fixtures.mjs：
// 監聽沒掛上（例如拿掉 context.on('page', …)）的話，那些測試照樣全綠，只有這裡會紅。
// 這幾條故意製造錯誤，確認記到、字對之後把陣列清空，收尾的 0 筆斷言才不會紅。
// 專案複製範本時這一支一起帶走，只改「需修改」那一段的四個常數；之後改 fixtures.mjs，這一支要跟著還是綠的。
// 最後一條查的是 playwright.config.mjs 跟系統要埠的那一段；設定檔不在上一層的話，下面這一行的路徑跟著改。
// Trip Pilot 跟範本不一樣的一處：「Service Worker」那一組自己放行 service worker（設定檔預設擋掉），開頁用 helpers.mjs 的 openControlled——
// App 在 service worker 接手的那一刻會自己重新整理一次，直接開頁接著問它就緒了沒，會剛好撞上頁面被換掉。
import { pickPort, UNSAFE_PORTS } from '../playwright.config.mjs';
import { test, expect, gotoOk, newWatchedContext, swReady } from './fixtures.mjs';
import { openControlled } from './helpers.mjs';

// === 需修改 ===
// 專案裡隨便一頁：開得起來、平常不印主控台錯誤的網址（相對於 baseURL）
const PAGE = '/app/index.html';
// 測試伺服器一定回 404 的兩個網址：一個給頁面用 fetch 抓、一個直接當頁面開
const MISSING_FILE = '/no-such-file.json';
const MISSING_PAGE = '/app/no-such-page.html';
// 專案有 Service Worker：填一頁會註冊它的網址。沒有：設成 null，Service Worker 那兩條自檢會跳過
const SW_PAGE = '/app/';
// === 需修改（以上）===

const LOGGED = '自檢：故意印的一筆 console.error';
const THROWN = '自檢：故意丟、沒有人接的例外';
const REJECTED = '自檢：故意不接的 Promise';

/** 在這一頁印一筆 console.error、丟一個沒有人接的例外（下一輪才丟，是頁面上沒接住的例外，不是 evaluate 自己的錯） */
const makeTwoErrors = (page) => page.evaluate(([logged, thrown]) => {
  console.error(logged);
  setTimeout(() => { throw new Error(thrown); }, 0);
}, [LOGGED, THROWN]);

test('自檢：測試開的頁與之後才開的頁，console.error 與沒接住的例外都記得到', async ({ page, context, consoleErrors }) => {
  await gotoOk(page, PAGE);
  expect(consoleErrors, '開頁本身沒有錯').toEqual([]);

  await makeTwoErrors(page);
  await expect.poll(() => consoleErrors.length, { message: '第一頁記到的筆數' }).toBe(2);
  expect(consoleErrors).toEqual([`console.error（${page.url()}）：${LOGGED}`, `pageerror（${page.url()}）：${THROWN}`]);

  const later = await context.newPage();   // 之後才開的頁：走 context.on('page') 那一條路
  await gotoOk(later, PAGE);
  await makeTwoErrors(later);
  await expect.poll(() => consoleErrors.length, { message: '之後開的頁也記到' }).toBe(4);

  consoleErrors.length = 0;   // 故意的四筆：清掉
});

test('自檢：留著一筆沒清的主控台錯誤，這一條測試會紅（test.fail 標成預期會紅；收尾沒查的話這裡反而變成失敗）', async ({ page }) => {
  test.fail();
  await gotoOk(page, PAGE);
  await page.evaluate(() => { console.error('自檢：故意留著不清的一筆'); });
});

test('自檢：沒接住的 Promise 也算一筆 pageerror', async ({ page, consoleErrors }) => {
  await gotoOk(page, PAGE);
  await page.evaluate((msg) => { Promise.reject(new Error(msg)); }, REJECTED);
  await expect.poll(() => consoleErrors.length, { message: '記到的筆數' }).toBe(1);
  expect(consoleErrors[0]).toContain('pageerror');
  expect(consoleErrors[0]).toContain(REJECTED);
  consoleErrors.length = 0;
});

test('自檢：頁面去抓一個不存在的檔（404），瀏覽器印的那一筆主控台錯誤記得到', async ({ page, consoleErrors }) => {
  await gotoOk(page, PAGE);
  const status = await page.evaluate(async (url) => (await fetch(url)).status, MISSING_FILE);
  expect(status).toBe(404);
  await expect.poll(() => consoleErrors.length, { message: '記到的筆數' }).toBe(1);
  expect(consoleErrors[0]).toContain('console.error');
  expect(consoleErrors[0]).toContain('404');
  expect(consoleErrors[0], '訊息本身不帶網址：出錯的資源網址要接在後面，例外清單才放得窄').toContain(`（資源 ${new URL(MISSING_FILE, page.url()).href}）`);
  consoleErrors.length = 0;
});

test('自檢：gotoOk 開到不存在的頁（404）會讓斷言失敗', async ({ page, consoleErrors }) => {
  await expect(gotoOk(page, MISSING_PAGE)).rejects.toThrow(/2xx/);
  consoleErrors.length = 0;   // 瀏覽器替這個 404 印的那一筆
});

test('自檢：newWatchedContext 另開的環境，baseURL 照設定、錯誤記在它自己那一份', async ({ browser, consoleErrors }) => {
  const other = await newWatchedContext(browser);
  const page2 = await other.context.newPage();
  await gotoOk(page2, PAGE);   // 相對路徑開得起來、回 2xx：baseURL 照 config
  await makeTwoErrors(page2);
  await expect.poll(() => other.errors.length, { message: '另開的環境記到的筆數' }).toBe(2);
  expect(consoleErrors, '不混進預設的環境').toEqual([]);
  other.errors.length = 0;
});

test.describe('例外清單', () => {
  test.use({ allowedErrors: [/自檢：故意印的一筆/] });

  test('自檢：allowedErrors 列的那一筆不算，其他的照樣算', async ({ page, consoleErrors }) => {
    await gotoOk(page, PAGE);
    await page.evaluate((logged) => { console.error(logged); console.error('自檢：沒有列在例外清單的另一筆'); }, LOGGED);
    await expect.poll(() => consoleErrors.length).toBe(2);
    consoleErrors.splice(1, 1);   // 沒列的那一筆拿掉；列了的那一筆留著，收尾不該因為它紅
  });
});

test.describe('例外清單放兩個以上的樣式', () => {
  // 陣列要多包一層、帶選項：Playwright 把 [甲, 物件] 當成 [值, 選項]，而 RegExp 也是物件
  test.use({ allowedErrors: [[/自檢：故意印的一筆/, /自檢：第二種/], { scope: 'test' }] });

  test('自檢：allowedErrors 放兩個樣式（多包一層）兩個都算數，沒列的照樣算', async ({ page, consoleErrors }) => {
    await gotoOk(page, PAGE);
    await page.evaluate((logged) => {
      console.error(logged);
      console.error('自檢：第二種也列在例外清單');
      console.error('自檢：沒有列在例外清單的另一筆');
    }, LOGGED);
    await expect.poll(() => consoleErrors.length).toBe(3);
    consoleErrors.splice(2, 1);   // 沒列的那一筆拿掉；列了的兩筆留著，收尾不該因為它們紅
  });
});

test.describe('例外清單直接寫兩個樣式（寫錯的樣子）', () => {
  test.use({ allowedErrors: [/自檢：故意印的一筆/, /自檢：第二種/] });   // 故意寫錯：Playwright 只留第一個、不講話

  // 檢查在測試本體開始之前就丟錯，所以「預期會紅」要標在宣告上（test.fail(標題, …)），寫在本體裡來不及
  test.fail('自檢：allowedErrors 直接寫 [甲, 乙] 會當場紅（標成預期會紅；沒檢查的話第二個樣式悄悄不見、這裡反而變成失敗）', async ({ page }) => {
    await gotoOk(page, PAGE);
  });
});

test.describe('例外清單放了不是樣式的東西（寫錯的樣子）', () => {
  test.use({ allowedErrors: ['自檢：字串不是樣式'] });   // 故意寫錯：要寫成 /…/

  test.fail('自檢：allowedErrors 放字串會當場紅（標成預期會紅；沒檢查的話要等到真的有錯誤要比對才爆）', async ({ page }) => {
    await gotoOk(page, PAGE);
  });
});

test.describe('Service Worker', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Playwright 只在 Chromium 看得到 Service Worker');
  test.skip(() => !SW_PAGE, '這個專案沒有 Service Worker（SW_PAGE 是 null）');
  test.use({ serviceWorkers: 'allow' });   // Trip Pilot：設定檔預設擋掉，這一組自己放行

  /** 開那一頁、等 Service Worker 就緒，再把頁面移到它的範圍外：之後它印的東西瀏覽器不會轉給頁面，要直接聽它才記得到 */
  const readyWorker = async (page, context) => {
    await openControlled(page, SW_PAGE);   // Trip Pilot：等 service worker 接手、頁面自己重新整理完那一次（範本這裡是 gotoOk）
    expect(await swReady(page), 'Service Worker 要就緒').toBe(true);
    const sw = context.serviceWorkers()[0];
    expect(sw, 'Service Worker 起來了').toBeTruthy();
    await page.goto('about:blank');   // 沒有回應可以查 2xx，所以不經 gotoOk
    return sw;
  };

  test('自檢：Service Worker 印的 console.error 記得到（頁面不在它的範圍裡也一樣）', async ({ page, context, consoleErrors }) => {
    const sw = await readyWorker(page, context);
    expect(consoleErrors, '開頁、Service Worker 接手的過程本身沒有錯').toEqual([]);
    await sw.evaluate((logged) => { console.error(logged); }, LOGGED);
    await expect.poll(() => consoleErrors.length, { message: '記到的筆數' }).toBe(1);
    expect(consoleErrors[0]).toBe(`console.error（SW ${sw.url()}）：${LOGGED}`);
    consoleErrors.length = 0;
  });

  test('自檢：Service Worker 裡沒接住的例外與沒接住的 Promise 記得到', async ({ page, context, consoleErrors }) => {
    const sw = await readyWorker(page, context);
    await sw.evaluate(([thrown, rejected]) => {
      setTimeout(() => { throw new Error(thrown); }, 0);
      Promise.reject(new Error(rejected));
    }, [THROWN, REJECTED]);
    await expect.poll(() => consoleErrors.length, { message: '記到的筆數' }).toBe(2);
    const all = consoleErrors.join(' ｜ ');
    expect(all).toContain(`（SW ${sw.url()}）`);
    expect(all).toContain(THROWN);
    expect(all).toContain(REJECTED);
    consoleErrors.length = 0;
  });
});

test('自檢：swReady 在沒有註冊 Service Worker 的頁等到上限就回 false，不會把整條測試吊到逾時', async ({ page, consoleErrors }) => {
  test.setTimeout(8_000);   // 吊住的話 8 秒就紅，不等 45 秒
  await page.goto(MISSING_PAGE);   // 伺服器回 404 的那一頁：同一個網站、但沒有任何程式去註冊 Service Worker。不是 2xx，所以不經 gotoOk
  const started = Date.now();
  expect(await swReady(page, 1_000)).toBe(false);
  expect(Date.now() - started, '等的時間不超過上限太多').toBeLessThan(4_000);
  consoleErrors.length = 0;   // 瀏覽器替這個 404 印的那一筆
});

test('自檢：跟系統要埠時，要到 Chrome 不准連的埠會先占著、再要一個，最後把占著的都放掉', async () => {
  const given = [UNSAFE_PORTS[0], 10080, 5173];
  const closed = [];
  const port = await pickPort(async () => {
    const p = given.shift();
    return { port: p, close: async () => { closed.push(p); } };
  });
  expect(port, '前兩個是 Chrome 不准連的，要拿第三個').toBe(5173);
  expect(closed.sort((a, b) => a - b), '三個都放掉了').toEqual([UNSAFE_PORTS[0], 5173, 10080].sort((a, b) => a - b));
});
