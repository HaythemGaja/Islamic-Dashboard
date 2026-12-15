# CHANGES-EMBER — perfecting pass (fresh eyes)

Date: 2026-12-14. Scope: the two HTML files in this tree, read in full.
Canonical file treated as `index.html` (Mizan v1.5.2, the file a web host
serves by default). The second file, `Islamic Dashboard.html`, is an older
Tailwind-based implementation kept in the tree (see N1 — not deleted).

No redesign. No new features. No layout or content changes beyond wiring
already-present controls and showing an already-present header on scroll.
No removals: nothing was deleted. See "Removals disclosure" at the end.

## Files changed

- `index.html` — fixes F1–F17 below.
- `Islamic Dashboard.html` — fixes L1–L7 below (clear-cut defects only).
- `tests/ember-regressions.mjs` — new. Plain-Node regression checks, no
  framework, no dependencies, no network. There was no pre-existing test
  harness in this tree (no `package.json`, no test directory, no CI), so
  those checks were added as a standalone file instead of extending one.
- `CHANGES-EMBER.md` — this file. An identical copy is at the workspace
  root (`../CHANGES-EMBER.md`) because the brief says "repo root" and the
  workspace wraps the repo folder.

## Fixes in index.html

- **F1. Crash in the in-app alarm popup.** `fireNotification()` used an
  undefined variable `prayerKey` (the parameter is named `prayerName`), so
  enabling "In-app popup" made every prayer alert throw a
  `ReferenceError` at the modal step. Changed both uses to `prayerName`.
  Negative control: reintroducing the old name in a copy throws
  `ReferenceError: prayerKey is not defined` (see Tests).
- **F2. Notifications hang forever when no service worker exists.**
  `fireNotification()` awaited `navigator.serviceWorker.ready`, which
  never settles if no service worker is registered — and this app never
  registers one. The PC popup, modal, and adhan tone after that await
  could therefore never run. Replaced with `getRegistration()` (resolves
  to `undefined` when none exists), falling back to `new Notification()`.
- **F3. Excel and Print buttons were dead.** Both buttons existed, the
  SheetJS library was loaded, and a full print stylesheet with print
  header/footer elements existed — but no click handlers were ever wired
  and the print labels (`print-month-label`, `print-loc-label`,
  `print-method-label`, `print-footer-text`) were never populated, so
  printing would have shown "—" headings. Added `downloadExcel()`
  (builds a sheet from the already-maintained `currentPrayerData`,
  guards missing library and empty data with alerts) and
  `printSchedule()` (populates the print labels from current selects and
  settings, then `window.print()`), and wired both buttons.
- **F4. GPS "Detect my location" matched the empty country option.**
  The country `<select>` keeps a leading `<option value="">`, and
  `countryName.includes('')` is always true, so detection always
  "matched" index 0 (the empty placeholder) and then loaded states for
  country `''`. Added a non-empty-value guard to the match.
- **F5. Ticker injected raw city/country as HTML.** `updateTicker()`
  built `<span>📍 ${S.city}, ${S.country}</span>` strings for
  `innerHTML` every second; city is user-typed or geo-API data. Added
  `escHtml()` and escaped city, country, countdown, and event strings.
  Test pins `<img onerror>` input producing no raw tag.
- **F6. Corrupt localStorage JSON crashed the app.** Bare
  `JSON.parse(...)` on `islamic_dashboard_settings`,
  `islamic_dashboard_favorites`, `islamic_dashboard_day_range`, and the
  daily/monthly response caches would throw on any malformed stored
  value and abort startup. Added `safeParse()` / `safeParseArray()`
  (fail-closed fallbacks; arrays filtered to objects) and routed every
  storage/cache parse through them. Exactly one `JSON.parse` remains in
  the file, inside `safeParse`.
- **F7. Page left open past midnight kept yesterday's times.**
  `NOW/CY/CM/CD` were `const` snapshots taken at load; the daily fetch,
  monthly defaults, countdown targets, and scheduled prayer alerts all
  kept using the load date. Made the snapshot variables `let`, track the
  prayer-timezone date inside the countdown tick (`prayerDateKey`), and
  on date change update the snapshot, refetch the Hijri date, and run
  `refreshAll()` (which re-fetches daily/monthly data and re-schedules
  alerts). Pinned statically; see Unverified.
