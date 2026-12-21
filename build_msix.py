"""بيجهّز ملف MSIX لنسخة PDF بس عشان تترفع على متجر مايكروسوفت.
المتجر بيوقّع الملف بنفسه، فمش محتاجين شهادة توقيع.

بيقرا من متغيرات البيئة (من صفحة Product identity في Partner Center):
  MSIX_IDENTITY_NAME, MSIX_PUBLISHER, MSIX_PUBLISHER_NAME, MSIX_VERSION
"""
import glob
import os
import shutil
import subprocess
import sys

from PIL import Image

NAME = os.environ.get("MSIX_IDENTITY_NAME") or "Mabrouk.PDF"
PUBLISHER = os.environ.get("MSIX_PUBLISHER") or "CN=Mabrouk"
PUBLISHER_NAME = os.environ.get("MSIX_PUBLISHER_NAME") or "Mabrouk"
DISPLAY = os.environ.get("MSIX_DISPLAY_NAME") or "مبروك لتحويل الصور بي دي إف"
VERSION = os.environ.get("MSIX_VERSION") or "1.0.0.0"

ROOT = "msix_root"
shutil.rmtree(ROOT, ignore_errors=True)
shutil.copytree("dist/MabroukPDF", os.path.join(ROOT, "MabroukPDF"))
os.makedirs(os.path.join(ROOT, "Assets"))

icon = Image.open("assets/icon.png").convert("RGBA").crop((40, 40, 984, 984))


def logo(name, w, h, pad=0.0):
    canvas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    s = int(min(w, h) * (1 - pad))
    canvas.alpha_composite(icon.resize((s, s), Image.LANCZOS), ((w - s) // 2, (h - s) // 2))
    canvas.save(os.path.join(ROOT, "Assets", name))


logo("StoreLogo.png", 50, 50)
logo("Square44x44Logo.png", 44, 44)
logo("Square44x44Logo.targetsize-256_altform-unplated.png", 256, 256)
logo("Square150x150Logo.png", 150, 150, 0.25)
logo("Wide310x150Logo.png", 310, 150, 0.2)

manifest = f'''<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
         xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
         xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
         IgnorableNamespaces="uap rescap">
  <Identity Name="{NAME}" Publisher="{PUBLISHER}" Version="{VERSION}" ProcessorArchitecture="x64" />
  <Properties>
    <DisplayName>{DISPLAY}</DisplayName>
    <PublisherDisplayName>{PUBLISHER_NAME}</PublisherDisplayName>
    <Logo>Assets\\StoreLogo.png</Logo>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.17763.0" MaxVersionTested="10.0.22621.0" />
  </Dependencies>
  <Resources>
    <Resource Language="ar-EG" />
  </Resources>
  <Applications>
    <Application Id="MabroukPDF" Executable="MabroukPDF\\MabroukPDF.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements DisplayName="مبروك" Description="{DISPLAY}"
                          BackgroundColor="transparent"
                          Square150x150Logo="Assets\\Square150x150Logo.png"
                          Square44x44Logo="Assets\\Square44x44Logo.png">
        <uap:DefaultTile Wide310x150Logo="Assets\\Wide310x150Logo.png" />
      </uap:VisualElements>
    </Application>
  </Applications>
  <Capabilities>
    <rescap:Capability Name="runFullTrust" />
  </Capabilities>
</Package>
'''
with open(os.path.join(ROOT, "AppxManifest.xml"), "w", encoding="utf-8") as f:
    f.write(manifest)

if sys.platform.startswith("win"):
    tools = sorted(glob.glob(r"C:\Program Files (x86)\Windows Kits\10\bin\*\x64\makeappx.exe"))
    if not tools:
        sys.exit("makeappx.exe مش موجود")
    os.makedirs("out", exist_ok=True)
    subprocess.check_call([tools[-1], "pack", "/o", "/d", ROOT, "/p", r"out\Mabrouk-PDF-Store.msix"])
    print("ok: out\\Mabrouk-PDF-Store.msix")
else:
    print("manifest ready in", ROOT)
