import { expect, test } from "bun:test";
import { mkdtemp, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildSite } from "./build";
import { guides, pathFor, sourceFor } from "./catalog";
import { readGuide, renderMarkdown } from "./markdown";
import { readSite } from "./publish";

test("the English home, Italian home and all guides work under a project path", async () => {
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
    expect((await readdir(site)).sort()).toEqual([".nojekyll", "assets", "docs", "en", "index.html", "it"]);
    expect(published.get("en/index.html")!.toString()).toContain('content="0;url=../"');
    expect(published.get("index.html")!.toString()).toContain("For humans and coding agents");
    expect(published.get("docs/agents/index.html")!.toString()).toContain("Required security review");
    expect(published.get("it/docs/agents/index.html")!.toString()).toContain("Verifica di sicurezza obbligatoria");
    expect(await Bun.file(join(site, "assets/stale.js")).exists()).toBe(false);
    const script = await Bun.file(join(site, "assets/client.js")).text();
    expect(script).not.toContain("DATABASE_PASSWORD");
    expect(script).not.toContain("process.env");
    expect(script).not.toContain("/api/");
    const base = new URL("https://example.test/another-project/");
    for (const lang of ["en", "it"] as const) {
      for (const guide of guides) {
        const doc = published.get(pathFor(lang, guide.slug) + "index.html")!.toString();
        const { file, language } = sourceFor(guide, lang);
        if (lang === "en") expect(language).toBe("en");
        expect(doc).toContain(`id="doc-body" lang="${language}"`);
        expect(doc).toContain("/blob/main/" + file);
        expect(doc).toContain("<h2 id=");
      }
    }
    for (const [name, content] of published) {
      if (!name.endsWith("index.html")) continue;
      const url = new URL(name, base);
      const html = content.toString();
      const lang = name.startsWith("it/") ? "it" : "en";
      expect(html).toContain(`<html lang="${lang}">`);
      if (name === "index.html" || name === "it/index.html") {
        expect(html).toContain("<h1>Bunsai</h1>");
        expect(html).toContain("bun run dev:sqlite");
      }
      expect(html).toContain("default-src 'none'");
      expect(html).not.toMatch(/<script[^>]*>[^<]+/);
      const files = Array.from(html.matchAll(/\b(?:src|href)="([^"]+)"/g), match => match[1]!);
      for (const link of files) {
        const target = new URL(link, url);
        if (target.origin !== base.origin) {
          expect(link).toMatch(/^(https:\/\/|http:\/\/127\.0\.0\.1:)/);
          continue;
        }
        expect(target.pathname).toStartWith(base.pathname);
        const relative = target.pathname.slice(base.pathname.length);
        const file = relative + (relative === "" || relative.endsWith("/") ? "index.html" : "");
        expect(published.has(file), name + " -> " + link).toBe(true);
        if (target.hash) expect(published.get(file)!.includes(`id="${target.hash.slice(1)}"`), name + " -> " + link).toBe(true);
      }
    }
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test("English translations keep the sections, code samples and identifiers of the originals", async () => {
  const root = join(import.meta.dir, "..");
  for (const guide of guides.filter(g => g.language === "it")) {
    const original = await readGuide(root, guide, "it");
    const translation = await readGuide(root, guide, "en");
    const structure = (html: string) => ({
      sections: html.match(/<h[2-6] /g),
      code: new Set(html.match(/<code\b[^>]*>[\s\S]*?<\/code>/g)),
    });
    expect(structure(translation.html), guide.file).toEqual(structure(original.html));
  }
});

test("Markdown blocks raw HTML, embedded resources and unsafe or private links", () => {
  const { html, headings } = renderMarkdown([
    "# Title", "## Example", "## Example",
    "<script>alert(1)</script>", "<img src=x onerror=alert(1)>", "![track](https://example.test/track)",
    "[bad](javascript:alert)", "[bad](java&#x73;cript:alert)", "[bad](data:text/html,test)",
    "[bad](//example.test)", "[bad](file:///etc/passwd)", "[bad](https://user:pass@example.test)",
    "[private](.env)", "[private](draft.md)", "[private](../AGENTS.md)", "[bad](http://example.test)",
    "[guide](lib/CONTEXT.md)", "[safe](https://example.test/)",
  ].join("\n\n"), guides[0]!, "en");
  expect(html).not.toMatch(/<(script|img|iframe)\b/i);
  expect(html).toContain("&lt;script&gt;");
  expect([...html.matchAll(/href="([^"]+)"/g)].map(m => m[1])).toEqual(["../docs/context/", "https://example.test/"]);
  expect(headings.map(h => h.id)).toEqual(["example", "example-1"]);
  const nested = guides.find(g => g.slug === "context")!;
  expect(renderMarkdown("[link](../AGENTS.md)", nested, "it").html).toContain('href="../../../it/docs/agents/"');
});

test("Markdown cannot read linked source files or directories", async () => {
  const root = await mkdtemp(join(tmpdir(), "bunsai-guides-"));
  try {
    await writeFile(join(root, "secret"), "secret");
    await symlink(join(root, "secret"), join(root, "README.md"));
    await symlink(root, join(root, "lib"), "junction");
    await expect(readGuide(root, guides[0]!, "en")).rejects.toThrow("simbolico");
    await expect(readGuide(root, guides.find(g => g.slug === "bundana")!, "en")).rejects.toThrow("simbolico");
  } finally {
    await rm(root, { recursive: true, force: true });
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
