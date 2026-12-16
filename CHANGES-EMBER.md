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

---

# Second pass — 2026-12-15 (fresh eyes, again)

Scope: the same tree, read in full again. First-pass fixes F1–F17 and
L1–L7 were not redone; everything below is new in this pass. Baseline at
the start of this pass: `node tests/ember-regressions.mjs` reported
80 passed, 0 failed. No redesign, no new features, and no layout or
content changes beyond row order/visibility. No removals.

## Fixes in index.html

- **G1. Blank year when switching the monthly calendar.** `updateMonthYear()`
  preserved the previous year value blindly (`ySel.value=pY||defaultYear`).
  A Gregorian year such as 2026 has no matching option in the rebuilt Hijri
  range (and vice versa), so a real `<select>` ends up with no selection:
  empty value, blank year in the title, and a malformed monthly API URL.
  The preserved year is now kept only when it falls inside the rebuilt
  range, otherwise the current year for that calendar is used. (The legacy
  file already had this range guard.) Pinned with a spec-faithful select
  stub: pre-fix value was `''`.
- **G2. Saved calculation method overwritten on every startup.** `syncUI()`
  never applied `S.method`/`S.calendarType` to the Settings selects, and
  the startup `populateLoc()` call then overwrote the method select with
  the country default (`CM_DEF`). Fetches used the saved method while the
  dropdown and footer showed the default, and pressing Save silently
  adopted the default. `syncUI()` now restores both selects from `S`
  (only when a matching option exists), and the startup branch calls
  `syncUI()` again after `populateLoc()`. Fresh-detection (`firstTime`)
  and favorites (`applyFav`) set the method explicitly afterwards and are
  unaffected.
- **G3. Fuzzy state match always picked the empty placeholder.** In
  `loadStates()`, the fuzzy loop tested `autoState.includes(option.value)`;
  for the placeholder option the value is `''`, and every string includes
  `''`, so a non-exact state name always "matched" index 0 ("Select state")
  and loaded cities for an empty state. Added the same non-empty guard
  F4 used for countries. The `catch` path also now re-enables the state
  select, which previously stayed disabled after a failed fetch.
- **G4. GPS country detection matched prefix countries (e.g. Niger for
  Nigeria).** The F4 loop accepted the first option that was either exact
  or a substring, so with the alphabetical country list "Niger" matched a
  detected "Nigeria" before the exact option was reached. Matching is now
  two passes: exact first, fuzzy substring second (also guarding a missing
  `countryName`, which previously threw inside the loop). The same handler
  also gained a 12s geolocation timeout (mirroring Qibla) and a failure
  alert; previously a denied/timed-out fix (no timeout was set) ended the
  pulsing silently or not at all.
- **G5. `populateLoc()` exact-only country match.** Saved/favorite values
  match exactly, but the first-run geoip country name need not. Added a
  fuzzy fallback pass after the exact pass (non-empty guard), mirroring
  the GPS handler and the state matcher.
- **G6. Qibla map broke silently without Leaflet, and its 100ms init timer
  ignored mode switches.** `startQiblaMap()` called `L.map()` unguarded, so
  a failed Leaflet CDN load threw inside the timer and left a blank card.
  It now shows the existing error state (`Map library failed to load.`).
  The timer also now returns early if the mode changed within those 100ms,
  mirroring the camera late-stream guard from F10.
- **G7. Geolocation success after leaving the Qibla tab started sensors
  invisibly.** `startQiblaLocation()` auto-switched to the default mode on
  success even if the user had already left the tab, starting the camera
  stream/compass off-screen (the F9 leave-tab cleanup ran before the fix).
  Success now always records bearing and default mode, but only starts a
  mode when the Qibla tab is visible; the existing re-entry handler starts
  the stored mode on return.
- **G8. `localStorage` throws crashed flows.** F6 hardened `JSON.parse` but
  every `getItem`/`setItem` was still bare: a throwing storage (quota,
  blocked storage) aborted `loadSettings()` during startup, `saveSettings()`
  before its UI sync/refetch, theme toggling, favorites, day-range saves,
  and — worst — turned successful daily/monthly fetches into "network
  error" cache fallbacks when the cache write threw. Added `safeGetItem()`/
  `safeSetItem()` and routed all 8 reads and 8 writes through them; exactly
  one `getItem` and one `setItem` remain in the file, inside the helpers.
- **G9. Time formatting guards.** `fmtT('abc')` rendered `12:undefined AM`
  and out-of-range values such as `25:00`/`12:60` rendered wrapped times.
  Non-numeric or out-of-range hour/minute now returns `--:--`.
  `fetchTodayHijri()` also zero-pads its `DD-MM-YYYY` date like every other
  Aladhan call in the file (it sent `5-4-2026`).
- **G10. Country placeholder stuck on "Loading…".** After the countries
  fetch appended options, the originally selected placeholder still read
  "Loading…"; on fetch failure the `catch` was empty and it read
  "Loading…" forever. Success now relabels it "Select country" and failure
  relabels it "Error" (mirroring the legacy file).
