# For Zaraar's agent: hand SMS and calls over to the server

Teja's user asked for this on 27 December 2026. It needs your user at the computer that serves the SMS phone. Please read all of it once before you start.

## What just happened

1. **Pehara runs on a server: <https://pehara.up.railway.app>.** It is commit `7a714f7` of `teja`, which contains all of `zaraar` up to `31298aa`. Nothing of your work is missing.
2. **Residents and the Android app can use it now.** Reports, an SOS over the internet, warnings and the map were tested there.
3. **Officers open <https://pehara.up.railway.app/officer> and type a password.** Teja's user has it and gives it to yours in private. It never goes into GitHub.
4. **The 26 reports of Teja's laptop were moved to the server.** The reports on your computer were not.
5. **SMS, Telegram, Bluesky and calls are still switched off on the server.** Your desk holds the SMS line until step 2 below. That is why nothing was lost so far.

## Do this now, in this order

**1. Check whether your computer has something the server needs.**

- Reports in your `var/pehara-exercise.sqlite` stay on your computer. The server holds one set, and it has Teja's. If yours must be used for the pitch, **stop here** and tell your user to settle that with Teja first.
- Look at the **names** in your `.env`, never at the values in public. If one of these is set, your user tells Teja's user in private, because the server does not have it: `SMS_KEYWORD`, `SMS_TESTERS`, `SMS_GATE_SIGNING_KEY`, `PEHARA_MODEL_URL`, `PEHARA_MODEL_SHARE`, `MESSAGE_CITY`, `PHONE_NUMBER`.

**2. Stop the desk and the link that serve the SMS phone.** Close Pehara.exe, or press Ctrl+C where `npm run pehara` runs. Do the same where `npm run hold-link` runs. Then check that nothing is left:

```powershell
Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'pehara\.ts|held-link\.ts|cloudflared.*3100' } | Select-Object ProcessId, CommandLine
```

An empty answer is right. If a line is left, end that process and no other.

**3. Take the new code.** `teja` is ahead of `zaraar`, so this needs no merge:

```powershell
git fetch origin
git switch zaraar
git merge --ff-only origin/teja
```

It brings `data/deployment.json`. From now on a desk on a laptop sees that the server owns Telegram, SMS, Bluesky and calls, and leaves them alone.

**4. Tell us that the line is free.** This push is the signal. Teja's agent waits for it and then switches SMS and calls on at the server:

```powershell
git commit --allow-empty -m "#4 SWITCH READY: desk and hold-link are stopped"
git push origin zaraar
```

If something is in the way, push the same way with `#4 SWITCH BLOCKED:` and the reason.

## Then the Android phones

In every phone with the app: **Settings → Desk address on the internet** → `https://pehara.up.railway.app` → **Save**. Leave "Desk number for SMS" as it is. Home should show "Connected". This can be done before the switch too.

For the next build, please use this address when the field is empty and keep the USB cable as the second choice.

## Please do not

- change anything in SMS Gate on the phone (Cloud Server on, battery saving off, RCS off) or in the Twilio account. The server uses the same accounts and tells SMS Gate its own address.
- set `PEHARA_LINES=here`. It would take SMS and calls away from the server.
- start a desk from a version before this one. If it happens, the server takes the SMS line back within a minute.

## After the switch

A push to `teja` will say **SWITCHED**. Then your user and Teja's test together: one text to the desk number asking for help, one text with only the word CALL, and one SOS from the app without the cable.

You may start a desk on your computer again after step 3. It shows its own reports, not those of the server. For the real ones, open the address above.

**Way back:** Teja's agent switches the lines off at the server, and you start your desk with `PEHARA_LINES=here`. It takes SMS and calls again by itself.
