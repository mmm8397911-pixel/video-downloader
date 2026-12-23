// تعديل كلام PDF — بنفس الخط والحجم واللون والمكان. كل حاجة على جهازك، مفيش رفع لأي سيرفر.
import * as pdfjsLib from "./lib/pdf.min.mjs";
pdfjsLib.GlobalWorkerOptions.workerSrc = "./lib/pdf.worker.min.mjs";
const { PDFDocument, rgb, degrees, PDFName, PDFDict, PDFArray, PDFRawStream, decodePDFRawStream, pushGraphicsState, popGraphicsState, setTextRenderingMode, TextRenderingMode, setLineWidth, setStrokingColor, setCharacterSqueeze } = window.PDFLib;
const fontkit = window.fontkit;

const $ = (s) => document.querySelector(s);
const pagesEl = $("#pages");
const state = { bytes: null, name: "file.pdf", pdf: null, pages: [], edits: new Map(), fontCache: new Map() };

const ARABIC = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

// ---------- فتح الملف
$("#file").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  state.name = f.name.replace(/\.[a-z0-9]+$/i, "") || "file";
  state.image = null;
  const isPdf = /pdf/i.test(f.type) || /\.pdf$/i.test(f.name);
  if (!isPdf) {
    msg("بيجهّز الصورة…");
    try { state.bytes = await imageToPdf(f); }
    catch (_) { msg("مش قادر أفتح الصورة دي. جرّب صورة JPG أو PNG.", true); return; }
  } else {
    state.bytes = new Uint8Array(await f.arrayBuffer());
  }
  state.edits.clear();
  await openPdf();
});

async function openPdf() {
  pagesEl.innerHTML = "";
  msg("بيفتح الملف…");
  try {
    state.pdf = await pdfjsLib.getDocument({
      data: state.bytes.slice(),
      fontExtraProperties: true,
      disableFontFace: true,
      standardFontDataUrl: "./lib/standard_fonts/",
    }).promise;
  } catch (err) {
    msg(err && err.name === "PasswordException" ? "الملف ده عليه باسورد، افتحه الأول وشيل الباسورد." : "مش قادر أفتح الملف ده. اتأكد إنه PDF سليم.", true);
    return;
  }
  state.pages = [];
  for (let n = 1; n <= state.pdf.numPages; n++) {
    const pg = await renderPage(n);
    state.pages.push(pg);
  }
  $("#start").hidden = true;
  $("#bar").hidden = false;
  $("#save").textContent = state.image ? "💾 حفظ الصورة" : "💾 حفظ الـ PDF";
  updateBar();
  // الصفحات اللي هي صورة (سكانر): نقرا الكلام اللي فيها
  const scanned = state.pages.filter((pg) => !pg.items.length);
  let ocrFail = false;
  for (let i = 0; i < scanned.length; i++) {
    const pg = scanned[i];
    msg((state.image ? "📷 بنقرا الكلام اللي في الصورة…" : `📷 الصفحة دي صورة، بنقرا الكلام اللي فيها… (${i + 1} من ${scanned.length})`) + (i ? "" : " — أول مرة بتاخد شوية وقت"));
    pg.wrap.classList.add("busy");
    try { await ocrPage(pg); } catch (err) { console.error(err); ocrFail = true; }
    pg.wrap.classList.remove("busy");
  }
  const total = state.pages.reduce((a, pg) => a + pg.items.length, 0);
  if (!total) {
    msg(ocrFail ? "مقدرناش نقرا الكلام من الصورة. جرّب تاني أو جرّب على كمبيوتر." : "مالقيناش كلام في الملف ده نقدر نعدّله.", true);
  } else if (scanned.length) {
    msg("دوس على أي كلمة عشان تعدّلها ✍️ • الملف متصوّر، فهنكتب بأقرب خط وحجم ولون للأصل.");
  } else {
    msg("دوس على أي كلام عشان تعدّله ✍️");
  }
}

async function renderPage(n) {
  const page = await state.pdf.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const maxW = Math.min(pagesEl.clientWidth || 900, 900);
  const scale = maxW / base.width;
  const vp = page.getViewport({ scale });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  const wrap = document.createElement("div");
  wrap.className = "pg";
  wrap.style.width = vp.width + "px";
  wrap.style.height = vp.height + "px";
  const cv = document.createElement("canvas");
  cv.width = Math.floor(vp.width * dpr);
  cv.height = Math.floor(vp.height * dpr);
  cv.style.width = vp.width + "px";
  cv.style.height = vp.height + "px";
  wrap.appendChild(cv);
  const layer = document.createElement("div");
  layer.className = "layer";
  wrap.appendChild(layer);
  const lab = document.createElement("div");
  lab.className = "pgno";
  lab.textContent = "صفحة " + n;
  pagesEl.appendChild(lab);
  pagesEl.appendChild(wrap);

  const ctx = cv.getContext("2d", { willReadFrequently: true });
  await page.render({ canvasContext: ctx, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null }).promise;

  const tc = await page.getTextContent({ disableNormalization: true });
  // الحروف زي ما هي متخزّنة في الملف (عشان نعرف «لا» المركّبة ونرجّعها صح)
  const ligFix = await ligatureFixer(page, tc);
  // 1) نجمع الأجزاء (الحروف العربي بتيجي حرف حرف) في سطور وكلمات
  const raw = [];
  tc.items.forEach((it) => {
    if (!it.str || !it.str.trim()) return;
    const [a, b, c, d, e, f] = it.transform;
    if (Math.abs(b) > 0.01 || Math.abs(c) > 0.01 || a <= 0) return; // كلام مايل أو ملفوف: مش بنعدّله
    let fontObj = null;
    try { fontObj = page.commonObjs.get(it.fontName); } catch (_) {}
    raw.push({ str: ligFix.get(it) || it.str, x: e, y: f, w: it.width, size: Math.hypot(c, d), dir: it.dir, fo: fontObj, fid: it.fontName });
  });
  const groups = groupRuns(raw);
  const items = [];
  groups.forEach((g, gi) => {
    const tx = pdfjsLib.Util.transform(vp.transform, [g.size, 0, 0, g.size, g.x, g.y]);
    const h = g.size * scale;
    const left = tx[4], top = tx[5] - h * 0.95, w = g.w * scale;
    const fo = g.fo;
    const rec = {
      id: n + ":" + gi, page: n, str: g.text, x: g.x, y: g.y, w: g.w, size: g.size, parts: g.parts,
      rtl: g.rtl,
      fontName: (fo && fo.name) || "", bold: !!(fo && (fo.bold || fo.black)),
      italic: !!(fo && fo.italic), serif: !!(fo && fo.isSerifFont),
      box: { left, top, w, h },
    };
    const col = sampleColors(ctx, left * dpr, top * dpr, w * dpr, h * 1.15 * dpr);
    rec.color = col.text; rec.bg = col.bg;
    addOverlay(rec, layer, scale);
    items.push(rec);
  });
  return { n, items, scale, wrap, layer, page, vp, cv, dpr };
}

function addOverlay(rec, layer, scale) {
  const { left, top, w, h } = rec.box;
  const el = document.createElement("div");
  el.className = "ti";
  Object.assign(el.style, { left: left + "px", top: top + "px", width: Math.max(w, 6) + "px", height: h * 1.15 + "px" });
  el.title = "دوس عشان تعدّل";
  el.addEventListener("click", () => startEdit(rec, el, scale));
  layer.appendChild(el);
  rec.el = el;
}

// الصورة العادية (JPG/PNG): بنحطها في صفحة PDF عشان نعدّلها، وفي الآخر بنرجّعها صورة زي ما كانت
async function imageToPdf(file) {
  const url = URL.createObjectURL(file);
  const img = await new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = bad; im.src = url; });
  const W = img.naturalWidth, H = img.naturalHeight;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  cv.getContext("2d").drawImage(img, 0, 0);
  URL.revokeObjectURL(url);
  const png = /png|gif|webp|bmp/i.test(file.type);
  const type = png ? "image/png" : "image/jpeg";
  const bytes = await new Promise((ok) => cv.toBlob((b) => b.arrayBuffer().then(ok), type, 0.95));
  cv.width = cv.height = 0;
  const doc = await PDFDocument.create();
  const im = png ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  const pw = W / 2.5, ph = H / 2.5; // كل 2.5 بكسل = نقطة، عشان القراية تبقى بدقة الصورة نفسها
  doc.addPage([pw, ph]).drawImage(im, { x: 0, y: 0, width: pw, height: ph });
  state.image = { W, H, type, ext: png ? "png" : "jpg" };
  return new Uint8Array(await doc.save());
}
async function pdfToImage(bytes) {
  const d = await pdfjsLib.getDocument({ data: bytes.slice(), disableFontFace: true, standardFontDataUrl: "./lib/standard_fonts/" }).promise;
  const pg = await d.getPage(1);
  const vp = pg.getViewport({ scale: state.image.W / pg.getViewport({ scale: 1 }).width });
  const cv = document.createElement("canvas");
  cv.width = state.image.W; cv.height = state.image.H;
  const c = cv.getContext("2d");
  c.fillStyle = "#fff"; c.fillRect(0, 0, cv.width, cv.height);
  await pg.render({ canvasContext: c, viewport: vp }).promise;
  const blob = await new Promise((ok) => cv.toBlob(ok, state.image.type, 0.95));
  cv.width = cv.height = 0;
  return blob;
}

