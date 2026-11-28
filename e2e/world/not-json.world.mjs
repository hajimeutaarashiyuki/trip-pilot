// 不是 JSON 的檔（給「更新失敗」用）：網址打成一個網頁的時候伺服器回的就是這種東西。
// 收這一個網址（not-json.json），設定頁要寫「更新失敗：這個網址回來的不是打包檔，檢查網址有沒有打錯。」，原本的旅程不動。
export default { text: '<!doctype html>\n<html lang="zh-Hant"><head><meta charset="utf-8"><title>不是打包檔</title></head><body><p>這是一個網頁，不是打包檔。</p></body></html>\n' };
