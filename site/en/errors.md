# HTTP error handling

Handlers created by `registerClassRoutes` and `registerMethodRoutes` pass errors thrown by guards, binders, the method and the serializer to `errorToResponse`. Middleware, including any added with `@Use`, runs outside this block. For handwritten routes, call the function explicitly to use the same response format.

The conversion logic lives in `server/errors.ts`. See the [decorator guide](../../server/DECORATORS.md) for the execution order.

## Application errors

The following classes extend `HttpError`. The table lists their default codes. You can override them with `options.code`.

| Class | HTTP | Code | When to use it |
| --- | --- | --- | --- |
| `BadRequestError` | 400 | `BAD_REQUEST` | Malformed request |
| `NotAuthenticatedError` | 401 | `NOT_AUTHENTICATED` | Missing session or invalid credentials |
| `NotAuthorizedError` | 403 | `NOT_AUTHORIZED` | Insufficient permissions |
| `NotFoundError` | 404 | `NOT_FOUND` | Missing resource |
| `ConflictError` | 409 | `CONFLICT` | Conflicting state or uniqueness violation |
| `ValidationError` | 422 | `VALIDATION_ERROR` | Invalid value |
| `RateLimitError` | 429 | `RATE_LIMITED` | Too many requests |
| `StorageQuotaError` | 507 | `STORAGE_QUOTA_EXCEEDED` | Storage quota exceeded, for example in the image cache |

`errorToResponse` preserves the HTTP status and any headers from `HttpError`. The JSON body contains `error` and `code`, plus `details` when present. When a request exceeds the limit, `enforceRateLimit` throws a `RateLimitError`. The response includes a `Retry-After` header in seconds and a body like this one.

```json
{
  "error": "Troppe richieste, riprova più tardi",
  "code": "RATE_LIMITED",
  "details": { "retryAfterSeconds": 30 }
}
```

## Technical errors and busy databases

- A `SyntaxError` produces `400 BAD_REQUEST` with the message `Invalid JSON body`, even if another operation caused the exception.
- Passing a `SQL.SQLiteError` directly with a code starting with `SQLITE_BUSY` or `SQLITE_LOCKED` produces `503 DATABASE_BUSY` with `Retry-After: 2`.
- Other `SQL.SQLError` instances produce `500 INTERNAL_SERVER_ERROR`. The function replaces the original driver message before logging the error and creating the response.
- Other untyped errors produce `500 INTERNAL_SERVER_ERROR` with a generic client message.

Some handlers translate errors before passing them to `errorToResponse`. For example, the database panel in `server/databaseAdmin.ts` uses `409 DATABASE_BUSY` for some conflicts and timeouts and `503 DATABASE_BUSY` when four operations are already running. Clients should also check the HTTP status and look for a `Retry-After` header.

## What clients and logs can see

**Treat every field of `HttpError` sent to the client as public.** The function returns the message and any `details` even for 5xx errors and with `expose: false`. Use predefined messages and include only necessary fields in the details. Avoid passing through internal exceptions or user input.

```ts
import { ValidationError } from "./errors";

throw new ValidationError("Nome utente non valido", {
  details: { field: "username" },
});
```

The `errorToResponse` logger skips `HttpError` instances with status 429. For other `HttpError` instances, it records the code, status and message. Decorated route handlers add the HTTP method, **full URL including the query string**, route path and method name. Keep tokens and secrets out of URLs and messages. See the [security audit](../../SECURITY_AUDIT.md) for risks in existing routes.

Logs may contain untyped exceptions in full, even when clients see only a generic message. The logger labels these exceptions as 500 before the function maps `SyntaxError` to 400. SQL message replacement applies to `SQL.SQLError` instances passed directly to the function.

## Tests

`bun test server/decorators.test.ts server/rateLimit.test.ts` checks error conversion and rate limiting. `bun run test:sqlite` includes a check that SQLite driver diagnostics stay out of responses and route logs.
