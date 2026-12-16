import { drizzle, type DrizzleSqliteDODatabase } from "drizzle-orm/durable-sqlite";
import { migrate } from "drizzle-orm/durable-sqlite/migrator";
import migrations from "../drizzle/migrations";
import * as schema from "@shared/schema";

// Assigned once, by openDatabase(), before the server takes its first request.
export let db: DrizzleSqliteDODatabase<typeof schema>;

export async function openDatabase(storage: DurableObjectStorage) {
  db = drizzle(storage, { schema });
  await migrate(db, migrations);
}
