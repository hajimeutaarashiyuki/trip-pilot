// 需求單頁（#/brief）把填好的東西交出去的幾條路：「提交」（伺服器寫成 <起日年月>-<城市>.brief.md）、同名再提交與舊檔的去處、
// 「複製需求單文字」、「存成檔案」與「從檔案載入」、「清空」（要按兩次）與「復原上一份」、上一份的消耗品與要買的變成一排按鈕；
// 最後兩條是交不到桌機的時候：桌機寫檔失敗改成下載、沒有收件端點也沒有另存對話框的環境（入口不出現、提交變成下載）。
// 填寫本身（欄位、同行者、代購的列）在 brief.spec.mjs。
// 伺服器寫出來的檔在這一輪自己的暫存夾（helpers 的 briefsDir()）；畫面與伺服器的答案裡寫的是那個資料夾的名字（DIR：這一輪是 briefs/…，正式那一台是 trips/…）。
// 每一條交的單子用不同的城市名：伺服器的檔名是「<起日年月>-<城市>」，同時跑才不會寫到同一個檔。同一條在同一輪裡再跑一次（--repeat-each、重試）城市名後面多接幾個字（cityOf），
// 寫到的是另一個檔——伺服器的需求單資料夾是這一輪共用的，不然第二次會撞到第一次留下的檔。
// 測試的時鐘釘在 2027-03-10 08:00（台北），所以單子上的「更新：」固定是 2027-03-10T00:00:00.000Z；歷史檔名裡的時間是伺服器那一台的真時鐘，只比對格式。
import path from 'node:path';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { test, expect, reloadOk } from './fixtures.mjs';
import { T, openApp, gotoTab, readBrief, listBriefs, briefsDir, packsDir } from './helpers.mjs';

const CITY = '城市（可多個，主據點寫第一個）';
const GO = '店、類別、活動、想逛的區、夜間去處、朋友推薦都寫這裡，一行一項，我來查營業時間和分類';
const BUY_OWN = '這趟想買給自己的（寫具體，一行一項）';
const ERRAND_NOTE = '備註（型號、顏色、預算）';
const S1 = '1. 這趟的骨架'; const S2 = '2. 我'; const S4 = '4. 別人的（代購）'; const S5 = '5. 要辦的事';
const UPDATED = '更新：2027-03-10T00:00:00.000Z';
const SUBMITTED_TAIL = '，跟 Claude 說一聲就開始排；之後要改，改完再按一次提交，舊的會留一份';
/** 伺服器把需求單寫進去的那個資料夾的名字：畫面那一句與伺服器的答案都用它開頭（不寫死，測試伺服器的資料夾改了名這裡跟著走）。 */
const DIR = path.basename(briefsDir());

const briefTitle = (page) => page.getByRole('heading', { level: 1, name: '需求單', exact: true });
/** 需求單頁的一節：沒有名稱的 section，沒有角色可以抓，用裡面的二級標題認。 */
const section = (page, heading) => page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: heading, exact: true }) });
/** 用欄位名找一格（整句比對）：一般的輸入框、日期時間、勾選框、單選。 */
const label = (scope, text) => scope.getByLabel(text, { exact: true });
/**
 * 多行的文字框與下拉選單用這一支：這兩種欄位包在欄位名的 label 裡，已經填的字、每一個選項的字都會被算進欄位名
 * （「體力」那一格的名字讀起來是「體力正常輕鬆一點可以操」），整句比對會找不到，所以只比開頭。
 */
