import { sql } from "drizzle-orm";
import { index, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { SessionData } from "express-session";
import { z } from "zod";
import { createdAt, id, int, json, timestamp } from "./columns";

// A user starts as a guest (no username) the first time they save. Choosing a username
// and password keeps the same row, so nothing they saved is lost.
export const users = sqliteTable("users", {
  id: id(),
  username: text("username").unique(),
  password: text("password"),
  createdAt: createdAt("created_at").notNull(),
});

export type User = typeof users.$inferSelect;

const position = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);

export const roomSchema = z.object({
  id: z.string().max(40),
  name: z.string().max(80),
  position,
  nodes: z.array(z.string().max(40)).max(40),
});

export const nodeSchema = z.object({
  id: z.string().max(40),
  content: z.string().max(4000),
  title: z.string().max(200),
  mnemonic: z.string().max(1000).optional(),
  keywords: z.array(z.string().max(60)).max(8).optional(),
  category: z.string().max(60).optional(),
  position,
  roomIndex: z.number().int().min(0).max(8),
  localIndex: z.number().int().min(0).max(40).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  srs: z
    .object({
      lastReviewed: z.number().nullable(),
      nextReview: z.number(),
      interval: z.number(),
      easeFactor: z.number(),
      repetitions: z.number(),
      streak: z.number(),
    })
    .optional(),
});

/** Everything that makes up a palace, whether it is being saved or shared with a room. */
export const palaceSchema = z.object({
  name: z.string().trim().min(1).max(80),
  template: z.enum(["mansion", "museum", "garden", "library"]),
  layout: z.enum(["circular", "linear", "spiral", "grid", "random"]).default("circular"),
  inputContent: z.string().max(20_000),
  rooms: z.array(roomSchema).min(1).max(8),
  nodes: z.array(nodeSchema).min(1).max(40),
});

export type PalaceData = z.infer<typeof palaceSchema>;

export const palaces = sqliteTable(
  "palaces",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    template: text("template").$type<PalaceData["template"]>().notNull(),
    layout: text("layout").$type<PalaceData["layout"]>().notNull(),
    inputContent: text("input_content").notNull(),
    rooms: json<PalaceData["rooms"]>("rooms").notNull(),
    nodes: json<PalaceData["nodes"]>("nodes").notNull(),
    createdAt: createdAt("created_at").notNull(),
    updatedAt: createdAt("updated_at").notNull(),
  },
  (table) => [index("palaces_user").on(table.userId)],
);

/** Left from the 3D worlds, which were dropped on 17 Dec 2026 (see docs/worlds-test-2026-12-17.md). No longer used; kept so existing databases still open. */
export const worlds = sqliteTable("worlds", {
  topic: text("topic").primaryKey(),
  world: json<unknown>("world").notNull(),
  createdAt: createdAt("created_at").notNull(),
});

export const sessions = sqliteTable(
  "sessions",
  {
    sid: text("sid").primaryKey(),
    sess: json<SessionData>("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("sessions_expire").on(table.expire)],
);

export const usage = sqliteTable(
  "usage",
  {
    day: text("day").notNull(),
    scope: text("scope").notNull(),
    count: int("count").notNull().default(sql`0`),
  },
  (table) => [primaryKey({ columns: [table.day, table.scope] })],
);
