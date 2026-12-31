package com.mabrouk.video

import android.Manifest
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.view.View
import android.view.WindowManager
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.google.android.material.button.MaterialButton
import com.google.android.material.chip.Chip
import com.google.android.material.chip.ChipGroup
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.material.progressindicator.LinearProgressIndicator
import com.google.android.material.textfield.TextInputEditText
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLRequest
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.io.File
import kotlin.coroutines.resume

class MainActivity : AppCompatActivity() {

    // نفس اختيارات برنامج الكمبيوتر: الاسم -> (صيغة yt-dlp، صوت بس؟)
    private val qualities = linkedMapOf(
        "أفضل جودة" to ("bv*[ext=mp4]+ba[ext=m4a]/bv*+ba/b" to false),
        "1080p" to ("bv*+ba/b" to false),
        "720p" to ("bv*+ba/b" to false),
        "480p" to ("bv*+ba/b" to false),
        "360p" to ("bv*+ba/b" to false),
        "🎵 صوت MP3" to ("ba/b" to true),
    )

    private val defaultQuality = "720p"
    // كلام جنب الاختيار على الشاشة (الاسم المحفوظ مابيتغيرش)
    private val notes = mapOf("أفضل جودة" to "تقيل في التنزيل")

    // أسماء الحفظ القديمة كان بيتكتب فيها «أفضل جودة» لوحدها من غير ما حد يختارها، فمابنقراهاش
    private fun qualityKey() = if (isKid()) "qualityKid" else "quality2"

    private lateinit var url: TextInputEditText
    private lateinit var quality: ChipGroup
    private lateinit var download: MaterialButton
    private lateinit var progress: LinearProgressIndicator
    private lateinit var status: android.widget.TextView
    private lateinit var actions: View
    private lateinit var cancel: MaterialButton
    private lateinit var version: android.widget.TextView
    private lateinit var updateEngine: MaterialButton

    private val prefs by lazy { getSharedPreferences("mabrouk", Context.MODE_PRIVATE) }
    private var busy = false
    private var engineUpdating = false
    private var lastUri: Uri? = null
    private var lastMime = "video/mp4"
    private var engineJob: kotlinx.coroutines.Job? = null
    private var stopped = false
    private val processId = "mabrouk-dl"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        setupKid()
        url = findViewById(R.id.url)
        quality = findViewById(R.id.quality)
        download = findViewById(R.id.download)
        progress = findViewById(R.id.progress)
        status = findViewById(R.id.status)
        actions = findViewById(R.id.actions)
        cancel = findViewById(R.id.cancel)
        version = findViewById(R.id.version)
        updateEngine = findViewById(R.id.updateEngine)

        val saved = prefs.getString(qualityKey(), defaultQuality)
        for (name in qualities.keys) {
            val c = Chip(this).apply {
                text = notes[name]?.let { "$name ($it)" } ?: name
                isCheckable = true
                isChecked = name == saved
                id = View.generateViewId()
                tag = name
                // بيتحفظ أول ما تختاره، من غير ما تستنى التنزيل
                setOnClickListener { prefs.edit().putString(qualityKey(), name).apply() }
            }
            quality.addView(c)
        }
        if (quality.checkedChipId == View.NO_ID) quality.findViewWithTag<Chip>(defaultQuality).isChecked = true

        findViewById<MaterialButton>(R.id.paste).setOnClickListener { pasteLink() }
        download.setOnClickListener { startDownload() }
        cancel.setOnClickListener {
            stopped = true
            YoutubeDL.getInstance().destroyProcessById(processId)
            setStatus("اتوقّف التنزيل.")
        }
        findViewById<MaterialButton>(R.id.open).setOnClickListener { openResult() }
        findViewById<MaterialButton>(R.id.share).setOnClickListener { shareResult() }
        updateEngine.setOnClickListener { Updater.check(this, lifecycleScope, manual = true) { updateEngineNow(manual = true) } }
        findViewById<MaterialButton>(R.id.myVideos).setOnClickListener { showMyFiles() }

