# Memory Palace

Pin what you need to remember to spots in a 3D room you can walk. Walk it once, then come back and say what was at each spot. What you miss comes back sooner.

Live at https://the-memory-palace.pages.dev

![The home screen over the sunny flat](docs/case-study/1-home.jpg)

[Read the case study](docs/case-study.md) for why the first version (3D worlds drawn from the subject) was dropped, why the app now uses real rooms, and what is not done.

## How it works

1. Paste in what you need to learn. Claude splits it into memories. Plain rules do it if the AI is off or used up.
2. Pin each memory to a spot in the room. Claude writes a picture for each spot that ties the thing to the place.
3. Walk the room with the pictures showing.
4. Recall it. The same walk with the pins blank. Type or say what was there, then mark how it went.
5. Come back when it is due. Misses return sooner, and an exam date caps the gaps.

The sample room is a sunny flat. There are five ready-made examples to try in it: the twelve cranial nerves, the first twelve elements, the circle of fifths, Egyptian Arabic for a first week in Cairo, and twelve Muslim thinkers.

Visitors can make one private room a day from their own photo. Only they can walk it. The owner of the site can make shared rooms from several photos, which everyone can walk.

## Run it locally

Needs Node.js 22 or later.

```bash
npm install
cp .dev.vars.example .dev.vars   # then fill it in. Each setting is explained there
npm run dev
```

The site and its API open at http://localhost:5012.

| Setting | Needed for |
|---|---|
| `SESSION_SECRET` | Signing session cookies |
| `AI_API_KEY` | A Claude API key. Without it, everything but the AI works |
| `OWNER_USERNAME`, `WLT_API_KEY` | Optional. Making rooms from photos with this World Labs key. The signed-in user with this name makes shared rooms. Visitors make private ones, and only while `AI_API_KEY` is set |

Other scripts:

- `npm run check` type-checks the client and the server.
- `npm test` runs the tests in `tests/` with Vitest.
- `npm run build` builds the site and the Worker into `.cloudflare/output`.

## Deploy

```bash
npm run deploy
```

This builds the site and the Worker and deploys them with [`cf`](https://developers.cloudflare.com/cf/), Cloudflare's command line. The Worker and everything bound to it are described in [`cloudflare.config.ts`](cloudflare.config.ts). You need to be signed in (`npx cf auth login`), and the secrets from `.dev.vars` set on the Worker, each with `npx cf workers secrets update <NAME> --worker memory-palace-api`.

### The public address

`the-memory-palace.pages.dev` belongs to a Pages project that only forwards to the Worker (`pages/_worker.js`, through the service binding `API`). It doesn't change when Memory Palace does. To put it up again:

```bash
npx cf pages deployments create the-memory-palace --branch main --manifest '{}' --worker-js pages/_worker.js
```

## How it is built

- Client: React 18, TypeScript, Vite, Zustand and Three.js. Rooms are drawn with Spark.
- Server: an Express app inside one Cloudflare Durable Object, with its own SQLite database (Drizzle). One Cloudflare Worker serves the site and, for `/api`, the Durable Object. The browser reaches it through a Cloudflare Pages project that only forwards (`pages/`).

```
client/src/loci/      the app: rooms (room.ts, Stage.tsx), palaces and recall (store.ts, model.ts),
                      the examples (starters.ts), rooms from photos (places.ts), sync to the server
client/public/        files served as they are: the icons, the sunny flat (sample/)
server/               the Durable Object (worker.ts), the Express app (app.ts), sign-in, limits,
                      palaces (loci.ts), rooms from photos (places.ts), the Claude calls (ai.ts)
shared/schema.ts      the database tables and the shapes client and server agree on
tests/                Vitest tests for recall checking, scheduling, the examples and the burst limit
harness/              screenshot scripts and the records of the 20-topic tests (JUDGE.md, RESULT-*.md)
```

Two earlier versions are in the git history: the original app (themed 3D rooms, multiplayer) and the 3D worlds drawn from the subject, which the 20-topic tests judged.

## How it is protected

- Palaces live in the browser and are copied to the server, as a guest until you pick a name and password. Thirty each. Nobody else can read or overwrite yours.
- Rooms cost the owner money at World Labs, so a visitor gets one room a day and the whole site three. Whether someone may send a photo, and has a room left, is settled before the photo is read.
- Claude looks at each visitor's photo before it goes to World Labs. It turns down anything sexual, violent or hateful, portraits, and things that are not places. An unclear answer counts as a no.
- Each visitor has daily allowances for AI, guest accounts, sign-ins and saves, and a burst limit of 90 changes a minute. Each kind of action also has a daily cap for the whole site.

## Credits

- Rooms are built by World Labs Atlas (Marble) from a photo, as Gaussian splats.
- The splats are drawn in the browser with Spark, World Labs' open-source renderer.
- The picture the sunny flat was built from is AI-generated, with OpenAI's image model, to Abdou Ghanim's direction.
- Claude checks visitors' photos, splits notes into memories and writes the picture for each spot.
- The app was written with Claude Code under Abdou Ghanim's direction. The case study says who decided what.

## Demos

[`demos/plush-octopus.html`](demos/plush-octopus.html) is a self-contained WebGPU toy, a plush octopus simulated as a mass-spring and pressure soft body in compute shaders. Open it directly in a WebGPU-capable browser (Chrome or Edge 113+, Safari 26+).

## License

[MIT](LICENSE)
