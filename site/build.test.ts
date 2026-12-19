import { expect, test } from "bun:test";
import { mkdtemp, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildSite } from "./build";
import { readSite } from "./publish";

test("both static pages work at a project path and include only public site files", async () => {
  const temp = await mkdtemp(join(tmpdir(), "bunsai-static-"));
  try {
    const dist = join(temp, "dist");
    const site = await buildSite(dist);
    await writeFile(join(site, ".env"), "private");
    await writeFile(join(site, "assets", "stale.js"), "old");
    await buildSite(dist);
    const published = readSite(temp);
    expect(published.has("assets/license.txt")).toBe(true);
    expect(published.has("assets/cover-it.png")).toBe(true);
    expect((await readdir(site)).sort()).toEqual([".nojekyll", "assets", "en", "index.html"]);
    expect(await Bun.file(join(site, "assets/stale.js")).exists()).toBe(false);
    const script = await Bun.file(join(site, "assets/client.js")).text();
    expect(script).not.toContain("DATABASE_PASSWORD");
    expect(script).not.toContain("process.env");
    expect(script).not.toContain("/api/");
    const base = new URL("https://example.test/another-project/");
    for (const [lang, dir] of [["it", ""], ["en", "en/"]] as const) {
      const url = new URL(dir, base);
      const html = await Bun.file(join(site, dir, "index.html")).text();
      expect(html).toContain(`<html lang="${lang}">`);
      expect(html).toContain("<h1>Bunsai</h1>");
      expect(html).toContain("bun run dev:sqlite");
      expect(html).toContain("default-src 'none'");
      expect(html).not.toMatch(/<script[^>]*>[^<]+/);
      const files = Array.from(html.matchAll(/\b(?:src|href)="([^"]+)"/g), match => match[1]!);
      for (const link of files) {
        if (link.startsWith("#")) {
          expect(html).toContain(`id="${link.slice(1)}"`);
          continue;
        }
        const target = new URL(link, url);
        if (target.origin !== base.origin) {
          expect(link).toMatch(/^https:\/\/(github\.com|sebastianomorando\.github\.io)\//);
          continue;
        }
        expect(target.pathname).toStartWith(base.pathname);
        const relative = target.pathname.slice(base.pathname.length);
        const file = join(site, relative, link.endsWith("/") ? "index.html" : "");
        expect(await Bun.file(file).exists()).toBe(true);
      }
    }
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test("does not clean or write output through a symlinked dist directory", async () => {
  const temp = await mkdtemp(join(tmpdir(), "bunsai-output-"));
  try {
    const link = join(temp, "dist");
    await symlink(temp, link, "junction");
    await expect(buildSite(link)).rejects.toThrow("Directory dist non valida");
    expect(await readdir(temp)).toEqual(["dist"]);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
