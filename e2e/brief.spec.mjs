// 需求單頁（#/brief；出發前在電腦上填的那一頁）填寫的部分：入口在哪、填骨架與「我」那一段、會多出來的欄位、固定時段與主題日加一列、
// 新增與移除同行者、代購那一列、要辦的事；每一樣重新整理後都還在（改了就自動存在這台裝置）。
// 提交、複製、存成檔案、從檔案載入、清空與記憶在 brief-submit.spec.mjs。
// 欄位用畫面上的欄位名找（getByLabel）；一節一節的區塊沒有名稱，用裡面的標題認（section()）。畫面上的字照 src/ui/text.js 的 brief 那一段。
import { test, expect, reloadOk } from './fixtures.mjs';
import { T, openApp, gotoTab, loadPack, tabBar } from './helpers.mjs';

const CITY = '城市（可多個，主據點寫第一個）';
const LODGING = '住宿（飯店名＋最近車站；換宿就每晚各寫；在比的也可以寫；有沒有含早餐、哪幾天也寫）';
const GO = '店、類別、活動、想逛的區、夜間去處、朋友推薦都寫這裡，一行一項，我來查營業時間和分類';
const BUY_OWN = '這趟想買給自己的（寫具體，一行一項）';
const BRANDS = '這趟臨時加的例外品牌（一行一個；長期的 BEAMS、Le Labo 已在偏好檔）';
const DISLIKES = '這趟不想要的（例：不想去神社、不想逛古著）';
const DEPARTURE = '出門時間有沒有特別要求（預設 9–10 點，第 3 天起可睡飽）';
const WORK_NOTE = '公務哪天、幾點到幾點被釘住';
const MODE_NOTE = '路線想法、取還車店、駕照文件與保險辦好沒';
const ERRAND_NOTE = '備註（型號、顏色、預算）';
const S1 = '1. 這趟的骨架'; const S2 = '2. 我'; const S3 = '3. 同行者'; const S4 = '4. 別人的（代購）'; const S5 = '5. 要辦的事';

const briefTitle = (page) => page.getByRole('heading', { level: 1, name: '需求單', exact: true });
/** 需求單頁的一節（標題是 heading 的那一塊）。那一塊是沒有名稱的 section，沒有角色可以抓：用裡面的二級標題認（整句比對）。 */
const section = (page, heading) => page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: heading, exact: true }) });
/** 用欄位名找一格（整句比對）：一般的輸入框、日期時間、勾選框、單選。 */
const label = (scope, text) => scope.getByLabel(text, { exact: true });
/**
 * 多行的文字框與下拉選單用這一支：這兩種欄位包在欄位名的 label 裡，已經填的字、每一個選項的字都會被算進欄位名
 * （「體力」那一格的名字讀起來是「體力正常輕鬆一點可以操」），整句比對會找不到，所以只比開頭。
 */
