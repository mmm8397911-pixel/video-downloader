# سيرفر «مبروك» الصغير: بياخد لينك من الموقع، يتأكد منه بفلتر الأمان، وينزّل الفيديو ويبعته.
import asyncio, os, re, shutil, tempfile, time
from urllib.parse import quote
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from starlette.background import BackgroundTask
import yt_dlp
import safety

SITE = os.environ.get("SITE_ORIGIN", "https://mmm8397911-pixel.github.io")
MAX_MIN = int(os.environ.get("MAX_MINUTES", "90"))       # أطول فيديو مسموح (بالدقايق)
MAX_MB = int(os.environ.get("MAX_MB", "700"))            # أكبر حجم

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=[SITE, "http://localhost:8765"], allow_methods=["GET"],
                   allow_headers=["*"], expose_headers=["Content-Disposition"])

busy = asyncio.Semaphore(2)          # تنزيلين في نفس الوقت بالكتير (السيرفر المجاني صغير)
per_ip: dict[str, float] = {}

FORMATS = {
    "video": "bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720][ext=mp4]/bv*[height<=720]+ba/b",
    "audio": "ba/b",
}

BASE_OPTS = {"noplaylist": True, "quiet": True, "no_warnings": True, "age_limit": 17,
             "socket_timeout": 30, "retries": 3, "noprogress": True}


def explain(m: str) -> str:
    s = m.lower()
    if "unsupported url" in s: return "اللينك ده مش مدعوم. اتأكد إنه لينك فيديو."
    if "sign in" in s or "not a bot" in s: return "يوتيوب رافض السيرفر دلوقتي. جرّب بعد شوية، أو نزّل من تطبيق الموبايل."
    if "private" in s or "login" in s or "cookies" in s: return "الفيديو ده خاص أو محتاج تسجيل دخول."
    if "age-restricted" in s or "age restricted" in s or "age limit" in s or "inappropriate" in s: return safety.ADULT
    if "404" in s or "not found" in s or "unavailable" in s: return "الفيديو ده مش موجود أو اتشال. اتأكد من اللينك."
    return "مقدرناش نجيب الفيديو ده. اتأكد من اللينك وجرّب تاني."


def info_for(url: str) -> dict:
    with yt_dlp.YoutubeDL({**BASE_OPTS, "skip_download": True}) as y:
        return y.extract_info(url, download=False)


def verdict(url: str):
    bad = safety.check_link(url)
    if bad: return None, bad
    try:
        j = info_for(url)
    except Exception as e:
        return None, explain(str(e))
    if j.get("_type") == "playlist":
        return None, "ده لينك قايمة تشغيل. حط لينك فيديو واحد."
    bad = safety.check_info(j)
    if bad: return None, bad
    if (j.get("duration") or 0) > MAX_MIN * 60:
        return None, f"الفيديو أطول من {MAX_MIN} دقيقة. نزّله من البرنامج أو تطبيق الموبايل."
    return j, None


def clean_url(u: str) -> str:
    u = (u or "").strip()
    m = re.search(r"https?://\S+", u)
    return m.group(0) if m else ""


@app.get("/")
def home():
    return {"ok": True, "name": "Mabrouk", "engine": yt_dlp.version.__version__}


@app.get("/api/check")
async def check(url: str):
    url = clean_url(url)
    if not url: return JSONResponse({"ok": False, "msg": "حط لينك الفيديو (بيبدأ بـ https)."})
    j, bad = await asyncio.to_thread(verdict, url)
    if bad: return JSONResponse({"ok": False, "msg": bad})
    return {"ok": True, "title": j.get("title"), "thumb": j.get("thumbnail"), "duration": j.get("duration"),
            "site": j.get("extractor_key")}


@app.get("/api/file")
async def file(url: str, kind: str = "video", request: Request = None):
    url = clean_url(url)
    ip = request.client.host if request and request.client else "?"
    if time.time() - per_ip.get(ip, 0) < 5:
        return JSONResponse({"ok": False, "msg": "استنى ثواني وجرّب تاني."}, status_code=429)
    per_ip[ip] = time.time()
    kind = "audio" if kind == "audio" else "video"
    j, bad = await asyncio.to_thread(verdict, url)
    if bad: return JSONResponse({"ok": False, "msg": bad}, status_code=400)
    tmp = tempfile.mkdtemp(prefix="mbk-")
    opts = {**BASE_OPTS, "format": FORMATS[kind], "outtmpl": os.path.join(tmp, "%(title).80B.%(ext)s"),
            "max_filesize": MAX_MB * 1024 * 1024}
    if kind == "audio":
        opts["postprocessors"] = [{"key": "FFmpegExtractAudio", "preferredcodec": "mp3", "preferredquality": "192"}]
    else:
        opts["merge_output_format"] = "mp4"
    async with busy:
        try:
            await asyncio.to_thread(lambda: yt_dlp.YoutubeDL(opts).download([url]))
        except Exception as e:
            shutil.rmtree(tmp, ignore_errors=True)
            return JSONResponse({"ok": False, "msg": explain(str(e))}, status_code=400)
    files = [os.path.join(tmp, f) for f in os.listdir(tmp) if not f.endswith(".part")]
    if not files:
        shutil.rmtree(tmp, ignore_errors=True)
        return JSONResponse({"ok": False, "msg": "مقدرناش ننزّل الفيديو ده."}, status_code=400)
    path = max(files, key=os.path.getsize)
    name = os.path.basename(path)
    return FileResponse(path, media_type="audio/mpeg" if kind == "audio" else "video/mp4",
                        headers={"Content-Disposition": f"attachment; filename=\"video.{name.rsplit('.',1)[-1]}\"; filename*=UTF-8''{quote(name)}"},
                        background=BackgroundTask(shutil.rmtree, tmp, True))
