# Upstream Cherry-Pick Sync Ledger

Tracking selective cherry-picks and ports from `upstream` (`https://github.com/coworkinc/mailflare.git`) into KailyMail (`origin`: `https://github.com/VaibhavKatariya/KailyMail.git`).

- **Last checked upstream commit:** `234d85e3`
- **Last checked date:** `2026-12-31`
- **Skill runbook:** [../../.agents/skills/upstream-cherry-pick/SKILL.md](../../.agents/skills/upstream-cherry-pick/SKILL.md)

## Next Session Start Command

```bash
git fetch upstream
git log --no-merges --reverse --oneline 234d85e3..upstream/main
```

---

## Sync History

### Session 2026-12-31 — Range `6bd59fee..234d85e3` (`v0.7.1`–`v0.7.4`)

#### Picked & Adapted

| Upstream SHA | Upstream Summary | Status | KailyMail Commit | Notes |
| --- | --- | --- | --- | --- |
| `efb6473f` | Fix self-hosted server bundle resolving `next/headers` | Picked | `672f59f2` | Added `next-headers` esbuild resolve plugin and `AsyncLocalStorage` banner in `scripts/build-server.mjs`. Verified `node scripts/build-server.mjs`. |
| `d770211a` | Fix realtime WebSocket closed by Next on the Node server (#614) | Picked | `0b087d55` | Passed non-listening `nextUpgrades` `httpServer` into `next(...)` in `server/index.ts` and added `tests/node-realtime-next-upgrade.test.mjs`. |
| `c68fece9` | Put the web manifest link in `<head>` so Android installs use it (#611) | Picked | `6d0f3aa6` | Added `<link rel="manifest" href="/manifest.webmanifest" />` inside `<head>` in `src/app/layout.tsx`. |
| `457aa61d` | Allow range selection in the message row props | Picked | `3ea7464e` | Added optional `range?: boolean` parameter to `MessageListRowProps.onSelectedChange` in `src/components/messages/types.d.ts`. |
| `75529045` | Find missing DNS records in Cloudflare zone (backend subset) | Adapted (partial) | `b7316869` | Added `inZone?: boolean` to `src/lib/domains/dns-audit.ts` and `markRecordsInZone` in `src/lib/domains/dns-view.ts`. Skipped `use-domain-dns.ts` toasts (file belongs to deferred `67d5f759` domain page rework). |
| `4ae7b581` | Add text size, date and time format settings | Adapted (partial) | `6e6703a1` | Added `src/components/text-size-utils.ts` (`kailymail-text-size`), bootstrap script in `src/app/layout.tsx`, `kailymail-date-format`/`kailymail-time-format` in `src/lib/time/utils.ts`, `@/design-system` `Select` controls in `src/components/settings/appearance-settings.tsx`, and `en.json` keys. Kept `"system"` default theme (did not override past default to `"light"`). |
| `d253dbf8` | Share one table date format (`formatTableDate`) | Adapted (partial) | `968302a0` | Extracted `formatTableDate` in `src/lib/time/utils.ts` and reused it in `src/components/messages/utils.ts`. Skipped upstream table restyles coupled to plugin/admin rework. |

| `f1feb247`, `9704670a`, `0c9aaf0f` | Deliverability daily sending stats (`delivery_daily_stats`), manual blocking, webhook events API | Adapted | `5bc2a2c9` | Added `delivery_daily_stats` table + 3-dialect migrations (`0108`, `pg/0040`, `mysql/0040`) + `db:bundle`, updated backup lists, added `src/lib/deliverability/delivery-stats.ts`, wired `countDelivery` in `suppression.ts`/`send.ts`/`daily.ts`, added `GET /api/deliverability/[domainId]/sending`, `POST /api/deliverability/[domainId]/suppressions`, and `GET /api/webhooks/events` (with `?limit`/`?webhookId`). Verified 58/58 dialect & backup tests. Skipped upstream plugin-wrapper pages. |
| `67d5f759` (additive subset), `75529045` (toasts) | Per-domain `/domains/[domain]` route, `useDomainList`/`useDomainDns` hooks with DNS setup/recheck toasts, `Table` `divided`/`stickyHeader` | Adapted | `27578bce` | Preserved KailyMail's built-in `/domains` page (with Brevo, `TrackingHostSection`, `ProviderSetupGate`) and added `/domains/[domain]/page.tsx`, `use-domain-list.ts`, `use-domain-dns.ts` (with `75529045` toasts), `domains.record*` i18n keys, and `Table` `divided`/`stickyHeader`. |

#### Deferred (Large / Optional Ports — awaiting approval)

| Upstream Range / SHA | Summary | Notes |
| --- | --- | --- |
| `2d69b8a1` | Back up every table dynamically and pick apps instead of table groups | Incompatible with KailyMail's pluginless architecture (`owned-tables.ts`/`catalog.available` do not exist) and reverses `AGENTS.md`'s strict `BACKUP_TABLES`/`BACKUP_TABLE_GROUPS` coverage rule. Requires explicit override approval if desired. |
| `67d5f759` (full list rewrite), `f30b5455` | Replace `/domains` expandable cards with table list + plugin Worker-hostname support | Kept KailyMail's existing `/domains` list intact to preserve Brevo, `TrackingHostSection`, and `ProviderSetupGate` workflows; `dnsCheckIgnored` column does not exist in KailyMail. |

#### Skipped

| Upstream Range / SHA | Summary | Reason Skipped |
| --- | --- | --- |
| `58659cca` | Pass `SYSTEM_EMAIL_FROM`, `SMTP_*`, `IMAP_*` env vars to Node runtime | KailyMail does not reference `SYSTEM_EMAIL_FROM`, `SMTP_HOST`, or `IMAP_HOST` in `src/`. |
| `09bf3251` | Fix type error in send-as settings (`DnsRecordTable` `rowClassName`) | KailyMail's `DnsRecordTable.tsx` still accepts `rowClassName?: string`. |
| `4ff0217d` | Change upstream license to MIT | Do not alter KailyMail's license without explicit approval. |
| `f03b0d9d`, `f99bf544`, `8e532818`, `9d3fb5e7`, `2f80be06`, `7e4001f4`, `c92775af`, `24e25684` | Plugin SDK 1.1–1.4 / `extensions/` / core mail extraction | KailyMail preserves built-in monolithic architecture without external plugins. |
| `21e714b1`, `a6b00ef6` | License key activation / Paymug plan priority | Not used in KailyMail. |
| `0b1ccab8`, `4277d1ba`, `7da7304e`, `d70071c8`, `ab5c561b` | Admin layout/nav/i18n tweaks | Coupled to upstream plugin/admin rework. |
| `f0ff1066`, `f6cab0dc`, `f4fc16ea`, `5ee2dfeb`, `55d1ede4`, `a4c853c2`, `f066ef46`, `234d85e3` | Releases, changelog, screenshots, docs/skills | Upstream release/docs updates only. |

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
| `09e6ae04` | Restore outbound failure, retry and agent account tools | Upstream lost these during plugin rebuild; KailyMail would need careful review/adaptation with Resend/SES if desired. |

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
| `ca3aad12` | Add Send as: verified outside addresses per user | Adapted | `bb0e80b2` | Adapted for KailyMail built-ins (`Resend`/`SES` DNS support, `KAILYMAIL_ENCRYPTION_KEY`, `nodemailer` + `cloudflare:sockets` SMTP, 3-dialect migrations, backup list updates, semantic `@/design-system` tokens, and `tests/send-as.test.mjs`). |

#### Skipped

| Upstream Range / SHA | Summary | Reason Skipped |
| --- | --- | --- |
| `54684d9f..c3a22921`, `f95c2e6f`, `40a77878`, `db412e1c`, `44ad051e` | Plugin SDK extraction (`coworkinc/plugin-*`, `mailflare.config.json`, splitting Calendar/Drive/Bookings/Contacts/Resend/SES/DB drivers) | KailyMail preserves a single self-contained deployment without external `coworkinc` plugin packages. |
| `b60bb381`, `51c82fec`, `94c00f37`, `8bfcb804`, `027a5c8d` | `coworkinc/mailflare` release/update checks & Docker plugin image | Specific to upstream distribution/update pipeline. |
| `dd8d20c5` | Calls app on Cloudflare RealtimeKit | Not needed now; requires Cloudflare RealtimeKit setup and ties into upstream app extraction. |
| `7cab7fbd`, `baf94cf1` | Multi-account external IMAP folders & Sent copy | Tightly coupled to upstream external-account plugin extraction refactor. |
| `fdfcea0c`, `13f5acfc` | Open inbox message 404 / welcome sign-out lint | Already fixed (`inbox/[messageId]/page.tsx`) or file does not exist (`welcome-sign-out.tsx`) in KailyMail. |