const labelled = (scope, text) => scope.getByLabel(new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
const addRow = (scope) => scope.getByRole('button', { name: '＋一列', exact: true });

/** 直接開需求單頁（他在桌機開的就是這個網址）。 */
async function openBrief(page) {
  await openApp(page, '#/brief');
  await expect(briefTitle(page)).toBeVisible();
}
/** 重新整理（人在需求單頁）、等頁面畫出來。 */
async function reloadBrief(page) {
  await reloadOk(page);
  await expect(briefTitle(page), '重新整理之後還在需求單頁').toBeVisible();
}

test('需求單的入口：頁面是桌機伺服器供應的，沒旅程的空白頁「先填需求單」、設定頁「需求單」都出現、都到得了；它不在底部四個分頁裡；頁上五節與頭尾各一顆「提交」', async ({ page }) => {
  // 入口在交得出去的環境才出現，有兩條路：頁面旁邊有桌機伺服器的收件端點（App 開頁時問一次），或瀏覽器有另存對話框。
  // 這台的 Chrome 兩條都成立；這裡把另存對話框拿掉，入口就只能靠「端點問得到」出現——他平常在桌機開的那一頁靠的就是這一條（Firefox、手機開桌機那一頁也只有這一條）。
  // 兩條都不成立的環境在 brief-submit.spec.mjs 最後一條
  await page.addInitScript(() => { Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true, writable: true }); });

  // 空白頁的入口
  await openApp(page);
  await expect(page.getByText(T.emptyHint, { exact: true })).toBeVisible();
  const fillFirst = page.getByRole('link', { name: '先填需求單', exact: true });
  await expect(fillFirst, '空白頁的入口（端點問到之後出現）').toBeVisible();
  await fillFirst.click();
  await expect(briefTitle(page)).toBeVisible();
  await expect(page).toHaveURL(/#\/brief$/);
  await expect(page.getByText('這趟的需求：寫了就凌駕偏好檔，留空＝照預設走。', { exact: false }), '頁首的說明').toBeVisible();
  for (const h of [S1, S2, S3, S4, S5]) await expect(page.getByRole('heading', { level: 2, name: h, exact: true }), `有「${h}」這一節`).toBeVisible();
  await expect(page.getByRole('button', { name: '提交', exact: true }), '頁首、頁尾各一顆「提交」').toHaveCount(2);
  // 不在底部分頁裡：分頁還是那四個，而且沒有哪一個是選中的
  await expect(tabBar(page).getByRole('link')).toHaveText([T.tabs.plan, T.tabs.now, T.tabs.pool, T.tabs.settings]);
  for (const name of Object.values(T.tabs)) await expect(tabBar(page).getByRole('link', { name, exact: true })).not.toHaveClass(/active/);

  // 設定頁的入口（沒旅程時）
  await gotoTab(page, T.tabs.settings);
  const entry = page.getByRole('main').getByRole('link', { name: '需求單', exact: true });
  await expect(entry, '設定頁「旅程資料」的入口').toBeVisible();
  await entry.click();
  await expect(briefTitle(page)).toBeVisible();

  // 收了包、有旅程之後設定頁的入口還在，也到得了
  await gotoTab(page, T.tabs.settings);
  await loadPack(page);
  await page.getByRole('main').getByRole('link', { name: '需求單', exact: true }).click();
  await expect(briefTitle(page), '有旅程時從設定頁進需求單').toBeVisible();
  await expect(page).toHaveURL(/#\/brief$/);
});

test('填骨架與「我」那一段；選「有公務」「租車」各多出一欄與駕照提示；固定時段、主題日各加一列；重新整理後每一格都還在', async ({ page }) => {
  await openBrief(page);
  const s1 = section(page, S1);
  const me = section(page, S2);

  // 1. 這趟的骨架
  await label(s1, CITY).fill('填單鎮、鄰鎮');
  await label(s1, '日期從').fill('2027-05-01');
  await label(s1, '到').fill('2027-05-04');
  await label(s1, '落地時間').fill('13:20');
  await label(s1, '回程起飛時間').fill('18:05');
  await label(s1, LODGING).fill('假日旅館（鎮上站），5/2、5/3 含早餐');
  // 主要目的：預設純玩、沒有公務那一欄；選「有公務」才多出來
  await expect(label(s1, '純玩')).toBeChecked();
  await expect(label(s1, WORK_NOTE), '純玩時沒有公務那一欄').toHaveCount(0);
  await label(s1, '有公務').check();
  await expect(label(s1, WORK_NOTE), '選了「有公務」多出公務那一欄').toBeVisible();
  await label(s1, WORK_NOTE).fill('5/2 09:00–12:00');
  // 怎麼移動：預設大眾運輸；選「租車」多出路線那一欄與駕照文件的提示（這個時候沒有旅程＝沒有國家層資料）
  await expect(label(s1, '大眾運輸')).toBeChecked();
  await expect(label(s1, MODE_NOTE), '大眾運輸時沒有路線那一欄').toHaveCount(0);
  await label(s1, '租車').check();
  await expect(label(s1, MODE_NOTE), '選了「租車」多出路線那一欄').toBeVisible();
  await expect(s1.getByText('駕照文件：這個國家還沒有國家層資料，出發前先查該國承認哪種駕照文件、保險怎麼辦', { exact: true }), '租車時的駕照文件提示').toBeVisible();
  await label(s1, MODE_NOTE).fill('鎮上站前取車');
  await label(s1, '一日遊想去幾天').fill('1');
  await label(s1, '方向（空＝照規則選）').fill('往北');
  await label(s1, DEPARTURE).fill('第一天晚點出門');
  // 固定時段加一列（這一節有兩顆「＋一列」：先固定時段、後主題日）
  await expect(label(s1, '名稱'), '還沒加之前沒有固定時段那一列').toHaveCount(0);
  await addRow(s1).first().click();
  await label(s1, '日期').fill('2027-05-03');
  await label(s1, '開始').fill('19:00');
  await label(s1, '結束').fill('21:00');
  await label(s1, '名稱').fill('演唱會');
  // 主題日加一列（加了之後這一節有兩個「日期」：前面那個是固定時段的）
  await addRow(s1).last().click();
  await expect(label(s1, '日期')).toHaveCount(2);
  await label(s1, '日期').last().fill('2027-05-02');
  await labelled(s1, '類別').selectOption({ label: '唱片行' });

  // 2. 我
  await labelled(me, GO).fill('古著店\n唱片行');
  await labelled(me, '一定要吃到的（一行一項）').fill('釜飯');
  await label(me, '櫻花').check();
  await label(me, '其他').fill('市集');
  await labelled(me, BUY_OWN).fill('咖啡豆');
  await labelled(me, BRANDS).fill('某品牌');
  await labelled(me, '體力').selectOption({ label: '輕鬆一點' });
  await labelled(me, '夜間站').selectOption({ label: '少排' });
  await label(me, DISLIKES).fill('不想逛神社');

  // 重新整理：每一格都還在
  await reloadBrief(page);
  const again = section(page, S1);
  const meAgain = section(page, S2);
  await expect(label(again, CITY)).toHaveValue('填單鎮、鄰鎮');
  await expect(label(again, '日期從')).toHaveValue('2027-05-01');
  await expect(label(again, '到')).toHaveValue('2027-05-04');
  await expect(label(again, '落地時間')).toHaveValue('13:20');
  await expect(label(again, '回程起飛時間')).toHaveValue('18:05');
  await expect(label(again, LODGING)).toHaveValue('假日旅館（鎮上站），5/2、5/3 含早餐');
  await expect(label(again, '有公務')).toBeChecked();
  await expect(label(again, WORK_NOTE)).toHaveValue('5/2 09:00–12:00');
  await expect(label(again, '租車')).toBeChecked();
  await expect(label(again, MODE_NOTE)).toHaveValue('鎮上站前取車');
  await expect(label(again, '一日遊想去幾天')).toHaveValue('1');
  await expect(label(again, '方向（空＝照規則選）')).toHaveValue('往北');
  await expect(label(again, DEPARTURE)).toHaveValue('第一天晚點出門');
  await expect(label(again, '日期').first(), '固定時段的日期').toHaveValue('2027-05-03');
  await expect(label(again, '開始')).toHaveValue('19:00');
  await expect(label(again, '結束')).toHaveValue('21:00');
  await expect(label(again, '名稱')).toHaveValue('演唱會');
  await expect(label(again, '日期').last(), '主題日的日期').toHaveValue('2027-05-02');
  await expect(labelled(again, '類別')).toHaveValue('record');
  await expect(labelled(meAgain, GO)).toHaveValue('古著店\n唱片行');
  await expect(labelled(meAgain, '一定要吃到的（一行一項）')).toHaveValue('釜飯');
  await expect(label(meAgain, '櫻花')).toBeChecked();
  await expect(label(meAgain, '楓葉')).not.toBeChecked();
  await expect(label(meAgain, '其他')).toHaveValue('市集');
  await expect(labelled(meAgain, BUY_OWN)).toHaveValue('咖啡豆');
  await expect(labelled(meAgain, BRANDS)).toHaveValue('某品牌');
  await expect(labelled(meAgain, '體力')).toHaveValue('easy');
  await expect(labelled(meAgain, '夜間站')).toHaveValue('less');
  await expect(label(meAgain, DISLIKES)).toHaveValue('不想逛神社');

  // 刪掉固定時段那一列：那一列不見、主題日那一列還在；改回純玩，公務那一欄收掉
  await again.getByRole('button', { name: '刪', exact: true }).first().click();
  await expect(label(again, '名稱'), '固定時段那一列刪掉了').toHaveCount(0);
  await expect(label(again, '日期')).toHaveCount(1);
  await expect(label(again, '日期')).toHaveValue('2027-05-02');
  await label(again, '純玩').check();
  await expect(label(again, WORK_NOTE), '改回純玩').toHaveCount(0);
});

test('新增同行者：一位多一段，填了名字標題跟著變、要辦的事的「誰」選得到他；重新整理後還在；「移除這位」整段不見、那件事的「誰」清掉', async ({ page }) => {
  await openBrief(page);
  // 一開始沒有同行者：第 3 節只有一句說明
  await expect(section(page, S3).getByText('一個人去就跳過；有同行者按下面加一段，一位一段，他要去的、要買的各填各的。', { exact: true })).toBeVisible();
  await expect(label(page, '名字或稱呼')).toHaveCount(0);

  // 加第一位：多一段（標題還是「3. 同行者」，沒名字不寫成「同行者：同行者」），填了名字標題跟著變
  await page.getByRole('button', { name: '新增同行者', exact: true }).click();
  await expect(label(page, '名字或稱呼'), '按了「新增同行者」多一段').toHaveCount(1);
  const first = section(page, S3);
  await expect(first.getByText('他要去的一樣當指定行程排、要買的一樣找店，只是不進你的偏好檔。', { exact: true })).toBeVisible();
  await label(first, '名字或稱呼').fill('阿明');
  await expect(page.getByRole('heading', { level: 2, name: '3. 同行者：阿明', exact: true }), '填了名字，標題跟著變').toBeVisible();
  const ming = section(page, '3. 同行者：阿明');
  await label(ming, '只同行哪幾天（空＝整趟）').fill('5/2–3');
  await labelled(ming, GO).fill('溫泉');
  await labelled(ming, BUY_OWN).fill('明信片');
  await labelled(ming, '體力').selectOption({ label: '可以操' });
  await expect(ming.getByRole('heading', { level: 3 }), '同行者那一段的三個小節').toHaveText(['3.1 要去的（指定行程：點名就排）', '3.2 要買的（品項）', '3.3 這趟的調整（只影響這趟）']);

  // 加第二位
  await page.getByRole('button', { name: '新增同行者', exact: true }).click();
  await expect(label(page, '名字或稱呼'), '再按一次再多一段').toHaveCount(2);
  await label(section(page, S3), '名字或稱呼').fill('小華');
  await expect(page.getByRole('heading', { level: 2 }), '一位一段').toHaveText([S1, S2, '3. 同行者：阿明', '3. 同行者：小華', S4, S5]);

  // 要辦的事加一列：「誰」選得到每一位，預設是我
  const tasks = section(page, S5);
  await addRow(tasks).click();
  await expect(label(tasks, '什麼'), '按了「＋一列」多一件事').toHaveCount(1);
  await label(tasks, '什麼').fill('換 SIM');
  await label(tasks, '期限（可空）').fill('2027-05-01T15:00');
  const who = labelled(tasks, '誰');
  await expect(who.getByRole('option'), '「誰」的選項').toHaveText(['—', '我', '阿明', '小華']);
  await expect(who.getByRole('option', { name: '我', exact: true }), '預設是我').toHaveAttribute('value', 'me');
  await expect(who).toHaveValue('me');
  await who.selectOption({ label: '阿明' });
  const mingId = await who.inputValue();
  expect(mingId, '選了阿明').not.toBe('me');

  // 重新整理：兩段、名字、同行哪幾天、那件事是誰的都還在
  await reloadBrief(page);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([S1, S2, '3. 同行者：阿明', '3. 同行者：小華', S4, S5]);
  const mingAgain = section(page, '3. 同行者：阿明');
  await expect(label(mingAgain, '名字或稱呼')).toHaveValue('阿明');
  await expect(label(mingAgain, '只同行哪幾天（空＝整趟）')).toHaveValue('5/2–3');
  await expect(labelled(mingAgain, GO)).toHaveValue('溫泉');
  await expect(labelled(mingAgain, BUY_OWN)).toHaveValue('明信片');
  await expect(labelled(mingAgain, '體力')).toHaveValue('hard');
  const tasksAgain = section(page, S5);
  await expect(label(tasksAgain, '什麼')).toHaveValue('換 SIM');
  await expect(label(tasksAgain, '期限（可空）')).toHaveValue('2027-05-01T15:00');
  await expect(labelled(tasksAgain, '誰')).toHaveValue(mingId);

  // 移除阿明：他那一段不見、剩小華；那件事的「誰」清掉、選項裡也沒有他了
  await mingAgain.getByRole('button', { name: '移除這位', exact: true }).click();
  await expect(page.getByRole('heading', { level: 2 }), '移除之後').toHaveText([S1, S2, '3. 同行者：小華', S4, S5]);
  await expect(labelled(tasksAgain, '誰').getByRole('option')).toHaveText(['—', '我', '小華']);
  await expect(labelled(tasksAgain, '誰'), '那件事原本是阿明的').toHaveValue('');
  await expect(label(tasksAgain, '什麼'), '那件事本身還在').toHaveValue('換 SIM');
  // 再移除小華：回到沒有同行者的樣子
  await section(page, '3. 同行者：小華').getByRole('button', { name: '移除這位', exact: true }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([S1, S2, S3, S4, S5]);
  await expect(section(page, S3).getByText('一個人去就跳過；有同行者按下面加一段，一位一段，他要去的、要買的各填各的。', { exact: true })).toBeVisible();
});

test('代購：加兩列、各填給誰與什麼、勾消耗品；重新整理後還在；按「刪」只刪那一列', async ({ page }) => {
  await openBrief(page);
  const errands = section(page, S4);
  await expect(errands.getByText('不在這趟、但要你帶東西回去的人。勾了消耗品，下次填需求單會自動帶出來問。', { exact: true })).toBeVisible();
  await expect(label(errands, '給誰'), '一開始沒有列').toHaveCount(0);

  await addRow(errands).click();
  await expect(label(errands, '給誰'), '按了「＋一列」多一列').toHaveCount(1);
  await label(errands, '給誰').fill('阿姨');
  await label(errands, '什麼').fill('睫毛膏');
  await label(errands, '數量').fill('2');
  await label(errands, ERRAND_NOTE).fill('黑色、防水');
  await label(errands, '消耗品').check();
  await addRow(errands).click();
  await expect(label(errands, '給誰')).toHaveCount(2);
  await label(errands, '給誰').last().fill('同事');
  await label(errands, '什麼').last().fill('鑰匙圈');
  await label(errands, '數量').last().fill('5');

  await reloadBrief(page);
  const again = section(page, S4);
  await expect(label(again, '給誰')).toHaveCount(2);
  await expect(label(again, '給誰').first()).toHaveValue('阿姨');
  await expect(label(again, '什麼').first()).toHaveValue('睫毛膏');
  await expect(label(again, '數量').first()).toHaveValue('2');
  await expect(label(again, ERRAND_NOTE).first()).toHaveValue('黑色、防水');
  await expect(label(again, '消耗品').first()).toBeChecked();
  await expect(label(again, '給誰').last()).toHaveValue('同事');
  await expect(label(again, '什麼').last()).toHaveValue('鑰匙圈');
  await expect(label(again, '數量').last()).toHaveValue('5');
  await expect(label(again, '消耗品').last()).not.toBeChecked();

  // 刪第一列：剩同事那一列
  await again.getByRole('button', { name: '刪', exact: true }).first().click();
  await expect(label(again, '給誰')).toHaveCount(1);
  await expect(label(again, '給誰')).toHaveValue('同事');
  await expect(label(again, '什麼')).toHaveValue('鑰匙圈');
  await reloadBrief(page);
  await expect(label(section(page, S4), '給誰'), '刪掉的那一列重新整理後也沒有回來').toHaveValue('同事');
});
