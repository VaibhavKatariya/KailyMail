# Send as

Let people send mail from an address that is not a mailbox here, such as `me@other-domain.com`.

## Turn it on (admin)

- **Admin → General → Send as**: switch it on. There is nothing else to set.
- Code and DNS follow the provider your installation sends through today (the primary domain's, else the oldest domain that sends). If it cannot do them, only SMTP shows.
- Saving SMTP logins needs `KAILYMAIL_ENCRYPTION_KEY` on the server (or `MCP_ENCRYPTION_KEY` as a fallback).

## Add an address (everyone)

**Settings → Inbox → Send as → Add another address.** Enter the address, a name and an optional reply-to. The address is added as *not confirmed*; then pick how to verify it (only the ways your sending provider supports are shown):

| Way | What happens | Needs |
| --- | --- | --- |
| SMTP server | The address's own mail server (host, port, login) is tested. Mail then goes out through it. No other check. Always offered. | `KAILYMAIL_ENCRYPTION_KEY`; SMTP sockets/nodemailer support in the runtime |
| Verify email | A 6-digit code is emailed to the address (15 minutes, 5 tries). Offered when a system sender is available. It proves the inbox only: mail is sent through your sending provider, which may refuse an address it does not know, and then the send fails. | Configured sending domain for system mail |
| DNS records | The DNS records to add are listed under the address. If the domain's DNS is on this server's Cloudflare account, **Set up** adds them for you; otherwise **Get DNS records** shows them to add at your DNS host. **Check now** asks the provider to verify. The domain then shows on **Admin → Domains** with a `Send-as` tag. Nothing changes until you click. Only admins who can manage domains can use it; for everyone else it is greyed out with an "Admin only" badge. | A provider that sends for domains set up by DNS (`Resend`, `Amazon SES`, `Brevo`) |

Verified addresses show in the composer's From list on every mailbox the person can send from. An optional name and reply-to are added to each message.

## Notes

- A domain that already belongs to this installation cannot be added; use an alias.
- The `Send-as` domain only sends. Its MX records are not touched, so replies go wherever the domain's mail arrives today.
- Removing an address keeps its domain on the Domains page; remove the domain there when no longer needed.
- Built-in runtime support covers `code` (system email) and `dns` (`Resend`, `Amazon SES`, `Brevo`), plus direct SMTP (`cloudflare:sockets` on Cloudflare Workers, `nodemailer` on Node/Docker/Vercel).
- Users get at most 20 addresses and 5 DNS domains.
