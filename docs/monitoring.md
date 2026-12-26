# Pehara monitoring

Run `node src/pehara.ts` and open [the local command room](http://127.0.0.1:3215/admin). It uses a local exercise database. Keep this server private. Use fictional reports only.

## Live monitoring

Both dashboards use Open-Meteo for weather and GloFAS via Open-Meteo for river flow. These forecasts take precedence in either direction of a disagreement. The local Hyderabad models run offline for comparison only. Their estimates cannot change a forecast, fill a gap or trigger a public warning. A cached provider reading retains its timestamp until it expires. Missing readings stay unavailable. Resident reports and SOS requests remain independent of the forecast.

The control room at `/admin` is always the full desk: reports, map, crews, relief points and the four hazard cards. The first time it opens there are no reports, so every page starts at zero. Live charts sit under **Live readings** at the bottom of the dashboard, and **Map layers** can add the same readings to the map. For example, [Hyderabad floods](http://127.0.0.1:3215/admin?city=hyderabad&hazard=jal) shows daily river flow and hourly rain. Select a sample to inspect its time and value. Dates and times use IST.

## All disasters and one disaster

The desk opens on **All disasters**. It holds every open report of the city, and each marker, card and alert carries the sign of its hazard. A crew of the right kind is offered for each report: boats for floods, ground teams for earthquakes, cyclones and landslides, engines for fires. The button at the top right of the map changes between all disasters and one, and below it turns map layers on and off. Selecting a hazard card opens that hazard alone: the side bar closes, and its reading, chart and test slider run in a strip above the map. **All disasters** in that strip closes it and brings the side bar back. The number in the header always counts everybody waiting in the city. On a single hazard it adds that hazard's share, for example "Cyclone: 9 of 59 people waiting". The menu always lists flood, earthquake, cyclone and landslide. Existing fire reports remain accessible under **All disasters**.

## Where reports come from

| Source | When it arrives | Label |
| --- | --- | --- |
| A resident at `/resident` | Always, whatever the test meters say | Resident report |
| The made-up scenario | Only while a test meter is past its limit. It leaves when the test ends. | Practice |

The desk asks for new reports every three seconds. In a background tab the browser slows this to about once a minute, and the tab title counts the resident reports that came in. A resident report about any hazard in the open city alerts the officer. An urgent or critical one stays on screen until it is opened, and practice reports never replace it. Selecting it opens the report. Each card counts the open reports of its hazard and the people in them. Resident reports stay after a test ends, a reload or a server restart, until everybody in them is safe or the resident withdraws. A coloured zone therefore always means an open report. **Clear all reports** under Emergencies deletes every report in every city, including the ones residents sent and the list of past tests, and starts again from zero.

When a test ends, its made-up reports, zones, closed roads and epicentre leave the desk and its crews are free again. A record of each test is listed in **Activity** under **Past tests**, and the full reports stay in the `past_tests` table. A resident report that was joined to a made-up one is open again. A test ends when its meter drops below the limit, when its window closes or reloads, or when somebody presses **Live**. While two windows run the same test, lowering one meter leaves it running in the other.

The server reads the public feeds around the clock while it runs, whether or not a window is open and whether or not a test runs. **Live** in the header is green while the desk shows only real data. It turns grey as soon as any meter leaves zero, even below its threshold. Pressing it ends the tests of this city in every window and returns to all disasters. Real readings do not raise alerts yet.

The browser checks the local cache every minute while visible. All command cities share upstream requests. Weather updates every 15 minutes, river discharge every 6 hours, EMSC earthquakes every 5 minutes and GDACS every 15 minutes. Source data can change more slowly. Cached samples retain their receipt times and expire. A missing observation leaves a gap. Operational incident and fleet feeds are not connected. Zero people waiting cannot establish that a city is safe.

## The resident page

`/resident` shows the same 24-hour forecast in plain words: calm, be ready or danger possible, what is coming and when, and what to do. The advice is shortened from the India Meteorological Department's [flood leaflet](https://mausam.imd.gov.in/raipur/docs/flood.pdf) and the National Disaster Management Authority's [cyclone leaflet](https://revenue.py.gov.in/downloads/dm/NDMA%20-%20Cyclone%20-%20Does%20and%20Donts.pdf). It is a forecast, not an official warning, and an officer still approves every public warning.

Residents can report floods, earthquakes, cyclones and landslides. Opening an older fire receipt keeps the current disaster selection. Relief points and hospitals are always on their map. Made-up reports, closed roads and an epicentre appear only while the control room runs that test in the same city, with a note that the markers are not real. `GET /api/v1/tests/:city` answers only which tests run.

## Test a hazard

Each card has a **Test** slider with a threshold marker and numeric input. On narrow screens, open **Monitoring** to see the cards. The public charts remain connected while a test runs. Test values are independent of provider measurements and are never sent to public feeds or emergency authorities.

| Card | Exercise reading | Test threshold |
| --- | --- | --- |
| Flood | River rise | 4 m |
| Earthquake | Ground acceleration | 80 mg (0.08 g) |
| Cyclone | Wind gust | 90 km/h |
| Landslide | Slope movement | 8 mm/h |

While a slider is above zero, the graph and the number of that hazard follow it. The line is marked **Test**, carries the limit in red and starts from zero. The real reading steps back to one small line underneath, and the real graph returns at zero or with **Live**. The movement of a test line is invented, and it crosses the limit only when the slider does.

These are illustrative settings. A river flow forecast in m³/s cannot supply a rise in metres. Earthquake event counts cannot supply ground acceleration. Forecast winds and rainfall do not establish a cyclone or landslide.

1. Raise a meter to the marked threshold. On **All disasters** the desk stays where it is. From a single hazard, the one that passed its limit opens. Its fictional reports arrive one at a time, every five seconds, until the scenario has none left. **Test response** identifies the exercise. Closed roads and the epicentre belong to the exercise and appear with it.
2. Acknowledge the test on its card, select a zone or open the reports. Acknowledgment stays local to that city, hazard and threshold crossing. Starting at 75% of the threshold the meter shows a watch, at 100% an alert and at 120% an emergency. The weather and earthquake feeds do not trigger exercise alerts.
3. Every meter is independent. Raising two keeps both alerts visible. On **All disasters** their reports arrive in turn. On a single hazard only that exercise advances. Lower a meter below its threshold, press **Reset** or press **Live** to end the test. Raising it again starts the scenario from its first report.
4. In Hyderabad, trigger Flood and select **Replay September 2025**. Advance to 27 September, toggle the illustrative release and inspect Moosa Nagar. Replay does not change the saved exercises.

The separate automatic drill API at `/api/command/watch/:region` remains available for existing integrations. The desk uses its own manual meters and never mixes automated drill warnings into the monitoring cards.

## Provenance and limits

- [Open-Meteo](https://open-meteo.com/) weather and flood model and [EMSC](https://www.seismicportal.eu/fdsn-wsevent.html) earthquake context use the 59 fixed city centres in `public/command-cities.js` on the Pehara command server. The separate exercise monitor retains its three reference locations. River discharge is modelled daily mean flow, not measured gauge height. The map labels provider grid coordinates, not flood extents. Weather data is a model estimate or forecast. Earthquake entries are not a ground motion waveform.
- Each card has a small map of the city that can be moved and zoomed. **Large map** draws the same picture on the desk map. Storm paths, the cone of uncertainty and the reach of 60, 90 and 120 km/h winds come from GDACS. When no storm is active, the last one is drawn in grey and named as the last. `data/past-cyclones.json` keeps two of them for a desk without internet. Earthquakes are drawn with rings of 150, 300 and 500 km around the city. Rain shows all 59 cities. The flood map uses the ground beside the Musi, and its water appears only in a test, because no river height is measured.
- The colour of a card follows the public reading: 39 and 62 km/h for wind, 15.6 and 64.5 mm for a day of rain, the course of the river, and an active storm within 500 km or with its winds over the city. It never follows the test slider. An earthquake is named, not forecast. The coast is from [Natural Earth](https://www.naturalearthdata.com/) (public domain), without borders.
- Wind and rain are fetched every six hours in one request for all 59 cities. [Open-Meteo](https://open-meteo.com/en/terms) comes first, because it gives a value for every hour. Its free service allows 10,000 calls a day. When it refuses or does not answer, the desk uses the [NOAA Global Forecast System through PacIOOS](https://pae-paha.pacioos.hawaii.edu/erddap/info/ncep_global/index.html), which needs no key and may be reused freely. It has one value for every 3 hours and every half degree, about 55 km, and no gusts or chance of rain. The card names the source it shows. A gap or a missing number is never filled in.
- Each answer reaches 36 hours ahead, so the graphs always show the next 24 hours. The last answer is kept in `var/pehara-forecast.json`, so a restart asks nothing it already knows. After 12 hours without a new answer the forecast is taken off the desk.
- The moving line on the earthquake card is a real ground sensor, station PALK in Kandy, Sri Lanka, about 1,150 km from Hyderabad. No public live sensor was found nearer. The server follows it over [EarthScope SeedLink](https://docs.earthscope.org/service/seedlink) on the ordinary web port, with one connection for all windows, and closes it five minutes after the last window stops asking. The desk plays the signal about half a minute behind, so it never runs out between packets. Gaps stay empty. Without a signal the card shows the earthquake count instead. The line shows movement in Sri Lanka, so it is never compared with a limit here. Credit: Global Seismograph Network, [10.7914/SN/II](https://doi.org/10.7914/SN/II). The older `dataselect` web service must not be polled for live data.
- **Next 24 hours** shows the highest point the public forecast expects, when it comes and how far it is from its limit. Rain is added up over the 24 hours and drawn against IMD's heavy rain class, 64.5 mm. Wind is drawn against 62 km/h, where a cyclonic storm begins. Temperature and the river have no limit here. It comes first on the dashboard while no report is open, and it always shows real data, also during a test. A missing part is named as missing. It is a forecast, not a warning, and earthquakes are never predicted.
- The words beside each reading use fixed limits and are not warnings. Rain follows the India Meteorological Department's 24-hour classes, with heavy rain from 64.5 mm. Wind of 62 and 89 km/h marks the department's cyclonic storm and severe cyclonic storm. Earthquake words follow the [Michigan Tech magnitude table](https://www.mtu.edu/geo/community/seismology/learn/earthquake-measure/magnitude/) and describe the place above the earthquake. River words describe the amount and compare the next two days with the last seven. A missing reading gets no words.
- [GloFAS 5.0](https://global-flood.emergency.copernicus.eu/news/266-release-of-glofas-v50) replaced version 4 on 9 December 2026. At Hyderabad the published flow went from 7.51 to 0.08 m³/s in one day. The two scales cannot be compared, so limits taken from older records, including the September 2025 replay values, must not be used on today's readings.
- The light that runs along the other lines only shows that the desk is watching. It never changes a reading.
- Earthquake credit: EMSC-CSEM SeismicPortal, https://www.seismicportal.eu, [CC BY 4.0](https://www.seismicportal.eu/terms.html). One request covers the past 30 days around all cities. The card counts entries from the past 24 hours within 500 km and separately names the last one listed. The list includes entries from India's national network, credited there as NDI. An empty month or three days without any entry across the whole search area is treated as a failed feed, never as zero earthquakes.
- [Global Disaster Alert and Coordination System, GDACS](https://www.gdacs.org/) supplies the national cyclone list. Only current tropical cyclone entries involving India are shown. No current entries is distinct from an unavailable feed.
- [NASA Global Landslide Catalog](https://catalog.data.gov/dataset/global-landslide-catalog-export) via the [ArcGIS mirror](https://services3.arcgis.com/80SCmgj6pZGiNLhd/arcgis/rest/services/nasa_global_landslide_catalog_point_zip/FeatureServer/0). The India subset contained 1,739 historical records. Counts in `data/landslide-history.json` use a 100 km radius around each city. Coverage is incomplete and overlapping. Zero recorded events does not imply low risk. No live ground sensors are attached.
- [Open-Meteo archive](https://archive-api.open-meteo.com/v1/archive?daily=precipitation_sum&latitude=17.385&longitude=78.4867&start_date=2025-09-25&end_date=2025-09-28&timezone=Asia%2FKolkata) and [flood model](https://flood-api.open-meteo.com/v1/flood?daily=river_discharge&latitude=17.385&longitude=78.4867&start_date=2025-09-25&end_date=2025-09-28) daily values are reproduced with attribution under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See `data/replay-2025-09.json`. Rain totals use IST dates. River flow uses UTC dates, because the flood model publishes UTC daily means and an IST request returns the previous day. The 51 depths are deterministic synthetic scenarios. Area points, release, exposure, travel times and decision limits are fictional. The samples do not estimate actual probabilities or support real evacuation decisions. Zaraar can consume `GET /api/command/replay/hyderabad` for Z05. It returns frames containing zones and two [Forecast](intelligence.md) scenarios per zone.

## Separate Gemini drill

Run `npm run exercise` and open [the reporting exercise](http://127.0.0.1:3100/exercise). The officer can review a saved report using `POST /api/v1/incidents/:id/reading` with the current revision. This adds no commands and makes no changes to the underlying incident.

For optional Gemini review of fictional text, pass a local, untracked configuration file with `npm run exercise -- <path>`. Set `GEMINI_API_KEY` and `PEHARA_TEXT_REVIEW=true` there. The browser asks before sharing the selected report text. Cancel uses local review. The reader accepts audio or images as an internal interface for S01, but this route only submits text. Never send personal material. The persistent command desk stays isolated from model calls.

Run `npm run check` and `npm test` before sharing changes.
