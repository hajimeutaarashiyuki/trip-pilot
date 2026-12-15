// e2e/venue-types.spec.mjs 自己的世界：2026-12-05 加的五種店型——雜貨選物店，與館所四類（博物館、美術館、海生館、動物園）。資料全是編的。
// 店型一律寫知識庫那種自由文字（「雜貨選物店（器物）」「美術館」「海生館」「資料館」…），不寫店型鍵：認店型的那張表（src/derive/category.json）也一起走過——
// 括號裡故意放了別的店型的字（附咖啡、市集、古著）：雜貨選物那一條排在那幾條前面才認得對。
// 這五類的店都不寫停留幾分，用的是各店型的預設（雜貨選物店 45、博物館 60、美術館 75、海生館 150、動物園 150）。
// 每一天排成什麼樣、每一家路旁的店按「升級成站」會怎樣：node e2e/world/_dump.mjs venue-types（寫到 .e2e/dump/venue-types.txt）。
// 下面是 12-08 當時引擎排出來的樣子（引擎或規則改了以傾印為準）：
//   9/9（四）北邊，一天有空檔、旁邊是「有意義」的博物館：早市 11:00 關、午後庭園 12:30 才開，中間空兩個多小時。國寶館（有意義、有出處）在兩站中間——
//             12-08 起手機上重排的引擎不拿館所填空檔，有沒有意義都一樣：早市 → 午後庭園，空檔照舊空著；「早市 → 午後庭園」那一段的走廊清單照列國寶館，
//             按「升級成站」就排得下、插在兩站中間（12-05 那一版是引擎自己把它排進空檔）。出門那一段路旁是海景海生館（引擎不排它——出門順路也不插——走廊清單照列）。
//   9/10（五）南邊，同樣的空檔、旁邊是「沒有意義」的博物館：晨間市場 → 午後花園，鄉土博物館在兩站中間但引擎不排它（順路看：不填空檔、不當順路站插），
//             空檔照舊空著；「晨間市場 → 午後花園」那一段的走廊清單照列它，按「升級成站」就排得下、插在兩站中間。國寶館這天公休。
//   9/11（六）東邊（旅程第 3 天起 11:00 出門），勾了鎮立美術館（沒有意義，他勾的照一般的站排）與三家雜貨選物店：非主題日一天最多兩家，
//             排進兩家、第三家在「今天排不進」，排進去的文具選物店卡上有「或 布品選物店　今天只塞得下一家」。
//             出門那一段路旁是街角資料館（店型寫「資料館」→ 博物館；沒有意義）：沒有空檔的日子引擎也不把它當順路站插，走廊清單照列。
//   9/12（日）西北邊，雜貨選物店主題日（旅程檔的主題寫中文「雜貨選物店」）：勾的三家都排（主題日那一類不設上限）。出門那一段路旁是山坡動物園（沒有意義，走廊清單照列）。
//   沒人勾的另外兩家：倉庫古著與舊唱片行（挖寶型：引擎不排；離每一段路都遠，走廊清單不列；讓候選頁有古著店、唱片行那兩組）。
// 打包檔裡店的先後故意把新的店型散開（動物園最前面、雜貨選物店夾在別的店型中間、美術館在古著與唱片之後）：候選頁要把雜貨選物店那一組接在古著店／唱片行後面、
// 美術館、海生館、動物園接在博物館後面，其餘照打包檔——照打包檔直接排的話看得出沒有做。
// 沒放早餐店、午餐晚餐、酒吧：每天就是他勾的那幾站，所以每天都有「今天沒排…」的提示與黃字，這一支不看那些。
import { poi, vintage, hours, home, day, want, makeWorld, tripOf, packSpec } from './_kit.mjs';

// === 需修改 ===
/** 四天的日期：週四到週日。 */
export const D1 = '2027-09-09'; export const D2 = '2027-09-10'; export const D3 = '2027-09-11'; export const D4 = '2027-09-12';
/** 打包時間（寫死）。 */
export const PACKED_AT = '2027-08-20T12:00:00.000Z';
export const TRIP_ID = 'e2e-venue-types';
export const TRIP_NAME = '館所四日';
export const CITY_NAME = '館所鎮';
export const HOME_NAME = '館所旅館';
/** 有憑據的意義（知識庫的兩個欄位：是哪一種意義、出處是什麼；兩個都有才算）。 */
export const SIGNIFICANT = { significance: 'heritage', significanceSource: '假國文化財名錄' };
/** 9/12 的主題（旅程檔 days[].anchor.theme；照需求單上的寫法寫中文）。 */
export const THEME = '雜貨選物店';
// === 需修改（以上）===

