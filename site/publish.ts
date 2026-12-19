import { lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ref = "refs/heads/gh-pages";
const marker = "<!-- Bunsai Pages -->";
const asset = /^assets\/(?:\w[\w.-]*\.(?:css|js|png|svg|woff2)|(?:\w[\w.-]*[-_.])?(?:ofl|licen[cs]e)\.txt|marks\.txt)$/i;

export function readSite(root: string) {
  const dist = join(root, "dist");
  const site = join(dist, "site");
  const files = new Map<string, Buffer>();
  const required = [".nojekyll", "index.html", "en/index.html"];
  for (const dir of [dist, site, join(site, "en"), join(site, "assets")]) {
    if (!lstatSync(dir).isDirectory()) throw new Error("Directory del sito non valida");
  }
  for (const folder of ["", "en/", "assets/"]) {
    for (const entry of readdirSync(join(site, folder), { withFileTypes: true })) {
      const path = folder + entry.name;
      if (path === "en" || path === "assets") continue;
      if (!entry.isFile() || !(required.includes(path) || asset.test(path)))
        throw new Error("La build contiene file non pubblicabili");
      files.set(path, readFileSync(join(site, path)));
    }
  }
  if (!required.every(path => files.has(path)) || !files.get("index.html")?.includes(marker))
    throw new Error("Build Bunsai mancante o incompleta");
  return files;
}

export function publishSite(root: string) {
  const files = readSite(root);
  const env = { ...process.env };
  function run(cwd: string, args: string[], stdin?: Buffer) {
    const result = Bun.spawnSync(["git", ...args], { cwd, env, stdin });
    // Git diagnostics can include a private remote URL or credentials.
    if (!result.success) throw new Error(`Operazione git ${args[0]} non riuscita`);
    return result.stdout.toString().trim();
  }
  for (const key of run(root, ["rev-parse", "--local-env-vars"]).split("\n")) delete env[key];
  const url = run(root, ["remote", "get-url", "--push", "origin"]);
  // Resolve local remotes before switching to the temporary repository.
  const remote = url.includes(":") ? url : resolve(root, url);
  const repo = mkdtempSync(join(tmpdir(), "bunsai-pages-"));
  const git = (...args: string[]) => run(repo, args);
  try {
    // Use a private index, never check out remote files or mutate the source repository.
    git("init", "--bare", "--quiet");
    git("remote", "add", "--", "origin", remote);
    const exists = git("ls-remote", "--heads", "origin", ref);
    if (exists) {
      git("fetch", "--depth=1", "--no-tags", "origin", ref);
      const entries = git("ls-tree", "-r", "FETCH_HEAD").split("\n");
      const names = entries.map(line => line.split("\t")[1]!);
      if (entries.some(line => !line.startsWith("100")) || !names.includes(".nojekyll")
          || !names.includes("index.html") || !git("show", "FETCH_HEAD:index.html").includes(marker))
        throw new Error("Il branch gh-pages esistente non è un sito Bunsai gestito");
      git("read-tree", "FETCH_HEAD");
      const stale = names.filter(name => asset.test(name) && !files.has(name));
      if (stale.length) git("rm", "--cached", "--", ...stale);
    }
    for (const [name, data] of files) {
      const hash = run(repo, ["hash-object", "-w", "--stdin"], data);
      git("update-index", "--add", "--cacheinfo", "100644", hash, name);
    }
    const tree = git("write-tree");
    if (exists && tree === git("rev-parse", "FETCH_HEAD^{tree}")) return false;
    for (const key of ["user.name", "user.email"]) git("config", key, run(root, ["config", "--get", key]));
    const parent = exists ? ["-p", "FETCH_HEAD"] : [];
    const commit = git("commit-tree", tree, ...parent, "-m", "Publish Bunsai site");
    git("push", "origin", `${commit}:${ref}`);
    return true;
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const updated = publishSite(resolve(import.meta.dir, ".."));
  console.log(updated ? "Branch origin/gh-pages aggiornato." : "Branch origin/gh-pages già aggiornato.");
}
