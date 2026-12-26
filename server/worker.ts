import { DurableObject } from "cloudflare:workers";
import { handleAsNodeRequest } from "cloudflare:node";
import { createServer } from "node:http";
import type { Express } from "express";
import { addressKey } from "./address";
import { createApp } from "./app";
import { openDatabase } from "./db";
import { deleteStaleGuests } from "./auth";
import { forgetOldCounts } from "./limits";

// The runtime can drop an idle object and build a new one in the same process. The port
// belongs to the process, so it is bound once here and each new object swaps in its app.
const PORT = 8080;
let app: Express;
createServer((req, res) => app(req, res)).listen(PORT);

const DAY = 24 * 60 * 60 * 1000;

interface Env {
  SERVER: DurableObjectNamespace<Server>;
  FLOOD: RateLimit;
}

/**
 * The whole backend: an ordinary Express app next to its own SQLite database.
 * One instance serves everyone.
 */
export class Server extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      await openDatabase(ctx.storage);
      app = createApp();
      if ((await ctx.storage.getAlarm()) === null) await ctx.storage.setAlarm(Date.now() + DAY);
    });
  }

  fetch(request: Request) {
    return handleAsNodeRequest(PORT, request);
  }

  async alarm() {
    deleteStaleGuests();
    forgetOldCounts();
    await this.ctx.storage.setAlarm(Date.now() + DAY);
  }
}

export default {
  async fetch(request: Request, env: Env) {
    const visitor = addressKey(request.headers.get("cf-connecting-ip") ?? "local");
    const { success } = await env.FLOOD.limit({ key: visitor });
    if (!success) {
      return Response.json(
        { error: "Too many requests. Wait a minute and try again." },
        { status: 429, headers: { "Retry-After": "60" } },
      );
    }
    return env.SERVER.get(env.SERVER.idFromName("main")).fetch(request);
  },
};