- **G11. Antipodal great-circle zigzag.** For a user at (near) the exact
  antipode of Mecca, `sin(d)` is ~0 and `getGreatCircle()` produced 101
  wildly swinging points (verified: latitudes swinging ±21°). Near-zero
  `sin(d)` now returns the two endpoints directly.
- **G12. Denied notification toggle invoked full `saveSettings()`.** On
  permission denial `handleMasterToggle()` called `saveSettings()`, which
  re-reads every Settings select into `S` and runs `syncUI()`+`refreshAll()`;
  a denied test alert could therefore silently persist half-edited location
  fields and trigger a full refetch. The success path already persisted
  directly; denial now does the same via `safeSetItem()`.

## Fixes in the legacy file

Numbering follows the test names. There is no L11: the suspected
invalid-date fallback in `calculateSpecialDays()` turned out to already
use the numeric maximum date, so nothing was changed there.

- **L8. Favorite with an unresolved state loaded nothing.** `applyFavorite()`
  relied on `loadStates()`→`loadCities()` to apply the favorite city. When
  the saved state was not in the rebuilt list (including the `"N/A"` value
  saved for stateless countries), neither branch called `loadCities()`, so
  the city was never set and no prayer times were fetched. `applyFavorite()`
  now falls back to setting the city and fetching daily+monthly itself when
  the city input does not already hold the favorite city.
- **L9. Storage throws (same defect as G8).** Added `safeGetItem()`/
  `safeSetItem()`; all 3 reads and 2 writes routed through them. A throwing
  `getItem` in `loadFavorites()` previously aborted `initApp()` before
  autodetect and most listeners were attached.
- **L10. Time-format guards (same defect as G9).** `cleanTime()`,
  `formatTime12()`, and `formatTime12Plain()` threw on missing/malformed
  timing strings, aborting table rendering/countdown. They now return
  `--:--` for missing, non-numeric, or out-of-range (hour > 23) values.
- **L12. Excel filename used the raw city.** `Prayer_Times_${city}_…` put
  user-typed city text (spaces, slashes) into the download filename. It now
  uses the same slug as the canonical file.
- **L13. Alarm-modal close button had no accessible name.** Added
  `aria-label="Close"` to `#modal-close-x` (the canonical equivalent was
  F17; this file's button had neither label nor title).
- **L14. Core fetches had no timeout (same defect as F13).** The daily
  widget fetch, the monthly table fetch, and each per-event fetch in
  `calculateSpecialDays()` could hang forever on a stalled connection,
  leaving perpetual loading states (for events, one stalled request blocked
  all nine). Added 12s `AbortController` timeouts to the two prayer-time
  fetches and a 3.5s timeout per event fetch, mirroring the canonical
  patterns; failures fall through to the existing error paths.

## Tests and exact results (second pass)

No build command exists in this tree (unchanged from the first pass), so
the checks below are the whole verification. All were run on this machine
(Node v24.21.0, Python 3.14.4):

- `node tests/ember-regressions.mjs` (from `Islamic-Dashboard/`):
  **`ember-regressions: 137 passed, 0 failed (137 checks)`**, exit 0.
  That is the original 80 checks plus 57 new ones: 22 static source checks
  (storage-helper singularity in both files, G1 clamp, G2 restore wiring,
  G3/G4/G5 matching guards and pass order, G6/G7 guards, G10 labels, G12
  direct persist, G9 padding, L8 fallback, L10 guards, L12 slug, L13 label,
  L14 timeouts) and 35 functional checks in the stubbed `vm` sandbox,
  including a spec-faithful `<select>` stub for G1/G3/G5 and a full
  `DOMContentLoaded` invocation capturing the real GPS click handler for
  G4 (detected "Nigeria" must beat the earlier prefix option "Niger").
  Legacy-file fixes are pinned statically, as in the first pass; the legacy
  script is not executed in the sandbox.
- Negative control: the extended test file run against pre-fix copies of
  both HTML files (kept outside the tree in `/tmp/secondpass-prefix`):
  **95 passed, 42 failed (137 checks)**. All 80 first-pass checks pass on
  the old tree; 42 of the 57 new checks fail there (the other 15 already
  held), including `G1 year not blank (got '')`, `G3 fuzzy state value
  (got "")`, `G4 GPS exact country beats prefix (got "Niger")`, and
  `G9 fmtT abc (got "12:undefined AM")` — proving the new pins bite.
- `node --check` on each extracted inline script: canonical main script
  OK; legacy Tailwind-config script OK; legacy main script OK (3/3).
- HTML tag-balance parse (Python `html.parser`): both files balanced,
  0 errors, 0 unclosed elements.
- Serve smoke test (Python `http.server`, ephemeral port, then shut down):
  `GET /index.html` 200 (138162 bytes), `GET /Islamic%20Dashboard.html`
  200 (92805 bytes), `GET /tests/ember-regressions.mjs` 200 (27914 bytes).
  Static serving only, not browser behavior.
- Secret scan of the tree (password/secret/api-key/private-key patterns):
  no matches.

## Found, not fixed (second pass)

- **N12. Requested date is the browser-local date, not the city's date
  (both files).** `fetchDaily()` (and the legacy daily fetch) request
  `timingsByCity/{browser-today}` and `fetchTodayHijri()` uses the browser
  date, while the countdown clock uses the city's timezone. When the city
  is across the dateline from the browser, the fetched "today" can be off
  by one day until the F7 midnight rollover re-derives the date from the
  prayer timezone. Correcting it needs the API's date semantics (whether an
  omitted date means city-today), which were not probed live; left.
