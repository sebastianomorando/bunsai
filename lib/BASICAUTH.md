# Basic Authentication Middleware for Bundana

This optional middleware checks HTTP Basic credentials on [Bundana](./README.md) handlers. Bunsai’s application sessions are managed separately in `entities/Session.ts`.

## Installation

The middleware is included in the `lib/` directory as `BasicAuthMiddleware.ts`.

## Usage

### Global Authentication

Register `app.use()` before the handlers it should protect. Handlers registered earlier keep their original middleware. Native `static()` and `bundle()` routes bypass Bundana middleware, so keep private content out of those routes.

```typescript
import { Bundana } from "./lib/Bundana";
import { basicAuth } from "./lib/BasicAuthMiddleware";

const app = new Bundana();

const username = process.env.AUTH_USERNAME;
const password = process.env.AUTH_PASSWORD;
if (!username || !password) throw new Error("Missing Basic auth configuration");

app.use(basicAuth({ username, password, realm: "My App" }));

app.get("/", (req, server) => new Response("Protected content"));

app.listen();
```

### Route-Specific Authentication

Apply basic auth to specific routes only:

```typescript
import { Bundana } from "./lib/Bundana";
import { basicAuth } from "./lib/BasicAuthMiddleware";

const app = new Bundana();

const username = process.env.AUTH_USERNAME;
const password = process.env.AUTH_PASSWORD;
if (!username || !password) throw new Error("Missing Basic auth configuration");

const authMiddleware = basicAuth({ username, password });

// Public route
app.get("/", (req, server) => new Response("Public content"));

// Protected route
app.get("/admin", (req, server) => {
    return new Response("Admin panel");
}, [authMiddleware]);

app.listen();
```

### Multiple Users

Support multiple username/password combinations:

```typescript
import { Bundana } from "./lib/Bundana";
import { basicAuthMultiple } from "./lib/BasicAuthMiddleware";

const app = new Bundana();

const adminPassword = process.env.ADMIN_PASS;
const userPassword = process.env.USER_PASS;
if (!adminPassword || !userPassword) throw new Error("Missing Basic auth configuration");

app.use(basicAuthMultiple([
    { username: "admin", password: adminPassword },
    { username: "user", password: userPassword }
], "Secure Area"));

app.get("/protected", (req, server) => {
    return new Response("Protected content");
});

app.listen();
```

### Environment Variables

The environment variable names above belong to these examples. Bundana receives credentials as arguments. The examples stop at startup if credentials are missing.

## API Reference

### `basicAuth(options)`

Creates a basic authentication middleware for a single user.

**Parameters:**
- `options.username` (string, required): The valid username
- `options.password` (string, required): The valid password
- `options.realm` (string, optional): The authentication realm (default: "Secure Area")

**Returns:** Middleware function

### `basicAuthMultiple(users, realm?)`

Creates a basic authentication middleware that supports multiple users.

**Parameters:**
- `users` (`Array<{username: string, password: string}>`, required): Array of valid credentials
- `realm` (string, optional): The authentication realm (default: "Secure Area")

**Returns:** Middleware function

## Testing

Run the tests with:

```bash
bun test lib/tests/basicauth.test.ts
```

## Security Considerations

⚠️ **Important Security Notes:**

1. **Use HTTPS**: Basic authentication sends credentials encoded in base64, which is easily decoded. Always use HTTPS in production.

2. **Strong Passwords**: Use strong, randomly generated passwords.

3. **Environment Variables**: Never hardcode credentials in your source code. Use environment variables or a secrets management system.

4. **Rate limiting** is separate from this middleware. Bunsai includes application-level controls in `server/rateLimit.ts`.

5. **Credential parsing** uses the first two fields after splitting the decoded credentials on `:`. Avoid colons in either field. Missing or incorrect credentials normally produce a 401 challenge. Malformed Base64 can cause `atob()` to throw and reach the server error handler.

6. **Access levels** are shared in `basicAuthMultiple()`. All listed users pass the same check. The middleware does not assign roles.

## Example: Complete Application

```typescript
import { Bundana } from "./lib/Bundana";
import { basicAuth } from "./lib/BasicAuthMiddleware";

const app = new Bundana();

// Public routes
app.get("/", (req, server) => {
    return new Response("Welcome! Visit /admin for admin panel.");
});

// Protected admin routes
const username = process.env.ADMIN_USER;
const password = process.env.ADMIN_PASS;
if (!username || !password) throw new Error("Missing admin credentials");

const adminAuth = basicAuth({ username, password, realm: "Admin Panel" });

app.get("/admin", (req, server) => {
    return new Response("Admin Dashboard", {
        headers: { "Content-Type": "text/html" }
    });
}, [adminAuth]);

app.get("/admin/users", (req, server) => {
    return Response.json({ users: ["user1", "user2"] });
}, [adminAuth]);

app.listen();
```
