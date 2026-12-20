<img src="public/icon-192.png" alt="KailyMail" width="96" />


# KailyMail

A self-hosted alternative to Google Workspace: **custom domain email**, **calendar, Drive, booking** and **built-in AI agents**. For people and teams who want their own mail on Cloudflare, Docker or Vercel.

## Screenshots

<table>
  <tr>
    <td align="center"><img src="screenshots/1.png" alt="Inbox" width="320"><br>Inbox</td>
    <td align="center"><img src="screenshots/2.png" alt="Manage domains" width="320"><br>Domains</td>
    <td align="center"><img src="screenshots/3.png" alt="Manage inboxes" width="320"><br>Mailboxes</td>
  </tr>
  <tr>
    <td align="center"><img src="screenshots/4.png" alt="Calendar" width="320"><br>Calendar</td>
    <td align="center"><img src="screenshots/5.png" alt="Booking" width="320"><br>Booking</td>
    <td align="center"><img src="screenshots/6.png" alt="Drive" width="320"><br>Drive</td>
  </tr>
</table>

## Features

| Feature | What you get |
| --- | --- |
| Email | Personal or shared mailboxes on your domain, with access you control. Send and receive with Cloudflare Email, Resend or Amazon SES; send only with Brevo. |
| Routing rules | Store, forward, reject or sort incoming mail, including one rule for newsletters and promotions. |
| Calendar | Repeating events with time zones. Attendees get email invitations. |
| Booking | A public link so anyone can book a free time on your calendar. |
| Drive | Store and share files. |
| AI agents | Search mail, draft replies and manage events. Connect other AI tools over MCP (Model Context Protocol). |
| Admin | Users, API keys, webhooks, audit logs and backups. |
| Import | Mail from IMAP, Gmail Takeout, `.eml` and `.mbox`. Calendar events, contacts and Drive files from [Google Takeout](docs/import.md). |
| Databases | Cloudflare D1 (default), PostgreSQL, MySQL, Turso / libSQL or a SQLite file. Set `DATABASE_URL` to switch. Works with Supabase, Neon, PlanetScale, TiDB and more ([databases](docs/databases.md)). |
| File storage | Cloudflare R2, Backblaze B2 or AWS S3. |
| Hosting | Cloudflare Workers, one Docker container, or Vercel. |

KailyMail supports 34 languages: English, Português (Brasil), Português (Portugal), Español, Français, Deutsch, Italiano, Nederlands, Polski, Українська, Русский, Türkçe, 中文（简体）, 日本語, 한국어, Bahasa Indonesia, Bahasa Melayu, Tiếng Việt, ไทย, हिन्दी, বাংলা, मराठी, తెలుగు, தமிழ், ગુજરાતી, ಕನ್ನಡ, മലയാളം, ਪੰਜਾਬੀ, සිංහල, Kiswahili, Hausa, plus العربية, اردو and فارسی (right-to-left).

## Cost

You can receive and send mail for free.

| Task | Service | Price |
| --- | --- | --- |
| Receive | Cloudflare Email Routing | Free |
| Send | Resend | Free tier: 3,000 emails a month |
| Send | Amazon SES | Free tier |
| Send | Cloudflare Email Sending | Needs the $5/month Paid Workers plan |

