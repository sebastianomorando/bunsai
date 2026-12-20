# Bundana 🧣

Bundana is Bunsai’s lightweight HTTP layer. It combines Bun’s native routing with Express-style middleware.

## Features

- 🚀 **Bun-native**: Built on top of `Bun.serve()` with native route support
- 🛤️ **Express-like API**: Familiar `get()`, `post()`, `put()`, `patch()`, `delete()` methods
- 🔌 **Middleware support**: Global and per-route middleware with `next()` composition
- 📦 **Static file serving**: Pass native directory routes to `Bun.serve()`
- ⚡ **Built-in bundler**: Bundle and serve JavaScript/TypeScript with `build()`
- 🔌 **WebSocket support**: First-class WebSocket handler integration
- 🔥 **Hot reload**: Add routes dynamically after server start
- 🧩 **Plugin system**: Extend framework functionality with plugins
- 🎯 **TypeScript**: Route parameters inferred from literal paths and generics for WebSocket data

## Installation

Bunsai includes Bundana in `lib/Bundana.ts`. Use Bun 1.5.0 or later and import it directly from the repository. The examples below assume a file at the project root.

## Quick Start

```typescript
import { Bundana } from "./lib/Bundana";

const app = new Bundana();

app.get("/", () => {
    return new Response("Hello, World!");
});

app.listen();
```

## Usage Examples

### Basic Routing

```typescript
import { Bundana } from "./lib/Bundana";

const app = new Bundana();

// GET route
app.get("/hello", () => {
    return new Response("Hello!");
});

// POST route
app.post("/users", () => {
    return Response.json({ created: true }, { status: 201 });
});

// PATCH route
app.patch("/users/:id", async (req) => {
    // Bun.BunRequest<"/users/:id">: req.params.id is inferred as string
    const id = req.params.id;
    return Response.json({ updated: true, id });
});

// DELETE route
app.delete("/users/:id", () => {
    return new Response(null, { status: 204 });
});

app.listen();
```

### JSON Responses

```typescript
app.get("/api/data", () => {
    return Response.json({
        message: "Success",
        data: [1, 2, 3],
        timestamp: Date.now()
    });
});
```

### Query Parameters

```typescript
app.get("/search", (req) => {
    const url = new URL(req.url);
    const query = url.searchParams.get("q");
    return Response.json({ query, results: [] });
});
```

### Global Middleware

```typescript
const app = new Bundana();

// Logging middleware
app.use(async (req, server, next) => {
    console.log(req.method);
    const start = Date.now();
    const response = await next();
    console.log(`Completed in ${Date.now() - start}ms`);
    return response;
});

app.get("/", () => new Response("Hello"));
app.listen();
```

### Per-Route Middleware

```typescript
import type { Middleware } from "./lib/Bundana";

const noStore: Middleware<unknown> = async (req, server, next) => {
    const response = await next();
    response.headers.set("Cache-Control", "no-store");
    return response;
};

app.get("/status", () => Response.json({ status: "ok" }), [noStore]);
```

Each route registered with `add()` or an HTTP method shortcut gets a copy of the global middleware registered so far, followed by its per-route middleware. Native `static()` and `bundle()` routes bypass both.

### Basic Authentication Middleware

Bundana includes a built-in basic authentication middleware:

```typescript
import { Bundana } from "./lib/Bundana";
import { basicAuth } from "./lib/BasicAuthMiddleware";

const app = new Bundana();

const username = process.env.AUTH_USERNAME;
const password = process.env.AUTH_PASSWORD;
if (!username || !password) throw new Error("Missing Basic auth configuration");

app.get("/admin", () => new Response("Admin panel"), [
    basicAuth({ username, password })
]);

app.listen();
```

See [BASICAUTH.md](./BASICAUTH.md) for detailed documentation.

### Handling errors in a JSON API

`listen()` passes `app.errorHandler` to `Bun.serve()` for uncaught errors in handlers and middleware. The default logs the error and returns 404 for `ENOENT` or 500 otherwise. Override it before startup to control the response and keep exception details private.

```typescript
const app = new Bundana();

app.errorHandler = (error) => {
    if (error.code === "ENOENT") {
        return Response.json({ error: "Not Found" }, { status: 404 });
    }
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
};

app.get("/error", () => {
    throw new Error("Something went wrong!");
});

app.listen();
```

### Static File Serving

