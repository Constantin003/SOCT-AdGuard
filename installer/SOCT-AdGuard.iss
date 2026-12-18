#ifndef MyVersion
  #define MyVersion "0.5.0"
#endif
[Setup]
AppId={{4B25B3BA-6B37-4A21-8228-1E4A7D14CC31}
AppName=SOCT AdGuard
AppVersion={#MyVersion}
AppPublisher=SOCT
DefaultDirName={localappdata}\Programs\SOCT AdGuard
DefaultGroupName=SOCT AdGuard
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
OutputDir=..\dist
OutputBaseFilename=SOCT-AdGuard-Setup-{#MyVersion}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
UninstallDisplayIcon={app}\SOCT.AdGuard.exe
CloseApplications=yes
RestartApplications=no
UsePreviousAppDir=yes
UsePreviousTasks=yes

[Languages]
Name: "russian"; MessagesFile: "compiler:Languages\Russian.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Desktop shortcut"; Flags: unchecked
Name: "startup"; Description: "Start SOCT AdGuard with Windows (minimized)"; Flags: unchecked

[Files]
Source: "..\app\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\browsers\*"; DestDir: "{app}\browsers"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\INSTALL_RU.txt"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\SOCT AdGuard"; Filename: "{app}\SOCT.AdGuard.exe"
Name: "{group}\Install browser extension"; Filename: "{app}\INSTALL_RU.txt"
Name: "{autodesktop}\SOCT AdGuard"; Filename: "{app}\SOCT.AdGuard.exe"; Tasks: desktopicon

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "SOCTAdGuard"; ValueData: """{app}\SOCT.AdGuard.exe"" --startup"; Flags: uninsdeletevalue; Tasks: startup
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: none; ValueName: "SOCTAdGuard"; Flags: deletevalue; Tasks: not startup

[Run]
Filename: "{app}\SOCT.AdGuard.exe"; Parameters: "--register-installed"; Flags: runhidden waituntilterminated
Filename: "{app}\INSTALL_RU.txt"; Description: "Open browser extension instructions"; Flags: postinstall shellexec skipifsilent unchecked
Filename: "{app}\SOCT.AdGuard.exe"; Description: "Start SOCT AdGuard"; Flags: postinstall nowait skipifsilent

[UninstallRun]
Filename: "{app}\SOCT.AdGuard.exe"; Parameters: "--unregister-installed"; Flags: runhidden waituntilterminated; RunOnceId: "UnregisterNative"
