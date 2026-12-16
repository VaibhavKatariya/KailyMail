# Upstream Cherry-Pick Sync Ledger

Tracking selective cherry-picks and ports from `upstream` (`https://github.com/coworkinc/mailflare.git`) into KailyMail (`origin`: `https://github.com/VaibhavKatariya/KailyMail.git`).

- **Last checked upstream commit:** `7c395987`
- **Last checked date:** `2026-12-16`
- **Skill runbook:** [../../.agents/skills/upstream-cherry-pick/SKILL.md](../../.agents/skills/upstream-cherry-pick/SKILL.md)

## Next Session Start Command

```bash
git fetch upstream
git log --no-merges --reverse --oneline 7c395987..upstream/main
```

---

## Sync History

### Session 2026-12-16 — Range `25f2bf36..7c395987`

#### Picked & Adapted

| Upstream SHA | Upstream Summary | Status | KailyMail Commit | Notes |
| --- | --- | --- | --- | --- |
| `d9683af8` | Fix avatar uploads in Safari and iOS | Picked | `f2e5aa41` | Added WebKit PNG/JPEG canvas fallback and tests (`tests/avatar-upload-webp-fallback.test.mjs`). |
| `665d059e` | Remove extra side padding around the assistant input | Picked | `e0566a87` | Removed `px-3` in `src/components/agent/agent-panel.tsx`. |
| `7c395987` | Default Promotions to `"show"` on new accounts/mailboxes + `Table`/`TableAction` | Adapted (partial) | `e0566a87`, `bb0e80b2` | Extracted `setDefaultPromotions` + `Table`/`TableAction` pattern; skipped settings/navigation plugin rework. |
| `ca3aad12` | Add Send as: verified outside addresses per user | Adapted | `bb0e80b2` | Adapted for KailyMail built-ins (`Brevo` DNS support added alongside Resend/SES, `KAILYMAIL_ENCRYPTION_KEY`, `nodemailer` + `cloudflare:sockets` SMTP, 3-dialect migrations, backup list updates, semantic `@/design-system` tokens, and `tests/send-as.test.mjs`). |

#### Skipped

| Upstream Range / SHA | Summary | Reason Skipped |
| --- | --- | --- |
| `54684d9f..c3a22921`, `f95c2e6f`, `40a77878`, `db412e1c`, `44ad051e` | Plugin SDK extraction (`coworkinc/plugin-*`, `mailflare.config.json`, splitting Calendar/Drive/Bookings/Contacts/Resend/SES/DB drivers) | KailyMail preserves a single self-contained deployment without external `coworkinc` plugin packages. |
| `b60bb381`, `51c82fec`, `94c00f37`, `8bfcb804`, `027a5c8d` | `coworkinc/mailflare` release/update checks & Docker plugin image | Specific to upstream distribution/update pipeline. |
| `dd8d20c5` | Calls app on Cloudflare RealtimeKit | Not needed now; requires Cloudflare RealtimeKit setup and ties into upstream app extraction. |
| `7cab7fbd`, `baf94cf1` | Multi-account external IMAP folders & Sent copy | Tightly coupled to upstream external-account plugin extraction refactor. |
| `fdfcea0c`, `13f5acfc` | Open inbox message 404 / welcome sign-out lint | Already fixed (`inbox/[messageId]/page.tsx`) or file does not exist (`welcome-sign-out.tsx`) in KailyMail. |
