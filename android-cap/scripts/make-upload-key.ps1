# PintsNow: make the Google Play UPLOAD key on your own PC (run once). Needs Java's keytool (Android Studio has it).
#   powershell -File android-cap\scripts\make-upload-key.ps1
# Makes pintsnow-upload.jks in your user folder and puts its base64 text on the clipboard (for the GitHub secret ANDROID_UPLOAD_KEYSTORE_B64).
# Nothing is sent anywhere. Save the .jks file and the password in your password manager.
$ErrorActionPreference = "Stop"
$out = Join-Path $HOME "pintsnow-upload.jks"
if (Test-Path $out) { Write-Host "$out exists already. Stop, so that no key is lost."; exit 1 }
$kt = (Get-Command keytool -ErrorAction SilentlyContinue).Source
if (-not $kt) { $kt = "$env:ProgramFiles\Android\Android Studio\jbr\bin\keytool.exe" }
if (-not (Test-Path $kt)) { Write-Host "keytool not found. Install Android Studio or a JDK 21 first."; exit 1 }
# keytool asks for the password itself (2 times), so it is never in a file or in the command history
& $kt -genkeypair -v -keystore $out -storetype PKCS12 -keyalg RSA -keysize 2048 -validity 10000 -alias upload -dname "CN=Anton Larsson, O=TuNeLA, L=Ludvika, C=SE"
if ($LASTEXITCODE -ne 0) { exit 1 }
[Convert]::ToBase64String([IO.File]::ReadAllBytes($out)) | Set-Clipboard
Write-Host "Done: $out. The base64 text is on the clipboard: paste it in the GitHub secret ANDROID_UPLOAD_KEYSTORE_B64."
Write-Host "Other secrets: ANDROID_UPLOAD_KEY_ALIAS = upload, ANDROID_UPLOAD_STORE_PASSWORD and ANDROID_UPLOAD_KEY_PASSWORD = the password you typed."
