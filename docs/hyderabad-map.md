# Hyderabad 3D map · Kavach #4

Start the disposable demo with Node 24.22+ and `npm ci`, then `npm run demo`. In /admin choose Hyderabad. Expand the map and open **Explore**. Pick a relief site, a landmark, an area or a school. In 3D, drag with the right mouse button or two fingers to turn the map, and use **N** to face north again. A landmark's card has an **Orbit** button. Tap a building to see the height source. Turn **Detail** off for simple blocks without the extra scenery. **2D** removes pitch, extrusions and terrain. The original canvas street fallback remains for devices without WebGL2. It does not support the 3D inspector.

## Matched sample before implementation

One Web Mercator z14 tile containing each sample point. Both endpoints expose a layer named building. These are raw vector feature counts before removing buffers and underground geometry. Tiles can clip, merge, simplify, duplicate or omit buildings. These counts measure delivered map detail, not accuracy or unique properties. The original local archive was separate, with 26,830 polygon outlines in three small areas and only 19 with a height hint.

| Area | X / Y | OpenFreeMap | Overture | Explicit height | Floor count |
|---|---|---:|---:|---:|---:|
| Charminar | 11763 / 7389 | 10 | 17,486 | 3 | 6 |
| HITEC City | 11758 / 7385 | 20 | 6,641 | 3 | 39 |
| Gachibowli | 11757 / 7385 | 23 | 2,016 | 2 | 49 |
| Hussain Sagar | 11763 / 7386 | 5 | 1,230 | 0 | 3 |
| Durgam Cheruvu | 11759 / 7386 | 13 | 3,504 | 1 | 25 |
| Begumpet | 11762 / 7385 | 14 | 8,360 | 4 | 65 |
| Kukatpally | 11760 / 7383 | 10 | 9,038 | 2 | 16 |
| Mehdipatnam | 11761 / 7387 | 5 | 9,193 | 1 | 6 |
| Uppal | 11767 / 7387 | 9 | 12,306 | 1 | 21 |
| Shamshabad | 11759 / 7394 | 1 | 3,810 | 0 | 0 |
| **Total** | | **110** | **73,584** | **17** | **230** |

Snapshot identifiers: OpenFreeMap planet 20261214_190122_pt and Overture 2026-12-16.0. No paid imagery, provider keys or paid accounts. The comparison covers these two vector sources only. No claim about paid basemaps or absolute completeness.

## What ships

