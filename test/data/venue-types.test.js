// 2026-12-05 加的五種店型：雜貨選物店（zakka）與館所四類（博物館 museum 照舊、美術館 artmuseum、海生館 aquarium、動物園 zoo）。
// 這裡釘：知識庫的 category 字串怎麼認（店型對照表 derive/category.json 的先後）、預設停留與腳的負荷、打包檔裡已經寫好的店型鍵照留、
// 各張「照店型管」的表有沒有列到（同類上限、逛店連跑、主題日、畫面上的中文名）。引擎怎麼排在 test/engine/venue-pass-by.test.js。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePoi, classifyCategory, CATEGORIES } from '../../src/data/schema.js';
import { SHOP_CATEGORIES, SAME_TYPE_CATEGORIES, SAME_TYPE_NAMES, SHOPPING_CATEGORIES } from '../../src/rules/_helpers.js';
import { THEME_DAY_CATEGORIES, normalizeBrief } from '../../src/data/brief.js';
import { CATEGORY, TEXT } from '../../src/ui/text.js';
import { themeCategoryOf } from '../../src/engine/trip.js';

const keyOf = (text) => classifyCategory(text).key;

test('雜貨選物店：category 字串含「雜貨選物」就是 zakka，括號裡寫什麼都一樣（放在會先抓走它的規則前面）；只認這四個字，「選物」「雜貨」「選品」照舊是一般的店', () => {
  for (const text of ['雜貨選物店', '雜貨選物店（北歐器物）', '雜貨選物', '雜貨選物店（附咖啡）', '雜貨選物店（工藝、體驗）', '雜貨選物店（週末市集常客）', '雜貨選物店（古著也有一點）', '雜貨選物店（文具、選品）']) {
    assert.equal(keyOf(text), 'zakka', text);
  }
  assert.equal(classifyCategory('雜貨選物店（北歐器物）').matched, '雜貨選物');
  for (const text of ['雜貨店', '選物店', '生活雜貨・選品', '文具（選物）', '選品店（雜貨）']) assert.equal(keyOf(text), 'store', text);
  assert.equal(keyOf('實用｜雜貨選物店地圖'), 'logistics', '交通與資訊的條目照舊先認走');
});

test('館所四類：海生館／水族館 → aquarium、動物園／動物公園 → zoo、美術館 → artmuseum、博物館與各種「○○館」（紀念館也是）→ museum；只寫「美術館附設的商店」照表會被認成美術館（已知行為），帶了店的字才是店', () => {
  for (const text of ['海生館', '水族館', '水族館（海豚表演）', '海生館（企鵝）']) assert.equal(keyOf(text), 'aquarium', text);
  for (const text of ['動物園', '動物園（夜間開放）', '動物公園']) assert.equal(keyOf(text), 'zoo', text);
  for (const text of ['美術館', '美術館（現代藝術）', '縣立美術館']) assert.equal(keyOf(text), 'artmuseum', text);
  for (const text of ['博物館', '博物館（市史）', '資料館', '記念館', '紀念館', '史料館', '展示館', '科學館', '文學館', '歷史博物館（常設展）']) assert.equal(keyOf(text), 'museum', text);
  // 一個字串同時有兩種：照表的先後（海生館 → 動物園 → 美術館 → 博物館）
  assert.equal(keyOf('動物園與水族館'), 'aquarium');
  assert.equal(keyOf('博物館・美術館'), 'artmuseum');
  // 12-08（主控的裁決 L9c 第 4 點）：一般的店不再認「附設的商店」「附設商店」這兩個字樣。所以館裡的店只寫「○○館附設的商店」，照表會被認成那一種館——
  // 這是已知行為：研究要把它當店收，category 得帶店的字（雜貨、文具、選品…），那幾個字在一般的店那一條、排在館所前面
  for (const text of ['美術館附設的商店', '美術館附設商店']) assert.equal(keyOf(text), 'artmuseum', text);
  assert.equal(keyOf('博物館附設的商店'), 'museum');
  assert.equal(keyOf('水族館附設商店'), 'aquarium');
  for (const text of ['美術館附設的商店（雜貨、文具）', '博物館附設的商店（選品）']) assert.equal(keyOf(text), 'store', text);
  assert.equal(keyOf('附設的商店'), 'other', '單寫這幾個字不是任何一類');
});

