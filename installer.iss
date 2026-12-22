; ملف التثبيت: بيعمل ملف واحد Mabrouk-Setup.exe
; الناس بتدوس عليه مرتين، والبرنامج بيتثبت وأيقونة «مبروك» بتظهر على سطح المكتب.
#define AppVer GetEnv("APP_VERSION")

[Setup]
AppId={{8E3C2B7A-5D41-4C9E-9A57-6B1F0D2E4A31}
AppName=مبروك لتنزيل الفيديوهات وتحويل الصور بي دي إف
AppVersion={#AppVer}
AppPublisher=مبروك
DefaultDirName={localappdata}\Programs\Mabrouk
DefaultGroupName=مبروك
PrivilegesRequired=lowest
DisableWelcomePage=yes
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableReadyPage=yes
OutputDir=out
OutputBaseFilename=Mabrouk-Setup
SetupIconFile=assets\icon.ico
UninstallDisplayIcon={app}\مبروك.exe
UninstallDisplayName=مبروك
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=force
RestartApplications=no
CloseApplicationsFilter=*.exe

[LangOptions]
RightToLeft=yes

[Messages]
SetupWindowTitle=تثبيت مبروك
ButtonNext=التالي
ButtonInstall=تثبيت
ButtonBack=رجوع
ButtonCancel=إلغاء
ButtonFinish=إنهاء
ButtonYes=نعم
ButtonNo=لا
WizardInstalling=جاري التثبيت
InstallingLabel=استنى ثواني، البرنامج بيتثبت...
StatusExtractFiles=بيفك الملفات...
StatusCreateIcons=بيعمل الأيقونات...
FinishedHeadingLabel=تم التثبيت بنجاح 🎉
FinishedLabel=البرنامج اتثبت، وهتلاقي أيقونة «مبروك» على سطح المكتب.
FinishedLabelNoIcons=البرنامج اتثبت.
ClickFinish=دوس «إنهاء».
ExitSetupTitle=إلغاء التثبيت
ClosingApplicationsLabel=بيقفل النسخة القديمة من البرنامج...
ExitSetupMessage=التثبيت لسه ما خلصش. عايز تخرج؟
ConfirmUninstall=عايز تمسح مبروك من الجهاز؟
UninstalledAll=مبروك اتمسح من الجهاز.

[Files]
; البرنامج متثبت كفولدر جاهز (مش بيفك نفسه في Temp كل مرة)
Source: "dist\Mabrouk\Mabrouk.exe"; DestDir: "{app}"; DestName: "مبروك.exe"; Flags: ignoreversion
Source: "dist\Mabrouk\_internal\*"; DestDir: "{app}\_internal"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "ffmpeg.exe"; DestDir: "{app}"; Flags: ignoreversion

[InstallDelete]
; نشيل ملفات النسخة القديمة من الفولدر الداخلي قبل ما نحط الجديدة
Type: filesandordirs; Name: "{app}\_internal"

[Icons]
Name: "{autodesktop}\مبروك"; Filename: "{app}\مبروك.exe"
Name: "{group}\مبروك"; Filename: "{app}\مبروك.exe"
Name: "{group}\مسح مبروك"; Filename: "{uninstallexe}"

[Run]
Filename: "{app}\مبروك.exe"; Description: "افتح مبروك دلوقتي"; Flags: nowait postinstall skipifsilent
; التحديث التلقائي: لو المستخدم داس «حدّث دلوقتي» البرنامج يفتح تاني لوحده
Filename: "{app}\مبروك.exe"; Flags: nowait; Check: ShouldRelaunch

[Code]
// قبل التثبيت: نقفل «مبروك» لو مفتوح (البرنامج بيشتغل كعمليتين، فنقفلهم الاتنين)
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Code: Integer;
begin
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /T /IM "مبروك.exe"', '', SW_HIDE, ewWaitUntilTerminated, Code);
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /T /IM "VideoDownloader.exe"', '', SW_HIDE, ewWaitUntilTerminated, Code);
  Sleep(1500);
  Result := '';
end;

function ShouldRelaunch: Boolean;
begin
  Result := ExpandConstant('{param:RELAUNCH|0}') = '1';
end;