// ================= الملفات المتصوّرة (سكانر) =================
let ocrWorker = null;
function loadScript(src) {
  return new Promise((ok, bad) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = bad; document.head.appendChild(s); });
}
async function getOcr() {
  if (!ocrWorker) {
    ocrWorker = (async () => {
      if (!window.Tesseract) await loadScript("./ocr/tesseract.min.js");
      const base = new URL("./ocr/", location.href).href;
      return window.Tesseract.createWorker(["ara", "eng"], 1, {
        workerPath: base + "worker.min.js", corePath: base + "core/", langPath: base + "lang",
        workerBlobURL: false,
      });
    })();
  }
  return ocrWorker;
}

// الخطوط اللي بنقارن بيها شكل الحروف
const CANDS = { latin: ["sans", "serif", "calibri", "cambria"], arabic: ["naskh", "arsans", "kufi"] };
let matchFontsReady = null;
function loadMatchFonts() {
  if (!matchFontsReady) {
    const jobs = [];
    for (const fam of [...CANDS.latin, ...CANDS.arabic]) for (const w of [0, 1]) {
      const ff = new FontFace(`mbk-${fam}-${w}`, `url(./fonts/${FONTS[fam][w]}.ttf)`);
      jobs.push(ff.load().then((f) => document.fonts.add(f)).catch(() => {}));
    }
    matchFontsReady = Promise.all(jobs);
  }
  return matchFontsReady;
}

const BIDI_MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
async function ocrPage(pg) {
  const base = pg.page.getViewport({ scale: 1 });
  const hs = Math.min(3, Math.max(2, 2200 / base.width)); // حوالي 200-300 نقطة في البوصة
  const vpH = pg.page.getViewport({ scale: hs });
  const cv = document.createElement("canvas");
  cv.width = Math.floor(vpH.width); cv.height = Math.floor(vpH.height);
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
  await pg.page.render({ canvasContext: ctx, viewport: vpH }).promise;
  const [worker] = await Promise.all([getOcr(), loadMatchFonts()]);
  const { data } = await worker.recognize(cv, {}, { blocks: true, text: false });
  const k = pg.scale / hs; // من بكسلات الصورة الكبيرة لبكسلات الشاشة
  let wi = 0;
  const rawLines = [];
  for (const b of data.blocks || []) for (const para of b.paragraphs || []) for (const line of para.lines || []) {
    const lineText = (line.text || "").replace(BIDI_MARKS, "").trim();
    const lineRtl = ARABIC.test(lineText);
    const bl = line.baseline;
    const words = [];
    for (const w of line.words || []) {
      let t = (w.text || "").replace(BIDI_MARKS, "").trim();
      // تنضيف علامات بيقراها غلط جنب الكلام العربي (زي «,؛» بدل «،»)
      if (ARABIC.test(t)) t = t.replace(/,/g, "،").replace(/[،؛,.]{2,}/g, (m) => m[0]).replace(/^[،؛]+/, "");
      if (!t) continue;
      const bb = w.bbox;
      if (bb.x1 - bb.x0 < 3 || bb.y1 - bb.y0 < 4) continue;
      const cx = (bb.x0 + bb.x1) / 2;
      const by = bl && bl.x1 !== bl.x0 ? bl.y0 + ((bl.y1 - bl.y0) * (cx - bl.x0)) / (bl.x1 - bl.x0) : bb.y1;
      const col = sampleColors(ctx, bb.x0 - 2, bb.y0 - 2, bb.x1 - bb.x0 + 4, bb.y1 - bb.y0 + 4);
      const word = { t, bb, conf: w.confidence || 0, by, col, ar: ARABIC.test(t) };
      word.cands = word.conf >= 60 && [...t].length >= 2 ? matchShapes(ctx, word) : [];
      words.push(word);
    }
    if (words.length) rawLines.push({ words, lineRtl, line });
  }
  // ساعات القارئ بيلزق سطرين في سطر واحد: بنفصلهم حسب مكان كل كلمة من فوق لتحت
  const hts = rawLines.flatMap((L) => L.words.filter((w) => [...w.t].length >= 2).map((w) => w.bb.y1 - w.bb.y0)).sort((a, b) => a - b);
  const H = hts.length ? hts[hts.length >> 1] : 30;
  const groups = [];
  for (const L of rawLines) {
    const ws = L.words.slice().sort((a, b) => (a.bb.y0 + a.bb.y1) - (b.bb.y0 + b.bb.y1));
    let g = null;
    for (const w of ws) {
      const cy = (w.bb.y0 + w.bb.y1) / 2;
      if (!g || cy - g.cy > H * 0.6) { g = { words: [], cy, n: 0 }; groups.push({ g, L }); }
      g.words.push(w); g.n++; g.cy += (cy - g.cy) / g.n;
    }
  }
  for (const { g, L } of groups) {
    const words = g.words, lineRtl = L.lineRtl;
    const gb = { x0: Math.min(...words.map((w) => w.bb.x0)), y0: Math.min(...words.map((w) => w.bb.y0)), x1: Math.max(...words.map((w) => w.bb.x1)), y1: Math.max(...words.map((w) => w.bb.y1)) };
    const line = groups.filter((x) => x.L === L).length > 1 ? { bbox: gb, rowAttributes: null } : L.line;
    // نتفق على خط واحد ووزن واحد للسطر كله: كل كلمة بتدّي صوتها لأقرب خط ليها
    const vote = (ar) => {
      const sc = new Map();
      for (const w of words) if (w.ar === ar && w.cands.length) {
        const top = w.cands.reduce((a, b) => (b.score > a.score ? b : a));
        const key = top.fam + "|" + (top.bold ? 1 : 0);
        sc.set(key, (sc.get(key) || 0) + [...w.t].length * top.score);
      }
      let best = null, bv = -1;
      for (const [f, v] of sc) if (v > bv) { bv = v; best = f; }
      return best ? { fam: best.split("|")[0], bold: best.endsWith("|1") } : null;
    };
    const vAr = vote(true), vLa = vote(false);
    const famAr = (vAr && vAr.fam) || "naskh", famLa = (vLa && vLa.fam) || "serif";
    for (const w of words) {
      const fam = w.ar ? famAr : famLa;
      const lineB = w.ar ? !!(vAr && vAr.bold) : !!(vLa && vLa.bold);
      const inFam = w.cands.filter((c) => c.fam === fam);
      const asLine = inFam.find((c) => c.bold === lineB);
      const other = inFam.find((c) => c.bold !== lineB);
      // الكلمة تبقى عريضة/عادية لوحدها بس لو الفرق واضح
      w.pick = asLine && other && other.score - asLine.score > 0.08 ? other : asLine || other || null;
      w.lineB = lineB;
    }
    // الحجم بناخده من الكلمات اللي اتقرت كويس بس (الكلمة اللي جنبها علامات زيادة بتلخبط القياس)
    let sizes = words.filter((w) => w.pick && w.pick.score > 0.8).map((w) => w.pick.size);
    if (!sizes.length) sizes = words.filter((w) => w.pick && w.pick.score > 0.45).map((w) => w.pick.size);
    sizes.sort((a, b) => a - b);
    let medSize = sizes.length ? sizes[sizes.length >> 1] : Math.max(10, (line.rowAttributes && line.rowAttributes.rowHeight) / 1.15 || (line.bbox.y1 - line.bbox.y0) / 1.25);
    // الكلمات في السطر ده مش أطول من العادي، فالحجم مايبقاش أكبر بكتير من العادي
    const lineH = words.map((w) => w.bb.y1 - w.bb.y0).sort((a, b) => a - b)[words.length >> 1];
    if (medSize > Math.max(lineH, H) * 1.6) medSize = Math.max(lineH, H) * 1.15;
    const lineRecs = [];
    // تخانة الخط للسطر كله (من الكلمات اللي اتقرت كويس)
    const th = words.filter((w) => w.pick && w.pick.score > 0.6).map((w) => w.pick.thick).sort((a, b) => a - b);
    const lineThick = th.length ? th[th.length >> 1] : 0;
    // السطر كله قاعد على خط واحد: بناخد الوسط بتاع الكلمات اللي اتقرت كويس
    const bys = words.filter((w) => w.pick && w.pick.score > 0.6).map((w) => w.pick.by).sort((a, b) => a - b);
    const lineBy = bys.length ? bys[bys.length >> 1] : null;
    for (const w of words) {
      const fam = w.ar ? famAr : famLa;
      const good = w.pick && w.pick.score > 0.8;
      const okPos = w.pick && w.pick.score > 0.45; // مكان السطر بنثق فيه حتى لو القراءة مش مية مية
      let size = good ? w.pick.size : medSize;
      size = Math.min(Math.max(size, medSize * 0.94), medSize * 1.06);
      const bb = w.bb;
      const rec = {
        id: pg.n + ":o" + wi++, page: pg.n, str: w.t, ocr: true, conf: w.conf, cands: w.cands,
        rtl: w.ar || (lineRtl && !/[A-Za-z]/.test(w.t)),
        fontName: "", ocrFam: fam, ocrFamAr: famAr, ocrFamLa: famLa,
        bold: good ? w.pick.bold : w.lineB, italic: false, serif: fam === "serif" || fam === "naskh" || fam === "cambria",
        color: w.col.text, bg: w.col.bg,
        hs, vpH,
        hx0: bb.x0, hx1: bb.x1, hy0: bb.y0, hy1: bb.y1,
        ox: okPos ? w.pick.ox : bb.x0, rx: okPos ? w.pick.rx : bb.x1, by: lineBy !== null && Math.abs((okPos ? w.pick.by : w.by) - lineBy) < medSize * 0.25 ? lineBy : okPos ? w.pick.by : w.by,
        size: size / hs,
        strokePt: lineThick > 0.25 ? Math.min(lineThick, (size * 0.05)) * 2 / hs : 0,
        box: { left: bb.x0 * k, top: bb.y0 * k, w: (bb.x1 - bb.x0) * k, h: (bb.y1 - bb.y0) * k },
      };
      addOverlay(rec, pg.layer, pg.scale);
      pg.items.push(rec);
      lineRecs.push(rec);
    }
    lineRecs.sort((a, b) => (lineRtl ? b.hx1 - a.hx1 : a.hx0 - b.hx0));
    const lineObj = { recs: lineRecs, rtl: lineRtl };
    lineRecs.forEach((r) => { r.line = lineObj; });
  }
  cv.width = cv.height = 0;
}

