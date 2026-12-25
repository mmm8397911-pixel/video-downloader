package com.mabrouk.video

import android.net.Uri
import org.json.JSONObject

// حدود الأمان: مفيش مواقع أو محتوى غير لائق، ومفيش أغاني وموسيقى.
// الأناشيد والابتهالات والقرآن والمحتوى الإسلامي والتعليمي والهادف مسموح.
object Safety {

    sealed class Verdict {
        object Ok : Verdict()
        data class Blocked(val reason: String) : Verdict()
    }

    // مواقع للكبار (بنقارن آخر الاسم، يعني m.site.com و www.site.com زي بعض)
    private val badDomains = listOf(
        "pornhub.com", "xvideos.com", "xnxx.com", "xhamster.com", "redtube.com", "youporn.com",
        "spankbang.com", "onlyfans.com", "chaturbate.com", "brazzers.com", "eporner.com",
        "tnaflix.com", "motherless.com", "beeg.com", "tube8.com", "porntrex.com", "hqporner.com",
        "stripchat.com", "camsoda.com", "bongacams.com", "livejasmin.com", "fapello.com",
        "rule34.xxx", "e-hentai.org", "nhentai.net", "hanime.tv", "thisvid.com", "pornone.com",
        "txxx.com", "sxyprn.com", "porn.com", "4tube.com", "xtube.com", "drtuber.com",
        "sunporno.com", "youjizz.com", "nuvid.com", "upornia.com", "manyvids.com", "fansly.com",
        "erome.com", "playvids.com", "slutload.com", "empflix.com", "camwhores.tv",
    )
    // كلمات لو جت في اسم الموقع يبقى غالبًا موقع للكبار
    private val badHostWords = Regex("porn|xxx|sex|hentai|nsfw|erotic|nude|adult|camgirl|milf|fetish|escort")

    // كلام غير لائق في العنوان أو الوصف
    private val indecent = Regex(
        "\\b(porn|porno|xxx|nsfw|nude|nudes|naked|sexy|sex|erotic|onlyfans|hentai|18\\+|\\+18)\\b|" +
            "سكس|إباحي|اباحي|إباحية|اباحية|عاري|عارية|عاريات|للكبار فقط|ساخن جدا|نيك|شرموط|متناك|سحاق|لواط",
        RegexOption.IGNORE_CASE,
    )

    // علامات إن المحتوى ديني (ده بيعدّي حتى لو اليوتيوب حاطه في الموسيقى)
    private val religious = Regex(
        "نشيد|أنشودة|انشودة|أناشيد|اناشيد|إنشاد|انشاد|منشد|ابتهال|ابتهالات|تواشيح|توشيح|مدح|مديح|المدائح|" +
            "قرآن|القرآن|قران|القران|تلاوة|ترتيل|سورة|سوره|آيات|دعاء|ادعية|أدعية|أذكار|اذكار|ذكر الله|تسبيح|" +
            "رقية|الرقية|إسلام|اسلام|إسلامي|اسلامي|إسلامية|اسلامية|النبي|الرسول|صلى الله عليه|رسول الله|" +
            "رمضان|الحج|العمرة|خطبة|محاضرة|درس|تفسير|الحديث|السيرة|الشيخ|فضيلة|" +
            "\\b(nasheed|nasheeds|anasheed|nashid|quran|qur'an|koran|surah|tilawat|tilawah|recitation|islamic|islam|dua|duaa|dhikr|zikr|naat|hamd|madih|ibtihal|ramadan|allah|prophet|muhammad|mosque|sheikh|hajj|umrah|sunnah|hadith|seerah)\\b",
        RegexOption.IGNORE_CASE,
    )

    // علامات إنها أغنية أو موسيقى
    private val music = Regex(
        "أغنية|اغنية|أغنيه|اغنيه|أغاني|اغاني|أغانى|اغانى|كليب|فيديو كليب|موسيقى|موسيقي|موسيقا|ميوزك|مهرجان|مهرجانات|" +
            "ريمكس|ريميكس|طرب|حفلة|حفل غنائي|غناء|يغني|تغني|مطرب|مطربة|راب|تراك|ألبوم|البوم|عزف|كاريوكي|" +
            "\\b(song|songs|music|musical|official video|official audio|lyrics|lyric|remix|album|concert|karaoke|" +
            "instrumental|beat|beats|rap|hip hop|dj|feat|piano|guitar|violin|orchestra|soundtrack)\\b",
        RegexOption.IGNORE_CASE,
    )

    private val reasonSite = "🚫 الموقع ده مش مسموح التنزيل منه في التطبيق (محتوى غير لائق)."
    private val reasonAdult = "🚫 الفيديو ده مش مسموح بتنزيله (محتوى غير لائق أو للكبار)."
    private val reasonMusic = "🚫 الأغاني والموسيقى مش مسموح بتنزيلها في التطبيق.\nالأناشيد الدينية والقرآن والمحتوى الإسلامي والتعليمي مسموح."

    // قبل ما نسأل الموقع: نبص على اللينك نفسه
    fun checkLink(link: String): Verdict {
        val host = try { Uri.parse(link).host.orEmpty().lowercase() } catch (e: Exception) { "" }
        if (host.isEmpty()) return Verdict.Ok
        if (badDomains.any { host == it || host.endsWith(".$it") }) return Verdict.Blocked(reasonSite)
        if (badHostWords.containsMatchIn(host)) return Verdict.Blocked(reasonSite)
        if (indecent.containsMatchIn(Uri.decode(link))) return Verdict.Blocked(reasonAdult)
        return Verdict.Ok
    }

    // بعد ما نعرف تفاصيل الفيديو (العنوان والوصف والتصنيف…)
    fun checkInfo(j: JSONObject): Verdict {
        val ageLimit = j.optInt("age_limit", 0)
        val title = j.optString("title") + " " + j.optString("fulltitle") + " " + j.optString("alt_title")
        val tags = j.optJSONArray("tags")?.let { a -> (0 until a.length()).joinToString(" ") { a.optString(it) } }.orEmpty()
        val cats = j.optJSONArray("categories")?.let { a -> (0 until a.length()).map { a.optString(it) } }.orEmpty()
        val desc = j.optString("description").take(600)
        val who = j.optString("uploader") + " " + j.optString("channel")
        val text = "$title $tags $who $desc"
        val strong = "$title $tags $who" // العنوان والكلمات أهم من الوصف

        val site = checkLink(j.optString("webpage_url"))
        if (site is Verdict.Blocked) return site
        if (ageLimit >= 18) return Verdict.Blocked(reasonAdult)
        if (indecent.containsMatchIn(strong)) return Verdict.Blocked(reasonAdult)

        val isReligious = religious.containsMatchIn(strong) || religious.containsMatchIn(desc.take(250))
        if (isReligious) return Verdict.Ok

        val musicMeta = listOf("track", "artist", "album", "creator").any { j.optString(it).isNotBlank() && j.optString(it) != "null" } &&
            (j.optString("track").isNotBlank() || j.optString("album").isNotBlank())
        val isMusic = cats.any { it.equals("Music", true) } || musicMeta ||
            music.containsMatchIn(strong) || j.optString("extractor_key").contains("Music", true) ||
            j.optString("webpage_url").contains("music.youtube.com") || j.optString("webpage_url").contains("soundcloud.com") ||
            j.optString("webpage_url").contains("anghami.com") || j.optString("webpage_url").contains("spotify.com")
        if (isMusic) return Verdict.Blocked(reasonMusic)
        return Verdict.Ok
    }
}
