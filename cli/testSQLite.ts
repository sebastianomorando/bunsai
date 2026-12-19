import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const suites = [
  ["setup", "SETUP", "setup"],
  ["user_admin", "USER_ADMIN", "userAdmin"],
  ["asset", "ASSET", "assets"],
  ["database", "DATABASE_ADMIN", "databaseAdmin"],
  ["communication", "COMMUNICATION", "communications"],
  ["sqlite", "SQLITE", "sqlite"],
] as const;

const temp = await realpath(tmpdir());
const root = await mkdtemp(join(temp, "bunsai-tests-"));
try {
  for (const [name, flag, suite] of suites) {
    const env = {
      TMPDIR: temp,
      TEMP: temp,
      NODE_ENV: "test",
      DATABASE_URL: `sqlite://${join(root, `bunsai_${name}_tests.sqlite`)}`,
      ASSETS_DIR: join(root, name, "assets"),
      ASSET_CACHE_DIR: join(root, name, "cache"),
      [flag + "_INTEGRATION"]: "1",
    };
    const run = async (...args: string[]) => {
      const child = Bun.spawn([process.execPath, "--no-env-file", ...args], {
        env, stdout: "inherit", stderr: "inherit",
      });
      if (await child.exited !== 0) throw new Error(`SQLite test failed: ${suite}`);
    };
    await run("migrate.ts");
    if (name === "sqlite") await run("migrate.ts");
    await run("test", `server/${suite}.integration.test.ts`, "--timeout", "30000");
  }
} finally {
  await rm(root, { recursive: true, force: true });
}
