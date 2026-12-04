import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbDir = path.resolve(__dirname, "..", "db");

const connectionString =
  process.env.POSTGRES_URL?.trim() ||
  process.env.PRISMA_DATABASE_URL?.trim() ||
  process.env.DATABASE_URL?.trim() ||
  process.env.DATABASE_URL_POOLED?.trim();

if (!connectionString) {
  throw new Error(
    "Set POSTGRES_URL, PRISMA_DATABASE_URL, DATABASE_URL, or DATABASE_URL_POOLED before running init-db."
  );
}

const needsSsl =
  /sslmode=(require|verify-ca|verify-full)/i.test(connectionString) ||
  /\.prisma\.io|\.neon\.tech|\.supabase\.co/i.test(connectionString);

const pool = new Pool({
  connectionString,
  max: 1,
  ...(needsSsl ? { ssl: { rejectUnauthorized: true } } : {}),
});

function sanitizeAlignSql(sql) {
  return sql.replace(
    /GRANT ALL ON ALL TABLES IN SCHEMA public TO erp_admin;\s*GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO erp_admin;\s*GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO erp_admin;/m,
    () => `DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_admin') THEN
    GRANT ALL ON ALL TABLES IN SCHEMA public TO erp_admin;
    GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO erp_admin;
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO erp_admin;
  END IF;
END
$$;`
  );
}

try {
  const client = await pool.connect();
  try {
    const existing = await client.query(
      "SELECT to_regclass('public.users') AS users_table"
    );

    if (!existing.rows[0]?.users_table) {
      const schemaSql = fs
        .readFileSync(path.join(dbDir, "schema.sql"), "utf8")
        .replace(/^\\ir\s+align\.sql\s*$/m, "");
      await client.query(schemaSql);
      console.log("Applied db/schema.sql");
    } else {
      console.log("Base schema already present; skipping db/schema.sql");
    }

    const alignSql = sanitizeAlignSql(
      fs.readFileSync(path.join(dbDir, "align.sql"), "utf8")
    );
    await client.query(alignSql);
    console.log("Applied db/align.sql");

    const seedSql = fs.readFileSync(path.join(dbDir, "seed.sql"), "utf8");
    await client.query(seedSql);
    console.log("Applied db/seed.sql");

    const countRes = await client.query(
      `SELECT
        (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public') AS table_count,
        (SELECT count(*) FROM users) AS user_count,
        (SELECT count(*) FROM mine_zones) AS zone_count,
        (SELECT count(*) FROM warehouses) AS warehouse_count`
    );
    console.log("Database ready:", countRes.rows[0]);
  } finally {
    client.release();
  }
} finally {
  await pool.end();
}
