package com.mabrouk.video

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.appcompat.app.AlertDialog
import androidx.core.content.FileProvider
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.material.progressindicator.LinearProgressIndicator
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

// التحديث من الموقع: زي برنامج الكمبيوتر، أي نسخة جديدة بتظهرلك جوه التطبيق
object Updater {
    private const val BASE = "https://github.com/mmm8397911-pixel/video-downloader/releases/download/android/"
    private var lastCheck = 0L

    private fun currentCode(a: Activity): Long {
        val pi = a.packageManager.getPackageInfo(a.packageName, 0)
        @Suppress("DEPRECATION")
        return if (Build.VERSION.SDK_INT >= 28) pi.longVersionCode else pi.versionCode.toLong()
    }

    private fun apkName(): String =
        if (Build.SUPPORTED_ABIS.firstOrNull() == "arm64-v8a") "Mabrouk-Video-Android.apk" else "Mabrouk-Video-Android-32bit.apk"

    private fun open(url: String): HttpURLConnection {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 15000; c.readTimeout = 30000
        c.instanceFollowRedirects = true
        c.setRequestProperty("User-Agent", "MabroukVideo")
        return c
    }

    fun check(a: Activity, scope: CoroutineScope, manual: Boolean = false, onNone: (() -> Unit)? = null) {
        // أوتوماتيك: مرة كل 10 دقايق بالكتير (عشان لو التطبيق فضل مفتوح في الخلفية يبان التحديث برضه)
        val now = System.currentTimeMillis()
        if (!manual && now - lastCheck < 10 * 60 * 1000L) return
        lastCheck = now
        scope.launch {
            val info = withContext(Dispatchers.IO) {
                try { JSONObject(open(BASE + "version.json?t=" + System.currentTimeMillis()).inputStream.bufferedReader().readText()) }
                catch (e: Exception) { null }
            } ?: run { onNone?.invoke(); return@launch }
            val code = info.optLong("code", 0)
            val name = info.optString("name", "")
            if (code <= currentCode(a)) { onNone?.invoke(); return@launch }
            if (a.isFinishing) return@launch
            MaterialAlertDialogBuilder(a)
                .setTitle("🎉 تحديث جديد من محمد مبروك")
                .setMessage("النسخة $name من «مبروك فيديو» نزلت.\nبرامج مبروك • محمد مبروك\nحدّث دلوقتي عشان تاخد آخر التصليحات.")
                .setPositiveButton("⬇ حدّث") { _, _ -> download(a, scope) }
                .setNegativeButton("بعدين", null)
                .show()
        }
    }

