# Upstream Cherry-Pick Sync Ledger

Tracking selective cherry-picks and ports from `upstream` (`https://github.com/coworkinc/mailflare.git`) into KailyMail (`origin`: `https://github.com/VaibhavKatariya/KailyMail.git`).

- **Last checked upstream commit:** `6bd59fee`
- **Last checked date:** `2026-12-23`
- **Skill runbook:** [../../.agents/skills/upstream-cherry-pick/SKILL.md](../../.agents/skills/upstream-cherry-pick/SKILL.md)

## Next Session Start Command

```bash
git fetch upstream
git log --no-merges --reverse --oneline 6bd59fee..upstream/main
```

---

## Sync History

### Session 2026-12-23 — Range `45e894a0..6bd59fee`

#### Picked & Adapted

| Upstream SHA | Upstream Summary | Status | KailyMail Commit | Notes |
| --- | --- | --- | --- | --- |
| `cd884f27` | Keep follow-up reminder updates within D1's parameter limit | Picked | `41210b1e` | Added `src/lib/follow-ups/status-utils.ts` batching `inArray` updates by `D1_MAX_BOUND_PARAMETERS - 1`, wired into `src/lib/follow-ups/service.ts` (including KailyMail's notification dispatch path), and added 101-row regression tests in `tests/follow-ups.test.mjs`. |
| `b58e31ec` | Validate revision pings in Worker and Node realtime handlers | Picked | `a1d41bbc` | Added `src/lib/realtime/ping-utils.ts` (`parseRevisionPing`), wired into `src/lib/realtime/hub.ts` and `server/runtime/realtime.ts`, and added unit test in `tests/node-realtime-socket-error.test.mjs`. |
| `93a36453` | Handle malformed core inputs and apply English plural fallback | Picked (partial) | `0e579fbf` | Added `decodeSessionCookie` in `src/lib/auth/session-cookie-utils.ts`, wired into `src/lib/auth/session.ts` and `src/lib/realtime/utils.ts`; guarded `request.json()`/`request.formData()` in account, avatar, branding, and domain routes; applied English plural fallback in `src/lib/i18n/utils.ts` with test in `tests/i18n.test.mjs`. Skipped `tests/core-input-validation.test.mjs` (upstream test depends on `license_settings`). |
| `e62f37e5`, `a3538667` | Design-system menu/toolbar options (`itemLayout`, `highlight`, `inset`, `menuEnd`, `footer`) | Adapted | `9d1b11dc` | Added `density="compact"`, `itemLayout="check"`, `highlight="neutral"`, `inset={false}`, `MenuAppearance` context in `dropdown-menu.tsx`; added `menu`/`submenu`/`menuEnd`/`footer` in `toolbar.tsx`; added `orientation` in `resize-handle.tsx`. |
| `c6aca83e` (UI subset) | Two-row reading layout & horizontal resize handle | Adapted | `35b253a8` | Added `ReadingLayout` (`columns`/`split`/`rows`) and `useReadingLayout()` (keeping `useTwoColumnReading` wrapper), updated `inbox-reading-layout-settings.tsx` with `Select`, wired `split` two-row layout and `message-list-height` horizontal `ResizeHandle` in `message-split-layout.tsx`, and added i18n strings. |
| `6e002115`, `5d47ab5a`, `5117df43` | Bulk account creation, Accounts actions menu, and MCP bulk account tools | Adapted | `0a936644` | Added `src/lib/accounts/{bulk-create,bulk-admin}.ts`, `src/app/api/accounts/bulk/route.ts`, `bulk_create_accounts`/`bulk_disable_accounts` MCP tools, `AccountsActionsMenu` (using `@/design-system`, disable/delete without SSO), `bulk-accounts-utils.ts`, `create-accounts-table.tsx`, Single/Bulk mode in `accounts/page.tsx`, and `tests/mcp-bulk-accounts.test.mjs`. No license gates or OIDC dependency. |

#### Deferred (Large / Optional Ports — awaiting approval)

| Upstream Range / SHA | Summary | Notes |
| --- | --- | --- |
| `70ff838a`, `54b19f0b`, `130030b7`, `d1f1709d` | Optional OpenID Connect (OIDC) sign-in & SSO status in Accounts | Requires 3-dialect migrations, backup table updates, OIDC routes/config, login/security settings UI, and `COWORKINC_` -> `KAILYMAIL_` env renaming. |
| `09e6ae04` | Restore outbound failure, retry and agent account tools | Upstream lost these during plugin rebuild; KailyMail would need careful review/adaptation with Brevo/Resend/SES if desired. |

#### Skipped

| Upstream Range / SHA | Summary | Reason Skipped |
| --- | --- | --- |
| `9b854988` | Update Mailflare skill guidance | Upstream `skills/` docs only. |
| `8b3d90eb` | Save Mailflare changes before Sheets canvas work | Upstream plugin/realtime snapshot commit. |
| `48498783` | Rename Add user account to New user and make dialogs white again | KailyMail `dialog.tsx` does not use `bg-canvas`; label rename deferred as minor copy preference. |
| `9be9f9ed` | Use neutral hover color in menus | KailyMail `components-nav.tsx` does not use `hover:bg-stone-200/60`; `updates-menu.tsx` does not exist. |
| `0e893083` | Rework admin pages: Updates views, sticky header and actions, menu styling | Tightly coupled to upstream `/updates` plugin store & licensing UI. |
| `0b2c0d70` | Fix fresh Cloudflare deploys and release 0.6.5 | Upstream `useTwoColumnReading` compat shim, pnpm lockfile removal, and version bump. |
| `c253ede6`, `d7628976`, `6bd59fee` | Pin upstream plugin versions and `tests/agent-email-tools.test.mjs` alias | `mailflare.config.json` and external plugins do not exist in KailyMail. |

### Session 2026-12-20 — Range `7c395987..45e894a0`

No security patches in this range.

#### Picked & Adapted

| Upstream SHA | Upstream Summary | Status | KailyMail Commit | Notes |
| --- | --- | --- | --- | --- |
| `af54acf9` | Fix lint/test failures and add plugin/license translations | Picked (partial) | `57db2e85` | Applied `if (cleaned)` guard in `src/lib/email/html.ts`. Skipped plugin/license translations, lint fixes, and `finishReason` change on code KailyMail doesn't have. |

#### Skipped

| Upstream Range / SHA | Summary | Reason Skipped |
| --- | --- | --- |
| `47398946` | Move plugin management to `/updates`, add `plugin-update.yml`, `in:updates` search scope | Coupled to upstream external plugin-store/updater architecture. |
| `100369dc` | DNS check ignore, agent tool routing, Business license plan, Paymug embed, plugin alias handling | License/Paymug/plugin alias skipped (not used in KailyMail). DNS check ignore and agent tool routing deferred for now (large/optional ports). |
| `58064bb7`, `1e016b0a` | Release version bumps (`0.7.0`, `0.6.2`) | Upstream release tags only. |
| `0bca0a00` | Add `publish` skill for upstream plugin store PRs | Upstream plugin store only. |
| `45e894a0` | Remove `nightmail` from `mailflare.config.json` | File does not exist in KailyMail. |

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
