import { database, migrate } from "../server/db.ts";
const db = await database(
  process.env.DATABASE_MIGRATION_URL || process.env.DATABASE_URL,
);
try {
  await migrate(db);
  console.log("Database migrations applied.");
} finally {
  await db.close();
}
