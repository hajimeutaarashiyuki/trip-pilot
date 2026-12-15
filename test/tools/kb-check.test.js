// kb-check 的統計（純函式）：必填欄位、店型、營業時間、歸區、座標、重複 id、結論；同店多類別不算撞名、同連鎖不同分店算。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkKb, formatReport, REQUIRED_FIELDS, THRESHOLDS } from '../../tools/kb-check.mjs';

const rows = [
  { name_zh: '甲神社', name_local: '甲神社', category: '神社', area: '北町（北町1-1）', hours: '9:00-17:00', maps_query: '甲神社' },
  { name_zh: '乙', name_local: '', category: '看不出來的店型', area: '南町', hours: '看心情', maps_query: '' },
  { name_zh: '丙喫茶', name_local: '丙喫茶', category: '喫茶', area: '北町（北町2-1）', hours: '10:00-18:00；週二公休', maps_query: '丙喫茶' },
  { name_zh: '🧴藥膏｜丙喫茶（順路）', name_local: '丙喫茶', category: '藥妝', area: '北町（北町2-1）', hours: '10:00-18:00', maps_query: '丙喫茶' },
  { name_zh: '地下鐵', name_local: '地下鉄', category: '交通｜地下鐵', area: '全域', hours: '—', maps_query: '地下鉄' },
  { name_zh: '丁食堂', name_local: 'ていしょくや', category: '定食', area: '西町', hours: '11:00-14:00', maps_query: '丁食堂' },
  { name_zh: '戊食堂', name_local: 'ていしょくや', category: '定食', area: '東町', hours: '11:00-14:00', maps_query: '戊食堂' },  // 不同店、同 name_local → 同一個 id，撞名
];

test('checkKb：缺欄位、店型認不出、時段看不出、沒歸區、沒座標、撞名都數得出來，結論是先補', () => {
  const zones = { kita: { keywords: ['北町'] }, minami: { keywords: ['南町'] } };
  const coords = { 甲神社: { lat: 35, lng: 135, confidence: 'exact' }, 乙: null, 丙喫茶: { lat: 35, lng: 135, confidence: 'zone' } };
  const s = checkKb({ data: { categories: { x: { items: rows } } }, zones, coords });
  assert.equal(s.rows, 7);
  assert.equal(s.stations, 5);
  assert.equal(s.notPlaces, 1);
  assert.deepEqual(s.missing, { name_local: ['乙'], maps_query: ['乙'] });
  assert.equal(s.category.recognized, 4);
  assert.deepEqual(s.category.unknown, ['乙［看不出來的店型］']);
  assert.deepEqual(s.hours, { applicable: 4, parsed: 3, partial: 0, unparsed: ['乙'] });
  assert.deepEqual(s.zones, { total: 2, zoned: 3, unzoned: ['丁食堂'] });
  assert.equal(s.coords.needed, 4);
  assert.equal(s.coords.covered, 2);
  assert.deepEqual(s.coords.byConfidence, { exact: 1, zone: 1 });
  assert.deepEqual(s.coords.nulls, ['乙']);
  assert.deepEqual(s.coords.absent, ['丁食堂']);
  assert.equal(s.coords.lowConfidence, 1);
  assert.deepEqual(s.duplicates.map((d) => [d.id, d.names.length, d.sameStore]), [['丙喫茶', 2, true], ['ていしょくや', 2, false]]);
  assert.equal(s.verdict.ok, false);
  assert.equal(s.verdict.blocking.length, 6, s.verdict.blocking.join(' / '));
  const report = formatReport(s, 'test');
  assert.match(report.split('\n').at(-1), /^結論：先補這些：/);
  assert.match(report, /撞名：丁食堂／戊食堂/);
  assert.match(report, /同店多類別/);
});

