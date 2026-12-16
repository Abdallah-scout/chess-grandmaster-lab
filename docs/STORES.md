# Google Play and the App Store

The app works on every phone without a store (see *Get the app* inside it). A store needs an account that only the owner, Abdallah, can open and pay for.

## The Android signing key (once, about 5 minutes)

Android only installs signed files. The key belongs to the owner and must never be in the repository.

1. Make the key with `keytool` or `openssl` as a PKCS12 file named `release.p12` with the alias `release`. Keep a copy of the file and its password in a safe place: without them the app can never be updated.
2. On GitHub open *Settings, Secrets and variables, Actions* and add two secrets: `ANDROID_KEY_BASE64` (the file as base64 text) and `ANDROID_KEY_PASSWORD`.
3. The next release then contains `ChessGrandmasterLab-Android.apk` for direct download and `ChessGrandmasterLab-GooglePlay.aab` for the store. The download page shows the Android button by itself.

## Google Play

1. Open a developer account at https://play.google.com/console (25 US dollars once, with an identity check). New personal accounts must first run a closed test with at least 12 testers for 14 days.
2. Create the app: free, category *Board*, privacy policy https://abdallah-scout.github.io/chess-grandmaster-lab/privacy.html
3. Upload the `.aab` file, `public/icon-512.png`, `docs/store/feature.png` and the phone pictures from `docs/images`.
4. Data safety form: no data is collected or shared by the developer. There are no ads and no purchases.

**Short text:** Free chess training: play, puzzles, coach, openings and endgames. Works offline.

**Long text:** Train chess for free, without an account, ads or internet. Play against Stockfish at your level, solve tactics, learn openings and endgames, train calculation and visualization, and let the app find the mistakes in your own games and turn them into exercises. A daily plan follows your rating and your time. In English, French, Arabic and Tunisian. Free software by Abdallah Djarraya, for everyone who cannot pay for a course.

## App Store (iPhone, iPad)

1. It needs the Apple Developer Program (99 US dollars a year).
2. It also needs an iOS project: run `npx cap add ios` in `mobile` after installing `@capacitor/ios`, and build it on a Mac.
3. The chess engine uses the GPL license. Check it against Apple's terms before publishing, because the two have been in conflict before.

Until then iPhones install the app from Safari: *Share*, *Add to Home Screen*. It opens full screen and works offline.

## A new version

Change the version in `package.json`, `desktop/package.json` and `mobile/package.json`, commit, then push a tag such as `v1.2.0`. GitHub builds every program, starts each of them as a test and publishes them.
