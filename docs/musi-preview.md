# Musi flood preview

Open `/admin?city=hyderabad&hazard=jal`. The map centres on Chaderghat. The slider starts at the latest model flow in m³/s. Drag to the right or enter a **Test rise** in metres. Dragging previews a rise immediately. Releasing the control commits the existing exercise setting. The exercise threshold is +4 m. **Reset** returns to the latest flow, including any updates received during the test. Click the Musi label to return to the river after moving around the map.

## Reading the map

- At zero, the desk shows the daily discharge estimate from the same Open-Meteo / GloFAS feed as the flood chart. The arrow compares it with the preceding day. Water colour and movement reflect the flow trend. Motion stops with cached or zero flow. The overlay disappears when the feed has no usable reading.
- The live feed provides m³/s. A live water surface elevation would require a local gauge with a known datum or a calibrated relationship between discharge and stage for this river reach. The mapped channel alone says nothing about the current shoreline.
- Below +4 m, water rises inside the mapped channel. At +4 m, the alert activates and shallow overflow starts at the lowest banks. Between +4 and +8 m, the preview scales the terrain lookup from 10 cm to 800 cm so the flooded area grows gradually to its full extent. Lowering the slider reverses the spread. The slider and area follow an illustrative exercise rule. Actual bank heights vary.
- Darker water indicates greater simulated depth. The area counts newly wet land within this grid only, excluding the original river. With WebGL disabled the desk draws the same cells from above.
- This preview covers a section of central Hyderabad. It omits hydraulic routing, drains, embankment details and water entering buildings. It cannot determine street access, safe routes or actual property damage.

## Rebuilding

From the repository root with the map dependencies in `scripts/hyderabad/requirements.txt` installed, run `python scripts/hyderabad/flood.py`. The script reads the local `base.pmtiles` river outlines and `relief.pmtiles` elevations. It writes `public/geo/musi.bin`.

The grid uses 512 × 256 cells, roughly 18 m apart. A smoothed profile follows the lower quartile of channel terrain in each north–south column. A priority queue computes the lowest rise needed to connect each cell to the channel through four neighbouring directions. The rendering layer reuses that grid for each slider movement. Run `node --test tests/musi.test.ts` to check the data and projection.
