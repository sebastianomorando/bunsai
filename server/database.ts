import { SQL as BunSQL, sql as postgres } from "bun";
import { closeSync, mkdirSync, openSync } from "node:fs";
import { dirname, resolve } from "node:path";

// Only the operations used by Bunsai. Both dialects use Bun's own parameter
// binding and SQL fragments, including for queries inside a transaction.
export interface SQL {
  <T = any[]>(strings: TemplateStringsArray, ...values: unknown[]): PromiseLike<T>;
  unsafe<T = any[]>(text: string, values?: unknown[]): PromiseLike<T>;
  begin<T>(run: (tx: SQL) => Promise<T>): Promise<T>;
}

const url = process.env.DATABASE_URL?.trim() ?? "";
export const isSQLite = /^sqlite:/i.test(url);
function databasePath(url: string) {
  const path = url.replace(/^sqlite:(?:\/\/)?/i, "");
  if (!path || path === ":memory:" || /[\0?#]/.test(path))
    throw new Error("Indica un file SQLite, ad esempio sqlite://./data/bunsai.sqlite");
  return resolve(path);
}
export const sqlitePath = isSQLite ? databasePath(url) : null;

type Schedule = <T>(run: () => Promise<T>) => Promise<T>;

// A fragment must stay lazy until the outer statement is awaited. SQLite
// shares one connection, so unrelated requests must also wait for COMMIT.
class Statement<T> implements PromiseLike<T> {
  private result?: Promise<T>;
  constructor(readonly query: PromiseLike<T>, private schedule: Schedule) {}
  then<A = T, B = never>(
    onfulfilled?: ((value: T) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ) {
    this.result ??= this.schedule(() => Promise.resolve(this.query));
    return this.result.then(onfulfilled, onrejected);
  }
}

function sqliteValue(value: unknown) {
  if (value instanceof Statement) return value.query;
  return value instanceof Date ? value.toISOString() : value;
}

type Connection = SQL & { close(): Promise<void> };

async function openSQLite(path: string): Promise<Connection> {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  closeSync(openSync(path, "a", 0o600));
  const connection = new BunSQL({ adapter: "sqlite", filename: path });
  await connection.unsafe("PRAGMA busy_timeout = 2000");
  await connection.unsafe("PRAGMA foreign_keys = ON");
  await connection.unsafe("PRAGMA journal_mode = WAL");

  let pending = Promise.resolve();
  const enqueue: Schedule = (run) => {
    const next = pending.then(run);
    pending = next.then(() => {}, () => {});
    return next;
  };

  function client(db: BunSQL, schedule: Schedule): SQL {
    const tag = <T>(strings: TemplateStringsArray, ...values: unknown[]) =>
      new Statement<T>(db<T>(strings, ...values.map(sqliteValue)), schedule);
    tag.unsafe = <T>(text: string, values?: unknown[]) =>
      new Statement<T>(db.unsafe<T>(text, values?.map(sqliteValue)), schedule);
    // Acquire the write lock before reading any state used for authorization
    // or conflict checks, also when a second process is using this file.
    tag.begin = <T>(run: (tx: SQL) => Promise<T>): Promise<T> =>
      schedule(() => db.begin("IMMEDIATE", (tx) => run(client(tx, start => start()))));
    return tag;
  }
  return Object.assign(client(connection, enqueue), {
    close: () => enqueue(() => connection.close()),
  });
}

export const sql: Connection = sqlitePath ? await openSQLite(sqlitePath) : postgres;
export const dbNow = isSQLite ? sql`strftime('%Y-%m-%dT%H:%M:%fZ','now')` : sql`now()`;
export const rowVersion = isSQLite ? sql`CAST(_version AS TEXT)` : sql`xmin::text`;
export const forUpdate = isSQLite ? sql`` : sql`FOR UPDATE`;
export const shareLock = isSQLite ? sql`` : sql`FOR SHARE OF s,u`;
export const stringPosition = isSQLite ? sql`instr` : sql`strpos`;

export function uuidSet(ids: readonly string[]) {
  return isSQLite
    ? sql`SELECT value AS id FROM json_each(${JSON.stringify(ids)})`
    : sql`SELECT unnest(${ids}::uuid[]) AS id`;
}

export function isUniqueViolation(error: unknown) {
  const { code, errno } = (error ?? {}) as { code?: string; errno?: string };
  return code === "23505" || errno === "23505" ||
    code === "SQLITE_CONSTRAINT_UNIQUE" || code === "SQLITE_CONSTRAINT_PRIMARYKEY";
}