// نقارن شكل الكلمة في الصورة بكل خط عندنا (عادي وعريض) ونختار الأقرب
const mctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
function matchShapes(ctx, word) {
  const { bb, col, t, ar } = word;
  const pad = 4;
  const R = { x: Math.max(0, Math.floor(bb.x0 - pad)), y: Math.max(0, Math.floor(bb.y0 - pad)) };
  R.w = Math.ceil(bb.x1 + pad) - R.x; R.h = Math.ceil(bb.y1 + pad) - R.y;
  if (R.w * R.h > 400000) return [];
  const src = ctx.getImageData(R.x, R.y, R.w, R.h).data;
  const bg = col.bg, tc = col.text;
  const contrast = Math.abs(tc[0] - bg[0]) + Math.abs(tc[1] - bg[1]) + Math.abs(tc[2] - bg[2]);
  if (contrast < 60) return [];
  const thr = contrast * 0.45;
  const A = new Uint8Array(R.w * R.h);
  let aN = 0;
  for (let i = 0; i < A.length; i++) {
    const d = Math.abs(src[i * 4] - bg[0]) + Math.abs(src[i * 4 + 1] - bg[1]) + Math.abs(src[i * 4 + 2] - bg[2]);
    if (d > thr) { A[i] = 1; aN++; }
  }
  if (aN < 8) return [];
  const cv = mctx.canvas;
  if (cv.width < R.w || cv.height < R.h) { cv.width = Math.max(cv.width, R.w); cv.height = Math.max(cv.height, R.h); }
  const out = [];
  const bw = bb.x1 - bb.x0;
  for (const fam of ar ? CANDS.arabic : CANDS.latin) for (const wgt of [0, 1]) {
    const fname = `"mbk-${fam}-${wgt}"`;
    mctx.direction = ar ? "rtl" : "ltr";
    mctx.textAlign = "left";
    mctx.textBaseline = "alphabetic";
    mctx.font = `100px ${fname}`;
    const m = mctx.measureText(t);
    const inkW = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    if (!(inkW > 1)) continue;
    const size = (100 * bw) / inkW;
    mctx.font = `${size}px ${fname}`;
    const mm = mctx.measureText(t);
    const ox = bb.x0 + mm.actualBoundingBoxLeft;      // بداية الكلمة
    const by = bb.y0 + mm.actualBoundingBoxAscent;     // السطر اللي الكلام قاعد عليه
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.fillStyle = "#fff"; mctx.fillRect(0, 0, R.w, R.h);
    mctx.fillStyle = "#000";
    mctx.fillText(t, ox - R.x, by - R.y);
    const ren = mctx.getImageData(0, 0, R.w, R.h).data;
    const B = new Uint8Array(R.w * R.h);
    let bN = 0;
    for (let i = 0; i < B.length; i++) if (ren[i * 4] < 128) { B[i] = 1; bN++; }
    if (!bN) continue;
    const near = (M, x, y) => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < R.w && yy < R.h && M[yy * R.w + xx]) return true;
      }
      return false;
    };
    let hitB = 0, hitA = 0;
    for (let y = 0; y < R.h; y++) for (let x = 0; x < R.w; x++) {
      const i = y * R.w + x;
      if (B[i] && near(A, x, y)) hitB++;
      if (A[i] && near(B, x, y)) hitA++;
    }
    const prec = hitB / bN, rec = hitA / aN;
    const score = prec + rec ? (2 * prec * rec) / (prec + rec) : 0;
    // سُمك الحروف: لو الأصل أتقل من الخط ده، بنعرف نزوّد قد إيه
    let edge = 0;
    for (let y = 1; y < R.h - 1; y++) for (let x = 1; x < R.w - 1; x++) {
      const i = y * R.w + x;
      if (B[i] && (!B[i - 1] || !B[i + 1] || !B[i - R.w] || !B[i + R.w])) edge++;
    }
    const thick = edge ? (aN - bN) / edge : 0; // بالبكسل من كل ناحية
    out.push({ fam, bold: !!wgt, size, score, ox, by, rx: ox + mm.width, thick });
  }
  return out;
}

// القارئ بيقلب الحروف المركّبة (زي «لا») لما يعكس السطر العربي.
// بنقرا الحروف واحد واحد من جوه الملف ونرتّب الكلام صح.
async function ligatureFixer(page, tc) {
  const fixed = new Map();
  let ops;
  try { ops = await page.getOperatorList(); } catch (_) { return fixed; }
  const units = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    if (ops.fnArray[i] !== pdfjsLib.OPS.showText) continue;
    for (const g of ops.argsArray[i][0] || []) if (g && typeof g === "object" && typeof g.unicode === "string") units.push(g.unicode);
  }
  if (!units.some((u) => u.length > 1 && ARABIC.test(u))) return fixed;
  let S = "";
  const startOf = [];
  units.forEach((u, k) => { startOf.push(S.length); S += u; });
  const unitAt = new Map();
  units.forEach((u, k) => unitAt.set(startOf[k], u));
  let ptr = 0;
  for (const it of tc.items) {
    if (!it.str || !it.str.trim()) continue;
    const V = it.dir === "rtl" ? [...it.str].reverse().join("") : it.str;
    const q = S.indexOf(V, ptr);
    if (q < 0 || q - ptr > 400) continue;
    ptr = q + V.length;
    if (it.dir !== "rtl") continue;
    const parts = [];
    for (let i = q; i < q + V.length; ) {
      const u = unitAt.get(i);
      if (u && u.length > 1 && i + u.length <= q + V.length) { parts.push(u); i += u.length; }
      else { parts.push(S[i]); i++; }
    }
    const logical = parts.reverse().join("");
    if (logical !== it.str) fixed.set(it, logical);
  }
  return fixed;
}

// نجمع الأجزاء اللي على نفس السطر وبنفس الخط والحجم في جملة واحدة
function groupRuns(raw) {
  const lines = [];
  for (const r of raw) {
    let L = lines.find((l) => Math.abs(l.y - r.y) < r.size * 0.35 && Math.abs(l.size - r.size) < r.size * 0.12);
    if (!L) { L = { y: r.y, size: r.size, parts: [] }; lines.push(L); }
    L.parts.push(r);
  }
  const out = [];
  for (const L of lines) {
    L.parts.sort((p, q) => p.x - q.x);
    let cur = null;
    for (const p of L.parts) {
      const gap = cur ? p.x - (cur.x + cur.w) : 0;
      const sameFont = cur && cur.fid === p.fid;
      // لو فيه حاجة تانية مكتوبة في النص (زي «/» بخط تاني) منجمعش من فوقها عشان ما تتمسحش
      const blocked = cur && raw.some((q) => !L.parts.includes(q) && Math.abs(q.y - L.y) < L.size * 0.6 && q.x + q.w > cur.x + cur.w - 0.5 && q.x < p.x + 0.5);
      if (!cur || !sameFont || blocked || gap > L.size * 2.2) {
        cur = { x: p.x, y: p.y, w: p.w, size: L.size, fid: p.fid, fo: p.fo, parts: [p] };
        out.push(cur);
      } else {
        cur.parts.push(p);
        cur.w = p.x + p.w - cur.x;
      }
    }
  }
  for (const g of out) {
    const arCount = g.parts.filter((p) => ARABIC.test(p.str)).length;
    g.rtl = arCount > 0 && arCount >= g.parts.length / 3;
    const seq = g.rtl ? [...g.parts].reverse() : g.parts;
    let text = "";
    for (let i = 0; i < seq.length; i++) {
      const p = seq[i];
      if (i) {
        const prev = seq[i - 1];
        const gap = g.rtl ? prev.x - (p.x + p.w) : p.x - (prev.x + prev.w);
        if (gap > g.size * 0.16 && !/\s$/.test(text) && !/^\s/.test(p.str)) text += " ";
      }
      text += p.str;
    }
    // الحروف العربي المتشكّلة (ﺮ ﺒ ﺧ) نرجّعها لحروف عادية
    g.text = text.normalize("NFKC").replace(/\s+/g, " ").trim();
  }
  return out;
}

