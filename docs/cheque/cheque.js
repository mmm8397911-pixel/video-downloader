// طباعة الشيكات: مستطيلات بتتسحب على صورة الشيك الفاضي، وكل مستطيل بيقرا خط الشيك اللي تحته
// ويبقى مكان كتابة حقيقي. الطباعة بتطبع الكلام بس (من غير صورة الشيك) على الشيك الورق.
// كل حاجة على جهازك، مفيش رفع لأي سيرفر.

/* ===== التفقيط: المبلغ بالحروف ===== */
const ONES = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة", "عشرة", "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر", "سبعة عشر", "ثمانية عشر", "تسعة عشر"];
const TENS = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];
const HUND = ["", "مائة", "مائتان", "ثلاثمائة", "أربعمائة", "خمسمائة", "ستمائة", "سبعمائة", "ثمانمائة", "تسعمائة"];
function below1000(n) {
  const h = Math.floor(n / 100), r = n % 100, parts = [];
  if (h) parts.push(HUND[h]);
  if (r) {
    if (r < 20) parts.push(ONES[r]);
    else { const o = r % 10, t = Math.floor(r / 10); parts.push(o ? ONES[o] + " و" + TENS[t] : TENS[t]); }
  }
  return parts.join(" و");
}
// [مفرد، مثنى، جمع (3-10)، تمييز (11+)]
const SCALES = [null, ["ألف", "ألفان", "آلاف", "ألفًا"], ["مليون", "مليونان", "ملايين", "مليونًا"], ["مليار", "ملياران", "مليارات", "مليارًا"]];
function scaled(n, sc) {
  const S = SCALES[sc];
  if (!S) return below1000(n);
  const h = Math.floor(n / 100) * 100, r = n % 100, pre = h ? below1000(h) : "";
  let tail;
  if (r === 0 || r === 1) tail = S[0];
  else if (r === 2) tail = S[1];
  else if (r <= 10) tail = below1000(r) + " " + S[2];
  else tail = below1000(r) + " " + S[3];
  if (!pre) return tail;
  return r === 0 ? pre + " " + S[0] : pre + " و" + tail;
}
function intWords(n) {
  if (n === 0) return "صفر";
  const groups = [];
  let k = 0;
  while (n > 0) { const g = n % 1000; if (g) groups.unshift(scaled(g, k)); n = Math.floor(n / 1000); k++; }
  return groups.join(" و");
}
const CUR = {
  EGP: { name: "جنيه مصري", sub: ["قرش", "قرشان", "قروش", "قرشًا"] },
  USD: { name: "دولار أمريكي", sub: ["سنت", "سنتان", "سنتات", "سنتًا"] },
  EUR: { name: "يورو", sub: ["سنت", "سنتان", "سنتات", "سنتًا"] },
  SAR: { name: "ريال سعودي", sub: ["هللة", "هللتان", "هللات", "هللة"] },
};
function subWords(n, S) { if (n === 1) return S[0] + " واحد"; if (n === 2) return S[1]; if (n <= 10) return below1000(n) + " " + S[2]; return below1000(n) + " " + S[3]; }
function tafqeet(v, cur) {
  const c = CUR[cur] || CUR.EGP;
  const whole = Math.floor(v + 1e-9), frac = Math.round((v - whole) * 100);
  let s = "فقط " + intWords(whole) + " " + c.name;
  if (frac) s += " و" + subWords(frac, c.sub);
  return s + " لا غير";
}
function parseAmount(t) {
  t = (t || "").replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[٫]/g, ".").replace(/[,،٬\s]/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return null;
  return Math.round(parseFloat(t) * 100) / 100;
}
const fmtAmount = (v) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* ===== الخانات الخمسة ===== */
const FIELDS = [
  { k: "date", name: "التاريخ", ltr: true },
  { k: "payee", name: "المستفيد" },
  { k: "words", name: "مبلغًا وقدره", filler: true },
  { k: "amount", name: "قيمة الشيك", ltr: true, center: true },
  { k: "name", name: "الاسم" },
];
const COLORS = { date: "#2f7fd6", payee: "#c9900e", words: "#2a9d5c", amount: "#c0392b", name: "#7b4bb7" };

