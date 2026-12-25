# فلتر الأمان — نفس قواعد تطبيق الأندرويد بالظبط (متولّد من Safety.kt)
import re
from urllib.parse import urlparse, unquote

BAD_DOMAINS = ["pornhub.com", "xvideos.com", "xnxx.com", "xhamster.com", "redtube.com", "youporn.com", "spankbang.com", "onlyfans.com", "chaturbate.com", "brazzers.com", "eporner.com", "tnaflix.com", "motherless.com", "beeg.com", "tube8.com", "porntrex.com", "hqporner.com", "stripchat.com", "camsoda.com", "bongacams.com", "livejasmin.com", "fapello.com", "rule34.xxx", "e-hentai.org", "nhentai.net", "hanime.tv", "thisvid.com", "pornone.com", "txxx.com", "sxyprn.com", "porn.com", "4tube.com", "xtube.com", "drtuber.com", "sunporno.com", "youjizz.com", "nuvid.com", "upornia.com", "manyvids.com", "fansly.com", "erome.com", "playvids.com", "slutload.com", "empflix.com", "camwhores.tv"]
BAD_HOST = re.compile("porn|xxx|sex|hentai|nsfw|erotic|nude|adult|camgirl|milf|fetish|escort")
INDECENT = re.compile("\\b(porn|porno|xxx|nsfw|nude|nudes|naked|sexy|sex|erotic|onlyfans|hentai|18\\+|\\+18)\\b|سكس|إباحي|اباحي|إباحية|اباحية|عاري|عارية|عاريات|للكبار فقط|ساخن جدا|نيك|شرموط|متناك|سحاق|لواط", re.I)
RELIGIOUS = re.compile("نشيد|أنشودة|انشودة|أناشيد|اناشيد|إنشاد|انشاد|منشد|ابتهال|ابتهالات|تواشيح|توشيح|مدح|مديح|المدائح|قرآن|القرآن|قران|القران|تلاوة|ترتيل|سورة|سوره|آيات|دعاء|ادعية|أدعية|أذكار|اذكار|ذكر الله|تسبيح|رقية|الرقية|إسلام|اسلام|إسلامي|اسلامي|إسلامية|اسلامية|النبي|الرسول|صلى الله عليه|رسول الله|رمضان|الحج|العمرة|خطبة|محاضرة|درس|تفسير|الحديث|السيرة|الشيخ|فضيلة|\\b(nasheed|nasheeds|anasheed|nashid|quran|qur'an|koran|surah|tilawat|tilawah|recitation|islamic|islam|dua|duaa|dhikr|zikr|naat|hamd|madih|ibtihal|ramadan|allah|prophet|muhammad|mosque|sheikh|hajj|umrah|sunnah|hadith|seerah)\\b", re.I)
MUSIC = re.compile("أغنية|اغنية|أغنيه|اغنيه|أغاني|اغاني|أغانى|اغانى|كليب|فيديو كليب|موسيقى|موسيقي|موسيقا|ميوزك|مهرجان|مهرجانات|ريمكس|ريميكس|طرب|حفلة|حفل غنائي|غناء|يغني|تغني|مطرب|مطربة|راب|تراك|ألبوم|البوم|عزف|كاريوكي|\\b(song|songs|music|musical|official video|official audio|lyrics|lyric|remix|album|concert|karaoke|instrumental|beat|beats|rap|hip hop|dj|feat|piano|guitar|violin|orchestra|soundtrack)\\b", re.I)

SITE = "🚫 الموقع ده مش مسموح التنزيل منه (محتوى غير لائق)."
ADULT = "🚫 الفيديو ده مش مسموح بتنزيله (محتوى غير لائق أو للكبار)."
MUSIC_MSG = "🚫 الأغاني والموسيقى مش مسموح بتنزيلها.\nالأناشيد الدينية والقرآن والمحتوى الإسلامي والتعليمي مسموح."


def check_link(link):
    try:
        host = (urlparse(link).hostname or "").lower()
    except Exception:
        host = ""
    if not host:
        return None
    if any(host == d or host.endswith("." + d) for d in BAD_DOMAINS) or BAD_HOST.search(host):
        return SITE
    if INDECENT.search(unquote(link)):
        return ADULT
    return None


def check_info(j):
    title = " ".join(str(j.get(x) or "") for x in ("title", "fulltitle", "alt_title"))
    tags = " ".join(j.get("tags") or [])
    cats = j.get("categories") or []
    desc = (j.get("description") or "")[:600]
    who = f"{j.get('uploader') or ''} {j.get('channel') or ''}"
    strong = f"{title} {tags} {who}"
    url = j.get("webpage_url") or ""
    r = check_link(url)
    if r:
        return r
    if (j.get("age_limit") or 0) >= 18 or INDECENT.search(strong):
        return ADULT
    if RELIGIOUS.search(strong) or RELIGIOUS.search(desc[:250]):
        return None
    music_meta = bool(j.get("track") or j.get("album"))
    if (any(str(c).lower() == "music" for c in cats) or music_meta or MUSIC.search(strong)
            or "music" in (j.get("extractor_key") or "").lower()
            or any(s in url for s in ("music.youtube.com", "soundcloud.com", "anghami.com", "spotify.com"))):
        return MUSIC_MSG
    return None
