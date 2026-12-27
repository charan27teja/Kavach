# Telegram, SMS and calls

People write or call, and the control room gets a report. It is on the desk after the first message. The sender is asked only for what is missing: the place, what happened, how many people. When a crew accepts, arrives and has brought everybody out, they are told.

| Line | What it needs | Public link | Where it runs |
|---|---|---|---|
| **Telegram** | a bot token | no | `src/channels.ts` |
| **SMS** | an Android phone with the free app SMS Gate and a SIM | yes | `src/channels.ts` |
| **Call back** (text CALL, the desk rings you) | a Twilio account and an SMS line | yes | `src/calls.ts` |
| **Phone line** (dial an Indian number) | an Exotel account, see [phone-line.md](phone-line.md). Not in use: Exotel refused on 26 December 2026 | yes | `src/phone.ts` |

`src/messages.ts` holds the conversation, `src/message-lines.ts` opens the services and `src/replies.ts` holds every automatic sentence in English, Hindi and Telugu.

## Connect them

`npm run connect` shows what is connected. Each command asks for the keys, checks them with the service and writes them to `.env`. Keys are never shown. Restart with `npm run pehara` afterwards.

1. **Telegram.** In Telegram, open **@BotFather**, send `/newbot`, choose a name and a user name that ends in `bot`. Then run `npm run connect telegram` and paste the token. One bot can be read by one program only, so do not share a bot with another project.
2. **SMS.** Install [SMS Gate](https://github.com/capcom6/android-sms-gateway/releases/latest) on an Android phone and allow it to receive and send texts. Switch on **Cloud Server**. Then run `npm run connect sms` and copy the username and password from the app. In Google Messages switch **RCS off**, because the app cannot see RCS chats. Take the app out of battery saving.
3. **Phone call.** `npm run connect calls` asks for the Twilio keys. The desk rings a phone, so nobody pays for a call abroad: press **Phone call** under Messages to ring the phone in `TWILIO_CALL_TO`, or text CALL. A trial has 75 free minutes for 30 days, lends you a number and rings only phones that were verified in the console (up to five).
4. **Voice notes and photos.** `npm run connect voice yes` allows them to go to Gemini, which writes down what was said. Without it an officer has to listen.
5. Keys from another project, such as JalKavach: `npm run connect from <path of its .env>` takes over SMS and calls, never the bot.

## The public link

SMS and calls have to reach this computer from outside. Pehara opens one free Cloudflare link for all of them by itself. It needs `tmp/cloudflared.exe` (`npm run link` installs it). SMS Gate and Twilio are told the new address at every start. Only Exotel needs it pasted by hand.

- Many college and office networks block this link. The desk then says "This network blocks the free link". Use a phone hotspot. Pehara checks its link every 10 seconds and opens a new one by itself, so no restart is needed after changing the network. That takes about a minute.
- With your own https address that leads to port 3100, put it in `PUBLIC_HOOK_URL`.
- The link answers only the message services and the phone line, on secret paths. The desk is never behind it.

## What happens to a message

1. It is saved. A message that is delivered twice counts once.
2. Gemma reads the words. If it does not answer, plain rules read them and the report waits for an officer.
3. The sender reads what was understood ("We understood: 3 people, flood, water to the waist, Uppal"), put together from the facts. No model writes to the public, so an answer can never promise a crew. "Where is the boat?" gets the real state, "what should we do?" the flood advice.
4. A call for help becomes a report. A question waits under **Messages** until an officer answers. Greetings and jokes get the standard sentence.
5. On the practice desk, each accepted ordinary SMS creates a new report, even from the same number with identical wording. A gateway retry with the same message ID counts once. The Android SOS protocol still groups copies of the same alert. Telegram and phone conversations can complete an existing report. `/new` in Telegram starts a new one.
6. Once a crew is assigned, only a missing number of people is still filled in. Everything else appears in the talk.
7. "We are safe" never closes a report by itself.
8. The desk covers Hyderabad, up to 45 km from the centre. A location or a named city outside gets a clear answer and no report, and a call for help from there waits under **Messages** for an officer. `PEHARA_CITIES=all` opens the other cities, which is future scope.

The kind of danger comes from word lists over the message and Gemma's translation, because Gemma's instructions were measured without that question (see [gemma.md](gemma.md)). If nothing fits, the sender is asked. Until then the report counts as the usual danger of that city.

## Privacy

- **SMS needs no keyword.** Try “We can't get out” or “Help me at Uppal”. The desk classifies ordinary incoming texts after filtering login codes, short numbers and its own replies. It checks texts without danger clues on the computer using an on-device model or local rules. Only requests for help become reports. Texts starting with the optional PEHARA prefix and texts from `SMS_TESTERS` go straight to the desk. `SMS_KEYWORD=ALL` treats every eligible text as a report, so reserve it for a dedicated test phone.
- Texts for the desk are read by Gemma. While it is off, Gemini reads them if `PEHARA_VOICE_SHARE=yes`. A text that may be private never goes to Gemini.
- Phone numbers and Telegram accounts stay on the server. The desk does not show them, and no model gets them.
- Every first answer says that this is a simulation and that 112 is the real number. Use made-up reports only.
- Anybody can write to a Telegram bot. More than 30 messages in 10 minutes from one sender are ignored.

## Checked and not checked

`tests/pehara-messages.test.ts` covers the conversation, doubled deliveries, missing models, voice notes, crew news, privacy and the shared link, with stand-ins for the services. The Hindi and Telugu sentences have not been checked by a native speaker.
