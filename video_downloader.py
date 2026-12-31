#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
مبروك لتنزيل الفيديوهات وتحويل الصور بي دي إف - Video Downloader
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

# نسخة «تحويل الصور PDF بس» (اللي بتترفع على متجر مايكروسوفت) بتشتغل من غير yt-dlp.
PDF_ONLY = os.environ.get("MABROUK_PDF_ONLY") == "1"

try:
    import yt_dlp
    from yt_dlp.utils import DownloadCancelled
except ImportError:
    if not PDF_ONLY:
        print("مكتبة yt-dlp غير مثبتة. ثبتها بالأمر:\n    pip install -U yt-dlp")
        sys.exit(1)
    yt_dlp = None

    class DownloadCancelled(Exception):
        pass

APP_NAME = ("مبروك لتحويل الصور بي دي إف" if PDF_ONLY
            else "مبروك لتنزيل الفيديوهات وتحويل الصور بي دي إف")
DEFAULT_DIR = os.path.join(os.path.expanduser("~"), "Downloads", "مبروك")

try:  # رقم النسخة بيتكتب وقت البناء على جيت هاب
    from _version import VERSION
except Exception:  # noqa
    VERSION = "0.0.0"
UPDATE_API = "https://api.github.com/repos/mmm8397911-pixel/video-downloader/releases/latest"
# بديل لو جيت هاب رفض (حد الـ 60 مرة في الساعة على نفس النت): رقم آخر نسخة من موقعنا
UPDATE_SITE = "https://mmm8397911-pixel.github.io/video-downloader/versions.json"
UPDATE_EXE = "https://github.com/mmm8397911-pixel/video-downloader/releases/download/{tag}/Mabrouk-Setup.exe"


# ------------------------------------------------------------------ التحديث التلقائي
def _ver_tuple(v):
    return tuple(int(x) for x in re.findall(r"\d+", v)[:3]) or (0,)


