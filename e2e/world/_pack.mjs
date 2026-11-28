// 把世界檔變成打包檔：走桌機打包的同一條路——先寫成一個迷你知識庫資料夾（city.json、data.json、zones.json、coords.json、walk.json、country/<國>.json）
// 與一份旅程檔，再叫專案自己的打包工具 node tools/pack.mjs。打包檔的格式、版本號、每一筆店的規範化都是那支工具做的：
// 以後格式改了，測試拿到的就是新格式，不會悄悄測到舊的。
// 11-29 比過三種做法（各跑兩次）：(甲) 就是這一種；(乙) 在程式裡叫 loadCityKb＋buildPack；(丙) 資料直接過 normalizePoi＋buildPack。
// 三種打出來的內容相同（同一份假知識庫，除了打包時間一個位元組都不差）；(甲) 每包多花約 0.1 秒（另起一個 node），換到的是組裝那一段也用正式的程式，所以取 (甲)。
// 打包工具每次都把「現在」寫進 meta.generatedAt，畫面上看得到（「更新好了：…（2027/03/01 20:00）」），所以打完把它換成世界檔寫死的時間：每次產生的檔一個位元組都不差。
// 給伺服器（e2e/server.mjs）與傾印工具（e2e/world/_dump.mjs）用，不給 spec 用（spec 要店名、日期就直接 import 世界檔）。
import { execFile } from 'node:child_process';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { at } from './_kit.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** app 資料夾（這一檔在 app/e2e/world/）。 */
export const APP_ROOT = path.resolve(HERE, '..', '..');
const PACK_TOOL = path.join(APP_ROOT, 'tools', 'pack.mjs');
const WORLD_FILE = /^([a-z0-9][a-z0-9-]*)\.world\.mjs$/;

const json = (v) => `${JSON.stringify(v, null, 1)}\n`;

/** e2e/world/ 底下的世界檔：[{ name, file }]，照檔名排。 */
export async function listWorlds(dir = HERE) {
  return (await readdir(dir)).map((f) => ({ f, m: f.match(WORLD_FILE) })).filter((x) => x.m).map((x) => ({ name: x.m[1], file: path.join(dir, x.f) })).sort((a, b) => (a.name < b.name ? -1 : 1));
}

/** 讀一個世界檔的 export default。 */
export async function loadWorldSpec(file) {
  const mod = await import(pathToFileURL(file).href);
  if (!mod.default || typeof mod.default !== 'object') throw new Error(`${path.basename(file)} 要 export default 一個物件（見 _kit.mjs 檔首）`);
  return mod.default;
}

/** 迷你知識庫資料夾：<kbRoot>/<城 id>/…、<kbRoot>/country/<國 id>.json（跟正式知識庫同一種擺法，打包工具照預設就找得到國家層）。回城市那個資料夾。 */
export async function writeKb(kbRoot, spec) {
  const cityDir = path.join(kbRoot, spec.city.id);
  await mkdir(cityDir, { recursive: true });
  await mkdir(path.join(kbRoot, 'country'), { recursive: true });
  const coords = {};
  const items = spec.pois.map(({ xy, ...raw }) => { coords[raw.id] = { ...at(xy[0], xy[1]), confidence: 'e2e' }; return raw; });
  await writeFile(path.join(cityDir, 'city.json'), json(spec.city), 'utf8');
  await writeFile(path.join(cityDir, 'data.json'), json({ _說明: '端對端測試的假知識庫，由 e2e/world/_pack.mjs 產生', categories: { all: { items } } }), 'utf8');
  await writeFile(path.join(cityDir, 'zones.json'), json(spec.zones), 'utf8');
  await writeFile(path.join(cityDir, 'coords.json'), json(coords), 'utf8');
  await writeFile(path.join(cityDir, 'walk.json'), json(spec.walk), 'utf8');
  await writeFile(path.join(kbRoot, 'country', `${spec.city.countryId}.json`), json(spec.country), 'utf8');
  return cityDir;
}

function run(file, args, cwd) {
  return new Promise((resolve, reject) => {
    execFile(process.execPath, [file, ...args], { cwd, encoding: 'utf8', windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) reject(new Error(`${path.basename(file)} 失敗：${String(stderr || err.message).trim()}`));
      else resolve({ stdout, stderr });
    });
  });
}

/**
 * 一個世界檔 → 一個檔（outFile）。workDir＝這個世界自己的工作夾（迷你知識庫、旅程檔、打包工具的原始輸出都放這裡；每次重建）。
 * 回 { kind: 'pack', pack } 或 { kind: 'text' }。打包工具印的警告（旅程勾了知識庫沒有的店、找不到國家層）一律當成世界檔寫錯、直接丟錯。
 */
export async function buildWorldFile({ name, spec, outFile, workDir }) {
  await mkdir(path.dirname(outFile), { recursive: true });
  if (typeof spec.text === 'string') {
    await writeFile(outFile, spec.text, 'utf8');
    return { kind: 'text' };
  }
  for (const key of ['city', 'country', 'zones', 'pois', 'walk', 'trip', 'generatedAt']) if (spec[key] == null) throw new Error(`世界檔 ${name} 少了 ${key}`);
  await rm(workDir, { recursive: true, force: true });
  const cityDir = await writeKb(path.join(workDir, 'kb'), spec);
  const tripFile = path.join(workDir, 'trip.json');
  await writeFile(tripFile, json(spec.trip), 'utf8');
  const rawFile = path.join(workDir, 'out', `${name}.json`);
  // 一定帶 --out：打包工具沒帶的時候會寫進專案的 packs/（那是他真的在用的資料夾，測試不准碰）
  const { stderr } = await run(PACK_TOOL, [cityDir, tripFile, '--out', rawFile], APP_ROOT);
  if (stderr.trim()) throw new Error(`世界檔 ${name}：打包工具有警告，多半是世界檔寫錯——${stderr.trim()}`);
  const pack = JSON.parse(await readFile(rawFile, 'utf8'));
  if (pack.pois.length !== spec.pois.length) throw new Error(`世界檔 ${name}：寫了 ${spec.pois.length} 家店，打包檔裡是 ${pack.pois.length} 家（id 或店名撞在一起了？）`);
  const lost = pack.pois.filter((p) => !Number.isFinite(p.lat) || !Number.isFinite(p.lng) || !p.zoneId || p.category === 'other').map((p) => p.id);
  if (lost.length) throw new Error(`世界檔 ${name}：這幾家店沒有座標、沒有歸區或店型看不出來——${lost.join('、')}`);
  pack.meta.generatedAt = new Date(spec.generatedAt).toISOString();
  if (typeof spec.patch === 'function') spec.patch(pack);
  await writeFile(outFile, `${JSON.stringify(pack)}\n`, 'utf8');
  return { kind: 'pack', pack };
}

/** e2e/world/ 底下每一個世界檔各產生一個 <名字>.json 到 outDir（同時做）。回 [{ name, kind }]。 */
export async function buildAllWorlds({ outDir, workDir }) {
  const worlds = await listWorlds();
  if (!worlds.some((w) => w.name === 'base')) throw new Error('e2e/world/ 裡沒有 base.world.mjs');
  return Promise.all(worlds.map(async ({ name, file }) => {
    const spec = await loadWorldSpec(file);
    const r = await buildWorldFile({ name, spec, outFile: path.join(outDir, `${name}.json`), workDir: path.join(workDir, name) });
    return { name, kind: r.kind };
  }));
}
