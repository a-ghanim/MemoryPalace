import { integer, text } from "drizzle-orm/sqlite-core";

// SQLite has no uuid, boolean, date or json types. These helpers keep the table
// definitions readable and the values typed the same way in TypeScript.
export const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
export const int = (name: string) => integer(name);
export const boolean = (name: string) => integer(name, { mode: "boolean" });
export const timestamp = (name: string) => integer(name, { mode: "timestamp_ms" });
export const createdAt = (name: string) => timestamp(name).$defaultFn(() => new Date());
export const json = <T>(name: string) => text(name, { mode: "json" }).$type<T>();
