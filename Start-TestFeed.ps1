$ErrorActionPreference='Stop'
$dir=Join-Path $PSScriptRoot 'test-feed'
Write-Host 'SOCT feed: http://127.0.0.1:8765/domains.txt'
Write-Host 'Stop: Ctrl+C. Only the test-feed directory is shared, locally.'
if(Get-Command py -ErrorAction SilentlyContinue) {
  & py -3 -m http.server 8765 --bind 127.0.0.1 --directory $dir
} elseif(Get-Command python -ErrorAction SilentlyContinue) {
  & python -m http.server 8765 --bind 127.0.0.1 --directory $dir
} else { throw 'Python 3 not found; install Python or host domains.txt with your HTTPS server.' }
