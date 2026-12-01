// 傾印：把一個世界檔照 App 的做法排一次，印出每一天排成什麼樣——寫測試之前先看這一份，才知道哪一天哪一站有什麼可以按。
// 用法（在 app/ 跑）：node e2e/world/_dump.mjs [世界檔的名字，預設 base] [--out <檔>]
//   結果寫成 UTF-8 的文字檔（預設 .e2e/dump/<名字>.txt；主控台是 cp950，中文直接印會變亂碼），主控台只印檔案在哪。
// 做的事跟 App 收包之後一樣（src/ui/app.js loadFromPack → replan）：打包檔 → readPack → makeLegFn → planTrip；
// 每一站的「換一家」清單、「或 B」、走廊清單每一家按「升級成站」會怎樣，叫的是畫面用的同一批函式（src/ui/meals.js、choices.js、insert.js）。
// 引擎或規則改了之後重跑一次，就看得到假世界現在排成什麼樣（世界檔的說明文字寫的是 11-29 當時的樣子）。只讀 src/，只寫 .e2e/。
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { APP_ROOT, buildWorldFile, listWorlds, loadWorldSpec } from './_pack.mjs';
import { readPack } from '../../src/data/pack.js';
import { makeLegFn } from '../../src/geo/matrix.js';
import { planTrip, resolveHome } from '../../src/engine/trip.js';
import { loadRules } from '../../src/rules/index.js';
import { BUILTIN } from '../../src/rules/builtin.js';
import { swapListOf, breakfastCardOf } from '../../src/ui/meals.js';
import { swapOutcome } from '../../src/engine/choices.js';
import { planArgsOf } from '../../src/ui/plan-args.js';
import { dayChoices, choiceOf } from '../../src/ui/choices.js';
import { trialArgs, startInsert, askView } from '../../src/ui/insert.js';
import { corridorOfLeg } from '../../src/ui/corridor.js';
import { CATEGORY, TEXT } from '../../src/ui/text.js';
import { hm, dateLabel } from '../../src/ui/dom.js';

const args = process.argv.slice(2);
const outAt = args.indexOf('--out');
const name = args.find((a, i) => !a.startsWith('--') && !(outAt >= 0 && i === outAt + 1)) ?? 'base';
const outFile = path.resolve(outAt >= 0 ? args[outAt + 1] : path.join(APP_ROOT, '.e2e', 'dump', `${name}.txt`));

const world = (await listWorlds()).find((w) => w.name === name);
if (!world) { console.error(`no such world file: e2e/world/${name}.world.mjs`); process.exit(2); }
const workDir = path.join(APP_ROOT, '.e2e', 'dump', `work-${name}`);
const packFile = path.join(workDir, `${name}.json`);
const built = await buildWorldFile({ name, spec: await loadWorldSpec(world.file), outFile: packFile, workDir: path.join(workDir, 'kb') });
if (built.kind !== 'pack') { console.error(`world file ${name} is not a pack (text only)`); process.exit(2); }

/** 跟 App 收包之後同一套：回畫面的 state 形狀（plans 是每天排好的結果）。 */
function stateOfPack(packJson) {
  const { pack, pois: list } = readPack(packJson);
  const settings = { ...pack.rules.settings };
  const rules = loadRules(BUILTIN, { ...pack.rules.rules });
  const pois = Object.fromEntries(list.map((p) => [p.id, p]));
  const legFn = makeLegFn({ walk: pack.walk?.pairs ?? {}, settings, zoneLinks: pack.zones?.links ?? {} });
  const state = { trip: pack.trip, pois, country: pack.country, kb: { zones: pack.zones?.zones ?? {}, city: pack.city ?? null }, legFn, rules, settings, pool: list.map((poi) => ({ poi })), field: { visited: {} }, corridorOpen: {}, brief: null, pack };
  const r = planTrip({ trip: state.trip, pois, rules, settings, country: state.country, kb: state.kb, legFn, restPool: Object.values(pois), brief: null, options: { visited: {} } });
  state.plans = Object.fromEntries(r.days.map((d) => [d.date, d]));
  state.tripWarnings = r.warnings;
  return state;
}

let state;
try {
  state = stateOfPack(JSON.parse(await readFile(packFile, 'utf8')));
} catch (err) {
  // App 自己就不收的包（too-new 那種）：照實寫下 App 會講的那一句
  await mkdir(path.dirname(outFile), { recursive: true });
  await writeFile(outFile, `世界檔 ${name}：App 不收這一包——${err.message}\n`, 'utf8');
  console.log(`the App refuses this pack; reason written: ${outFile}`);
  process.exit(0);
}
const lines = [];
const say = (s = '') => lines.push(s);
const found = { swapMixed: [], swapEmpty: [], choices: [], dropped: [], engine: [], insertFits: [], insertAsk: [], insertAskMany: [], items: new Map(), twins: [], breakfastSwap: [] };
const nameOf = (id) => state.pois[id]?.name_zh ?? id;
const legText = (leg) => (leg.rideMin > 0 ? `車 ${leg.rideMin} 分、走 ${leg.walkMin} 分` : `走 ${leg.walkMin} 分`);

