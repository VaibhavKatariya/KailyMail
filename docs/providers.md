# Sending and receiving providers

Choose which service carries mail, **per domain**, separately for receiving and sending. For admins who add or move domains.

| | Cloudflare | Resend | Amazon SES | Brevo | External SMTP (Node / Vercel) |
| --- | --- | --- | --- | --- | --- |
| **Receiving** | Email Routing (default) | `email.received` webhook | S3 + SNS notification | — (sending only) | Built-in port 25 SMTP listener (Node/Docker) or Email Routing relay |
| **Sending** | Cloudflare Email Sending (`send_email` on Paid Workers, or REST API off Workers) | Resend API (`RESEND_API_KEY`) | SESv2 API (`AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_REGION`) | Brevo v3 API (`BREVO_API_KEY`) | `SMTP_URL` (`smtps://` or `smtp://` with STARTTLS) |

Your mail data stays in your own database and file storage. DNS stays on Cloudflare in every combination when KailyMail manages it via `CF_TOKEN`. A domain can be receive-only or send-only (**Not selected**).

## Platform notes and limitations

- **Cloudflare `send_email` binding requires a Paid Workers plan.** When KailyMail runs on Cloudflare Workers, selecting **Cloudflare** for outbound mail uses the `EMAIL` (`send_email`) binding, which requires a Paid Workers plan. On the Cloudflare Free Workers plan, configure **Resend**, **Amazon SES**, or **Brevo** per domain instead.
- **External SMTP (`SMTP_URL`) on Node/Docker and Vercel.** Self-hosted Node/Docker and Vercel deployments can route outbound mail through any SMTP relay (such as Amazon SES SMTP, Postmark, Mailgun, or Postfix) by setting `SMTP_URL=smtps://user:pass@smtp.example.com:465`. When `SMTP_URL` is set on Node/Docker or Vercel, the **Cloudflare** sending option sends via that SMTP relay instead of Cloudflare's REST API. `SMTP_URL` is not used on Cloudflare Workers.
- **IMAP import is Workers-specific.** Importing mail from an external IMAP server uses `cloudflare:sockets` and is only available on Cloudflare Workers.

## Providers

- [Cloudflare](provider-cloudflare.md)
- [Resend](provider-resend.md)
- [Amazon SES](provider-ses.md)
- [Brevo](provider-brevo.md)

## Set up a provider

1. Open **Admin → Domains** and expand the domain.
2. Under **Setup receiving email** or **Setup sending email**, switch on a provider card.
3. Enter its credentials (for Resend, Amazon SES, or Brevo, or set `RESEND_API_KEY` / `AWS_*` / `BREVO_API_KEY` as environment variables).
4. Press **Setup** in the card.
5. Wait for the green check. An amber triangle means setup is incomplete.

> The switch only selects a provider. **Setup** changes DNS. You can prepare a new provider while the old one still works.

### When adding a domain

**New domain** asks **Receive mail with** and **Send mail with**: Cloudflare, Resend, Amazon SES, Brevo (sending only) or Not selected. Only the Cloudflare choice enables Email Routing or the sending subdomain. For Resend, SES or Brevo, finish on the domain page. The API fields are `receivingProvider` and `sendingProvider` ([API](api.md#domain-management)).

## Switch receiving provider

Only one service can own a domain's MX records. Setup shows the existing records and asks you to confirm.

> **Warning:** After you confirm, the previous service stops receiving mail for the domain.

Per-address Cloudflare routes exist only for Cloudflare receiving. They are recreated if you set Cloudflare up again.

## Clean up the old provider

An unselected provider that still has configuration shows **Clean up**. Each provider page lists what it removes.

## Differences from Cloudflare

| Area | Resend and SES |
| --- | --- |
| Routing rules | Reject rules drop the message; domain forward rules do nothing. Other rules, spam filtering and webhooks work. |
| Large attachments | Sent directly within the admin's limit; over 20 MB they become download links. (Cloudflare switches to links to stay under 5 MiB.) The limit can reach 50 MB on Docker; 25 MB on Workers. |
| Incoming size | Over 25 MiB or the attachment limits: dropped |

## Related

- [Cloudflare deployment](deploy-cloudflare.md)
- [Suppression list for bounces and complaints](deliverability.md) (off by default)
- [Troubleshooting](troubleshooting.md)
- [API](api.md)
