# Security audit

Audit date — August 21, 2026.

This document summarizes the static review of the repository and the changes made since then. A penetration test of a running deployment must also account for the configuration of Caddy, PostgreSQL, SMTP and the operating system.

## Completed work

### Static site on GitHub Pages

- The site builds separately from the application. It contains the home pages, documentation, browser bundle, `.nojekyll` and an explicit set of public assets. The bundle excludes environment variables. The site needs no credentials, session cookies or API calls. The content security policy allows same-origin scripts, styles, fonts and images and blocks connections and form submissions.
- The build reads the Markdown files listed in the catalog and rejects symbolic links to files and source directories. It disables raw HTML, removes embedded images and restricts links to published guides, the license, page anchors, HTTPS and local examples on 127.0.0.1. Tests cover unsafe URLs, missing links and attempts to include private files.
- The preview server listens on loopback and uses a map of generated files to resolve paths. Visitors can copy the static setup commands. The site never executes them.
- `bun run site:publish` pushes to `origin/gh-pages` from a temporary Git repository without forcing the push. It rejects symbolic links and unexpected files. Tests use local remotes and check isolation of the working tree, rejection of unrelated branches, protection of custom pages and preservation of history.
- All site content, including the selected Markdown files and translations, becomes public even if the changes have yet to be committed. Check the remote and review the content for secrets before publishing. Use a separate origin for the backend and application cookies.

### Optional SQLite support (December 19, 2026)

- `bun run dev:sqlite` listens only on `127.0.0.1:3031`, uses local files, ignores proxy headers and disables SMTP. The command refuses to run with `NODE_ENV=production`. The first local visitor can create the administrator account. For deployment, use `bun run start`, HTTPS, an exact `APP_URL` and a private `RATE_LIMIT_SECRET` of at least 32 characters.
- Server configuration determines the database path. HTTP requests cannot select the file or submit SQL. On POSIX systems, the process creates the file with permissions `0600` and new directories with `0700`. Existing permissions remain unchanged. The file contains sessions, accounts and private messages. Use operating system permissions to protect the directory, the auxiliary `-wal` and `-shm` files and backups. Keep the database outside public directories, uploads and the cache. Use SQLite’s backup facility for live backups because copying the main file alone may omit recent transactions.
- Queries use Bun SQL parameters. The runner executes only migrations in the repository and records each file in the same transaction as its changes. Route responses and logs exclude database driver messages. The admin panel checks the session and role, validates identifiers against the `main` catalog and hides secrets, private communications, views and internal or virtual tables. Tables added by the application are read-only in the panel.
- The connection enforces foreign key constraints and stores dates in UTC. A local queue prevents one request from joining another request’s transaction. SQLite acquires the write lock with `BEGIN IMMEDIATE` before checking setup, roles and invitations. Revision numbers on users, assets and groups detect concurrent writes. Origin, ownership and conversation membership checks remain in effect, as do the limits shared through the database.
- Use persistent local storage and a single instance. SQLite serializes writes and waits up to two seconds for a lock. Complex synchronous queries can occupy the process for longer. Plan disk capacity, monitor the WAL and cache, and schedule maintenance. Prefer PostgreSQL for multiple replicas or many concurrent writers.
- `bun run test:sqlite` covers repeated migrations, rollbacks, file permissions, concurrency, authentication, token consumption, session revocation, limits, maintenance, the asset and admin panel APIs, and isolation of communications. The tests simulate email delivery in memory. The PostgreSQL suite was verified with temporary clusters, a local Mailpit instance and a simulated S3 service. `bun audit` reported no vulnerabilities.

### Adoption of Bun 1.5

