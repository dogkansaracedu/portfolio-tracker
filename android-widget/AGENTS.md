# android-widget — "Portfolio Widgets" home-screen widgets

Native Android app with three home-screen widgets for the portfolio tracker. Sideloaded on the
owner's phone; not on Play.

- **Total value** (2x2, resizable): net worth in TRY, today's change amount and %.
- **Assets** (4x2, resizable): scrollable asset list (ticker, name, price, today's %), stale
  prices dimmed. The list's last row holds the data time and refresh; a failed refresh pins it
  under the list, in red.
- **Watchlist** (4x2, resizable): the user's watchlist (symbols followed, not held), in
  their order. Same look and code as Assets (`widget/QuoteList.kt` is shared by both): null
  price or `changePct` → "–", stale rows dimmed. From 300dp wide a row shows its last 24 hours
  as a small line (`line` in the feed, `widget/Sparkline.kt`) in place of the name; a row
  without one keeps the name. The line is grey on purpose: it covers 24 hours, the coloured %
  only today, and the two can point different ways. Empty list → one line
  "Your watchlist is empty. Tap to add.".
- Tapping a widget opens the PWA (`PWA_URL`, the GitHub Pages address: the
  owner's home connection blocks `vercel.app`); Watchlist opens its watchlist route
  (`PWA_URL` + `/watchlist`, `WATCHLIST_PATH` in `TakipWidget.kt`, mirrors the web app's
  `WATCHLIST_ROUTE`).
- Colours are the web app's (`Palette` in `widget/Common.kt`), not the device's dynamic ones.
- Picker previews (`res/layout/preview_*.xml`) are static sample data, never real data.
- **No launcher icon** (the PWA already has one). The only screen (`MainActivity`: login form,
  then last fetch status + "Refresh now" + "Sign out") is reached by:
  1. Long-press a widget → pencil / "widget settings" (it is every widget's configuration
     activity, `widgetFeatures="reconfigurable|configuration_optional"`). On API 31+ adding a
     widget skips this screen; on 29/30 it opens on add.
  2. Tapping a widget in the "Signed out" / "Setup needed" state.
  Opened as configuration it returns `RESULT_OK` + the widget id immediately, so backing out
  still keeps the widget (it shows "Signed out" until sign-in).
- App label "Portfolio Widgets" (Settings > Apps, widget picker); widget labels "Total value" / "Assets" /
  "Watchlist". The watchlist classes keep their first name, `Takip*`: renaming the receiver would
  remove the widget from the home screen.
- Texts are English like the web app. Numbers follow its rule: an amount takes its currency's
  separators (`₺4.812`, `$4,812`), a percentage always a point (`Fmt.kt`).

## Stack

Kotlin, Jetpack Glance 1.1 (widgets), WorkManager (15-min refresh, network constraint),
kotlinx.serialization, HttpURLConnection. No other deps. minSdk 29, target/compile 36.
Gradle wrapper 8.14.3, AGP 8.12, Kotlin 2.2.20. Package `dev.portfolio.widget`.

## Config (`local.properties`, gitignored → BuildConfig)

See `local.properties.example`. Keys: `sdk.dir`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` (public,
production values from the web app's `.env.production.local`), optional `PWA_URL` (defaults to
`https://dogkansaracedu.github.io/portfolio-tracker`). Missing values → "Setup needed" state.

## Auth + data flow

- Login calls GoTrue `POST {SUPABASE_URL}/auth/v1/token?grant_type=password` (apikey header).
  Only the session (access + refresh token + expiry) is stored, AES-GCM encrypted with an
  Android Keystore key (`data/Auth.kt`). The password is never stored.
- Before each fetch the access token is refreshed if it expires within 60 s; the rotated
  refresh token is persisted. A 400/401 on refresh clears the session → widgets show
  "Signed out" (tap opens the login screen).
- Data: `GET {SUPABASE_URL}/functions/v1/widget-data` with `Authorization: Bearer` + `apikey`.
- `watchlist` in the response is optional: missing or null (older backend) parses as an empty
  list (`WatchItem` in `data/Models.kt`; tested in `WatchlistParseTest`).
- All widgets share one cached payload (`filesDir/widget_cache.json` + in-memory StateFlow in
  `data/WidgetStore.kt`); one fetch updates all three. A new widget must be added to
  `WidgetStore.renderWidgets` and `ALL_RECEIVERS` (`widget/Receivers.kt`). On error the last data stays and a "not updated" hint shows.
- Refresh triggers: periodic WorkManager job (scheduled while any widget exists), one-shot on
  widget add (throttled to 2 min), refresh button, "Refresh now".

## Build / install

```bash
./gradlew assembleDebug testDebugUnitTest   # APK: app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Version: 1.4.0 (versionCode 5). Bump `versionCode` on every release. The sideload copy goes to
`~/Downloads/portfoy.apk`.

Updates install over the previous APK as long as it is signed with the same debug keystore
(`~/.android/debug.keystore` on this Mac); a build from another machine needs an uninstall first.

## Debug-only hooks (emulator checks without real credentials)

Explicit component start (works without a launcher entry; the activity is exported):

```bash
adb shell am start -n dev.portfolio.widget/.MainActivity --ez fixture true   # fake portfolio + watchlist
adb shell am start -n dev.portfolio.widget/.MainActivity --ez fixture true --ez emptyWatchlist true  # Watchlist empty state
adb shell am start -n dev.portfolio.widget/.MainActivity --es pin total       # ask launcher to add widget (or: assets, takip)
```

Screenshots go in `screenshots/` (gitignored: they can show real amounts).
