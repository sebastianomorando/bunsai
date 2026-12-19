import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { publishSite } from "./publish";

const marker = "<!-- Bunsai Pages -->";

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "bunsai-publish-test-"));
  const site = join(root, "dist/site");
  const remote = join(root, "remote.git");
  const git = (...args: string[]) => {
    const result = Bun.spawnSync(["git", ...args], {
      cwd: root,
      env: { PATH: process.env.PATH, HOME: root, GIT_ALLOW_PROTOCOL: "file" },
    });
    if (!result.success) throw new Error(result.stderr.toString());
    return result.stdout.toString().trim();
  };
  git("init", "--quiet", "-b", "main");
  git("init", "--quiet", "--bare", remote);
  git("config", "user.name", "Bunsai tests");
  git("config", "user.email", "pages@example.test");
  git("remote", "add", "origin", "remote.git");
  mkdirSync(join(site, "assets"), { recursive: true });
  mkdirSync(join(site, "en"));
  writeFileSync(join(site, "index.html"), marker);
  writeFileSync(join(site, "en/index.html"), marker + " en");
  writeFileSync(join(site, ".nojekyll"), "");
  writeFileSync(join(site, "assets/main.js"), "export {}");
  return {
    root, site, git,
    origin: (...args: string[]) => git("--git-dir", remote, ...args),
    [Symbol.dispose]() { rmSync(root, { recursive: true, force: true }); },
  };
}

test("publishes only the site, leaves staged files alone and skips identical builds", () => {
  using repo = fixture();
  writeFileSync(join(repo.root, "draft.md"), "private");
  writeFileSync(join(repo.site, "assets/font-OFL.txt"), "licence");
  writeFileSync(join(repo.site, "assets/marks.txt"), "attributions");
  repo.git("add", "draft.md");
  expect(publishSite(repo.root)).toBe(true);
  expect(repo.origin("ls-tree", "-r", "--name-only", "gh-pages").split("\n")).toEqual([
    ".nojekyll", "assets/font-OFL.txt", "assets/main.js", "assets/marks.txt", "en/index.html", "index.html",
  ]);
  expect(publishSite(repo.root)).toBe(false);
  expect(repo.git("branch", "--show-current")).toBe("main");
  expect(repo.git("diff", "--cached", "--name-only")).toBe("draft.md");
});

test("protects existing branches and preserves custom files and history on updates", () => {
  using repo = fixture();
  writeFileSync(join(repo.root, "CNAME"), "example.test");
  repo.git("add", "CNAME");
  repo.git("commit", "-m", "Unmanaged pages");
  repo.git("push", "origin", "HEAD:gh-pages");
  expect(() => publishSite(repo.root)).toThrow("non è un sito Bunsai");
  writeFileSync(join(repo.root, ".nojekyll"), "");
  writeFileSync(join(repo.root, "index.html"), marker);
  mkdirSync(join(repo.root, "assets"));
  writeFileSync(join(repo.root, "assets/obsolete.js"), "old");
  repo.git("add", "index.html", ".nojekyll", "assets");
  repo.git("commit", "-m", "Managed pages");
  repo.git("push", "origin", "HEAD:gh-pages");
  expect(publishSite(repo.root)).toBe(true);
  expect(repo.origin("rev-parse", "gh-pages^")).toBe(repo.git("rev-parse", "HEAD"));
  expect(repo.origin("show", "gh-pages:CNAME")).toBe("example.test");
  expect(repo.origin("ls-tree", "-r", "--name-only", "gh-pages")).not.toContain("obsolete.js");
});

test("rejects unexpected files and links before publishing", () => {
  using repo = fixture();
  const secret = join(repo.site, ".env");
  writeFileSync(secret, "private");
  expect(() => publishSite(repo.root)).toThrow("non pubblicabili");
  rmSync(secret);
  symlinkSync(join(repo.root, ".git/config"), join(repo.site, "assets/logo.svg"));
  expect(() => publishSite(repo.root)).toThrow("non pubblicabili");
  expect(repo.origin("branch", "--list")).toBe("");
});
