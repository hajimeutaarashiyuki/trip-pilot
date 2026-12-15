// 畫面文字集中在這裡。程式鍵值不得直接印到畫面（UX 鐵律）；店型、優先度、狀態都在這裡翻成人話。
const fmtAt = (at) => (at ? new Date(at).toLocaleString('zh-TW', { hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '不明');

/**
 * 一站的簡介：導讀的那句（guide.intro）有就用它，沒有退回 highlight。站卡那行、換一家清單、二選一的 B、走廊清單、安插的選項、早餐的「或 X」都用這一個
 * （原話 #177「單看店名 我會不清楚選哪間好」、#193「還有選項沒有簡介」）。
 */
export function introOf(poi) {
  return poi?.guide?.intro ?? poi?.highlight ?? null;
}

export const TEXT = {
  appName: 'Trip Pilot',
  // 空白頁與設定頁的字不分裝置（11-06 第二批）：這一頁桌機也會開（桌機伺服器供應 /app/ 填需求單），不寫「手機」
  shellHint: '還沒有旅程。出發前在電腦上排好、打包，再到「設定」按一次「更新」就會出現在這裡。',
  loadDemo: '載入仙台示範',
  updateBanner: '有新版本',
  updateButton: '重新載入',
  version: (v) => `版本 ${v}`,
  tabs: { plan: '整趟', now: '現場', pool: '候選', settings: '設定' },

  // 規劃頁
  anchorOf: (name) => (name ? `主行程：${name}` : '主行程：還沒選'),
  themeOf: (cat) => `${CATEGORY[cat] ?? cat}主題日`,
  walkTo: (min) => `走 ${min} 分`,
  rideTo: (walk, ride) => `車 ${ride} 分、走 ${walk} 分`,
  closesAt: (hm) => `${hm} 關`,
  endsAt: (hm) => `${hm} 散場`,
  dropped: '今天排不進',
  swap: '換一家',
  remove: '不去了',
  noSwap: '附近沒有同類型、順路又開著的店',
  // 餐段的換一家不分店型（原話 #195），沒有候選時那一句也照餐別寫，不寫「同類型」
  noSwapMeal: (meal) => `附近沒有能當${meal}、順路又開著的店`,
  // 清單上每一家都先試排過（engine/choices.js pinnedSwapCheck；11-24 起不分釘不釘住），有候選卻全被試排濾掉時多半句：釘住的日子用前一句、其餘用後一句
  noSwapPinnedTail: '（照你調過的順序，換了會害別的站排不進的不列）',
  noSwapFitTail: '（換了會害別的站排不進的不列）',
  swapNote: (d) => (d > 0 ? `多繞 ${d} 分` : '順路'),
  // 換一家清單上，別天已經排了的店後面的小標（11-24；主控定）：它現在在哪一天——選了就把它挪過來
  swapElsewhere: (day, dropped = false) => `${day}${dropped ? '勾了沒排進' : '已排'}`,
  // 清單裡只要有一家帶那個小標，就在清單最上面（餐別那一句下面）多這一行說明（主控 11-24 定的字；整份清單六家全帶小標時看不出選了會怎樣。
  // 寫「原本在那一天」不寫「已經排在那一天」：小標有「已排」與「勾了沒排進」兩種，後一種其實沒排進去）
  swapMoveHint: '標了日期的店原本在那一天，選了就挪到這裡',
  // 帶日期小標的每一家，選之前就看得到它原本那天會怎樣（11-29；主控定的字，推導——原話 #206 說的是挪店之後原本那天少一站「很嚴重要先修」）：
  // 那個位置引擎會補一家就講補誰；補不了就講空著，被挪走的是那天的某一餐、補不了時把餐別講出來。
  // night（主控 11-29 裁決 D-2）：補上（或空著）之後那天多了「今晚沒排夜間站」就接在那一行最後——寫「改成 X」的不一定沒有代價
  // （被挪走的是那天唯一的夜間站、補上的只當晚餐；對抗審查在七天包 41 筆「改成 X」裡量到 5 筆）
  swapWill: {
    fill: (day, name) => `選了：${day}那一站改成 ${name}`,
    empty: (day) => `選了：${day}那一站會空著`,
    lose: (day, meal) => `選了：${day}會少${meal}`,
    night: '，那天會少夜間站',
  },
  // 他換掉過的店（這趟哪一天換一家換掉的）在清單上的小標：排在還沒排的店最前面、不佔最多 6 家的名額
  // （原話 #208「換掉的店 不會自動捕進來 但換一家的選項還是要有這間店」；字是主控定的）
  swapHeld: '之前換掉的',
  // 挪店之後引擎補上的那一站，卡上多一句來由（11-29；主控定的字）。name＝原本排在這裡、被挪走的那一家。
  // 補的那一家是他的勾選（鍵跟一般的站一樣）用前一句；記成引擎排的站（只有「不去了」）用後一句、接在引擎那一句後面。
  // 不寫它挪到哪一天（主控 11-29 裁決 D-1）：那一家之後再被挪到第三天、在那天按「不去了」、被換掉，寫了日期就變成假話
  // （11-29 上午那一版是「補上的：原本這裡的 X 挪到 M/D 了…」；對抗審查在七天包「再挪一次」55 筆裡量到 26 筆做完日期不對）。這兩句怎麼按都是真的。
  refilled: (name) => `補上的：原本排的 ${name} 挪走了，不合意就按『換一家』`,
  refilledEngine: (name) => `補上的：原本排的 ${name} 挪走了`,
  // 換一家清單最上面一句講在換哪一餐（原話 #195）；候選有那一餐的說明就多一行，不分店型
  swapTitle: (meal) => `${meal}換一家`,
  mealNote: (meal, note) => `可以當${meal}：${note}`,
  openUnknown: '營業時間沒查到，要先確認',
  replan: '重排',
  dayScore: (score, penalty) => (penalty > 0 ? `這天有 ${Math.round(penalty)} 分鐘的勉強` : '這天沒有勉強的地方'),
  // taken：釘住順序的日子（安插之後）這條順序用掉幾分留白（plan.openSlotUsedMin）
  openSlotLine: (min, used, taken = 0) => `留白 ${min} 分（${['排在最後', used > 0 ? `等開門用掉 ${used} 分` : '', taken > 0 ? `調過的行程用掉 ${taken} 分` : ''].filter(Boolean).join('；')}）`,
  openSlotNone: '這天沒留白',
  openSlotSkipped: (dayMin) => `這天只有 ${dayMin} 分鐘，留白沒從時窗扣`,
  darkBefore: (hm) => `天黑 ${hm} 前`,
  mapLink: '地圖',
  routeLink: '路線',
  restInserted: '引擎插的恢復站，不要就按『不去了』',
  fillerInserted: '引擎排進來填空檔的站，不要就按『不去了』',
  onTheWayInserted: '順路，引擎排進來的，不要就按『不去了』',
  spotInserted: (hm) => `坐下來的地方，引擎排的；坐到 ${hm} 再去下一站，不要就按『不去了』`,
  // 引擎排的早餐後來不再是那天的早餐（他在它前面插了一家能當早餐的店）：卡上的鍵回到一般的「不去了」，那一句也用一般的寫法
  engineInserted: '引擎排進來的，不要就按『不去了』',
  undoRemoved: (name, day) => `已把 ${name} 從 ${day} 拿掉`,
  // 換一家也有一次性的復原（11-12 畫面審查；原話 #171、#181 同一套）
  undoSwapped: (from, to, day) => `已把 ${day} 的 ${from} 換成 ${to}`,
  // 換了之後重排，選的那一家還是排不進（今天沒開、撞到當天別的限制）：講實情，不寫「換成」（11-17 畫面審查：之前不看結果一律寫換好了）
  undoSwapUnplaced: (from, to, day) => `已把 ${day} 的 ${from} 拿掉，但 ${to} 今天排不進`,
  // 二選一選的那一家自己排不進：接在「A 已排到 8/17」後面（不混進「擠掉了…」——那是被它擠掉的別站）
  chosenUnplaced: (name) => `${name} 今天排不進`,
  // 換一家選了別天已經排的店（挪過來）：緊接在「已把 … 換成 B」後面的括號講它從哪一天來（11-24 傍晚主控定的短寫法；店名不寫第二次）。
  // 排在別天的（他勾的、引擎排的都一樣寫）「（從 8/12（三）挪過來）」；只是勾在別天、沒排進的「（原本勾在 8/13（四）、那天沒排進）」。
  // 11-29 起括號裡接著講它原本那天空出來的位置（原話 #206；字是主控定的）：fill＝引擎補上的那一家的店名「，那天補上 X」；null＝沒有店可補「，那天那一站空著」；
  // 不給（undefined：不經過清單直接叫動作、試排沒過的那種）就照舊只寫挪過來
  swapMovedFrom: (how, day, fill) => (how === 'dropped' ? `（原本勾在 ${day}、那天沒排進）` : `（從 ${day}挪過來${fill === undefined ? '' : fill ? `，那天補上 ${fill}` : '，那天那一站空著'}）`),
  // 換一家、「或 B」之後這天多出來的黃字與提示只寫句數，接在復原列最後（黃字本身在那天看得到；主控 11-24 傍晚定）。
  // 那一句裡另有別的日期（挪店、順延）時「這天」會讀成那一天，改寫日期（day；推導）
  moreWarnings: (n, day = null) => `${day ? `${day} ` : '這天'}多 ${n} 句提醒`,
  undo: '復原',
  undoClose: '關閉',
  // 動到的那天以外，別天的行程也跟著變了（ui/other-days.js；接在復原列那一句後面）：他只動一天、別天卻變了要講（11-12 畫面審查）
  otherDays: {
    lead: (list) => `別天跟著變了：${list}`,
    day: (day, parts) => `${day} ${parts}`,
    dropped: (names) => `${names} 排不進了`,
    revived: (names) => `${names} 排進來了`,
    breakfastTo: (name) => `早餐換成 ${name}`,
    breakfastGone: (name) => `早餐 ${name} 沒排了`,
    breakfastNew: (name) => `多排了早餐 ${name}`,
    swapped: (a, b) => `引擎排的 ${a} 換成 ${b}`,
    gone: (names) => `少了引擎排的 ${names}`,
    came: (names) => `多了引擎排的 ${names}`,
    reordered: '順序變了',
    reorderedToo: '順序也變了',
    more: (days) => `另外 ${days} 也變了`,
    // 挪店之後它原本那天掛在站上的黃字多了幾句（主控 11-29 裁決 D-8）：只寫句數，接在那天那一段最後——「8/14（五） 今晚沒排夜間站、多 1 句提醒」，
    // 那天沒有別的事要講就是「8/14（五） 多 1 句提醒」（跟這天的 moreWarnings 同一個句型、同一套算法；整天的那幾句前面逐句講過了，不算在這個數字裡）
    warnedMore: (n) => `多 ${n} 句提醒`,
  },
  // 走廊清單「升級成站」＝安插（11-06 第二批；原話 #192「不應該把原本的行程刪掉 應該是安插進來」、#194「再跳一組選項問我 要壓縮哪個行程或是砍掉」、#193 選項要有簡介）：
  // 排得下就直接插、頂端復原列講插在誰跟誰之間；排不下在那一家底下展開一組選項，選了還排不下再問一輪（最多三輪）
  trying: '正在試排…',
  insert: {
    between: (x, a, b) => `已把 ${x} 插在 ${a} 和 ${b} 之間`,
    first: (x, b) => `已把 ${x} 排成第一站（${b} 之前）`,
    last: (x, a) => `已把 ${x} 接在 ${a} 之後`,
    only: (x) => `已把 ${x} 排進這天`,
    // early：原本的站最多提早幾分（選了「不去某站」時後面是提早；11-12 畫面審查：之前只看有沒有站變晚，後面提早 64 分也寫「時刻不變」）
    // 有站變晚、也有站提早時兩個都寫（11-17 畫面審查；跟選項上那一句 fits 同一種寫法——之前選項寫「最多順延 30 分、提早 13 分」，套用後這一句只剩順延，三包 38 次都是）
    shift: (n, early = 0) => (n > 0 && early > 0 ? `後面最多順延 ${n} 分、提早 ${early} 分` : n > 0 ? `後面順延 ${n} 分` : early > 0 ? `後面最多提早 ${early} 分` : '其餘各站的時刻不變'),
    slack: (m) => `（用掉留白 ${m} 分）`,
    shrunk: (name, to) => `${name} 縮短成 ${to} 分`,
    revived: (name) => `原本排不進的 ${name} 也排進來了`,
    why: (x, msgs) => `插進 ${x} 之後排不下：${msgs}`,
    still: (msgs) => `還是排不下：${msgs}`,
    short: (n) => `（差 ${n} 分）`,
    stillShort: (n) => `（還差 ${n} 分）`,
    chosen: (list) => `已選：${list}`,
    pick: '選一個讓它排得下，或算了不插：',
    pickNone: '單選一項不夠：先選一項，下一輪再調，或算了不插：',
    pickMore: (round, max) => `再選一項（第 ${round} 輪，最多 ${max} 輪）：`,
    pickLast: '最後一輪，只列選了就排得下的：',
    // 選項分兩組（11-17；原話 #194「要壓縮哪個行程或是砍掉」）：每組一行小標；每個選項第一行是店名＋右邊的重點（少待寫幾分變幾分、不去寫店型，引擎排的站多一個小標）
    groupShorten: '少待一點',
    groupDrop: '這站不去',
    // 「這站不去」有 6 個以上時，前 4 個以外的收在這顆鍵後面（11-24；至少藏 2 個才收）：按了展開、不再收回
    more: (n) => `再列 ${n} 站`,
    mine: '（要插的這家）',
    engineTag: '引擎排的',
    dwellChange: (from, to) => `${from} → ${to} 分`,
    dead: '這一段插不進這家',
    deadLater: '調到這裡還是排不下，這一段插不進這家',
    shortenNew: (name, from, to) => `${name} 只待 ${to} 分（原本 ${from} 分）`,
    shorten: (name, from, to) => `${name} 少待 ${from - to} 分（${from}→${to}）`,
    drop: (name) => `不去 ${name}`,
    // 有站變晚、也有站提早（選了「不去」中間某一站）兩個都寫（11-17；之前只寫順延，例：寫順延 31 分、實際另有站提早 34 分）。
    // 寫短的那一種：「後面有的站最多順延 30 分、有的最多提早 13 分」在 390px 寬的選項鍵上會折成兩行（實量每顆多 21px）
    fits: (shift, slack, early = 0) => ['排得下', shift > 0 && early > 0 ? `後面最多順延 ${shift} 分、提早 ${early} 分` : shift > 0 ? `後面最多順延 ${shift} 分` : early > 0 ? `後面最多提早 ${early} 分` : '其餘各站的時刻不變', slack > 0 ? `用掉留白 ${slack} 分` : ''].filter(Boolean).join('，'),
    needMore: (n) => (n != null ? `還差 ${n} 分，要再調一項` : '還排不下，要再調一項'),
    adds: (msgs) => `會多一句：${msgs}`,
    revives: (names) => `原本排不進的 ${names} 會排進來`,
    cancel: '算了，不插',
  },
  // 釘住順序的日子（安插之後；主控定的落地 A2）：日期下面一行小字＋小鍵，按了解除、整天交回引擎重排
  pinnedNote: '這天照你調過的順序排',
  unpin: '讓引擎重排這天',
  undoUnpinned: (day) => `已讓引擎重排 ${day}`,
  // 早餐（11-06 第二批；原話 #196「早餐的按鈕會不太一樣 不是不去了可能是改天去或是我吃飯店早餐」、#197 沒去到的後面再推薦一次）
  breakfast: {
    tag: '早餐',
    inserted: '引擎先挑的早餐，不合意就按『換一家』；也可以改天去、或吃飯店早餐',
    insertedNow: '引擎先挑的早餐；不去就按『吃飯店早餐』或『改天去』',
    // 旅程最後一天的早餐卡沒有「改天去」（後面沒有日子可以去；11-17）：那一句也不提它
    insertedLast: '引擎先挑的早餐，不合意就按『換一家』；也可以吃飯店早餐',
    insertedNowLast: '引擎先挑的早餐；不去就按『吃飯店早餐』',
    later: '改天去',
    hotel: '吃飯店早餐',
    back: '改回來',
    offHotel: '早餐在飯店吃',
    // 原定那家是他自己勾的站（按了就從這天拿掉）：把店名寫出來，不然那一站無聲不見（11-12 畫面審查）
    offHotelPicked: (name) => `早餐在飯店吃（${name} 這天不去）`,
    offHotelMoved: (name, day) => `早餐在飯店吃（${name} 改到 ${day} 去）`,
    offLater: (name) => (name ? `早餐這天不排（${name} 改天去）` : '早餐這天不排'),
    offMoved: (name, day) => `早餐這天不排（${name} 改到 ${day} 去）`,
    offerFrom: (day) => `（${day} 沒去的）`,
    offerLoose: (day, name) => `${day} 沒去的 ${name} 這天早上可以去`,
    take: '排進這天',
    undoHotel: (day) => `${day} 的早餐改成在飯店吃`,
    undoHotelPicked: (name, day) => `${day} 的早餐改成在飯店吃，${name} 這天不去`,
    undoLater: (name, day) => `${day} 不排早餐，${name} 改天去`,
    undoTaken: (name, day) => `已把 ${name} 排成 ${day} 的早餐`,
    // 按了「改天去」「吃飯店早餐」之後，後面目前沒有排得進這家的日子（engine/trip.js breakfastLaterDays 回空陣列）：接在復原列那一句後面（11-17；原話 #196、#197——
    // 之前這種時候畫面一句話都沒有，他會以為後面會再推薦）。那一句裡已經有店名就用前一句；沒有店名（原定那家是引擎排的、他按吃飯店早餐）用後一句把店名寫出來
    noLaterDay: '；目前後面沒有排得進這家的日子',
    noLaterDayNamed: (name) => `；原定的 ${name} 目前後面沒有排得進的日子`,
    // 候選頁：被「吃飯店早餐／改天去」拿掉的勾選站那一列的尾巴（之前寫「沒排進」；11-17）
    poolHotel: (day) => `${day} 早餐在飯店吃，這天不去`,
    poolLater: (day) => `${day} 不排早餐，改天去`,
  },
  // 二選一與順延（T16；原話 #119、#138）：站卡「或 B」、排不進清單「排到別天」、順延到的那天「從 8/15 順延」、候選頁「順延中」
  orChoice: '或',
  choiceDroppedNote: '今天只塞得下一家',
  deferButton: '排到別天',
  deferredTo: (name, day) => `${name} 已排到 ${day}`,
  deferredUnplaced: (name) => `${name} 先留在候選池（別天排不進）`,
  deferredFrom: (day) => `從 ${day} 順延`,
  deferredPending: '順延中：別天排得進再排',
  deferredDroppedNote: (day) => `從 ${day} 順延來的`,
  displacedNote: (list) => `擠掉了 ${list}`,
  displacedOne: (day, name) => `${day} 的 ${name}`,
  working: '正在重排…',
  noticeClose: '關閉',
  appliedLine: '現場改過',
  appliedLost: '現場改案拿掉的',
  appliedDropped: '旅程更新過了，現場改過的走法已丟掉，照引擎重排的走',
  // 走廊清單（T15；原話 #57、#124）：掛在移動那行旁邊，不是站
  corridorCount: (n) => `經過 ${n} 家`,
  corridorList: (names, more) => `${names.join('、')}${more > 0 ? ` 等 ${names.length + more} 家` : ''}`,
  corridorSuggest: (min, list) => `這段走 ${min} 分，經過 ${list}，可升級`,
  corridorTitle: '這段路會經過的店，不是站：不排時間；進去了算落後，先吃留白',
  corridorDwell: (min) => `進去約 ${min} 分`,
  corridorDist: (m) => `離路線 ${m} 公尺`,
  upgradeStop: '升級成站',
  visitedMark: '我進去了',
  visitedDone: '進去過了',
  corridorNow: (list) => `會經過：${list}`,

  // 現場
  nextStop: '下一站',
  leaveNow: '出發去下一站',
  arrivedHere: '我現在在這站',
  dayDone: '今天走完了',
  late: (min) => `落後 ${min} 分`,
  early: (min) => `不急，還有 ${min} 分`,
  waitOpen: (min) => `等開門 ${min} 分（算留白）`,
  firstLeg: (time, t) => `${time} 出門，${t}`,
  hardLimit: (name, hm) => `${name} ${hm} 關門，這樣走會趕不上`,
  hardLimitDark: (name, hm) => `${name} ${hm} 天黑，這樣走會趕不上`,
  hardLimitEnds: (name, hm) => `${name} ${hm} 就散了，這樣走會趕不上`,
  proposals: '接下來可以這樣走',
  takeThis: '照這個走',
  keepGoing: '照原本的走',
  proposalEmpty: '（今天到此為止）',
  proposalLost: (names) => `少掉：${names}`,
  proposalEatsSlack: (n) => `吃掉留白 ${n} 分`,
  proposalOverSlack: (m) => `超過留白 ${m} 分`,
  proposalsNone: '沒有跟現在不一樣的走法',
  skipStop: '略過這站',
  jumpToday: '切到今天',
  tired: '累了／腳痛',
  tiredTitle: '先坐一下，少走路',
  tiredClose: '先不用',
  tiredRestInserted: (name) => `插了 ${name} 休息`,
  tiredRestPinned: (name) => `先去 ${name} 坐一下`,
  simulate: '試走模式',
  simOff: '用真的時間',
  simPlus: (m) => `＋${m} 分`,
  simReset: '回到出門',
  pickDay: '哪一天',
  rateTitle: (name) => `${name} 怎麼樣？`,
  rateSkip: '略過',
  stars: ['', '踩雷', '留著', '順路才排', '備案', '優先', '必去'],
  rateLater: (when, names) => `${when}去的 ${names} 還沒評分`,
  rateLaterWhen: (daysAgo, label) => (daysAgo === 1 ? '昨天' : daysAgo === 2 ? '前天' : label),
  rateLaterSkip: '略過',
  restInsertedNow: '引擎插的恢復站，不想休息可以略過',
  fillerInsertedNow: '引擎排進來填空檔的站，不想去可以略過',
  onTheWayInsertedNow: '順路排進來的，不想去可以略過',
  spotInsertedNow: (hm) => `坐下來的地方，坐到 ${hm} 再走；不想坐可以略過`,
  engineInsertedNow: '引擎排進來的，不想去可以略過',
  openMaps: 'Google Maps 路線',

  // 設定
  settingsTitle: '這四個數字你旅途中會想動',
  walkBudget: '一天走路上限（分鐘）',
  openSlot: '每天留白（分鐘）',
  departHM: '預設幾點出門',
  nightSlot: '每晚排夜間站',
  packSection: '旅程資料',
  packUrl: '打包檔網址（桌機）',
  update: '更新',
  updating: '更新中…',
  updated: (name, at) => `更新好了：${name}（${fmtAt(at)}）`,
  // 更新失敗分兩種（11-17）：連不上（fetch 自己丟錯——桌機沒開、不在同一個網路、這台裝置沒有網路）用白話講，不帶瀏覽器的英文（之前是「更新失敗：Failed to fetch。…」）；
  // 其他的照舊帶原文（HTTP 狀態碼、「這不是 Trip Pilot 的打包檔」、「打包檔版本 N 比 App 新，先更新 App」…）。hasTrip＝這台裝置現在有旅程：有才接「原本的旅程還在」
  // ——之前一律接「沒網路的話，…」，版本不合、網址打錯時那半句讀起來不通
  updateOffline: (hasTrip = false) => `更新失敗：連不上桌機，或這台裝置沒有網路。${hasTrip ? '這台裝置裡原本的旅程還在。' : ''}`,
  updateFailed: (msg, hasTrip = false) => `更新失敗：${msg}。${hasTrip ? '這台裝置裡原本的旅程還在。' : ''}`,
  // 回來的東西不是 JSON（網址打成網頁、打成 App 自己的 /app/；選到別種檔案）：接在「更新失敗：」後面的那半句，不帶解析錯誤的英文原文（11-17 畫面審查）
  updateNotJson: '這個網址回來的不是打包檔，檢查網址有沒有打錯',
  importNotJson: '這個檔案不是打包檔',
  needUrl: '先填桌機的打包檔網址',
  importFile: '從檔案載入',
  noPack: '這台裝置還沒有旅程',
  lastPack: (name, at) => `這台裝置裡的旅程：${name}（打包於 ${fmtAt(at)}）`,
  goUpdate: '去更新',
  saved: '已存',
  // 規劃頁的改動存在手機（T16b；原話 #154、#121）：設定頁「旅程資料」一行「本機改動：N 天有改」＋「還原成打包版」（按兩次）；手機更新了新打包就丟掉、規劃頁頂端一句
  tripEdits: {
    label: '本機改動',
    none: '沒有',
    days: (n) => `${n} 天有改`,
    deferredOnly: '只有順延紀錄',
    reset: '還原成打包版',
    resetConfirm: '再按一次就還原',
    restored: '已還原成打包版，照打包檔重排了',
    dropped: '旅程更新過了，上一版的改動已丟掉',
  },
  // 同行者（T19；原話 #136、#144）：設定頁「同行：我、女友（8/13–8/15，輕鬆）」一行；來源是需求單時尾巴「（需求單）」
  companions: {
    label: '同行',
    alone: '一個人',
    me: '我',
    you: '你',
    unnamed: '同行者',
    fromBrief: '（需求單）',
    stamina: { easy: '輕鬆', hard: '可以操' },
    nightSlot: { less: '少排夜間站', none: '不排夜間站' },
    avoid: (list) => `不去${list}`,
    // 需求單「只同行哪幾天」寫了但讀不懂（例：「8/14 晚上到」）：當整趟、這裡講明，他知道要改成 8/14–16 這種寫法
    partialUnread: (text) => `「${text}」看不出是哪幾天，先整趟都算`,
    // 旅程檔沒 persons、需求單有同行者、但城市或日期跟這趟對不上：講明為什麼那些同行者沒算（不是壞掉）
    briefMismatch: '；需求單的城市或日期跟這趟對不上，裡面的同行者沒算',
  },
  // 他勾了在場的人不想去的店型：照排，站卡多一句提示（engine/persons.js personAvoidWarnings；不罰）
  personAvoid: (who, what) => `${who}這趟不想去${what}，你勾了就照排`,

  // 候選
  poolTitle: '候選',
  plannedOn: (label) => `已排 ${label}`,
  notPlanned: '沒排進',
  plannedCount: (count) => `已排 ${count}`,   // 收合的那一列「古著店（8）　已排 5」：這一類排進行程的有幾家（原話 #214 的推導，主控定）

  // 警告（規則的 warn 已是人話；這裡只給分類標題）
  warnTitle: '注意',

  // 需求單頁（T26；docs/brief-template.md v2 的欄位名照抄，研究讀複製出來的文字要對得回模板）
  brief: {
    title: '需求單',
    entry: '需求單',
    fillFirst: '先填需求單',
    intro: '這趟的需求：寫了就凌駕偏好檔，留空＝照預設走。骨架和要辦的事是整趟的，跟同行者有共識後再填；要去的、要買的每人各填各的。改了就自動存在這台裝置，填完按「提交」。',
    // 提交（原話 #186 需求單在電腦上填、提交給 Claude；#188 輸出成一份 MD 檔到 trip-pilot 資料夾）：頁面是桌機伺服器供應的就直接寫進 trips/；
    // 不然跳另存對話框（沒有就下載），請他自己放進 trips。失敗的原因一律用這裡的字，不印伺服器回的英文或代碼
    submit: '提交',
    submitting: '提交中…',
    submitted: (file) => `已交到 ${file}，跟 Claude 說一聲就開始排；之後要改，改完再按一次提交，舊的會留一份`,
    submittedReplaced: (history) => `（這次換下來的那份在 ${history}）`,
    submittedRenamed: (old) => `（檔名跟上次不一樣：上次交的 ${old} 還在的話，不用了記得刪掉）`,
    savedForClaude: (name) => `已存成 ${name}；請放在 trip-pilot 的 trips 資料夾，再跟 Claude 說一聲`,
    submitFellBack: (reason) => `沒交到桌機（${reason}），改成存檔。`,
    submitFailed: (reason) => `沒交出去：${reason}`,
    pickerFailed: '另存沒寫成功，改成下載。',
    mdFileType: 'Markdown 文件',
    submitErrors: {
      offline: '桌機的伺服器沒回應',
      disabled: '桌機的伺服器現在不收需求單',
      'cross-origin': '這一頁不是從桌機的伺服器開的',
      'too-large': '內容超過大小上限',
      'write-failed': '桌機寫檔失敗，檔案可能被別的程式開著',
      unknown: '出了沒預期的錯',
      http: (status) => `桌機的伺服器回了錯誤 ${status}`,
    },
    export: '存成檔案',
    copy: '複製需求單文字',
    import: '從檔案載入',
    clear: '清空',
    clearConfirm: '再按一次就清空',
    exported: (name) => `已存成 ${name}`,
    copied: '已複製，貼給研究就行',
    copyFailed: '這個瀏覽器不給直接複製，從下面的框自己全選複製',
    imported: '已載入',
    importFailed: (msg) => `載入失敗：${msg}`,
    notBriefFile: '這不是需求單的檔案（旅程打包檔要從設定頁載入）',
    notJson: '這不是 JSON 檔',
    cleared: '已清空',
    undo: '復原上一份',
    undone: '已復原上一份',
    addRow: '＋一列',
    remove: '刪',
    meName: '我',
    unset: '未填',
    // §1 骨架
    s1: '1. 這趟的骨架',
    city: '城市（可多個，主據點寫第一個）',
    dateFrom: '日期從',
    dateTo: '到',
    arriveHM: '落地時間',
    departHM: '回程起飛時間',
    flightsHint: '決定第一天和最後一天剩多少；沒填照訂位查',
    // 補問早餐（11-24；原話 #196「但我也有可能在飯店吃早餐」；問法照 docs/brief-template.md §1 住宿那一格的短版）：含早餐的日子規劃時先排成「吃飯店早餐」
    lodging: '住宿（飯店名＋最近車站；換宿就每晚各寫；在比的也可以寫；有沒有含早餐、哪幾天也寫）',
    purpose: '主要目的',
    purposes: { play: '純玩', work: '有公務' },
    workNote: '公務哪天、幾點到幾點被釘住',
    fixedWindows: '固定時段（演唱會、展、朋友約、預約好的店）',
    fwDate: '日期',
    fwStart: '開始',
    fwEnd: '結束',
    fwLabel: '名稱',
    mode: '這趟怎麼移動',
    modes: { transit: '大眾運輸', car: '租車', moto: '重機' },
    modeNote: '路線想法、取還車店、駕照文件與保險辦好沒',
    // 租車／重機時該國要求的駕照文件：讀國家層 drivingPermit.summary（T20；日本是台灣駕照＋日文譯本）；沒國家層就提醒先查
    drivingHint: (summary) => `駕照文件：${summary}`,
    drivingHintNone: '駕照文件：這個國家還沒有國家層資料，出發前先查該國承認哪種駕照文件、保險怎麼辦',
    dayTrips: '一日遊想去幾天',
    dayTripsDirection: '方向（空＝照規則選）',
    themeDays: '主題日（哪一天整天逛同一類；沒有就不填）',
    themeDate: '日期',
    themeCategory: '類別',
    themeCategories: { vintage: '古著', record: '唱片行', cafe: '咖啡廳', zakka: '雜貨選物' },   // 選單上的字：雜貨選物店比照古著店寫「古著」，寫「雜貨選物」（12-08）；全名在下面的 CATEGORY
    departureNote: '出門時間有沒有特別要求（預設 9–10 點，第 3 天起可睡飽）',
    // §2 我、§3 同行者
    s2: '2. 我',
    s3: '3. 同行者',
    companionIntro: '他要去的一樣當指定行程排、要買的一樣找店，只是不進你的偏好檔。',
    addPerson: '新增同行者',
    companionsHint: '一個人去就跳過；有同行者按下面加一段，一位一段，他要去的、要買的各填各的。',
    removePerson: '移除這位',
    personName: '名字或稱呼',
    partialDays: '只同行哪幾天（空＝整趟）',
    partialDaysPlaceholder: '例：8/14–16',
    personUnnamed: '同行者',
    goTitle: '要去的（指定行程：點名就排）',
    go: '店、類別、活動、想逛的區、夜間去處、朋友推薦都寫這裡，一行一項，我來查營業時間和分類',
    goPlaceholder: 'Utah\n神社（求長壽健康的御守給朋友）\n古著店\n唱片行\n二手市集或非連鎖二手店\n清酒吧（可以品嚐各種地酒）\n下北澤',
    mustEat: '一定要吃到的（一行一項）',
    themes: '主題（有就勾）',
    themeList: { sakura: '櫻花', momiji: '楓葉', snow: '雪', matsuri: '祭典', hanabi: '花火' },
    themeOther: '其他',
    buyTitle: '要買的（品項）',
    buyOwn: '這趟想買給自己的（寫具體，一行一項）',
    buyOwnPlaceholder: '咖啡豆\n一件馬皮 double riders\nRed Wing 8875 現貨',
    brandExceptions: '這趟臨時加的例外品牌（一行一個；長期的 BEAMS、Le Labo 已在偏好檔）',
    lastOwn: '上次要買的，點一下加進去：',
    adjustTitle: '這趟的調整（只影響這趟）',
    stamina: '體力',
    staminas: { normal: '正常', easy: '輕鬆一點', hard: '可以操' },
    nightSlot: '夜間站',
    nightSlots: { default: '照預設每晚', less: '少排', none: '不排' },
    dislikes: '這趟不想要的（例：不想去神社、不想逛古著）',
    // §4 代購
    s4: '4. 別人的（代購）',
    errandsIntro: '不在這趟、但要你帶東西回去的人。勾了消耗品，下次填需求單會自動帶出來問。',
    errandFor: '給誰',
    errandWhat: '什麼',
    errandQty: '數量',
    errandNote: '備註（型號、顏色、預算）',
    consumable: '消耗品',
    lastConsumables: '上次的消耗品，點一下加進表：',
    // §5 要辦的事
    s5: '5. 要辦的事',
    // 例子讀國家層 commonErrands（T20）；沒國家層用 tasksExamples（不帶哪一國的東西）
    tasksIntro: (examples) => `行程外、但要在當地辦的事；有期限的會當那天的硬時限。例：${examples.join('、')}。`,
    tasksExamples: ['換 SIM', '取預約票', '改褲長'],
    taskWhat: '什麼',
    taskDeadline: '期限（可空）',
    taskWho: '誰',
    nobody: '—',
    // 複製出來的需求單文字（照 docs/brief-template.md 的標題與列）
    md: {
      title: '行前需求單（Trip Brief）',
      updatedAt: '更新：',
      table: ['欄位', '填'],
      city: '城市（主據點第一個）',
      dates: '天數／日期',
      flights: '航班：落地時間、回程起飛時間',
      lodging: '住宿',
      companions: '同行者',
      purpose: '主要目的',
      fixedWindows: '固定時段',
      mode: '這趟怎麼移動',
      dayTrips: '一日遊',
      themeDays: '主題日',
      departureNote: '出門時間',
      none: '（沒有）',
      blank: '＿＿',   // 模板的空格：沒填名字的同行者、只填一邊的日期、沒寫「什麼」的要辦的事
      dayTripsLine: (n, dir) => `想去 ${n} 天${dir ? `，方向：${dir}` : ''}`,
      goHead: (n) => `${n}.1 要去的（指定行程：點名就排）`,
      go: '要去的',
      mustEat: '一定要吃到的',
      themes: '主題',
      themeOther: '其他',
      buyHead: (n) => `${n}.2 要買的（品項）`,
      buyOwn: '這趟想買給自己的',
      brandExceptions: '這趟臨時加的例外品牌',
      adjustHead: (n) => `${n}.3 這趟的調整（只影響這趟）`,
      stamina: '體力',
      nightSlot: '夜間站',
      dislikes: '這趟不想要的',
      companionHead: (name) => `3. 同行者：${name}`,
      noCompanion: '（這趟沒有同行者）',
      errandsTable: ['給誰', '什麼', '數量', '備註', '消耗品'],
      yes: '是',
      deadline: (d) => `期限 ${d}`,
      who: (name) => `誰：${name}`,
    },
  },
};

export const CATEGORY = {
  shrine: '神社', temple: '寺院', mausoleum: '靈廟', museum: '博物館', artmuseum: '美術館', aquarium: '海生館', zoo: '動物園', garden: '庭園', arcade: '商店街', market: '市場', event: '活動', experience: '體驗', daytrip: '一日遊',
  vintage: '古著店', record: '唱片行', zakka: '雜貨選物店', store: '店', bookstore: '書店', drugstore: '藥妝', gift: '伴手禮', department: '百貨', electronics: '電器', outlet: 'Outlet', street: '街區',
  food: '吃的', cafe: '咖啡廳', bar: '酒吧', brewery: '酒藏', onsen: '溫泉', cruise: '遊覽船', logistics: '交通', venue: '會場', spot: '坐下來的地方', other: '其他',
};

export const PRIORITY = { must: '必去', want: '想去', maybe: '可去' };