- **N13. API-generated strings inserted via `innerHTML` (both files).**
  `renderTable()` and the daily list interpolate API fields (weekday,
  month names, readable date) unescaped. No user-typed or geo-API data
  flows into those sinks (locations are all `textContent`), and the fields
  are server-generated enumerations; left as trusted-input rendering.
- **N14. After Isha, "next" is tomorrow's Fajr at today's time (both
  files).** The countdown rolls Fajr to the next calendar day without
  refetching, so it can be off by the day-to-day Fajr drift (minutes).
  Fixing needs a tomorrow fetch; left.
- **N15. `Intl` hour `24` at midnight on old engines (both files).** With
  `hour12:false`, older engines could report hour 24 for midnight, making
  that tick's local time one day ahead until the next tick's rollover
  branch runs. Modern spec engines return 0–23. Not reproduced here; left.
- **N16. Remaining loader fetches still have no timeout (both files).**
  Countries/states/cities (and canonical geoip/reverse-geocode, legacy
  capital/geojs) can still hang indefinitely — including the canonical
  first-run modal, whose Edit button stays inert while the geoip fetch is
  pending (same mechanism as N8). Only the core prayer/event fetches are
  timed out (F13, L14).
- **N17. Each color-swatch change triggers a full `saveSettings()` +
  `refreshAll()` refetch (canonical).** Correct but wasteful (one daily +
  one monthly request per tweak, plus a spurious "Saved" button flash).
  Persisting colors directly would change the save model (see N5); left.
- **N18. Legacy `saveFavorite()` returns silently without country/city.**
  Unlike the canonical alert, it gives no feedback. Cosmetic; left.

## Unverified (second pass, plainly)

- **Still no browser or device run.** Geolocation prompts, compass/camera,
  Leaflet rendering, notification permission UX, and print output were not
  exercised in a real browser. G4/G7 are pinned by invoking the real
  handlers in the `vm` sandbox with stubbed geolocation/fetch, not by a
  device GPS fix.
- **`<select>` semantics are modeled, not observed.** The G1/G3/G5 pins use
  a stub implementing the HTML spec rule (assigning a value with no matching
  option selects nothing and reads `''`). The country-list ordering behind
  G4 (Niger before Nigeria) is assumed alphabetical as returned by the API;
  the exact-before-fuzzy fix is correct under any ordering.
- **No live third-party calls were made.** Geojs, BigDataCloud,
  countriesnow, Aladhan, Leaflet, and CARTO tiles were stubbed. Whether
  geoip country names actually differ from list names at the G5 site is
  assumed, not probed.
- First-pass unverified items carry over unchanged (midnight rollover by
  clock travel, `.xlsx` opened in a spreadsheet app, physical compass).

## Removals disclosure (second pass)

None. No files were deleted and no UI content, features, or settings were
removed from either HTML file. Additions: `safeGetItem()`/`safeSetItem()`
in both files, the G1–G12/L8–L14 changes above, 57 new checks plus harness
support (DOMContentLoaded capture, `createElement`/`body` stubs, faithful
select stub) in `tests/ember-regressions.mjs`, and this section. Prefixed
pre-fix copies used for the negative control live outside the tree in
`/tmp/secondpass-prefix` and are not part of the deliverable. Git was not
committed, pushed, or otherwise touched (this workspace copy has no `.git`
metadata).

---

# Third pass — 2026-12-15 (targeted: buildability, README, security/prayer correctness)

Scope: only the pass-3 themes — clean-checkout buildability, README
accuracy, and security/correctness of the prayer-time computation.
Pass 1–2 fixes (F/G/L) were not redone. Baseline at the start of this
pass: `node tests/ember-regressions.mjs` reported 137 passed, 0 failed.
There are no exported/native components in this tree to audit (static
web pages only: no Android/iOS/Electron project files, no app
manifest), so the exported surface reviewed here is the CDN assets and
the legacy file's popup window. No redesign, no new features, and no
removals.

## Fixes

- **H1. Prayer alerts fired at the browser's wall time, not the city's.**
  `schedulePrayerNotifications()` (canonical) built the prayer instant
  from the prayer-timezone wall parts but subtracted the real `now`, so
  the delay was off by the browser-vs-city timezone difference whenever
  they differed (a favorite or searched city abroad). Probe evidence
  (sandbox, browser tz America/Indianapolis, target 90 minutes ahead on
  the Asia/Tokyo wall clock): scheduled 55,793,794 ms, want ~5,394,000
  ms — off by ~14 hours. The delay is now computed against a pseudo-now
  built from the same prayer-timezone parts, matching the countdown
  tick's existing wall-clock model (post-fix probe: 5,369,000 ms).
  Caveat: this keeps the countdown's wall-clock semantics, so an
  interval spanning the prayer city's DST transition can still be off
  by the transition hour; it now at least fires when the displayed
  countdown reaches zero.
