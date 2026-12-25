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
    private var asked = false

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
        if (asked && !manual) return
        asked = true
        scope.launch {
            val info = withContext(Dispatchers.IO) {
                try { JSONObject(open(BASE + "version.json?t=" + System.currentTimeMillis()).inputStream.bufferedReader().readText()) }
                catch (e: Exception) { null }
            } ?: return@launch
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
                    asked = false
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
            val uri = FileProvider.getUriForFile(a, a.packageName + ".files", f)
            a.startActivity(
                Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            )
        }
    }
}
