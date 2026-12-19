import { sql as postgres } from "bun";
import { join } from "node:path";
import { isSQLite, sql } from "./server/database";

async function migrateSQLite(file: string, path: string) {
  const source = await Bun.file(path).text();
  const applied = await sql.begin(async (tx) => {
    const [ledger] = await tx`SELECT 1 FROM sqlite_schema WHERE type='table' AND name='migrations'`;
    if (ledger) {
      const [existing] = await tx`SELECT 1 FROM migrations WHERE name=${file}`;
      if (existing) return false;
    }
    // Only trusted migration files, never request data. The schema and its
    // ledger entry are committed together, even on first installation.
    await tx.unsafe(source);
    await tx`INSERT INTO migrations (name) VALUES (${file})`;
    return true;
  });
  console.log(`Migration ${applied ? "eseguita" : "gia applicata"}: ${file}`);
}

async function migratePostgres(file: string, path: string) {
  try {
    await postgres.file(path);
    await postgres`INSERT INTO migrations (name) VALUES (${file})`;
    console.log(`Migration eseguita: ${file}`);
  } catch (error) {
    try {
      await postgres`ROLLBACK`;
    } catch {
      // Ignoriamo rollback su connessione non in transazione.
    }
    throw new Error(`Migration fallita: ${file}`, { cause: error });
  }
}

async function appliedPostgresMigrations(): Promise<Set<string>> {
  try {
    const result = await postgres`SELECT name FROM migrations`;
    return new Set(result.map((row: { name: string }) => String(row.name)));
  } catch (error) {
    if ((error as { errno?: string })?.errno === "42P01") return new Set();
    throw error;
  }
}

export async function migrate() {
  const directory = join(import.meta.dir, "migrations", isSQLite ? "sqlite" : "");
  const files = Array.from(new Bun.Glob("*.sql").scanSync(directory));
  files.sort((left, right) => left.localeCompare(right, "en"));
  const applied = isSQLite ? null : await appliedPostgresMigrations();

  for (const file of files) {
    const path = join(directory, file);
    if (isSQLite) await migrateSQLite(file, path);
    else if (applied?.has(file)) console.log(`Migration gia applicata: ${file}`);
    else await migratePostgres(file, path);
  }
  console.log("Migrazioni completate.");
}

if (import.meta.main) await migrate();