/* ===== التخزين على الجهاز (الدفاتر) ===== */
const LS = "mabrouk-cheque-v2";
const newProfile = (name) => ({ name, w: 176, h: 80, img: null, fs: 4.2, offx: 0, offy: 0, paper: "cheque", rects: {} });
let store;
try { store = JSON.parse(localStorage.getItem(LS)); } catch (_) {}
if (!store || !store.list || !store.list.length) store = { cur: 0, list: [newProfile("دفتر 1")] };
const P = () => store.list[store.cur];
function save() {
  try { localStorage.setItem(LS, JSON.stringify(store)); }
  catch (_) { msg("المساحة على الجهاز مش كفاية تحفظ صورة الشيك، بس الأماكن اتحفظت.", true); }
}

const $ = (s) => document.querySelector(s);
const NS = "http://www.w3.org/2000/svg";
const svg = $("#chq");
let imgEl = null;            // صورة الشيك (للتحليل)
const ana = {};              // نتيجة قراية كل مستطيل
let sel = null;

/* ===== قراية خط الشيك اللي جوه المستطيل ===== */
const work = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
function analyze(k) {
  const p = P(), r = p.rects[k];
  if (!r || !imgEl) { ana[k] = { type: "free" }; return; }
  const sx = imgEl.naturalWidth / p.w, sy = imgEl.naturalHeight / p.h; // بكسل لكل مم
  // بنبص شوية بره المستطيل (لو الخط تحته على طول أو الإطار على الحافة)
  const top = r.y - 1, bot = r.y + r.h + 3;
  const X = Math.max(0, Math.round(r.x * sx)), Y = Math.max(0, Math.round(top * sy));
  const W = Math.min(imgEl.naturalWidth - X, Math.round(r.w * sx)), H = Math.min(imgEl.naturalHeight - Y, Math.round((bot - top) * sy));
  if (W < 8 || H < 6) { ana[k] = { type: "free" }; return; }
  work.canvas.width = W; work.canvas.height = H;
  work.drawImage(imgEl, X, Y, W, H, 0, 0, W, H);
  const d = work.getImageData(0, 0, W, H).data;
  const hist = new Uint32Array(256), lum = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) { const v = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) | 0; lum[i] = v; hist[v]++; }
  let acc = 0, bg = 255;
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > W * H * 0.5) { bg = v; break; } }
  const thr = Math.min(bg - 45, bg * 0.72);
  const dark = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) dark[i] = lum[i] < thr ? 1 : 0;
  const gap = Math.max(2, Math.round(1.6 * sx)); // نوصّل النقط والشرط ببعض
  const rawRow = (y, x0, x1) => { let n = 0; for (let x = x0; x <= x1; x++) n += dark[y * W + x]; return n / Math.max(1, x1 - x0 + 1); };
  const rowInfo = [];
  for (let y = 0; y < H; y++) {
    let cov = 0, first = -1, last = -1, run = 0, lastDark = -1e9;
    for (let x = 0; x < W; x++) {
      const on = dark[y * W + x] || (y > 0 && dark[(y - 1) * W + x]) || (y < H - 1 && dark[(y + 1) * W + x]);
      if (on) {
        if (x - lastDark <= gap && lastDark >= 0) cov += x - lastDark; else cov += 1;
        lastDark = x; if (first < 0) first = x; last = x;
      }
    }
    rowInfo.push(cov / W >= 0.42 ? { first, last } : null);
  }
  const lines = [];
  const maxTh = Math.max(3, Math.round(1.3 * sy));
  for (let y = 0; y < H; y++) {
    if (!rowInfo[y]) continue;
    const y0 = y;
    let f = rowInfo[y].first, l = rowInfo[y].last;
    while (y + 1 < H && rowInfo[y + 1]) { y++; f = Math.min(f, rowInfo[y].first); l = Math.max(l, rowInfo[y].last); }
    if (y - y0 + 1 > maxTh) continue; // سميك أوي: ده كلام مش خط
    // الخط الحقيقي فوقه مساحة فاضية، لكن سطر الكلام فوقه حروف
    const a0 = Math.max(0, y0 - Math.round(2.6 * sy)), a1 = y0 - Math.round(1.0 * sy);
    let above = 0, cnt = 0;
    for (let yy = a0; yy <= a1; yy++) { above += rawRow(yy, f, l); cnt++; }
    if (cnt && above / cnt > 0.14) continue;
    lines.push({ y0: (Y + y0) / sy, y1: (Y + y + 1) / sy, x0: (X + f) / sx, x1: (X + l + 1) / sx });
  }
  // جوانب مستطيل (خطوط رأسية)
  const colHit = [];
  for (let x = 0; x < W; x++) { let n = 0; for (let y = 0; y < H; y++) n += dark[y * W + x]; colHit.push(n); }
  const hor = lines.filter((ln) => ln.x1 - ln.x0 > r.w * 0.5);
  if (hor.length >= 2) {
    const t = hor[0], bt = hor[hor.length - 1];
    const span = Math.round((bt.y1 - t.y0) * sy) * 0.8;
    const isV = (x) => colHit[x] >= span;
    let lc = -1, rc = -1;
    for (let x = 0; x < Math.ceil(W * 0.2); x++) if (isV(x)) { lc = x; break; }
    for (let x = W - 1; x > Math.floor(W * 0.8); x--) if (isV(x)) { rc = x; break; }
    if (lc >= 0 && rc > lc && bt.y0 - t.y1 > 2) {
      ana[k] = { type: "box", x0: (X + lc + 1) / sx, x1: (X + rc) / sx, y0: t.y1, y1: bt.y0, border: { top: t, bot: bt, l: (X + lc) / sx, r: (X + rc + 1) / sx } };
      return;
    }
  }
  const inside = lines.filter((ln) => ln.y0 >= r.y + 1);
  if (inside.length) { ana[k] = { type: "lines", lines: inside }; return; }
  ana[k] = { type: "free" };
}

