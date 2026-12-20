# TASKS.md - Future Improvements Backlog

This backlog covers the Bundana library. Items 5 and 6 record existing behavior and design decisions. The remaining feature ideas are proposals for non-breaking additions. Their code blocks are design sketches and may omit validation, limits and error handling. See the [API reference](./README.md) for available methods.

Bunsai already implements some related features in its application code, including sessions in `entities/Session.ts`, rate limits in `server/rateLimit.ts` and asset storage in `server/assetStorage.ts`.

## Priority: HIGH (Should Do Next)

### 1. Add Response Helper Methods

**Goal**: Provide convenient response helpers to reduce boilerplate.

**Proposed implementation**:
```typescript
// Add to Bundana class or as utilities
class ResponseHelpers {
    static json(data: any, status = 200) {
        return Response.json(data, { status });
    }
    
    static text(text: string, status = 200) {
        return new Response(text, { 
            status,
            headers: { "Content-Type": "text/plain" }
        });
    }
    
    static html(html: string, status = 200) {
        return new Response(html, {
            status,
            headers: { "Content-Type": "text/html" }
        });
    }
    
    static redirect(url: string, status = 302) {
        return new Response(null, {
            status,
            headers: { "Location": url }
        });
    }
}
```

**Benefits**:
- Cleaner route handlers
- Less repetitive code
- Better developer experience

**Testing**: Add tests for each helper method

---

### 2. Add Request Context/State Object

**Goal**: Provide a way to pass data between middleware without hacks.

**Proposed implementation**:
```typescript
// Add context to request
interface RequestContext {
    state: Map<string, any>;
}

// Store in WeakMap or extend Request
private contextMap = new WeakMap<Request, RequestContext>();

getContext(req: Request): RequestContext {
    let ctx = this.contextMap.get(req);
    if (!ctx) {
        ctx = { state: new Map() };
        this.contextMap.set(req, ctx);
    }
    return ctx;
}
```

**Usage**:
```typescript
app.use((req, server, next) => {
    const ctx = app.getContext(req);
    ctx.state.set("user", { id: 1 });
    return next();
});

app.get("/profile", (req) => {
    const ctx = app.getContext(req);
    const user = ctx.state.get("user");
    return Response.json(user);
});
```

**Benefits**:
- Cleaner middleware communication
- No global state needed
- Type-safe with proper generics

**Testing**: Test context isolation between requests

---

### 3. Built-in CORS Middleware

**Goal**: Provide a simple CORS middleware for common use cases.

**Proposed implementation**:
```typescript
interface CORSOptions {
    origin?: string | string[];
    methods?: string[];
    allowedHeaders?: string[];
    exposedHeaders?: string[];
    credentials?: boolean;
    maxAge?: number;
}

function cors(options: CORSOptions = {}) {
    return async (req: any, server: any, next: any) => {
        const response = await next();
        
        const origin = options.origin || "*";
        response.headers.set("Access-Control-Allow-Origin", origin);
        
        if (options.methods) {
            response.headers.set(
                "Access-Control-Allow-Methods",
                options.methods.join(", ")
            );
        }
        
        if (options.allowedHeaders) {
            response.headers.set(
                "Access-Control-Allow-Headers",
                options.allowedHeaders.join(", ")
            );
        }
        
        if (options.credentials) {
            response.headers.set("Access-Control-Allow-Credentials", "true");
        }
        
        return response;
    };
}

// Usage
app.use(cors({ origin: "https://example.com" }));
```

**Benefits**:
- Common use case covered
- Reduces boilerplate
- Easy to configure

**Testing**: Test various CORS configurations

---

### 4. Body Parsing Middleware

**Goal**: Automatically parse request bodies based on Content-Type.

**Proposed implementation**:
```typescript
interface BodyParserOptions {
    json?: boolean;
    text?: boolean;
    formData?: boolean;
    maxSize?: number;
}

function bodyParser(options: BodyParserOptions = {}) {
    return async (req: any, server: any, next: any) => {
        const contentType = req.headers.get("content-type") || "";
        
        if (options.json !== false && contentType.includes("application/json")) {
            try {
                req.body = await req.json();
            } catch (e) {
                return new Response("Invalid JSON", { status: 400 });
            }
        }
        
        if (options.text && contentType.includes("text/")) {
            req.body = await req.text();
        }
        
        if (options.formData && contentType.includes("multipart/form-data")) {
            req.body = await req.formData();
        }
        
        return next();
    };
}

// Usage
app.use(bodyParser({ json: true }));

app.post("/api", (req: any) => {
    return Response.json({ received: true });
});
```

**Benefits**:
- Automatic body parsing
- Reduces handler complexity
- Error handling included

**Testing**: Test JSON, text, form-data parsing

---

## Priority: MEDIUM (Nice to Have)

### 5. Route Parameter Parsing

**Status**: ✅ Already supported by Bun natively

Bun already exposes route parameters through `req.params`. Bundana infers the type from a literal route path.

```typescript
app.get("/users/:id/posts/:postId", (req) => {
    const { id, postId } = req.params; // Type-safe!
    return Response.json({
        userId: id,
        postId: postId
    });
});
```

**Features**:
- Type-safe parameter access with string literals
- Automatic percent-decoding
- No additional parsing needed

**No action required**: This is already working as Bundana passes routes directly to Bun.serve()