    private fun download(a: Activity, scope: CoroutineScope) {
        // أول مرة: لازم الموبايل يسمح للتطبيق إنه يثبّت التحديث
        if (Build.VERSION.SDK_INT >= 26 && !a.packageManager.canRequestPackageInstalls()) {
            MaterialAlertDialogBuilder(a)
                .setTitle("خطوة واحدة أول مرة")
                .setMessage("عشان التطبيق يقدر يحدّث نفسه، فعّل «السماح من هذا المصدر» في الشاشة الجاية، وارجع دوس «حدّث» تاني.")
                .setPositiveButton("تمام") { _, _ ->
                    a.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.packageName)))
                    lastCheck = 0L
                }
                .show()
            return
        }
        val bar = LinearProgressIndicator(a).apply { isIndeterminate = true; setPadding(48, 24, 48, 24) }
        val dlg: AlertDialog = MaterialAlertDialogBuilder(a)
            .setTitle("⬇ بينزّل التحديث…").setView(bar).setCancelable(false).show()
        scope.launch {
            val f = withContext(Dispatchers.IO) {
                // لو النت فصل في النص، بيكمّل من المكان اللي وقف عنده (لحد 8 مرات)
                val dir = File(a.cacheDir, "updates").apply { deleteRecursively(); mkdirs() }
                val out = File(dir, "update.apk")
                var total = -1L
                var ok = false
                for (attempt in 1..8) {
                    try {
                        val c = open(BASE + apkName())
                        c.readTimeout = 60000
                        val have = out.length()
                        if (have > 0) c.setRequestProperty("Range", "bytes=$have-")
                        val code = c.responseCode
                        val append = have > 0 && code == 206
                        if (!append && have > 0) out.delete()
                        if (total < 0 || !append) total = (if (append) have else 0L) + c.contentLengthLong
                        c.inputStream.use { inp ->
                            java.io.FileOutputStream(out, append).use { o ->
                                val buf = ByteArray(64 * 1024)
                                var done = out.length()
                                while (true) {
                                    val n = inp.read(buf); if (n < 0) break
                                    o.write(buf, 0, n); done += n
                                    if (total > 0) withContext(Dispatchers.Main) {
                                        bar.isIndeterminate = false; bar.setProgressCompat((done * 100 / total).toInt(), true)
                                    }
                                }
                            }
                        }
                        if (total <= 0 || out.length() >= total) { ok = true; break }
                    } catch (e: Exception) {
                        withContext(Dispatchers.Main) { dlg.setTitle("⏳ النت فصل… بيكمّل تاني ($attempt)") }
                        kotlinx.coroutines.delay(3000L * attempt)
                    }
                }
                if (ok) out else null
            }
            dlg.dismiss()
            if (f == null) {
                MaterialAlertDialogBuilder(a).setMessage("مقدرناش ننزّل التحديث. اتأكد من النت وجرّب تاني.").setPositiveButton("تمام", null).show()
                return@launch
            }
            // شاشة التثبيت بتاعة الموبايل بتتفتح من جوه التطبيق وهو قدامك، فمش بتتمنع
            MaterialAlertDialogBuilder(a)
                .setTitle("✔ التحديث نزل")
                .setMessage("دوس «ثبّت دلوقتي»، وبعدين «تحديث» في الشاشة اللي هتظهر.\nالفيديوهات والصورة مش هيتمسحوا.")
                .setCancelable(false)
                .setPositiveButton("ثبّت دلوقتي") { _, _ ->
                    try { openInstaller(a, f) } catch (e: Exception) { if (!installSession(a, f)) {
                        MaterialAlertDialogBuilder(a).setMessage("مقدرناش نفتح التثبيت. جرّب تاني.").setPositiveButton("تمام", null).show() } }
                }
                .setNegativeButton("بعدين", null)
                .show()
        }
    }

    // الطريقة العادية: شاشة التثبيت بتاعة الموبايل
    fun openInstaller(a: android.content.Context, f: File) {
        val uri = FileProvider.getUriForFile(a, a.packageName + ".files", f)
        a.startActivity(
            Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        )
    }

    // التطبيق بيثبّت التحديث بنفسه. أول مرة الموبايل بيسأل، وبعد كده (أندرويد 12+) بيتحدّث لوحده
    private fun installSession(a: Activity, f: File): Boolean = try {
        val pi = a.packageManager.packageInstaller
        val params = android.content.pm.PackageInstaller.SessionParams(android.content.pm.PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        params.setAppPackageName(a.packageName)
        if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(android.content.pm.PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        val id = pi.createSession(params)
        pi.openSession(id).use { s ->
            s.openWrite("update.apk", 0, f.length()).use { o -> f.inputStream().use { it.copyTo(o) }; s.fsync(o) }
            val flags = android.app.PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) android.app.PendingIntent.FLAG_MUTABLE else 0)
            val pending = android.app.PendingIntent.getBroadcast(a, id,
                Intent(a, InstallReceiver::class.java).putExtra("apk", f.absolutePath), flags)
            s.commit(pending.intentSender)
        }
        true
    } catch (e: Exception) { false }
}

// نتيجة التثبيت: لو محتاج تأكيد نفتح شاشة التأكيد، ولو فشل نرجع للطريقة العادية
class InstallReceiver : android.content.BroadcastReceiver() {
    override fun onReceive(c: android.content.Context, i: Intent) {
        when (i.getIntExtra(android.content.pm.PackageInstaller.EXTRA_STATUS, -999)) {
            android.content.pm.PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                @Suppress("DEPRECATION")
                val confirm = (if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
                               else i.getParcelableExtra(Intent.EXTRA_INTENT)) ?: return
                c.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
            android.content.pm.PackageInstaller.STATUS_SUCCESS -> { }
            android.content.pm.PackageInstaller.STATUS_FAILURE_ABORTED -> { } // الشخص داس «إلغاء»
            else -> i.getStringExtra("apk")?.let { p -> File(p).takeIf { it.exists() }?.let {
                try { Updater.openInstaller(c, it) } catch (e: Exception) { }
            } }
        }
    }
}
