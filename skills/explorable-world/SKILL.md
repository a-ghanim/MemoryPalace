---
name: explorable-world
description: Turn any topic or set of notes into a 3D model you can explore, cut open to show its parts, where they sit and what flows between them. Use when someone wants to understand, teach or study how a system, process or event works.
---

# Explorable world

A world is one JSON file. Nothing about any topic lives in the code: the same steps and the same
renderer are used for all of them. If a world comes out wrong, fix the general rule that let it
happen, never the one topic.

## Make one

From the repository root:

1. Start the local door to the open models, and leave it running: `npm run harness:ai`.
   It uses your own Cloudflare account's Workers AI allowance.
2. Make the world: `npx tsx harness/make.ts harness/out "how a lighthouse works"`.
   It saves the world and a receipt with the time, the cost and each step.
3. Start the app with `npm run dev`, then open
   `http://localhost:5012/still.html?file=<full path to the json>`.

To run a list of topics: `npx tsx harness/make.ts harness/out --list topics.json 4`.

## What happens inside

| Step | What it does | Where |
| --- | --- | --- |
| Trips | Follows each thing that travels through the system, step by step | `shared/writer.ts` |
| Fact check | A second pass hunts for false order, gaps and inventions, and the trips are mended | `shared/writer.ts` |
| Places | Puts each part where it really sits, checked by code for overlaps and lost parts | `shared/writer.ts`, `shared/world.ts` |
| Details | Writes what each part does, a memory trick, its shape and what is inside | `shared/writer.ts` |
| Layout | Spaces the parts and finds each pipe a way through the walls | `shared/layout.ts` |
| Drawing | Draws the outside and the spaces you can step into | `client/src/world/` |

The connections are worked out from the trips, so no pipe can lead nowhere and every loop closes.

## Use another model

`writeWorld(topic, ask)` takes any function that answers a question with JSON. `harness/ask.ts` is
the one for Workers AI.

## Check the result

The checks in code catch broken structure, not false facts. Read the trips against a reliable
source before teaching from a world. `harness/JUDGE.md` has the full list.