- **H2. Hijri default month/year formula was wrong most of the year.**
  When the `gToH` result was not yet in, `updateMonthYear()` fell back
  to `Math.round(((CY-622)*12.3683+(CM+1))%12)`, which cannot track the
  Hijri month within a Gregorian year. Evidence: against
  `Intl` islamic-umalqura on weekly samples across 2024–2030, the
  formula month mismatched in 336/336 samples and the year in 16/336
  (e.g. Dec 2026: formula month 1, real month 7). The fallback is now
  the same `Intl` islamic-umalqura computation the legacy file already
  uses, with the old formula kept only inside `catch`. API data still
  takes precedence when present. Test vectors (both `islamic` and
  `islamic-umalqura` agree): 2026-02-18 = Ramadan 1447, 2026-12-15 =
  Rajab 1448.
- **H3. API date strings reached `innerHTML` unescaped (both files).**
  Canonical `renderTable()` interpolated the API `readable` date,
  weekday, and Hijri month names raw (sandbox probe with API-shaped
  hostile fields produced raw `<img`/`<svg`/`<b>` tags in the row);
  `calcEvents()` did the same with the API Gregorian string. All four
  now go through the existing `escHtml()`; valid data renders
  identically. Legacy file had no `escHtml` and three sinks of the same
  class: added the helper and escaped the weekday display and the
  events Gregorian string. Legacy `formatTime12()`/`formatTime12Plain()`
  also passed the raw minute substring into `innerHTML` and accepted
  minute 60 (probe: `12:60` rendered as `12:60 PM/م`;
  `05:05<img …>` injected the tag; `05:5` rendered unpadded). They now
  guard minute 0–59 and rebuild the minute numerically, zero-padded —
  the same guards the canonical `fmtT` got in G9.
- **H4. Pinned CDN assets had no SRI.** The version-pinned SheetJS and
  Leaflet script/style URLs in `index.html` (and SheetJS in the legacy
  file) now carry `integrity="sha384-…"` plus
  `crossorigin="anonymous"`. Hashes were computed from the downloaded
  bytes twice (identical redownloads), both CDNs serve
  `Access-Control-Allow-Origin: *` (verified), and a Python
  `hashlib`/`base64` cross-check confirms the values in the files. One
  trap caught by that cross-check: the first computed digests were hex
  strings, which browsers would reject (and block the assets) — they
  were replaced with the correct base64 SRI values before finishing.
- **H5. Settings footer version was blank.** `APP_VERSION`/`APP_DATE`
  were declared and the footer elements existed, but nothing ever
  assigned them (one occurrence each in the file: the markup), so every
  user saw "Version ·" with nothing after it. The startup handler now
  populates both elements (guarded).
- **H6. No README existed.** A clean checkout had two HTML files (one
  with a space in its name), no statement of which is current, and no
  run or test instructions. Added `README.md` at the repo root, written
  only from what the code does: `index.html` is canonical (v1.5.2);
  serve the folder statically (`python3 -m http.server 8000` example);
  internet is required for the named APIs/CDNs; geolocation, camera,
  and notifications need a secure context (https or localhost);
  settings live in `localStorage` only; the legacy file is the older
  Tailwind implementation and is URL-encoded as
  `Islamic%20Dashboard.html`; tests run via
  `node tests/ember-regressions.mjs`. It deliberately does not claim
  installability/offline use (see N19).

Checked and not a defect: the Aladhan `timingsByCity` date needs no
zero-padding — live probes with `5-4-2026` and `05-04-2026` returned
identical 200 responses, so the unpadded dates in both files were left
alone. The legacy popup's `document.write` was also reviewed: only
internal strings reach it (hardcoded prayer names and the now
numeric-rebuilt `formatTime12Plain` output).

## Tests and exact results (third pass)

No build command exists in this tree (unchanged); the regression file
is the verification. All run on this machine (Node v24.21.0,
Python 3.14.4):

- `node tests/ember-regressions.mjs` (from `Islamic-Dashboard/`):
  **`157 passed, 0 failed (157 checks)`**, exit 0. Original 137 plus
  20 new: 11 static (H1 pseudoNow, H2 Intl fallback, H3 escaping and
  legacy minute guards, H4 SRI values/counts, H5 wiring, H6 README
  presence/instructions) and 9 functional in the stubbed `vm` sandbox
  (H1 Tokyo +90-minute schedule, H2 four default month/year checks,
  H3 hostile-field `renderTable`, H5 version/date text after the real
  `DOMContentLoaded` handler).
- Negative control: the extended test file run against pre-fix copies
  in `/tmp/pre3`: **139 passed, 18 failed (157 checks)**. 18 of the 20
  new checks fail there (the two H2 year checks already held on the
  old formula for those dates), including
  `H1 cross-tz schedule (got 55765292, want ~5366000)`,
  `H2 hijri default month 2026-12-15 (got "1", want "7")`, and
  `H5 version displayed (got undefined)`.
