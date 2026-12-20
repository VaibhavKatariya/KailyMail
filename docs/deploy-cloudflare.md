# Deploying KailyMail to Cloudflare

Deploy KailyMail to Cloudflare Workers, then connect your domain. For other platforms, see [Docker](deploy-docker.md) or [Vercel](deploy-vercel.md).

## Prerequisites

- A domain that uses Cloudflare DNS.
- A **Paid Workers plan**, if you send outbound email through Cloudflare's `send_email` binding. Resend, Amazon SES and Brevo (sending only) are alternatives on any Workers plan ([providers](providers.md)).

## Cloudflare resources and bindings

`wrangler.jsonc` declares the Worker (`kailymail`) and its bindings:

| Resource | Binding / Name | Purpose |
| --- | --- | --- |
| Worker & self-reference | `kailymail` (`WORKER_SELF_REFERENCE`: `kailymail`) | App HTTP fetch, Email Routing `email()`, queue consumer, and scheduled cron handlers |
| D1 database | `DB` (`kailymail-db`) | Primary relational database (unless `DATABASE_URL` points to PostgreSQL/MySQL/libSQL) |
| R2 bucket | `BUCKET` (`kailymail-storage`) | Raw mail, attachments, Drive files, avatars, branding icons, JMAP uploads, backups |
| Durable Object | `REALTIME` (`RealtimeHub`, migration `v1`) | Real-time WebSocket updates at `/api/realtime` |
| Queues | `INBOUND_QUEUE` (`kailymail-inbound`, DLQ `kailymail-inbound-dlq`), `OUTBOUND_QUEUE` (`kailymail-outbound`), `AGENT_QUEUE` (`kailymail-agent`) | Inbound delivery, scheduled/undo outbound sends, webhook retries, import jobs, and AI drafting |
| Cron triggers | `0 2 * * *`, `*/5 * * * *` | Daily database backups (`02:00 UTC`) and 5-minute maintenance/draft recovery jobs |
| Email Routing | `email()` handler in `worker.ts` | Receives domain mail at Cloudflare's edge (25 MiB raw limit) |
| Email Sending | `EMAIL` (`send_email` binding) | Sends outbound email via Cloudflare Email Sending (requires a Paid Workers plan) |
| Workers AI | `AI` | Built-in email assistant and draft generation |

## Platform limitations

- **Outbound email via `send_email` requires a Paid Workers plan.** Cloudflare's `send_email` Worker binding is only available on a Paid Workers plan. On the Free Workers plan—or if you prefer another provider—configure **Resend**, **Amazon SES** or **Brevo** (sending only) per domain ([providers](providers.md)). Self-hosted Node/Docker and Vercel deployments can also use an external SMTP relay (`SMTP_URL`) or Cloudflare's Email Sending REST API (`CF_ACCOUNT_ID` + `CF_TOKEN`).
- **IMAP import uses `cloudflare:sockets` and is Workers-specific.** Direct IMAP mailbox imports rely on Cloudflare Workers TCP sockets (`cloudflare:sockets`) and are only available when KailyMail runs on Cloudflare Workers (not on Node/Docker or Vercel).

## Deploy to Cloudflare

### Cloudflare Workers Builds

For Cloudflare Workers Builds, keep the production build and deployment as separate steps:

| Setting | Command |
| --- | --- |
| Build command | `npm run build` |
| Deploy command | `npm run deploy:worker` |

`npm run build` bundles migrations and builds the Vinext application. The Cloudflare Vite plugin emits the production Worker at `dist/server/index.js`, browser assets under `dist/client`, and a generated Wrangler config at `dist/server/wrangler.json`. It also redirects Wrangler to that generated config, so `npm run deploy:worker` (`wrangler deploy`) deploys the built Worker rather than the source `worker.ts`. Do not add a second build to the deploy command or replace the generated entry point with a guessed path.

Keep `assets.directory` set to `./dist/client` and the `ASSETS` binding in the source `wrangler.jsonc`. The generated config points to the same directory as `../client` relative to `dist/server/wrangler.json`. Wrangler's dry run confirms that it reads the generated config and packages the client assets; it does not verify that named remote resources exist.

The root `main: "./worker.ts"` remains the source entry point for the Vite/Workers integration. The generated production config uses the compiled `index.js`. Do not commit generated `dist/` output.

Before deploying, verify that the build's Cloudflare account can resolve the configured D1 database `kailymail-db`. The shared config intentionally omits an account-specific `database_id`; if name resolution is unavailable, provide the ID through an account-specific deployment configuration rather than committing it to the shared repository.

### 1. Create `CF_TOKEN`

`CF_TOKEN` is a scoped Cloudflare API token that KailyMail uses at runtime to inspect zones, manage DNS records, and configure Email Routing / Email Sending.