function sampleColors(ctx, x, y, w, h) {
  x = Math.max(0, Math.floor(x)); y = Math.max(0, Math.floor(y));
  w = Math.max(2, Math.floor(w)); h = Math.max(2, Math.floor(h));
  let data;
  try { data = ctx.getImageData(x, y, w, h).data; } catch (_) { return { text: [0, 0, 0], bg: [255, 255, 255] }; }
  // الخلفية = اللون الأكتر تكرارًا
  const counts = new Map();
  for (let i = 0; i < data.length; i += 4) {
    const k = (data[i] >> 3) + "," + (data[i + 1] >> 3) + "," + (data[i + 2] >> 3);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  let bestK = null, best = -1;
  for (const [k, v] of counts) if (v > best) { best = v; bestK = k; }
  const bq = bestK.split(",").map(Number);
  let bs = [0, 0, 0], bn = 0;
  const far = [];
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if ((r >> 3) === bq[0] && (g >> 3) === bq[1] && (b >> 3) === bq[2]) { bs[0] += r; bs[1] += g; bs[2] += b; bn++; }
    else far.push([r, g, b]);
  }
  const bg = bn ? bs.map((v) => Math.round(v / bn)) : [255, 255, 255];
  const dist = (p) => Math.abs(p[0] - bg[0]) + Math.abs(p[1] - bg[1]) + Math.abs(p[2] - bg[2]);
  far.sort((p, q) => dist(q) - dist(p));
  const top = far.slice(0, Math.max(1, Math.floor(far.length * 0.12)));
  if (!top.length || dist(top[0]) < 60) return { text: [0, 0, 0], bg };
  const t = [0, 0, 0];
  top.forEach((p) => { t[0] += p[0]; t[1] += p[1]; t[2] += p[2]; });
  return { text: t.map((v) => Math.round(v / top.length)), bg };
}

// ---------- التعديل
let editing = null;
function startEdit(rec, el, scale) {
  if (editing) finishEdit();
  hideBar();
  const cur = state.edits.has(rec.id) ? state.edits.get(rec.id).text : rec.str;
  const inp = document.createElement("input");
  inp.type = "text";
  inp.value = cur;
  inp.dir = rec.rtl ? "rtl" : "ltr";
  inp.className = "edit-in";
  Object.assign(inp.style, {
    left: rec.box.left - 4 + "px", top: rec.box.top - 4 + "px",
    minWidth: Math.max(rec.box.w + 30, 120) + "px", height: rec.box.h * 1.15 + 8 + "px",
    fontSize: Math.max(rec.box.h * 0.9, 12) + "px",
    color: `rgb(${rec.color.join(",")})`, fontWeight: rec.bold ? "700" : "400",
  });
  if (rec.rtl) {
    const pw = el.parentNode.clientWidth;
    inp.style.left = "auto";
    inp.style.right = pw - (rec.box.left + rec.box.w) - 4 + "px";
  }
  el.parentNode.appendChild(inp);
  inp.focus();
  inp.select();
  editing = { rec, inp, el };
  inp.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); finishEdit(); }
    if (e.key === "Escape") { e.preventDefault(); finishEdit(true); }
  });
  inp.addEventListener("blur", () => setTimeout(() => editing && editing.inp === inp && finishEdit(), 120));
}

function finishEdit(cancel) {
  if (!editing) return;
  const { rec, inp, el } = editing;
  editing = null;
  const v = inp.value;
  inp.remove();
  if (cancel) return;
  if (v === rec.str) { state.edits.delete(rec.id); el.classList.remove("done"); el.removeAttribute("data-new"); }
  else { state.edits.set(rec.id, { rec, text: v }); el.classList.add("done"); el.setAttribute("data-new", v); }
  updateBar();
  schedulePreview();
  if (state.edits.has(rec.id)) showBar(rec, el); else hideBar();
}

// ---------- التظبيط: تلقائي (البرنامج بيراجع نفسه) + يدوي (أزرار)
const ADJ0 = () => ({ k: 1, s: 0, dy: 0, bold: null });
// الكلمة بعد التظبيط: حجمها وتخانتها ومكانها
function T(r) {
  const e = state.edits.get(r.id);
  if (!e) return r;
  const a = e.auto || ADJ0(), m = e.man || ADJ0();
  const out = { ...r, size: r.size * a.k * m.k, strokePt: Math.max(0, (r.strokePt || 0) + a.s + m.s), dy: a.dy + m.dy };
  if (m.bold !== null) out.bold = m.bold;
  return out;
}
// قياس الحبر في حتة من الصفحة: التخانة، وخط القعدة، والطول
function measureInk(ctx, x0, y0, x1, y1, bg, tc, ar) {
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
  const w = Math.ceil(x1) - x0, h = Math.ceil(y1) - y0;
  if (w < 3 || h < 3) return null;
  const d = ctx.getImageData(x0, y0, w, h).data;
  const contrast = Math.abs(tc[0] - bg[0]) + Math.abs(tc[1] - bg[1]) + Math.abs(tc[2] - bg[2]);
  if (contrast < 60) return null;
  const thr = contrast * 0.45;
  const M = new Uint8Array(w * h);
  const rows = new Float64Array(h);
  let n = 0;
  for (let i = 0; i < M.length; i++) {
    // الحبر لازم يبقى قريب من لون الكلام، مش أي حاجة غامقة
    const db = Math.abs(d[i * 4] - bg[0]) + Math.abs(d[i * 4 + 1] - bg[1]) + Math.abs(d[i * 4 + 2] - bg[2]);
    const dt = Math.abs(d[i * 4] - tc[0]) + Math.abs(d[i * 4 + 1] - tc[1]) + Math.abs(d[i * 4 + 2] - tc[2]);
    if (db > thr && dt < contrast * 0.8) { M[i] = 1; n++; rows[(i / w) | 0]++; }
  }
  if (n < 15) return null;
  let edge = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (M[i] && (!M[i - 1] || !M[i + 1] || !M[i - w] || !M[i + w])) edge++;
  }
  const sm = rows.map((v, y) => (rows[y - 1] || 0) + v + (rows[y + 1] || 0));
  let my = 0;
  for (let y = 0; y < h; y++) if (sm[y] > sm[my]) my = y;
  let base;
  if (ar) base = my;
  else { base = my; for (let y = my; y < h; y++) if (rows[y] >= 0.3 * rows[my]) base = y; }
  let acc = 0, p10 = 0, p90 = 0;
  for (let y = 0; y < h; y++) { acc += rows[y]; if (acc < n * 0.1) p10 = y; if (acc < n * 0.9) p90 = y; }
  return { thick: edge ? n / edge : 0, base: y0 + base, h: Math.max(1, p90 - p10) };
}
const median = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[b.length >> 1] : null; };
async function hiRender(pdfDoc, n, vpH) {
  const pg = await pdfDoc.getPage(n);
  const vp = pg.getViewport({ scale: vpH.scale, rotation: vpH.rotation });
  const c = document.createElement("canvas");
  c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  await pg.render({ canvasContext: ctx, viewport: vp }).promise;
  return ctx;
}
function lineBand(line) {
  const y0 = Math.min(...line.recs.map((r) => r.hy0)), y1 = Math.max(...line.recs.map((r) => r.hy1));
  const pad = (y1 - y0) * 0.2;
  return [y0 - pad, y1 + pad];
}
// البرنامج بيراجع كل كلمة جديدة: يقارنها بجيرانها في نفس السطر ويصلّح لحد ما تبقى زيهم
async function autoTune() {
  const pend = [...state.edits.values()].filter((e) => e.rec.ocr && e.tunedFor !== e.text && e.text.trim());
  if (!pend.length) return;
  msg("🔍 بيراجع الكلمة الجديدة ويظبطها على اللي جنبها…");
  state.hiOrig = state.hiOrig || new Map();
  for (const e of pend) {
    e.auto = ADJ0(); e.ok = false;
    const r = e.rec, ar = ARABIC.test(e.text);
    if (!state.hiOrig.has(r.page)) state.hiOrig.set(r.page, await hiRender(state.pdf, r.page, r.vpH));
    const ctx = state.hiOrig.get(r.page);
    const [y0, y1] = lineBand(r.line);
    const ms = r.line.recs
      .filter((x) => !state.edits.has(x.id) && ARABIC.test(x.str) === ar && x.str.length >= 2)
      .map((x) => measureInk(ctx, x.hx0 - 1, y0, x.hx1 + 1, y1, x.bg, x.color, ar)).filter(Boolean);
    e.target = ms.length ? { thick: median(ms.map((m) => m.thick)), base: median(ms.map((m) => m.base)), h: median(ms.map((m) => m.h)), n: ms.length } : null;
    if (!e.target) e.ok = true;
  }
  for (let it = 0; it < 3 && pend.some((e) => !e.ok); it++) {
    const { out } = await buildOutput();
    const pdoc = await pdfjsLib.getDocument({ data: out, disableFontFace: true, standardFontDataUrl: "./lib/standard_fonts/" }).promise;
    const pages = new Map();
    for (const e of pend) {
      if (e.ok || !e.placed) { e.ok = true; continue; }
      const r = e.rec, t = e.target, hs = r.hs, ar = ARABIC.test(e.text);
      if (!pages.has(r.page)) pages.set(r.page, await hiRender(pdoc, r.page, r.vpH));
      const [y0, y1] = lineBand(r.line);
      const m = measureInk(pages.get(r.page), e.placed.x0 - 1, y0, e.placed.x1 + 1, y1, r.bg, r.color, ar);
      if (!m) { e.ok = true; continue; }
      let changed = false;
      const a = e.auto;
      // الطول (بس لو الفرق كبير، عشان الحروف بتختلف من كلمة لكلمة)
      if (t.n >= 2 && e.text.trim().length >= 3) {
        const ratio = t.h / m.h;
        if (Math.abs(1 - ratio) > 0.2) { a.k = Math.min(1.1, Math.max(0.93, a.k * Math.min(1.05, Math.max(0.95, ratio)))); changed = true; }
      }
      // التخانة
      const dth = t.thick - m.thick;
      if (Math.abs(dth) > 0.18) {
        const ns = Math.min(r.size * 0.08, Math.max(-(r.strokePt || 0), a.s + (dth * 2 * 0.8) / hs));
        if (Math.abs(ns - a.s) > 0.005) { a.s = ns; changed = true; }
      }
      // خط القعدة
      const db = t.base - m.base;
      if (Math.abs(db) > 1.2) { a.dy = Math.max(-r.size * 0.3, Math.min(r.size * 0.3, a.dy + (db * 0.8) / hs)); changed = true; }
      if (!changed) e.ok = true;
    }
    pdoc.destroy();
  }
  pend.forEach((e) => { e.tunedFor = e.text; });
  msg("✔ الكلمة اتظبطت على اللي جنبها. لو عايز تعدّل أكتر، استخدم الأزرار اللي تحت الكلمة.");
}