        handleShare(intent)
        showOwnerPhoto()
        kidStyle()
        Updater.check(this, lifecycleScope)
        lifecycleScope.launch {
            try {
                withContext(Dispatchers.IO) { App.ready.await() }
                showVersion()
                // محرك التنزيل بيتحدّث لوحده كل كام يوم (المواقع بتتغير كتير)
                if (System.currentTimeMillis() - prefs.getLong("engineChecked", 0) > 3L * 24 * 3600 * 1000) updateEngineNow(manual = false)
            } catch (e: Exception) {
                setStatus("حصلت مشكلة وإحنا بنجهّز التطبيق. اقفله وافتحه تاني.", error = true)
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleShare(intent)
    }

    private fun handleShare(intent: Intent?) {
        if (intent?.action != Intent.ACTION_SEND) return
        val text = intent.getStringExtra(Intent.EXTRA_TEXT) ?: return
        val link = findLink(text) ?: return
        url.setText(link)
        if (!busy) setStatus("✔ اللينك جاهز. اختار الجودة ودوس «نزّل».")
    }

    private fun findLink(text: String): String? =
        Regex("https?://\\S+").find(text)?.value?.trimEnd(')', ']', '.', ',', '»', '"')

    private fun pasteLink() {
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        val t = cm.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(this)?.toString()
        val link = t?.let { findLink(it) }
        if (link == null) setStatus("مفيش لينك متنسخ. انسخ لينك الفيديو الأول.", error = true)
        else { url.setText(link); setStatus("✔ اللينك اتلصق.") }
    }

    private fun setStatus(msg: String, error: Boolean = false, ok: Boolean = false) {
        status.text = msg
        status.setTextColor(ContextCompat.getColor(this, if (error) R.color.err else if (ok) R.color.ok else R.color.ink))
    }

    private fun setBusy(b: Boolean) {
        busy = b
        download.isEnabled = !b
        updateEngine.isEnabled = !b && !engineUpdating
        cancel.visibility = if (b) View.VISIBLE else View.GONE
        progress.visibility = if (b) View.VISIBLE else View.GONE
        DownloadService.set(this, b)
        if (b) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    private fun showVersion() {
        val app = packageManager.getPackageInfo(packageName, 0).versionName
        val eng = YoutubeDL.getInstance().versionName(this) ?: "—"
        version.text = "النسخة $app • المحرك $eng"
    }

    private fun startDownload() {
        val link = findLink(url.text?.toString().orEmpty())
        if (link == null) { setStatus("حط لينك الفيديو الأول (بيبدأ بـ https).", error = true); return }
        if (Build.VERSION.SDK_INT < 29 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(Manifest.permission.WRITE_EXTERNAL_STORAGE), 7)
            setStatus("وافق على إذن الحفظ وبعدين دوس «نزّل» تاني.")
            return
        }
        val pre = Safety.checkLink(link)
        if (pre is Safety.Verdict.Blocked) { setStatus(pre.reason, error = true); return }
        val chip = findViewById<Chip>(quality.checkedChipId)
        val qName = chip?.tag as? String ?: defaultQuality
        prefs.edit().putString(qualityKey(), qName).apply()
        val (fmt, audio) = qualities.getValue(qName)

        actions.visibility = View.GONE
        stopped = false
        setBusy(true)
        progress.isIndeterminate = true
        setStatus("⏳ بيجهّز… (أول مرة بتاخد ثواني)")

        lifecycleScope.launch {
            val tmp = File(cacheDir, "dl")
            // نفس الفيديو ونفس الجودة واتقطع قبل كده: بيكمّل من مكانه بدل ما يبدأ من الأول
            val key = "$qName|$link"
            withContext(Dispatchers.IO) { if (prefs.getString("partial", null) != key) tmp.deleteRecursively(); tmp.mkdirs() }
            prefs.edit().putString("partial", key).apply()
            var keep = false
            try {
                withContext(Dispatchers.IO) { App.ready.await() }
                // مانبدأش والمحرك بيتحدّث في نفس اللحظة
                withTimeoutOrNull(60_000) { engineJob?.join() }
                // نتأكد من الفيديو قبل التنزيل (حدود الأمان)
                setStatus("🔍 بيتأكد من الفيديو…")
                val info = withRetry {
                    val r = YoutubeDLRequest(link).apply {
                        addOption("--dump-json"); addOption("--skip-download"); addOption("--no-playlist"); addOption("--no-warnings")
                    }
                    val out = YoutubeDL.getInstance().execute(r, processId).out
                    out.lineSequence().firstOrNull { it.trimStart().startsWith("{") }?.let { org.json.JSONObject(it) }
                } ?: throw IllegalStateException("no info")
                val v = Safety.checkInfo(info)
                if (v is Safety.Verdict.Blocked) { setStatus(v.reason, error = true); return@launch }
                val title = info.optString("title").ifBlank { info.optString("fulltitle") }
                setStatus("🎬 هينزّل: $title")
                val req = YoutubeDLRequest(link).apply {
                    addOption("--age-limit", "17")
                    addOption("-f", fmt)
                    // المقاس بيتحسب على الضلع الصغير (عشان فيديوهات الطول)، وH.264 لأن كل الموبايلات بتشغّله بسهولة
                    qName.removeSuffix("p").toIntOrNull()?.let { addOption("-S", "res:$it,vcodec:h264,acodec:m4a") }
                    addOption("--no-playlist")
                    addOption("--no-mtime")
                    addOption("-o", File(tmp, "%(title).80B.%(ext)s").absolutePath)
                    if (audio) {
                        addOption("-x"); addOption("--audio-format", "mp3"); addOption("--audio-quality", "192K")
                    } else addOption("--merge-output-format", "mp4")
                }
                withRetry {
                    YoutubeDL.getInstance().execute(req, processId) { p, eta, _ ->
                        runOnUiThread {
                            if (p > 0) {
                                progress.isIndeterminate = false
                                progress.setProgressCompat(p.toInt(), true)
                                val left = if (eta > 0) " • فاضل ${eta / 60}:${"%02d".format(eta % 60)}" else ""
                                setStatus("🎬 $title\n⬇ بينزّل… ${p.toInt()}%$left")
                            }
                        }
                    }
                }
                val file = tmp.listFiles()?.filter { it.isFile && !it.name.endsWith(".part") && !it.name.endsWith(".ytdl") }?.maxByOrNull { it.length() }
                    ?: throw IllegalStateException("no file")
                progress.isIndeterminate = true
                setStatus("💾 بيحفظ في الموبايل…")
                val uri = withContext(Dispatchers.IO) { save(file, audio) }
                lastUri = uri
                lastMime = mimeOf(audio)
                setStatus(if (audio) "✔ الصوت اتحفظ في الموسيقى (فولدر Mabrouk)\n${file.name}"
                          else "✔ الفيديو اتحفظ في الاستوديو (فولدر Mabrouk)\n${file.name}", ok = true)
                actions.visibility = View.VISIBLE
                refreshInline()
            } catch (e: YoutubeDL.CanceledException) {
                setStatus("اتوقّف التنزيل.")
            } catch (e: Exception) {
                keep = "no space" !in e.message.orEmpty().lowercase()
                setStatus(explain(e.message.orEmpty()), error = true)
            } finally {
                if (!keep) { tmp.deleteRecursively(); prefs.edit().remove("partial").apply() }
                setBusy(false)
            }
        }
    }

    // لو التنزيل وقف: بنحدّث المحرك ونجرّب مرة تانية لوحدنا قبل ما نقول إنه فشل
    private suspend fun <T> withRetry(block: () -> T): T {
        try { return withContext(Dispatchers.IO) { block() } }
        catch (e: YoutubeDL.CanceledException) { throw e }
        catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) {
            val s = e.message.orEmpty().lowercase()
            if ("not a bot" !in s && listOf("private", "sign in", "login", "cookies", "unsupported url", "no space", "age").any { Regex("\\b$it\\b").containsMatchIn(s) }) throw e
        }
        progress.isIndeterminate = true
        setStatus("🔄 وقف في النص. بيحدّث المحرك وبيكمّل لوحده…")
        withTimeoutOrNull(90_000) { withContext(Dispatchers.IO) { runCatching { YoutubeDL.getInstance().updateYoutubeDL(this@MainActivity, YoutubeDL.UpdateChannel.STABLE) } } }
        if (stopped) throw YoutubeDL.CanceledException()
        return withContext(Dispatchers.IO) { block() }
    }

