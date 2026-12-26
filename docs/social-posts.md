# Reports from social media posts

A person tags the desk's account on Bluesky or X. The post becomes a report in the control room, and the bot answers once. This is practice only. The account's profile must say so, because the answers themselves only add when to call 112.

## Try it without an account

1. Run `npm run kavach`.
2. Open the [control room](http://127.0.0.1:3215/admin) and the [practice page](http://127.0.0.1:3215/tagged) side by side.
3. Send an example, then use **Answer as** to give the missing place or number of people.

The practice page uses the same code as the real accounts. Nothing is posted online.

## What happens to a post

| Step | Rule |
| --- | --- |
| Read | Gemini reads the post with the instructions of the message desk. Without `GEMINI_API_KEY`, or when it does not answer, plain word rules read it. |
| Tag under another post | The facts of both posts are used, because people often tag the desk for somebody else. |
| Place | A pin comes only from written coordinates or our own list of places. "Near" means that the match is close, not exact. An officer still sets the exact place before a crew goes. |
| No emergency | Greetings, news and films make no report. |
| No place given | The bot always asks for it, even when the person gave a place in an older post. |
| Nothing said about what happened | The hazard is Other, never a guess, and the bot asks for it. |
| Direct message | On Bluesky it joins the person's newest open report. The bot answers in private: it asks for a missing place or number of people, or says that the message was added. Several messages in a row get one answer, and a plain thank you gets none. |
| Another post in the same thread | It completes the report while nobody has reviewed it. After that it is joined to the report, and adds a pin if there was none. |
| The same thing posted again | It is joined to the first report, so nobody is counted twice. |
| Answer | Fixed sentences from `src/replies.ts` in English, Hindi or Telugu. Gemini never writes to the public, and an answer never repeats a place. A native speaker should check the Hindi and Telugu. |
| Limits | Twelve posts or 40 direct messages from one person in ten minutes. One answer for each post. 60 answers an hour. |

The officer can open the original post from the report. Check it first: a public post can be false, old or copied.

## Connect Bluesky (free)

1. Make an account for the bot at [bsky.app](https://bsky.app), for example `kavachdesk.bsky.social`. Say in the profile that it is a bot, who runs it and that it is a simulation.
2. In **Settings**, open **Privacy and security**, then **App passwords**, and add one. Do not use the account's own password.
3. Put both in `.env`:

   ```
   BLUESKY_HANDLE=kavachdesk.bsky.social
   BLUESKY_APP_PASSWORD=
   BLUESKY_REPLIES=off
   ```

4. Run `npm run kavach`. The terminal shows `Bluesky: on, reading posts that tag @…, replies off`. Tag the bot from another account. The report arrives in about five seconds, plus the time Gemini needs.
5. Set `BLUESKY_REPLIES=on` and start again. From now on the bot posts in public.

To let people send details privately, create the app password with **Allow access to your direct messages**, and in the bot's account open **Chat**, then its settings, and allow new messages from **Everyone**. The answers invite direct messages only while both are true. The terminal says which one applies. The texts of direct messages are read by Gemini and kept in the exercise database.

Run only one copy with these values. `npm start` and `npm run demo` read the same Bluesky account for the older flood app, so do not run them at the same time. `var/kavach-bluesky.json` and `var/kavach-x.json` remember the last post, the answered posts and who asked to stop. They hold IDs only.

Bluesky asks bots to answer only people who tag them. Its [limits](https://docs.bsky.app/docs/rate-limits) allow about 11,000 posts a day.

## Connect X (paid)

1. Create an account for the bot. In its profile settings turn on the **Automated** label and link it to the person who runs it. Say in the bio that it is a bot and a simulation.
2. Sign in to the [X developer console](https://console.x.com) with that account, create an app with **Read and write** permission and buy credit. Set a spending limit.
3. Create the API key and secret, then the access token and secret. Put the four values in `.env`. If you change the permission later, create the access token again.
4. Run `npm run kavach`. The terminal shows `X: on, reading posts that tag @…, replies off`. Tag the account from another account and check the report.
5. Set `X_REPLIES=on` and start again. From now on the bot posts in public.

## Costs and rules of X

Checked on 26 December 2026. See [pricing](https://docs.x.com/x-api/getting-started/pricing), [developer guidelines](https://docs.x.com/developer-guidelines) and [automation rules](https://help.x.com/en/rules-and-policies/x-automation).

- Reading a post that tags your own account costs $0.001 when the account owns the app. The author's profile and the post they answered are charged separately, up to $0.010 and $0.005. An answer costs $0.010. An answer with a link costs $0.200, so ours have none.
- A program may only answer somebody who tagged it or quoted it, once for each post. It must stop when somebody writes STOP. Our bot then keeps reading their reports but does not answer.
- Reading the website with a script instead of the API gets the account banned.
- A post that its author deletes must also leave our records. This is **not automatic yet**: use **Clear all reports** after an exercise.

## Not included yet

Photos and videos in posts, and direct messages on X. Later updates such as "a crew is on the way" are not sent, because the bot answers once for each tag.