/* ===== قياس الكلام ===== */
const mctx = document.createElement("canvas").getContext("2d");
function textW(t, size, bold) { mctx.font = `${bold ? 700 : 400} 100px ChqNaskh`; return (mctx.measureText(t).width * size) / 100; }

/* ===== توزيع الكلام جوه مكان الكتابة ===== */
function layout(k, text) {
  const p = P(), r = p.rects[k], a = ana[k] || { type: "free" }, F = FIELDS.find((f) => f.k === k);
  const bold = k === "amount" || k === "words";
  const out = { items: [], fillers: [], overflow: false };
  if (!r) return out;
  if (a.type === "box") {
    let size = Math.min(p.fs * 1.15, (a.y1 - a.y0) * 0.62);
    const room = a.x1 - a.x0 - 2;
    while (textW(text, size, bold) > room && size > 1.6) size *= 0.95;
    if (textW(text, size, bold) > room) out.overflow = true;
    out.items.push({ t: text, x: (a.x0 + a.x1) / 2, y: (a.y0 + a.y1) / 2 + size * 0.32, size, anchor: "middle", ltr: !!F.ltr, bold });
    return out;
  }
  // الأماكن: كل خط في المستطيل = سطر كتابة
  let slots;
  if (a.type === "lines") {
    let prev = r.y;
    slots = a.lines.map((ln) => {
      const s = { left: Math.max(r.x, ln.x0) + 0.8, right: Math.min(r.x + r.w, ln.x1) - 0.8, base: ln.y0 - 0.7, room: ln.y0 - prev };
      prev = ln.y1;
      return s;
    }).filter((s) => s.right - s.left > 4 && s.room > 1.5);
  }
  if (!slots || !slots.length) slots = [{ left: r.x + 0.8, right: r.x + r.w - 0.8, base: r.y + r.h * 0.78, room: r.h }];
  let size = Math.min(p.fs, ...slots.map((s) => s.room * 0.8));
  const words = text.split(/\s+/).filter(Boolean);
  // نحاول نفس الحجم، ولو الكلام مايكفيش نصغّر شوية
  for (let tries = 0; tries < 14; tries++) {
    const res = fill(words, slots, size, bold);
    if (res || tries === 13) {
      const lines = res || fill(words, slots, size, bold, true);
      if (!res) out.overflow = true;
      lines.forEach((ln) => {
        const s = ln.slot;
        if (F.center) out.items.push({ t: ln.t, x: (s.left + s.right) / 2, y: s.base, size, anchor: "middle", ltr: !!F.ltr, bold });
        else out.items.push({ t: ln.t, x: s.right, y: s.base, size, anchor: "right", ltr: !!F.ltr, bold });
      });
      // نقفل باقي السطر بخط عشان محدش يزوّد حاجة
      if (F.filler && $("#fillers").checked && lines.length) {
        const last = lines[lines.length - 1], s = last.slot;
        const endX = s.right - textW(last.t, size, bold) - 1.2;
        if (endX - s.left > 2) out.fillers.push({ x1: s.left, x2: endX, y: s.base - size * 0.28 });
        for (const s2 of slots.slice(slots.indexOf(s) + 1)) out.fillers.push({ x1: s2.left, x2: s2.right, y: s2.base - size * 0.28 });
      }
      out.size = size;
      return out;
    }
    size *= 0.94;
  }
  return out;
}
function fill(words, slots, size, bold, force) {
  const lines = [];
  let i = 0;
  for (const s of slots) {
    if (i >= words.length) break;
    let t = words[i++];
    while (i < words.length && textW(t + " " + words[i], size, bold) <= s.right - s.left) t += " " + words[i++];
    lines.push({ t, slot: s });
  }
  if (i < words.length) {
    if (!force) return null;
    lines[lines.length - 1].t += " " + words.slice(i).join(" ");
  }
  if (!force && lines.some((l) => textW(l.t, size, bold) > l.slot.right - l.slot.left + 0.01)) return null;
  return lines;
}

