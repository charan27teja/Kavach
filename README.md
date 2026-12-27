# Pehara

**A disaster desk that hears people when the internet is gone, and warns them before the water comes.**

People in a flood call, text, chat, or press SOS on a phone without any signal. Pehara brings all of it onto one map for the rescue officer, counts each family once, helps to choose a crew, and sends a warning to every phone in the danger area. It is built for Hyderabad and covers floods, cyclones, earthquakes and landslides.

*Pehara* means standing guard. Until 26 December 2026 the project was called Kavach.

![The officer's desk: a cyclone on the live satellite map, with the button that warns all phones](docs/pictures/desk-warning.jpg)

## How it works

```mermaid
flowchart LR
    A[Phone call] --> D[Rescue desk]
    B[SMS and Telegram] --> D
    C[App: SOS, voice, report] --> D
    P[Phone without signal] -->|Bluetooth| Q[Other phones] -->|Bluetooth| D
    W[Weather, river, storms, earthquakes] --> D
    D --> O{Officer decides}
    O --> R[Crew is sent]
    O --> S[Warning to every phone]
    S -->|Internet and Bluetooth| T[Phones pass it on]
```

| | |
| --- | --- |
| **SOS without a network** | The app sends 20 bytes by Bluetooth. Other phones with the app pass them on, up to ten times, until the desk answers. Name, age and needs travel beside it. |
| **Phone calls** | Pehara rings back, asks in English, Hindi or Telugu, knows 746 area names of the city and reads back what it noted. |
| **SMS and Telegram** | Free text in any mix of languages becomes a report with place, people, danger and urgency. The answer says what to do now. |
| **One family, one case** | Reports about the same people are suggested as one, across languages and channels. |
| **Live monitoring** | Satellite clouds, wind, rain, river flow, storm paths and earthquakes from public sources, on one map. |
| **Warn all phones** | The desk suggests, an officer sends. The app says whether you stand in the danger area, how far its edge is and what to do, also without internet. |

<p>
<img src="docs/pictures/app-sos.png" width="24%" alt="SOS in the app: how many people are you?">
<img src="docs/pictures/app-warning.png" width="24%" alt="A flood warning in the app: you are inside the danger area">
<img src="docs/pictures/app-map.jpg" width="24%" alt="The map in the app with a cyclone and the own position">
<img src="docs/pictures/app-about-you.png" width="24%" alt="About you: name, age and what rescuers must know">
</p>

## What we measured

| Measured on 26 and 27 December 2026 | Result |
| --- | --- |
| 500 SOS, 25 at a time, to a desk on a laptop | All arrived, in 15 seconds |
| 16 difficult messages in English, Hindi and Telugu, with pranks and advertising | People, place and urgency right in all 16 |
| A warning by Bluetooth alone to a locked phone | About 3 seconds, one phone |
| An SOS passed on by another phone | Works with a laptop as the caller and one phone in between |
| Automatic tests | 629 for the desk, more than 50 for the app |

![The desk with 500 calls for help. Names and places are made up.](docs/pictures/desk-500-calls.jpg)

## What it does not do yet

- **It is a prototype and not connected to the emergency services.** In danger, call 112.
- A chain of several real phones has not been tried. So far it is one phone between caller and desk.
- Everything runs on one laptop. A real service needs a server, sign-in for officers and signed warnings: today somebody with the right knowledge could send a false one by Bluetooth.
- Messages are read by hosted language models. Gemma 4 26B is our own backup, as published and not trained by us, and it is not always running.
- The Hindi and Telugu texts still need a native speaker's check.
- The pictures show made-up people and tests of the desk.

## Run it

Node.js 24.22 or newer.

```sh
npm ci
npm run pehara
```

Open [the control room](http://127.0.0.1:3215/admin). It works without any key. Raise the slider under **Monitoring**, **Test this alert** to see a cyclone or a flood arrive. `npm test` runs the tests.

- [Connect SMS, Telegram and calls](docs/messages.md)
- [The Android app and the SOS without a network](docs/offline-sos.md): `sh android/build.sh`
- [Monitoring, sources and warnings](docs/monitoring.md)
- [Which reports belong together](docs/matching.md)
- [The 3D map of Hyderabad](docs/hyderabad-map.md)
- [The first plan and older parts](docs/first-plan.md), with the desktop program for Windows

Sources: Open-Meteo, NOAA GFS, GloFAS, EUMETSAT, EMSC, GDACS and OpenStreetMap. Credits are in [LICENSES.txt](public/LICENSES.txt).

## Team

Zaraar, Teja and Sriram. Pehara grew out of [JalKavach](JALKAVACH.md), our flood rescue project. How we work together is in [AGENTS.md](AGENTS.md).