const labelled = (scope, text) => scope.getByLabel(new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
const addRow = (scope) => scope.getByRole('button', { name: '＋一列', exact: true });
const button = (page, name) => page.getByRole('button', { name, exact: true });
/** 頁首那顆「提交」（頁尾還有一顆，按哪一顆都一樣）。 */
const submitTop = (page) => button(page, '提交').first();
/** 動作之後那一句狀態：頁首、頁尾各印一次（這一頁很長），所以同一句有兩處。 */
const statusLine = (page, text) => page.getByText(text, { exact: true });

async function openBrief(page) {
  await openApp(page, '#/brief');
  await expect(briefTitle(page)).toBeVisible();
}
/** 按「提交」並等伺服器回應這一次的送出；回伺服器的答案（{ ok, file, replaced, history, unchanged }）。同一句狀態連按兩次不會變，所以用回應來等。 */
async function submitAndWait(page) {
  const answered = page.waitForResponse((res) => res.request().method() === 'POST' && new URL(res.url()).pathname === '/brief');
  await submitTop(page).click();
  const res = await answered;
  expect(res.status(), '伺服器收需求單的狀態碼').toBe(200);
  return res.json();
}
/** 這一輪伺服器的歷史夾裡，某個名字換下來的舊檔（檔名照字母排＝照時間排）。 */
const historyOf = async (name) => (await listBriefs()).filter((f) => f.startsWith(`_brief-history/${name}-`));
/** 「清空」要按兩次：第一下只把鍵換成「再按一次就清空」。每一下之前先斷言那顆鍵在（不在的話紅在這一句，不是紅在點了 15 秒沒反應）。 */
async function clearTwice(page) {
  await expect(button(page, '清空'), '要有「清空」這顆鍵').toBeVisible();
  await button(page, '清空').click();
  await expect(button(page, '再按一次就清空'), '按了第一下「清空」之後，那顆鍵換成「再按一次就清空」').toBeVisible();
  await button(page, '再按一次就清空').click();
  await expect(statusLine(page, '已清空').first(), '按了第二下之後那一句「已清空」').toBeVisible();
}
/**
 * 這一次執行自己的城市名（交到伺服器的那幾條用）：第一次執行就是 name；同一條在同一輪裡再跑一次（--repeat-each）或重試，後面接「重跑N」「重試N」，
 * 伺服器寫出來的檔名跟著不同（11-29：整套 --repeat-each=3 有 6 條紅在上一次留下的同名檔）。
 */
function cityOf(name) {
  const { repeatEachIndex, retry } = test.info();
  return `${name}${repeatEachIndex ? `重跑${repeatEachIndex}` : ''}${retry ? `重試${retry}` : ''}`;
}
/** 需求單頁的「從檔案載入」：按下去會開選檔的視窗，選 file。 */
async function chooseFile(page, file) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByText('從檔案載入', { exact: true }).click();
  await (await chooser).setFiles(file);
}

/** 只填了城市（與起日）的單子複製、提交或下載出來的整份文字。dates 是「天數／日期」那一格的字（只填起日是「2027-07-01–＿＿」）。 */
const mdCityOnly = (city, dates = '') => [
  '# 行前需求單（Trip Brief）', '', UPDATED, '',
  `## ${S1}`, '', '| 欄位 | 填 |', '|---|---|',
  `| 城市（主據點第一個） | ${city} |`, `| 天數／日期 | ${dates} |`, '| 航班：落地時間、回程起飛時間 |  |', '| 住宿 |  |', '| 同行者 |  |', '| 主要目的 | 純玩 |',
  '| 固定時段 |  |', '| 這趟怎麼移動 | 大眾運輸 |', '| 一日遊 |  |', '| 主題日 |  |', '| 出門時間 |  |', '',
  `## ${S2}`, '', '### 2.1 要去的（指定行程：點名就排）', '', '- 要去的：', '  -', '- 一定要吃到的：', '  -', '- 主題：☐ 櫻花 ☐ 楓葉 ☐ 雪 ☐ 祭典 ☐ 花火 ☐ 其他：＿＿', '',
  '### 2.2 要買的（品項）', '', '- 這趟想買給自己的：', '  -', '- 這趟臨時加的例外品牌：', '  -', '',
  '### 2.3 這趟的調整（只影響這趟）', '', '| 欄位 | 填 |', '|---|---|', '| 體力 | 正常 |', '| 夜間站 | 照預設每晚 |', '| 這趟不想要的 |  |', '',
  '## 3. 同行者', '', '（這趟沒有同行者）', '',
  `## ${S4}`, '', '| 給誰 | 什麼 | 數量 | 備註 | 消耗品 |', '|---|---|---|---|---|', '| | | | | |', '',
  `## ${S5}`, '', '-', '',
].join('\n');