New Amazon SES accounts start in a sandbox. Ask AWS for production access to lift it. Prices change, so check [Resend](https://resend.com/pricing), [Amazon SES](https://aws.amazon.com/ses/pricing/) and [Cloudflare](https://developers.cloudflare.com/workers/platform/pricing/).

## Deploy to Cloudflare

You need:

- A Cloudflare account with your domain on it.
- A Cloudflare API token for `CF_TOKEN` (**required**) with these permissions:
  - All accounts: Email Sending:Edit, DNS Settings:Edit, Email Routing Addresses:Edit
  - All zones: DNS Settings:Edit, Email Routing Rules:Edit, Zone Settings:Edit, DNS:Edit

Steps:

1. Clone this repository and inspect `wrangler.jsonc` (keep the Worker name `kailymail` unless you also update `WORKER_SELF_REFERENCE` and `CF_EMAIL_WORKER_NAME`).
2. Create the D1 database (`kailymail-db`), R2 bucket (`kailymail-storage`), and queues (`kailymail-inbound`, `kailymail-outbound`, `kailymail-agent`), then run `npm install && npm run deploy`.
3. Add your `CF_TOKEN` as a Worker secret (`npx wrangler secret put CF_TOKEN`).
4. Open the app at `/setup` and create your admin account.
5. Add a domain from the same Cloudflare account.
6. Create your first mailbox and send it a test message.

Details: [Cloudflare guide](docs/deploy-cloudflare.md). Problems: [troubleshooting](docs/troubleshooting.md).

## Self-host with Docker

Runs as one container on any server, with SQLite and local files.

```bash
cp .env.docker.example .env.docker
docker compose up -d --build
```

Edit `.env.docker` first to set how mail is received and sent. To skip the build, use the prebuilt image: `docker compose -f docker-compose.image.yml up -d`.

Next: [self-hosting guide](docs/deploy-docker.md).

## Deploy to Vercel

See [Vercel guide](docs/deploy-vercel.md) to deploy your repository with `CRON_SECRET` configured.

| Need | Options |
| --- | --- |
| Database | A hosted one, such as Turso from the Vercel Marketplace |
| Storage | Vercel Blob (**must be private**; check the [free limits](docs/deploy-vercel.md#storage)), AWS S3 or Backblaze B2 |
| Queues | Vercel Queues (beta) |
| Receiving mail | [Email relay Worker](deploy/cloudflare-email-relay/README.md), Resend or Amazon SES |

The Hobby plan is for non-commercial use. After deploying, add the database and storage, then start the [five-minute schedule](docs/deploy-vercel.md#five-minute-schedule). Keep the database in the same region as the functions, or [first setup](docs/deploy-vercel.md#first-setup) can take many minutes.

Next: [Vercel guide](docs/deploy-vercel.md).

## Deploy with an AI agent

Paste this into an AI agent that has terminal access (Claude Code, Codex, Cursor and similar):

```text
Install KailyMail for me on my Cloudflare account from this checkout.

1. Read README.md, docs/deploy-cloudflare.md and wrangler.jsonc first.
2. Ask me for my Cloudflare account ID and two API tokens, using a secret input:
   a deploy token (for Wrangler) and a runtime token (the Worker secret CF_TOKEN).
   Never print them, commit them, or pass them as command arguments.
3. Keep the Worker name exactly "kailymail". Create or reuse the D1 database
   "kailymail-db", the R2 bucket "kailymail-storage", and the queues "kailymail-inbound",
   "kailymail-outbound" and "kailymail-agent".
4. Install dependencies, run `npm run deploy`, and set CF_TOKEN as a Worker secret.
   Do not run remote database migrations yourself. The /setup page does that.
5. Give me the app URL and anything I still need to do. I will open /setup, create
   the admin account and connect my domain.
```

Token permissions: [deployment guide](docs/deploy-cloudflare.md#deploy-with-an-ai-coding-agent).

## Local development

```bash
cp .dev.vars.example .dev.vars
npm install
npm run db:migrate:local
npm run dev
```

Add your Cloudflare credentials to `.dev.vars`, then open [localhost:3000](http://localhost:3000).

| Command | What it does |
| --- | --- |
| `npm run db:seed` | Load sample data (the app must be running) |
| `npm run build` | Build the Worker |
| `npm run deploy` | Build and deploy |
| `npm run lint` | Lint |

A schema change needs a migration for each database type. See [migrations](docs/databases.md#migrations).

## Documentation

### Using KailyMail

- [Getting started](docs/usage/getting-started.md)
- [Writing and sending email](docs/usage/email.md)
- [Organizing your mail](docs/usage/organize.md)
- [Contacts](docs/usage/contacts.md)
- [Calendar](docs/usage/calendar.md)
- [Booking pages](docs/usage/booking.md)
- [Drive](docs/usage/drive.md)
- [Account security](docs/usage/account-security.md)
- [Mail apps](docs/usage/mail-apps.md)
- [Managing people and mailboxes](docs/usage/admin-users.md)
- [Backup and restore](docs/usage/admin-backups.md)

### Setup and reference

- [Deployment and configuration](docs/deployment.md)
- [Deploying to Cloudflare](docs/deploy-cloudflare.md)
- [Self-hosting with Docker](docs/deploy-docker.md)
- [Deploying to Vercel](docs/deploy-vercel.md)
- [Databases](docs/databases.md)
- [Sending and receiving providers](docs/providers.md)
- [Cloudflare mail](docs/provider-cloudflare.md)
- [Resend](docs/provider-resend.md)
- [Amazon SES](docs/provider-ses.md)
- [Troubleshooting](docs/troubleshooting.md)
- [Importing from Google Takeout](docs/import.md)
- [Email assistant and MCP](docs/email-assistant-and-mcp.md)
- [Spam protection](docs/spam-protection.md)
- [Promotions and subscriptions](docs/promotions.md)
- [Bounce and complaint suppression list](docs/deliverability.md)
- [DMARC aggregate reports](docs/dmarc-reports.md)
- [MTA-STS and TLS reports](docs/mta-sts.md)
- [Security notes](docs/security.md)
- [API and integrations](docs/api.md)
- [Interface languages](docs/localization.md)

## License & Attribution

KailyMail is free software licensed under the **GNU Affero General Public License v3.0 (GNU AGPL-3.0)**. See [LICENSE](LICENSE).

**Notice of Modification (GNU AGPL-3.0 §5(a) & §13):**
KailyMail is a modified derivative work based on **kailymail** (Copyright © 2026 Vaibhav Katariya, upstream: <https://github.com/VaibhavKatariya/kailymail>), modified and rebranded for KailyMail with self-hosted feature availability enabled and upstream auto-update/licensing/sponsor elements removed. In accordance with GNU AGPL-3.0 §13, the complete corresponding source code of this modified version is made available from the repository hosting this deployment.
