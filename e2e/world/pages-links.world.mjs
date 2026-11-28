// 「地圖」「路線」連結用的世界（e2e/pages-links.spec.mjs、e2e/now-links.spec.mjs 收這一包）：基本世界的店座標全是「不可信」的那一種（連結一律用店名查），
// 兩個區之間也沒有車可以搭；這裡補上另外幾種——座標可信的店（連結用經緯度）、座標不可信但知識庫寫了 Google Maps 查詢字的店、兩區之間要搭車的一段。
// 一個假的湖鎮、兩天的旅程：第一天都在鎮上（走路），第二天去湖區（從住宿搭車過去、傍晚搭車回鎮上吃晚餐）。資料全是編的。
// 排成什麼樣跑 node e2e/world/_dump.mjs pages-links 看（.e2e/dump/pages-links.txt）。
import { poi, museum, store, cafe, food, hours, home, day, want, makeWorld, tripOf, packSpec, COUNTRY, at } from './_kit.mjs';

// === 需修改 ===
/** 兩天：週四、週五。 */
export const D1 = '2027-06-10'; export const D2 = '2027-06-11';
/** 打包時間（寫死）。 */
export const PACKED_AT = '2027-06-01T12:00:00.000Z';
export const TRIP_ID = 'e2e-pages-links';
export const TRIP_NAME = '湖鎮兩日';
export const CITY_NAME = '湖鎮';
/** 兩區之間搭車：車程與走去搭車的分鐘（知識庫 zones.json 連結的寫法）。畫面上那一段寫成「車 20 分、走 6 分」。 */
export const RIDE = { rideMin: 20, walkMin: 6 };
/** 湖區在鎮上東邊五公里：走路要 82 分，超過 30 分又有車可以搭，App 就排成搭車。 */
const LAKE_X = 5000;
// === 需修改（以上）===

const LUNCH = hours('11:00', '14:30');
const DINNER = hours('17:00', '22:00');

/** 每一家店（P.<鍵>.name_zh 是畫面上的店名）。座標可不可信在下面的 TRUSTED。 */
export const P = {
  // 鎮上（第一天）
  hall: museum('hall', '展覽館', [500, 0], { dwellMin: 90 }),
  // 座標不可信、知識庫寫了 Google Maps 的查詢字：連結用這一句
  noodle: food('noodle', '麵店', [650, 120], { hours: LUNCH, meals: { lunch: true }, maps_query: '麵店 湖鎮本店' }),
  // 座標不可信、沒寫查詢字：連結用「店名＋城市名」
  kiosk: store('kiosk', '雜貨舖', [520, 300]),
  teahouse: cafe('teahouse', '茶館', [300, 420], { dwellMin: 60, hours: hours('10:00', '20:00') }),
  dinnerT: food('dinner-town', '鎮上晚餐', [150, 300], { hours: DINNER, dwellMin: 90, meals: { dinner: true } }),
  // 湖區（第二天）
  pier: poi('pier', '湖畔碼頭', [LAKE_X, 0], { category: 'garden', zoneId: 'lake', dwellMin: 90, hours: hours('09:00', '19:00') }),
  lakeLunch: food('lake-lunch', '湖畔食堂', [LAKE_X + 150, 80], { zoneId: 'lake', hours: LUNCH, meals: { lunch: true } }),
  lakeCafe: cafe('lake-cafe', '湖畔咖啡', [LAKE_X + 80, -160], { zoneId: 'lake', dwellMin: 60, hours: hours('10:00', '20:00') }),
  // 鎮上（第二天晚上回來吃）
  dinnerT2: food('dinner-town-2', '鎮上晚餐二', [-150, 250], { hours: DINNER, dwellMin: 90, meals: { dinner: true } }),
};

/** 座標可信的店（打包檔裡 coordConfidence 寫成 exact）：連結用經緯度。其餘的店照基本世界，是不可信的那一種。 */
export const TRUSTED = [P.hall, P.teahouse, P.dinnerT, P.pier, P.lakeLunch, P.lakeCafe, P.dinnerT2];

/** 一家店（或住宿）的經緯度寫成連結裡的樣子：小數五位、逗號分隔（跟 App 的寫法同一種：src/ui/maps.js coordQuery）。 */
export function latLng(p) {
  const c = at(p.xy[0], p.xy[1]);
  return `${c.lat.toFixed(5)},${c.lng.toFixed(5)}`;
}

const HOME = home('湖鎮旅館');
/** 住宿的經緯度（連結裡出門那一段的起點）。 */
export const HOME_LATLNG = latLng(HOME);

// 這個世界不測早餐：國家層不放早餐段（App 就不排早餐、沒有早餐卡，也沒有「今天沒排早餐」）
const COUNTRY_NO_BREAKFAST = { ...COUNTRY, mealSlots: { lunch: COUNTRY.mealSlots.lunch, dinner: COUNTRY.mealSlots.dinner } };

export const WORLD = makeWorld({
  id: 'e2e-lake-town', name: CITY_NAME, pois: Object.values(P), home: HOME, country: COUNTRY_NO_BREAKFAST,
  zones: {
    zones: {
      center: { name_zh: '鎮上', environment: 'town', ...at(0, 0), keywords: ['鎮上'] },
      lake: { name_zh: '湖區', environment: 'town', ...at(LAKE_X, 0), keywords: ['湖區'] },
    },
    links: { 'center|lake': { ...RIDE } },
  },
});

/** 兩天各勾哪幾站。 */
export const PICKS = {
  [D1]: [P.hall, P.noodle, P.kiosk, P.teahouse, P.dinnerT],
  [D2]: [P.pier, P.lakeLunch, P.lakeCafe, P.dinnerT2],
};

export const TRIP = tripOf(WORLD, {
  id: TRIP_ID, name: TRIP_NAME,
  days: [day(D1, PICKS[D1].map((p) => want(p)), { anchor: P.hall }), day(D2, PICKS[D2].map((p) => want(p)), { anchor: P.pier })],
});

export default packSpec(WORLD, TRIP, {
  generatedAt: PACKED_AT,
  // 打包工具把測試知識庫的座標一律標成不可信（e2e/world/_pack.mjs 寫的 confidence 是 'e2e'）；這裡把 TRUSTED 那幾家改成查到店本身的那一種
  patch: (pack) => {
    const trusted = new Set(TRUSTED.map((p) => p.id));
    for (const p of pack.pois) if (trusted.has(p.id)) p.coordConfidence = 'exact';
  },
});
