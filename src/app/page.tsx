import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { heroMessages, sidebarItems } from "./utils";
import { Inbox, Mail, Search } from "@/components/icons";
import { getServerTranslator } from "@/lib/i18n/server";
import { getCurrentUser } from "@/lib/auth/cookies";
import { getEnv } from "@/lib/cloudflare";
import { LanguageSelector } from "@/components/language-selector";
import { getHomeBranding } from "./home-server-utils";
import { HomeAuthProvider } from "./home-auth";
import { HomeHeaderActions } from "./home-header-actions";
import { HomeHeroActions } from "./home-hero-actions";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getHomeBranding();
  return {
    title: branding.appName,
    icons: { icon: branding.hasCustomIcon ? "/api/branding/icon" : "/icon-96.png" },
  };
}

export default async function HomePage() {
  const [branding, t, sessionUser] = await Promise.all([
    getHomeBranding(),
    getServerTranslator(),
    // A session lookup failure must not take down the public landing page.
    getCurrentUser(getEnv()).catch(() => null),
  ]);
  // Signed-in users skip the landing page; the inbox restores their last-used mailbox.
  if (sessionUser && !sessionUser.disabled) redirect("/inbox");

  // Render the signed-in account from the server response so the header does not
  // wait for hydration and an /api/auth/me round trip before showing it.
  const initialUser = sessionUser
    ? {
        id: sessionUser.id,
        email: sessionUser.email,
        name: sessionUser.name,
        role: sessionUser.role,
        hasAvatar: !!sessionUser.avatarKey,
        calendarEnabled: sessionUser.calendarEnabled,
        driveEnabled: sessionUser.driveEnabled,
      }
    : null;

  return (
    <HomeAuthProvider initialUser={initialUser}>
    <div className="safe-area min-h-dvh bg-canvas text-fg">
      <header className="border-b border-line bg-canvas">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="flex items-center gap-3"
            aria-label={t("home.homeLabel", { app: branding.appName })}
          >
            <img src={branding.hasCustomIcon ? "/api/branding/icon" : "/icon-96.png"} height={28} width={28} alt="" className="rounded-md" />
            <span className="hidden text-base font-semibold tracking-tight text-fg sm:inline">
              {branding.appName}
            </span>
          </Link>

          {/* <nav className="hidden items-center gap-6 text-sm font-medium text-neutral-600 md:flex">
					{landingNavItems.map((item) => (
						<a key={item.href} href={item.href} className="transition-colors hover:text-neutral-950">
							{item.label}
						</a>
					))}
				</nav> */}

          <div className="flex items-center gap-2">
            <div className="hidden sm:block">
              <LanguageSelector variant="text" />
            </div>
            <HomeHeaderActions />
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div aria-hidden="true" className="hero-mesh pointer-events-none absolute inset-0" />
          <div className="relative mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 pb-16 pt-12 sm:px-6 md:pt-20 lg:grid-cols-[0.86fr_1.14fr] lg:px-8">
            <div className="flex max-w-2xl flex-col justify-center">
              <p className="mb-6 text-eyebrow">
                {t("home.badge")}
              </p>
              <h1 className="max-w-[12ch] text-5xl font-semibold leading-none tracking-[-0.05em] text-fg sm:text-6xl lg:text-7xl">
                {t("home.headline")}
              </h1>
              <p className="mt-6 max-w-xl text-base leading-7 text-fg-body sm:text-lg">
                {t("home.subheadline")}
              </p>
              <HomeHeroActions />
            </div>

            <div className="relative min-h-[520px] overflow-hidden rounded-xl border border-line bg-surface shadow-floating">
              <div className="grid h-full min-h-[520px] grid-cols-[176px_1fr] bg-surface">
                <aside className="hidden flex-col gap-1 border-r border-line bg-canvas px-3 py-4 sm:flex">
                  <div className="mb-3 flex items-center gap-2.5 px-2.5 text-fg">
                    <Inbox className="h-4 w-4 text-fg-muted" />
                    <span className="text-sm font-semibold tracking-tight">{t("home.mockMail")}</span>
                  </div>
                  <div className="mb-3 flex h-9 w-full items-center justify-center gap-2 rounded-md bg-primary px-3 text-xs font-medium text-on-fill">
                    <Mail className="h-3.5 w-3.5" />
                    {t("navigation.compose")}
                  </div>
                  {sidebarItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.labelKey}
                        className={`flex h-8 items-center justify-between rounded-md px-2.5 text-xs font-medium transition-colors ${
                          item.active
                            ? "bg-surface-muted text-fg"
                            : "text-fg-body"
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4 text-fg-muted" />
                          {t(item.labelKey)}
                        </span>
                        {item.count && (
                          <span className="font-mono text-xs text-fg-muted">
                            {item.count}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </aside>

                <div className="col-span-2 flex min-w-0 flex-col bg-surface sm:col-span-1">
                  <div className="flex h-14 items-center gap-3 border-b border-line bg-surface px-4">
                    <div className="flex h-9 flex-1 items-center gap-2.5 rounded-md border border-line bg-canvas px-3 text-fg-muted">
                      <Search className="h-4 w-4 shrink-0" />
                      <span className="text-sm">{t("search.mail")}</span>
                    </div>
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface-subtle text-fg">
                      <Mail className="h-4 w-4" />
                    </div>
                  </div>

                  <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-surface">
                    <div className="flex h-12 items-center justify-between border-b border-line px-5">
                      <div className="flex items-center gap-2.5">
                        <h2 className="text-sm font-semibold tracking-tight text-fg">
                          {t("home.mockPriority")}
                        </h2>
                        <span className="rounded-md border border-line bg-surface-subtle px-2 py-0.5 font-mono text-xs text-fg-muted">
                          18
                        </span>
                      </div>
                      <span className="hidden font-mono text-xs text-fg-muted md:inline">
                        {t("home.mockUpdated")}
                      </span>
                    </div>
                    <div className="divide-y divide-line-subtle">
                      {heroMessages.map((message, index) => (
                        <div
                          key={message.sender}
                          className="grid min-h-14 grid-cols-[16px_minmax(112px,170px)_1fr_auto] items-center gap-3 px-5 text-sm transition-colors hover:bg-canvas-hover"
                        >
                          <span
                            aria-hidden="true"
                            className={`h-2 w-2 rounded-full ${
                              index < 2 ? "bg-accent" : "bg-line-strong"
                            }`}
                          />
                          <span className="truncate font-medium text-fg">
                            {message.sender}
                          </span>
                          <span className="truncate text-fg-muted">
                            <span className="font-medium text-fg">
                              {t(message.subjectKey)}
                            </span>
                            <span className="hidden text-fg-muted md:inline">
                              {" "}
                              — {t(message.previewKey)}
                            </span>
                          </span>
                          <span className="rounded-md border border-line bg-surface-subtle px-2 py-0.5 font-mono text-xs text-fg-secondary">
                            {t(message.badgeKey)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* <section id="workflow" className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 pb-16 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:px-8">
					<div id="api" className="rounded-[1.75rem] bg-white p-6 shadow-sm shadow-neutral-200/50">
						<div className="mb-6 flex items-center justify-between gap-4">
							<div>
								<p className="text-sm font-semibold text-blue-700">Operational view</p>
								<h2 className="mt-1 text-2xl font-semibold tracking-tight">From DNS to delivery in one place.</h2>
							</div>
							<Clock3 className="hidden h-6 w-6 text-neutral-400 sm:block" />
						</div>
						<div className="grid gap-4 sm:grid-cols-3">
							{inboxStats.map((stat) => (
								<div key={stat.label} className="border-t border-neutral-200 pt-4">
									<p className="no-font-mono text-2xl font-semibold text-neutral-950">{stat.value}</p>
									<p className="mt-1 text-sm text-neutral-500">{stat.label}</p>
								</div>
							))}
						</div>
					</div>

					<div id="domains" className="rounded-[1.75rem] bg-white p-6 shadow-sm shadow-neutral-200/50">
						<p className="text-sm font-semibold text-blue-700">Delivery signals</p>
						<div className="mt-5 space-y-4">
							{deliverySignals.map((signal) => (
								<div key={signal} className="flex items-center gap-3 text-sm font-medium text-neutral-700">
									<CheckCircle2 className="h-5 w-5 text-blue-600" />
									<span>{signal}</span>
								</div>
							))}
						</div>
					</div>
				</section> */}
      </main>
    </div>
    </HomeAuthProvider>
  );
}
