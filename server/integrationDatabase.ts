import { realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname } from "node:path";
import { sqlitePath } from "./database";

// Integration suites write fixtures and may clear tables. Fail closed even
// when the opt-in flag was accidentally set in the application's environment.
export function requireTestDatabase(name: string) {
  const url = process.env.DATABASE_URL ?? "";
  const disposable = sqlitePath
    ? basename(sqlitePath) === name + ".sqlite"
      && dirname(dirname(sqlitePath)) === realpathSync(tmpdir())
      && realpathSync(sqlitePath) === sqlitePath
    : /^postgres(ql)?:\/\//i.test(url) && new URL(url).pathname === "/" + name;
  if (!disposable || process.env.NODE_ENV === "production")
    throw new Error(`Use only a disposable ${name} database`);
}
