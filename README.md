# Memory Palace

Put what you need to remember somewhere you can walk. Pin each thing to a spot in a 3D room, walk the room once, then come back and say what is at each spot. What you miss comes back sooner.

![The home screen over the sunny flat](docs/case-study/1-home.jpg)

**[Read the case study](docs/case-study.md)**: why the first version (3D worlds drawn from the subject) was dropped after two 20-topic tests, why the app now uses real rooms, what the research supports, and what is not done.

## How it works

1. **Put in what you need to learn.** Paste notes. Claude splits them into memories; plain rules do it if the AI is unavailable.
2. **Pin each one to a spot** in the room. Claude writes a picture for each spot that ties the thing to the place.
3. **Walk it once** with the pictures showing.
4. **Recall it.** The same walk with the pins blank. Type or say what was there, and mark how it went.
5. **Come back when it is due.** Misses come back sooner, and an exam date caps the gaps.

The room to try is a sunny flat, with the twelve cranial nerves as an example palace. Anyone can make a room from one photo of their own, one a day, and only they can walk it. The site's owner can make rooms from many photos, which everyone can walk. World Labs Atlas builds each room as a Gaussian splat, and World Labs' open-source Spark library draws it in the browser.

## Stack

- **Client:** React 18, TypeScript, Vite, Tailwind, Zustand, Three.js with Spark for the rooms.
- **Server:** an Express app inside one Cloudflare Durable Object, with its own SQLite database (Drizzle). Cloudflare Pages serves the site and passes `/api` to it (`pages/`).
- **AI:** Claude splits material into memories and writes the pictures. World Labs Atlas builds rooms from photos.

## Run it locally

Needs Node.js 20 or later.

```bash
npm install
cp .dev.vars.example .dev.vars   # then fill it in; each setting is explained there
npm run dev
```

The site opens at http://localhost:5012, and the API runs at http://localhost:8788.

| Setting | Needed for |
|---|---|
| `SESSION_SECRET` | Signing session cookies |
| `AI_API_KEY` | A Claude API key. Without it, everything but the AI works |
| `OWNER_USERNAME`, `WLT_API_KEY` | Optional: making rooms from photos, with this Atlas key. The signed-in user with this name makes shared rooms; visitors make one private room a day, only while `AI_API_KEY` is set to check their photos |

`npm run check` type-checks the client and the server. `npm run deploy` builds and deploys the API worker and the site.

## How it is protected

- Palaces live in the browser and are copied to the server, as a guest until you pick a name and password. Thirty each. Nobody else can read or overwrite yours.
- Rooms cost the owner money at World Labs, so a visitor gets one draft room a day from one photo, and the whole site three. Whether someone may send a photo, and has a room left, is settled before the photo is read. A visitor's room is theirs alone.
- Claude looks at each visitor's photo before it goes to World Labs and turns down anything sexual, violent or hateful, portraits, and things that aren't places. An unclear answer counts as a no.
- Each visitor has daily allowances for AI, guest accounts, sign-ins and saves, and a burst limit of 90 changes a minute. Each kind of action also has a daily cap for the whole site.

## Project layout

```
client/src/loci/      the app: rooms (room.ts, Stage.tsx), palaces and recall (store.ts, model.ts),
                      the example (starters.ts), rooms from photos (places.ts), sync to the server
client/public/sample/ the sunny flat
server/               the Durable Object (worker.ts), the Express app (app.ts), sign-in, limits,
                      palaces (loci.ts), rooms from photos (places.ts), the Claude calls (ai.ts)
shared/schema.ts      the database tables and the shapes client and server agree on
harness/              screenshots of the app, and the records of the 20-topic tests (JUDGE.md, RESULT-*.md)
```

Two earlier versions are in the git history, before the commit that removed them: the original app (themed 3D rooms, multiplayer), and the 3D worlds drawn from the subject, which the 20-topic tests judged.

## Credits

The sunny flat was built by World Labs Atlas from a picture made with OpenAI's image model (AI-generated). Spark, by World Labs, draws the rooms. The app was written with Claude Code under Abdou Ghanim's direction; the case study says who decided what.

## Demos

- [`demos/plush-octopus.html`](demos/plush-octopus.html): a self-contained WebGPU toy, a plush octopus simulated as a mass-spring and pressure soft body in compute shaders, with procedural fur and a live tuning sidebar. Open it directly in a WebGPU-capable browser (Chrome or Edge 113+, Safari 26+).

## License

[MIT](LICENSE)
