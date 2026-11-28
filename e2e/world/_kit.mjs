// 假世界的積木：造一家店、造一天、走路矩陣、座標。這一檔只有純資料與小函式，不 import src/——
// 各支 spec 可以直接 import 世界檔（<名字>.world.mjs）拿店名、日期來斷言，不會把引擎拖進 Playwright 的行程。
// 把世界變成打包檔是 _pack.mjs 的事（照桌機打包的同一條路：迷你知識庫資料夾 → tools/pack.mjs）。
// 資料一律是編的（「晚餐店甲」「街區乙」這種），不抄知識庫、旅程檔、打包檔的任何一筆：app 是公開倉庫。
//
// 世界檔（e2e/world/<名字>.world.mjs）的形狀：export default 一個物件，伺服器開跑時產生成 <名字>.json——
//   { city, country, zones, pois, walk, trip, generatedAt, patch? }   一份打包檔的原料（下面的 makeWorld、tripOf 幫忙組）
//   { text }                                                          原樣寫出去的文字（給「回來的不是打包檔」那種測試）
// 檔名前面有底線的（_kit、_pack、_dump）不是世界檔。

// === 需修改 ===
/** 假城市的中心（住宿就放在這裡）：座標是編的，不是哪一個真的地方。 */
export const ORIGIN = Object.freeze({ lat: 35, lng: 135 });
/** 走路分鐘的算法跟 App 沒有矩陣時的估法同一組數字（src/rules.json 的 detourFactor 1.3、walkingMPerMin 80）：直線公尺 ×1.3 ÷80，無條件進位。 */
export const WALK_DETOUR = 1.3;
export const WALK_M_PER_MIN = 80;
// === 需修改（以上）===

const M_PER_DEG = (Math.PI / 180) * 6371000;
const round6 = (n) => Math.round(n * 1e6) / 1e6;

/** 以 ORIGIN 為原點、往東 x 公尺、往北 y 公尺的那一點 → { lat, lng }（六位小數，約 0.1 公尺）。 */
export function at(x, y, origin = ORIGIN) {
  return { lat: round6(origin.lat + y / M_PER_DEG), lng: round6(origin.lng + x / (M_PER_DEG * Math.cos((origin.lat * Math.PI) / 180))) };
}

/** 兩點（[x, y] 公尺）之間走幾分：直線 ×1.3 ÷80、無條件進位，最少 1 分。同一點是 0。 */
export function walkMinOf(a, b) {
  const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
  return d === 0 ? 0 : Math.max(1, Math.ceil((d * WALK_DETOUR) / WALK_M_PER_MIN));
}

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
/**
 * 營業時間（知識庫的結構化寫法）：hours('09:00', '18:00') 每天同一段；第三個參數是公休的星期（['mon']）。
 * 兩段的寫法：hours([['11:00', '14:00'], ['17:00', '22:00']])。
 */
export function hours(open, close, closed = []) {
  const list = Array.isArray(open) ? open : [[open, close]];
  const off = Array.isArray(open) ? (close ?? []) : closed;
  return Object.fromEntries(DAYS.map((d) => [d, off.includes(d) ? [] : list.map((x) => [...x])]));
}

/**
 * 造一家店（知識庫的一筆）。id 用小寫英數與連字號（App 讀進去會把 id 轉成小寫，一開始就寫小寫才不會對不上）；
 * name 是畫面上看得到的店名；xy 是它在哪（[往東幾公尺, 往北幾公尺]，以住宿為原點）；over 是其餘欄位，照知識庫的寫法：
 *   category（店型鍵，見 src/data/schema.js CATEGORIES）、hours（上面的 hours()）、dwellMin（停留幾分）、highlight（一句簡介）、
 *   meals（能當哪一餐：{ breakfast: '一句說明', lunch: true }；{}＝不是吃正餐的地方）、item（品項小標）、samePlace（同一處的另一筆的 id）、
 *   curated: false（挖寶型：引擎不主動排、走廊清單照列）、guide: { intro }（導讀的那一句，有的話畫面用它當簡介）……
 * 沒寫的由 App 照店型推（腳的負荷、是不是恢復站、預設停留）。
 */
