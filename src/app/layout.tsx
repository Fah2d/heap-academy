import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { AccountControl, accountLessons, guestInvitation } from "@/features/auth";
import { CoursesNavLink, SITE_ORIGIN } from "@/features/catalog";
import { AccountLessonsProvider, GuestInvitationProvider } from "@/features/progress";
import {
  fontVariables,
  LanguageSwitchLink,
  SiteBar,
  SiteFooter,
  SiteShell,
} from "@/features/shell";
import { CspNonceMeta } from "@/features/system";
import { documentAttributes } from "@/messages/locale";
import "@/ui/styles.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shell");
  return {
    metadataBase: new URL(SITE_ORIGIN),
    title: { default: t("productName"), template: t("titleTemplate") },
    description: t("description"),
  };
}

export const viewport: Viewport = {
  colorScheme: "dark",
};

// Every page renders per request, because the script policy's nonce exists
// only at request time and a prerendered page carries none
// (docs/spec/06-security-privacy.md section 5.2). scripts/check-static.mjs
// fails the build on any page that is still prerendered.
//
// The language comes from the proxy, which puts the locale of every localized
// address on the request; the admin area and the development pages are
// English (ADR-0035). It sets the document's `lang` and `dir`, the fonts, and
// the messages every client component reads. One root layout serves both
// languages, so a change of language loads a new document (the switch is a
// plain link).
//
// The invitation to save progress goes to a guest only (FR-AUTH-07). The
// layout already reads the visitor for the header, once per request, so the
// pages below it never read identity themselves. For the same reason it reads
// a signed-in learner's completed lessons, so pages are rendered with their
// progress (02-architecture.md section 10).
//
// The header's start comes from the `bar` slot (src/app/@bar): the workspace
// has its own compact bar there (docs/spec/03-experience.md section 4). The
// footer comes from the `footer` slot (src/app/@footer) the same way: the
// workspace has none (docs/spec/13-lesson-declutter-plan.md section 2.7).
// Next.js renders a not-found page without the slots, so the site's bar and
// footer are the fallbacks.
export default async function RootLayout({
  children,
  bar,
  footer,
}: {
  children: ReactNode;
  bar: ReactNode;
  footer: ReactNode;
}) {
  await connection();
  const { lang, dir } = documentAttributes(await getLocale());
  const [invitation, lessonIds] = await Promise.all([guestInvitation(), accountLessons()]);
  return (
    <html lang={lang} dir={dir} className={fontVariables(lang)}>
      <head>
        <CspNonceMeta />
      </head>
      <body className="flex flex-col">
        <NextIntlClientProvider>
          <AccountLessonsProvider lessonIds={lessonIds}>
            <GuestInvitationProvider invitation={invitation}>
              <SiteShell
                bar={bar ?? <SiteBar navigation={<CoursesNavLink />} />}
                footer={footer ?? <SiteFooter />}
                account={<AccountControl />}
                languageSwitch={<LanguageSwitchLink />}
              >
                {children}
              </SiteShell>
            </GuestInvitationProvider>
          </AccountLessonsProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