test('checkKb：乾淨的資料、還沒有 zones／coords → 可以打包，歸區與座標寫跳過', () => {
  const s = checkKb({ data: { categories: { x: { items: [rows[0], rows[2], rows[4]] } } } });
  assert.equal(s.verdict.ok, true, s.verdict.blocking.join(' / '));
  assert.equal(s.zones, null);
  assert.equal(s.coords, null);
  assert.equal(s.hours.applicable, 2, '交通類不算營業時間');
  const report = formatReport(s);
  assert.match(report, /沒有 zones\.json/);
  assert.match(report, /沒有 coords\.json/);
  assert.equal(report.split('\n').at(-1), '結論：可以打包');
  assert.ok(REQUIRED_FIELDS.includes('maps_query'));
  assert.ok(THRESHOLDS.zonedRate > 0 && THRESHOLDS.zonedRate <= 1);
  // 類別開頭那一段（12-08）：沒有不一樣的也印一行，「要注意」不多那一句
  assert.deepEqual(s.category.headMismatch, []);
  assert.match(report, /\n類別開頭與整串認出的店型：沒有不一樣的\n/);
  assert.doesNotMatch(report, /筆的類別開頭/);
});

test('checkKb：類別開頭（第一個括號之前那一段）單獨認得出店型、卻跟整串認出的不一樣的，逐筆列出來——只提醒：不擋打包、結論那一行不變；沒括號的、開頭是「交通｜」「實用｜」的、開頭認不出來的不比', () => {
  const mk = (name, category) => ({ name_zh: name, name_local: name, category, area: '北町（北町1-1）', hours: '9:00-17:00', maps_query: name });
  const items = [
    mk('甲咖啡', '咖啡廳（附設雜貨選物）'),        // 開頭是咖啡廳，整串被排在前面的「雜貨選物」認走 → 列
    mk('乙美術館', '美術館（附設咖啡）'),            // 開頭是美術館，整串被「咖啡」認走 → 列
    mk('丙雜貨', '雜貨選物店（附咖啡）'),            // 開頭與整串都是雜貨選物店 → 不列
    mk('丁神社', '神社'),                            // 沒括號 → 不比
    mk('戊巴士', '交通｜觀光巴士（咖啡車廂）'),      // 開頭是「交通｜」→ 不比
    mk('己小店', '小店（雜貨選物）'),                // 開頭認不出來（其他）→ 不列
    mk('庚古著', '古著店(附咖啡)'),                  // 半形括號也算；開頭是古著店，整串被「咖啡」認走 → 列
    mk('辛酒場', '居酒屋（海鮮）'),                  // 開頭與整串都是酒吧 → 不列
    mk('壬地圖', '實用｜雜貨選物店地圖（咖啡）'),    // 開頭是「實用｜」→ 不比
  ];
  const s = checkKb({ data: { categories: { x: { items } } } });
  assert.deepEqual(s.category.headMismatch, [
    { name: '甲咖啡', category: '咖啡廳（附設雜貨選物）', head: 'cafe', whole: 'zakka' },
    { name: '乙美術館', category: '美術館（附設咖啡）', head: 'artmuseum', whole: 'cafe' },
    { name: '庚古著', category: '古著店(附咖啡)', head: 'vintage', whole: 'cafe' },
  ]);
  // 只提醒：結論照舊、擋打包的清單裡沒有它；「要注意」多一句講幾筆
  assert.equal(s.verdict.ok, true, s.verdict.blocking.join(' / '));
  assert.ok(s.verdict.notes.some((x) => /^3 筆的類別開頭與整串認出的店型不一樣/.test(x)), s.verdict.notes.join(' / '));
  const report = formatReport(s, 'test');
  const lines = report.split('\n');
  assert.equal(lines.at(-1), '結論：可以打包');
  assert.match(lines.at(-2), /^要注意：.*3 筆的類別開頭與整串認出的店型不一樣/);
  const at = lines.findIndex((l) => l.startsWith('類別開頭與整串認出的店型不一樣：3 筆'));
  assert.ok(at >= 0, report);
  assert.deepEqual(lines.slice(at + 1, at + 4), [
    '- 甲咖啡［咖啡廳（附設雜貨選物）］開頭認成 咖啡廳（cafe）、整串認成 雜貨選物店（zakka）',
    '- 乙美術館［美術館（附設咖啡）］開頭認成 美術館（artmuseum）、整串認成 咖啡廳（cafe）',
    '- 庚古著［古著店(附咖啡)］開頭認成 古著店（vintage）、整串認成 咖啡廳（cafe）',
  ]);
  assert.doesNotMatch(report, /undefined|\[object Object\]/);
});
