# Packs the built program and ffmpeg into the download zip.
# The program inside gets an Arabic name; zipfile stores it as UTF-8 so Windows shows it correctly.
import zipfile

with zipfile.ZipFile("VideoDownloader-Windows.zip", "w", zipfile.ZIP_DEFLATED) as z:
    z.write("dist/VideoDownloader.exe", "مبروك.exe")
    z.write("ffmpeg.exe", "ffmpeg.exe")
print("ok")