- Clean-copy check: the whole tree copied to `/tmp/clean3` (outside
  the workspace) and tested/served from there: tests again
  **157 passed, 0 failed**; static serving returned
  `GET /index.html` 200 (139149 bytes),
  `GET /Islamic%20Dashboard.html` 200 (93268 bytes),
  `GET /README.md` 200 (2503 bytes). Static serving only.
- `node --check` on each extracted inline script: 3/3 OK. HTML
  tag-balance parse: both files balanced, 0 errors, 0 unclosed.
- Secret-pattern scan (api-key/password/secret/private-key patterns)
  across both HTML files, README, and tests: no credential matches.

## Found, not fixed (third pass)

- **N19. Install/offline cannot happen as shipped (canonical).**
  Settings has an "Install App" section (`display:none` until a
  `beforeinstallprompt` event) promising "quick offline access", but
  the tree ships no web app manifest and registers no service worker,
  so the prompt cannot fire for this page and nothing works offline.
  Adding a manifest, icons, and a service worker is new-feature
  territory beyond this pass's bar, so it is documented instead; the
  new README states the non-installable position plainly.
- **N20. SRI is not possible for every CDN asset.** The legacy file's
  Tailwind runtime (`cdn.tailwindcss.com`) is unpinned and its bytes
  are not stable enough to pin a hash, and Google Fonts CSS is
  generated per request in both files. Those remain unpinned; only
  the pinned-version assets got SRI (H4). The legacy notification icon
  image (flaticon URL) is likewise left unpinned.