Mount only public directories with `static()`. Use an explicit authenticated GET handler for protected downloads.

```typescript
const app = new Bundana();

// Bun directory routes use a wildcard path and a native route config
app.static("/static/*", { dir: "./public" });

// Disable Bun's per-path stat cache when desired
app.static("/assets/*", { dir: "./assets", statCache: false });

app.listen();
```

### HTML Bundles & Single Page Applications

```typescript
import dashboard from "./dashboard.html";
import spa from "./spa.html";

const app = new Bundana();

app.bundle("/", dashboard);
app.bundle("/spa/*", spa);
app.listen();
```

Register HTML bundles before `listen()`. Bun serves the imported HTML and its bundled scripts and styles. A wildcard route can serve the same HTML for client-side routes handled by `preact-iso`.

### Building and Serving JavaScript

```typescript
const app = new Bundana();

// Given a file at ./client/app.ts, serve JavaScript at /app.ts
await app.build("./client/app.ts");
app.listen();
```

### WebSocket Support

This example configures the socket callbacks. A separate HTTP route must call `server.upgrade()` and supply the connection data. See `server/communicationRealtime.ts` for Bunsai’s `/api/realtime` route, which checks the origin, session and rate limit before upgrading.

```typescript
interface WebSocketData {
    userId: string;
    room: string;
}

const app = new Bundana<WebSocketData>();

app.setWebSocket({
    open(ws) {
        console.log("Client connected");
        ws.subscribe(ws.data.room);
    },
    message(ws, message) {
        if (message === "ping") ws.send("pong");
    },
    close(ws) {
        console.log("Client disconnected");
        ws.unsubscribe(ws.data.room);
    }
});

app.listen();
```

### Plugin System

`plugin(fn)` immediately calls the function with the current app. Register a plugin that installs middleware before the routes it should cover.

```typescript
// Define a plugin
const healthPlugin = (app: Bundana<unknown>) => {
    // Add utility methods or routes
    app.get("/health", () => Response.json({ status: "ok" }));
};

// Use the plugin
const app = new Bundana();
app.plugin(healthPlugin);
app.listen();
```

### Custom Port Configuration

The constructor reads `PORT` and falls back to 3000. Pass a port to `listen()` to override it. Use `port: 0` for an ephemeral test port and read the actual value from `server.port`. Call `listen()` once per instance.

```typescript
const app = new Bundana();
app.get("/", () => new Response("Hello"));
const server = app.listen({ port: 8080 });
console.log(`Running on port ${server.port}`);
```

## API Reference

### Constructor

```typescript
const app = new Bundana<WebSocketData>();
```

Creates a new instance of Bundana. The generic type parameter specifies the shape of WebSocket connection data.

### HTTP Methods

#### `get(path, handler, middlewares?)`

Register a GET route.

```typescript
app.get("/path", (req, server) => new Response("OK"));
```

#### `post(path, handler, middlewares?)`

Register a POST route.

```typescript
app.post("/path", (req, server) => new Response("Created"));
```

#### `put(path, handler, middlewares?)`

Register a PUT route.

#### `patch(path, handler, middlewares?)`

Register a PATCH route.

#### `delete(path, handler, middlewares?)`

Register a DELETE route.

#### `add(method, path, handler, middlewares?)`

Register a route for a supported method (`GET`, `POST`, `PUT`, `PATCH`, `DELETE` or `OPTIONS`).

```typescript
app.add("OPTIONS", "/path", () => new Response(null, { status: 204 }));
```

### Middleware

#### `use(middleware)`

Add global middleware for subsequent handler routes.

```typescript
app.use((req, server, next) => {
    console.log(req.method);
    return next();
});
```

**Middleware signature:**
```typescript
type Middleware<T, Path extends string = string> = (
    req: Bun.BunRequest<Path>,
    server: Bun.Server<T>,
    next: () => Promise<Response>
) => Response | Promise<Response>;
```

### Static Files & Bundling

#### `static(path, route)`

