# HTTP route decorators

The decorators in `server/decorators.ts` describe how Bundana exposes a class method over HTTP. `@Route` sets the HTTP method and path. Choose guards, request limits and response fields explicitly for each route.

## Registration and execution

In `index.ts`, `registerClassRoutes(app, User)` registers the routes defined on `User`. An optional third argument adds a path prefix. Registration skips methods without `@Route`. For instance methods, the handler creates one instance of the class and reuses it across requests. Keep session-specific data out of that instance.

Each request goes through these steps in order.

1. Bundana runs global middleware followed by route middleware added with `@Use(...middlewares)`.
2. The handler runs guards one at a time, including `@RequireAuth`, `@RequireRole`, `@RequireOwner` and `@RateLimit`. A custom guard registered with `@Guard(...guards)` must throw an error to block the request.
3. The `@Args` binders prepare method arguments in parallel. Without binders, the method receives the request and the Bun server.
4. The handler calls the method. If the result is already a `Response`, it returns it directly. Otherwise, it applies the configured `@Serialize` decorator, if any, and creates the HTTP response.

You can put `@Route` above or below the other decorators. **The order of guard decorators matters.** They apply from the bottom up, so the guard closest to the method runs first. Within a single `@Guard(a, b)`, guards run in argument order.

Calling a method such as `User.getById(id)` directly runs only the method. Guards and serialization belong to the registered HTTP handler.

## Arguments with `@Args`

| Binder | Value passed to the method |
| --- | --- |
| `Param("id")` | Path parameter `req.params.id` |
| `Query("q")` | First value of `q` in the query string or `null` |
| `Body()` | JSON body, read once per request and shared across binders |
| `BodyField("name")` | Field from the JSON body or `undefined` |
| `Req()` | Bun request |
| `Server()` | Bun server |

Binders extract values. Check types, formats, sizes and permissions before using client data. TypeScript annotations do not validate input at runtime.

## Sessions, roles and ownership

- `@RequireAuth()` requires a session and returns 401 if it is missing. The guard uses `req.session` when available or calls `Session.getFromRequest`.
- `@RequireRole("admin")` requires a session and checks the current user's role. It accepts multiple roles and returns 403 if none match.
- `@RequireOwner("id")` requires a session and compares `req.params.id` with `session.userId`. The guard returns 403 if it cannot resolve the owner or the IDs differ. **Administrators bypass the ownership check by default.** Set `bypassRoles: []` to apply the check to them too.

`@RequireOwner()` uses the `id` parameter. When passing a configuration object, specify the source of the ID. The guard checks `resolve`, `param`, `query` and `bodyField` in order and uses the first option present.

A path parameter in `/users/:id` can identify the user. For a resource such as `/api/assets/:id`, look up the owner on the resource itself. In `entities/Asset.ts`, the metadata route uses `resolve` to read `uploaded_by` from the database and disables the administrator bypass. An ID in the request body or query string alone cannot establish ownership.

## Request limits with `@RateLimit`

Rate limiting is optional. Enable it on each route that needs it by choosing a policy from `RATE_LIMIT_POLICIES` in `server/rateLimit.ts`. Routes using the same policy share counters for each key.

For example, login in `entities/User.ts` uses `@RateLimit("login", "username")`. The guard first checks the IP limit. If the JSON field `username` contains a string that is nonempty after trimming, the guard checks a second limit using the trimmed, lowercase value. Without a second argument, it checks only the IP. Exceeding the limit returns `429 RATE_LIMITED` with `Retry-After`.

Rate limiting also depends on proxy settings and `RATE_LIMIT_SECRET`. See the [security audit](../../SECURITY_AUDIT.md).

## Public fields with `@Serialize`

The serializer receives the method result as `unknown`, the request and the server. Check the shape of the result and return only the fields the client needs. Without a serializer, the handler converts an object directly to JSON, including any hashes or tokens.

**If the method returns a `Response`, the handler forwards it without applying `@Serialize`.** In that case, select the public fields before creating the response.

## Complete example

This example lets administrators read only their own ID and username. Imports are relative to the project root. Register the class in `index.ts` before starting the server, reusing existing imports.

```ts
import app from "./server/app";
import User from "./entities/User";
import {
  Args, Param, RateLimit, RequireOwner, RequireRole,
  Route, Serialize, registerClassRoutes,
} from "./server/decorators";
import { NotFoundError } from "./server/errors";

class AdminProfile {
  @Route("GET", "/api/admin/self/:id")
  @RequireRole("admin")
  @RequireOwner({ param: "id", bypassRoles: [] })
  @RateLimit("adminUsersRead")
  @Serialize((value) => {
    if (!(value instanceof User)) {
      throw new NotFoundError("Utente non trovato");
    }
    return { id: value.id, username: value.username };
  })
  @Args(Param("id"))
  static getSelf(id: string) {
    return User.getById(id);
  }
}

registerClassRoutes(app, AdminProfile);
```

The IP limit runs first, followed by the ownership and role checks. The method calls `User.getById` and the serializer selects two fields for the response.

## Registration without decorators

Use `registerMethodRoutes(app, Klass, bindings, basePath?)` to map routes to existing methods. Specify `method`, `path` and `call` for each binding. Supply any `middlewares`, `guards`, `args` and `serializer` explicitly, even if the method already has decorators. For a class with both static and instance methods, you can set `isStatic`.

## Errors and tests

Both registration functions convert handler exceptions as described in the [HTTP error guide](../../server/ERRORS.md). Middleware runs outside the error conversion block.

Run `bun run test:decorators` to check registration, guards and serialization. For a new protected route, test a missing session, a different user, an administrator and a valid request. Check which fields the client actually receives.
