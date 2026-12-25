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
import java.io.File
import kotlin.coroutines.resume

class MainActivity : AppCompatActivity() {

    // نفس اختيارات برنامج الكمبيوتر: الاسم -> (صيغة yt-dlp، صوت بس؟)
    private val qualities = linkedMapOf(
        "أفضل جودة" to ("bv*[ext=mp4]+ba[ext=m4a]/bv*+ba/b" to false),
        "1080p" to ("bv*[height<=1080][ext=mp4]+ba[ext=m4a]/bv*[height<=1080]+ba/b[height<=1080]/b" to false),
        "720p" to ("bv*[height<=720][ext=mp4]+ba[ext=m4a]/bv*[height<=720]+ba/b[height<=720]/b" to false),
        "480p" to ("bv*[height<=480][ext=mp4]+ba[ext=m4a]/bv*[height<=480]+ba/b[height<=480]/b" to false),
        "360p" to ("bv*[height<=360][ext=mp4]+ba[ext=m4a]/bv*[height<=360]+ba/b[height<=360]/b" to false),
        "🎵 صوت MP3" to ("ba/b" to true),
    )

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
    private val processId = "mabrouk-dl"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        url = findViewById(R.id.url)
        quality = findViewById(R.id.quality)
        download = findViewById(R.id.download)
        progress = findViewById(R.id.progress)
        status = findViewById(R.id.status)
        actions = findViewById(R.id.actions)
        cancel = findViewById(R.id.cancel)
        version = findViewById(R.id.version)
        updateEngine = findViewById(R.id.updateEngine)

        val saved = prefs.getString("quality", "أفضل جودة")
        for (name in qualities.keys) {
            val c = Chip(this).apply {
                text = name
                isCheckable = true
                isChecked = name == saved
                id = View.generateViewId()
                tag = name
            }
            quality.addView(c)
        }
        if (quality.checkedChipId == View.NO_ID) (quality.getChildAt(0) as Chip).isChecked = true

        findViewById<MaterialButton>(R.id.paste).setOnClickListener { pasteLink() }
        download.setOnClickListener { startDownload() }
        cancel.setOnClickListener {
            YoutubeDL.getInstance().destroyProcessById(processId)
            setStatus("اتوقّف التنزيل.")
        }
        findViewById<MaterialButton>(R.id.open).setOnClickListener { openResult() }
        findViewById<MaterialButton>(R.id.share).setOnClickListener { shareResult() }
        updateEngine.setOnClickListener { updateEngineNow(manual = true) }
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
        val qName = chip?.tag as? String ?: "أفضل جودة"
        prefs.edit().putString("quality", qName).apply()
        val (fmt, audio) = qualities.getValue(qName)

        actions.visibility = View.GONE
        setBusy(true)
        progress.isIndeterminate = true
        setStatus("⏳ بيجهّز… (أول مرة بتاخد ثواني)")

        lifecycleScope.launch {
            val tmp = File(cacheDir, "dl").apply { deleteRecursively(); mkdirs() }
            try {
                withContext(Dispatchers.IO) { App.ready.await() }
                // نتأكد من الفيديو قبل التنزيل (حدود الأمان)
                setStatus("🔍 بيتأكد من الفيديو…")
                val info = withContext(Dispatchers.IO) {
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
                    addOption("--no-playlist")
                    addOption("--no-mtime")
                    addOption("-o", File(tmp, "%(title).80B.%(ext)s").absolutePath)
                    if (audio) {
                        addOption("-x"); addOption("--audio-format", "mp3"); addOption("--audio-quality", "192K")
                    } else addOption("--merge-output-format", "mp4")
                }
                withContext(Dispatchers.IO) {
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
                val file = tmp.listFiles()?.filter { it.isFile && !it.name.endsWith(".part") }?.maxByOrNull { it.length() }
                    ?: throw IllegalStateException("no file")
                progress.isIndeterminate = true
                setStatus("💾 بيحفظ في الموبايل…")
                val uri = withContext(Dispatchers.IO) { save(file, audio) }
                lastUri = uri
                lastMime = mimeOf(audio)
                setStatus(if (audio) "✔ الصوت اتحفظ في الموسيقى (فولدر Mabrouk)\n${file.name}"
                          else "✔ الفيديو اتحفظ في الاستوديو (فولدر Mabrouk)\n${file.name}", ok = true)
                actions.visibility = View.VISIBLE
            } catch (e: YoutubeDL.CanceledException) {
                setStatus("اتوقّف التنزيل.")
            } catch (e: Exception) {
                setStatus(explain(e.message.orEmpty()), error = true)
            } finally {
                tmp.deleteRecursively()
                setBusy(false)
            }
        }
    }

