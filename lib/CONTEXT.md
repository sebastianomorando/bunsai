# CONTEXT.md - Design Context & Decisions

Bundana is Bunsai’s HTTP layer. This guide explains its design decisions and limitations. The [API reference](./README.md) shows how to use it.

## Design Goals

### 1. Bun-Native First

**Goal**: Leverage Bun's capabilities without abstracting them away.

**Rationale**: Bun provides native routing via `Bun.serve({ routes })` and native WebSocket support. Rather than building our own routing engine, we use Bun's built-in features. This keeps the framework lightweight and ensures we benefit from Bun's optimizations.

**Implementation**:
- Routes stored as `{ "/path": { GET: handler } }` - directly compatible with Bun.serve()
- WebSocket handler passed directly to Bun.serve()
- Static directories served via Bun's native directory routes
- Build uses `Bun.build()` natively

### 2. Minimal Overhead

**Goal**: Add as little abstraction as possible while maintaining usability.

**Rationale**: Many frameworks add layers of abstraction that slow down request handling. Bundana should be a thin wrapper that adds middleware composition and error handling without significant overhead.

**Implementation**:
- Middleware composition happens ONCE at route registration, not per-request
- Direct handler invocation - no routing tree traversal
- Zero dependencies (uses only Bun built-ins)
- Type-safe without runtime type checking

### 3. Express-like Ergonomics

**Goal**: Provide a familiar API for developers coming from Express.js.

**Rationale**: Express.js is the de-facto standard for Node.js web frameworks. Developers know the `app.get()`, `app.use()`, and `next()` patterns. By matching this API, we reduce the learning curve.

**Implementation**:
- `get()`, `post()`, `put()`, `patch()` and `delete()` mirror Express. Use `add("OPTIONS", ...)` for OPTIONS requests.
- Middleware signature: `(req, res, next)` → `(req, server, next)`
- Global and per-route middleware support
- Plugin system via `app.plugin()`

## Key Architectural Decisions

### Decision 1: Middleware Composition Strategy

**What We Chose**: Compose middleware at route registration time, not per-request.

**Why**:
- Performance: Avoids rebuilding the middleware chain on every request
- Predictability: Middleware order is set once and doesn't change
- Simplicity: Less code to maintain

A middleware function can branch on request data. Calling `use()` later leaves previously registered routes unchanged.

The implementation in `lib/Bundana.ts` follows this pattern.
```typescript
private compose<Path extends string>(
    handler: Handler<WebSocketData, Path>,
    middlewares: Middleware<WebSocketData, Path>[]
): Handler<WebSocketData, Path> {
    return async (req, server) => {
        let index = -1;
        const dispatch = async (i: number): Promise<Response> => {
            if (i <= index) throw new Error("next() called multiple times");
            index = i;
            const mw = middlewares[i];
            if (mw) return mw(req, server, () => dispatch(i + 1));
            return handler(req, server);
        };
        return await dispatch(0);
    };
}
```

### Decision 2: Global Middleware Precedes Per-Route Middleware

**What We Chose**: Global middleware and per-route middleware are concatenated when the route is registered.

**Why**:
- Security: a route-specific middleware cannot silently bypass global authentication or hardening
- Predictability: execution always follows global middleware, then per-route middleware, then the handler
- Performance: the combined chain is still built only once at route registration

### Decision 3: Error handling in Bun.serve()

`compose()` checks for repeated calls to `next()`. Uncaught exceptions and rejected promises propagate to the server. When `listen()` starts the server, it passes `app.errorHandler` to the `error` option of `Bun.serve()`.

The default handler logs the error and returns `404 Not Found` for `ENOENT` or `500 Internal Server Error` otherwise. Assign a custom handler before `listen()` to control logging and the response. For example, a JSON API can return a generic message without exposing exception details.

```typescript
app.errorHandler = (error) => {
    if (error.code === "ENOENT") {
        return Response.json({ error: "Not Found" }, { status: 404 });
    }
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
};
```

### Decision 4: Updating routes after startup

