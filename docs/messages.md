# Telegram, SMS and calls

People write or call, and the control room gets a report. It is on the desk after the first message. The sender is asked only for what is missing: the place, what happened, how many people. When a crew accepts, arrives and has brought everybody out, they are told.

| Line | What it needs | Public link | Where it runs |
|---|---|---|---|
| **Telegram** | a bot token | no | `src/channels.ts` |
| **SMS** | an Android phone with the free app SMS Gate and a SIM | yes | `src/channels.ts` |
| **Call back** (text CALL, the desk rings you) | a Twilio account and an SMS line | yes | `src/calls.ts` |
| **Phone line** (dial an Indian number) | an Exotel account, see [phone-line.md](phone-line.md) | yes | `src/phone.ts` |

`src/messages.ts` holds the conversation, `src/message-lines.ts` opens the services and `src/replies.ts` holds every automatic sentence in English, Hindi and Telugu.

## Connect them

`npm run connect` shows what is connected. Each command asks for the keys, checks them with the service and writes them to `.env`. Keys are never shown. Restart with `npm run kavach` afterwards.

1. **Telegram.** In Telegram, open **@BotFather**, send `/newbot`, choose a name and a user name that ends in `bot`. Then run `npm run connect telegram` and paste the token. One bot can be read by one program only, so do not share a bot with another project.
2. **SMS.** Install [SMS Gate](https://github.com/capcom6/android-sms-gateway/releases/latest) on an Android phone and allow it to receive and send texts. Switch on **Cloud Server**. Then run `npm run connect sms` and copy the username and password from the app. In Google Messages switch **RCS off**, because the app cannot see RCS chats. Take the app out of battery saving.
3. **Call back.** `npm run connect calls` asks for the Twilio keys. A trial account rings only numbers that were verified there.
4. **Voice notes and photos.** `npm run connect voice yes` allows them to go to Gemini, which writes down what was said. Without it an officer has to listen.
5. Keys from another project, such as JalKavach: `npm run connect from <path of its .env>` takes over SMS and calls, never the bot.

## The public link

SMS and calls have to reach this computer from outside. Kavach opens one free Cloudflare link for all of them by itself. It needs `tmp/cloudflared.exe` (`npm run link` installs it). SMS Gate and Twilio are told the new address at every start. Only Exotel needs it pasted by hand.

- Many college and office networks block this link. The desk then says "This network blocks the free link". Use a phone hotspot. Kavach keeps trying, so no restart is needed after changing the network.
- With your own https address that leads to port 3100, put it in `PUBLIC_HOOK_URL`.
- The link answers only the message services and the phone line, on secret paths. The desk is never behind it.

## What happens to a message

1. It is saved. A message that is delivered twice counts once.
2. Gemma reads the words. If it does not answer, plain rules read them and the report waits for an officer.
3. A call for help becomes a report. A question waits under **Messages** until an officer answers. Greetings and jokes get the standard sentence.
4. Answers complete the same report. The first words stay, later words are added below them, and the audit log keeps every earlier version. Another danger or another place from the same phone is a new report. `/new` in Telegram also starts one.
5. Once a crew is assigned, only a missing number of people is still filled in. Everything else appears in the talk.
6. "We are safe" never closes a report by itself.
7. The desk covers Hyderabad, up to 45 km from the centre. A location or a named city outside gets a clear answer and no report, and a call for help from there waits under **Messages** for an officer. `KAVACH_CITIES=all` opens the other cities, which is future scope.

The kind of danger comes from word lists over the message and Gemma's translation, because Gemma's instructions were measured without that question (see [gemma.md](gemma.md)). If nothing fits, the sender is asked. Until then the report counts as the usual danger of that city.

## Privacy

- Only texts with the word **KAVACH** reach the desk. All others on that phone are dropped unread. Change the word with `SMS_KEYWORD`. `ALL` takes every text, so use it only for a phone without private texts.
- Phone numbers and Telegram accounts stay on the server. The desk does not show them, and no model gets them.
- Every first answer says that this is a simulation and that 112 is the real number. Use made-up reports only.
- Anybody can write to a Telegram bot. More than 30 messages in 10 minutes from one sender are ignored.

## Checked and not checked

`tests/kavach-messages.test.ts` covers the conversation, doubled deliveries, missing models, voice notes, crew news, privacy and the shared link, with stand-ins for the services. The Hindi and Telugu sentences have not been checked by a native speaker.