// أزرار التظبيط اليدوي تحت الكلمة
let bar = null;
function hideBar() { if (bar) { bar.remove(); bar = null; } }
function showBar(rec, el) {
  hideBar();
  const e = state.edits.get(rec.id);
  if (!e) return;
  bar = document.createElement("div");
  bar.className = "tune";
  bar.dir = "rtl";
  const B = [
    ["＋ أكبر", (m) => { m.k *= 1.04; }], ["－ أصغر", (m) => { m.k /= 1.04; }],
    ["أتقل", (m) => { if (m.bold === false) m.bold = null; else m.s += rec.size * 0.012; }],
    ["أرفع", (m) => { const tot = (rec.strokePt || 0) + (e.auto ? e.auto.s : 0) + m.s; if (tot > 0.01) m.s -= Math.min(tot, rec.size * 0.012); else if (rec.bold) m.bold = false; }],
    ["▲ فوق", (m) => { m.dy -= rec.size * 0.03; }], ["▼ تحت", (m) => { m.dy += rec.size * 0.03; }],
    ["↺", (m) => { Object.assign(m, ADJ0()); }],
  ];
  for (const [label, fn] of B) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label;
    if (label === "↺") b.title = "رجّع التظبيط التلقائي";
    b.addEventListener("pointerdown", (ev) => ev.preventDefault());
    b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      e.man = e.man || ADJ0();
      fn(e.man);
      schedulePreview();
    });
    bar.appendChild(b);
  }
  bar.style.top = rec.box.top + rec.box.h + 8 + "px";
  const pw = el.parentNode.clientWidth;
  const left = Math.min(Math.max(0, rec.box.left + rec.box.w / 2 - 170), pw - 340);
  bar.style.left = Math.max(0, left) + "px";
  el.parentNode.appendChild(bar);
}
document.addEventListener("pointerdown", (ev) => {
  if (bar && !bar.contains(ev.target) && !(ev.target.classList && ev.target.classList.contains("ti"))) hideBar();
});

// ---------- المعاينة: الصفحة على الشاشة بتوريك النتيجة الحقيقية (نفس اللي هيتحفظ)
let previewTimer = null, previewRun = 0;
function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(refreshPreview, 250);
}
async function refreshPreview() {
  const run = ++previewRun;
  const touched = new Set([...state.edits.values()].map((e) => e.rec.page));
  try {
    let pdoc = null;
    if (state.edits.size) {
      await autoTune();
      if (run !== previewRun) return;
      const { out } = await buildOutput();
      if (run !== previewRun) return;
      pdoc = await pdfjsLib.getDocument({ data: out, disableFontFace: true, standardFontDataUrl: "./lib/standard_fonts/" }).promise;
    }
    for (const pg of state.pages) {
      if (!touched.has(pg.n) && !pg.previewed) continue;
      const src = touched.has(pg.n) ? await pdoc.getPage(pg.n) : pg.page;
      const c = pg.cv.getContext("2d");
      await src.render({ canvasContext: c, viewport: pg.vp, transform: pg.dpr !== 1 ? [pg.dpr, 0, 0, pg.dpr, 0, 0] : null }).promise;
      if (run !== previewRun) return;
      pg.previewed = touched.has(pg.n);
    }
    if (pdoc) pdoc.destroy();
  } catch (err) { console.error(err); }
}

function updateBar() {
  const n = state.edits.size;
  $("#count").textContent = n ? `${n} تعديل` : "مفيش تعديلات لسه";
  $("#save").disabled = !n;
  $("#reset").disabled = !n;
}

$("#reset").addEventListener("click", () => {
  state.edits.forEach(({ rec }) => { rec.el.classList.remove("done"); rec.el.removeAttribute("data-new"); });
  state.edits.clear();
  hideBar();
  updateBar();
  schedulePreview();
  msg("رجّعنا كل حاجة زي الأصل.");
});
$("#other").addEventListener("click", () => $("#file").click());

// ---------- اختيار الخط
const FONTS = {
  sans: ["LiberationSans-Regular", "LiberationSans-Bold", "LiberationSans-Italic", "LiberationSans-BoldItalic"],
  serif: ["LiberationSerif-Regular", "LiberationSerif-Bold", "LiberationSerif-Italic", "LiberationSerif-BoldItalic"],
  mono: ["LiberationMono-Regular", "LiberationMono-Bold", "LiberationMono-Regular", "LiberationMono-Bold"],
  calibri: ["Carlito-Regular", "Carlito-Bold", "Carlito-Italic", "Carlito-BoldItalic"],
  cambria: ["Caladea-Regular", "Caladea-Bold", "Caladea-Regular", "Caladea-Bold"],
  naskh: ["NotoNaskhArabic-Regular", "NotoNaskhArabic-Bold", "NotoNaskhArabic-Regular", "NotoNaskhArabic-Bold"],
  arsans: ["NotoSansArabic-Regular", "NotoSansArabic-Bold", "NotoSansArabic-Regular", "NotoSansArabic-Bold"],
  kufi: ["NotoKufiArabic-Regular", "NotoKufiArabic-Bold", "NotoKufiArabic-Regular", "NotoKufiArabic-Bold"],
};
function family(rec, text) {
  if (rec.ocr) {
    const ar = ARABIC.test(text);
    const arFam = CANDS.arabic.includes(rec.ocrFam) ? rec.ocrFam : rec.ocrFamAr || "naskh";
    const laFam = CANDS.latin.includes(rec.ocrFam) ? rec.ocrFam : rec.ocrFamLa || "serif";
    return ar ? arFam : laFam;
  }
  const n = rec.fontName.replace(/^[A-Z]{6}\+/, "").toLowerCase();
  const ar = ARABIC.test(text) || ARABIC.test(rec.str);
  if (ar) {
    if (/kufi|droid ?arabic ?kufi/.test(n)) return "kufi";
    if (/naskh|amiri|traditional|simplified|times|arabic ?typesetting|sakkal|scheherazade|serif|lotus|mudir/.test(n)) return "naskh";
    if (/tahoma|arial|segoe|helvetica|sans|cairo|tajawal|dubai|calibri|noto ?sans/.test(n)) return "arsans";
    return rec.serif ? "naskh" : "arsans";
  }
  if (/calibri|carlito/.test(n)) return "calibri";
  if (/cambria|caladea/.test(n)) return "cambria";
  if (/courier|mono|consol|cousine/.test(n)) return "mono";
  if (/times|serif|tinos|georgia|garamond|book ?antiqua|palatino/.test(n) && !/sans/.test(n)) return "serif";
  if (/arial|helvetica|arimo|sans|verdana|tahoma|segoe/.test(n)) return "sans";
  return rec.serif ? "serif" : "sans";
}
function styleIdx(rec) {
  const n = rec.fontName.toLowerCase();
  const b = rec.bold || /bold|black|heavy|semibold|demi/.test(n);
  const i = rec.italic || /italic|oblique/.test(n);
  return (b ? 1 : 0) + (i ? 2 : 0);
}
async function fontBytes(file) {
  if (!state.fontCache.has(file)) {
    state.fontCache.set(file, fetch("./fonts/" + file + ".ttf").then((r) => { if (!r.ok) throw new Error("font"); return r.arrayBuffer(); }));
  }
  return state.fontCache.get(file);
}

