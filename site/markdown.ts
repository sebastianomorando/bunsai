import { lstat, readFile } from "node:fs/promises";
import { join, posix } from "node:path";
import { guides, pathFor, rootFor, sourceFor, type Guide } from "./catalog";
import { repo, type Language } from "./content";

function linkFor(href: string, guide: Guide, lang: Language) {
  // URLs in Markdown can contain entities. Rebuild accepted links instead of
  // forwarding arbitrary schemes, protocol-relative paths or file names.
  if (/^https?:\/\//.test(href)) {
    const url = URL.parse(href);
    if (!url || url.username || url.password) return;
    if (url.protocol === "https:" || url.hostname === "127.0.0.1") return url.href;
    return;
  }
  if (!/^[\w.\/-]*(?:#[\w-]+)?$/.test(href) || href.startsWith("/")) return;
  if (href.startsWith("#")) return href;
  const [path, fragment] = href.split("#");
  if (!path) return;
  const target = posix.join(posix.dirname(sourceFor(guide, lang).file), path);
  if (target === "LICENSE") return repo + "/blob/main/LICENSE";
  const locale = target === "README_IT.md" ? "it" : target === "README.md" ? "en" : lang;
  const page = guides.find(g => sourceFor(g, "en").file === target || sourceFor(g, "it").file === target);
  if (page) return rootFor(lang, guide.slug) + pathFor(locale, page.slug) + (fragment ? "#" + fragment : "");
}

export function renderMarkdown(markdown: string, guide: Guide, lang: Language) {
  // The page supplies a localized h1 and the Bunsai logo.
  const source = markdown.replace(/^# [^\n]*\n/, "")
    .replace(/^\s*<p align="center">\s*<img src="\.\/client\/assets\/bunsai-logo\.svg"[^>]*>\s*<\/p>/, "");
  const options = { noHtmlBlocks: true, noHtmlSpans: true, autolinks: false, headings: { ids: true } };
  const html = new HTMLRewriter()
    .on("img", { element(el) { el.remove(); } })
    .on("a", { element(el) {
      const url = linkFor(el.getAttribute("href") ?? "", guide, lang);
      if (url) el.setAttribute("href", url);
      else el.removeAndKeepContent();
    } })
    .transform(Bun.markdown.html(source, options));

  const headings: { id: string; label: string; level: number }[] = [];
  Bun.markdown.render(source, {
    heading(label, { id, level }) {
      if (id && (level === 2 || (guide.slug === "security" && level === 3))) headings.push({ id, label, level });
      return "";
    },
  }, options);
  return { html, headings };
}

export async function readGuide(root: string, guide: Guide, lang: Language) {
  const { file } = sourceFor(guide, lang);
  let path = root;
  for (const part of file.split("/")) {
    if (!/^[\w.-]+$/.test(part) || part === "." || part === "..") throw new Error("Percorso non valido");
    path = join(path, part);
    if ((await lstat(path)).isSymbolicLink()) throw new Error("Collegamento simbolico non valido: " + file);
  }
  if (!(await lstat(path)).isFile()) throw new Error("Documento non valido: " + file);
  return renderMarkdown(await readFile(path, "utf8"), guide, lang);
}
