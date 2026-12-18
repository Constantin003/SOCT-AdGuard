$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$stage = Join-Path ([IO.Path]::GetTempPath()) ('soct-sign-test-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $stage | Out-Null
function Invoke-Tool([string[]]$Parameters) {
  & dotnet run --project (Join-Path $root 'release-tool') -- @Parameters
  if ($LASTEXITCODE -ne 0) { throw "Release tool failed: $($Parameters[0])" }
}
try {
  $key = Join-Path $stage 'test.pem'
  $config = Join-Path $stage 'config.json'
  $manifest = Join-Path $stage 'update.json'
  $setup = Join-Path $root 'dist\SOCT-AdGuard-Setup-0.5.3.exe'
  Invoke-Tool @('key-offline',$key,$config)
  Invoke-Tool @('sign','0.5.3',$setup,'https://example.invalid/Setup.exe',$key,$manifest)
  Invoke-Tool @('verify',$config,$manifest,$setup)
  $wrong = Join-Path $stage 'wrong.exe'
  [IO.File]::WriteAllBytes($wrong,[byte[]]@(1,2,3))
  & dotnet run --project (Join-Path $root 'release-tool') -- verify $config $manifest $wrong
  if ($LASTEXITCODE -eq 0) { throw 'Wrong installer was accepted' }
  Write-Host 'PASS: signature for built installer, rejection of mismatched file.'
} finally { Remove-Item -LiteralPath $stage -Recurse -Force }
