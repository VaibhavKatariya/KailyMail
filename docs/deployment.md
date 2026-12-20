# Deployment and configuration

Pick a platform, then use this page to configure file storage, database migrations, updates, and rollbacks. KailyMail enables all Professional and Team features out of the box without license keys or external license activation.

## Platforms

- [Cloudflare](deploy-cloudflare.md)
- [Docker](deploy-docker.md)
- [Vercel](deploy-vercel.md)

## Platform differences at a glance

- **Cloudflare `send_email` binding requires a Paid Workers plan.** On the Cloudflare Workers Free plan, use [Resend](provider-resend.md), [Amazon SES](provider-ses.md) or [Brevo](provider-brevo.md) (sending only) for outbound mail. Self-hosted Docker/Node and Vercel deployments can also use an external SMTP relay (`SMTP_URL`) or Cloudflare Email Sending over REST (`CF_ACCOUNT_ID` + `CF_TOKEN`).
- **IMAP import is Workers-specific.** Direct IMAP mailbox import uses `cloudflare:sockets` and runs only on Cloudflare Workers, not on Node/Docker or Vercel.

## Object storage: R2, Backblaze B2 or AWS S3

All files (raw mail, attachments, Drive, avatars, branding icons, JMAP uploads, backups) live in one bucket. The default on Cloudflare Workers is the `BUCKET` R2 binding (`kailymail-storage`) in `wrangler.jsonc`.

**Backblaze B2.** Set all four, as Worker secrets or in `.dev.vars` locally:

| Variable | Example | Purpose |
| --- | --- | --- |
| `B2_KEY_ID` | `004abc...` | Application key ID |
| `B2_APPLICATION_KEY` | `K004...` | Application key secret |
| `B2_BUCKET` | `kailymail-storage` | Bucket name |
| `B2_ENDPOINT` | `s3.us-west-004.backblazeb2.com` | S3-compatible endpoint from the bucket page; sets the region |

```bash
npx wrangler secret put B2_KEY_ID
npx wrangler secret put B2_APPLICATION_KEY
npx wrangler secret put B2_BUCKET
npx wrangler secret put B2_ENDPOINT
```

**AWS S3.** Set `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`. The two keys fall back to `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`, so one IAM user can serve SES and storage. The user needs `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` and `s3:AbortMultipartUpload` on `arn:aws:s3:::<bucket>/*`.

Rules:

- **Switching does not copy data.** Copy existing objects first, with the same keys (for example with `rclone`). Otherwise old mail, attachments and Drive files show as missing.
- If B2 and S3 are both set, B2 wins.
- A complete set replaces R2 everywhere. A partial set keeps R2 and is reported by `GET /api/v1/storage`. The R2 binding can stay.
- Keep the bucket private, in the named region. Use a key limited to that bucket with read and write access.
- Set a lifecycle rule that keeps only the last version and deletes unfinished large files after a few days.
- Drive uploads buffer one 64 MB part at a time. B2 and S3 require at least 5 MB for every part but the last.

Test storage with `POST /api/v1/storage` (admin key with the `storage` scope) or the `manage_storage` MCP tool with `action: "test"`. It writes, reads and deletes a small object.

## Updating and rolling back KailyMail

### Upgrading

- **Cloudflare Workers:** Pull or merge the latest changes in your repository and deploy with `npm run deploy`, then open **Admin → Settings** to apply any pending database migrations (or run `npm run db:migrate:remote` for recovery).
- **Docker / Node:** Pull the new source or image tag and restart the container (`docker compose up -d --build`); the self-hosted server applies pending migrations automatically at startup.
- **Vercel:** Redeploy the updated branch and apply any pending migrations from **Admin → Settings**.

### Rolling back

- **Cloudflare Workers:** Run `npx wrangler rollback` (or inspect versions with `npx wrangler versions list` and promote a prior version with `npx wrangler versions deploy`). Keep database migrations additive so a previous code version continues to work against the current schema.
- **Docker:** Pin the previous `sha-<commit>` image tag or check out the earlier Git commit and rebuild (`docker compose up -d --build`).
- **Vercel:** Promote the previous deployment in the Vercel dashboard.
- **Database recovery:** If a restore or migration fails and the admin UI cannot load, restore a JSON backup from object storage via `/backup-recovery` using `BACKUP_RECOVERY_SECRET`.

### Database migrations

Deploying and migrating on Cloudflare Workers are separate steps.

- If your Cloudflare deploy command contains `wrangler d1 migrations apply DB --remote`, remove it and use `npm run deploy`.
- Each migration runs in one batch. On failure it is rolled back, the filename is shown, and you can retry.
- **Apply migrations soon after a deploy.** Incoming mail that needs a missing table or column is retried every 5 minutes, up to 12 times (about an hour). Other failures back off for up to about four hours. After the last attempt, the Worker copies the email to `dead/` and keeps the original for any delivered message that still references it. If the copy fails, Cloudflare sends the job to `kailymail-inbound-dlq`. Use the job’s `rawR2Key` to find the original and requeue it after fixing the problem. Cloudflare orphan cleanup keeps the original for at least 29 days, covering both queues’ retention windows.
- The self-hosted Node/Docker server applies migrations at startup, so it does not have this delay.

### Writing migrations (contributors)

- Add a new SQL file in `drizzle/migrations`, plus corresponding migrations in `drizzle/migrations-pg` and `drizzle/migrations-mysql`. Never edit an applied migration. See [databases](databases.md#migrations) for the three dialects.
- Build and dev commands bundle the files; `npm run db:bundle` does it on demand.
- New releases must work with the old schema until an admin migrates. Prefer additive changes, keep old columns for a while, and do not make sign-in or admin settings depend on a new column. Plan maintenance for incompatible changes.

## Related

- [Cloudflare deployment](deploy-cloudflare.md)
- [Troubleshooting](troubleshooting.md)
- [Providers](providers.md)
- [Databases](databases.md)