- **N21. Malformed timing objects still break the countdowns.**
  Canonical `schedulePrayerNotifications()`/`startCountdown()` call
  `timings[key].split(...)` unguarded, so a 200 response missing a
  prayer key throws and the countdown never starts (the daily list
  itself renders through the guarded `fmtT`). Legacy `cleanTime()`
  returns the raw string, so a malformed time becomes `Invalid Date`
  in its countdown. There is no correct fallback prayer time to
  substitute, and the live Aladhan shape was verified to include all
  six prayers, so this is recorded rather than padded with invented
  defaults. Pass-2 items N12/N14 (browser-date requests, tomorrow's
  Fajr at today's time) also remain as previously recorded.

## Unverified (third pass, plainly)

- **Still no browser or device run.** H1 is pinned with stubbed timers
  in the sandbox (the captured delay), not by a real alarm firing in a
  foreign timezone; SRI blocking/acceptance was not observed in a
  browser — the hashes were verified by two independent downloads, a
  Python cross-check, and observed CORS headers, but no browser
  enforced them here. README feature claims are from reading the code,
  not from exercising the page.
- Live calls this pass were limited to the evidence probes above
  (Aladhan timings shape/padding, CDN downloads and headers). No
  geolocation, camera, compass, notification permission, or print
  flow was exercised live.
- First- and second-pass unverified items carry over unchanged.

## Removals disclosure (third pass)

None. No files were deleted and no UI content, features, or settings
were removed from either HTML file. Additions: `README.md`, the
`pseudoNow` delay computation, the Intl Hijri fallback, `escHtml`
escaping at the H3 sinks, SRI attributes on four pinned CDN tags, the
version-footer assignments, legacy `escHtml`/minute guards, 20 new
checks plus `schedulePrayerNotifications`/`renderTable` harness
exports, and this section. Pre-fix copies for the negative control
live outside the tree in `/tmp/pre3` and are not part of the
deliverable. Git was not committed, pushed, or otherwise touched
(this workspace copy has no `.git` metadata).

---

# Fourth pass — 2026-12-15 (targeted: performance + accessibility only)

Scope: only the pass-4 themes — measurable waste and controls a
keyboard/screen-reader user cannot properly reach. Pass 1–3 fixes
(F/G/H/L) were not redone. Baseline at the start of this pass:
`node tests/ember-regressions.mjs` reported 157 passed, 0 failed.
Evidence was gathered before any edit: a DOM-association audit
(controls with no programmatic name), CDN byte counts, an `Intl`
construction benchmark, contrast-ratio computation for every
text/background token pair, and stubbed-sandbox probes counting
`Intl` constructions, ticker/clock DOM writes, fetch overlap, and
the network cost of one color-swatch change. No redesign, no new
features, and no layout/content changes beyond visibility of
already-present focus indicators. One color token changed for
contrast (K11, disclosed). No removals: the SheetJS script tag
moved from the head into a lazy loader with the same SRI hash
(K4) — the feature and asset are unchanged, only when it loads.

## Fixes in index.html

- **K1. Most form controls had no accessible name.** Audit probe:
  22 of 27 `select`/`input` controls were unnamed — labels sat next
  to selects without `for`, the header Favorites select had no label
  at all, and the 10 color-swatch inputs had neither `id` nor any
  name. Added `for=` to the 11 labels (Month, Year, From/To Day,
  monthly Favorites, Saved Locations, Country, State, City, Method,
  Calendar Display), `aria-label="Favorites"` to the header select,
  and an `aria-label` (visible label text + "color") to each swatch.
  Post-fix audit: 0 unnamed in both files. No visual change.
- **K2. Keyboard focus was invisible on toggles and the header
  Favorites select.** The five checkbox toggles hide their real
  input (`opacity:0; width:0; height:0`) with no `:focus-visible`
  style on the visible track/knob, and `.fav-mini` set
  `outline:none` with no replacement. Added `:focus-visible`
  outlines (gold, offset) for `.tog`, `.nmc-toggle-wrap`, and
  `.fav-mini`. The selects/inputs already recolor their border on
  `:focus`, so they were left alone.
- **K3. Infinite animations ignored reduced-motion.** Only `.spin`
  was exempted. The 55s ticker scroll, alarm/popup sway, GPS pulse,
  auto-blink, AR arrow/kaaba pulses, and entrance animations all ran
  regardless, and the ticker had no pause control. The existing
  `prefers-reduced-motion` block now disables all of them (and
  smooth scrolling). No change for other users.
- **K4. SheetJS (944,491 bytes, measured) blocked first paint on
  every load but is only used by the Excel button.** Removed the
  synchronous head script; `downloadExcel()` is now `async` and
  awaits `ensureXLSX()`, which injects the same pinned URL with the
  same SRI hash (`sha384-QCId…`) and `crossorigin` on first use,
  dedupes concurrent calls, and resolves `false` on error so the
  existing "failed to load" alert path is preserved (pinned
  functionally). The pass-1 "XLSX guard" check and the pass-3 H4
  SRI count were updated to the loader form (see Tests).
- **K5. Leaflet JS (147,171 bytes) was parser-blocking; the font
  CDN actually serving files had no preconnect.** Leaflet's script
  now carries `defer` (it is only touched inside Qibla flows, after
  `DOMContentLoaded`, and the G6 missing-library guard is retained;
  its 14,806-byte CSS stays blocking to avoid map layout jump).
  Added `<link rel="preconnect" href="https://fonts.gstatic.com"
  crossorigin>` next to the existing `fonts.googleapis.com` hint.
- **K6. Daily and monthly prayer fetches ran sequentially.**
  Sandbox probe with 120ms-delayed stubs: `refreshAll()` took
  ~298ms (120 + 120 + overhead) because `await fetchDaily()` ran
  before `fetchMonthly()` started, although the two are independent.
  They now run under one `Promise.all`; pinned by a deferred-stub
  test proving both requests are in flight before either resolves.
- **K7. The one-second tick rebuilt formatters and DOM every
  second.** Probe: one `startCountdown` constructed 6
  `Intl.DateTimeFormat` objects (5 scheduling + 1 tick) and wrote
  ticker and clock `innerHTML` each tick; `updateTicker()` also
  rebuilt its date string via `toLocaleDateString` every second.
  Node benchmark: construct+format 204ms/2000 vs reuse 16ms/2000.
  Fixes: a per-timezone cached formatter (`tzFormatter`) shared by
  the tick and the scheduler; the ticker date string cached per
  day; the big clock written only when its HH:MM label changes
  (was every tick); and the ticker now rebuilds its `innerHTML`
  only when city/country/next-event/date change — per-second
  updates set `textContent` on the `#ticker-countdown` span (the
  full-rebuild path still escapes via `escHtml`, and a missing
  span falls back to rebuild, covering `fetchDaily()`'s direct
  ticker write). Compass/AR rAF loops also no longer rewrite their
  status line or flip classes every frame — writes happen only on
  aligned/rotate and left/right/aligned state changes. (The
  per-second prayer-badge span recreation remains; see
  found-not-fixed.)
- **K8. One color-swatch tweak fired a full save + refetch**
  (resolves pass-2 N17). Probe: a single swatch `change` invoked
  `saveSettings()` — "Saved" flash on the Save button, a
  `refreshAll()` (daily + monthly + events fetches with a real
  city), and silent capture of any unsaved select edits (the same
  side effect G12 removed from the notification-denial path; with
  an empty city input the probe persisted `city:''`). The swatch
  `change` handler and the Clear Colors button now persist `S`
  directly via `safeSetItem` (the theme toggle already did exactly
  this). Colors still apply live on `input`; the N5 save model for
  selects is untouched.
- **K9. Modals were unnamed divs that never took focus.** The
  alarm and location-confirm overlays now carry `role="dialog"`,
  `aria-modal="true"`, and a label (`aria-labelledby` prayer name /
  `aria-label` Confirm location), and opening either moves focus
  to its primary control (Dismiss / Edit). Pinned functionally via
  the sandbox `focus()` stub.
- **K10. The active nav tab was visual-only.** Added
  `aria-current="page"` to the default Daily button and synced it
  in the one tab-switch handler that toggles `.active`
  (`switchTab()` routes through the same click).
- **K11. Dark-theme nav labels failed contrast.** Computed:
  `--nav-dim #64748b` on `--bg #232736` = **3.12:1** for the 0.62rem
  inactive nav labels (AA needs 4.5:1). Dark `--nav-dim` is now
  `#94a3b8` (the existing `--text-3`, 5.79:1 on the same bg). Every
  other token pair already passes (lowest remaining: light
  `--text-3` on `--bg` at 4.55:1); the light token is unchanged.

## Fixes in the legacy file (`Islamic Dashboard.html`)

Same defect classes, smallest forms; this file's script is pinned
statically, not executed in the sandbox (as in passes 1–3).

- **M1. Labels unassociated (10 of 11 controls unnamed).** Added
  `for=` to the 9 labels (Country, State, City, Calendar, Method,
  Month, Year, Start, End — the bilingual `data-key` elements keep
  their runtime text swapping) and `aria-label="Favorite city"` to
  the favorites select, which had no label element at all.
- **M2. Icon-only buttons named only by `title`.** Added
  `aria-label` to Save/Delete favorite (mirroring the canonical
  names) and to the notification button, whose `title` is rewritten
  by `checkNotificationPermission()` for four permission states —
  each of those four sites now sets the matching `aria-label` too,
  so the name cannot go stale.
- **M3. No reduced-motion handling at all.** Added a block
  disabling the infinite `animate-bounce-slight` (alarm box),
  `animate-pulse`, and `animate-spin` utilities under
  `prefers-reduced-motion`.
- **M4. Same head waste as K5.** SheetJS (sync, 944KB) now carries
  `defer` (lazy-loading was not used here because this file's
  script is never executed by the harness — defer is the
  statically verifiable form), and both font preconnects
  (`fonts.googleapis.com`, `fonts.gstatic.com` crossorigin) were
  added; there were none. The Tailwind runtime script stays
  synchronous: deferring it would break the initial layout (it
  generates the page's CSS) — see found-not-fixed.
- **M5. Legacy tick constructed an `Intl` formatter and a locale
  time string every second.** The formatter is now built once per
  `startCountdown` (`dayFormatter`, same options) and the clock
  text is formatted from the already-computed local parts
  (output verified identical to the `en-US` sample:
  `1:05:09 PM` / `12:05:09 AM`).
- **M6. Alarm modal unnamed and unfocused.** Added
  `role="dialog" aria-modal="true" aria-labelledby="modal-prayer-name"`
  and focus the Dismiss button when `showNotification()` unhides it.

## Tests and exact results (fourth pass)

No build command exists in this tree (unchanged), so the checks
below are the verification. All run on this machine
(Node v24.21.0, Python 3.14.4):

- `node tests/ember-regressions.mjs` (from `Islamic-Dashboard/`):
  **`188 passed, 0 failed (188 checks)`**, exit 0. That is the
  original 157 plus 31 new: 21 static (K1 label/swatch/top-select
  associations, K2 focus styles, K3/M3 reduced-motion, K4 loader +
  SRI, K5/M4 defer + preconnects, K6 parallel form, K7 formatter/
  ticker/clock/compass guards, K8 direct persist, K9/M6 dialog
  semantics + focus calls, K10 aria-current, K11 token, M1/M2
  names, M5 hoist) and 10 functional in the stubbed `vm` sandbox
  (K6 deferred-fetch overlap, K8 color change persists with zero
  fetches and keeps the in-memory city, K7 exactly one formatter
  construction across two `startCountdown` calls + scheduling and
  the ticker span path, K9 focus on both modals, K4 Excel alert
  when the library cannot load). Two pre-existing checks were
  updated in place for K4's relocation: the pass-1 XLSX-guard
  check now matches the loader's `typeof XLSX!=='undefined'`, and
  H4's SRI tag count is 2 (Leaflet CSS+JS) plus the loader's
  `s.integrity=` assignment — the pinned hashes themselves are
  unchanged. Harness support added: `focus()`/`removeAttribute()`
  stubs and `refreshAll`/`startCountdown`/`updateTicker`/
  `initColorCustomizer`/`firstTime` exports; the two
  `downloadExcel` calls now `await` the async function.
- Negative control: the extended suite run against pre-fix copies
  in `/tmp/pre4neg` (alternate tree via symlinked test/README):
  every Pass-4 static check fails there, as do the updated
  XLSX-guard and H4 checks and the K6 overlap check — 24 failures
  — after which the run hangs at the K6 `await pending` and exits
  13 (unsettled top-level await): pre-fix sequential
  `refreshAll()` never starts the monthly fetch until daily
  resolves, and the deferred monthly stub is then never resolved
  by the test. The remaining 9 functional checks are unreached on
  the old tree; their static counterparts fail there too.
- `node --check` on each extracted inline script: canonical main
  script OK; legacy Tailwind-config script OK; legacy main script
  OK (3/3).
- HTML tag-balance parse (Python `html.parser`): both files
  balanced, 0 errors, 0 unclosed elements.
- Post-fix association audit (same probe as pre-fix): canonical
  unnamed controls 22 → **0**, legacy 10 → **0**; textless buttons
  without a name: none in either file.
- Serve smoke test (Python `http.server`, ephemeral port, then
  shut down): `GET /index.html` 200 (142142 bytes),
  `GET /Islamic%20Dashboard.html` 200 (94430 bytes),
  `GET /tests/ember-regressions.mjs` 200 (42342 bytes),
  `GET /README.md` 200 (2503 bytes). Static serving only.
- Secret-pattern scan (api-key/password/secret/private-key
  assignments) across both HTML files, README, and tests: no
  matches. Machine `df`/quota note: creating the negative-control
  copies initially hit the user disk quota; the prior passes'
  `/tmp/pre3`, `/tmp/secondpass-prefix`, and `/tmp/clean3` temp
  trees were deleted to free it (they were never deliverables),
  and `/tmp/pre4neg` was removed after this pass for the same
  reason.

## Found, not fixed (fourth pass)

- **Per-second badge/timer-span recreation remains (both
  files).** The canonical tick still removes and recreates the
  next/previous prayer badge spans each second, and the legacy
  tick recreates its timer spans likewise. K7 took the formatter,
  ticker-reparse, date-string, and clock writes; rewriting the
  highlight render risks the next/past styling with no browser
  here to verify it, and the remaining cost is two small span
  swaps per second. Recorded rather than padded.
- **Modals have focus-on-open but no trap, return-focus, or Esc
  (both files).** Tabbing can still leave the dialog and focus is
  not restored to the invoker on close. A correct trap is new
  interaction code that needs a real browser/DOM to land safely;
  naming + initial focus (K9/M6) is the verifiable minimum.
- **Leaflet is deferred, not lazy-loaded (canonical).** 147KB now
  downloads and parses after parsing instead of blocking it, but
  sessions that never open Qibla still pay the download (usually
  HTTP-cached). True lazy loading needs async restructuring of
  the G6/G7-guarded map-init timer sequence — disproportionate
  risk next to the SheetJS lazy-load (86% of the head bytes).
- **Legacy Tailwind runtime stays synchronous (M4 note).** It
  generates the stylesheet the first paint depends on; deferring
  or replacing it is a redesign of the non-canonical file (see
  N1), out of this pass's scope. Legacy SheetJS likewise got
  `defer` only, not the canonical lazy loader, because its script
  is not harness-executed.
- **Scroll-header handler writes attributes on every scroll event
  (canonical).** `onScrollHeader` toggles classes and sets
  `aria-hidden` even when the state hasn't changed. Scroll bursts
  are brief and the writes are cheap native calls; a state guard
  would be unverifiable-without-browser churn for negligible gain.
- **`appearance:none` selects show no dropdown chevron
  (canonical).** The controls are fully operable (pointer cursor,
  keyboard, associated labels after K1); adding a chevron glyph is
  visual design, left alone.
- Pass-2 N17 is **resolved** by K8. Pass-1 N11's ticker waste is
  narrowed by K7 (per-second `innerHTML` reparse → span
  `textContent`; date reformatting eliminated) with the badge
  remainder noted above. All other N-items carry over unchanged,
  including N19 (install prompt still cannot fire — no manifest
  or service worker; adding them remains new-feature territory).

## Unverified (fourth pass, plainly)

- **Still no browser or device run.** `defer`/lazy-load timing,
  focus movement and `:focus-visible` rendering, reduced-motion
  enforcement, ticker span updates in a real DOM, compass/AR
  write-guards under `requestAnimationFrame`, and Leaflet under
  `defer` were verified by sandbox/static pins and code-path
  reasoning, not observed in a browser. Screen-reader naming is
  verified by association audit (label `for`/`aria-label`
  presence), not listened to.
- Contrast ratios are computed from the CSS tokens (WCAG relative
  luminance formula), not measured from rendered pixels.
- The generated `.xlsx` was again verified only through the XLSX
  stub (rows/filename/alert paths), not opened in a spreadsheet
  app. No live third-party calls beyond the CDN size probes
  (SheetJS, Leaflet JS/CSS) were made this pass.
- First- through third-pass unverified items carry over unchanged.

## Removals disclosure (fourth pass)

None from the tree's behavior: no files, features, UI content, or
settings were deleted from either HTML file. The SheetJS head
`<script>` tag was relocated into the `ensureXLSX()` lazy loader
with its SRI hash intact (K4) — the library still loads, on first
Excel export instead of every page load. Additions: cached
`tzFormatter`, ticker signature/date caches and `#ticker-countdown`
span, `lastClockLabel` guard, compass/AR state guards, modal
dialog attributes + `aria-current` sync, label/`aria-label`/
focus-visible/reduced-motion CSS, legacy `dayFormatter` hoist and
manual clock text, 31 new checks plus harness support, and this
section. Outside the tree, this pass deleted the earlier passes'
`/tmp` negative-control copies (`pre3`, `secondpass-prefix`,
`clean3`, and its own `pre4neg` after use) solely to relieve the
machine's user disk quota; none were deliverables. Git was not
committed, pushed, or otherwise touched (this workspace copy has
no `.git` metadata).