/* ===== البيانات المكتوبة ===== */
function values() {
  const v = parseAmount($("#amount").value), cur = $("#cur").value;
  const d = $("#date").value;
  let ds = "";
  if (d) {
    const [y, m, dd] = d.split("-"), f = $("#dfmt").value;
    ds = f === "ymd" ? `${y}/${m}/${dd}` : `${dd}/${m}/${y}`;
    if (f === "dmy-ar") ds = ds.replace(/\d/g, (c) => "٠١٢٣٤٥٦٧٨٩"[c]);
  }
  const star = $("#stars").checked;
  return {
    date: ds,
    payee: $("#payee").value.trim(),
    words: v === null ? "" : tafqeet(v, cur),
    amount: v === null ? "" : (star ? "#" : "") + fmtAmount(v) + (star ? "#" : ""),
    name: $("#name").value.trim(),
    ok: v !== null,
  };
}

/* ===== الرسم ===== */
function el(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const a in attrs) e.setAttribute(a, attrs[a]);
  if (parent) parent.appendChild(e);
  return e;
}
function drawText(g, it, color) {
  const t = el("text", { x: it.x, y: it.y, "font-size": it.size, "font-family": "ChqNaskh", "font-weight": it.bold ? 700 : 400, fill: color || "#000" }, g);
  if (it.anchor === "middle") t.setAttribute("text-anchor", "middle");
  else if (it.ltr) t.setAttribute("text-anchor", "end");          // أرقام: آخرها عند اليمين
  else { t.setAttribute("direction", "rtl"); t.setAttribute("text-anchor", "start"); } // عربي: بيبدأ من اليمين
  if (it.ltr) t.setAttribute("direction", "ltr");
  t.textContent = it.t;
}
function render() {
  const p = P(), V = values();
  svg.setAttribute("viewBox", `0 0 ${p.w} ${p.h}`);
  svg.style.aspectRatio = `${p.w} / ${p.h}`;
  svg.innerHTML = "";
  const defs = el("defs", {}, svg);
  if (p.img) el("image", { href: p.img, x: 0, y: 0, width: p.w, height: p.h, preserveAspectRatio: "none" }, svg);
  else {
    el("rect", { x: 0, y: 0, width: p.w, height: p.h, fill: "#fff" }, svg);
    const t = el("text", { x: p.w / 2, y: p.h / 2, "text-anchor": "middle", "font-size": 5, fill: "#9aa6c4", "font-family": "Cairo" }, svg);
    t.textContent = "ارفع صورة شيك فاضي ⬆";
  }
  // الخانات اللي لسه ماتحطّتش على الشيك (على الجنب)
  const tray = $("#tray");
  tray.innerHTML = "";
  FIELDS.forEach((F) => {
    if (p.rects[F.k]) return;
    const b = document.createElement("button");
    b.className = "chip";
    b.style.borderColor = COLORS[F.k];
    b.textContent = "＋ " + F.name;
    b.onclick = () => { placeDefault(F.k); };
    tray.appendChild(b);
  });
  FIELDS.forEach((F, idx) => {
    const r = p.rects[F.k];
    if (!r) return;
    const a = ana[F.k] || { type: "free" };
    const g = el("g", { "data-k": F.k, class: "fr" + (sel === F.k ? " sel" : "") }, svg);
    // المستطيل يبقى أبيض...
    el("rect", { x: r.x, y: r.y, width: r.w, height: r.h, fill: "#fff" }, g);
    // ...وخط الشيك اللي هيتكتب عليه يفضل زي ما هو (من الصورة نفسها)
    if (p.img && a.type !== "free") {
      const cid = "c" + idx;
      const cp = el("clipPath", { id: cid }, defs);
      const strips = a.type === "box"
        ? [a.border.top, a.border.bot, { x0: a.border.l, x1: a.border.l + 0.45, y0: a.border.top.y0, y1: a.border.bot.y1 }, { x0: a.border.r - 0.45, x1: a.border.r, y0: a.border.top.y0, y1: a.border.bot.y1 }]
        : a.lines;
      strips.forEach((s) => el("rect", { x: Math.max(r.x, s.x0) - 0.1, y: s.y0 - 0.15, width: Math.min(r.x + r.w, s.x1) - Math.max(r.x, s.x0) + 0.2, height: s.y1 - s.y0 + 0.3 }, cp));
      el("image", { href: p.img, x: 0, y: 0, width: p.w, height: p.h, preserveAspectRatio: "none", "clip-path": `url(#${cid})` }, g);
    }
    const L = layout(F.k, V[F.k] || "«" + F.name + "»");
    L.fillers.forEach((f) => el("line", { x1: f.x1, x2: f.x2, y1: f.y, y2: f.y, stroke: "#000", "stroke-width": 0.25 }, g));
    L.items.forEach((it) => drawText(g, it, V[F.k] ? "#000" : "#9aa6c4"));
    // إطار وعلامة وزرار تكبير
    el("rect", { x: r.x, y: r.y, width: r.w, height: r.h, fill: "transparent", stroke: COLORS[F.k], "stroke-width": 0.35, "stroke-dasharray": "1.2 0.8", class: "frame" }, g);
    const tagW = textW(F.name, 2.6, true) + 2.4;
    el("rect", { x: r.x + r.w - tagW, y: r.y - 3.6, width: tagW, height: 3.4, rx: 0.8, fill: COLORS[F.k], class: "tag" }, g);
    const tt = el("text", { x: r.x + r.w - 1.2, y: r.y - 1.0, "font-size": 2.6, "font-family": "ChqNaskh", "font-weight": 700, fill: "#fff", direction: "rtl", "text-anchor": "start", class: "tag" }, g);
    tt.textContent = F.name;
    el("rect", { x: r.x - 1.4, y: r.y + r.h - 1.4, width: 2.8, height: 2.8, rx: 0.6, fill: "#fff", stroke: COLORS[F.k], "stroke-width": 0.4, class: "handle", "data-h": "1" }, g);
    const kind = a.type === "box" ? "مستطيل" : a.type === "lines" ? (a.lines.length > 1 ? a.lines.length + " سطور" : "سطر") : "مفيش خط";
    g.setAttribute("data-kind", kind);
    if (L.overflow && V[F.k]) g.setAttribute("data-over", "1");
  });
  $("#wordsBox").textContent = V.ok ? tafqeet(parseAmount($("#amount").value), $("#cur").value) : $("#amount").value.trim() ? "⚠️ اكتب المبلغ أرقام بس، مثلًا 12900.50" : "—";
  const sk = sel && p.rects[sel] ? FIELDS.find((f) => f.k === sel) : null;
  $("#selInfo").textContent = sk ? `«${sk.name}»: البرنامج لقى ${svg.querySelector(`g[data-k=${sel}]`).getAttribute("data-kind")} تحت المستطيل` : "اسحب المستطيل لمكانه على الشيك، والبرنامج هيقرا الخط اللي تحته.";
  const over = [...svg.querySelectorAll("g[data-over]")].map((g) => FIELDS.find((f) => f.k === g.getAttribute("data-k")).name);
  $("#warn").hidden = !over.length;
  $("#warn").textContent = over.length ? "⚠️ الكلام مش مكفّي في: " + over.join("، ") + " — كبّر المستطيل أو صغّر الخط." : "";
}

