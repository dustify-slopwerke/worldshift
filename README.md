# worldshift

**Find out who's awake when you are.**

Worldshift is a client-only web app that maps the world by timezone and colors every
region from red to green by how much of its typical gaming evening overlaps your awake
window. It was built for late-night shifts, weekend fleets, and every game where the
hardest part is finding people online at the same time.

**Hosted instance:** <https://worldshift.dustify.com>

![Worldshift preview](docs/worldshift-preview.png)

## What it does

- Lets you enter your local awake window (`19:00 → 10:00` works, including overnight).
- Uses the detected IANA timezone, with a full timezone picker if you want to plan in
  another zone.
- Compares your window with the typical gaming window in 61 land timezone regions.
- Colors the map continuously from red (no overlap) to green (their full prime time is
  inside your window).
- Ranks the best gaming regions and lists every timezone's local time and overlap.
- Accounts for daylight saving time through the browser's IANA timezone data.
- Provides a texture overlay for the color scale, plus a full text table, so values do
  not depend on color alone.
- Stores your settings locally. No account, server, tracking, or API calls at runtime.

## Run locally

Requires Node.js 22.12+ (Node 24 LTS recommended).

```bash
npm install
npm run dev
```

Open the URL printed by Vite. To create a production build:

```bash
npm run build
npm run preview
```

Run the timezone/overlap tests:

```bash
npm test
```

## Docker

```bash
docker build -t worldshift .
docker run --rm -p 8080:80 worldshift
```

Or:

```bash
docker compose up --build
```

Then open <http://localhost:8080>. The final image is a static nginx container; no
application server or database is involved.

## How the score works

For every region, Worldshift converts two recurring daily windows into real UTC
instants for the current date:

1. Your awake window, using your selected timezone.
2. The typical gaming window (`18:00 → 01:00` by default), using that region's IANA
   timezone.

The shared time is the overlap of those two windows. The score is:

```text
shared time ÷ length of the region's gaming window
```

A region at 100% has its whole usual gaming evening inside your awake window. A region
at 0% shares none of it. The map uses today's UTC offsets, so the view changes across
daylight-saving boundaries.

The timezone polygons bundle is the current-rules "combined" dataset, which groups
areas that share the same timezone behavior. Antarctica is omitted from the map.

## Project structure

```text
src/
  App.tsx                 UI, state, rankings and accessible table
  components/
    WorldMap.tsx          SVG map, hover tooltip and mobile detail card
    TimeField.tsx         Controlled 24-hour time input
  lib/
    time.ts               IANA-aware window conversion and overlap scoring
    time.test.ts          Node test coverage for the schedule math
    color.ts              Red → amber → green score ramp
    map.ts                Typed access to the bundled geometry
  data/map.json           Simplified timezone regions + country borders
scripts/
  build-map-data.mjs      Regenerates src/data/map.json from source GeoJSON
Dockerfile                Multi-stage static nginx image
nginx.conf                SPA routing, caching, gzip and security headers
```

## Map data and attribution

- Timezone boundaries are derived from
  [timezone-boundary-builder](https://github.com/evansiroky/timezone-boundary-builder)
  (2026f, `combined-now`), using OpenStreetMap data.
- Country outlines are from
  [Natural Earth](https://www.naturalearthdata.com/) 1:110m admin-0 countries (public
  domain).
- OpenStreetMap data is © OpenStreetMap contributors and licensed under the
  [Open Database License](https://www.openstreetmap.org/copyright).

The checked-in `src/data/map.json` is already simplified and projected, so a normal
build does not download or process any external data. The optional regeneration script
expects a mapshaper-simplified timezone GeoJSON and a Natural Earth countries GeoJSON:

```bash
node scripts/build-map-data.mjs /path/to/tz-simplified.geojson /path/to/ne_110m_admin_0_countries.geojson
```
