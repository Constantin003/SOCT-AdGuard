$keys = @('Google\Chrome','Microsoft\Edge','Opera Software','Mozilla')
foreach ($key in $keys) { Remove-Item "HKCU:\Software\$key\NativeMessagingHosts\com.soct.adguard" -ErrorAction SilentlyContinue }
Write-Host 'Native host registration removed. Remove browser extensions manually.'
