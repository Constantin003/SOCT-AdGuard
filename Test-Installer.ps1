param([switch]$DisposableTestMachine)
$ErrorActionPreference = 'Stop'
if (!$DisposableTestMachine) { throw 'Run only on a fresh disposable VM or GitHub-hosted runner. Pass -DisposableTestMachine.' }
$dist = Join-Path $PSScriptRoot 'dist'
$install = Join-Path $env:LOCALAPPDATA 'Programs\SOCT AdGuard'
$data = Join-Path $env:LOCALAPPDATA 'SOCT-AdGuard'
$keys = @('Google\Chrome','Microsoft\Edge','Opera Software','Mozilla') | ForEach-Object { "HKCU:\Software\$_\NativeMessagingHosts\com.soct.adguard" }
if ((Test-Path $install) -or (Test-Path $data) -or ($keys | Where-Object { Test-Path $_ })) { throw 'Existing SOCT installation or data detected. Use a clean VM.' }
$logs = Join-Path $dist 'test-logs'
New-Item -ItemType Directory -Path $logs -Force | Out-Null
function Run-Checked([string]$Path,[string]$Arguments) {
  $p = Start-Process -FilePath $Path -ArgumentList $Arguments -PassThru -Wait
  if ($p.ExitCode -ne 0) { throw "$Path exited with code $($p.ExitCode)" }
}
function Assert-Install([string]$Version) {
  $exe = Join-Path $install 'SOCT.AdGuard.exe'
  if (!(Test-Path $exe)) { throw 'Application missing' }
  $actual = [version]((Get-Item $exe).VersionInfo.FileVersion)
  if ($actual.ToString(3) -ne $Version) { throw "Unexpected version: $actual (expected $Version)" }
  foreach ($browser in @('chromium','firefox')) {
    $m = Get-Content (Join-Path $install "browsers\$browser\manifest.json") -Raw | ConvertFrom-Json
    if ($m.version -ne $Version) { throw "Incorrect $browser version" }
  }
  foreach ($key in $keys) {
    $item = Get-Item -LiteralPath $key
    $manifest = Get-Content -LiteralPath ($item.GetValue('')) -Raw | ConvertFrom-Json
    if ($manifest.path -ne $exe) { throw "Native host path mismatch: $key" }
    if ($manifest.name -ne 'com.soct.adguard') { throw "Incorrect host name: $key" }
  }
  Write-Host "PASS: installed $Version and all four registry registrations."
}
foreach ($version in @('0.5.2','0.5.3')) {
  $setup = Join-Path $dist "SOCT-AdGuard-Setup-$version.exe"
  $log = Join-Path $logs "install-$version.log"
  Run-Checked $setup "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP- /TASKS=`"`" /DIR=`"$install`" /LOG=`"$log`""
  Assert-Install $version
  $settings = Join-Path $data 'settings.json'
  if ($version -eq '0.5.2') {
    '{"enabled":true,"cosmetic":true,"sites":["test.example"],"extra":[],"cinema":true,"smart":true,"autoFilters":true}' | Set-Content $settings -Encoding utf8
    $expected = (Get-FileHash $settings).Hash
  } elseif ((Get-FileHash $settings).Hash -ne $expected) { throw 'Settings changed during upgrade' }
}
Write-Host 'PASS: upgrade preserves settings.'
$uninstaller = Join-Path $install 'unins000.exe'
$log = Join-Path $logs 'uninstall.log'
Run-Checked $uninstaller "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /LOG=`"$log`""
if (Test-Path (Join-Path $install 'SOCT.AdGuard.exe')) { throw 'Application was not removed' }
foreach ($key in $keys) { if (Test-Path $key) { throw "Native host still registered: $key" } }
if (!(Test-Path $settings) -or (Get-FileHash $settings).Hash -ne $expected) { throw 'Settings were removed/changed' }
Write-Host 'PASS: uninstall removes app and native registrations; preserves settings.'