def check_and_download_update(on_progress, on_ready):
    """بيشوف لو فيه نسخة أحدث على جيت هاب، وينزّلها في الخلفية من غير ما يعطّل حد."""
    if PDF_ONLY or VERSION == "0.0.0" or not sys.platform.startswith("win"):
        return
    import json
    import tempfile
    import urllib.request

    def work():
        try:
            try:
                req = urllib.request.Request(UPDATE_API, headers={"User-Agent": "Mabrouk-Updater",
                                                                  "Accept": "application/vnd.github+json"})
                rel = json.loads(urllib.request.urlopen(req, timeout=15).read().decode("utf-8"))
                new = rel.get("tag_name", "")
                asset = next((a for a in rel.get("assets", []) if a.get("name") == "Mabrouk-Setup.exe"), None)
                if not asset:
                    return
                url, size = asset["browser_download_url"], int(asset.get("size") or 0)
            except Exception:  # noqa — جيت هاب رفض: ناخد الرقم من موقعنا
                req = urllib.request.Request(UPDATE_SITE, headers={"User-Agent": "Mabrouk-Updater", "Cache-Control": "no-cache"})
                ver = json.loads(urllib.request.urlopen(req, timeout=15).read().decode("utf-8")).get("windows", "")
                if not ver:
                    return
                new = "v" + ver
                url, size = UPDATE_EXE.format(tag=new), 0
            if _ver_tuple(new) <= _ver_tuple(VERSION):
                return
            dest = os.path.join(tempfile.gettempdir(), f"Mabrouk-Update-{new}.exe")
            if not (os.path.exists(dest) and os.path.getsize(dest) == size):
                part = dest + ".part"
                with urllib.request.urlopen(urllib.request.Request(
                        url, headers={"User-Agent": "Mabrouk-Updater"}), timeout=60) as r, \
                        open(part, "wb") as f:
                    size = size or int(r.headers.get("Content-Length") or 0)
                    got = 0
                    while True:
                        chunk = r.read(256 * 1024)
                        if not chunk:
                            break
                        f.write(chunk)
                        got += len(chunk)
                        if size:
                            on_progress(new.lstrip("v"), got * 100 // size)
                if size and os.path.getsize(part) != size:
                    os.remove(part)
                    return
                os.replace(part, dest)
            on_ready(new.lstrip("v"), dest)
        except Exception:  # noqa — مفيش نت أو حاجة: نحاول المرة الجاية
            pass

    threading.Thread(target=work, daemon=True).start()


def run_installer(path, relaunch):
    """بيشغّل التحديث في الخلفية من غير أي شاشات."""
    args = [path, "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/SP-"]
    if relaunch:
        args.append("/RELAUNCH=1")
    subprocess.Popen(args, close_fds=True,
                     creationflags=0x00000008 | 0x00000200)  # DETACHED_PROCESS | NEW_PROCESS_GROUP

# خيارات الجودة: الاسم المعروض -> (صيغة yt-dlp، صوت فقط؟)
QUALITIES = {
    "أفضل جودة": ("bv*+ba/b", False),
    "1080p": ("bv*+ba/b", False),
    "720p": ("bv*+ba/b", False),
    "480p": ("bv*+ba/b", False),
    "360p": ("bv*+ba/b", False),
    "صوت MP3": ("ba/b", True),
}
DEFAULT_QUALITY = "720p"                          # اللي البرنامج بيبدأ عليه
QUALITY_NOTES = {"أفضل جودة": "تقيل في التنزيل"}  # كلام جنب الاختيار على الشاشة


def app_dir():
    """مجلد البرنامج (يعمل أيضًا داخل ملف exe)."""
    if getattr(sys, "frozen", False):
        return os.path.dirname(sys.executable)
    return os.path.dirname(os.path.abspath(__file__))


def resource(rel):
    """مسار ملف مرفق مع البرنامج (يعمل داخل exe أيضًا)."""
    base = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
    return os.path.join(base, rel)


# ------------------------------------------------------------------ عدّاد الاستخدام
# البرنامج بيبعت إشارة صغيرة لما حد يفتحه أو ينزّل فيديو أو يعمل PDF، عشان نعرف عدد مرات الاستخدام.
# مفيش أي اسم أو رابط أو صورة أو فيديو بيتبعت: بس رقم مجهول للجهاز، ونوع الاستخدام.
USAGE_URL = ""


def _device_id():
    base = os.environ.get("APPDATA") or os.path.expanduser("~")
    folder = os.path.join(base, "Mabrouk")
    path = os.path.join(folder, "device_id")
    try:
        with open(path, encoding="utf-8") as f:
            v = f.read().strip()
            if v:
                return v
    except OSError:
        pass
    import uuid
    v = uuid.uuid4().hex
    try:
        os.makedirs(folder, exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            f.write(v)
    except OSError:
        pass
    return v


def _quality_file():
    base = os.environ.get("APPDATA") or os.path.expanduser("~")
    return os.path.join(base, "Mabrouk", "quality.txt")


def load_quality():
    """آخر جودة اختارها المستخدم؛ لو مفيش أو الملف بايظ بيبدأ على الافتراضي."""
    try:
        with open(_quality_file(), encoding="utf-8") as f:
            v = f.read().strip()
    except (OSError, ValueError):
        return DEFAULT_QUALITY
    return v if v in QUALITIES else DEFAULT_QUALITY


def save_quality(name):
    try:
        os.makedirs(os.path.dirname(_quality_file()), exist_ok=True)
        with open(_quality_file(), "w", encoding="utf-8") as f:
            f.write(name)
    except OSError:
        pass                      # مش مهم: الاختيار شغال للمرة دي


def report_usage(kind):
    """يبعت إشارة الاستخدام في الخلفية؛ لو النت مش شغال بيتجاهلها."""
    if not USAGE_URL:
        return

    def send():
        try:
            import json
            import urllib.request
            body = json.dumps({"device": _device_id(), "kind": kind, "where": "windows"}).encode()
            req = urllib.request.Request(USAGE_URL, data=body,
                                         headers={"Content-Type": "text/plain"})
            urllib.request.urlopen(req, timeout=10).read()
        except Exception:  # noqa
            pass
    threading.Thread(target=send, daemon=True).start()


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
BLOCK_MSG = "⛔ الرابط ده مرفوض: البرنامج مش بينزّل محتوى غير لائق."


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
    if quality[:-1].isdigit():
        # المقاس بيتحسب على الضلع الصغير (عشان فيديوهات الطول)، وH.264 لأن كل الأجهزة بتشغّله بسهولة
        opts["format_sort"] = [f"res:{quality[:-1]}", "vcodec:h264", "acodec:m4a"]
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


def open_file(path):
    """بيفتح الملف بالبرنامج الافتراضي (زي أدوبي أو إيدج للـ PDF)."""
    try:
        if sys.platform.startswith("win"):
            os.startfile(path)  # noqa
        elif sys.platform == "darwin":
            subprocess.Popen(["open", path])
        else:
            subprocess.Popen(["xdg-open", path])
        return True
    except Exception:  # noqa
        return False


def send_whatsapp(path):
    """بينسخ الملف (زي كوبي) ويفتح واتساب؛ في المحادثة تدوس Ctrl+V والملف يتلزق.
    بيرجّع True لو الملف اتنسخ."""
    copied = False
    if sys.platform.startswith("win"):
        try:
            lit = path.replace("'", "''")
            subprocess.run(["powershell", "-NoProfile", "-Command", f"Set-Clipboard -LiteralPath '{lit}'"],
                           creationflags=0x08000000, timeout=15, check=True)
            copied = True
        except Exception:  # noqa
            pass
        try:
            os.startfile("whatsapp:")  # noqa  — برنامج واتساب على الكمبيوتر
            return copied
        except Exception:  # noqa
            pass
    import webbrowser
    webbrowser.open("https://web.whatsapp.com/")
    return copied


# ------------------------------------------------------------------ تحويل الصور إلى PDF
PAGE_SIZES = {"A4": (595.28, 841.89), "Letter": (612, 792)}        # بالـ point
PDF_QUALITY = {"عالية جدًا": (300, 95), "عالية": (200, 90), "حجم صغير": (150, 75)}  # (dpi, jpeg)
PDF_MARGINS = {"بدون": 0, "صغيرة": 20, "كبيرة": 40}
IMAGE_TYPES = (".jpg", ".jpeg", ".png", ".webp", ".bmp", ".gif", ".tif", ".tiff", ".heic", ".heif")


def _open_image(path):
    from PIL import Image, ImageOps
    try:  # صور آيفون HEIC لو المكتبة موجودة
        import pillow_heif  # noqa
        pillow_heif.register_heif_opener()
    except Exception:  # noqa
        pass
    im = Image.open(path)
    im = ImageOps.exif_transpose(im)
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        bg = Image.new("RGB", im.size, "white")
        bg.paste(im, mask=im.split()[-1])
        return bg
    return im.convert("RGB")


def detect_page(im):
    """زي السكانر: بيدوّر على الورقة (أكبر جزء فاتح) ويرجّع أركانها الأربعة
    [فوق-يمين الصورة...] بالترتيب: فوق شمال، فوق يمين، تحت يمين، تحت شمال. أو None."""
    from PIL import ImageFilter
    from collections import deque
    S = 300
    k = min(1.0, S / max(im.size))
    w, h = max(8, round(im.width * k)), max(8, round(im.height * k))
    g = im.convert("L").resize((w, h)).filter(ImageFilter.GaussianBlur(2))
    hist, n = g.histogram(), w * h
    total = sum(i * hist[i] for i in range(256))
    sum_b = w_b = 0
    best, t = 0, 128
    for i in range(256):
        w_b += hist[i]
        if not w_b:
            continue
        w_f = n - w_b
        if not w_f:
            break
        sum_b += i * hist[i]
        m_b, m_f = sum_b / w_b, (total - sum_b) / w_f
        v = w_b * w_f * (m_b - m_f) ** 2
        if v > best:
            best, t = v, i
    px = list(g.getdata())
    lab = [0] * n
    cur = best_lab = best_cnt = 0
    for i in range(n):
        if px[i] <= t or lab[i]:
            continue
        cur += 1
        lab[i] = cur
        dq, cnt = deque([i]), 0
        while dq:
            q = dq.pop()
            cnt += 1
            qx = q % w
            for nb, ok in ((q - 1, qx > 0), (q + 1, qx < w - 1), (q - w, q >= w), (q + w, q < n - w)):
                if ok and not lab[nb] and px[nb] > t:
                    lab[nb] = cur
                    dq.append(nb)
        if cnt > best_cnt:
            best_cnt, best_lab = cnt, cur
    if best_cnt < n * 0.12 or best_cnt > n * 0.97:
        return None
    tl = tr = br = bl = None
    for i in range(n):
        if lab[i] != best_lab:
            continue
        x, y = i % w, i // w
        a, b = x + y, x - y
        if tl is None or a < tl[2]:
            tl = (x, y, a)
        if br is None or a > br[2]:
            br = (x, y, a)
        if tr is None or b > tr[2]:
            tr = (x, y, b)
        if bl is None or b < bl[2]:
            bl = (x, y, b)
    cx = (tl[0] + tr[0] + br[0] + bl[0]) / 4
    cy = (tl[1] + tr[1] + br[1] + bl[1]) / 4
    quad = [((p[0] + (cx - p[0]) * 0.012 + 0.5) / k, (p[1] + (cy - p[1]) * 0.012 + 0.5) / k)
            for p in (tl, tr, br, bl)]
    area = abs(sum(quad[i][0] * quad[(i + 1) % 4][1] - quad[(i + 1) % 4][0] * quad[i][1] for i in range(4))) / 2
    full = im.width * im.height
    if area < full * 0.12 or area > full * 0.93:
        return None
    # لو 3 أركان أو أكتر لازقين في أركان الصورة، يبقى الصورة متقصوصة أصلًا (زي كارنيه أو رخصة)
    corners = [(0, 0), (im.width, 0), (im.width, im.height), (0, im.height)]
    near = sum(abs(q[0] - c[0]) < im.width * 0.05 and abs(q[1] - c[1]) < im.height * 0.05
               for q, c in zip(quad, corners))
    if near >= 3:
        return None
    return quad


def warp_quad(im, q):
    """بيقص المساحة اللي جوه الأربع نقط (فوق يمين/شمال وتحت) ويعدّلها لمستطيل."""
    from PIL import Image
    d = lambda a, b: ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5  # noqa
    W = round(max(d(q[0], q[1]), d(q[3], q[2])))
    H = round(max(d(q[0], q[3]), d(q[1], q[2])))
    tl, tr, br, bl = q
    return im.transform((W, H), Image.QUAD, data=(*tl, *bl, *br, *tr), resample=Image.BICUBIC)


def crop_page(im):
    """بيقص الورقة ويعدّلها لو الصورة متصوّرة بزاوية."""
    q = detect_page(im)
    return warp_quad(im, q) if q else im


def apply_crop(im, quad, mode):
    """quad: نقط قص يدوي (كنسبة من عرض وطول الصورة) أو None.
    لو مفيش قص يدوي بيمشي على اختيار «قص زي السكانر»."""
    if quad:
        return warp_quad(im, [(x * im.width, y * im.height) for x, y in quad])
    return crop_page(im) if mode == "تلقائي" else im


def remove_shadow(im):
    """بيشيل الضل والإضاءة المش متساوية: بيقسم كل حتة على لون الورق حواليها."""
    from PIL import Image, ImageFilter, ImageMath
    sw, sh = max(4, im.width // 28), max(4, im.height // 28)
    bands = []
    for band in im.split():
        bg = band.resize((sw, sh), Image.BOX).filter(ImageFilter.MaxFilter(3))
        bg = bg.resize(im.size, Image.BICUBIC).filter(ImageFilter.GaussianBlur(max(2, min(im.size) // 60)))
        bands.append(ImageMath.lambda_eval(
            lambda a: a["convert"](a["min"](a["x"] * 255 / (a["b"] + 1), 255), "L"), x=band, b=bg))
    return Image.merge("RGB", bands)


def enhance_for_print(im, mode):
    """يبيّض الورق ويغمّق الكتابة عشان الصورة تطلع زي ورقة متصوّرة سكانر.
    mode: "بدون" / "ورق ملوّن" / "أبيض وأسود"."""
    if mode == "بدون":
        return im
    try:
        im = remove_shadow(im)
    except Exception:  # noqa
        pass

    def lut_for(hist):
        total = sum(hist)
        acc, lo = 0, 0
        for k in range(256):
            acc += hist[k]
            if acc > total * 0.02:
                lo = k
                break
        acc, hi = 0, 255
        for k in range(255, -1, -1):
            acc += hist[k]
            if acc > total * 0.35:
                hi = k
                break
        if hi - lo < 40:
            lo = max(0, hi - 40)
        out = []
        for k in range(256):
            v = min(1.0, max(0.0, (k - lo) / (hi - lo)))
            v = v ** 1.35
            out.append(255 if v > 0.9 else round(v * 255))
        return out

    if mode == "أبيض وأسود":
        g = im.convert("L")
        return g.point(lut_for(g.histogram())).convert("RGB")
    h = im.histogram()
    return im.point(lut_for(h[0:256]) + lut_for(h[256:512]) + lut_for(h[512:768]))


def images_to_pdf(items, out_path, size="A4", orient="تلقائي", margin="صغيرة",
                  enhance="ورق ملوّن", quality="عالية جدًا", progress=None, crop="تلقائي"):
    """items: [(مسار الصورة، درجة اللف)]. بيكتب ملف PDF صفحة لكل صورة."""
    from PIL import Image
    dpi, jpeg_q = PDF_QUALITY[quality]
    m_pt = PDF_MARGINS[margin]
    px = lambda pt: max(1, round(pt * dpi / 72))  # noqa

    def page(i):
        path, rot = items[i][0], items[i][1]
        quad = items[i][2] if len(items[i]) > 2 else None
        im = apply_crop(_open_image(path), quad, crop)
        if rot:
            im = im.rotate(-rot, expand=True)
        if size == "بحجم الصورة":
            m = px(m_pt)
            if m:
                canvas = Image.new("RGB", (im.width + 2 * m, im.height + 2 * m), "white")
                canvas.paste(enhance_for_print(im, enhance), (m, m))
            else:
                canvas = enhance_for_print(im, enhance)
        else:
            pw, ph = PAGE_SIZES[size]
            land = orient == "عرضي" or (orient == "تلقائي" and im.width > im.height)
            if land:
                pw, ph = ph, pw
            W, H, m = px(pw), px(ph), px(m_pt)
            k = min((W - 2 * m) / im.width, (H - 2 * m) / im.height)
            nw, nh = max(1, round(im.width * k)), max(1, round(im.height * k))
            if (nw, nh) != im.size:
                im = im.resize((nw, nh), Image.LANCZOS)
            im = enhance_for_print(im, enhance)
            canvas = Image.new("RGB", (W, H), "white")
            canvas.paste(im, ((W - nw) // 2, (H - nh) // 2))
        if progress:
            progress(i + 1, len(items))
        return canvas

    if size == "بطاقة شخصية":
        # كل صورتين (وش وضهر) على ورقة A4 طولي، بالمقاس الحقيقي للبطاقة 85.6 × 54 مم
        mm = lambda v: round(v / 25.4 * 300)  # noqa
        W, H, cw, ch, gap = mm(210), mm(297), mm(85.6), mm(54), mm(15)

        def card(i):
            path, rot = items[i][0], items[i][1]
            quad = items[i][2] if len(items[i]) > 2 else None
            im = apply_crop(_open_image(path), quad, crop)
            if rot:
                im = im.rotate(-rot, expand=True)
            if im.height > im.width:
                im = im.rotate(90, expand=True)
            im = enhance_for_print(im.resize((cw, ch), Image.LANCZOS), enhance)
            if progress:
                progress(i + 1, len(items))
            return im

        def sheet(j):
            from PIL import ImageDraw
            canvas = Image.new("RGB", (W, H), "white")
            d = ImageDraw.Draw(canvas)
            y = mm(30)
            for i in range(j, min(j + 2, len(items))):
                x = (W - cw) // 2
                canvas.paste(card(i), (x, y))
                d.rectangle((x - 1, y - 1, x + cw, y + ch), outline=(200, 200, 200), width=2)
                y += ch + gap
            return canvas

        first = sheet(0)
        rest = (sheet(j) for j in range(2, len(items), 2))
        first.save(out_path, "PDF", save_all=True, append_images=rest, resolution=300.0, quality=95,
                   title=os.path.splitext(os.path.basename(out_path))[0])
        return out_path

    first = page(0)
    rest = (page(i) for i in range(1, len(items)))
    first.save(out_path, "PDF", save_all=True, append_images=rest,
               resolution=dpi, quality=jpeg_q, title=os.path.splitext(os.path.basename(out_path))[0])
    return out_path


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
    "bg": "#f4f7fc",       # خلفية فاتحة (هوية مبروك)
    "card": "#ffffff",
    "card2": "#eef2f8",
    "border": "#e1e6ef",
    "text": "#22324f",
    "muted": "#6b7a95",
    "accent": "#1f3b73",   # كحلي مبروك
    "accent_h": "#2a4a8c",
    "sky": "#e6b422",      # دهبي مبروك (زرار التحديث)
    "sky_h": "#c99a12",
    "dl": "#06b025",       # أخضر التنزيل
    "dl_h": "#05961f",
    "wa": "#25d366",       # أخضر واتساب
    "wa_h": "#1ebe5b",
    "ghost": "#eceff5",
    "ghost_h": "#e0e5ee",
    "gold": "#1f3b73",     # عناوين كحلي
    "ok": "#16794a",
    "warn": "#c77d12",
    "err": "#c0392b",
}


def run_gui():
    import tkinter as tk
    from tkinter import ttk, filedialog, messagebox, font as tkfont

    root = tk.Tk()
    report_usage("open")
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
    # شريط التحميل بلون التحميل الطبيعي (أخضر) زي ويندوز
    GREEN = "#06B025"
    st.configure("A.Horizontal.TProgressbar", troughcolor="#E6E6E6",
                 background=GREEN, bordercolor="#E6E6E6",
                 lightcolor=GREEN, darkcolor=GREEN, thickness=12)

    msgs = queue.Queue()
    state = {"busy": False, "cancel": False, "done": 0, "failed": 0}

    # ---------- عناصر مساعدة ----------
    def card(parent, title=None):
        outer = tk.Frame(parent, bg=C["border"], padx=1, pady=1)
        inner = tk.Frame(outer, bg=C["card"], padx=16, pady=10)
        inner.pack(fill="both", expand=True)
        if title:
            tk.Label(inner, text=title, bg=C["card"], fg=C["gold"],
                     font=F(12, "bold"), anchor="e").pack(fill="x", pady=(0, 4))
        return outer, inner

    def flat_btn(parent, text, cmd, bg=None, fg=None, hover=None, size=10, bold=False, padx=14, pady=6,
                 kind=None, image=None):
        # kind: "primary" (بنفسجي مليان) • "wa" (أخضر واتساب) • "ghost" (رمادي هادي) • None (أبيض بإطار)
        if kind is None and bg == C["accent"]:
            kind = "primary"
        if kind == "primary":
            on_bg, on_fg, hov, off_bg, off_fg = C["accent"], "white", C["accent_h"], "#c9d2e3", "white"
        elif kind == "sky":
            on_bg, on_fg, hov, off_bg, off_fg = C["sky"], C["accent"], C["sky_h"], "#f3e2a6", "white"
        elif kind == "dl":
            on_bg, on_fg, hov, off_bg, off_fg = C["dl"], "white", C["dl_h"], "#b9e6c3", "white"
        elif kind == "wa":
            on_bg, on_fg, hov, off_bg, off_fg = C["wa"], "white", C["wa_h"], "#cfe9da", "white"
        elif kind == "ghost":
            on_bg, on_fg, hov, off_bg, off_fg = C["ghost"], C["text"], C["ghost_h"], C["ghost"], "#b8c2d6"
        else:
            on_bg, on_fg, hov, off_bg, off_fg = "#ffffff", C["accent"], C["card2"], "#ffffff", "#b8c2d6"
        filled = kind is not None
        b = tk.Label(parent, text=text, bg=on_bg, fg=on_fg, cursor="hand2",
                     font=F(size, "bold" if (bold or kind in ("primary", "wa", "dl", "sky")) else "normal"), padx=padx, pady=pady,
                     highlightthickness=0 if filled else 1, highlightbackground=C["border"])
        if image is not None:
            b.configure(image=image, compound="right")
            b.image = image
        b._enabled = True
        b._bg, b._hover = on_bg, hov
        b.bind("<Enter>", lambda e: b._enabled and b.configure(bg=b._hover))
        b.bind("<Leave>", lambda e: b.configure(bg=b._bg))
        b.bind("<Button-1>", lambda e: b._enabled and cmd())

        def set_enabled(on):
            b._enabled = on
            b._bg = on_bg if on else off_bg
            b.configure(bg=b._bg, fg=on_fg if on else off_fg, cursor="hand2" if on else "arrow")
        b.set_enabled = set_enabled
        return b

    NAVY = "#1c3570"  # كحلي
    HEAD = "#e4eefa"  # سماوي فاتح هادي
    # ---------- الهيدر ----------
    header = tk.Frame(root, bg=HEAD, padx=24, pady=14)
    header.pack(fill="x")
    try:
        logo_img = tk.PhotoImage(file=resource("assets/icon-48.png"))
        logo = tk.Label(header, image=logo_img, bg=HEAD)
        logo.image = logo_img
    except Exception:  # noqa
        logo = tk.Canvas(header, width=46, height=46, bg=HEAD, highlightthickness=0)
        logo.create_oval(2, 2, 44, 44, fill=C["accent"], outline="")
        logo.create_polygon(18, 13, 18, 33, 34, 23, fill="white", outline="")
    logo.pack(side="right")
    htxt = tk.Frame(header, bg=HEAD)
    htxt.pack(side="right", padx=12)
    tk.Label(htxt, text=APP_NAME, bg=HEAD, fg=NAVY, font=F(15, "bold"), anchor="e").pack(fill="x")
    tk.Label(htxt, text="يوتيوب • فيسبوك • X • إنستجرام • تيك توك • وأكثر من 1000 موقع",
             bg=HEAD, fg="#4d5a7c", font=F(10), anchor="e").pack(fill="x")

    ff_ok = find_ffmpeg() is not None
    badges = tk.Frame(header, bg=HEAD)
    badges.pack(side="left")
    chips = tk.Frame(badges, bg=HEAD)
    chips.pack(anchor="w")

    def share_app():
        import urllib.parse
        import webbrowser
        msg = ("🎁 برنامج «مبروك» مجاني وبدون إعلانات\n"
               "⬇ تنزيل فيديوهات من يوتيوب وأي موقع\n📄 تحويل الصور لـ PDF زي السكانر\n"
               "نزّله من هنا: https://mmm8397911-pixel.github.io/video-downloader/dl")
        webbrowser.open("https://wa.me/?text=" + urllib.parse.quote(msg))

    tk.Label(chips, text="🎁 مجاني • بدون إعلانات", bg="#ffd23f", fg=NAVY, font=F(10, "bold"),
             padx=12, pady=5).pack(side="right")
    flat_btn(chips, "📤 شارك البرنامج", share_app, kind="wa", size=10, padx=12, pady=5).pack(side="right", padx=(0, 8))
    small_txt = ("🛡 تم تأمين البرنامج   •   " + ("✔ ffmpeg جاهز" if ff_ok else "⚠ ffmpeg غير موجود")
                 if not PDF_ONLY else "🔒 الصور بتفضل على جهازك")
    tk.Label(badges, text=small_txt, bg=HEAD, fg=C["ok"] if (ff_ok or PDF_ONLY) else C["warn"],
             font=F(9)).pack(anchor="e", pady=(5, 0))

    # ---------- التبويبات: تنزيل فيديو / تحويل صور لـ PDF ----------
    tabbar = tk.Frame(root, bg=C["bg"], padx=24)
    if not PDF_ONLY:
        tabbar.pack(fill="x", pady=(12, 10))
    tabs_wrap = tk.Frame(tabbar, bg=C["bg"])
    tabs_wrap.pack(fill="x")
    pages_frames, tab_btns = {}, {}
    sub_lbl = htxt.winfo_children()[1]
    SUBTITLES = {
        "video": "يوتيوب • فيسبوك • X • إنستجرام • تيك توك • وأكثر من 1000 موقع",
        "pdf": "حوّل صور الموبايل لملف PDF جاهز للطباعة بجودة عالية جدًا",
    }

    def show_tab(name):
        for k, fr in pages_frames.items():
            fr.pack_forget()
        pages_frames[name].pack(fill="both", expand=True)
        for k, b in tab_btns.items():
            on = k == name
            b._bg = C["accent"] if on else "#ffffff"
            b._hover = C["accent_h"] if on else C["card2"]
            b.configure(bg=b._bg, fg="white" if on else C["muted"],
                        highlightbackground=C["accent"] if on else C["border"])
        sub_lbl.configure(text=SUBTITLES[name])

    for key, text in (("video", "⬇   تنزيل فيديو"), ("pdf", "🖼   تحويل صور لـ PDF")):
        b = flat_btn(tabs_wrap, text, lambda k=key: show_tab(k), size=12, bold=True, pady=8)
        b.pack(side="right", fill="x", expand=True, padx=2)
        tab_btns[key] = b

    body = tk.Frame(root, bg=C["bg"], padx=24)
    pages_frames["video"] = body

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
    quality = tk.StringVar(value=load_quality())
    chip_widgets = {}

    def paint_chips():
        for name, w in chip_widgets.items():
            sel = quality.get() == name
            w._bg = C["accent"] if sel else C["card2"]
            w._hover = C["accent_h"] if sel else C["ghost_h"]
            w.configure(bg=w._bg, fg="white" if sel else C["text"],
                        highlightbackground=C["accent"] if sel else C["card2"],
                        font=F(11, "bold" if sel else "normal"))

    for name in QUALITIES:
        def pick(n=name):
            quality.set(n)
            paint_chips()
            save_quality(n)
        note = f" ({QUALITY_NOTES[name]})" if name in QUALITY_NOTES else ""
        w = flat_btn(chips, ("🎵 " if QUALITIES[name][1] else "") + name + note, pick, padx=9, pady=5)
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
    dl_btn = flat_btn(actions, "⬇   نزّل", lambda: start(), kind="dl", size=14, bold=True, pady=9)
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
                if kind.startswith("pdf_"):
                    state["pdf_handler"](m)
                elif kind == "progress":
                    bar["value"] = m[1]
                    pct_lbl.configure(text=f"{m[1]:.0f}%")
                    title_lbl.configure(text=m[2][:70])
                    stats_lbl.configure(text=m[3])
                elif kind == "file":
                    state["done"] += 1
                    report_usage("video")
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

    # ================= تبويب تحويل الصور إلى PDF =================
    pdfb = tk.Frame(root, bg=C["bg"], padx=24)
    pages_frames["pdf"] = pdfb
    pdf_items = []          # [[path, rot, quad]]
    pdf_state = {"busy": False, "last": None, "thumb": None}

    o, imgs = card(pdfb, "🖼  الصور   —   كل صورة هتبقى صفحة، بنفس الترتيب")
    o.pack(fill="x")
    irow = tk.Frame(imgs, bg=C["card"])
    irow.pack(fill="x", pady=(0, 8))
    # ---- الصور: صور مصغّرة كبيرة جنب بعض (دوسة تختار، دوستين تفتح القص)
    TH = 150
    strip_wrap = tk.Frame(imgs, bg=C["card2"], highlightthickness=1, highlightbackground=C["border"])
    strip_wrap.pack(fill="x")
    strip = tk.Canvas(strip_wrap, bg=C["card2"], height=TH + 64, highlightthickness=0)
    strip.pack(fill="x")
    sbar = ttk.Scrollbar(strip_wrap, orient="horizontal", command=strip.xview)
    strip.configure(xscrollcommand=sbar.set)
    tiles = tk.Frame(strip, bg=C["card2"])
    strip.create_window(0, 0, window=tiles, anchor="nw")
    empty_lbl = tk.Label(strip, text="🖼   دوس «➕ إضافة صور» واختار صور الورق أو البطاقة",
                         bg=C["card2"], fg=C["muted"], font=F(12))
    sel_state = {"i": None}
    thumb_cache = {}

    def _sync_scroll(_e=None):
        strip.configure(scrollregion=(0, 0, max(tiles.winfo_reqwidth(), strip.winfo_width()), TH + 64))
        if tiles.winfo_reqwidth() > strip.winfo_width() > 10:
            sbar.pack(fill="x")
        else:
            sbar.pack_forget()
        # الصور تبدأ من اليمين (عربي)
        strip.coords(strip.find_all()[0], max(0, strip.winfo_width() - tiles.winfo_reqwidth()), 0)
        empty_lbl.place(relx=.5, rely=.5, anchor="center") if not pdf_items else empty_lbl.place_forget()
    tiles.bind("<Configure>", _sync_scroll)
    strip.bind("<Configure>", _sync_scroll)
    strip.bind("<MouseWheel>", lambda e: strip.xview_scroll(-1 if e.delta > 0 else 1, "units"))
    strip.bind("<Shift-MouseWheel>", lambda e: strip.xview_scroll(-1 if e.delta > 0 else 1, "units"))

    def thumb(i):
        from PIL import ImageTk
        pth, rot, q_ = pdf_items[i]
        key = (pth, rot, tuple(map(tuple, q_)) if q_ else None, p_crop.get(), p_enh.get())
        if key not in thumb_cache:
            im = _open_image(pth)
            im.thumbnail((900, 900))
            im = apply_crop(im, q_, p_crop.get())
            if rot:
                im = im.rotate(-rot, expand=True)
            im.thumbnail((TH, TH))
            thumb_cache[key] = ImageTk.PhotoImage(enhance_for_print(im, p_enh.get()))
        return thumb_cache[key]

    def select(i):
        sel_state["i"] = i
        for k, t in enumerate(tiles.winfo_children()):
            on = k == i
            t.configure(highlightbackground=C["accent"] if on else C["border"], highlightthickness=3 if on else 1)

    def show_preview(*_):
        for w in tiles.winfo_children():
            w.destroy()
        for i, (pth, rot, q_) in enumerate(pdf_items):
            t = tk.Frame(tiles, bg="white", highlightthickness=1, highlightbackground=C["border"], cursor="hand2")
            t.pack(side="right", padx=6, pady=6)
            try:
                lb = tk.Label(t, image=thumb(i), bg="white", width=TH, height=TH)
            except Exception:  # noqa
                lb = tk.Label(t, text="مش قادر أفتح\nالصورة دي", bg="white", fg=C["muted"], width=18, height=8)
            lb.pack(padx=4, pady=(4, 0))
            cap = f"{i + 1}" + ("   ✂" if q_ else "") + (f"   ↻{rot}°" if rot else "")
            tk.Label(t, text=cap, bg="white", fg=C["text"], font=F(10, "bold")).pack(pady=(2, 4))
            for w in (t, lb, *t.winfo_children()):
                w.bind("<Button-1>", lambda e, i=i: select(i))
                w.bind("<Double-Button-1>", lambda e, i=i: (select(i), crop_editor()))
        select(sel_state["i"] if sel_state["i"] is not None and sel_state["i"] < len(pdf_items) else None)
        tiles.update_idletasks()
        _sync_scroll()

    def refresh(sel=None):
        if pdf_items:
            sel_state["i"] = 0 if sel is None else max(0, min(sel, len(pdf_items) - 1))
        else:
            sel_state["i"] = None
        pdf_count.configure(text=f"{len(pdf_items)} صورة")
        make_btn.set_enabled(bool(pdf_items) and not pdf_state["busy"])
        pdf_state["last"] = None
        show_preview()

    def cur():
        return sel_state["i"]

    def add_images():
        paths = filedialog.askopenfilenames(
            title="اختار الصور",
            filetypes=[("صور", " ".join("*" + e for e in IMAGE_TYPES)), ("كل الملفات", "*.*")])
        if paths:
            for pth in sorted(paths, key=lambda x: os.path.basename(x).lower()):
                pdf_items.append([pth, 0, None])
            refresh(len(pdf_items) - 1)

    def move(d):
        i = cur()
        if i is None or not 0 <= i + d < len(pdf_items):
            return
        pdf_items[i], pdf_items[i + d] = pdf_items[i + d], pdf_items[i]
        refresh(i + d)

    def rotate():
        i = cur()
        if i is not None:
            pdf_items[i][1] = (pdf_items[i][1] + 90) % 360
            refresh(i)

    def remove():
        i = cur()
        if i is not None:
            del pdf_items[i]
            refresh(i)

    def crop_editor():
        """شاشة القص اليدوي: اسحب النقط الأربعة على حدود الورقة."""
        i = cur()
        if i is None:
            return
        try:
            from PIL import ImageTk
            full = _open_image(pdf_items[i][0])
        except Exception:  # noqa
            messagebox.showerror(APP_NAME, "مش قادر أفتح الصورة دي.")
            return
        sw, sh_ = root.winfo_screenwidth(), root.winfo_screenheight()
        show = full.copy()
        show.thumbnail((min(900, sw - 120), min(640, sh_ - 260)))
        W, H = show.size
        win = tk.Toplevel(root)
        win.title("✂ قص الصورة")
        win.configure(bg=C["bg"])
        win.transient(root)
        win.grab_set()
        tk.Label(win, text="اسحب النقط على الأركان، أو المساطر اللي على الجوانب ترفع وتنزّل الخط معدول.",
                 bg=C["bg"], fg=C["text"], font=F(11, "bold")).pack(pady=(12, 6), padx=16)
        PAD = 14
        cv = tk.Canvas(win, width=W + 2 * PAD, height=H + 2 * PAD, bg=C["card2"], highlightthickness=0)
        cv.pack(padx=16)
        ph = ImageTk.PhotoImage(show)
        cv.create_image(PAD, PAD, image=ph, anchor="nw")
        cv._ph = ph

        def detected():
            small = full.copy()
            small.thumbnail((900, 900))
            q = detect_page(small)
            if q:
                return [(x / small.width, y / small.height) for x, y in q]
            return [(0.03, 0.03), (0.97, 0.03), (0.97, 0.97), (0.03, 0.97)]

        pts = [list(p_) for p_ in (pdf_items[i][2] or detected())]
        drag = {"k": None, "start": None, "p0": None, "rect": False}
        # المساطر: فوق (0-1)، يمين (1-2)، تحت (2-3)، شمال (3-0)
        EDGES = ((0, 1, "y"), (1, 2, "x"), (2, 3, "y"), (3, 0, "x"))
        X_PARTNER, Y_PARTNER = (3, 2, 1, 0), (1, 0, 3, 2)

        def scr(p_):
            return PAD + p_[0] * W, PAD + p_[1] * H

        def mid(k):
            a, b = scr(pts[EDGES[k][0]]), scr(pts[EDGES[k][1]])
            return (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, b[0] - a[0], b[1] - a[1]

        def draw():
            cv.delete("ov")
            xy = [scr(p_) for p_ in pts]
            flat = [c_ for p_ in xy for c_ in p_]
            cv.create_polygon(*flat, outline=C["accent"], fill="", width=3, tags="ov")
            for k in range(4):
                mx, my, dx, dy = mid(k)
                ln = max(1.0, (dx * dx + dy * dy) ** 0.5)
                ux, uy = dx / ln * 22, dy / ln * 22
                cv.create_line(mx - ux, my - uy, mx + ux, my + uy, width=16, fill=C["accent"], capstyle="round", tags="ov")
                cv.create_line(mx - ux, my - uy, mx + ux, my + uy, width=10, fill="white", capstyle="round", tags="ov")
            for x, y in xy:
                cv.create_oval(x - 11, y - 11, x + 11, y + 11, fill="white", outline=C["accent"], width=4, tags="ov")

        def press(e):
            best, bd = None, 30 ** 2
            for k, (x, y) in enumerate(xy_ := [scr(p_) for p_ in pts]):
                d2 = (x - e.x) ** 2 + (y - e.y) ** 2
                if d2 < bd:
                    best, bd = k, d2
            for k in range(4):
                mx, my, _, _ = mid(k)
                d2 = (mx - e.x) ** 2 + (my - e.y) ** 2
                if d2 < bd:
                    best, bd = 4 + k, d2
            drag.update(k=best, start=(e.x, e.y), p0=[list(p_) for p_ in pts])

        def move_pt(e):
            k = drag["k"]
            if k is None:
                return
            cl = lambda v: min(1, max(0, v))  # noqa
            if k >= 4:  # مسطرة: الجنب كله يتحرك معدول
                a, b, axis = EDGES[k - 4]
                dx, dy = (e.x - drag["start"][0]) / W, (e.y - drag["start"][1]) / H
                for j in (a, b):
                    x0, y0 = drag["p0"][j]
                    pts[j] = [x0, cl(y0 + dy)] if axis == "y" else [cl(x0 + dx), y0]
            else:
                nx, ny = cl((e.x - PAD) / W), cl((e.y - PAD) / H)
                pts[k] = [nx, ny]
                if drag["rect"]:  # يفضل مستطيل بزوايا قائمة
                    pts[X_PARTNER[k]][0] = nx
                    pts[Y_PARTNER[k]][1] = ny
            draw()

        cv.bind("<ButtonPress-1>", press)
        cv.bind("<B1-Motion>", move_pt)
        cv.bind("<ButtonRelease-1>", lambda e: drag.update(k=None))
        draw()

        def set_pts(v, rect=False):
            pts[:] = [list(p_) for p_ in v]
            drag["rect"] = rect
            draw()

        def make_rect():
            x1, x2 = (pts[0][0] + pts[3][0]) / 2, (pts[1][0] + pts[2][0]) / 2
            y1, y2 = (pts[0][1] + pts[1][1]) / 2, (pts[2][1] + pts[3][1]) / 2
            set_pts([(x1, y1), (x2, y1), (x2, y2), (x1, y2)], rect=True)

        def done():
            pdf_items[i][2] = [tuple(p_) for p_ in pts]
            win.destroy()
            refresh(i)

        def no_manual():
            pdf_items[i][2] = None
            win.destroy()
            refresh(i)

        bar_ = tk.Frame(win, bg=C["bg"])
        bar_.pack(fill="x", padx=16, pady=12)
        flat_btn(bar_, "✔  تم", done, bg=C["accent"], fg="white", hover=C["accent_h"], bold=True, padx=22).pack(side="right")
        flat_btn(bar_, "🔍 تلقائي", lambda: set_pts(detected()), padx=12).pack(side="right", padx=(8, 0))
        flat_btn(bar_, "▭ زوايا قائمة", make_rect, padx=12).pack(side="right", padx=(8, 0))
        flat_btn(bar_, "⬜ الصورة كاملة", lambda: set_pts([(0, 0), (1, 0), (1, 1), (0, 1)], rect=True), padx=12).pack(side="right", padx=(8, 0))
        flat_btn(bar_, "إلغاء القص اليدوي", no_manual, padx=12).pack(side="left")
        win.update_idletasks()
        win.geometry(f"+{max(0, (sw - win.winfo_width()) // 2)}+{max(0, (sh_ - win.winfo_height()) // 3)}")


    def clear_all():
        if pdf_items and messagebox.askyesno(APP_NAME, "تمسح كل الصور؟"):
            pdf_items.clear()
            refresh()

    flat_btn(irow, "➕  إضافة صور", add_images, bg=C["accent"], fg="white", hover=C["accent_h"], bold=True).pack(side="right")
    for txt, fn in (("✂ قص", crop_editor), ("▲ قبل", lambda: move(-1)), ("▼ بعد", lambda: move(1)), ("↻ لف", rotate),
                    ("🗑 مسح", remove), ("مسح الكل", clear_all)):
        flat_btn(irow, txt, fn, padx=10).pack(side="right", padx=(6, 0))
    pdf_count = tk.Label(irow, text="0 صورة", bg=C["card"], fg=C["muted"], font=F(9))
    pdf_count.pack(side="left")

    tk.Frame(pdfb, bg=C["bg"], height=8).pack()
    o, popts = card(pdfb, "⚙  إعدادات الـ PDF")
    o.pack(fill="x")

    def seg(parent, label, values, default, on_change=None):
        r_ = len(parent.grid_slaves(column=1))
        parent.grid_columnconfigure(0, weight=1)
        tk.Label(parent, text=label, bg=C["card"], fg=C["text"], font=F(11, "bold"),
                 anchor="e").grid(row=r_, column=1, sticky="e", padx=(0, 4), pady=4)
        row = tk.Frame(parent, bg=C["card"])
        row.grid(row=r_, column=0, sticky="e", pady=4)
        var = tk.StringVar(value=default)
        ws = {}

        def paint():
            for v, w in ws.items():
                on = var.get() == v
                w._bg = C["accent"] if on else C["card2"]
                w._hover = C["accent_h"] if on else C["ghost_h"]
                w.configure(bg=w._bg, fg="white" if on else C["text"],
                            highlightbackground=C["accent"] if on else C["card2"],
                            font=F(11, "bold" if on else "normal"))

        for v in values:
            def pick(v=v):
                var.set(v)
                paint()
                pdf_state["last"] = None
                if on_change:
                    on_change()
            w = flat_btn(row, v, pick, padx=12, pady=5, size=11)
            w.pack(side="right", padx=(0, 6))
            ws[v] = w
        paint()
        return var

    cols = tk.Frame(popts, bg=C["card"])
    cols.pack(fill="x")
    colR = tk.Frame(cols, bg=C["card"])
    colL = tk.Frame(cols, bg=C["card"])
    col_sep = tk.Frame(cols, bg=C["border"], width=1)

    def layout_cols(wide):
        for w in (colR, col_sep, colL):
            w.pack_forget()
        if wide:   # عمودين جنب بعض
            colR.pack(side="right", fill="x", expand=True, anchor="n")
            col_sep.pack(side="right", fill="y", padx=14)
            colL.pack(side="right", fill="x", expand=True, anchor="n")
        else:      # عمود واحد
            colR.pack(side="top", fill="x")
            colL.pack(side="top", fill="x")
    layout_cols(False)
    p_crop = seg(colR, "قص زي السكانر:", ["تلقائي", "بدون قص"], "تلقائي", lambda: show_preview())
    p_q = seg(colR, "الجودة:", list(PDF_QUALITY), "عالية جدًا")
    p_enh = seg(colR, "تحسين للطباعة:", ["ورق ملوّن", "أبيض وأسود", "بدون"], "ورق ملوّن", show_preview)
    p_size = seg(colL, "حجم الصفحة:", ["A4", "Letter", "بحجم الصورة", "بطاقة شخصية"], "A4")
    p_or = seg(colL, "الاتجاه:", ["تلقائي", "طولي", "عرضي"], "تلقائي")
    p_m = seg(colL, "الهوامش:", list(PDF_MARGINS), "صغيرة")

    tk.Frame(pdfb, bg=C["bg"], height=8).pack()
    pact = tk.Frame(pdfb, bg=C["bg"])
    pact.pack(fill="x")
    make_btn = flat_btn(pact, "📄   اعمل PDF", lambda: make_pdf(), kind="primary", size=15, bold=True, pady=11)
    make_btn.pack(side="right", fill="x", expand=True)
    open_btn = flat_btn(pact, "↗  افتح المجلد", lambda: pdf_state["last"] and open_folder(os.path.dirname(pdf_state["last"])),
                        size=12, pady=11, padx=16, kind="ghost")
    open_btn.pack(side="left", padx=(0, 8))
    open_btn.set_enabled(False)
    view_btn = flat_btn(pact, "📄  افتح الملف", lambda: pdf_state["last"] and open_file(pdf_state["last"]),
                        size=12, pady=11, padx=16, kind="ghost")
    view_btn.pack(side="left", padx=(0, 8))
    view_btn.set_enabled(False)

    # جديد: تعديل الكلام جوه PDF أو صورة (بيفتح صفحة التعديل على الموقع)
    def open_editor():
        import webbrowser
        webbrowser.open("https://mmm8397911-pixel.github.io/video-downloader/edit/")
    tk.Frame(pdfb, bg=C["bg"], height=8).pack()
    edit_btn = flat_btn(pdfb, "✍️   جديد: عدّل كلام جوه PDF أو صورة بنفس الخط", open_editor,
                        size=12, bold=True, pady=9, kind="ghost")
    edit_btn.pack(fill="x")

    def to_whatsapp():
        if not pdf_state["last"]:
            return
        ok = send_whatsapp(pdf_state["last"])
        if ok:
            messagebox.showinfo(APP_NAME, "واتساب بيفتح دلوقتي ✔\n\n"
                                "١. افتح المحادثة اللي عايز تبعتلها.\n"
                                "٢. دوس Ctrl + V (لزق)، والملف هيظهر.\n"
                                "٣. دوس إرسال.")
        else:
            open_folder(os.path.dirname(pdf_state["last"]))
            messagebox.showinfo(APP_NAME, "واتساب بيفتح دلوقتي.\n\n"
                                "اسحب ملف الـ PDF من الفولدر اللي اتفتح وحطه في المحادثة.")
    try:
        wa_img = tk.PhotoImage(file=resource("assets/wa-22.png"))
    except Exception:  # noqa
        wa_img = None
    wa_btn = flat_btn(pact, "  ابعت واتساب", to_whatsapp, size=12, pady=11, padx=18, kind="wa", image=wa_img)
    wa_btn.pack(side="left", padx=(0, 8))
    wa_btn.set_enabled(False)
    make_btn.set_enabled(False)

    tk.Frame(pdfb, bg=C["bg"], height=8).pack()
    o, pst = card(pdfb)
    o.pack(fill="x", pady=(0, 14))
    pdf_status = tk.Label(pst, text="ضيف صور، رتّبها، ودوس «اعمل PDF»", bg=C["card"], fg=C["muted"],
                          font=F(10), anchor="e")
    pdf_status.pack(fill="x")
    pdf_bar = ttk.Progressbar(pst, maximum=100, style="A.Horizontal.TProgressbar")
    pdf_bar.pack(fill="x", pady=(8, 0))

    def make_pdf():
        if pdf_state["busy"] or not pdf_items:
            return
        docs = os.path.join(os.path.expanduser("~"), "Documents")
        out = filedialog.asksaveasfilename(
            title="احفظ ملف الـ PDF", defaultextension=".pdf", filetypes=[("PDF", "*.pdf")],
            initialdir=docs if os.path.isdir(docs) else os.path.expanduser("~"), initialfile="مستند.pdf")
        if not out:
            return
        pdf_state["busy"] = True
        make_btn.set_enabled(False)
        make_btn.configure(text="⏳   جاري التحويل...")
        pdf_bar["value"] = 0
        items = [tuple(x) for x in pdf_items]
        args = dict(size=p_size.get(), orient=p_or.get(), margin=p_m.get(),
                    enhance=p_enh.get(), quality=p_q.get(), crop=p_crop.get())

        def prog(i, n):
            msgs.put(("pdf_prog", i, n))

        def work():
            try:
                images_to_pdf(items, out, progress=prog, **args)
                msgs.put(("pdf_done", out, None))
                report_usage("pdf")
            except Exception as e:  # noqa
                msgs.put(("pdf_done", out, str(e)))
        threading.Thread(target=work, daemon=True).start()

    def on_pdf_msg(m):
        if m[0] == "pdf_prog":
            pdf_bar["value"] = m[1] * 100 / m[2]
            pdf_status.configure(text=f"جاري تحويل الصفحة {m[1]} من {m[2]}...", fg=C["text"])
        else:
            pdf_state["busy"] = False
            make_btn.configure(text="📄   اعمل PDF")
            make_btn.set_enabled(bool(pdf_items))
            if m[2]:
                pdf_status.configure(text="✖ حصلت مشكلة: " + m[2][:120], fg=C["err"])
            else:
                pdf_state["last"] = m[1]
                size_mb = os.path.getsize(m[1]) / 1048576
                pdf_bar["value"] = 100
                pdf_status.configure(text=f"✅ تم! {os.path.basename(m[1])}  ({size_mb:.1f} MB) — بيفتح دلوقتي...", fg=C["ok"])
                open_btn.set_enabled(True)
                view_btn.set_enabled(True)
                wa_btn.set_enabled(True)
                if not open_file(m[1]):
                    pdf_status.configure(text=f"✅ تم! {os.path.basename(m[1])}  ({size_mb:.1f} MB) — دوس «افتح المجلد» وافتحه من هناك",
                                         fg=C["ok"])
    state["pdf_handler"] = on_pdf_msg

    # حجم النافذة حسب أطول تبويب والشاشة
    req = []
    for name in (("pdf",) if PDF_ONLY else ("pdf", "video")):
        show_tab(name)
        root.update_idletasks()
        req.append(root.winfo_reqheight())
    h = min(max(req), root.winfo_screenheight() - 80)
    W0 = min(1180, root.winfo_screenwidth() - 60)
    root.geometry(f"{W0}x{h}")
    root.minsize(880, min(h, 600))

    def center_content(e=None):
        if e is not None and e.widget is not root:
            return
        w_ = root.winfo_width()
        pad = max(24, (w_ - 1180) // 2)
        for fr in (header, tabbar, body, pdfb, ubar):
            fr.configure(padx=pad)
        wide = w_ >= 1120
        if lay_state.get("wide") != wide:
            lay_state["wide"] = wide
            layout_cols(wide)
            badges.pack_forget()
            if wide:
                badges.pack(side="left")
            else:
                badges.pack(side="bottom", anchor="w", before=logo, fill="x", pady=(6, 0))
    lay_state = {}
    root.bind("<Configure>", center_content, add="+")

    if not PDF_ONLY:
        root.bind("<Control-Return>", lambda e: start())

    # ---------- التحديث التلقائي: شريط صغير فوق ----------
    upd = {"path": None}
    # شريط كحلي فوق: أيقونة + «تحديث جديد من مبروك» + شريط بيتملا، ولما يخلص زرار سماوي
    UB = "#1f3b73"
    ubar = tk.Frame(root, bg=UB, padx=18, pady=9)
    try:
        ub_img = tk.PhotoImage(file=resource("assets/icon-48.png")).subsample(1)
        tk.Label(ubar, image=ub_img, bg=UB).pack(side="right")
        ubar.img = ub_img
    except Exception:  # noqa
        pass
    utx = tk.Frame(ubar, bg=UB)
    utx.pack(side="right", padx=12)
    ulbl = tk.Label(utx, text="تحديث جديد من مبروك", bg=UB, fg="white", font=F(12, "bold"), anchor="e")
    ulbl.pack(fill="x")
    usub = tk.Label(utx, text="بيتجهّز في الخلفية، وإنت كمّل شغلك عادي", bg=UB, fg="#c9d3ff", font=F(9), anchor="e")
    usub.pack(fill="x")
    uprog = tk.Frame(ubar, bg=UB)
    uprog.pack(side="left")
    upct = tk.Label(uprog, text="0%", bg=UB, fg="white", font=F(10, "bold"), width=5)
    upct.pack(side="left")
    ucv = tk.Canvas(uprog, width=260, height=12, bg=UB, highlightthickness=0)
    ucv.pack(side="left", padx=(4, 0))
    ubtns = tk.Frame(ubar, bg=UB)

    def draw_prog(pct):
        ucv.delete("all")
        ucv.create_rectangle(0, 0, 260, 12, fill="#2a3b7a", outline="")
        w_ = int(260 * pct / 100)
        if w_:
            ucv.create_rectangle(260 - w_, 0, 260, 12, fill="#f7c948", outline="")  # بيتملا من اليمين
        upct.configure(text=f"{pct}%")

    def show_bar():
        if not ubar.winfo_ismapped():
            ubar.pack(fill="x", before=header)

    def ui_progress(ver, pct):
        def f():
            show_bar()
            draw_prog(pct)
        root.after(0, f)

    def ui_ready(ver, path):
        def f():
            upd["path"] = path
            show_bar()
            uprog.pack_forget()
            ulbl.configure(text=f"تحديث جديد من مبروك جاهز   •   النسخة {ver}")
            usub.configure(text="البرنامج هيقفل ويفتح تاني لوحده في ثواني")
            if not ubtns.winfo_children():
                flat_btn(ubtns, "✔  حدّث دلوقتي", update_now, kind="sky", size=11, padx=18, pady=6).pack(side="left")
                later = tk.Label(ubtns, text="بعدين", bg=UB, fg="#c9d3ff", font=F(10), padx=14, cursor="hand2")
                later.pack(side="left", padx=(6, 0))
                later.bind("<Button-1>", lambda e: ubar.pack_forget())
            ubtns.pack(side="left")
            ask_update(ver)
        root.after(0, f)

    def ask_update(ver):
        """رسالة «تحديث جديد من مبروك» بستايل الإعلانات — مفيش تحديث غير لما تسمح."""
        BGc = "#f4f8fd"
        dlg = tk.Toplevel(root)
        dlg.title("تحديث جديد من مبروك")
        dlg.configure(bg=BGc)
        dlg.resizable(False, False)
        dlg.transient(root)
        try:
            if sys.platform.startswith("win"):
                dlg.iconbitmap(resource("assets/icon.ico"))
        except Exception:  # noqa
            pass
        try:
            card_img = tk.PhotoImage(file=resource("assets/update-card.png"))
            cl_ = tk.Label(dlg, image=card_img, bg=BGc, bd=0)
            cl_.image = card_img
            cl_.pack()
        except Exception:  # noqa
            tk.Label(dlg, text="🎁 تحديث جديد من مبروك", bg=NAVY, fg="white", font=F(15, "bold"),
                     padx=20, pady=12).pack(fill="x")
        box = tk.Frame(dlg, bg=BGc, padx=20, pady=8)
        box.pack(fill="x")
        tk.Label(box, text=f"النسخة {ver}", bg="#f7c948", fg=NAVY, font=F(10, "bold"), padx=12, pady=1).pack()
        tk.Label(box, text="تحسينات وإضافات جديدة • البرنامج هيقفل ويفتح تاني لوحده في ثواني",
                 bg=BGc, fg="#4d5a7c", font=F(9)).pack(pady=(6, 8))

        def yes(_e=None):
            dlg.destroy()
            update_now()

        try:
            b_img = tk.PhotoImage(file=resource("assets/update-btn.png"))
            b_imh = tk.PhotoImage(file=resource("assets/update-btn-h.png"))
            yb = tk.Label(box, image=b_img, bg=BGc, bd=0, cursor="hand2")
            yb.image, yb.image_h = b_img, b_imh
            yb.bind("<Enter>", lambda e: yb.configure(image=b_imh))
            yb.bind("<Leave>", lambda e: yb.configure(image=b_img))
            yb.bind("<Button-1>", yes)
            yb.pack()
        except Exception:  # noqa
            flat_btn(box, "✔   حدّث دلوقتي", yes, kind="primary", size=12, pady=7).pack(fill="x")
        later = tk.Label(box, text="— بعدين —", bg=BGc, fg="#5b6788", font=F(10), cursor="hand2")
        later.pack(pady=(4, 2))
        later.bind("<Button-1>", lambda e: dlg.destroy())
        dlg.update_idletasks()
        x = root.winfo_rootx() + (root.winfo_width() - dlg.winfo_reqwidth()) // 2
        y = root.winfo_rooty() + (root.winfo_height() - dlg.winfo_reqheight()) // 3
        dlg.geometry(f"+{max(0, x)}+{max(0, y)}")
        dlg.lift()
        dlg.focus_force()

    def update_now(_e=None):
        if upd["path"]:
            run_installer(upd["path"], relaunch=True)
            root.destroy()

    root.after(2500, lambda: check_and_download_update(ui_progress, ui_ready))

    poll()
    root.mainloop()


if __name__ == "__main__":
    if len(sys.argv) > 1:
        sys.exit(run_cli(sys.argv[1:]))
    try:
        run_gui()
    except ImportError:
        print("الواجهة الرسومية تحتاج tkinter. استخدم سطر الأوامر:  python video_downloader.py -h")