    // نترجم رسايل الغلط لكلام مفهوم
    private fun explain(m: String): String {
        val s = m.lowercase()
        return when {
            "unsupported url" in s -> "اللينك ده مش مدعوم. اتأكد إنه لينك فيديو."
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
        if (engineUpdating) return
        engineUpdating = true
        updateEngine.isEnabled = false
        if (manual) setStatus("🔄 بيحدّث محرك التنزيل…")
        lifecycleScope.launch {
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

    // الصورة بتظهر في النسخة الخاصة بس (النسخة العامة مفيهاش صورة)
    private fun showOwnerPhoto() {
        val id = resources.getIdentifier("owner_photo", "drawable", packageName)
        if (id == 0) return
        val bmp = android.graphics.BitmapFactory.decodeResource(resources, id) ?: return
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

    private fun showMyFiles(asked: Boolean = false) {
        val missing = readPerms().filter { ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED }
        if (missing.isNotEmpty() && !asked && !prefs.getBoolean("askedRead", false)) {
            prefs.edit().putBoolean("askedRead", true).apply()
            askRead.launch(missing.toTypedArray()); return
        }
        data class Item(val uri: Uri, val name: String, val mime: String, val date: Long)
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
        items.sortByDescending { it.date }
        if (items.isEmpty()) {
            MaterialAlertDialogBuilder(this)
                .setTitle("📁 الفيديوهات اللي نزلتها").setMessage("لسه مفيش حاجة نزلت.").setPositiveButton("تمام", null).show()
            return
        }
        val labels = items.map { (if (it.mime.startsWith("audio")) "🎵 " else "🎬 ") + it.name.substringBeforeLast('.') }.toTypedArray()
        MaterialAlertDialogBuilder(this)
            .setTitle("📁 الفيديوهات اللي نزلتها (${items.size})")
            .setItems(labels) { _, i -> openFile(items[i].uri, items[i].mime) }
            .setNegativeButton("اقفل", null)
            .show()
    }

    // نسخة سوسو: زرار «افتح» كبير وعليه أرنب، و«ابعته» و«نزّل» أصغر شوية
    private fun kidStyle() {
        val id = resources.getIdentifier("kid_rabbit", "drawable", packageName)
        if (id == 0) return
        val dp = resources.displayMetrics.density
        findViewById<MaterialButton>(R.id.open).apply {
            setIconResource(id); iconTint = null; iconSize = (56 * dp).toInt()
            iconGravity = MaterialButton.ICON_GRAVITY_TEXT_START
            textSize = 22f; minHeight = (88 * dp).toInt()
        }
        findViewById<MaterialButton>(R.id.share).apply { textSize = 13f }
        // «نزّل» أيقونة صغيرة في النص
        findViewById<MaterialButton>(R.id.download).apply {
            text = "⬇"; textSize = 26f
            (layoutParams as android.widget.LinearLayout.LayoutParams).apply {
                width = (84 * dp).toInt(); height = (64 * dp).toInt(); gravity = android.view.Gravity.CENTER_HORIZONTAL
            }.also { layoutParams = it }
        }
        // «الفيديوهات اللي نزلتها» كبير وعليه أرنب
        findViewById<MaterialButton>(R.id.myVideos).apply {
            setIconResource(id); iconTint = null; iconSize = (52 * dp).toInt()
            iconGravity = MaterialButton.ICON_GRAVITY_TEXT_START
            textSize = 18f; layoutParams = layoutParams.apply { height = (84 * dp).toInt() }
        }
    }
}
