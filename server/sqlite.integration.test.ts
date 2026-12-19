import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { Database } from "bun:sqlite";
import { statSync } from "node:fs";
import { isSQLite, sql, sqlitePath, uuidSet } from "./database";
import { errorToResponse } from "./errors";
import { requireTestDatabase } from "./integrationDatabase";
import { runMaintenance } from "./maintenance";
import { enforceRateLimit, RATE_LIMIT_POLICIES } from "./rateLimit";

describe.skipIf(process.env.SQLITE_INTEGRATION !== "1")("SQLite file and transactions", () => {
  beforeAll(() => {
    if (!isSQLite) throw new Error("SQLite required");
    requireTestDatabase("bunsai_sqlite_tests");
  });
  afterAll(() => sql.close());

  test("applies the baseline once, with private files and foreign keys enabled", async () => {
    const [baseline] = await sql`SELECT count(*) AS n FROM migrations WHERE name='0000_setup.sql'`;
    expect(baseline.n).toBe(1);
    expect((await sql`PRAGMA foreign_keys`)[0].foreign_keys).toBe(1);
    expect((await sql`PRAGMA journal_mode`)[0].journal_mode).toBe("wal");
    expect(await sql`PRAGMA foreign_key_check`).toHaveLength(0);
    if (process.platform !== "win32") expect(statSync(sqlitePath!).mode & 0o077).toBe(0);
  });

  test("locks before reading, keeps independent requests out of a rollback and releases the queue", async () => {
    const other = new Database(sqlitePath!);
    other.exec("PRAGMA busy_timeout = 1");
    const started = Promise.withResolvers<void>();
    const finish = Promise.withResolvers<void>();
    try {
      const first = sql.begin(async (tx) => {
        expect(() => other.exec("BEGIN IMMEDIATE")).toThrow(/locked|busy/i);
        await tx`INSERT INTO migrations(name) VALUES ('rolled back')`;
        started.resolve();
        await finish.promise;
        throw new Error("intentional rollback");
      });
      await Promise.race([started.promise, first]);
      const read = Promise.resolve(sql`SELECT name FROM migrations WHERE name='rolled back'`);
      const write = Promise.resolve(sql`INSERT INTO migrations(name) VALUES ('independent')`);
      await Bun.sleep(5);
      finish.resolve();
      await expect(first).rejects.toThrow("intentional rollback");
      expect(await read).toHaveLength(0);
      await write;
      expect(await sql`SELECT name FROM migrations WHERE name='independent'`).toHaveLength(1);
    } finally {
      finish.resolve();
      other.close();
    }
  });

  test("nested fragments bind values as data", async () => {
    const value = "x') OR 1=1 --";
    expect(await sql`SELECT name FROM migrations WHERE name IN (${uuidSet([value])})`).toHaveLength(0);
    expect(await sql`SELECT name FROM migrations WHERE name IN (${uuidSet([])})`).toHaveLength(0);
  });

  test("rolls back partial schema changes and redacts SQLite diagnostics", async () => {
    const log = spyOn(console, "error").mockImplementation(() => {});
    try {
      const failure = await sql.begin(async (tx) => {
        await tx.unsafe("CREATE TABLE partial(id INTEGER); INSERT INTO private_fixture VALUES (1);");
      }).catch(error => error);
      expect(failure.message).toContain("private_fixture");
      const response = errorToResponse(failure);
      expect(response.status).toBe(500);
      expect(await response.text()).not.toContain("private_fixture");
      expect(log.mock.calls.flat().join(" ")).not.toContain("private_fixture");
      expect(await sql`SELECT name FROM sqlite_schema WHERE name='partial'`).toHaveLength(0);
    } finally {
      log.mockRestore();
    }
  });

  test("requires confirmation, consumes tokens once and revokes sessions on password reset", async () => {
    const { default: User } = await import("../entities/User");
    const mail = await import("./mail");
    const tokens: string[] = [];
    const delivery = spyOn(mail, "sendEmail").mockImplementation(async ({ text }) => {
      tokens.push(text!.match(/#token=([\w-]{43})/)![1]!);
    });
    process.env.APP_URL = "http://127.0.0.1:3031";
    try {
      const account = { username: "alice", email: "alice@example.test", password: "A-temporary-password!" };
      const user = await User.register(account);
      expect(user.isActive).toBe(false);
      await expect(User.login(account)).rejects.toMatchObject({ status: 401 });
      expect(user.activationToken).not.toBe(tokens[0]);
      await User.confirmEmail(tokens[0]!);
      await expect(User.confirmEmail(tokens[0]!)).rejects.toMatchObject({ status: 403 });
      const session = await User.login(account);
      await User.requestPasswordReset(account.email);
      const [reset] = await sql`SELECT token FROM password_resets WHERE user_id=${user.id}`;
      expect(reset.token).not.toBe(tokens[1]);
      await User.resetPassword(tokens[1]!, "Another-temporary-password!");
      await expect(User.resetPassword(tokens[1]!, account.password)).rejects.toMatchObject({ status: 403 });
      expect(await sql`SELECT id FROM sessions WHERE id=${session.id}`).toHaveLength(0);
      await expect(User.login(account)).rejects.toMatchObject({ status: 401 });
    } finally {
      delivery.mockRestore();
    }
  });

  test("enforces concurrent limits, pseudonymizes keys and cleans expired rows before first upload", async () => {
    const now = new Date();
    const policy = RATE_LIMIT_POLICIES.initialSetup;
    const attempts = await Promise.allSettled(Array.from({ length: policy.limit + 3 },
      () => enforceRateLimit("initialSetup", "ip", "192.0.2.1", { now })));
    expect(attempts.filter(x => x.status === "fulfilled")).toHaveLength(policy.limit);
    for (const result of attempts) {
      if (result.status === "rejected") expect(result.reason.status).toBe(429);
    }
    const [entry] = await sql`SELECT * FROM rate_limits`;
    expect(entry.request_count).toBe(policy.limit + 1);
    expect(entry.key_hash).not.toContain("192.0.2.1");
    expect((await runMaintenance(now)).rateLimits).toBe(0);
    expect((await runMaintenance(new Date(now.getTime() + policy.windowMs))).rateLimits).toBe(1);
  });
});
