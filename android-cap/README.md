# android-cap: the PintsNow store apps (Android + iPhone)

Capacitor 8 shell. Id `se.tunela.pintsnow` on both (FINAL: it can never change after the first upload).
Android: compileSdk 36, targetSdk 36, minSdk 24. iPhone: iOS 15+, iPhone only, Swift Package Manager (no CocoaPods).
The folder keeps its old name; `ios/` is the iPhone project.

## What is in the app
`scripts/prepare-www.mjs` copies `docs/` to `www/` (not in git) and makes the store copy. `docs/` is never changed.
- `config.js`: `OLNU_STORE` + `OLNU_SHELL` on, no Betaversion switch, no web push key.
- Out: the dating feature (`js/dating*.js`), the owner's `stats*`, address-move pages, `qr.html` (opens on the web).
- Mapbox GL, supabase-js, qrcode, html2canvas come from `node_modules`. The build stops when a file is not byte-equal to
  what the web app loads (same SRI hash). No code comes from the network (Apple 2.5.2).
- `native/pn-native.js`: the glue. The web code only uses normal browser functions; this file supplies the ones that a web view lacks
  (share, save a picture, haptics, iPhone position, back button, links into the app, Regler inside the app). List: its header.
- `scripts/strip-logging.py`: crash reports only.
- The page address is `https://app.pintsnow.com` (Android) and `capacitor://app.pintsnow.com` (iPhone): names that exist only in the app.
  A link for other people must use `window.OLNU_BASE()` (docs/config.js), never `location.origin`.

## Build and test
Node 22; Android: JDK 21 + Android SDK (platform 36); iPhone: a Mac with Xcode 26, or GitHub.
```
cd android-cap && npm ci && node scripts/prepare-www.mjs
node scripts/smoke-www.cjs                                   # the web files in Chrome with a fake shell (npm ci in the repo root first)
node scripts/store-shots.cjs out                              # the store pictures (MAPBOX_TEST_TOKEN for the map picture)
npx cap sync android && (cd android && ./gradlew assembleDebug)
npx cap sync ios && npx cap open ios                          # Mac only
```
Environment for prepare-www: `PN_MAPBOX_TOKEN` (own map token), `PN_NO_SERVER=1` (test build that never touches the live server).

GitHub → Actions: "Android store build (Capacitor)" (debug APK always; tick "release" for the signed AAB) and
"iOS store build (Capacitor)" (simulator build + start picture always; tick "testflight" for a signed upload).

## Android signing (the owner does this once; never put a key or password in git)
1. On your PC, in a folder outside the repo: `powershell -File android-cap\scripts\make-upload-key.ps1`. It makes `pintsnow-upload.jks`, asks for
   a password and puts the base64 text on the clipboard. Keep the file and the password in your password manager. Play App Signing keeps the real app key.
2. GitHub → Settings → Secrets and variables → Actions, 4 secrets: `ANDROID_UPLOAD_KEYSTORE_B64`, `ANDROID_UPLOAD_STORE_PASSWORD`,
   `ANDROID_UPLOAD_KEY_ALIAS` (`upload`), `ANDROID_UPLOAD_KEY_PASSWORD` (the same password).
3. Run the Android workflow with "release" ticked → artifact `pintsnow-release-aab` → Play Console.
Gradle reads `PN_UPLOAD_KEYSTORE_FILE`, `PN_UPLOAD_STORE_PASSWORD`, `PN_UPLOAD_KEY_ALIAS`, `PN_UPLOAD_KEY_PASSWORD` from the environment.

## iPhone signing (no Mac needed)
1. Apple Developer → Identifiers → App ID `se.tunela.pintsnow` with the capability **Associated Domains**.
2. App Store Connect → Users and Access → Integrations → App Store Connect API → a key with the role **Admin**. Download the .p8 once.
3. GitHub secrets: `IOS_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8_B64`, `IOS_MAPBOX_TOKEN` (next part).
4. Run the iOS workflow with "testflight" ticked. The signed path was never run (no account yet).

## Mapbox
Android sends its address as Referer, so the web token (URL list with pintsnow.com) works. An iPhone app sends no Referer, and Mapbox answers
403 to a token with a URL list. So the iPhone build needs its own public token with no URL list, only the public scopes, and a different name
("PintsNow iPhone") so that it can be replaced alone.

## Links (https://pintsnow.com/?join=… opens the app)
The apps are ready (AndroidManifest intent filter, iOS entitlement). They work when the web site has:
- `docs/.well-known/assetlinks.json`: package `se.tunela.pintsnow` + the SHA-256 from Play Console → App integrity → App signing key.
- `docs/.well-known/apple-app-site-association` (no file ending), with the Team ID:
  `{"applinks":{"details":[{"appIDs":["TEAMID.se.tunela.pintsnow"],"components":[{"/":"/","?":{"join":"?*"}},{"/":"/","?":{"ev":"?*"}},{"/":"/","?":{"friend":"?*"}},{"/":"/","?":{"duel":"?*"}},{"/":"/","?":{"party":"?*"}},{"/":"/","?":{"flytt":"?*"}}]}]}}`
Until then a link opens the web app, as today.

## Native push (OFF; not in the app)
Web push does not work in a web view. The app says nothing about push while it is off. The client path exists in `pn-native.js` part 6 behind
`OLNU_CONFIG.NATIVE_PUSH`. To turn it on:
1. Firebase project with both apps; `google-services.json` in `android/app/` (from a GitHub secret, not in git); an APNs key in Firebase.
2. `npm i --save-exact @capacitor/push-notifications@8.1.4` + the plugin in both `includePlugins` lists; on iPhone also the capability Push Notifications,
   `aps-environment` in `App.entitlements` and the two token methods in `AppDelegate.swift` (Capacitor docs).
3. Server: RPCs `save_native_push(p_token, p_os)` + `delete_native_push(p_token)`, a token table, and an FCM HTTP v1 sender in `notify-group`.
4. `NATIVE_PUSH: true` + a push key value in the store copy of `config.js`, new Data safety / privacy answers, a test on two real phones.
Without step 1 the plugin crashes at start of registration. That is why it is not installed.