test('原本認得出來的字串照舊：古著店、唱片行、一般的店、庭園與公園、會場、咖啡廳、百貨、神社都沒有被新規則搶走', () => {
  const same = {
    '古著店（高階美式）': 'vintage', '古著店': 'vintage', '唱片行（黑膠）': 'record', '雜貨（生活選品）': 'store', '文具': 'store',
    '庭園': 'garden', '公園': 'garden', '會場（研討會）': 'venue', '昭和純喫茶（1954年創業）': 'cafe', '百貨公司（精品）': 'department',
    '神社': 'shrine', '寺院（國寶・臨濟宗）': 'temple', '坐下來的地方（海邊）': 'spot', '祭典': 'event', '交通｜觀光巴士': 'logistics', '火星': 'other',
  };
  for (const [text, key] of Object.entries(same)) assert.equal(keyOf(text), key, text);
});

test('預設停留與腳的負荷：雜貨選物店 45 分、係數 0（跟古著店一樣站著逛）、不是恢復站；博物館 60／美術館 75／海生館 150／動物園 150，係數都是 0.5；知識庫寫了停留就照知識庫', () => {
  const of = (category, over = {}) => normalizePoi({ name_zh: '某一家', category, ...over }).poi;
  const z = of('雜貨選物店（器物）');
  assert.deepEqual([z.category, z.dwellMin, z.walkFactor, z.recovery, z.walkAround], ['zakka', 45, 0, false, false]);
  assert.equal(of('古著店').walkFactor, z.walkFactor, '腳的負荷跟古著店同一個值');
  assert.equal(of('雜貨選物店（器物）', { duration: '30 分鐘' }).dwellMin, 30, '知識庫那一筆寫了就照它');
  assert.equal(of('雜貨選物店（器物）', { dwellMin: 20 }).dwellMin, 20);
  const table = { '博物館': ['museum', 60], '美術館': ['artmuseum', 75], '海生館': ['aquarium', 150], '動物園': ['zoo', 150] };
  for (const [text, [key, dwell]] of Object.entries(table)) {
    const p = of(text);
    assert.deepEqual([p.category, p.dwellMin, p.walkFactor, p.recovery], [key, dwell, 0.5, false], text);
  }
  assert.equal(of('海生館', { duration: '2 小時' }).dwellMin, 120);
});

test('打包檔裡已經寫好的店型鍵照留：舊包裡店名叫美術館、店型鍵是 museum 的站還是 museum（不重認）；新的四個鍵是合法的店型鍵、不會變成「其他」', () => {
  const old = normalizePoi({ id: 'm1', name_zh: '縣立美術館', category: 'museum', walkFactor: 0.5, dwellMin: 90 });
  assert.deepEqual([old.poi.category, old.poi.dwellMin, old.warnings.filter((w) => w.code === 'category-unknown').length], ['museum', 90, 0]);
  for (const key of ['zakka', 'artmuseum', 'aquarium', 'zoo']) {
    assert.ok(CATEGORIES.includes(key), `${key} 在店型鍵清單裡`);
    const r = normalizePoi({ id: `k-${key}`, name_zh: '某一家', category: key });
    assert.equal(r.poi.category, key);
    assert.equal(r.warnings.some((w) => w.code === 'category-unknown'), false, key);
  }
});

test('每一個店型鍵在畫面上都有中文名（露出程式鍵算沒做完）：新的四個是「雜貨選物店」「美術館」「海生館」「動物園」，博物館照舊', () => {
  for (const key of CATEGORIES) assert.equal(typeof CATEGORY[key], 'string', `${key} 沒有中文名`);
  assert.deepEqual([CATEGORY.zakka, CATEGORY.museum, CATEGORY.artmuseum, CATEGORY.aquarium, CATEGORY.zoo], ['雜貨選物店', '博物館', '美術館', '海生館', '動物園']);
});