test('提交：伺服器寫出「<起日年月>-<城市>.brief.md」，內容就是填的每一格；畫面講交到哪個檔', async ({ page }) => {
  const city = cityOf('提交鎮');
  await openBrief(page);
  const s1 = section(page, S1);
  const me = section(page, S2);
  await label(s1, CITY).fill(`${city}、鄰鎮`);
  await label(s1, '日期從').fill('2027-05-01');
  await label(s1, '到').fill('2027-05-04');
  await label(s1, '落地時間').fill('13:20');
  await label(s1, '回程起飛時間').fill('18:05');
  await label(s1, '住宿（飯店名＋最近車站；換宿就每晚各寫；在比的也可以寫；有沒有含早餐、哪幾天也寫）').fill('假日旅館（鎮上站），5/2、5/3 含早餐');
  await label(s1, '有公務').check();
  await label(s1, '公務哪天、幾點到幾點被釘住').fill('5/2 09:00–12:00');
  await label(s1, '租車').check();
  await label(s1, '路線想法、取還車店、駕照文件與保險辦好沒').fill('鎮上站前取車');
  await label(s1, '一日遊想去幾天').fill('1');
  await label(s1, '方向（空＝照規則選）').fill('往北');
  await label(s1, '出門時間有沒有特別要求（預設 9–10 點，第 3 天起可睡飽）').fill('第一天晚點出門');
  await addRow(s1).first().click();
  await label(s1, '日期').fill('2027-05-03');
  await label(s1, '開始').fill('19:00');
  await label(s1, '結束').fill('21:00');
  await label(s1, '名稱').fill('演唱會');
  await addRow(s1).last().click();
  await label(s1, '日期').last().fill('2027-05-02');
  await labelled(s1, '類別').selectOption({ label: '唱片行' });
  await labelled(me, GO).fill('古著店\n唱片行');
  await labelled(me, '一定要吃到的（一行一項）').fill('釜飯');
  await label(me, '櫻花').check();
  await label(me, '其他').fill('市集');
  await labelled(me, BUY_OWN).fill('咖啡豆');
  await labelled(me, '這趟臨時加的例外品牌（一行一個；長期的 BEAMS、Le Labo 已在偏好檔）').fill('某品牌');
  await labelled(me, '體力').selectOption({ label: '輕鬆一點' });
  await labelled(me, '夜間站').selectOption({ label: '少排' });
  await label(me, '這趟不想要的（例：不想去神社、不想逛古著）').fill('不想逛神社');
  await button(page, '新增同行者').click();
  await label(page, '名字或稱呼').fill('阿明');
  const ming = section(page, '3. 同行者：阿明');
  await label(ming, '只同行哪幾天（空＝整趟）').fill('5/2–3');
  await labelled(ming, GO).fill('溫泉');
  const errands = section(page, S4);
  await addRow(errands).click();
  await label(errands, '給誰').fill('阿姨');
  await label(errands, '什麼').fill('睫毛膏');
  await label(errands, '數量').fill('2');
  await label(errands, ERRAND_NOTE).fill('黑色');
  await label(errands, '消耗品').check();
  const tasks = section(page, S5);
  await addRow(tasks).click();
  await label(tasks, '什麼').fill('換 SIM');
  await label(tasks, '期限（可空）').fill('2027-05-01T15:00');
  await labelled(tasks, '誰').selectOption({ label: '阿明' });

  const NAME = `2027-05-${city}`;
  expect(await readBrief(NAME), '提交之前伺服器上沒有這個檔').toBeNull();
  const answer = await submitAndWait(page);
  expect(answer).toMatchObject({ ok: true, file: `${DIR}/${NAME}.brief.md`, replaced: false, history: null });
  await expect(statusLine(page, `已交到 ${DIR}/${NAME}.brief.md${SUBMITTED_TAIL}`), '頁首、頁尾各講一次交到哪個檔').toHaveCount(2);

  expect(await listBriefs(), '伺服器的資料夾裡有這個檔').toContain(`${NAME}.brief.md`);
  expect(await readBrief(NAME), '伺服器寫出來的檔的內容').toBe([
    '# 行前需求單（Trip Brief）', '', UPDATED, '',
    `## ${S1}`, '', '| 欄位 | 填 |', '|---|---|',
    `| 城市（主據點第一個） | ${city}、鄰鎮 |`,
    '| 天數／日期 | 2027-05-01–2027-05-04 |',
    '| 航班：落地時間、回程起飛時間 | 落地時間 13:20、回程起飛時間 18:05 |',
    '| 住宿 | 假日旅館（鎮上站），5/2、5/3 含早餐 |',
    '| 同行者 | 阿明（5/2–3） |',
    '| 主要目的 | 有公務：5/2 09:00–12:00 |',
    '| 固定時段 | 2027-05-03 19:00–21:00 演唱會 |',
    '| 這趟怎麼移動 | 租車：鎮上站前取車 |',
    '| 一日遊 | 想去 1 天，方向：往北 |',
    '| 主題日 | 2027-05-02 唱片行 |',
    '| 出門時間 | 第一天晚點出門 |', '',
    `## ${S2}`, '', '### 2.1 要去的（指定行程：點名就排）', '',
    '- 要去的：', '  - 古著店', '  - 唱片行', '- 一定要吃到的：', '  - 釜飯', '- 主題：☑ 櫻花 ☐ 楓葉 ☐ 雪 ☐ 祭典 ☐ 花火 ☑ 其他：市集', '',
    '### 2.2 要買的（品項）', '', '- 這趟想買給自己的：', '  - 咖啡豆', '- 這趟臨時加的例外品牌：', '  - 某品牌', '',
    '### 2.3 這趟的調整（只影響這趟）', '', '| 欄位 | 填 |', '|---|---|', '| 體力 | 輕鬆一點 |', '| 夜間站 | 少排 |', '| 這趟不想要的 | 不想逛神社 |', '',
    '## 3. 同行者：阿明', '', '### 3.1 要去的（指定行程：點名就排）', '',
    '- 要去的：', '  - 溫泉', '- 一定要吃到的：', '  -', '- 主題：☐ 櫻花 ☐ 楓葉 ☐ 雪 ☐ 祭典 ☐ 花火 ☐ 其他：＿＿', '',
    '### 3.2 要買的（品項）', '', '- 這趟想買給自己的：', '  -', '- 這趟臨時加的例外品牌：', '  -', '',
    '### 3.3 這趟的調整（只影響這趟）', '', '| 欄位 | 填 |', '|---|---|', '| 體力 | 正常 |', '| 夜間站 | 照預設每晚 |', '| 這趟不想要的 |  |', '',
    `## ${S4}`, '', '| 給誰 | 什麼 | 數量 | 備註 | 消耗品 |', '|---|---|---|---|---|', '| 阿姨 | 睫毛膏 | 2 | 黑色 | 是 |', '',
    `## ${S5}`, '', '- 換 SIM（期限 2027-05-01T15:00；誰：阿明）', '',
  ].join('\n'));

  // 交完之後頁面上填的東西都還在（之後要改，改完再按一次提交）
  await reloadOk(page);
  await expect(briefTitle(page)).toBeVisible();
  await expect(label(section(page, S1), CITY), '提交之後填的東西還在').toHaveValue(`${city}、鄰鎮`);
});

