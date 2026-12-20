# Asset library

The `/assets` frontend adapts the [Fabulab CMS AssetsPage](https://github.com/Fabulab/fabulab-cms/blob/main/client/pages/AssetsPage.tsx), reviewed through the GitHub plugin. The source uses the MIT license, copyright 2026 Sebastiano Morando, as does Bunsai’s [LICENSE](../../LICENSE). The layout and copy follow Bunsai’s theme and Italian and English translations. The page uses signals for shared state, Preact components and preact-iso routing.

## Features

- Select or drag and drop up to 20 files. The client uploads them one at a time and shows the current file number and total. The server reports the size limit per file (`MAX_ASSET_BYTES`, default 25 MiB).
- The client stops at the first error and keeps the unconfirmed file and all subsequent files in the queue. If a response was lost, check the library before retrying to avoid duplicates. With S3, Bunsai allows 10 uploads per minute per IP by default. Configure this limit with `RATE_LIMIT_S3_ASSET_UPLOAD_MAX` and `RATE_LIMIT_S3_ASSET_UPLOAD_WINDOW_SECONDS`.
- Switch between grid and list views. Search for literal text in titles and filenames, filter by images, videos, audio, documents or other files, and sort by date, title, filename or size. Choose 12, 24, 48 or 96 items per page.
- Select an entire page or individual files and confirm bulk deletion. Files are deleted sequentially. If an error occurs, files that were not deleted remain in the library.
- The details panel lets you preview files, edit titles and filenames, inspect the MIME type, size, date and ID, open the original and copy its link. For images the server recognizes, you can copy links to thumbnail and large WebP variants generated and cached on first request.
- The panel uses a native dialog that keeps focus inside and supports dismissal by keyboard or a dedicated close button. SVG files and other formats the image decoder cannot recognize appear as icons. The panel does not embed uploaded HTML or documents.

The library lists only the current owner’s files. Renaming changes the display name and suggested download name without moving files or S3 objects. Metadata revisions prevent you from overwriting a concurrent edit. Reload the page if a conflict occurs. **Links to `/assets/:id` are public.** Anyone with the link can download the file. Deleting an asset can break links or profile images that use it.

## API and compatibility

`GET /api/assets` returns `items`, `total`, `limit`, `offset`, `sortBy`, `sortDir` and `maxFileBytes`. It accepts `q` (up to 100 characters), `type`, `sortBy`, `sortDir`, `limit` (1–100) and `offset` (0–100000). The endpoint defaults to 24 items. Called without options, the client helper keeps the 100-item limit for the profile picker. The library and metadata APIs do not expose storage keys, buckets or credentials.

`PATCH /api/assets/:id` requires the owner’s active session, an allowed `Origin` and a JSON body containing `title` (string or null), `filename` and the `version` returned by the server. The server trims both title and filename, limits each to 255 characters and rejects control characters. The filename is required and cannot contain `/` or `\`. The server also rejects extra fields, including storage fields. It enforces the 8 KiB payload limit even when streaming. It rechecks identity, account status and session inside the transaction. PostgreSQL uses a shared lock and SQLite acquires a write lock. On both databases, administrators cannot edit someone else’s metadata through this API. Existing deletion permissions, including the administrator bypass, remain unchanged.

Uploads and deletions also require a valid `Origin` header matching `APP_URL`. Limits per IP and account allow 120 library reads and 30 metadata changes per minute. List and update responses include `Cache-Control: no-store`.

With `bun run dev:sqlite`, new files are stored locally. To use S3, set `ASSET_STORAGE=s3`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` in `.env`. For MinIO, also set `S3_ENDPOINT`. Apply migrations with `bun run migrate` and use `bun run dev` or `bun run start`. Each asset keeps the storage backend selected at upload.

## Tests

Use `bun run test:sqlite` to check local assets, isolation between users and metadata revisions without configuring S3 or PostgreSQL.

`server/assetManagement.test.ts` and `client/assetApi.test.ts` cover validation and isolation of asynchronous responses. The `server/assets.integration.test.ts` suite checks pagination, search, metadata, concurrency and CSRF. With PostgreSQL it also tests S3. This requires a migrated temporary database named `bunsai_asset_tests`, temporary directories for `ASSETS_DIR` and `ASSET_CACHE_DIR` and a private S3 bucket dedicated to tests, for example on MinIO. Keep application data and buckets out of these tests. See [SECURITY_AUDIT.md](../../SECURITY_AUDIT.md) for the security controls.