const MORNING = hours('08:00', '11:00');
const AFTERNOON = hours('12:30', '18:00');
const zakkaShop = (id, name, xy, what) => poi(id, name, xy, { category: `雜貨選物店（${what}）`, hours: hours('11:00', '19:00') });
/** 挖寶型的店：引擎不會自己排，只用來讓候選頁有那一組。 */
const digShop = (id, name, xy, category) => vintage(id, name, xy, { category, curated: false });

/** 每一家店（P.<鍵>.name_zh 是畫面上的店名）。這裡的先後就是打包檔裡的先後。座標：住宿在原點，[往東幾公尺, 往北幾公尺]。 */
export const P = {
  // 沒有意義的動物園：在 9/12 出門那一段（住宿 → 香氛選物店）旁邊 40 公尺
  zoo: poi('hill-zoo', '山坡動物園', [-200, 200], { category: '動物園', hours: hours('09:30', '16:30') }),
  // 9/9：北邊
  marketA: poi('market-a', '早市', [0, 500], { category: 'market', dwellMin: 60, hours: MORNING }),
  zakka1: zakkaShop('zakka-1', '器物選物店', [650, 100], '器物'),
  gardenA: poi('garden-a', '午後庭園', [600, 500], { category: 'garden', dwellMin: 60, hours: AFTERNOON }),
  // 有意義的博物館：在「早市 → 午後庭園」中間、離那一段 20 公尺；週五公休
  treasure: poi('treasure-hall', '國寶館', [300, 520], { category: '博物館（國寶）', hours: hours('09:00', '17:00', ['fri']), ...SIGNIFICANT }),
  // 沒有意義的海生館：在 9/9 出門那一段（住宿 → 早市）旁邊 60 公尺
  aquarium: poi('sea-aquarium', '海景海生館', [60, 250], { category: '海生館', hours: hours('09:00', '17:00') }),
  vintage: digShop('dig-vintage', '倉庫古著', [-700, 100], '古著店（倉庫型）'),
  // 9/10：南邊
  marketB: poi('market-b', '晨間市場', [0, -500], { category: 'market', dwellMin: 60, hours: MORNING }),
  zakka2: zakkaShop('zakka-2', '文具選物店', [700, -50], '文具'),
  // 沒有意義的博物館：在「晨間市場 → 午後花園」中間、離那一段 20 公尺
  folk: poi('folk-museum', '鄉土博物館', [300, -520], { category: '博物館', hours: hours('09:00', '17:00') }),
  record: digShop('dig-record', '舊唱片行', [-700, -100], '唱片行（二手）'),
  gardenB: poi('garden-b', '午後花園', [600, -500], { category: 'garden', dwellMin: 60, hours: AFTERNOON }),
  // 9/11：東邊
  gallery: poi('town-gallery', '鎮立美術館', [500, 0], { category: '美術館', hours: hours('09:30', '17:00') }),
  zakka3: zakkaShop('zakka-3', '布品選物店', [800, 50], '布品'),
  // 沒有意義的博物館（店型寫「資料館」）：在 9/11 出門那一段（住宿 → 鎮立美術館）旁邊 30 公尺
  corner: poi('corner-archive', '街角資料館', [250, 30], { category: '資料館', hours: hours('09:00', '17:00') }),
  // 9/12：西北邊，雜貨選物店主題日
  zakka4: zakkaShop('zakka-4', '香氛選物店', [-400, 300], '附咖啡'),
  zakka5: zakkaShop('zakka-5', '廚具選物店', [-450, 350], '市集起家'),
  zakka6: zakkaShop('zakka-6', '戶外選物店', [-500, 300], '古著也賣'),
};

export const WORLD = makeWorld({ id: 'e2e-venue-town', name: CITY_NAME, pois: Object.values(P), home: home(HOME_NAME) });

/** 四天各勾哪幾站（實際的先後與時刻是 App 排的）。 */
export const PICKS = {
  [D1]: [P.marketA, P.gardenA],
  [D2]: [P.marketB, P.gardenB],
  [D3]: [P.gallery, P.zakka1, P.zakka2, P.zakka3],
  [D4]: [P.zakka4, P.zakka5, P.zakka6],
};

export const TRIP = tripOf(WORLD, {
  id: TRIP_ID, name: TRIP_NAME,
  days: [
    day(D1, PICKS[D1].map((p) => want(p))),
    day(D2, PICKS[D2].map((p) => want(p))),
    // 旅程第 3 天起 App 預設 11:00 才出門
    day(D3, PICKS[D3].map((p) => want(p)), { anchor: P.gallery }),
    // 主題日：旅程檔的主行程寫 { theme, poiIds }（day() 的 anchor 只會寫單站型的 { poiId }，這裡直接給）
    { ...day(D4, PICKS[D4].map((p) => want(p))), anchor: { theme: THEME, poiIds: [P.zakka4.id] } },
  ],
});

export default packSpec(WORLD, TRIP, { generatedAt: PACKED_AT });
