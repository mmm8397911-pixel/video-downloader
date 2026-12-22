// تعديل كلام PDF — بنفس الخط والحجم واللون والمكان. كل حاجة على جهازك، مفيش رفع لأي سيرفر.
import * as pdfjsLib from "./lib/pdf.min.mjs";
pdfjsLib.GlobalWorkerOptions.workerSrc = "./lib/pdf.worker.min.mjs";
const { PDFDocument, rgb, PDFName, PDFDict, PDFArray, PDFRawStream, decodePDFRawStream } = window.PDFLib;
const fontkit = window.fontkit;

const $ = (s) => document.querySelector(s);
const pagesEl = $("#pages");
const state = { bytes: null, name: "file.pdf", pdf: null, pages: [], edits: new Map(), fontCache: new Map() };

const ARABIC = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

// ---------- فتح الملف
$("#file").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  state.name = f.name.replace(/\.pdf$/i, "") || "file";
  state.bytes = new Uint8Array(await f.arrayBuffer());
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
  let textCount = 0;
  for (let n = 1; n <= state.pdf.numPages; n++) {
    const pg = await renderPage(n);
    textCount += pg.items.length;
    state.pages.push(pg);
  }
  $("#start").hidden = true;
  $("#bar").hidden = false;
  updateBar();
  if (!textCount) {
    msg("الملف ده مفيهوش كلام مكتوب بالكمبيوتر (غالبًا صورة أو سكانر)، فمش هينفع يتعدّل هنا.", true);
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
    const el = document.createElement("div");
    el.className = "ti";
    Object.assign(el.style, { left: left + "px", top: top + "px", width: Math.max(w, 6) + "px", height: h * 1.15 + "px" });
    el.title = "دوس عشان تعدّل";
    el.addEventListener("click", () => startEdit(rec, el, scale));
    layer.appendChild(el);
    rec.el = el;
    items.push(rec);
  });
  return { n, items, scale, wrap };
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
  const top = far.slice(0, Math.max(1, Math.floor(far.length * 0.25)));
  if (!top.length || dist(top[0]) < 60) return { text: [0, 0, 0], bg };
  const t = [0, 0, 0];
  top.forEach((p) => { t[0] += p[0]; t[1] += p[1]; t[2] += p[2]; });
  return { text: t.map((v) => Math.round(v / top.length)), bg };
}

// ---------- التعديل
let editing = null;
function startEdit(rec, el, scale) {
  if (editing) finishEdit();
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
  updateBar();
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
    const doc = await PDFDocument.load(state.bytes, { ignoreEncryption: true, updateMetadata: false });
    doc.registerFontkit(fontkit);
    const embedded = new Map();
    const notes = [];
    for (const { rec, text } of state.edits.values()) {
      const page = doc.getPage(rec.page - 1);
      // 1) نغطي الكلام القديم بلون الخلفية نفسها
      const pad = rec.size * 0.08;
      page.drawRectangle({
        x: rec.x - pad, y: rec.y - rec.size * 0.3, width: rec.w + pad * 2, height: rec.size * 1.28,
        color: rgb(rec.bg[0] / 255, rec.bg[1] / 255, rec.bg[2] / 255), borderWidth: 0,
      });
      if (!text.trim()) continue;
      // 2) نختار الخط: الأصلي لو ينفع، وإلا أقرب خط ليه
      let font = null, used = "";
      const isAr = ARABIC.test(text);
      if (!isAr && rec.fontName) {
        const key = "orig:" + rec.fontName;
        if (!embedded.has(key)) {
          const prog = originalFontProgram(doc, rec.page - 1, rec.fontName);
          let entry = null;
          if (prog) {
            try { const fk = fontkit.create(prog); entry = { fk, pdf: null, prog }; } catch (_) {}
          }
          embedded.set(key, entry);
        }
        const e = embedded.get(key);
        if (e && covers(e.fk, text)) {
          if (!e.pdf) e.pdf = await doc.embedFont(e.prog, { subset: false });
          font = e.pdf; used = "نفس خط الملف";
        }
      }
      if (!font) {
        const fam = family(rec, text);
        const file = FONTS[fam][styleIdx(rec)];
        const key = "sub:" + file;
        if (!embedded.has(key)) embedded.set(key, await doc.embedFont(await fontBytes(file), { subset: false }));
        font = embedded.get(key);
        used = "أقرب خط مطابق";
      }
      // 3) نكتب الجديد في نفس المكان وبنفس الحجم واللون
      const color = rgb(rec.color[0] / 255, rec.color[1] / 255, rec.color[2] / 255);
      let nw;
      if (rec.rtl) {
        // سطر عربي: الأرقام والإنجليزي جواه بيتكتبوا من الشمال لليمين، والباقي من اليمين للشمال
        const runs = bidiRuns(text);
        // كل جزء بخط فيه حروفه (لو الخط الأساسي ناقصه رمز زي الأقواس)
        for (const r of runs) {
          if (!r.ltr) r.draw = mirror(r.draw);
          r.font = font;
          if (!covers(font.embedder.font, r.draw)) {
            for (const alt of [FONTS.arsans[styleIdx(rec) & 1], FONTS.sans[styleIdx(rec)]]) {
              const k = "sub:" + alt;
              if (!embedded.has(k)) embedded.set(k, await doc.embedFont(await fontBytes(alt), { subset: false }));
              if (covers(embedded.get(k).embedder.font, r.draw)) { r.font = embedded.get(k); break; }
            }
          }
        }
        const widths = runs.map((r) => r.font.widthOfTextAtSize(r.draw, rec.size));
        nw = widths.reduce((a, b) => a + b, 0);
        let xr = rec.x + rec.w;
        runs.forEach((r, i) => {
          xr -= widths[i];
          page.drawText(r.draw, { x: xr, y: rec.y, size: rec.size, font: r.font, color });
        });
      } else {
        nw = font.widthOfTextAtSize(text, rec.size);
        page.drawText(text, { x: rec.x, y: rec.y, size: rec.size, font, color });
      }
      if (nw > rec.w * 1.03 && rec.w > 0) notes.push(`«${short(text)}» أطول من الأصل، ممكن يقرّب من الكلام اللي جنبه.`);
      rec.used = used;
    }
    const out = await doc.save();
    const blob = new Blob([out], { type: "application/pdf" });
    state.lastBlob = blob;
    const fname = state.name + "-معدّل.pdf";
    state.lastName = fname;
    download(blob, fname);
    const subs = [...state.edits.values()].filter((e) => e.rec.used === "أقرب خط مطابق").length;
    let m = "✔ الملف اتحفظ: " + fname;
    if (subs) m += ` • ${subs} تعديل اتكتب بأقرب خط مطابق لأن خط الملف الأصلي مش فيه الحروف دي.`;
    if (notes.length) m += " • " + notes.join(" ");
    msg(m);
    $("#share").hidden = !(navigator.canShare && navigator.canShare({ files: [new File([blob], fname, { type: "application/pdf" })] }));
  } catch (err) {
    console.error(err);
    msg("حصلت مشكلة وإحنا بنحفظ. جرّب تاني، ولو اتكررت ابعتلنا الملف.", true);
  }
  $("#save").disabled = false;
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
  try { await navigator.share({ files: [new File([state.lastBlob], state.lastName, { type: "application/pdf" })] }); } catch (_) {}
});

function msg(t, bad) {
  const m = $("#msg");
  m.textContent = t;
  m.className = "msg" + (bad ? " bad" : "");
  m.hidden = false;
}

// للاختبار
window.__mabroukEdit = { state, startEdit, finishEdit, save };
