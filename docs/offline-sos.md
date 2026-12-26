# Offline SOS

An Android app that gets a call for help to the desk with internet, with only a phone signal, or with nothing at all. Practice only: fictional calls, no real rescue service hears them.

```
SOS pressed ─┬─ internet ............ straight to the desk
             ├─ signal, no internet . one text message to the desk's phone, or a normal call to the voice agent
             └─ nothing ............. Bluetooth: phone → phone → … → a phone with internet, or the desk's own computer
             "The desk has your SOS" comes back the same way
```

The ways do not wait for each other. Bluetooth starts at once, because signal bars can mislead in a flood.

## Start it

1. `npm run pehara`. With Bluetooth on, it prints `Offline SOS: this computer listens by Bluetooth.` On Windows the small receiver (`src/sos-radio.cs`) is built on the first start with the compiler that Windows has. Nothing to install. `PEHARA_BLUETOOTH=off` switches it off.
2. Open the control room and switch to **Simulation**. An SOS appears as **Offline SOS**.
3. Build the app with `sh android/build.sh`, then `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`. The first page asks for Bluetooth, location, SMS and notifications.
4. In airplane mode, switch Bluetooth on again and hold the SOS button until it is full.

The build uses JDK 21 in `%LOCALAPPDATA%\Android\jdk21`, Gradle 9.9.4 beside it and the SDK (`platforms;android-36`, `build-tools;36.0.0`) in `%LOCALAPPDATA%\Android\Sdk`. Android Studio can open the `android` folder too.

Only one phone? `node scripts/sos-phone.ts 5 roof waist` on a second Windows computer plays another caller. The phone hears it, repeats it, and the desk's computer gets it from the phone.

| Setting in the app | Needed for |
| --- | --- |
| Desk address | Internet, and the voice agent page. For a phone on the USB cable: `adb reverse tcp:3217 tcp:3217`, then `http://127.0.0.1:3217`. Other addresses must be HTTPS |
| Desk number | SMS. It is the number of the desk's own phone |
| This phone receives SMS for the desk | Only on the desk's own phone. It hands every SOS to the computer by Bluetooth and texts the answer back |
| Voice agent number | A normal call when there is no internet. It stays empty until the phone line has a number (`docs/phone-line.md`) |

## Why broadcasts, and not connections

- Two phones that connect first lose time and lose the connection. In a [16-phone field test](https://arxiv.org/pdf/2612.09031) connections were lost 146 times and made 123 times.
- The whole SOS fits into one broadcast of 20 bytes (`src/sos-packet.ts`). A first broadcast reached phones in 1 to 13 s in [published tests](https://arxiv.org/pdf/2611.16737), messages of 5 to 15 parts took 12 to 80 s.
- Phones, tablets and this computer can all hear it. No Google service, no pairing, no account.

Looked at and left out: Google Nearby Connections (needs connections and Play services), Wi-Fi Aware (many phones do not have it), satellite SOS (not offered in India), LoRa radio (extra hardware, and the best next step for boats and relief camps).

## The rules

- **Counted once.** The SOS keeps its ID on every way. Many phones, SMS and internet together are one case. `tests/sos.test.ts`
- **Old is shown as old.** The desk shows when it was written, how it came and how many phones passed it on.
- **Details can follow.** The first broadcast leaves with what is known. People, place in the house and depth update the same case; the first version stays in the log.
- **Nobody closes a case from outside.** "We are safe" is shown to the officer, who decides.
- **Quiet when it can be.** A phone stays silent when three others around already repeat the same SOS, and stops when the desk has it. The caller's own phone gets slower but does not stop until the person is safe, because an answer could be false.
- **Private.** No name and no phone number is broadcast. Location, number of people and depth can be read by anybody nearby.
- **Limits.** 10 phones, 24 hours, 200 calls per phone.

## What is not solved

- The other phone needs the app too, and the app is Android only.
- Broadcasts are not signed. Somebody could send a false SOS or a false answer. A real service needs keys from the authorities.
- Some brands stop apps in the background. **Settings → Let Pehara run in the background** helps.
- Android blocks SMS for apps from outside the Play Store until the user allows restricted settings for the app. Without the permission the app opens the message ready to send.
- Hindi and Telugu texts have not been checked by a native speaker.

## The app

| File in `android/app/src/main/java/org/kavach/sos` | What it does |
| --- | --- |
| `Packet.kt`, `Relay.kt` | The 20 bytes, and the rules of who repeats what. No Android in them |
| `Air.kt`, `Reach.kt`, `SosService.kt` | Bluetooth, then internet and SMS, and the service that keeps them running with the screen off |
| `Hub.kt` | The call and everything heard, kept in a file, so a restart loses nothing |
| `MainActivity.kt` | The pages. `SosButton.kt`, `Journey.kt` and `Look.kt` are its parts |

- **One thing at a time.** Hold the button, then answer four questions with one touch each. The SOS leaves before the first answer.
- **Understood without reading.** Every answer has a picture (`android/pictograms`, drawn for Pehara). The water is set on the body of a person.
- **Honest.** The line at the top shows only what this phone knows: nobody has heard it, two phones repeat it, the desk has it, a crew is on the way.
- **Motion with a reason.** Water rises in the button while it is held. The red of the button becomes the page. Teal spreads from the desk when it answers. All of it is off when the phone's animations are off.
- **For everybody.** English, Hindi and Telugu (`android/texts.py`), day and night, letters up to 130 %, targets of at least 48 dp, names for screen readers. `ScreensTest.kt` checks this on every page and draws all pages into `android/app/build/screens`.
- **Icons** come from the control room: `node android/icons.mjs` converts them.

Checks: `node --test tests/sos.test.ts` and `sh android/look.sh`. With `PEHARA_TEST_DESK=http://127.0.0.1:3217` the app test also talks to a running desk.
