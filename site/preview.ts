import { readdirSync } from "node:fs";
import { join } from "node:path";
import { buildSite } from "./build";

const output = await buildSite();
const base = "/bunsai/";
const files = new Map([["", "index.html"], ["en/", "en/index.html"]]);
for (const name of readdirSync(join(output, "assets"))) files.set("assets/" + name, "assets/" + name);
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 4173,
  fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === "/" || path === "/bunsai") return Response.redirect(base);
    if (path === base + "en") return Response.redirect(base + "en/");
    const file = path.startsWith(base) && files.get(path.slice(base.length));
    if (!file) return new Response("Not found", { status: 404 });
    return new Response(Bun.file(join(output, file)), { headers: { "Cache-Control": "no-store" } });
  },
});
console.log(`Anteprima su ${server.url}bunsai/`);