test('雜貨選物店整套照古著店：算進同類上限與它的名字表、算進逛店連跑、不是購物類（購物日那條規則不管它）、可以當主題日的類別', () => {
  assert.ok(SAME_TYPE_CATEGORIES.includes('zakka'));
  assert.equal(SAME_TYPE_NAMES.zakka, '雜貨選物店');
  assert.ok(SHOP_CATEGORIES.includes('zakka'));
  assert.equal(SHOPPING_CATEGORIES.includes('zakka'), false);
  assert.ok(THEME_DAY_CATEGORIES.includes('zakka'));
  // 需求單主題日選單上的字比照古著店寫「古著」：雜貨選物店寫「雜貨選物」（12-08）；主題日的標題、站卡、黃字照舊寫全名
  assert.deepEqual([TEXT.brief.themeCategories.vintage, TEXT.brief.themeCategories.zakka], ['古著', '雜貨選物']);
  assert.deepEqual([TEXT.themeOf('vintage'), TEXT.themeOf('zakka')], ['古著店主題日', '雜貨選物店主題日']);
  // 古著店原本有的照舊（沒有被擠掉）、每一個主題日類別都有選項上的字與同類的名字
  for (const key of ['vintage', 'record', 'cafe']) assert.ok(SAME_TYPE_CATEGORIES.includes(key) && THEME_DAY_CATEGORIES.includes(key), key);
  for (const key of THEME_DAY_CATEGORIES) assert.ok(TEXT.brief.themeCategories[key] && SAME_TYPE_NAMES[key], key);
  // 館所四類不在這幾張表裡
  for (const key of ['museum', 'artmuseum', 'aquarium', 'zoo']) assert.equal(SAME_TYPE_CATEGORIES.includes(key) || SHOP_CATEGORIES.includes(key) || SHOPPING_CATEGORIES.includes(key) || THEME_DAY_CATEGORIES.includes(key), false, key);
});

test('主題日寫雜貨選物店：需求單的主題日類別收店型鍵與中文（選單上的字「雜貨選物」、全名「雜貨選物店」——比照古著店收「古著」「古著店」）；旅程檔 anchor.theme 寫中文也翻得出來；沒寫的那一列照舊補第一個選項（古著）', () => {
  const b = normalizeBrief({ themeDays: [{ date: '2026-08-17', category: 'zakka' }, { date: '2026-08-18', category: '雜貨選物店' }, { date: '2026-08-19', category: '雜貨選物' }, { date: '2026-08-20' }, { date: '2026-08-21', category: '選物店' }] });
  assert.deepEqual(b.themeDays, [{ date: '2026-08-17', category: 'zakka' }, { date: '2026-08-18', category: 'zakka' }, { date: '2026-08-19', category: 'zakka' }, { date: '2026-08-20', category: 'vintage' }], '「選物店」不是這一類，整列丟掉');
  assert.deepEqual(normalizeBrief({ themeDays: [{ date: '2026-08-17', category: '古著' }, { date: '2026-08-18', category: '古著店' }] }).themeDays.map((t) => t.category), ['vintage', 'vintage'], '古著店的兩種寫法照舊');
  assert.equal(themeCategoryOf({ date: '2026-08-17', anchor: { theme: 'zakka' } }), 'zakka');
  assert.equal(themeCategoryOf({ date: '2026-08-17', anchor: { theme: '雜貨選物店' } }), 'zakka');
  assert.equal(themeCategoryOf({ date: '2026-08-17', anchor: { theme: '雜貨選物' } }), 'zakka');
  const warnings = [];
  assert.equal(themeCategoryOf({ date: '2026-08-17', anchor: { theme: '鄉間探索' } }, warnings), null);
  // 提示裡舉的類別照選單上的字（12-08）：古著、唱片行、咖啡廳、雜貨選物
  assert.match(warnings[0].msg, /（寫古著、唱片行、咖啡廳、雜貨選物這種類別）/);
});
