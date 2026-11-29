// 地基自檢：這個專案加在範本上的四樣東西真的有作用——時鐘釘得住、service worker 預設擋得掉、假世界的打包檔都產生了、測試伺服器的埠不會是 Chrome 不准連的。
// 其他 spec 都靠這四樣（日期、不會被 sw 重新整理、收得到包、開得了頁）；它們壞掉的話別的測試會紅在看不出原因的地方，這裡先紅、訊息講得出是哪一樣。
// selftest.spec.mjs 是範本的自檢（主控台錯誤抓不抓得到），這一支是 Trip Pilot 自己的。改了 fixtures.mjs、playwright.config.mjs、server.mjs、world/ 之後這一支要還是綠的。
import { test, expect, reloadOk, newWatchedContext, setNow, DEFAULT_NOW } from './fixtures.mjs';
import { UNSAFE_PORTS } from '../playwright.config.mjs';
import { openApp, origin, packUrl, listBriefs, BASE } from './helpers.mjs';
import * as SECOND from './world/second.world.mjs';
import * as NEWER from './world/base-newer.world.mjs';

/** 頁面裡的「現在」，寫成 'YYYY-MM-DD HH:MM'（頁面的時區）。 */
const nowInPage = (page) => page.evaluate(() => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
});

test('地基：時鐘釘在預設的時刻，計時器照常走；重新整理後還是；setNow 換得掉，另開的環境跟著同一個時刻', async ({ page, browser }) => {
  await openApp(page);
  expect(await nowInPage(page), '開頁之後頁面裡的現在').toBe(DEFAULT_NOW);
  // 釘住的只有 Date：等一個 40 毫秒的計時器（它要真的會響），前後的 Date.now() 一樣
  const ticks = await page.evaluate(() => new Promise((resolve) => { const before = Date.now(); setTimeout(() => resolve({ fired: true, moved: Date.now() - before }), 40); }));
  expect(ticks, '計時器照常走、Date 不動').toEqual({ fired: true, moved: 0 });

  await reloadOk(page);
  expect(await nowInPage(page), '重新整理之後').toBe(DEFAULT_NOW);

  const later = `${BASE.D2} 10:00`;
  await setNow(page, later);
  expect(await nowInPage(page), 'setNow 之後，開著的頁當場換').toBe(later);
  await reloadOk(page);
  expect(await nowInPage(page), 'setNow 之後重新整理').toBe(later);

  const other = await newWatchedContext(browser);
  const page2 = await other.context.newPage();
  await openApp(page2);
  expect(await nowInPage(page2), '另開的環境釘在這個測試現在的時刻').toBe(later);
});

test('地基：service worker 預設被擋掉——App 印一句註冊失敗的警告、沒有任何註冊', async ({ page }) => {
  const warnings = [];
  page.on('console', (msg) => { if (msg.type() === 'warning') warnings.push(msg.text()); });
  await openApp(page);
  // 擋掉時 App 的註冊會落空、印這一句（src/main.js）；放行的話不會有這一句，下面就等不到
  await expect.poll(() => warnings.some((w) => w.includes('service worker 註冊失敗')), { message: '擋掉 service worker 時 App 印的那一句警告' }).toBe(true);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), '註冊了幾個 service worker').toBe(0);
});

test('地基：伺服器供應每一個世界檔產生的檔——基本世界、改過重打的、第二趟、版本太新的、不是 JSON 的；需求單的資料夾讀得到', async ({ request }) => {
  const get = async (name) => { const res = await request.get(packUrl(name)); expect(res.status(), `${name}.json 的狀態碼`).toBe(200); return res; };
  const base = await (await get('base')).json();
  expect(base.meta, '基本世界那一包的 meta').toMatchObject({ format: 'trip-pilot-pack', tripId: BASE.TRIP_ID, generatedAt: BASE.PACKED_AT, poiCount: Object.keys(BASE.P).length });
  expect(base.trip.name).toBe(BASE.TRIP_NAME);
  expect(base.trip.days.map((d) => d.date), '基本世界的四天').toEqual([BASE.D1, BASE.D2, BASE.D3, BASE.D4]);

  const newer = await (await get('base-newer')).json();
  expect(newer.meta, '改過重打的那一包：同一趟、打包時間比較晚').toMatchObject({ tripId: BASE.TRIP_ID, generatedAt: NEWER.PACKED_AT });
  expect(newer.meta.generatedAt > base.meta.generatedAt).toBe(true);
  expect(newer.trip.days[2].picks.map((p) => p.poiId), '第三天少了那一站').not.toContain(NEWER.REMOVED.id);

  const second = await (await get('second')).json();
  expect(second.meta, '第二趟：另一個旅程 id').toMatchObject({ tripId: SECOND.TRIP_ID, generatedAt: SECOND.PACKED_AT });
  expect(second.trip.name).toBe(SECOND.TRIP_NAME);

  const tooNew = await (await get('too-new')).json();
  expect(tooNew.meta.version, '版本太新的那一包比基本世界多一版').toBe(base.meta.version + 1);

  const notJson = await (await get('not-json')).text();
  expect(() => JSON.parse(notJson), '不是 JSON 的那個檔').toThrow();

  expect(Array.isArray(await listBriefs()), '需求單的資料夾讀得到').toBe(true);
});

test('地基：這一輪測試伺服器的埠不是 Chrome 不准連的（要埠的邏輯由 selftest.spec.mjs 最後一條查）', async () => {
  // 這一條不開頁：設定檔（playwright.config.mjs 的 pickPort）要到表上的埠會再要一個，這裡看的是這一輪實際拿到的那一個
  const serverPort = Number(new URL(origin()).port);
  expect(Number.isInteger(serverPort) && serverPort > 0, `這一輪測試伺服器的埠（${serverPort}）是一個正整數`).toBe(true);
  expect(UNSAFE_PORTS.includes(serverPort), `這一輪測試伺服器的埠（${serverPort}）不是 Chrome 不准連的`).toBe(false);
});
