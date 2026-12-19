import { lstat, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { renderToString } from "preact-render-to-string";
import { Page } from "./Page";
import { text, type Language } from "./content";

const here = import.meta.dir;
const dist = join(here, "../dist");
const siteURL = "https://sebastianomorando.github.io/bunsai/";
const assets = [
  "bun.svg", "typescript.svg", "preact.svg", "sqlite.svg", "postgresql.svg", "docker.svg", "github.svg",
  "dm-sans.woff2", "fredoka.woff2", "fredoka-OFL.txt", "dm-sans-OFL.txt", "marks.txt",
  "bunsai.png", "meadow.png", "cloud.png", "heart.png", "star.png", "sprout.png",
  "cover-it.png", "cover-en.png",
  "key.png", "panel.png", "database.png", "chat.png", "media.png", "terminal.png", "style.css",
];

function html(lang: Language) {
  const base = lang === "en" ? "../" : "./";
  const title = Bun.escapeHTML("Bunsai — " + text[lang].title);
  const description = Bun.escapeHTML(text[lang].description);
  const url = siteURL + (lang === "en" ? "en/" : "");
  return `<!doctype html>
<!-- Bunsai Pages -->
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'">
  <meta name="referrer" content="no-referrer">
  <meta name="theme-color" content="#fffdf4">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${siteURL}assets/cover-${lang}.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="canonical" href="${url}">
  <link rel="alternate" hreflang="it" href="${base}">
  <link rel="alternate" hreflang="en" href="${base}en/">
  <link rel="icon" type="image/png" href="${base}assets/bunsai.png">
  <link rel="license" href="${base}assets/license.txt">
  <link rel="preload" href="${base}assets/fredoka.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${base}assets/style.css">
  <script type="module" src="${base}assets/client.js"></script>
</head>
<body><div id="home">${renderToString(<Page lang={lang}/>)}</div></body>
</html>
`;
}

export async function buildSite(directory = dist) {
  const output = join(directory, "site");
  const result = await Bun.build({
    entrypoints: [join(here, "client.tsx")],
    target: "browser", minify: true, env: "disable",
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
  });
  if (!result.success || result.outputs.length !== 1) throw new AggregateError(result.logs, "Build sito fallita");
  await mkdir(directory, { recursive: true });
  if (!(await lstat(directory)).isDirectory()) throw new Error("Directory dist non valida");
  await rm(output, { force: true, recursive: true });
  await mkdir(join(output, "assets"), { recursive: true });
  await mkdir(join(output, "en"));
  if (!(await lstat(join(here, "assets"))).isDirectory()) throw new Error("Directory assets non valida");
  for (const name of assets) {
    const source = join(here, name === "style.css" ? "" : "assets", name);
    if (!(await lstat(source)).isFile()) throw new Error("Risorsa non valida: " + name);
    await Bun.write(join(output, "assets", name), Bun.file(source));
  }
  const notices = [await Bun.file(join(here, "../LICENSE")).text()];
  for (const name of ["preact", "preact-iso", "@preact/signals", "@preact/signals-core"]) {
    const license = join(here, "../node_modules", name, "LICENSE");
    if (!(await lstat(license)).isFile()) throw new Error("Licenza non valida: " + name);
    notices.push(name + "\n" + await Bun.file(license).text());
  }
  await Bun.write(join(output, "assets/license.txt"), notices.join("\n"));
  await Bun.write(join(output, "assets/client.js"), result.outputs[0]!);
  await Bun.write(join(output, ".nojekyll"), "");
  await Bun.write(join(output, "index.html"), html("it"));
  await Bun.write(join(output, "en/index.html"), html("en"));
  return output;
}

if (import.meta.main) console.log("Sito generato in", await buildSite());
