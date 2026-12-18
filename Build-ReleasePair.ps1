param([string]$InnoCompiler)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$stage = Join-Path ([IO.Path]::GetTempPath()) ('soct-build-' + [guid]::NewGuid().ToString('N'))
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Path $stage,$dist -Force | Out-Null
try {
  foreach ($version in @('0.5.2','0.5.3')) {
    $work = Join-Path $stage $version
    New-Item -ItemType Directory -Path $work | Out-Null
    foreach ($name in @('windows','shared','browsers','installer','extension-id.txt','Build.ps1','Build-Setup.ps1','INSTALL_RU.txt','version.txt')) {
      Copy-Item -LiteralPath (Join-Path $root $name) -Destination $work -Recurse
    }
    foreach ($name in @('bin','obj')) {
      $p = Join-Path $work "windows\$name"
      if (Test-Path $p) { Remove-Item $p -Recurse -Force }
    }
    Set-Content -LiteralPath (Join-Path $work 'version.txt') -Value $version -Encoding ascii
    foreach ($browser in @('chromium','firefox')) {
      $p = Join-Path $work "browsers\$browser\manifest.json"
      $manifest = Get-Content -LiteralPath $p -Raw | ConvertFrom-Json
      $manifest.version = $version
      [IO.File]::WriteAllText($p, ($manifest | ConvertTo-Json -Depth 100), [Text.UTF8Encoding]::new($false))
      $popup = Join-Path $work "browsers\$browser\popup.html"
      [IO.File]::WriteAllText($popup, ([IO.File]::ReadAllText($popup) -replace 'SOCT AdGuard · 0\.5\.[0123]', "SOCT AdGuard · $version"), [Text.UTF8Encoding]::new($false))
    }
    Push-Location $work
    try {
      if ($InnoCompiler) { & .\Build-Setup.ps1 -InnoCompiler $InnoCompiler } else { & .\Build-Setup.ps1 }
      Copy-Item "dist\SOCT-AdGuard-Setup-$version.exe" $dist -Force
    } finally { Pop-Location }
  }
  Get-FileHash (Join-Path $dist 'SOCT-AdGuard-Setup-0.5.2.exe'),(Join-Path $dist 'SOCT-AdGuard-Setup-0.5.3.exe') -Algorithm SHA256 |
    Select-Object @{n='file';e={Split-Path $_.Path -Leaf}},Hash | ConvertTo-Json | Set-Content (Join-Path $dist 'SHA256.json') -Encoding utf8
} finally { Remove-Item -LiteralPath $stage -Recurse -Force }