say(`世界檔 ${name}：旅程「${state.trip.name}」（id ${state.trip.id}）、城市 ${state.pack.city.name_zh}、${Object.keys(state.pois).length} 家店、打包時間 ${state.pack.meta.generatedAt}、打包檔版本 ${state.pack.meta.version}`);
say(`住宿：${resolveHome(state.trip, state.trip.days[0].date).name_zh}`);
if (state.tripWarnings.length) say(`整趟的警告：${state.tripWarnings.map((w) => w.msg).join('；')}`);

for (const d of state.trip.days) {
  const { plan, day } = state.plans[d.date];
  const home = resolveHome(state.trip, d.date);
  const flags = [day.shoppingDay ? '購物日' : null, day.earlyDay ? '早起日' : null, plan.pinned ? '照調過的順序排' : null, day.nightSlotOff ? '不排夜間站' : null].filter(Boolean).join('、');
  say();
  say(`══ ${dateLabel(d.date)}　${hm(day.windowRaw.startMin)} 出門、留白 ${day.openSlotMin} 分${flags ? `　〔${flags}〕` : ''}　${TEXT.dayScore(plan.score, plan.penaltyMin)}`);
  say(`   搜尋 ${plan.stats?.nodes ?? 0} 個節點${plan.stats?.truncated ? '（被截斷！假世界不該這樣：這一天排出來的會跟機器快慢有關）' : ''}；三餐：早 ${nameOf(plan.meals.breakfast) ?? '—'}／午 ${nameOf(plan.meals.lunch) ?? '—'}／晚 ${nameOf(plan.meals.dinner) ?? '—'}`);
  for (const w of plan.warnings.filter((x) => !x.poiId && x.ruleId !== 'leg-suggest')) say(`   ※ ${w.hint ? '（提示）' : ''}${w.msg}`);
  const choices = dayChoices(state, d.date);
  const corridorLines = (legIndex) => {
    for (const { poi, distM } of corridorOfLeg(plan, legIndex)) {
      const step = startInsert(trialArgs(state, d.date, poi.id, legIndex));
      let result = '按「升級成站」→ 沒有反應';
      if (step.kind === 'apply') { result = '按「升級成站」→ 排得下，直接插進去'; found.insertFits.push(`${dateLabel(d.date)} 第 ${legIndex} 段的 ${poi.name_zh}`); }
      if (step.kind === 'ask') {
        const v = askView({ ...step.ask }, nameOf, plan);
        const g = Object.fromEntries(v.groups.map((x) => [x.key, x.rows.length]));
        result = `按「升級成站」→ 排不下，跳選項：少待一點 ${g.shorten ?? 0} 個、這站不去 ${g.drop ?? 0} 個（選了就排得下的 ${v.fits.length} 個）｜${v.why}`;
        found.insertAsk.push(`${dateLabel(d.date)} 第 ${legIndex} 段的 ${poi.name_zh}`);
        if ((g.drop ?? 0) >= 6) found.insertAskMany.push(`${dateLabel(d.date)} 第 ${legIndex} 段的 ${poi.name_zh}（這站不去 ${g.drop} 個）`);
      }
      say(`        路旁：${poi.name_zh}〔${CATEGORY[poi.category]}〕${poi.item ? `〔品項 ${poi.item}〕` : ''} 進去約 ${poi.dwellMin} 分、離路線 ${distM} 公尺　${result}`);
    }
  };
  if (plan.sequence.length) {
    const first = plan.sequence[0];
    const leg = state.legFn(home, first.poi);
    say(`   ↓ ${hm(first.arriveMin - leg.walkMin - leg.rideMin)} 出門，${legText(leg)}（第 0 段）`);
    corridorLines(0);
  }
  plan.sequence.forEach((s, i) => {
    const bf = breakfastCardOf(plan, s);
    const tags = [CATEGORY[s.poi.category], bf ? '早餐' : null, s.poi.item ? `品項 ${s.poi.item}` : null, s.insertedBy === 'engine' ? `引擎排的（${s.priority}）` : null, s.isAnchor ? '主行程' : null, s.designated ? '指定' : null, s.priority === 'must' ? '必去' : null].filter(Boolean).join('、');
    say(`   ${hm(s.startMin)}–${hm(s.endMin)}　${s.poi.name_zh}〔${tags}〕`);
    if (s.insertedBy === 'engine') found.engine.push(`${dateLabel(d.date)} ${s.poi.name_zh}（${s.priority}）`);
    if (s.poi.item) found.items.set(s.poi.item, [...(found.items.get(s.poi.item) ?? []), `${dateLabel(d.date)} ${s.poi.name_zh}`]);
    for (const w of plan.warnings.filter((x) => x.poiId === s.poi.id && x.ruleId !== 'wait-at-door')) say(`        ※ ${w.hint ? '（提示）' : ''}${w.msg}`);
    const c = choiceOf(choices, s.poi.id);
    if (c?.altPoi) { say(`        或 ${c.altPoi.name_zh}（${c.source === 'dropped' ? TEXT.choiceDroppedNote : TEXT.swapNote(c.detourMin)}）`); found.choices.push(`${dateLabel(d.date)} ${s.poi.name_zh} 或 ${c.altPoi.name_zh}`); }
    if (!(s.insertedBy === 'engine' && !bf)) {
      const list = swapListOf(state, d.date, s);
      // 帶「已排」小標的那幾家選了之後，它原本那天掛在站上的黃字多幾句（復原列最後那半句「；M/D 多 N 句提醒」；跟畫面按下去之後問的是同一個試排，engine/choices.js swapOutcome）
      const outcome = list.breakfast ? null : swapOutcome({ trip: state.trip, date: d.date, fromPoiId: s.poi.id, plan, pois: state.pois, planArgs: planArgsOf(state), baseline: { days: Object.values(state.plans) } });
      const moreOf = (x) => {
        if (!outcome || !x.from || x.from.how === 'dropped') return '';
        const n = outcome(x.poi).refills.find((r) => r.date === x.from.date)?.stopWarned ?? 0;
        return n ? `；它原本那天站上多 ${n} 句黃字` : '';
      };
      // 每一家：小標（「M/D 已排」「之前換掉的」）、多繞幾分、那一餐的說明、帶日期小標的再加「選了：…」那一行（選了之後它原本那天那一站補誰；那一行用黃字的顏色時後面標出來）
      const rows = list.cands.map((x) => `${x.poi.name_zh}${x.tag ? `〔${x.tag}〕` : ''}（${TEXT.swapNote(x.detourMin)}${x.note ? `；${x.note}` : ''}${x.will ? `；${x.will}${x.willWarn ? '〔這一行是黃字的顏色〕' : ''}` : ''}${moreOf(x)}）`);
      say(`        換一家${list.title ? `（${list.title}）` : ''}：${rows.length ? rows.join('、') : list.empty}`);
      const tagged = list.cands.filter((x) => x.from).length;
      if (list.breakfast) found.breakfastSwap.push(`${dateLabel(d.date)} ${s.poi.name_zh}：${list.cands.map((x) => x.poi.name_zh).join('、') || '（空的）'}`);
      else if (tagged && tagged < list.cands.length) found.swapMixed.push(`${dateLabel(d.date)} ${s.poi.name_zh}`);
      else if (!list.cands.length) found.swapEmpty.push(`${dateLabel(d.date)} ${s.poi.name_zh}`);
    }
    const next = plan.sequence[i + 1];
    if (next) {
      say(`   ↓ ${legText(state.legFn(s.poi, next.poi))}${next.waitMin > 5 ? `，等開門 ${Math.round(next.waitMin)} 分` : ''}（第 ${i + 1} 段）`);
      corridorLines(i + 1);
    }
  });
  if (plan.dropped.length) {
    say(`   今天排不進：${plan.dropped.map((x) => `${x.poi.name_zh}（${x.reason}）`).join('、')}`);
    for (const x of plan.dropped) found.dropped.push(`${dateLabel(d.date)} ${x.poi.name_zh}`);
  }
  for (const o of plan.breakfastOffers ?? []) say(`   早餐的推薦：${nameOf(o.poiId)}（${o.fromDate} 沒去的）`);
}