/* ===== حط مستطيل جديد في مكان مبدئي ===== */
function placeDefault(k) {
  const p = P();
  const defs = { date: [12, 6, 40, 8], payee: [30, 22, 120, 9], words: [12, 32, 145, 18], amount: [10, 22, 34, 10], name: [70, 58, 70, 9] };
  const [x, y, w, h] = defs[k];
  p.rects[k] = { x, y, w, h };
  sel = k;
  analyze(k); save(); render();
}

/* ===== السحب والتكبير ===== */
let drag = null;
function toMM(e) {
  const pt = svg.createSVGPoint();
  pt.x = e.clientX; pt.y = e.clientY;
  const q = pt.matrixTransform(svg.getScreenCTM().inverse());
  return { x: q.x, y: q.y };
}
svg.addEventListener("pointerdown", (e) => {
  const g = e.target.closest("g[data-k]");
  if (!g) { sel = null; render(); return; }
  const k = g.getAttribute("data-k"), r = P().rects[k], m = toMM(e);
  sel = k;
  drag = { k, resize: e.target.getAttribute("data-h") === "1", m, r0: { ...r } };
  svg.setPointerCapture(e.pointerId);
  e.preventDefault();
  render();
});
svg.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const p = P(), m = toMM(e), r = p.rects[drag.k], dx = m.x - drag.m.x, dy = m.y - drag.m.y;
  if (drag.resize) {
    // الزاوية الشمال تحت: بنكبّر لشمال ولتحت
    const nx = Math.min(drag.r0.x + drag.r0.w - 6, drag.r0.x + dx);
    r.w = drag.r0.x + drag.r0.w - nx; r.x = nx;
    r.h = Math.max(4, drag.r0.h + dy);
  } else {
    r.x = Math.min(Math.max(-2, drag.r0.x + dx), p.w - r.w + 2);
    r.y = Math.min(Math.max(-2, drag.r0.y + dy), p.h - r.h + 2);
  }
  ana[drag.k] = { type: "free" }; // وهو بيتحرك
  render();
});
svg.addEventListener("pointerup", () => {
  if (!drag) return;
  const k = drag.k, r = P().rects[k];
  for (const a of ["x", "y", "w", "h"]) r[a] = Math.round(r[a] * 4) / 4;
  drag = null;
  analyze(k); // بعد مايستقر: يقرا خط الشيك ويبقى مكان كتابة
  save(); render();
});
document.querySelectorAll(".nudge button[data-d]").forEach((b) => (b.onclick = () => {
  if (!sel) return;
  const [dx, dy] = b.dataset.d.split(",").map(Number), r = P().rects[sel];
  r.x += dx; r.y += dy; analyze(sel); save(); render();
}));
$("#removeF").onclick = () => { if (!sel) return; delete P().rects[sel]; delete ana[sel]; sel = null; save(); render(); };

