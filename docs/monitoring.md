# Kavach monitoring

Run `node src/kavach.ts` and open [the local command room](http://127.0.0.1:3215/admin). It uses a local exercise database. Keep this server private. Use fictional reports only.

## Live monitoring

The default view at `/admin` reads only `GET /api/v1/environment/:region` on the local command server. No practice session or seeded reports are required. Open a hazard to change the entire page, including the map. For example, [Hyderabad floods](http://127.0.0.1:3215/admin?city=hyderabad&hazard=jal) shows daily river flow and hourly rain. Select a sample to inspect its time and value. Dates and times use IST.

The browser checks the local cache every minute while visible. All command cities share upstream requests. Weather updates every 15 minutes, river discharge every 6 hours, USGS every 5 minutes and GDACS every 15 minutes. Source data can change more slowly. Cached samples retain their receipt times and expire. A missing observation leaves a gap. Operational incident and fleet feeds are not connected. The header counts only people in the selected exercise queue. Zero means no one is waiting in that exercise. It cannot establish that a city is safe.

## Test a hazard

Each card has a **Test** slider with a threshold marker and numeric input. On narrow screens, open **Monitoring** to see the cards. The public charts remain connected while a test runs. Test values are independent of provider measurements and are never sent to public feeds or emergency authorities.

| Card | Exercise reading | Test threshold |
| --- | --- | --- |
| Flood | River rise | 4 m |
| Earthquake | Ground acceleration | 80 mg (0.08 g) |
| Cyclone | Wind gust | 90 km/h |
| Landslide | Slope movement | 8 mm/h |

These are illustrative settings. A river flow forecast in m³/s cannot supply a rise in metres. Earthquake event counts cannot supply ground acceleration. Forecast winds and rainfall do not establish a cyclone or landslide.

1. Raise a meter to the marked threshold. The selected hazard opens its exercise reports, crew locations and rescue tools. **Test response** identifies the exercise. Additional fictional reports arrive while that exercise is selected and its scenario still has reports.
2. Acknowledge the test on its card, select a zone or open the reports. Acknowledgment stays local to that city, hazard and threshold crossing. Starting at 75% of the threshold the meter shows a watch, at 100% an alert and at 120% an emergency. The weather and earthquake feeds do not trigger exercise alerts.
3. Select another hazard. Its meter stays independent. Raising two meters keeps both alerts visible. Only the selected exercise advances. Lower a meter below its threshold or press **Reset** to stop that exercise. The saved reports remain in the local exercise database. Reloading clears all test readings and acknowledgments.
4. In Hyderabad, trigger Flood and select **Replay September 2025**. Advance to 27 September, toggle the illustrative release and inspect Moosa Nagar. Replay does not change the saved exercises.

The separate automatic drill API at `/api/command/watch/:region` remains available for existing integrations. The desk uses its own manual meters and never mixes automated drill warnings into the monitoring cards.

## Provenance and limits

- [Open-Meteo](https://open-meteo.com/) weather and flood model and [USGS](https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson) event context use the 59 fixed city centres in `public/command-cities.js` on the Kavach command server. The separate exercise monitor retains its three reference locations. River discharge is modelled daily mean flow, not measured gauge height. The map labels provider grid coordinates, not flood extents. Weather data is a model estimate or forecast. USGS events are not a ground motion waveform.
- [Global Disaster Alert and Coordination System, GDACS](https://www.gdacs.org/) supplies the national cyclone list. Only current tropical cyclone entries involving India are shown. No current entries is distinct from an unavailable feed.
- [NASA Global Landslide Catalog](https://catalog.data.gov/dataset/global-landslide-catalog-export) via the [ArcGIS mirror](https://services3.arcgis.com/80SCmgj6pZGiNLhd/arcgis/rest/services/nasa_global_landslide_catalog_point_zip/FeatureServer/0). The India subset contained 1,739 historical records. Counts in `data/landslide-history.json` use a 100 km radius around each city. Coverage is incomplete and overlapping. Zero recorded events does not imply low risk. No live ground sensors are attached.
- [Open-Meteo archive](https://archive-api.open-meteo.com/v1/archive?daily=precipitation_sum&latitude=17.385&longitude=78.4867&start_date=2025-09-25&end_date=2025-09-28&timezone=Asia%2FKolkata) and [flood model](https://flood-api.open-meteo.com/v1/flood?daily=river_discharge&latitude=17.385&longitude=78.4867&start_date=2025-09-25&end_date=2025-09-28&timezone=Asia%2FKolkata) daily values are reproduced with attribution under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See `data/replay-2025-09.json`. The 51 depths are deterministic synthetic scenarios. Area points, release, exposure, travel times and decision limits are fictional. The samples do not estimate actual probabilities or support real evacuation decisions. Zaraar can consume `GET /api/command/replay/hyderabad` for Z05. It returns frames containing zones and two [Forecast](intelligence.md) scenarios per zone.

## Separate Gemini drill

Run `npm run exercise` and open [the reporting exercise](http://127.0.0.1:3100/exercise). The officer can review a saved report using `POST /api/v1/incidents/:id/reading` with the current revision. This adds no commands and makes no changes to the underlying incident.

For optional Gemini review of fictional text, pass a local, untracked configuration file with `npm run exercise -- <path>`. Set `GEMINI_API_KEY` and `KAVACH_TEXT_REVIEW=true` there. The browser asks before sharing the selected report text. Cancel uses local review. The reader accepts audio or images as an internal interface for S01, but this route only submits text. Never send personal material. The persistent command desk stays isolated from model calls.

Run `npm run check` and `npm test` before sharing changes.
