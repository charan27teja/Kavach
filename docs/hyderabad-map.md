# Hyderabad 3D map · Kavach #4

Start the disposable demo with Node 24.22+ and `npm ci`, then `npm run demo`. In /admin choose Hyderabad. Expand the map and open **Explore**. Try Durgam Cheruvu Bridge, Charminar, Cyber Towers or a school. Tap a building to see the height source. Turn **Detail** off for simple blocks without the extra scenery. **2D** removes pitch, extrusions and terrain. The original canvas street fallback remains for devices without WebGL2. It does not support the 3D inspector.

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

- MapLibre renders a rectangle from 78.24463 to 78.70605 E and 17.20377 to 17.60214 N. This is not an administrative boundary. Overlapping tiles at the edges can contain features outside it. Use a host supporting HTTP 206 byte ranges. The five bundled PMTiles archives total about 51 MB on disk and stream by viewport. The scenery archive adds 23.2 MB.
- 399 building tiles contain 1,631,707 rendered records. 171 have mapped height, 1,768 use floor count × 3 m, 1,296,752 use Google 2023 height estimates and 333,016 use a neutral 6 m block marked unknown. The estimates sample a small bounding-box window at 4 m resolution, taking the maximum to limit edge dilution. They can include neighbouring buildings or miss new construction.
- Copernicus GLO-30 is a surface model. The elevation shown includes surfaces such as trees or roofs. Terrain is rendered at 1× and objects can appear above the true ground. Never use the result to infer flood depth, safe access, floor number or structural condition.
- 680 searchable school points come from the existing landmark index plus named Overture school parcels. Names and approximate parcel centres need local verification. Some results may be duplicates, training centres or outside the terrain rectangle. These are not designated shelters.
- Local land use, waterways, roads and rail supplement the original map. 1,751 segments contain a bridge flag, which may apply to only part of a segment. Drainage coverage is incomplete. No live road condition is implied. Existing rescue markers, assignments and flood overlays remain separate.
- Blocking the external basemap still permits local building and school selection while the app server is reachable. This is not a fully disconnected browser cache. Online labels use OpenFreeMap.
- See [licences and attribution](../public/LICENSES.txt). Source references: [Overture tiles](https://docs.overturemaps.org/examples/overture-tiles/), [Open Buildings](https://developers.google.com/earth-engine/datasets/catalog/GOOGLE_Research_open-buildings-temporal_v1), [Copernicus](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM).

## Close-up detail

At zoom 15.5 MapLibre introduces projected shadows and raised bridge geometry. The scenery archive contains 1,245,899 shadow shapes and 7,769 deck and pier pieces. A fixed north-west light gives a consistent sense of depth. The shadows do not follow the current time. Bridge spans use the flagged fractions of Overture segments. Tile clipping can displace the endpoints, and deck heights, widths and piers are illustrative. Never use these visuals for clearance, passability or routing decisions.

At zoom 16.45 in pitched view the app loads Three.js and a worker. The worker decodes nearby building and tree tiles, keeps eight tile pairs and reuses a neighbourhood during short pans. Elevation sampling is split across frames. Instanced geometry batches walls, roof equipment and trees into three draws. The desktop budget is 1,100 nearby buildings and up to 1,100 trees within 525 m. Small screens and devices reporting 4 GB of memory or less use 430 each within 300 m. The scene is redrawn by MapLibre without its own continuous animation loop.

- Walls and windows are generated from footprint edges and display heights. Residential balconies, glass curtain walls, tank locations, colours and window counts are artistic choices. They say nothing about occupancy or rescue access.
- [ESA WorldCover 2021 v200](https://esa-worldcover.org/en/data-access) provides 10 m tree-cover pixels. The generator offsets samples deterministically and masks mapped roads, buildings and water. The 2,338,021 candidates across the extract approximate canopy distribution. Individual trees are unsurveyed, and the source can miss recent changes.
- Charminar, Durgam Cheruvu Bridge, Hussain Sagar Buddha, Secunderabad Clock Tower and Birla Mandir are original simplified models. They load individually as the camera approaches. The bridge has a visual height adjustment to meet the elevated banks in this terrain dataset.

## Optional rebuild

The app needs no build step. Run from the repository root only when refreshing data. Use a fresh working copy or empty tmp cache. The pinned release may be retired by Overture. Verify schema, licence and sample counts again if choosing a different release. The one-off processing uses several GB of local disk.

```sh
python -m pip install -r scripts/hyderabad/requirements.txt
python scripts/hyderabad/fetch.py
python scripts/hyderabad/compare.py
python scripts/hyderabad/build.py
python scripts/hyderabad/context.py
python scripts/hyderabad/scenery.py
npm install --prefix tmp/render --ignore-scripts pmtiles@4.5.0 three@0.188.0 esbuild@0.28.2 fflate@0.8.4 @mapbox/vector-tile@2.0.4 pbf@4.0.1
node scripts/hyderabad/bundle.mjs
npm run check
npm test
```

With an existing cache, run `python scripts/hyderabad/fetch.py cover` to add the land-cover raster alone. Rebuild scenery whenever changing the input buildings, the road or water layers, or model locations. Edit the source under scripts/hyderabad and regenerate the browser bundles with bundle.mjs.

Smoke test each landmark, the selected building in both centre and outer areas, a school search, mobile layout, Detail and Terrain toggles and 2D mode. Test a slow or unavailable basemap and confirm that location picking still takes precedence.

For a repeatable local comparison use a 1200 × 760 viewport, pitch 56°, and external basemap requests blocked. Start at Cyber Towers (78.3801, 17.45035, zoom 17.4), Charminar (78.47464, 17.3616, zoom 18), and the park at 78.468, 17.411 (zoom 17.7). Allow 4.2 seconds to settle before a linear 155 × 60 pixel pan over 3.5 seconds. Count MapLibre render events during the pan. This measures steady motion on a particular machine. Check cold loading, mobile hardware and network latency separately.