test('同名再提交：內容沒變不留舊檔；改了再交，舊的那份搬進 _brief-history、畫面講搬到哪；他手改過的檔再交也一樣留得住；改了城市再交，提醒上次那份還在', async ({ page }) => {
  const city = cityOf('改單鎮');
  const movedCity = cityOf('搬家鎮');
  const NAME = `2027-06-${city}`;
  const MOVED = `2027-06-${movedCity}`;
  const first = `已交到 ${DIR}/${NAME}.brief.md${SUBMITTED_TAIL}`;
  const replacedRe = new RegExp(`^已交到 ${DIR}/${NAME}\\.brief\\.md${SUBMITTED_TAIL}（這次換下來的那份在 ${DIR}/_brief-history/${NAME}-\\d{8}-\\d{6}(-\\d+)?\\.brief\\.md）$`);
  await openBrief(page);
  const s1 = section(page, S1);
  await label(s1, CITY).fill(city);
  await label(s1, '日期從').fill('2027-06-01');
  await label(s1, '落地時間').fill('10:00');

  // 第一次交：新檔
  expect(await submitAndWait(page)).toMatchObject({ ok: true, file: `${DIR}/${NAME}.brief.md`, replaced: false, history: null, unchanged: false });
  await expect(statusLine(page, first)).toHaveCount(2);
  const v1 = await readBrief(NAME);
  expect(v1, '第一次交的內容').toContain('| 航班：落地時間、回程起飛時間 | 落地時間 10:00 |');

  // 什麼都沒改再交一次：伺服器不動、不留舊檔，畫面還是同一句
  expect(await submitAndWait(page)).toMatchObject({ ok: true, replaced: false, history: null, unchanged: true });
  await expect(statusLine(page, first)).toHaveCount(2);
  expect(await historyOf(NAME), '內容沒變不留舊檔').toEqual([]);
  expect(await readBrief(NAME)).toBe(v1);

  // 改一格再交：舊的那份搬進歷史夾，畫面講搬到哪
  await label(s1, '落地時間').fill('11:30');
  const second = await submitAndWait(page);
  expect(second).toMatchObject({ ok: true, replaced: true, unchanged: false });
  await expect(page.getByText(replacedRe), '畫面講舊的那份搬到哪（頁首、頁尾各一次）').toHaveCount(2);
  await expect(statusLine(page, `已交到 ${DIR}/${NAME}.brief.md${SUBMITTED_TAIL}（這次換下來的那份在 ${second.history}）`)).toHaveCount(2);
  const afterSecond = await historyOf(NAME);
  expect(afterSecond, '歷史夾裡多一份').toHaveLength(1);
  expect(`${DIR}/${afterSecond[0]}`, '畫面講的就是實際搬去的那個檔').toBe(second.history);
  expect(await readFile(path.join(briefsDir(), afterSecond[0]), 'utf8'), '歷史夾那一份是第一次交的內容').toBe(v1);
  const v2 = await readBrief(NAME);
  expect(v2, '第一層那一份是新的內容').toContain('| 航班：落地時間、回程起飛時間 | 落地時間 11:30 |');

  // 他提交之後手改了那個檔（原話 #188「也保留了我提交後修改的空間」）：回頁面再按提交，手改的那一份搬進歷史夾、不會被蓋掉
  await appendFile(path.join(briefsDir(), `${NAME}.brief.md`), '\n手改的一行：記得帶傘\n', 'utf8');
  const third = await submitAndWait(page);
  expect(third).toMatchObject({ ok: true, replaced: true, unchanged: false });
  await expect(statusLine(page, `已交到 ${DIR}/${NAME}.brief.md${SUBMITTED_TAIL}（這次換下來的那份在 ${third.history}）`)).toHaveCount(2);
  const afterThird = await historyOf(NAME);
  expect(afterThird, '歷史夾裡兩份').toHaveLength(2);
  expect(await readFile(path.join(briefsDir(), third.history.slice(DIR.length + 1)), 'utf8'), '手改的那一份留在歷史夾').toBe(`${v2}\n手改的一行：記得帶傘\n`);
  expect(await readBrief(NAME), '第一層那一份換回頁面上的內容').toBe(v2);

  // 改了城市再交：檔名跟著變、寫成另一個檔，舊名那一份伺服器不會動——畫面提醒它還在
  await label(s1, CITY).fill(movedCity);
  expect(await submitAndWait(page)).toMatchObject({ ok: true, file: `${DIR}/${MOVED}.brief.md`, replaced: false, history: null });
  await expect(statusLine(page, `已交到 ${DIR}/${MOVED}.brief.md${SUBMITTED_TAIL}（檔名跟上次不一樣：上次交的 ${DIR}/${NAME}.brief.md 還在的話，不用了記得刪掉）`), '檔名變了：畫面提醒上次交的那一份還在').toHaveCount(2);
  expect(await readBrief(NAME), '舊名那一份還在、沒被動到').toBe(v2);
  expect(await readBrief(MOVED), '新名那一份').toContain(`| 城市（主據點第一個） | ${movedCity} |`);
});