1. In Cloudflare, open **Manage Account → Account API Tokens** and create a token.
2. In the policy, select **Specified Domains** and pick every domain you plan to connect.
3. Add these permissions:

   | Permission | Access |
   | --- | --- |
   | DNS & Zones → DNS (lets setup replace conflicting MX records after you confirm) | Edit |
   | DNS & Zones → Zone | Read |
   | DNS & Zones → Zone Settings | Edit |
   | Email & Messaging → Email Routing Addresses | Edit |
   | Email & Messaging → Email Routing Rules | Edit |

4. To send mail through Cloudflare, add a second policy for **Entire Account** with **Email & Messaging → Email Sending: Edit**.
5. To send through Cloudflare on Workers, open **Compute → Email Service → Email Sending**, ensure your account is on a Paid Workers plan, then select **On-board domain** and follow the prompts.

Copy the token secret only. Do not add `Bearer` and do not use the token ID. The token must belong to the same account as your domains. (Legacy Global API Key auth via `CF_EMAIL` + `CF_API_KEY` is still supported, but `CF_TOKEN` is preferred.)

### 2. Provision Cloudflare resources and deploy

1. Copy `.dev.vars.example` to `.dev.vars` for local development if needed, and verify `wrangler.jsonc` (keeping `name` as `kailymail` unless you also update `WORKER_SELF_REFERENCE` and `CF_EMAIL_WORKER_NAME`).
2. Create the D1 database, R2 bucket, and Queues in your Cloudflare account (matching `kailymail-db`, `kailymail-storage`, `kailymail-inbound`, `kailymail-inbound-dlq`, `kailymail-outbound`, and `kailymail-agent`), and add your D1 `database_id` to your local `wrangler.jsonc` without committing account-specific IDs to a shared repository.
3. Install dependencies and deploy from a terminal:

   ```bash
   npm install
   npm run deploy
   ```

   This builds the application once and uploads it with Wrangler. Cloudflare Workers Builds should instead use the separate commands above. Deployment does not apply database migrations automatically; `/setup` initializes a fresh database on first visit.
4. Set required runtime secrets with Wrangler:

   ```bash
   npx wrangler secret put CF_TOKEN
   ```

### 3. Secrets and environment variables

| Variable | Type | Purpose |
| --- | --- | --- |
| `CF_TOKEN` | Secret | Runtime Cloudflare API token (Zones, DNS, Email Routing, Email Sending) |
| `CF_EMAIL_WORKER_NAME` | Variable | Email Routing target Worker name (defaults to `kailymail`; update if you rename the Worker) |
| `TURNSTILE_SECRET_KEY` | Secret | Optional Cloudflare Turnstile secret key for login, reset, and registration challenges |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Build variable | Optional Cloudflare Turnstile public site key paired with `TURNSTILE_SECRET_KEY` |
| `MCP_ENCRYPTION_KEY` | Secret | Recommended 16+ character secret used to encrypt saved external MCP server tokens |
| `VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT` | Secret / Variables | Optional Web Push keys (`npm run push:keys`) |
| `AI_MODEL` | Variable | Optional Workers AI model override (e.g. `@cf/moonshotai/kimi-k2.5`) |
| `RESEND_API_KEY` | Secret | Optional Resend API key fallback (overrides or pairs with Admin → Domains) |
| `BREVO_API_KEY` | Secret | Optional Brevo API key fallback (overrides or pairs with Admin → Domains) |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION` | Secrets / Variable | Optional Amazon SES credentials (and optional S3 fallback) |
| `APP_URL` | Variable | Public HTTPS URL (required when receiving via Resend or Amazon SES webhooks) |
| `B2_*` or `S3_*` | Secrets / Variables | Optional Backblaze B2 or AWS S3 object storage instead of R2 |
| `DATABASE_URL`, `DATABASE_DRIVER` | Secret / Variable | Optional external database instead of D1 ([databases](databases.md)) |

### 4. Complete setup

To use a database other than D1, first set `DATABASE_URL` (and `DATABASE_DRIVER` if it cannot be guessed) as a Worker variable or secret (see [databases](databases.md)).

1. Open your Worker URL. Go to `/setup` if you are not redirected.
2. Let KailyMail check the configuration and initialize the empty database.
3. Create the first admin account.

### 5. Connect your domain

1. Enter your domain.
2. Wait while KailyMail enables Email Routing and writes the routing and sending DNS records.
3. Choose the address of your first mailbox and finish.
4. Send a test message to the new address and check the inbox.

If you set up DKIM and DMARC records for Cloudflare sending, open **Admin → Domains** and expand the domain.

## Add more domains

Open **Admin → Domains → New domain**, enter the hostname and choose the receiving and sending services.

| Service | What happens |
| --- | --- |
| Cloudflare | KailyMail configures Email Routing (targeting `CF_EMAIL_WORKER_NAME`, default `kailymail`) and Email Sending (requires a Paid Workers plan on Workers) |
| Resend, Amazon SES or Brevo | Add the credentials, then run setup on the domain page ([providers](providers.md)) |

Every domain still needs `CF_TOKEN` when KailyMail manages its DNS on Cloudflare. For Resend or SES **receiving**, first set `APP_URL` to the app's public HTTPS address.

## Deploy with an AI coding agent

Paste the prompt below into an agent with terminal access. Give it your account ID and **two separate tokens** through its secret input. Never put them in a public chat, repository or committed file.

| Token | Used as | Permissions |
| --- | --- | --- |
| Deployment | `CLOUDFLARE_API_TOKEN` (Wrangler) | On the target account: Workers Scripts Edit (or Workers Admin), D1 Edit, Workers R2 Storage Edit, Queues Edit, Account Settings Read. Add Workers Routes Edit on a zone only to attach a custom domain or route. |
| Runtime | Worker secret `CF_TOKEN` | The [`CF_TOKEN` permissions](#1-create-cf_token), including Email Sending Edit to send mail, covering your zones |

See Cloudflare's [token permissions](https://developers.cloudflare.com/fundamentals/api/reference/permissions/) and [Workers roles](https://developers.cloudflare.com/workers/authorization/workers/).

```text
Deploy KailyMail from this repository to my Cloudflare account.
Ask me for my Cloudflare account ID, a scoped deployment API token, and a separate
runtime CF_TOKEN through a secret input. Never print, commit, or place either token
in a command argument or a tracked file. Use the deployment token only for Wrangler
authentication (CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID).

