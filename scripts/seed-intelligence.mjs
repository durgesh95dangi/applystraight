import { Pool } from "pg";
import { seedIntelligence } from "../server/intelligence/seed-db.ts";
import { postgresUrlConfiguration } from "../server/runtime-config.mjs";
const url = postgresUrlConfiguration(
  process.env,
  "DATABASE_URL",
  "the migration-owner connection",
);
const pool = new Pool({ connectionString: url }),
  db = await pool.connect();
try {
  await db.query("begin");
  await db.query("select pg_advisory_xact_lock(681430118)");
  await seedIntelligence(db);
  await db.query("commit");
  console.log(
    "Editable Job Intelligence starter data verified; existing administrator settings preserved.",
  );
} catch (error) {
  await db.query("rollback");
  throw error;
} finally {
  db.release();
  await pool.end();
}
