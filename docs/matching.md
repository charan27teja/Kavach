# Which calls are about the same family

In a flood many people call about the same group: somebody inside, a neighbour, a relative in another part of the city. They use different languages and channels, name different landmarks and give different numbers. Every double call can send a boat to a house that is already empty.

The desk suggests which reports belong together, says why, and an officer decides. **Nothing is joined by itself.** A "no" is remembered.

## How it works

1. **Reading** (`src/matching/words.ts`). Telugu, Hindi, Urdu and English, in any script, become the same facts: how many people, which floor, what kind of building, who is with them, and names by their sound. It needs no internet and no model. If Gemma has read a report, its English translation is used too.
2. **Comparing** (`src/matching/families.ts`). 17 clues for and against, such as the distance, the number of people, rare things both mention, or the same phone. Their weights are **learned** by logistic regression from 190 fictional calls (`data/matching/build`). This small model is our own.
3. **Grouping.** Two groups come together only when all their calls fit on average, so one loud clue cannot chain strangers together.
4. **The desk** (`src/families-desk.ts`). It also compares new calls with finished rescues. A relative who calls late is shown as "These people may already be safe". The same phone calling again after a rescue is an alarm.

## Measured on 26 December 2026

The calls were written by another AI (Codex) that did not know how the matching works. It was asked to be nasty: neighbours in the same lane with the same number of people, wrong numbers, relatives far away. No native speaker has checked them. The exam set was kept closed until the matching was finished. Afterwards one rule changed: the training now has to choose a limit with at least 88% right joins, after a faster version had picked a riskier one. The exam was run again after that and gave the first result.

| 191 exam calls about 70 groups | Before | Now |
| --- | ---: | ---: |
| Suggested joins that are right | 0% (it made 2 joins, both wrong) | 89% |
| True pairs that are found | 0% | 18% |
| Groups that disappear inside another one | 0 | 0 |

"Before" is the old rule, which compared the written place and four groups of words.

**It still misses most pairs.** "Next to the kite maker" and "under the pigeon cages" can be the same house, and only something that understands the calls can know that. Two small language models that run on a laptop (multilingual E5 and EmbeddingGemma) hardly helped. `scripts/matching-ask.ts` asks Gemma 26B instead. That is **not measured yet**.

## What it changes

`scripts/drill.ts` runs the same fictional flood several times with the same boats and rules. Only the reading of the calls differs. All assumptions stand in `rules` in `src/matching/drill.ts`. It is a simulation, not a real operation.

| Exam calls, 5 boats | Boat trips | Trips that find nobody | Groups never reached |
| --- | ---: | ---: | ---: |
| Every call is a case | 201 | 121 | 0 |
| The desk until now | 199 | 119 | 0 |
| Matching | 152 | 73 | 1 |
| Matching and asking "Are all of you safe?" | 153 | 73 | 0 |
| Perfect matching | 80 | 0 | 0 |

The simulation takes every suggestion as accepted. A careful officer would refuse some wrong ones.

## Safe means confirmed

A wrong join or a miscount could end a rescue too early. So the desk alone cannot declare people safe. When a case is closed, the app asks "Are all of you safe?". "Yes" is shown on the case. "No, still here" sends a new SOS at once, which reaches the desk as a critical case that points to the earlier one. The code on the phone stays the same.

# Silent areas

Where the network is down, nobody calls, and an empty map looks like good news. `public/silence.js` compares the calls of every block (about 290 m) with the buildings that stand in the water at the chosen river level (`public/geo/blocks.json`). It marks an area only if so few calls would happen by chance less than once in a hundred times. One click makes it a case, so that a crew goes and looks.

Tried with simulated floods at 5 m, in which the network fails within 0.5 km of a random flooded block:

| Calls in the city | Silent area found | False areas per flood |
| ---: | ---: | ---: |
| 60 | 13% | 0.04 |
| 120 | 40% | 0.07 |
| 250 | 81% | 0.09 |
| 500 | 97% | 0.13 |

With few calls it finds little, and below eight calls it says nothing. The water level is a calculation from the terrain, not a forecast.

# Try it

```
node scripts/matching.ts train          learn the weights again
node scripts/matching.ts exam           score them on the exam calls
node scripts/drill.ts exam 5 10         the same flood with 5 and with 10 boats
node scripts/practice-calls.ts var/pehara-exercise.sqlite build    put the fictional calls on a practice desk that has run before
```
