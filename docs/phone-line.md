# The phone line

People dial an Indian number and talk. The call becomes a report in the control room, marked as **Phone call**. Nobody has to text first, and nobody pays for a call abroad.

```
Phone  ->  Indian number at Exotel  ->  Voicebot applet  ->  wss://<public address>/exotel/<secret>  ->  src/phone.ts  ->  report on the desk
```

- `src/phone.ts` holds the conversation. It asks only for what is missing: what happened, where, how many people.
- `src/phone-lines.ts` holds every sentence it can say, in English, Hindi and Telugu. The sentences are fixed. AI only listens and fills in facts; it never speaks to a caller and never sends a crew.
- `data/phone-lines/` holds the recorded sentences, spoken by a Gemini voice. A call needs no speech service.
- The model listens through `src/ai/gateway.ts`, so another model can take its place there.

## Set up Exotel once

1. Sign up at <https://my.exotel.com/auth/register> with a business email. Choose **India** as the region; it cannot be changed later. Confirm the email link and the code sent to your phone. The trial starts then and runs for **7 days**, so start it shortly before you need it.
2. The trial gives you one number, called an ExoPhone. Anybody can call it.
3. Open **App Bazaar**, create a flow, and put one **Voicebot** applet in it. If there is no Voicebot applet, ask Exotel support (hello@exotel.com) to switch on "AgentStream / Voicebot (bidirectional streaming)" for the account.
4. Paste the address that `npm run phone` prints into the URL field of the applet. Leave the sample rate at 8 kHz. After the applet, end the call.
5. Open **ExoPhones**, choose your number and set this flow as its **incoming call flow**.

A number that stays after the trial needs company documents (KYC). Check the price with Exotel first.

## Start it

1. Put `GEMINI_API_KEY` in `.env`. The free link needs `tmp/cloudflared.exe` (`npm run link` installs it).
2. Run `npm run phone`. The desk opens on port 3215. The phone line shares port 3100 and the public link with [SMS and call back](messages.md).
3. Copy the address that starts with `wss://` into the Voicebot applet and save.
4. Call the number.

| Setting in `.env` | Meaning | Without it |
|---|---|---|
| `PHONE_CITY` | City of the reports, such as `delhi` | `hyderabad` |
| `PHONE_NUMBER` | The number people dial, shown on the desk under Messages | No number is shown |
| `HOOK_PORT` | Port that the public link leads to | `3100` |
| `PUBLIC_HOOK_URL` | Your own fixed `https://` address that leads to that port | A free link that **changes at every start**, so step 3 has to be done again |

If it says that the network blocks the free link, use a phone hotspot. College and office networks often block it.

## What it does when something goes wrong

- The caller hangs up: whatever was said still becomes a report.
- The model does not answer: the caller can use the keys (1 flood, 2 fire, 3 earthquake, and the number of people). The report says that part of the call could not be understood.
- The place is unclear: it is asked twice. After that the report has no pin and says so, and the caller is told that the desk does not know where they are. A pin that only marks an area says that too.
- The caller never says what kind of emergency it is: the report goes to the desk of that city and says so.
- Silence or a wrong number: no report.

## Safety and privacy

- The public address answers only its one secret path. The desk itself is never public. Treat the `wss://` address like a password; it comes from `var/kavach-exercise.key`.
- The caller's number is not saved, not logged and not sent to the model. Exotel keeps it in its own call list. The sound of an answer goes to Gemini and is not saved here.
- The line says at the end of every call that it is practice and that 112 is the number for a real emergency. Do not publish the number as a real rescue line.
- At most 5 calls at once, 5 minutes each.

## Change a sentence

Change it in `src/phone-lines.ts`, then run `npm run phone:voice`. It records each changed language in one request, because the free tier of Gemini allows only a few a day. Listen to the result: `ffplay -f s16le -ar 8000 -ch_layout mono data/phone-lines/<file>.pcm`. A native speaker should check the Hindi and Telugu.
