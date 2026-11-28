// 「地圖」「路線」「Google Maps 路線」三種連結連到哪（原話 #157：從程式轉到 Google Maps 看路線）：
//   規劃頁每一站的「地圖」（查這家店）、每一段的「路線」（上一站 → 下一站；出門那一段從住宿出發）、現場頁下一站卡的「Google Maps 路線」（不帶起點＝從現在位置出發）。
// 店在 Google Maps 要怎麼查有三種：座標可信的用經緯度、座標不可信但知識庫寫了查詢字的用那一句、其餘用「店名 城市名」；這一段搭車就是大眾運輸、其餘走路。
// 基本世界的店座標都是不可信的那一種；另外三種在 e2e/world/pages-links.world.mjs（兩個區、要搭車的一段、座標可信的店、寫了查詢字的店）。
// 連結不真的連出去：按下去的那一次把 google.com 的請求在瀏覽器裡接住、回一張空白頁，只驗新分頁開的是哪個網址。
import { test, expect } from './fixtures.mjs';
import { openApp, loadPack, startWithPack, gotoTab, dayBlock, stopCard, expectDay, stopNames, T, BASE } from './helpers.mjs';
import * as L from './world/pages-links.world.mjs';

const { P, D1 } = BASE;

// === 需修改 ===
/** Google Maps 的連結寫法（Google Maps URLs：search 查一個地點、dir 查路線；不給 origin 就從裝置現在位置出發）。 */
const SEARCH = 'https://www.google.com/maps/search/?api=1';
const DIR = 'https://www.google.com/maps/dir/?api=1';
const MAP = '地圖';
const ROUTE = '路線';
const NOW_ROUTE = 'Google Maps 路線';
/** 基本世界住宿的經緯度（假城市的中心，e2e/world/_kit.mjs ORIGIN），連結裡寫小數五位。 */
const BASE_HOME = '35.00000,135.00000';
// === 需修改（以上）===

const enc = encodeURIComponent;
/** 「地圖」連到哪：查 query 這個地點。 */
const mapUrl = (query) => `${SEARCH}&query=${enc(query)}`;
/** 「路線」連到哪：from → to，mode 是 'walking'（走路）或 'transit'（大眾運輸）；from 不給就不帶起點。 */
const routeUrl = ({ from = null, to, mode }) => `${DIR}${from ? `&origin=${enc(from)}` : ''}&destination=${enc(to)}&travelmode=${mode}`;

/** 某一張站卡上的「地圖」。 */
const mapLink = (page, date, name) => stopCard(page, date, name).getByRole('link', { name: MAP, exact: true });
/** 某一張站卡下面「到下一站」那一行的「路線」（legText 是那一行開頭的字，例「↓ 走 8 分」）。 */
const legLink = (page, date, name, legText) => stopCard(page, date, name).getByText(legText).getByRole('link', { name: ROUTE, exact: true });
/** 出門那一行的「路線」（departText 例「↓ 09:00 出門，走 3 分」）。 */
const departLink = (page, date, departText) => dayBlock(page, date).getByText(departText).getByRole('link', { name: ROUTE, exact: true });

/** 測試接住連出去的請求時回的那一頁的標題（拿來確認新分頁沒有真的連到 Google）。 */
const FAKE_TITLE = '測試接住的 Google Maps';