test.describe('複製需求單文字', () => {
  // 讀回剪貼簿要有權限（無頭模式的剪貼簿是瀏覽器自己的一份，不會動到這台電腦的剪貼簿）
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

  test('複製需求單文字：寫「已複製，貼給研究就行」，剪貼簿裡是整份需求單', async ({ page }) => {
    await openBrief(page);
    await label(page, CITY).fill('複製鎮');
    await button(page, '複製需求單文字').click();
    await expect(statusLine(page, '已複製，貼給研究就行')).toHaveCount(2);
    // Windows 的剪貼簿會把換行存成 CRLF（直接寫 'a\nb' 讀回來是 'a\r\nb'，11-29 實測），那是剪貼簿的事、不是 App 寫的：比對前換回 LF
    const clipboard = () => page.evaluate(async () => (await navigator.clipboard.readText()).replace(/\r\n/g, '\n'));
    await expect.poll(clipboard, { message: '剪貼簿裡的字' }).toBe(mdCityOnly('複製鎮'));
    // 複製得成就不另外開那個框（下一條是複製不成的時候）
    await expect(page.locator('textarea[readonly]')).toHaveCount(0);
  });
});

test('複製需求單文字——這個網址沒有剪貼簿可用時：講明不給直接複製，整份文字放在頁上的框裡讓他自己複製', async ({ page }) => {
  // 不是 https、也不是本機的網址（例如用區網 IP 開桌機那一頁）瀏覽器不給 navigator.clipboard：在開頁之前把它拿掉，做出同樣的環境
  await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'clipboard', { get: () => undefined, configurable: true }); });
  await openBrief(page);
  await label(page, CITY).fill('手抄鎮');
  await button(page, '複製需求單文字').click();
  await expect(statusLine(page, '這個瀏覽器不給直接複製，從下面的框自己全選複製')).toHaveCount(2);
  // 那個框沒有欄位名、也不是哪一段文字：它是頁上唯一一個唯讀的文字框，用這個特徵找
  const box = page.locator('textarea[readonly]');
  await expect(box, '頁上多一個唯讀的框').toBeVisible();
  await expect(box).toHaveValue(mdCityOnly('手抄鎮'));
});

