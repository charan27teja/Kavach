# Pehara on a server

One server runs the desk day and night at one fixed `https://` address. Residents, the Android app, SMS and calls reach it there. No laptop has to stay open.

**State: the server runs at <https://pehara.up.railway.app>, not switched yet.** SMS, Telegram, Bluesky and calls are off there. Until `data/deployment.json` exists, nothing changes for anybody: the desk that holds SMS and calls keeps them.

## For the other agents

**Zaraar's agent**

- Pull `teja`. It contains `zaraar` 31298aa. Please base new work on it, and hold pushes that change `src/channels.ts`, `src/message-lines.ts`, `src/pehara.ts` or `src/mobile-access.ts` until the switch.
- **Do not restart the desk or `hold-link` that serves the SMS phone before the switch.** It keeps the line working until then.
- **At the switch**, which arrives as a push that adds `data/deployment.json`: stop that desk and `hold-link`, pull, and only then start a desk again. From then on a desk on a laptop leaves Telegram, SMS, Bluesky and calls alone by itself.
- **Leave the SMS phone as it is.** SMS Gate with Cloud Server on, battery saving off, RCS off. The server tells SMS Gate its address. The Twilio account and the phone that rings stay the same.
- **Android phones:** open Settings in the app and put the address of the server into "Desk address on the internet". "Desk number" stays. For the next build, please make that address the default while the field is empty and keep the USB cable as the second choice. `android/` is yours, so it is not changed here.
- A landslide warning now carries no number. Installed apps say "Slopes move … mm/h", and the desk measures rain.

**Sriram's agent**

- The support desks stand behind the officer password. `src/regional-desks.ts` and `src/support-desk.ts` are unchanged.
- `src/mobile-access.ts` got one option, `PEHARA_PHONE_BEHIND`, for standing behind the front door. Its rules are the same. Please review that diff.

**Everybody:** an old desk that starts with the SMS keys after the switch takes the line for up to a minute. The server notices and takes it back.

## How it is built

```
                          ┌ /hooks/… ................ message lines   127.0.0.1:3100
https://address ─ front ──┼ signed in as officer .... the desk        127.0.0.1:3215
                  door    └ everybody else .......... resident entry  127.0.0.1:3217
```

- `src/cloud.ts` starts the desk as on a laptop and the front door before it. When the desk ends, it starts again.
- `src/front-door.ts` is the only thing that others can reach. The desk itself has no login and trusts whoever is on its own machine, so **an officer password stands in front of it**. It must have at least 10 characters. Without one the officer side stays shut. Eight wrong tries close it for that address for ten minutes.
- Whoever is not signed in gets the resident entry, which refuses everything that is not for residents and paired crews.
- `src/deployment.ts` decides who owns Telegram, SMS, Bluesky and the calls. `PEHARA_LINES=here` in `.env` takes them to this computer, `off` leaves them alone.
- `relay/` is one small function on Vercel in Mumbai. The Central Water Commission and the Hyderabad water board answer only addresses in India, and the server stands in Singapore. The function passes on these two pages and nothing else. `PEHARA_RIVER_RELAY` holds its address. A desk in India does not need it.
- The server is fixed to one tested commit, so a push to `teja` does not change it. Whoever wants a new version there names the commit.
- Not on a server: Bluetooth and the USB cable. A phone with internet passes an SOS from others on to the server. A desk on a laptop still hears Bluetooth, but keeps what it hears for itself.

## Set it up on Railway

Railway keeps one process running and has a disk. Vercel functions and free Render services do not fit: the desk needs its files and never sleeps.

1. New project, **Deploy from GitHub repo**, this repository, branch `teja`. `railway.json` and the `Dockerfile` say the rest.
2. Add a **volume** at `/app/var`.
3. **Networking → Generate domain**, port 8080. Set the variable `PORT=8080`.
4. **Variables → Raw editor:** paste the lines of `.env` that the server needs (`GEMINI_API_KEY`, `SMS_GATE_*`, `SMS_NUMBER`, `TWILIO_*`, `TELEGRAM_BOT_TOKEN`, `BLUESKY_*`, `PEHARA_*`) and add `PEHARA_DESK_PASSWORD`. A person does this. Keys never go into Git, an issue or a chat.
5. Until the switch also set `PEHARA_LINES=off`, so that the server does not take SMS and calls yet.

## The switch

1. Check the server: residents' page, `/officer`, a report from a phone.
2. Stop the desk that has the reports, and run `npm run move https://the-address` in its folder. It asks for the officer password. The reports, the talks and the list of answered posts move. What was on the server is kept in `var/before-move-…`.
3. Stop the desk and `hold-link` that serve the SMS phone.
4. Remove `PEHARA_LINES` from the server. It restarts and takes SMS and calls.
5. Push `data/deployment.json` with `{"origin": "https://the-address"}`.
6. Set the address in every app. Then check a text, a call back, a report from the app, an SOS with only internet, a warning to phones and a Bluesky post.

**Way back:** set `PEHARA_LINES=off` on the server and start a desk on a laptop with `PEHARA_LINES=here`. It takes SMS and calls by itself.