- The minimum version, declared package manager, `@types/bun` and Docker Compose image all target Bun 1.5.0.
- With [Bun 1.5](https://bun.sh/blog/bun-v1.5), the server defaults to production mode. Deployments must still set `NODE_ENV=production` to enable application checks for secrets, origins and HTTPS.
- Profile updates reject non-string passwords with HTTP 422 before writing to the database. Asynchronous assertions for cache path validation and maintenance error propagation use `await`.
- For images served inline, the MIME type comes from the format detected by `Bun.Image`. For other files, the type declared in the multipart request is client-supplied metadata. If it is missing, malformed or longer than 255 characters, the application uses `application/octet-stream`. These files are still served as attachments with `nosniff`.
- Routes use `Bun.Serve.Routes` and `Bun.Serve.DirectoryRouteOptions` directly. Literal paths pass typed parameters to handlers.
- Transformations use the public `Bun.Image` type without accessing it through `any`. They retain `maxPixels`, dimension limits and option validation.
- The default test suite runs in isolated parallel processes. Serial mode remains available for debugging.
- Explicit scripts expose `bun audit`, `bun dedupe --check` and the license summary. The project does not run `bun audit fix` automatically because it modifies dependencies and the lockfile.

### Authentication record maintenance

- `bun run maintenance` deletes expired sessions and password reset requests and clears expired activation tokens.
- All queries have a fixed structure and a parameterized cutoff. Logs contain no tokens, user IDs or secrets.
- The operations are idempotent and use the same timestamp throughout each run, so an interrupted job can run again.
- Indexes on session, password reset and activation token expiration times prevent full table scans during periodic cleanup.
- The CLI restricts the schedule’s length and allowed characters. The `Bun.cron` parser also validates it.
- The job does not start automatically with the server. `maintenance:install` registers a single operating system schedule entry with a fixed name for the current user, avoiding a separate in-process job for each application replica.

### Centralized rate limiting

- Login, registration, email confirmation, password reset requests and reset token consumption use atomic fixed windows shared through PostgreSQL.
- Each operation has limits by both client address and normalized identifier. Attempts involving nonexistent users or tokens also count toward the limit, preventing differences that could enable enumeration.
- The table stores no IP addresses, email addresses, usernames or tokens. Each key is a scope-specific HMAC-SHA-256 digest. `RATE_LIMIT_SECRET` is required in production and shared across replicas.
- Requests over the limit receive `429`, the code `RATE_LIMITED`, the remaining wait time and the standard `Retry-After` header. The application skips individual error log entries for these responses to prevent log flooding.
- The application trusts `X-Forwarded-For` only if it contains a single valid IP address and the TCP peer exactly matches an entry in `TRUSTED_PROXY_IPS`. The list includes loopback for Caddy on the same host. A direct client or an unnormalized proxy chain cannot switch rate limit buckets by forging the header.
- The maintenance job removes expired records using an index on `expires_at`.

### Image cache quotas and eviction

- Only cache misses count toward the transformation rate limit. Identical cached variants require no additional CPU work.
- Concurrent requests to generate the same variant share the work. Each process limits the total number of simultaneous `Bun.Image` pipelines.
- The cache uses `mtime` for least recently used (LRU) eviction. Defaults are a total quota of 512 MiB, a maximum of 10,000 files and up to 20 variants per asset. The limits are configurable and validated against finite bounds to protect both disk space and inodes.
- The application writes each new variant to a temporary file and renames it atomically, preventing responses from serving partial content.
- Maintenance also deletes temporary files left by interrupted processes, but only after an hour to avoid interfering with active transformations.
- A grace period protects recently used files from eviction during requests. If the cache cannot free enough space, the application removes the new variant and returns `507 STORAGE_QUOTA_EXCEEDED`.
- The application validates asset IDs and cache names before building paths or glob patterns. Regression tests cover path traversal.
- The maintenance job periodically runs eviction without a grace period and reports only counts and bytes removed.

### Email dependencies

- On December 14, 2026, `nodemailer` was upgraded from `9.0.5` to `10.6.7`. The project now uses the TypeScript declarations bundled with the package in place of `@types/nodemailer`.
- Advisory `GHSA-p6gq-j5cr-w38f`, addressed in version `9.0.1`, no longer applies.
- After the upgrade, `bun audit` found no vulnerabilities in the 31 packages checked. All 14 previous findings cleared, including two high-severity issues involving CPU consumption during email address parsing ([GHSA-2x7j-588g-ccc2](https://github.com/advisories/GHSA-2x7j-588g-ccc2) and [GHSA-v53p-9fqp-m79j](https://github.com/advisories/GHSA-v53p-9fqp-m79j)).

### Global middleware

Previously, specifying middleware for a route replaced the entire global chain. Decorated routes also always passed an array, even when empty, so they could silently bypass global authentication or security hardening middleware.

Bundana now composes the chain in this order.

1. Global middleware registered before the route
2. Route-specific middleware
3. The handler

A regression test also covers routes registered through decorators.

### Asset isolation

- `GET /api/assets` filters by `uploaded_by` using the session user.
- `GET /api/assets/:id` checks that the user owns the asset. Administrators cannot bypass this check.
- The `/assets/:id` URLs remain public by design. The change applies to authenticated listings and metadata.

### Session cookies behind Caddy

Caddy uses HTTPS between the browser and the reverse proxy. This does not automatically add the `Secure` attribute to the cookie created by the application.

The session cookie now receives `Secure` if any of the following conditions hold.

- `APP_URL` uses `https://`
- `NODE_ENV=production`
- `SESSION_COOKIE_SECURE=true` is explicitly configured

For deployments behind Caddy, `APP_URL` must specify the public HTTPS origin, even when Caddy communicates with Bun over HTTP on the internal network.

### Email address confirmation

- Registration creates inactive users and sends a confirmation link valid for 24 hours.
- The random token contains 256 bits. The database stores only its SHA-256 hash.
- The token goes in the URL fragment, so the browser omits it from the initial page request.
- `POST /api/email-confirmation` consumes the token and activates the account.
- Login rejects inactive accounts.
- Changing an email address also requires a new confirmation and revokes sessions and the API token.
- Migration `0003_email_confirmation.sql` adds a token expiration time and a unique index on the token.

### User administration

- The new `@RequireRole("admin")` guard is available.
- The dashboard lets administrators activate or deactivate users.
- Administrators cannot deactivate their own account from the current session.
- Deactivation revokes all of the user’s sessions and their API token.
- The command `bun run cli/user.ts activate <username|email>` allows activation from the CLI.

### Password changes

Every call to the password update method now revokes all sessions and the API token. This applies to both profile changes and CLI resets. Email resets already followed the same policy.

## Open findings

The audit identified the following issues outside the scope of the changes requested in this iteration.

### High priority

- The seed script uses well-known demo credentials. Never run it in an exposed environment.

### Medium priority

- CSRF protection relies mainly on `SameSite=Lax`. There are no checks for `Origin` or `Sec-Fetch-Site` yet, and no dedicated CSRF token or header.
- The `GET /api/users/by-token` endpoint receives the API token in the query string, which can end up in logs.
- Uploads check the actual file size only after `formData()` finishes parsing the request.
- SMTP uses STARTTLS when available, but `requireTLS: true` is still unset.
- The Basic Auth middleware uses ordinary string comparisons and rejects passwords containing `:`.

### Deployment considerations

- The scheduled job is unique per operating system user. Installations running under different users can still create multiple jobs. Idempotent queries make this safe, but deployments should designate a single scheduler.
- The process started by the task scheduler must receive `DATABASE_URL` from its environment. Putting it in the schedule or process arguments would expose the secret.
- Each process serializes file system quota checks. When replicas share a network cache, two eviction operations can temporarily see the same state. Atomic writes and maintenance correct any excess. To enforce a strict global quota, give each replica a separate cache or assign all transformations to one process.
- If Caddy itself sits behind a proxy or CDN, configure `trusted_proxies` and `trusted_proxies_strict` in Caddy and override the upstream header with `header_up X-Forwarded-For {client_ip}`. Bunsai must trust only the address Caddy uses to reach the application. Otherwise, Bunsai ignores a multi-hop chain and all those requests share the Caddy peer’s rate limit bucket.

## Automated checks

### First administrator setup (October 5, 2026)

- The Preact frontend checks setup status through a centralized API helper and signals. If setup is open, `preact-iso` routes visitors to the `/setup` form for email, username and password. Network errors offer a retry option. Registration and login are unavailable until the status check completes. Messages and forms support English and Italian.
- Migration `0007_initial_setup.sql` stores a single setup state record and initializes its completion status based on existing administrators, including inactive ones. A trigger permanently closes setup when an administrator is added or assigned the role through the seed script, CLI or other authorized paths. Deleting, deactivating or demoting the last administrator does not reopen the public endpoint. A missing check fails closed.
- Creation runs in a PostgreSQL transaction that locks the single state record with `FOR UPDATE` and checks for the administrator role again. The user INSERT and setup completion are atomic, even across replicas. A username or email conflict rolls back the transaction without promoting an existing account. The server sets the role and activation status independently of the payload.
- Usernames and email addresses have length limits and exclude control characters. The initial password must contain 12–128 characters. Bun hashes the password and only the hash is stored. JSON is limited to 8 KiB even if `Content-Length` is absent or inaccurate. Queries are parameterized. Responses and serialized data exclude the new administrator’s password, hash, email and identifiers. The account chosen during setup is active immediately, so no activation link is sent. It then uses the existing login and cookies.
- The POST endpoint requires `application/json` and an `Origin` matching `APP_URL`. It rejects `Sec-Fetch-Site: cross-site`. If `APP_URL` is missing, the trusted origin defaults to localhost on the application port. Ignoring the request hostname prevents DNS rebinding. In development, when the configured origin is local, the only accepted aliases are `localhost`, `127.0.0.1` and `[::1]` with the same scheme and port. The check rejects hostnames derived from `Host` or proxy headers, LAN addresses, different ports, missing or null origins and URLs with credentials or paths. Production requires HTTPS and an exact origin match. Docker Compose honors an explicitly configured `APP_URL`. Regression tests cover local aliases, remote origins, protocol and port, cross-site requests and production. Origin and rate limit checks run before parsing and hashing.
- PostgreSQL enforces a shared, configurable rate limit per IP address of 5 attempts every 15 minutes. Each process handles at most two passwords concurrently. Additional requests receive a safe error. Hashing runs without holding the lock. Conflicts and errors exclude credentials. Both status and creation responses use `Cache-Control: no-store`.
- As with any public installer, the first visitor can claim a new installation that has no administrator. CSRF protection and rate limits cannot authenticate that visitor. Complete setup on localhost or with restricted network access before exposing the installation publicly. If administrator access is lost after setup, recovery requires authorized database access. Keep the wizard closed. Other public APIs retain their existing behavior.
- Automated regression tests cover validation, body size limits, origin and HTTPS, initial state, collisions, rollback, rate limits, simultaneous requests, hashing and login, and permanent closure by the trigger. Tests in a real browser covered redirection from `/register` to `/setup`, Italian localization, minimum password length, account creation, redirection to login, wizard closure and administrator login. Dependencies and the lockfile were unchanged.
- Type checking and `git diff --check` passed, as did 103 standard tests and 6 setup tests against a real PostgreSQL instance. The standard suite still excludes external integration tests. Migrations ran only against temporary databases. The application database and existing data were untouched.

### Docker Compose for local development (October 5, 2026)

- All published ports bind to `127.0.0.1`. Containers can reach the database, SMTP and storage over the Compose network. No Docker sockets are mounted and host networking is disabled.
- The host source code is mounted read-only. Dedicated volumes hold dependencies, assets, the database, email and S3 objects. Containers run without privileged mode and use `no-new-privileges`.
- Bun ignores proxy headers (`TRUSTED_PROXY_IPS` is empty) because this stack has no reverse proxy. Application authentication, authorization and isolation remain unchanged. Seeding accounts with known passwords is optional.
- Memory usage and log rotation are limited. Mailpit retains at most 500 messages and accepts messages up to 10 MiB. PostgreSQL and MinIO volumes and original assets have no disk quota. Developers must monitor usage and use only test data.
- The default credentials are public and intended only for development. SMTP and the Mailpit interface require no authentication. Local users can see captured email, confirmation tokens and reset links. Local HTTP leaves traffic unprotected and the application cookie omits `Secure` for an HTTP origin.
- `.env` stays out of version control. Anyone with Docker access can read container secrets, so avoid production credentials. The bind mount includes the repository. Processes in the Bun container can read its files but cannot modify them on the host.
- The test bucket has no public policies. The local S3 credentials grant MinIO root access and are unsuitable as a production authorization model. Configuration fixes the S3 endpoints independently of HTTP input.
- [MinIO Community is archived and no longer maintained](https://github.com/minio/minio). The previous image was inaccessible from the registry. Compose now builds MinIO from the [official `RELEASE.2025-10-15T17-29-55Z` release](https://github.com/minio/minio/releases/tag/RELEASE.2025-10-15T17-29-55Z), which fixes the session policy bypass, and `mc` from a pinned release. The Go checksum database verifies the modules. The build context contains only the Dockerfile. MinIO runs as a non-root user. Other vulnerabilities may exist and future updates are not guaranteed. Use it only with test data and loopback ports.
- Migrations and dependency installation must finish successfully before startup. Do not scale the Bun service. The existing migration runner cannot serialize concurrent attempts to apply new migrations. Changing PostgreSQL credentials does not automatically update an initialized volume.
- All 4 regression tests in `docker-compose.test.ts` passed. They cover loopback binding, memory and log limits, absence of privileged containers and Docker sockets, read-only code, untrusted proxies, email limits and a MinIO build without secrets that runs as a non-root user. Static validation with `docker compose --env-file .env.example config --quiet` and `git diff --check` passed. After offline installation of the dependencies already in the lockfile, `bun run typecheck` ran successfully. Docker was accessible outside the sandbox. A separate project with temporary data verified the MinIO build and startup of the entire Compose stack. Bun installed dependencies from the lockfile on a read-only mount, applied migrations and served the home page (HTTP 200). Registration generated an email that Mailpit captured.

### Local and S3 asset management (October 5, 2026)

- Uploads, reads and deletions use an adapter with Bun’s native S3 client. Migration `0006_asset_storage.sql` keeps existing rows on the local backend and restricts `storage_backend` to `local` or `s3`. Keys must be UUIDs. User-supplied paths, URLs, buckets and prefixes cannot change the file system path or S3 destination.
- Endpoints come exclusively from the service environment. Validation rejects URL credentials, queries, fragments and protocols other than HTTP and HTTPS. Production requires HTTPS. DNS, operator-configured HTTP proxies and network permissions remain deployment responsibilities. API requests cannot supply endpoints.
- Public serialization excludes the backend, storage key, credentials and endpoints. Safe messages replace storage errors without retaining `cause`. Responses and logs exclude XML, signed URLs and provider errors. Temporary credentials support `S3_SESSION_TOKEN` and are never stored in PostgreSQL.
- The bucket stays private. The application sets no public ACLs and serves the objects itself. By design, `/assets/:id` remains public, so assets are still publicly accessible. Uploads require authentication. Metadata and listings respect ownership, and DELETE retains its existing guards. In production, use a dedicated bucket and credentials limited to the required operations.
- Uploads honor the validated `MAX_ASSET_BYTES` limit (25 MiB by default, 100 MiB maximum). S3 downloads check HEAD and read a bounded stream. Exceeding the limit cancels the read even if the provider ignores Range or the object changes during download. S3 allows at most 4 active transfers and 32 queued transfers. Further requests receive 429. Multipart uploads use 5 MiB parts, a queue size of 2 and 2 retries.
- PostgreSQL rate limits S3 uploads and downloads of S3 originals per IP address before multipart parsing or contact with S3 (defaults of 10 and 60 per minute, respectively). IP addresses and keys stay pseudonymized. The 429 response includes `Retry-After`. Transformations use the existing limit, combine concurrent requests and load the original only on a cache miss after the rate limit check. Caching and eviction remain local.
- If INSERT fails, the application tries to remove the newly written object. DELETE removes the stored object before deleting its row, leaving the record available for a retry if the provider fails. PostgreSQL and S3 share no distributed transaction. Crashes, failed cleanup or cascading foreign key deletes when removing users can leave orphaned objects. A database error after removal can leave metadata without a file. Operators need reconciliation procedures and lifecycle rules for incomplete multipart uploads. Concurrent deletions are idempotent in storage. A transformation already in progress can leave an orphaned variant that maintenance or eviction removes.
- All S3 assets use the configured bucket. Changing buckets requires transferring the objects. Local files are never migrated automatically. Buffering an S3 original can consume up to `MAX_ASSET_BYTES` in addition to temporary copies and outgoing responses. Per-IP limits still require complementary user quotas, provider budgets, global reverse proxy limits and disk usage monitoring. An unreachable provider may hold slots until the native network timeout. No fallback masks the failure.
- Regression tests use the real Bun client against a test S3 HTTP service to check signing, path traversal, sizes, errors, ACLs and queuing. They also cover lazy caching and rate limiting before reads. Opt-in tests against real PostgreSQL and MinIO instances cover local and S3 uploads, reads after switching backends, transformations, ownership across users, bucket privacy, rate limits and DELETE. The tests require a disposable `bunsai_asset_tests` database and temporary asset directories.
- Type checking, 96 standard tests and 4 real integration tests passed. Migrations ran only against temporary databases. The standard suite excludes integration tests. Bun dependencies and the lockfile were unchanged.

Tests cover middleware composition, role guards, email confirmation tokens, selection of the `Secure` attribute, rate limits, trusted proxies, path traversal, transformations, cache quotas and eviction. Run at least the following commands before release.

```bash
bun run migrate
bun run typecheck
bun run test
bun audit
```

Type checking and 81 parallel tests passed locally. The frontend bundle and Markdown metafile built successfully. The lockfile contained no duplicates and `bun audit` found no advisories across 12 packages. Migrations `0004_maintenance_indexes.sql` and `0005_rate_limits.sql` were not applied automatically to a database.

### PostgreSQL database manager (October 5, 2026)

- The `bun-hex-battles` code served as a functional reference. PostgreSQL introspection, quoted identifiers validated against the schema and parameterized values replace query concatenation with user input and the assumption that an `id` column exists. The schema is always `public`. No endpoint runs arbitrary SQL or DDL, opens external connections or accesses the file system.
- Only active administrators see the link. All APIs directly verify that the session is unexpired and check the current role and `is_active` before rate limiting, parsing and introspection. Ordinary users cannot read the schema or access data. Administrators intentionally have access to every row in the allowed tables. Role revocation and deactivation take effect on the next request. All responses, including errors, use `Cache-Control: no-store`.
- POST, PATCH and DELETE writes reuse the setup Origin check. It requires the configured origin, allows only loopback aliases in development and requires HTTPS and an exact match in production. It rejects cross-site requests and missing or null origins. JSON payloads are limited to 8 KiB even when streamed. Table and column names must exist in the public catalog. The manager validates sort order, direction and operators and keeps search values out of the SQL text.
- Operations on `users` allow only valid usernames. Operations on `assets` allow only the title. These changes update `date_updated`. Dedicated APIs retain control of passwords, roles, activation, email, file ownership and storage backends. Setup, migration, session, reset and rate limit tables are read-only. The panel cannot reopen setup, fabricate sessions or bypass limits. Fields with names suggesting password/secret/token/credential/private_key/api_key/key_hash and session IDs cannot be selected, filtered, sorted or changed. Their defaults are hidden.
- Editing and deletion require complete primary keys, including composite keys. Key values are immutable. `xmin` checks the revision read by the browser. UPDATE or DELETE with a mismatched revision returns 409 and rolls back the transaction. Views are read-only. Tables without a primary key allow only reads and inserts. The UI requires explicit confirmation for deletion. PostgreSQL constraints and triggers remain in effect.
- Queries and transactions have a 3-second timeout and locks have a 1-second timeout. After authorization, shared limits allow 120 reads and 30 writes per IP address per minute. Each process runs at most 4 operations concurrently. List sizes and cell lengths are bounded, with no full COUNT or preloading of foreign key options. Wide tables use shorter pages. The UI prevents edits to truncated values. Numeric and date parameters return as text to preserve precision. JSON is passed as a text parameter with an explicit cast to prevent the driver from encoding it twice.
- PostgreSQL errors can contain row data. The panel turns constraint errors, timeouts and conflicts into generic messages without logging the original messages, queries, parameters or filter URLs. Preact renders data as plain text and never as HTML. Signals hold shared state. Changing pages or sessions aborts requests, and logging out clears the data.
- Administrators are privileged operators. Editing general data can activate triggers or cascades defined in the schema. Application tables have explicit protections that must be extended when the project adds authentication or storage tables. Secret detection relies on column names. It cannot identify secrets inside generic fields or JSON. Projects still need their own data classification. PostgreSQL continues to enforce CHECK and UNIQUE constraints and the panel leaves the schema unchanged. `xmin` is a concurrency token for immediate edits and has no long-term stability guarantee. Refresh the page before editing data that has been open for a long time.
- Regression tests cover anonymous, non-administrator and inactive users, expired sessions, role revocation, CSRF, malicious identifiers and filters, secrets and protected fields, body size limits, composite keys, NULL, empty and default values, JSON and bigint, concurrent updates and stale deletes, constraints, truncation, timeouts and rate limits. Browser checks against a real database cover CRUD, structure, XSS content rendered as text, denial of menu and API access to ordinary users and layouts from 320 to 1280 px. No dependencies were added.
- Type checking, the frontend build and `git diff --check` passed. All 109 general tests passed (21 opt-in integration tests excluded), along with 8 tests against a real PostgreSQL instance. The general suite ran again with a 30-second timeout after a slowdown in the environment caused an existing asset test to time out. That test also passed separately. The temporary database, server and browser were removed without changing application data.
- Technical references include the [Bun SQL API and transactions](https://bun.sh/docs/runtime/sql) and [PostgreSQL system columns, including xmin](https://www.postgresql.org/docs/current/ddl-system-columns.html).

### Profile photo cropping (October 5, 2026)

- Profile thumbnails use `fit=inside` and the circular display uses `object-fit: cover`. The server preserves the aspect ratio of rectangular photos. Selecting an upload opens a native dialog with a circular preview, zoom, dragging with touch support, keyboard arrow controls and cancellation. Nothing uploads before confirmation. Saving the profile still uses the existing API and its asset ownership check.
- The crop is a square inside the image, with no stretching or out-of-bounds reads. The canvas exports a 512×512 PNG. A CSS mask displays the circle in the preview and profile. The generated image retains no EXIF or GPS data or SVG content. Original files selected on the device are never uploaded separately. Cropping an existing asset preserves the original and creates a new asset subject to local or S3 storage and the existing upload protections.
- Accepted inputs are JPEG, PNG, WebP, GIF and BMP files up to 20 MiB and 40 megapixels. The client checks MIME type and raster signature before using the file as an image. After the browser decoder loads it, the client checks that dimensions are finite and positive and verifies the total pixel count. Server safeguards still apply. The asset APIs check the exported raster again, enforcing authentication, limits and ownership. The browser handles local image decoding. The client checks dimensions once the browser makes the intrinsic size available.
- Cropping existing assets uses a centralized helper that accepts only a UUID, builds the URL internally and requests a variant limited to 2048×2048 while preserving aspect ratio. Downloads are limited to 20 MiB even when streamed without Content-Length. A session change or component unmount cancels readers and aborts requests. Object URLs are revoked without racing the asynchronous header read. An upload that completes after a user change cannot repopulate the other session’s asset state.
- Controls are disabled while loading or saving. Canceling keeps the selected photo unchanged. Only “Save profile” updates the profile. Cropping leaves the original intact. Tests cover boundaries and aspect ratios for landscape and portrait images, extreme pan and zoom, invalid dimensions, oversized files, disguised SVG and HTML files, oversized downloads, upload isolation and rectangular thumbnails. Browser checks cover dragging, zoom, cancellation without uploading, the loading indicator, 512×512 PNG output, saving, cropping existing images and mobile layout. No dependencies or migrations were added.
- All 115 standard tests passed, with 21 opt-in integration tests excluded. Type checking and the build passed. Browser checks used simulated APIs and left application data unchanged.

### User, session and invitation management (October 5, 2026)

- All `/api/admin/users*` and `/api/admin/invitations*` APIs require a valid session for a currently active administrator. Mutations check the role again inside the transaction. The database manager reuses that check. Existing APIs also reject sessions for inactive accounts. Cross-site GET requests and mutations without a valid Origin are rejected. JSON is limited to 8 KiB while streaming. Extra fields are rejected, and UUIDs and pagination are validated. Responses and errors use `no-store`, queries use parameters, DTOs specify fields explicitly and Preact escapes UI data.
- Usernames must contain 3–255 characters and normalized email addresses at most 255. Roles are user or admin, status is boolean and initial or invitation passwords must contain 12–128 characters. Hashing uses Bun.password with at most two concurrent administrative operations. Per-IP limits allow 120 reads and 30 writes per minute. SMTP allows at most 20 messages per hour per IP address and 3 per hour per recipient. SMTP connection and greeting timeouts are 10 seconds, and the socket timeout is 30 seconds. Before validation and hashing, the public inspection and acceptance APIs enforce respective limits of 30 per minute and 5 per 15 minutes per IP address.
- Account changes and invitation acceptance share a transaction-level advisory lock. Queries time out after 3 seconds and locks after 2 seconds. The transaction rechecks the acting user’s role and uses xmin revisions to prevent lost updates. Administrators cannot demote or deactivate themselves. Checks for the last active administrator are serialized. The legacy activation endpoint uses the same procedure. Saving a profile also acquires the same lock, verifies that the account is still active and the identity is current, preserves current tokens for ordinary updates and prevents an email change from deactivating the last administrator. Changing email, role or status removes sessions, resets, API tokens and confirmation tokens. Changing only the username preserves email confirmation. An administrator’s change to an email address is a privileged operation requiring no second confirmation.
- Sessions return random `management_id` UUIDs independent of the authentication cookie. Neither responses nor logs contain tokens or session cookies. Revocation is scoped to the selected user. Revoking the current session clears the cookie and client state. The existing trusted proxy configuration determines the IP address. User-Agent values exclude control characters and have a 255-character limit. These fields identify the client using available HTTP information. They cannot certify identity or geolocation.
- Invitations use 256 random bits. PostgreSQL stores only the SHA-256 hash. The URL carries the token in the fragment, which the browser immediately removes. Invitations expire after 7 days and can be consumed only once in an atomic operation. The administrator sets the email and role. The public form cannot supply them. Acceptance checks that the inviter is still an active administrator. Existing users are never promoted. Only one invitation can be pending per email address. Resending rotates the token and revoking removes it. In the database manager the invitation table is read-only and hashes are hidden. The link proves control of the email address, and the account starts active. Emails never contain passwords.
- Administrator-initiated password resets use a hashed token with a one-hour lifetime and rotate any previous resets. The operation waits for the email send and reports a safe generic error on failure. If SMTP fails, only the newly created reset is removed or the corresponding invitation revoked. Email is sent outside the transaction. A concurrent change or revocation can invalidate the received link without restoring permissions or tokens. SMTP acceptance does not guarantee delivery to the recipient’s inbox. There is no persistent retry queue. Manual resending remains available within the limits.
- Administrators are trusted operators authorized to read email addresses, IP addresses and sessions and to grant the administrator role. Configure HTTPS, Origin, cookies and trusted proxies correctly. Recipients must be able to reach APP_URL. Mailpit and Compose credentials are for development only. Invitation history stays in the database even after expiration or revocation, so it needs an appropriate retention policy. Expiration is checked directly and works independently of cron. Distributed attacks still require proxy-level controls in addition to per-IP limits. SMTP, backup and database services are trusted and can see personal data and emailed links.
- Unit tests cover allowlists, privileges, limits, tokens and escaping. Real integration tests used temporary PostgreSQL and Mailpit instances with example.test email addresses only. They covered anonymous, non-administrator and inactive access, CSRF, large payloads, hashes and DTOs, opaque session identifiers and revocation isolation, concurrent updates, session revocation, preserved confirmation, role changes, actual password resets and reuse attempts, SMTP invitations and resending, concurrent acceptance, expiration, revocation, inviter authority, prevention of promotion through an existing email address and sending limits. No application dependencies were added.

- All 118 standard tests and 17 PostgreSQL/Mailpit integration tests passed, along with type checking. Tests in a real browser covered creation, editing, SMTP password resets, SMTP invitations and acceptance, layouts at 320/375/768/1280 px, session details and revocation in the browser, and hidden administrator controls for ordinary users. Concurrency tests also verify that a pending profile request cannot restore revoked tokens or API keys. Application data remained unchanged.

## Review of notifications, chat and administrator communications

Reviewed on October 5, 2026.

- The review covered migration `0009_communications.sql`, the notification, chat, communication and group APIs, WebSocket, the SMTP worker, data cleanup and the Preact/signals/preact-iso frontend. The module adapts Fabulab CMS workflows and excludes visitors and public chats. No application dependencies were added or updated.
- Every API requires an unexpired session and an active account. Administrative APIs check the current role. Writes recheck the session and account inside the transaction using the same advisory lock as account changes. Reading, sending, accessing chat state and using chat cursors require participation. Administrators have no special access to other users’ chats. Notifications and operations to mark them as read or dismiss them are always scoped to the recipient. The chat directory exposes only active users’ IDs and usernames. Only administrators can see email addresses and delivery statuses. The general database console cannot display or modify the nine communications tables.
- Writes and WebSocket upgrades verify Origin. Cross-site read requests are rejected and the WebSocket URL contains no token. JSON is limited to 32 KiB even when streamed. The application allows only specified fields, validates UUIDs and limits text length and audience size. SQL queries use parameters, search is literal and responses use explicit fields and `no-store`. Responses exclude cookies, passwords, tokens and detailed SMTP errors. The UI renders text as plain text. Emails escape HTML and exclude CR/LF from the subject. Notification links are restricted to internal paths, with checks covering encoded and protocol-relative variants. The module introduces no remote fetching, arbitrary SQL or file system access.
- Direct conversations are canonical and unique. Campaigns and messages are idempotent and retries check content. Group updates use PostgreSQL `xmin` revisions to prevent concurrent overwrites. Transactions recheck authorization and recipients and save notifications and queued email atomically. Read cursors must refer to messages in the same conversation and advance without repeated real-time signals. The frontend cancels requests on close or account change and prevents late responses from restoring a previous user’s data or signing out the new user.
- Each user has private sockets, limited to 500 per process and five per account, with 64-byte frames, backpressure and timeouts. The server sends only signals without content. It rechecks sessions every ten seconds and closes connections even on database errors. Retrieving content always requires a new authenticated HTTP request. Controls include shared PostgreSQL limits per IP address and account, a daily chat limit and pagination. Limits are 5000 audience members, 500 for selections and groups, 20 chat participants, 10000 queued emails and eight toasts. Writes have query and lock timeouts, and concurrent SMTP deliveries are limited. Each retention run deletes at most 10000 records per category.
- SMTP sends one message per recipient. The address is fixed at creation and the account and email are rechecked before delivery. PostgreSQL leases use `SKIP LOCKED` and an attempt ID. Local worker runs never overlap, even when delivery fails. Interrupted deliveries are marked uncertain after five minutes without automatic resending. Explicit retries are limited to three attempts. A failure to save after SMTP success leaves the result uncertain. Cancellation is available only for pending messages. Generic logs exclude content and addresses.
- SMTP cannot guarantee exactly-once delivery. Manually retrying an uncertain result can duplicate an email. Account or email changes after the last check before SMTP cannot stop a send. Deliveries already in progress cannot be recalled. Administrators may contact all active users. Provider anti-spam controls may still be necessary alongside the limits. HTTPS, `APP_URL`, trusted proxies, PostgreSQL and SMTP require the existing configuration. Database and backup operators and SMTP services can access data. Chat has no end-to-end encryption. Retention requires scheduled maintenance. Real-time signals are local to each process, with HTTP polling for other instances. UUIDv7 cursors require synchronized clocks in multi-instance deployments. Account and chat writes share a global lock. Assess scalability before raising load or limits.
- All 128 standard tests and 18 integration tests using temporary PostgreSQL and Mailpit instances passed. They covered migrations from an empty database, authorization, revoked sessions and roles, CSRF, JSON limits, literal SQL searches, participant and recipient isolation, pagination, concurrent requests, group revisions, retries and idempotency, campaign and daily limits, individual SMTP deliveries, errors, cancellations and uncertain results, worker mutual exclusion, retention and database console protections. Type checking and frontend bundling passed. Tests in a real browser covered chat and live replies, harmless HTML text, recipient groups, previews, individual emails to Mailpit, reading notifications, toasts, visibility of administrator features and layouts at 320/375/768/1280 px. No application database records changed.

## Asset library adapted from Fabulab CMS — October 5, 2026

- The frontend uses Preact/signals/preact-iso and centralized API helpers. The existing APIs gained search, pagination, filters and metadata editing. Local and S3 storage retain the original keys and backends. Renaming changes only metadata. No migrations or dependencies were added.
- Listings are scoped to the owner. Only the active owner can use PATCH, with no administrator bypass. The transaction rechecks the session and active account using the advisory lock shared with account changes. Query and lock timeouts apply. DTOs specify fields explicitly and exclude the storage key, backend, credentials and session cookie. `xmin` revisions prevent lost updates even with concurrent requests. The existing administrator bypass for deletion remains unchanged.
- PATCH, upload and deletion verify Origin. JSON payloads are limited to 8 KiB even when streamed. Metadata fields must be on the allowlist. Titles and names have a 255-character limit and exclude control characters and path separators. UUIDs must be canonical. Queries use parameters, sorting uses an allowlist and `strpos` performs literal searches without arbitrary wildcards. Limits are 100 characters per search, 100 items per page, an offset of 100000, 120 reads per minute and 30 metadata edits per minute per IP address and account. Listing and PATCH responses use `no-store`.
- Text and names render as plain text. Previews never embed HTML or SVG files. Images appear only if the server decoder recognizes them. Links use IDs and URLs returned by the backend. Variants use fixed presets. The native dialog keeps focus inside, provides accessible feedback within the dialog and supports keyboard dismissal. Asynchronous responses are discarded after an account change, cancellation or newer request. Batch operations run sequentially and stop on account change. Upload retries cover only the files remaining after an error, preventing duplicates of successful uploads.
- Existing file, storage, cache and transformation limits remain in place. The client accepts at most 20 selected files and checks that each one is nonempty and within the size limit before uploading. Server limits remain authoritative, including the default S3 limit of 10 uploads per minute. A batch may need several attempts separated by the rate limit window. There is no new total quota for originals per account. Plan storage capacity and set limits to suit the deployment. Bulk deletion is non-atomic and preserves successful deletions before an error. It can break links and avatars that use the assets. As designed, `/assets/:id` downloads remain public to anyone with the link. Filtering the library leaves file visibility unchanged. The feature adds no remote URL reads or handling of arbitrary paths.
- Verification included 133 standard tests and seven PostgreSQL/MinIO integration tests using temporary data, directories and buckets separate from the application. Coverage included filters, limits and allowlists, late responses, account and ownership checks, enforcement of PATCH restrictions for administrators, CSRF, concurrent overwrites and preservation of local and S3 files and their content. Tests in a real browser covered partial S3 uploads and resumption, grid and list views, search and MIME filtering, pagination, deletion of selected items, editing with harmless HTML, copying variant links to the clipboard, dialogs, layouts at 320/375/768/1280 px, conflict feedback, keyboard interaction and the profile picker. Type checking and frontend bundling were verified.