`add()` and `static()` call `server.reload({ routes: this.routes })` when a server is running. The HTTP method shortcuts delegate to `add()`. Register HTML routes with `bundle()` before `listen()` because `bundle()` only updates the route table.

`plugin(fn)` immediately invokes `fn` with the current app instance. Routes and middleware added by a plugin follow the same registration order and reload rules as direct calls.

### Decision 5: Native Bun Route Parameters

**What We Chose**: Use Bun's native route parameter support via `req.params`.

**Why**:
- Bun.serve() natively supports route patterns like `/users/:id`
- Automatic parameter parsing with type-safe autocomplete
- Bun handles matching and parameter extraction
- Percent-encoded values are automatically decoded

**Implementation**: Route parameters are accessed via `req.params` on BunRequest objects, with TypeScript providing type-safe autocomplete for string literal paths.

### Decision 6: Generic Type Parameter for WebSocket Data

**What We Chose**: `Bundana<WebSocketData>` with generic type.

**Why**:
- Type safety: WebSocket handlers know the shape of `ws.data`
- Flexibility: Different apps need different WebSocket data
- Bun compatibility: Matches `Bun.Server<WebSocketData>`

**Usage**:
```typescript
interface MyWSData { userId: string; }
const app = new Bundana<MyWSData>();
```

### Decision 7: Single Server Instance Per Framework

**What We Chose**: `listen()` can only be called once; throws if called again.

**Why**:
- Clarity: One server per app instance
- Resource management: Prevents accidental multiple server starts
- State consistency: Server reference stored in `this.server`

**Workaround**: Create multiple Bundana instances for multiple servers.

## Implementation Details

### Route Storage Format

For routes registered through `add()`, the route table groups handlers by path and HTTP method.
```typescript
routes = {
    "/path": {
        GET: handler,
        POST: handler
    },
    "/other": {
        GET: handler
    }
}
```

Native directory routes and HTML bundles occupy their path directly in the same table.

### Middleware Execution Order

For a route with per-route middleware:
```
1. Global middleware[0..n]
2. Per-route middleware[0..n]
3. Route handler
```

For a route WITHOUT per-route middleware:
```
1. Global middleware[0]
2. Global middleware[1]
3. ... (all global middleware)
4. Route handler
```

**Note**: Global middleware must be registered before the route because chains are composed at registration time.

### Static File Serving

Uses Bun's native directory routes directly:
```typescript
app.static("/static/*", { dir: "./public" });
```

**Features**: 
- No Bunsai filesystem scan, watcher, or per-file handlers
- Native `index.html`, 404, ETag, Last-Modified, and range request handling
- Directory route configuration is passed through to `Bun.serve()`

### Build Artifacts

`build(path, options)` stores the first output of `Bun.build()` under the original path.
```typescript
artifacts: { [entrypoint: string]: Bun.BuildArtifact } = {};
```

The generated GET route serves that first output as JavaScript. The URL keeps the original filename, so `./src/client.ts` becomes `/client.ts`. The return value contains the full build result.

## Known Limitations

### 1. Single Server Per Instance

**Limitation**: `listen()` can only be called once per Bundana instance.

**Workaround**: Create multiple instances:
```typescript
const app1 = new Bundana();
const app2 = new Bundana();
app1.listen({ port: 3000 });
app2.listen({ port: 4000 });
```

**Rationale**: This is intentional to prevent resource leaks.

### 2. Native routes bypass middleware

`static()` and `bundle()` pass their configuration directly to Bun. Global middleware, including [Basic authentication](./BASICAUTH.md), runs only on handlers registered through `add()` and its shortcuts. Use an explicit authenticated handler for private files.

### 3. No Request Context Object