Register a [native Bun directory route](https://bun.com/docs/runtime/http/routing#directory-routes). Bunsai passes the route configuration directly to `Bun.serve()` without scanning or watching the directory itself.

**Parameters:**
- `path`: The Bun route path. It must end in `/*` (for example, `/static/*`).
- `route`: The native directory route configuration: `{ dir: string, statCache?: boolean }`.

```typescript
// Serve all files from public directory at /static path
app.static("/static/*", { dir: "./public" });

// Serve public at the URL root and disable the stat cache
app.static("/*", { dir: "./public", statCache: false });
```

#### `build(entrypoint, options?)`

Build an entrypoint and serve its first output as JavaScript. The generated GET route uses the original filename, including its extension. When supplying `Bun.BuildConfig`, include `entrypoints`.

```typescript
await app.build("./src/client.ts", {
    entrypoints: ["./src/client.ts"],
    minify: true,
    target: "browser"
});
```

#### `bundle(path, entryPoint)`

Serve HTML files with automatic bundling by importing them and passing to routes.

```typescript
import dashboard from "./dashboard.html";
import spa from "./spa.html";

// Serve at specific path
app.bundle("/dashboard", dashboard);

// Serve SPA with wildcard for client-side routing
app.bundle("/app/*", spa);
```

**Example HTML file** (`spa.html`):
```html
<!DOCTYPE html>
<html>
  <head>
    <link rel="stylesheet" href="./styles.css" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="./app.tsx"></script>
  </body>
</html>
```

### WebSocket

#### `setWebSocket(handler)`

Set the WebSocket handler before `listen()`. The application handles the HTTP upgrade separately.

```typescript
app.setWebSocket({
    open: (ws) => { },
    message: (ws, message) => { },
    close: (ws) => { }
});
```

#### `send(room, message)`

Publish a JSON-encoded message to the room’s subscribers on the running server.

```typescript
app.send("chat-room", { type: "notification", text: "Hello!" });
```

### Server Control

#### `listen(options?)`

Start the server. Returns the Bun.Server instance.

```typescript
const server = app.listen({ port: 3000 });
console.log(`Server running on port ${server.port}`);
```

The options type is `Omit<Bun.Serve.HostnamePortServeOptions<WebSocketData>, "error">`. Bundana supplies the route table and error hook and uses the WebSocket handler from `setWebSocket()` when configured.

#### `plugin(fn)`

Register a plugin function that receives the framework instance.

```typescript
app.plugin((framework) => {
    framework.get("/plugin-route", () => new Response("OK"));
});
```

### Error Handling

#### `errorHandler`

Override the server error hook before calling `listen()`.

```typescript
app.errorHandler = () => {
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
};
```

### Properties

- `routes`: The routes object passed to `Bun.serve()`
- `port`: The port number (from `PORT` env var or 3000)
- `server`: The Bun.Server instance (null until `listen()` is called)
- `middlewares`: Array of global middlewares
- `artifacts`: Object keyed by entrypoint with the first artifact from each build
- `websocket`: The WebSocket handler

## Handler Signature

All route handlers receive:

```typescript
type Handler<T, Path extends string = string> = (
    req: Bun.BunRequest<Path>,
    server: Bun.Server<T>
) => Response | Promise<Response>;
```

- `req`: Bun's native request object (extends standard Request)
- `server`: The Bun.Server instance

## Bun Route Parameters

Bundana uses Bun's native routing which supports dynamic route parameters:

```typescript
import type { BunRequest } from "bun";

// TypeScript provides autocomplete for params when using string literals
app.get("/users/:id", (req: BunRequest<"/users/:id">) => {
    const { id } = req.params; // Type-safe access
    return Response.json({ userId: id });
});

// Multiple parameters
app.get("/users/:userId/posts/:postId", (req) => {
    const { userId, postId } = req.params;
    return Response.json({ userId, postId });
});
```

**Features**:
- Automatic parameter extraction via `req.params`
- Type-safe autocomplete with string literal paths
- Percent-encoded values automatically decoded
- Unicode characters supported

## Testing

Run the Bundana and Basic authentication suites from the repository root.

```bash
bun test lib/tests
```

The main Bundana suite uses ephemeral ports for its HTTP tests. The Basic authentication suite currently uses ports 3456 through 3460.

## Performance Notes

- Bundana is a thin wrapper around `Bun.serve()` with minimal overhead
- Middleware composition happens once at route registration, not per-request
- Static file serving uses Bun's native directory routes
- WebSocket support leverages Bun's native pub/sub system

## Limitations

- Server can only be started once per instance (call `listen()` only once)

## License

MIT

## Contributing

Contributions welcome! Please ensure:
- All tests pass: `bun test`
- TypeScript types are maintained
- Documentation is updated
- No breaking changes to public API (or provide migration path)

---

Built with ❤️ for Bun
