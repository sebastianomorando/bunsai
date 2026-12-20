import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { publishSite, readSite } from "./publish";

const marker = "<!-- Bunsai Pages -->";

function writePage(root: string, route: string, content: string) {
  const folder = join(root, route);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "index.html"), content);
}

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
  writePage(site, "", marker + " English");
  writePage(site, "en", marker + " legacy");
  writePage(site, "it", marker + " Italiano");
  for (const prefix of ["docs", "it/docs"]) {
    writePage(site, prefix, marker + " " + prefix);
    writePage(site, prefix + "/quick-start-1", marker + " guide");
  }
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
    ".nojekyll", "assets/font-OFL.txt", "assets/main.js", "assets/marks.txt", "docs/index.html",
    "docs/quick-start-1/index.html", "en/index.html", "index.html", "it/docs/index.html",
    "it/docs/quick-start-1/index.html", "it/index.html",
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
  writePage(repo.root, "", marker + " Italiano");
  writePage(repo.root, "en", marker + " English");
  mkdirSync(join(repo.root, "assets"));
  writeFileSync(join(repo.root, "assets/obsolete.js"), "old");
  repo.git("add", "index.html", "en", ".nojekyll", "assets");
  repo.git("commit", "-m", "Managed pages");
  repo.git("push", "origin", "HEAD:gh-pages");
  expect(publishSite(repo.root)).toBe(true);
  expect(repo.origin("rev-parse", "gh-pages^")).toBe(repo.git("rev-parse", "HEAD"));
  expect(repo.origin("show", "gh-pages:CNAME")).toBe("example.test");
  expect(repo.origin("ls-tree", "-r", "--name-only", "gh-pages")).not.toContain("obsolete.js");
  expect(repo.origin("show", "gh-pages:index.html")).toBe(marker + " English");
  expect(repo.origin("show", "gh-pages:it/index.html")).toBe(marker + " Italiano");
  expect(repo.origin("show", "gh-pages:en/index.html")).toBe(marker + " legacy");
});

test("removes only obsolete generated documents and protects custom pages from collisions", () => {
  using repo = fixture();
  writeFileSync(join(repo.root, ".nojekyll"), "");
  writePage(repo.root, "", marker);
  writePage(repo.root, "docs/old-en", marker);
  writePage(repo.root, "it/docs/old-it", marker);
  writePage(repo.root, "it/docs/manual", "handwritten");
  writePage(repo.root, "docs/custom/nested", marker);
  repo.git("add", "index.html", ".nojekyll", "docs", "it");
  repo.git("commit", "-m", "Old documents and unrelated content");
  repo.git("push", "origin", "HEAD:gh-pages");
  expect(publishSite(repo.root)).toBe(true);
  const files = repo.origin("ls-tree", "-r", "--name-only", "gh-pages").split("\n");
  expect(files).not.toContain("docs/old-en/index.html");
  expect(files).not.toContain("it/docs/old-it/index.html");
  expect(files).toContain("docs/custom/nested/index.html");
  expect(files).toContain("it/docs/manual/index.html");
  writePage(repo.site, "it/docs/manual", marker + " new");
  expect(() => publishSite(repo.root)).toThrow("non è una pagina Bunsai");
  expect(repo.origin("show", "gh-pages:it/docs/manual/index.html")).toBe("handwritten");
});

test("accepts only marked index pages under a single lowercase documentation slug", () => {
  using repo = fixture();
  for (const route of ["docs/.private", "it/docs/Test", "docs/a_b", "en/docs", "docs/quick-start-1/subpage"]) {
    writePage(repo.site, route, marker);
    expect(() => readSite(repo.root)).toThrow("non pubblicabili");
    rmSync(join(repo.site, route), { recursive: true });
  }
  writePage(repo.site, "it/docs/quick-start-1", "private");
  expect(() => readSite(repo.root)).toThrow("marcatore");
  writePage(repo.site, "it/docs/quick-start-1", marker);
  rmSync(join(repo.site, "it/docs/index.html"));
  expect(() => readSite(repo.root)).toThrow("mancante");
});

test("rejects unexpected files and links before publishing", () => {
  using repo = fixture();
  const secret = join(repo.site, ".env");
  writeFileSync(secret, "private");
  expect(() => publishSite(repo.root)).toThrow("non pubblicabili");
  rmSync(secret);
  const linked = join(repo.site, "docs/linked");
  symlinkSync(join(repo.site, "it/docs/quick-start-1"), linked, "junction");
  expect(() => publishSite(repo.root)).toThrow("non pubblicabili");
  rmSync(linked);
  symlinkSync(join(repo.root, ".git/config"), join(repo.site, "assets/logo.svg"));
  expect(() => publishSite(repo.root)).toThrow("non pubblicabili");
  expect(repo.origin("branch", "--list")).toBe("");
});
