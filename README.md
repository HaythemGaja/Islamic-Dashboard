# Mizan — Islamic Dashboard

Prayer times, Hijri calendar, Islamic events, and Qibla direction in a
single static web page. No build step and no local dependencies beyond
the HTML file itself.

## Run it

`index.html` is the current application (Mizan v1.5.2). Serve the folder
with any static file server, for example:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000/index.html> in a browser. Any static
host works the same way. Opening the file directly (`file://`) may
restrict browser features that need a secure context — geolocation,
camera, and notifications work on `https://` origins and on
`http://localhost`.

An internet connection is required at runtime: prayer times and
calendar data come from the Aladhan API, country/state/city lists from
countriesnow.space, IP geolocation from geojs.io, reverse geocoding
from BigDataCloud, map tiles from CARTO, and the Leaflet, SheetJS, and
Google Fonts assets from their CDNs. Settings, favorites, and cached
prayer times are stored only in the browser's `localStorage`. There are
no accounts, credentials, or keys.

The copy in this repository is not an installable/offline app: it ships
no web app manifest or service worker, so the Settings "Install App"
entry cannot be relied on and the page needs the network/API above.

## What's inside

- **Daily** — location clock in the prayer city's timezone, next-prayer
  countdown, today's six times, and the next Hijri event.
- **Monthly** — Gregorian or Hijri month table with Excel export and a
  print stylesheet.
- **Qibla** — bearing and distance to Mecca by map, compass, or camera
  AR, using the device location you grant in the browser.
- **Settings** — location (including GPS detect and favorites),
  calculation method, calendar display, notifications (in-app popup,
  adhan tone, background accuracy), light/dark theme and custom colors.

`Islamic Dashboard.html` (note the space in the name — URL-encode it as
`Islamic%20Dashboard.html` when linking) is an older Tailwind-based
implementation kept in the tree. It still works as a standalone page
but has drifted from `index.html`; new behavior belongs in
`index.html`. It additionally loads the Tailwind runtime from its CDN.

## Tests

Regression checks run on plain Node with no dependencies and no network:

```sh
node tests/ember-regressions.mjs
```

Run it from the repository root (the folder containing this README).
See `CHANGES-EMBER.md` for the history of fixes and known limitations.
