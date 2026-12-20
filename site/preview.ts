import { join } from "node:path";
import { buildSite } from "./build";
import { readSite } from "./publish";

const output = await buildSite();
const base = "/bunsai/";
const files = readSite(join(import.meta.dir, ".."));
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 4173,
  fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === "/" || path === "/bunsai") return Response.redirect(base);
    if (!path.startsWith(base)) return new Response("Not found", { status: 404 });
    const relative = path.slice(base.length);
    if (files.has(relative + "/index.html")) return Response.redirect(path + "/");
    const file = path.endsWith("/") ? relative + "index.html" : relative;
    const data = files.get(file);
    if (!data) return new Response("Not found", { status: 404 });
    return new Response(new Uint8Array(data), { headers: { "Content-Type": Bun.file(join(output, file)).type, "Cache-Control": "no-store" } });
  },
});
console.log(`Anteprima su ${server.url}bunsai/`);
