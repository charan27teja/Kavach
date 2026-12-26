# Hyderabad 3D map · Pehara #4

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
- 600 building tiles contain 2,264,070 rendered records. Buildings on a tile edge count once in each tile. They were merged from three surveys: 816,636 outlines drawn by hand in OpenStreetMap, 1,484,014 from Google Open Buildings v3 and 4,678 from Microsoft's Global ML Building Footprints. See "Satellite footprints on the street map" below.
- The source of each height is stored with the building: 238 use a published height listed in `heights.json` or `fixes/new-*.json`, 167 were measured from their shadow in December 2026, 112 use a mapped height, 1,755 mapped or published floors, 2,071,662 Google's 2023 height map and 190,136 a plausible size where nothing is known. The height map can include neighbouring buildings or miss construction since 2023. Records with `lm` = 1 sit under a detailed landmark and are hidden while it is drawn.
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
- Google's outlines date from 2023 at the latest and Microsoft's from 2014 to 2024. Towers that rose since are added by hand, see the next section. Newer houses and sheds appear only where somebody mapped them, and demolished ones can remain.
- Touching houses may be drawn as one roof, and one large roof as several.
- Nobody has checked these outlines on the ground.

Two places look weak in the table of `accuracy.py` and are not. At the airport 63% of Google's roof area is missing because Google took aircraft, stands and boarding bridges for roofs. At the convention centre the 24,000 m² that are missing are a paved forecourt. Both are plain to see in the scene of 13 December 2026.

## Roof colours from the satellite

Every roof carries the colour that Sentinel-2 sees (`roofs.py`, property `c` in `hyderabad.pmtiles`). A pixel of that satellite is 10 m wide, so in the old city it mixes two or three houses with the lane between them. The outlines are known, though, so the question can be turned round: which colour must every roof and every patch of ground have, so that the blurred city looks like the pictures? Six pictures of 13 March, 2 April and 7 April 2026 answer it together. The sun stands high then and shadows are short.

- Brightness is solved for every roof. Hue is held closer to the street the smaller a roof is, because the three colour bands lie a few metres apart, which looks like colour on small roofs.
- Tested on houses painted at random and seen through the same blur, the solver returns the paint of roofs from 120 to 250 m² with a correlation of 0.98, from 60 to 120 m² with 0.91 and below 60 m² with 0.60. A small house therefore shows what is usual in its street more than its own roof.
- Solved from two different dates, the roofs agree with a correlation of 0.88 below 60 m² and 0.97 above 600 m².
- The picture of 13 December 2026 was never used. On 5,146 roofs wide enough to fill whole pixels, all over the map, it agrees with a correlation of 0.88 in green and 0.87 in red. Roofs paired by chance give 0. The usual difference is 7 of 255 steps, while roofs differ among themselves by 18.
- The pictures lie 4 to 5 m east of our outlines, the same in three districts and on all dates. That is within what the satellite's position allows, and the solver moves them.
- A tree over a roof or the shadow of a tower darkens it. Such roofs stop at a dark grey. Tanks, solar panels, blue awnings, stains and all wall colours remain artistic choices.

## Towers built since the surveys

New towers were found by their shadows: the Sentinel-2 pictures of 24 December 2022 and 13 December 2026 have almost the same sun, so a long shadow that appears between them belongs to something new and tall. `scripts/hyderabad/fixes/new-{west,kokapet,centre}.json` lists 349 towers at 87 sites, each with its reason and source.

- 185 towers were missing, 159 stood far too low because the 2023 height map saw them half built, one was too tall and four were right. 732 sheds and fragments of the building sites are gone.
- 178 heights are published ones. 161 come from the length of the shadow, rounded to 5 m. Ten are estimated from the number of floors or from a twin tower. The map names the kind of source for every building you click.
- The shadow method was tuned on 18 towers with published heights and matches 14 of them within 15%. Two towers it was not tuned on came out 6 and 7% too tall.
- A pixel is 10 m wide, so most of the added ground plans are plain rectangles, some metres off, and a few overlap slightly.
- Not covered: nine sites where new towers are visible but too unclear to draw, about 150 weaker shadow changes that nobody looked at, and everything that is new but low. Only demolished buildings above 24 m were searched for, and none was clearly gone.

