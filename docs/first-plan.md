# The first plan and older parts

This was the README until 27 December 2026. It explains the original plan and how to start the older parts of the project. What works today is in the [README](../README.md).

**Integrated Disaster Intelligence & Response System**

Called Kavach until 26 December 2026 (old name). *Pehara* means standing guard. For a branch from before that day, follow the four steps at the top of [scripts/rename-pehara.mjs](../scripts/rename-pehara.mjs).

Pehara is a proposed 24/7 disaster monitoring and response platform for India. It builds on JalKavach, a flood rescue coordination project, to help district officers anticipate hazards, detect unexpected incidents and coordinate rescue teams.

**Project status** — This repository includes the JalKavach flood app, a local exercise API and the [master plan (PDF)](../Kavach-Master.pdf). The resident and desk screens accept multi-hazard reports. The original planning engine remains flood-specific. Pehara is not an operational emergency service.

## Combined practice dashboard

Run `npm run team` with the existing dependencies. Open the [control room](http://127.0.0.1:3230/admin), select **Simulation**, then **Desks**. The [rehearsal guide](../integration/README.md) covers duty, regional, resident and crew workflows. External feeds are off by default.

## JalKavach baseline

The [flood app guide](../JALKAVACH.md) covers the original app, configuration and deployment from [JalKavach 6d470b6](https://github.com/Zaraar21-cloud/JalKavach/tree/6d470b6cbbb2beaf466b29477e101d09678bdac7). Keep credentials local. The [Pehara master plan](../Kavach-Master.pdf), [agent instructions](../AGENTS.md) and issues #3–#5 govern current work. Earlier team scripts, instructions and GitHub templates are archived as text under docs/legacy-jalkavach to avoid sending updates to the old project.

## Start developing

See the [Hyderabad 3D map guide](hyderabad-map.md) for the ten-area comparison, coverage, height estimates and instructions for the local demo.

Use Node.js 24.22+ and npm from the repository root.

```sh
npm ci
npm run example
npm run test:contracts
```

The example uses three synthetic cases and independent resident, officer and crew sessions. No credentials or external services are required. Run `npm run exercise` for a local API at http://127.0.0.1:3100 or `npm run desk` for the original flood app. Run `npm run check` and `npm test` before integration.

Read the [API guide](shared-api.md), [shared types](../src/shared/contracts.ts), [storage interface](../src/shared/incident-store.ts) and [browser client](../public/exercise-client.js).

## Open the Pehara control room

Run `npm run pehara` and open [the control room](http://127.0.0.1:3215/admin). One server runs everything: the control room, the [city, state and national support desks](support-desk.md), the [duty desk](sriram-practice.md) and a separate port for residents. Text reports are read by [Gemma 4 26B](gemma.md) once it is connected, and `npm run phone` adds the [phone line](phone-line.md). Telegram, SMS and calls that ring back are connected with `npm run connect` ([guide](messages.md)). Select a city and open Floods, Earthquakes, Cyclones or Landslides for a full map and time series. The [monitoring guide](monitoring.md) explains data coverage and gaps. Use each hazard’s Test meter for a fictional exercise. The combined practice server runs with local data and external feeds disabled by default.

## Pehara as a desktop program

On Windows 11, `npm run desktop` builds `Pehara.exe` and puts it on the desktop. It opens the control room in full screen, without a browser, and starts the desk when none is running on port 3215. Nothing else has to be installed.

- **F11** switches between full screen and a window. In full screen, move the mouse to the upper edge for minimise, window and close.
- A desk that the program started stops when you close it, and it asks first. A desk that was already running goes on, and the program never replaces it by itself.
- It follows the branch of the project folder. When it opens, it takes the newest version from GitHub first. While it is open it looks once a minute and shows **New version** with an **Update** button. Nothing changes until somebody presses it. The desk restarts only when its own code changed, and only then do messages and calls wait a few seconds.
- If a new version does not start, **Version before** goes back to the last one that did. Changes that somebody has not committed in the folder are never overwritten.
- When a running desk needs a restart, **Update** ends it, also one that was started in a terminal, and the program runs the desk from then on. Its output is in `desk.log`.
- Changes in `desktop` build the program again by themselves. They are used from the next start on.
- `npm run desktop -- --folder <path>` runs the desk of another copy of the project.
- It lives in `%LOCALAPPDATA%\Pehara`, together with `desk.log`. To remove it, delete that folder and the icon.

## Call for help without a network

The Android app in `android` sends an SOS through the internet, by SMS or from phone to phone by Bluetooth, and the control room counts it once. See the [offline SOS guide](offline-sos.md).

The control room suggests which reports are about the same family, across languages and channels, and marks flooded areas that nobody calls from. See [how it works and what it measured](matching.md).

## Take reports from social media posts

Somebody tags the desk's account in a post, the post becomes a report in the control room, and a bot answers them once. It works on Bluesky, which is free, and on X, which is paid. Run `npm run pehara` and open [the practice page](http://127.0.0.1:3215/tagged) to try it without an account. The [guide](social-posts.md) covers the setup, costs and rules.

## Speak to report

Run `npm run pehara` with a `GEMINI_API_KEY` in `.env` and open [the resident page](http://127.0.0.1:3215/resident). **Speak to report** opens a live conversation with Gemini in English, Hindi or Telugu, as in JalPehara. It asks what happened, where, and how many people need help, and sends the report to the control room. The browser gets a pass that works once, never the key. One person can start six calls in ten minutes. Without a key the page offers a recording and the written form. Phones allow the microphone only on https or on this computer.

## Monitor public environmental data

Run `npm run monitor` for the [monitoring drill](http://127.0.0.1:3102/exercise). For optional Gemini voice, run `npm run monitor -- <path-to-private-env-file>`. The three environmental sources require no key. The separate exercise command keeps the public feeds off. Use fictional reports.

Select Hyderabad, Alappuzha or Guwahati. The server retrieves data for fixed city coordinates independently of citizen reports. GET `/api/v1/environment/:region` uses the [same session headers](shared-api.md). The response distinguishes fresh, cached, loading and unavailable data. Browser refreshes read the server cache.

| Provider | What the display means |
| --- | --- |
| [Open-Meteo weather](https://open-meteo.com/en/docs) | Current model conditions and the sum of 24 hourly precipitation estimates. |
| [NOAA GFS through PacIOOS](https://pae-paha.pacioos.hawaii.edu/erddap/info/ncep_global/index.html) | The same readings in steps of 3 hours, used when Open-Meteo does not answer. |
| [Open-Meteo and GloFAS](https://open-meteo.com/en/docs/flood-api) | Modeled river flow in m³/s by UTC date. The grid may select another river. It cannot confirm local flooding or gauge height. |
| [EMSC earthquakes](https://www.seismicportal.eu/fdsn-wsevent.html) | Catalog entries from the previous 24 hours within 500 km of the selected city, and the last one listed in 30 days. Events may be missing or revised. Credit EMSC-CSEM SeismicPortal, [CC BY 4.0](https://www.seismicportal.eu/terms.html). |

Use the [Open-Meteo free service](https://open-meteo.com/en/terms) for non-commercial exercises only. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) applies to the data. Keep attribution when redistributing. For commercial use review [licensing](https://open-meteo.com/en/pricing). The displayed feeds are informational. They never create incidents, issue public warnings or dispatch crews.

## Run the integrated reporting drill

Run `npm run exercise` and open [the reporting drill](http://127.0.0.1:3100/exercise). The written form works offline from Gemini. To enable voice, start the same server with `npm run exercise -- <path-to-private-env-file>`. Keep that file outside Git. Voice uses Google Gemini Live and may incur usage charges.

Set up an exercise desk password, submit a fictional urgent report, then acknowledge it from the officer inbox. The inbox shows alert provenance and routes unanswered SOS reports to the backup and command queues. These are local exercise states. No external officer notifications, public warnings or dispatches are sent. See the [shared API guide](shared-api.md) for reservation and crew commands.

## Try the Pehara voice agent

Use Node 24.22+ and run `npm run voice:demo` with a local GEMINI_API_KEY. To reuse a private configuration file without copying it, run `npm run voice:demo -- <path-to-env-file>`. The launcher reads only the Gemini key and optional GEMINI_LIVE_MODEL from that file. Keep the file outside version control.

Open [the resident view](http://127.0.0.1:3101/resident), select **Speak to report**, choose English, Hindi or Telugu and allow microphone access. Open [the exercise desk](http://127.0.0.1:3101/admin) to review reports. Use fictional examples. The server binds to loopback, stores exercise cases in memory and starts no messaging connectors. Gemini receives the voice session and may charge for usage. The browser receives a short-lived pass.

Try a building fire with three people trapped, switch to a different location and name a landmark. Confirm the hazard and location on the desk. Only floods should show depth. With no microphone, use the written form. The agent records reports for review and cannot dispatch crews. All medical workflows remain waitlisted.

The original resident demo uses /api/voice and /api/reports. The integrated drill reuses the same microphone and Gemini session with /api/v1/reports. Both desks keep their own records. The shared hazard IDs cover floods, fire (building or forest), earthquakes, tsunamis, cyclones, landslides, heatwaves, industrial accidents and an other category. A missing hazard on an older flood record still means flood.

## What happens when a forecast misses a disaster?

Imagine a lake breaches in Hyderabad without warning. A resident reports water entering a home. Nearby messages follow, a sensor records a sudden rise and several SOS requests arrive from the same locality. A later report identifies a blocked road.

In this simulated example, **each urgent SOS goes directly to officers**. In parallel, the detection engine groups related observations by time and location. It can open an incident even if the forecasting service is unavailable. The blocked road becomes evidence for officers reviewing access routes.

```mermaid
flowchart TD
    A[Environmental observations] --> B[Risk prediction]
    B --> C[Early warning and preparedness]
    A --> D[Real-time detection]
    E[Citizen reports and SOS] --> D
    E -->|Urgent SOS| F[Duty officer]
    D --> G[Incident and command centre]
    G --> F
    C --> G
    G --> H[Proposed rescue plan]
    H --> I[Officer review]
    I -->|Approved| J[Dispatch and live tracking]
    J --> K[Recovery and analysis]
    K --> B
```

## Three intelligence engines

| Engine | Proposed role |
| --- | --- |
| Prediction | Use specialized models to estimate exposure and resource needs. Gemini would explain model outputs and uncertainties. |
| Detection | Compare incoming reports and sensor readings with local baselines. Flag unusual clusters and create incidents independently of forecasts. |
| Coordination | Identify the affected area, notify officers, check resources and propose teams, equipment, routes and alternatives. Track approved missions through recovery. |

**Authorized officers retain control over dispatch, evacuation orders and public warnings.** The system would track acknowledgments, retry through alternative channels and escalate unanswered notifications to backup officers under approved procedures.

Each region could operate independently in Normal, Watch, Alert, Emergency, Recovery or Simulation mode.

## Hazard coverage

| Proposed module | Focus |
| --- | --- |
| JalPehara | Floods |
| BhuPehara | Earthquakes and landslides |
| VayuPehara | Cyclones and atmospheric threats |
| SamudraPehara | Tsunamis and coastal hazards |

The broader plan also covers heatwaves and industrial accidents. For earthquakes, the focus is rapid detection, official warnings where available and impact assessment. See [USGS on earthquake prediction](https://www.usgs.gov/faqs/can-you-predict-earthquakes).

## Data and simulation

Potential sources include IMD, the Central Water Commission, INCOIS, the National Center for Seismology, ISRO and [NDMA Sachet](https://sachet.ndma.gov.in/), alongside local sensors, citizen reports, traffic updates and municipal records. Access and licensing still need verification.

A proposed digital twin of Hyderabad would let officers ask **“What happens if the Musi River rises another two metres?”** The simulation would estimate population exposure, road closures and shelter or boat shortages. All medical features, including hospital risk estimates and medical transport, are waitlisted. The figures in the master plan are illustrative. Operational estimates would require calibrated models and validated geographic data.

## Proposed technology

| Area | Technologies |
| --- | --- |
| Application and live updates | Node.js, TypeScript, Express, WebSockets |
| AI and voice | Gemini, Gemini Live |
| Forecasting and satellite processing | Python, FastAPI, specialized scientific models, GDAL, Rasterio |
| Spatial and time-series data | PostgreSQL, PostGIS, TimescaleDB |
| Background processing | Redis, BullMQ, Docker, persistent cloud services |
| Maps, web and mobile | MapLibre GL, Vercel, Flutter or React Native |

## Roadmap

1. Extend JalKavach to support multiple hazards.
2. Build continuous environmental monitoring.
3. Integrate official alerts and weather data.
4. Add anomaly detection and automatic incident creation.
5. Implement officer escalation and resource coordination.
6. Develop predictive models and geographic simulations.
7. Conduct supervised field trials and disaster drills.
8. Expand district by district.

## Team responsibilities

Estimated shares of the remaining work for the first integrated rescue exercise. Each item is a percentage of the total team effort.

| Owner | Share | Responsibility breakdown |
| --- | ---: | --- |
| [Teja](https://github.com/charan27teja/Kavach/issues/3) | 35% | Gemini voice agent 10%, shared data structures and APIs 9%, permissions and reservations 9%, alerts and SOS 7% |
| [Zaraar](https://github.com/charan27teja/Kavach/issues/4) | 35% | Hyderabad 3D terrain, buildings, schools and infrastructure 16%, database 8%, command centre and dispatch 7%, integration and deployment 4% |
| [Sriram](https://github.com/charan27teja/Kavach/issues/5) | 30% | Resident intake and voice controls 8%, responder screens 7%, regional exercises 5%, mobile testing and rehearsal 5%, backend reliability and testing 5% |

Pehara reuses the JalKavach microphone and Gemini Live session for multi-hazard reporting. All medical features remain waitlisted and excluded from these estimates.

## Team workflow

[Open a work plan](https://github.com/charan27teja/Kavach/issues/new?template=work-plan.md) before editing shared files. Read [team issues](https://github.com/charan27teja/Kavach/issues) and compare affected files with your branch. Ask your coding agent to read [AGENTS.md](../AGENTS.md) at the start of each task.

Each branch push creates one **[Update]** issue with commit links and changed paths. Add test results and flag overlaps in the comments. Updates on feature branches and merges to main are separate events. Local edits, tags and branch deletions do not create issues. GitHub suppresses most events from pushes made with its built-in Actions token.

Check [workflow runs](https://github.com/charan27teja/Kavach/actions/workflows/push-update.yml) if an update is missing.