/* ===== صورة الشيك ===== */
function loadImg(src) {
  return new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
}
$("#bgFile").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const url = URL.createObjectURL(f);
  const im = await loadImg(url);
  URL.revokeObjectURL(url);
  if (!im) { msg("مش قادر أفتح الصورة دي.", true); return; }
  // نصغّرها لحجم معقول عشان تتحفظ على الجهاز
  const W = Math.min(1800, im.naturalWidth), H = Math.round((im.naturalHeight * W) / im.naturalWidth);
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  c.getContext("2d").drawImage(im, 0, 0, W, H);
  const p = P();
  p.img = c.toDataURL("image/jpeg", 0.88);
  p.h = Math.round(((p.w * H) / W) * 2) / 2; // الطول من نسبة الصورة
  imgEl = await loadImg(p.img);
  $("#ch").value = p.h;
  for (const k in p.rects) analyze(k);
  save(); render();
  msg("✔ اتحطت صورة الشيك. دلوقتي دوس على الخانات تحت وحطها في أماكنها.");
});

/* ===== الدفاتر ===== */
function fillProfiles() {
  $("#profile").innerHTML = store.list.map((p, i) => `<option value="${i}" ${i === store.cur ? "selected" : ""}>${p.name.replace(/[<>&"]/g, "")}</option>`).join("");
  const p = P();
  $("#cw").value = p.w; $("#ch").value = p.h; $("#fs").value = Math.round((p.fs / 0.3528) * 2) / 2;
  $("#paper").value = p.paper; $("#offx").value = p.offx; $("#offy").value = p.offy;
}
async function switchProfile() {
  imgEl = P().img ? await loadImg(P().img) : null;
  for (const k of Object.keys(ana)) delete ana[k];
  for (const k in P().rects) analyze(k);
  sel = null; fillProfiles(); render();
}
$("#profile").onchange = (e) => { store.cur = +e.target.value; save(); switchProfile(); };
$("#newProf").onclick = () => {
  const n = prompt("اسم البنك أو الدفتر:", "دفتر " + (store.list.length + 1));
  if (!n) return;
  store.list.push(newProfile(n)); store.cur = store.list.length - 1; save(); switchProfile();
};
$("#delProf").onclick = () => {
  if (store.list.length < 2) { alert("لازم يفضل دفتر واحد على الأقل."); return; }
  if (!confirm("تحذف «" + P().name + "»؟")) return;
  store.list.splice(store.cur, 1); store.cur = 0; save(); switchProfile();
};
const numIn = (id, fn) => $("#" + id).addEventListener("input", (e) => { const v = parseFloat(e.target.value); if (isFinite(v)) { fn(v); save(); render(); } });
numIn("cw", (v) => { const p = P(); if (p.img && imgEl) p.h = Math.round(((v * imgEl.naturalHeight) / imgEl.naturalWidth) * 2) / 2; p.w = v; $("#ch").value = p.h; for (const k in p.rects) analyze(k); });
numIn("ch", (v) => { P().h = v; for (const k in P().rects) analyze(k); });
numIn("fs", (v) => { P().fs = v * 0.3528; });
numIn("offx", (v) => { P().offx = v; });
numIn("offy", (v) => { P().offy = v; });
$("#paper").onchange = (e) => { P().paper = e.target.value; save(); };