## Lakes as they stand in December 2026

The street map draws many lakes as they were surveyed years ago. All 801 mapped lakes were compared with the Sentinel-2 scenes of 13 and 18 December and 9 October 2026. The corrections lie in `scripts/hyderabad/fixes/water.geojson`, one by one with a reason, and `context.py` applies them.

- 174 lakes have a new outline, among them Ibrahimpatnam Cheruvu (163 to 328 ha), Injapur Cheruvu (56 to 157 ha), Shamirpet Lake, Fox Sagar, Kapra Lake and Osman Sagar.
- 70 mapped lakes held no water and are drawn as dry ground, such as Gangaram Cheruvu and Nallagandla Cheruvu. **A dry bed is not safe ground.** It is where water collects first after heavy rain.
- 204 lakes that nobody had mapped were added, 570 ha together.
- The other lakes, the Musi and the Esi lie within about one pixel of the pictures and stay as mapped. So do lakes that are only covered with plants, and all lakes below 0.5 ha, because a pixel is 10 m wide.
- Drawn lakes now cover 99% of the water seen in December (87% before), and 93% of what is drawn is water, plants on water or wet mud (80% before). The outlines were traced from the same pictures, so this shows that the step works, not that it is true on the ground.
- October was partly cloudy. Mir Alam Tank keeps its full outline, although its western arm may be dry and a bridge is being built across it. Lakes fill and shrink with the seasons, so this is a view of one month.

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

**Streets** start at zoom 15.9 in pitched view. A worker turns the building, tree, road, water, terrain and satellite tiles around the camera into one lit region with scanned surface textures and a real shadow map. The next region loads during a drag, a small step per frame, while the last one stays on screen. Close up the satellite picture only helps to find grass. Farther out it is the ground itself, a little brighter and less colourful than the original, and the blocks and trees stand on it. The worker paints its street pictures on the processor. On the graphics card one of them takes over 2 GB while it is drawn, which froze the screen for seconds. Ground heights are decoded from the bytes of the terrain tile, never read back from a canvas. Brave changes single canvas pixels against tracking, and one step of the red channel is 256 m, so houses stood on needles of ground there. Check the map in Brave as well as Chrome. The radius is 430 to 820 m on desktop and 330 m on small screens or devices reporting 4 GB of memory or less. The far city stays as MapLibre blocks.