test('存成檔案：下載 brief-<城市>-<起日>.json；清空之後「從檔案載入」那個檔，填的東西回來；選到打包檔或不是 JSON 的檔，照實講、現有的不動', async ({ page }) => {
  await openBrief(page);
  const s1 = section(page, S1);
  await label(s1, CITY).fill('存檔鎮');
  await label(s1, '日期從').fill('2027-06-01');
  await labelled(section(page, S2), BUY_OWN).fill('咖啡豆');
  const errands = section(page, S4);
  await addRow(errands).click();
  await label(errands, '給誰').fill('阿姨');
  await label(errands, '什麼').fill('睫毛膏');
  await label(errands, '消耗品').check();

  // 存成檔案：瀏覽器下載一個 JSON
  const downloading = page.waitForEvent('download');
  await button(page, '存成檔案').click();
  const download = await downloading;
  expect(download.suggestedFilename(), '下載的檔名').toBe('brief-存檔鎮-2027-06-01.json');
  await expect(statusLine(page, '已存成 brief-存檔鎮-2027-06-01.json')).toHaveCount(2);
  const file = await download.path();
  const saved = JSON.parse(await readFile(file, 'utf8'));
  expect(saved, '存出來的內容').toMatchObject({
    version: 1, city: '存檔鎮', dates: { from: '2027-06-01', to: '' }, purpose: 'play', mode: 'transit',
    persons: [{ id: 'me', name: '我', isMe: true, buy: { own: ['咖啡豆'], brandExceptions: [] } }],
    errands: [{ for: '阿姨', what: '睫毛膏', qty: '', note: '', consumable: true }],
    tasks: [],
  });

  // 清空，再從剛才存的檔載入：填的東西回來
  await clearTwice(page);
  await expect(label(s1, CITY), '清空之後').toHaveValue('');
  await chooseFile(page, { name: 'brief-存檔鎮-2027-06-01.json', mimeType: 'application/json', buffer: await readFile(file) });
  await expect(statusLine(page, '已載入'), '選了需求單的檔之後那一句').toHaveCount(2);
  await expect(label(s1, CITY), '載入之後').toHaveValue('存檔鎮');
  await expect(label(s1, '日期從')).toHaveValue('2027-06-01');
  await expect(labelled(section(page, S2), BUY_OWN)).toHaveValue('咖啡豆');
  await expect(label(section(page, S4), '給誰')).toHaveValue('阿姨');
  await expect(label(section(page, S4), '什麼')).toHaveValue('睫毛膏');
  await expect(label(section(page, S4), '消耗品')).toBeChecked();

  // 選到旅程的打包檔（設定頁那一顆也叫「從檔案載入」，兩種 .json 很容易選錯）：不收、講明，現有的不動
  await chooseFile(page, path.join(packsDir(), 'base.json'));
  await expect(statusLine(page, '載入失敗：這不是需求單的檔案（旅程打包檔要從設定頁載入）'), '選到打包檔：不收、講明').toHaveCount(2);
  await expect(label(s1, CITY), '選錯檔不會蓋掉現有的').toHaveValue('存檔鎮');
  // 選到不是 JSON 的檔
  await chooseFile(page, { name: '筆記.json', mimeType: 'application/json', buffer: Buffer.from('這不是 JSON') });
  await expect(statusLine(page, '載入失敗：這不是 JSON 檔')).toHaveCount(2);
  await expect(label(s1, CITY)).toHaveValue('存檔鎮');
});

