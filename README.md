# تنزيل فيديوهات مبروك 🎬

برنامج مجاني لتنزيل الفيديوهات من **يوتيوب**: فيديو، قائمة تشغيل، أو قناة كاملة. وكمان بينزّل من أكتر من 1000 موقع تاني
(فيسبوك، X/تويتر، إنستجرام، تيك توك، فيميو، ...) باستخدام [yt-dlp](https://github.com/yt-dlp/yt-dlp).

## ⬇ التنزيل (ويندوز)
نزّل **VideoDownloader-Windows.zip** من صفحة [Releases](../../releases/latest)، وفكه، وشغّل `VideoDownloader.exe`.
الملف فيه البرنامج وffmpeg، ومش محتاج تثبيت.

> لو ويندوز ظهّر تحذير «Windows protected your PC»: دوس **More info** وبعدين **Run anyway**.

## المميزات
- اختيار الجودة: أفضل / 1080 / 720 / 480 / 360 / صوت MP3
- تنزيل القوائم والقنوات كاملة، في مجلد باسم القائمة والملفات مترقمة
- مابيعيدش تنزيل اللي نزل قبل كده، ولو التنزيل اتقطع بيكمّل
- تنزيل الترجمة (عربي/إنجليزي)
- فلتر دائم بيرفض المحتوى الإباحي وغير اللائق: المواقع الإباحية المعروفة، والفيديوهات المصنفة +18، والعناوين الصريحة
- زرار إيقاف، وشريط تقدم فيه السرعة والوقت المتبقي

## التشغيل من الكود (ويندوز / ماك / لينكس)
```bash
pip install -U -r requirements.txt
python video_downloader.py
```
ومن سطر الأوامر:
```bash
python video_downloader.py -q 720p "رابط الفيديو أو القائمة"
python video_downloader.py -a "الرابط"          # صوت MP3
python video_downloader.py -f links.txt -o D:\Videos
```
ثبّت ffmpeg عشان تاخد أعلى جودة وتقدر تحوّل لـ MP3: `winget install ffmpeg` أو `brew install ffmpeg` أو `sudo apt install ffmpeg`.

## إصدار جديد
أي تعديل يترفع على `main` بيخلي GitHub Actions يبني ملف exe بآخر نسخة من yt-dlp وينشره في Releases.
وممكن تشغّل البناء يدوي من تبويب **Actions** ← **Build Windows exe** ← **Run workflow**، عشان تحدّث yt-dlp من غير ما تغيّر الكود.

---
نزّل بس المحتوى اللي من حقك تنزّله، والتزم بشروط استخدام كل موقع.