    // نترجم رسايل الغلط لكلام مفهوم
    private fun explain(m: String): String {
        val s = m.lowercase()
        return when {
            "unsupported url" in s -> "اللينك ده مش مدعوم. اتأكد إنه لينك فيديو."
            "not a bot" in s -> "الموقع مش راضي يدّينا الفيديو دلوقتي. استنى شوية وجرّب تاني."
            "private" in s || "login" in s || "sign in" in s || "cookies" in s ->
                "الفيديو ده خاص أو محتاج تسجيل دخول، فمش هينفع ينزل."
            "unable to download" in s && ("network" in s || "timed out" in s || "resolve" in s) || "connection" in s ->
                "في مشكلة في النت. اتأكد إنك متصل وجرّب تاني."
            "no space" in s -> "المساحة في الموبايل خلصت. فضّي مساحة وجرّب تاني."
            "requested format" in s -> "الجودة دي مش موجودة للفيديو ده. اختار «أفضل جودة» وجرّب."
            else -> "مقدرناش ننزّل الفيديو ده. دوس «🔄 حدّث محرك التنزيل» تحت وجرّب تاني."
        }
    }

    private fun mimeOf(audio: Boolean) = if (audio) "audio/mpeg" else "video/mp4"

    private suspend fun save(f: File, audio: Boolean): Uri {
        val mime = mimeOf(audio)
        val sub = if (audio) Environment.DIRECTORY_MUSIC else Environment.DIRECTORY_DCIM // DCIM بيظهر في كل الاستوديوهات
        if (Build.VERSION.SDK_INT >= 29) {
            val coll = if (audio) MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                       else MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
            val v = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, f.name)
                put(MediaStore.MediaColumns.MIME_TYPE, mime)
                put(MediaStore.MediaColumns.RELATIVE_PATH, "$sub/Mabrouk")
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
            val uri = contentResolver.insert(coll, v) ?: throw IllegalStateException("insert")
            contentResolver.openOutputStream(uri)!!.use { out -> f.inputStream().use { it.copyTo(out) } }
            v.clear(); v.put(MediaStore.MediaColumns.IS_PENDING, 0)
            contentResolver.update(uri, v, null, null)
            return uri
        }
        @Suppress("DEPRECATION")
        val dir = File(Environment.getExternalStoragePublicDirectory(sub), "Mabrouk").apply { mkdirs() }
        var dest = File(dir, f.name)
        var i = 1
        while (dest.exists()) dest = File(dir, "${f.nameWithoutExtension} ($i).${f.extension}").also { i++ }
        f.copyTo(dest)
        return suspendCancellableCoroutine { c ->
            MediaScannerConnection.scanFile(this, arrayOf(dest.absolutePath), arrayOf(mime)) { _, u ->
                c.resume(u ?: Uri.fromFile(dest))
            }
        }
    }

    private fun openResult() { lastUri?.let { openFile(it, lastMime) } }

    private fun openFile(u: Uri, mime: String) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(u, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
        } catch (e: Exception) { setStatus("مفيش برنامج يفتح الملف ده.", error = true) }
    }

    private fun shareResult() {
        val u = lastUri ?: return
        val i = Intent(Intent.ACTION_SEND).setType(lastMime).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        startActivity(Intent.createChooser(i, "ابعت لـ"))
    }

    private fun updateEngineNow(manual: Boolean) {
        if (engineUpdating || busy) return
        engineUpdating = true
        updateEngine.isEnabled = false
        if (manual) setStatus("🔄 بيحدّث محرك التنزيل…")
        engineJob = lifecycleScope.launch {
            try {
                val st = withContext(Dispatchers.IO) {
                    App.ready.await()
                    YoutubeDL.getInstance().updateYoutubeDL(this@MainActivity, YoutubeDL.UpdateChannel.STABLE)
                }
                prefs.edit().putLong("engineChecked", System.currentTimeMillis()).apply()
                showVersion()
                if (manual) setStatus(if (st == YoutubeDL.UpdateStatus.DONE) "✔ المحرك اتحدّث. جرّب التنزيل تاني." else "✔ المحرك محدّث أصلًا.", ok = true)
            } catch (e: Exception) {
                if (manual) setStatus("مقدرناش نحدّث دلوقتي. اتأكد من النت وجرّب تاني.", error = true)
            } finally {
                engineUpdating = false
                if (!busy) updateEngine.isEnabled = true
            }
        }
    }

    // ---------- نسخة سوسو ----------
    // الصورة بتيجي جوه نسخة سوسو بس، وأول مرة بتتحفظ على الموبايل نفسه،
    // فلما التطبيق يتحدّث من الموقع (من غير صورة) الصورة والأرنب بيفضلوا.
    private val ownerFile by lazy { File(filesDir, "owner.jpg") }
    private fun isKid() = prefs.getBoolean("kid", false)

    private fun setupKid() {
        val id = resources.getIdentifier("owner_photo", "drawable", packageName)
        if (id != 0) {
            try {
                resources.openRawResource(id).use { i -> ownerFile.outputStream().use { i.copyTo(it) } }
                prefs.edit().putBoolean("kid", true).apply()
            } catch (e: Exception) { }
        }
        if (isKid() && !prefs.getBoolean("kidIcon", false)) {
            // اسم «مبروك سوسو» في قايمة التطبيقات
            val pm = packageManager
            pm.setComponentEnabledSetting(android.content.ComponentName(this, "com.mabrouk.video.KidLauncher"),
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP)
            pm.setComponentEnabledSetting(android.content.ComponentName(this, "com.mabrouk.video.Launcher"),
                PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP)
            prefs.edit().putBoolean("kidIcon", true).apply()
        }
        if (isKid()) pinPhotoShortcut()
    }

    // أيقونة بصورتك على الشاشة الرئيسية — معمولة من الصورة اللي على الموبايل،
    // فمابتتمسحش لما التطبيق يتحدّث، ومش متنشرة في أي حتة
    private fun pinPhotoShortcut() {
        if (Build.VERSION.SDK_INT < 26 || !ownerFile.exists()) return
        val sm = getSystemService(android.content.pm.ShortcutManager::class.java) ?: return
        val pinned = try { sm.pinnedShortcuts.any { it.id == "soso-photo" } } catch (e: Exception) { false }
        val lastAsk = prefs.getLong("kidShortcutAsk", 0L)
        val now = System.currentTimeMillis()
        // لو الأيقونة موجودة: نحدّث اسمها بس. لو مش موجودة: نعرض إضافتها (مرة في اليوم بالكتير)
        if (!pinned && (now - lastAsk < 24 * 3600 * 1000L || !sm.isRequestPinShortcutSupported)) return
        val src = android.graphics.BitmapFactory.decodeFile(ownerFile.absolutePath) ?: return
        // أيقونة متكيّفة: الصورة في النص بهامش عشان ماتتقصش
        val size = 432; val inner = 288
        val bmp = android.graphics.Bitmap.createBitmap(size, size, android.graphics.Bitmap.Config.ARGB_8888)
        val c = android.graphics.Canvas(bmp)
        val m = (size - inner) / 2
        val sq = minOf(src.width, src.height)
        c.drawBitmap(src, android.graphics.Rect((src.width - sq) / 2, 0, (src.width + sq) / 2, sq),
            android.graphics.Rect(0, 0, size, size), android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG))
        val gold = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFE6B422.toInt() }
        val white = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { color = android.graphics.Color.WHITE }
        val navy = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF1F3B73.toInt() }
        val cx = m + inner * 0.78f; val cy = m + inner * 0.78f; val r = inner * 0.15f
        c.drawCircle(cx, cy, r + 6, white); c.drawCircle(cx, cy, r, gold)
        c.drawPath(android.graphics.Path().apply { moveTo(cx - r * 0.32f, cy - r * 0.45f); lineTo(cx + r * 0.5f, cy); lineTo(cx - r * 0.32f, cy + r * 0.45f); close() }, navy)
        val info = android.content.pm.ShortcutInfo.Builder(this, "soso-photo")
            .setShortLabel("مبروك سوسو")
            .setIcon(android.graphics.drawable.Icon.createWithAdaptiveBitmap(bmp))
            .setIntent(Intent(this, MainActivity::class.java).setAction(Intent.ACTION_MAIN))
            .build()
        try {
            if (pinned) sm.updateShortcuts(listOf(info))
            else { prefs.edit().putLong("kidShortcutAsk", now).apply(); sm.requestPinShortcut(info, null) }
        } catch (e: Exception) { }
    }

    private fun showOwnerPhoto() {
        if (!ownerFile.exists()) return
        val bmp = android.graphics.BitmapFactory.decodeFile(ownerFile.absolutePath) ?: return
        val d = androidx.core.graphics.drawable.RoundedBitmapDrawableFactory.create(resources, bmp).apply { isCircular = true }
        findViewById<android.widget.ImageView>(R.id.owner).apply { setImageDrawable(d); visibility = View.VISIBLE }
    }

    // قايمة باللي اتنزل — بتشتغل من غير نت لأن الملفات على الموبايل نفسه
    private fun readPerms(): Array<String> =
        if (Build.VERSION.SDK_INT >= 33) arrayOf(Manifest.permission.READ_MEDIA_VIDEO, Manifest.permission.READ_MEDIA_AUDIO)
        else arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE)

    // أول مرة: نطلب إذن نشوف كل الفيديوهات في فولدر Mabrouk (حتى اللي نزلت من نسخة تانية)
    private val askRead = registerForActivityResult(androidx.activity.result.contract.ActivityResultContracts.RequestMultiplePermissions()) {
        showMyFiles(asked = true)
    }

    override fun onResume() { super.onResume(); refreshInline(); Updater.check(this, lifecycleScope) }

    // لو الإذن اترفض (أو اتدّى لبعض الفيديوهات بس): نطلبه تاني، ولو أندرويد مش هيسأل تاني نفتح إعدادات التطبيق
    private fun askReadAgain() {
        val canAsk = readPerms().any { shouldShowRequestPermissionRationale(it) }
        if (canAsk || !prefs.getBoolean("askedRead2", false)) {
            prefs.edit().putBoolean("askedRead2", true).apply()
            askRead.launch(readPerms())
        } else {
            android.widget.Toast.makeText(this, "اختار «الأذونات» ← «الصور والفيديوهات» ← «السماح بالكل»", android.widget.Toast.LENGTH_LONG).show()
            startActivity(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
        }
    }

    private data class Item(val uri: Uri, val name: String, val mime: String, val date: Long)

    private fun canRead() = readPerms().all { ContextCompat.checkSelfPermission(this, it) == PackageManager.PERMISSION_GRANTED }

    private fun queryItems(): List<Item> {
        val items = mutableListOf<Item>()
        val sources = listOf(
            MediaStore.Video.Media.EXTERNAL_CONTENT_URI to mimeOf(false),
            MediaStore.Audio.Media.EXTERNAL_CONTENT_URI to mimeOf(true),
        )
        for ((coll, mime) in sources) {
            val (sel, args) = if (Build.VERSION.SDK_INT >= 29)
                "${MediaStore.MediaColumns.RELATIVE_PATH} LIKE ?" to arrayOf("%Mabrouk%")
            else @Suppress("DEPRECATION") "${MediaStore.MediaColumns.DATA} LIKE ?" to arrayOf("%/Mabrouk/%")
            try {
                contentResolver.query(coll, arrayOf(MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.DATE_ADDED),
                    sel, args, null)?.use { c ->
                    while (c.moveToNext()) items += Item(android.content.ContentUris.withAppendedId(coll, c.getLong(0)), c.getString(1) ?: "", mime, c.getLong(2))
                }
            } catch (e: Exception) { }
        }
        return items.sortedByDescending { it.date }
    }

    // صف لكل فيديو: صورته الصغيرة + اسمه، ولما تدوس عليه يفتح (من غير نت)
    private fun buildRows(into: android.widget.LinearLayout, items: List<Item>, onOpen: () -> Unit = {}) {
        into.removeAllViews()
        val dp = resources.displayMetrics.density
        val kid = isKid()
        val tw = ((if (kid) 150 else 112) * dp).toInt(); val th = tw * 9 / 16
        for (it in items) {
            val row = android.widget.LinearLayout(this).apply {
                orientation = android.widget.LinearLayout.HORIZONTAL; gravity = android.view.Gravity.CENTER_VERTICAL
                setPadding(0, (6 * dp).toInt(), 0, (6 * dp).toInt())
                background = ContextCompat.getDrawable(context, android.R.drawable.list_selector_background)
                setOnClickListener { _ -> onOpen(); openFile(it.uri, it.mime) }
            }
            val thumb = android.widget.ImageView(this).apply {
                layoutParams = android.widget.LinearLayout.LayoutParams(tw, th)
                scaleType = android.widget.ImageView.ScaleType.CENTER_CROP
                setBackgroundColor(ContextCompat.getColor(context, R.color.navy))
                clipToOutline = true
                outlineProvider = object : android.view.ViewOutlineProvider() {
                    override fun getOutline(v: View, o: android.graphics.Outline) { o.setRoundRect(0, 0, v.width, v.height, 12 * dp) }
                }
            }
            val name = android.widget.TextView(this).apply {
                layoutParams = android.widget.LinearLayout.LayoutParams(0, android.widget.LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply { marginStart = (12 * dp).toInt() }
                text = (if (it.mime.startsWith("audio")) "🎵 " else "") + it.name.substringBeforeLast('.')
                textSize = if (kid) 17f else 14f; maxLines = if (kid) 3 else 2; ellipsize = android.text.TextUtils.TruncateAt.END
                setTextColor(ContextCompat.getColor(context, R.color.ink))
            }
            row.addView(thumb); row.addView(name); into.addView(row)
            lifecycleScope.launch {
                val bmp = withContext(Dispatchers.IO) {
                    try {
                        if (Build.VERSION.SDK_INT >= 29) contentResolver.loadThumbnail(it.uri, android.util.Size(tw, th), null)
                        else if (!it.mime.startsWith("audio")) @Suppress("DEPRECATION")
                            MediaStore.Video.Thumbnails.getThumbnail(contentResolver, android.content.ContentUris.parseId(it.uri), MediaStore.Video.Thumbnails.MINI_KIND, null)
                        else null
                    } catch (e: Exception) { null }
                }
                if (bmp != null) thumb.setImageBitmap(bmp)
                else { thumb.setImageResource(android.R.drawable.ic_media_play); thumb.scaleType = android.widget.ImageView.ScaleType.CENTER }
            }
        }
    }

    // نسخة سوسو: الفيديوهات تحت على طول في الشاشة، من غير ما تدوس على زرار
    private fun refreshInline() {
        if (!isKid()) return
        val box = findViewById<android.widget.LinearLayout>(R.id.inlineVideos)
        val title = findViewById<android.widget.TextView>(R.id.inlineTitle)
        val items = queryItems()
        findViewById<View>(R.id.inlineBox).visibility = View.VISIBLE
        if (!canRead()) {
            // من غير الإذن مش بيبان غير اللي نزل من التطبيق ده بس
            title.text = "🔓 دوسي هنا عشان كل الفيديوهات تظهر"
            title.setTextColor(ContextCompat.getColor(this, R.color.navy))
            title.setOnClickListener { askReadAgain() }
        } else {
            title.text = if (items.isEmpty()) "🐰 لسه مفيش فيديوهات" else "🐰 الفيديوهات"
            title.setOnClickListener(null)
        }
        buildRows(box, items)
    }

    private fun showMyFiles(asked: Boolean = false) {
        if (!canRead() && !asked && !prefs.getBoolean("askedRead", false)) {
            prefs.edit().putBoolean("askedRead", true).apply()
            askRead.launch(readPerms()); return
        }
        if (isKid()) { refreshInline(); return }
        val items = queryItems()
        if (!canRead()) {
            MaterialAlertDialogBuilder(this)
                .setTitle("📁 الفيديوهات اللي نزلتها")
                .setMessage("عشان تظهر كل الفيديوهات (حتى اللي نزلت قبل كده)، اسمح للتطبيق يشوف الفيديوهات.")
                .setPositiveButton("🔓 اسمح") { _, _ -> askReadAgain() }
                .setNegativeButton(if (items.isEmpty()) "بعدين" else "اعرض اللي موجود (${items.size})") { _, _ -> if (items.isNotEmpty()) showList(items) }
                .show()
            return
        }
        if (items.isEmpty()) {
            MaterialAlertDialogBuilder(this)
                .setTitle("📁 الفيديوهات اللي نزلتها").setMessage("لسه مفيش حاجة نزلت.").setPositiveButton("تمام", null).show()
            return
        }
        showList(items)
    }

    private fun showList(items: List<Item>) {
        val dp = resources.displayMetrics.density
        val list = android.widget.LinearLayout(this).apply { orientation = android.widget.LinearLayout.VERTICAL; setPadding((12 * dp).toInt(), (8 * dp).toInt(), (12 * dp).toInt(), (8 * dp).toInt()) }
        var dlg: androidx.appcompat.app.AlertDialog? = null
        buildRows(list, items) { dlg?.dismiss() }
        dlg = MaterialAlertDialogBuilder(this)
            .setTitle("📁 الفيديوهات اللي نزلتها (${items.size})")
            .setView(android.widget.ScrollView(this).apply { addView(list) })
            .setNegativeButton("اقفل", null)
            .show()
    }

    // زرار «افتح» و«الفيديوهات» كبار وعليهم أرنب، و«نزّل» زرار دهبي مدوّر حلو
    private fun kidStyle() {
        if (!isKid()) return
        val dp = resources.displayMetrics.density
        status.textSize = 19f
        // الشاشة بسيطة: مربع اللينك (والصق جوّاه) والجودة بخط كبير وزرار التنزيل
        for (v in listOf(R.id.step1, R.id.step2, R.id.paste)) findViewById<View>(v).visibility = View.GONE
        for (i in 0 until quality.childCount) (quality.getChildAt(i) as Chip).apply { textSize = 19f; chipMinHeight = 48 * dp }
        findViewById<com.google.android.material.textfield.TextInputLayout>(R.id.urlBox).apply {
            endIconMode = com.google.android.material.textfield.TextInputLayout.END_ICON_CUSTOM
            endIconDrawable = ContextCompat.getDrawable(context, R.drawable.ic_paste)
            endIconContentDescription = "الصق"
            setEndIconOnClickListener { pasteLink() }
            hint = "📋 دوس هنا والصق اللينك"
        }
        val rabbit = R.drawable.kid_rabbit
        findViewById<MaterialButton>(R.id.open).apply {
            setIconResource(rabbit); iconTint = null; iconSize = (56 * dp).toInt()
            iconGravity = MaterialButton.ICON_GRAVITY_TEXT_START
            textSize = 22f; minHeight = (88 * dp).toInt()
        }
        findViewById<MaterialButton>(R.id.share).apply { textSize = 13f }
        findViewById<MaterialButton>(R.id.download).apply {
            text = ""; icon = ContextCompat.getDrawable(context, android.R.drawable.stat_sys_download_done)
            // لون التنزيل الطبيعي: أخضر، والأيقونة بيضا
            backgroundTintList = android.content.res.ColorStateList.valueOf(ContextCompat.getColor(context, R.color.progress_green))
            iconTint = android.content.res.ColorStateList.valueOf(android.graphics.Color.WHITE)
            iconSize = (40 * dp).toInt(); iconPadding = 0; iconGravity = MaterialButton.ICON_GRAVITY_TEXT_START
            cornerRadius = (44 * dp).toInt(); elevation = 6 * dp
            strokeColor = android.content.res.ColorStateList.valueOf(android.graphics.Color.WHITE); strokeWidth = (4 * dp).toInt()
            (layoutParams as android.widget.LinearLayout.LayoutParams).apply {
                width = (88 * dp).toInt(); height = (88 * dp).toInt(); gravity = android.view.Gravity.CENTER_HORIZONTAL
            }.also { layoutParams = it }
            insetTop = 0; insetBottom = 0; setPadding(0, 0, 0, 0)
        }
        // الفيديوهات بتظهر تحت على طول، فالزرار مش محتاجينه
        findViewById<MaterialButton>(R.id.myVideos).visibility = View.GONE
        showMyFiles()
    }
}
