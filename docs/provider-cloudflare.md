# Cloudflare mail

Receive with **Email Routing** (the default) and send with **Cloudflare Email Sending**. Set it up per domain.

## Prerequisites

- A domain on Cloudflare DNS and a [`CF_TOKEN`](deploy-cloudflare.md#1-create-cf_token).
- `CF_EMAIL_WORKER_NAME` matching the deployed Email Routing Worker (defaults to `kailymail` on Workers; set to `kailymail-email-relay` when using the standalone [email relay Worker](../deploy/cloudflare-email-relay/README.md) with Docker or Vercel).
- For sending on Cloudflare Workers: **Email Sending: Edit** permission on `CF_TOKEN` and a **Paid Workers plan** (required by Cloudflare's `send_email` binding). Free Workers plan deployments can send with [Resend](provider-resend.md), [Amazon SES](provider-ses.md) or [Brevo](provider-brevo.md) instead.
- For sending off Workers ([Docker](deploy-docker.md#sending-mail) or [Vercel](deploy-vercel.md)): set `CF_ACCOUNT_ID` and `CF_TOKEN` to send through Cloudflare's Email Sending REST API, or set `SMTP_URL` to send through an external SMTP relay.

## Set up

Follow the [setup steps](providers.md#set-up-a-provider) with the Cloudflare card. Creating a mailbox adds its Email Routing rule targeting `CF_EMAIL_WORKER_NAME` (default `kailymail`).

## Platform notes

- **Outbound `send_email` plan requirement:** On Cloudflare Workers, Cloudflare outbound mail uses the `EMAIL` (`send_email`) binding, which requires a Paid Workers plan.
- **IMAP import:** Importing existing mail over IMAP uses `cloudflare:sockets` and is only supported on Cloudflare Workers.

## Large attachments

Cloudflare caps a message at 5 MiB, so large files are sent as [download links](api.md#size-limits).

## Clean up

| Part | Clean up removes |
| --- | --- |
| Sending | The sending subdomain and its DNS |
| Receiving | Routing rules and MX; disables Email Routing if no other domain uses it |

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Token errors | [Error 9109](troubleshooting.md#cloudflare-error-9109-invalid-access-token), [error 10000](troubleshooting.md#cloudflare-error-10000-on-email-routing) |
| Mail not arriving | [Checklist](troubleshooting.md#inbound-mail-is-not-arriving) |

## Related

- [All providers](providers.md)
- [Cloudflare deployment](deploy-cloudflare.md)
