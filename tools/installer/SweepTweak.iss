; SweepTweak Desktop installer (Inno Setup 6+)
#ifndef AppVersion
  #define AppVersion "1.4.0"
#endif
#ifndef SourceDir
  #define SourceDir "..\..\dist\SweepTweak-v" + AppVersion
#endif
#ifndef OutputDir
  #define OutputDir "..\..\dist"
#endif
#ifndef InstallerAssets
  #define InstallerAssets "."
#endif

#define AppName "SweepTweak"
#define WebView2ClientGuid "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"

[Setup]
AppId={{F0F6B0E2-7C6F-4B3D-9DA4-7B5DAF4E21B1}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher=SweepTweak
AppPublisherURL=https://github.com/awesomesekai/SweepTweak
AppSupportURL=https://github.com/awesomesekai/SweepTweak/issues
AppUpdatesURL=https://github.com/awesomesekai/SweepTweak/releases
DefaultDirName={autopf}\SweepTweak
DefaultGroupName=SweepTweak
DisableProgramGroupPage=yes
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir={#OutputDir}
OutputBaseFilename=SweepTweak-v{#AppVersion}-Setup
SetupIconFile={#SourceDir}\runtime\web\favicon.ico
UninstallDisplayIcon={app}\runtime\web\favicon.ico
UninstallDisplayName={#AppName} {#AppVersion}
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
RestartApplications=no
VersionInfoVersion={#AppVersion}.0
VersionInfoProductVersion={#AppVersion}
VersionInfoProductName=SweepTweak
VersionInfoDescription=SweepTweak {#AppVersion} Setup
#ifdef SigningEnabled
SignTool=st
#endif

[Languages]
Name: "russian"; MessagesFile: "compiler:Languages\Russian.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[InstallDelete]
Type: files; Name: "{userprograms}\SweepTweak.lnk"
Type: files; Name: "{userdesktop}\SweepTweak.lnk"

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#InstallerAssets}\MicrosoftEdgeWebView2Setup.exe"; DestDir: "{tmp}"; Flags: deleteafterinstall; Check: NeedWebView2
Source: "{#InstallerAssets}\windowsdesktop-runtime-8.0.34-win-x64.exe"; DestDir: "{tmp}"; Flags: deleteafterinstall; Check: NeedDotNet8

[Icons]
Name: "{group}\SweepTweak"; Filename: "{app}\SweepTweak.Desktop.exe"; WorkingDir: "{app}"; IconFilename: "{app}\runtime\web\favicon.ico"
Name: "{group}\{cm:UninstallProgram,SweepTweak}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\SweepTweak"; Filename: "{app}\SweepTweak.Desktop.exe"; WorkingDir: "{app}"; IconFilename: "{app}\runtime\web\favicon.ico"; Tasks: desktopicon

[Run]
Filename: "{tmp}\windowsdesktop-runtime-8.0.34-win-x64.exe"; Parameters: "/install /quiet /norestart"; StatusMsg: "Устанавливаю .NET 8 Desktop Runtime..."; Check: NeedDotNet8; Flags: waituntilterminated
Filename: "{tmp}\MicrosoftEdgeWebView2Setup.exe"; Parameters: "/silent /install"; StatusMsg: "Устанавливаю Microsoft Edge WebView2 Runtime..."; Check: NeedWebView2; Flags: waituntilterminated
Filename: "{sys}\icacls.exe"; Parameters: """{app}"" /setintegritylevel (OI)(CI)Medium /T"; StatusMsg: "Настраиваю права приложения..."; Flags: runhidden waituntilterminated
Filename: "{app}\SweepTweak.Desktop.exe"; Description: "{cm:LaunchProgram,SweepTweak}"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
Type: files; Name: "{app}\desktop.log"
Type: filesandordirs; Name: "{app}\data"

[Code]
function HasWebView2At(RootKey: Integer; const SubKey: String): Boolean;
var
  Pv: String;
begin
  Result := RegQueryStringValue(RootKey, SubKey, 'pv', Pv) and (Pv <> '') and (Pv <> '0.0.0.0');
end;

function IsWebView2Installed: Boolean;
var
  SubKey: String;
begin
  SubKey := 'SOFTWARE\Microsoft\EdgeUpdate\Clients\{#WebView2ClientGuid}';
  Result := HasWebView2At(HKLM64, SubKey) or HasWebView2At(HKLM32, SubKey) or HasWebView2At(HKCU, SubKey);
end;

function NeedWebView2: Boolean;
begin
  Result := not IsWebView2Installed;
end;

function IsDotNet8DesktopInstalled: Boolean;
var
  FindRec: TFindRec;
begin
  Result := False;
  if FindFirst(ExpandConstant('{commonpf64}\dotnet\shared\Microsoft.WindowsDesktop.App\8.*'), FindRec) then
  try
    repeat
      if (FindRec.Attributes and FILE_ATTRIBUTE_DIRECTORY) <> 0 then
      begin
        Result := True;
        Exit;
      end;
    until not FindNext(FindRec);
  finally
    FindClose(FindRec);
  end;
end;

function NeedDotNet8: Boolean;
begin
  Result := not IsDotNet8DesktopInstalled;
end;