Read docs/deploy-cloudflare.md and wrangler.jsonc first. Keep the Worker name
kailymail (and WORKER_SELF_REFERENCE = kailymail). In the selected account, create or
reuse the D1 database kailymail-db, R2 bucket kailymail-storage, and Queues
kailymail-inbound, kailymail-inbound-dlq, kailymail-outbound, and kailymail-agent.
Set the D1 database_id in the local Wrangler config without committing that
account-specific ID. Install dependencies, run npm run deploy, and set the runtime
CF_TOKEN as a Worker secret. Do not run remote D1 migrations manually; the /setup
flow initializes the database.

Give me the deployed URL and any remaining Cloudflare account actions. I will
open /setup, create the first admin account, and connect my domain there.
```

## Deploy and migrate manually

To apply pending D1 migrations by hand (upgrades or recovery):

```bash
npm run db:migrate:remote
```

This requires your account's `database_id` in your local `wrangler.jsonc`. **Do not commit that ID** to a reusable repository.

## Rollback

If a Worker deployment causes an issue:

1. List recent Worker versions and roll back to the previous known-good version:

   ```bash
   npx wrangler versions list
   npx wrangler rollback
   ```

   Or deploy a specific version ID with `npx wrangler versions deploy`.
2. Because KailyMail migrations are additive, rolling back application code generally stays compatible with an already-migrated schema. If you also need to restore database contents, use **Admin → Backups** (or `/backup-recovery` with `BACKUP_RECOVERY_SECRET` if the app cannot boot).
3. If you renamed the Worker or changed `CF_EMAIL_WORKER_NAME`, confirm Email Routing rules still point to the active Worker name (`kailymail` by default).

## Web Push notifications

Push sends notifications while the browser is closed.

1. Run `npm run push:keys` once.
2. Store `VAPID_PRIVATE_KEY` as a Worker secret.
3. Set `VAPID_PUBLIC_KEY` and `VAPID_SUBJECT` as Worker variables. The subject is a `mailto:` address or your public HTTPS URL.

Keep the same keys across deployments, or existing browser subscriptions stop working.

Cross-product Web Push (Mail, Follow-ups, Bookings, Calendar, Drive, and Security) reuses the existing `OUTBOUND_QUEUE` for transient `429`/`5xx` retries with no new Cloudflare secrets or queues needed.

## Database backups

KailyMail exports database records as JSON into the storage bucket. Choose the schedule under **Admin → Backups**. A cron trigger runs daily at 02:00 UTC. You can also start a backup there by hand.

- Redeploy with `npm run deploy` when the cron trigger is added or changed.

## Email assistant and MCP

The assistant uses the Workers AI `AI` binding and the `kailymail-agent` queue.

1. Create the queue in your account before deploying a configuration that declares it.
2. On an existing database, apply pending migrations.
3. In the inbox, open **Assistant → Settings** for a mailbox, choose its reviewer and enable it.

Auto-drafting is a separate opt-in. It skips spam, automated mail and mailboxes with out-of-office replies on. The reviewer must open each draft and confirm it before it is sent. The five-minute cron recovers pending drafts.

External AI tools connect to `https://<your-kailymail-origin>/mcp`, and outside MCP servers need `MCP_ENCRYPTION_KEY` (16+ characters) to encrypt saved tokens. See [Email assistant and MCP](email-assistant-and-mcp.md).

## Related

- [Storage, updates and rollbacks](deployment.md)
- [Troubleshooting](troubleshooting.md)
- [Providers](providers.md)
- [Databases](databases.md)