- Building outlines come from the merged surveys. Streets and tree positions come from the mapped data, lakes too, with the corrections above. Windows, balconies, sunshades, shopfronts, compound walls, tanks, solar panels, wall colours, set-back top floors, lane markings, shrubs and parked vehicles are artistic choices. They say nothing about occupancy, access, traffic or road condition.
- Every bay of every storey shows one of 64 wall pictures of 3.0 by 3.1 m, modelled and baked in Blender for this project (`scripts/hyderabad/walls`). Each has a colour picture whose painted parts take the paint of the house, and a height picture, so windows lie back and ledges throw shade. Which pictures a house gets follows from its size, its use and its position, always the same for the same house. Walls that touch a neighbour stay blank, and shops appear only on walls that face a street. The signs carry no real words. A terrace can lower part of a roof by one storey, while the highest part keeps the surveyed height.
- Small structures mapped on a carriageway are drawn as low stalls, whatever height was estimated for them.
- Trees stand where the [canopy height map of Meta and WRI](https://registry.opendata.aws/dataforgood-fb-forestsv2/) shows a crown, at its measured height from 2 to 24 m. The map also sees trees in crowded roofs, so a spot counts only when the scene of 13 December 2026 shows plants there. A trunk that falls on a street or a wall moves up to 3.5 m. 10,917,542 trees and bushes across the extract result, spaced like crowns and not counted one by one. The pictures behind the map are some years old, so felled and young trees can be wrong. The five kinds (rain tree or neem, silver oak, coconut palm, mango or fig, mast tree) are illustrative, and their leaves were baked in Blender too (`scripts/hyderabad/plants`). Trees below 4 m are drawn as bushes. Beyond 40 per cent of the radius, and at least 200 m, a light crown with a sixth of the faces stands in for each tree, so woods stay full from high up. The ground between trees that stand together is tinted green, which is a drawing choice and no survey of lawns.
- Runways, taxiways and aprons come from the mapped source, with typical widths where it has only a centre line. Satellites take parked aircraft and painted aprons for roofs, so a satellite roof on an airfield goes when the height map shows nothing there.

**Landmarks** appear from zoom 14.6 and load one by one. The registry is `public/atlas/landmarks.js`. Each entry holds the position, the opening view and the outlines where mapped blocks make way. Of the 46 entries, four are relief sites, described below. The other 42 are Mahatma Gandhi Bus Station, Charminar, Mecca Masjid, Char Kaman, Chowmahalla Palace, Telangana High Court, Falaknuma Palace, Golconda Fort, Qutb Shahi Tombs, Durgam Cheruvu Bridge, the Hussain Sagar Buddha, Birla Mandir, the Secretariat, the Ambedkar statue, the Martyrs Memorial, Osmania Arts College, Secunderabad Clock Tower, Cyber Towers, Osmania General Hospital, the Spanish Mosque, the Statue of Equality, Sreenidhi Institute of Science and Technology, Moazzam Jahi Market, Cyber Gateway, the British Residency, T-Hub, the Legislative Assembly, Kacheguda station, Salar Jung Museum, the Paigah Tombs, Uppal cricket stadium, the State Central Library, the Telangana State Museum, the convention centre with the Novotel, the terminal of Rajiv Gandhi International Airport, the police Command and Control Centre, Gandhi Hospital with its college, LB Stadium, NIMS, Jubilee Bus Station, and the dams of Osman Sagar and Himayat Sagar.

- Sreenidhi Institute has its own section below.
- Sides no photograph shows are plain or guessed: the wings and side porches of the Residency, the 1985 assembly hall, and two faces of T-Hub. The library has plain sides and courts, the convention centre plain north, east and south walls. Nampally station is not modelled because its 1907 front was being demolished in November 2026. Secunderabad station is missing for the same reason: its old building was razed in 2025 and no source shows the new one finished.
- Mahatma Gandhi Bus Station follows its mapped outline and the 2023 height map. Bays, rooflights, gate tower and name front follow photographs of 2008 to 2017. The width of a bay is estimated, blocks in the courtyard are plain, and the parked buses are examples.
- **The two dams** lie where OpenStreetMap maps their gate sections, 158 m and 167 m long, with the published 15 and 17 gates. Gate spacing at Osman Sagar, arch sizes and wall heights are scaled from photographs and can be 10 per cent off. Road levels, the position of the gates along the Osman Sagar wall, side walls and everything under water are guessed. The gates are always drawn shut: the map never says whether water is being released. The height surveys see only the top of a dam, so `scripts/hyderabad/ground.json` lowers the river bed below the gates and raises the road ends.
- **NIMS** follows the architects' published plans and section of the 2013 Specialty and Emergency blocks. Courts, ramp, roofs and the south wing of the Emergency block are guessed. Jubilee Bus Station follows its mapped outline and measured height. The name front, corner tower and water tower follow photographs. Its north front, upper floor, roofs and the number of bays are guessed, and its parked buses are examples.
- **Gandhi Hospital, its college and LB Stadium** follow mapped outlines and photographs. Two of the stadium's four light towers appear in photographs, the other two are placed opposite, and the outer side of its pavilion is typical. The Command and Control Centre follows photographs and published dimensions.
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

## The Sreenidhi campus

The campus is laid out by hand, from the lane at the gate to the back wall, with the villa colony beside it and the dry field behind it. `scripts/hyderabad/campus/snist.mjs` writes the plan to `campus/snist.json`: ground surfaces, lanes, 807 trees, low plants, 83 villas and parked vehicles. Inside the plan the streets, houses and trees of the archives make way.

- **Measured.** Two drone stills of 2019 were laid flat with a fitted camera and lined up with the mapped outlines. Buildings, drives, garden, paved fan, crowns and villas come from them. The model photographed from the two drone positions lines up with the stills.
- **Newer than the stills.** Wood on the old bus field, sand yard, red courts, building site, event hall and the long shed behind the university come from Sentinel-2 scenes of September to December 2026, which show 10 m to a pixel. Expect their edges to be off by some metres.
- **From film.** The entrance (guard house, island, list of blocks, pavilions, lane) follows a film of June 2024, its distances are estimates. The university block follows its published pictures.
- **Not seen on any picture.** Rear walls, the walls of the white shed, the inside of the building site, and whether the long white range on the parking ground is the one in the film. Heights are read from photographs by counting floors. Parked cars and motorbikes are examples.
- **Around it.** Within 1,600 m, small lanes where fewer than six in ten metres have a house beside them are drawn as earth tracks. That rule comes from the look of the plots in the stills, not from a survey of each lane. Beyond the plan, houses and trees come from the same surveys as the rest of the city: their places are measured, their fronts are typical. The college's Nidhi Hostel is not marked, because no source gives its place.
- Three lanes in OpenStreetMap that cross the wood do not exist. `fixes/streets.geojson` leaves them out, and `fixes/snist.json`, written with the plan, gives the flat map the same buildings.
- **Nothing stands in anything else.** The plan moves a tree or vehicle that touches a wall, a lane or another one, and leaves it out if there is no room. `tests/campus.test.ts` checks all buildings, villas, trees, plants and vehicles against each other.

After a change: `node scripts/hyderabad/models/build.mjs <model>`, `python scripts/hyderabad/models/plans.py <model>`, `node scripts/hyderabad/campus/snist.mjs`, `node scripts/hyderabad/bundle.mjs`. The flat map follows with the next run of `merge.py` and `build.py`.

## The square round Charminar

`scripts/hyderabad/campus/charminar.mjs` lays out the square from the arch in the north to the Mecca Masjid: dark granite setts with bands of red stone, 144 market stalls, trees and motorbikes. It replaces the streets of the archives there, because the square has been closed to traffic and paved.

- **Measured.** Five drone photographs (Wikimedia Commons, 2022 and September 2026) were fitted to the four minarets and the arch, with errors of a few pixels. Bands, garden, fence, fountain, temple, stalls and trees were read off the photographs laid flat. The hospital's domes, the white house, the kiosk, the minarets of the Jama Masjid and the domes of the white temple come from pairs of rays through two photographs and miss each other by less than 2 m.
- **Estimated.** Heights above the ground behind the square, where the ground rises. The paving west of the monument, which repeats the east. The stalls far down the southern avenue, whose number is right but not each place.
- **Not seen.** Southern fronts of the hospital, the front of the prayer hall of the Jama Masjid, all inner courts. They repeat what is seen or stay plain.
- The stalls stand as on one morning in September 2026. People are left out.
- Within 800 m more walls are whitewashed or bare than elsewhere, as the photographs show (`town` in the plan). Which house has which colour is still chance.

New places can be laid out the same way: `campus/kit.mjs` holds the tools, `campus/around.py` draws what stands round a point, and `bundle.mjs` puts every `campus/*.json` into the map.

## Other landmarks laid out by hand

These places have their own plan in `scripts/hyderabad/campus/` and were compared with photographs from the photographer's position. Cars, stalls and most single trees are examples.

| Place | Measured on | Estimated or not seen |
|---|---|---|
| High Court | river photo of 2024, Commons pictures, Esri World Imagery | annex fronts, rear porch, fence, lamp spacing |
| Osmania General Hospital | drone picture, Esri World Imagery | sheds, railings, single trees. The 1908 tamarind terrace and the old stone gate are not drawn |
| Moazzam Jahi Market | Commons pictures, Esri World Imagery | which stalls stand where, length of the shop fronts beside the gate |
| Secretariat | night aerials of August 2023 | basin in the pool, west gate, number of cars |
| Ambedkar statue and park | aerials of April 2023 | planting since then, service yard |
| Martyrs Memorial | night aerials of August 2023, to about 3 m | western pavilion, beds. The Rajiv Gandhi statue is not drawn |
| Chowmahalla Palace | five photographs, Esri World Imagery, to 1 to 2 m | north face of the northern palace, backs of the ranges, bandstand heights |
| Cyber Towers | drone film of 2020 | planting in the south-west corner |
| Durgam Cheruvu Bridge, iLabs | aerials | tree positions, backs of the buildings, boulders on the hill |
| T-Hub, T-Works | three aerials of 2022 | far sides of T-Works, today's car park |
| Golconda Fort | two fitted photographs from the summit, mapped ramparts, roof heights to about 1 m | plants on the slopes, single rocks |
| Osmania University Arts College | four drone stills of 2022 to 2024, to 2 or 3 m | the back of the building, the west side (drawn like the east), trees behind the college |
| Salar Jung Museum | two fitted photographs, mapped drives | lawns, the lane and trees behind the western block |
| Mahatma Gandhi Bus Station | mapped outline, 2023 height map, a drone picture of the flood of 27 September 2025, to 5 or 10 m | court buildings, trees and parking at the front |
| Hussain Sagar Buddha | telephoto views from the front and the side, mapped platform | boats are examples |
| Birla Mandir | telephoto view and three pictures from the forecourt, to about 3 m | single trees on the slopes |

Known limits: the terrace below the High Court lies about 4 m too high in the terrain, so most of the stone river wall is buried. A false bump of up to 5 m lies south of the Secretariat.

## If the river rises

The control room can raise the Musi and the Esi by up to 8 m ("Water level", JalPehara in Hyderabad only). The method is the one the US National Weather Service uses for its flood maps, height above the nearest drainage: the height of the ground minus the water level of the nearest river. `scripts/hyderabad/rise.py` computes it from the ground of this map and adds one rule: water takes the lowest way from the river, so low ground behind a ridge stays dry until the ridge is under. The rivers begin at the gates of Osman Sagar and Himayat Sagar. The lakes behind the dams have a level of their own and never rise with the river.

- `public/geo/rise.pmtiles`: how far the river must rise to reach each 18 m cell, in steps of 0.05 m. The city map colours it (`public/water-level.js`), and the close-up city lays a sheet of water over the same ground, so houses, trees and roads stand in it.
- `public/geo/rise.json`: buildings reached for every quarter metre, and the places in `data/hyderabad.json` where the Musi really came.

Checked against those floods: the six places the Musi reached in 2021 and 2025 lie at a rise of 2.9 to 4.6 m (Moosarambagh bridge first, Mahatma Gandhi Bus Station last), and the four places that rain and lakes flooded in 2020 are never reached. `tests/water-level.test.ts` keeps this true.

It is a calculation, not a forecast. It knows nothing of rain, drains, flood walls, bridges that hold water back, time, or how much water a dam releases, and the ground is only known to about a metre. The metres count from the river level in the elevation data and are not the readings of an official gauge. The page says "Calculated from the terrain, not a forecast" for this reason, and rounds the number of buildings.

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
python scripts/hyderabad/build.py --terrain-only
npm install --prefix tmp/render --ignore-scripts pmtiles@4.5.0 three@0.188.0 three-mesh-bvh@0.9 esbuild@0.28.2 fflate@0.8.4 @mapbox/vector-tile@2.0.4 pbf@4.0.1
python scripts/hyderabad/models/golconda.py
node scripts/hyderabad/models/build.mjs
python scripts/hyderabad/models/plans.py
node scripts/hyderabad/campus/snist.mjs
python scripts/hyderabad/merge.py
python scripts/hyderabad/build.py --buildings-only
python scripts/hyderabad/roofs.py fetch
python scripts/hyderabad/roofs.py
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
