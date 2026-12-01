// 設定頁按「更新」沒成功的每一種：沒填網址、回來的不是打包檔、打包檔版本比 App 新、網址上沒有那個檔（404）、連不上。
// 每一種都驗兩次：這台裝置還沒有旅程時那一句；已經有旅程時句尾多「這台裝置裡原本的旅程還在。」，而且旅程那一行、規劃頁第一天、重新整理之後都跟失敗前一樣。
// 404 與連不上這兩種，瀏覽器自己一定會在主控台印一筆「Failed to load resource」：只在那兩條各自的 describe 開 allowedErrors，旁邊寫了原因；其餘各條照舊是 0 筆。
import { test, expect, reloadOk } from './fixtures.mjs';
import { pickPort } from '../playwright.config.mjs';
import { T, BASE, openApp, gotoTab, gotoPlan, loadPack, pressUpdate, packStatus, packUrl, origin, expectDay, readDay, settled } from './helpers.mjs';

const { P, D1 } = BASE;
const FIRST_DAY = [P.bfA, P.museum, P.lunchA, P.onway, P.vintageA, P.cafeA, P.garden, P.dinnerA, P.barA].map((p) => p.name_zh);
const KEPT = '這台裝置裡原本的旅程還在。';
const tripLine = (page) => page.getByText(`這台裝置裡的旅程：${BASE.TRIP_NAME}（打包於 2027/03/01 20:00）`, { exact: true });

/**
 * 同一種失敗在兩種狀態各按一次：
 * 還沒有旅程——設定頁寫 sentence，仍然是「這台裝置還沒有旅程」；
 * 收了基本世界之後——寫 sentence＋「這台裝置裡原本的旅程還在。」，旅程那一行還在、規劃頁第一天逐站逐時刻沒變，重新整理之後也還是那一趟。
 */
async function failsBothWays(page, url, sentence) {
  await openApp(page);
  await pressUpdate(page, url);
  await expect(packStatus(page), '還沒有旅程時').toHaveText(sentence);
  await expect(page.getByText(T.noPack, { exact: true }), '失敗之後仍然沒有旅程').toBeVisible();

  await loadPack(page);
  await gotoPlan(page, BASE.TRIP_NAME);
  await settled(page);
  await expectDay(page, D1, FIRST_DAY);
  const before = await readDay(page, D1);

  await pressUpdate(page, url);
  await expect(packStatus(page), '已經有旅程時').toHaveText(`${sentence}${KEPT}`);
  await expect(tripLine(page), '設定頁那一行還是原本那一趟').toBeVisible();
  await gotoTab(page, T.tabs.plan);
  await expect(page.getByRole('heading', { level: 1, name: BASE.TRIP_NAME, exact: true }), '更新失敗之後規劃頁還是原本那一趟').toBeVisible();
  await expectDay(page, D1, before);

  await reloadOk(page);
  await expect(page.getByRole('heading', { level: 1, name: BASE.TRIP_NAME, exact: true }), '重新整理之後原本的旅程還在').toBeVisible();
  await expectDay(page, D1, before);
}

/**
 * 一個現在沒有人在聽的埠（桌機的伺服器沒開就是這個樣子）：跟系統要一個空的、不去聽它。
 * 用 playwright.config.mjs 的 pickPort：系統剛好給到 Chrome 不准連的埠就再要一個——連那種埠是另一種錯（ERR_UNSAFE_PORT），不是「連不上」。
 */
const deadPort = () => pickPort();
/** 伺服器上沒有的那個打包檔（「網址上沒有那個檔」那一組用；例外清單的樣式也照它寫） */
const MISSING_PACK = '沒有這個檔.json';

test('沒填網址就按「更新」：寫「先填桌機的打包檔網址」，沒有發出請求', async ({ page }) => {
  const asked = [];
  await openApp(page);
  await gotoTab(page, T.tabs.settings);
  page.on('request', (req) => asked.push(`${req.method()} ${req.url()}`));
  await expect(page.getByLabel(T.packUrl)).toHaveValue('');
  await page.getByRole('button', { name: T.update, exact: true }).click();
  await expect(packStatus(page)).toHaveText('先填桌機的打包檔網址');
  await expect(page.getByText(T.noPack, { exact: true })).toBeVisible();
  expect(asked, '沒填網址時不該發請求').toEqual([]);
});

test('更新失敗——網址回來的不是打包檔：寫「這個網址回來的不是打包檔，檢查網址有沒有打錯」；有旅程時原本的旅程還在', async ({ page }) => {
  await failsBothWays(page, packUrl('not-json'), '更新失敗：這個網址回來的不是打包檔，檢查網址有沒有打錯。');
});

test('更新失敗——打包檔版本比 App 新：寫「打包檔版本 N 比 App 新，先更新 App」（N 是那一包的版本）；有旅程時原本的旅程還在', async ({ page, request }) => {
  // 版本數字不寫死：基本世界那一包是打包工具現打的（＝App 現在認得的版本），「版本太新」那一包比它多一版（world/too-new.world.mjs；kit.spec.mjs 有驗）。
  // 以後打包檔升版，這一句的數字跟著走——升版不是功能壞了，這一條不該紅
  const base = await request.get(packUrl('base'));
  expect(base.status(), '基本世界那一包的狀態碼').toBe(200);
  const tooNew = (await base.json()).meta.version + 1;
  expect(Number.isInteger(tooNew), `「版本太新」那一包的版本是整數（算出來是 ${tooNew}）`).toBe(true);
  await failsBothWays(page, packUrl('too-new'), `更新失敗：打包檔版本 ${tooNew} 比 App 新，先更新 App。`);
});

test.describe('網址上沒有那個檔', () => {
  // 伺服器回 404 時 Chrome 自己會在主控台印一筆「Failed to load resource: the server responded with a status of 404」，頁面的程式接不到、也關不掉：只放行這一筆——
  // 樣式寫到那個檔的網址（訊息後面接著「（資源 網址）」，中文檔名在網址裡是編碼過的），別的資源 404 照樣算錯
  test.use({ allowedErrors: [new RegExp(`Failed to load resource: the server responded with a status of 404 .*（資源 http://127\\.0\\.0\\.1:\\d+/${encodeURI(MISSING_PACK).replace(/\./g, '\\.')}）$`)] });

  test('更新失敗——網址打錯、伺服器上沒有那個檔：寫「HTTP 404」；有旅程時原本的旅程還在', async ({ page }) => {
    await failsBothWays(page, `${origin()}/${MISSING_PACK}`, '更新失敗：HTTP 404。');
  });
});

test.describe('連不上', () => {
  // 連一個沒人在聽的埠，Chrome 自己會在主控台印一筆「Failed to load resource: net::ERR_CONNECTION_REFUSED」，頁面的程式接不到、也關不掉：只放行這一筆——
  // 樣式寫到那一包的網址（埠每次不同），別的資源連不上照樣算錯
  test.use({ allowedErrors: [/Failed to load resource: net::ERR_CONNECTION_REFUSED（資源 http:\/\/127\.0\.0\.1:\d+\/base\.json）$/] });

  test('更新失敗——連不上桌機：寫白話的「連不上桌機，或這台裝置沒有網路」，不帶瀏覽器的英文；有旅程時原本的旅程還在', async ({ page }) => {
    const url = `http://127.0.0.1:${await deadPort()}/base.json`;
    await failsBothWays(page, url, '更新失敗：連不上桌機，或這台裝置沒有網路。');
  });
});