**Limitation**: No built-in way to pass data between middleware (like Express's `res.locals`).

**Workaround**: Use WeakMap or closure:
```typescript
const contextMap = new WeakMap<Request, { user: string }>();
app.use((req, server, next) => {
    contextMap.set(req, { user: "Alice" });
    return next();
});
```

**Future**: Consider adding context/state object.

### 4. No Built-in Body Parsing

**Limitation**: Must manually call `req.json()`, `req.text()`, etc.

**Workaround**: Create middleware:
```typescript
const jsonParser = async (req, server, next) => {
    if (req.headers.get("content-type")?.includes("application/json")) {
        // Parse and store somewhere
    }
    return next();
};
```

**Future**: Add body parsing middleware to framework or as separate package.

### 5. No Response Helpers

**Limitation**: Must use standard `Response` API or `Response.json()`.

**Workaround**: Create helper functions:
```typescript
const json = (data: unknown, status = 200) =>
    Response.json(data, { status });

app.get("/api", () => json({ ok: true }));
```

**Future**: Could add response helpers to framework.

### 6. Static Directory Cache Headers

Directory routes provide Bun's native ETag and Last-Modified handling. Bunsai does not add its own `Cache-Control` policy.

For a specific file, set headers on its explicit GET route.
```typescript
app.get("/file.css", () => {
    return new Response(Bun.file("file.css"), {
        headers: { "Cache-Control": "max-age=3600" }
    });
});
```

**Decision**: Keep `static()` as a direct directory-route pass-through. Use an explicit file route or an upstream proxy when custom response headers are required.

## Performance Characteristics

Bun handles route matching, directory serving and WebSocket pub/sub. Bundana assembles each middleware chain at registration time. Each request still runs the middleware in that chain. The app keeps the first artifact from each `build()` call by entrypoint, and its GET handler reads the script text on each request.

## Future Considerations

The ideas below concern the Bundana library. Bunsai already implements some of these features at the application level, including sessions in `entities/Session.ts`. See the [Bundana backlog](./TASKS.md) for the status of each proposal.

### Potential Additions (Non-Breaking)

1. **Request Context Object**: `req.context` or similar
2. **Response Helpers**: `res.json()`, `res.status()`, etc.
3. **Body Parsing Middleware**: Built-in JSON/form parsers
4. **CORS Middleware**: Built-in CORS handling
5. **Compression**: Gzip/Brotli support
6. **Cookie Parsing**: Built-in cookie utilities
7. **Session Management**: Simple session middleware

### Breaking Changes to Avoid

1. **Changing middleware signature**: Would break all existing middleware
2. **Changing handler return type**: Response is standard Web API
3. **Changing route registration methods**: API compatibility is key
4. **Removing properties**: `routes`, `port`, `server`, etc. may be used by users

### Architecture Evolution

As the framework grows, consider:

1. **Modular Architecture**: Split into separate packages (core, middleware, utils)
2. **Plugin API Formalization**: Define clear plugin interfaces
3. **Performance Benchmarks**: Track performance over time
4. **Compatibility Layer**: Support other runtimes (Deno, Node.js)?

## Comparison to Other Frameworks

### vs Express.js

**Similarities**:
- Method routing: `get()`, `post()`, etc.
- Middleware with `next()`
- Error handling

**Differences**:
- Bundana uses Bun's native routing
- Route parameters via Bun's native `req.params` (type-safe)
- No response helpers (yet)
- WebSocket support built-in

### vs Hono

**Similarities**:
- Lightweight API
- Middleware support
- Modern TypeScript

**Differences**:
- Hono is runtime-agnostic, Bundana is Bun-specific
- Hono has more features (context, helpers, validators)
- Bundana is simpler and more minimal

### vs Elysia

**Similarities**:
- Built for Bun
- TypeScript-first
- Performance-focused

**Differences**:
- Elysia has schema validation and type inference
- Bundana is more minimal
- Elysia has more built-in features

## Philosophy

### What Bundana IS

- A thin wrapper around Bun.serve()
- A middleware composition system
- An Express-like API for Bun
- A foundation for building web apps

### What Bundana IS NOT

- A full-featured framework like Express
- A validation library
- An ORM or database layer
- A view engine or template system

**Core Principle**: Do one thing well - provide a great routing and middleware system for Bun.