- **F8. Events could use an approximate Hijri date.** `calcEvents()`
  fell back to a formula approximation when the `gToH` lookup had not
  finished (it was fire-and-forget at startup), which can pick the wrong
  Hijri year for an event near a month boundary (off by ~354 days). It
  now awaits `fetchTodayHijri()` first when the exact date is missing.
- **F9. Qibla camera/compass kept running after leaving the tab.**
  Switching tabs only stopped Auto mode; the camera stream, compass
  animation frame, and orientation listeners kept running invisibly, and
  returning showed a frozen compass/black video. Tab switches away now
  stop camera + compass + animation frame; re-entering the Qibla tab
  restarts the last mode via `switchQiblaMode()`.
- **F10. Qibla map listener leaks and paint bugs.** Each visit to map
  mode added a new `deviceorientation` listener (only the latest was
  ever removed) and a new Leaflet `move` listener. Both are now removed
  before re-adding (`mapMoveHandler` tracked). A camera stream that
  resolved after switching away is now stopped immediately instead of
  playing invisibly. The great-circle polyline used `color:'var(--gold)'`,
  which Leaflet sets as an SVG attribute where CSS variables do not
  resolve; it now uses the computed `--gold` value.
- **F11. Loading spinners never spun.** Markup uses `class="loading-blk"`
  and `class="spin"`, but neither class was defined anywhere in the CSS.
  Added both rules plus `@keyframes spin` and a
  `prefers-reduced-motion` exemption.
- **F12. Mobile scroll header never appeared.** The fixed mini-header,
  its clock, location, and next-prayer pill markup and CSS all existed,
  but no code ever added `.visible`, mirrored the location/next prayer
  into it, or maintained its `aria-hidden`. Wired a scroll listener
  (shows past 140px, gated to `<640px` widths to match the existing
  media query, toggles `body.header-visible` padding), mirrored
  `sh-loc` in `syncUI()` and `sh-pill`/`sh-pill-name`/`sh-pill-count`
  in the countdown tick. The separate `body.daily-active` /
  `daily-scrolled` mobile layout rules were left dormant (see N2).
- **F13. Daily/monthly fetches could hang forever.** Neither fetch had
  a timeout, so a stalled connection left perpetual "Loading…" states.
  Added 12s `AbortController` timeouts mirroring the existing events
  fetch pattern; aborts fall through to the cached-data path.
- **F14. One AudioContext leaked per adhan/test.** `playAdhanTone()` and
  `testNotification()` each constructed a fresh `AudioContext` per call;
  browsers cap concurrent contexts (Chrome ≈6), after which tones fail
  silently. Both now share one lazily created context via `getAudioCtx()`
  (test pins a single construction across calls).
- **F15. "In 0 days" event label.** An event today read
  "Ramadan in 0 days". Now reads "Ramadan is today" (and that string is
  escaped before insertion, per F5).
- **F16. No favicon.** `index.html` had no icon link (browser tab fell
  back to a default and requested `/favicon.ico`). Added an inline SVG
  data-URI crescent matching the in-page logo paths.
- **F17. Icon-only buttons had no accessible name.** Added `aria-label`
  (and `title` where missing) to the theme toggle, GPS button,
  delete-favorite button, and alarm-modal close button. No visual change.

## Fixes in the legacy file (`Islamic Dashboard.html`)

Clear-cut defects only; deeper issues are listed as found-not-fixed.

- **L1. Unescaped API query params.** Both Aladhan URLs interpolated
  raw `city`/`country`/`state`, so a city containing `&` or `#` broke
  the query. Now `encodeURIComponent(...)` (6 sites), matching the
  canonical file's existing practice.
- **L2. Unguarded `JSON.parse` on storage and select values.** Corrupt
  `islamic_dashboard_favorites` storage threw inside `loadFavorites()`
  during init and killed the app; a malformed select value threw in the
  change handlers. Added `safeParseJSON()` / `safeParseFavArray()` and
  routed all five sites through them. One `JSON.parse` remains, inside
  the helper.
- **L3. Geo-API city injected as `innerHTML`.** The detected-location
  label interpolated `data.city`/`data.country` into HTML. Now built
  with `textContent` on a created `<span>`.
- **L4. `Notification` accessed without existence guard.**
  `checkNotificationPermission()` (called on load) and
  `showNotification()` read `Notification.permission` directly, throwing
  `TypeError` where `window.Notification` is undefined. Both now guard
  with `"Notification" in window`.
