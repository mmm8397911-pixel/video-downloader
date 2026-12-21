// عدّاد الاستخدام لبرنامج «مبروك».
// بيستقبل إشارة صغيرة من البرنامج والموقع، ويكتب في الشيت كل جهاز (برقم مجهول) استخدم البرنامج كام مرة.
// مفيش أي اسم أو صور أو فيديوهات بتتبعت، بس: رقم الجهاز المجهول، ونوع الاستخدام، ومنين (ويندوز أو الموقع).

var HEAD = ["رقم الجهاز", "منين", "أول استخدام", "آخر استخدام", "مرات الفتح", "فيديوهات", "ملفات PDF", "طباعة", "الإجمالي"];
var COL = { open: 5, video: 6, pdf: 7, print: 8 };

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var d = JSON.parse(e.postData.contents);
    var id = String(d.device || "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 40);
    var kind = COL[d.kind] ? d.kind : null;
    if (!id || !kind) return ContentService.createTextOutput("ignored");
    var where = d.where === "web" ? "الموقع" : "ويندوز";

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName("الأجهزة") || ss.insertSheet("الأجهزة");
    if (sh.getLastRow() === 0) {
      sh.appendRow(HEAD);
      sh.getRange(1, 1, 1, HEAD.length).setFontWeight("bold").setBackground("#efe7fd");
      sh.setFrozenRows(1);
      sh.setRightToLeft(true);
    }
    var now = new Date();
    var ids = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues() : [];
    var row = -1;
    for (var i = 0; i < ids.length; i++) if (ids[i][0] === id) { row = i + 2; break; }
    if (row === -1) {
      sh.appendRow([id, where, now, now, 0, 0, 0, 0, 0]);
      row = sh.getLastRow();
    }
    sh.getRange(row, 4).setValue(now);
    var c = sh.getRange(row, COL[kind]);
    c.setValue((Number(c.getValue()) || 0) + 1);
    if (kind !== "open") {
      var t = sh.getRange(row, 9);
      t.setValue((Number(t.getValue()) || 0) + 1);
    }
    return ContentService.createTextOutput("ok");
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return ContentService.createTextOutput("عدّاد مبروك شغال ✔");
}
