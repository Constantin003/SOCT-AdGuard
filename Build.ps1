param([string[]]$ExtensionIds)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$version = (Get-Content .\version.txt -Raw).Trim()
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid version.txt' }
dotnet publish .\windows\SOCT.AdGuard.csproj -c Release -r win-x64 --self-contained true "-p:Version=$version" -o .\app
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
if ($ExtensionIds) {
 $proc = Start-Process -FilePath (Join-Path $PSScriptRoot 'app\SOCT.AdGuard.exe') -ArgumentList (@('--register') + $ExtensionIds) -Wait -PassThru
 if ($proc.ExitCode -ne 0) { throw 'Registration failed' }
}
Write-Host 'Run app\SOCT.AdGuard.exe'