- **L5. Notification dedupe keys collided monthly.** Keys were
  `${prayer}-${dayOfMonth}`, so a prayer alerted on the 5th stayed
  "already notified" on the 5th of every later month in the same
  session. Keys now use `toDateString()` (full date), prayer and Friday
  last-hour alike.
- **L6. Excel export crashed if the SheetJS CDN failed.**
  `downloadExcel()` used global `XLSX` unguarded. Added the same
  `typeof XLSX === 'undefined'` guard (with the file's existing
  network-error alert) now also present in the canonical file.
- **L7. `playSound()` leaked an AudioContext per alert.** Now reuses one
  shared context and resumes it when suspended.

## Tests and exact results

No build command exists in this tree (static HTML only; no
`package.json`, Makefile, or CI when inspected), so there was no
test/build command to run beyond the checks below. All were run on this
machine (Node v24.21.0, Python 3.14.4):

- `node tests/ember-regressions.mjs` (from `Islamic-Dashboard/`):
  **`ember-regressions: 80 passed, 0 failed (80 checks)`**, exit 0.
  Breakdown: 32 static source checks (both files: dead-variable absence,
  SW-hang pattern absence, button wiring, CSS class definitions,
  escaping/guarding presence, all `$('id')` references resolving to
  markup ids) + 48 functional checks against the real `index.html`
  script executed in a stubbed Node `vm` sandbox (format/timezone
  helpers, `escHtml` fail-closed cases, parse fallbacks, color helpers,
  Qibla bearing/distance/great-circle math against independent Python
  spherical-formula vectors — NYC 58.48°/10306km, London 118.99°/4794km,
  Lagos 63.33°/4251km, Jakarta 295.15°/7920km — shared-audio-context,
  `fireNotification` popup path with no service worker, `printSchedule`
  label population, `downloadExcel` sheet rows via an XLSX stub).
- Negative control: with the pre-fix `prayerKey` bug reintroduced into a
  `/tmp` copy, the same sandbox call throws
  `ReferenceError: prayerKey is not defined` — proving the F1/F2
  functional test can fail on the old code.
- `node --check` on each extracted inline script: canonical main script
  OK; legacy Tailwind-config script OK; legacy main script OK (3/3).
- HTML tag-balance parse (Python `html.parser`): both files balanced,
  0 errors, 0 unclosed elements, before and after fixes.
- Serve smoke test (Python `http.server` on an ephemeral port, then shut
  down): `GET /index.html` 200 (136592 bytes), `GET /Islamic%20Dashboard.html`
  200 (91590 bytes), `GET /tests/ember-regressions.mjs` 200 (13088 bytes).
  This proves static serving only, not browser behavior.

## Found, not fixed (mechanism stated for each)

- **N1. Two divergent implementations in one tree.** `index.html` (Mizan
  v1.5.2: bottom-nav tabs, Qibla map/compass/AR, themes + custom colors,
  notification center, Hijri monthly pills, 4 events) and
  `Islamic Dashboard.html` (Tailwind layout, bilingual EN/AR labels,
  9 events — Ashura, Mawlid, Isra and Mi'raj, Laylat al-Qadr, Day of
  Arafah extra — Singapore method 11, capital-city preload, separate
  popup window, Friday last-hour alert) have drifted apart. Any fix
  must currently be made twice, and editors can easily patch the wrong
  file. Not resolved here: deleting either file destroys working
  behavior the other lacks, so choosing the canonical file is the
  owner's call. Recommendation: pick one, delete the other, and port
  any valued legacy-only items explicitly.
- **N2. Dormant mobile "daily-active" layout CSS.** Rules for
  `body.daily-active` (fixed full-screen Daily tab, ticker/header
  hidden) and `body.daily-scrolled` (revert to static flow) exist, but
  no script ever adds those classes, and the scroll threshold that
  should trigger `daily-scrolled` is unspecified anywhere. Enabling it
  would be a layout change beyond wiring a control, so it stays dormant.
  The unambiguous scroll-header wiring (F12) was done instead.
- **N3. Dead `monthly-error` element (canonical).** A styled red error
  box exists under the monthly controls but no code ever unhides it;
  fetch failures are reported inside the table body instead. Left as-is
  (removing markup is a content change; duplicating the message would
  be worse).
- **N4. Qibla map tiles ignore later theme toggles (canonical).** The
  CARTO dark/light tile layer is chosen once when the Leaflet map is
  created; toggling theme afterwards leaves mismatched tiles until
  reload. Fixing needs tile-layer swap logic; risk outweighs cosmetics
  here.
