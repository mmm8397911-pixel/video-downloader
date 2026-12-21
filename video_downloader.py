#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
تنزيل فيديوهات مبروك - Video Downloader
يدعم يوتيوب (فيديو / قوائم تشغيل / قنوات) وأكثر من 1000 موقع آخر
(فيسبوك، تويتر/X، إنستجرام، تيك توك، فيميو، ...) عن طريق مكتبة yt-dlp.

التشغيل:
    python video_downloader.py            -> واجهة رسومية
    python video_downloader.py URL [URL]  -> سطر الأوامر
    python video_downloader.py -h         -> المساعدة
"""

import argparse
import re
import os
import queue
import shutil
import subprocess
import sys
import threading

try:
    import yt_dlp
    from yt_dlp.utils import DownloadCancelled
except ImportError:
    print("مكتبة yt-dlp غير مثبتة. ثبتها بالأمر:\n    pip install -U yt-dlp")
    sys.exit(1)

APP_NAME = "تنزيل فيديوهات مبروك"
DEFAULT_DIR = os.path.join(os.path.expanduser("~"), "Downloads", "VideoDownloader")

# خيارات الجودة: الاسم المعروض -> (صيغة yt-dlp، صوت فقط؟)
QUALITIES = {
    "أفضل جودة": ("bv*+ba/b", False),
    "1080p": ("bv*[height<=1080]+ba/b[height<=1080]", False),
    "720p": ("bv*[height<=720]+ba/b[height<=720]", False),
    "480p": ("bv*[height<=480]+ba/b[height<=480]", False),
    "360p": ("bv*[height<=360]+ba/b[height<=360]", False),
    "صوت MP3": ("ba/b", True),
}


def app_dir():
    """مجلد البرنامج (يعمل أيضًا داخل ملف exe)."""
    if getattr(sys, "frozen", False):
        return os.path.dirname(sys.executable)
    return os.path.dirname(os.path.abspath(__file__))


def resource(rel):
    """مسار ملف مرفق مع البرنامج (يعمل داخل exe أيضًا)."""
    base = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
    return os.path.join(base, rel)


def find_ffmpeg():
    """يبحث عن ffmpeg بجوار البرنامج أولًا ثم في مسار النظام."""
    for name in ("ffmpeg.exe", "ffmpeg"):
        p = os.path.join(app_dir(), name)
        if os.path.isfile(p):
            return p
    return shutil.which("ffmpeg")


# ------------------------------------------------------------------ فلتر المحتوى
# البرنامج يرفض المحتوى الإباحي وغير اللائق. الفلتر دائم ولا يمكن إيقافه من الواجهة.
# 1) رفض روابط المواقع المعروفة بالمحتوى الإباحي قبل التنزيل.
# 2) تخطي أي فيديو مصنف للكبار (+18) حسب بيانات الموقع نفسه.
# 3) تخطي أي فيديو عنوانه أو وصفه فيه كلمات صريحة.
# لا يوجد فلتر كامل 100%، لكن هذه الطبقات تمنع الأغلبية العظمى.
BLOCKED_DOMAINS = {
    "pornhub", "xvideos", "xnxx", "xhamster", "redtube", "youporn", "spankbang",
    "tube8", "eporner", "beeg", "tnaflix", "empflix", "drtuber", "nuvid", "sunporno",
    "porntrex", "pornone", "hclips", "hdzog", "txxx", "upornia", "vjav", "voyeurhit",
    "motherless", "youjizz", "4tube", "porntube", "fux", "pornerbros", "thumbzilla",
    "chaturbate", "camsoda", "cam4", "bongacams", "stripchat", "myfreecams", "livejasmin",
    "onlyfans", "fansly", "manyvids", "clips4sale", "brazzers", "bangbros", "realitykings",
    "naughtyamerica", "nubiles", "nubilesporn", "vixen", "tushy", "blacked", "kink",
    "behindkink", "alphaporno", "hellporno", "lovehomeporn", "moviefap", "nonktube",
    "noodlemagazine", "peekvids", "playvids", "pornbox", "pornflip", "pornotube",
    "pornovoisines", "rule34video", "rule34", "slutload", "tube8", "xstream", "xxxymovies",
    "youjizz", "zenporn", "erome", "eroprofile", "erocast", "hentaistream", "hanime",
    "iwara", "murrtube", "theporndude", "faphouse", "xmoviesforyou", "porn300", "pornhd",
    "hqporner", "anyporn", "sxyprn", "daftsex", "redgifs", "scrolller", "fapello",
    "camwhores", "porndig", "pornoxo", "sextvx", "shameless", "drtvideo",
}
# كلمات في اسم الموقع: "sex" في أول الكلمة بس عشان مايرفضش مواقع زي sussex أو essex
_ADULT_HOST_WORDS = re.compile(r"(porn|xxx|hentai|nude|milf|camgirl|erotic|nsfw|^sex)", re.I)
_ADULT_TEXT_WORDS = re.compile(
    r"\b(porn\w*|xxx|nsfw|hentai|nude|nudes|naked|onlyfans|sex tape|sextape|erotic\w*|"
    r"stripper|striptease|camgirl|milf|blowjob|hardcore sex)\b"
    r"|(إباحي|اباحي|سكس|نيك|عاري|عارية|عاريات|بورن|سحاق|شرموط|مقاطع\s+ساخنة|افلام\s+ساخنة|للكبار\s+فقط)",
    re.I,
)
BLOCK_MSG = "⛔ الرابط ده مرفوض: البرنامج مش بينزّل محتوى إباحي أو غير لائق."


def is_blocked_url(url):
    """يرفض روابط المواقع الإباحية المعروفة أو اللي اسمها فيه كلمات صريحة."""
    m = re.match(r"^(?:[a-z][a-z0-9+.-]*://)?([^/?#:@]+@)?([^/?#:]+)", url.strip(), re.I)
    host = (m.group(2) if m else url).lower()
    parts = re.split(r"[.\-]", host)
    if any(p in BLOCKED_DOMAINS for p in parts):
        return True
    return any(_ADULT_HOST_WORDS.search(p) for p in parts)


def content_filter(info, *, incomplete=False):
    """يتنادى من yt-dlp لكل فيديو قبل تنزيله. يرجّع سبب الرفض أو None."""
    if (info.get("age_limit") or 0) >= 18:
        return "⛔ تم تخطي فيديو مصنف للكبار (+18)"
    for key in ("webpage_url", "original_url", "url"):
        u = info.get(key)
        if u and is_blocked_url(u):
            return "⛔ تم تخطي فيديو من موقع غير لائق"
    text = " ".join(str(info.get(k) or "") for k in ("title", "description", "tags", "categories"))
    if _ADULT_TEXT_WORDS.search(text):
        return "⛔ تم تخطي فيديو محتواه غير لائق: " + str(info.get("title", ""))[:60]
    return None


def build_options(out_dir, quality, playlist=True, subtitles=False,
                  progress_hook=None, logger=None):
    fmt, audio_only = QUALITIES[quality]
    ffmpeg = find_ffmpeg()
    if not ffmpeg and not audio_only:
        # بدون ffmpeg لا يمكن دمج الصوت مع الفيديو، فنختار ملفًا جاهزًا مدموجًا
        fmt = fmt.split("/")[-1]

    opts = {
        "format": fmt,
        "outtmpl": os.path.join(
            out_dir,
            "%(playlist_title&{}/|)s%(playlist_index&{:03d} - |)s%(title).150B [%(id)s].%(ext)s",
        ),
        "noplaylist": not playlist,
        "ignoreerrors": True,          # كمّل باقي القائمة لو فيديو فشل
        "continuedl": True,            # استكمال التنزيلات المتقطعة
        "retries": 10,
        "fragment_retries": 10,
        "windowsfilenames": True,
        "download_archive": os.path.join(out_dir, ".downloaded.txt"),  # تجنب التكرار
        "quiet": True,
        "no_warnings": True,
        "age_limit": 17,                 # تخطي المحتوى المصنف +18
        "match_filter": content_filter,  # فلتر المحتوى غير اللائق
        "noprogress": True,
    }
    if ffmpeg:
        opts["ffmpeg_location"] = ffmpeg
        if not audio_only:
            opts["merge_output_format"] = "mp4"
        else:
            opts["postprocessors"] = [{
                "key": "FFmpegExtractAudio",
                "preferredcodec": "mp3",
                "preferredquality": "192",
            }]
    if subtitles:
        opts.update({
            "writesubtitles": True,
            "writeautomaticsub": True,
            "subtitleslangs": ["ar", "en"],
        })
    if progress_hook:
        opts["progress_hooks"] = [progress_hook]
    if logger:
        opts["logger"] = logger
    return opts


def download(urls, out_dir, quality, playlist=True, subtitles=False,
             progress_hook=None, logger=None):
    allowed = [u for u in urls if not is_blocked_url(u)]
    if len(allowed) != len(urls):
        if logger:
            logger.error(BLOCK_MSG)
        else:
            print(BLOCK_MSG)
    if not allowed:
        return 1
    urls = allowed
    os.makedirs(out_dir, exist_ok=True)
    opts = build_options(out_dir, quality, playlist, subtitles, progress_hook, logger)
    with yt_dlp.YoutubeDL(opts) as ydl:
        return ydl.download(urls)


def read_urls(text):
    return [u.strip() for u in text.replace(",", "\n").split()
            if u.strip() and not u.strip().startswith("#")]


def open_folder(path):
    os.makedirs(path, exist_ok=True)
    if sys.platform.startswith("win"):
        os.startfile(path)  # noqa
    elif sys.platform == "darwin":
        subprocess.Popen(["open", path])
    else:
        subprocess.Popen(["xdg-open", path])


# ------------------------------------------------------------------ CLI
def run_cli(argv):
    p = argparse.ArgumentParser(description="تنزيل الفيديوهات من يوتيوب وأي موقع آخر")
    p.add_argument("urls", nargs="*", help="رابط أو أكثر")
    p.add_argument("-f", "--file", help="ملف نصي فيه رابط في كل سطر")
    p.add_argument("-o", "--output", default=DEFAULT_DIR, help="مجلد الحفظ")
    p.add_argument("-q", "--quality", default="أفضل جودة",
                   choices=list(QUALITIES), help="الجودة")
    p.add_argument("-a", "--audio", action="store_true", help="صوت فقط MP3")
    p.add_argument("--no-playlist", action="store_true", help="الفيديو فقط بدون القائمة")
    p.add_argument("-s", "--subs", action="store_true", help="تنزيل الترجمة")
    a = p.parse_args(argv)

    urls = list(a.urls)
    if a.file:
        with open(a.file, encoding="utf-8") as fh:
            urls += read_urls(fh.read())
    if not urls:
        p.error("اكتب رابطًا واحدًا على الأقل")
    if all(is_blocked_url(u) for u in urls):
        print(BLOCK_MSG)
        return 1

    def hook(d):
        if d["status"] == "downloading":
            pct = d.get("_percent_str", "").strip()
            spd = d.get("_speed_str", "").strip()
            eta = d.get("_eta_str", "").strip()
            print(f"\r  {pct}  {spd}  متبقي {eta}      ", end="", flush=True)
        elif d["status"] == "finished":
            print(f"\r  ✔ تم: {os.path.basename(d['filename'])}")

    quality = "صوت MP3" if a.audio else a.quality
    if not find_ffmpeg():
        print("⚠ ffmpeg غير موجود: الجودة قد تكون محدودة والصوت لن يتحول لـ MP3.")
    print(f"الحفظ في: {a.output}")
    code = download(urls, a.output, quality, not a.no_playlist, a.subs, hook)
    print("انتهى ✅" if code == 0 else "انتهى مع بعض الأخطاء ⚠")
    return code


# ------------------------------------------------------------------ GUI
# ألوان التصميم (ثيم داكن)
C = {
    "bg": "#0f1220",
    "card": "#181c2e",
    "card2": "#20253b",
    "border": "#2a3050",
    "text": "#eef0f8",
    "muted": "#8b91ad",
    "accent": "#ff3d5a",
    "accent_h": "#ff5c75",
    "ok": "#2ecc8f",
    "warn": "#ffb547",
    "err": "#ff6b6b",
}


def run_gui():
    import tkinter as tk
    from tkinter import ttk, filedialog, messagebox, font as tkfont

    root = tk.Tk()
    root.title(APP_NAME)
    root.configure(bg=C["bg"])
    try:
        if sys.platform.startswith("win"):
            root.iconbitmap(default=resource("assets/icon.ico"))
        else:
            root.iconphoto(True, tk.PhotoImage(file=resource("assets/icon-48.png")))
    except Exception:  # noqa
        pass

    families = set(tkfont.families())
    fam = next((f for f in ("Segoe UI", "Tahoma", "Noto Sans Arabic", "Noto Sans",
                            "DejaVu Sans") if f in families), "TkDefaultFont")
    F = lambda size, w="normal": (fam, size, w)  # noqa

    st = ttk.Style(root)
    st.theme_use("clam")
    st.configure("A.Horizontal.TProgressbar", troughcolor=C["card2"],
                 background=C["accent"], bordercolor=C["card2"],
                 lightcolor=C["accent"], darkcolor=C["accent"], thickness=12)

    msgs = queue.Queue()
    state = {"busy": False, "cancel": False, "done": 0, "failed": 0}

    # ---------- عناصر مساعدة ----------
    def card(parent, title=None):
        outer = tk.Frame(parent, bg=C["border"], padx=1, pady=1)
        inner = tk.Frame(outer, bg=C["card"], padx=16, pady=10)
        inner.pack(fill="both", expand=True)
        if title:
            tk.Label(inner, text=title, bg=C["card"], fg=C["text"],
                     font=F(12, "bold"), anchor="e").pack(fill="x", pady=(0, 4))
        return outer, inner

    def flat_btn(parent, text, cmd, bg=None, fg=None, hover=None, size=10, bold=False, padx=14, pady=6):
        bg = bg or C["card2"]
        hover = hover or C["border"]
        b = tk.Label(parent, text=text, bg=bg, fg=fg or C["text"], cursor="hand2",
                     font=F(size, "bold" if bold else "normal"), padx=padx, pady=pady)
        b._enabled = True
        b._bg, b._hover = bg, hover
        b.bind("<Enter>", lambda e: b._enabled and b.configure(bg=b._hover))
        b.bind("<Leave>", lambda e: b.configure(bg=b._bg))
        b.bind("<Button-1>", lambda e: b._enabled and cmd())

        def set_enabled(on):
            b._enabled = on
            b.configure(fg=(fg or C["text"]) if on else C["muted"], cursor="hand2" if on else "arrow")
        b.set_enabled = set_enabled
        return b

    # ---------- الهيدر ----------
    header = tk.Frame(root, bg=C["bg"], padx=24, pady=10)
    header.pack(fill="x")
    try:
        logo_img = tk.PhotoImage(file=resource("assets/icon-48.png"))
        logo = tk.Label(header, image=logo_img, bg=C["bg"])
        logo.image = logo_img
    except Exception:  # noqa
        logo = tk.Canvas(header, width=46, height=46, bg=C["bg"], highlightthickness=0)
        logo.create_oval(2, 2, 44, 44, fill=C["accent"], outline="")
        logo.create_polygon(18, 13, 18, 33, 34, 23, fill="white", outline="")
    logo.pack(side="right")
    htxt = tk.Frame(header, bg=C["bg"])
    htxt.pack(side="right", padx=12)
    tk.Label(htxt, text=APP_NAME, bg=C["bg"], fg=C["text"], font=F(18, "bold"), anchor="e").pack(fill="x")
    tk.Label(htxt, text="يوتيوب • فيسبوك • X • إنستجرام • تيك توك • وأكثر من 1000 موقع",
             bg=C["bg"], fg=C["muted"], font=F(10), anchor="e").pack(fill="x")

    ff_ok = find_ffmpeg() is not None
    badge = tk.Label(header, text=("✔ ffmpeg جاهز" if ff_ok else "⚠ ffmpeg غير موجود"),
                     bg=C["card2"], fg=C["ok"] if ff_ok else C["warn"], font=F(9), padx=10, pady=4)
    badge.pack(side="left")
    tk.Label(header, text="🛡 تم تأمين البرنامج", bg=C["card2"], fg=C["ok"], font=F(9),
             padx=10, pady=4).pack(side="left", padx=(0, 6))

    body = tk.Frame(root, bg=C["bg"], padx=24)
    body.pack(fill="both", expand=True)

    # ---------- بطاقة الروابط ----------
    o, links = card(body, "🔗  الروابط   —   رابط في كل سطر: فيديو، قائمة تشغيل، أو قناة")
    o.pack(fill="x")
    urls_box = tk.Text(links, height=3, wrap="none", bg=C["card2"], fg=C["text"],
                       insertbackground=C["text"], relief="flat", font=F(10),
                       highlightthickness=1, highlightbackground=C["border"],
                       highlightcolor=C["accent"], padx=10, pady=8)
    urls_box.pack(fill="x")

    lrow = tk.Frame(links, bg=C["card"])
    lrow.pack(fill="x", pady=(8, 0))

    def paste():
        try:
            txt = root.clipboard_get().strip()
            if txt:
                cur = urls_box.get("1.0", "end").strip()
                urls_box.insert("end", ("\n" if cur else "") + txt)
        except tk.TclError:
            pass

    flat_btn(lrow, "📋  لصق", paste).pack(side="right")
    flat_btn(lrow, "🗑  مسح", lambda: urls_box.delete("1.0", "end")).pack(side="right", padx=6)
    count_lbl = tk.Label(lrow, text="0 رابط", bg=C["card"], fg=C["muted"], font=F(9))
    count_lbl.pack(side="left")

    def update_count(*_):
        count_lbl.configure(text=f"{len(read_urls(urls_box.get('1.0', 'end')))} رابط")
        urls_box.edit_modified(False)
    urls_box.bind("<<Modified>>", update_count)

    tk.Frame(body, bg=C["bg"], height=8).pack()

    # ---------- بطاقة الإعدادات ----------
    o, opts = card(body, "⚙  الإعدادات")
    o.pack(fill="x")

    chips = tk.Frame(opts, bg=C["card"])
    chips.pack(fill="x", pady=(0, 8))
    tk.Label(chips, text="الجودة:", bg=C["card"], fg=C["muted"], font=F(10)).pack(side="right", padx=(0, 10))
    quality = tk.StringVar(value="أفضل جودة")
    chip_widgets = {}

    def paint_chips():
        for name, w in chip_widgets.items():
            sel = quality.get() == name
            w._bg = C["accent"] if sel else C["card2"]
            w._hover = C["accent_h"] if sel else C["border"]
            w.configure(bg=w._bg, fg="white" if sel else C["text"])

    for name in QUALITIES:
        def pick(n=name):
            quality.set(n)
            paint_chips()
        w = flat_btn(chips, ("🎵 " if QUALITIES[name][1] else "") + name, pick, padx=12, pady=5)
        w.pack(side="right", padx=(0, 6))
        chip_widgets[name] = w
    paint_chips()

    toggles = tk.Frame(opts, bg=C["card"])
    toggles.pack(fill="x", pady=(0, 8))
    playlist = tk.BooleanVar(value=True)
    subs = tk.BooleanVar(value=False)

    def toggle(parent, text, var):
        lbl = tk.Label(parent, bg=C["card"], font=F(10), cursor="hand2", fg=C["text"])

        def paint():
            lbl.configure(text=("☑  " if var.get() else "☐  ") + text,
                          fg=C["text"] if var.get() else C["muted"])

        def flip(_=None):
            var.set(not var.get())
            paint()
        lbl.bind("<Button-1>", flip)
        paint()
        return lbl

    toggle(toggles, "نزّل قائمة التشغيل كاملة", playlist).pack(side="right")
    toggle(toggles, "تنزيل الترجمة (عربي / إنجليزي)", subs).pack(side="right", padx=24)

    frow = tk.Frame(opts, bg=C["card"])
    frow.pack(fill="x")
    tk.Label(frow, text="الحفظ في:", bg=C["card"], fg=C["muted"], font=F(10)).pack(side="right", padx=(0, 10))
    out_dir = tk.StringVar(value=DEFAULT_DIR)
    tk.Entry(frow, textvariable=out_dir, bg=C["card2"], fg=C["text"], relief="flat",
             insertbackground=C["text"], font=F(10), highlightthickness=1,
             highlightbackground=C["border"], highlightcolor=C["accent"]
             ).pack(side="right", fill="x", expand=True, ipady=6)

    def choose():
        d = filedialog.askdirectory(initialdir=out_dir.get())
        if d:
            out_dir.set(d)

    flat_btn(frow, "📁  اختيار", choose).pack(side="left", padx=(6, 0))
    flat_btn(frow, "↗  فتح", lambda: open_folder(out_dir.get())).pack(side="left", padx=(6, 0))

    tk.Frame(body, bg=C["bg"], height=8).pack()

    # ---------- زر التنزيل ----------
    actions = tk.Frame(body, bg=C["bg"])
    actions.pack(fill="x")
    dl_btn = flat_btn(actions, "⬇   تنزيل", lambda: start(), bg=C["accent"], fg="white",
                      hover=C["accent_h"], size=14, bold=True, pady=9)
    dl_btn.pack(side="right", fill="x", expand=True)
    cancel_btn = flat_btn(actions, "■  إيقاف", lambda: cancel(), size=12, pady=9, padx=20)
    cancel_btn.pack(side="left", padx=(0, 8))
    cancel_btn.set_enabled(False)

    tk.Frame(body, bg=C["bg"], height=8).pack()

    # ---------- بطاقة التقدم ----------
    o, prog = card(body)
    o.pack(fill="both", expand=True, pady=(0, 14))
    top = tk.Frame(prog, bg=C["card"])
    top.pack(fill="x")
    pct_lbl = tk.Label(top, text="0%", bg=C["card"], fg=C["text"], font=F(20, "bold"))
    pct_lbl.pack(side="left")
    info = tk.Frame(top, bg=C["card"])
    info.pack(side="right", fill="x", expand=True)
    title_lbl = tk.Label(info, text="جاهز للتنزيل", bg=C["card"], fg=C["text"],
                         font=F(11, "bold"), anchor="e")
    title_lbl.pack(fill="x")
    stats_lbl = tk.Label(info, text="الصق رابطًا واضغط تنزيل", bg=C["card"], fg=C["muted"],
                         font=F(9), anchor="e")
    stats_lbl.pack(fill="x")

    bar = ttk.Progressbar(prog, maximum=100, style="A.Horizontal.TProgressbar")
    bar.pack(fill="x", pady=10)

    logf = tk.Frame(prog, bg=C["card"])
    logf.pack(fill="both", expand=True)
    log = tk.Text(logf, height=4, state="disabled", bg=C["card2"], fg=C["text"], relief="flat",
                  font=F(9), padx=10, pady=8, highlightthickness=0, wrap="word")
    log.pack(side="right", fill="both", expand=True)
    for tag, col in (("ok", C["ok"]), ("warn", C["warn"]), ("err", C["err"]), ("muted", C["muted"])):
        log.tag_configure(tag, foreground=col)
    log.tag_configure("r", justify="right")

    def write_log(line, tag="muted"):
        log.configure(state="normal")
        log.insert("end", line + "\n", (tag, "r"))
        log.see("end")
        log.configure(state="disabled")

    if not ff_ok:
        write_log("⚠ ffmpeg غير موجود: ضع ffmpeg.exe بجوار البرنامج للحصول على أعلى جودة وتحويل MP3.", "warn")

    # ---------- منطق التنزيل ----------
    class Logger:
        def debug(self, m):
            if "⛔" in m:
                msgs.put(("log", m[m.index("⛔"):], "warn"))
            elif "age restricted" in m:
                msgs.put(("log", "⛔ تم تخطي فيديو مصنف للكبار (+18)", "warn"))

        def info(self, m):
            self.debug(m)

        def warning(self, m):
            msgs.put(("log", "⚠ " + m, "warn"))

        def error(self, m):
            msgs.put(("log", "✖ " + m.replace("ERROR: ", ""), "err"))

    def hook(d):
        if state["cancel"]:
            raise DownloadCancelled("أوقفه المستخدم")
        info_d = d.get("info_dict") or {}
        name = info_d.get("title") or os.path.basename(d.get("filename", ""))
        idx, n = info_d.get("playlist_index"), info_d.get("n_entries")
        pos = f"  ({idx} من {n})" if idx and n else ""
        if d["status"] == "downloading":
            total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
            pct = d.get("downloaded_bytes", 0) * 100 / total if total else 0
            size = f"{total / 1048576:.1f} MB" if total else ""
            stats = "   •   ".join(x for x in (
                size, d.get("_speed_str", "").strip(),
                ("متبقي " + d.get("_eta_str", "").strip()) if d.get("eta") else "") if x)
            msgs.put(("progress", pct, name + pos, stats))
        elif d["status"] == "finished":
            msgs.put(("file", os.path.basename(d["filename"])))

    def worker(urls, q, pl, sbt, od):
        try:
            code = download(urls, od, q, pl, sbt, hook, Logger())
            msgs.put(("done", code))
        except DownloadCancelled:
            msgs.put(("done", "cancel"))
        except Exception as e:  # noqa
            msgs.put(("log", f"✖ خطأ: {e}", "err"))
            msgs.put(("done", 1))

    def set_busy(on):
        state["busy"] = on
        dl_btn.set_enabled(not on)
        dl_btn.configure(text="⏳   جاري التنزيل..." if on else "⬇   تنزيل")
        cancel_btn.set_enabled(on)

    def start():
        if state["busy"]:
            return
        urls = read_urls(urls_box.get("1.0", "end"))
        if not urls:
            messagebox.showwarning(APP_NAME, "اكتب أو الصق رابطًا واحدًا على الأقل")
            return
        blocked = [u for u in urls if is_blocked_url(u)]
        if blocked:
            messagebox.showerror(APP_NAME, BLOCK_MSG + "\n\n" + "\n".join(blocked[:5]))
            write_log(BLOCK_MSG, "err")
            urls = [u for u in urls if u not in blocked]
            if not urls:
                return
        state.update(cancel=False, done=0)
        set_busy(True)
        bar["value"] = 0
        pct_lbl.configure(text="0%")
        title_lbl.configure(text="جاري جلب معلومات الفيديو...")
        stats_lbl.configure(text="")
        write_log(f"▶ بدء تنزيل {len(urls)} رابط — الجودة: {quality.get()}", "muted")
        threading.Thread(target=worker, daemon=True,
                         args=(urls, quality.get(), playlist.get(), subs.get(), out_dir.get())).start()

    def cancel():
        if state["busy"]:
            state["cancel"] = True
            title_lbl.configure(text="جاري الإيقاف...")

    def poll():
        try:
            while True:
                m = msgs.get_nowait()
                kind = m[0]
                if kind == "progress":
                    bar["value"] = m[1]
                    pct_lbl.configure(text=f"{m[1]:.0f}%")
                    title_lbl.configure(text=m[2][:70])
                    stats_lbl.configure(text=m[3])
                elif kind == "file":
                    state["done"] += 1
                    write_log("✔ " + m[1], "ok")
                elif kind == "log":
                    write_log(m[1], m[2])
                elif kind == "done":
                    set_busy(False)
                    if m[1] == "cancel":
                        title_lbl.configure(text="تم الإيقاف")
                        write_log("■ تم إيقاف التنزيل", "warn")
                    elif m[1] == 0:
                        bar["value"] = 100
                        pct_lbl.configure(text="100%")
                        title_lbl.configure(text="✅ اكتمل التنزيل")
                        write_log("✅ اكتمل — الملفات في: " + out_dir.get(), "ok")
                    else:
                        title_lbl.configure(text="انتهى مع بعض الأخطاء ⚠")
                        write_log("انتهى مع بعض الأخطاء — راجع الرسائل بالأعلى", "warn")
                    stats_lbl.configure(text=f"ملفات تمت: {state['done']}")
        except queue.Empty:
            pass
        root.after(120, poll)

    # حجم النافذة حسب المحتوى والشاشة
    root.update_idletasks()
    h = min(root.winfo_reqheight(), root.winfo_screenheight() - 80)
    root.geometry(f"820x{h}")
    root.minsize(700, min(h, 600))

    root.bind("<Control-Return>", lambda e: start())
    poll()
    root.mainloop()


if __name__ == "__main__":
    if len(sys.argv) > 1:
        sys.exit(run_cli(sys.argv[1:]))
    try:
        run_gui()
    except ImportError:
        print("الواجهة الرسومية تحتاج tkinter. استخدم سطر الأوامر:  python video_downloader.py -h")
