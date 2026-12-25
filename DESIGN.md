# JalKavach design

The administrator desk opens on Dashboard. The map fills 40% of the screen beside that panel. The report rings, the priority counts and the top critical reports sit below it. Each number or card opens the matching list or report in Emergencies. Dashboard, Emergencies, Messages, Fleet, Relief and Activity are tabs in a panel on the left, above the crew totals. On a phone they are a strip below the map.

On every other page the map stays in place as the user changes tasks. A narrow task panel sits to the left on desktop. On a phone the map fills the upper half and a scrollable sheet holds the current task. Each role has a dedicated page without role navigation. Pin selection expands the phone map. Users can expand the map from any page, pan it and select its centre.

The Sreenidhi, Musi and city views share one local map style. Keep the information button available after attribution collapses. Flood shading summarises open reports in coarse areas. The legend distinguishes report density from observed depth. Never infer depth from urgency or fill empty cells with sample data.

At street level, tilt the map to reveal buildings, terrain and detailed landmarks, label approximate heights and soften the flood shading. The 3D view can turn, with a button to face north. Keep a 2D option, always north-up, and use it during pin placement. Keep place labels, crews and report pins legible above the buildings.

## Visual language

The shield holds a sunrise over three waves. The same geometry appears in the tab icon, loading screen and app header. The resident illustration combines a hand-drawn Hyderabad riverfront with the same projected rescue boat used on the map. Its orange pontoons, navy bench seats and white navigation console stay legible when the boat turns.

- Use Archivo with Anek Telugu and Devanagari. Use sentence case, tabular numbers, and strong headings. Keep the map readable at arm's length.
- Use ink #102c49 on white, blue #1059b6 for actions, #eaf3ff for selection and teal #00765e for confirmed boarding and recorded tracks. In Emergencies, use a red siren for Critical, orange chevrons for High, a blue clock for Moderate and a teal drop for Info. Pair them with a label and count. Keep the weak evidence marker visible regardless of urgency until the report is approved. The report rings use navy for Total, green for Verified, purple for Unverified, sky blue for Location and grey for No location, each with an icon, a count and a label.
- The resident's blue point is a GPS fix or a manually selected pin. A numbered pin is a request with people still waiting for pickup. A check means they boarded. Operators record landing separately.
- Draw a solid trail from recent GPS updates. Show future stops and administrator-entered waypoints with a dashed line. Display the next destination by name. Never move a boat toward a destination without a new position.
- Use short transitions for confirmed changes. Honour reduced motion. Preserve partially entered forms across position updates. Display a clear stale-data warning during outages.

## Interaction

Residents can request rescue without creating an account. Administrators review priority and allocate seats. Operators see only their own manifest and update the route. Show receipt, assignment, arrival, boarding and landing distinctly. Keep the operational database independent of the local demonstration.

## Demonstration

The city directory pairs a Hyderabad river scene with six illustrated landmarks. Only Hyderabad opens. A Simulated reports note on the map and a notice on the resident page identify the exercise. Where simulated and real records share a desk, each simulated record also carries its own label. The same angled models recur in the loading sequence, map markers, fleet and relief lists. A phone report stays within reach above the scrolling desk until assigned or reviewed. The operator sees the current pickup before secondary position controls. Use one-second desk polling while the demo is visible, preserve drafts and respect reduced motion.

## Kavach control room

The JalKavach desk, worn by three shields: JalKavach (floods), AgniKavach (fires) and BhuKavach (earthquakes). Any of the 59 cities can wear any of them. A city opens with the disaster that killed most people there (`docs/kavach-cities.md`), and after that with the last choice. Everything that differs lives in `public/hazards.js`; the layout, the words for actions and the priority colours never change.

- **Switch:** the name in the header is the menu. There is no bar for it. Switching keeps the city and the map in place: the old page, markers and heat fade out, then the new ones arrive. A red dot on the shield says that another Kavach of this city has a critical report. The desk never switches by itself.
- **Dashboard:** one page that scrolls. The map is on top over the full width, every number is below it: people (one number, one bar), open reports by level, how they reached us, the most urgent four, crews, how bad it is, free places, checks and the latest events. The rows are parted by room and thin lines, not by boxes. The first row is always in view under the map, and the title of the next one shows that there is more. Numbers count and bars move from the old value. All other pages are a list beside the map.
- **Menu:** it waits behind the left edge. It comes when the mouse touches the edge or the small handle, and leaves with the mouse, with Escape or after a choice. A red dot on the handle says that a report has no crew. Its parts follow one another in one column that scrolls, so they never cover each other. On a phone it is the bar at the bottom.
- **On the map:** names hang below the pings, the most urgent first, and only where they cover nothing (`names()` in `public/command-map.js`). A ping stops sending waves once a crew is sent and carries that crew's icon. A green ring grows as people come out. A crew on its way shows how far it still has to go. Pointing at a report opens its card. The key of the levels is also a filter. In the full map a strip at the top holds the totals.
- **Sources:** app, phone call, SMS, Telegram and field radio (`sources` in `public/hazards.js`, the channels of the report contract). A source is a dark icon and a word, never a colour, because colour means urgency. It stands on every card, on the report page under "How it reached us", and as a filter in Emergencies and Messages. A joined report keeps all its sources.
- **Heat:** colour is how bad it is, size is how many people still wait. Water swells, fire flickers, damaged ground sends out rings (`public/danger-map.js`). Only the surface moves, never the place or the level. Without WebGL 2 the still layer is used, with reduced motion a still picture.
- **Flow:** loading screen, city page, desk. Opening another city plays the loading screen again with that Kavach's own 3D models, and the name travels from there into the header. This is the one large movement. In it, the old picture or word is gone before the next one bops in, so nothing ever overlaps. The map starts only after the first loading screen, because its start would make the movement stutter. Reduced motion turns it off.
- **Colour:** ink #102c49 for text. Jal #1059b6, Agni #b9460b and Bhu #75502f colour buttons, icons and the selected item. Critical, High, Moderate and Safe keep the JalKavach colours and always come with an icon and a word.
- **Logos:** every shield shows its hazard. A sun over waves, a flame over a building, a cracked house on split ground. The Kavach shield holds all three.
- **Pictures that inform:** the card of a report shows how bad it is (water level, floors on fire, damage), not a generic picture. "?" means nobody knows yet.
- **Vehicles look real:** an orange inflatable rescue boat with an outboard engine, a red ladder engine, a white and orange rescue truck, a white ambulance. Five older models (shelter, station, ground, closure, epicentre) are toned down to match until realistic ones replace them. An ambulance on the map marks a hospital. There is no medical dispatch.
- **Reports are pings:** a round sign with its centre on the exact place, never a picture. Critical is crimson #bf0d30 with a person raising both arms, the signal for "we need help". High is orange #db7a00 with a warning triangle, Moderate blue #155bb0 with an hourglass, Safe green with a check. All are solid shapes that differ in outline, so they work at 15 pixels and without colour. While nobody is sent, Critical sends out quick waves and High one slow ring. The white number is the people still waiting. With reduced motion, Critical keeps one still halo.
- **Markers:** the element of a marker has no size, and the middle of the model's ground plate sits on the exact coordinate. Its place in the picture is in `feet`. A new model needs an entry there. Size changes smoothly with zoom, from that foot.
- **Crews** follow the loaded streets. If the streets do not connect, a dotted arc shows a straight line instead.
- **Few words:** a number or a picture first, then one short line. Never hide a doubt to save space: "Not known", "No location" and "Place not confirmed" stay visible.
- Practice crews answer on their own through the same actions as a real crew. Everything made up is labelled "Simulated reports".
