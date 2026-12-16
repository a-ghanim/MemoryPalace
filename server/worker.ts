import { DurableObject } from "cloudflare:workers";
import { handleAsNodeRequest } from "cloudflare:node";
import { createServer } from "node:http";
import type { Express } from "express";
import { createApp } from "./app";
import { openDatabase } from "./db";
import { deleteStaleGuests } from "./auth";
import { useWorkersAI } from "./ai";
import { connectPlayer } from "./multiplayer";

// The runtime can drop an idle object and build a new one in the same process. The port
// belongs to the process, so it is bound once here and each new object swaps in its app.
const PORT = 8080;
let app: Express;
createServer((req, res) => app(req, res)).listen(PORT);

const DAY = 24 * 60 * 60 * 1000;

interface Env {
  SERVER: DurableObjectNamespace<Server>;
  AI?: Ai;
  FLOOD: RateLimit;
}

/**
 * The whole backend: an ordinary Express app next to its own SQLite database.
 * One instance serves everyone, so people visiting a palace together always meet here.
 */
export class Server extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      if (env.AI) useWorkersAI(env.AI);
      await openDatabase(ctx.storage);
      app = createApp();
      if ((await ctx.storage.getAlarm()) === null) await ctx.storage.setAlarm(Date.now() + DAY);
    });
  }

  fetch(request: Request) {
    if (new URL(request.url).pathname === "/ws/multiplayer") return this.openSocket(request);
    return handleAsNodeRequest(PORT, request);
  }

  private openSocket(request: Request) {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
    // Browsers send cookies and an Origin with cross-site sockets, so only accept our own pages.
    const origin = request.headers.get("Origin");
    if (origin && new URL(origin).hostname !== new URL(request.url).hostname) return new Response("Forbidden", { status: 403 });

    const { 0: client, 1: server } = new WebSocketPair();
    if (!connectPlayer(server, request.headers.get("cf-connecting-ip") ?? "local")) {
      return new Response("Too many connections", { status: 429 });
    }
    server.accept();
    return new Response(null, { status: 101, webSocket: client });
  }

  async alarm() {
    deleteStaleGuests();
    await this.ctx.storage.setAlarm(Date.now() + DAY);
  }
}

export default {
  async fetch(request: Request, env: Env) {
    const visitor = request.headers.get("cf-connecting-ip") ?? "local";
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
