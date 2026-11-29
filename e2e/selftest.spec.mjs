// 自檢：fixtures.mjs 真的抓得到該抓的東西。其他 spec 的「主控台錯誤 0 筆」都靠 fixtures.mjs：
// 監聽沒掛上（例如拿掉 context.on('page', …)）的話，那些測試照樣全綠，只有這裡會紅。
// 這幾條故意製造錯誤，確認記到、字對之後把陣列清空，收尾的 0 筆斷言才不會紅。
// 專案複製範本時這一支一起帶走，只改「需修改」那一段的三個網址；之後改 fixtures.mjs，這一支要跟著還是綠的。
// 最後一條查的是 playwright.config.mjs 跟系統要埠的那一段；設定檔不在上一層的話，下面這一行的路徑跟著改。
import { pickPort, UNSAFE_PORTS } from '../playwright.config.mjs';
import { test, expect, gotoOk, newWatchedContext } from './fixtures.mjs';

// === 需修改 ===
// 專案裡隨便一頁：開得起來、平常不印主控台錯誤的網址（相對於 baseURL）
const PAGE = '/app/index.html';
// 測試伺服器一定回 404 的兩個網址：一個給頁面用 fetch 抓、一個直接當頁面開
const MISSING_FILE = '/no-such-file.json';
const MISSING_PAGE = '/app/no-such-page.html';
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