/* ===== الطباعة: الكلام بس، من غير صورة الشيك ===== */
$("#printBtn").onclick = () => {
  const V = values(), p = P();
  const missing = FIELDS.filter((F) => p.rects[F.k] && !V[F.k]).map((F) => F.name);
  if (!Object.keys(p.rects).length) { alert("حط الخانات على الشيك الأول."); return; }
  if (missing.length && !confirm("الخانات دي فاضية: " + missing.join("، ") + "\nتطبع كده؟")) return;
  const out = el("svg", { xmlns: NS, viewBox: `0 0 ${p.w} ${p.h}`, width: p.w + "mm", height: (p.h - 0.3) + "mm", preserveAspectRatio: "xMidYMin meet" });
  const g = el("g", { transform: `translate(${-p.offx} ${p.offy})` }, out); // + يمين/شمال، + لتحت
  FIELDS.forEach((F) => {
    if (!p.rects[F.k] || !V[F.k]) return;
    const L = layout(F.k, V[F.k]);
    L.fillers.forEach((f) => el("line", { x1: f.x1, x2: f.x2, y1: f.y, y2: f.y, stroke: "#000", "stroke-width": 0.25 }, g));
    L.items.forEach((it) => drawText(g, it, "#000"));
  });
  const box = $("#print");
  box.innerHTML = "";
  box.appendChild(out);
  $("#pagesize").textContent = p.paper === "a4" ? "@page{size:A4 portrait;margin:0}#print svg{display:block;margin:0 auto}" : `@page{size:${p.w}mm ${p.h}mm;margin:0}`;
  document.fonts.ready.then(() => window.print());
};
$("#testBtn").onclick = () => {
  // صفحة تجربة: بتطبع إطار الشيك والخطوط عشان تقارن على الشيك قدام النور
  const p = P();
  const out = el("svg", { xmlns: NS, viewBox: `0 0 ${p.w} ${p.h}`, width: p.w + "mm", height: (p.h - 0.3) + "mm", preserveAspectRatio: "xMidYMin meet" });
  el("rect", { x: 0.2, y: 0.2, width: p.w - 0.4, height: p.h - 0.4, fill: "none", stroke: "#888", "stroke-width": 0.3 }, out);
  const g = el("g", { transform: `translate(${-p.offx} ${p.offy})` }, out);
  const V = values();
  FIELDS.forEach((F) => {
    if (!p.rects[F.k]) return;
    const L = layout(F.k, V[F.k] || F.name);
    L.items.forEach((it) => drawText(g, it, "#000"));
  });
  $("#print").innerHTML = "";
  $("#print").appendChild(out);
  $("#pagesize").textContent = p.paper === "a4" ? "@page{size:A4 portrait;margin:0}#print svg{display:block;margin:0 auto}" : `@page{size:${p.w}mm ${p.h}mm;margin:0}`;
  document.fonts.ready.then(() => window.print());
};
$("#clearBtn").onclick = () => { for (const id of ["payee", "amount", "name"]) $("#" + id).value = ""; render(); };
for (const id of ["payee", "amount", "cur", "date", "dfmt", "stars", "fillers", "name"]) $("#" + id).addEventListener("input", render);

function msg(t, bad) { const m = $("#msg"); m.textContent = t; m.className = "note" + (bad ? " bad" : ""); m.hidden = false; }

$("#date").value = new Date().toISOString().slice(0, 10);
document.fonts.load("700 10px ChqNaskh").then(() => document.fonts.load("10px ChqNaskh")).finally(() => switchProfile());
window.__chq = { tafqeet, parseAmount, store, ana, analyze, layout, render, placeDefault };