- **N5. Settings persist only on "Save Settings" (canonical).** Calendar
  pills and the method select update in-memory state immediately but do
  not write storage until Save (the theme toggle, inconsistently, writes
  immediately). Changing the persistence model is a behavior decision,
  left unchanged.
- **N6. Month/year numerals carry across calendar switch (canonical).**
  Switching Gregorian↔Hijri keeps the same month number, which denotes
  a different actual month in the other system. `jumpToToday()` maps
  correctly; the pill switch intentionally preserves selection. Left.
- **N7. Response-cache keys omit method/country/state (canonical).**
  Daily fallback key is `mizan_daily_<day>_<month>_<city>`; monthly is
  `mizan_month_<year>_<month>_<endpoint>_<city>`. The online path always
  refetches, so this only matters when offline after changing method:
  stale timings for the old method can be shown. Left (fix is trivial
  but touches cache invalidation semantics).
- **N8. Remaining fetches have no timeout (canonical).** Countries list,
  states/cities candidates, the first-run geoip lookup, and the GPS
  reverse-geocode call can still hang indefinitely (the first-run
  modal's Edit button stays dead until the geoip fetch settles). Only
  the two core prayer-time fetches got timeouts (F13); the rest degrade
  to existing placeholder/error text if they eventually fail.
- **N9. Hijri approximations remain when the API is unreachable
  (canonical).** `updateMonthYear()`'s default Hijri month/year formula
  and `calcEvents()`'s approximate Gregorian fallback can be off by a
  day, or pick a wrong target year near boundaries, when `gToH`/`hToG`
  fail. The online path is exact after F8.
- **N10. Legacy-file deeper issues (left by scope decision).** (a) Same
  load-date freeze as F7 (`currentDate` captured once) — no midnight
  rollover. (b) Events' Hijri year is approximated from the selected
  Gregorian year only (`parseInt((y-622)*1.0307)`, selected month
  ignored), so early-year events can list the wrong occurrence.
  (c) Alerts are poll-based (1s interval, 60s window); browsers throttle
  background-tab timers to ≥1/minute, so alerts can be missed when the
  tab is hidden — the canonical file's `setTimeout` scheduling avoids
  this. (d) `[dir="rtl"]` CSS and a `#lang-select` print rule are dead:
  no element carries that id and no code ever sets `dir`. (e)
  `getOrdinal()` is dead code (returns its argument).
- **N11. Minor canonical trivia (left).** `backgroundWorker` is declared
  and never used; the `notifiedPrayers` set is never pruned (in-memory
  only, ≤5 entries/day); `updateTicker()` rebuilds ticker `innerHTML`
  every countdown second (works, wasteful); Sunrise participates in the
  next-prayer countdown/pill in both files (apparent design choice).

## Unverified (plainly)

- **No browser or device run was performed.** Geolocation permission
  flows, compass `deviceorientation`, camera AR (`getUserMedia`),
  Notification permission prompts, Leaflet tile rendering, and print
  preview/pagination were not exercised in a real browser. Evidence is
  limited to syntax compilation, tag-balance parsing, static wiring
  checks, and the stubbed-sandbox functional tests above.
- **No live third-party calls were made.** Aladhan, countriesnow,
  geojs, BigDataCloud, CARTO tiles, SheetJS, Leaflet, and Google Fonts
  were stubbed or not fetched during tests (offline by design in the
  test file). API response-shape assumptions are as coded, not probed.
- **Midnight rollover (F7) is pinned statically, not by clock travel.**
  No browser was kept open across midnight and the sandbox has no
  clock-mocking harness; the check proves the rollover branch and
  mutable snapshot exist and the script compiles.
- **Excel output was verified at the rows/filename level via a stub**,
  not by opening the generated `.xlsx` in Excel/LibreOffice.
- Qibla bearings were verified against independent spherical-math
  vectors (above), not against a physical compass.

## Removals disclosure

None. No files were deleted, and no UI content, features, or settings
were removed from either HTML file. Additions: `tests/ember-regressions.mjs`,
this document (plus its workspace-root copy), missing CSS class
definitions (F11), a favicon link (F16), `aria-label` attributes (F17),
and the wiring/helpers named in F1–F15/L1–L7. Git was not committed,
pushed, or otherwise touched, per the brief.