export function poi(id, name, xy, over = {}) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error(`店的 id 要是小寫英數與連字號：${id}`);
  return { id, name_zh: name, name_local: name, zoneId: 'center', hours: hours('09:00', '22:00'), highlight: `${name}的簡介`, ...over, xy: [...xy] };
}

// 各種店型的捷徑（都只是 poi() 帶好店型與常用的預設；要改什麼寫在 over）
/** 景點（街區：整段都在走，腳的負荷係數 1，預設待 30 分）。 */
export const street = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'street', dwellMin: 30, ...over });
/** 博物館（慢走參觀，係數 0.5）。 */
export const museum = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'museum', dwellMin: 60, hours: hours('09:00', '17:00'), ...over });
/** 一般的店（站著逛，係數 0）。 */
export const store = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'store', dwellMin: 30, hours: hours('10:00', '20:00'), ...over });
/** 古著店（非主題日一天最多兩家；會出「或 B」的店型之一）。 */
export const vintage = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'vintage', dwellMin: 60, hours: hours('11:00', '20:00'), ...over });
/** 咖啡廳（恢復站；非主題日一天最多兩家；meals: {}＝不是吃正餐的地方）。 */
export const cafe = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'cafe', dwellMin: 45, hours: hours('09:00', '21:00'), meals: {}, ...over });
/** 吃的店：meals 預設午餐晚餐都能當（{ lunch: true, dinner: true }）。 */
export const food = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'food', dwellMin: 60, hours: hours([['11:00', '14:30'], ['17:00', '22:00']]), meals: { lunch: true, dinner: true }, ...over });
/** 早餐店：只當早餐（meals.breakfast 是一句說明，畫面寫成「可以當早餐：…」）。 */
export const breakfastShop = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'food', dwellMin: 30, hours: hours('07:00', '10:30'), meals: { breakfast: `${name}的早餐` }, ...over });
/** 酒吧（夜間站：待到 20:00 以後才算；meals: {}＝不能當晚餐。能當晚餐的居酒屋自己寫 meals: { dinner: '一句說明' }）。 */
export const bar = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'bar', dwellMin: 120, hours: hours('18:30', '24:00'), meals: {}, ...over });
/** 藥妝（購物類；通常帶 item：為了買某樣東西才去的店）。 */
export const drugstore = (id, name, xy, over = {}) => poi(id, name, xy, { category: 'drugstore', dwellMin: 15, hours: hours('09:00', '22:00'), ...over });

/** 旅程檔一天的一筆勾選。 */
export const want = (poiOrId, over = {}) => ({ poiId: idOf(poiOrId), priority: 'want', ...over });
export const must = (poiOrId, over = {}) => ({ poiId: idOf(poiOrId), priority: 'must', ...over });
export const maybe = (poiOrId, over = {}) => ({ poiId: idOf(poiOrId), priority: 'maybe', ...over });
const idOf = (p) => (typeof p === 'string' ? p : p.id);

/**
 * 造一天：day('2027-03-11', [want(A), want(B)], { anchor: A })。
 * over：type（預設 'normal'）、anchor（主行程：一家店或它的 id）、designated（指定站的 id 陣列）、
 *   earlyDay＋departHM（早起日與幾點出門——旅程第 3 天起 App 預設 11:00 才出門，要 9:00 就標 earlyDay: true, departHM: '09:00'）……照旅程檔的寫法原樣放進去。
 */
export function day(date, picks = [], over = {}) {
  const { anchor, ...rest } = over;
  return { date, type: 'normal', ...(anchor ? { anchor: { poiId: idOf(anchor) } } : {}), ...rest, picks: picks.map((p) => (p && p.poiId ? p : want(p))) };
}

/**
 * 走路矩陣（知識庫的 walk.json）：每一對點各一筆 { min, m }，雙向都寫。points＝[{ id, xy }]（住宿也放進來，id 就是住宿那一筆的 id）。
 * overrides＝{ 'a|b': 分鐘 }：指定某一對走幾分（兩個方向一起改），用來做「地圖上很近、走起來很遠」那種情況。
 */
