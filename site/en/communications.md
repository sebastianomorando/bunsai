# Notifications, toasts, chat and admin communications

This module adapts workflows from [Fabulab CMS](https://github.com/Fabulab/fabulab-cms/blob/5ac6935905c1474a5e15e57ec877f5ffd06bc9b6/COMMUNICATIONS.md), reviewed through the GitHub plugin. It includes persistent notifications, toasts powered by signals, chat and WebSocket updates with an HTTP fallback. The implementation uses Preact and preact-iso and works with SQLite and PostgreSQL. It excludes public chats, guest access and project-specific conversations. The source project uses the MIT license, copyright 2026 Sebastiano Morando, as does this repository’s [LICENSE](../../LICENSE).

## Usage

- The bell opens a paginated list of notifications with an unread count. You can mark one or all as read, remove notifications and follow optional internal links. When the first page refreshes automatically, the client can show the titles of up to three new unread notifications as toasts per refresh.
- Toasts are accessible and dismissible. Confirmations expire after 5 seconds, information and ordinary warnings after 8 seconds. Errors and critical warnings stay visible until dismissed or removed from the queue. The queue merges duplicates with the same text and type. When a ninth toast arrives, it removes the oldest.
- **Chat** (`/chat`) supports direct and group conversations for up to 20 active registered users. It includes paginated history, unread counts, open and closed states and automatic updates. Messages are plain text. Only participants can access a conversation. Administrators must also be participants to read it.
- **Communications** (`/communications`) lets active administrators send notifications, emails or both. Recipients can be all active users, one or more selected users or a saved group. Notifications support a title, body, severity and internal link.
- Before sending, a preview shows the number of eligible recipients. The backend checks recipients again in the transaction that creates the campaign, so changes since the preview can affect the final count. History shows the actual outcome, email statuses and delivery details.
- You can edit recipient group names and membership. Inactive users can stay in a group but receive no messages. Reload the group after a concurrent edit.

## Setup and configuration

Set `DATABASE_URL` in `.env` and run `bun run migrate`. For a local trial without Docker, use `DATABASE_URL=sqlite://./data/bunsai.sqlite`. PostgreSQL table definitions are in `migrations/0009_communications.sql`. SQLite includes them in `migrations/sqlite/0000_setup.sql`. Docker Compose applies migrations when the Bun service starts.

Email uses the existing `MAIL_*` settings. The quick start command `bun run dev:sqlite` disables SMTP even when configured in `.env`. The worker stays active and records delivery attempts as failed. To test email with SQLite, configure `DATABASE_URL` and SMTP in `.env`, then run `bun run dev`. With Compose, you can view development emails in Mailpit at `http://127.0.0.1:8025` by default.

The campaign worker starts with `bun run start` or `bun run dev`. It checks the queue every second and processes up to two deliveries at a time per process. Invitations, email confirmations and password resets use SMTP directly. The `startServer()` function in `index.ts` also starts the worker. If you start the server by calling `app.listen()` directly, also call `startCommunicationMailWorker()` from `server/communicationMail.ts`.

Set `APP_URL` to the app’s public origin and use HTTPS in production. For immediate updates, the proxy must support WebSocket upgrades. WebSockets carry only refresh signals. The client fetches private content through authenticated APIs.

While the page is visible, the client polls for chats and notifications every 15 seconds. Automatic message refresh pauses while you browse older messages and resumes when you return to the latest ones. The campaign history tab refreshes the list and any open delivery details every 5 seconds. With multiple instances, WebSocket signals stay within each process and polling keeps other clients in sync. Message cursors use app-generated UUIDv7 values. Keep instance clocks synchronized.

## Email delivery

The configured database stores the delivery queue. To assign work to processes, PostgreSQL locks rows with `FOR UPDATE SKIP LOCKED` and SQLite uses a `BEGIN IMMEDIATE` transaction. SMTP delivery starts after commit. Each email goes to a single address. The worker escapes the text when converting it to HTML. The recipient address is fixed at creation and checked again before sending. The worker cancels delivery if the account is inactive, has been deleted or has changed its email address.

SMTP errors appear as generic codes. A delivery stuck in progress for over five minutes becomes `DELIVERY_UNCERTAIN` because the email may have gone out before the interruption. There are no automatic retries. An administrator can explicitly retry failed deliveries up to three total attempts or cancel pending deliveries. A delivery already in progress cannot be recalled. SMTP acceptance does not guarantee arrival in the recipient’s inbox.

The server checks `clientId` per author for campaigns and per author and conversation for chat messages. While the record exists, repeating an identical request creates no duplicates. Reusing the same ID in the same scope with different content returns a conflict.

## Limits and retention

Titles can contain up to 200 characters, bodies up to 4,000 characters and JSON requests up to 32 KiB. Selections and saved groups can include up to 500 users. Broadcasts can reach up to 5,000 active users. The global queue allows up to 10,000 pending or in-progress deliveries. List pages contain 30 items and chat history pages contain 50 messages.

The database stores counters by IP and account. General limits allow 240 reads and 60 changes per minute. Specific limits allow 30 real-time connections per minute, 20 chat creation requests per hour, 30 messages per minute and 6 campaign send or retry requests per hour. Messages also have a daily limit of 1,000 per account. Session, role and origin checks run before counting. Repeated requests and requests that fail subsequent data validation count toward the relevant limit. Each process accepts up to 500 WebSocket connections, with up to five per user.

`bun run maintenance` deletes notifications and campaigns older than `NOTIFICATION_RETENTION_DAYS` (default 365) and messages older than `CHAT_RETENTION_DAYS` (default 730). Each run removes up to 10,000 records per category. Both variables accept 30 to 3,650 days. Campaigns with pending or in-progress deliveries are retained. Empty conversations inactive beyond the retention period are deleted. Schedule maintenance with `bun run maintenance:install`. Setting the variables alone does not run cleanup.

The general database console excludes communications tables even for administrators, keeping conversations separate and preventing edits outside the dedicated APIs. People with direct access to the database or backups can read conversations. With SQLite, also protect the database directory, the `-wal` and `-shm` files and all backup copies.

## Tests

`bun test` includes unit and security tests. With `bun run test:sqlite`, the suite creates temporary databases, captures email in memory and checks individual recipients without starting Mailpit. It removes the test data when finished.

For PostgreSQL, apply all migrations to a disposable database named exactly `bunsai_communication_tests` and start Mailpit locally (SMTP `127.0.0.1:1025`, API `127.0.0.1:8025`). The suite clears users and counters in the temporary PostgreSQL database.

```sh
COMMUNICATION_INTEGRATION=1 DATABASE_URL=postgres://…/bunsai_communication_tests bun test server/communications.integration.test.ts --timeout 30000
```

All test fixtures use email addresses under `example.test`. See [SECURITY_AUDIT.md](../../SECURITY_AUDIT.md) for risks and security controls.
