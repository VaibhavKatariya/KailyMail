# Brevo

Send a domain's outgoing mail through Brevo (`api.brevo.com/v3`). Brevo is a sending-only provider; keep Cloudflare Email Routing, Resend, or Amazon SES for receiving if needed.

## Prerequisites

- A Brevo v3 API key (**SMTP & API → API Keys** in Brevo).
- A domain on Cloudflare DNS and [`CF_TOKEN`](deploy-cloudflare.md#1-create-cf_token) (or add the DNS records manually where your DNS is hosted).

## Set up

1. Open **Admin → Domains** and expand the domain.
2. Under **Sending email**, switch on **Brevo**.
3. Save your Brevo v3 API key (or set `BREVO_API_KEY` in the environment). Only the primary admin can change the saved key.
4. Click **Setup** in the Brevo card. KailyMail registers the domain in Brevo, writes the `brevo-code` TXT, DKIM TXT (`mail._domainkey`), and `_dmarc` (only if missing) records to Cloudflare DNS, and requests authentication.
5. Wait for DNS propagation, then click **Verify** if needed. Once authenticated, use **Test** to send a confirmation message.

## Configuration

| Variable | Purpose |
| --- | --- |
| `BREVO_API_KEY` | Brevo v3 API key (takes precedence over the key saved in Admin → Domains) |
| `BREVO_BASE_URL` | Optional Brevo API v3 base URL override (default `https://api.brevo.com/v3`) |

**Environment variables take precedence over keys saved in the app.** Saved keys are stored as plain text in the database, so protect your backups.

## Clean up

Removes the domain from Brevo and deletes Brevo's verification (`brevo-code`) and DKIM DNS records from Cloudflare (existing DMARC policies are preserved).

## Related

- [All providers](providers.md)