test('清空要按兩次：第一下只換成「再按一次就清空」；清空後可以「復原上一份」；上一份的消耗品與要買的出現成一排按鈕，點一下就加回去', async ({ page }) => {
  await openBrief(page);
  const s1 = section(page, S1);
  const me = section(page, S2);
  const errands = section(page, S4);
  await label(s1, CITY).fill('清空鎮');
  await labelled(me, BUY_OWN).fill('咖啡豆\n襪子');
  await addRow(errands).click();
  await label(errands, '給誰').fill('阿姨');
  await label(errands, '什麼').fill('睫毛膏');
  await label(errands, ERRAND_NOTE).fill('黑色');
  await label(errands, '消耗品').check();
  await addRow(errands).click();
  await label(errands, '給誰').last().fill('同事');
  await label(errands, '什麼').last().fill('鑰匙圈');   // 沒勾消耗品：下一份不會帶出來

  // 第一下：只換成「再按一次就清空」，填的東西都還在
  await button(page, '清空').click();
  await expect(button(page, '再按一次就清空'), '第一下之後那顆鍵的字').toBeVisible();
  await expect(button(page, '清空')).toHaveCount(0);
  await expect(label(s1, CITY), '第一下不會清').toHaveValue('清空鎮');
  await expect(label(errands, '給誰')).toHaveCount(2);
  // 第二下：清掉
  await button(page, '再按一次就清空').click();
  await expect(page.getByText('已清空', { exact: false }).first()).toBeVisible();
  await expect(label(s1, CITY), '第二下才清').toHaveValue('');
  await expect(labelled(me, BUY_OWN)).toHaveValue('');
  await expect(label(errands, '給誰')).toHaveCount(0);

  // 復原上一份：填的東西回來，復原鍵只有一次
  await button(page, '復原上一份').click();
  await expect(statusLine(page, '已復原上一份')).toHaveCount(2);
  await expect(button(page, '復原上一份')).toHaveCount(0);
  await expect(label(s1, CITY), '復原之後').toHaveValue('清空鎮');
  await expect(labelled(me, BUY_OWN)).toHaveValue('咖啡豆\n襪子');
  await expect(label(errands, '給誰')).toHaveCount(2);
  await expect(label(errands, '什麼').first()).toHaveValue('睫毛膏');

  // 再清空一次（這次當成要填下一趟的單子）：上一份勾了消耗品的代購、他自己要買的，變成一排按鈕
  await clearTwice(page);
  await expect(errands.getByText('上次的消耗品，點一下加進表：', { exact: true }), '清空之後帶出上一份的消耗品').toBeVisible();
  await expect(errands.getByRole('button', { name: '阿姨：睫毛膏', exact: true }), '勾了消耗品的那一筆').toBeVisible();
  await expect(errands.getByRole('button', { name: /鑰匙圈/ }), '沒勾消耗品的不帶').toHaveCount(0);
  await expect(me.getByText('上次要買的，點一下加進去：', { exact: true })).toBeVisible();
  await expect(me.getByRole('button', { name: '咖啡豆', exact: true })).toBeVisible();
  await expect(me.getByRole('button', { name: '襪子', exact: true })).toBeVisible();

  // 點一下就加回去：代購多一列（給誰、什麼、備註、消耗品都帶回來），那顆按鈕不見
  await errands.getByRole('button', { name: '阿姨：睫毛膏', exact: true }).click();
  await expect(label(errands, '給誰'), '點了那顆按鈕，代購多一列').toHaveValue('阿姨');
  await expect(label(errands, '什麼')).toHaveValue('睫毛膏');
  await expect(label(errands, ERRAND_NOTE)).toHaveValue('黑色');
  await expect(label(errands, '消耗品')).toBeChecked();
  await expect(errands.getByRole('button', { name: '阿姨：睫毛膏', exact: true }), '加進表之後那顆按鈕不見').toHaveCount(0);
  await expect(errands.getByText('上次的消耗品，點一下加進表：', { exact: true })).toHaveCount(0);
  // 要買的：點「咖啡豆」加進那一格，剩「襪子」那一顆
  await me.getByRole('button', { name: '咖啡豆', exact: true }).click();
  await expect(labelled(me, BUY_OWN), '點了「咖啡豆」，加進要買的那一格').toHaveValue('咖啡豆');
  await expect(me.getByRole('button', { name: '咖啡豆', exact: true })).toHaveCount(0);
  await expect(me.getByRole('button', { name: '襪子', exact: true })).toBeVisible();

  // 記憶存在這台裝置：重新整理之後加回來的還在、沒加的那一顆也還在
  await reloadOk(page);
  await expect(briefTitle(page)).toBeVisible();
  await expect(label(section(page, S4), '什麼')).toHaveValue('睫毛膏');
  await expect(labelled(section(page, S2), BUY_OWN)).toHaveValue('咖啡豆');
  await expect(section(page, S2).getByRole('button', { name: '襪子', exact: true })).toBeVisible();
});

// 下面兩條都把瀏覽器的另存對話框拿掉（Safari、Firefox、手機本來就沒有）：無頭模式開不出那個對話框，留著的話「提交」會停在那裡。
// 所以桌機 Chrome「伺服器沒收到 → 跳另存對話框」那一條沒有測到，測到的是沒有對話框時的那一條（改成下載）。
const noSavePicker = () => { Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true, writable: true }); };