- MapLibre renders a rectangle from 78.20068 to 78.72803 E and 17.14079 to 17.66496 N. This is not an administrative boundary. Overlapping tiles at the edges can contain features outside it. Use a host supporting HTTP 206 byte ranges. The six bundled PMTiles archives total about 107 MB on disk and stream by viewport.
- 600 building tiles contain 2,265,285 rendered records. Buildings on a tile edge count once in each tile. They were merged from three surveys: 816,636 outlines drawn by hand in OpenStreetMap, 1,484,014 from Google Open Buildings v3 and 4,678 from Microsoft's Global ML Building Footprints. See "Satellite footprints on the street map" below.
- The source of each height is stored with the building: 58 use a published height listed in `heights.json`, 121 a mapped height, 1,751 mapped or published floors, 2,073,008 Google's 2023 height map and 190,345 a plausible size where nothing is known. The height map can include neighbouring buildings or miss new construction. Records with `lm` = 1 sit under a detailed landmark and are hidden while it is drawn.
- Terrain blends Copernicus GLO-30 with GEDTM30 and removes tree heights with the CHMv2 canopy map. Neither source shows bare ground, so the build also filters what roofs and crowns leave behind, sets lakes level, lets the mapped rivers fall downstream and levels the landmark sites. This is an estimate. Ground under some tower clusters and small streams can still be a few metres out. Terrain is rendered at 1×. Never use the result to infer flood depth, safe access, floor number or structural condition.
- A cloud-free Sentinel-2 scene from 13 December 2026 (10 m pixels) colours the ground. It fades in with zoom and sets the hue of the close-up ground.
- 683 searchable school points come from the existing landmark index plus named Overture school parcels. Names and approximate parcel centres need local verification. Some results may be duplicates, training centres or outside the terrain rectangle. These are not designated shelters.
- Local land use, waterways, roads and rail supplement the original map. 1,932 of 517,632 segments contain a bridge flag, which may apply to only part of a segment. Drainage coverage is incomplete. No live road condition is implied. Existing rescue markers, assignments and flood overlays remain separate.
- Blocking the external basemap still permits local building and school selection while the app server is reachable. This is not a fully disconnected browser cache. Online labels use OpenFreeMap.
- See [licences and attribution](../public/LICENSES.txt). Source references: [Overture tiles](https://docs.overturemaps.org/examples/overture-tiles/), [Open Buildings outlines](https://sites.research.google/gr/open-buildings/) and [heights](https://developers.google.com/earth-engine/datasets/catalog/GOOGLE_Research_open-buildings-temporal_v1), [Microsoft footprints](https://github.com/microsoft/GlobalMLBuildingFootprints), [Copernicus](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM).

## Satellite footprints on the street map

Every survey was traced from its own pictures, and each set of pictures lies a few metres off the next. Until 22 December the build used Overture's selection as published. Google's outlines then stood 4.5 m too far east and 1 m too far north around Charminar, and up to 8 m too far east in HITEC City. The build trimmed them off streets they never touched. Overture had also left out every Google outline that touched another record in this unaligned state, about a third of the roof area around Charminar.

Three steps now run before anything else:

1. `satellite.py` downloads the published Google and Microsoft outlines for the city and sorts them into the map's tiles.
2. `register.py` finds the shift that lays each satellite set on the street map, for every cell of about 380 m. Streets and hand-drawn outlines agree with each other, so they set the frame. The same step finds where Google's height map lies, so heights are read under the building and not 3 m beside it.
3. `merge.py` joins the sets. Hand-drawn outlines come first. Where a neighbourhood was drawn metres off the streets, like the Sreenidhi campus, its outlines move onto the satellite roofs of the same shape. An outline that disagrees with two agreeing satellites takes the satellite outline and keeps its name and floors. A plot drawn as one block takes the separate roofs inside it. A nameless outline that no satellite and no height map shows is left out. Every satellite roof without a hand-drawn counterpart joins, when a second source or its own confidence supports it. For anything newer than the 2023 height map, bare ground in the December 2026 scene counts as support. Parked trains are left out. Corrections checked by hand are in `scripts/hyderabad/fixes/`, each with its reason.

`accuracy.py` compares the drawn buildings with the aligned roofs within 500 m of each landmark and in a sample of the whole city. Middle values over the first 29 landmarks:

| Check | 22 December | Now |
|---|---:|---:|
| Roof area missing, against Google | 46% | 13% |
| Roof area missing, against Microsoft | 45% | 25% |
| Distance between building and roof centres, Google | 3.9 m | 0.5 m |
| Distance between building and roof centres, Microsoft | 3.9 m | 2.9 m |
| Difference in floor area, Google | 20% | 6% |
| Difference in floor area, Microsoft | 26% | 37% |

The last line got worse because the two surveys disagree: Microsoft often draws neighbouring houses as one roof, and those houses were missing before. The fairer test takes the 18,303 roofs near landmarks on which Google and Microsoft agree (overlap above 0.75):

| Roofs both surveys agree on | 22 December | Now |
|---|---:|---:|
| Drawn at all | 85% | 99% |
| Distance between centres, Microsoft | 2.2 m | 1.0 m |
| Difference in floor area, Microsoft | 13% | 11% |

About 3% of Google's roofs near landmarks are left out, because the 2023 height map shows empty ground there and neither Microsoft nor the December 2026 scene supports them. A third of them have plants on the spot today.

Limits:

- The frame is the street map. If OpenStreetMap itself lies a metre or two off the ground, everything here does too. Google's height map, made from Sentinel-2, sits about 3 m north of it, which is within the accuracy of that satellite.
- Most buildings come from Google's set, so a match with Google only shows that nothing was lost on the way. Microsoft's roofs come from other pictures and are the better check of size and gaps. They were laid on the map through Google's, so they do not prove its position.
- The shift is one value per cell, blended between cells. Google's pictures meet at sharp edges, where single streets can still be a few metres out.
- Outlines follow the roof as seen from slightly to one side. A tall tower can appear some metres from its base.
- Google's outlines date from 2023 at the latest and Microsoft's from 2014 to 2024. Newer buildings appear only where somebody mapped them, and demolished ones can remain.
- Touching houses may be drawn as one roof, and one large roof as several.
- Nobody has checked these outlines on the ground.

## Streets and buildings that agree

Aligned footprints, road centre lines and landmark plans still overlap in places. The build settles this before anything is drawn. `reconcile.py` lists the rules.

- A street line moves into the gap between its buildings, then takes the width that gap allows within the limits for its class. Buildings that still reach into the road are trimmed or moved by up to 3 m. Few are dropped. A building that slightly overlaps its neighbour moves up to 1.5 m aside and keeps its size where there is room.
- Small detections on a median, a traffic island or open water are removed. Mapped ones stay as single-storey kiosks.
- Landmark plans outrank everything. `models/plans.py` traces each finished model at street level, so no mapped street crosses its walls.
- Large outlines are split into podium and tower where the 2023 height map shows a clear step. `heights.json` holds published heights with their sources.
- Flyover and metro decks get their height from what passes beneath them. They stay illustrative.
- The closed street between Charminar and Gulzar Houz is mapped as two footpaths. It is drawn as one paved street.

- The Outer Ring Road beside Sreenidhi Institute runs on an embankment, as photographs show, with openings for the railway and the link road. `EMBANKED` in `decks.py` lists such stretches. Its 7 m height is an estimate.

Counts over all 600 tiles, from the drawn geometry. The first column is the first build, the second the one of 22 December 2026 with 1,797,315 buildings, the third the one with aligned satellite footprints:

| Check | First build | 22 December | Now |
|---|---:|---:|---:|
| Buildings standing in a street | 395,257 | 0 | 1 |
| Buildings on a street's centre line | 109,252 | 0 | 1 |
| Buildings overlapping another | 97,962 | 7 | 14 |
| Buildings over 4 m on a median | not counted | 2 | 5 |
| Buildings over 4 m on a traffic island | not counted | 0 | 3 |
| Buildings over 4 m hard against a main-road kerb | not counted | 0 | 0 |

These counts compare the map with itself. They do not prove that each building stands exactly where it does in the city.

## Close-up detail

At zoom 15.5 MapLibre introduces projected shadows and raised bridge geometry. The scenery archive contains 1,339,613 shadow shapes and 27,939 deck and bank pieces. A fixed south-west afternoon sun lights the whole scene. The shadows do not follow the current time. Bridge spans use the flagged fractions of Overture segments. Tile clipping can displace the endpoints, and deck heights, widths and piers are illustrative. Never use these visuals for clearance, passability or routing decisions.

A single Three.js layer draws inside MapLibre's own frame, so markers, labels and picking stay with MapLibre. It has two parts.

**Streets** start at zoom 15.9 in pitched view. A worker turns the building, tree, road, water, terrain and satellite tiles around the camera into one lit region with scanned surface textures and a real shadow map. The next region loads during a drag, a small step per frame, while the last one stays on screen. The worker paints its street pictures on the processor. On the graphics card one of them takes over 2 GB while it is drawn, which froze the screen for seconds. Ground heights are decoded from the bytes of the terrain tile, never read back from a canvas. Brave changes single canvas pixels against tracking, and one step of the red channel is 256 m, so houses stood on needles of ground there. Check the map in Brave as well as Chrome. The radius is 430 to 820 m on desktop and 330 m on small screens or devices reporting 4 GB of memory or less. The far city stays as MapLibre blocks.

- Building outlines come from the merged surveys. Streets, lakes and tree positions come from the mapped data. Windows, balconies, sunshades, shopfronts, compound walls, tanks, wall colours, lane markings and shrubs are artistic choices. They say nothing about occupancy, access or road condition.
- Small structures mapped on a carriageway are drawn as low stalls, whatever height was estimated for them.
- Trees stand where the [canopy height map of Meta and WRI](https://registry.opendata.aws/dataforgood-fb-forestsv2/) shows a crown, at its measured height from 2 to 24 m. The map also sees trees in crowded roofs, so a spot counts only when the scene of 13 December 2026 shows plants there. A trunk that falls on a street or a wall moves up to 3.5 m. 10,917,542 trees and bushes across the extract result, spaced like crowns and not counted one by one. The pictures behind the map are some years old, so felled and young trees can be wrong. Species and shapes are illustrative. Trees below 4 m are drawn as bushes.
- Runways, taxiways and aprons come from the mapped source, with typical widths where it has only a centre line. Satellites take parked aircraft and painted aprons for roofs, so a satellite roof on an airfield goes when the height map shows nothing there.

**Landmarks** appear from zoom 14.6 and load one by one. The registry is `public/atlas/landmarks.js`. Each entry holds the position, the opening view and the outlines where mapped blocks make way. Of the 39 entries, four are relief sites, described below. The other 35 are Mahatma Gandhi Bus Station, Charminar, Mecca Masjid, Char Kaman, Chowmahalla Palace, Telangana High Court, Falaknuma Palace, Golconda Fort, Qutb Shahi Tombs, Durgam Cheruvu Bridge, the Hussain Sagar Buddha, Birla Mandir, the Secretariat, the Ambedkar statue, the Martyrs Memorial, Osmania Arts College, Secunderabad Clock Tower, Cyber Towers, Osmania General Hospital, the Spanish Mosque, the Statue of Equality, Sreenidhi Institute of Science and Technology, Moazzam Jahi Market, Cyber Gateway, the British Residency, T-Hub, the Legislative Assembly, Kacheguda station, Salar Jung Museum, the Paigah Tombs, Uppal cricket stadium, the State Central Library, the Telangana State Museum, the convention centre with the Novotel, and the terminal of Rajiv Gandhi International Airport.

- Sreenidhi's plan follows the mapped outlines and drone stills. Its heights are estimates from photographs, and its main gate, rear elevations and railway masts are partly guessed.
- Sides no photograph shows are plain or guessed: the wings and side porches of the Residency, the 1985 assembly hall, and two faces of T-Hub. The library has plain sides and courts, the convention centre plain north, east and south walls. Nampally station is not modelled because its 1907 front was being demolished in November 2026. Secunderabad station is missing for the same reason: its old building was razed in 2025 and no source shows the new one finished.
- Mahatma Gandhi Bus Station follows its mapped outline and the 2023 height map. Bays, rooflights, gate tower and name front follow photographs of 2008 to 2017. The width of a bay is estimated, blocks in the courtyard are plain, and the parked buses are examples.
- **Relief sites.** The desk's shelters of September 2025 stand at the building that public lists point to. Place, size and height are measured. No photograph was found, so their fronts are typical and the card in Explore says so.

| Site | Moved | How sure |
|---|---|---|
| Lanka Government High School | 820 m | The national school register gives this point. The building has the size and height of the 12 rooms it lists |
| Gode-ki-Khabar Community Hall | 350 m | The city's list of halls gives a point inside the building |
| Krishna Nagar Community Hall | 280 m | Taken to be hall No. 6, the nearest of six to Golnaka Kamela. Confirm the hall |
| Moosanagar Community Hall No. 2 | 470 m | The city lists two halls 60 m apart. Both are drawn. Confirm which one is No. 2 |
| Shahzadee Masjid | 320 m | One directory gives a point on the crossing. No building could be tied to it, so none is drawn and the pin stays approximate |

- The airport terminal follows its mapped outline and all 46 mapped boarding bridges. Its roofs follow the 2023 height map, when the west pier was still a building site, so that pier copies the east one. Parked aircraft are examples, not live traffic. `own` in the registry marks where a model draws the footbridges itself, `paved` marks apron that the source misses.
- The models are original, built in code from mapped plans, published dimensions and photographs. They are visual likenesses and not surveys. Ornament, interiors and rear elevations are partly interpreted.
- Golconda follows the 12 mapped rampart lines over the terrain. Wall heights, bastion spacing, terraces and boulders are interpreted. It is hidden when terrain is off.

## Optional rebuild

The app needs no build step. Run from the repository root only when refreshing data. Use a fresh working copy or empty tmp cache. The pinned release may be retired by Overture. Verify schema, licence and sample counts again if choosing a different release. The one-off processing uses several GB of local disk.

```sh
python -m pip install -r scripts/hyderabad/requirements.txt
python scripts/hyderabad/fetch.py
python scripts/hyderabad/satellite.py
python scripts/hyderabad/compare.py
python scripts/hyderabad/context.py
python scripts/hyderabad/surface.py
python scripts/hyderabad/register.py
python scripts/hyderabad/merge.py
python scripts/hyderabad/build.py --terrain-only
npm install --prefix tmp/render --ignore-scripts pmtiles@4.5.0 three@0.188.0 three-mesh-bvh@0.9 esbuild@0.28.2 fflate@0.8.4 @mapbox/vector-tile@2.0.4 pbf@4.0.1
python scripts/hyderabad/models/golconda.py
node scripts/hyderabad/models/build.mjs
python scripts/hyderabad/models/plans.py
python scripts/hyderabad/build.py --buildings-only
python scripts/hyderabad/scenery.py
python scripts/hyderabad/audit.py
python scripts/hyderabad/accuracy.py public/geo/hyderabad.pmtiles
node scripts/hyderabad/bundle.mjs
npm run check
npm test
```

With an existing cache, run `python scripts/hyderabad/fetch.py cover` to add the land-cover raster alone. Rebuild scenery whenever changing the input buildings, the road or water layers, or model locations. Edit the source under scripts/hyderabad and regenerate the browser bundles with bundle.mjs.

To rebuild one landmark, pass its file name, for example `node scripts/hyderabad/models/build.mjs charminar`. Set `DRAFT=1` for a quick, coarser version while editing. After moving a landmark or changing its outline, run the steps above from the terrain onwards. Add `--surveyed` to `build.py --buildings-only` to reuse the saved street and height surveys. Only do so when the terrain, the alignment and the merged buildings have not changed, because the surveys measure where the buildings stand.

`satellite.py` reads about 450 MB from Google, keeps 280 MB for the city and downloads 63 MB from Microsoft. Finished downloads are reused. Run `register.py` again only after new source data, then `merge.py` and the full survey.

Smoke test each landmark, the selected building in both centre and outer areas, a school search, mobile layout, Detail and Terrain toggles and 2D mode. Test a slow or unavailable basemap and confirm that location picking still takes precedence.

For a repeatable local comparison use a 1200 × 760 viewport, pitch 56°, and external basemap requests blocked. Start at Cyber Towers (78.3801, 17.45035, zoom 17.4), Charminar (78.47464, 17.3616, zoom 18), and the park at 78.468, 17.411 (zoom 17.7). Allow 4.2 seconds to settle before a linear 155 × 60 pixel pan over 3.5 seconds. Count MapLibre render events during the pan. This measures steady motion on a particular machine. Check cold loading, mobile hardware and network latency separately.