export function walkMatrix(points, overrides = {}) {
  const pairs = {};
  for (const a of points) for (const b of points) {
    if (a.id === b.id) continue;
    const d = Math.hypot(a.xy[0] - b.xy[0], a.xy[1] - b.xy[1]);
    pairs[`${a.id}|${b.id}`] = { min: walkMinOf(a.xy, b.xy), m: Math.round(d * WALK_DETOUR) };
  }
  for (const [key, min] of Object.entries(overrides)) {
    const [a, b] = key.split('|');
    for (const k of [`${a}|${b}`, `${b}|${a}`]) {
      if (!pairs[k]) throw new Error(`走路矩陣沒有這一對：${k}`);
      pairs[k] = { ...pairs[k], min };
    }
  }
  return pairs;
}

/** 預設的國家層：三餐的時段（有早餐段）、夜間時段；夏季月份留空（不測「夏天中午會曬」）。跟 app/test/ui/_world.js 的 JP 同一組數字。 */
export const COUNTRY = Object.freeze({
  id: 'e2e', name_zh: '假國',
  mealSlots: { breakfast: ['07:00', '10:00'], lunch: ['11:30', '13:30'], dinner: ['18:00', '20:30'] },
  nightSlot: ['20:00', '24:00'],
  climate: { summerMonths: [] },
  utcOffsetMin: 540,
});

/** 住宿（旅程檔 homeBases 的那一筆）：預設在原點。 */
export function home(name = '假日旅館', xy = [0, 0], over = {}) {
  return { id: 'home', name_zh: name, zoneId: 'center', ...at(xy[0], xy[1]), ...over, xy: [...xy] };
}

/**
 * 組一個世界（城市＋國家層＋區＋店＋走路矩陣）：makeWorld({ id, name, pois, home, country?, zones?, walkOverrides? })。
 * 只有一區 center（鎮上）；要多區自己給 zones（知識庫 zones.json 的形狀 { zones, links }）。走路矩陣照座標算（walkMatrix），含住宿。
 */
export function makeWorld({ id, name, pois, home: homeBase = home(), country = COUNTRY, zones = null, walkOverrides = {} }) {
  const ids = new Set();
  for (const p of pois) { if (ids.has(p.id)) throw new Error(`店的 id 重複：${p.id}`); ids.add(p.id); }
  return {
    city: { id, name_zh: name, name_local: name, countryId: country.id ?? 'e2e', center: { ...ORIGIN }, bboxKm: 5, notes: '端對端測試用的假城市，座標與店都是編的' },
    country,
    zones: zones ?? { zones: { center: { name_zh: '鎮上', environment: 'town', ...ORIGIN, keywords: ['鎮上'] } }, links: {} },
    pois,
    home: homeBase,
    walk: { pairs: walkMatrix([{ id: homeBase.id, xy: homeBase.xy }, ...pois.map((p) => ({ id: p.id, xy: p.xy }))], walkOverrides) },
  };
}

/**
 * 一趟旅程（旅程檔的形狀）：tripOf(world, { id, name, days, ...其餘旅程檔欄位 })。住宿用世界裡的那一間；picks 裡的 id 要在世界裡找得到。
 */
export function tripOf(world, { id, name, days, ...rest }) {
  const known = new Set(world.pois.map((p) => p.id));
  for (const d of days) for (const p of d.picks ?? []) if (!known.has(p.poiId)) throw new Error(`${d.date} 勾的 ${p.poiId} 不在這個世界裡`);
  const { xy, ...homePoi } = world.home;
  return { id, name, cityId: world.city.id, cityName: world.city.name_zh, party: 1, homeBases: [{ poi: homePoi }], ...rest, days };
}

/** 世界＋旅程＋打包時間 → 世界檔 export default 的那個物件。generatedAt 要寫死（每次產生的打包檔才會一個位元組都不差）。 */
export function packSpec(world, trip, { generatedAt, patch = null } = {}) {
  if (typeof generatedAt !== 'string' || Number.isNaN(Date.parse(generatedAt))) throw new Error('packSpec：generatedAt 要給一個寫死的 ISO 時間');
  const { home: _home, ...kb } = world;
  return { ...kb, trip, generatedAt, ...(patch ? { patch } : {}) };
}

const DOW = ['日', '一', '二', '三', '四', '五', '六'];
/** '2027-03-11' → '3/11（四）'：畫面上日期標題的寫法（跟 src/ui/dom.js dateLabel 同一個格式）。 */
export function dateLabel(date) {
  const [y, m, d] = String(date).split('-').map(Number);
  return `${m}/${d}（${DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}）`;
}
