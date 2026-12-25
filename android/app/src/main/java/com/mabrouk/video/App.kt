package com.mabrouk.video

import android.app.Application
import com.yausername.ffmpeg.FFmpeg
import com.yausername.youtubedl_android.YoutubeDL
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async

class App : Application() {
    companion object {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
        // تجهيز محرك التنزيل أول ما التطبيق يفتح (أول مرة بياخد ثواني)
        lateinit var ready: Deferred<Unit>
    }

    override fun onCreate() {
        super.onCreate()
        ready = scope.async {
            YoutubeDL.getInstance().init(this@App)
            FFmpeg.getInstance().init(this@App)
        }
    }
}
