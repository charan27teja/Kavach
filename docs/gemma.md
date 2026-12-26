# Gemma reads the text reports

Every text report (app, SMS, Telegram, field radio, transcript of a call) is read by an open model, Gemma 4 26B. It answers what kind of message it is, how many people need help, where they are, how serious it is, in which language it was written and what it says in English. The control room shows this next to the original words. The model never changes a report, sends a crew or closes a case. An officer does.

Voice stays with Gemini. **We have not trained Gemma.** It is Google's published model with instructions we wrote (`models/gemma/messages.json`, field `system`) and a fixed answer format.

## Use it on your laptop

The code is already in Pehara. One person runs the notebook, and every laptop with the key uses the same Gemma.

1. Once: ask whoever runs the notebook for the key, in a private chat. Put it into `.env` in the Pehara folder as `PEHARA_MODEL_KEY=...`. This repository is public, so the key never goes into Git, an issue or a screenshot.
2. At every start of the notebook: run `npm run gemma <address> yes` with the new address. The `yes` allows the text of reports to leave this computer. It is needed once.
3. Run `npm run pehara`, if it is not running yet. A running desk takes the new address over within a few seconds, without a restart.

`npm run gemma` alone says what is missing. Emergencies and Messages show whether Gemma is online. A report that came in while it was off is read after **Read it now**.

While the notebook is off, the desk still works: messages (SMS, Telegram, calls) are read by Gemini if `GEMINI_API_KEY` is set and `PEHARA_VOICE_SHARE=yes`, otherwise by plain rules. Other reports wait for an officer.

## Run the notebook

Only one person does this. Gemma runs on Kaggle's two free T4 GPUs (up to about 30 hours a week).

1. In the Pehara folder run `npm run gemma cell`. It makes a key in `.env` and writes `var/gemma-cell.txt`, which holds only the key's fingerprint.
2. Import `models/gemma/kavach-models.ipynb` into Kaggle as a private notebook. Choose *GPU T4 x2* and *Internet on*. Run the setup cells, paste the cell from step 1 at the end and run it.
3. It prints an address, new at every start. Send it to the others and use it yourself as above. Stop the notebook when nobody needs it, because its hours are limited.

A model on this computer works too: set `PEHARA_MODEL_URL=http://127.0.0.1:<port>` and `PEHARA_MODEL` for anything that speaks the OpenAI chat format, such as llama.cpp or Ollama.

## What happens to a report

The report is saved first, then it is put in line (`src/report-queue.ts`). Only its text goes to the model. The landmark, the pin and the phone number stay here. If the form and the message disagree, the more serious level wins and the officer sees why. If Gemma does not answer after three tries, the report waits for an officer, who can press **Read it now** later. If Gemini is approved for a report, it is asked before that.

Set `PEHARA_MODEL_SHARE` to anything but `yes` to send nothing. Use fictional reports only: a rented GPU is no place for real calls for help.

## Measured on 26 December 2026

Both models ran on the same two GPUs with the same instructions. All messages are made up, with answers fixed beforehand. They were not used for training, and no native speaker has checked them yet.

| | Gemma 4 26B | Sarvam 30B |
| --- | ---: | ---: |
| Every fact right | 134 of 135 | 75 of 135 |
| Life-threatening cases caught | 38 of 38 | 37 of 38 |
| Calm messages not marked life-threatening | 50 of 50 | 50 of 50 |
| Same rescue or not, 16 pairs | 15 | 15 |
| Language named right | 112 of 114 | 23 of 114 |
| Middle time per message | 1.7 s | 1.0 s |

Small differences in how a place is spelled count as right. Counted strictly it is 133 and 66.

| All facts right | Telugu | Telugu in English letters | Hindi | Hindi in English letters | English |
| --- | ---: | ---: | ---: | ---: | ---: |
| Gemma | 100 % | 100 % | 96 % | 100 % | 100 % |
| Sarvam | 55 % | 42 % | 64 % | 58 % | 61 % |

Sarvam does better when it may think first (12 of 14 instead of 6 of 14), but then one message takes about 23 seconds. Its language score may partly be a misread instruction. The instructions were tuned for neither model.

Run it again with the notebook: `compare()` for the 60 mixed messages, `kavach_more.run()` for the 75 messages in five ways of writing and the pairs. Change the instructions only together with a new run.

## Still open

- A native speaker's check of the messages.
- An independent test set of 150 messages and training on separate examples (Z02).
- A small model on the laptop for when there is no internet. Without one, reports wait for an officer.
