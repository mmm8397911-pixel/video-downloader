plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// رقم النسخة بييجي من GitHub وقت البناء
val vCode = (System.getenv("APP_VERSION_CODE") ?: "1").toInt()
val vName = System.getenv("APP_VERSION_NAME") ?: "1.0.0"

android {
    if (project.findProperty("private") != null) {
        sourceSets.getByName("main").res.srcDir("src/private/res")
    }
    namespace = "com.mabrouk.video"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.mabrouk.video"
        // نسخة خاصة (مثلاً لسوسو): -Pprivate=soso — تطبيق منفصل ومابيتحدّثش من الموقع
        val priv = project.findProperty("private") as String?
        priv?.let { applicationIdSuffix = ".$it" }
        // النسخة الخاصة اسمها مختلف عشان تتفرق عن العامة على الشاشة
        // أيقونة النسخة الخاصة (صورة) بتتحط في src/private ومابتترفعش
        manifestPlaceholders["appIcon"] = if (priv == "soso") "@mipmap/ic_soso" else "@mipmap/ic_launcher"
        manifestPlaceholders["appLabel"] = if (priv == "soso") "مبروك 🐰 سوسو" else if (priv != null) "مبروك ($priv)" else "@string/app_name"
        minSdk = 24
        targetSdk = 34
        versionCode = vCode
        versionName = vName
    }

    splits {
        abi {
            isEnable = true
            reset()
            include("arm64-v8a", "armeabi-v7a")
            isUniversalApk = false
        }
    }

    signingConfigs {
        create("release") {
            val ks = System.getenv("SIGN_KEYSTORE")
            if (ks != null && file(ks).exists()) {
                storeFile = file(ks)
                storePassword = System.getenv("SIGN_STORE_PASSWORD")
                keyAlias = System.getenv("SIGN_KEY_ALIAS")
                keyPassword = System.getenv("SIGN_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            val rel = signingConfigs.getByName("release")
            signingConfig = if (rel.storeFile != null) rel else signingConfigs.getByName("debug")
        }
    }

    packaging {
        // مكتبة التنزيل محتاجة الملفات دي تتفك على الموبايل
        jniLibs { useLegacyPackaging = true }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("io.github.junkfood02.youtubedl-android:library:0.18.1")
    implementation("io.github.junkfood02.youtubedl-android:ffmpeg:0.18.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}