// الخط الأصلي من جوه الملف نفسه (لو فيه كل الحروف المطلوبة)
function originalFontProgram(doc, pageIndex, baseName) {
  try {
    const page = doc.getPage(pageIndex);
    const res = page.node.Resources();
    if (!res) return null;
    const fonts = res.lookupMaybe(PDFName.of("Font"), PDFDict);
    if (!fonts) return null;
    for (const [, ref] of fonts.entries()) {
      const fd = doc.context.lookup(ref, PDFDict);
      if (!fd) continue;
      const bf = fd.get(PDFName.of("BaseFont"));
      if (!bf || bf.decodeText().replace(/^\//, "") !== baseName.replace(/^\//, "")) continue;
      let desc = fd.lookupMaybe(PDFName.of("FontDescriptor"), PDFDict);
      if (!desc) {
        const df = fd.lookupMaybe(PDFName.of("DescendantFonts"), PDFArray);
        if (df) desc = doc.context.lookup(df.get(0), PDFDict).lookupMaybe(PDFName.of("FontDescriptor"), PDFDict);
      }
      if (!desc) return null;
      const ff = desc.lookupMaybe(PDFName.of("FontFile2"), PDFRawStream);
      if (!ff) return null;
      return decodePDFRawStream(ff).decode();
    }
  } catch (_) {}
  return null;
}
function covers(fkFont, text) {
  for (const ch of text) {
    if (ch === " " || ch === "\u00a0") continue;
    if (!fkFont.hasGlyphForCodePoint(ch.codePointAt(0))) return false;
  }
  return true;
}

// ---------- الحفظ
$("#save").addEventListener("click", save);
async function save() {
  if (editing) finishEdit();
  if (!state.edits.size) return;
  $("#save").disabled = true;
  msg("بيجهّز الملف…");
  try {
    await autoTune();
    const { out, notes } = await buildOutput();
    const blob = state.image ? await pdfToImage(out) : new Blob([out], { type: "application/pdf" });
    state.lastBlob = blob;
    const fname = state.name + "-edited." + (state.image ? state.image.ext : "pdf");
    state.lastName = fname;
    download(blob, fname);
    const subs = [...state.edits.values()].filter((e) => e.rec.used === "أقرب خط مطابق").length;
    let m = "✔ الملف اتحفظ: " + fname;
    const ocrN = [...state.edits.values()].filter((e) => e.rec.ocr).length;
    if (subs - ocrN > 0) m += ` • ${subs - ocrN} تعديل اتكتب بأقرب خط مطابق لأن خط الملف الأصلي مش فيه الحروف دي.`;
    if (notes.length) m += " • " + notes.join(" ");
    msg(m);
    $("#share").hidden = !(navigator.canShare && navigator.canShare({ files: [new File([blob], fname, { type: blob.type })] }));
  } catch (err) {
    console.error(err);
    msg("حصلت مشكلة وإحنا بنحفظ. جرّب تاني، ولو اتكررت ابعتلنا الملف.", true);
  }
  $("#save").disabled = false;
}

async function buildOutput() {
  {
    const doc = await PDFDocument.load(state.bytes, { ignoreEncryption: true, updateMetadata: false });
    doc.registerFontkit(fontkit);
    const embedded = new Map();
    const notes = [];
    const ocrLines = new Map();
    const textLines = new Map();
    for (const { rec } of state.edits.values()) {
      if (rec.ocr) { ocrLines.set(rec.line, true); continue; }
      const L = textLineOf(rec);
      textLines.set(L.key, L);
    }
    for (const L of textLines.values()) await recomposeTextLine(doc, embedded, L, notes);
    // الملفات المتصوّرة: نعيد ترتيب السطر عشان المسافات تفضل زي ما هي
    const hiCache = new Map();
    for (const line of ocrLines.keys()) await recomposeLine(doc, embedded, line, hiCache, notes);
    hiCache.forEach((c) => { c.width = c.height = 0; });
    const out = await doc.save();
    return { out, notes };
  }
}

// نختار الخط ونجهّز الكلام (عربي/إنجليزي/أرقام) للكتابة
async function prepText(doc, embedded, rec, text) {
  let font = null, used = "";
  const isAr = ARABIC.test(text);
  if (!isAr && rec.fontName) {
    const key = "orig:" + rec.fontName;
    if (!embedded.has(key)) {
      const prog = originalFontProgram(doc, rec.page - 1, rec.fontName);
      let entry = null;
      if (prog) { try { entry = { fk: fontkit.create(prog), pdf: null, prog }; } catch (_) {} }
      embedded.set(key, entry);
    }
    const e = embedded.get(key);
    if (e && covers(e.fk, text)) {
      if (!e.pdf) e.pdf = await doc.embedFont(e.prog, { subset: false });
      font = e.pdf; used = "نفس خط الملف";
    }
  }
  const sub = async (file) => {
    const key = "sub:" + file;
    if (!embedded.has(key)) embedded.set(key, await doc.embedFont(await fontBytes(file), { subset: false }));
    return embedded.get(key);
  };
  if (!font) { font = await sub(FONTS[family(rec, text)][styleIdx(rec)]); used = "أقرب خط مطابق"; }
  let runs;
  if (rec.rtl) {
    // سطر عربي: الأرقام والإنجليزي جواه بيتكتبوا من الشمال لليمين، والباقي من اليمين للشمال
    runs = bidiRuns(text);
    for (const r of runs) {
      if (!r.ltr) r.draw = mirror(r.draw);
      r.font = font;
      if (!covers(font.embedder.font, r.draw)) {
        for (const alt of [FONTS.arsans[styleIdx(rec) & 1], FONTS.sans[styleIdx(rec)]]) {
          const f2 = await sub(alt);
          if (covers(f2.embedder.font, r.draw)) { r.font = f2; break; }
        }
      }
    }
  } else {
    runs = [{ draw: text, font }];
  }
  for (const r of runs) {
    // العربي بنرسمه شكل بالظبط زي ما الخط بيركّبه (عشان «لا» والحروف المركّبة ماتتفكّش)
    const fk = !r.ltr && r.font.embedder && r.font.embedder.font;
    if (fk && fk.layout) {
      const lay = fk.layout(r.draw);
      let pen = 0;
      r.glyphs = lay.glyphs.map((g, i) => {
        const pos = lay.positions[i];
        const o = { cmds: g.path.commands, x: pen + pos.xOffset, y: pos.yOffset };
        pen += pos.xAdvance;
        return o;
      });
      r.upm = fk.unitsPerEm;
      r.w = (pen * rec.size) / r.upm;
    } else r.w = r.font.widthOfTextAtSize(r.draw, rec.size);
  }
  return { runs, nw: runs.reduce((a, r) => a + r.w, 0), used };
}
function drawPrepared(page, prep, rec, at, deg, start, sq = 1) {
  const color = rgb(rec.color[0] / 255, rec.color[1] / 255, rec.color[2] / 255);
  const fx = rec.strokePt > 0.02 || sq < 0.999;
  if (fx) {
    page.pushOperators(pushGraphicsState());
    if (sq < 0.999) page.pushOperators(setCharacterSqueeze(sq * 100));
    if (rec.strokePt > 0.02) page.pushOperators(setTextRenderingMode(TextRenderingMode.FillAndOutline), setLineWidth(rec.strokePt), setStrokingColor(color));
  }
  let off = rec.rtl ? start + prep.nw * sq : start;
  for (const r of prep.runs) {
    if (rec.rtl) off -= r.w * sq;
    if (r.glyphs) {
      const u = rec.size / r.upm, f = (v) => Math.round(v * 1000) / 1000;
      let d = "";
      for (const g of r.glyphs) for (const c of g.cmds) {
        const a = c.args, P = [];
        for (let i = 0; i < a.length; i += 2) P.push(f((g.x + a[i]) * u * sq) + " " + f(-(g.y + a[i + 1]) * u));
        d += { moveTo: "M", lineTo: "L", quadraticCurveTo: "Q", bezierCurveTo: "C", closePath: "Z" }[c.command] + P.join(" ") + " ";
      }
      const sw = rec.strokePt > 0.02 ? rec.strokePt : 0;
      if (d) page.drawSvgPath(d, { ...at(off), color, borderColor: sw ? color : undefined, borderWidth: sw, rotate: degrees(deg) });
    } else page.drawText(r.draw, { ...at(off), size: rec.size, font: r.font, color, rotate: degrees(deg) });
    if (!rec.rtl) off += r.w * sq;
  }
  if (fx) page.pushOperators(popGraphicsState());
}

// سطر في صفحة متصوّرة: الكلمات اللي اتعدّلت بتتكتب، واللي بعدها بتتزق بنفس المسافات الأصلية
async function recomposeLine(doc, embedded, line, hiCache, notes) {
  const recs = line.recs, rtl = line.rtl;
  const r0 = recs[0];
  const page = doc.getPage(r0.page - 1);
  const vpH = r0.vpH, hs = r0.hs;
  const P = (x, y) => { const [a, b] = vpH.convertToPdfPoint(x, y); return { x: a, y: b }; };
  const dirDeg = (() => { const a = P(0, 0), b = P(100, 0); return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI; })();
  const edits = recs.map((r) => (state.edits.has(r.id) ? state.edits.get(r.id).text : null));
  const f = edits.findIndex((t) => t !== null);
  if (f < 0) return;
  const gapAfter = (i) => (rtl ? recs[i].hx0 - recs[i + 1].hx1 : recs[i + 1].hx0 - recs[i].hx1);
  const gaps = recs.slice(0, -1).map((_, i) => gapAfter(i)).filter((g) => g > 0).sort((a, b) => a - b);
  const medGap = gaps.length ? gaps[gaps.length >> 1] : 10;
  // منطقة التعديل: لحد أول فراغ كبير (عمود تاني في جدول مثلًا) أو حاجة مش كلام (زي إطار الصفحة)
  const junk = (r) => !/[\p{L}\p{N}]/u.test(r.str) || (!ARABIC.test(r.str) && !(r.cands || []).some((c) => c.score > 0.3));
  let e = recs.length - 1;
  for (let i = f; i < recs.length - 1; i++) {
    if (junk(recs[i + 1]) && edits[i + 1] === null) { e = i; break; }
    if (gapAfter(i) > Math.max(medGap * 3, r0.size * hs * 2.5)) { if (edits.slice(i + 1).some((t) => t !== null)) continue; e = i; break; }
  }
  // آخر مكان مسموح للسطر يوصله: نهايته الأصلية (أو أول حاجة ثابتة بعده)
  // حدود الكلام في الصفحة (عشان السطر الأخير في الفقرة يقدر ياخد المكان الفاضي)
  const pageRecs = state.pages[r0.page - 1].items.filter((x) => x.ocr && !junk(x) && x.str.length > 1);
  const pMin = Math.min(...pageRecs.map((x) => x.hx0)), pMax = Math.max(...pageRecs.map((x) => x.hx1));
  const limit = e < recs.length - 1 ? (rtl ? recs[e + 1].hx1 + Math.min(gapAfter(e), medGap) : recs[e + 1].hx0 - Math.min(gapAfter(e), medGap)) : (rtl ? (recs[e].hx0 - pMin < r0.size * hs * 2.5 ? recs[e].hx0 : pMin) : (pMax - recs[e].hx1 < r0.size * hs * 2.5 ? recs[e].hx1 : pMax));
  // نجهّز الكلام الجديد
  const preps = [];
  for (let i = f; i <= e; i++) {
    if (edits[i] === null) { preps.push(null); continue; }
    const t = edits[i].trim();
    const prep = t ? await prepText(doc, embedded, T(recs[i]), t) : null;
    recs[i].used = prep ? prep.used : "";
    preps.push(prep);
  }
  const lay = (gs, sq) => {
    const plan = [];
    let cur = rtl ? recs[f].hx1 : recs[f].hx0;
    for (let i = f; i <= e; i++) {
      const r = recs[i];
      let w, item;
      if (edits[i] !== null) {
        const prep = preps[i - f];
        w = prep ? prep.nw * hs * sq : 0;
        item = { r, prep, x0: rtl ? cur - w : cur, w, edited: true, sq };
      } else {
        w = r.hx1 - r.hx0;
        const x0 = rtl ? cur - w : cur;
        item = { r, x0, w, edited: false, moved: Math.abs(x0 - r.hx0) > 0.6 };
      }
      plan.push(item);
      const g = i < e ? Math.max(0, gapAfter(i)) * (edits[i] !== null || edits[i + 1] !== null ? 1 : gs) : 0;
      const step = w + (w > 0 || i === f ? g : 0);
      cur += rtl ? -step : step;
    }
    const last = plan[plan.length - 1];
    const over = rtl ? limit - last.x0 : last.x0 + last.w - limit;
    return { plan, over };
  };
  // لو الكلام الجديد أطول من المكان: نقرّب المسافات شوية، وبعدين نضيّق الكلمة الجديدة
  let { plan, over } = lay(1, 1);
  if (over > 0.5) {
    const gapsSum = recs.slice(f, e).reduce((a, r, k) => a + Math.max(0, gapAfter(f + k)), 0);
    const gs = Math.max(0.65, 1 - over / Math.max(1, gapsSum));
    ({ plan, over } = lay(gs, 1));
    if (over > 0.5) {
      const ew = preps.reduce((a, p) => a + (p ? p.nw * hs : 0), 0);
      const sq = Math.max(0.85, 1 - over / Math.max(1, ew));
      ({ plan, over } = lay(gs, sq));
      if (over > 2 && notes) notes.push("في سطر الكلام الجديد فيه أطول من المكان، فطلع بره شوية — جرّب كلمة أقصر.");
    }
  }
  for (const p of plan) if (p.edited && state.edits.has(p.r.id)) state.edits.get(p.r.id).placed = { x0: p.x0, x1: p.x0 + p.w };
  // هامش حوالين كل كلمة: نص المسافة اللي جنبها (عشان الحروف الرفيعة ماتتقصّش)
  const cap = r0.size * hs * 0.45;
  const others = state.pages[r0.page - 1].items.filter((x) => x.ocr && x.line !== line);
  plan.forEach((p, k) => {
    const i = f + k, r = p.r;
    const before = i > 0 ? Math.max(0, rtl ? recs[i - 1].hx0 - r.hx1 : r.hx0 - recs[i - 1].hx1) : 4;
    const after = i < recs.length - 1 ? Math.max(0, gapAfter(i)) : 4;
    const mB = Math.min(cap, Math.max(1, before / 2 - 1)), mA = Math.min(cap, Math.max(1, after / 2 - 1));
    p.mL = rtl ? mA : mB; p.mR = rtl ? mB : mA; // يمين وشمال الكلمة على الشاشة
    p.mT = 3; p.mBo = 3;
    // مانلمسش السطر اللي فوق أو اللي تحت
    const xa = r.hx0 - p.mL, xb = r.hx1 + p.mR, mid = (r.hy0 + r.hy1) / 2;
    for (const o of others) {
      if (o.hx1 < xa || o.hx0 > xb) continue;
      if (o.hy1 <= mid) { const lim = o.hy1 <= r.hy0 ? o.hy1 + 1 : (o.hy1 + r.hy0) / 2; p.mT = Math.min(p.mT, r.hy0 - lim); }
      else if (o.hy0 >= mid) { const lim = o.hy0 >= r.hy1 ? o.hy0 - 1 : (o.hy0 + r.hy1) / 2; p.mBo = Math.min(p.mBo, lim - r.hy1); }
    }
  });
  // 1) نصوّر الكلمات اللي هتتزق قبل ما نغطيها
  const need = plan.filter((p) => !p.edited && p.moved);
  if (need.length) {
    let hi = hiCache.get(r0.page);
    if (!hi) {
      hi = document.createElement("canvas");
      hi.width = Math.floor(vpH.width); hi.height = Math.floor(vpH.height);
      const c = hi.getContext("2d");
      c.fillStyle = "#fff"; c.fillRect(0, 0, hi.width, hi.height);
      const pdfPage = await state.pdf.getPage(r0.page);
      await pdfPage.render({ canvasContext: c, viewport: vpH }).promise;
      hiCache.set(r0.page, hi);
    }
    for (const p of need) {
      const r = p.r;
      const sx = Math.max(0, Math.floor(r.hx0 - p.mL)), sy = Math.max(0, Math.floor(r.hy0 - p.mT));
      const sw = Math.ceil(r.hx1 + p.mR) - sx, sh = Math.ceil(r.hy1 + p.mBo) - sy;
      const cc = document.createElement("canvas");
      cc.width = sw; cc.height = sh;
      cc.getContext("2d").drawImage(hi, sx, sy, sw, sh, 0, 0, sw, sh);
      const png = await new Promise((ok) => cc.toBlob((b) => b.arrayBuffer().then(ok), "image/png"));
      p.img = await doc.embedPng(png);
      p.crop = { dx: sx - r.hx0, sy, sw, sh };
    }
  }
  // 2) نغطي الكلمات القديمة (اللي اتعدّلت واللي هتتزق)
  for (const p of plan) {
    if (!p.edited && !p.moved) continue;
    const r = p.r;
    const c0 = P(r.hx0 - p.mL, r.hy1 + p.mBo), c1 = P(r.hx1 + p.mR, r.hy1 + p.mBo), c2 = P(r.hx0 - p.mL, r.hy0 - p.mT);
    page.drawRectangle({
      x: c0.x, y: c0.y, width: Math.hypot(c1.x - c0.x, c1.y - c0.y), height: Math.hypot(c2.x - c0.x, c2.y - c0.y),
      rotate: degrees(dirDeg), color: rgb(r.bg[0] / 255, r.bg[1] / 255, r.bg[2] / 255), borderWidth: 0,
    });
  }
  // 3) نحط الكلمات المتزقوقة زي ما هي، ونكتب الجديد
  for (const p of plan) {
    const r = p.r;
    if (!p.edited && p.moved) {
      const x = p.x0 + p.crop.dx;
      const bl = P(x, p.crop.sy + p.crop.sh), br = P(x + p.crop.sw, p.crop.sy + p.crop.sh), tl = P(x, p.crop.sy);
      page.drawImage(p.img, { x: bl.x, y: bl.y, width: Math.hypot(br.x - bl.x, br.y - bl.y), height: Math.hypot(tl.x - bl.x, tl.y - bl.y), rotate: degrees(dirDeg) });
    } else if (p.edited && p.prep) {
      // نفس المسافة بين أول الحبر وبداية الكلمة زي الأصل
      const lead = rtl ? r.hx1 - r.rx : r.ox - r.hx0;
      const startHi = rtl ? p.x0 - lead : p.x0 + lead;
      const tr = T(r);
      const at = (offPt) => P(startHi + offPt * hs, r.by + (tr.dy || 0) * hs);
      drawPrepared(page, p.prep, tr, at, dirDeg, 0, p.sq);
    }
  }
}

// سطر في ملف مكتوب بالكمبيوتر: كل الكلام اللي على نفس السطر في نفس الصفحة، مترتب بترتيب القراية
function textLineOf(rec) {
  const pg = state.pages[rec.page - 1];
  if (!pg.tlines) {
    // نقسّم كلام الصفحة لسطور مرة واحدة بس
    const items = pg.items.filter((r) => !r.ocr).sort((a, b) => b.y - a.y);
    pg.tlines = [];
    for (const r of items) {
      let L = pg.tlines.find((l) => Math.abs(l.y - r.y) < Math.min(l.size, r.size) * 0.35);
      if (!L) { L = { y: r.y, size: r.size, recs: [] }; pg.tlines.push(L); }
      L.recs.push(r);
      r.tline = L;
    }
    pg.tlines.forEach((L, k) => {
      L.key = rec.page + ":L" + k;
      const ar = L.recs.filter((r) => r.rtl).reduce((a, r) => a + r.w, 0);
      const all = L.recs.reduce((a, r) => a + r.w, 0);
      L.rtl = ar * 2 >= all;
      L.recs.sort((a, b) => (L.rtl ? b.x + b.w - (a.x + a.w) : a.x - b.x));
    });
  }
  return rec.tline;
}
async function recomposeTextLine(doc, embedded, L, notes) {
  const { recs, rtl } = L;
  const page = doc.getPage(recs[0].page - 1);
  const jobs = [];
  let shift = 0; // كام نقطة اتزق باقي السطر في اتجاه القراية
  for (let i = 0; i < recs.length; i++) {
    const r = recs[i];
    if (i > 0 && shift !== 0) {
      const prev = recs[i - 1];
      const gap = rtl ? prev.x - (r.x + r.w) : r.x - (prev.x + prev.w);
      if (gap > Math.max(r.size, prev.size) * 3) shift = 0; // عمود تاني (جدول مثلًا): مانزقّوش
    }
    const edited = state.edits.has(r.id);
    if (!edited && Math.abs(shift) < 0.3) continue;
    const text = edited ? state.edits.get(r.id).text : r.str;
    const prep = text.trim() ? await prepText(doc, embedded, edited ? T(r) : r, text) : null;
    if (edited) r.used = prep ? prep.used : "";
    const nw = prep ? prep.nw : 0;
    // الإنجليزي بيبدأ من الشمال، والعربي بيخلص عند اليمين
    jobs.push({ r, prep, start: rtl ? r.w - nw - shift : shift });
    if (edited) shift += nw - r.w;
  }
  // الأول نغطي كل القديم، وبعدين نكتب (عشان الغطا مايمسحش كلام جديد)
  for (const j of jobs) {
    const G = geometry(j.r);
    page.drawRectangle({ x: G.rect.x, y: G.rect.y, width: G.rect.w, height: G.rect.h, color: rgb(j.r.bg[0] / 255, j.r.bg[1] / 255, j.r.bg[2] / 255), borderWidth: 0 });
  }
  for (const j of jobs) {
    if (!j.prep) continue;
    const G = geometry(j.r);
    const tr = T(j.r);
    drawPrepared(page, j.prep, tr, (off) => { const q = G.at(off); return { x: q.x, y: q.y - (tr.dy || 0) }; }, 0, j.start);
  }
  if (shift > 0.5) {
    const { width } = page.getSize();
    const last = recs[recs.length - 1];
    const edge = rtl ? last.x - shift : last.x + last.w + shift;
    if (edge < 0 || edge > width) notes.push("السطر بقى أطول من الصفحة، جرّب كلام أقصر.");
  }
}

// مكان الكلام في الصفحة: نقطة البداية على السطر، واتجاه الكتابة، والعرض، والمستطيل اللي بيغطي القديم
function geometry(rec) {
  if (!rec.ocr) {
    const pad = rec.size * 0.08;
    return {
      w: rec.w, deg: 0, at: (off) => ({ x: rec.x + off, y: rec.y }),
      rect: { x: rec.x - pad, y: rec.y - rec.size * 0.3, w: rec.w + pad * 2, h: rec.size * 1.28 },
    };
  }
  const P = (x, y) => { const [a, b] = rec.vpH.convertToPdfPoint(x, y); return { x: a, y: b }; };
  const b0 = P(rec.ox, rec.by), b1 = P(rec.rx, rec.by);
  const len = Math.hypot(b1.x - b0.x, b1.y - b0.y) || 1;
  const u = { x: (b1.x - b0.x) / len, y: (b1.y - b0.y) / len };
  const pad = 2;
  const c0 = P(rec.hx0 - pad, rec.hy1 + pad), c1 = P(rec.hx1 + pad, rec.hy1 + pad), c2 = P(rec.hx0 - pad, rec.hy0 - pad);
  return {
    w: len, deg: (Math.atan2(u.y, u.x) * 180) / Math.PI,
    at: (off) => ({ x: b0.x + u.x * off, y: b0.y + u.y * off }),
    rect: { x: c0.x, y: c0.y, w: Math.hypot(c1.x - c0.x, c1.y - c0.y), h: Math.hypot(c2.x - c0.x, c2.y - c0.y) },
  };
}

// تقسيم السطر العربي لأجزاء: عربي (بيتعكس لوحده جوه الخط) وأرقام/إنجليزي (لازم يفضلوا بالترتيب)
const LTRCH = /[A-Za-z0-9\u0660-\u0669\u06F0-\u06F9]/;
const BR = /[()\[\]{}<>«»]/;
const MIRROR = { "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "<": ">", ">": "<", "«": "»", "»": "«" };
const mirror = (t) => [...t].map((c) => MIRROR[c] || c).join("");
const INDIC = /[\u0660-\u0669\u06F0-\u06F9]/;
function bidiRuns(text) {
  const runs = [];
  const chars = [...text];
  let i = 0;
  while (i < chars.length) {
    if (LTRCH.test(chars[i])) {
      let j = i + 1;
      while (j < chars.length && (LTRCH.test(chars[j]) || (/[.,:\/%\-_]/.test(chars[j]) && j + 1 < chars.length && LTRCH.test(chars[j + 1])) || (chars[j] === " " && j + 1 < chars.length && /[A-Za-z]/.test(chars[j + 1]) && /[A-Za-z]/.test(chars[j - 1])))) j++;
      const t = chars.slice(i, j).join("");
      // الأرقام الهندي (٠١٢) الخط بيعكسها لأنها «عربي»، فبنعكسها قبلها عشان تطلع صح
      runs.push({ ltr: true, draw: INDIC.test(t) && !/[A-Za-z0-9]/.test(t) ? [...t].reverse().join("") : t });
      i = j;
    } else {
      let j = i + 1;
      while (j < chars.length && !LTRCH.test(chars[j]) && !BR.test(chars[j]) && !BR.test(chars[i])) j++;
      runs.push({ ltr: false, draw: chars.slice(i, j).join("") });
      i = j;
    }
  }
  return runs;
}
const short = (t) => (t.length > 18 ? t.slice(0, 18) + "…" : t);
function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
$("#share").addEventListener("click", async () => {
  if (!state.lastBlob) return;
  try { await navigator.share({ files: [new File([state.lastBlob], state.lastName, { type: state.lastBlob.type })] }); } catch (_) {}
});

function msg(t, bad) {
  const m = $("#msg");
  m.textContent = t;
  m.className = "msg" + (bad ? " bad" : "");
  m.hidden = false;
}

// للاختبار
window.__mabroukEdit = { state, startEdit, finishEdit, save };