test.describe('桌機的伺服器寫不進去', () => {
  // 伺服器回 500 時 Chrome 自己會在主控台印一筆「Failed to load resource: the server responded with a status of 500」，頁面的程式接不到、也關不掉：只放行這一筆——
  // 樣式寫到收需求單的那個端點（訊息後面接著「（資源 網址）」，網址帶著 ?name=<這一份的名字>），別的資源回 500 照樣算錯
  test.use({ allowedErrors: [/Failed to load resource: the server responded with a status of 500 .*（資源 http:\/\/127\.0\.0\.1:\d+\/brief\?name=[^）]+）$/] });

  test('提交時桌機寫檔失敗：不會白按——講明原因、改成下載同一份 <名字>.brief.md，請他自己放進 trips', async ({ page }) => {
    const city = cityOf('故障鎮');
    const NAME = `2027-07-${city}`;
    // 做出「寫不進去」：伺服器要寫的那個檔名先被一個資料夾佔住（這一輪自己的暫存夾裡），伺服器照實回寫檔失敗
    await mkdir(path.join(briefsDir(), `${NAME}.brief.md`));
    await page.addInitScript(noSavePicker);
    await openBrief(page);
    await label(page, CITY).fill(city);
    await label(page, '日期從').fill('2027-07-01');

    const downloading = page.waitForEvent('download');
    const answered = page.waitForResponse((res) => res.request().method() === 'POST' && new URL(res.url()).pathname === '/brief');
    await submitTop(page).click();
    expect((await answered).status(), '伺服器回寫檔失敗').toBe(500);
    const download = await downloading;
    expect(download.suggestedFilename(), '改成下載的檔名').toBe(`${NAME}.brief.md`);
    await expect(statusLine(page, `沒交到桌機（桌機寫檔失敗，檔案可能被別的程式開著），改成存檔。已存成 ${NAME}.brief.md；請放在 trip-pilot 的 trips 資料夾，再跟 Claude 說一聲`), '畫面講原因與改成存檔').toHaveCount(2);
    expect(await readFile(await download.path(), 'utf8'), '下載的那一份就是需求單的文字').toBe(mdCityOnly(city, '2027-07-01–＿＿'));
  });
});

test('交不出去的環境（旁邊沒有桌機的收件端點、瀏覽器也沒有另存對話框，手機上裝的那個 App 就是這樣）：直接開 #/brief 還是開得了，「提交」變成下載；設定頁與空白頁都沒有需求單的入口', async ({ page }) => {
  const NAME = '2027-07-手機鎮';
  await page.addInitScript(noSavePicker);
  // 旁邊沒有收件端點：App 問 ../brief 時回來的是一個不相干的網頁（200，但沒有收件端點的記號）——GitHub Pages 那種什麼路徑都回網頁的主機就是這樣
  await page.route((url) => url.pathname === '/brief', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>別的網頁</title><p>這裡沒有收件端點</p>' }));
  const asked = [];
  page.on('request', (req) => { if (new URL(req.url()).pathname === '/brief') asked.push(req.method()); });

  await openBrief(page);
  await label(page, CITY).fill('手機鎮');
  await label(page, '日期從').fill('2027-07-01');
  const downloading = page.waitForEvent('download');
  await submitTop(page).click();
  const download = await downloading;
  expect(download.suggestedFilename(), '下載的檔名').toBe(`${NAME}.brief.md`);
  await expect(statusLine(page, `已存成 ${NAME}.brief.md；請放在 trip-pilot 的 trips 資料夾，再跟 Claude 說一聲`), '畫面請他自己放進 trips').toHaveCount(2);
  expect(await readFile(await download.path(), 'utf8'), '下載的那一份就是需求單的文字').toBe(mdCityOnly('手機鎮', '2027-07-01–＿＿'));
  expect(asked, '只問過一次端點在不在（HEAD），沒有把單子送出去').toEqual(['HEAD']);
  expect(await readBrief(NAME), '伺服器上沒有這個檔').toBeNull();

  // 入口：設定頁沒有「需求單」、沒旅程的空白頁沒有「先填需求單」（其餘的鍵照常）
  await gotoTab(page, T.tabs.settings);
  await expect(button(page, T.update), '設定頁其餘的鍵照常').toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: '需求單', exact: true }), '設定頁沒有需求單的入口').toHaveCount(0);
  await gotoTab(page, T.tabs.plan);
  await expect(page.getByRole('link', { name: T.goUpdate, exact: true }), '空白頁其餘的鍵照常').toBeVisible();
  await expect(page.getByRole('link', { name: '先填需求單', exact: true }), '空白頁沒有需求單的入口').toHaveCount(0);
});
