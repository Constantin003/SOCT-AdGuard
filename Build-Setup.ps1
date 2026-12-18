param([string]$InnoCompiler)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$version = (Get-Content .\version.txt -Raw).Trim()
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid version.txt' }
foreach($folder in @('chromium','firefox')) {
 $m = Get-Content ".\browsers\$folder\manifest.json" -Raw | ConvertFrom-Json
 if($m.version -ne $version) { throw "Set both extension manifests to $version before release." }
}
if (!$InnoCompiler) {
 $candidates = @("$([Environment]::GetFolderPath('ProgramFilesX86'))\Inno Setup 6\ISCC.exe","$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe","$env:ProgramFiles\Inno Setup 6\ISCC.exe")
 $InnoCompiler = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
 if (!$InnoCompiler) { $cmd = Get-Command ISCC.exe -ErrorAction SilentlyContinue; if ($cmd) { $InnoCompiler = $cmd.Source } }
 if (!$InnoCompiler) {
  $regRoots = @('HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*','HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*')
  $InnoCompiler = Get-ItemProperty -Path $regRoots -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like 'Inno Setup*' -and $_.InstallLocation } | ForEach-Object { Join-Path $_.InstallLocation 'ISCC.exe' } | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
 }
 if (!$InnoCompiler) {
  $roots = @($env:ProgramFiles, ${env:ProgramFiles(x86)}, "$env:LOCALAPPDATA\Programs") | Where-Object { $_ -and (Test-Path $_) }
  $InnoCompiler = Get-ChildItem -Path $roots -Directory -Filter 'Inno Setup*' -ErrorAction SilentlyContinue | ForEach-Object { Join-Path $_.FullName 'ISCC.exe' } | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
 }
}
if (!$InnoCompiler -or !(Test-Path $InnoCompiler)) { throw 'Install Inno Setup 6.3+ from https://jrsoftware.org/isinfo.php or pass -InnoCompiler.' }
# Stage from a fresh publish directory; do not package stale project or secret files.
if(Test-Path .\app) { Remove-Item .\app -Recurse -Force }
& .\Build.ps1
if (!(Test-Path .\app\SOCT.AdGuard.exe)) { throw 'Application publish missing' }
& $InnoCompiler "/DMyVersion=$version" '.\installer\SOCT-AdGuard.iss'
if ($LASTEXITCODE -ne 0) { throw 'Installer compilation failed' }
$setup = Join-Path $PSScriptRoot "dist\SOCT-AdGuard-Setup-$version.exe"
if (!(Test-Path $setup)) { throw 'Installer missing' }
Write-Host "Installer: $setup"
Get-FileHash $setup -Algorithm SHA256
