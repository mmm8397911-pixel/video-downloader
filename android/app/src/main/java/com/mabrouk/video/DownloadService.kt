package com.mabrouk.video

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat

/** بيشتغل طول ما فيه تنزيل بس: بيعرّف الموبايل إن فيه شغل، فمايقفلش التطبيق في نص التنزيل. */
class DownloadService : Service() {
    companion object {
        fun set(c: Context, on: Boolean) {
            val i = Intent(c, DownloadService::class.java)
            // لو الموبايل رفض، التنزيل بيكمّل عادي والتطبيق مفتوح.
            // startService العادية كفاية (التطبيق قدام المستخدم)، ومابتقفلش التطبيق لو التنزيل وقف في نفس اللحظة
            runCatching { if (on) c.startService(i) else c.stopService(i) }
        }
    }

    private var lock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (Build.VERSION.SDK_INT >= 26) getSystemService(NotificationManager::class.java)
            .createNotificationChannel(NotificationChannel("dl", "التنزيل", NotificationManager.IMPORTANCE_LOW))
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val n: Notification = NotificationCompat.Builder(this, "dl")
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle("بينزّل الفيديو…").setContentIntent(open).setOngoing(true).build()
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC) else startForeground(1, n)
        } catch (e: Exception) { stopSelf(); return START_NOT_STICKY }
        if (lock == null) lock = getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mabrouk:dl").apply { setReferenceCounted(false); acquire(3 * 3600 * 1000L) }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        lock?.let { if (it.isHeld) it.release() }
        lock = null
        super.onDestroy()
    }
}
