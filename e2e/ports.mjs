// 跟系統要埠（測試伺服器的埠、測試裡另外起的伺服器的埠、「連不上」用的沒人在聽的埠都從這裡要）。
// 為什麼不直接用系統給的：這台電腦的動態埠從 1024 起，系統偶爾會給到 Chrome 不准連的埠（下面那張表）。Chrome 對那些埠一律回 net::ERR_UNSAFE_PORT、連都不連——
// 測試伺服器剛好拿到的那一輪，每一條開頁都紅在那一句，跟程式有沒有壞無關（11-29 約 170 次開跑撞到 1 次：系統給了 6669，137 條裡 135 條紅）。
// playwright.config.mjs、e2e/settings-update-fail.spec.mjs、e2e/pwa.spec.mjs 用的是同一份表（只有這一份）；e2e/kit.spec.mjs 有一條自檢。
import { createServer } from 'node:net';

// === 需修改 ===
/**
 * 不拿來用的埠（1024 以上的；1024 以下的系統不會給）：
 * 1719、1720（H.323）、1723（PPTP）、2049（NFS）、3659、4045、5060、5061（SIP）、6000（X11）、6566、6665–6669、6697（IRC）、10080——
 *   這 17 個是 Chromium 的 net/base/port_util.cc kRestrictedPorts 列的；11-29 用這台的 Chrome 157 逐個開過，都是 ERR_UNSAFE_PORT。
 * 4190、6679——Fetch 規格的壞埠清單有、Chromium 還沒列（同一次實測這兩個是一般的「連不上」）；多避兩個埠沒有壞處，哪天 Chrome 跟上也不用改。
 */
export const CHROME_BLOCKED = Object.freeze([1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080]);
/** 連續要到幾次都在表上就放棄（表上只有 19 個埠，正常一兩次就要到了；連著這麼多次代表要埠的那一段壞了）。 */
const MAX_TRIES = 30;
// === 需修改（以上）===

/** 跟系統要一個現在沒人用的埠：聽 0 號埠讓系統挑、記下來、立刻關掉。 */
export function askSystemPort(host = '127.0.0.1') {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, host, () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

/**
 * 要一個「現在沒人用、而且 Chrome 連得上」的埠：系統給到表上的埠就再要一個。
 * 拿到之後沒有人在聽（伺服器要自己去聽它；拿來當「連不上」的網址就直接用）。ask 是跟系統要埠的那一步，只有自檢會換掉。
 */
export async function freePort({ host = '127.0.0.1', ask = askSystemPort } = {}) {
  const refused = [];
  for (let i = 0; i < MAX_TRIES; i += 1) {
    const port = await ask(host);
    if (!CHROME_BLOCKED.includes(port)) return port;
    refused.push(port);
  }
  throw new Error(`跟系統要了 ${MAX_TRIES} 次埠，每一次都是 Chrome 不准連的（${refused.join('、')}）`);
}