for (const p of Object.values(state.pois)) if (p.samePlace) found.twins.push(`${p.name_zh} ↔ ${[].concat(p.samePlace).map(nameOf).join('、')}`);
const itemShops = new Map();
for (const p of Object.values(state.pois)) if (p.item) itemShops.set(p.item, [...(itemShops.get(p.item) ?? []), p.name_zh]);

say();
say('══ 盤點（這個世界現在有哪些情境可以測）');
const list = (label, rows) => say(`- ${label}：${rows.length ? rows.join('｜') : '（沒有）'}`);
list('換一家清單同時有「還沒排的店」與「別天已經排了的店」', found.swapMixed);
list('換一家清單是空的', found.swapEmpty);
list('早餐的換一家清單', found.breakfastSwap);
list('或 B', found.choices);
list('今天排不進', found.dropped);
list('引擎排進來的站', found.engine);
list('走廊清單：升級排得下', found.insertFits);
list('走廊清單：升級排不下、跳選項', found.insertAsk);
list('其中「這站不去」6 個以上（會出現「再列 N 站」）', found.insertAskMany);
list('排進行程、帶品項小標的站', [...found.items.entries()].map(([item, where]) => `${item}：${where.join('、')}`));
list('知識庫裡每一種品項對到哪幾家店', [...itemShops.entries()].map(([item, shops]) => `${item}：${shops.join('、')}`));
list('同一處的兩筆', found.twins);

await mkdir(path.dirname(outFile), { recursive: true });
await writeFile(outFile, `${lines.join('\n')}\n`, 'utf8');
console.log(`dump written: ${outFile}`);
