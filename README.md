# SOCT AdGuard
Windows desktop settings manager and browser extensions for Chrome, Edge, Opera and Firefox.
This experimental source distribution uses browser-native filtering. No Windows DNS, hosts file or TLS proxy modifications.

## Domain updates
The public SOCT feed is https://raw.githubusercontent.com/Constantin003/SOCT-AdGuard/main/filters/domains.txt — edit [filters/domains.txt](filters/domains.txt) in the repository. The client checks about every five minutes while the browser is running. An explicit configured source is preserved. AdAway updates are independent. Use exclusions if a site breaks.
Only third-party resource requests are targeted by feed rules, not top-level navigation. Shared media hosts may carry both advertising and movies; do not block them wholesale.

## Windows build
Install .NET 10 SDK and Inno Setup, then run:
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\Build-Setup.ps1
```
See [INSTALL_RU.txt](INSTALL_RU.txt) for browser setup. GitHub Actions builds test installers and runs tests, but does not publish unverified releases.

## Program updates
The update protocol verifies an RSA signature, SHA256 and size before offering to launch a newer installer. The public release endpoint and pinned public key must be configured first; no private key belongs in this repository. See [GITHUB_RELEASE_RU.md](GITHUB_RELEASE_RU.md).
The browser extension is still a manually loaded development extension, not a store-published add-on.

Working project name SOCT AdGuard; this is an independent experimental project and not affiliated with AdGuard. No third-party product UI or assets are reproduced.