---

### 6. Cache Control for Static Files

**Decision**: Do not add a Bunsai-specific cache API. `static()` passes Bun's native directory route configuration directly to `Bun.serve()`, which already handles ETag, Last-Modified, conditional requests, and range requests. Applications that require custom `Cache-Control` headers should use explicit file routes or an upstream proxy.

---

### 7. Request Logging Middleware

**Goal**: Provide built-in request logging.

**Proposed implementation**:
```typescript
interface LoggerOptions {
    format?: "tiny" | "combined" | "dev";
    skip?: (req: Request) => boolean;
}

function logger(options: LoggerOptions = {}) {
    return async (req: any, server: any, next: any) => {
        if (options.skip && options.skip(req)) {
            return next();
        }
        
        const start = Date.now();
        const method = req.method;
        
        const response = await next();
        const duration = Date.now() - start;
        
        console.log(`${method} ${response.status} ${duration}ms`);
        
        return response;
    };
}

// Usage
app.use(logger({ format: "dev" }));
```

**Benefits**:
- Built-in logging
- Configurable formats
- Performance tracking

**Testing**: Test logging output and options

---

### 8. Cookie Parsing Utilities

**Goal**: Parse and set cookies easily.

**Proposed implementation**:
```typescript
class CookieManager {
    static parse(cookieHeader: string | null): Map<string, string> {
        const cookies = new Map<string, string>();
        if (!cookieHeader) return cookies;
        
        cookieHeader.split(";").forEach(cookie => {
            const [key, value] = cookie.trim().split("=");
            if (key && value) {
                cookies.set(key, decodeURIComponent(value));
            }
        });
        
        return cookies;
    }
    
    static serialize(name: string, value: string, options: any = {}): string {
        let cookie = `${name}=${encodeURIComponent(value)}`;
        
        if (options.maxAge) {
            cookie += `; Max-Age=${options.maxAge}`;
        }
        if (options.path) {
            cookie += `; Path=${options.path}`;
        }
        if (options.httpOnly) {
            cookie += "; HttpOnly";
        }
        if (options.secure) {
            cookie += "; Secure";
        }
        if (options.sameSite) {
            cookie += `; SameSite=${options.sameSite}`;
        }
        
        return cookie;
    }
}

// Add to request
function cookieParser() {
    return (req: any, server: any, next: any) => {
        req.cookies = CookieManager.parse(req.headers.get("cookie"));
        return next();
    };
}
```

**Benefits**:
- Easy cookie handling
- Configurable cookie attributes
- Standard API

**Testing**: Test parsing and serialization

---

## Priority: LOW (Future Enhancements)

### 9. Rate Limiting Middleware

**Goal**: Built-in rate limiting for API protection.

A library-level version could expose policy options similar to the application’s existing controls. The design would need a trustworthy client identifier and bounded storage.

```typescript
interface RateLimitOptions {
    windowMs: number;
    max: number;
    message?: string;
}
```

**Testing**: Test rate limit enforcement

---

### 10. Session Management

**Goal**: Simple session handling with cookie or memory store.

**Proposed implementation**: Create a session middleware with storage options.

---

### 11. Compression Middleware

**Goal**: Gzip/Brotli compression for responses.

**Proposed implementation**: Use Bun's compression APIs when available.

---

### 12. File Upload Handling

**Goal**: Handle multipart file uploads easily.

**Proposed implementation**: Parse FormData and save files.

---

### 13. Template Engine Integration

**Goal**: Support for template engines (JSX, Handlebars, etc.).

A renderer could use Bundana’s existing `plugin(fn)` registration hook.

---

### 14. GraphQL Support

**Goal**: Easy GraphQL endpoint setup.

**Proposed implementation**: Integration with GraphQL libraries.

---

### 15. API Versioning Helper

**Goal**: Simple API versioning (/v1/, /v2/).

**Proposed implementation**: Prefix helper for routes.

---

## Non-Feature Tasks

### Documentation

- [ ] Add more examples to README
- [ ] Create video tutorials
- [ ] Write blog post about architecture
- [ ] Create comparison table with other frameworks

### Testing

- [ ] Add performance benchmarks
- [ ] Add load testing scenarios
- [ ] Increase code coverage to 100%
- [ ] Add integration tests with real apps

### Tooling

- [ ] Set up CI/CD pipeline
- [ ] Add linting configuration
- [ ] Set up automated releases
- [ ] Create example projects repository

### Community

- [ ] Create Discord/Slack channel
- [ ] Set up GitHub Discussions
- [ ] Create contribution guidelines
- [ ] Build example apps showcasing features

---

## How to Add Tasks

When adding a new task to this backlog:

1. **Choose priority level**: HIGH, MEDIUM, or LOW
2. **Write clear goal**: What problem does this solve?
3. **Sketch implementation**: Show how it would work
4. **List benefits**: Why is this valuable?
5. **Note testing needs**: How to test it?
6. **Check for breaking changes**: Must be non-breaking!

## Task Status Tracking

When working on a task:

1. Move task details to GitHub Issues (or similar)
2. Link the issue in this file
3. Update status: In Progress, Completed, Blocked
4. When completed, update relevant documentation
5. Run full test suite
6. Remove from this file or mark as done

---

**Remember**: Quality over quantity. It's better to have a few well-implemented features than many half-baked ones.
