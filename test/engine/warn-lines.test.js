// 一天畫面上的黃字與提示怎麼數（engine/warn-lines.js；11-29 從 ui/other-days.js 搬到引擎這一層，補站挑候選、清單上先講後果、復原列數的是同一套）。
// 「這天多 N 句提醒」整套的算法在 test/ui/other-days.test.js 驗（那邊經 ui/other-days.js 匯入，是同一個函式）；這裡驗 11-29 多的兩樣：
// 只數掛在站上的（stopsOnly：整天的那幾句呼叫端另外逐句講的時候不重複算）、整天多了哪幾句（addedDayWarnings：帶 ruleId 與是不是提示樣式）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addedWarnings, addedDayWarnings, CUMULATIVE_RULES } from '../../src/engine/warn-lines.js';
import * as ui from '../../src/ui/other-days.js';

const stop = (id) => ({ poi: { id, name_zh: id } });
const w = (ruleId, poiId, msg, over = {}) => ({ ruleId, code: 'soft', poiId, msg, ...over });
const p = (ids, warnings) => ({ sequence: ids.map(stop), warnings });

test('畫面那一層匯出的是同一個函式（ui/other-days.js 照舊匯出 addedWarnings 與 CUMULATIVE_RULES）', () => {
  assert.equal(ui.addedWarnings, addedWarnings);
  assert.equal(ui.CUMULATIVE_RULES, CUMULATIVE_RULES);
});

test('addedWarnings 的 stopsOnly：只數掛在站上的黃字——整天的那幾句（今天沒排晚餐、今晚沒排夜間站）不算；補上的那一家當成被挪走的那一站比、等開門照舊不算', () => {
  const before = p(['甲', '乙', '丙'], [w('backtrack', '乙', '到 乙 這段走回頭路 12 分'), w('meal-slots', null, '今天沒排午餐')]);
  const after = p(['甲', '丁', '丙'], [
    w('backtrack', '丁', '到 丁 這段走回頭路 9 分'),                       // 丁頂的是乙：同一句換了店名，不算
    w('recovery-run', '丁', '甲接著丁，兩個坐下來的站連著'),               // 站上多的
    w('cafe-adjacent', '丙', '丁接著丙，兩家咖啡廳連著'),                   // 別站多的
    w('wait-at-door', '丙', '到 丙 要在門口等 51 分'),                      // 寫在移動那一行，不算
    w('meal-slots', null, '今天沒排午餐、晚餐'),                            // 整天的：多一句
    w('night-slot', null, '今晚沒排夜間站'),                                // 整天的：多一句
  ]);
  assert.equal(addedWarnings(before, after, { 丁: '乙' }), 4, '整天的＋站上的');
  assert.equal(addedWarnings(before, after, { 丁: '乙' }, { stopsOnly: true }), 2, '只數站上的');
  assert.equal(addedWarnings(before, after, {}, { stopsOnly: true }), 3, '沒說丁頂的是誰：它那一句走回頭路當成新的');
  assert.deepEqual([addedWarnings(before, before, {}, { stopsOnly: true }), addedWarnings(null, null, {}, { stopsOnly: true })], [0, 0]);
});

test('addedDayWarnings：整天的黃字與提示比動作前多出哪幾句（照 after 的先後、同一句只列一次），帶哪一條規則與是不是提示樣式；掛在站上的、長段提示、缺欄位跳過的不算', () => {
  const before = p(['甲', '乙'], [w('meal-slots', null, '今天沒排午餐'), w('backtrack', '乙', '到 乙 這段走回頭路 12 分')]);
  const after = p(['甲'], [
    w('meal-slots', null, '今天沒排午餐'),                                                  // 原本就有
    w('night-slot', null, '今晚沒排夜間站'),
    w('breakfast-slot', null, '今天沒排早餐', { code: 'hint', hint: true }),
    w('night-slot', null, '今晚沒排夜間站'),                                                // 同一句不重複列
    w('leg-suggest', null, '甲→乙 這段走 12 分，經過 X，可升級成站', { code: 'hint', hint: true }),
    w('hours', null, '規則因缺欄位跳過', { code: 'skipped-missing' }),
    w('recovery-run', '甲', '掛在站上的不算'),
  ]);
  assert.deepEqual(addedDayWarnings(before, after), [{ ruleId: 'night-slot', msg: '今晚沒排夜間站', hint: false }, { ruleId: 'breakfast-slot', msg: '今天沒排早餐', hint: true }]);
  // 整句比，連數字（跟復原列逐句講的那幾句同一個比法）：少一餐變成少兩餐是新的一句
  assert.deepEqual(addedDayWarnings(before, p(['甲'], [w('meal-slots', null, '今天沒排午餐、晚餐')])).map((x) => x.msg), ['今天沒排午餐、晚餐']);
  assert.deepEqual([addedDayWarnings(before, before), addedDayWarnings(null, null), addedDayWarnings(before, null)], [[], [], []]);
  assert.deepEqual(addedDayWarnings(null, before), [{ ruleId: 'meal-slots', msg: '今天沒排午餐', hint: false }]);
});
