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

/**
 * The first version's palaces (themed 3D rooms). Nothing reads or writes them any more; the table
 * stays so a database that has some keeps them. Palaces today are the loci palaces below.
 */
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

const vec = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
const short = (max: number) => z.string().max(max);

/** A palace in a real place: memories pinned along a walk. Mirrors client/src/loci/model.ts. */
export const walkSchema = z.object({
  id: z.string().regex(/^[a-z0-9]{6,24}$/),
  name: short(80),
  place: short(40),
  by: z.number().int().nullable(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  memories: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9]{6,24}$/),
        answer: short(160),
        fact: short(400),
        image: short(300),
        spot: short(60),
        at: vec.nullable(),
        from: vec.nullable(),
        review: z.object({
          due: z.number(),
          interval: z.number().min(0).max(36500),
          ease: z.number().min(1).max(5),
          streak: z.number().int().min(0),
          last: z.number().nullable(),
        }),
      }),
    )
    .max(40),
});
export type WalkData = z.infer<typeof walkSchema>;

export const walks = sqliteTable(
  "walks",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    data: json<WalkData>("data").notNull(),
    updatedAt: createdAt("updated_at").notNull(),
  },
  (table) => [index("walks_user").on(table.userId)],
);

/**
 * Places made from the owner's photos by World Labs Atlas. Atlas keeps the splat; this keeps the
 * id of its file and where the making of it has got to.
 */
export const places = sqliteTable(
  "places",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** posing → (imagining, for a single photo) → building → ready, or failed. */
    state: text("state").$type<"posing" | "imagining" | "building" | "ready" | "failed">().notNull(),
    /** "draft" ($0.50, about 30 seconds) or "full" ($5, about 20 minutes), at Atlas's prices. */
    quality: text("quality").$type<"draft" | "full">().notNull(),
    operation: text("operation"),
    /** A single photo, once placed: kept as JSON so its views can be added to it before the room is built. */
    posed: text("posed"),
    splat: text("splat"),
    error: text("error"),
    /** A small JPEG of the first photo, as base64, shown blurred while the room opens. Rooms made before this have none. */
    poster: text("poster"),
    createdAt: createdAt("created_at").notNull(),
  },
  (table) => [index("places_user").on(table.userId)],
);
export type PlaceRow = typeof places.$inferSelect;

/** The first version's worlds, by topic. Nothing reads or writes them any more; kept like the palaces above. */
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
