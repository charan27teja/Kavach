# Pehara monitoring

Run `node src/pehara.ts` and open [the local command room](http://127.0.0.1:3215/admin). It uses a local exercise database. Keep this server private. Use fictional reports only.

## Live monitoring

The default view at `/admin` reads only `GET /api/v1/environment/:region` on the local command server. No practice session or seeded reports are required. Open a hazard to change the entire page, including the map. For example, [Hyderabad floods](http://127.0.0.1:3215/admin?city=hyderabad&hazard=jal) shows daily river flow and hourly rain. Select a sample to inspect its time and value. Dates and times use IST.

The browser checks the local cache every minute while visible. All command cities share upstream requests. Weather updates every 15 minutes, river discharge every 6 hours, USGS every 5 minutes and GDACS every 15 minutes. Source data can change more slowly. Cached samples retain their receipt times and expire. A missing observation leaves a gap. Live mode does not run drills, issue warnings or dispatch crews. The local exercise database is excluded from Live. Operational incident and fleet feeds are not connected.

## Verify the practice desk

Use the **Live / Simulation** switch in the header. The map stays mounted and the desk keeps the selected city and monitored hazard. Only Simulation opens an exercise session. Returning to Live clears exercise markers and stops drill polling and crew movement without erasing the saved exercise. Reloading the desk always starts in Live, including older practice bookmarks.

1. Turn on Simulation and check the purple indicator. Select Flood, Earthquake, Cyclone or Landslide on the right. On narrow screens use Monitoring. The graphs are simulated and advance in five-second samples. Choose a zone to inspect its map position or open the filtered reports.
2. The practice signal moves through Normal, Watch, Alert, Emergency and Recovery. Acknowledge on the duty desk. An acknowledgment applies only to the current city's episode. The alert persists across short dips. The desk detects active episodes while open and does not deliver messages externally.
3. The administrator API `GET /api/command/watch/:region` returns tracks, independent source context, and historical counts. Each track carries units, sample time in Unix milliseconds, threshold and an optional alert. S03 can use the alert ID for deduplication. Send `{ "id": "<current alert ID>" }` to `POST /api/command/watch/:region/ack`. A stale ID returns 409.
4. Choose Flood → Replay September 2025. Advance to 27 September, then toggle the illustrative release. Select an area to centre the map. Review the change for Moosa Nagar and reset. Replay does not change incident records, real observations or duty alerts.

## Provenance and limits

- [Open-Meteo](https://open-meteo.com/) weather and flood model and [USGS](https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson) event context use the 59 fixed city centres in `public/command-cities.js` on the Pehara command server. The separate exercise monitor retains its three reference locations. River discharge is modelled daily mean flow, not measured gauge height. The map labels provider grid coordinates, not flood extents. Weather data is a model estimate or forecast. USGS events are not a ground motion waveform.
- [Global Disaster Alert and Coordination System, GDACS](https://www.gdacs.org/) supplies the national cyclone list. Only current tropical cyclone entries involving India are shown. No current entries is distinct from an unavailable feed.
- [NASA Global Landslide Catalog](https://catalog.data.gov/dataset/global-landslide-catalog-export) via the [ArcGIS mirror](https://services3.arcgis.com/80SCmgj6pZGiNLhd/arcgis/rest/services/nasa_global_landslide_catalog_point_zip/FeatureServer/0). The India subset contained 1,739 historical records. Counts in `data/landslide-history.json` use a 100 km radius around each city. Coverage is incomplete and overlapping. Zero recorded events does not imply low risk. No live ground sensors are attached.
- [Open-Meteo archive](https://archive-api.open-meteo.com/v1/archive?daily=precipitation_sum&latitude=17.385&longitude=78.4867&start_date=2025-09-25&end_date=2025-09-28&timezone=Asia%2FKolkata) and [flood model](https://flood-api.open-meteo.com/v1/flood?daily=river_discharge&latitude=17.385&longitude=78.4867&start_date=2025-09-25&end_date=2025-09-28&timezone=Asia%2FKolkata) daily values are reproduced with attribution under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See `data/replay-2025-09.json`. The 51 depths are deterministic synthetic scenarios. Area points, release, exposure, travel times and decision limits are fictional. The samples do not estimate actual probabilities or support real evacuation decisions. Zaraar can consume `GET /api/command/replay/hyderabad` for Z05. It returns frames containing zones and two [Forecast](intelligence.md) scenarios per zone.

## Separate Gemini drill

Run `npm run exercise` and open [the reporting exercise](http://127.0.0.1:3100/exercise). The officer can review a saved report using `POST /api/v1/incidents/:id/reading` with the current revision. This adds no commands and makes no changes to the underlying incident.

For optional Gemini review of fictional text, pass a local, untracked configuration file with `npm run exercise -- <path>`. Set `GEMINI_API_KEY` and `PEHARA_TEXT_REVIEW=true` there. The browser asks before sharing the selected report text. Cancel uses local review. The reader accepts audio or images as an internal interface for S01, but this route only submits text. Never send personal material. The persistent command desk stays isolated from model calls.

Run `npm run check` and `npm test` before sharing changes.