/** 把連出去的請求接在瀏覽器裡（不真的連到 Google）、按那顆連結，回新開的那個分頁。 */
async function openInNewTab(page, link) {
  await page.context().route('https://www.google.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: `<!doctype html><title>${FAKE_TITLE}</title>` }));
  const [popup] = await Promise.all([page.waitForEvent('popup', { timeout: 8000 }), link.click()]);
  await expect(popup, '新分頁拿到的是測試接住的那一頁（沒有真的連到 Google）').toHaveTitle(FAKE_TITLE);
  return popup;
}

test('規劃頁（基本世界，店的座標不可信）：每一站的「地圖」用「店名 城市名」查；每一段的「路線」從上一站到下一站、走路；出門那一段從住宿的經緯度出發；按了開在新分頁', async ({ page }) => {
  await startWithPack(page);
  const q = (p) => `${p.name_zh} ${BASE.CITY_NAME}`;

  // 每一站的「地圖」
  for (const p of [P.bfA, P.museum, P.lunchA, P.barA]) {
    await expect(mapLink(page, D1, p.name_zh), `${p.name_zh} 的「地圖」`).toHaveAttribute('href', mapUrl(q(p)));
    await expect(mapLink(page, D1, p.name_zh), `${p.name_zh} 的「地圖」開在新分頁`).toHaveAttribute('target', '_blank');
  }
  // 出門那一段：從住宿到第一站
  await expect(departLink(page, D1, '↓ 09:00 出門，走 3 分'), '出門那一段的「路線」').toHaveAttribute('href', routeUrl({ from: BASE_HOME, to: q(P.bfA), mode: 'walking' }));
  // 站與站之間：上一站 → 下一站
  await expect(legLink(page, D1, P.bfA.name_zh, '↓ 走 8 分'), '早餐店甲 → 博物館').toHaveAttribute('href', routeUrl({ from: q(P.bfA), to: q(P.museum), mode: 'walking' }));
  await expect(legLink(page, D1, P.museum.name_zh, '↓ 走 6 分'), '博物館 → 午餐店甲').toHaveAttribute('href', routeUrl({ from: q(P.museum), to: q(P.lunchA), mode: 'walking' }));
  await expect(legLink(page, D1, P.museum.name_zh, '↓ 走 6 分'), '「路線」開在新分頁').toHaveAttribute('target', '_blank');
  // 最後一站後面沒有路線；整天的連結數目：每站一顆「地圖」、每一段（含出門那一段）一顆「路線」
  await expect(stopCard(page, D1, P.barA.name_zh).getByRole('link', { name: ROUTE, exact: true }), '最後一站後面沒有「路線」').toHaveCount(0);
  const stops = (await stopNames(page, D1)).length;
  await expect(dayBlock(page, D1).getByRole('link', { name: MAP, exact: true }), '第一天每站一顆「地圖」').toHaveCount(stops);
  await expect(dayBlock(page, D1).getByRole('link', { name: ROUTE, exact: true }), '第一天每一段（含出門那一段）一顆「路線」').toHaveCount(stops);

  // 按下去：開一個新分頁到那個網址，原本這一頁還在規劃頁
  const popup = await openInNewTab(page, mapLink(page, D1, P.museum.name_zh));
  await expect(popup, '「地圖」開的新分頁').toHaveURL(mapUrl(q(P.museum)));
  await popup.close();
  const popup2 = await openInNewTab(page, legLink(page, D1, P.museum.name_zh, '↓ 走 6 分'));
  await expect(popup2, '「路線」開的新分頁').toHaveURL(routeUrl({ from: q(P.museum), to: q(P.lunchA), mode: 'walking' }));
  await popup2.close();
  await expect(page.getByRole('heading', { level: 1, name: BASE.TRIP_NAME, exact: true }), '原本那一頁沒有被換掉').toBeVisible();
});

test('規劃頁（湖鎮兩日）：座標可信的店用經緯度、知識庫寫了查詢字的店用那一句、其餘用「店名 城市名」；要搭車的那一段寫「車 N 分、走 N 分」、路線是大眾運輸', async ({ page }) => {
  await startWithPack(page, 'pages-links', L.TRIP_NAME);
  const n = (p) => p.name_zh;
  const ride = `車 ${L.RIDE.rideMin} 分、走 ${L.RIDE.walkMin} 分`;

  // 第一天都在鎮上：茶館（座標可信）→ 雜貨舖（不可信、沒寫查詢字）→ 麵店（不可信、寫了查詢字）→ 展覽館（可信）→ 鎮上晚餐
  await expectDay(page, L.D1, [L.P.teahouse, L.P.kiosk, L.P.noodle, L.P.hall, L.P.dinnerT].map(n));
  await expect(mapLink(page, L.D1, n(L.P.teahouse)), '座標可信：用經緯度').toHaveAttribute('href', mapUrl(L.latLng(L.P.teahouse)));
  await expect(mapLink(page, L.D1, n(L.P.kiosk)), '座標不可信、沒寫查詢字：店名＋城市名').toHaveAttribute('href', mapUrl(`${n(L.P.kiosk)} ${L.CITY_NAME}`));
  await expect(mapLink(page, L.D1, n(L.P.noodle)), '座標不可信、寫了查詢字：用那一句').toHaveAttribute('href', mapUrl(L.P.noodle.maps_query));
  await expect(mapLink(page, L.D1, n(L.P.hall)), '展覽館（座標可信）的「地圖」').toHaveAttribute('href', mapUrl(L.latLng(L.P.hall)));
  await expect(departLink(page, L.D1, '↓ 09:51 出門，走 9 分'), '出門：住宿 → 茶館').toHaveAttribute('href', routeUrl({ from: L.HOME_LATLNG, to: L.latLng(L.P.teahouse), mode: 'walking' }));
  await expect(legLink(page, L.D1, n(L.P.teahouse), '↓ 走 5 分'), '茶館 → 雜貨舖').toHaveAttribute('href', routeUrl({ from: L.latLng(L.P.teahouse), to: `${n(L.P.kiosk)} ${L.CITY_NAME}`, mode: 'walking' }));
  await expect(legLink(page, L.D1, n(L.P.kiosk), '↓ 走 4 分'), '雜貨舖 → 麵店').toHaveAttribute('href', routeUrl({ from: `${n(L.P.kiosk)} ${L.CITY_NAME}`, to: L.P.noodle.maps_query, mode: 'walking' }));
  await expect(legLink(page, L.D1, n(L.P.noodle), '↓ 走 4 分'), '麵店 → 展覽館').toHaveAttribute('href', routeUrl({ from: L.P.noodle.maps_query, to: L.latLng(L.P.hall), mode: 'walking' }));

  // 第二天去湖區：從住宿搭車過去、在湖區走路、傍晚搭車回鎮上
  await expectDay(page, L.D2, [L.P.lakeCafe, L.P.pier, L.P.lakeLunch, L.P.dinnerT2].map(n));
  await expect(dayBlock(page, L.D2).getByText(`↓ 09:34 出門，${ride}`), '出門那一段要搭車').toBeVisible();
  await expect(departLink(page, L.D2, `↓ 09:34 出門，${ride}`), '搭車那一段：大眾運輸').toHaveAttribute('href', routeUrl({ from: L.HOME_LATLNG, to: L.latLng(L.P.lakeCafe), mode: 'transit' }));
  await expect(legLink(page, L.D2, n(L.P.lakeCafe), '↓ 走 3 分'), '湖區裡走路').toHaveAttribute('href', routeUrl({ from: L.latLng(L.P.lakeCafe), to: L.latLng(L.P.pier), mode: 'walking' }));
  await expect(legLink(page, L.D2, n(L.P.lakeLunch), `↓ ${ride}`), '搭車回鎮上').toHaveAttribute('href', routeUrl({ from: L.latLng(L.P.lakeLunch), to: L.latLng(L.P.dinnerT2), mode: 'transit' }));
});

test('現場頁的「Google Maps 路線」：不帶起點（從現在位置出發）、目的地是下一站；要搭車的那一段是大眾運輸；按了開在新分頁', async ({ page }) => {
  await openApp(page);
  await loadPack(page, 'pages-links', L.TRIP_NAME);
  await gotoTab(page, T.tabs.now);
  const main = page.getByRole('main');
  const link = main.getByRole('link', { name: NOW_ROUTE, exact: true });
  const nextName = main.getByRole('heading', { level: 2 });
  const ride = `車 ${L.RIDE.rideMin} 分、走 ${L.RIDE.walkMin} 分`;

  // 第一天的第一站：茶館（座標可信），走路
  await expect(nextName, '第一天的下一站').toHaveText(L.P.teahouse.name_zh);
  await expect(link, '下一站是茶館').toHaveAttribute('href', routeUrl({ to: L.latLng(L.P.teahouse), mode: 'walking' }));
  await expect(link, '「Google Maps 路線」開在新分頁').toHaveAttribute('target', '_blank');

  // 換到第二天：第一站在湖區，要搭車
  await page.getByLabel('哪一天').selectOption(L.D2);
  await expect(nextName, '第二天的下一站').toHaveText(L.P.lakeCafe.name_zh);
  await expect(main.getByText(`${ride}　20:00 關`, { exact: true }), '下一站卡上寫搭車幾分、走幾分').toBeVisible();
  await expect(link, '搭車那一段').toHaveAttribute('href', routeUrl({ to: L.latLng(L.P.lakeCafe), mode: 'transit' }));

  // 按下去：新分頁開的是那個網址，現場頁還在
  const popup = await openInNewTab(page, link);
  await expect(popup, '「Google Maps 路線」開的新分頁').toHaveURL(routeUrl({ to: L.latLng(L.P.lakeCafe), mode: 'transit' }));
  await popup.close();
  await expect(nextName, '原本那一頁沒有被換掉').toHaveText(L.P.lakeCafe.name_zh);
});
